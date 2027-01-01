import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe } from '../../../shared/acceso.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalDate, optionalId, optionalText } from '../../../shared/http.ts';
import { lectorDeFaltas } from '../../habilitaciones/infra/comprobar.ts';
import { semanasAcordadas } from '../../ordenes/infra/fechas.ts';
import { lunesDe } from '../../plan/domain/semana.ts';
import { personasDelPlan } from '../../plan/infra/personas.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { jornadas } from '../../turnos/infra/consultas.ts';
import type { Fila } from '../domain/operaciones.ts';

/** Lo que se pone a las órdenes. Lo que no se dice se queda como está. */
export interface ValoresOrden {
  fecha_programada?: string;
  asignado_id?: number;
  /** De la tabla de motivos, para mover lo que cae en una semana ya acordada. */
  motivo_fecha?: string;
}

const PLANIFICABLE = ['pendiente', 'asignada', 'en_curso', 'en_espera'];
/** Los días que se miran de una vez en los turnos. */
const MAX_DIAS = 60;

const corta = (f: string) => f.split('-').reverse().join('/');
const horas = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')} h`;

export async function leerValoresOrden(c: Context<AppEnv>, v: Record<string, unknown>): Promise<ValoresOrden> {
  const fecha = optionalDate(v.fecha_programada, 'Día');
  const persona = optionalId(v.asignado_id, 'Persona');
  if (!fecha && persona === null) fail(400, 'Di qué día o qué persona');
  if (persona !== null && !(await personasDelPlan(c.env.DB, orgDe(c.get('user')))).some((p) => p.id === persona))
    fail(400, 'Solo se puede asignar a técnicos o responsables activos de esta organización');
  return {
    ...(fecha ? { fecha_programada: fecha } : {}),
    ...(persona === null ? {} : { asignado_id: persona }),
    motivo_fecha: optionalText(v.motivo_fecha, 20),
  };
}

/** Lo que pasaría con cada orden y, para las que cambian, a quién se le junta más trabajo del que le cabe ese día. */
export async function planearOrdenes(c: Context<AppEnv>, ids: number[], v: ValoresOrden) {
  const db = c.env.DB;
  const u = c.get('user');
  const hoy = new Date().toISOString().slice(0, 10);
  const [{ results: ordenes }, personas, acordadas] = await Promise.all([
    db
      .prepare(
        `SELECT o.id, o.id || ' · ' || o.titulo || ' (' || a.codigo || ')' AS nombre, o.estado, o.activo_id,
           o.fecha_programada AS dia, o.asignado_id AS persona_id, p.nombre AS persona
         FROM ordenes o JOIN activos a ON a.id = o.activo_id LEFT JOIN usuarios p ON p.id = o.asignado_id
         WHERE o.id IN (SELECT value FROM json_each(?)) AND ${filtroActivos(u)}`,
      )
      .bind(JSON.stringify(ids))
      .all<{
        id: number;
        nombre: string;
        estado: string;
        activo_id: number;
        dia: string | null;
        persona_id: number | null;
        persona: string | null;
      }>(),
    personasDelPlan(db, orgDe(u)),
    semanasAcordadas(db, orgDe(u)),
  ]);
  const nueva = personas.find((p) => p.id === v.asignado_id);
  const falta = await lectorDeFaltas(
    db,
    ordenes.map((o) => o.activo_id),
    nueva ? [nueva.id] : [],
    hoy,
  );

  const cambian: { id: number; dia: string | null; persona_id: number | null }[] = [];
  const pasos = ids.map((id) => {
    const fila = (x: Partial<Fila>) => ({
      fila: { id, nombre: null, resultado: 'cambia', antes: null, despues: null, mensaje: '', ...x } as Fila,
    });
    const o = ordenes.find((x) => x.id === id);
    if (!o) return fila({ resultado: 'fuera_de_ambito', mensaje: 'No es de tu ámbito' });
    const dia = v.fecha_programada ?? o.dia;
    const persona_id = v.asignado_id ?? o.persona_id;
    const como = (d: string | null, p: string | null) => `${d ? corta(d) : 'sin día'}, ${p ?? 'sin asignar'}`;
    const base = { nombre: o.nombre, antes: como(o.dia, o.persona) };
    if (!PLANIFICABLE.includes(o.estado))
      return fila({ ...base, resultado: 'error', mensaje: 'Solo se planifican órdenes aprobadas y sin terminar' });
    if (dia === o.dia && persona_id === o.persona_id)
      return fila({ ...base, resultado: 'sin_cambio', despues: base.antes });
    const lefalta = nueva && nueva.id !== o.persona_id ? falta(o.activo_id, nueva.id) : [];
    if (lefalta.length)
      return fila({
        ...{ ...base, resultado: 'error' },
        mensaje: `Esa persona no está habilitada para esta máquina: le falta ${lefalta.join(', ')}`,
      });
    if (!v.motivo_fecha && [o.dia, dia].some((d) => d !== null && acordadas.includes(lunesDe(d))))
      return fila({ ...base, resultado: 'error', mensaje: 'Esa semana ya está acordada: elige por qué se cambia' });
    cambian.push({ id, dia, persona_id });
    return fila({ ...base, despues: como(dia, nueva?.nombre ?? o.persona) });
  });
  return { pasos, avisos: await seJunta(db, orgDe(u), cambian, personas) };
}

