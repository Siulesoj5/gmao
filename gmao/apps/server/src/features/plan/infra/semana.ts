import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, optionalId, optionalText, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { calendarioDe } from '../../calendario/infra/http.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import type { Estado } from '../../ordenes/domain/estados.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { avisosDeSemana, compromiso, diaDeControl, PIDE_RAZON } from '../domain/compromiso.ts';
import { acuerdoQueVale, diaEn, type Falta, lunesDe, porcentaje, resultado } from '../domain/semana.ts';
import { leerPlan } from './leer.ts';

/** Acordar la semana y ver si se cumple (ADR 0091). Se monta en /api/plan/semana. */
export const semana = new Hono<AppEnv>();

const zonaDe = async (db: D1Database, org: number) => (await calendarioDe(db, org))?.zona ?? 'Europe/Madrid';

semana.get('/', async (c) => {
  const lunes = lunesDe(isoDate(c.req.query('dia')) ?? fail(400, 'Falta el día'));
  const domingo = sumarDias(lunes, 6);
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const zona = await zonaDe(db, org);
  const [{ results: filas }, horas, { results: motivos }] = await Promise.all([
    db
      .prepare(
        `SELECT s.id, s.creada, s.nota, u.nombre AS usuario,
           (SELECT COUNT(*) FROM semana_ordenes x WHERE x.semana_id = s.id) AS ordenes
         FROM semanas_acordadas s LEFT JOIN usuarios u ON u.id = s.usuario_id
         WHERE s.organizacion_id = ? AND s.lunes = ? ORDER BY s.id`,
      )
      .bind(org, lunes)
      .all<{ id: number; creada: string; nota: string; usuario: string | null; ordenes: number }>(),
    db
      .prepare(
        `SELECT COALESCE(SUM(p.horas), 0) AS total,
           COALESCE(SUM(CASE WHEN o.tipo = 'correctiva' AND o.prioridad = 1 THEN p.horas END), 0) AS urgentes
         FROM orden_partes p JOIN ordenes o ON o.id = p.orden_id JOIN activos a ON a.id = o.activo_id
         WHERE p.fecha BETWEEN ? AND ? AND ${filtroActivos(u)}`,
      )
      .bind(lunes, domingo)
      .first<{ total: number; urgentes: number }>(),
    db
      .prepare(
        `SELECT m.nombre AS motivo, COUNT(*) AS n FROM orden_fechas x JOIN motivos_fecha m ON m.codigo = x.motivo
           JOIN ordenes o ON o.id = x.orden_id JOIN activos a ON a.id = o.activo_id
         WHERE (x.de BETWEEN ?1 AND ?2 OR x.a BETWEEN ?1 AND ?2) AND ${filtroActivos(u)}
         GROUP BY m.codigo ORDER BY n DESC, m.nombre`,
      )
      .bind(lunes, domingo)
      .all<{ motivo: string; n: number }>(),
  ]);
  const acuerdos = filas.map((a) => ({ ...a, dia: diaEn(zona, a.creada) }));
  const vale = acuerdoQueVale(acuerdos, lunes);
  const { results } = await db
    .prepare(
      `SELECT o.id, o.titulo, a.codigo AS activo_codigo, o.estado, o.fin, o.fecha_programada AS ahora, x.fecha, x.horas,
         p.nombre AS persona, x.condicion, x.control, r.nombre AS responsable, x.riesgo
       FROM semana_ordenes x JOIN ordenes o ON o.id = x.orden_id JOIN activos a ON a.id = o.activo_id
         LEFT JOIN usuarios p ON p.id = x.persona_id LEFT JOIN usuarios r ON r.id = x.responsable_id
       WHERE x.semana_id = ? AND ${filtroActivos(u)} ORDER BY x.fecha, o.id`,
    )
    .bind(vale?.id ?? 0)
    .all<{
      id: number;
      titulo: string;
      activo_codigo: string;
      estado: Estado;
      fin: string | null;
      ahora: string | null;
      fecha: string;
      horas: number;
      persona: string | null;
      condicion: string | null;
      control: string | null;
      responsable: string | null;
      riesgo: string;
    }>();
  const ordenes = results.map(({ fin, condicion, ...o }) => {
    const dia = fin && diaEn(zona, fin);
    const falta = condicion === null ? null : (condicion.split(',').filter(Boolean) as Falta[]);
    return { ...o, falta, fin: dia, resultado: resultado({ estado: o.estado, fin: dia }, domingo) };
  });
  const hechas = ordenes.filter((o) => o.resultado === 'hecha');
  return reply<'getPlanSemana'>(c, {
    lunes,
    acuerdos: filas.map((a) => ({ ...a, vale: a.id === vale?.id })),
    ordenes,
    hechas: hechas.length,
    en_su_dia: hechas.filter((o) => o.fin! <= o.fecha).length,
    cumplimiento: porcentaje(hechas.length, ordenes.length),
    horas: { total: horas!.total, urgentes: horas!.urgentes, parte: porcentaje(horas!.urgentes, horas!.total) },
    motivos,
  });
});

