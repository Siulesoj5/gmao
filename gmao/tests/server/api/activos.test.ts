import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

describe('activos', () => {
  it('el responsable da de alta una máquina y se encuentra por su código (el del QR)', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const clase = await s.db.prepare("SELECT id FROM tax_clases WHERE codigo = 'FRE'").first<{ id: number }>();
    const alta = await s.api('POST', '/api/activos', {
      as: jefe,
      body: { codigo: 'fre-02', nombre: 'Fresadora universal', clase_id: clase!.id, criticidad: 'A' },
    });
    expect(alta.status).toBe(201);
    const porCodigo = await s.api('GET', '/api/activos/codigo/{codigo}', { as: jefe, params: { codigo: 'FRE-02' } });
    expect(porCodigo.data).toMatchObject({ id: alta.data.id, codigo: 'FRE-02', criticidad: 'A', estado: 'servicio' });
  });

  it('no se repiten códigos', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    await s.maquina({ codigo: 'TOR-01' });
    const r = await s.request('POST', '/api/activos', { as: jefe, body: { codigo: 'tor-01', nombre: 'Otro torno' } });
    expect(r.status).toBe(409);
  });

  it('la clase es obligatoria al dar de alta, y una máquina de antes sin ella se puede seguir guardando', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const m = { codigo: 'VIEJA', nombre: 'Máquina de antes' };
    const r = await s.request('POST', '/api/activos', { as: jefe, body: m });
    expect(r.status).toBe(400);
    expect((await r.json()).error).toBe('Falta la clase de equipo');
    const id = await s.maquina({ codigo: 'VIEJA', clase: 'NO-HAY' });
    const guardar = async (body: object) => (await s.request('PUT', `/api/activos/${id}`, { as: jefe, body })).status;
    expect(await guardar(m)).toBe(200);
    expect(await guardar({ ...m, clase_id: 1 })).toBe(200);
    // Una vez puesta, ya no se quita.
    expect(await guardar(m)).toBe(400);
  });

  it('técnicos, operadores y consulta no dan de alta máquinas', async () => {
    const s = createTestServer();
    for (const rol of ['tecnico', 'operador', 'consulta'] as const) {
      const p = await s.persona({ rol });
      const r = await s.request('POST', '/api/activos', { as: p, body: { codigo: `X-${rol}`, nombre: 'x' } });
      expect(r.status).toBe(403);
    }
  });

  it('el operador registra horas de uso y se suman al contador de la máquina', async () => {
    const s = createTestServer();
    const op = await s.persona({ rol: 'operador' });
    const torno = await s.maquina();
    const params = { id: torno };
    await s.api('POST', '/api/activos/{id}/uso', {
      as: op,
      params,
      body: { horas: 1.5, trabajo: 'Práctica de roscado' },
    });
    await s.api('POST', '/api/activos/{id}/uso', { as: op, params, body: { horas: 2.25 } });
    expect((await s.api('GET', '/api/activos/{id}', { as: op, params })).data.horas_uso).toBe(3.75);
  });

  it('la consulta no registra uso', async () => {
    const s = createTestServer();
    const c = await s.persona({ rol: 'consulta' });
    const torno = await s.maquina();
    expect((await s.request('POST', `/api/activos/${torno}/uso`, { as: c, body: { horas: 1 } })).status).toBe(403);
  });
});
