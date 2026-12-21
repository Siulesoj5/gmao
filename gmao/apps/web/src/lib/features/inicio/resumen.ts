import { fechaLocal } from '#lib/ui/formato.ts';
import type { Orden } from '../ordenes/etiquetas.ts';

/**
 * Cuentas y textos de la pantalla de inicio: qué tiene pendiente cada persona y cómo han cambiado los indicadores.
 * Todo es cálculo sobre listas que ya da la API, sin pedir nada más al servidor.
 */

type OrdenInicio = Pick<Orden, 'estado' | 'prioridad' | 'creada'>;

/** Lo que tiene entre manos quien ejecuta: urgentes, en curso, por empezar y en espera. */
export function cuentasTecnico(mias: readonly OrdenInicio[]) {
  const pendientes = mias.filter((o) => o.estado !== 'terminada' && o.estado !== 'aviso');
  return {
    urgentes: pendientes.filter((o) => o.prioridad === 1).length,
    en_curso: pendientes.filter((o) => o.estado === 'en_curso').length,
    por_empezar: pendientes.filter((o) => o.estado === 'asignada' || o.estado === 'pendiente').length,
    en_espera: pendientes.filter((o) => o.estado === 'en_espera').length,
  };
}

/** Lo que espera una decisión de quien planifica: avisos, órdenes sin asignar, partes por validar y planes vencidos. */
export function cuentasResponsable(abiertas: readonly OrdenInicio[], planes: readonly { vencido: boolean }[]) {
  return {
    avisos: abiertas.filter((o) => o.estado === 'aviso').length,
    sin_asignar: abiertas.filter((o) => o.estado === 'pendiente').length,
    por_validar: abiertas.filter((o) => o.estado === 'terminada').length,
    vencidos: planes.filter((p) => p.vencido).length,
  };
}

/**
 * «Lo siguiente»: las órdenes que aún me toca mover. Primero las que tengo empezadas (es lo que estoy haciendo), y
 * después de la más urgente a la menos y, a igual prioridad, la más antigua primero. Las terminadas ya no son trabajo
 * mío (esperan a que las validen).
 */
export function loSiguiente<T extends OrdenInicio>(lista: readonly T[]): T[] {
  return lista
    .filter((o) => o.estado !== 'terminada')
    .toSorted(
      (a, b) =>
        Number(b.estado === 'en_curso') - Number(a.estado === 'en_curso') ||
        a.prioridad - b.prioridad ||
        a.creada.localeCompare(b.creada),
    );
}

/** La frase de arriba del todo. */
export function frasePendientes(total: number, urgentes: number): string {
  if (total === 0) return 'No tienes nada pendiente.';
  const cosas = total === 1 ? '1 cosa pendiente' : `${total} cosas pendientes`;
  if (urgentes === 0) return `Tienes ${cosas}.`;
  return `Tienes ${cosas}, ${urgentes === 1 ? '1 urgente' : `${urgentes} urgentes`}.`;
}

const DIA = 86_400_000;

/** Fecha del servidor («2026-12-14 10:15:00», en UTC) a Date. */
const leerFecha = (s: string) => new Date(`${s.replace(' ', 'T')}Z`);

/** Cuánto hace de una fecha del servidor, en palabras: «hoy», «ayer», «hace 3 días», «hace 2 semanas», «hace 5 meses». */
export function haceCuanto(s: string, ahora = new Date()): string {
  const dias = Math.floor((ahora.getTime() - leerFecha(s).getTime()) / DIA);
  if (Number.isNaN(dias)) return '';
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  if (dias < 14) return `hace ${dias} días`;
  if (dias < 60) return `hace ${Math.floor(dias / 7)} semanas`;
  if (dias < 730) return `hace ${Math.floor(dias / 30)} meses`;
  return `hace ${Math.floor(dias / 365)} años`;
}

/** Días que faltan hasta una fecha «AAAA-MM-DD» (negativo si ya pasó), contando días naturales en hora local. */
export function diasHasta(fecha: string, ahora = new Date()): number {
  const [a, m, d] = fecha.slice(0, 10).split('-').map(Number);
  const objetivo = Date.UTC(a!, m! - 1, d!);
  const hoy = Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  return Math.round((objetivo - hoy) / DIA);
}

