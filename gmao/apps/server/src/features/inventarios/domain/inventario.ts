import { fail } from '../../../shared/errors.ts';

/** Inventario físico: comparar las máquinas que debería haber con las que se encuentran (ADR 0033). */
export type Resultado = 'localizada' | 'otro_sitio' | 'no_localizada';
export const RESOLUCIONES = ['traslado', 'investigar', 'baja', 'correcta'] as const;
export type Resolucion = (typeof RESOLUCIONES)[number];
export const CONDICIONES = ['', 'bien', 'danada', 'no_funciona'] as const;

export const resultadoDe = (noEsta: boolean, esperada: number | null, vista: number | null): Resultado =>
  noEsta ? 'no_localizada' : esperada === vista ? 'localizada' : 'otro_sitio';

interface Linea {
  prevista: 0 | 1;
  resultado: Resultado | null;
  resolucion: Resolucion | null;
}
/** Lo que alguien tiene que decidir. Que falte por mirar no es una discrepancia: no significa que se haya perdido. */
export const esDiscrepancia = (l: Pick<Linea, 'prevista' | 'resultado'>): boolean =>
  l.resultado !== null && (l.resultado !== 'localizada' || !l.prevista);

export const recuento = (lineas: readonly Linea[]) => ({
  previstas: lineas.filter((l) => l.prevista).length,
  localizadas: lineas.filter((l) => l.prevista && l.resultado === 'localizada').length,
  otro_sitio: lineas.filter((l) => l.prevista && l.resultado === 'otro_sitio').length,
  no_localizadas: lineas.filter((l) => l.resultado === 'no_localizada').length,
  no_previstas: lineas.filter((l) => !l.prevista && l.resultado !== 'no_localizada').length,
  pendientes: lineas.filter((l) => l.resultado === null).length,
  por_resolver: lineas.filter((l) => esDiscrepancia(l) && l.resolucion === null).length,
});

export function comprobarResolucion(l: Linea & { vista_id: number | null }, que: Resolucion, nota: string): void {
  if (!esDiscrepancia(l)) fail(409, 'Esta máquina no tiene nada que resolver');
  if (que === 'traslado' && (l.resultado !== 'otro_sitio' || l.vista_id === null))
    fail(400, 'Solo se traslada una máquina que se ha visto en otro sitio');
  if (que !== 'traslado' && !nota) fail(400, 'Explica por qué');
}

export function comprobarCierre(lineas: readonly Linea[], justificacion: string): void {
  const r = recuento(lineas);
  if (r.por_resolver) fail(409, `Quedan ${r.por_resolver} máquinas por resolver`);
  if (r.pendientes && !justificacion)
    fail(400, `Quedan ${r.pendientes} máquinas sin mirar: explica por qué se cierra así`);
}
