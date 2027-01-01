import { describe, expect, it } from 'vitest';
import { filtrar, sinFiltro } from '../../../apps/web/src/lib/features/almacen/comparar.ts';
import { createTestServer } from '../support/server.ts';

const numero = (clave: string, nombre: string, unidad: string, obligatorio = false) => ({
  ...{ clave, nombre, tipo: 'numero' as const, unidad, minimo: 0, maximo: null, decimales: 1 },
  ...{ opciones: [], ayuda: '', obligatorio },
});
const sello = {
  ...{ clave: 'tapa', nombre: 'Tapa', tipo: 'opcion' as const, unidad: '', minimo: null, maximo: null, decimales: 0 },
  ...{ opciones: ['Abierto', 'Chapa', 'Goma'], ayuda: '', obligatorio: false },
};

async function almacen() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  await s.db.exec(`INSERT INTO repuestos (id, codigo, descripcion, familia, fabricante) VALUES
    (71, 'R-1', 'Rodamiento 6205', 'ROD', 'SKF'), (72, 'R-2', 'Rodamiento 6206', 'ROD', 'FAG'),
    (73, 'R-3', 'Correa', 'TRA', '')`);
  const pedir = async (campos: object[], version: number, as = admin) =>
    (
      await s.request('PUT', '/api/almacen/familias/ROD/caracteristicas', {
        as,
        body: { version, campos, motivo: 'Para poder buscarlos' },
      })
    ).status;
  const ver = async (id = 71) =>
    (await s.api('GET', '/api/almacen/repuestos/{id}/caracteristicas', { as: tec, params: { id } })).data;
  const poner = async (valores: object[], version = 1, id = 71, as = jefe) =>
    (
      await s.request('PUT', `/api/almacen/repuestos/${id}/caracteristicas`, {
        as,
        body: { familia: 'ROD', version, valores },
      })
    ).status;
  const comparar = async () =>
    (await s.api('GET', '/api/almacen/familias/{familia}/articulos', { as: tec, params: { familia: 'ROD' } })).data;
  return { s, admin, jefe, tec, pedir, ver, poner, comparar };
}

describe('características de los repuestos', () => {
  it('cada familia dice las suyas, y se comprueban al ponerlas', async () => {
    const t = await almacen();
    const lista = [numero('interior', 'Diámetro interior', 'mm', true), sello];
    expect(await t.pedir(lista, 0, t.jefe)).toBe(403);
    expect(await t.pedir([{ ...sello, opciones: ['Una'] }], 0)).toBe(400);
    expect(await t.pedir(lista, 0)).toBe(200);
    expect(await t.pedir(lista, 0)).toBe(409);
    expect((await t.ver(73)).campos).toEqual([]);
    expect(await t.poner([{ clave: 'interior', valor: '25' }], 1, 71, t.tec)).toBe(403);
    expect(await t.poner([{ clave: 'interior', valor: 'mucho' }])).toBe(400);
    expect(await t.poner([{ clave: 'tapa', valor: 'Otra' }])).toBe(400);
    expect(await t.poner([{ clave: 'color', valor: 'azul' }])).toBe(400);
    expect(await t.poner([{ clave: 'interior', valor: '25' }], 9)).toBe(409);
    // Lo obligatorio que falta no impide guardar lo demás, pero una vez puesto no se vacía.
    expect(await t.poner([{ clave: 'tapa', valor: 'Goma' }])).toBe(200);
    expect((await t.comparar()).articulos.map((a) => a.faltan)).toEqual([1, 1]);
    expect(await t.poner([{ clave: 'interior', valor: '25' }])).toBe(200);
    expect(await t.poner([{ clave: 'interior', valor: null }])).toBe(400);
    expect(await t.poner([{ clave: 'tapa', valor: null }])).toBe(200);
    expect((await t.ver()).campos.map((x) => x.valor)).toEqual(['25', null]);
  });

  it('cambiar lo que se pide o de familia no borra lo que ya estaba puesto', async () => {
    const t = await almacen();
    await t.pedir([numero('interior', 'Diámetro interior', 'mm')], 0);
    await t.poner([{ clave: 'interior', valor: '25' }]);
    const enPulgadas = [numero('interior', 'Diámetro interior', 'in')];
    const impacto = await t.s.api('POST', '/api/almacen/familias/{familia}/caracteristicas/impacto', {
      ...{ as: t.admin, params: { familia: 'ROD' }, body: { campos: enPulgadas } },
    });
    expect(impacto.data).toEqual([{ nombre: 'Diámetro interior', cambia: true, articulos: 1 }]);
    expect(await t.pedir(enPulgadas, 1)).toBe(200);
    let x = await t.ver();
    expect(x.campos[0]!.valor).toBeNull();
    expect(x.anteriores).toMatchObject([{ unidad: 'mm', valor: '25' }]);
    // No se compara lo que está en otra unidad.
    expect((await t.comparar()).articulos[0]!.valores).toEqual([]);
    await t.s.db.prepare("UPDATE repuestos SET familia = 'TRA' WHERE id = 71").run();
    x = await t.ver();
    expect(x.campos).toEqual([]);
    expect(x.anteriores).toHaveLength(1);
    expect(await t.poner([], 2)).toBe(409);
  });

  it('se filtra por lo que mide, y el que no lo tiene puesto no sale', async () => {
    const t = await almacen();
    await t.pedir([numero('interior', 'Diámetro interior', 'mm'), sello], 0);
    await t.poner([{ clave: 'interior', valor: '25' }]);
    await t.poner(
      [
        { clave: 'interior', valor: '30' },
        { clave: 'tapa', valor: 'Chapa' },
      ],
      1,
      72,
    );
    const f = await t.comparar();
    const q = { texto: '', fabricante: '', incompletos: false };
    const sale = (filtros: object, mas: object = {}) =>
      filtrar(f, filtros as never, { ...q, ...mas }).map((a) => a.codigo);
    expect(sale({})).toEqual(['R-1', 'R-2']);
    expect(sale({ interior: { ...sinFiltro(), desde: 26 } })).toEqual(['R-2']);
    expect(sale({ interior: { ...sinFiltro(), desde: 25, hasta: 25 } })).toEqual(['R-1']);
    expect(sale({ tapa: { ...sinFiltro(), es: 'Goma' } })).toEqual([]);
    expect(sale({ tapa: { ...sinFiltro(), es: 'Chapa' } })).toEqual(['R-2']);
    expect(sale({}, { fabricante: 'SKF' })).toEqual(['R-1']);
    expect(sale({}, { texto: 'RODAMIENTO 6206' })).toEqual(['R-2']);
  });
});
