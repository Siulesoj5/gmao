import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico', nombre: 'Ana' });
  const luis = await s.persona({ rol: 'tecnico', nombre: 'Luis' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const apuntar = (mas: object = {}, as = jefe) =>
    s.api('POST', '/api/ausencias', {
      as,
      body: { usuario_id: ana.id, suplente_id: luis.id, desde: dia(0), hasta: dia(5), ...mas },
    });
  const asignar = (a: number) =>
    s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Pierde aceite', tipo: 'correctiva', asignado_id: a },
    });
  const avisos = async (de: typeof ana) =>
    (await s.api('GET', '/api/notificaciones', { as: de })).data.lista.map((n) => n.texto);
  return { s, jefe, ana, luis, torno, apuntar, asignar, avisos };
}

describe('ausencias', () => {
  it('sus avisos llegan también a quien le sustituye, y solo mientras no está', async () => {
    const t = await taller();
    await t.asignar(t.ana.id);
    expect(await t.avisos(t.luis)).toEqual([]);
    expect((await t.apuntar()).status).toBe(201);
    await t.asignar(t.ana.id);
    expect(await t.avisos(t.ana)).toHaveLength(2);
    expect(await t.avisos(t.luis)).toEqual(['En lugar de Ana: Te han asignado la orden 2 (TOR-1)']);
    const { data } = await t.s.api('GET', '/api/ausencias', { as: t.jefe });
    expect(data).toMatchObject([{ persona: 'Ana', suplente: 'Luis', ordenes_abiertas: 2 }]);
    await t.s.api('DELETE', '/api/ausencias/{id}', { as: t.jefe, params: { id: data[0]!.id } });
    await t.asignar(t.ana.id);
    expect(await t.avisos(t.luis)).toHaveLength(1);
  });

  it('una que viene todavía no cuenta, pero se ve al asignar', async () => {
    const t = await taller();
    await t.apuntar({ desde: dia(2) });
    await t.asignar(t.ana.id);
    expect(await t.avisos(t.luis)).toEqual([]);
    const { data } = await t.s.api('GET', '/api/asignables', { as: t.jefe });
    expect(data.find((p) => p.id === t.ana.id)?.no_esta).toEqual({ desde: dia(2), hasta: dia(5) });
    expect(data.find((p) => p.id === t.luis.id)?.no_esta).toBeNull();
  });

  it('comprueba los días, las personas y el permiso', async () => {
    const t = await taller();
    expect((await t.apuntar({}, t.ana)).status).toBe(403);
    expect((await t.apuntar({ hasta: dia(-1), desde: dia(-3) })).status).toBe(400);
    expect((await t.apuntar({ hasta: dia(1), desde: dia(3) })).status).toBe(400);
    expect((await t.apuntar({ suplente_id: t.ana.id })).status).toBe(400);
    expect((await t.apuntar({ suplente_id: 9999 })).status).toBe(400);
    expect((await t.apuntar()).status).toBe(201);
    expect((await t.apuntar({ desde: dia(5), hasta: dia(9) })).status).toBe(409);
    // Ana no está: no puede sustituir a Luis esos días.
    expect((await t.apuntar({ usuario_id: t.luis.id, suplente_id: t.ana.id })).status).toBe(409);
  });

  it('quien solo ve algunas máquinas no sustituye, ni recibe nada si se le limita después', async () => {
    const t = await taller();
    await t.apuntar();
    await t.s.db
      .prepare('INSERT INTO usuario_activos (usuario_id, activo_id) VALUES (?, ?)')
      .bind(t.luis.id, t.torno)
      .run();
    await t.asignar(t.ana.id);
    expect(await t.avisos(t.luis)).toEqual([]);
    expect((await t.apuntar({ desde: dia(8), hasta: dia(9) })).status).toBe(400);
  });
});
