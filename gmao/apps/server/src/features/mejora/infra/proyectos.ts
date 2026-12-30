import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  oneOf,
  optionalDate,
  optionalId,
  optionalInteger,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import {
  anterior,
  esUltima,
  falta,
  type Fase,
  fijado,
  logro,
  METODOS_PROYECTO,
  PASOS,
  primera,
  prioridad,
  siguiente,
  TODAS_LAS_FASES,
} from '../domain/proyecto.ts';
import { COLUMNAS_ACCION, comprobarPersona, DESDE_ACCION } from './http.ts';

/** Proyectos de mejora: un problema, un número que lo mide y las fases hasta conseguirlo. En /api/proyectos. */
export const proyectos = new Hono<AppEnv>();
proyectos.use('*', conPermiso('ordenes.ver_todas'));

type Fila = OpResponse<'getProyectos'>[number];
type Ficha = OpResponse<'getProyectosById'>;
type Guardado = Omit<Fila, 'logro' | 'prioridad'> &
  Pick<
    Ficha,
    'problema' | 'medida' | 'partida_fuente' | 'analisis_id' | 'analisis' | 'sugerencia_id' | 'cerrado' | 'creado'
  > & { acciones_desde: number; causa: number };

const COLUMNAS = `x.id, x.titulo, x.metodo, x.fase, x.vuelta, x.estado, x.responsable_id, r.nombre AS responsable,
  x.fecha_limite, x.unidad, x.partida, x.objetivo, x.impacto, x.esfuerzo, x.riesgo, x.aprendido,
  (SELECT m.valor FROM proyecto_medidas m WHERE m.proyecto_id = x.id ORDER BY m.fecha DESC, m.id DESC LIMIT 1) AS ultimo,
  (SELECT COUNT(*) FROM acciones z WHERE z.proyecto_id = x.id AND z.estado <> 'descartada') AS acciones,
  (SELECT COUNT(*) FROM acciones z WHERE z.proyecto_id = x.id AND z.estado IN ('pendiente', 'en_curso')) AS acciones_abiertas`;
const DESDE = 'proyectos_mejora x LEFT JOIN usuarios r ON r.id = x.responsable_id';
const conCuentas = <T extends Omit<Fila, 'logro' | 'prioridad'>>(x: T) => ({
  ...x,
  logro: logro(x.partida, x.objetivo, x.ultimo),
  prioridad: prioridad(x),
});

proyectos.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE} WHERE x.organizacion_id = ? ORDER BY x.id DESC LIMIT 500`,
  )
    .bind(orgDe(c.get('user')))
    .all<Omit<Fila, 'logro' | 'prioridad'>>();
  return reply<'getProyectos'>(c, results.map(conCuentas));
});

/** Lo que pide la organización en cada fase, además de lo que pide el programa. */
proyectos.get('/requisitos', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, fase, texto FROM proyecto_requisitos WHERE organizacion_id = ? AND quitado IS NULL ORDER BY id',
  )
    .bind(orgDe(c.get('user')))
    .all<OpResponse<'getProyectosRequisitos'>[number]>();
  return reply<'getProyectosRequisitos'>(c, results);
});

proyectos.post('/requisitos', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const b = await readOpBody<'postProyectosRequisitos'>(c);
  const fase = oneOf(b.fase, TODAS_LAS_FASES, 'Fase');
  const texto = text(b.texto, 'qué se pide', 160);
  const ya = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n, COALESCE(MAX(lower(texto) = lower(?3)), 0) AS igual FROM proyecto_requisitos
     WHERE organizacion_id = ?1 AND fase = ?2 AND quitado IS NULL`,
  )
    .bind(orgDe(u), fase, texto)
    .first<{ n: number; igual: number }>();
  if (ya!.igual) fail(409, 'Eso ya se pide en esa fase');
  if (ya!.n >= 10) fail(409, 'Como mucho, 10 cosas en cada fase');
  const { meta } = await c.env.DB.prepare(
    'INSERT INTO proyecto_requisitos (organizacion_id, fase, texto, creado_por) VALUES (?, ?, ?, ?)',
  )
    .bind(orgDe(u), fase, texto, u.id)
    .run();
  const id = meta.last_row_id;
  await anotarPedido(c, id, `Se pide en ${fase}: ${texto}`).run();
  return reply<'postProyectosRequisitos'>(c, { id }, 201);
});

