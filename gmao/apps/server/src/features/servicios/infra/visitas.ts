import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  oneOf,
  optionalDate,
  optionalId,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { exigirPapeles, faltaEmpresa, faltaPersona } from '../../proveedores/infra/papeles.ts';
import { homologacionVigente } from '../../proveedores/domain/homologacion.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { apuntar, encargando, proveedorDe } from './comun.ts';

/** Cuándo viene el proveedor de una orden y si se acepta su trabajo. Se monta en /api/ordenes. */
export const visitas = new Hono<AppEnv>();

type Servicios = OpResponse<'getOrdenesByIdServicios'>;
type Visita = Servicios['visitas'][number];
type Fila = Omit<Visita, 'avisos' | 'cambios' | 'personas'> & {
  homologado: 0 | 1;
  homologado_hasta: string | null;
  ausente: 0 | 1;
  sin_papeles: 0 | 1;
  sin_personas: 0 | 1;
};

const VISITAS = `SELECT x.id, x.orden_id, x.proveedor_id, p.nombre AS proveedor, x.dia, x.hora, x.horas, x.primer_dia,
  x.responsable_id, r.nombre AS responsable, x.estado, x.nota, x.motivo, p.homologado, p.homologado_hasta,
  EXISTS (SELECT 1 FROM ausencias s WHERE s.usuario_id = x.responsable_id AND x.dia BETWEEN s.desde AND s.hasta)
    AS ausente, ${faltaEmpresa('a.organizacion_id', 'x.proveedor_id', 'x.dia')} AS sin_papeles,
  ${faltaPersona('a.organizacion_id', 'x.id', 'x.dia')} AS sin_personas
  FROM visitas_proveedor x JOIN ordenes o ON o.id = x.orden_id JOIN activos a ON a.id = o.activo_id
  JOIN proveedores p ON p.id = x.proveedor_id LEFT JOIN usuarios r ON r.id = x.responsable_id`;

/** Lo que puede hacer que la visita no salga bien. Solo de las que aún no han pasado. */
function conAvisos(f: Fila): Omit<Visita, 'cambios' | 'personas'> {
  const { homologado, homologado_hasta, ausente, sin_papeles, sin_personas, ...x } = f;
  const viva = x.estado === 'propuesta' || x.estado === 'confirmada';
  const avisos: Visita['avisos'] = [];
  if (viva && !homologacionVigente({ homologado, homologado_hasta }, x.dia)) avisos.push('homologacion');
  if (viva && ausente) avisos.push('ausente');
  if (viva && sin_papeles) avisos.push('papeles');
  if (viva && sin_personas) avisos.push('personas');
  return { ...x, avisos };
}

export async function visitasDe(db: D1Database, orden: number): Promise<Visita[]> {
  const [filas, cambios, gente] = await db.batch<Record<string, unknown>>([
    db.prepare(`${VISITAS} WHERE x.orden_id = ? ORDER BY x.dia DESC, x.hora DESC`).bind(orden),
    db
      .prepare(
        `SELECT k.visita_id, k.antes, k.despues, k.de, k.motivo, k.creado, p.nombre AS creado_por
         FROM visitas_proveedor x JOIN visita_cambios k ON k.visita_id = x.id LEFT JOIN usuarios p ON p.id = k.creado_por
         WHERE x.orden_id = ? ORDER BY k.id`,
      )
      .bind(orden),
    db
      .prepare(
        `SELECT vp.visita_id, q.id, q.nombre FROM visitas_proveedor x JOIN visita_personas vp ON vp.visita_id = x.id
         JOIN proveedor_personas q ON q.id = vp.persona_id WHERE x.orden_id = ? ORDER BY q.nombre`,
      )
      .bind(orden),
  ]);
  const vienen = gente!.results as unknown as { visita_id: number; id: number; nombre: string }[];
  const suyos = cambios!.results as unknown as (Visita['cambios'][number] & { visita_id: number })[];
  return (filas!.results as unknown as Fila[]).map((x) => ({
    ...conAvisos(x),
    personas: vienen.filter((q) => q.visita_id === x.id).map(({ id, nombre }) => ({ id, nombre })),
    cambios: suyos.filter((k) => k.visita_id === x.id).map(({ visita_id: _, ...k }) => (void _, k)),
  }));
}

