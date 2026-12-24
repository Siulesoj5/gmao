import { beforeEach, describe, expect, it } from 'vitest';
import { comparador, filtrar, opciones, pasa, resumenFiltro, type Columnas } from '#lib/ui/columnas.ts';
import { ListaColumnas } from '#lib/ui/columnas.svelte.ts';

interface Maquina {
  codigo: string;
  criticidad: string;
  horas: number | null;
  alta: string | null;
  permisos: string[];
}
const m = (
  codigo: string,
  criticidad: string,
  horas: number | null,
  alta: string | null = null,
  permisos: string[] = [],
): Maquina => ({ codigo, criticidad, horas, alta, permisos });
const LISTA = [
  m('TOR-10', 'B', 300, '2026-12-07 17:43:51', ['Torno']),
  m('TOR-2', 'A', null),
  m('fre-1', 'C', 1200, '2026-12-01', ['Torno', 'Carretilla']),
  m('TOR-1', 'A', 0, '2026-11-30'),
];
const COLUMNAS: Columnas<Maquina> = {
  codigo: { nombre: 'Máquina', valor: (x) => x.codigo },
  criticidad: { nombre: 'Criticidad', valor: (x) => x.criticidad },
  horas: { nombre: 'Horas', tipo: 'numero', unidad: 'h', valor: (x) => x.horas },
  alta: { nombre: 'Alta', tipo: 'fecha', valor: (x) => x.alta },
  permisos: { nombre: 'Permisos', valor: (x) => x.permisos.length, etiquetas: (x) => x.permisos },
};
const codigos = (l: readonly Maquina[]) => l.map((x) => x.codigo);
const por = (columna: string, desc: boolean) => codigos(LISTA.toSorted(comparador(COLUMNAS, { columna, desc })));

describe('ordenar por columna', () => {
  it('los textos sin distinguir mayúsculas y con los números por su valor', () => {
    expect(por('codigo', false)).toEqual(['fre-1', 'TOR-1', 'TOR-2', 'TOR-10']);
    expect(por('codigo', true)).toEqual(['TOR-10', 'TOR-2', 'TOR-1', 'fre-1']);
  });
  it('los vacíos van al final en los dos sentidos, y el cero no es un vacío', () => {
    expect(por('horas', false)).toEqual(['TOR-1', 'TOR-10', 'fre-1', 'TOR-2']);
    expect(por('horas', true)).toEqual(['fre-1', 'TOR-10', 'TOR-1', 'TOR-2']);
  });
  it('sin orden, o con una columna que ya no existe, se quedan como llegan', () => {
    expect(codigos(LISTA.toSorted(comparador(COLUMNAS, null)))).toEqual(codigos(LISTA));
    expect(por('otra', false)).toEqual(codigos(LISTA));
  });
});

describe('filtrar por columna', () => {
  it('por valores marcados, y todos si no hay ninguno marcado', () => {
    expect(codigos(filtrar(COLUMNAS, { criticidad: { valores: ['A', 'B'] } }, LISTA))).toEqual([
      'TOR-10',
      'TOR-2',
      'TOR-1',
    ]);
    expect(filtrar(COLUMNAS, { criticidad: { valores: [] } }, LISTA)).toHaveLength(4);
  });
  it('varias columnas a la vez', () => {
    expect(codigos(filtrar(COLUMNAS, { criticidad: { valores: ['A'] }, horas: { hasta: 10 } }, LISTA))).toEqual([
      'TOR-1',
    ]);
  });
  it('desde y hasta incluyen los extremos y dejan fuera a los que no tienen dato', () => {
    expect(codigos(filtrar(COLUMNAS, { horas: { desde: 0, hasta: 300 } }, LISTA))).toEqual(['TOR-10', 'TOR-1']);
    expect(filtrar(COLUMNAS, { horas: { desde: null, hasta: null } }, LISTA)).toHaveLength(4);
  });
  it('en las fechas, «hasta» incluye el día entero', () => {
    expect(pasa(COLUMNAS['alta']!, { desde: '2026-12-01', hasta: '2026-12-07' }, LISTA[0]!)).toBe(true);
    expect(pasa(COLUMNAS['alta']!, { hasta: '2026-12-06' }, LISTA[0]!)).toBe(false);
  });
  it('una fila con varias etiquetas pasa si coincide alguna', () => {
    expect(codigos(filtrar(COLUMNAS, { permisos: { valores: ['Carretilla'] } }, LISTA))).toEqual(['fre-1']);
  });
});

describe('opciones del filtro', () => {
  it('cuenta las filas de cada valor, con «Sin dato» al final', () => {
    expect(opciones(COLUMNAS['permisos']!, LISTA)).toEqual([
      { texto: 'Carretilla', n: 1 },
      { texto: 'Torno', n: 2 },
      { texto: 'Sin dato', n: 2 },
    ]);
  });
  it('una marcada sin filas sigue saliendo, para poder quitarla', () => {
    expect(opciones(COLUMNAS['criticidad']!, [LISTA[0]!], ['A'])).toEqual([
      { texto: 'A', n: 0 },
      { texto: 'B', n: 1 },
    ]);
  });
  it('por valor y no por orden alfabético si la columna lo pide', () => {
    const PRIORIDAD = { 1: 'Urgente', 2: 'Alta', 3: 'Normal' } as Record<number, string>;
    const c = { nombre: 'P', valor: (x: number) => x, etiquetas: (x: number) => PRIORIDAD[x]!, porValor: true };
    expect(opciones(c, [3, 1, 2, 3]).map((o) => o.texto)).toEqual(['Urgente', 'Alta', 'Normal']);
  });
});

it('resume el filtro puesto', () => {
  expect(resumenFiltro(COLUMNAS['criticidad']!, { valores: ['A', 'B'] })).toBe('A, B');
  expect(resumenFiltro(COLUMNAS['criticidad']!, { valores: ['A', 'B', 'C', 'D'] })).toBe('A, B y 2 más');
  expect(resumenFiltro(COLUMNAS['horas']!, { desde: 12000 })).toBe('desde 12.000 h');
  expect(resumenFiltro(COLUMNAS['alta']!, { desde: '2026-12-01', hasta: '2026-12-15' })).toBe(
    'del 1/12/2026 al 15/12/2026',
  );
});

describe('el estado de una lista', () => {
  beforeEach(() => localStorage.clear());
  it('pulsar el nombre ordena, da la vuelta y vuelve a como estaba; los números empiezan por el mayor', () => {
    const l = new ListaColumnas('prueba', COLUMNAS);
    const pulsar = (c: string) => {
      l.alternar(c);
      return l.orden;
    };
    expect(pulsar('codigo')).toEqual({ columna: 'codigo', desc: false });
    expect(pulsar('codigo')).toEqual({ columna: 'codigo', desc: true });
    expect(pulsar('codigo')).toBeNull();
    expect(pulsar('horas')).toEqual({ columna: 'horas', desc: true });
    expect(pulsar('horas')).toEqual({ columna: 'horas', desc: false });
    expect(pulsar('horas')).toBeNull();
  });
  it('al volver a la página siguen el orden y los filtros', () => {
    const l = new ListaColumnas('vuelta', COLUMNAS);
    l.ordenarPor('horas', true);
    l.marcar('criticidad', 'A', true);
    const otra = new ListaColumnas('vuelta', COLUMNAS);
    expect(otra.orden).toEqual({ columna: 'horas', desc: true });
    expect(codigos(otra.ordenar(otra.filtrar(LISTA)))).toEqual(['TOR-1', 'TOR-2']);
    otra.quitarFiltros();
    expect(otra.filtradas).toEqual([]);
  });
});
