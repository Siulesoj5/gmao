import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const proveedor_id = (
    await s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'P1', nombre: 'Uno', tipo: 'repuestos' } })
  ).data.id;
  const ver = async (as = admin) => (await s.api('GET', '/api/marcas', { as })).data;
  const alta = (nombre: string, nombres: string[] = [], mas: object = {}) =>
    s.api('POST', '/api/marcas', { as: admin, body: { nombre, nombres, ...mas } });
  const maquina = async (codigo: string, fabricante: string) => {
    const id = await s.maquina({ codigo });
    await s.db.prepare('UPDATE activos SET fabricante = ? WHERE id = ?').bind(fabricante, id).run();
    return id;
  };
  return { s, admin, proveedor_id, ver, alta, maquina };
}

describe('marcas', () => {
  it('cuenta lo que hay de cada una por cualquiera de sus nombres, y dice las que faltan por apuntar', async () => {
    const t = await preparar();
    await t.maquina('M-1', 'Rexroth');
    await t.maquina('M-2', 'BOSCH REXROTH');
    await t.maquina('M-3', 'Rexroth Ibérica');
    await t.maquina('M-4', 'Otra');
    expect((await t.alta('Bosch Rexroth', ['Rexroth'])).status).toBe(201);
    const d = await t.ver();
    expect(d.marcas).toMatchObject([{ nombre: 'Bosch Rexroth', nombres: ['Rexroth'], maquinas: 2, repuestos: 0 }]);
    expect(d.sin_ficha).toMatchObject([
      { nombre: 'Otra', parecida: null, maquinas: 1 },
      { nombre: 'Rexroth Ibérica', parecida: { nombre: 'Bosch Rexroth' } },
    ]);
  });

  it('un nombre es de una sola marca, y solo la cambia quien lleva los catálogos', async () => {
    const t = await preparar();
    await t.alta('Siemens', ['Siemens AG']);
    expect((await t.alta('siemens ag')).status).toBe(409);
    expect((await t.alta('???')).status).toBe(400);
    const tec = await t.s.persona({ rol: 'tecnico' });
    expect((await t.s.request('POST', '/api/marcas', { as: tec, body: { nombre: 'Yo' } })).status).toBe(403);
    expect((await t.ver(tec)).puede_cambiar).toBe(false);
  });

  it('guarda quién la lleva y hasta cuándo', async () => {
    const t = await preparar();
    const de = (desde: string | null, hasta: string | null) => ({
      proveedores: [{ proveedor_id: t.proveedor_id, relacion: 'servicio_tecnico' as const, desde, hasta }],
    });
    expect((await t.alta('Fanuc', [], de('2026-05-01', '2026-01-01'))).status).toBe(400);
    expect((await t.alta('Fanuc', [], de('2025-01-01', '2026-01-01'))).status).toBe(201);
    expect((await t.ver()).marcas[0]!.proveedores).toEqual([
      {
        proveedor_id: t.proveedor_id,
        proveedor: 'Uno',
        relacion: 'servicio_tecnico',
        desde: '2025-01-01',
        hasta: '2026-01-01',
      },
    ]);
  });

  it('al juntar dos, pasa todo a la que queda y las fichas de las máquinas no cambian', async () => {
    const t = await preparar();
    const m = await t.maquina('M-1', 'Rexroth');
    const quita = (
      await t.alta('Rexroth', [], { proveedores: [{ proveedor_id: t.proveedor_id, relacion: 'distribuidor' }] })
    ).data.id;
    const queda = (await t.alta('Bosch')).data.id;
    const juntar = (a: number, b: number) =>
      t.s.api('POST', '/api/marcas/{id}/juntar', {
        as: t.admin,
        params: { id: a },
        body: { quita_id: b, motivo: 'La compró' },
      });
    expect((await juntar(queda, queda)).status).toBe(400);
    expect((await juntar(queda, quita)).status).toBe(200);
    expect((await juntar(queda, quita)).status).toBe(409);
    const d = await t.ver();
    expect(d.marcas.find((x) => x.id === queda)).toMatchObject({ nombres: ['Rexroth'], maquinas: 1 });
    expect(d.marcas.find((x) => x.id === queda)!.proveedores).toHaveLength(1);
    expect(d.marcas.find((x) => x.id === quita)).toMatchObject({ activo: 0, sustituida_por: 'Bosch', maquinas: 0 });
    expect(await t.s.db.prepare('SELECT fabricante FROM activos WHERE id = ?').bind(m).first()).toEqual({
      fabricante: 'Rexroth',
    });
    // Y se encuentra la máquina buscando por el nombre de ahora.
    const b = await t.s.api('GET', '/api/busqueda', { as: t.admin, query: { q: 'bosch' } });
    expect(JSON.stringify(b.data)).toContain('M-1');
  });
});
