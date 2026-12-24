import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { tiene } from '../../../shared/acceso.ts';
import { apunteDesde, sentenciaAuditoria, sentenciaAuditoriaSiCambio } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  codigoMaestro,
  isoDate,
  nowStamp,
  oneOf,
  optionalId,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { personaActiva } from '../../sesion/infra/d1-repo.ts';
import { relacionadaCon } from '../../usuarios/infra/d1-repo.ts';
import {
  esPermiso,
  ORGANIZACION_CENTRAL,
  type OrigenPermiso,
  type Permiso,
  ROL_NOMBRES,
} from '../../usuarios/domain/roles.ts';
import { ponerCookieOrganizacion } from '../../sesion/infra/sesion.ts';
import { cadena, comprobarPadre, dentroDe, ruta } from '../domain/arbol.ts';
import { codigoEnPrueba, comprobarOrigen } from '../domain/copia.ts';
import { comprobarPaso, comprobarRequisitos, ESTADOS_ORGANIZACION, PASOS, pideMotivo } from '../domain/estados.ts';
import {
  AJUSTES,
  type ClaveAjuste,
  CLAVES_AJUSTE,
  comprobarDependencias,
  type DefinicionAjuste,
  IMPORTE_MAXIMO,
  comprobarNoImpuesto,
  esClaveAjuste,
  esModulo,
  type Modulo,
  MODULOS,
  NOMBRES_MODULOS,
  requiere,
  resolverAjustes,
  resolverModulos,
  type ValorPuesto,
  valorAjuste,
} from '../domain/herencia.ts';
import { leerAjustes, leerModulos, leerPermisos, type FilaOrganizacion, simularPermisos } from './contexto.ts';
import { copiarAPrueba } from './copia.ts';

type C = Context<AppEnv>;
type Fila = FilaOrganizacion & {
  nivel: string;
  estado_desde: string;
  copiado: string | null;
  notas: string;
  responsable_id: number | null;
  version: number;
};

/**
 * Administración de las organizaciones: el árbol (grupo › empresa › centro…), sus estados, los módulos y ajustes de
 * cada una (heredables), los administradores con alcance, los entornos de prueba y la auditoría. Cada ruta comprueba
 * que quien llama tiene `organizaciones.gestionar` en la organización que toca. Se monta en /api/organizaciones.
 */
export const organizaciones = new Hono<AppEnv>();

async function todas(db: D1Database): Promise<Fila[]> {
  const { results } = await db
    .prepare(
      `SELECT id, codigo, nombre, nivel, padre_id, estado, estado_desde, entorno, origen_id, copiado, notas,
         responsable_id, version
       FROM organizaciones ORDER BY nombre`,
    )
    .all<Fila>();
  return results;
}

/** La organización, si quien llama la administra; si no, 404 (como si no existiera). */
async function administrada(c: C, id = param(c)): Promise<{ org: Fila; filas: Fila[] }> {
  const filas = await todas(c.env.DB);
  const org = filas.find((o) => o.id === id);
  if (!org || !c.get('user').administra.includes(id)) fail(404, 'Esa organización no existe');
  return { org, filas };
}

/** Apunte de auditoría de algo hecho sobre una organización (que no tiene por qué ser en la que se trabaja). */
const apunte = (c: C, org: Pick<Fila, 'id' | 'entorno'>, accion: string, detalle: string, motivo = '') =>
  apunteDesde(c, {
    organizacion_id: org.id,
    accion,
    detalle,
    motivo,
    modulo: 'organizaciones',
    objeto: `organizacion:${org.id}`,
    entorno: org.entorno,
  });
const auditar = (c: C, org: Pick<Fila, 'id' | 'entorno'>, accion: string, detalle: string, motivo = '') =>
  sentenciaAuditoria(c.env.DB, apunte(c, org, accion, detalle, motivo));