const anotarPedido = (c: Context<AppEnv>, id: number, detalle: string) =>
  auditar(c, { accion: 'proyectos.requisitos', modulo: 'mejora', objeto: `proyecto_requisito:${id}`, detalle });

proyectos.delete('/requisitos/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const { meta } = await c.env.DB.prepare(
    'UPDATE proyecto_requisitos SET quitado = ? WHERE id = ? AND organizacion_id = ? AND quitado IS NULL',
  )
    .bind(nowStamp(), param(c), orgDe(c.get('user')))
    .run();
  if (!meta.changes) fail(404, 'Eso no se pide');
  await anotarPedido(c, param(c), 'Se deja de pedir').run();
  return reply<'deleteProyectosRequisitosById'>(c, { ok: true });
});

const buscar = async (c: Context<AppEnv>): Promise<Guardado> =>
  (await c.env.DB.prepare(
    `SELECT ${COLUMNAS}, x.problema, x.medida, x.partida_fuente, x.analisis_id, n.titulo AS analisis, x.sugerencia_id,
       x.cerrado, x.creado, x.acciones_desde, COALESCE(n.estado = 'cerrado', 0) AS causa
     FROM ${DESDE} LEFT JOIN analisis n ON n.id = x.analisis_id WHERE x.id = ? AND x.organizacion_id = ?`,
  )
    .bind(param(c), orgDe(c.get('user')))
    .first<Guardado>()) ?? fail(404, 'Ese proyecto no existe');

async function detalle(db: D1Database, x: Guardado) {
  const [acciones, medidas, entregas] = await Promise.all([
    db
      .prepare(`SELECT ${COLUMNAS_ACCION} ${DESDE_ACCION} WHERE x.proyecto_id = ? ORDER BY x.id`)
      .bind(x.id)
      .all<Ficha['lista_acciones'][number]>(),
    db
      .prepare(
        `SELECT m.id, m.fecha, m.valor, m.nota, u.nombre AS usuario FROM proyecto_medidas m
         LEFT JOIN usuarios u ON u.id = m.usuario_id WHERE m.proyecto_id = ? ORDER BY m.fecha, m.id LIMIT 500`,
      )
      .bind(x.id)
      .all<Ficha['medidas'][number]>(),
    // Lo que se pide ahora y, aunque ya no se pida, lo que se entregó en esta vuelta.
    db
      .prepare(
        `SELECT q.id AS requisito_id, q.fase, q.texto, e.id, COALESCE(e.nota, '') AS nota, u.nombre AS usuario, e.creado
         FROM proyecto_requisitos q LEFT JOIN proyecto_entregas e
           ON e.requisito_id = q.id AND e.proyecto_id = ?1 AND e.vuelta = ?2
         LEFT JOIN usuarios u ON u.id = e.usuario_id
         WHERE q.organizacion_id = (SELECT organizacion_id FROM proyectos_mejora WHERE id = ?1)
           AND (e.id IS NOT NULL OR (q.quitado IS NULL AND q.fase = ?3)) ORDER BY q.id LIMIT 200`,
      )
      .bind(x.id, x.vuelta, x.estado === 'abierto' ? x.fase : '')
      .all<Ficha['entregas'][number]>(),
  ]);
  const pedido = entregas.results.filter((e) => e.id === null).map((e) => e.texto);
  const vivas = acciones.results.filter((a) => a.id > x.acciones_desde && a.estado !== 'descartada');
  return {
    acciones: acciones.results,
    medidas: medidas.results,
    entregas: entregas.results,
    falta:
      x.estado === 'abierto'
        ? falta(x.fase, { ...x, causa: x.causa === 1, acciones: vivas, medidas: medidas.results, pedido })
        : [],
  };
}

const lleva = (c: Context<AppEnv>, x: Guardado): boolean =>
  tiene(c.get('user'), 'ordenes.planificar') || x.responsable_id === c.get('user').id;

