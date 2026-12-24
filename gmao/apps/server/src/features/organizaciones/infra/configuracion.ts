import { derechoEfectivo, moduloPermitido } from '../../derechos/domain/reglas.ts';
import { leerDerechos } from '../../derechos/infra/repo.ts';
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { tiene } from '../../../shared/acceso.ts';
import { sentenciaAuditoria } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { ApiException, fail } from '../../../shared/errors.ts';
import { nowStamp, optionalText, param, text } from '../../../shared/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { ORGANIZACION_CENTRAL } from '../../usuarios/domain/roles.ts';
import { cadena } from '../domain/arbol.ts';
import {
  AJUSTES,
  type ClaveAjuste,
  CLAVES_AJUSTE,
  comprobarDependencias,
  comprobarNoImpuesto,
  type DefinicionAjuste,
  esClaveAjuste,
  esModulo,
  IMPORTE_MAXIMO,
  type Modulo,
  MODULOS,
  NOMBRES_MODULOS,
  requiere,
  resolverAjustes,
  resolverModulos,
  type ValorPuesto,
  valorAjuste,
} from '../domain/herencia.ts';
import {
  aplicarPeticion,
  CAMBIO_ABIERTO,
  comprobarCategoria,
  comprobarFechaEfecto,
  comprobarRevisor,
  type Diferencia,
  diferencias,
  type EstadoCambio,
  type EstadoConfiguracion,
  estadoPropio,
  leerEstado,
  motivosDeRiesgo,
  type Peticion,
  peticionHacia,
  resumen,
} from '../domain/versiones.ts';
import { administrada, auditar, type Fila, todas } from './comun.ts';
import { leerAjustes, leerModulos } from './contexto.ts';

/**
 * Configuración de cada organización: módulos y ajustes heredables, sus versiones, los cambios de riesgo pendientes
 * de aprobar o programados y las plantillas. Se monta en /api/organizaciones, como las demás rutas de organizaciones,
 * y cada ruta comprueba que quien llama administra la organización que toca (si no, 404).
 *
 * Todo cambio aplicado deja una versión (con quién, cuándo, por qué, antes y después) y su apunte de auditoría.
 * Restaurar una versión o aplicar una plantilla pasa por las mismas comprobaciones que un cambio a mano: lo impuesto
 * desde arriba, las dependencias entre módulos, los parámetros técnicos y la aprobación de los cambios de riesgo.
 */
export const configuracion = new Hono<AppEnv>();
type C = Context<AppEnv>;
type Origen = 'cambio' | 'restauracion' | 'plantilla' | 'programado';

const hoyDe = (ahora = nowStamp()) => ahora.slice(0, 10);

/**
 * Cómo se pide un ajuste en la pantalla: su tipo, sus límites, su unidad, su categoría y su riesgo. Los importes van
 * en la moneda que vale en la organización, y la moneda se elige de la tabla de monedas.
 */
function definicionAjuste(k: ClaveAjuste, moneda: string, opcionesMoneda: { valor: string; nombre: string }[]) {
  const d: DefinicionAjuste = AJUSTES[k];
  return {
    nombre: d.nombre,
    ayuda: d.ayuda ?? null,
    tipo: d.tipo,
    categoria: d.categoria,
    riesgo: d.riesgo,
    min: d.tipo === 'entero' || d.tipo === 'importe' ? (d.min ?? 0) : null,
    max: d.tipo === 'importe' ? IMPORTE_MAXIMO : (d.max ?? null),
    unidad: d.tipo === 'importe' ? moneda : (d.unidad ?? null),
    opciones: d.tipo === 'moneda' ? opcionesMoneda : null,
  };
}

/** Lo puesto en todas las organizaciones (módulos y ajustes) y cómo queda resuelto en la cadena de una. */
async function configuracionDe(db: D1Database, filas: Fila[], id: number) {
  const ids = cadena(filas, id).map((o) => o.id);
  const [modulos, ajustes, version] = await db.batch([
    db.prepare('SELECT organizacion_id, modulo, activo, obligatorio FROM organizacion_modulos'),
    db.prepare('SELECT organizacion_id, clave, valor, obligatorio FROM organizacion_ajustes'),
    db.prepare('SELECT COALESCE(MAX(numero), 0) AS n FROM configuracion_versiones WHERE organizacion_id = ?').bind(id),
  ]);
  const puestosModulos = leerModulos(modulos?.results ?? []);
  const puestosAjustes = leerAjustes(ajustes?.results ?? []);
  return {
    ids,
    puestosModulos,
    puestosAjustes,
    propio: estadoPropio(id, puestosModulos, puestosAjustes),
    version: Number((version?.results?.[0] as { n?: number } | undefined)?.n ?? 0),
    mods: resolverModulos(ids, puestosModulos),
    ajs: resolverAjustes(ids, puestosAjustes),
  };
}
type Actual = Awaited<ReturnType<typeof configuracionDe>>;

/** Lo que queda de una petición después de comprobarla: valores normalizados y lo que cambia. */
interface Comprobada {
  peticion: Peticion;
  antes: EstadoConfiguracion;
  despues: EstadoConfiguracion;
  cambios: Diferencia[];
}