/** Las organizaciones que administra quien llama, con su ruta y los estados a los que pueden pasar. */
organizaciones.get('/', async (c) => {
  const u = c.get('user');
  const filas = await todas(c.env.DB);
  const { results: cuentas } = await c.env.DB.prepare(
    `SELECT o.id, (SELECT COUNT(*) FROM relaciones r JOIN usuarios x ON x.id = r.usuario_id
         WHERE r.organizacion_id = o.id AND r.estado = 'activa' AND x.activo = 1) AS personas,
       (SELECT COUNT(*) FROM activos WHERE organizacion_id = o.id) AS activos
     FROM organizaciones o`,
  ).all<{ id: number; personas: number; activos: number }>();
  return reply<'getOrganizaciones'>(
    c,
    filas
      .filter((o) => u.administra.includes(o.id))
      .map((o) => ({
        id: o.id,
        codigo: o.codigo,
        nombre: o.nombre,
        nivel: o.nivel,
        padre_id: o.padre_id,
        ruta: ruta(filas, o.id),
        estado: o.estado,
        estado_desde: o.estado_desde,
        entorno: o.entorno,
        origen_id: o.origen_id,
        copiado: o.copiado,
        notas: o.notas,
        responsable_id: o.responsable_id,
        version: o.version,
        pasos: [...PASOS[o.estado]],
        pasos_con_motivo: PASOS[o.estado].filter((a) => pideMotivo(o.estado, a)),
        personas: cuentas.find((x) => x.id === o.id)?.personas ?? 0,
        activos: cuentas.find((x) => x.id === o.id)?.activos ?? 0,
      })),
  );
});

async function comprobarNivel(db: D1Database, nivel: string): Promise<void> {
  if (!(await db.prepare('SELECT 1 FROM niveles_organizacion WHERE codigo = ? AND activo = 1').bind(nivel).first()))
    fail(400, 'Ese nivel de organización no existe');
}

/** Una organización nueva, colgando de una que se administra. Empieza «en alta». */
organizaciones.post('/', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const b = await readOpBody<'postOrganizaciones'>(c);
  const padre = optionalId(b.padre_id, 'Organización de arriba');
  const filas = await todas(db);
  if (
    padre === null
      ? !filas.some((o) => o.padre_id === null && u.administra.includes(o.id))
      : !u.administra.includes(padre)
  )
    fail(403, 'Solo se crean organizaciones dentro de una que administras');
  const codigo = codigoMaestro(b.codigo);
  if (filas.some((o) => o.codigo.toUpperCase() === codigo))
    fail(409, `Ya hay una organización con el código ${codigo}`);
  const nivel = optionalText(b.nivel, 20) || 'EMPRESA';
  await comprobarNivel(db, nivel);
  const fila = await db
    .prepare(
      `INSERT INTO organizaciones (codigo, nombre, nivel, padre_id, notas, entorno) VALUES (?, ?, ?, ?, ?, ?)
       RETURNING id, entorno`,
    )
    .bind(
      codigo,
      text(b.nombre, 'el nombre', 120),
      nivel,
      padre,
      optionalText(b.notas, 1000),
      // Lo que cuelga de un entorno de prueba también es de prueba: nunca se mezcla con lo real.
      filas.find((o) => o.id === padre)?.entorno === 'prueba' ? 'prueba' : 'produccion',
    )
    .first<{ id: number; entorno: 'produccion' | 'prueba' }>();
  await auditar(c, fila!, 'organizacion.alta', `${codigo}, colgando de ${padre ?? 'nada'}`).run();
  return reply<'postOrganizaciones'>(c, { id: fila!.id }, 201);
});

/** ¿Puede ser responsable de la organización? Una persona activa de ella, de las que cuelgan o de las de arriba. */
async function comprobarResponsable(db: D1Database, filas: Fila[], org: Fila, id: number): Promise<void> {
  const p = await personaActiva(db, id);
  if (!p || !(dentroDe(filas, p.organizacion_id, org.id) || dentroDe(filas, org.id, p.organizacion_id)))
    fail(400, 'El responsable tiene que ser una persona activa de la organización o de las de arriba');
}

/**
 * Cambia los datos. Con `version` (la que se leyó), si otra persona la ha cambiado entretanto se responde 409 en lugar
 * de pisar su cambio sin avisar.
 */