proyectos.get('/:id', async (c) => {
  const db = c.env.DB;
  const x = await buscar(c);
  const [d, pasos] = await Promise.all([
    detalle(db, x),
    db
      .prepare(
        `SELECT p.que, p.fase, p.vuelta, p.texto, u.nombre AS usuario, p.creado FROM proyecto_pasos p
         LEFT JOIN usuarios u ON u.id = p.usuario_id WHERE p.proyecto_id = ? ORDER BY p.id DESC LIMIT 100`,
      )
      .bind(x.id)
      .all<Ficha['pasos'][number]>(),
  ]);
  return reply<'getProyectosById'>(c, {
    ...conCuentas({ ...x, acciones_desde: undefined, causa: undefined }),
    lista_acciones: d.acciones,
    medidas: d.medidas,
    pasos: pasos.results,
    entregas: d.entregas,
    falta: d.falta,
    fijado: fijado(x.metodo, x.fase),
    puede_cambiar: tiene(c.get('user'), 'ordenes.planificar'),
    puede_llevar: lleva(c, x),
  });
});

async function campos(c: Context<AppEnv>, antes?: Guardado) {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'postProyectos'>(c);
  const nota = (v: unknown, que: string) => optionalInteger(v, que, 1, 5) ?? 3;
  const f = {
    titulo: text(b.titulo, 'el título', 160),
    problema: text(b.problema, 'qué problema hay', 2000),
    metodo: antes?.metodo ?? oneOf(b.metodo ?? 'pdca', METODOS_PROYECTO, 'Método'),
    medida: text(b.medida, 'qué se mide', 200),
    unidad: optionalText(b.unidad, 30),
    partida: optionalNumber(b.partida, 'Cuánto da ahora', -1e12, 1e12),
    partida_fuente: optionalText(b.partida_fuente, 300),
    objetivo: optionalNumber(b.objetivo, 'Objetivo', -1e12, 1e12),
    fecha_limite: optionalDate(b.fecha_limite, 'Fecha límite'),
    responsable_id: optionalId(b.responsable_id, 'Responsable'),
    analisis_id: optionalId(b.analisis_id, 'Análisis'),
    impacto: nota(b.impacto, 'Lo que se gana'),
    esfuerzo: nota(b.esfuerzo, 'Lo que cuesta'),
    riesgo: nota(b.riesgo, 'Lo que puede salir mal'),
  };
  if (f.partida !== null && f.partida === f.objetivo)
    fail(400, 'El objetivo es igual a lo que da ahora: no habría nada que mejorar');
  if (
    antes &&
    fijado(antes.metodo, antes.fase) &&
    (['medida', 'unidad', 'partida', 'objetivo'] as const).some((k) => f[k] !== antes[k])
  )
    fail(
      409,
      'Lo que se mide, de dónde se parte y el objetivo ya están fijados: para cambiarlos, vuelve atrás de fase',
    );
  if (f.responsable_id !== antes?.responsable_id) await comprobarPersona(db, f.responsable_id, org);
  if (
    f.analisis_id !== null &&
    !(await db.prepare('SELECT 1 FROM analisis WHERE id = ? AND organizacion_id = ?').bind(f.analisis_id, org).first())
  )
    fail(400, 'Ese análisis no existe');
  return { f, sugerencia: optionalId(b.sugerencia_id, 'Sugerencia') };
}

const avisar = (c: Context<AppEnv>, para: number | null, titulo: string, enlace: string) =>
  para === null || para === c.get('user').id
    ? []
    : sentenciasNotificar(c.env.DB, {
        para: [para],
        tipo: 'accion',
        texto: `Llevas el proyecto de mejora «${titulo}»`,
        enlace,
      });

proyectos.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const { f, sugerencia } = await campos(c);
  if (
    sugerencia !== null &&
    !(await db
      .prepare('SELECT 1 FROM sugerencias WHERE id = ? AND organizacion_id = ?')
      .bind(sugerencia, orgDe(u))
      .first())
  )
    fail(400, 'Esa sugerencia no existe');
  const nuevo = {
    ...f,
    sugerencia_id: sugerencia,
    fase: primera(f.metodo),
    organizacion_id: orgDe(u),
    creado_por: u.id,
  };
  const claves = Object.keys(nuevo);
  const { meta } = await db
    .prepare(`INSERT INTO proyectos_mejora (${claves.join(', ')}) VALUES (${claves.map(() => '?').join(', ')})`)
    .bind(...Object.values(nuevo))
    .run();
  const id = meta.last_row_id;
  const avisos = avisar(c, f.responsable_id, f.titulo, `/proyectos/${id}`);
  if (avisos.length) await db.batch(avisos);
  return reply<'postProyectos'>(c, { id }, 201);
});

