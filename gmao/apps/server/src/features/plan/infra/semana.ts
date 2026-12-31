import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, optionalText } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { calendarioDe } from '../../calendario/infra/http.ts';
import type { Estado } from '../../ordenes/domain/estados.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { acuerdoQueVale, diaEn, lunesDe, porcentaje, resultado } from '../domain/semana.ts';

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
         p.nombre AS persona
       FROM semana_ordenes x JOIN ordenes o ON o.id = x.orden_id JOIN activos a ON a.id = o.activo_id
         LEFT JOIN usuarios p ON p.id = x.persona_id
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
    }>();
  const ordenes = results.map(({ fin, ...o }) => {
    const dia = fin && diaEn(zona, fin);
    return { ...o, fin: dia, resultado: resultado({ estado: o.estado, fin: dia }, domingo) };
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

/** Guarda lo que hay puesto para esa semana. Cada orden tiene que tener persona y horas. */
semana.post('/', async (c) => {
  const b = await readOpBody<'postPlanSemana'>(c);
  const lunes = lunesDe(isoDate(b.dia) ?? fail(400, 'Falta el día'));
  const domingo = sumarDias(lunes, 6);
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  if (domingo < diaEn(await zonaDe(db, org), new Date().toISOString().slice(0, 19)))
    fail(409, 'Esa semana ya ha pasado');
  const { results } = await db
    .prepare(
      `SELECT o.id, o.fecha_programada AS fecha, o.asignado_id AS persona, o.horas_estimadas AS horas
       FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera') AND o.fecha_programada BETWEEN ? AND ?
         AND ${filtroActivos(u)} ORDER BY o.id`,
    )
    .bind(lunes, domingo)
    .all<{ id: number; fecha: string; persona: number | null; horas: number | null }>();
  if (!results.length) fail(409, 'No hay ninguna orden puesta esa semana');
  const sinDatos = results.filter((o) => !o.persona || o.horas === null).map((o) => o.id);
  if (sinDatos.length)
    fail(
      409,
      `Falta la persona o las horas en ${sinDatos.length === 1 ? 'la orden' : 'las órdenes'} ${sinDatos.join(', ')}`,
    );
  const ultima = await db
    .prepare('SELECT COALESCE(MAX(id), 0) AS id FROM semanas_acordadas WHERE organizacion_id = ? AND lunes = ?')
    .bind(org, lunes)
    .first<{ id: number }>();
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
      .bind(org, lunes, optionalText(b.nota, 300), u.id),
    db
      .prepare(
        `INSERT INTO semana_ordenes (semana_id, orden_id, fecha, persona_id, horas)
         SELECT (SELECT MAX(id) FROM semanas_acordadas), value ->> 'id', value ->> 'fecha', value ->> 'persona',
           value ->> 'horas' FROM json_each(?)`,
      )
      .bind(JSON.stringify(results)),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'plan.acordar_semana', modulo: 'plan', objeto: `semana:${lunes}` },
      detalle: `Semana del ${lunes}: ${results.length} órdenes`,
    }),
  ]);
  return reply<'postPlanSemana'>(c, { ordenes: results.length }, 201);
});
