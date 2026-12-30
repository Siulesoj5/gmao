import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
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
import { CATALOGO, cumple, definicion, type Resultado } from '../../indicadores/domain/catalogo.ts';
import { visibles } from '../../indicadores/infra/http.ts';
import { medir } from '../../indicadores/infra/medir.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';

/** Los objetivos de calidad: cómo van sale siempre de su indicador. En /api/sistema-calidad/objetivos. */
export const objetivosCalidad = new Hono<AppEnv>();

export type Objetivo = OpResponse<'getSistemaCalidadObjetivos'>['objetivos'][number];
type Fila = Pick<
  Objetivo,
  | 'id'
  | 'titulo'
  | 'indicador'
  | 'meta'
  | 'meses'
  | 'plazo'
  | 'como'
  | 'proceso_id'
  | 'proceso'
  | 'responsable_id'
  | 'responsable'
  | 'estado'
  | 'cerrado'
  | 'motivo'
> & { valor_final: number | null };

const hoy = () => nowStamp().slice(0, 10);

/** El primer día de los últimos `meses` meses, contando hasta ese día. */
export function haceMeses(dia: string, meses: number): string {
  const d = new Date(`${dia}T00:00:00Z`);
  const n = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() - meses, 1);
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(n, ultimo));
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Los objetivos con lo que valen un día. Lo que esa persona no puede ver (los costes) sale sin su valor, salvo que se
 * pidan todos para guardarlos: entonces se quita al enseñarlos.
 */
export async function objetivosCon(
  db: D1Database,
  u: SessionUser,
  dia: string,
  { id = null, todos = false }: { id?: number | null; todos?: boolean } = {},
): Promise<Objetivo[]> {
  const org = orgDe(u);
  const { results } = await db
    .prepare(
      `SELECT x.id, x.titulo, x.indicador, x.meta, x.meses, x.plazo, x.como, x.proceso_id, p.nombre AS proceso,
         x.responsable_id, u.nombre AS responsable, x.estado, x.valor_final, x.cerrado, x.motivo
       FROM sgc_objetivos x LEFT JOIN sgc_procesos p ON p.id = x.proceso_id
       LEFT JOIN usuarios u ON u.id = x.responsable_id
       WHERE x.organizacion_id = ?1 AND (?2 IS NULL OR x.id = ?2)
       ORDER BY x.estado <> 'abierto', x.plazo, x.id LIMIT 200`,
    )
    .bind(org, id)
    .all<Fila>();
  const ve = todos ? [...CATALOGO] : visibles(u);
  const medidos = new Map<number, Map<string, Resultado>>();
  for (const meses of new Set(results.filter((x) => x.estado === 'abierto').map((x) => x.meses))) {
    const codigos = new Set(results.filter((x) => x.estado === 'abierto' && x.meses === meses).map((x) => x.indicador));
    medidos.set(
      meses,
      await medir(db, {
        ...{ desde: haceMeses(dia, meses), hasta: dia, activo: null, organizacion: org },
        ...{
          maquinas: `a.organizacion_id = ${Math.trunc(org)}`,
          definiciones: ve.filter((d) => codigos.has(d.codigo)),
        },
      }),
    );
  }
  return results.map(({ valor_final, ...x }) => {
    const d = definicion(x.indicador)!;
    const oculto = !ve.includes(d);
    const r = medidos.get(x.meses)?.get(x.indicador);
    const valor = oculto ? null : x.estado === 'abierto' ? (r?.valor ?? null) : valor_final;
    return {
      ...{
        ...x,
        indicador_nombre: d.nombre,
        unidad: d.unidad,
        decimales: d.decimales,
        sentido: d.sentido,
        cuenta: d.cuenta,
      },
      ...{ valor, nota: oculto ? 'No tienes permiso para ver esta cifra' : (r?.nota ?? '') },
      llega: valor === null ? null : cumple(d.sentido, valor, { meta: x.meta, limite: null }) === 'bien',
    };
  });
}

objetivosCalidad.get('/', async (c) => {
  const u = c.get('user');
  return reply<'getSistemaCalidadObjetivos'>(c, {
    objetivos: await objetivosCon(c.env.DB, u, hoy()),
    indicadores: visibles(u)
      .filter((d) => d.con_objetivo && d.sentido !== 'sin')
      .map((d) => ({
        codigo: d.codigo,
        nombre: d.nombre,
        unidad: d.unidad,
        sentido: d.sentido,
        cuenta: d.cuenta,
        formula: d.formula,
      })),
    puede: tiene(u, 'ordenes.planificar'),
  });
});