organizaciones.put('/:id', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const b = await readOpBody<'putOrganizacionesById'>(c);
  const version = optionalNumber(b.version, 'Versión', 1, Number.MAX_SAFE_INTEGER);
  const otraVersion = () =>
    fail(409, 'Otra persona ha cambiado esta organización mientras la editabas: vuelve a cargarla y repite el cambio');
  if (version !== null && version !== org.version) otraVersion();
  const padre = b.padre_id === undefined ? org.padre_id : optionalId(b.padre_id, 'Organización de arriba');
  if (padre !== org.padre_id) {
    if (org.id === ORGANIZACION_CENTRAL) fail(400, 'La organización central no cuelga de ninguna otra');
    comprobarPadre(filas, org.id, padre);
    if (padre === null || !u.administra.includes(padre))
      fail(403, 'Solo se mueve debajo de una organización que administras');
  }
  const responsable = b.responsable_id === undefined ? org.responsable_id : optionalId(b.responsable_id, 'Responsable');
  if (responsable !== null && responsable !== org.responsable_id)
    await comprobarResponsable(db, filas, org, responsable);
  const nivel = optionalText(b.nivel, 20) || org.nivel;
  await comprobarNivel(db, nivel);
  const [cambio] = await db.batch([
    db
      .prepare(
        `UPDATE organizaciones SET nombre = ?, nivel = ?, padre_id = ?, notas = ?, responsable_id = ?,
           version = version + 1 WHERE id = ? AND version = ?`,
      )
      .bind(
        text(b.nombre, 'el nombre', 120),
        nivel,
        padre,
        optionalText(b.notas, 1000),
        responsable,
        org.id,
        org.version,
      ),
    sentenciaAuditoriaSiCambio(
      db,
      apunte(
        c,
        org,
        'organizacion.cambio',
        `nivel ${nivel}, colgando de ${padre ?? 'nada'}, responsable ${responsable ?? 'ninguno'}`,
      ),
    ),
  ]);
  if (!cambio?.meta.changes) otraVersion();
  return reply<'putOrganizacionesById'>(c, { ok: true, version: org.version + 1 });
});

/**
 * Cambia el estado. Al eliminarla, se borran los datos personales de su gente (se anonimizan y se dan de baja) y se
 * cierran sus sesiones; el resto queda sin acceso. Nadie elimina la organización a la que pertenece.
 */
organizaciones.post('/:id/estado', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const b = await readOpBody<'postOrganizacionesByIdEstado'>(c);
  const estado = oneOf(b.estado, ESTADOS_ORGANIZACION, 'Estado');
  comprobarPaso(org.estado, estado);
  const motivo = optionalText(b.motivo, 300);
  const padre = filas.find((o) => o.id === org.padre_id) ?? null;
  comprobarRequisitos(org.estado, estado, motivo, {
    responsable: org.responsable_id !== null && (await personaActiva(db, org.responsable_id)) !== null,
    estadoPadre: padre?.estado ?? null,
  });
  const stmts: D1PreparedStatement[] = [
    db
      .prepare('UPDATE organizaciones SET estado = ?, estado_desde = ?, version = version + 1 WHERE id = ?')
      .bind(estado, nowStamp(), org.id),
    auditar(c, org, 'organizacion.estado', `${org.estado} → ${estado}${motivo ? `: ${motivo}` : ''}`, motivo),
  ];
  if (estado === 'eliminada') {
    if (dentroDe(filas, u.organizacion_id, org.id)) fail(409, 'No puedes eliminar la organización a la que perteneces');
    stmts.push(
      db
        .prepare('DELETE FROM sesiones WHERE usuario_id IN (SELECT id FROM usuarios WHERE organizacion_id = ?)')
        .bind(org.id),
      db
        .prepare(
          `UPDATE usuarios SET activo = 0, estado_cuenta = 'baja', nombre = 'Persona eliminada',
             email = 'eliminada-' || id || '@organizacion.invalid',
             telefono = '', puesto = '', notas = '' WHERE organizacion_id = ?`,
        )
        .bind(org.id),
      db
        .prepare(
          `UPDATE relaciones SET estado = 'baja', baja = datetime('now'), telefono = '', puesto = '', notas = '',
             email_contacto = '', funciones = '' WHERE organizacion_id = ?`,
        )
        .bind(org.id),
      db.prepare("UPDATE sugerencias SET texto = '', respuesta = '' WHERE organizacion_id = ?").bind(org.id),
    );
  }
  await db.batch(stmts);
  return reply<'postOrganizacionesByIdEstado'>(c, { ok: true, estado });
});

type Configuracion = OpResponse<'getOrganizacionesByIdConfiguracion'>;

/**
 * Cómo se pide un ajuste en la pantalla: su tipo, sus límites y su unidad. Los importes van en la moneda que vale en
 * la organización, y la moneda se elige de la tabla de monedas.
 */
function definicionAjuste(k: ClaveAjuste, moneda: string, opcionesMoneda: { valor: string; nombre: string }[]) {
  const d: DefinicionAjuste = AJUSTES[k];
  return {
    nombre: d.nombre,
    ayuda: d.ayuda ?? null,
    tipo: d.tipo,
    min: d.tipo === 'entero' || d.tipo === 'importe' ? (d.min ?? 0) : null,
    max: d.tipo === 'importe' ? IMPORTE_MAXIMO : (d.max ?? null),
    unidad: d.tipo === 'importe' ? moneda : (d.unidad ?? null),
    opciones: d.tipo === 'moneda' ? opcionesMoneda : null,
  };
}

