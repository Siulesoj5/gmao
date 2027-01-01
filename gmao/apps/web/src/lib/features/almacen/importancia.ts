import type { Esquema, Respuesta } from '#lib/api/client.ts';

export type Evaluacion = Esquema<'ImportanciaRepuesto'>;
export type Fila = Respuesta<'/api/almacen/importancia'>[number];
export type Nivel = Evaluacion['nivel'];

export const NIVELES: Record<Nivel, { nombre: string; tono: 'alerta' | 'aviso' | 'gris' }> = {
  alta: { nombre: 'Importancia alta', tono: 'alerta' },
  media: { nombre: 'Importancia media', tono: 'aviso' },
  baja: { nombre: 'Importancia baja', tono: 'gris' },
};
export const SI_FALLA: Record<Evaluacion['si_falla'], string> = {
  para: 'La máquina se para',
  peor: 'Sigue, pero va peor',
  sigue: 'Sigue igual',
};
export const PLAZOS: Record<Evaluacion['plazo'], string> = { dias: 'Días', semanas: 'Semanas', meses: 'Meses' };

/** Por qué ha salido esa importancia, en una frase. */
export function explicar(e: Evaluacion): string {
  const partes = [
    SI_FALLA[e.si_falla],
    ...(e.peligro ? ['puede hacer daño a alguien'] : []),
    e.apano ? 'hay un apaño mientras llega' : 'no hay apaño',
    `tarda ${PLAZOS[e.plazo].toLowerCase()} en llegar`,
    `máquina ${e.maquina}`,
  ];
  return partes.join(', ');
}

export type Filtro = 'todos' | 'alta' | 'sin' | 'revisar' | 'ficha';
export const FILTROS: Record<Filtro, string> = {
  todos: 'Todos',
  alta: 'De importancia alta',
  sin: 'Sin mirar en alguna máquina',
  revisar: 'Por decidir o volver a mirar',
  ficha: 'La ficha no dice lo mismo',
};

/** La ficha dice que es crítico y no lo es, o al revés, o no tiene puesto lo que debería haber siempre. */
export const noCuadra = (f: Fila): boolean =>
  f.nivel !== null && ((f.nivel === 'alta') !== f.critico || f.stock_critico < f.recomendado);

export const entra = (f: Fila, filtro: Filtro, hoy: string): boolean =>
  filtro === 'alta'
    ? f.nivel === 'alta'
    : filtro === 'sin'
      ? f.sin_mirar > 0
      : filtro === 'revisar'
        ? f.propuestas > 0 || (f.revisar !== null && f.revisar <= hoy)
        : filtro === 'ficha'
          ? noCuadra(f)
          : true;

const ORDEN = { alta: 0, media: 1, baja: 2 };
export const ordenar = (filas: readonly Fila[]): Fila[] =>
  [...filas].sort(
    (a, b) => (a.nivel ? ORDEN[a.nivel] : 3) - (b.nivel ? ORDEN[b.nivel] : 3) || a.codigo.localeCompare(b.codigo),
  );
