import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const magnitud = (await s.db.prepare('SELECT codigo FROM magnitudes LIMIT 1').first<string>('codigo'))!;
  const punto = { nombre: 'Vibración', magnitud, sentido: 'sube' as const, valor_alerta: 4, valor_alarma: 7 };
  const id = (await s.api('POST', '/api/puntos', { as: jefe, body: { ...punto, activo_id: torno } })).data.id;
  const params = { id };
  const ver = async () => (await s.api('GET', '/api/puntos/{id}', { as: jefe, params })).data;
  const traer = async (filas: object[], validar = false, as = jefe) =>
    s.api('POST', '/api/puntos/lecturas/importar', { as, body: { filas: filas as never, validar } });
  const cambiar = async (b: object) =>
    (await s.api('PUT', '/api/puntos/{id}', { as: jefe, params, body: { ...punto, ...b } })).status;
  return { s, jefe, magnitud, punto, id, ver, traer, cambiar };
}
const fila = (valor: number, identificador?: string, fecha = '2026-12-01') => ({
  ...{ maquina: 'TOR-01', punto: 'vibracion', fecha, valor, identificador },
});

describe('medidas de otro programa', () => {
  it('no entran dos veces, ni por su identificador ni si son iguales', async () => {
    const t = await taller();
    const filas = [fila(3, 'A1'), fila(3, 'A2'), fila(3.5), fila(3.5)];
    expect((await t.traer(filas, true)).data).toMatchObject({ nuevas: 3, repetidas: 1 });
    expect((await t.ver()).lecturas).toHaveLength(0);
    expect((await t.traer(filas)).data).toMatchObject({ nuevas: 3, repetidas: 1, ordenes: 0 });
    expect((await t.traer([...filas, fila(3.2, 'A3')])).data).toMatchObject({ nuevas: 1, repetidas: 4 });
    expect((await t.ver()).lecturas).toHaveLength(4);
  });

  it('con una fila mal no entra ninguna, y quien no mide no las trae', async () => {
    const t = await taller();
    const r = (await t.traer([fila(3), { ...fila(3), punto: 'Ruido' }])).data;
    expect(r.errores).toEqual([{ fila: 3, error: expect.stringContaining('Ruido') }]);
    expect((await t.ver()).lecturas).toHaveLength(0);
    const lector = await t.s.persona({ rol: 'consulta' });
    expect((await t.traer([fila(3)], false, lector)).status).toBe(403);
  });

  it('si llega por encima de la alarma, crea la orden', async () => {
    const t = await taller();
    expect((await t.traer([fila(9, 'B1', HOY)])).data.ordenes).toBe(1);
  });
});

describe('los límites de un punto', () => {
  it('al cambiarlos piden el motivo, y lo de antes se juzga con los de antes', async () => {
    const t = await taller();
    expect(await t.cambiar({ valor_alarma: 6.5 })).toBe(200);
    expect(await t.cambiar({})).toBe(200);
    await t.traer([fila(5)]);
    expect(await t.cambiar({ valor_alerta: 2, valor_alarma: 4.5 })).toBe(400);
    expect(await t.cambiar({ valor_alerta: 2, valor_alarma: 4.5, motivo: 'Lo dice el fabricante' })).toBe(200);
    const p = await t.ver();
    expect(p.limites_antes).toMatchObject([
      { hasta: HOY, valor_alerta: 4, valor_alarma: 7, motivo: 'Lo dice el fabricante' },
    ]);
    expect(p.lecturas[0]!.nivel).toBe('alerta');
    await t.traer([fila(4, 'C1', HOY)]);
    expect((await t.ver()).lecturas[0]!.nivel).toBe('alerta');
    await t.traer([fila(3, 'C2', '2026-12-02')]);
    expect((await t.ver()).lecturas.find((l) => l.valor === 3)!.nivel).toBe('normal');
  });

  it('con medidas no se cambia de magnitud', async () => {
    const t = await taller();
    const otra = (await t.s.db
      .prepare('SELECT codigo FROM magnitudes WHERE codigo <> ? LIMIT 1')
      .bind(t.magnitud)
      .first<string>('codigo'))!;
    expect(await t.cambiar({ magnitud: otra })).toBe(200);
    await t.traer([fila(3)]);
    expect(await t.cambiar({})).toBe(409);
  });
});