/**
 * Comprueba una petición de cambio contra cómo está ahora la configuración: que cada módulo y ajuste exista, que no
 * lo imponga una organización de arriba, que el valor valga, que lo que se hace obligatorio esté puesto aquí, que no
 * quede un módulo sin otro que necesita y que un parámetro técnico solo lo cambie quien puede. Se vuelve a hacer al
 * aplicar un cambio aprobado o programado, porque entretanto pueden haber cambiado las cosas.
 */
async function comprobarPeticion(
  db: D1Database,
  filas: Fila[],
  org: Fila,
  actual: Actual,
  b: Peticion,
  puedeTecnicos: boolean,
): Promise<Comprobada> {
  const nombreDe = (id: number | null) => (id === null ? null : (filas.find((o) => o.id === id)?.nombre ?? null));
  const obligatorios = b.obligatorios ?? {};
  for (const [k, v] of Object.entries(obligatorios))
    if ((!esModulo(k) && !esClaveAjuste(k)) || typeof v !== 'boolean')
      fail(400, `No se puede hacer obligatorio «${k}»`);
  const peticion: Required<Peticion> = { modulos: {}, ajustes: {}, obligatorios: { ...obligatorios } };
  for (const [m, v] of Object.entries(b.modulos ?? {})) {
    if (!esModulo(m)) fail(400, `El módulo ${m} no existe`);
    if (v !== null && typeof v !== 'boolean') fail(400, `«${MODULOS[m].nombre}» se activa o se apaga`);
    comprobarNoImpuesto(MODULOS[m].nombre, actual.mods[m], nombreDe(actual.mods[m].impuesto_por));
    peticion.modulos[m] = v;
  }
  for (const [k, v] of Object.entries(b.ajustes ?? {})) {
    if (!esClaveAjuste(k)) fail(400, `El ajuste ${k} no existe`);
    comprobarNoImpuesto(AJUSTES[k].nombre, actual.ajs[k], nombreDe(actual.ajs[k].impuesto_por));
    if (v === null) {
      peticion.ajustes[k] = null;
      continue;
    }
    const valor = valorAjuste(k, v);
    if (
      k === 'moneda' &&
      !(await db.prepare('SELECT 1 FROM monedas WHERE codigo = ? AND activo = 1').bind(valor).first())
    )
      fail(400, 'Esa moneda no está en la tabla de monedas');
    peticion.ajustes[k] = valor;
  }
  // Marcar o desmarcar como obligatorio lo que ya está puesto aquí, sin cambiar el valor.
  for (const k of Object.keys(obligatorios)) {
    if (k in peticion.modulos || k in peticion.ajustes) continue;
    const r = esModulo(k) ? actual.mods[k] : actual.ajs[k as ClaveAjuste];
    const nombre = esModulo(k) ? MODULOS[k].nombre : AJUSTES[k as ClaveAjuste].nombre;
    comprobarNoImpuesto(nombre, r, nombreDe(r.impuesto_por));
    if (!r.propio) fail(409, `Para hacer obligatorio «${nombre}», pon antes su valor en esta organización`);
  }
  // Un módulo que no entra en el derecho de uso no se activa (se puede apagar, y sigue apagado).
  const activa = Object.entries(peticion.modulos)
    .filter(([, v]) => v === true)
    .map(([m]) => m as Modulo);
  if (activa.length) {
    const derecho = derechoEfectivo(await leerDerechos(db), actual.ids, hoyDe());
    const fuera = activa.filter((m) => !moduloPermitido(derecho, m));
    if (fuera.length)
      fail(
        409,
        `${fuera.map((m) => `«${MODULOS[m].nombre}»`).join(', ')} no entra en el derecho de uso de esta organización: ` +
          'no se puede activar hasta que se amplíe',
      );
  }
  const antes = actual.propio;
  const despues = aplicarPeticion(antes, peticion);
  const cambios = diferencias(antes, despues);
  if (!cambios.length) fail(400, 'No hay nada que cambiar: ya está así');
  comprobarCategoria(cambios, puedeTecnicos);
  // Cómo quedarían los módulos, para comprobar las dependencias.
  const puestos: ValorPuesto<Modulo, boolean>[] = [
    ...actual.puestosModulos.filter((m) => m.organizacion_id !== org.id),
    ...NOMBRES_MODULOS.flatMap((m) => {
      const p = despues.modulos[m];
      return p ? [{ organizacion_id: org.id, clave: m, valor: p.valor, obligatorio: p.obligatorio }] : [];
    }),
  ];
  const quedan = resolverModulos(actual.ids, puestos);
  comprobarDependencias(
    Object.fromEntries(NOMBRES_MODULOS.map((m) => [m, quedan[m].valor])) as Record<Modulo, boolean>,
  );
  return { peticion, antes, despues, cambios };
}

/**
 * Las sentencias que aplican un cambio comprobado y guardan su versión. Si la organización aún no tenía ninguna
 * versión, antes guarda la de lo que había («inicial»), para poder volver a ella.
 */
