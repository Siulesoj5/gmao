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