/** Lo puesto en todas las organizaciones (módulos y ajustes) y cómo queda resuelto en la cadena de una. */
async function configuracionDe(db: D1Database, filas: Fila[], id: number) {
  const ids = cadena(filas, id).map((o) => o.id);
  const [modulos, ajustes] = await db.batch([
    db.prepare('SELECT organizacion_id, modulo, activo, obligatorio FROM organizacion_modulos'),
    db.prepare('SELECT organizacion_id, clave, valor, obligatorio FROM organizacion_ajustes'),
  ]);
  const puestosModulos = leerModulos(modulos?.results ?? []);
  const puestosAjustes = leerAjustes(ajustes?.results ?? []);
  return {
    ids,
    puestosModulos,
    puestosAjustes,
    mods: resolverModulos(ids, puestosModulos),
    ajs: resolverAjustes(ids, puestosAjustes),
  };
}

/**
 * Módulos y ajustes de la organización: lo que vale, si es suyo o heredado, de quién lo hereda, si es obligatorio
 * para las de debajo y si lo impone una de arriba (entonces aquí no se puede cambiar).
 */
organizaciones.get('/:id/configuracion', async (c) => {
  const { org, filas } = await administrada(c);
  const { mods, ajs } = await configuracionDe(c.env.DB, filas, org.id);
  const nombreDe = (id: number | null) => (id === null ? null : (filas.find((o) => o.id === id)?.nombre ?? null));
  const monedas = await c.env.DB.prepare(
    'SELECT codigo, nombre FROM monedas WHERE activo = 1 OR codigo = ? ORDER BY codigo',
  )
    .bind(ajs.moneda.valor)
    .all<{ codigo: string; nombre: string }>();
  const opcionesMoneda = monedas.results.map((m) => ({ valor: m.codigo, nombre: `${m.codigo} · ${m.nombre}` }));
  const out: Configuracion = {
    modulos: NOMBRES_MODULOS.map((m) => ({
      modulo: m,
      nombre: MODULOS[m].nombre,
      activo: mods[m].valor,
      propio: mods[m].propio,
      heredado_de: mods[m].propio ? null : nombreDe(mods[m].origen_id),
      obligatorio: mods[m].obligatorio,
      impuesto_por: nombreDe(mods[m].impuesto_por),
      requiere: [...requiere(m)],
    })),
    ajustes: CLAVES_AJUSTE.map((k) => ({
      clave: k,
      ...definicionAjuste(k, ajs.moneda.valor, opcionesMoneda),
      valor: ajs[k].valor,
      propio: ajs[k].propio,
      heredado_de: ajs[k].propio ? null : nombreDe(ajs[k].origen_id),
      obligatorio: ajs[k].obligatorio,
      impuesto_por: nombreDe(ajs[k].impuesto_por),
    })),
  };
  return reply<'getOrganizacionesByIdConfiguracion'>(c, out);
});

/**
 * Cambia módulos y ajustes de la organización. Un valor `null` quita el propio y vuelve a heredar. Con
 * `obligatorios`, lo puesto aquí se impone (o deja de imponerse) a las organizaciones de debajo.
 * - Lo que impone una organización de arriba no se puede cambiar aquí (409, diciendo quién lo impone).
 * - No se deja un módulo activado sin otro que necesita (409, diciendo cuál). Apagar un módulo no borra datos.
 */
