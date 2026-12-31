import type { Respuesta } from '#lib/api/client.ts';

/** Textos y cálculos de las paradas programadas. */
export type Parada = Respuesta<'/api/paradas/{id}'>;
export type Trabajo = Parada['trabajos'][number];
export type Fase = Trabajo['fase'];
export type Relacion = Trabajo['antes'][number]['tipo'];

export const FASES: Record<Fase, string> = {
  preparacion: 'Preparación',
  intervencion: 'Intervención',
  pruebas: 'Pruebas',
  retorno: 'Vuelta al servicio',
};
export const ESTADOS: Record<Parada['estado'], { nombre: string; tono: string }> = {
  propuesta: { nombre: 'Propuesta', tono: 'aviso' },
  acordada: { nombre: 'Acordada', tono: '' },
  terminada: { nombre: 'Terminada', tono: 'bien' },
  cancelada: { nombre: 'Cancelada', tono: 'gris' },
};
/** Se lee «este trabajo… {otro}». */
export const RELACIONES: Record<Relacion, string> = {
  FC: 'Empieza cuando acaba',
  CC: 'Empieza a la vez que',
  FF: 'Acaba a la vez que',
  CF: 'Acaba cuando empieza',
};

/** Las fechas de la parada son del reloj del centro; las del servidor («hecho», «inicio») van en hora universal. */
const delCentro = (s: string) => new Date(s.replace(' ', 'T')).getTime();
const delServidor = (s: string) => new Date(`${s.replace(' ', 'T')}Z`).getTime();

export interface Barra {
  izquierda: number;
  ancho: number;
}

/** Dónde va cada barra, en tanto por ciento del dibujo. Lo que se sale por los lados se recorta. */
export function escala(desde: string, hasta: string) {
  const a = delCentro(`${desde} 00:00`);
  const b = delCentro(`${hasta} 00:00`) + 86_400_000;
  const pos = (ms: number) => Math.min(100, Math.max(0, ((ms - a) / (b - a)) * 100));
  const barra = (i: number, f: number): Barra => ({ izquierda: pos(i), ancho: Math.max(0, pos(f) - pos(i)) });
  return {
    prevista: (t: { desde: string; hasta: string }) => barra(delCentro(t.desde), delCentro(t.hasta)),
    real: (t: { real_inicio: string | null; real_fin: string | null }, ahora = Date.now()) =>
      t.real_inicio
        ? barra(delServidor(t.real_inicio), t.real_fin ? delServidor(t.real_fin) : ahora)
        : t.real_fin
          ? barra(delServidor(t.real_fin), delServidor(t.real_fin))
          : null,
  };
}

/** Los días del dibujo. Si son muchos, solo se escriben algunos. */
export function marcas(desde: string, hasta: string, maximo = 10): { dia: string; izquierda: number }[] {
  const a = Date.parse(`${desde}T00:00:00Z`);
  const n = Math.round((Date.parse(`${hasta}T00:00:00Z`) - a) / 86_400_000) + 1;
  const paso = Math.ceil(n / maximo);
  return Array.from({ length: Math.ceil(n / paso) }, (_, i) => ({
    dia: new Date(a + i * paso * 86_400_000).toISOString().slice(0, 10),
    izquierda: ((i * paso) / n) * 100,
  }));
}

/** El último día que hace falta dibujar: el de la ventana o, si no caben los trabajos, el del último. */
export const ultimoDia = (p: Pick<Parada, 'hasta' | 'trabajos'>): string =>
  p.trabajos.reduce((m, t) => (t.hasta.slice(0, 10) > m ? t.hasta.slice(0, 10) : m), p.hasta);

/** Días de más (o de menos) que acabó, o que se prevé que acabe, respecto a lo acordado. */
export function desvio(t: Pick<Trabajo, 'id' | 'hasta' | 'real_fin'>, base: Parada['bases'][number] | undefined) {
  const b = base?.trabajos.find((x) => x.trabajo_id === t.id);
  if (!b) return null;
  const fin = t.real_fin ? delServidor(t.real_fin) : delCentro(t.hasta);
  return { dias: Math.round(((fin - delCentro(b.fin)) / 86_400_000) * 10) / 10, real: t.real_fin !== null };
}

/** Horas hechas sobre las previstas. Con solo hitos, los hechos sobre todos. */
export function avance(trabajos: readonly Pick<Trabajo, 'horas' | 'real_fin'>[]): number {
  const peso = trabajos.some((t) => t.horas > 0) ? (t: { horas: number }) => t.horas : () => 1;
  const suma = (l: readonly { horas: number }[]) => l.reduce((s, t) => s + peso(t), 0);
  const todo = suma(trabajos);
  return todo ? Math.round((suma(trabajos.filter((t) => t.real_fin)) / todo) * 100) : 0;
}

/** Los trabajos que hace la misma persona a la vez. */
export function aLaVez(trabajos: readonly Trabajo[]): [Trabajo, Trabajo][] {
  const con = trabajos.filter((t) => t.asignado_id !== null && t.horas > 0);
  return con.flatMap((a, i) =>
    con
      .slice(i + 1)
      .filter((b) => a.asignado_id === b.asignado_id && a.inicio < b.fin && b.inicio < a.fin)
      .map((b): [Trabajo, Trabajo] => [a, b]),
  );
}
