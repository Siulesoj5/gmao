import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requirePermiso, filtroActivos, orgDe } from '../../../shared/acceso.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { anotarCorreccion, correccionesDe, diaEnTexto, enTexto, RECIEN } from '../../../shared/correcciones.ts';
import { fail } from '../../../shared/errors.ts';
import {
  flag,
  isoDate,
  oneOf,
  optionalId,
  optionalInteger,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { buscarActivo } from '../../activos/infra/d1-repo.ts';
import { comprobarParaMedir, enDudaSql } from '../../instrumentos/infra/consultas.ts';
import { comprobarEspecialidad } from '../../maestros/infra/http.ts';
import { estadoPunto, nivel, pasa, type Sentido, sinMedirDesde, tendencia } from '../domain/condicion.ts';
import { medidasDeHoja } from './medidas-de-hoja.ts';
import { generarCondicionales, lecturasVigentes, lecturasVigentesDe } from './generar.ts';

export type Punto = OpResponse<'getPuntos'>[number];
export type PuntoBase = Omit<Punto, keyof ReturnType<typeof estadoPunto> | 'ultimas_medidas' | 'sin_medir_desde'> & {
  medido: string;
};

/** El día de la última medida de un punto `p`, valga o no para la tendencia. Sin ninguna, el día en que se creó. */
export const ULTIMA_MEDIDA = 'COALESCE((SELECT MAX(l.fecha) FROM lecturas l WHERE l.punto_id = p.id), date(p.creado))';

const hoy = () => new Date().toISOString().slice(0, 10);

/**
 * Puntos de medida del mantenimiento basado en la condición y predictivo (dentro del preventivo, UNE-EN 13306:2018
 * 7.4 y 7.5) y sus medidas. Se monta en /api/puntos.
 */
export const puntos = new Hono<AppEnv>();
puntos.use('*', conPermiso('preventivo.ver'));
puntos.route('/', medidasDeHoja);

export const COLUMNAS_PUNTO = `p.id, p.activo_id, a.codigo AS activo_codigo, a.nombre AS activo_nombre, p.elemento_id,
  CASE WHEN e.id IS NULL THEN NULL ELSE su.nombre || ' › ' || e.nombre END AS elemento, p.nombre, p.magnitud,
  m.nombre AS magnitud_nombre, m.unidad, p.sentido, p.valor_alerta, p.valor_alarma, p.frecuencia_dias,
  p.alerta_contraria, p.alarma_contraria, p.muestras, p.antelacion_dias, p.especialidad, p.instrucciones, p.activo,
  (SELECT o.id FROM ordenes o WHERE o.punto_id = p.id AND o.estado NOT IN ('terminada', 'cerrada', 'cancelada')
   ORDER BY o.id DESC LIMIT 1) AS orden_abierta, ${ULTIMA_MEDIDA} AS medido`;
export const DESDE_PUNTO = `FROM puntos_medida p JOIN activos a ON a.id = p.activo_id JOIN magnitudes m ON m.codigo = p.magnitud
  LEFT JOIN tax_elementos e ON e.id = p.elemento_id LEFT JOIN tax_subunidades su ON su.id = e.subunidad_id`;

/** Los puntos con su estado. Las medidas de todos se piden en una sola consulta. */
export async function conEstado(db: D1Database, puntos: readonly PuntoBase[]): Promise<Punto[]> {
  const porPunto = await lecturasVigentesDe(
    db,
    puntos.map((p) => p.id),
  );
  return puntos.map(({ medido, ...p }) => {
    const lecturas = porPunto.get(p.id) ?? [];
    const sin_medir_desde = p.activo ? sinMedirDesde(medido, p.frecuencia_dias, hoy()) : null;
    return {
      ...p,
      ...estadoPunto(p, lecturas, hoy()),
      sin_medir_desde,
      ultimas_medidas: lecturas.slice(-6).map((l) => l.valor),
    };
  });
}

puntos.get('/', async (c) => {
  const activoId = Number(c.req.query('activo_id')) || null;
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS_PUNTO} ${DESDE_PUNTO} WHERE ${filtroActivos(c.get('user'))} AND (? IS NULL OR p.activo_id = ?)
     ORDER BY a.codigo, p.nombre`,
  )
    .bind(activoId, activoId)
    .all<PuntoBase>();
  return reply<'getPuntos'>(c, await conEstado(c.env.DB, results));
});

async function buscarPunto(db: D1Database, id: number, u: SessionUser): Promise<PuntoBase> {
  return (
    (await db
      .prepare(`SELECT ${COLUMNAS_PUNTO} ${DESDE_PUNTO} WHERE p.id = ? AND ${filtroActivos(u)}`)
      .bind(id)
      .first<PuntoBase>()) ?? fail(404, 'Ese punto de medida no existe')
  );
}

/** Los límites de antes que valían ese día. Nada si ya eran los de ahora. */
const limitesEse = <L extends { hasta: string }>(antes: readonly L[], dia: string): L | undefined =>
  antes.find((x) => dia < x.hasta);

/** Un punto con todas sus medidas y la recta de tendencia (desde el último mantenimiento) para la gráfica. */
puntos.get('/:id', async (c) => {
  const db = c.env.DB;
  const [p] = (await conEstado(db, [await buscarPunto(db, param(c), c.get('user'))])) as [Punto];
  const [lecturas, vigentes, correcciones, antes] = await Promise.all([
    db
      .prepare(
        `SELECT l.id, l.fecha, l.valor, l.comentario, u.nombre AS usuario, l.usuario_id, l.instrumento_id,
           i.codigo AS instrumento, ${enDudaSql('lectura_id', 'l.id')} AS en_duda
         FROM lecturas l LEFT JOIN instrumentos i ON i.id = l.instrumento_id
         LEFT JOIN usuarios u ON u.id = l.usuario_id WHERE l.punto_id = ? ORDER BY l.fecha DESC, l.id DESC LIMIT 500`,
      )
      .bind(p.id)
      .all<OpResponse<'getPuntosById'>['lecturas'][number]>(),
    lecturasVigentes(db, p.id),
    correccionesDe(db, 'punto_id', p.id),
    db
      .prepare(
        `SELECT x.hasta, x.sentido, x.valor_alerta, x.valor_alarma, x.alerta_contraria,
           x.alarma_contraria, x.motivo, u.nombre AS usuario
         FROM punto_limites x LEFT JOIN usuarios u ON u.id = x.usuario_id WHERE x.punto_id = ? ORDER BY x.hasta, x.id`,
      )
      .bind(p.id)
      .all<OpResponse<'getPuntosById'>['limites_antes'][number]>(),
  ]);
  const r = tendencia(vigentes);
  return reply<'getPuntosById'>(c, {
    ...p,
    correcciones,
    limites_antes: antes.results,
    // Cada medida se juzga con los límites que había ese día.
    lecturas: lecturas.results.map((l) => ({
      ...l,
      nivel: nivel({ ...p, ...limitesEse(antes.results, l.fecha) }, l.valor),
    })),
    tendencia: r ? { origen: r.origen, a: r.a, b: r.b, desde: vigentes[0]!.fecha } : null,
  });
});

async function campos(db: D1Database, b: Record<string, unknown>, especialidadActual?: string) {
  const sentido = oneOf(b.sentido ?? 'sube', ['sube', 'baja'] as const, 'Sentido') as Sentido;
  const valor_alarma = optionalNumber(b.valor_alarma, 'Alarma', -1e9, 1e9) ?? fail(400, 'Falta el valor de alarma');
  const valor_alerta = optionalNumber(b.valor_alerta, 'Alerta', -1e9, 1e9);
  if (valor_alerta !== null && pasa(sentido, valor_alerta, valor_alarma) && valor_alerta !== valor_alarma) {
    fail(400, 'La alerta tiene que llegar antes que la alarma');
  }
  const alarma_contraria = optionalNumber(b.alarma_contraria, 'Alarma por el otro lado', -1e9, 1e9);
  const alerta_contraria = optionalNumber(b.alerta_contraria, 'Alerta por el otro lado', -1e9, 1e9);
  if (alerta_contraria !== null && alarma_contraria === null) fail(400, 'Falta la alarma por el otro lado');
  // De un lado al otro: alarma, alerta, lo normal, alerta y alarma, sin cruzarse.
  const lados = [alarma_contraria, alerta_contraria, valor_alerta, valor_alarma].filter((x) => x !== null);
  const sube = (x: number, y: number) => (sentido === 'sube' ? x <= y : x >= y);
  if (
    alarma_contraria !== null &&
    (!lados.every((x, i) => i === 0 || sube(lados[i - 1]!, x)) ||
      (alerta_contraria ?? alarma_contraria) === (valor_alerta ?? valor_alarma))
  )
    fail(400, 'Los límites de un lado se cruzan con los del otro');
  const magnitud = text(b.magnitud, 'la magnitud', 20);
  if (!(await db.prepare('SELECT 1 FROM magnitudes WHERE codigo = ?').bind(magnitud).first())) {
    fail(400, 'Esa magnitud no existe');
  }
  return {
    nombre: text(b.nombre, 'el nombre', 120),
    magnitud,
    elemento_id: optionalId(b.elemento_id, 'Elemento'),
    sentido,
    valor_alerta,
    valor_alarma,
    alerta_contraria,
    alarma_contraria,
    muestras: optionalInteger(b.muestras, 'Medidas seguidas', 1, 5) ?? 1,
    frecuencia_dias: optionalInteger(b.frecuencia_dias, 'Frecuencia', 1, 3650) ?? 30,
    antelacion_dias: optionalInteger(b.antelacion_dias, 'Antelación', 0, 3650) ?? 14,
    especialidad: await comprobarEspecialidad(db, b.especialidad, especialidadActual),
    instrucciones: optionalText(b.instrucciones, 4000),
    activo: flag(b.activo, true),
  };
}

/** El elemento, si lo hay, tiene que ser de la clase de equipo de la máquina. */
export async function comprobarElemento(db: D1Database, elementoId: number | null, activoId: number): Promise<void> {
  if (elementoId === null) return;
  const ok = await db
    .prepare(
      `SELECT 1 FROM tax_elementos e JOIN tax_subunidades s ON s.id = e.subunidad_id
       JOIN activos a ON a.clase_id = s.clase_id WHERE e.id = ? AND a.id = ?`,
    )
    .bind(elementoId, activoId)
    .first();
  if (!ok) fail(400, 'Ese elemento no es de la clase de equipo de esta máquina');
}

const COLS = [
  'nombre',
  'magnitud',
  'elemento_id',
  'sentido',
  'valor_alerta',
  'valor_alarma',
  'alerta_contraria',
  'alarma_contraria',
  'muestras',
  'frecuencia_dias',
  'antelacion_dias',
  'especialidad',
  'instrucciones',
  'activo',
] as const;

const LIMITES = ['sentido', 'valor_alerta', 'valor_alarma', 'alerta_contraria', 'alarma_contraria'] as const;

puntos.post('/', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const b = await readOpBody<'postPuntos'>(c);
  const activo = await buscarActivo(db, Number(b.activo_id) || fail(400, 'Elige la máquina'), c.get('user'));
  const f = await campos(db, b);
  await comprobarElemento(db, f.elemento_id, activo.id);
  const fila = await db
    .prepare(
      `INSERT INTO puntos_medida (activo_id, ${COLS.join(', ')}) VALUES (?, ${COLS.map(() => '?').join(', ')})
       RETURNING id`,
    )
    .bind(activo.id, ...COLS.map((k) => f[k]))
    .first<{ id: number }>();
  return reply<'postPuntos'>(c, { id: fila!.id }, 201);
});

puntos.put('/:id', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const p = await buscarPunto(db, param(c), c.get('user'));
  const b = await readOpBody<'putPuntosById'>(c);
  const f = await campos(db, b, p.especialidad);
  await comprobarElemento(db, f.elemento_id, p.activo_id);
  const medido = (await db.prepare('SELECT 1 FROM lecturas WHERE punto_id = ? LIMIT 1').bind(p.id).first()) !== null;
  if (medido && f.magnitud !== p.magnitud)
    fail(409, 'Ya tiene medidas en otra unidad: crea otro punto y da este de baja');
  // Cambiar los límites no cambia cómo estaba lo que ya se midió.
  const limites = medido && LIMITES.some((k) => f[k] !== p[k]);
  const motivo = limites ? text(b.motivo, 'por qué cambian los límites', 300) : '';
  await db.batch([
    exigir(
      db,
      `EXISTS (SELECT 1 FROM puntos_medida WHERE id = ? AND ${LIMITES.map((k) => `${k} IS ?`).join(' AND ')})`,
      p.id,
      ...LIMITES.map((k) => p[k]),
    ),
    ...(limites
      ? [
          db
            .prepare(
              `INSERT INTO punto_limites (punto_id, hasta, motivo, usuario_id, ${LIMITES.join(', ')})
               VALUES (?, ?, ?, ?, ${LIMITES.map(() => '?').join(', ')})`,
            )
            .bind(p.id, hoy(), motivo, c.get('user').id, ...LIMITES.map((k) => p[k])),
        ]
      : []),
    db
      .prepare(`UPDATE puntos_medida SET ${COLS.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .bind(...COLS.map((k) => f[k]), p.id),
  ]);
  return reply<'putPuntosById'>(c, { ok: true });
});

