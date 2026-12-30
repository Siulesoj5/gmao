import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { tiene } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalNumber, text } from '../../../shared/http.ts';
import { COLUMNAS_OCULTAS } from '../../datos/domain/definiciones.ts';
import { dentroDe } from '../domain/arbol.ts';
import {
  comprobarInicio,
  conservarHasta,
  faltaParaEliminar,
  type FilaCierre,
  MAX_DIAS_CONSERVACION,
  type PasoCierre,
  pasosCierre,
  type Pendientes,
} from '../domain/cierre.ts';
import type { EstadoOrganizacion } from '../domain/estados.ts';
import { administrada, auditar, type Fila } from './comun.ts';
import { comprobarConservacion } from '../domain/retencion.ts';
import { politicasDe } from './retencion.ts';

type C = Context<AppEnv>;

/**
 * Cierre de una organización (ADR 0044): empezarlo, revocar sus accesos, parar sus integraciones, autorizar y
 * descargar la exportación de sus datos y ver qué falta para eliminarla. Cada paso toca solo filas de esta
 * organización. Se monta en /api/organizaciones, como las demás rutas de organizaciones.
 */
export const cierre = new Hono<AppEnv>();

const hoy = () => nowStamp().slice(0, 10);
const DIAS_POR_DEFECTO = 365;
/** Filas como mucho por tabla en la exportación; si hay más, se dice. */
const MAX_FILAS_EXPORTACION = 5000;

type FilaCierreCompleta = FilaCierre & {
  iniciado_por: string | null;
  exportacion_autorizada_por: string | null;
  exportacion_motivo: string;
};

async function leerCierre(db: D1Database, id: number): Promise<FilaCierreCompleta | null> {
  return db
    .prepare(
      `SELECT c.iniciado, c.motivo, c.conservar_hasta, c.accesos_revocados, c.integraciones_paradas,
         c.exportacion_autorizada, c.exportado, c.exportacion_motivo, i.nombre AS iniciado_por,
         a.nombre AS exportacion_autorizada_por
       FROM cierres c LEFT JOIN usuarios i ON i.id = c.iniciado_por
       LEFT JOIN usuarios a ON a.id = c.exportacion_autorizada_por
       WHERE c.organizacion_id = ?`,
    )
    .bind(id)
    .first<FilaCierreCompleta>();
}

// Lo que cuenta como acceso abierto y como integración activa de la organización. Las mismas condiciones sirven para
// contar lo pendiente y para revocarlo, así lo que se ve y lo que se hace no van por separado.
const RELACIONES = "organizacion_id = ?1 AND estado = 'activa'";
const PERSONAS = "organizacion_id = ?1 AND tecnica = 0 AND estado_cuenta = 'activa'";
const INVITACIONES = "organizacion_id = ?1 AND estado = 'pendiente'";
const DELEGACIONES = 'organizacion_id = ?1 AND revocada IS NULL AND hasta > ?2';
const SOPORTE = "organizacion_id = ?1 AND estado IN ('solicitado', 'autorizado')";
const TECNICAS = "organizacion_id = ?1 AND tecnica = 1 AND estado_cuenta = 'activa'";
const LLAVES =
  'revocada IS NULL AND usuario_id IN (SELECT id FROM usuarios WHERE organizacion_id = ?1 AND tecnica = 1)';

