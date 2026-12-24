import { beforeEach, describe, expect, it } from 'vitest';
import { esAtajo } from '#lib/features/busqueda/atajo.ts';
import { accionesDe, buscarDestinos, paginasDe } from '#lib/features/busqueda/destinos.ts';
import { MAX_RECIENTES, olvidarRecientes, Recientes } from '#lib/features/busqueda/recientes.svelte.ts';
import { enlaceDe, pastilla } from '#lib/features/busqueda/resultados.ts';
import { casiIgual, trozos } from '#lib/features/busqueda/texto.ts';

const OPERADOR = ['activos.ver', 'uso.registrar', 'ordenes.avisar', 'taxonomia.ver'];

describe('pantallas y acciones que encuentra la búsqueda', () => {
  const jefe = ['ordenes.ver_todas', 'ordenes.avisar', 'ordenes.planificar', 'almacen.ver', 'indicadores.ver'];
  const { pantallas, partes } = paginasDe(jefe);
  const buscar = (q: string) => buscarDestinos([...pantallas, ...partes], q, 5).map((d) => d.nombre);

  it('por su nombre, por otra forma de llamarlas y con una errata', () => {
    expect(buscar('ordenes')[0]).toBe('Órdenes de trabajo');
    expect(buscar('stock')).toEqual(['Almacén']);
    expect(buscar('indicadroes')).toContain('Indicadores');
    expect(buscar('zzz')).toEqual([]);
  });

  it('solo las que ve la persona, también las partes de una pantalla', () => {
    const op = paginasDe(OPERADOR);
    expect(op.pantallas.map((p) => p.enlace)).not.toContain('/almacen');
    expect(op.partes.map((p) => p.nombre)).toContain('Mis órdenes');
    expect(op.partes.map((p) => p.nombre)).not.toContain('Pedidos');
    expect(op.partes.map((p) => p.nombre)).not.toContain('Avisos por aprobar');
  });

  it('quien solo avisa puede avisar; quien planifica, crear; y en solo lectura, nada', () => {
    const nombres = (p: string[], mirar = false) => accionesDe(p, [], mirar).map((a) => a.nombre);
    expect(nombres(OPERADOR)).toEqual(['Avisar de una avería']);
    expect(nombres(jefe)).toEqual(['Crear una orden de trabajo']);
    expect(nombres(jefe, true)).toEqual([]);
    expect(nombres(['almacen.gestionar'])).toEqual([]); // El módulo de almacén está apagado.
  });
});

describe('texto', () => {
  it('marca lo que coincide sin perder las tildes del original', () => {
    expect(trozos('Avería eléctrica', 'averia')).toEqual([
      { texto: 'Avería', marcado: true },
      { texto: ' eléctrica', marcado: false },
    ]);
    expect(trozos('Nada', 'x')).toEqual([{ texto: 'Nada', marcado: false }]);
  });

  it('una errata es una letra de más, de menos, cambiada o dos bailadas', () => {
    expect(['almcen', 'almaccen', 'almazen', 'alamcen'].map((x) => casiIgual(x, 'almacen'))).toEqual(
      Array(4).fill(true),
    );
    expect(casiIgual('almenas', 'almacen')).toBe(false);
  });
});

describe('resultados', () => {
  it('lo que no tiene ficha se abre en su lista ya buscado', () => {
    expect(enlaceDe({ tipo: 'maquina', enlace: '/activos/4', titulo: 'Torno' })).toBe('/activos/4');
    expect(enlaceDe({ tipo: 'plan', enlace: '/preventivo?vista=reglamentario', titulo: 'Baja & media' })).toBe(
      '/preventivo?vista=reglamentario&buscar=Baja%20%26%20media',
    );
  });

  it('solo se enseña el estado que dice algo', () => {
    expect(pastilla({ tipo: 'maquina', estado: 'servicio' })).toBeNull();
    expect(pastilla({ tipo: 'maquina', estado: 'parada' })).toEqual({ texto: 'Parada', tono: 'alerta' });
    expect(pastilla({ tipo: 'orden', estado: 'en_espera' })?.texto).toBe('En espera');
  });
});

describe('recientes', () => {
  beforeEach(() => localStorage.clear());
  const r = (id: number) => ({ tipo: 'maquina' as const, id, codigo: '', titulo: `M${id}`, enlace: `/activos/${id}` });

  it('lo último, primero, sin repetir y con un máximo; cada persona y organización, lo suyo', () => {
    const l = new Recientes(1, 1);
    for (let i = 1; i <= 8; i++) l.apuntar(r(i));
    l.apuntar(r(5));
    const otra = new Recientes(1, 1).lista.map((x) => x.id);
    expect(otra).toEqual([5, 8, 7, 6, 4, 3]);
    expect(otra).toHaveLength(MAX_RECIENTES);
    expect(new Recientes(2, 1).lista).toEqual([]);
    expect(new Recientes(1, 2).lista).toEqual([]);
  });

  it('al salir se borran, y lo que no se entiende se descarta', () => {
    new Recientes(1, 1).apuntar(r(1));
    olvidarRecientes();
    expect(new Recientes(1, 1).lista).toEqual([]);
    localStorage.setItem('gmao.recientes.1.1', JSON.stringify([{ ...r(1), enlace: 'https://otro.sitio' }, null, r(2)]));
    expect(new Recientes(1, 1).lista.map((x) => x.id)).toEqual([2]);
  });
});

it('el atajo es Ctrl+K o ⌘K, sin más teclas', () => {
  const t = (x: object) => esAtajo({ key: 'k', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...x });
  expect([t({ ctrlKey: true }), t({ metaKey: true, key: 'K' })]).toEqual([true, true]);
  expect([t({}), t({ ctrlKey: true, shiftKey: true }), t({ ctrlKey: true, key: 'j' })]).toEqual([false, false, false]);
});
