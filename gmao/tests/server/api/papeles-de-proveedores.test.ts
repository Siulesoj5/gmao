import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const prov = async (codigo: string) =>
    (
      await s.api('POST', '/api/proveedores', {
        ...{ as: admin, body: { codigo, nombre: `Taller ${codigo}`, homologado: true } },
      })
    ).data.id;
  const [norte, sur] = [await prov('NORTE'), await prov('SUR')];
  const pedir = async (nombre: string, de: 'empresa' | 'persona', obligatorio = true) =>
    (await s.api('POST', '/api/papeles/tipos', { as: admin, body: { nombre, de, obligatorio } })).status;
  const ver = async (id = norte) => (await s.api('GET', '/api/papeles/de/{id}', { as: jefe, params: { id } })).data;
  const tipo = async (nombre: string) => (await ver()).tipos.find((t) => t.nombre === nombre)!.id;
  const apuntar = async (nombre: string, body: object = {}, as = jefe) =>
    (
      await s.api('POST', '/api/papeles', {
        ...{ as, body: { proveedor_id: norte, tipo_id: await tipo(nombre), ...body } as never },
      })
    ).status;
  const revisar = async (id: number, vale: boolean, motivo = '') =>
    (await s.api('POST', '/api/papeles/{id}/revision', { as: jefe, params: { id }, body: { vale, motivo } })).status;
  return { s, admin, jefe, tec, torno, norte, sur, pedir, ver, apuntar, revisar };
}

describe('papeles de un proveedor', () => {
  it('no cuentan hasta que se revisan, ni cuando caducan', async () => {
    const t = await taller();
    expect(
      (await t.s.api('POST', '/api/papeles/tipos', { as: t.jefe, body: { nombre: 'X', de: 'empresa' } })).status,
    ).toBe(403);
    expect(await t.pedir('Seguro', 'empresa')).toBe(201);
    expect(await t.pedir('seguro', 'empresa')).toBe(409);
    await t.pedir('Revista', 'empresa', false);
    expect((await t.ver()).faltan).toEqual(['Seguro']);
    expect(await t.apuntar('Seguro', {}, t.tec)).toBe(403);
    expect(await t.apuntar('Seguro', { hasta: sumarDias(HOY, 10) })).toBe(201);
    expect((await t.ver()).faltan).toEqual(['Seguro']);
    const [x] = (await t.ver()).papeles;
    expect(await t.revisar(x!.id, false)).toBe(400);
    expect(await t.revisar(x!.id, true)).toBe(200);
    expect((await t.ver()).faltan).toEqual([]);
    // Al otro proveedor le sigue faltando.
    expect((await t.ver(t.sur)).faltan).toEqual(['Seguro']);

    await revisarAvisos(t.s.db, HOY);
    const textos = await t.s.db
      .prepare('SELECT texto FROM notificaciones WHERE usuario_id = ?')
      .bind(t.jefe.id)
      .all<{ texto: string }>();
    expect(textos.results.some((n) => n.texto.includes('«Seguro» caduca'))).toBe(true);

    await t.s.db.prepare('UPDATE proveedor_papeles SET hasta = ?').bind(sumarDias(HOY, -1)).run();
    expect((await t.ver()).faltan).toEqual(['Seguro']);
    const lista = (await t.s.api('GET', '/api/papeles', { as: t.jefe })).data;
    expect(lista).toMatchObject({ puede: false, proveedores: [{ proveedor: 'Taller NORTE', falta: true }] });
  });

  it('una persona se aparta con su motivo y se borra con sus papeles', async () => {
    const t = await taller();
    await t.pedir('Formación', 'persona');
    const nueva = { proveedor_id: t.norte, nombre: 'Eva Ruiz' };
    await t.s.api('POST', '/api/papeles/personas', { as: t.jefe, body: nueva });
    const eva = (await t.ver()).personas[0]!;
    expect(eva).toMatchObject({ autorizada: true, faltan: ['Formación'] });
    expect(await t.apuntar('Formación')).toBe(400);
    expect(await t.apuntar('Formación', { persona_id: eva.id })).toBe(201);
    expect(await t.apuntar('Formación', { persona_id: eva.id, proveedor_id: t.sur })).toBe(404);
    const params = { id: eva.id };
    const permiso = (motivo: string) =>
      t.s.api('POST', '/api/papeles/personas/{id}/permiso', {
        ...{ as: t.jefe, params, body: { autorizada: false, motivo } },
      });
    expect((await permiso('')).status).toBe(400);
    expect((await permiso('Entró sin casco')).status).toBe(200);
    expect((await t.s.api('DELETE', '/api/papeles/personas/{id}', { as: t.jefe, params })).status).toBe(200);
    expect(await t.ver()).toMatchObject({ personas: [], papeles: [] });
  });

  it('sin lo obligatorio para ese día, la visita no se confirma', async () => {
    const t = await taller();
    const { id } = (
      await t.s.api('POST', '/api/ordenes', {
        ...{ as: t.jefe, body: { activo_id: t.torno, titulo: 'Rectificar', tipo: 'mejora', asignado_id: t.tec.id } },
      })
    ).data;
    await t.s.db.prepare("UPDATE ordenes SET ejecucion = 'mixta', proveedor_id = ?").bind(t.norte).run();
    const visita = (confirmada: boolean) =>
      t.s.api('POST', '/api/ordenes/{id}/visitas', {
        as: t.jefe,
        params: { id },
        body: { dia: sumarDias(HOY, 5), hora: '09:00', horas: 2, confirmada },
      });
    await t.pedir('Seguro', 'empresa');
    await t.pedir('Formación', 'persona');
    await t.s.api('POST', '/api/papeles/personas', { as: t.jefe, body: { proveedor_id: t.norte, nombre: 'Eva' } });
    await t.s.api('POST', '/api/papeles/personas', { as: t.jefe, body: { proveedor_id: t.sur, nombre: 'Luis' } });
    const eva = (await t.ver()).personas[0]!.id;
    const luis = (await t.ver(t.sur)).personas[0]!.id;
    expect((await visita(true)).status).toBe(409);
    expect((await visita(false)).status).toBe(201);
    const ver = async () =>
      (await t.s.api('GET', '/api/ordenes/{id}/servicios', { as: t.jefe, params: { id } })).data.visitas[0]!;
    const n = (await ver()).id;
    const vienen = (personas: number[]) =>
      t.s.api('PUT', '/api/ordenes/{id}/visitas/{visita}/personas', {
        ...{ as: t.jefe, params: { id, visita: n }, body: { personas } },
      });
    expect((await vienen([luis])).status).toBe(400);
    expect((await vienen([eva])).status).toBe(200);
    expect(await ver()).toMatchObject({ avisos: ['papeles', 'personas'], personas: [{ id: eva, nombre: 'Eva' }] });
    const confirmar = () =>
      t.s.request('POST', `/api/ordenes/${id}/visitas/${n}/paso`, { as: t.jefe, body: { a: 'confirmada' } });
    // Vale hoy, pero no el día que viene.
    await t.apuntar('Seguro', { hasta: sumarDias(HOY, 2) });
    await t.apuntar('Formación', { persona_id: eva });
    for (const x of (await t.ver()).papeles) await t.revisar(x.id, true);
    const no = await confirmar();
    expect(no.status).toBe(409);
    expect(await no.text()).toContain('Seguro');
    await t.apuntar('Seguro', { hasta: sumarDias(HOY, 90) });
    await t.revisar((await t.ver()).papeles[0]!.id, true);
    expect((await ver()).avisos).toEqual([]);
    expect((await confirmar()).status).toBe(200);
  });
});
