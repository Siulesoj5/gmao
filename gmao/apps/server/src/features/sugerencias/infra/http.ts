import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, oneOf, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import { crearOrden } from '../../ordenes/infra/crear.ts';
import {
  CATEGORIAS_SUGERENCIA,
  type CategoriaSugerencia,
  cerrada,
  ESTADOS_SUGERENCIA,
  type EstadoSugerencia,
  NOMBRES_CATEGORIA,
  prioridadDeSugerencia,
} from '../domain/reglas.ts';

/**
 * Buzón de sugerencias de la organización. Quien gestiona ve todas; el resto, solo las suyas. De una sugerencia
 * anónima no se guarda quién la envió. Se monta en /api/sugerencias (módulo «sugerencias»).
 */
export const sugerencias = new Hono<AppEnv>();

type Sugerencia = OpResponse<'getSugerencias'>[number];

const COLUMNAS = `s.id, s.categoria, s.texto, s.anonima, s.estado, s.respuesta, s.respondida, s.creado, s.activo_id,
  a.codigo AS activo_codigo, a.nombre AS activo_nombre, s.orden_id, s.usuario_id, p.nombre AS autor,
  r.nombre AS respondida_por`;
const DESDE = `FROM sugerencias s LEFT JOIN activos a ON a.id = s.activo_id LEFT JOIN usuarios p ON p.id = s.usuario_id
  LEFT JOIN usuarios r ON r.id = s.respondida_por`;

type Fila = Omit<Sugerencia, 'anonima' | 'mia' | 'autor_id'> & { anonima: number; usuario_id: number | null };

const salida = (f: Fila, yo: number): Sugerencia => {
  const { usuario_id, ...resto } = f;
  return {
    ...resto,
    anonima: Boolean(f.anonima),
    autor: f.anonima ? null : f.autor,
    autor_id: f.anonima ? null : usuario_id,
    mia: usuario_id === yo,
  };
};

sugerencias.get('/', async (c) => {
  const u = c.get('user');
  const estado = c.req.query('estado');
  const filtros = [`s.organizacion_id = ${orgDe(u)}`];
  const binds: unknown[] = [];
  if (!tiene(u, 'sugerencias.gestionar')) {
    filtros.push('s.usuario_id = ?');
    binds.push(u.id);
  }
  if (estado) {
    filtros.push('s.estado = ?');
    binds.push(oneOf(estado, ESTADOS_SUGERENCIA, 'Estado'));
  }
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS} ${DESDE} WHERE ${filtros.join(' AND ')} ORDER BY s.id DESC LIMIT 500`,
  )
    .bind(...binds)
    .all<Fila>();
  return reply<'getSugerencias'>(
    c,
    results.map((f) => salida(f, u.id)),
  );
});

/** Enviar una sugerencia. Anónima solo si la organización lo permite (ajuste «sugerencias_anonimas»). */
sugerencias.post('/', async (c) => {
  requirePermiso(c, 'sugerencias.enviar');
  const u = c.get('user');
  const db = c.env.DB;
  const b = await readOpBody<'postSugerencias'>(c);
  const categoria = oneOf(b.categoria ?? 'mejora', CATEGORIAS_SUGERENCIA, 'Categoría');
  const texto = text(b.texto, 'el texto de la sugerencia', 2000);
  const activo = optionalId(b.activo_id, 'Máquina');
  if (
    activo !== null &&
    !(await db
      .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
      .bind(activo)
      .first())
  )
    fail(400, 'Esa máquina no existe');
  const anonima = flag(b.anonima, false);
  if (anonima && (await ajustesDe(db, orgDe(u))).sugerencias_anonimas !== '1')
    fail(400, 'En esta organización las sugerencias no pueden ser anónimas');
  const fila = await db
    .prepare(
      `INSERT INTO sugerencias (organizacion_id, usuario_id, activo_id, categoria, texto, anonima)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(orgDe(u), anonima ? null : u.id, activo, categoria, texto, anonima)
    .first<{ id: number }>();
  await db.batch(
    sentenciasNotificar(db, {
      para: 'sugerencias.gestionar',
      tipo: 'accion',
      texto: `Sugerencia nueva (${NOMBRES_CATEGORIA[categoria].toLowerCase()}): ${texto.slice(0, 80)}`,
      enlace: '/sugerencias',
      salvo: u.id,
      organizacion: orgDe(u),
    }),
  );
  return reply<'postSugerencias'>(c, { id: fila!.id }, 201);
});

