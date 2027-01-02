import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import { faltaAprobarGasto } from '../../ordenes/domain/externos.ts';
import { sePuedePasar } from '../domain/arrastre.ts';
import { gastoDelAnio } from './gasto.ts';
import { importeDe, leerAnio, sentenciasPonerPresupuesto } from './presupuestos.ts';

/**
 * Lo que se guarda del presupuesto para imprevistos, quién lo suelta y lo que pasa de un año al siguiente (ADR 0213). Se
 * monta en /api/costes.
 */
export const imprevistos = new Hono<AppEnv>();

type Salida = OpResponse<'getCostesImprevistos'>;
const r2 = (n: number) => Math.round(n * 100) / 100;
const SOLTADO = `COALESCE((SELECT SUM(importe) FROM presupuesto_liberaciones
  WHERE organizacion_id = ?1 AND anio = ?2 AND estado = 'vale'), 0)`;

/** Lo que está guardado y aún no se ha soltado: no se cuenta como libre. */
export async function guardadoParaImprevistos(db: D1Database, org: number, anio: number): Promise<number> {
  const x = await db
    .prepare(`SELECT importe - ${SOLTADO} AS n FROM presupuesto_imprevistos WHERE organizacion_id = ?1 AND anio = ?2`)
    .bind(org, anio)
    .first<{ n: number }>();
  return r2(Math.max(0, x?.n ?? 0));
}

/** Lo que sobró de un año ya acabado y lo que quedó encargado sin terminar. Nulo si ese año no tenía un total. */
async function sobraDe(db: D1Database, quien: SessionUser, deAnio: number) {
  const u = { ...quien, activos: null };
  const org = orgDe(u);
  if (deAnio >= Number(nowStamp().slice(0, 4))) return null;
  const presupuesto = await importeDe(db, org, deAnio, null);
  if (!presupuesto) return null;
  const ajustes = await ajustesDe(db, org);
  const [gasto, { results }] = await Promise.all([
    gastoDelAnio(db, u, deAnio),
    db
      .prepare(
        `SELECT o.ejecucion, o.presupuesto_externo, o.gasto_aprobado FROM ordenes o JOIN activos a ON a.id = o.activo_id
         WHERE o.ejecucion <> 'interna' AND o.presupuesto_externo > 0 AND o.gasto_rechazado IS NULL
           AND o.creada < ?1 AND COALESCE(o.gasto_aprobado, '') < ?1 AND ${filtroActivos(u)}
           AND (o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera')
             OR (o.estado IN ('terminada', 'cerrada') AND o.fin >= ?1))`,
      )
      .bind(`${deAnio + 1}-01-01`)
      .all<{ ejecucion: 'externa' | 'mixta'; presupuesto_externo: number; gasto_aprobado: string | null }>(),
  ]);
  const umbral = Number(ajustes.umbral_aprobacion_gasto) || 0;
  const encargado = r2(results.reduce((s, o) => s + (faltaAprobarGasto(o, umbral) ? 0 : o.presupuesto_externo), 0));
  const gastado = gasto.meses.reduce((s, m) => s + m.total, 0) + gasto.despues - gasto.recuperado;
  const sobro = r2(presupuesto - gastado);
  const todo = ajustes.pasar_todo_lo_que_sobra === '1';
  return { sobro, encargado, todo, como_mucho: sePuedePasar(sobro, encargado, todo) };
}

