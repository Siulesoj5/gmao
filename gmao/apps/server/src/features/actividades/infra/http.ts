import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, oneOf, optionalInteger, optionalNumber, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';

/**
 * Reuniones y otras tareas que no son de ninguna máquina (ADR 0183). Quien planifica las apunta a cualquiera; los demás,
 * solo las suyas. El plan descuenta esas horas. Se monta en /api/actividades.
 */
export const actividades = new Hono<AppEnv>();
actividades.use('*', async (c, next) => {
  if (!tiene(c.get('user'), 'ordenes.planificar')) requirePermiso(c, 'ordenes.ejecutar');
  await next();
});

type R = OpResponse<'getActividades'>;
type Fila = Omit<R['actividades'][number], 'personas' | 'siguen' | 'suya'> & {
  persona_id: number;
  persona: string;
  siguen: 0 | 1;
  mia: 0 | 1;
};
const hoy = () => new Date().toISOString().slice(0, 10);

actividades.get('/', async (c) => {
  const u = c.get('user');
  const org = orgDe(u);
  const mes = c.req.query('mes') ?? hoy().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) fail(400, 'Mes no válido');
  const todas = tiene(u, 'ordenes.planificar');
  const [filas, tipos] = await c.env.DB.batch<Record<string, unknown>>([
    c.env.DB.prepare(
      `SELECT x.id, x.serie, x.dia, x.tipo, t.nombre AS tipo_nombre, x.nombre, x.horas, x.usuario_id AS persona_id,
         p.nombre AS persona, x.creado_por_id IS ?4 AS mia,
         EXISTS (SELECT 1 FROM actividades y WHERE y.serie = x.serie AND y.dia > x.dia) AS siguen
       FROM actividades x JOIN tipos_actividad t ON t.codigo = x.tipo JOIN usuarios p ON p.id = x.usuario_id
       WHERE x.organizacion_id = ?1 AND x.dia BETWEEN ?2 || '-01' AND ?2 || '-31' AND (?3 = 1 OR x.usuario_id = ?4)
       ORDER BY x.dia, x.serie, p.nombre LIMIT 5000`,
    ).bind(org, mes, todas ? 1 : 0, u.id),
    c.env.DB.prepare('SELECT codigo, nombre FROM tipos_actividad WHERE activo = 1 ORDER BY nombre'),
  ]);
  const juntas = new Map<string, R['actividades'][number]>();
  for (const { persona_id, persona, mia, siguen, ...x } of filas!.results as unknown as Fila[]) {
    const clave = `${x.serie} ${x.dia}`;
    const a = juntas.get(clave) ?? { ...x, siguen: siguen === 1, suya: todas || mia === 1, personas: [] };
    a.personas.push({ id: persona_id, nombre: persona });
    juntas.set(clave, a);
  }
  return reply<'getActividades'>(c, {
    todas,
    tipos: tipos!.results as R['tipos'],
    actividades: [...juntas.values()],
  });
});

actividades.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postActividades'>(c);
  const personas = [...new Set(Array.isArray(b.personas) ? b.personas.map(Number) : [])];
  if (!personas.length || personas.length > 200) fail(400, 'Elige quién');
  if (!tiene(u, 'ordenes.planificar') && personas.some((p) => p !== u.id))
    fail(403, 'Solo puedes apuntar tus propias tareas');
  const nombre = text(b.nombre, 'qué es', 100);
  const dia = isoDate(b.dia) ?? fail(400, 'Pon el día');
  const horas = optionalNumber(b.horas, 'Horas', 0.1, 24) ?? fail(400, 'Pon cuántas horas');
  const semanas = optionalInteger(b.semanas, 'Semanas', 1, 52) ?? 1;
  const tipo = text(b.tipo, 'el tipo', 20);
  const dias = JSON.stringify(Array.from({ length: semanas }, (_, i) => sumarDias(dia, i * 7)));
  const quienes = JSON.stringify(personas);
  const existe = `EXISTS (SELECT 1 FROM tipos_actividad WHERE codigo = ? AND activo = 1)`;
  const estan = `(SELECT COUNT(DISTINCT p.id) FROM json_each(?) j JOIN usuarios p ON p.id = j.value
    JOIN relaciones r ON r.usuario_id = p.id WHERE p.activo = 1 AND r.organizacion_id = ? AND r.estado = 'activa'
      AND (r.hasta IS NULL OR r.hasta > datetime('now'))) = ?`;
  // Con lo que ya tiene apuntado, nadie pasa de las horas que tiene un día.
  const caben = `NOT EXISTS (SELECT 1 FROM actividades WHERE usuario_id IN (SELECT value FROM json_each(?))
    AND dia IN (SELECT value FROM json_each(?)) GROUP BY usuario_id, dia HAVING SUM(horas) + ? > 24)`;
  const ok = (await db
    .prepare(`SELECT ${existe} AS existe, ${estan} AS estan, ${caben} AS caben`)
    .bind(tipo, quienes, org, personas.length, quienes, dias, horas)
    .first<{ existe: 0 | 1; estan: 0 | 1; caben: 0 | 1 }>())!;
  if (!ok.existe) fail(400, 'Ese tipo no existe o está dado de baja');
  if (!ok.estan) fail(400, 'Alguna de esas personas no existe o está dada de baja');
  if (!ok.caben) fail(409, 'Alguien tendría más de 24 horas apuntadas el mismo día');
  await db.batch([
    exigir(db, caben, quienes, dias, horas),
    db
      .prepare(
        `INSERT INTO actividades (organizacion_id, usuario_id, tipo, nombre, dia, horas, serie, creado_por_id)
         SELECT ?1, p.value, ?2, ?3, d.value, ?4, ?5, ?6 FROM json_each(?7) d, json_each(?8) p`,
      )
      .bind(org, tipo, nombre, horas, crypto.randomUUID(), u.id, dias, quienes),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'actividad.alta', objeto: 'actividades' },
      detalle: `${nombre}, ${dia}, ${horas} h${semanas > 1 ? `, ${semanas} semanas` : ''}`,
    }),
  ]);
  return reply<'postActividades'>(c, { ok: true }, 201);
});

/** Se quita la de ese día, para todos, o esa y las de después si se repetía. Quien no planifica, solo las que puso él. */
actividades.delete('/:id', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const cuales = oneOf(c.req.query('cuales') ?? 'esta', ['esta', 'siguientes'], 'Cuáles');
  const x =
    (await db
      .prepare('SELECT serie, dia, nombre, creado_por_id FROM actividades WHERE id = ? AND organizacion_id = ?')
      .bind(param(c), org)
      .first<{ serie: string; dia: string; nombre: string; creado_por_id: number | null }>()) ??
    fail(404, 'Esa tarea no existe');
  if (!tiene(u, 'ordenes.planificar') && x.creado_por_id !== u.id)
    fail(403, 'Esa tarea la apuntó otra persona: pide que la quite');
  await db.batch([
    db
      .prepare(
        `DELETE FROM actividades WHERE serie = ? AND organizacion_id = ? AND dia ${cuales === 'esta' ? '=' : '>='} ?`,
      )
      .bind(x.serie, org, x.dia),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'actividad.baja', objeto: 'actividades' },
      detalle: `${x.nombre}, ${x.dia}${cuales === 'esta' ? '' : ' y las siguientes'}`,
    }),
  ]);
  return reply<'deleteActividadesById'>(c, { ok: true });
});