/** Las de unos días, para el plan. */
export async function visitasEntre(
  db: D1Database,
  u: SessionUser,
  desde: string,
  hasta: string,
): Promise<OpResponse<'getPlan'>['visitas']> {
  const { results } = await db
    .prepare(
      `${VISITAS.replace('SELECT ', 'SELECT o.titulo, a.codigo AS activo_codigo, ')}
       WHERE x.dia BETWEEN ? AND ? AND x.estado <> 'anulada' AND ${filtroActivos(u)} ORDER BY x.dia, x.hora, x.id`,
    )
    .bind(desde, hasta)
    .all<Fila & { titulo: string; activo_codigo: string }>();
  return results.map((x) => {
    const { id, orden_id, proveedor, dia, hora, horas, responsable, estado, avisos } = conAvisos(x);
    return {
      ...{ id, orden_id, proveedor, dia, hora, horas, responsable, estado, avisos },
      ...{ titulo: x.titulo, activo_codigo: x.activo_codigo },
    };
  });
}

async function leer(c: Context<AppEnv>, b: Record<string, unknown>) {
  const dia = isoDate(b.dia) ?? fail(400, 'Falta el día');
  // Un día de margen: el día es el de aquí y el servidor va en UTC.
  if (dia < sumarDias(nowStamp().slice(0, 10), -1)) fail(400, 'Ese día ya ha pasado');
  const hora =
    typeof b.hora === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(b.hora) ? b.hora : fail(400, 'Falta la hora');
  const horas = optionalNumber(b.horas, 'Cuánto dura', 0.25, 1000) ?? fail(400, 'Falta cuánto dura');
  const responsable = optionalId(b.responsable_id, 'Quién le recibe');
  await comprobarPersona(c.env.DB, responsable, orgDe(c.get('user')));
  return { dia, hora, horas, responsable, nota: optionalText(b.nota, 500) };
}
const diaEs = (dia: string) => dia.split('-').reverse().join('/');
/** Se le dice a quien le recibe, si no es quien lo apunta. */
const avisar = (c: Context<AppEnv>, orden: number, quien: number | null, texto: string) =>
  quien
    ? sentenciasNotificar(c.env.DB, {
        ...{ para: [quien], salvo: c.get('user').id, tipo: 'accion', enlace: `/ordenes/${orden}`, texto },
      })
    : [];

