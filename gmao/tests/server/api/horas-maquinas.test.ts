import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function escenario() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const id = await s.maquina({ clase: 'TOR' });
  const params = { id };
  const apuntar = (body: { horas?: number; lectura_contador?: number; fecha?: string }) =>
    s.api('POST', '/api/activos/{id}/uso', { as: tec, params, body });
  const horas = async () => (await s.api('GET', '/api/activos/{id}', { as: tec, params })).data.horas_uso;
  const usos = async () => (await s.api('GET', '/api/activos/{id}/usos', { as: tec, params })).data;
  const corregir = (uso: number, body: { horas: number; motivo: string }, as = jefe) =>
    s.api('POST', '/api/activos/{id}/usos/{uso}/corregir', { as, params: { id, uso }, body });
  return { s, jefe, tec, id, params, apuntar, horas, usos, corregir };
}

describe('horas de las máquinas', () => {
  it('una corrección conserva el apunte, ajusta el total y el siguiente cuentahoras cuadra', async () => {
    const { s, tec, id, apuntar, horas, usos, corregir } = await escenario();
    // Marcaba 500 y se teclea 5000.
    expect((await apuntar({ lectura_contador: 5000, fecha: '2026-03-02' })).status).toBe(201);
    const [u] = await usos();
    expect((await corregir(u!.id, { horas: 500, motivo: 'Sobraba un cero' }, tec)).status).toBe(403);
    expect((await corregir(u!.id, { horas: 500, motivo: '' })).status).toBe(400);
    expect((await corregir(u!.id, { horas: 500, motivo: 'Sobraba un cero' })).data).toEqual({
      horas_uso: 500,
      planes: 0,
    });
    expect((await corregir(u!.id, { horas: 500, motivo: 'Otra vez' })).status).toBe(400);
    expect(await usos()).toEqual([
      expect.objectContaining({ fecha: '2026-03-02', apuntadas: 5000, horas: 500, correccion: 'Sobraba un cero' }),
    ]);
    const filas = await s.db.prepare('SELECT horas, fecha FROM usos WHERE activo_id = ? ORDER BY id').bind(id).all();
    expect(filas.results).toEqual([
      { horas: 5000, fecha: '2026-03-02' },
      { horas: -4500, fecha: '2026-03-02' },
    ]);
    // 510 − 500 = 10 h más.
    expect((await apuntar({ lectura_contador: 510 })).status).toBe(201);
    expect(await horas()).toBe(510);
  });

  it('no deja las horas por debajo de las de una pieza', async () => {
    const { s, id, apuntar, usos, corregir } = await escenario();
    await apuntar({ lectura_contador: 100 });
    await s.db
      .prepare(
        "INSERT INTO componentes (activo_id, nombre, montado, horas_montaje) VALUES (?, 'Husillo', '2026-01-01', 80)",
      )
      .bind(id)
      .run();
    const [u] = await usos();
    expect((await corregir(u!.id, { horas: 50, motivo: 'Error' })).status).toBe(409);
    expect((await corregir(u!.id, { horas: 90, motivo: 'Error' })).status).toBe(200);
  });

  it('con un cuentahoras nuevo, las horas de la máquina siguen', async () => {
    const { s, jefe, tec, params, apuntar, horas } = await escenario();
    await apuntar({ lectura_contador: 1200 });
    const cambiar = (as: typeof jefe, body: { final: number; inicial: number }) =>
      s.api('POST', '/api/activos/{id}/contador', { as, params, body: { ...body, motivo: 'Averiado' } });
    expect((await cambiar(tec, { final: 1250, inicial: 0 })).status).toBe(403);
    expect((await cambiar(jefe, { final: 1100, inicial: 0 })).status).toBe(400);
    expect((await cambiar(jefe, { final: 1250, inicial: 10 })).status).toBe(200);
    // Antes de quitarlo hizo 1250 − 1200 = 50 h más: 1250 h. El nuevo empieza en 10.
    expect(await horas()).toBe(1250);
    // El nuevo marca 35: 35 − 10 = 25 h más; 1250 + 25 = 1275.
    expect((await apuntar({ lectura_contador: 35 })).status).toBe(201);
    expect(await horas()).toBe(1275);
    expect((await apuntar({ lectura_contador: 30 })).status).toBe(400);
    const eventos = (await s.api('GET', '/api/activos/{id}/eventos', { as: tec, params })).data;
    expect(eventos[0]).toMatchObject({ tipo: 'contador', motivo: 'Averiado' });
  });
});
