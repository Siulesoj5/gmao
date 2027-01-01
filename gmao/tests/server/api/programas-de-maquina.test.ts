import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function preparar() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable', nombre: 'Rosa' });
  const tecnico = await s.persona({ rol: 'tecnico' });
  const id = await s.maquina({ codigo: 'TOR-1' });
  const pedir = (method: 'PUT' | 'POST', ruta: string, body: object = {}, as = jefe, maquina = id) =>
    s.request(method, `/api/activos/${maquina}/${ruta}`, { as, body });
  const ver = async () => (await s.api('GET', '/api/activos/{id}/programas', { as: jefe, params: { id } })).data;
  const copia = async (maquina = id, nombre = 'copia.zap17') => {
    const r = await s.request('POST', '/api/adjuntos', {
      as: jefe,
      body: {
        ...{ entidad: 'activo', entidad_id: maquina, nombre, tipo: 'application/octet-stream' },
        datos: Buffer.from(nombre).toString('base64'),
      },
    });
    return ((await r.json()) as { id: number }).id;
  };
  return { s, jefe, tecnico, id, pedir, ver, copia };
}
const AUTOMATA = { tipo: 'automata', nombre: 'Cuadro principal', version: '1.0', firmware: '4.5' };

describe('programas de una máquina', () => {
  it('guarda cada versión con la huella de su copia, y las de antes se quedan', async () => {
    const { s, jefe, pedir, ver, copia } = await preparar();
    const archivo = await copia();
    const r = await pedir('POST', 'programas', { ...AUTOMATA, adjunto_id: archivo, fecha: '2026-01-10' });
    expect(r.status).toBe(201);
    const { id } = (await r.json()) as { id: number };
    const nueva = { version: '1.1', fecha: '2026-05-02', motivo: 'Se alarga la pausa del plato' };
    expect((await pedir('POST', `programas/${id}/versiones`, { version: '1.1' })).status).toBe(400);
    expect((await pedir('POST', `programas/${id}/versiones`, nueva)).status).toBe(201);
    expect((await pedir('POST', `programas/${id}/versiones`, nueva)).status).toBe(409);
    const [p] = await ver();
    expect(p).toMatchObject({ nombre: 'Cuadro principal', retirado: null });
    expect(p!.versiones).toMatchObject([
      { version: '1.1', adjunto_id: null, creado_por: 'Rosa' },
      { version: '1.0', archivo: 'copia.zap17', huella: expect.stringMatching(/^[0-9a-f]{64}$/) },
    ]);
    const borrar = await s.request('DELETE', `/api/adjuntos/${archivo}`, { as: jefe });
    expect(borrar.status).toBe(409);
    expect(((await borrar.json()) as { error: string }).error).toContain('copia de un programa');
  });

  it('la copia es de esa máquina, y lo retirado no recibe versiones', async () => {
    const { s, tecnico, pedir, ver, copia } = await preparar();
    const otra = await s.maquina({ codigo: 'TOR-2' });
    expect((await pedir('POST', 'programas', { ...AUTOMATA, adjunto_id: await copia(otra) })).status).toBe(400);
    expect((await pedir('POST', 'programas', AUTOMATA, tecnico)).status).toBe(403);
    const { id } = (await (await pedir('POST', 'programas', AUTOMATA)).json()) as { id: number };
    expect((await pedir('PUT', `programas/${id}`, { ...AUTOMATA, retirado: true }, undefined, otra)).status).toBe(404);
    expect((await pedir('PUT', `programas/${id}`, { ...AUTOMATA, retirado: true })).status).toBe(200);
    expect((await ver())[0]!.retirado).toMatch(/^\d{4}-/);
    expect((await pedir('POST', `programas/${id}/versiones`, { version: '2', motivo: 'x' })).status).toBe(409);
  });
});

describe('condiciones de trabajo de una máquina', () => {
  it('se guardan, solo con lo que está en la lista, y cada cambio dice quién', async () => {
    const { s, jefe, tecnico, id, pedir } = await preparar();
    const ver = async () => (await s.api('GET', '/api/activos/{id}/condiciones', { as: tecnico, params: { id } })).data;
    expect(await ver()).toMatchObject({ regimen: '', ambiente: [], cambiado: null });
    const datos = {
      ...{ regimen: 'turnos', horas_dia: 16, dias_semana: 5, acceso: 'Hace falta plataforma' },
      ...{ ambiente: ['humedad', 'polvo', 'ruina'], energias: ['neumatica', 'electrica', 'electrica'] },
    };
    expect((await pedir('PUT', 'condiciones', datos, tecnico)).status).toBe(403);
    expect((await pedir('PUT', 'condiciones', { ...datos, horas_dia: 25 })).status).toBe(400);
    expect((await pedir('PUT', 'condiciones', { ...datos, regimen: 'a veces' })).status).toBe(400);
    expect((await pedir('PUT', 'condiciones', datos, jefe)).status).toBe(200);
    expect(await ver()).toMatchObject({
      ...{ regimen: 'turnos', horas_dia: 16, dias_semana: 5, cambiado_por: 'Rosa' },
      ...{ ambiente: ['polvo', 'humedad'], energias: ['electrica', 'neumatica'] },
    });
  });
});
