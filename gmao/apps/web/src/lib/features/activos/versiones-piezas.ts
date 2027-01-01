import type { Respuesta } from '#lib/api/client.ts';
import { numero } from '#lib/ui/formato.ts';

export type Version = Respuesta<'/api/activos/{id}/piezas/versiones'>[number];
type Pieza = Version['piezas'][number];

export interface Diferencia {
  repuesto_id: number;
  codigo: string;
  descripcion: string;
  que: 'entra' | 'sale' | 'cambia';
  /** En palabras: «de 2 a 4 ud», «iba en “Cabezal” y va en “Mesa”»… */
  detalle: string;
}

const cuanto = (p: Pieza) => `${numero(p.cantidad, 3)} ${p.unidad}`;
const algo = (t: string) => (t ? `«${t}»` : 'nada');

/** Qué cambia de una lista de piezas a otra posterior. */
export function comparar(antes: readonly Pieza[], ahora: readonly Pieza[]): Diferencia[] {
  const de = ({ repuesto_id, codigo, descripcion }: Pieza) => ({ repuesto_id, codigo, descripcion });
  const fila = (p: Pieza, que: Diferencia['que'], detalle: string): Diferencia => ({ ...de(p), que, detalle });
  const salen = antes.filter((p) => !ahora.some((x) => x.repuesto_id === p.repuesto_id));
  return [
    ...ahora.flatMap((p) => {
      const x = antes.find((y) => y.repuesto_id === p.repuesto_id);
      if (!x) return [fila(p, 'entra', cuanto(p))];
      const cambios = [
        ...(x.cantidad === p.cantidad ? [] : [`de ${numero(x.cantidad, 3)} a ${cuanto(p)}`]),
        ...(x.posicion === p.posicion ? [] : [`dónde va: de ${algo(x.posicion)} a ${algo(p.posicion)}`]),
        ...(x.funcion === p.funcion ? [] : [`para qué: de ${algo(x.funcion)} a ${algo(p.funcion)}`]),
        ...(x.notas === p.notas ? [] : [`notas: de ${algo(x.notas)} a ${algo(p.notas)}`]),
      ];
      return cambios.length ? [fila(p, 'cambia', cambios.join('; '))] : [];
    }),
    ...salen.map((p) => fila(p, 'sale', cuanto(p))),
  ];
}
