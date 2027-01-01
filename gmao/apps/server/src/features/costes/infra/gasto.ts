import { filtroActivos, orgDe } from '../../../shared/acceso.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { conCierres } from '../domain/cierres.ts';
import { nada } from '../domain/prevision.ts';
import { SQL_MANO_OBRA, SQL_REPUESTOS } from '../domain/coste.ts';
import { cargosVisibles } from './cargos.ts';
import { cierresDe } from './cierres.ts';

/** Las órdenes repartidas de ese año. La parte de una máquina que esa persona no ve cuenta, pero sin decir cuál es. */
async function partesDelAnio(db: D1Database, u: SessionUser, anio: number) {
  const { results } = await db
    .prepare(
      `SELECT x.orden_id, x.pct, a.id AS activo_id, a.codigo, a.nombre, COALESCE(x.centro_coste, a.centro_coste) AS centro_coste
       FROM orden_reparto_partes x JOIN ordenes o ON o.id = x.orden_id
       LEFT JOIN activos a ON a.id = x.activo_id AND ${filtroActivos(u)}
       WHERE o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 4) = ?`,
    )
    .bind(String(anio))
    .all<{
      orden_id: number;
      pct: number;
      activo_id: number | null;
      codigo: string | null;
      nombre: string | null;
      centro_coste: string | null;
    }>();
  const partes = new Map<number, typeof results>();
  for (const x of results) partes.set(x.orden_id, [...(partes.get(x.orden_id) ?? []), x]);
  return partes;
}

/**
 * Lo gastado en un año por mes, máquina y tipo de trabajo. Los meses cerrados salen como se cerraron; quien solo ve
 * algunas máquinas los ve como están ahora, porque el cierre es de toda la organización.
 */
