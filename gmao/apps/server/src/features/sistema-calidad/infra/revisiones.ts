import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { visibles } from '../../indicadores/infra/http.ts';
import { COLUMNAS_ACCION, comprobarPersona, DESDE_ACCION } from '../../mejora/infra/http.ts';
import { objetivosCon } from './objetivos.ts';

/** La revisión por la dirección (ISO 9001:2015, 9.3): lo que se mira, lo que se decide y qué se hace. */
export const revisionesDireccion = new Hono<AppEnv>();

type Ficha = OpResponse<'getSistemaCalidadRevisionesById'>;
type Foto = Pick<Ficha, 'cifras' | 'objetivos'>;
type Guardada = Omit<Ficha, keyof Foto | 'acciones' | 'antes' | 'falta' | 'puede'> & { foto: string | null };

const hoy = () => nowStamp().slice(0, 10);

revisionesDireccion.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.titulo, x.fecha, x.desde, x.hasta, x.estado, x.proxima, u.nombre AS responsable,
       (SELECT COUNT(*) FROM acciones a WHERE a.sgc_revision_id = x.id AND a.estado <> 'descartada') AS acciones,
       (SELECT COUNT(*) FROM acciones a WHERE a.sgc_revision_id = x.id AND a.estado IN ('pendiente', 'en_curso'))
         AS abiertas
     FROM sgc_revisiones x LEFT JOIN usuarios u ON u.id = x.responsable_id
     WHERE x.organizacion_id = ? AND x.estado <> 'descartada' ORDER BY x.fecha DESC, x.id DESC LIMIT 200`,
  )
    .bind(orgDe(c.get('user')))
    .all<OpResponse<'getSistemaCalidadRevisiones'>[number]>();
  return reply<'getSistemaCalidadRevisiones'>(c, results);
});

const buscar = async (c: Context<AppEnv>): Promise<Guardada> =>
  (await c.env.DB.prepare(
    `SELECT x.id, x.titulo, x.fecha, x.desde, x.hasta, x.asistentes, x.cambios, x.clientes, x.recursos, x.mejoras,
       x.decisiones, x.proxima, x.responsable_id, u.nombre AS responsable, x.estado, x.foto, x.cerrada,
       q.nombre AS cerrada_por
     FROM sgc_revisiones x LEFT JOIN usuarios u ON u.id = x.responsable_id LEFT JOIN usuarios q ON q.id = x.cerrada_por
     WHERE x.id = ? AND x.organizacion_id = ? AND x.estado <> 'descartada'`,
  )
    .bind(param(c), orgDe(c.get('user')))
    .first<Guardada>()) ?? fail(404, 'Esa revisión no existe');

/** Lo que dicen los datos entre esas fechas. Lo que «hay» es lo de hoy; lo que «ha habido», lo del periodo. */
async function cifrasDe(db: D1Database, org: number, x: Guardada): Promise<Ficha['cifras']> {
  const f = await db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM no_conformidades n WHERE n.organizacion_id = ?1 AND n.estado <> 'duplicada'
          AND n.detectada BETWEEN ?2 AND ?3) AS nc_nuevas,
        (SELECT COUNT(*) FROM no_conformidades n WHERE n.organizacion_id = ?1 AND n.estado = 'abierta') AS nc_abiertas,
        (SELECT COUNT(*) FROM calidad_auditorias n WHERE n.organizacion_id = ?1 AND n.estado = 'cerrada'
          AND substr(n.cerrada, 1, 10) BETWEEN ?2 AND ?3) AS auditorias,
        (SELECT COUNT(*) FROM controles n WHERE n.organizacion_id = ?1 AND n.estado = 'decidido'
          AND substr(n.decidido, 1, 10) BETWEEN ?2 AND ?3) AS controles,
        (SELECT COUNT(*) FROM controles n WHERE n.organizacion_id = ?1 AND n.estado = 'decidido'
          AND n.decision = 'rechazado' AND substr(n.decidido, 1, 10) BETWEEN ?2 AND ?3) AS controles_rechazados,
        (SELECT COUNT(*) FROM acciones n WHERE n.organizacion_id = ?1 AND n.estado = 'hecha'
          AND substr(n.hecha, 1, 10) BETWEEN ?2 AND ?3) AS acciones_hechas,
        (SELECT COUNT(*) FROM acciones n WHERE n.organizacion_id = ?1 AND n.eficacia = 'no_eficaz'
          AND substr(n.hecha, 1, 10) BETWEEN ?2 AND ?3) AS acciones_no_eficaces,
        (SELECT COUNT(*) FROM acciones n WHERE n.organizacion_id = ?1 AND n.estado IN ('pendiente', 'en_curso')
          AND n.fecha_limite < ?4) AS acciones_vencidas,
        (SELECT COUNT(*) FROM sgc_riesgos n JOIN sgc_riesgo_valoraciones v ON v.id =
            (SELECT MAX(z.id) FROM sgc_riesgo_valoraciones z WHERE z.riesgo_id = n.id)
          WHERE n.organizacion_id = ?1 AND n.cerrado IS NULL AND n.tipo = 'riesgo' AND v.nivel = 'alto') AS riesgos_altos,
        (SELECT COUNT(*) FROM sgc_riesgos n WHERE n.organizacion_id = ?1 AND n.cerrado IS NULL
          AND n.tipo = 'oportunidad') AS oportunidades,
        (SELECT COUNT(DISTINCT n.proveedor_id) FROM valoraciones n WHERE n.organizacion_id = ?1
          AND n.estado = 'aprobada' AND n.recomendacion <> 'mantener' AND NOT EXISTS (SELECT 1 FROM valoraciones w
            WHERE w.proveedor_id = n.proveedor_id AND w.para = n.para AND w.organizacion_id = n.organizacion_id
              AND w.estado = 'aprobada' AND w.id > n.id)) AS proveedores`,
    )
    .bind(org, x.desde, x.hasta, hoy())
    .first<Ficha['cifras']>();
  return f!;
}

