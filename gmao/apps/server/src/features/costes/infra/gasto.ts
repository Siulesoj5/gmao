import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe } from '../../../shared/acceso.ts';
import { conCierres } from '../domain/cierres.ts';
import { SQL_MANO_OBRA, SQL_REPUESTOS } from '../domain/coste.ts';
import { cargosVisibles } from './cargos.ts';
import { cierresDe } from './cierres.ts';

/**
 * Lo gastado en un año por mes, máquina y tipo de trabajo. Los meses cerrados salen como se cerraron; quien solo ve
 * algunas máquinas los ve como están ahora, porque el cierre es de toda la organización.
 */
export async function gastoDelAnio(c: Context<AppEnv>, anio: number) {
  const db = c.env.DB;
  const { results } = await db
    .prepare(
      `SELECT substr(o.fin, 1, 7) AS mes, o.activo_id, a.codigo, a.nombre, o.tipo,
         ${SQL_MANO_OBRA} AS mano_obra, ${SQL_REPUESTOS} AS repuestos,
         COALESCE(o.coste_materiales, 0) AS materiales, COALESCE(o.coste_externo, 0) AS externo
       FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 4) = ? AND ${filtroActivos(c.get('user'))}`,
    )
    .bind(String(anio))
    .all<{
      mes: string;
      activo_id: number;
      codigo: string;
      nombre: string;
      tipo: 'correctiva' | 'preventiva' | 'mejora';
      mano_obra: number;
      repuestos: number;
      materiales: number;
      externo: number;
    }>();
  const vacio = () => ({ mano_obra: 0, repuestos: 0, otros_materiales: 0, externo: 0, total: 0 });
  const meses = Array.from({ length: 12 }, (_, i) => ({
    mes: `${anio}-${String(i + 1).padStart(2, '0')}`,
    ...vacio(),
  }));
  const activos = new Map<number, { activo_id: number; codigo: string; nombre: string } & ReturnType<typeof vacio>>();
  const tipos = { correctiva: vacio(), preventiva: vacio(), mejora: vacio() };
  for (const f of results) {
    const p = {
      mano_obra: f.mano_obra,
      repuestos: f.repuestos,
      otros_materiales: Math.max(0, f.materiales - f.repuestos),
      externo: f.externo,
    };
    const t = p.mano_obra + p.repuestos + p.otros_materiales + p.externo;
    const sumar = (o: ReturnType<typeof vacio>) => {
      o.mano_obra += p.mano_obra;
      o.repuestos += p.repuestos;
      o.otros_materiales += p.otros_materiales;
      o.externo += p.externo;
      o.total += t;
    };
    const m = meses[Number(f.mes.slice(5, 7)) - 1];
    if (m) sumar(m);
    if (!activos.has(f.activo_id))
      activos.set(f.activo_id, { activo_id: f.activo_id, codigo: f.codigo, nombre: f.nombre, ...vacio() });
    sumar(activos.get(f.activo_id)!);
    sumar(tipos[f.tipo]);
  }
  const { results: sueltos } = await db
    .prepare(
      `SELECT substr(x.fecha, 1, 7) AS mes, x.clase, x.partida, x.importe, x.activo_id, a.codigo, a.nombre FROM cargos x
       LEFT JOIN activos a ON a.id = x.activo_id
       WHERE x.anulado IS NULL AND substr(x.fecha, 1, 4) = ? AND ${cargosVisibles(c.get('user'))}`,
    )
    .bind(String(anio))
    .all<{
      mes: string;
      clase: 'gasto' | 'cuota' | 'recuperacion';
      partida: 'materiales' | 'externo';
      importe: number;
      activo_id: number | null;
      codigo: string | null;
      nombre: string | null;
    }>();
  const general = vacio();
  let recuperado = 0;
  let sinMaquina = 0;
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
    sumar(general);
    if (f.clase === 'cuota') cuotas += f.importe;
    if (f.activo_id === null) sinMaquina += f.importe;
    else {
      if (!activos.has(f.activo_id))
        activos.set(f.activo_id, { activo_id: f.activo_id, codigo: f.codigo!, nombre: f.nombre!, ...vacio() });
      sumar(activos.get(f.activo_id)!);
    }
  }
  const u = c.get('user');
  const cierres = u.activos ? [] : await cierresDe(db, orgDe(u), anio);
  return {
    ...conCierres(
      meses,
      cierres.filter((x) => !x.reabierto),
    ),
    ...{ cierres, activos, tipos, general, recuperado, sinMaquina, cuotas },
  };
}
