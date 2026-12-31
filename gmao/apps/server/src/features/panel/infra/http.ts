import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import { nowStamp } from '../../../shared/http.ts';
import { nivelStock } from '../../almacen/domain/stock-critico.ts';
import { cargosVisibles } from '../../costes/infra/cargos.ts';
import { SQL_COSTE_TOTAL } from '../../costes/domain/coste.ts';
import { faltaAprobarGasto, type Ejecucion } from '../../ordenes/domain/externos.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import { calibracionesQueVencen } from '../../instrumentos/infra/consultas.ts';
import { LO_QUE_VALE } from '../../habilitaciones/infra/consultas.ts';
import { estadoCaducidad, limiteAviso } from '../domain/caducidades.ts';

type Panel = OpResponse<'getPanel'>;

/**
 * Panel de control: lo que pide atención hoy en la organización (órdenes abiertas, atrasadas y urgentes, máquinas
 * paradas, stock crítico, gastos por aprobar, sugerencias nuevas y lo que caduca) y el coste del mes. Cada bloque sale
 * solo si su módulo está activado y la persona puede verlo. Se monta en /api/panel.
 */
export const panel = new Hono<AppEnv>();
panel.use('*', conPermiso('panel.ver'));

panel.get('/', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const org = orgDe(u);
  const hoy = nowStamp().slice(0, 10);
  const ajustes = await ajustesDe(db, org);
  const dias = Number(ajustes.dias_aviso_caducidad) || 0;
  const limite = limiteAviso(hoy, dias);
  const umbral = Number(ajustes.umbral_aprobacion_gasto) || 0;
  const moneda = await db
    .prepare('SELECT codigo, simbolo FROM monedas WHERE codigo = ?')
    .bind(ajustes.moneda)
    .first<{ codigo: string; simbolo: string }>();

  const { results: abiertas } = await db
    .prepare(
      `SELECT o.id, o.tipo, o.estado, o.prioridad, o.fecha_programada, o.horas_estimadas, o.ejecucion,
         o.presupuesto_externo, o.gasto_aprobado, o.gasto_rechazado, o.titulo, a.codigo AS activo_codigo
       FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.estado IN ('aviso', 'pendiente', 'asignada', 'en_curso', 'en_espera') AND ${filtroActivos(u)}`,
    )
    .all<{
      id: number;
      tipo: 'correctiva' | 'preventiva' | 'mejora';
      estado: string;
      prioridad: number;
      fecha_programada: string | null;
      horas_estimadas: number | null;
      ejecucion: Ejecucion;
      presupuesto_externo: number | null;
      gasto_aprobado: string | null;
      gasto_rechazado: string | null;
      titulo: string;
      activo_codigo: string;
    }>();
  const cuenta = <K extends string>(claves: readonly K[], de: (o: (typeof abiertas)[number]) => string) =>
    Object.fromEntries(claves.map((k) => [k, abiertas.filter((o) => de(o) === k).length])) as Record<K, number>;
  const atrasadas = abiertas.filter((o) => o.fecha_programada !== null && o.fecha_programada < hoy);
  // Un gasto rechazado espera a que quien planifica cambie el presupuesto: no sale entre los que hay que aprobar.
  const porAprobar = abiertas.filter((o) => faltaAprobarGasto(o, umbral) && !o.gasto_rechazado);

  const paradas = await db
    .prepare(`SELECT COUNT(*) AS n FROM activos a WHERE a.estado = 'parada' AND ${filtroActivos(u)}`)
    .first<{ n: number }>();

  const out: Panel = {
    organizacion: u.org?.nombre ?? '',
    moneda: moneda ?? { codigo: ajustes.moneda, simbolo: ajustes.moneda },
    ordenes: {
      abiertas: abiertas.length,
      avisos: abiertas.filter((o) => o.estado === 'aviso').length,
      urgentes: abiertas.filter((o) => o.prioridad === 1).length,
      atrasadas: atrasadas.length,
      preventivas_atrasadas: atrasadas.filter((o) => o.tipo === 'preventiva').length,
      horas_pendientes:
        Math.round(
          abiertas.filter((o) => o.estado !== 'aviso').reduce((s, o) => s + (o.horas_estimadas ?? 0), 0) * 10,
        ) / 10,
      por_tipo: cuenta(['correctiva', 'preventiva', 'mejora'] as const, (o) => o.tipo),
      por_ejecucion: cuenta(['interna', 'externa', 'mixta'] as const, (o) => o.ejecucion),
    },
    maquinas_paradas: paradas?.n ?? 0,
    gastos_por_aprobar: porAprobar.map((o) => ({
      orden_id: o.id,
      activo_codigo: o.activo_codigo,
      titulo: o.titulo,
      importe: o.presupuesto_externo ?? 0,
    })),
    stock: null,
    sugerencias_nuevas: null,
    soporte_pendiente: 0,
    caducidades: [],
    coste_mes: null,
  };

  if (u.modulos.almacen && tiene(u, 'almacen.ver')) {
    const { results } = await db
      .prepare(
        `SELECT r.id, r.codigo, r.descripcion, r.stock_minimo, r.punto_pedido, r.stock_critico,
           COALESCE((SELECT SUM(e.cantidad) FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
             WHERE e.repuesto_id = r.id AND al.organizacion_id = ?1), 0)
           - COALESCE((SELECT SUM(MAX(0, x.cantidad - COALESCE((SELECT SUM(-m.cantidad) FROM movimientos m
               WHERE m.orden_id = x.orden_id AND m.repuesto_id = x.repuesto_id), 0)))
             FROM orden_reservas x JOIN ordenes o ON o.id = x.orden_id JOIN activos ao ON ao.id = o.activo_id
             WHERE x.repuesto_id = r.id AND ao.organizacion_id = ?1
               AND o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera')), 0) AS disponible
         FROM repuestos r WHERE r.activo = 1 AND (r.stock_critico > 0 OR r.stock_minimo > 0)`,
      )
      .bind(org)
      .all<{
        id: number;
        codigo: string;
        descripcion: string;
        stock_minimo: number;
        punto_pedido: number | null;
        stock_critico: number;
        disponible: number;
      }>();
    const conNivel = results.map((r) => ({ ...r, nivel: nivelStock(r) }));
    out.stock = {
      critico: conNivel.filter((r) => r.nivel === 'critico').length,
      seguridad: conNivel.filter((r) => r.nivel === 'seguridad').length,
      a_pedir: conNivel.filter((r) => r.nivel === 'pedir').length,
      articulos: conNivel
        .filter((r) => r.nivel === 'critico' || r.nivel === 'seguridad')
        .slice(0, 20)
        .map((r) => ({
          id: r.id,
          codigo: r.codigo,
          descripcion: r.descripcion,
          disponible: r.disponible,
          nivel: r.nivel as 'critico' | 'seguridad',
        })),
    };
    const { results: calibraciones } = await db
      .prepare(
        `SELECT id, codigo || ' ' || descripcion AS nombre, proxima_calibracion AS fecha FROM repuestos
         WHERE activo = 1 AND clase = 'instrumento' AND proxima_calibracion IS NOT NULL AND proxima_calibracion <= ?`,
      )
      .bind(limite)
      .all<{ id: number; nombre: string; fecha: string }>();
    for (const x of calibraciones)
      out.caducidades.push({
        tipo: 'calibracion',
        id: x.id,
        nombre: x.nombre,
        fecha: x.fecha,
        estado: estadoCaducidad(x.fecha, hoy, dias)!,
      });
  }

  if (u.modulos.mejora && tiene(u, 'preventivo.ver')) {
    for (const x of await calibracionesQueVencen(db, limite, org))
      out.caducidades.push({
        ...{ tipo: 'instrumento', id: x.id, nombre: `${x.codigo} ${x.nombre}`, fecha: x.vence },
        estado: estadoCaducidad(x.vence, hoy, dias)!,
      });
  }

  if (u.modulos.sugerencias && tiene(u, 'sugerencias.gestionar')) {
    const s = await db
      .prepare("SELECT COUNT(*) AS n FROM sugerencias WHERE organizacion_id = ? AND estado = 'nueva'")
      .bind(org)
      .first<{ n: number }>();
    out.sugerencias_nuevas = s?.n ?? 0;
  }

  if (u.administra.length) {
    const s = await db
      .prepare(
        `SELECT COUNT(*) AS n FROM accesos_soporte WHERE estado = 'solicitado'
         AND organizacion_id IN (${u.administra.map((id) => Math.trunc(id)).join(', ')})`,
      )
      .first<{ n: number }>();
    out.soporte_pendiente = s?.n ?? 0;
  }

  const { results: habilitaciones } = await db
    .prepare(
      `SELECT h.usuario_id AS id, p.nombre || ': ' || t.nombre AS nombre, h.caduca AS fecha
       FROM ${LO_QUE_VALE} h JOIN usuarios p ON p.id = h.usuario_id JOIN tipos_habilitacion t ON t.codigo = h.tipo
       WHERE p.organizacion_id = ? AND p.activo = 1 AND h.caduca IS NOT NULL AND h.caduca <= ?
       UNION ALL
       SELECT h.usuario_id, p.nombre || ': máquina ' || a.codigo, h.caduca
       FROM habilitaciones_maquina h JOIN usuarios p ON p.id = h.usuario_id JOIN activos a ON a.id = h.activo_id
       WHERE a.organizacion_id = ? AND p.activo = 1 AND h.caduca IS NOT NULL AND h.caduca <= ?`,
    )
    .bind(org, limite, org, limite)
    .all<{ id: number; nombre: string; fecha: string }>();
  for (const x of habilitaciones)
    out.caducidades.push({
      tipo: 'habilitacion',
      id: x.id,
      nombre: x.nombre,
      fecha: x.fecha,
      estado: estadoCaducidad(x.fecha, hoy, dias)!,
    });

  if (u.modulos.proveedores && tiene(u, 'proveedores.ver')) {
    const { results: homologaciones } = await db
      .prepare(
        `SELECT id, nombre, homologado_hasta AS fecha FROM proveedores
         WHERE activo = 1 AND homologado = 1 AND homologado_hasta IS NOT NULL AND homologado_hasta <= ?`,
      )
      .bind(limite)
      .all<{ id: number; nombre: string; fecha: string }>();
    for (const x of homologaciones)
      out.caducidades.push({
        tipo: 'homologacion',
        id: x.id,
        nombre: x.nombre,
        fecha: x.fecha,
        estado: estadoCaducidad(x.fecha, hoy, dias)!,
      });
  }
  out.caducidades.sort((a, b) => a.fecha.localeCompare(b.fecha));

  if (u.modulos.costes && tiene(u, 'costes.ver')) {
    const mes = hoy.slice(0, 7);
    const r = await db
      .prepare(
        `SELECT COALESCE(SUM(${SQL_COSTE_TOTAL}), 0) AS total, COALESCE(SUM(o.coste_externo), 0) AS externo
         FROM ordenes o JOIN activos a ON a.id = o.activo_id
         WHERE o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 7) = ? AND ${filtroActivos(u)}`,
      )
      .bind(mes)
      .first<{ total: number; externo: number }>();
    const r2 = (n: number) => Math.round(n * 100) / 100;
    // Más las cuotas y los gastos sin orden, como en la pantalla de costes.
    const x = await db
      .prepare(
        `SELECT COALESCE(SUM(x.importe), 0) AS total,
           COALESCE(SUM(CASE WHEN x.partida = 'externo' THEN x.importe END), 0) AS externo
         FROM cargos x WHERE x.anulado IS NULL AND x.clase <> 'recuperacion' AND substr(x.fecha, 1, 7) = ?
           AND ${cargosVisibles(u)}`,
      )
      .bind(mes)
      .first<{ total: number; externo: number }>();
    out.coste_mes = { mes, total: r2(r!.total + x!.total), externo: r2(r!.externo + x!.externo) };
  }

  return reply<'getPanel'>(c, out);
});