organizaciones.put('/:id/configuracion', async (c) => {
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const b = await readOpBody<'putOrganizacionesByIdConfiguracion'>(c);
  const actual = await configuracionDe(db, filas, org.id);
  const nombreDe = (id: number | null) => (id === null ? null : (filas.find((o) => o.id === id)?.nombre ?? null));
  const obligatorios = b.obligatorios ?? {};
  for (const [k, v] of Object.entries(obligatorios))
    if ((!esModulo(k) && !esClaveAjuste(k)) || typeof v !== 'boolean')
      fail(400, `No se puede hacer obligatorio «${k}»`);
  const stmts: D1PreparedStatement[] = [];
  const cambios: string[] = [];
  // Cómo quedarían los módulos puestos en esta organización, para comprobar las dependencias.
  const puestosModulos: ValorPuesto<Modulo, boolean>[] = actual.puestosModulos.filter(
    (m) => m.organizacion_id !== org.id || !(m.clave in (b.modulos ?? {})),
  );
  for (const [m, v] of Object.entries(b.modulos ?? {})) {
    if (!esModulo(m)) fail(400, `El módulo ${m} no existe`);
    comprobarNoImpuesto(MODULOS[m].nombre, actual.mods[m], nombreDe(actual.mods[m].impuesto_por));
    const obligatorio = obligatorios[m] ?? (actual.mods[m].propio && actual.mods[m].obligatorio);
    if (v === null) {
      stmts.push(
        db.prepare('DELETE FROM organizacion_modulos WHERE organizacion_id = ? AND modulo = ?').bind(org.id, m),
      );
    } else {
      puestosModulos.push({ organizacion_id: org.id, clave: m, valor: Boolean(v), obligatorio });
      stmts.push(
        db
          .prepare(
            `INSERT INTO organizacion_modulos (organizacion_id, modulo, activo, obligatorio) VALUES (?, ?, ?, ?)
             ON CONFLICT (organizacion_id, modulo) DO UPDATE SET activo = excluded.activo,
               obligatorio = excluded.obligatorio`,
          )
          .bind(org.id, m, v ? 1 : 0, obligatorio ? 1 : 0),
      );
    }
    cambios.push(
      `${m}=${v === null ? 'heredado' : v ? 'sí' : 'no'}${obligatorio && v !== null ? ' (obligatorio)' : ''}`,
    );
  }
  for (const [k, v] of Object.entries(b.ajustes ?? {})) {
    if (!esClaveAjuste(k)) fail(400, `El ajuste ${k} no existe`);
    comprobarNoImpuesto(AJUSTES[k].nombre, actual.ajs[k], nombreDe(actual.ajs[k].impuesto_por));
    const obligatorio = obligatorios[k] ?? (actual.ajs[k].propio && actual.ajs[k].obligatorio);
    if (v === null) {
      stmts.push(
        db.prepare('DELETE FROM organizacion_ajustes WHERE organizacion_id = ? AND clave = ?').bind(org.id, k),
      );
    } else {
      const valor = valorAjuste(k, v);
      if (
        k === 'moneda' &&
        !(await db.prepare('SELECT 1 FROM monedas WHERE codigo = ? AND activo = 1').bind(valor).first())
      )
        fail(400, 'Esa moneda no está en la tabla de monedas');
      stmts.push(
        db
          .prepare(
            `INSERT INTO organizacion_ajustes (organizacion_id, clave, valor, obligatorio) VALUES (?, ?, ?, ?)
             ON CONFLICT (organizacion_id, clave) DO UPDATE SET valor = excluded.valor,
               obligatorio = excluded.obligatorio`,
          )
          .bind(org.id, k, valor, obligatorio ? 1 : 0),
      );
    }
    cambios.push(`${k}=${v === null ? 'heredado' : String(v)}${obligatorio && v !== null ? ' (obligatorio)' : ''}`);
  }
  // Marcar o desmarcar como obligatorio lo que ya está puesto aquí, sin cambiar el valor.
  for (const [k, v] of Object.entries(obligatorios)) {
    if (k in (b.modulos ?? {}) || k in (b.ajustes ?? {})) continue;
    const r = esModulo(k) ? actual.mods[k] : actual.ajs[k as keyof typeof actual.ajs];
    if (!r.propio) fail(409, `Para hacer obligatorio «${k}», pon antes su valor en esta organización`);
    const tabla = esModulo(k) ? 'organizacion_modulos' : 'organizacion_ajustes';
    const columna = esModulo(k) ? 'modulo' : 'clave';
    stmts.push(
      db
        .prepare(`UPDATE ${tabla} SET obligatorio = ? WHERE organizacion_id = ? AND ${columna} = ?`)
        .bind(v ? 1 : 0, org.id, k),
    );
    if (esModulo(k)) {
      const i = puestosModulos.findIndex((m) => m.organizacion_id === org.id && m.clave === k);
      if (i >= 0) puestosModulos[i] = { ...puestosModulos[i]!, obligatorio: v };
    }
    cambios.push(`${k} ${v ? 'obligatorio' : 'ya no obligatorio'}`);
  }
  if (!stmts.length) fail(400, 'No hay nada que cambiar');
  const quedan = resolverModulos(actual.ids, puestosModulos);
  comprobarDependencias(
    Object.fromEntries(NOMBRES_MODULOS.map((m) => [m, quedan[m].valor])) as Record<Modulo, boolean>,
  );
  stmts.push(auditar(c, org, 'organizacion.configuracion', cambios.join(', ')));
  await db.batch(stmts);
  return reply<'putOrganizacionesByIdConfiguracion'>(c, { ok: true });
});

