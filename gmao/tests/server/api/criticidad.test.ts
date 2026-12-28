import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const PUNTOS = { seguridad: 2, ambiente: 1, produccion: 4, calidad: 3, coste: 3, redundancia: 5 };

describe('evaluar la criticidad de una máquina', () => {
  it('cambia la letra de la ficha, conserva las evaluaciones y no se pisa a mano', async () => {
    const s = await createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const tec = await s.persona({ rol: 'tecnico' });
    const id = await s.maquina({ clase: 'TOR' });
    const params = { id };
    const evaluar = (as: typeof jefe, mas: object = {}) =>
      s.api('POST', '/api/activos/{id}/criticidad', {
        as,
        params,
        body: { version: 0, puntos: PUNTOS, evidencias: 'Única en el taller', ...mas },
      });
    expect((await evaluar(tec)).status).toBe(403);
    expect((await evaluar(jefe, { evidencias: '' })).status).toBe(400);
    expect((await evaluar(jefe, { version: 3 })).status).toBe(409);
    expect((await evaluar(jefe, { revisar: '2020-01-01' })).status).toBe(400);
    expect((await evaluar(jefe)).data).toEqual({ media: 2.9, nivel: 'media', por_veto: '', criticidad: 'B' });
    expect((await evaluar(jefe, { puntos: { ...PUNTOS, seguridad: 5 } })).data).toMatchObject({
      nivel: 'critica',
      criticidad: 'A',
    });
    const a = (await s.api('GET', '/api/activos/{id}', { as: tec, params })).data;
    expect(a).toMatchObject({ criticidad: 'A', criticidad_nivel: 'critica' });
    const lista = (await s.api('GET', '/api/activos/{id}/criticidad', { as: tec, params })).data;
    expect(lista.map((e) => e.nivel)).toEqual(['critica', 'media']);

    const cambiar = (criticidad?: 'A' | 'C') =>
      s.api('PUT', '/api/activos/{id}', {
        as: jefe,
        params,
        body: {
          codigo: a.codigo,
          nombre: a.nombre,
          clase_id: a.clase_id,
          ubicacion_id: a.ubicacion_id,
          ...(criticidad ? { criticidad } : {}),
        },
      });
    expect((await cambiar('C')).status).toBe(409);
    expect((await cambiar()).status).toBe(200);
    const eventos = (await s.api('GET', '/api/activos/{id}/eventos', { as: tec, params })).data;
    expect(eventos).toEqual([expect.objectContaining({ tipo: 'criticidad', antes: 'B', despues: 'A' })]);
  });

  it('los criterios los cambia quien administra y no alteran lo ya evaluado', async () => {
    const s = await createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    await s.conSegundoFactor(admin.id);
    const jefe = await s.persona({ rol: 'responsable' });
    const id = await s.maquina({ clase: 'TOR' });
    const params = { id };
    await s.api('POST', '/api/activos/{id}/criticidad', {
      as: jefe,
      params,
      body: { version: 0, puntos: PUNTOS, evidencias: 'x' },
    });
    const { puede_cambiar, ...m } = (await s.api('GET', '/api/criticidad/metodo', { as: jefe })).data;
    expect([puede_cambiar, m.version]).toEqual([false, 0]);
    const body = { ...m, criterios: m.criterios.map((x) => ({ ...x, peso: 10 })), motivo: 'Todos por igual' };
    expect((await s.api('PUT', '/api/criticidad/metodo', { as: jefe, body })).status).toBe(403);
    expect((await s.api('PUT', '/api/criticidad/metodo', { as: admin, body })).status).toBe(200);
    expect((await s.api('PUT', '/api/criticidad/metodo', { as: admin, body })).status).toBe(409);
    // Con los mismos puntos y todos los pesos iguales: (2 + 1 + 4 + 3 + 3 + 5) / 6 = 18 / 6 = 3.
    const otra = await s.api('POST', '/api/activos/{id}/criticidad', {
      as: jefe,
      params,
      body: { version: 1, puntos: PUNTOS, evidencias: 'y' },
    });
    expect(otra.data).toMatchObject({ media: 3, nivel: 'alta' });
    const lista = (await s.api('GET', '/api/activos/{id}/criticidad', { as: jefe, params })).data;
    expect(lista.map((e) => [e.version, e.media, e.puntos[0]!.peso])).toEqual([
      [1, 3, 10],
      [0, 2.9, 25],
    ]);
  });
});