export function cuandoToca(fecha: string, ahora = new Date()): string {
  const n = diasHasta(fecha, ahora);
  if (n < -1) return `venció hace ${-n} días`;
  if (n === -1) return 'venció ayer';
  if (n === 0) return 'toca hoy';
  if (n === 1) return 'toca mañana';
  return `dentro de ${n} días`;
}

/** Intervalo de N días que acaba hoy y el mismo intervalo justo antes, como fechas «AAAA-MM-DD». */
export function periodos(dias: number, ahora = new Date()) {
  const iso = (t: number) => fechaLocal(new Date(t));
  const hoy = ahora.getTime();
  return {
    actual: { desde: iso(hoy - dias * DIA), hasta: iso(hoy) },
    anterior: { desde: iso(hoy - 2 * dias * DIA), hasta: iso(hoy - dias * DIA - DIA) },
  };
}

export type Cambio = { texto: string; tono: 'mejor' | 'peor' | 'igual' };

/**
 * Cómo ha cambiado un indicador frente al periodo anterior. `mejorSiSube` dice hacia dónde es bueno: la
 * disponibilidad y el MTBF mejoran al subir; el MTTR y las averías, al bajar. Sin dato en alguno de los dos, nada.
 */
export function comparar(
  actual: number | null,
  antes: number | null,
  mejorSiSube: boolean,
  unidad = '',
  frente = 'que los 30 días anteriores',
): Cambio | null {
  if (actual === null || antes === null) return null;
  const d = Math.round((actual - antes) * 10) / 10;
  if (d === 0) return { texto: `igual ${frente}`, tono: 'igual' };
  const num = Math.abs(d).toLocaleString('es-ES', { maximumFractionDigits: 1 });
  const flecha = d > 0 ? '▲' : '▼';
  return {
    texto: `${flecha} ${num}${unidad ? ` ${unidad}` : ''} ${d > 0 ? 'más' : 'menos'} ${frente}`,
    tono: d > 0 === mejorSiSube ? 'mejor' : 'peor',
  };
}

/** «lunes, 14 de diciembre». */
export const fechaLarga = (d = new Date()) =>
  d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

/** Clase del color de cada prioridad (1 urgente … 4 baja). */
export const TONO_PRIORIDAD: Record<number, string> = { 1: 'urgente', 2: 'alta', 3: 'normal', 4: 'baja' };

interface PlanInicio {
  proxima_fecha: string | null;
  especialidad: string;
  orden_abierta: number | null;
}

/**
 * El preventivo que le interesa a un técnico en el inicio: lo vencido y lo de los próximos 7 días, de su especialidad
 * (o de cualquiera si no tiene), y sin lo que ya tiene orden abierta, que le sale en su lista de órdenes.
 */
export function preventivoParaMi<P extends PlanInicio>(planes: P[], especialidad: string, ahora = new Date()): P[] {
  return planes
    .filter(
      (p) =>
        p.proxima_fecha &&
        p.orden_abierta === null &&
        diasHasta(p.proxima_fecha, ahora) <= 7 &&
        (!especialidad || !p.especialidad || p.especialidad === especialidad),
    )
    .toSorted((a, b) => a.proxima_fecha!.localeCompare(b.proxima_fecha!));
}

/** Qué toca hacer con una orden de la lista «Por hacer» del inicio. */
export type TipoTarea = 'aviso' | 'sin_asignar' | 'validar' | 'mia' | 'mi_aviso';

type OrdenTarea = OrdenInicio & { id: number; asignado: string | null; asignado_id: number | null };

/** Orden de los tipos en la lista: primero lo que espera una decisión, después el trabajo propio. */
const ORDEN_TIPOS: readonly TipoTarea[] = ['aviso', 'sin_asignar', 'validar', 'mia', 'mi_aviso'];

/**
 * La lista «Por hacer» del inicio, en una sola columna y sin repetir órdenes. Quien planifica ve los avisos que
 * revisar, las órdenes sin asignar y los partes por validar de todo el taller; quien ejecuta, sus órdenes; quien solo
 * avisa, sus avisos abiertos. Dentro de cada tipo, de la más urgente a la menos y, a igual prioridad, la más antigua.
 */