/** Quién administra la organización y con qué permisos (los alcances puestos en ella misma). */
organizaciones.get('/:id/administradores', async (c) => {
  const { org } = await administrada(c);
  const { results } = await c.env.DB.prepare(
    `SELECT a.usuario_id, u.nombre, u.email, a.permisos FROM administradores a JOIN usuarios u ON u.id = a.usuario_id
     WHERE a.organizacion_id = ? ORDER BY u.nombre`,
  )
    .bind(org.id)
    .all<{ usuario_id: number; nombre: string; email: string; permisos: string }>();
  return reply<'getOrganizacionesByIdAdministradores'>(
    c,
    results.map((r) => ({ ...r, permisos: leerPermisos(r.permisos) })),
  );
});

/**
 * Los administradores con alcance en esta organización (y en las que cuelgan de ella). Sustituye a los que había.
 * Solo se dan permisos que tiene quien los da, y nadie se cambia a sí mismo.
 */
organizaciones.put('/:id/administradores', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const { org } = await administrada(c);
  const b = await readOpBody<'putOrganizacionesByIdAdministradores'>(c);
  if (!Array.isArray(b.administradores)) fail(400, 'Falta la lista de administradores');
  const filas = b.administradores.map((a) => {
    const id = optionalId(a?.usuario_id, 'Persona') ?? fail(400, 'Falta la persona');
    const permisos = [...new Set(Array.isArray(a?.permisos) ? a.permisos : [])];
    if (!permisos.length) fail(400, 'Cada administrador necesita al menos un permiso');
    if (!permisos.every(esPermiso)) fail(400, 'Permiso no válido');
    return { id, permisos: permisos as Permiso[] };
  });
  if (filas.some((f) => f.id === u.id)) fail(400, 'No puedes cambiar tu propio alcance');
  for (const f of filas) {
    if (!(await db.prepare('SELECT 1 FROM usuarios WHERE id = ? AND activo = 1').bind(f.id).first()))
      fail(400, 'Esa persona no existe o está de baja');
    for (const p of f.permisos) if (!tiene(u, p)) fail(403, `No puedes dar «${p}»: tú no lo tienes`);
  }
  await db.batch([
    db.prepare('DELETE FROM administradores WHERE organizacion_id = ? AND usuario_id <> ?').bind(org.id, u.id),
    ...filas.map((f) =>
      db
        .prepare('INSERT INTO administradores (usuario_id, organizacion_id, permisos) VALUES (?, ?, ?)')
        .bind(f.id, org.id, f.permisos.join(',')),
    ),
    auditar(c, org, 'organizacion.administradores', filas.map((f) => `${f.id}: ${f.permisos.join(' ')}`).join('; ')),
    // Un cambio de privilegios avisa a quien administra la organización (salvo a quien lo hace).
    ...sentenciasNotificar(db, {
      para: 'organizaciones.gestionar',
      tipo: 'alarma',
      texto: `${u.nombre} ha cambiado los administradores de ${org.nombre}`,
      enlace: '/administracion',
      organizacion: org.id,
      salvo: u.id,
    }),
  ]);
  return reply<'putOrganizacionesByIdAdministradores'>(c, { ok: true });
});

/**
 * Crea un entorno de prueba de la organización y le copia sus datos maestros. Queda al lado de ella en el árbol, en
 * estado «prueba». Los datos van siempre de la real a la de prueba, nunca al revés.
 */
