import type { Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { param } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import {
  avisarPropuesta,
  conAprobacion,
  sentenciaProponerNuevos,
  sentenciasCambiar,
} from '../../preventivo/infra/versiones.ts';
import {
  CAMPOS_PLANTILLA,
  comparar,
  contenido,
  planDe,
  type PlanDeMaquina,
  type Plantilla,
} from '../domain/plantillas.ts';

const COLUMNAS = CAMPOS_PLANTILLA.join(', ');

/** Las máquinas de un modelo que ve la persona, sin las de baja, con cada plantilla y el plan que le corresponde. */
async function maquinasConPlantillas(c: Context<AppEnv>, modelo: number) {
  const db = c.env.DB;
  const suyas = `a.modelo_id = ? AND a.estado != 'baja' AND ${filtroActivos(c.get('user'))}`;
  const [t, a, p] = await Promise.all([
    db
      .prepare(`SELECT id, revision, ${COLUMNAS} FROM modelo_planes WHERE modelo_id = ? ORDER BY id`)
      .bind(modelo)
      .all<Plantilla>(),
    db
      .prepare(`SELECT a.id, a.codigo, a.nombre FROM activos a WHERE ${suyas} ORDER BY a.codigo`)
      .bind(modelo)
      .all<{ id: number; codigo: string; nombre: string }>(),
    db
      .prepare(
        `SELECT p.id, p.activo_id, p.plantilla_id, p.plantilla_revision, p.tipo_inspeccion, p.emision,
           EXISTS (SELECT 1 FROM plan_versiones v WHERE v.plan_id = p.id
             AND v.estado IN ('pendiente', 'aprobada')) AS cambio_abierto,
           ${CAMPOS_PLANTILLA.map((k) => `p.${k}`).join(', ')}
         FROM planes p JOIN activos a ON a.id = p.activo_id WHERE ${suyas} ORDER BY p.id`,
      )
      .bind(modelo)
      .all<PlanDeMaquina>(),
  ]);
  const deMaquina = new Map<number, PlanDeMaquina[]>();
  for (const x of p.results) deMaquina.set(x.activo_id, [...(deMaquina.get(x.activo_id) ?? []), x]);
  return a.results.map((m) => ({
    ...m,
    planes: t.results.map((plantilla) => {
      const plan = planDe(plantilla, deMaquina.get(m.id) ?? []);
      return { plantilla, plan, ...comparar(plantilla, plan) };
    }),
  }));
}

/** Las plantillas de un modelo en sus máquinas. Se monta en las rutas de /api/modelos. */
export function rutasPlantillas(modelos: Hono<AppEnv>) {
  modelos.get('/:id/maquinas', async (c) => {
    requirePermiso(c, 'preventivo.ver');
    const maquinas = await maquinasConPlantillas(c, param(c));
    type Respuesta = OpResponse<'getModelosByIdMaquinas'>;
    return reply<'getModelosByIdMaquinas'>(
      c,
      maquinas.map((m) => ({
        ...m,
        planes: m.planes.map((x): Respuesta[number]['planes'][number] => ({
          plantilla_id: x.plantilla.id,
          titulo: String(x.plantilla.titulo),
          plan_id: x.plan?.id ?? null,
          estado: x.estado,
          cambios: x.cambios,
          esperando: x.plan?.cambio_abierto === 1,
        })),
      })),
    );
  });

  /** Deja los planes elegidos como su plantilla. No toca cuándo se hicieron, ni su proveedor, ni si están parados. */
  modelos.post('/:id/maquinas', async (c) => {
    requirePermiso(c, 'preventivo.gestionar');
    const db = c.env.DB;
    const id = param(c);
    const { aplicar } = await readOpBody<'postModelosByIdMaquinas'>(c);
    if (!Array.isArray(aplicar) || !aplicar.length) fail(400, 'Marca al menos un plan');
    const pedidos = new Set(aplicar.map((x) => `${x.activo_id}-${x.plantilla_id}`));
    const elegidos = (await maquinasConPlantillas(c, id)).flatMap((m) =>
      m.planes.filter((x) => pedidos.delete(`${m.id}-${x.plantilla.id}`)).map((x) => ({ ...x, activo_id: m.id })),
    );
    if (pedidos.size) fail(409, 'Alguna máquina o algún plan ya no está en este modelo: ábrelo otra vez');
    const nuevos = elegidos.filter((x) => !x.plan);
    const distintos = elegidos.flatMap((x) => (x.plan ? [{ ...x, plan: x.plan }] : []));
    const u = c.get('user');
    const aprobar = await conAprobacion(db, orgDe(u));
    const cambian = distintos.filter((x) => x.cambios);
    if (cambian.some((x) => x.plan.cambio_abierto))
      fail(409, 'Alguno de esos planes ya tiene un cambio esperando: apruébalo o retíralo antes');
    await db.batch([
      // Si alguien cambia una plantilla mientras tanto, no se pone la de antes.
      exigir(
        db,
        `NOT EXISTS (SELECT 1 FROM json_each(?) j LEFT JOIN modelo_planes t ON t.id = j.value ->> 'id'
           WHERE t.revision IS NOT j.value ->> 'revision')`,
        JSON.stringify(elegidos.map((x) => ({ id: x.plantilla.id, revision: x.plantilla.revision }))),
      ),
      ...sentenciasNuevos(
        db,
        nuevos.map((x) => ({ activo_id: x.activo_id, plantilla_id: x.plantilla.id })),
        u.id,
        aprobar,
      ),
      ...sentenciasCambiar(
        db,
        cambian.map((x) => ({
          plan_id: x.plan.id,
          datos: { ...contenido(x.plantilla), tipo_inspeccion: x.plan.tipo_inspeccion, emision: x.plan.emision },
          cambios: `De la plantilla de su modelo. ${x.cambios}`.slice(0, 1000),
          ...{ plantilla_id: x.plantilla.id, plantilla_revision: x.plantilla.revision },
        })),
        u.id,
        aprobar,
      ),
      // Los que ya decían lo mismo solo se unen a su plantilla.
      db
        .prepare(
          `UPDATE planes SET plantilla_id = j.value ->> 'plantilla_id', plantilla_revision = j.value ->> 'revision'
           FROM json_each(?) j WHERE planes.id = j.value ->> 'id'`,
        )
        .bind(
          JSON.stringify(
            distintos
              .filter((x) => !x.cambios)
              .map((x) => ({ id: x.plan.id, plantilla_id: x.plantilla.id, revision: x.plantilla.revision })),
          ),
        ),
      ...(aprobar && nuevos.length + cambian.length
        ? avisarPropuesta(
            db,
            orgDe(u),
            u.id,
            `Planes por aprobar, de la plantilla de un modelo: ${nuevos.length + cambian.length}`,
            `/modelos/${id}`,
          )
        : []),
      auditar(c, {
        accion: 'planes.plantilla',
        modulo: 'preventivo',
        objeto: `modelo:${id}`,
        detalle: `${nuevos.length} planes nuevos y ${cambian.length} cambiados`,
      }),
    ]);
    return reply<'postModelosByIdMaquinas'>(c, {
      creados: nuevos.length,
      cambiados: cambian.length,
      por_aprobar: aprobar,
    });
  });
}

/** Crea en cada máquina el plan de su plantilla, si aún no lo tiene. Cuenta desde hoy y desde las horas que lleva. */
export function sentenciasNuevos(
  db: D1Database,
  pares: readonly { activo_id: number; plantilla_id: number }[],
  usuario: number,
  aprobar: boolean,
): D1PreparedStatement[] {
  if (!pares.length) return [];
  const json = JSON.stringify(pares);
  return [
    db
      .prepare(
        `INSERT INTO planes (activo_id, ${COLUMNAS}, ultima_fecha, ultimas_horas, dia_mes, plantilla_id,
           plantilla_revision, activo, version)
         SELECT a.id, ${CAMPOS_PLANTILLA.map((k) => `t.${k}`).join(', ')}, date('now'), a.horas_uso,
           CAST(strftime('%d', 'now') AS INTEGER), t.id, t.revision,
           ${aprobar ? '0, 0' : '1, 1'}
         FROM json_each(?) j JOIN activos a ON a.id = j.value ->> 'activo_id'
         JOIN modelo_planes t ON t.id = j.value ->> 'plantilla_id' AND t.modelo_id = a.modelo_id
         WHERE NOT EXISTS (SELECT 1 FROM planes p WHERE p.activo_id = a.id
           AND (p.plantilla_id = t.id OR (p.plantilla_id IS NULL AND lower(p.titulo) = lower(t.titulo))))`,
      )
      .bind(json),
    // Los que se acaban de crear son los de esas plantillas que todavía no tienen nada apuntado.
    db
      .prepare(
        `INSERT INTO plan_cambios (plan_id, que, detalle, usuario_id)
         SELECT p.id, 'creado', 'De la plantilla de su modelo', ? FROM json_each(?) j
         JOIN planes p ON p.activo_id = j.value ->> 'activo_id' AND p.plantilla_id = j.value ->> 'plantilla_id'
         WHERE NOT EXISTS (SELECT 1 FROM plan_cambios x WHERE x.plan_id = p.id)`,
      )
      .bind(usuario, json),
    ...(aprobar
      ? [
          sentenciaProponerNuevos(
            db,
            `SELECT x.id FROM json_each(?) j JOIN planes x ON x.activo_id = j.value ->> 'activo_id'
             AND x.plantilla_id = j.value ->> 'plantilla_id'`,
            usuario,
            json,
          ),
        ]
      : []),
  ];
}