const SIGUE = "(SELECT estado = 'abierto' AND fase = ? AND vuelta = ? FROM proyectos_mejora WHERE id = ?)";
const abierto = (x: Guardado) => x.estado === 'abierto' || fail(409, 'Este proyecto ya está terminado');

proyectos.put('/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const x = await buscar(c);
  abierto(x);
  const { f } = await campos(c, x);
  await db.batch([
    exigir(db, SIGUE, x.fase, x.vuelta, x.id),
    db
      .prepare(
        `UPDATE proyectos_mejora SET ${Object.keys(f)
          .map((k) => `${k} = ?`)
          .join(', ')} WHERE id = ?`,
      )
      .bind(...Object.values(f), x.id),
    ...(f.responsable_id === x.responsable_id ? [] : avisar(c, f.responsable_id, f.titulo, `/proyectos/${x.id}`)),
  ]);
  return reply<'putProyectosById'>(c, { ok: true });
});

proyectos.post('/:id/medidas', async (c) => {
  const db = c.env.DB;
  const x = await buscar(c);
  if (!lleva(c, x)) fail(403, 'Lo apunta quien lleva el proyecto');
  abierto(x);
  const b = await readOpBody<'postProyectosByIdMedidas'>(c);
  const fecha = isoDate(b.fecha) ?? fail(400, 'Falta la fecha');
  if (fecha > nowStamp(new Date(Date.now() + 864e5)).slice(0, 10)) fail(400, 'Esa fecha todavía no ha llegado');
  const valor = optionalNumber(b.valor, 'Cuánto da', -1e12, 1e12) ?? fail(400, 'Falta cuánto da');
  const { meta } = await db
    .prepare('INSERT INTO proyecto_medidas (proyecto_id, fecha, valor, nota, usuario_id) VALUES (?, ?, ?, ?, ?)')
    .bind(x.id, fecha, valor, optionalText(b.nota, 300), c.get('user').id)
    .run();
  return reply<'postProyectosByIdMedidas'>(c, { id: meta.last_row_id }, 201);
});

proyectos.delete('/:id/medidas/:medida', async (c) => {
  const x = await buscar(c);
  if (!lleva(c, x)) fail(403, 'Lo cambia quien lleva el proyecto');
  abierto(x);
  const { meta } = await c.env.DB.prepare('DELETE FROM proyecto_medidas WHERE id = ? AND proyecto_id = ?')
    .bind(param(c, 'medida'), x.id)
    .run();
  if (!meta.changes) fail(404, 'Esa medida no existe');
  return reply<'deleteProyectosByIdMedidasByMedida'>(c, { ok: true });
});

