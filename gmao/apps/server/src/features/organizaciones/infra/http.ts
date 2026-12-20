import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { tiene } from '../../../shared/acceso.ts';
import { sentenciaAuditoria } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { codigoMaestro, nowStamp, oneOf, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { esPermiso, type Permiso } from '../../usuarios/domain/roles.ts';
import { ponerCookieOrganizacion } from '../../sesion/infra/sesion.ts';
import { cadena, comprobarPadre, dentroDe, ruta } from '../domain/arbol.ts';
import { codigoEnPrueba, comprobarOrigen } from '../domain/copia.ts';
import { comprobarPaso, ESTADOS_ORGANIZACION, PASOS } from '../domain/estados.ts';
import {
  AJUSTES,
  CLAVES_AJUSTE,
  esClaveAjuste,
  esModulo,
  MODULOS,
  NOMBRES_MODULOS,
  resolverAjustes,
  resolverModulos,
  valorAjuste,
} from '../domain/herencia.ts';
import { leerPermisos, type FilaOrganizacion } from './contexto.ts';
import { copiarAPrueba } from './copia.ts';

type C = Context<AppEnv>;
type Fila = FilaOrganizacion & { nivel: string; estado_desde: string; copiado: string | null; notas: string };

/**
 * Administración de las organizaciones: el árbol (grupo › empresa › centro…), sus estados, los módulos y ajustes de
 * cada una (heredables), los administradores con alcance, los entornos de prueba y la auditoría. Cada ruta comprueba
 * que quien llama tiene `organizaciones.gestionar` en la organización que toca. Se monta en /api/organizaciones.
 */
export const organizaciones = new Hono<AppEnv>();

async function todas(db: D1Database): Promise<Fila[]> {
  const { results } = await db
    .prepare(
      `SELECT id, codigo, nombre, nivel, padre_id, estado, estado_desde, entorno, origen_id, copiado, notas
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

const auditar = (c: C, organizacion: number, accion: string, detalle: string) =>
  sentenciaAuditoria(c.env.DB, { organizacion_id: organizacion, usuario_id: c.get('user').id, accion, detalle });

/** Las organizaciones que administra quien llama, con su ruta y los estados a los que pueden pasar. */
organizaciones.get('/', async (c) => {
  const u = c.get('user');
  const filas = await todas(c.env.DB);
  const { results: cuentas } = await c.env.DB.prepare(
    `SELECT o.id, (SELECT COUNT(*) FROM usuarios WHERE organizacion_id = o.id AND activo = 1) AS personas,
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
        pasos: [...PASOS[o.estado]],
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
    .prepare('INSERT INTO organizaciones (codigo, nombre, nivel, padre_id, notas) VALUES (?, ?, ?, ?, ?) RETURNING id')
    .bind(codigo, text(b.nombre, 'el nombre', 120), nivel, padre, optionalText(b.notas, 1000))
    .first<{ id: number }>();
  await auditar(c, fila!.id, 'organizacion.alta', `${codigo}, colgando de ${padre ?? 'nada'}`).run();
  return reply<'postOrganizaciones'>(c, { id: fila!.id }, 201);
});

organizaciones.put('/:id', async (c) => {
  const u = c.get('user');
  const { org, filas } = await administrada(c);
  const b = await readOpBody<'putOrganizacionesById'>(c);
  const padre = b.padre_id === undefined ? org.padre_id : optionalId(b.padre_id, 'Organización de arriba');
  if (padre !== org.padre_id) {
    comprobarPadre(filas, org.id, padre);
    if (padre === null || !u.administra.includes(padre))
      fail(403, 'Solo se mueve debajo de una organización que administras');
  }
  const nivel = optionalText(b.nivel, 20) || org.nivel;
  await comprobarNivel(c.env.DB, nivel);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE organizaciones SET nombre = ?, nivel = ?, padre_id = ?, notas = ? WHERE id = ?').bind(
      text(b.nombre, 'el nombre', 120),
      nivel,
      padre,
      optionalText(b.notas, 1000),
      org.id,
    ),
    auditar(c, org.id, 'organizacion.cambio', `nivel ${nivel}, colgando de ${padre ?? 'nada'}`),
  ]);
  return reply<'putOrganizacionesById'>(c, { ok: true });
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
  const stmts: D1PreparedStatement[] = [
    db.prepare('UPDATE organizaciones SET estado = ?, estado_desde = ? WHERE id = ?').bind(estado, nowStamp(), org.id),
    auditar(c, org.id, 'organizacion.estado', `${org.estado} → ${estado}${motivo ? `: ${motivo}` : ''}`),
  ];
  if (estado === 'eliminada') {
    if (dentroDe(filas, u.organizacion_id, org.id)) fail(409, 'No puedes eliminar la organización a la que perteneces');
    stmts.push(
      db
        .prepare('DELETE FROM sesiones WHERE usuario_id IN (SELECT id FROM usuarios WHERE organizacion_id = ?)')
        .bind(org.id),
      db
        .prepare(
          `UPDATE usuarios SET activo = 0, nombre = 'Persona eliminada', email = 'eliminada-' || id || '@organizacion.invalid',
             telefono = '', puesto = '', notas = '' WHERE organizacion_id = ?`,
        )
        .bind(org.id),
      db.prepare("UPDATE sugerencias SET texto = '', respuesta = '' WHERE organizacion_id = ?").bind(org.id),
    );
  }
  await db.batch(stmts);
  return reply<'postOrganizacionesByIdEstado'>(c, { ok: true, estado });
});

