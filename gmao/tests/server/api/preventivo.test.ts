import { describe, expect, it } from 'vitest';
import { generarPreventivas } from '../../../apps/server/src/features/preventivo/infra/generar.ts';
import { createTestServer } from '../support/server.ts';

describe('preventivo', () => {
  it('un plan por calendario genera su orden cuando toca, y solo una mientras siga abierta', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const torno = await s.maquina();
    const plan = await s.api('POST', '/api/planes', {
      as: jefe,
      body: {
        activo_id: torno,
        titulo: 'Engrase de guías',
        frecuencia_tipo: 'dias',
        frecuencia_valor: 30,
        ultima_fecha: '2027-01-01',
      },
    });
    expect(plan.status).toBe(201);
    expect(await generarPreventivas(s.db, '2027-01-30')).toBe(0);
    expect(await generarPreventivas(s.db, '2027-01-31')).toBe(1);
    expect(await generarPreventivas(s.db, '2027-02-01')).toBe(0);

    const [orden] = (await s.api('GET', '/api/ordenes', { as: jefe })).data;
    expect(orden).toMatchObject({ tipo: 'preventiva', estado: 'pendiente', titulo: 'Engrase de guías' });
  });

  it('un plan por uso toca al llegar a las horas de máquina, y al cerrarse la orden cuenta desde ese momento', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const torno = await s.maquina();
    await s.api('POST', '/api/planes', {
      as: jefe,
      body: {
        activo_id: torno,
        titulo: 'Cambio de aceite',
        frecuencia_tipo: 'horas',
        frecuencia_valor: 10,
        ultimas_horas: 0,
      },
    });
    const usar = (horas: number) =>
      s.api('POST', '/api/activos/{id}/uso', { as: jefe, params: { id: torno }, body: { horas } });
    await usar(8);
    expect(await generarPreventivas(s.db, '2027-01-10')).toBe(0);
    await usar(2);
    expect(await generarPreventivas(s.db, '2027-01-10')).toBe(1);

    const [orden] = (await s.api('GET', '/api/ordenes', { as: jefe })).data;
    const params = { id: orden!.id };
    const accion = (body: Record<string, unknown>) =>
      s.api('POST', '/api/ordenes/{id}/acciones', { as: jefe, params, body: body as never });
    await accion({ accion: 'asignar', asignado_id: jefe.id });
    await accion({ accion: 'iniciar' });
    await accion({ accion: 'terminar', trabajo_realizado: 'Aceite cambiado', horas_trabajo: 0.5 });
    await accion({ accion: 'cerrar' });

    const [p] = (await s.api('GET', '/api/planes', { as: jefe })).data;
    // 10 h de uso al cerrar + 10 h de frecuencia = la próxima a las 20 h.
    expect(p).toMatchObject({ ultimas_horas: 10, proximas_horas: 20, vencido: false });
  });

  it('el técnico ve los planes pero no los cambia', async () => {
    const s = createTestServer();
    const t = await s.persona({ rol: 'tecnico' });
    expect((await s.request('GET', '/api/planes', { as: t })).status).toBe(200);
    expect((await s.request('POST', '/api/planes/generar', { as: t })).status).toBe(403);
  });
});