export function porHacer<T extends OrdenTarea>(
  mias: readonly T[],
  abiertas: readonly T[],
  { planifica, ejecuta }: { planifica: boolean; ejecuta: boolean },
): { tipo: TipoTarea; orden: T }[] {
  const out: { tipo: TipoTarea; orden: T }[] = [];
  const vistas = new Set<number>();
  const meter = (tipo: TipoTarea, orden: T) => {
    if (vistas.has(orden.id)) return;
    vistas.add(orden.id);
    out.push({ tipo, orden });
  };
  if (planifica)
    for (const o of abiertas) {
      if (o.estado === 'aviso') meter('aviso', o);
      else if (o.estado === 'pendiente') meter('sin_asignar', o);
      else if (o.estado === 'terminada') meter('validar', o);
    }
  for (const o of loSiguiente(mias)) {
    if (ejecuta) meter('mia', o);
    else if (!planifica) meter('mi_aviso', o);
  }
  return out.toSorted(
    (a, b) =>
      ORDEN_TIPOS.indexOf(a.tipo) - ORDEN_TIPOS.indexOf(b.tipo) ||
      (a.tipo === 'mia' ? 0 : a.orden.prioridad - b.orden.prioridad || a.orden.creada.localeCompare(b.orden.creada)),
  );
}

/** «Iván R.», «Iván R. y Lucía M.» o «Iván R., Lucía M. y 2 más»: quiénes, sin repetir, en el orden dado. */
export function quienes(nombres: readonly (string | null)[]): string {
  const unicos = [...new Set(nombres.filter((n): n is string => !!n))];
  if (unicos.length <= 2) return unicos.join(' y ');
  return `${unicos.slice(0, 2).join(', ')} y ${unicos.length - 2} más`;
}

/**
 * La línea pequeña debajo de cada cifra del responsable, para que el número no quede suelto: el aviso más urgente, lo
 * que lleva esperando la orden sin asignar más antigua, de quién son los partes y cuántos vencidos son inspecciones
 * obligatorias.
 */
export function piesResponsable(
  abiertas: readonly (OrdenTarea & { activo_codigo: string })[],
  planes: readonly { vencido: boolean; tipo_inspeccion: string | null }[],
  ahora = new Date(),
) {
  const avisos = loSiguiente(abiertas.filter((o) => o.estado === 'aviso'));
  const sinAsignar = abiertas
    .filter((o) => o.estado === 'pendiente')
    .toSorted((a, b) => a.creada.localeCompare(b.creada));
  const partes = abiertas.filter((o) => o.estado === 'terminada');
  const vencidos = planes.filter((p) => p.vencido);
  const obligatorios = vencidos.filter((p) => p.tipo_inspeccion).length;
  const primero = avisos[0];
  return {
    avisos: primero
      ? `${primero.activo_codigo} · ${primero.prioridad === 1 ? 'urgente' : primero.prioridad === 2 ? 'alta' : 'el más antiguo'}`
      : 'ninguno nuevo',
    sin_asignar: sinAsignar[0] ? `la más antigua, ${haceCuanto(sinAsignar[0].creada, ahora)}` : 'todo repartido',
    por_validar: partes.length ? `de ${quienes(partes.map((o) => o.asignado))}` : 'nada por validar',
    vencidos: vencidos.length
      ? obligatorios
        ? `${obligatorios} ${obligatorios === 1 ? 'es inspección obligatoria' : 'son inspecciones obligatorias'}`
        : 'ninguno es obligatorio'
      : 'al día',
  };
}

const DIAS_SEMANA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

/** El día de una fecha «AAAA-MM-DD» en corto para el preventivo de la semana: «hoy», «mañana» o «mar 22». */
export function diaCorto(fecha: string, ahora = new Date()): string {
  const n = diasHasta(fecha, ahora);
  if (n < 0) return 'vencido';
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  const [a, m, d] = fecha.slice(0, 10).split('-').map(Number);
  return `${DIAS_SEMANA[new Date(a!, m! - 1, d!).getDay()]} ${d}`;
}

/**
 * El preventivo de la semana para quien planifica: lo vencido y lo de los próximos 7 días, de lo más atrasado a lo
 * más lejano. Lo que ya tiene orden abierta no sale: está en la lista de órdenes.
 */
export function preventivoSemana<P extends PlanInicio>(planes: P[], ahora = new Date()): P[] {
  return planes
    .filter((p) => p.proxima_fecha && p.orden_abierta === null && diasHasta(p.proxima_fecha, ahora) <= 7)
    .toSorted((a, b) => a.proxima_fecha!.localeCompare(b.proxima_fecha!));
}