async function campos(c: Context<AppEnv>, antes: { responsable_id: number | null; indicador: string } | null) {
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postSistemaCalidadObjetivos'>(c);
  const indicador = text(b.indicador, 'el indicador', 40);
  const d = visibles(u).find((x) => x.codigo === indicador);
  if (!d || !d.con_objetivo || d.sentido === 'sin') fail(400, 'Ese indicador no vale para un objetivo');
  const meta = optionalNumber(b.meta, 'Adónde se quiere llegar', 0, 1e9) ?? fail(400, 'Di adónde se quiere llegar');
  if (d.unidad === '%' && meta > 100) fail(400, 'Un porcentaje no pasa de 100');
  const meses = Number(b.meses ?? 12);
  if (meses !== 3 && meses !== 12) fail(400, 'Se mide con los últimos 3 o 12 meses');
  const proceso_id = optionalId(b.proceso_id, 'Proceso');
  if (
    proceso_id !== null &&
    !(await db
      .prepare('SELECT 1 FROM sgc_procesos WHERE id = ? AND organizacion_id = ?')
      .bind(proceso_id, orgDe(u))
      .first())
  )
    fail(400, 'Ese proceso no existe');
  const responsable_id = optionalId(b.responsable_id, 'Responsable');
  if (responsable_id !== antes?.responsable_id) await comprobarPersona(db, responsable_id, orgDe(u));
  return {
    ...{ titulo: text(b.titulo, 'el título', 160), indicador, meta, meses },
    plazo: optionalDate(b.plazo, 'Para cuándo') ?? fail(400, 'Di para cuándo'),
    ...{ como: optionalText(b.como, 1000), proceso_id, responsable_id },
  };
}

objetivosCalidad.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const f = await campos(c, null);
  const { meta } = await c.env.DB.prepare(
    `INSERT INTO sgc_objetivos (titulo, indicador, meta, meses, plazo, como, proceso_id, responsable_id, organizacion_id,
       creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(...Object.values(f), orgDe(u), u.id)
    .run();
  return reply<'postSistemaCalidadObjetivos'>(c, { id: meta.last_row_id }, 201);
});

const abierto = async (c: Context<AppEnv>) => {
  const x =
    (await c.env.DB.prepare(
      'SELECT id, titulo, indicador, meta, plazo, responsable_id, estado FROM sgc_objetivos WHERE id = ? AND organizacion_id = ?',
    )
      .bind(param(c), orgDe(c.get('user')))
      .first<Pick<Fila, 'id' | 'titulo' | 'indicador' | 'meta' | 'plazo' | 'responsable_id' | 'estado'>>()) ??
    fail(404, 'Ese objetivo no existe');
  if (x.estado !== 'abierto') fail(409, 'Ya está cerrado');
  // Quien no ve los costes tampoco cambia ni cierra un objetivo de costes.
  if (!visibles(c.get('user')).some((d) => d.codigo === x.indicador)) fail(403, 'No tienes permiso para esto');
  return x;
};

/** Cambiar la meta o el plazo queda apuntado: si no, siempre se llegaría. */
objetivosCalidad.put('/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const x = await abierto(c);
  const f = await campos(c, x);
  await db.batch([
    exigir(db, `(SELECT estado FROM sgc_objetivos WHERE id = ?) = 'abierto'`, x.id),
    db
      .prepare(
        `UPDATE sgc_objetivos SET titulo = ?, indicador = ?, meta = ?, meses = ?, plazo = ?, como = ?, proceso_id = ?,
           responsable_id = ? WHERE id = ?`,
      )
      .bind(...Object.values(f), x.id),
    auditar(c, {
      ...{ accion: 'sistema_calidad.objetivo', modulo: 'mejora', objeto: `sgc_objetivo:${x.id}` },
      detalle: `${f.titulo}: de ${x.meta} antes del ${x.plazo} a ${f.meta} antes del ${f.plazo}`,
    }),
  ]);
  return reply<'putSistemaCalidadObjetivosById'>(c, { ok: true });
});

objetivosCalidad.post('/:id/cerrar', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const x = await abierto(c);
  const b = await readOpBody<'postSistemaCalidadObjetivosByIdCerrar'>(c);
  const retirar = oneOf(b.accion, ['terminar', 'retirar'] as const, 'Qué se hace') === 'retirar';
  const [o] = await objetivosCon(db, u, hoy(), { id: x.id });
  // Si se ha llegado o no lo dice el indicador, no quien lo cierra.
  if (!retirar && o!.llega === null) fail(409, 'No hay datos para saber si se ha llegado. Se puede retirar');
  const estado = retirar ? 'retirado' : o!.llega ? 'cumplido' : 'no_cumplido';
  const motivo = estado === 'cumplido' ? optionalText(b.motivo, 500) : text(b.motivo, 'por qué', 500);
  await db.batch([
    exigir(db, `(SELECT estado FROM sgc_objetivos WHERE id = ?) = 'abierto'`, x.id),
    db
      .prepare(
        'UPDATE sgc_objetivos SET estado = ?, valor_final = ?, cerrado = ?, cerrado_por = ?, motivo = ? WHERE id = ?',
      )
      .bind(estado, o!.valor, nowStamp(), u.id, motivo, x.id),
    auditar(c, {
      ...{ accion: 'sistema_calidad.objetivo', modulo: 'mejora', objeto: `sgc_objetivo:${x.id}` },
      ...{ detalle: `${estado}: ${x.titulo}`, motivo },
    }),
  ]);
  return reply<'postSistemaCalidadObjetivosByIdCerrar'>(c, { estado });
});
