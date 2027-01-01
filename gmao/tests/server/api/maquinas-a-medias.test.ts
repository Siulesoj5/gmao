import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

/** Fichas de máquina empezadas y sin dar de alta. */
async function preparar() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable', nombre: 'Rosa' });
  const ver = async (as = jefe) => (await s.api('GET', '/api/activos/borradores', { as })).data;
  const guardar = (datos: Record<string, string | number | null>, as = jefe) =>
    s.request('POST', '/api/activos/borradores', { as, body: { datos } });
  const maquinas = async () => (await s.api('GET', '/api/activos', { as: jefe })).data.map((m) => m.codigo);
  return { s, jefe, ver, guardar, maquinas };
}
const idDe = async (r: { json(): Promise<unknown> }) => ((await r.json()) as { id: number }).id;

describe('máquinas a medias', () => {
  it('se guarda con solo el nombre, no cuenta como máquina y al darla de alta desaparece', async () => {
    const { s, jefe, ver, guardar, maquinas } = await preparar();
    expect((await guardar({})).status).toBe(400);
    const id = await idDe(await guardar({ nombre: 'Torno nuevo', anio: 2026 }));
    expect(await ver()).toMatchObject([{ nombre: 'Torno nuevo', quien: 'Rosa', datos: { anio: 2026 } }]);
    expect(await maquinas()).toEqual([]);
    const cambiar = (datos: object, version: number) =>
      s.request('PUT', `/api/activos/borradores/${id}`, { as: jefe, body: { datos, version } });
    expect((await cambiar({ codigo: 'TOR-9', nombre: 'Torno nuevo' }, 1)).status).toBe(200);
    expect((await cambiar({ nombre: 'Otro' }, 1)).status).toBe(409);
    const alta = (mas: object) =>
      s.request('POST', '/api/activos', {
        as: jefe,
        body: { codigo: 'TOR-9', nombre: 'Torno nuevo', borrador_id: id, ...mas },
      });
    expect((await alta({ responsable_id: jefe.id })).status).toBe(400);
    // Falta decir dónde está o quién responde de ella.
    expect((await alta({ clase_id: 1 })).status).toBe(400);
    expect(await ver()).toHaveLength(1);
    expect((await alta({ clase_id: 1, responsable_id: jefe.id })).status).toBe(201);
    expect(await maquinas()).toEqual(['TOR-9']);
    expect(await ver()).toEqual([]);
    expect((await alta({ clase_id: 1, responsable_id: jefe.id })).status).toBe(404);
  });

  it('solo las ve quien puede cambiar máquinas de esa organización', async () => {
    const { s, ver, guardar, jefe } = await preparar();
    const id = await idDe(await guardar({ nombre: 'Torno nuevo' }));
    const tecnico = await s.persona({ rol: 'tecnico' });
    expect((await s.request('GET', '/api/activos/borradores', { as: tecnico })).status).toBe(403);
    const ajeno = await s.persona({ rol: 'responsable', organizacion_id: await s.organizacion() });
    expect(await ver(ajeno)).toEqual([]);
    expect((await s.request('DELETE', `/api/activos/borradores/${id}`, { as: ajeno })).status).toBe(404);
    expect((await s.request('DELETE', `/api/activos/borradores/${id}`, { as: jefe })).status).toBe(200);
    expect(await ver()).toEqual([]);
  });

  it('un dato restringido no se ve ni se pierde', async () => {
    const { s, jefe, ver, guardar } = await preparar();
    const admin = await s.persona({ rol: 'administrador' });
    const id = await idDe(await guardar({ nombre: 'Torno nuevo', coste_compra: 42000 }, admin));
    await s.request('PUT', '/api/restricciones/activos/coste_compra', {
      as: admin,
      body: { ver: 'usuarios.gestionar', cambiar: null, motivo: 'Solo administración' },
    });
    expect((await ver())[0]!.datos.coste_compra).toBeNull();
    const r = await s.request('PUT', `/api/activos/borradores/${id}`, {
      as: jefe,
      body: { datos: { nombre: 'Torno de la nave' } },
    });
    expect(r.status).toBe(200);
    expect((await ver(admin))[0]!.datos).toMatchObject({ nombre: 'Torno de la nave', coste_compra: 42000 });
    // Al darla de alta quien no ve el coste, se conserva; y no falla si había otro dato restringido sin escribir.
    await s.request('PUT', '/api/restricciones/activos/numero_serie', {
      as: admin,
      body: { ver: 'usuarios.gestionar', cambiar: null, motivo: 'Solo administración' },
    });
    const alta = await s.request('POST', '/api/activos', {
      as: jefe,
      body: { codigo: 'TOR-9', nombre: 'Torno', clase_id: 1, responsable_id: jefe.id, borrador_id: id },
    });
    expect(alta.status).toBe(201);
    expect(await s.db.prepare("SELECT numero_serie, coste_compra FROM activos WHERE codigo = 'TOR-9'").first()).toEqual(
      {
        numero_serie: '',
        coste_compra: 42000,
      },
    );
  });
});
