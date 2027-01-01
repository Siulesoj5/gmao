import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, filtroOrg, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalId, optionalText } from '../../../shared/http.ts';
import { type Despachar, pedirComo } from '../../../shared/subpeticion.ts';
import { COLUMNAS_ACTIVO, CRITICIDADES } from '../../activos/domain/reglas.ts';
import {
  esOperacion,
  type Fila,
  leerIds,
  MAX_ORDENES_POR_VEZ,
  OPERACIONES,
  type Operacion,
  resumir,
} from '../domain/operaciones.ts';
import { leerValoresOrden, planearOrdenes, type ValoresOrden } from './ordenes.ts';

/**
 * Operaciones en bloque (ADR 0041). Cada ficha se cambia con la misma ruta que se usa para cambiarla sola, como la
 * persona que lo pide: valen las mismas reglas, permisos, restricciones por campo y apuntes con lo de antes y lo de
 * después. Con `simular` (por defecto) no se cambia nada: se dice qué pasaría con cada una.
 */
export function crearMasivas(despachar: Despachar) {
  const masivas = new Hono<AppEnv>();

  masivas.post('/', async (c) => {
    const b = await readOpBody<'postMasivas'>(c);
    if (!esOperacion(b.operacion)) fail(400, 'Esa operación no existe');
    const op = b.operacion;
    const def = OPERACIONES[op];
    requirePermiso(c, def.permiso);
    const ids = leerIds(b.ids);
    const motivo = optionalText(b.motivo, 300) ?? '';
    if (def.motivo && !motivo) fail(400, 'Para esta operación, di por qué');
    if (def.recurso === 'ordenes' && b.simular === false && ids.length > MAX_ORDENES_POR_VEZ)
      fail(400, `Al hacerlo, como mucho ${MAX_ORDENES_POR_VEZ} órdenes en cada petición`);
    const valores = await leerValores(c, op, b.valores ?? {});
    const simular = b.simular !== false;
    const { pasos: plan, avisos } =
      def.recurso === 'ordenes'
        ? await planearOrdenes(c, ids, valores)
        : { pasos: await planear(c, op, ids, valores), avisos: [] };
    let filas = plan.map((p) => p.fila);
    if (!simular) {
      filas = [];
      for (const p of plan)
        filas.push(p.fila.resultado === 'cambia' ? await hacer(c, despachar, op, p, valores, motivo) : p.fila);
      const r = resumir(filas);
      await auditar(c, {
        accion: 'masiva.hecha',
        modulo: 'masivas',
        objeto: `masiva:${op}`,
        detalle: `${def.nombre}: ${r.cambian} hechas, ${r.sin_cambio} sin cambio, ${r.errores} con error, ${r.fuera} fuera del ámbito`,
        motivo,
      }).run();
    }
    return reply<'postMasivas'>(c, { operacion: op, simulada: simular, resumen: resumir(filas), filas, avisos });
  });

  return masivas;
}

interface Valores extends ValoresOrden {
  criticidad?: (typeof CRITICIDADES)[number];
  ubicacion_id?: number;
  ubicacion?: string;
}

async function leerValores(c: Context<AppEnv>, op: Operacion, v: Record<string, unknown>): Promise<Valores> {
  if (op === 'ordenes.planificar') return leerValoresOrden(c, v);
  if (op === 'activos.criticidad') return { criticidad: oneOf(v.criticidad, CRITICIDADES, 'Criticidad') };
  if (op === 'activos.trasladar') {
    const id = optionalId(v.ubicacion_id, 'Ubicación') ?? fail(400, 'Elige a qué ubicación');
    // La ubicación, de la organización en la que se trabaja.
    const u = await c.env.DB.prepare(
      `SELECT nombre FROM ubicaciones x WHERE x.id = ? AND x.activo = 1 AND ${filtroOrg(c.get('user'), 'x')}`,
    )
      .bind(id)
      .first<{ nombre: string }>();
    if (!u) fail(400, 'Esa ubicación no existe aquí');
    return { ubicacion_id: id, ubicacion: u.nombre };
  }
  return {};
}

export interface Paso {
  fila: Fila;
}

