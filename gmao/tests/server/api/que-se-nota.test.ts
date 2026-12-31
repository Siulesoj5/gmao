import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'operador' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const fresa = await s.maquina({ codigo: 'FRE-1' });
  const crear = (as: PersonaDePrueba, body: object = {}) =>
    s.request('POST', '/api/ordenes', { as, body: { activo_id: torno, titulo: 'Hace ruido', ...body } });
  const avisar = async (as: PersonaDePrueba, body: object = {}) => {
    const r = await crear(as, body);
    expect(r.status).toBe(201);
    return (await r.json<{ id: number }>()).id;
  };
  const ver = async (id: number, as: PersonaDePrueba) =>
    (await s.api('GET', '/api/ordenes/{id}/que-se-nota', { as, params: { id } })).data;
  const cambiar = (id: number, as: PersonaDePrueba, body: object) =>
    s.request('PUT', `/api/ordenes/${id}/que-se-nota`, { as, body });
  return { s, jefe, ana, tec, torno, fresa, crear, avisar, ver, cambiar };
}

describe('lo que se nota en una avería', () => {
  it('se elige de la lista y mantenimiento apunta lo suyo sin borrar lo que dijo quien avisó', async () => {
    const { jefe, ana, tec, fresa, crear, avisar, ver, cambiar } = await taller();
    expect((await crear(ana, { sintomas: ['NADA'] })).status).toBe(400);
    expect((await crear(ana, { impacto: ['otra'] })).status).toBe(400);
    const id = await avisar(ana, { sintomas: ['RUI', 'RUI', 'VIB'], impacto: ['calidad'], alarma: '4031' });
    expect(await ver(id, ana)).toMatchObject({
      ...{ alarma: '4031', impacto: ['calidad'], canal: '', apuntado_por: null, puede_cambiar: false },
      sintomas: [
        { codigo: 'RUI', de: 'aviso' },
        { codigo: 'VIB', de: 'aviso' },
      ],
    });
    expect((await cambiar(id, ana, { sintomas: ['HOL'] })).status).toBe(403);
    expect((await cambiar(id, tec, { sintomas: ['HOL'] })).status).toBe(403);
    expect((await cambiar(id, jefe, { sintomas: ['HOL'], maquinas: [fresa] })).status).toBe(200);
    const d = await ver(id, jefe);
    expect(d.sintomas.filter((x) => x.de === 'aviso')).toHaveLength(2);
    expect(d.sintomas.filter((x) => x.de === 'taller')).toMatchObject([{ codigo: 'HOL' }]);
    expect(d.maquinas).toMatchObject([{ codigo: 'FRE-1' }]);
  });

  it('salen primero los más usados en las máquinas de su clase', async () => {
    const { s, ana, torno, avisar } = await taller();
    await s.db.prepare('UPDATE activos SET clase_id = (SELECT MIN(id) FROM tax_clases)').run();
    await avisar(ana, { sintomas: ['VIB'] });
    await avisar(ana, { sintomas: ['VIB', 'LEN'] });
    const l = await s.api('GET', '/api/ordenes/sintomas/{activo}', { as: ana, params: { activo: torno } });
    expect(l.data.slice(0, 2)).toMatchObject([
      { codigo: 'VIB', veces: 2 },
      { codigo: 'LEN', veces: 1 },
    ]);
  });

  it('uno dado de baja no se elige, pero la orden que lo tenía lo conserva', async () => {
    const { s, jefe, ana, crear, avisar, cambiar } = await taller();
    const id = await avisar(ana, { sintomas: ['VIB'] });
    await s.db.prepare("UPDATE sintomas SET activo = 0 WHERE codigo = 'VIB'").run();
    expect((await crear(ana, { sintomas: ['VIB'] })).status).toBe(400);
    expect((await cambiar(id, jefe, { sintomas: ['VIB'] })).status).toBe(200);
  });
});

describe('una avería en varias máquinas', () => {
  it('sale al ir a avisar de cualquiera de ellas y se puede unir', async () => {
    const { s, jefe, ana, torno, fresa, crear, avisar } = await taller();
    expect((await crear(ana, { maquinas: [torno] })).status).toBe(400);
    expect((await crear(ana, { maquinas: [9999] })).status).toBe(404);
    const id = await avisar(ana, { maquinas: [fresa], sintomas: ['AIR'] });
    const l = await s.api('GET', '/api/ordenes/en-maquina/{activo}', { as: ana, params: { activo: fresa } });
    expect(l.data).toMatchObject([{ id, sintomas: ['AIR'] }]);
    const otra = await avisar(ana, { activo_id: fresa });
    const suelta = await avisar(ana, { activo_id: await s.maquina({ codigo: 'SIE-1' }) });
    const unir = (de: number) => s.request('POST', `/api/ordenes/${de}/unir`, { as: jefe, body: { orden_id: id } });
    expect((await unir(suelta)).status).toBe(409);
    expect((await unir(otra)).status).toBe(200);
  });
});

describe('avisar en nombre de otra persona', () => {
  it('se contesta a quien avisó y consta quién lo apuntó', async () => {
    const { s, jefe, ana, crear, avisar, ver } = await taller();
    const id = await avisar(jefe, { canal: 'telefono', avisado_por: ana.id });
    const o = (await s.api('GET', '/api/ordenes/{id}', { as: ana, params: { id } })).data;
    expect(o.solicitante_id).toBe(ana.id);
    expect(o.historial[0]).toMatchObject({ usuario: jefe.nombre });
    expect(await ver(id, ana)).toMatchObject({ canal: 'telefono', apuntado_por: jefe.nombre });
    expect((await crear(jefe, { canal: 'de_palabra' })).status).toBe(400);
    expect((await crear(jefe, { canal: 'telefono', avisado_por: 9999 })).status).toBe(400);
    const sin = await avisar(jefe, { canal: 'de_palabra', quien: 'El de la limpieza' });
    expect(await ver(sin, jefe)).toMatchObject({ canal: 'de_palabra', quien: 'El de la limpieza' });
    // Quien solo avisa no puede hacerlo a nombre de otra persona.
    const propia = await avisar(ana, { canal: 'telefono', avisado_por: jefe.id });
    expect(await ver(propia, ana)).toMatchObject({ canal: '', apuntado_por: null });
  });
});
