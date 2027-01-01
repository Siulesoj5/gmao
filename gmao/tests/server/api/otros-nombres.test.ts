import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  for (const [codigo, nombre] of [
    ['ZRO', 'Piezas que giran'],
    ['ZBA', 'Piezas de bancada'],
  ])
    await s.api('POST', '/api/maestros/{lista}', {
      as: admin,
      params: { lista: 'familias' },
      body: { codigo: codigo!, nombre: nombre! },
    });
  const poner = (codigo: string, sinonimos: string[], as = admin) =>
    s.api('PUT', '/api/maestros/{lista}/{codigo}/sinonimos', {
      as,
      params: { lista: 'familias', codigo },
      body: { sinonimos },
    });
  const ver = async (codigo: string) =>
    (await s.api('GET', '/api/maestros/{lista}', { as: admin, params: { lista: 'familias' } })).data.filas.find(
      (f) => f.codigo === codigo,
    )!;
  return { s, admin, poner, ver };
}

describe('otras formas de llamar a un código', () => {
  it('se ponen todas de una vez, sin repetirlas, y solo quien puede', async () => {
    const t = await preparar();
    expect((await t.poner('ZRO', ['Bolillero', ' bolilléro. ', 'Piezas que giran', 'Cojín de bolas'])).status).toBe(
      200,
    );
    expect((await t.ver('ZRO')).sinonimos).toEqual(['Bolillero', 'Cojín de bolas']);
    expect((await t.poner('ZRO', ['?!'])).status).toBe(400);
    const tec = await t.s.persona({ rol: 'tecnico' });
    expect((await t.poner('ZRO', [], tec)).status).toBe(403);
    expect((await t.poner('ZRO', [])).status).toBe(200);
    expect((await t.ver('ZRO')).sinonimos).toEqual([]);
  });

  it('dos códigos no comparten nombre, ni uno nuevo se llama como otro ya se llama', async () => {
    const t = await preparar();
    await t.poner('ZRO', ['Bolillero']);
    expect((await t.poner('ZBA', ['bolillero'])).status).toBe(409);
    expect((await t.poner('ZBA', ['Piezas que giran'])).status).toBe(409);
    const r = await t.s.api('POST', '/api/maestros/{lista}', {
      as: t.admin,
      params: { lista: 'familias' },
      body: { codigo: 'ZBO', nombre: 'Bolillero' },
    });
    expect(r.status).toBe(409);
  });

  it('al consolidar, el que queda se encuentra por el nombre del otro', async () => {
    const t = await preparar();
    await t.poner('ZBA', ['Bancos']);
    await t.s.api('POST', '/api/maestros/{lista}/{codigo}/consolidar', {
      as: t.admin,
      params: { lista: 'familias', codigo: 'ZBA' },
      body: { en: 'ZRO', motivo: 'Es lo mismo' },
    });
    expect((await t.ver('ZRO')).sinonimos).toEqual(['Bancos', 'Piezas de bancada']);
    // Se pueden volver a guardar aunque el código de antes se siga llamando así.
    expect((await t.poner('ZRO', ['Bancos', 'Piezas de bancada'])).status).toBe(200);
  });

  it('el buscador general y la hoja de repuestos lo entienden', async () => {
    const t = await preparar();
    await t.poner('ZRO', ['Bolillero']);
    const r = await t.s.request('POST', '/api/importar/repuestos', {
      as: t.admin,
      body: { filas: [{ codigo: 'X-77', descripcion: 'Seis mil doscientos cinco', familia: 'BOLILLERO' }] },
    });
    expect(r.status).toBe(200);
    const rep = await t.s.db.prepare("SELECT familia FROM repuestos WHERE codigo = 'X-77'").first();
    expect(rep).toEqual({ familia: 'ZRO' });
    const b = await t.s.api('GET', '/api/busqueda', { as: t.admin, query: { q: 'bolillero' } });
    expect(JSON.stringify(b.data)).toContain('X-77');
  });
});