/** Lo que hay puesto esa semana, qué se puede prometer de cada orden y qué conviene mirar. */
async function antes(db: D1Database, u: SessionUser, dia: unknown) {
  const lunes = lunesDe(isoDate(dia) ?? fail(400, 'Falta el día'));
  const domingo = sumarDias(lunes, 6);
  const hoy = diaEn(await zonaDe(db, orgDe(u)), new Date().toISOString().slice(0, 19));
  if (domingo < hoy) fail(409, 'Esa semana ya ha pasado');
  const plan = await leerPlan(db, u, lunes, domingo);
  const puestas = plan.ordenes.filter((o) => o.fecha_programada !== null && o.fecha_programada >= lunes);
  const ordenes = puestas
    .map((o) => ({
      ...{ id: o.id, titulo: o.titulo, activo_codigo: o.activo_codigo, fecha: o.fecha_programada! },
      ...{ persona_id: o.asignado_id, horas: o.horas_estimadas, falta: o.falta, le_falta: o.le_falta },
      persona: plan.personas.find((p) => p.id === o.asignado_id)?.nombre ?? null,
      material_llega: o.material_llega,
      compromiso: compromiso(o.falta),
      control: diaDeControl(o.fecha_programada!, hoy),
    }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);
  const avisos = avisosDeSemana({ ordenes: puestas, personas: plan.personas, recuentos: plan.recuentos });
  return {
    lunes,
    ordenes,
    avisos,
    pide_razon: avisos.some((a) => PIDE_RAZON.includes(a.que)),
    personas: plan.personas.map(({ id, nombre }) => ({ id, nombre })),
  };
}

semana.get('/antes', async (c) =>
  reply<'getPlanSemanaAntes'>(c, await antes(c.env.DB, c.get('user'), c.req.query('dia'))),
);

const cuales = (l: readonly { id: number }[]) =>
  `${l.length === 1 ? 'la orden' : 'las órdenes'} ${l.map((o) => o.id).join(', ')}`;

/**
 * Guarda lo que hay puesto para esa semana. Cada orden tiene que tener persona y horas. Lo que no es seguro o no puede
 * hacer esa persona no se acuerda, y de lo que le falta algo se dice quién lo sigue, qué día se mira y qué pasa si no.
 */
semana.post('/', async (c) => {
  const b = await readOpBody<'postPlanSemana'>(c);
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const { lunes, ordenes, pide_razon } = await antes(db, u, b.dia);
  if (!ordenes.length) fail(409, 'No hay ninguna orden puesta esa semana');
  const sinDatos = ordenes.filter((o) => o.persona_id === null || o.horas === null);
  if (sinDatos.length) fail(409, `Falta la persona o las horas en ${cuales(sinDatos)}`);
  const no = ordenes.filter((o) => o.compromiso === 'no');
  if (no.length)
    fail(
      409,
      `No se puede acordar ${cuales(no)}: no es seguro o a quien la tiene le falta algo obligatorio. Cámbiala de día o de persona`,
    );
  const nota = optionalText(b.nota, 300);
  if (pide_razon && !nota) fail(400, 'Di por qué se acuerda así: hay plazos que se pasan o jornadas que no dan');
  const domingo = sumarDias(lunes, 6);
  const dichas = new Map((Array.isArray(b.condiciones) ? b.condiciones : []).map((x) => [x?.orden_id, x]));
  const filas: {
    id: number;
    fecha: string;
    persona: number | null;
    horas: number | null;
    condicion: string;
    control: string | null;
    responsable: number | null;
    riesgo: string;
  }[] = [];
  for (const o of ordenes) {
    const base = { id: o.id, fecha: o.fecha, persona: o.persona_id, horas: o.horas };
    if (o.compromiso === 'firme') {
      filas.push({ ...base, condicion: '', control: null, responsable: null, riesgo: '' });
      continue;
    }
    const x = dichas.get(o.id) ?? fail(400, `A la orden ${o.id} le falta algo: di quién lo sigue y qué día se mira`);
    const control = isoDate(x.control) ?? fail(400, `Falta el día para mirar la orden ${o.id}`);
    if (control > o.fecha || control > domingo) fail(400, `La orden ${o.id} hay que mirarla antes de hacerla`);
    const responsable =
      optionalId(x.responsable_id, 'Quién lo sigue') ?? fail(400, `Falta quién sigue la orden ${o.id}`);
    filas.push({
      ...{ ...base, condicion: o.falta.join(','), control, responsable },
      riesgo: text(x.riesgo, 'qué pasa si no llega', 300),
    });
  }
  const siguen = [...new Set(filas.map((f) => f.responsable).filter((r) => r !== null))];
  for (const r of siguen) await comprobarPersona(db, r, org);
  const ultima = await db
    .prepare('SELECT COALESCE(MAX(id), 0) AS id FROM semanas_acordadas WHERE organizacion_id = ? AND lunes = ?')
    .bind(org, lunes)
    .first<{ id: number }>();
  const firmes = filas.filter((f) => !f.condicion).length;
  await db.batch([
    // Si dos personas la acuerdan a la vez, vale la primera.
    exigir(
      db,
      '(SELECT COALESCE(MAX(id), 0) FROM semanas_acordadas WHERE organizacion_id = ? AND lunes = ?) = ?',
      org,
      lunes,
      ultima!.id,
    ),
    db
      .prepare('INSERT INTO semanas_acordadas (organizacion_id, lunes, nota, usuario_id) VALUES (?, ?, ?, ?)')
      .bind(org, lunes, nota, u.id),
    db
      .prepare(
        `INSERT INTO semana_ordenes
           (semana_id, orden_id, fecha, persona_id, horas, condicion, control, responsable_id, riesgo)
         SELECT (SELECT MAX(id) FROM semanas_acordadas), value ->> 'id', value ->> 'fecha', value ->> 'persona',
           value ->> 'horas', value ->> 'condicion', value ->> 'control', value ->> 'responsable', value ->> 'riesgo'
         FROM json_each(?)`,
      )
      .bind(JSON.stringify(filas)),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'plan.acordar_semana', modulo: 'plan', objeto: `semana:${lunes}` },
      detalle: `Semana del ${lunes}: ${firmes} firmes y ${filas.length - firmes} con condición`,
    }),
    ...siguen.flatMap((r) => {
      const suyas = filas.filter((f) => f.responsable === r);
      return sentenciasNotificar(db, {
        ...{ para: [r], organizacion: org, tipo: 'accion', salvo: u.id, enlace: `/ordenes/${suyas[0]!.id}` },
        texto: `Cuentan contigo para que ${suyas.length === 1 ? 'esté lista' : 'estén listas'} ${cuales(suyas)} la semana del ${lunes.split('-').reverse().join('/')}`,
      });
    }),
  ]);
  return reply<'postPlanSemana'>(c, { ordenes: filas.length, firmes }, 201);
});
