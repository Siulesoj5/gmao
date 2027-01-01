import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

describe('indicadores favoritos', () => {
  it('cada persona tiene los suyos, y solo de los que puede ver', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const otro = await s.persona({ rol: 'responsable' });
    const marcar = (codigo: string, favorito: unknown, as = jefe) =>
      s.request('PUT', `/api/indicadores/${codigo}/favorito`, { as, body: { favorito } });
    const mios = async (as = jefe) => {
      const { data } = await s.api('GET', '/api/indicadores/catalogo', { as });
      return data.lista.filter((x) => x.favorito).map((x) => x.codigo);
    };
    expect((await marcar('mttr', true)).status).toBe(200);
    // Marcar dos veces es lo mismo que una.
    expect((await marcar('mttr', true)).status).toBe(200);
    expect([await mios(), await mios(otro)]).toEqual([['mttr'], []]);
    expect((await marcar('no_existe', true)).status).toBe(404);
    expect((await marcar('mtbf', 'si')).status).toBe(400);
    expect((await marcar('mttr', false)).status).toBe(200);
    expect(await mios()).toEqual([]);
  });

  it('los propios dicen quién los lleva', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable', nombre: 'Ana' });
    const { data } = await s.api('POST', '/api/indicadores/propios', {
      as: jefe,
      body: {
        ...{ nombre: 'Averías', para_que: '', sentido: 'baja', decimales: 0, nivel: 'operativo' },
        ...{ formula: 'averias', porcentaje: false, responsable_id: jefe.id, revisor_id: null },
      },
    });
    await s.api('POST', '/api/indicadores/propios/{id}/estado', {
      ...{ as: jefe, params: { id: data.id }, body: { accion: 'publicar', motivo: '' } },
    });
    const lista = (await s.api('GET', '/api/indicadores/catalogo', { as: jefe })).data.lista;
    expect(lista.find((x) => x.codigo === `propio${String(data.id)}`)?.responsable).toBe('Ana');
    expect(lista.find((x) => x.codigo === 'mttr')?.responsable).toBeNull();
  });
});