/** Lo que sigue abierto en la organización. */
export async function pendientes(db: D1Database, id: number): Promise<Pendientes> {
  const fila = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM relaciones WHERE ${RELACIONES})
            + (SELECT COUNT(*) FROM usuarios WHERE ${PERSONAS})
            + (SELECT COUNT(*) FROM invitaciones WHERE ${INVITACIONES})
            + (SELECT COUNT(*) FROM delegaciones WHERE ${DELEGACIONES})
            + (SELECT COUNT(*) FROM accesos_soporte WHERE ${SOPORTE}) AS accesos,
              (SELECT COUNT(*) FROM usuarios WHERE ${TECNICAS})
            + (SELECT COUNT(*) FROM credenciales_tecnicas WHERE ${LLAVES}) AS integraciones`,
    )
    .bind(id, nowStamp())
    .first<Pendientes>();
  return { accesos: Number(fila?.accesos ?? 0), integraciones: Number(fila?.integraciones ?? 0) };
}

/** Los pasos del cierre, o null si no se ha empezado. */
export async function pasosDe(db: D1Database, org: Pick<Fila, 'id' | 'estado'>): Promise<PasoCierre[] | null> {
  const c = await leerCierre(db, org.id);
  return c ? pasosCierre(org.estado, c, await pendientes(db, org.id), hoy()) : null;
}

/** Quién autoriza exportar: quien administra la organización de arriba; arriba del todo, quien gestiona derechos. */
const puedeAutorizar = (c: C, org: Fila) => {
  const u = c.get('user');
  return org.padre_id !== null ? u.administra.includes(org.padre_id) : tiene(u, 'derechos.gestionar');
};

async function empezado(c: C) {
  const { org, filas } = await administrada(c);
  const fila = await leerCierre(c.env.DB, org.id);
  if (!fila) fail(409, 'Antes hay que empezar el cierre');
  return { org, filas, fila };
}

/** Cómo va el cierre: los pasos, lo que se conserva siempre y si se puede eliminar. */
cierre.get('/:id/cierre', async (c) => {
  const db = c.env.DB;
  const { org } = await administrada(c);
  const fila = await leerCierre(db, org.id);
  const pasos = fila ? pasosCierre(org.estado, fila, await pendientes(db, org.id), hoy()) : null;
  const evidencia = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM auditoria WHERE organizacion_id = ?1) AS auditoria,
              (SELECT COUNT(*) FROM documentos WHERE organizacion_id = ?1) AS documentos`,
    )
    .bind(org.id)
    .first<{ auditoria: number; documentos: number }>();
  return reply<'getOrganizacionesByIdCierre'>(c, {
    estado: org.estado,
    cierre: fila,
    pasos: pasos ?? [],
    evidencia: { auditoria: evidencia?.auditoria ?? 0, documentos: evidencia?.documentos ?? 0 },
    puede_autorizar: puedeAutorizar(c, org),
    falta_para_eliminar: faltaParaEliminar(pasos),
  });
});

/**
 * Empieza el cierre: pasa la organización a «en baja» (si no lo estaba) y fija hasta cuándo se conservan sus datos.
 * No se empieza si alguna de debajo sigue en uso ni en la organización a la que pertenece quien lo pide.
 */
cierre.post('/:id/cierre', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const { org, filas } = await administrada(c);
  const b = await readOpBody<'postOrganizacionesByIdCierre'>(c);
  const motivo = text(b.motivo, 'el motivo del cierre', 300);
  const dias =
    optionalNumber(b.dias_conservacion, 'Días de conservación', 0, MAX_DIAS_CONSERVACION) ?? DIAS_POR_DEFECTO;
  if (dentroDe(filas, u.organizacion_id, org.id)) fail(409, 'No puedes cerrar la organización a la que perteneces');
  if (await leerCierre(db, org.id)) fail(409, 'El cierre de esta organización ya está empezado');
  comprobarConservacion(Math.round(dias), await politicasDe(db, org.id));
  const enUso = (e: EstadoOrganizacion) => e !== 'baja' && e !== 'archivada' && e !== 'eliminada';
  comprobarInicio(
    org.estado,
    filas.filter((o) => o.padre_id === org.id && enUso(o.estado)).map((o) => o.nombre),
  );
  const hasta = conservarHasta(hoy(), Math.round(dias));
  const stmts: D1PreparedStatement[] = [
    db
      .prepare('INSERT INTO cierres (organizacion_id, iniciado_por, motivo, conservar_hasta) VALUES (?, ?, ?, ?)')
      .bind(org.id, u.id, motivo, hasta),
    auditar(c, org, 'cierre.inicio', `Cierre empezado; se conserva hasta el ${hasta}`, motivo),
  ];
  if (org.estado !== 'baja')
    stmts.push(
      db
        .prepare("UPDATE organizaciones SET estado = 'baja', estado_desde = ?, version = version + 1 WHERE id = ?")
        .bind(nowStamp(), org.id),
      auditar(c, org, 'organizacion.estado', `${org.estado} → baja: ${motivo}`, motivo),
    );
  await db.batch(stmts);
  return reply<'postOrganizacionesByIdCierre'>(c, { ok: true, conservar_hasta: hasta }, 201);
});

