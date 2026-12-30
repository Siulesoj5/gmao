import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, nowStamp, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { cambioDeContador, horasDesdeContador, horasDeUso } from '../domain/reglas.ts';
import { fechaEfectiva } from '../domain/vida.ts';
import { buscarActivo } from './d1-repo.ts';
import { sentenciaEvento } from './vida.ts';

/** Las horas de cada máquina: apuntarlas, corregirlas y cambiar su cuentahoras (ADR 0028). Se monta en /api/activos. */
export const uso = new Hono<AppEnv>();
uso.use('*', conPermiso('activos.ver'));

const hoy = () => nowStamp().slice(0, 10);
const redondear = (n: number) => Math.round(n * 100) / 100;
/** Si dos personas apuntan a la vez, la segunda se entera en vez de sumar dos veces lo mismo. */
const mismasHoras = (db: D1Database, a: { id: number; horas_uso: number; contador_desfase: number }) =>
  exigir(
    db,
    'EXISTS (SELECT 1 FROM activos WHERE id = ? AND horas_uso = ? AND contador_desfase = ?)',
    a.id,
    a.horas_uso,
    a.contador_desfase,
  );

/** Los últimos apuntes, con las horas que valen ahora si se han corregido. */
uso.get('/:id/usos', async (c) => {
  const a = await buscarActivo(c.env.DB, param(c), c.get('user'));
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.fecha, u.horas AS apuntadas,
       ROUND(u.horas + COALESCE((SELECT SUM(k.horas) FROM usos k WHERE k.corrige_id = u.id), 0), 2) AS horas,
       COALESCE((SELECT k.motivo FROM usos k WHERE k.corrige_id = u.id ORDER BY k.id DESC LIMIT 1), '') AS correccion,
       u.lectura, u.trabajo, p.nombre AS persona
     FROM usos u LEFT JOIN usuarios p ON p.id = u.usuario_id
     WHERE u.activo_id = ? AND u.corrige_id IS NULL ORDER BY u.id DESC LIMIT 20`,
  )
    .bind(a.id)
    .all<{
      id: number;
      fecha: string;
      apuntadas: number;
      horas: number;
      correccion: string;
      lectura: number | null;
      trabajo: string;
      persona: string | null;
    }>();
  return reply<'getActivosByIdUsos'>(c, results);
});

/** Apunta horas de funcionamiento (y la práctica o el trabajo hecho). Suma al contador de horas del activo. */
uso.post('/:id/uso', async (c) => {
  requirePermiso(c, 'uso.registrar');
  const db = c.env.DB;
  const activo = await buscarActivo(db, param(c), c.get('user'));
  const b = await readOpBody<'postActivosByIdUso'>(c);
  // O las horas de esta sesión, o lo que marca el contador de horas de la máquina.
  const lectura = optionalNumber(b.lectura_contador, 'Lectura del contador', 0, 10_000_000);
  const horas =
    lectura === null
      ? horasDeUso(b.horas)
      : horasDesdeContador(lectura, redondear(activo.horas_uso - activo.contador_desfase));
  const fecha = b.fecha === undefined ? hoy() : (isoDate(b.fecha) ?? fail(400, 'Fecha no válida'));
  await db.batch([
    ...(lectura === null ? [] : [mismasHoras(db, activo)]),
    db
      .prepare('INSERT INTO usos (activo_id, usuario_id, fecha, horas, trabajo, lectura) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(activo.id, c.get('user').id, fecha, horas, optionalText(b.trabajo, 200), lectura),
    db.prepare('UPDATE activos SET horas_uso = ROUND(horas_uso + ?, 2) WHERE id = ?').bind(horas, activo.id),
  ]);
  return reply<'postActivosByIdUso'>(c, { ok: true }, 201);
});

/**
 * Corrige un apunte: el original se queda y se añade otro con la diferencia, el mismo día. Dice cuántos planes por horas
 * tiene la máquina, porque su próxima vez cambia. Las órdenes hechas no se tocan.
 */
uso.post('/:id/usos/:uso/corregir', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const n = param(c, 'uso');
  const original = await db
    .prepare(
      `SELECT u.fecha, u.horas + COALESCE((SELECT SUM(k.horas) FROM usos k WHERE k.corrige_id = u.id), 0) AS horas
       FROM usos u WHERE u.id = ? AND u.activo_id = ? AND u.corrige_id IS NULL`,
    )
    .bind(n, a.id)
    .first<{ fecha: string; horas: number }>();
  if (!original) return fail(404, 'Ese apunte no existe');
  const b = await readOpBody<'postActivosByIdUsosByUsoCorregir'>(c);
  const buenas = optionalNumber(b.horas, 'Horas', 0, 10_000) ?? fail(400, 'Faltan las horas buenas');
  const motivo = text(b.motivo, 'el motivo', 300);
  const diferencia = redondear(buenas - original.horas);
  if (diferencia === 0) fail(400, 'Son las horas que ya había');
  const total = redondear(a.horas_uso + diferencia);
  const x = await db
    .prepare(
      `SELECT (SELECT MAX(MAX(horas_montaje, COALESCE(horas_desmontaje, 0))) FROM componentes WHERE activo_id = ?1) AS pieza,
         (SELECT COUNT(*) FROM planes WHERE activo_id = ?1 AND activo = 1
           AND (frecuencia_tipo = 'horas' OR cada_horas IS NOT NULL)) AS planes`,
    )
    .bind(a.id)
    .first<{ pieza: number | null; planes: number }>();
  if (total < (x?.pieza ?? 0))
    fail(409, `Hay una pieza montada o quitada con ${x!.pieza!.toLocaleString('es-ES')} h: corrige antes sus horas`);
  if (total < 0) fail(409, 'La máquina se quedaría con menos de cero horas');
  await db.batch([
    mismasHoras(db, a),
    db
      .prepare('INSERT INTO usos (activo_id, usuario_id, fecha, horas, corrige_id, motivo) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(a.id, c.get('user').id, original.fecha, diferencia, n, motivo),
    db.prepare('UPDATE activos SET horas_uso = ? WHERE id = ?').bind(total, a.id),
    auditar(c, {
      accion: 'activo.horas',
      objeto: `activo:${a.id}`,
      detalle: `${a.codigo}, ${original.fecha}: de ${redondear(original.horas)} h a ${buenas} h`,
      motivo,
    }),
  ]);
  return reply<'postActivosByIdUsosByUsoCorregir'>(c, { horas_uso: total, planes: x?.planes ?? 0 });
});

/** Le han puesto otro cuentahoras, o ha vuelto a cero. Las horas de la máquina siguen: solo cambia lo que marca. */
uso.post('/:id/contador', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const b = await readOpBody<'postActivosByIdContador'>(c);
  const motivo = text(b.motivo, 'el motivo', 300);
  const fecha = fechaEfectiva(b.fecha, hoy());
  const marcaba = redondear(a.horas_uso - a.contador_desfase);
  const r = cambioDeContador(b.final, b.inicial, marcaba, a.horas_uso);
  await db.batch([
    mismasHoras(db, a),
    ...(r.sumar
      ? [
          db
            .prepare(
              'INSERT INTO usos (activo_id, usuario_id, fecha, horas, trabajo, lectura) VALUES (?, ?, ?, ?, ?, ?)',
            )
            .bind(a.id, c.get('user').id, fecha, r.sumar, 'Hasta cambiar el cuentahoras', r.final),
        ]
      : []),
    db.prepare('UPDATE activos SET horas_uso = ?, contador_desfase = ? WHERE id = ?').bind(r.horas, r.desfase, a.id),
    sentenciaEvento(c, a.id, {
      tipo: 'contador',
      fecha,
      antes: `${r.final.toLocaleString('es-ES')} h`,
      despues: `${r.inicial.toLocaleString('es-ES')} h`,
      motivo,
    }),
    auditar(c, {
      accion: 'activo.contador',
      objeto: `activo:${a.id}`,
      detalle: `${a.codigo}: marcaba ${r.final} h y ahora ${r.inicial} h`,
      motivo,
    }),
  ]);
  return reply<'postActivosByIdContador'>(c, { ok: true });
});