/** Los días en los que, con el cambio, alguien tendría más horas de trabajo de las que tiene su jornada. */
async function seJunta(
  db: D1Database,
  org: number,
  cambian: readonly { id: number; dia: string | null; persona_id: number | null }[],
  personas: Awaited<ReturnType<typeof personasDelPlan>>,
): Promise<string[]> {
  const conSitio = cambian.filter((x) => x.dia !== null && x.persona_id !== null);
  const desde = conSitio.map((x) => x.dia!).sort()[0];
  if (!desde) return [];
  const hasta = sumarDias(desde, MAX_DIAS - 1);
  const gente = personas.filter((p) => conSitio.some((x) => x.persona_id === p.id));
  const [{ results: trabajo }, jornada] = await Promise.all([
    // Lo que ya tienen esas personas y las que cambian, estén donde estén ahora.
    db
      .prepare(
        `SELECT o.id, o.asignado_id AS persona_id, o.fecha_programada AS dia, o.horas_estimadas AS horas FROM ordenes o
         WHERE o.id IN (SELECT value FROM json_each(?1))
           OR (o.asignado_id IN (SELECT value FROM json_each(?2)) AND o.fecha_programada BETWEEN ?3 AND ?4
             AND o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera') AND o.ejecucion <> 'externa')`,
      )
      .bind(JSON.stringify(conSitio.map((x) => x.id)), JSON.stringify(gente.map((p) => p.id)), desde, hasta)
      .all<{ id: number; persona_id: number | null; dia: string | null; horas: number | null }>(),
    jornadas(db, org, gente, desde, hasta),
  ]);
  const queda = trabajo.map((o) => ({ ...o, ...conSitio.find((x) => x.id === o.id) }));
  const avisos: string[] = [];
  for (const p of gente)
    for (const dia of [...new Set(conSitio.filter((x) => x.persona_id === p.id).map((x) => x.dia!))].sort()) {
      const suyas = queda.filter((o) => o.persona_id === p.id && o.dia === dia);
      const total = suyas.reduce((s, o) => s + (o.horas ?? 0), 0);
      const sinHoras = suyas.filter((o) => o.horas === null).length;
      const libres = jornada.get(p.id)?.find((j) => j.dia === dia)?.libres;
      if (libres === undefined || total <= libres) continue;
      avisos.push(
        `${p.nombre} tendría ${horas(total)} de trabajo el ${corta(dia)} y su jornada es de ${horas(libres)}` +
          (sinHoras ? `, sin contar ${sinHoras} sin horas previstas` : ''),
      );
    }
  return avisos;
}