type Configuracion = OpResponse<'getOrganizacionesByIdConfiguracion'>;

/** Módulos y ajustes de la organización: lo que vale, si es suyo o heredado, y de quién lo hereda. */
organizaciones.get('/:id/configuracion', async (c) => {
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const ids = cadena(filas, org.id).map((o) => o.id);
  const [modulos, ajustes] = await db.batch([
    db.prepare('SELECT organizacion_id, modulo, activo FROM organizacion_modulos'),
    db.prepare('SELECT organizacion_id, clave, valor FROM organizacion_ajustes'),
  ]);
  const mods = resolverModulos(
    ids,
    ((modulos?.results ?? []) as { organizacion_id: number; modulo: string; activo: number }[])
      .filter((m) => esModulo(m.modulo))
      .map((m) => ({ organizacion_id: m.organizacion_id, clave: m.modulo as never, valor: Boolean(m.activo) })),
  );
  const ajs = resolverAjustes(
    ids,
    ((ajustes?.results ?? []) as { organizacion_id: number; clave: string; valor: string }[])
      .filter((a) => esClaveAjuste(a.clave))
      .map((a) => ({ organizacion_id: a.organizacion_id, clave: a.clave as never, valor: a.valor })),
  );
  const nombreDe = (id: number | null) => (id === null ? null : (filas.find((o) => o.id === id)?.nombre ?? null));
  const out: Configuracion = {
    modulos: NOMBRES_MODULOS.map((m) => ({
      modulo: m,
      nombre: MODULOS[m].nombre,
      activo: mods[m].valor,
      propio: mods[m].propio,
      heredado_de: mods[m].propio ? null : nombreDe(mods[m].origen_id),
    })),
    ajustes: CLAVES_AJUSTE.map((k) => ({
      clave: k,
      nombre: AJUSTES[k].nombre,
      valor: ajs[k].valor,
      propio: ajs[k].propio,
      heredado_de: ajs[k].propio ? null : nombreDe(ajs[k].origen_id),
    })),
  };
  return reply<'getOrganizacionesByIdConfiguracion'>(c, out);
});

/** Cambia módulos y ajustes de la organización. Un valor `null` quita el propio y vuelve a heredar. */
organizaciones.put('/:id/configuracion', async (c) => {
  const db = c.env.DB;
  const { org } = await administrada(c);
  const b = await readOpBody<'putOrganizacionesByIdConfiguracion'>(c);
  const stmts: D1PreparedStatement[] = [];
  const cambios: string[] = [];
  for (const [m, v] of Object.entries(b.modulos ?? {})) {
    if (!esModulo(m)) fail(400, `El módulo ${m} no existe`);
    if (v === null) {
      stmts.push(
        db.prepare('DELETE FROM organizacion_modulos WHERE organizacion_id = ? AND modulo = ?').bind(org.id, m),
      );
    } else {
      stmts.push(
        db
          .prepare(
            `INSERT INTO organizacion_modulos (organizacion_id, modulo, activo) VALUES (?, ?, ?)
             ON CONFLICT (organizacion_id, modulo) DO UPDATE SET activo = excluded.activo`,
          )
          .bind(org.id, m, v ? 1 : 0),
      );
    }
    cambios.push(`${m}=${v === null ? 'heredado' : v ? 'sí' : 'no'}`);
  }
  for (const [k, v] of Object.entries(b.ajustes ?? {})) {
    if (!esClaveAjuste(k)) fail(400, `El ajuste ${k} no existe`);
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
            `INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (?, ?, ?)
             ON CONFLICT (organizacion_id, clave) DO UPDATE SET valor = excluded.valor`,
          )
          .bind(org.id, k, valor),
      );
    }
    cambios.push(`${k}=${v === null ? 'heredado' : String(v)}`);
  }
  if (!stmts.length) fail(400, 'No hay nada que cambiar');
  stmts.push(auditar(c, org.id, 'organizacion.configuracion', cambios.join(', ')));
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
    auditar(c, org.id, 'organizacion.administradores', filas.map((f) => `${f.id}: ${f.permisos.join(' ')}`).join('; ')),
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
    auditar(c, org.id, 'entorno_prueba.copia', `A la organización ${id}: ${JSON.stringify(copiado)}`),
    auditar(c, id, 'entorno_prueba.copia', `Desde la organización ${org.id}`),
  ]);
  return reply<'postOrganizacionesByIdEntornosPrueba'>(c, { id, copiado }, 201);
});

/** La auditoría de la organización: lo que han hecho sus administradores y lo que ha mirado el soporte. */
organizaciones.get('/:id/auditoria', async (c) => {
  const { org } = await administrada(c);
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.creado, a.accion, a.detalle, u.nombre AS usuario FROM auditoria a
     LEFT JOIN usuarios u ON u.id = a.usuario_id WHERE a.organizacion_id = ? ORDER BY a.id DESC LIMIT 500`,
  )
    .bind(org.id)
    .all<OpResponse<'getOrganizacionesByIdAuditoria'>[number]>();
  return reply<'getOrganizacionesByIdAuditoria'>(c, results);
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