/** Lo que pasaría con cada ficha, sin cambiar nada. Lo que no se ve desde aquí sale como fuera del ámbito. */
async function planear(c: Context<AppEnv>, op: Operacion, ids: number[], v: Valores): Promise<Paso[]> {
  const db = c.env.DB;
  const u = c.get('user');
  const lista = ids.join(', ');
  const fila = (id: number, x: Partial<Fila>): Paso => ({
    fila: { id, nombre: null, resultado: 'cambia', antes: null, despues: null, mensaje: '', ...x },
  });
  if (OPERACIONES[op].recurso === 'personas') {
    const { results } = await db
      .prepare(
        `SELECT u.id, u.nombre, u.activo, u.estado_cuenta, (u.organizacion_id = r.organizacion_id) AS principal
         FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id AND r.organizacion_id = ? AND r.estado = 'activa'
         WHERE u.id IN (${lista})`,
      )
      .bind(orgDe(u))
      .all<{ id: number; nombre: string; activo: number; estado_cuenta: string; principal: number }>();
    const quiere = op === 'personas.reactivar';
    return ids.map((id) => {
      const p = results.find((x) => x.id === id);
      if (!p) return fila(id, { resultado: 'fuera_de_ambito', mensaje: 'No es de la organización en la que trabajas' });
      const base = { nombre: p.nombre, antes: p.activo ? 'con acceso' : 'sin acceso' };
      if (id === u.id) return fila(id, { ...base, resultado: 'error', mensaje: 'No puedes cambiar tu propio acceso' });
      if (!p.principal)
        return fila(id, { ...base, resultado: 'error', mensaje: 'Su cuenta es de otra organización: lo cambia esa' });
      if (p.estado_cuenta === 'baja') return fila(id, { ...base, resultado: 'error', mensaje: 'Está dada de baja' });
      if (Boolean(p.activo) === quiere) return fila(id, { ...base, resultado: 'sin_cambio', despues: base.antes });
      return fila(id, { ...base, despues: quiere ? 'con acceso' : 'sin acceso' });
    });
  }
  const { results } = await db
    .prepare(
      `SELECT a.id, a.codigo || ' · ' || a.nombre AS nombre, a.criticidad, a.estado,
         (SELECT e.nivel FROM criticidad_evaluaciones e WHERE e.activo_id = a.id ORDER BY e.id DESC LIMIT 1) AS criticidad_nivel, a.ubicacion_id,
         (SELECT nombre FROM ubicaciones WHERE id = a.ubicacion_id) AS ubicacion
       FROM activos a WHERE a.id IN (${lista}) AND ${filtroActivos(u)}`,
    )
    .all<{
      id: number;
      nombre: string;
      criticidad: string;
      criticidad_nivel: string | null;
      estado: string;
      ubicacion_id: number | null;
      ubicacion: string | null;
    }>();
  return ids.map((id) => {
    const a = results.find((x) => x.id === id);
    if (!a) return fila(id, { resultado: 'fuera_de_ambito', mensaje: 'No es de tu ámbito' });
    if (a.estado === 'baja') return fila(id, { nombre: a.nombre, resultado: 'error', mensaje: 'Está dada de baja' });
    if (op === 'activos.criticidad') {
      const base = { nombre: a.nombre, antes: a.criticidad };
      if (a.criticidad_nivel !== null)
        return fila(id, {
          ...base,
          resultado: 'error',
          mensaje: 'Su criticidad sale de una evaluación: evalúala otra vez',
        });
      if (a.criticidad === v.criticidad) return fila(id, { ...base, resultado: 'sin_cambio', despues: a.criticidad });
      return fila(id, { ...base, despues: v.criticidad ?? null });
    }
    const base = { nombre: a.nombre, antes: a.ubicacion };
    if (a.ubicacion_id === v.ubicacion_id) return fila(id, { ...base, resultado: 'sin_cambio', despues: a.ubicacion });
    return fila(id, { ...base, despues: v.ubicacion ?? null });
  });
}

/** Hace el cambio de una ficha con la ruta de siempre; si la ruta lo rechaza, queda su error en esa ficha. */
async function hacer(
  c: Context<AppEnv>,
  despachar: Despachar,
  op: Operacion,
  p: Paso,
  v: Valores,
  motivo: string,
): Promise<Fila> {
  const pedir = (method: string, ruta: string, body?: unknown) => pedirComo(c, despachar, method, ruta, body);
  const id = p.fila.id;
  let r: { ok: boolean; datos: Record<string, unknown> };
  if (OPERACIONES[op].recurso === 'personas') {
    r = await pedir('PATCH', `/api/usuarios/${id}`, { activo: op === 'personas.reactivar' });
  } else if (OPERACIONES[op].recurso === 'ordenes') {
    r = await pedir('PUT', `/api/ordenes/${id}/planificacion`, {
      ...(v.fecha_programada === undefined ? {} : { fecha_programada: v.fecha_programada }),
      ...(v.asignado_id === undefined ? {} : { asignado_id: v.asignado_id }),
      ...{ motivo: v.motivo_fecha, nota: motivo },
    });
  } else {
    const ficha = await pedir('GET', `/api/activos/${id}`);
    if (!ficha.ok)
      return { ...p.fila, resultado: 'error', mensaje: String(ficha.datos.error ?? 'No se ha podido leer') };
    const body: Record<string, unknown> = Object.fromEntries(COLUMNAS_ACTIVO.map((k) => [k, ficha.datos[k] ?? null]));
    body.version = ficha.datos.version;
    if (op === 'activos.criticidad') body.criticidad = v.criticidad;
    if (op === 'activos.trasladar') body.ubicacion_id = v.ubicacion_id;
    if (motivo) body.motivo = motivo;
    r = await pedir('PUT', `/api/activos/${id}`, body);
  }
  return r.ok
    ? { ...p.fila, resultado: 'hecho', mensaje: '' }
    : { ...p.fila, resultado: 'error', mensaje: String(r.datos.error ?? 'No se ha podido hacer') };
}