/** Lo que falta para cerrarla, en palabras. */
const falta = (x: Guardada): string[] => [
  ...(x.asistentes ? [] : ['decir quién ha estado']),
  ...(x.decisiones ? [] : ['apuntar qué se ha decidido']),
];

revisionesDireccion.get('/:id', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const { foto, ...x } = await buscar(c);
  const guardada = foto ? (JSON.parse(foto) as Foto) : null;
  const previa = await db
    .prepare(
      `SELECT id, titulo, decisiones FROM sgc_revisiones WHERE organizacion_id = ?1 AND estado = 'cerrada' AND id <> ?2
         AND (fecha < ?3 OR (fecha = ?3 AND id < ?2)) ORDER BY fecha DESC, id DESC LIMIT 1`,
    )
    .bind(org, x.id, x.fecha)
    .first<{ id: number; titulo: string; decisiones: string }>();
  const accionesDe = async (id: number) =>
    (
      await db
        .prepare(`SELECT ${COLUMNAS_ACCION} ${DESDE_ACCION} WHERE x.sgc_revision_id = ? ORDER BY x.id LIMIT 200`)
        .bind(id)
        .all<Ficha['acciones'][number]>()
    ).results;
  const ve = visibles(u);
  const objetivos = guardada
    ? guardada.objetivos.map((o) => (ve.some((d) => d.codigo === o.indicador) ? o : { ...o, valor: null, llega: null }))
    : (await objetivosCon(db, u, hoy())).filter((o) => o.estado === 'abierto' || delPeriodo(o, x));
  return reply<'getSistemaCalidadRevisionesById'>(c, {
    ...{ ...x, cifras: guardada?.cifras ?? (await cifrasDe(db, org, { ...x, foto })), objetivos },
    acciones: await accionesDe(x.id),
    antes: previa ? { ...previa, acciones: await accionesDe(previa.id) } : null,
    ...{ falta: x.estado === 'preparando' ? falta({ ...x, foto }) : [], puede: tiene(u, 'ordenes.planificar') },
  });
});
const delPeriodo = (o: { cerrado: string | null }, x: { desde: string; hasta: string }) =>
  o.cerrado !== null && o.cerrado.slice(0, 10) >= x.desde && o.cerrado.slice(0, 10) <= x.hasta;

