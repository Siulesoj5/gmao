import { describe, expect, it } from 'vitest';
import { revisarPlazos } from '../../../apps/server/src/features/atencion/infra/plazos.ts';
import { createTestServer } from '../support/server.ts';

const MATRIZ = [
  [1, 1, 1, 2],
  [1, 2, 2, 3],
  [2, 3, 3, 4],
  [3, 3, 4, 4],
];
const PLAZOS = [
  { prioridad: 1, hito: 'revisar' as const, horas: 1 },
  { prioridad: 1, hito: 'resolver' as const, horas: 8 },
  { prioridad: 3, hito: 'revisar' as const, horas: 24 },
  { prioridad: 3, hito: 'resolver' as const, horas: 100 },
];

async function taller() {
  const s = await createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const guardar = (version = 0, as = admin) =>
    s.api('PUT', '/api/plazos-atencion', { as, body: { version, matriz: MATRIZ, plazos: PLAZOS, motivo: 'Acordado' } });
  const avisar = async (mas: object = {}) =>
    (await s.api('POST', '/api/ordenes', { as: tec, body: { activo_id: torno, titulo: 'Pierde aceite', ...mas } })).data
      .id;
  const ver = async (id: number, as = jefe) =>
    (await s.api('GET', '/api/ordenes/{id}/prioridad', { as, params: { id } })).data;
  const poner = (id: number, body: { prioridad: number; [k: string]: unknown }, as = jefe) =>
    s.api('PUT', '/api/ordenes/{id}/prioridad', { as, params: { id }, body });
  const accion = (id: number, accion: string, as = jefe, mas: object = {}) =>
    s.request('POST', `/api/ordenes/${id}/acciones`, { as, body: { accion, ...mas } });
  const envejecer = (id: number, horas: number) =>
    s.db.batch([
      s.db.prepare(`UPDATE ordenes SET creada = datetime(creada, '-${horas} hours') WHERE id = ?`).bind(id),
      s.db.prepare(`UPDATE orden_plazos SET vence = datetime(vence, '-${horas} hours') WHERE orden_id = ?`).bind(id),
    ]);
  const avisos = async (de: { id: number }) =>
    (
      await s.db
        .prepare("SELECT texto FROM notificaciones WHERE tipo = 'plazo' AND usuario_id = ? ORDER BY id")
        .bind(de.id)
        .all<{ texto: string }>()
    ).results.map((x) => x.texto);
  return { s, admin, jefe, tec, torno, guardar, avisar, ver, poner, accion, envejecer, avisos };
}

describe('plazos de atención', () => {
  it('no hay ninguno hasta que los pone quien administra, y cada cambio es una versión', async () => {
    const { s, jefe, tec, guardar, avisar, ver } = await taller();
    const leer = (as = jefe) => s.api('GET', '/api/plazos-atencion', { as });
    expect((await leer()).data).toMatchObject({ version: 0, plazos: [], puede_cambiar: false });
    expect((await leer(tec)).status).toBe(403);
    expect((await ver(await avisar())).plazos).toEqual([]);
    expect((await guardar(0, jefe)).status).toBe(403);
    expect((await guardar()).status).toBe(200);
    expect((await guardar(0)).status).toBe(409);
    expect((await guardar((await leer()).data.version)).status).toBe(200);
    expect((await leer()).data.plazos).toHaveLength(4);
  });

  it('se cumplen al hacer cada paso y vuelven a contar al deshacerlo', async () => {
    const { s, jefe, guardar, avisar, ver, accion } = await taller();
    await guardar();
    const id = await avisar();
    expect((await ver(id)).plazos.map((p) => p.hito).sort()).toEqual(['resolver', 'revisar']);
    const orden = async () => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } })).data;
    const primero = (await orden()).vence!;
    await accion(id, 'aprobar');
    const revisar = async () => (await ver(id)).plazos.find((p) => p.hito === 'revisar')!;
    expect((await revisar()).cumplido).not.toBeNull();
    expect((await orden()).vence! > primero).toBe(true);
    await s.api('POST', '/api/ordenes/{id}/deshacer', { as: jefe, params: { id } });
    expect((await revisar()).cumplido).toBeNull();
    await accion(id, 'rechazar', jefe, { comentario: 'No es nada' });
    expect((await orden()).vence).toBeNull();
  });

  it('avisa una sola vez al acercarse, al pasarse y al día siguiente a quien administra', async () => {
    const { s, admin, jefe, guardar, avisar, envejecer, avisos } = await taller();
    await guardar();
    const id = await avisar();
    await revisarPlazos(s.db);
    expect(await avisos(jefe)).toEqual([]);
    await envejecer(id, 20);
    await revisarPlazos(s.db);
    await revisarPlazos(s.db);
    expect(await avisos(jefe)).toEqual(['TOR-1: se acaba el plazo para mirar el aviso. Pierde aceite']);
    await envejecer(id, 5);
    await revisarPlazos(s.db);
    expect(await avisos(jefe)).toHaveLength(2);
    const antes = (await avisos(admin)).length;
    await envejecer(id, 24);
    await revisarPlazos(s.db);
    await revisarPlazos(s.db);
    expect(await avisos(jefe)).toHaveLength(2);
    expect((await avisos(admin)).length).toBe(antes + 1);
  });
});

