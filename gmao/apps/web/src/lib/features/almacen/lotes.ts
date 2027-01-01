import type { Respuesta } from '#lib/api/client.ts';

/** Repuestos de los que hay que saber el lote o el número de serie de cada pieza. */
export type Lotes = Respuesta<'/api/almacen/repuestos/{id}/lotes'>;
export type Control = Lotes['control'];

export interface LoteQueEntra {
  codigo: string;
  cantidad: number | null;
  caduca: string;
  certificado: string;
}

export const loteVacio = (): LoteQueEntra => ({ codigo: '', cantidad: null, caduca: '', certificado: '' });

/** Lo que se manda al servidor. Con un solo lote no hace falta escribir su cantidad: es todo lo que entra. */
export const paraEnviar = (control: Control, lotes: LoteQueEntra[]) =>
  control === 'no'
    ? {}
    : {
        lotes: lotes
          .filter((l) => l.codigo.trim())
          .map((l) => ({
            codigo: l.codigo.trim(),
            ...(control === 'lote' && l.cantidad !== null && lotes.length > 1 ? { cantidad: l.cantidad } : {}),
            ...(l.caduca ? { caduca: l.caduca } : {}),
            ...(l.certificado.trim() ? { certificado: l.certificado.trim() } : {}),
          })),
      };

/** Números de serie escritos o leídos uno por línea (o separados por comas o tabuladores). */
export const partirSeries = (texto: string): LoteQueEntra[] =>
  texto
    .split(/[\n,;\t]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((codigo) => ({ ...loteVacio(), codigo }));

type Lote = Lotes['lotes'][number];
/** Los lotes que quedan en un almacén, con cuánto hay de cada uno ahí. Vienen ya con el que antes caduca, el primero. */
export const enAlmacen = (d: Lotes, almacen: number): (Lote & { n: number })[] =>
  d.lotes.flatMap((l) => {
    const n = l.por_almacen.find((a) => a.almacen_id === almacen)?.cantidad ?? 0;
    return n > 0 ? [{ ...l, n }] : [];
  });

/** El que se puede usar y caduca antes que el elegido, si lo hay. */
export function queCaducaAntes(hay: readonly Lote[], elegido: number | null): Lote | null {
  const este = hay.find((l) => l.id === elegido);
  if (!este) return null;
  return (
    hay.find((l) => l.id !== elegido && !l.no_usar && l.caduca && (!este.caduca || l.caduca < este.caduca)) ?? null
  );
}