async function buscar(c: Context<AppEnv>, id: number): Promise<Fila> {
  const f = await c.env.DB.prepare(`SELECT ${COLUMNAS} ${DESDE} WHERE s.id = ? AND s.organizacion_id = ?`)
    .bind(id, orgDe(c.get('user')))
    .first<Fila>();
  return f ?? fail(404, 'Esa sugerencia no existe');
}

/** Estudiar y contestar: cambia el estado y deja una respuesta, que se avisa a quien la envió (si no es anónima). */
sugerencias.put('/:id', async (c) => {
  requirePermiso(c, 'sugerencias.gestionar');
  const u = c.get('user');
  const db = c.env.DB;
  const s = await buscar(c, param(c));
  const b = await readOpBody<'putSugerenciasById'>(c);
  const estado = oneOf(b.estado ?? s.estado, ESTADOS_SUGERENCIA, 'Estado') as EstadoSugerencia;
  const respuesta = b.respuesta === undefined ? s.respuesta : optionalText(b.respuesta, 2000);
  const contesta = respuesta !== s.respuesta || estado !== s.estado;
  await db.batch([
    db
      .prepare(`UPDATE sugerencias SET estado = ?, respuesta = ?, respondida_por = ?, respondida = ? WHERE id = ?`)
      .bind(estado, respuesta, u.id, nowStamp(), s.id),
    ...(contesta && s.usuario_id
      ? sentenciasNotificar(db, {
          para: [s.usuario_id],
          tipo: 'accion',
          texto: `Tu sugerencia ${s.id} está ahora «${estado.replace('_', ' ')}»`,
          enlace: '/sugerencias',
          salvo: u.id,
        })
      : []),
  ]);
  return reply<'putSugerenciasById'>(c, { ok: true });
});

/** Convertir la sugerencia en una orden de mejora sobre su máquina (o la que se diga). Queda «aceptada». */
sugerencias.post('/:id/orden', async (c) => {
  requirePermiso(c, 'sugerencias.gestionar');
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const db = c.env.DB;
  const s = await buscar(c, param(c));
  if (cerrada(s.estado as EstadoSugerencia)) fail(409, 'Esa sugerencia ya está cerrada');
  if (s.orden_id) fail(409, 'Esa sugerencia ya tiene una orden');
  const b = await readOpBody<'postSugerenciasByIdOrden'>(c);
  const activo = optionalId(b.activo_id, 'Máquina') ?? s.activo_id;
  if (activo === null) fail(400, 'Di sobre qué máquina es la orden');
  if (
    !(await db
      .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
      .bind(activo)
      .first())
  )
    fail(400, 'Esa máquina no existe');
  const id = await crearOrden(db, {
    activo_id: activo,
    tipo: 'mejora',
    modalidad: '',
    prioridad: prioridadDeSugerencia(s.categoria as CategoriaSugerencia),
    estado: 'pendiente',
    titulo: optionalText(b.titulo, 200) || `Sugerencia ${s.id}: ${s.texto.slice(0, 150)}`,
    descripcion: s.texto,
    solicitante_id: u.id,
    comentario: `Sale de la sugerencia ${s.id}`,
  });
  await db
    .prepare(
      `UPDATE sugerencias SET orden_id = ?, estado = 'aceptada', respondida_por = ?, respondida = ? WHERE id = ?`,
    )
    .bind(id, u.id, nowStamp(), s.id)
    .run();
  return reply<'postSugerenciasByIdOrden'>(c, { id }, 201);
});
