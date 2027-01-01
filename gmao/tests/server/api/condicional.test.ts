import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const hace = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);

async function preparar() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina();
  const p = await s.api('POST', '/api/puntos', {
    as: jefe,
    body: {
      activo_id: torno,
      nombre: 'Vibración del cabezal, lado del plato',
      magnitud: 'VIBV',
      valor_alerta: 2.8,
      valor_alarma: 4.5,
      frecuencia_dias: 15,
      antelacion_dias: 30,
    },
  });
  return { s, jefe, tec, torno, punto: p.data.id };
}

describe('mantenimiento basado en la condición y predictivo', () => {
  it('una medida en alarma genera en el momento una orden preventiva condicional', async () => {
    const { s, tec, punto } = await preparar();
    const r = await s.api('POST', '/api/puntos/{id}/lecturas', {
      as: tec,
      params: { id: punto },
      body: { valor: 5.1 },
    });
    expect(r.data.nivel).toBe('alarma');
    expect(r.data.orden_id).not.toBeNull();
    const o = await s.api('GET', '/api/ordenes/{id}', { as: tec, params: { id: r.data.orden_id! } });
    expect(o.data).toMatchObject({ tipo: 'preventiva', modalidad: 'condicional', punto_id: punto, prioridad: 2 });
    // Con la orden abierta no se crea otra.
    const otra = await s.api('POST', '/api/puntos/{id}/lecturas', {
      as: tec,
      params: { id: punto },
      body: { valor: 5.3 },
    });
    expect(otra.data.orden_id).toBeNull();
  });

  it('una tendencia que llega a la alarma antes de la antelación genera una orden predictiva', async () => {
    const { s, tec, punto } = await preparar();
    const medir = (fecha: string, valor: number) =>
      s.api('POST', '/api/puntos/{id}/lecturas', { as: tec, params: { id: punto }, body: { valor, fecha } });
    await medir(hace(40), 2);
    await medir(hace(20), 2.6);
    // Sube 0,03 al día: de 3,2 hoy a 4,5 le faltan 43 días (> 30): aún nada.
    expect((await medir(hace(0), 3.2)).data.orden_id).toBeNull();
    const det = await s.api('GET', '/api/puntos/{id}', { as: tec, params: { id: punto } });
    expect(det.data.pendiente_dia).toBeCloseTo(0.03, 4);
    expect(det.data.nivel).toBe('alerta');
    expect(det.data.lecturas).toHaveLength(3);
    expect(det.data.tendencia).not.toBeNull();
    // Otra medida que acelera la tendencia la trae dentro de los 30 días.
    const r = await medir(hace(0), 3.9);
    expect(r.data.orden_id).not.toBeNull();
    const o = await s.api('GET', '/api/ordenes/{id}', { as: tec, params: { id: r.data.orden_id! } });
    expect(o.data.modalidad).toBe('predictivo');
  });

  it('al terminar la orden, la tendencia vuelve a empezar desde las medidas nuevas', async () => {
    const { s, jefe, tec, punto } = await preparar();
    const r = await s.api('POST', '/api/puntos/{id}/lecturas', {
      as: tec,
      params: { id: punto },
      body: { valor: 5, fecha: hace(1) },
    });
    const params = { id: r.data.orden_id! };
    await s.api('POST', '/api/ordenes/{id}/acciones', {
      as: jefe,
      params,
      body: { accion: 'asignar', asignado_id: tec.id },
    });
    await s.api('POST', '/api/ordenes/{id}/acciones', { as: tec, params, body: { accion: 'iniciar' } });
    await s.api('POST', '/api/ordenes/{id}/acciones', {
      as: tec,
      params,
      body: { accion: 'terminar', trabajo_realizado: 'Equilibrado del plato', horas_trabajo: 2 },
    });
    const det = await s.api('GET', '/api/puntos/{id}', { as: tec, params: { id: punto } });
    expect(det.data).toMatchObject({ nivel: 'sin_datos', orden_abierta: null });
  });

  it('el generador de las preventivas también crea las condicionales', async () => {
    const { s, jefe, punto } = await preparar();
    await s.db.prepare("INSERT INTO lecturas (punto_id, fecha, valor) VALUES (?, date('now'), 6)").bind(punto).run();
    const g = await s.api('POST', '/api/planes/generar', { as: jefe });
    expect(g.data).toEqual({ creadas: 1, sistematicas: 0, condicionales: 1, propuestas: 0 });
  });

  it('permisos: el técnico mide pero no crea puntos; el operador no mide', async () => {
    const { s, tec, torno, punto } = await preparar();
    const op = await s.persona({ rol: 'operador' });
    const r = await s.request('POST', '/api/puntos', {
      as: tec,
      body: { activo_id: torno, nombre: 'x', magnitud: 'TEMP', valor_alarma: 80 },
    });
    expect(r.status).toBe(403);
    expect((await s.request('POST', `/api/puntos/${punto}/lecturas`, { as: op, body: { valor: 1 } })).status).toBe(403);
  });

  it('la alerta tiene que llegar antes que la alarma', async () => {
    const { s, jefe, torno } = await preparar();
    const r = await s.request('POST', '/api/puntos', {
      as: jefe,
      body: {
        activo_id: torno,
        nombre: 'Aislamiento',
        magnitud: 'AISL',
        sentido: 'baja',
        valor_alerta: 0.5,
        valor_alarma: 1,
      },
    });
    expect(r.status).toBe(400);
  });
});