visitas.post('/:id/visitas', async (c) => {
  const o = await encargando(c);
  const db = c.env.DB;
  const proveedor = await proveedorDe(db, o.id);
  const b = await readOpBody<'postOrdenesByIdVisitas'>(c);
  const v = await leer(c, b);
  if (b.confirmada) await exigirPapeles(db, orgDe(c.get('user')), proveedor, v.dia, []);
  const nombre = (await db
    .prepare('SELECT nombre FROM proveedores WHERE id = ?')
    .bind(proveedor)
    .first<string>('nombre'))!;
  await db.batch([
    db
      .prepare(
        `INSERT INTO visitas_proveedor (orden_id, proveedor_id, dia, hora, horas, primer_dia, responsable_id, estado, nota,
           creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        ...[o.id, proveedor, v.dia, v.hora, v.horas, v.dia, v.responsable, b.confirmada ? 'confirmada' : 'propuesta'],
        ...[v.nota, c.get('user').id],
      ),
    apuntar(c, o, `Visita de ${nombre} el ${diaEs(v.dia)} a las ${v.hora}`),
    ...avisar(c, o.id, v.responsable, `Recibes a ${nombre} el ${diaEs(v.dia)} a las ${v.hora} por la orden ${o.id}`),
  ]);
  return reply<'postOrdenesByIdVisitas'>(c, { ok: true }, 201);
});

async function buscar(c: Context<AppEnv>, orden: number): Promise<Fila> {
  const x =
    (await c.env.DB.prepare(`${VISITAS} WHERE x.orden_id = ? AND x.id = ?`)
      .bind(orden, param(c, 'visita'))
      .first<Fila>()) ?? fail(404, 'Esa visita no existe');
  if (x.estado !== 'propuesta' && x.estado !== 'confirmada') fail(409, 'Esa visita ya ha pasado');
  return x;
}
const igual = (db: D1Database, x: Fila) =>
  exigir(
    db,
    `EXISTS (SELECT 1 FROM visitas_proveedor WHERE id = ? AND estado = ? AND dia = ? AND hora = ?)`,
    ...[x.id, x.estado, x.dia, x.hora],
  );

async function comprobarPapeles(c: Context<AppEnv>, x: Fila, dia: string) {
  const { results } = await c.env.DB.prepare('SELECT persona_id FROM visita_personas WHERE visita_id = ?')
    .bind(x.id)
    .all<{ persona_id: number }>();
  const personas = results.map((r) => r.persona_id);
  await exigirPapeles(c.env.DB, orgDe(c.get('user')), x.proveedor_id, dia, personas);
}

/** Quién viene. Si ya está confirmada, también tienen que tener sus papeles en regla. */
visitas.put('/:id/visitas/:visita/personas', async (c) => {
  const o = await encargando(c);
  const db = c.env.DB;
  const x = await buscar(c, o.id);
  const b = await readOpBody<'putOrdenesByIdVisitasByVisitaPersonas'>(c);
  const ids = [...new Set(Array.isArray(b.personas) ? b.personas : [])];
  if (ids.length > 50) fail(400, 'Son demasiadas personas');
  const lista = JSON.stringify(ids);
  const org = orgDe(c.get('user'));
  const n = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM json_each(?) j JOIN proveedor_personas q ON q.id = j.value
       WHERE q.proveedor_id = ? AND q.organizacion_id = ?`,
    )
    .bind(lista, x.proveedor_id, org)
    .first<number>('n');
  if (n !== ids.length) fail(400, 'Alguna de esas personas no es de este proveedor');
  if (x.estado === 'confirmada') await exigirPapeles(db, org, x.proveedor_id, x.dia, ids);
  await db.batch([
    igual(db, x),
    db.prepare('DELETE FROM visita_personas WHERE visita_id = ?').bind(x.id),
    db
      .prepare('INSERT INTO visita_personas (visita_id, persona_id) SELECT ?, value FROM json_each(?)')
      .bind(x.id, lista),
  ]);
  return reply<'putOrdenesByIdVisitasByVisitaPersonas'>(c, { ok: true });
});

/** Cambiar de día u hora pide quién la mueve y por qué, y vuelve a estar sin confirmar si no se dice lo contrario. */
visitas.put('/:id/visitas/:visita', async (c) => {
  const o = await encargando(c);
  const db = c.env.DB;
  const x = await buscar(c, o.id);
  const b = await readOpBody<'putOrdenesByIdVisitasByVisita'>(c);
  const v = await leer(c, b);
  const mueve = v.dia !== x.dia || v.hora !== x.hora;
  const estado = b.confirmada ? 'confirmada' : mueve ? 'propuesta' : x.estado;
  if (estado === 'confirmada' && (mueve || x.estado !== estado)) await comprobarPapeles(c, x, v.dia);
  await db.batch([
    igual(db, x),
    ...(mueve
      ? [
          db
            .prepare(
              'INSERT INTO visita_cambios (visita_id, antes, despues, de, motivo, creado_por) VALUES (?, ?, ?, ?, ?, ?)',
            )
            .bind(
              ...[x.id, `${x.dia} ${x.hora}`, `${v.dia} ${v.hora}`],
              ...[oneOf(b.de, ['proveedor', 'nosotros'] as const, 'Quién la mueve'), text(b.motivo, 'por qué', 300)],
              c.get('user').id,
            ),
          apuntar(c, o, `Visita de ${x.proveedor} cambiada al ${diaEs(v.dia)} a las ${v.hora}`),
        ]
      : []),
    db
      .prepare(
        `UPDATE visitas_proveedor SET dia = ?, hora = ?, horas = ?, responsable_id = ?, nota = ?, estado = ? WHERE id = ?`,
      )
      .bind(v.dia, v.hora, v.horas, v.responsable, v.nota, estado, x.id),
    ...(mueve || v.responsable !== x.responsable_id
      ? avisar(
          c,
          o.id,
          v.responsable,
          `Recibes a ${x.proveedor} el ${diaEs(v.dia)} a las ${v.hora} por la orden ${o.id}`,
        )
      : []),
  ]);
  return reply<'putOrdenesByIdVisitasByVisita'>(c, { ok: true });
});

const PASOS = {
  confirmada: 'confirmada',
  hecha: 'hecha',
  no_vino: 'a la que no vino',
  anulada: 'anulada',
} as const;

visitas.post('/:id/visitas/:visita/paso', async (c) => {
  const o = await encargando(c, false);
  const db = c.env.DB;
  const x = await buscar(c, o.id);
  const b = await readOpBody<'postOrdenesByIdVisitasByVisitaPaso'>(c);
  const a = oneOf(b.a, ['confirmada', 'hecha', 'no_vino', 'anulada'] as const, 'Paso');
  if (a === x.estado) fail(409, 'Ya está confirmada');
  if ((a === 'hecha' || a === 'no_vino') && x.dia > sumarDias(nowStamp().slice(0, 10), 1))
    fail(409, 'Todavía no ha llegado el día');
  if (a === 'confirmada') await comprobarPapeles(c, x, x.dia);
  const motivo = a === 'anulada' ? text(b.motivo, 'por qué se anula', 300) : optionalText(b.motivo, 300);
  await db.batch([
    igual(db, x),
    db.prepare('UPDATE visitas_proveedor SET estado = ?, motivo = ? WHERE id = ?').bind(a, motivo, x.id),
    apuntar(c, o, `Visita de ${x.proveedor} del ${diaEs(x.dia)} ${PASOS[a]}${motivo ? `: ${motivo}` : ''}`),
    ...(a === 'anulada'
      ? avisar(c, o.id, x.responsable_id, `${x.proveedor} ya no viene el ${diaEs(x.dia)} por la orden ${o.id}`)
      : []),
  ]);
  return reply<'postOrdenesByIdVisitasByVisitaPaso'>(c, { ok: true });
});

// ─── Aceptar el trabajo ───

export async function recepcionDe(
  db: D1Database,
  orden: number,
): Promise<Pick<Servicios, 'criterios' | 'recepciones'>> {
  const [criterios, { results }] = await Promise.all([
    db.prepare('SELECT criterios FROM orden_criterios WHERE orden_id = ?').bind(orden).first<string>('criterios'),
    db
      .prepare(
        `SELECT x.id, p.nombre AS proveedor, x.resultado, x.comprobado, x.falta, x.antes_de, x.creado,
           q.nombre AS creado_por
         FROM orden_recepciones x JOIN proveedores p ON p.id = x.proveedor_id LEFT JOIN usuarios q ON q.id = x.creado_por
         WHERE x.orden_id = ? ORDER BY x.id DESC`,
      )
      .bind(orden)
      .all<Servicios['recepciones'][number]>(),
  ]);
  return { criterios: criterios ?? '', recepciones: results };
}

/** Se ponen antes de mirar el trabajo: después ya no se cambian. */
visitas.put('/:id/criterios', async (c) => {
  const o = await encargando(c);
  const db = c.env.DB;
  await proveedorDe(db, o.id);
  const libre = 'NOT EXISTS (SELECT 1 FROM orden_recepciones WHERE orden_id = ?)';
  if (!(await db.prepare(`SELECT 1 WHERE ${libre}`).bind(o.id).first()))
    fail(409, 'Ya se ha mirado el trabajo: lo que se pedía no se cambia');
  const criterios = text((await readOpBody<'putOrdenesByIdCriterios'>(c)).criterios, 'qué tiene que cumplir', 2000);
  await db.batch([
    exigir(db, libre, o.id),
    db
      .prepare(
        `INSERT INTO orden_criterios (orden_id, criterios, creado_por) VALUES (?, ?, ?)
         ON CONFLICT (orden_id) DO UPDATE SET criterios = excluded.criterios, creado = datetime('now'),
           creado_por = excluded.creado_por`,
      )
      .bind(o.id, criterios, c.get('user').id),
  ]);
  return reply<'putOrdenesByIdCriterios'>(c, { ok: true });
});

const RESULTADOS = { todo: 'aceptado', parte: 'aceptado en parte', rechazado: 'rechazado' } as const;

visitas.post('/:id/recepcion', async (c) => {
  const o = await encargando(c, false);
  if (o.estado === 'cerrada' || o.estado === 'cancelada') fail(409, 'La orden ya está cerrada');
  const db = c.env.DB;
  const proveedor = await proveedorDe(db, o.id);
  const b = await readOpBody<'postOrdenesByIdRecepcion'>(c);
  const resultado = oneOf(b.resultado, ['todo', 'parte', 'rechazado'] as const, 'Cómo ha quedado');
  const comprobado = text(b.comprobado, 'qué se ha comprobado', 2000);
  const falta = resultado === 'todo' ? '' : text(b.falta, 'qué tiene que arreglar', 2000);
  const antes = resultado === 'todo' ? null : optionalDate(b.antes_de, 'Para cuándo');
  await db.batch([
    db
      .prepare(
        `INSERT INTO orden_recepciones (orden_id, proveedor_id, resultado, comprobado, falta, antes_de, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(o.id, proveedor, resultado, comprobado, falta, antes, c.get('user').id),
    apuntar(c, o, `Trabajo del proveedor ${RESULTADOS[resultado]}${falta ? `: ${falta}` : ''}`.slice(0, 1000)),
  ]);
  return reply<'postOrdenesByIdRecepcion'>(c, { ok: true }, 201);
});

/** No se cierra una orden con algo del proveedor por arreglar. */
export async function exigirAceptado(db: D1Database, orden: number): Promise<void> {
  const r = await db
    .prepare('SELECT resultado FROM orden_recepciones WHERE orden_id = ? ORDER BY id DESC LIMIT 1')
    .bind(orden)
    .first<string>('resultado');
  if (r && r !== 'todo') fail(409, 'El proveedor tiene algo por arreglar: acepta su trabajo antes de cerrarla');
}
