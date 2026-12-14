import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requirePermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { ESPECIALIDADES, puede } from '../../usuarios/domain/roles.ts';
import { buscarActivo } from '../../activos/infra/d1-repo.ts';
import { leerCierre, TIPOS, type Tipo } from '../domain/cierre.ts';
import { ACCIONES, accionesPosibles, comprobarTransicion, ESTADOS, type Estado } from '../domain/estados.ts';
import {
  apunteHistorial,
  buscarOrden,
  comprobarAsignable,
  comprobarCodigos,
  historial,
  listarOrdenes,
} from './d1-repo.ts';

/** Órdenes de trabajo: avisos, planificación, ejecución y cierre. Se monta en /api/ordenes. */
export const ordenes = new Hono<AppEnv>();

ordenes.get('/', async (c) => {
  const u = c.get('user');
  const estado = c.req.query('estado');
  if (estado && estado !== 'abiertas' && !(ESTADOS as readonly string[]).includes(estado))
    fail(400, 'Estado no válido');
  const soloMias = c.req.query('mias') === '1' || !puede(u.rol, 'ordenes.ver_todas');
  return reply<'getOrdenes'>(
    c,
    await listarOrdenes(c.env.DB, {
      estado,
      activoId: Number(c.req.query('activo_id')) || undefined,
      de: soloMias ? u.id : undefined,
    }),
  );
});

/**
 * Quien solo puede avisar crea un aviso de avería («aviso»). Quien planifica crea la orden ya aprobada, de cualquier
 * tipo, y puede asignarla en el mismo paso.
 */
ordenes.post('/', async (c) => {
  requirePermiso(c, 'ordenes.avisar');
  const u = c.get('user');
  const b = await readOpBody<'postOrdenes'>(c);
  const activo = await buscarActivo(c.env.DB, Number(b.activo_id) || fail(400, 'Elige la máquina'));
  const planifica = puede(u.rol, 'ordenes.planificar');
  const tipo: Tipo = planifica ? oneOf(b.tipo ?? 'correctiva', TIPOS, 'Tipo') : 'correctiva';
  const asignado = planifica ? optionalNumber(b.asignado_id, 'Persona asignada', 1, Number.MAX_SAFE_INTEGER) : null;
  if (asignado) await comprobarAsignable(c.env.DB, asignado);
  const estado: Estado = !planifica ? 'aviso' : asignado ? 'asignada' : 'pendiente';
  const fila = await c.env.DB.prepare(
    `INSERT INTO ordenes (activo_id, tipo, prioridad, estado, titulo, descripcion, especialidad, solicitante_id,
       asignado_id, horas_uso_fallo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  )
    .bind(
      activo.id,
      tipo,
      optionalNumber(b.prioridad, 'Prioridad', 1, 4) ?? 3,
      estado,
      text(b.titulo, 'el título', 160),
      optionalText(b.descripcion, 4000),
      b.especialidad ? oneOf(b.especialidad, ESPECIALIDADES, 'Especialidad') : '',
      u.id,
      asignado,
      tipo === 'correctiva' ? activo.horas_uso : null,
    )
    .first<{ id: number }>();
  await apunteHistorial(c.env.DB, fila!.id, u.id, null, estado).run();
  return reply<'postOrdenes'>(c, { id: fila!.id }, 201);
});

ordenes.get('/:id', async (c) => {
  const u = c.get('user');
  const o = await buscarOrden(c.env.DB, param(c));
  if (!puede(u.rol, 'ordenes.ver_todas') && o.solicitante_id !== u.id && o.asignado_id !== u.id) {
    fail(404, 'Esa orden no existe');
  }
  return reply<'getOrdenesById'>(c, {
    ...o,
    historial: await historial(c.env.DB, o.id),
    acciones: accionesPosibles({ estado: o.estado as Estado, asignado_id: o.asignado_id }, u),
  });
});

/** Cambia el estado de la orden. «asignar» necesita `asignado_id`; «terminar», los datos del cierre. */
ordenes.post('/:id/acciones', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c));
  const b = await readOpBody<'postOrdenesByIdAcciones'>(c);
  const accion = oneOf(b.accion, ACCIONES, 'Acción');
  const de = o.estado as Estado;
  const a = comprobarTransicion({ estado: de, asignado_id: o.asignado_id }, accion, u);
  const ahora = nowStamp();
  const stmts: D1PreparedStatement[] = [];

  if (accion === 'asignar') {
    const quien =
      optionalNumber(b.asignado_id, 'Persona asignada', 1, Number.MAX_SAFE_INTEGER) ??
      fail(400, 'Elige a quién asignarla');
    await comprobarAsignable(db, quien);
    stmts.push(db.prepare('UPDATE ordenes SET asignado_id = ? WHERE id = ?').bind(quien, o.id));
  }
  if (accion === 'iniciar')
    stmts.push(db.prepare('UPDATE ordenes SET inicio = COALESCE(inicio, ?) WHERE id = ?').bind(ahora, o.id));
  if (accion === 'terminar') {
    const cierre = leerCierre(o.tipo as Tipo, b);
    await comprobarCodigos(db, o.activo_id, cierre);
    stmts.push(
      db
        .prepare(
          `UPDATE ordenes SET fin = ?, trabajo_realizado = ?, horas_trabajo = ?, horas_parada = ?, coste_materiales = ?,
             elemento_id = ?, modo = ?, mecanismo = ?, causa = ?, deteccion = ? WHERE id = ?`,
        )
        .bind(
          ahora,
          cierre.trabajo_realizado,
          cierre.horas_trabajo,
          cierre.horas_parada,
          cierre.coste_materiales,
          cierre.elemento_id,
          cierre.modo,
          cierre.mecanismo,
          cierre.causa,
          cierre.deteccion,
          o.id,
        ),
    );
  }
  // Al cerrar una preventiva, el plan cuenta desde ahora (fecha y horas de uso de la máquina).
  if (accion === 'cerrar' && o.plan_id) {
    stmts.push(
      db
        .prepare(
          `UPDATE planes SET ultima_fecha = ?, ultimas_horas = (SELECT horas_uso FROM activos WHERE id = ?) WHERE id = ?`,
        )
        .bind((o.fin ?? ahora).slice(0, 10), o.activo_id, o.plan_id),
    );
  }
  stmts.push(db.prepare('UPDATE ordenes SET estado = ? WHERE id = ?').bind(a, o.id));
  stmts.push(apunteHistorial(db, o.id, u.id, de, a, optionalText(b.comentario, 1000)));
  await db.batch(stmts);
  return reply<'postOrdenesByIdAcciones'>(c, { ok: true, estado: a });
});