/**
 * Apuntar una medida. Si pasa de la alarma o la tendencia llega pronto a ella, la orden condicional o predictiva se
 * genera en el momento (sin esperar a la tarea programada).
 */
puntos.post('/:id/lecturas', async (c) => {
  requirePermiso(c, 'preventivo.medir');
  const db = c.env.DB;
  const p = await buscarPunto(db, param(c), c.get('user'));
  if (!p.activo) fail(409, 'Ese punto de medida está dado de baja');
  const b = await readOpBody<'postPuntosByIdLecturas'>(c);
  const valor = optionalNumber(b.valor, 'Valor', -1e9, 1e9) ?? fail(400, 'Falta el valor medido');
  const fecha = b.fecha === undefined ? hoy() : (isoDate(b.fecha) ?? fail(400, 'Fecha no válida'));
  if (fecha > hoy()) fail(400, 'La fecha no puede ser futura');
  const instrumento_id = optionalId(b.instrumento_id, 'Con qué se ha medido');
  await comprobarParaMedir(db, instrumento_id, orgDe(c.get('user')), p.magnitud, fecha);
  await db
    .prepare(
      'INSERT INTO lecturas (punto_id, fecha, valor, usuario_id, comentario, instrumento_id) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(p.id, fecha, valor, c.get('user').id, optionalText(b.comentario, 300), instrumento_id)
    .run();
  const creadas = await generarCondicionales(db, hoy(), p.id);
  const orden = creadas
    ? await db
        .prepare('SELECT id FROM ordenes WHERE punto_id = ? ORDER BY id DESC LIMIT 1')
        .bind(p.id)
        .first<{ id: number }>()
    : null;
  return reply<'postPuntosByIdLecturas'>(c, { nivel: nivel(p, valor), orden_id: orden?.id ?? null }, 201);
});

/** La orden abierta que salió de las medidas de ese punto, si la hay. */
const ordenDelPunto = (db: D1Database, punto: number) =>
  db
    .prepare(
      `SELECT id FROM ordenes WHERE punto_id = ? AND estado NOT IN ('terminada', 'cerrada', 'cancelada')
       ORDER BY id DESC LIMIT 1`,
    )
    .bind(punto)
    .first<{ id: number }>();

/**
 * Corregir una medida: queda lo que ponía y por qué se cambia. Las órdenes que salieron de ella no se tocan; si hay una
 * abierta se dice cuál, para que alguien la mire.
 */
puntos.put('/:id/lecturas/:lectura', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const p = await buscarPunto(db, param(c), c.get('user'));
  const b = await readOpBody<'putPuntosByIdLecturasByLectura'>(c);
  const l =
    (await db
      .prepare('SELECT id, fecha, valor FROM lecturas WHERE id = ? AND punto_id = ?')
      .bind(param(c, 'lectura'), p.id)
      .first<{ id: number; fecha: string; valor: number }>()) ?? fail(404, 'Esa medida no existe');
  const motivo = text(b.motivo, 'por qué se corrige', 300);
  const quitar = b.quitar === true;
  const valor = optionalNumber(b.valor, 'Valor', -1e9, 1e9) ?? l.valor;
  const fecha = b.fecha === undefined ? l.fecha : (isoDate(b.fecha) ?? fail(400, 'Fecha no válida'));
  if (fecha > hoy()) fail(400, 'La fecha no puede ser futura');
  const dice = (x: { valor: number; fecha: string }) => `${enTexto(x.valor)} ${p.unidad} el ${diaEnTexto(x.fecha)}`;
  const [antes, despues] = [dice(l), quitar ? null : dice({ valor, fecha })];
  if (antes === despues) fail(400, 'No has cambiado nada');
  await db.batch([
    exigir(db, 'EXISTS (SELECT 1 FROM lecturas WHERE id = ? AND valor = ? AND fecha = ?)', ...[l.id, l.valor, l.fecha]),
    anotarCorreccion(db, {
      ...{ tipo: 'medida', activo_id: p.activo_id, punto_id: p.id, antes, despues, motivo },
      usuario_id: c.get('user').id,
    }),
    quitar
      ? db.prepare('DELETE FROM lecturas WHERE id = ?').bind(l.id)
      : db.prepare('UPDATE lecturas SET valor = ?, fecha = ? WHERE id = ?').bind(valor, fecha, l.id),
  ]);
  // Con el valor bueno puede hacer falta una orden que antes no salía.
  await generarCondicionales(db, hoy(), p.id);
  return reply<'putPuntosByIdLecturasByLectura'>(c, { orden_id: (await ordenDelPunto(db, p.id))?.id ?? null });
});

/** Deshacer una medida que se acaba de apuntar. Pasado un rato se corrige, con su motivo. */
puntos.delete('/:id/lecturas/:lectura', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const p = await buscarPunto(db, param(c), c.get('user'));
  const r = await db
    .prepare(`DELETE FROM lecturas WHERE id = ? AND punto_id = ? AND ${RECIEN}`)
    .bind(param(c, 'lectura'), p.id)
    .run();
  if (!r.meta.changes) fail(409, 'Ya no se puede deshacer sin más: corrígela y di por qué');
  return reply<'deletePuntosByIdLecturasByLectura'>(c, { ok: true });
});
