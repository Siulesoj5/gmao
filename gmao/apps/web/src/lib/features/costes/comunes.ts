import type { Respuesta } from '#lib/api/client.ts';

export type Datos = Respuesta<'/api/costes/comunes'>;
export type Maquina = Datos['maquinas'][number];
export type Clave = Datos['guardados'][number]['clave'];

export const CLAVES: Record<Clave, string> = {
  iguales: 'A partes iguales',
  gasto: 'Según lo gastado en cada una',
  valor: 'Según lo que vale cada una',
  horas: 'Según las horas que ha trabajado',
  piezas: 'Según las piezas que ha hecho',
  mano: 'A mano (metros, potencia…)',
};

export const pesoDe = (m: Maquina, clave: Clave, mano: Readonly<Record<number, number | null>>): number =>
  clave === 'iguales' ? 1 : clave === 'mano' ? (mano[m.id] ?? 0) : (m[clave] ?? 0);

/**
 * Lo que le toca a cada una, con la misma regla que el servidor al guardarlo (`costes/domain/reparto.ts`): al céntimo
 * hacia abajo, y los que sobran, a las que más habían perdido.
 */
export function repartir(importe: number, pesos: readonly number[]): number[] {
  const suma = pesos.reduce((s, p) => s + p, 0);
  if (!(suma > 0)) return pesos.map(() => 0);
  const total = Math.round(importe * 100);
  const justo = pesos.map((p) => (total * p) / suma);
  const centimos = justo.map((x) => Math.floor(x + 1e-9));
  const orden = justo.map((x, i) => [x - centimos[i]!, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const sobran = total - centimos.reduce((s, x) => s + x, 0);
  for (const [, i] of orden.slice(0, sobran)) centimos[i]!++;
  return centimos.map((x) => x / 100);
}
