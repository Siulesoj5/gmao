import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const fresa = await s.maquina({ codigo: 'FRE-01' });
  await s.db.prepare("UPDATE activos SET fabricante = 'Danobat', modelo = 'LT'").run();
  const prov = async (codigo: string) =>
    (
      await s.api('POST', '/api/proveedores', {
        ...{ as: admin, body: { codigo, nombre: `Taller ${codigo}`, homologado: true } },
      })
    ).data.id;
  const [norte, sur] = [await prov('NORTE'), await prov('SUR')];
  const poner = async (body: object, as = jefe) =>
    (await s.api('POST', '/api/alcance', { as, body: { proveedor_id: norte, trato: 'preferente', ...body } as never }))
      .status;
  const de = async () => (await s.api('GET', '/api/alcance/de/{id}', { as: jefe, params: { id: norte } })).data;
  const para = async (id = torno) =>
    (await s.api('GET', '/api/alcance/maquina/{id}', { as: jefe, params: { id } })).data;
  return { s, jefe, tec, torno, fresa, norte, sur, poner, de, para };
}

describe('qué máquinas puede atender', () => {
  it('se dice de un fabricante, y una máquina suya puede ser la excepción', async () => {
    const t = await taller();
    expect(await t.poner({ fabricante: 'Danobat' }, t.tec)).toBe(403);
    expect(await t.poner({})).toBe(400);
    expect(await t.poner({ fabricante: 'Danobat', activo_id: t.torno })).toBe(400);
    expect(await t.poner({ fabricante: 'Danobat' })).toBe(201);
    expect(await t.poner({ fabricante: 'danobat', trato: 'alternativo' })).toBe(409);
    expect(await t.poner({ activo_id: t.fresa, trato: 'excluido' })).toBe(400);
    expect(await t.poner({ activo_id: t.fresa, trato: 'excluido', nota: 'La dejó peor' })).toBe(201);
    expect((await t.de()).maquinas.map((m) => [m.codigo, m.trato])).toEqual([
      ['FRE-01', 'excluido'],
      ['TOR-01', 'preferente'],
    ]);
    await t.poner({ proveedor_id: t.sur, activo_id: t.torno, trato: 'alternativo' });
    expect((await t.para()).map((x) => [x.proveedor, x.trato])).toEqual([
      ['Taller NORTE', 'preferente'],
      ['Taller SUR', 'alternativo'],
    ]);
  });

  it('a quien no puede no se le encarga ni se le pide oferta', async () => {
    const t = await taller();
    await t.poner({ activo_id: t.torno, trato: 'excluido', nota: 'La dejó peor' });
    const { id } = (
      await t.s.api('POST', '/api/ordenes', {
        ...{ as: t.jefe, body: { activo_id: t.torno, titulo: 'Rectificar', tipo: 'mejora', asignado_id: t.tec.id } },
      })
    ).data;
    const encargar = (proveedor_id: number) =>
      t.s.api('PUT', '/api/ordenes/{id}/externalizacion', {
        as: t.jefe,
        params: { id },
        body: { ejecucion: 'externa', proveedor_id, motivo_externalizacion: 'ESPECIALISTA', presupuesto_externo: null },
      });
    const oferta = (proveedores: number[]) =>
      t.s.api('POST', '/api/ordenes/{id}/ofertas', {
        ...{ as: t.jefe, params: { id }, body: { proveedores, pide: 'Rectificar' } as never },
      });
    expect((await encargar(t.norte)).status).toBe(409);
    expect((await oferta([t.sur, t.norte])).status).toBe(409);
    expect((await encargar(t.sur)).status).toBe(200);
    const [regla] = (await t.de()).reglas;
    await t.s.api('DELETE', '/api/alcance/{id}', { as: t.jefe, params: { id: regla!.id } });
    expect((await encargar(t.norte)).status).toBe(200);
  });

  it('sin decir nada, salen los que ya han trabajado en la máquina', async () => {
    const t = await taller();
    await t.s.api('POST', '/api/ordenes', {
      ...{ as: t.jefe, body: { activo_id: t.torno, titulo: 'Rectificar', tipo: 'mejora', asignado_id: t.tec.id } },
    });
    await t.s.db
      .prepare("UPDATE ordenes SET proveedor_id = ?, estado = 'cerrada', fin = datetime('now')")
      .bind(t.sur)
      .run();
    expect(await t.para()).toMatchObject([{ proveedor: 'Taller SUR', trato: null, trabajos: 1, homologado: true }]);
    expect(await t.para(t.fresa)).toEqual([]);
  });
});