/**
 * Revoca los accesos: da de baja sus relaciones, suspende las cuentas de su gente y cierra sus sesiones, y revoca las
 * invitaciones pendientes, las delegaciones vigentes y los accesos del soporte. Solo de esta organización: quien
 * es de otra conserva lo suyo allí.
 */
cierre.post('/:id/cierre/revocar-accesos', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const { org } = await empezado(c);
  const ahora = nowStamp();
  const antes = await pendientes(db, org.id);
  await db.batch([
    db.prepare(`DELETE FROM sesiones WHERE usuario_id IN (SELECT id FROM usuarios WHERE ${PERSONAS})`).bind(org.id),
    db.prepare(`UPDATE relaciones SET estado = 'baja', baja = ?2 WHERE ${RELACIONES}`).bind(org.id, ahora),
    db.prepare(`UPDATE usuarios SET activo = 0, estado_cuenta = 'suspendida' WHERE ${PERSONAS}`).bind(org.id),
    db.prepare(`UPDATE invitaciones SET estado = 'revocada' WHERE ${INVITACIONES}`).bind(org.id),
    db
      .prepare(`UPDATE delegaciones SET revocada = ?2, revocada_por = ?3 WHERE ${DELEGACIONES}`)
      .bind(org.id, ahora, u.id),
    db
      .prepare(`UPDATE accesos_soporte SET estado = 'revocado', resuelto_por = ?2, resuelto = ?3 WHERE ${SOPORTE}`)
      .bind(org.id, u.id, ahora),
    db.prepare('UPDATE cierres SET accesos_revocados = ? WHERE organizacion_id = ?').bind(ahora, org.id),
    auditar(c, org, 'cierre.accesos', `Revocados ${antes.accesos} accesos`),
  ]);
  return reply<'postOrganizacionesByIdCierreRevocarAccesos'>(c, { ok: true, revocados: antes.accesos });
});

/** Para las integraciones: suspende sus cuentas técnicas, revoca sus llaves y cierra sus sesiones. */
cierre.post('/:id/cierre/parar-integraciones', async (c) => {
  const db = c.env.DB;
  const { org } = await empezado(c);
  const ahora = nowStamp();
  const antes = await pendientes(db, org.id);
  await db.batch([
    db
      .prepare(
        'DELETE FROM sesiones WHERE usuario_id IN (SELECT id FROM usuarios WHERE organizacion_id = ? AND tecnica = 1)',
      )
      .bind(org.id),
    db.prepare(`UPDATE credenciales_tecnicas SET revocada = ?2 WHERE ${LLAVES}`).bind(org.id, ahora),
    db.prepare(`UPDATE usuarios SET activo = 0, estado_cuenta = 'suspendida' WHERE ${TECNICAS}`).bind(org.id),
    db.prepare('UPDATE cierres SET integraciones_paradas = ? WHERE organizacion_id = ?').bind(ahora, org.id),
    auditar(c, org, 'cierre.integraciones', `Paradas ${antes.integraciones} cuentas técnicas y llaves`),
  ]);
  return reply<'postOrganizacionesByIdCierrePararIntegraciones'>(c, { ok: true, paradas: antes.integraciones });
});