async function campos(c: Context<AppEnv>, antes: Guardada | null) {
  const b = await readOpBody<'postSistemaCalidadRevisiones'>(c);
  const fecha = optionalDate(b.fecha, 'Cuándo') ?? fail(400, 'Di cuándo es');
  const desde = optionalDate(b.desde, 'Desde cuándo') ?? fail(400, 'Di desde cuándo se repasa');
  const hasta = optionalDate(b.hasta, 'Hasta cuándo') ?? fail(400, 'Di hasta cuándo se repasa');
  if (hasta < desde) fail(400, 'No puede acabar antes de empezar');
  const proxima = optionalDate(b.proxima, 'La próxima');
  if (proxima !== null && proxima <= fecha) fail(400, 'La próxima tiene que ser después de esta');
  const responsable_id = optionalId(b.responsable_id, 'Responsable');
  if (responsable_id !== antes?.responsable_id) await comprobarPersona(c.env.DB, responsable_id, orgDe(c.get('user')));
  return {
    ...{ titulo: text(b.titulo, 'el título', 160), fecha, desde, hasta, asistentes: optionalText(b.asistentes, 1000) },
    ...{ cambios: optionalText(b.cambios, 4000), clientes: optionalText(b.clientes, 4000) },
    ...{ recursos: optionalText(b.recursos, 4000), mejoras: optionalText(b.mejoras, 4000) },
    ...{ decisiones: optionalText(b.decisiones, 4000), proxima, responsable_id },
  };
}

revisionesDireccion.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const f = await campos(c, null);
  const { meta } = await c.env.DB.prepare(
    `INSERT INTO sgc_revisiones (titulo, fecha, desde, hasta, asistentes, cambios, clientes, recursos, mejoras,
       decisiones, proxima, responsable_id, organizacion_id, creado_por)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(...Object.values(f), orgDe(u), u.id)
    .run();
  return reply<'postSistemaCalidadRevisiones'>(c, { id: meta.last_row_id }, 201);
});

revisionesDireccion.put('/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const x = await buscar(c);
  if (x.estado === 'cerrada') fail(409, 'Ya está cerrada');
  const f = await campos(c, x);
  await db.batch([
    exigir(db, `(SELECT estado FROM sgc_revisiones WHERE id = ?) = 'preparando'`, x.id),
    db
      .prepare(
        `UPDATE sgc_revisiones SET titulo = ?, fecha = ?, desde = ?, hasta = ?, asistentes = ?, cambios = ?, clientes = ?,
           recursos = ?, mejoras = ?, decisiones = ?, proxima = ?, responsable_id = ? WHERE id = ?`,
      )
      .bind(...Object.values(f), x.id),
  ]);
  return reply<'putSistemaCalidadRevisionesById'>(c, { ok: true });
});

revisionesDireccion.post('/:id/estado', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(c);
  const b = await readOpBody<'postSistemaCalidadRevisionesByIdEstado'>(c);
  const accion = oneOf(b.accion, ['cerrar', 'reabrir', 'descartar'] as const, 'Qué se hace');
  if ((accion === 'reabrir') !== (x.estado === 'cerrada'))
    fail(409, x.estado === 'cerrada' ? 'Ya está cerrada' : 'Todavía no está cerrada');
  const motivo = accion === 'reabrir' ? text(b.motivo, 'por qué', 500) : '';
  let foto: string | null = null;
  if (accion === 'cerrar') {
    const f = falta(x);
    if (f.length) fail(409, `Falta ${f.join(' y ')}`);
    // Con todas las cifras: al enseñarla se quitan las que cada uno no pueda ver.
    const objetivos = (await objetivosCon(db, u, hoy(), { todos: true })).filter(
      (o) => o.estado === 'abierto' || delPeriodo(o, x),
    );
    foto = JSON.stringify({ cifras: await cifrasDe(db, orgDe(u), x), objetivos } satisfies Foto);
  }
  const estado = { cerrar: 'cerrada', reabrir: 'preparando', descartar: 'descartada' }[accion];
  await db.batch([
    exigir(db, '(SELECT estado FROM sgc_revisiones WHERE id = ?) = ?', x.id, x.estado),
    db
      .prepare('UPDATE sgc_revisiones SET estado = ?, foto = ?, cerrada = ?, cerrada_por = ? WHERE id = ?')
      .bind(estado, foto, foto ? nowStamp() : null, foto ? u.id : null, x.id),
    ...(accion === 'descartar'
      ? [
          db
            .prepare(
              `UPDATE acciones SET estado = 'descartada' WHERE sgc_revision_id = ? AND estado IN ('pendiente', 'en_curso')`,
            )
            .bind(x.id),
        ]
      : []),
    auditar(c, {
      ...{ accion: 'sistema_calidad.revision', modulo: 'mejora', objeto: `sgc_revision:${x.id}` },
      ...{ detalle: `${accion}: ${x.titulo}`, motivo },
    }),
  ]);
  return reply<'postSistemaCalidadRevisionesByIdEstado'>(c, { ok: true });
});
