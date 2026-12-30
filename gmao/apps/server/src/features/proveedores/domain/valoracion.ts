/**
 * Valoración de un proveedor, sin base de datos. La ISO 9001:2015 (apartado 8.4.1) pide criterios para evaluar a los
 * proveedores externos y guardar el resultado, pero no dice cuáles ni con qué peso: los pone cada organización.
 */

export const PARA = ['material', 'servicio'] as const;
export type Para = (typeof PARA)[number];
export const CRITERIOS = {
  material: ['entregas', 'material', 'incidencias', 'no_conformidades'],
  servicio: ['plazos', 'repite', 'no_conformidades'],
} as const satisfies Record<Para, readonly string[]>;
export type Criterio = (typeof CRITERIOS)[Para][number];
export const RECOMENDACIONES = ['mantener', 'condicionar', 'suspender', 'revisar'] as const;
export type Recomendacion = (typeof RECOMENDACIONES)[number];

export interface Modelo {
  para: Para;
  /** 0: el que trae el programa, mientras no se ponga otro. */
  numero: number;
  criterios: { criterio: Criterio; peso: number }[];
  meses: number;
  /** Con menos casos que estos, un criterio no cuenta. */
  minimo: number;
  bien: number;
  mal: number;
}
export const DE_ENTRADA: Record<Para, Modelo> = {
  material: {
    ...{ para: 'material', numero: 0, meses: 12, minimo: 3, bien: 80, mal: 60 },
    criterios: [
      { criterio: 'entregas', peso: 40 },
      { criterio: 'material', peso: 30 },
      { criterio: 'incidencias', peso: 10 },
      { criterio: 'no_conformidades', peso: 20 },
    ],
  },
  servicio: {
    ...{ para: 'servicio', numero: 0, meses: 12, minimo: 3, bien: 80, mal: 60 },
    criterios: [
      { criterio: 'plazos', peso: 40 },
      { criterio: 'repite', peso: 30 },
      { criterio: 'no_conformidades', peso: 30 },
    ],
  },
};

/** De cada criterio, cuántos casos hay y cuántos salieron bien. */
export type Hechos = Partial<Record<Criterio, { casos: number; bien: number }>>;
export interface Resultado {
  criterios: { criterio: Criterio; peso: number; casos: number; valor: number | null }[];
  nota: number | null;
  /** Qué parte del peso tiene datos, de 0 a 100. */
  cobertura: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Media de los criterios con su peso. El que no llega al mínimo de casos no cuenta, ni como cero ni como cien: su peso
 * se reparte entre los demás. Si lo que queda no llega a la mitad del peso, no hay nota.
 */
export function valorar(modelo: Modelo, hechos: Hechos): Resultado {
  const criterios = modelo.criterios.map(({ criterio, peso }) => {
    const { casos, bien } = hechos[criterio] ?? { casos: 0, bien: 0 };
    return { criterio, peso, casos, valor: casos >= modelo.minimo ? r1((100 * bien) / casos) : null };
  });
  const total = criterios.reduce((s, c) => s + c.peso, 0);
  const con = criterios.flatMap((c) => (c.valor === null ? [] : [{ peso: c.peso, valor: c.valor }]));
  const peso = con.reduce((s, c) => s + c.peso, 0);
  return {
    criterios,
    nota: peso > 0 && peso * 2 >= total ? r1(con.reduce((s, c) => s + c.peso * c.valor, 0) / peso) : null,
    cobertura: total ? Math.round((100 * peso) / total) : 0,
  };
}

/** Lo que sugiere la nota. Sin nota hay que mirarlo de otra manera. Decide una persona. */
export const sugerida = (nota: number | null, m: Pick<Modelo, 'bien' | 'mal'>): Recomendacion =>
  nota === null ? 'revisar' : nota >= m.bien ? 'mantener' : nota >= m.mal ? 'condicionar' : 'suspender';