/** Autoriza exportar sus datos. Lo hace quien administra la organización de arriba, con un motivo. */
cierre.post('/:id/cierre/autorizar-exportacion', async (c) => {
  const db = c.env.DB;
  const { org } = await empezado(c);
  if (!puedeAutorizar(c, org)) fail(403, 'La exportación la autoriza quien administra la organización de arriba');
  const b = await readOpBody<'postOrganizacionesByIdCierreAutorizarExportacion'>(c);
  const motivo = text(b.motivo, 'el motivo de la exportación', 300);
  await db.batch([
    db
      .prepare(
        `UPDATE cierres SET exportacion_autorizada = ?, exportacion_autorizada_por = ?, exportacion_motivo = ?
         WHERE organizacion_id = ?`,
      )
      .bind(nowStamp(), c.get('user').id, motivo, org.id),
    auditar(c, org, 'cierre.exportacion_autorizada', 'Exportación autorizada', motivo),
  ]);
  return reply<'postOrganizacionesByIdCierreAutorizarExportacion'>(c, { ok: true });
});

/**
 * Lo que se exporta: los datos de la organización, tabla a tabla. Las columnas internas (las mismas que no se enseñan
 * en las tablas maestras) no salen.
 */
const EXPORTACION: readonly { tabla: string; donde: string }[] = [
  { tabla: 'ubicaciones', donde: 'organizacion_id = ?1' },
  { tabla: 'activos', donde: 'organizacion_id = ?1' },
  { tabla: 'planes', donde: 'activo_id IN (SELECT id FROM activos WHERE organizacion_id = ?1)' },
  { tabla: 'ordenes', donde: 'activo_id IN (SELECT id FROM activos WHERE organizacion_id = ?1)' },
  { tabla: 'almacenes', donde: 'organizacion_id = ?1' },
  { tabla: 'pedidos', donde: 'organizacion_id = ?1' },
  { tabla: 'documentos', donde: 'organizacion_id = ?1' },
  { tabla: 'inventarios', donde: 'organizacion_id = ?1' },
];

/** Descarga la exportación, si está autorizada. Queda en la auditoría y en el cierre. */
cierre.get('/:id/cierre/exportacion', async (c) => {
  const db = c.env.DB;
  const { org, fila } = await empezado(c);
  if (!fila.exportacion_autorizada) fail(403, 'La exportación aún no está autorizada');
  const resultados = await db.batch(
    EXPORTACION.map((t) =>
      db
        .prepare(`SELECT * FROM ${t.tabla} WHERE ${t.donde} ORDER BY id LIMIT ${MAX_FILAS_EXPORTACION + 1}`)
        .bind(org.id),
    ),
  );
  const tablas = EXPORTACION.map((t, i) => {
    const ocultas = COLUMNAS_OCULTAS[t.tabla] ?? {};
    const filas = (resultados[i]?.results ?? []) as Record<string, unknown>[];
    return {
      tabla: t.tabla,
      completa: filas.length <= MAX_FILAS_EXPORTACION,
      filas: filas
        .slice(0, MAX_FILAS_EXPORTACION)
        .map((f) => Object.fromEntries(Object.entries(f).filter(([k]) => !Object.hasOwn(ocultas, k)))),
    };
  });
  const ahora = nowStamp();
  await db.batch([
    db.prepare('UPDATE cierres SET exportado = ? WHERE organizacion_id = ?').bind(ahora, org.id),
    auditar(c, org, 'cierre.exportacion', `Exportadas ${tablas.reduce((n, t) => n + t.filas.length, 0)} filas`),
  ]);
  return reply<'getOrganizacionesByIdCierreExportacion'>(c, {
    organizacion: { id: org.id, codigo: org.codigo, nombre: org.nombre },
    generada: ahora,
    tablas,
  });
});