function sentenciasAplicar(
  db: D1Database,
  orgId: number,
  comp: Comprobada,
  v: { autor: number | null; origen: Origen; motivo: string },
): D1PreparedStatement[] {
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO configuracion_versiones (organizacion_id, numero, origen, estado)
         SELECT ?, 1, 'inicial', ? WHERE NOT EXISTS (SELECT 1 FROM configuracion_versiones WHERE organizacion_id = ?)`,
      )
      .bind(orgId, JSON.stringify(comp.antes), orgId),
  ];
  for (const d of comp.cambios) {
    const [tabla, columna, campo] =
      d.tipo === 'modulo'
        ? (['organizacion_modulos', 'modulo', 'activo'] as const)
        : (['organizacion_ajustes', 'clave', 'valor'] as const);
    if (d.despues === null) {
      stmts.push(db.prepare(`DELETE FROM ${tabla} WHERE organizacion_id = ? AND ${columna} = ?`).bind(orgId, d.clave));
      continue;
    }
    const valor = d.tipo === 'modulo' ? (d.despues.valor ? 1 : 0) : String(d.despues.valor);
    stmts.push(
      db
        .prepare(
          `INSERT INTO ${tabla} (organizacion_id, ${columna}, ${campo}, obligatorio) VALUES (?, ?, ?, ?)
           ON CONFLICT (organizacion_id, ${columna}) DO UPDATE SET ${campo} = excluded.${campo},
             obligatorio = excluded.obligatorio`,
        )
        .bind(orgId, d.clave, valor, d.despues.obligatorio ? 1 : 0),
    );
  }
  stmts.push(
    db
      .prepare(
        `INSERT INTO configuracion_versiones (organizacion_id, numero, autor_id, origen, motivo, estado, cambios)
         SELECT ?, COALESCE(MAX(numero), 0) + 1, ?, ?, ?, ?, ? FROM configuracion_versiones WHERE organizacion_id = ?`,
      )
      .bind(
        orgId,
        v.autor,
        v.origen,
        v.motivo.slice(0, 300),
        JSON.stringify(comp.despues),
        JSON.stringify(comp.cambios),
        orgId,
      ),
  );
  return stmts;
}

/** El número de la última versión de una organización (0 si no tiene ninguna). */
async function ultimaVersion(db: D1Database, orgId: number): Promise<number> {
  const r = await db
    .prepare('SELECT COALESCE(MAX(numero), 0) AS n FROM configuracion_versiones WHERE organizacion_id = ?')
    .bind(orgId)
    .first<{ n: number }>();
  return Number(r?.n ?? 0);
}

const puedeTecnicos = (c: C, org: Fila) => org.id === ORGANIZACION_CENTRAL && tiene(c.get('user'), 'ajustes.gestionar');

/**
 * Lo común a un cambio a mano, una restauración y una plantilla, ya comprobado: si es de riesgo y la organización
 * pide aprobar los cambios de riesgo, o si lleva fecha de efecto, pide motivo y queda guardado para después; si no,
 * se aplica ya (con su versión y su apunte).
 */
async function solicitar(
  c: C,
  org: Fila,
  actual: Actual,
  comp: Comprobada,
  o: { motivo: string; efectivo_desde: string | null; origen: Exclude<Origen, 'programado'> },
): Promise<{ version: number | null; pendiente: { id: number; estado: 'pendiente' | 'aprobado' } | null }> {
  const db = c.env.DB;
  const u = c.get('user');
  const riesgo = motivosDeRiesgo(comp.cambios);
  const requiereAprobacion = riesgo.length > 0 && actual.ajs.aprobar_cambios_de_riesgo.valor === '1';
  if (requiereAprobacion && !o.motivo)
    fail(400, `Di el motivo: es un cambio de riesgo (${riesgo.join(', ')}) y lo tiene que aprobar otra persona`);
  if (o.efectivo_desde) {
    comprobarFechaEfecto(o.efectivo_desde, hoyDe());
    if (!o.motivo) fail(400, 'Di el motivo del cambio programado');
  }
  const detalle = resumen(comp.cambios);
  if (requiereAprobacion || o.efectivo_desde) {
    const estado = requiereAprobacion ? ('pendiente' as const) : ('aprobado' as const);
    const [fila] = await db.batch([
      db
        .prepare(
          `INSERT INTO configuracion_cambios (organizacion_id, solicitado_por, motivo, peticion, resumen,
             requiere_aprobacion, efectivo_desde, estado, origen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
        )
        .bind(
          org.id,
          u.id,
          o.motivo,
          JSON.stringify(comp.peticion),
          detalle.slice(0, 500),
          requiereAprobacion ? 1 : 0,
          o.efectivo_desde,
          estado,
          o.origen,
        ),
      auditar(
        c,
        org,
        requiereAprobacion ? 'configuracion.solicitud' : 'configuracion.programada',
        `${detalle}${o.efectivo_desde ? ` (desde el ${o.efectivo_desde})` : ''}`,
        o.motivo,
      ),
      ...(requiereAprobacion
        ? sentenciasNotificar(db, {
            para: 'organizaciones.gestionar',
            tipo: 'alarma',
            texto: `${u.nombre} pide un cambio de riesgo en la configuración de ${org.nombre}: falta aprobarlo`,
            enlace: '/administracion',
            organizacion: org.id,
            salvo: u.id,
          })
        : []),
    ]);
    const id = Number((fila?.results?.[0] as { id?: number } | undefined)?.id);
    return { version: null, pendiente: { id, estado } };
  }
  await db.batch([
    ...sentenciasAplicar(db, org.id, comp, { autor: u.id, origen: o.origen, motivo: o.motivo }),
    auditar(c, org, 'organizacion.configuracion', detalle, o.motivo),
  ]);
  return { version: await ultimaVersion(db, org.id), pendiente: null };
}