export async function gastoDelAnio(db: D1Database, u: SessionUser, anio: number) {
  const { results } = await db
    .prepare(
      `SELECT o.id, substr(o.fin, 1, 7) AS mes, o.activo_id, a.centro_coste, a.codigo, a.nombre, o.tipo,
         ${SQL_MANO_OBRA} AS mano_obra, ${SQL_REPUESTOS} AS repuestos,
         COALESCE(o.coste_materiales, 0) AS materiales, COALESCE(o.coste_externo, 0) AS externo,
         o.factura_pendiente, COALESCE((SELECT i.estado = 'si' FROM orden_inversiones i WHERE i.orden_id = o.id), 0) AS inversion
       FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 4) = ? AND ${filtroActivos(u)}`,
    )
    .bind(String(anio))
    .all<{
      id: number;
      centro_coste: string | null;
      mes: string;
      activo_id: number;
      codigo: string;
      nombre: string;
      tipo: 'correctiva' | 'preventiva' | 'mejora';
      mano_obra: number;
      repuestos: number;
      materiales: number;
      externo: number;
      factura_pendiente: number;
      inversion: number;
    }>();
  const partes = await partesDelAnio(db, u, anio);
  const centros = new Map<string | null, number>();
  const enCentro = (centro: string | null, importe: number) =>
    centros.set(centro, (centros.get(centro) ?? 0) + importe);
  let sinMaquina = 0;
  // Lo que está dentro de lo gastado pero es una estimación, a la espera de la factura.
  let porConfirmar = 0;
  let inversion = 0;
  const vacio = () => ({ mano_obra: 0, repuestos: 0, otros_materiales: 0, externo: 0, total: 0 });
  const meses = Array.from({ length: 12 }, (_, i) => ({
    mes: `${anio}-${String(i + 1).padStart(2, '0')}`,
    ...vacio(),
  }));
  const activos = new Map<number, { activo_id: number; codigo: string; nombre: string } & ReturnType<typeof vacio>>();
  const tipos = { correctiva: vacio(), preventiva: vacio(), mejora: vacio() };
  // Lo que se repite de un año a otro: sin las inversiones, que se hacen una vez, ni las cuotas, que ya se saben.
  const habitual = { correctiva: nada(), preventiva: nada(), mejora: nada(), general: nada() };
  for (const f of results) {
    const p = {
      mano_obra: f.mano_obra,
      repuestos: f.repuestos,
      otros_materiales: Math.max(0, f.materiales - f.repuestos),
      externo: f.externo,
    };
    if (f.factura_pendiente) porConfirmar += f.externo;
    const t = p.mano_obra + p.repuestos + p.otros_materiales + p.externo;
    if (f.inversion) inversion += t;
    else {
      const h = habitual[f.tipo];
      h.mano_obra += p.mano_obra;
      h.materiales += p.repuestos + p.otros_materiales;
      h.externo += p.externo;
    }
    const sumar = (o: ReturnType<typeof vacio>, parte = 1) => {
      o.mano_obra += p.mano_obra * parte;
      o.repuestos += p.repuestos * parte;
      o.otros_materiales += p.otros_materiales * parte;
      o.externo += p.externo * parte;
      o.total += t * parte;
    };
    const m = meses[Number(f.mes.slice(5, 7)) - 1];
    if (m) sumar(m);
    // Repartida o no, el total es el mismo: solo cambia en qué máquina o centro cuenta.
    for (const q of partes.get(f.id) ?? [{ ...f, pct: 100 }]) {
      enCentro(q.centro_coste, (t * q.pct) / 100);
      if (q.activo_id === null) {
        sinMaquina += (t * q.pct) / 100;
        continue;
      }
      if (!activos.has(q.activo_id))
        activos.set(q.activo_id, { activo_id: q.activo_id, codigo: q.codigo!, nombre: q.nombre!, ...vacio() });
      sumar(activos.get(q.activo_id)!, q.pct / 100);
    }
    sumar(tipos[f.tipo]);
  }
  const { results: sueltos } = await db
    .prepare(
      `SELECT substr(x.fecha, 1, 7) AS mes, x.clase, x.partida, x.importe, x.estimado, x.inversion, x.activo_id, a.codigo, a.nombre, a.centro_coste FROM cargos x
       LEFT JOIN activos a ON a.id = x.activo_id
       WHERE x.anulado IS NULL AND substr(x.fecha, 1, 4) = ? AND ${cargosVisibles(u)}`,
    )
    .bind(String(anio))
    .all<{
      mes: string;
      clase: 'gasto' | 'cuota' | 'recuperacion';
      partida: 'materiales' | 'externo';
      importe: number;
      estimado: number;
      inversion: number;
      activo_id: number | null;
      codigo: string | null;
      nombre: string | null;
      centro_coste: string | null;
    }>();
  const general = vacio();
  let recuperado = 0;
  let cuotas = 0;
  for (const f of sueltos) {
    if (f.clase === 'recuperacion') {
      recuperado += f.importe;
      continue;
    }
    const sumar = (o: ReturnType<typeof vacio>) => {
      o[f.partida === 'externo' ? 'externo' : 'otros_materiales'] += f.importe;
      o.total += f.importe;
    };
    sumar(meses[Number(f.mes.slice(5, 7)) - 1]!);
    if (f.estimado) porConfirmar += f.importe;
    if (f.inversion) inversion += f.importe;
    else if (f.clase === 'gasto') habitual.general[f.partida] += f.importe;
    sumar(general);
    enCentro(f.centro_coste, f.importe);
    if (f.clase === 'cuota') cuotas += f.importe;
    if (f.activo_id === null) sinMaquina += f.importe;
    else {
      if (!activos.has(f.activo_id))
        activos.set(f.activo_id, { activo_id: f.activo_id, codigo: f.codigo!, nombre: f.nombre!, ...vacio() });
      sumar(activos.get(f.activo_id)!);
    }
  }
  const cierres = u.activos ? [] : await cierresDe(db, orgDe(u), anio);
  return {
    ...conCierres(
      meses,
      cierres.filter((x) => !x.reabierto),
    ),
    ...{ cierres, activos, tipos, general, recuperado, sinMaquina, cuotas, centros, porConfirmar, inversion, habitual },
  };
}