organizaciones.post('/:id/entornos-prueba', async (c) => {
  const db = c.env.DB;
  const { org } = await administrada(c);
  comprobarOrigen(org);
  // Copiar datos de mantenimiento pide poder verlos en la organización de origen: administrarla no basta (por
  // ejemplo, la administración de la plataforma no ve los datos de las organizaciones).
  const propios = await simularPermisos(db, c.get('user'), org.id, nowStamp());
  if (!propios?.permisos.includes('activos.ver'))
    fail(403, 'Para copiar sus datos a un entorno de prueba tienes que poder ver las máquinas de la organización');
  const b = await readOpBody<'postOrganizacionesByIdEntornosPrueba'>(c);
  const nueva = await db
    .prepare(
      `INSERT INTO organizaciones (codigo, nombre, nivel, padre_id, estado, entorno, origen_id)
       VALUES (?, ?, ?, ?, 'prueba', 'prueba', ?) RETURNING id`,
    )
    .bind(
      `TMP-${crypto.randomUUID()}`,
      optionalText(b.nombre, 120) || `${org.nombre} (pruebas)`,
      org.nivel,
      org.padre_id,
      org.id,
    )
    .first<{ id: number }>();
  const id = nueva!.id;
  await db
    .prepare('UPDATE organizaciones SET codigo = ? WHERE id = ?')
    .bind(codigoEnPrueba(org.codigo, id, 20), id)
    .run();
  const copiado = await copiarAPrueba(db, org, { id, entorno: 'prueba', origen_id: org.id });
  await db.batch([
    auditar(c, org, 'entorno_prueba.copia', `A la organización ${id}: ${JSON.stringify(copiado)}`),
    auditar(c, { id, entorno: 'prueba' }, 'entorno_prueba.copia', `Desde la organización ${org.id}`),
  ]);
  return reply<'postOrganizacionesByIdEntornosPrueba'>(c, { id, copiado }, 201);
});

/** La organización, si quien llama puede ver su auditoría (la administra o tiene `auditoria.ver` en ella). */
async function auditable(c: C, id = param(c)): Promise<Fila> {
  const u = c.get('user');
  const org = (await todas(c.env.DB)).find((o) => o.id === id);
  if (!org || !(u.audita.includes(id) || u.administra.includes(id))) fail(404, 'Esa organización no existe');
  return org;
}

/**
 * La auditoría de la organización: lo que han hecho sus administradores, los accesos y lo que ha mirado el soporte.
 * Filtros: acción (o su comienzo, «sesion.»), persona, resultado y fechas. Va por páginas, de lo más nuevo a lo más
 * viejo: `antes_de` es el id del último apunte de la página anterior.
 */