/** El motivo, la fecha de efecto y la versión esperada que pueden acompañar a un cambio. */
function opciones(b: { motivo?: unknown; efectivo_desde?: unknown }) {
  const efectivo = typeof b.efectivo_desde === 'string' && b.efectivo_desde.trim() ? b.efectivo_desde.trim() : null;
  return { motivo: optionalText(b.motivo, 300), efectivo_desde: efectivo };
}

/** Rechaza un cambio hecho sobre una configuración que otra persona ha cambiado entretanto. */
function comprobarVersionEsperada(esperada: unknown, actual: number): void {
  if (esperada === undefined || esperada === null) return;
  if (Number(esperada) !== actual)
    fail(409, 'Otra persona ha cambiado la configuración desde que la abriste. Vuelve a cargarla y repite el cambio.');
}

// ── Configuración ──────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Módulos y ajustes de la organización: lo que vale, si es suyo o heredado, de quién lo hereda, si es obligatorio
 * para las de debajo y si lo impone una de arriba (entonces aquí no se puede cambiar). Con la versión actual, para
 * mandarla de vuelta al cambiar y no pisar el cambio de otra persona.
 */
configuracion.get('/:id/configuracion', async (c) => {
  const { org, filas } = await administrada(c);
  const actual = await configuracionDe(c.env.DB, filas, org.id);
  const { mods, ajs } = actual;
  const nombreDe = (id: number | null) => (id === null ? null : (filas.find((o) => o.id === id)?.nombre ?? null));
  const monedas = await c.env.DB.prepare(
    'SELECT codigo, nombre FROM monedas WHERE activo = 1 OR codigo = ? ORDER BY codigo',
  )
    .bind(ajs.moneda.valor)
    .all<{ codigo: string; nombre: string }>();
  const opcionesMoneda = monedas.results.map((m) => ({ valor: m.codigo, nombre: `${m.codigo} · ${m.nombre}` }));
  const out: OpResponse<'getOrganizacionesByIdConfiguracion'> = {
    version: actual.version,
    aprobar_cambios_de_riesgo: ajs.aprobar_cambios_de_riesgo.valor === '1',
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
 * - Un cambio de riesgo pide `motivo`; si la organización lo pide, queda pendiente de aprobación (respuesta con
 *   `pendiente`). Con `efectivo_desde`, se aplica ese día.
 * - Con `version_esperada`, si otra persona ha cambiado la configuración entretanto, 409 y no se pisa nada.
 */
configuracion.put('/:id/configuracion', async (c) => {
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const b = await readOpBody<'putOrganizacionesByIdConfiguracion'>(c);
  const actual = await configuracionDe(db, filas, org.id);
  comprobarVersionEsperada(b.version_esperada, actual.version);
  const comp = await comprobarPeticion(db, filas, org, actual, b as Peticion, puedeTecnicos(c, org));
  const r = await solicitar(c, org, actual, comp, { ...opciones(b), origen: 'cambio' });
  return reply<'putOrganizacionesByIdConfiguracion'>(c, { ok: true, ...r });
});

// ── Versiones ─────────────────────────────────────────────────────────────────────────────────────────────────

interface FilaVersion {
  numero: number;
  creada: string;
  autor: string | null;
  origen: string;
  motivo: string;
  estado: string;
  cambios: string;
}

const leerCambios = (json: string): Diferencia[] => {
  try {
    const v = JSON.parse(json) as unknown;
    return Array.isArray(v) ? (v as Diferencia[]) : [];
  } catch {
    return [];
  }
};

/** Las versiones de la configuración, de la más reciente a la más antigua, con lo que cambió en cada una. */
configuracion.get('/:id/configuracion/versiones', async (c) => {
  const { org } = await administrada(c);
  const { results } = await c.env.DB.prepare(
    `SELECT v.numero, v.creada, u.nombre AS autor, v.origen, v.motivo, v.estado, v.cambios
     FROM configuracion_versiones v LEFT JOIN usuarios u ON u.id = v.autor_id
     WHERE v.organizacion_id = ? ORDER BY v.numero DESC LIMIT 200`,
  )
    .bind(org.id)
    .all<FilaVersion>();
  return reply<'getOrganizacionesByIdConfiguracionVersiones'>(
    c,
    results.map((v) => ({
      numero: v.numero,
      creada: v.creada,
      autor: v.autor,
      origen: v.origen as 'cambio',
      motivo: v.motivo,
      cambios: leerCambios(v.cambios),
    })),
  );
});

async function versionDe(db: D1Database, orgId: number, numero: number): Promise<EstadoConfiguracion> {
  const v = await db
    .prepare('SELECT estado FROM configuracion_versiones WHERE organizacion_id = ? AND numero = ?')
    .bind(orgId, numero)
    .first<{ estado: string }>();
  if (!v) fail(404, `No hay versión ${numero}`);
  return leerEstado(v.estado);
}

/**
 * Lo que cambia entre dos versiones (de `desde` a `hasta`). Sin `hasta`, lo que cambiaría de cómo está ahora a la
 * versión `desde`: lo que haría restaurarla.
 */
configuracion.get('/:id/configuracion/versiones/comparar', async (c) => {
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const desde = Number(c.req.query('desde'));
  if (!Number.isInteger(desde) || desde < 1) fail(400, 'Di la versión desde la que comparar');
  const hastaQ = c.req.query('hasta');
  const a = await versionDe(db, org.id, desde);
  // Sin `hasta`, de cómo está ahora a la versión: lo que haría restaurarla.
  const [antes, despues] =
    hastaQ === undefined || hastaQ === ''
      ? [(await configuracionDe(db, filas, org.id)).propio, a]
      : [a, await versionDe(db, org.id, Number(hastaQ))];
  return reply<'getOrganizacionesByIdConfiguracionVersionesComparar'>(c, { diferencias: diferencias(antes, despues) });
});

/**
 * Restaura una versión: vuelve a poner en la organización lo que tenía entonces. Es un cambio más (crea una versión
 * nueva, no borra ninguna) y pasa por las mismas comprobaciones; pide motivo siempre.
 */
configuracion.post('/:id/configuracion/versiones/:numero/restaurar', async (c) => {
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const b = await readOpBody<'postOrganizacionesByIdConfiguracionVersionesByNumeroRestaurar'>(c);
  const numero = param(c, 'numero');
  const motivo = text(b.motivo, 'el motivo de la restauración', 300);
  const destino = await versionDe(db, org.id, numero);
  const actual = await configuracionDe(db, filas, org.id);
  comprobarVersionEsperada(b.version_esperada, actual.version);
  const peticion = peticionHacia(actual.propio, destino);
  const comp = await comprobarPeticion(db, filas, org, actual, peticion, puedeTecnicos(c, org));
  const r = await solicitar(c, org, actual, comp, { motivo, efectivo_desde: null, origen: 'restauracion' });
  return reply<'postOrganizacionesByIdConfiguracionVersionesByNumeroRestaurar'>(c, { ok: true, ...r });
});

// ── Cambios pendientes y programados ─────────────────────────────────────────────────────────────────────────

interface FilaCambio {
  id: number;
  organizacion_id: number;
  solicitado_por: number;
  solicitante: string | null;
  solicitado: string;
  motivo: string;
  peticion: string;
  resumen: string;
  requiere_aprobacion: number;
  efectivo_desde: string | null;
  estado: EstadoCambio;
  origen: Exclude<Origen, 'programado'>;
  revisor: string | null;
  revisado: string | null;
  nota: string;
  aplicado: string | null;
}

const SELECT_CAMBIO = `SELECT k.id, k.organizacion_id, k.solicitado_por, s.nombre AS solicitante, k.solicitado, k.motivo,
    k.peticion, k.resumen, k.requiere_aprobacion, k.efectivo_desde, k.estado, k.origen, r.nombre AS revisor, k.revisado,
    k.nota, k.aplicado
  FROM configuracion_cambios k JOIN usuarios s ON s.id = k.solicitado_por LEFT JOIN usuarios r ON r.id = k.revisado_por`;

/** Los cambios de la configuración pendientes, programados y los ya resueltos (los 100 últimos). */
configuracion.get('/:id/configuracion/cambios', async (c) => {
  const { org } = await administrada(c);
  const { results } = await c.env.DB.prepare(
    `${SELECT_CAMBIO} WHERE k.organizacion_id = ?
     ORDER BY CASE WHEN k.estado IN ('pendiente', 'aprobado') THEN 0 ELSE 1 END, k.id DESC LIMIT 100`,
  )
    .bind(org.id)
    .all<FilaCambio>();
  const u = c.get('user');
  return reply<'getOrganizacionesByIdConfiguracionCambios'>(
    c,
    results.map((k) => ({
      id: k.id,
      solicitante: k.solicitante ?? '',
      solicitado: k.solicitado,
      motivo: k.motivo,
      resumen: k.resumen,
      origen: k.origen,
      requiere_aprobacion: Boolean(k.requiere_aprobacion),
      efectivo_desde: k.efectivo_desde,
      estado: k.estado,
      revisor: k.revisor,
      revisado: k.revisado,
      nota: k.nota,
      aplicado: k.aplicado,
      propio: k.solicitado_por === u.id,
    })),
  );
});

async function cambioDe(c: C, org: Fila): Promise<FilaCambio> {
  const k = await c.env.DB.prepare(`${SELECT_CAMBIO} WHERE k.id = ? AND k.organizacion_id = ?`)
    .bind(param(c, 'cambio'), org.id)
    .first<FilaCambio>();
  if (!k) fail(404, 'Ese cambio no existe');
  return k;
}

/**
 * Aplica un cambio guardado (aprobado, o programado y ya en su fecha). Lo vuelve a comprobar contra cómo está ahora la
 * configuración; si ya no se puede, lo deja «fallido» con el motivo y no toca nada. Lo usan la aprobación y la tarea
 * programada.
 */
async function aplicarGuardado(
  db: D1Database,
  k: FilaCambio,
  quien: { id: number | null; apunte: (accion: string, detalle: string) => D1PreparedStatement },
): Promise<{ ok: true; version: number } | { ok: false; error: string }> {
  const filas = await todas(db);
  const org = filas.find((o) => o.id === k.organizacion_id);
  const ahora = nowStamp();
  const fallar = async (error: string) => {
    await db.batch([
      db
        .prepare(
          `UPDATE configuracion_cambios SET estado = 'fallido', nota = ?, aplicado = ?
           WHERE id = ? AND estado IN ('pendiente', 'aprobado')`,
        )
        .bind(error.slice(0, 300), ahora, k.id),
      quien.apunte('configuracion.fallo', `Cambio ${k.id}: ${error}`),
    ]);
    return { ok: false as const, error };
  };
  if (!org || org.estado === 'eliminada') return fallar('La organización ya no existe');
  const actual = await configuracionDe(db, filas, org.id);
  let comp: Comprobada;
  try {
    // Los parámetros técnicos ya se comprobaron al pedirlo.
    comp = await comprobarPeticion(db, filas, org, actual, JSON.parse(k.peticion) as Peticion, true);
  } catch (e) {
    if (e instanceof ApiException) return fallar(e.message);
    throw e;
  }
  await db.batch([
    db.prepare(`UPDATE configuracion_cambios SET estado = 'aplicado', aplicado = ? WHERE id = ?`).bind(ahora, k.id),
    ...sentenciasAplicar(db, org.id, comp, {
      autor: k.solicitado_por,
      origen: k.efectivo_desde ? 'programado' : k.origen,
      motivo: k.motivo,
    }),
    db
      .prepare(
        `UPDATE configuracion_cambios SET version_id = (SELECT MAX(id) FROM configuracion_versiones
           WHERE organizacion_id = ?) WHERE id = ?`,
      )
      .bind(org.id, k.id),
    quien.apunte('organizacion.configuracion', `${resumen(comp.cambios)} (cambio ${k.id})`),
  ]);
  return { ok: true, version: await ultimaVersion(db, org.id) };
}

/**
 * Aprueba un cambio pendiente. Lo aprueba otra persona distinta de quien lo pidió. Si no tiene fecha de efecto, o ya
 * ha llegado, se aplica en el momento; si no, queda aprobado y lo aplica la tarea programada ese día.
 */
configuracion.post('/:id/configuracion/cambios/:cambio/aprobar', async (c) => {
  const db = c.env.DB;
  const { org } = await administrada(c);
  const k = await cambioDe(c, org);
  const u = c.get('user');
  const b = await readOpBody<'postOrganizacionesByIdConfiguracionCambiosByCambioAprobar'>(c);
  if (k.estado !== 'pendiente') fail(409, 'Ese cambio ya no está pendiente de aprobación');
  comprobarRevisor(k.solicitado_por, u.id);
  const nota = optionalText(b.nota, 300);
  const marcar = await db.batch([
    db
      .prepare(
        `UPDATE configuracion_cambios SET estado = 'aprobado', revisado_por = ?, revisado = ?, nota = ?
         WHERE id = ? AND estado = 'pendiente'`,
      )
      .bind(u.id, nowStamp(), nota, k.id),
    auditar(c, org, 'configuracion.aprobacion', `Cambio ${k.id}: ${k.resumen}`, nota),
  ]);
  if (!marcar[0]?.meta.changes) fail(409, 'Ese cambio ya no está pendiente de aprobación');
  if (k.efectivo_desde && k.efectivo_desde > hoyDe())
    return reply<'postOrganizacionesByIdConfiguracionCambiosByCambioAprobar'>(c, {
      ok: true,
      estado: 'aprobado',
      version: null,
    });
  const r = await aplicarGuardado(db, k, {
    id: u.id,
    apunte: (accion, detalle) => auditar(c, org, accion, detalle, k.motivo),
  });
  if (!r.ok) fail(409, `No se ha podido aplicar: ${r.error}`);
  return reply<'postOrganizacionesByIdConfiguracionCambiosByCambioAprobar'>(c, {
    ok: true,
    estado: 'aplicado',
    version: r.version,
  });
});

/** Rechaza un cambio pendiente o programado, con motivo. Lo rechaza otra persona; quien lo pidió, lo anula. */
configuracion.post('/:id/configuracion/cambios/:cambio/rechazar', async (c) => {
  const db = c.env.DB;
  const { org } = await administrada(c);
  const k = await cambioDe(c, org);
  const u = c.get('user');
  const b = await readOpBody<'postOrganizacionesByIdConfiguracionCambiosByCambioRechazar'>(c);
  const propio = k.solicitado_por === u.id;
  const nota = propio ? optionalText(b.motivo, 300) : text(b.motivo, 'el motivo del rechazo', 300);
  if (!CAMBIO_ABIERTO.includes(k.estado)) fail(409, 'Ese cambio ya está resuelto');
  const estado: EstadoCambio = propio ? 'anulado' : 'rechazado';
  const r = await db.batch([
    db
      .prepare(
        `UPDATE configuracion_cambios SET estado = ?, revisado_por = ?, revisado = ?, nota = ?
         WHERE id = ? AND estado IN ('pendiente', 'aprobado')`,
      )
      .bind(estado, u.id, nowStamp(), nota, k.id),
    auditar(c, org, propio ? 'configuracion.anulacion' : 'configuracion.rechazo', `Cambio ${k.id}: ${k.resumen}`, nota),
  ]);
  if (!r[0]?.meta.changes) fail(409, 'Ese cambio ya está resuelto');
  return reply<'postOrganizacionesByIdConfiguracionCambiosByCambioRechazar'>(c, { ok: true, estado });
});

/**
 * Tarea programada: aplica los cambios aprobados cuya fecha de efecto ya ha llegado. Cada uno se vuelve a comprobar;
 * el que ya no se puede aplicar queda «fallido», con el motivo, sin tocar nada. Apunta como «sistema».
 */
export async function aplicarCambiosProgramados(db: D1Database, hoy: string): Promise<number> {
  const { results } = await db
    .prepare(`${SELECT_CAMBIO} WHERE k.estado = 'aprobado' AND k.efectivo_desde <= ? ORDER BY k.id LIMIT 50`)
    .bind(hoy)
    .all<FilaCambio>();
  let aplicados = 0;
  for (const k of results) {
    const r = await aplicarGuardado(db, k, {
      id: null,
      apunte: (accion, detalle) =>
        sentenciaAuditoria(db, {
          organizacion_id: k.organizacion_id,
          usuario_id: null,
          accion,
          detalle,
          motivo: k.motivo,
          modulo: 'organizaciones',
          objeto: `organizacion:${k.organizacion_id}`,
          iniciador: 'sistema',
        }),
    });
    if (r.ok) aplicados++;
  }
  return aplicados;
}

// ── Plantillas ───────────────────────────────────────────────────────────────────────────────────────────────

interface FilaPlantilla {
  id: number;
  organizacion_id: number;
  nombre: string;
  descripcion: string;
  contenido: string;
  autor: string | null;
  creada: string;
}

/** Las plantillas que se pueden usar en una organización: las suyas y las de las de arriba. */
async function plantillasPara(db: D1Database, filas: Fila[], orgId: number): Promise<FilaPlantilla[]> {
  const ids = new Set(cadena(filas, orgId).map((o) => o.id));
  const { results } = await db
    .prepare(
      `SELECT p.id, p.organizacion_id, p.nombre, p.descripcion, p.contenido, u.nombre AS autor, p.creada
       FROM plantillas_configuracion p LEFT JOIN usuarios u ON u.id = p.creada_por
       WHERE p.activa = 1 ORDER BY p.nombre`,
    )
    .all<FilaPlantilla>();
  return results.filter((p) => ids.has(p.organizacion_id));
}

async function plantillaDe(c: C, filas: Fila[], org: Fila): Promise<FilaPlantilla> {
  const p = (await plantillasPara(c.env.DB, filas, org.id)).find((x) => x.id === param(c, 'plantilla'));
  if (!p) fail(404, 'Esa plantilla no existe');
  return p;
}

/**
 * Lo que haría aplicar una plantilla en una organización: lo que cambia y lo que se deja fuera porque lo impone una
 * organización de arriba. Lo que la plantilla no trae se queda como está.
 */
function vistaPrevia(filas: Fila[], actual: Actual, p: FilaPlantilla) {
  const nombreDe = (id: number | null) => (id === null ? '' : (filas.find((o) => o.id === id)?.nombre ?? ''));
  const contenido = leerEstado(p.contenido);
  const omitidos: { clave: string; nombre: string; motivo: string }[] = [];
  for (const m of Object.keys(contenido.modulos) as Modulo[])
    if (actual.mods[m].impuesto_por !== null) {
      omitidos.push({
        clave: m,
        nombre: MODULOS[m].nombre,
        motivo: `Lo impone ${nombreDe(actual.mods[m].impuesto_por)}`,
      });
      delete contenido.modulos[m];
    }
  for (const k of Object.keys(contenido.ajustes) as ClaveAjuste[])
    if (actual.ajs[k].impuesto_por !== null) {
      omitidos.push({
        clave: k,
        nombre: AJUSTES[k].nombre,
        motivo: `Lo impone ${nombreDe(actual.ajs[k].impuesto_por)}`,
      });
      delete contenido.ajustes[k];
    }
  const peticion = peticionHacia(actual.propio, contenido, true);
  return { peticion, diferencias: diferencias(actual.propio, aplicarPeticion(actual.propio, peticion)), omitidos };
}

/** Las plantillas de configuración que se pueden usar en esta organización. */
configuracion.get('/:id/configuracion/plantillas', async (c) => {
  const { org, filas } = await administrada(c);
  const nombreDe = (id: number) => filas.find((o) => o.id === id)?.nombre ?? '';
  const lista = await plantillasPara(c.env.DB, filas, org.id);
  return reply<'getOrganizacionesByIdConfiguracionPlantillas'>(
    c,
    lista.map((p) => {
      const e = leerEstado(p.contenido);
      return {
        id: p.id,
        nombre: p.nombre,
        descripcion: p.descripcion,
        de: nombreDe(p.organizacion_id),
        propia: p.organizacion_id === org.id,
        autor: p.autor,
        creada: p.creada,
        elementos: Object.keys(e.modulos).length + Object.keys(e.ajustes).length,
      };
    }),
  );
});

/** Guarda lo puesto en esta organización como plantilla, para usarla en ella y en las de debajo. */
configuracion.post('/:id/configuracion/plantillas', async (c) => {
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const b = await readOpBody<'postOrganizacionesByIdConfiguracionPlantillas'>(c);
  const nombre = text(b.nombre, 'el nombre de la plantilla', 80);
  const descripcion = optionalText(b.descripcion, 300);
  const { propio } = await configuracionDe(db, filas, org.id);
  if (!Object.keys(propio.modulos).length && !Object.keys(propio.ajustes).length)
    fail(409, 'Esta organización no tiene nada puesto: todo lo hereda. No hay nada que guardar como plantilla.');
  const existe = await db
    .prepare('SELECT 1 FROM plantillas_configuracion WHERE organizacion_id = ? AND nombre = ?')
    .bind(org.id, nombre)
    .first();
  if (existe) fail(409, 'Ya hay una plantilla con ese nombre en esta organización');
  const [fila] = await db.batch([
    db
      .prepare(
        `INSERT INTO plantillas_configuracion (organizacion_id, nombre, descripcion, contenido, creada_por)
         VALUES (?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(org.id, nombre, descripcion, JSON.stringify(propio), c.get('user').id),
    auditar(c, org, 'configuracion.plantilla', `Guardó la plantilla «${nombre}»`),
  ]);
  const id = Number((fila?.results?.[0] as { id?: number } | undefined)?.id);
  return reply<'postOrganizacionesByIdConfiguracionPlantillas'>(c, { id }, 201);
});

/** Lo que cambiaría al aplicar la plantilla aquí, para revisarlo antes. */
configuracion.get('/:id/configuracion/plantillas/:plantilla/diferencias', async (c) => {
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const p = await plantillaDe(c, filas, org);
  const { diferencias: d, omitidos } = vistaPrevia(filas, await configuracionDe(db, filas, org.id), p);
  return reply<'getOrganizacionesByIdConfiguracionPlantillasByPlantillaDiferencias'>(c, { diferencias: d, omitidos });
});

/**
 * Aplica una plantilla: pone sus valores en esta organización (menos lo que impone una de arriba) y deja lo demás
 * como está. Es un cambio más: pide motivo, crea una versión y, si es de riesgo, puede quedar pendiente.
 */
configuracion.post('/:id/configuracion/plantillas/:plantilla/aplicar', async (c) => {
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const p = await plantillaDe(c, filas, org);
  const b = await readOpBody<'postOrganizacionesByIdConfiguracionPlantillasByPlantillaAplicar'>(c);
  const motivo = optionalText(b.motivo, 300) || `Plantilla «${p.nombre}»`;
  const actual = await configuracionDe(db, filas, org.id);
  comprobarVersionEsperada(b.version_esperada, actual.version);
  const { peticion } = vistaPrevia(filas, actual, p);
  const comp = await comprobarPeticion(db, filas, org, actual, peticion, puedeTecnicos(c, org));
  const r = await solicitar(c, org, actual, comp, { motivo, efectivo_desde: null, origen: 'plantilla' });
  return reply<'postOrganizacionesByIdConfiguracionPlantillasByPlantillaAplicar'>(c, { ok: true, ...r });
});

/** Archiva una plantilla (deja de ofrecerse; no se borra). Solo desde la organización que la guardó. */
configuracion.post('/:id/configuracion/plantillas/:plantilla/archivar', async (c) => {
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const p = await plantillaDe(c, filas, org);
  if (p.organizacion_id !== org.id) fail(403, 'Una plantilla solo se archiva desde la organización que la guardó');
  await db.batch([
    db.prepare('UPDATE plantillas_configuracion SET activa = 0 WHERE id = ?').bind(p.id),
    auditar(c, org, 'configuracion.plantilla', `Archivó la plantilla «${p.nombre}»`),
  ]);
  return reply<'postOrganizacionesByIdConfiguracionPlantillasByPlantillaArchivar'>(c, { ok: true });
});