/** Dar por hecho algo de lo que se pide en la fase, diciendo dónde está o qué salió. */
proyectos.post('/:id/entregas', async (c) => {
  const db = c.env.DB;
  const x = await buscar(c);
  if (!lleva(c, x)) fail(403, 'Lo apunta quien lleva el proyecto');
  abierto(x);
  const b = await readOpBody<'postProyectosByIdEntregas'>(c);
  const nota = text(b.nota, 'qué se entrega o dónde está', 500);
  const pedida = (await detalle(db, x)).entregas.find((e) => e.requisito_id === b.requisito_id);
  if (!pedida) fail(400, 'Eso no se pide en esta fase');
  if (pedida.id !== null) fail(409, 'Ya está entregado');
  const r = await db.batch([
    exigir(db, SIGUE, x.fase, x.vuelta, x.id),
    db
      .prepare(
        'INSERT INTO proyecto_entregas (proyecto_id, requisito_id, vuelta, nota, usuario_id) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(x.id, pedida.requisito_id, x.vuelta, nota, c.get('user').id),
  ]);
  return reply<'postProyectosByIdEntregas'>(c, { id: r[1]!.meta.last_row_id }, 201);
});

proyectos.delete('/:id/entregas/:entrega', async (c) => {
  const db = c.env.DB;
  const x = await buscar(c);
  if (!lleva(c, x)) fail(403, 'Lo cambia quien lleva el proyecto');
  abierto(x);
  // Solo las de la fase en curso: las otras ya sirvieron para pasar.
  const { meta } = await db
    .prepare(
      `DELETE FROM proyecto_entregas WHERE id = ? AND proyecto_id = ? AND vuelta = ?
         AND requisito_id IN (SELECT id FROM proyecto_requisitos WHERE fase = ?)`,
    )
    .bind(param(c, 'entrega'), x.id, x.vuelta, x.fase)
    .run();
  if (!meta.changes) fail(404, 'Eso no se puede quitar');
  return reply<'deleteProyectosByIdEntregasByEntrega'>(c, { ok: true });
});

/** Pasar de fase, volver atrás, dar otra vuelta, cerrar o cancelar. Siempre queda escrito qué se hizo o por qué. */
proyectos.post('/:id/paso', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(c);
  if (!lleva(c, x)) fail(403, 'Lo decide quien lleva el proyecto');
  const b = await readOpBody<'postProyectosByIdPaso'>(c);
  const que = oneOf(b.que, PASOS, 'Paso');
  if ((que === 'cerrar' || que === 'cancelar') && !tiene(u, 'ordenes.planificar'))
    fail(403, 'Terminarlo lo decide quien planifica');
  abierto(x);
  const escrito = text(
    b.texto,
    que === 'cerrar' ? 'qué se ha aprendido' : que === 'pasar' ? 'qué se ha hecho en esta fase' : 'por qué',
    2000,
  );
  const ultima = esUltima(x.metodo, x.fase);
  if (que === 'pasar' || que === 'otra_vuelta' || que === 'cerrar') {
    if (que === 'pasar' ? ultima : !ultima) fail(409, 'Eso no toca en esta fase');
    const pendiente = (await detalle(db, x)).falta;
    if (pendiente.length) fail(409, `Antes hay que ${pendiente.join(', ')}`);
  }
  let fase: Fase = x.fase;
  if (que === 'pasar') fase = siguiente(x.metodo, x.fase)!;
  if (que === 'volver') fase = anterior(x.metodo, x.fase) ?? fail(409, 'Ya está en la primera fase');
  if (que === 'otra_vuelta') fase = primera(x.metodo);
  const estado = que === 'cerrar' ? 'cerrado' : que === 'cancelar' ? 'cancelado' : 'abierto';
  await db.batch([
    exigir(db, SIGUE, x.fase, x.vuelta, x.id),
    db
      .prepare(
        `UPDATE proyectos_mejora SET fase = ?1, estado = ?2, vuelta = vuelta + ?3,
           acciones_desde = CASE WHEN ?3 THEN (SELECT COALESCE(MAX(id), 0) FROM acciones) ELSE acciones_desde END,
           aprendido = CASE WHEN ?2 = 'cerrado' THEN ?4 ELSE aprendido END,
           cerrado = CASE WHEN ?2 = 'abierto' THEN NULL ELSE ?5 END
         WHERE id = ?6`,
      )
      .bind(fase, estado, que === 'otra_vuelta' ? 1 : 0, escrito, nowStamp(), x.id),
    db
      .prepare(
        'INSERT INTO proyecto_pasos (proyecto_id, que, fase, vuelta, texto, usuario_id) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(x.id, que, x.fase, x.vuelta, escrito, u.id),
    // Si no, seguirían pendientes de alguien sin que nadie las pudiera cambiar.
    ...(que === 'cancelar'
      ? [
          db
            .prepare(
              "UPDATE acciones SET estado = 'descartada' WHERE proyecto_id = ? AND estado IN ('pendiente', 'en_curso')",
            )
            .bind(x.id),
        ]
      : []),
  ]);
  await auditar(c, {
    ...{ accion: 'proyectos.paso', modulo: 'mejora', objeto: `proyecto:${x.id}`, detalle: que, motivo: escrito },
  }).run();
  return reply<'postProyectosByIdPaso'>(c, { ok: true });
});
