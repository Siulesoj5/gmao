import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function planta() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const [compresor, prensa, robot, cuadro, reserva] = [
    await s.maquina({ codigo: 'COM-01' }),
    await s.maquina({ codigo: 'PRE-01' }),
    await s.maquina({ codigo: 'ROB-01' }),
    await s.maquina({ codigo: 'CUA-01' }),
    await s.maquina({ codigo: 'COM-02' }),
  ];
  const unir = (id: number, tipo: string, otro_id: number, b: object = {}, as = jefe) =>
    s.request('POST', `/api/activos/${id}/enlaces`, { as, body: { tipo, otro_id, ...b } });
  const ver = async (id: number, as = jefe) =>
    (await s.api('GET', '/api/activos/{id}/enlaces', { as, params: { id } })).data;
  return { s, jefe, compresor, prensa, robot, cuadro, reserva, unir, ver };
}

describe('enlaces entre máquinas', () => {
  it('se ven desde las dos y dicen a cuáles afecta una parada, sin cambiarles el estado', async () => {
    const t = await planta();
    expect((await t.unir(t.compresor, 'alimenta', t.prensa, { nota: 'Aire a 7 bar' })).status).toBe(201);
    // El robot no trabaja sin la prensa, y el cuadro controla el compresor (apuntado desde el compresor).
    expect((await t.unir(t.robot, 'depende', t.prensa)).status).toBe(201);
    expect((await t.unir(t.compresor, 'controla', t.cuadro, { al_reves: true })).status).toBe(201);
    const codigos = async (id: number) => (await t.ver(id)).afecta.map((m) => [m.codigo, m.pasos]);
    expect(await codigos(t.cuadro)).toEqual([
      ['COM-01', 1],
      ['PRE-01', 2],
      ['ROB-01', 3],
    ]);
    expect(await codigos(t.robot)).toEqual([]);
    expect((await t.ver(t.prensa)).enlaces).toMatchObject([
      { tipo: 'alimenta', al_reves: 1, codigo: 'COM-01', nota: 'Aire a 7 bar' },
      { tipo: 'depende', al_reves: 1, codigo: 'ROB-01' },
    ]);
    await t.s.db.prepare("UPDATE activos SET estado = 'parada' WHERE id = ?").bind(t.cuadro).run();
    expect((await t.ver(t.compresor)).enlaces.find((x) => x.codigo === 'CUA-01')!.estado).toBe('parada');
    expect(await t.s.db.prepare("SELECT COUNT(*) AS n FROM activos WHERE estado = 'parada'").first<number>('n')).toBe(
      1,
    );
  });

  it('aguanta un círculo, no repite y lo de sustituirse vale en los dos sentidos', async () => {
    const t = await planta();
    await t.unir(t.compresor, 'alimenta', t.prensa);
    await t.unir(t.prensa, 'alimenta', t.compresor);
    expect((await t.ver(t.compresor)).afecta.map((m) => m.codigo)).toEqual(['PRE-01']);
    expect((await t.unir(t.compresor, 'alimenta', t.prensa)).status).toBe(409);
    expect((await t.unir(t.reserva, 'sustituye', t.compresor)).status).toBe(201);
    expect((await t.unir(t.compresor, 'sustituye', t.reserva)).status).toBe(409);
    expect((await t.unir(t.compresor, 'alimenta', t.compresor)).status).toBe(400);
    // Que una sustituya a la otra no quiere decir que su parada la afecte.
    expect((await t.ver(t.reserva)).afecta).toEqual([]);
    const { id } = (await t.ver(t.reserva)).enlaces[0]!;
    const quitar = (as = t.jefe) => t.s.request('DELETE', `/api/activos/${t.compresor}/enlaces/${id}`, { as });
    expect((await quitar(await t.s.persona({ rol: 'tecnico' }))).status).toBe(403);
    expect((await quitar()).status).toBe(200);
    expect((await quitar()).status).toBe(404);
    expect((await t.ver(t.reserva)).enlaces).toEqual([]);
    expect((await t.unir(t.reserva, 'sustituye', t.compresor)).status).toBe(201);
  });

  it('no une con máquinas de otra organización', async () => {
    const t = await planta();
    const otra = await t.s.organizacion();
    const ajena = await t.s.maquina({ codigo: 'X-01' });
    await t.s.db.prepare('UPDATE activos SET organizacion_id = ? WHERE id = ?').bind(otra, ajena).run();
    expect((await t.unir(t.compresor, 'alimenta', ajena)).status).toBe(404);
  });
});