organizaciones.get('/:id/auditoria', async (c) => {
  const org = await auditable(c);
  const q = c.req.query();
  const where = ['a.organizacion_id = ?'];
  const binds: (string | number)[] = [org.id];
  const accion = optionalText(q.accion, 60);
  if (accion) {
    where.push(accion.endsWith('.') ? "a.accion LIKE ? ESCAPE '\\'" : 'a.accion = ?');
    binds.push(accion.endsWith('.') ? `${accion.replace(/[%_\\]/g, (m) => `\\${m}`)}%` : accion);
  }
  const usuario = optionalId(q.usuario_id, 'Persona');
  if (usuario !== null) {
    where.push('(a.usuario_id = ? OR a.actuando_por = ?)');
    binds.push(usuario, usuario);
  }
  if (q.resultado) {
    where.push('a.resultado = ?');
    binds.push(oneOf(q.resultado, ['ok', 'denegado', 'error'] as const, 'Resultado'));
  }
  const desde = q.desde ? (isoDate(q.desde) ?? fail(400, 'Desde: fecha no válida')) : null;
  const hasta = q.hasta ? (isoDate(q.hasta) ?? fail(400, 'Hasta: fecha no válida')) : null;
  if (desde) {
    where.push('a.creado >= ?');
    binds.push(desde);
  }
  if (hasta) {
    where.push("a.creado < date(?, '+1 day')");
    binds.push(hasta);
  }
  const antes = optionalId(q.antes_de, 'Página');
  if (antes !== null) {
    where.push('a.id < ?');
    binds.push(antes);
  }
  const limite = Math.round(optionalNumber(q.limite, 'Límite', 1, 500) ?? 200);
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.creado, a.accion, a.detalle, u.nombre AS usuario, a.usuario_id, a.modulo, a.objeto, a.resultado,
       a.motivo, a.iniciador, v.nombre AS actuando_por, a.actuando_por AS actuando_por_id, a.correlacion, a.entorno
     FROM auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id LEFT JOIN usuarios v ON v.id = a.actuando_por
     WHERE ${where.join(' AND ')} ORDER BY a.id DESC LIMIT ${limite}`,
  )
    .bind(...binds)
    .all<OpResponse<'getOrganizacionesByIdAuditoria'>[number]>();
  return reply<'getOrganizacionesByIdAuditoria'>(c, results);
});

type Simulacion = OpResponse<'getOrganizacionesByIdPermisos'>;

/** Explicación de un origen de permiso, para la pantalla. */
function explicar(
  o: OrigenPermiso,
  nombreDe: (id: number) => string,
  personaDe: (id: number) => string,
): Simulacion['permisos'][number]['origenes'][number] {
  switch (o.tipo) {
    case 'rol':
      return {
        tipo: 'rol',
        texto: `Rol «${ROL_NOMBRES[o.rol]}» en su relación con la organización`,
        organizacion_id: null,
        hasta: null,
      };
    case 'propio':
      return {
        tipo: 'propio',
        texto: o.hasta ? `Permiso propio hasta ${o.hasta} UTC` : 'Permiso propio',
        organizacion_id: null,
        hasta: o.hasta,
      };
    case 'alcance':
      return {
        tipo: 'alcance',
        texto: `Alcance de administración en «${nombreDe(o.organizacion_id)}»`,
        organizacion_id: o.organizacion_id,
        hasta: null,
      };
    case 'delegacion':
      return {
        tipo: 'delegacion',
        texto: `Delegado por ${personaDe(o.otorgante_id)} hasta ${o.hasta} UTC`,
        organizacion_id: null,
        hasta: o.hasta,
      };
    case 'soporte':
      return { tipo: 'soporte', texto: 'Acceso de soporte autorizado', organizacion_id: null, hasta: null };
  }
}

const MOTIVOS_DESCARTE = {
  prohibido: 'Se le ha prohibido expresamente (permiso propio no concedido)',
  solo_central: 'Es de ámbito central: solo vale si viene de la organización central',
  entorno_prueba: 'En un entorno de prueba no se cambia nada común a toda la instalación',
} as const;

/**
 * Simulación de permisos: qué puede hacer una persona en esta organización y de dónde sale cada permiso. Usa el mismo
 * cálculo que el servidor en cada petición. Con `permiso`, además, si podría hacer esa acción. Solo para personas de
 * las organizaciones que se administran.
 */
organizaciones.get('/:id/permisos', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const id = optionalId(c.req.query('usuario_id'), 'Persona') ?? fail(400, 'Falta la persona');
  const persona = await personaActiva(db, id);
  if (!persona || !(await relacionadaCon(db, persona.id, u.administra))) fail(404, 'Esa persona no existe');
  const r = (await simularPermisos(db, persona, org.id, nowStamp()))!;
  const nombreDe = (x: number) => filas.find((o) => o.id === x)?.nombre ?? String(x);
  const otorgantes = [
    ...new Set(
      Object.values(r.evaluacion.origenes)
        .flat()
        .flatMap((o) => (o?.tipo === 'delegacion' ? [o.otorgante_id] : [])),
    ),
  ];
  const nombres = new Map<number, string>();
  for (const x of otorgantes) {
    const f = await db.prepare('SELECT nombre FROM usuarios WHERE id = ?').bind(x).first<{ nombre: string }>();
    nombres.set(x, f?.nombre ?? `la persona ${x}`);
  }
  const personaDe = (x: number) => nombres.get(x) ?? `la persona ${x}`;
  const pedido = c.req.query('permiso');
  if (pedido !== undefined && !esPermiso(pedido)) fail(400, 'Permiso no válido');
  const out: Simulacion = {
    usuario_id: persona.id,
    organizacion_id: org.id,
    acceso: r.acceso,
    soporte: r.soporte,
    activos_limitados: r.activos?.length ?? null,
    permisos: r.permisos.map((p) => ({
      permiso: p,
      origenes: (r.evaluacion.origenes[p] ?? []).map((o) => explicar(o, nombreDe, personaDe)),
    })),
    descartados: r.evaluacion.descartados.map((d) => ({
      permiso: d.permiso,
      motivo: d.motivo,
      texto: MOTIVOS_DESCARTE[d.motivo],
    })),
    decision: pedido === undefined ? null : r.permisos.includes(pedido as Permiso),
  };
  return reply<'getOrganizacionesByIdPermisos'>(c, out);
});

/** Cambiar la organización en la que se trabaja (si se puede entrar en ella). Se monta en /api/organizacion-activa. */
export const organizacionActiva = new Hono<AppEnv>();
organizacionActiva.put('/', async (c) => {
  const b = await readOpBody<'putOrganizacionActiva'>(c);
  const id = Number(b.organizacion_id);
  if (!c.get('user').organizaciones.some((o) => o.id === id)) fail(404, 'No puedes entrar en esa organización');
  ponerCookieOrganizacion(c, id);
  return reply<'putOrganizacionActiva'>(c, { ok: true });
});
