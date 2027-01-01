import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe } from '../../../shared/acceso.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import { oneOf } from '../../../shared/http.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import { revisionesPrevistas } from '../../preventivo/infra/prevision.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { jornadas } from '../../turnos/infra/consultas.ts';
import { CADA, periodoDe, periodosDe } from '../domain/periodos.ts';
import { personasDelPlan } from './personas.ts';

type Carga = OpResponse<'getPlanCarga'>;
type Trabajo = Carga['periodos'][number]['trabajos'][number];

const dos = (n: number) => Math.round(n * 100) / 100;
/** Los días que se miran de una vez en los turnos (ver `diasEntre`). */
const TROZO = 60;

/**
 * El trabajo que viene frente a las horas del equipo, hasta cada orden. Lo que hace entero un proveedor no cuenta. Ver
 * docs/ingenieria/adr/0155-carga-de-las-proximas-semanas.md.
 */
export async function carga(c: Context<AppEnv>) {
  const db = c.env.DB;
  const u = c.get('user');
  const cada = oneOf(c.req.query('cada') ?? 'semana', CADA, 'Cada cuánto');
  const oficio = c.req.query('especialidad') ?? '';
  const hoy = new Date().toISOString().slice(0, 10);
  const periodos = periodosDe(hoy, cada);
  const hasta = periodos.at(-1)!.hasta;
  const suyo = (e: string) => !oficio || e === oficio;

  const [personas, { results: ordenes }, previstas, ajustes] = await Promise.all([
    personasDelPlan(db, orgDe(u)),
    db
      .prepare(
        `SELECT o.id, o.titulo, o.especialidad, a.codigo AS activo, o.horas_estimadas AS horas, p.nombre AS persona,
           substr(o.fecha_programada, 1, 10) AS dia
         FROM ordenes o JOIN activos a ON a.id = o.activo_id LEFT JOIN usuarios p ON p.id = o.asignado_id
         WHERE o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera') AND o.ejecucion <> 'externa'
           AND ${filtroActivos(u)} ORDER BY dia, o.prioridad, o.id`,
      )
      .all<{
        id: number;
        titulo: string;
        especialidad: string;
        activo: string;
        horas: number | null;
        persona: string | null;
        dia: string | null;
      }>(),
    revisionesPrevistas(db, u, hoy, hasta),
    ajustesDe(db, orgDe(u)),
  ]);

  const equipo = personas.filter((p) => suyo(p.especialidad));
  const capacidad = periodos.map(() => 0);
  for (let d = hoy; d <= hasta; d = sumarDias(d, TROZO)) {
    const fin = sumarDias(d, TROZO - 1);
    for (const l of (await jornadas(db, orgDe(u), equipo, d, fin < hasta ? fin : hasta)).values())
      for (const j of l) capacidad[periodoDe(periodos, j.dia)]! += j.libres;
  }

  const trabajos: Trabajo[][] = periodos.map(() => []);
  const sinDia = { ordenes: 0, horas: 0 };
  for (const { id, especialidad, dia, ...o } of ordenes) {
    if (!suyo(especialidad)) continue;
    if (dia === null) {
      sinDia.ordenes++;
      sinDia.horas += o.horas ?? 0;
      continue;
    }
    trabajos[periodoDe(periodos, dia)]?.push({
      ...{ ...o, dia, orden_id: id, plan_id: null, atrasado: dia < hoy },
      que: o.persona === null ? 'sin_persona' : 'firme',
    });
  }
  for (const { plan_id, especialidad, dias, ...p } of previstas)
    if (suyo(especialidad))
      for (const dia of dias)
        trabajos[periodoDe(periodos, dia)]?.push({
          ...{ ...p, dia, plan_id, orden_id: null, persona: null, atrasado: false },
          que: 'previsto',
        });

  return reply<'getPlanCarga'>(c, {
    cada,
    hoy,
    reserva: Number(ajustes.hueco_urgencias) || 0,
    sin_dia: { ...sinDia, horas: dos(sinDia.horas) },
    periodos: periodos.map((p, i) => {
      const suyos = trabajos[i]!;
      const suma = (que: Trabajo['que']) =>
        dos(suyos.filter((t) => t.que === que).reduce((s, t) => s + (t.horas ?? 0), 0));
      return {
        ...p,
        capacidad: dos(capacidad[i]!),
        firme: suma('firme'),
        sin_persona: suma('sin_persona'),
        previsto: suma('previsto'),
        sin_estimar: suyos.filter((t) => t.horas === null).length,
        trabajos: suyos.sort((a, b) => a.dia.localeCompare(b.dia)),
      };
    }),
  });
}