imprevistos.get('/imprevistos', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const anio = leerAnio(c.req.query('anio'));
  const [reserva, liberaciones, hecho] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT x.importe, x.dos_personas, x.motivo, p.nombre AS usuario, x.cambiado, round(${SOLTADO}, 2) AS soltado
         FROM presupuesto_imprevistos x LEFT JOIN usuarios p ON p.id = x.usuario_id
         WHERE x.organizacion_id = ?1 AND x.anio = ?2`,
      )
      .bind(org, anio),
    db
      .prepare(
        `SELECT x.id, a.codigo AS maquina, x.importe, x.motivo, x.estado, x.pedido_por AS pedido_por_id,
           p.nombre AS pedido_por, x.creado, d.nombre AS decidido_por, x.decidido, x.respuesta
         FROM presupuesto_liberaciones x LEFT JOIN activos a ON a.id = x.activo_id
           LEFT JOIN usuarios p ON p.id = x.pedido_por LEFT JOIN usuarios d ON d.id = x.decidido_por
         WHERE x.organizacion_id = ? AND x.anio = ? AND (x.activo_id IS NULL OR ${filtroActivos(u)})
         ORDER BY x.estado <> 'pedida', x.id DESC LIMIT 200`,
      )
      .bind(org, anio),
    db
      .prepare(
        `SELECT x.importe, x.sobraba, x.encargado, x.motivo, p.nombre AS usuario, x.creado FROM presupuesto_arrastres x
         LEFT JOIN usuarios p ON p.id = x.usuario_id WHERE x.organizacion_id = ? AND x.de_anio = ?`,
      )
      .bind(org, anio - 1),
  ]);
  const x = reserva!.results[0] as
    | (Omit<NonNullable<Salida['guardado']>, 'dos_personas' | 'libre'> & {
        dos_personas: number;
      })
    | undefined;
  const pasado = (hecho!.results[0] as unknown as Salida['pasado'] | undefined) ?? null;
  const puede = tiene(u, 'costes.gestionar') && !u.activos;
  return reply<'getCostesImprevistos'>(c, {
    guardado: x ? { ...x, dos_personas: Boolean(x.dos_personas), libre: r2(x.importe - x.soltado) } : null,
    liberaciones: liberaciones!.results as unknown as Salida['liberaciones'],
    pasado,
    // Son las cuentas de toda la empresa: solo para quien las lleva y las ve enteras.
    por_pasar: pasado || !puede ? null : await sobraDe(db, u, anio - 1),
  });
});

imprevistos.put('/imprevistos', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'putCostesImprevistos'>(c);
  const anio = leerAnio(b.anio);
  const importe = optionalNumber(b.importe, 'Importe', 0, 1e10) ?? fail(400, 'Falta cuánto se guarda');
  const motivo = text(b.motivo, 'por qué', 300);
  const total = await importeDe(db, org, anio, null);
  if (importe > 0 && !total) fail(409, 'Antes hay que poner el presupuesto total del año');
  if (importe > total) fail(400, 'No se puede guardar más que el presupuesto del año');
  const antes = await db
    .prepare('SELECT importe FROM presupuesto_imprevistos WHERE organizacion_id = ? AND anio = ?')
    .bind(org, anio)
    .first<number>('importe');
  await db.batch([
    db
      .prepare(
        `INSERT INTO presupuesto_imprevistos (organizacion_id, anio, importe, dos_personas, motivo, usuario_id)
         VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (organizacion_id, anio) DO UPDATE SET importe = excluded.importe,
           dos_personas = excluded.dos_personas, motivo = excluded.motivo, usuario_id = excluded.usuario_id,
           cambiado = datetime('now')`,
      )
      .bind(org, anio, importe, b.dos_personas ? 1 : 0, motivo, u.id),
    exigirQueLlegue(db, org, anio),
    auditar(c, {
      ...{ accion: 'costes.imprevistos', modulo: 'costes', objeto: `presupuesto:${anio}`, motivo },
      detalle: `${anio}: de ${antes ?? 0} € a ${importe} €`,
    }),
  ]);
  return reply<'putCostesImprevistos'>(c, { ok: true });
});

/** No se puede soltar más de lo guardado, ni guardar menos de lo que ya se ha soltado. */
const exigirQueLlegue = (db: D1Database, org: number, anio: number) =>
  exigir(
    db,
    `COALESCE((SELECT importe FROM presupuesto_imprevistos WHERE organizacion_id = ?1 AND anio = ?2), 0) + 0.001 >= ${SOLTADO}`,
    ...[org, anio],
  );

/** Al soltarlo para una máquina sube el presupuesto de esa máquina. El total del año no cambia. */
const alaMaquina = async (
  db: D1Database,
  x: { org: number; anio: number; activo: number | null; importe: number; motivo: string; quien: number },
) =>
  x.activo === null
    ? []
    : sentenciasPonerPresupuesto(db, { ...x, suma: x.importe, motivo: `De lo guardado para imprevistos: ${x.motivo}` });

/** Lo pide quien planifica los trabajos. Si lo pide quien los lleva y no hacen falta dos personas, se suelta ya. */
imprevistos.post('/imprevistos/liberaciones', async (c) => {
  requirePermiso(c, 'costes.ver');
  const u = c.get('user');
  if (!tiene(u, 'costes.gestionar')) requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const org = orgDe(u);
  const b = await readOpBody<'postCostesImprevistosLiberaciones'>(c);
  const anio = leerAnio(b.anio);
  const importe = optionalNumber(b.importe, 'Importe', 0.01, 1e10) ?? fail(400, 'Falta el importe');
  const activo = optionalId(b.activo_id, 'Máquina');
  const motivo = text(b.motivo, 'para qué', 300);
  const r =
    (await db
      .prepare('SELECT dos_personas FROM presupuesto_imprevistos WHERE organizacion_id = ? AND anio = ?')
      .bind(org, anio)
      .first<{ dos_personas: 0 | 1 }>()) ?? fail(409, 'No hay nada guardado para imprevistos ese año');
  if (
    activo !== null &&
    !(await db
      .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
      .bind(activo)
      .first())
  )
    fail(400, 'Esa máquina no existe');
  const libre = await guardadoParaImprevistos(db, org, anio);
  if (importe > libre) fail(409, `Solo quedan ${libre} € guardados`);
  const vale = tiene(u, 'costes.gestionar') && !r.dos_personas;
  const res = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO presupuesto_liberaciones (organizacion_id, anio, activo_id, importe, motivo, estado, pedido_por,
           decidido_por, decidido) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(
        ...[org, anio, activo, importe, motivo, vale ? 'vale' : 'pedida', u.id],
        ...[vale ? u.id : null, vale ? nowStamp() : null],
      ),
    exigirQueLlegue(db, org, anio),
    ...(vale ? await alaMaquina(db, { org, anio, activo, importe, motivo, quien: u.id }) : []),
    auditar(c, {
      ...{ accion: 'costes.soltar_imprevistos', modulo: 'costes', objeto: `presupuesto:${anio}`, motivo },
      detalle: `${anio}: ${importe} € ${vale ? 'soltados' : 'pedidos'}`,
    }),
    ...(vale
      ? []
      : sentenciasNotificar(db, {
          ...{ para: 'costes.gestionar', organizacion: org, salvo: u.id, tipo: 'compra' },
          texto: `${u.nombre} pide ${importe} € de lo guardado para imprevistos: ${motivo}`,
          enlace: '/costes',
        })),
  ]);
  return reply<'postCostesImprevistosLiberaciones'>(c, { id: res[0]!.results[0]!.id, vale }, 201);
});

imprevistos.post('/imprevistos/liberaciones/:id/decision', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const x =
    (await db
      .prepare(
        `SELECT x.id, x.anio, x.activo_id AS activo, x.importe, x.motivo, x.estado, x.pedido_por, r.dos_personas
         FROM presupuesto_liberaciones x
           LEFT JOIN presupuesto_imprevistos r ON r.organizacion_id = x.organizacion_id AND r.anio = x.anio
         WHERE x.id = ? AND x.organizacion_id = ?`,
      )
      .bind(param(c), org)
      .first<{
        id: number;
        anio: number;
        activo: number | null;
        importe: number;
        motivo: string;
        estado: string;
        pedido_por: number | null;
        dos_personas: 0 | 1 | null;
      }>()) ?? fail(404, 'Eso no existe');
  const b = await readOpBody<'postCostesImprevistosLiberacionesByIdDecision'>(c);
  const respuesta = b.vale ? optionalText(b.respuesta, 300) : text(b.respuesta, 'por qué no', 300);
  if (x.estado !== 'pedida') fail(409, 'Ya está decidido');
  if (b.vale && x.dos_personas && x.pedido_por === u.id)
    fail(403, 'Hacen falta dos personas: lo tiene que dar por bueno otra');
  const libre = await guardadoParaImprevistos(db, org, x.anio);
  if (b.vale && x.importe > libre) fail(409, `Solo quedan ${libre} € guardados`);
  await db.batch([
    exigir(db, "(SELECT estado FROM presupuesto_liberaciones WHERE id = ?) = 'pedida'", x.id),
    db
      .prepare(
        'UPDATE presupuesto_liberaciones SET estado = ?, decidido_por = ?, decidido = ?, respuesta = ? WHERE id = ?',
      )
      .bind(b.vale ? 'vale' : 'rechazada', u.id, nowStamp(), respuesta, x.id),
    exigirQueLlegue(db, org, x.anio),
    ...(b.vale ? await alaMaquina(db, { ...x, org, quien: u.id }) : []),
    auditar(c, {
      ...{ accion: 'costes.soltar_imprevistos', modulo: 'costes', objeto: `presupuesto:${x.anio}` },
      detalle: `${x.anio}: ${x.importe} € ${b.vale ? 'soltados' : 'no aceptados'}`,
      motivo: respuesta || x.motivo,
    }),
    ...(x.pedido_por === null
      ? []
      : sentenciasNotificar(db, {
          ...{ para: [x.pedido_por], salvo: u.id, tipo: 'compra' },
          texto: b.vale
            ? `Ya puedes contar con ${x.importe} € de lo guardado para imprevistos`
            : `No se sueltan los ${x.importe} € que pediste: ${respuesta}`,
          enlace: '/costes',
        })),
  ]);
  return reply<'postCostesImprevistosLiberacionesByIdDecision'>(c, { ok: true });
});

/** Pasar al año siguiente parte de lo que sobró: baja el presupuesto de uno y sube el del otro. Una vez por año. */
imprevistos.post('/arrastre', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  if (u.activos) fail(403, 'Solo ves algunas máquinas, y esto es de toda la empresa');
  const org = orgDe(u);
  const b = await readOpBody<'postCostesArrastre'>(c);
  const de = leerAnio(b.de_anio);
  const importe = optionalNumber(b.importe, 'Importe', 0.01, 1e10) ?? fail(400, 'Falta el importe');
  const motivo = text(b.motivo, 'por qué', 300);
  const s = (await sobraDe(db, u, de)) ?? fail(409, 'Ese año no ha acabado o no tenía un presupuesto total');
  if (importe > s.como_mucho) fail(409, `Como mucho se pueden pasar ${s.como_mucho} €`);
  if (!(await importeDe(db, org, de + 1, null))) fail(409, `Antes hay que poner el presupuesto total de ${de + 1}`);
  const comun = { org, activo: null, quien: u.id };
  await db.batch([
    exigir(
      db,
      'NOT EXISTS (SELECT 1 FROM presupuesto_arrastres WHERE organizacion_id = ? AND de_anio = ?)',
      ...[org, de],
    ),
    db
      .prepare(
        `INSERT INTO presupuesto_arrastres (organizacion_id, de_anio, importe, sobraba, encargado, motivo, usuario_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(org, de, importe, s.sobro, s.encargado, motivo, u.id),
    ...(await sentenciasPonerPresupuesto(db, {
      ...{ ...comun, anio: de, suma: -importe, motivo: `Pasa a ${de + 1}: ${motivo}` },
    })),
    ...(await sentenciasPonerPresupuesto(db, {
      ...{ ...comun, anio: de + 1, suma: importe, motivo: `Viene de ${de}: ${motivo}` },
    })),
    auditar(c, {
      ...{ accion: 'costes.pasar_de_anio', modulo: 'costes', objeto: `presupuesto:${de + 1}`, motivo },
      detalle: `${importe} € de ${de} a ${de + 1}`,
    }),
  ]);
  return reply<'postCostesArrastre'>(c, { ok: true }, 201);
});