describe('prioridad', () => {
  it('al cambiar recalcula los plazos desde el aviso y conserva el que ya se había pasado', async () => {
    const { guardar, avisar, ver, poner, envejecer, tec } = await taller();
    await guardar();
    const id = await avisar();
    await envejecer(id, 30);
    expect((await poner(id, { prioridad: 1 }, tec)).status).toBe(403);
    expect((await poner(id, { prioridad: 1, gravedad: 1, urgencia: 1 })).status).toBe(200);
    const d = await ver(id);
    expect(d).toMatchObject({ gravedad: 1, urgencia: 1 });
    expect(d.cambios).toMatchObject([{ de: 3, a: 1 }]);
    expect(d.plazos.filter((p) => p.sustituido)).toMatchObject([{ hito: 'revisar', prioridad: 3, tarde: 1 }]);
    expect(d.plazos.filter((p) => !p.sustituido).every((p) => p.prioridad === 1 && p.tarde)).toBe(true);
    expect((await poner(id, { prioridad: 4, gravedad: 1, urgencia: 1 })).status).toBe(400);
    expect((await poner(id, { prioridad: 4, gravedad: 1, urgencia: 1, motivo: 'Hay repuesto' })).status).toBe(200);
  });

  it('un peligro declarado entra como urgente y no se baja sin explicarlo, tampoco desde la planificación', async () => {
    const { s, jefe, avisar, poner, accion } = await taller();
    const id = await avisar({ riesgo: true, prioridad: 4 });
    const ver = async () => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } })).data;
    expect(await ver()).toMatchObject({ prioridad: 1, riesgo: 1 });
    await accion(id, 'aprobar');
    const plan = await s.api('PUT', '/api/ordenes/{id}/planificacion', {
      as: jefe,
      params: { id },
      body: { prioridad: 3 },
    });
    expect(plan.status).toBe(400);
    expect((await poner(id, { prioridad: 1, riesgo: false })).status).toBe(400);
    expect((await poner(id, { prioridad: 2, riesgo: false, motivo: 'Ya está vallado' })).status).toBe(200);
    expect(await ver()).toMatchObject({ prioridad: 2, riesgo: 0 });
  });

  it('al unir un aviso, la avería hereda lo más grave y sus plazos', async () => {
    const { s, jefe, guardar, avisar, ver, poner } = await taller();
    await guardar();
    const una = await avisar();
    const otra = await avisar({ riesgo: true });
    await s.api('POST', '/api/ordenes/{id}/unir', { as: jefe, params: { id: otra }, body: { orden_id: una } });
    const d = await ver(una);
    expect(d.cambios).toMatchObject([{ de: 3, a: 1 }]);
    expect(d.plazos.every((p) => p.prioridad === 1)).toBe(true);
    expect((await poner(otra, { prioridad: 1 })).status).toBe(409);
  });
});
