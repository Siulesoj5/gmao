/**
 * Sumar lo que ha costado lo que salió mal, por lo que fue, por meses y por no conformidad. Cada partida viene ya una sola
 * vez: una orden que arregla una no conformidad no cuenta además como avería repetida.
 *
 * Son costes de fallos, uno de los cuatro grupos clásicos de los costes de la calidad (prevención, evaluación, fallos
 * internos y fallos externos: J. M. Juran, Quality Control Handbook). Son externos si los vio el cliente.
 */
export interface Partida {
  que: 'arreglar' | 'repetidas' | 'gastos' | 'material' | 'recuperado';
  /** AAAA-MM. */
  mes: string;
  importe: number;
  orden_id: number | null;
  titulo: string;
  activo_codigo: string | null;
  /** La orden en la que se arregló lo mismo antes. */
  antes: number | null;
  nc_id: number | null;
  nc_referencia: string | null;
  nc_titulo: string | null;
  nc_origen: string | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const MAX = 20;

/** Los meses de una fecha a otra, también los que no tienen nada. */
export function meses(desde: string, hasta: string): string[] {
  const l: string[] = [];
  let [a, m] = [Number(desde.slice(0, 4)), Number(desde.slice(5, 7))];
  for (;;) {
    const mes = `${String(a)}-${String(m).padStart(2, '0')}`;
    if (mes > hasta.slice(0, 7)) return l;
    l.push(mes);
    [a, m] = m === 12 ? [a + 1, 1] : [a, m + 1];
  }
}

export function juntar(partidas: readonly Partida[], desde: string, hasta: string, visibles: ReadonlySet<number>) {
  const suma = (l: readonly Partida[]) => r2(l.reduce((s, p) => s + p.importe, 0));
  const de = (q: Partida['que']) => suma(partidas.filter((p) => p.que === q));
  const gastado = partidas.filter((p) => p.que !== 'recuperado');
  const porNc = new Map<number, Partida[]>();
  for (const p of partidas) if (p.nc_id !== null) porNc.set(p.nc_id, [...(porNc.get(p.nc_id) ?? []), p]);
  return {
    total: suma(gastado),
    recuperado: de('recuperado'),
    /** De lo gastado, lo que vio el cliente y no la casa. */
    de_clientes: suma(gastado.filter((p) => p.nc_origen === 'cliente')),
    partes: { arreglar: de('arreglar'), gastos: de('gastos'), repetidas: de('repetidas'), material: de('material') },
    por_mes: meses(desde, hasta).map((mes) => ({ mes, importe: suma(gastado.filter((p) => p.mes === mes)) })),
    no_conformidades: [...porNc.entries()]
      .map(([id, l]) => ({
        ...{ id, referencia: l[0]!.nc_referencia!, titulo: l[0]!.nc_titulo!, origen: l[0]!.nc_origen! },
        importe: suma(l.filter((p) => p.que !== 'recuperado')),
        recuperado: suma(l.filter((p) => p.que === 'recuperado')),
      }))
      .filter((x) => visibles.has(x.id))
      .sort((a, b) => b.importe - a.importe || a.id - b.id)
      .slice(0, MAX),
    averias_repetidas: partidas
      .filter((p) => p.que === 'repetidas')
      .sort((a, b) => b.importe - a.importe || a.orden_id! - b.orden_id!)
      .slice(0, MAX)
      .map((p) => ({
        ...{ orden_id: p.orden_id!, titulo: p.titulo, activo_codigo: p.activo_codigo!, antes_id: p.antes! },
        importe: r2(p.importe),
      })),
  };
}
