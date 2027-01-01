import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const luis = await s.persona({ rol: 'tecnico' });
  const { id } = (
    await s.api('POST', '/api/documentos', {
      as: jefe,
      body: {
        codigo: 'PRO-1',
        titulo: 'Bloqueo del torno',
        tipo: 'procedimiento',
        procedencia: 'interno',
        general: true,
      },
    })
  ).data;
  const params = { id };
  const version = async () => (await s.api('GET', '/api/documentos/{id}', { as: jefe, params })).data.version;
  const publicar = async (vigor_desde?: string) => {
    await s.api('PUT', '/api/documentos/{id}/borrador', {
      as: jefe,
      params,
      body: { cambios: 'x', contenido: 'Pasos', version: await version() },
    });
    await s.api('POST', '/api/documentos/{id}/enviar', { as: jefe, params, body: { version: await version() } });
    return s.api('POST', '/api/documentos/{id}/aprobar', {
      as: jefe,
      params,
      body: { version: await version(), ...(vigor_desde ? { vigor_desde } : {}) },
    });
  };
  const nueva = async () =>
    s.api('POST', '/api/documentos/{id}/revisiones', {
      as: jefe,
      params,
      body: { cambios: 'Otra', version: await version() },
    });
  const ver = async (as = jefe) => (await s.api('GET', '/api/documentos/{id}/distribucion', { as, params })).data;
  const pedir = (personas: number[], as = jefe, antes_de?: string) =>
    s.api('POST', '/api/documentos/{id}/lecturas', { as, params, body: { personas, antes_de } });
  const leido = (as: typeof ana, revision = 1) =>
    s.api('POST', '/api/documentos/{id}/leido', { as, params, body: { revision } });
  const avisos = async (usuario: number) =>
    (
      await s.db
        .prepare('SELECT texto FROM notificaciones WHERE usuario_id = ? ORDER BY id')
        .bind(usuario)
        .all<{ texto: string }>()
    ).results.map((x) => x.texto);
  return { s, jefe, ana, luis, id, params, publicar, nueva, ver, pedir, leido, avisos };
}

describe('quién tiene que leer un documento', () => {
  it('se pide, se dice que se ha leído y queda apuntado', async () => {
    const t = await taller();
    const { s, jefe, ana, luis } = t;
    expect((await t.pedir([ana.id])).status).toBe(409); // Todavía no vale ninguna.
    await t.publicar();
    expect((await t.pedir([ana.id], ana)).status).toBe(403);
    expect((await t.pedir([])).status).toBe(400);
    expect((await t.pedir([99999])).status).toBe(400);
    expect((await t.pedir([ana.id], jefe, '2020-01-01')).status).toBe(400);
    expect((await t.pedir([ana.id, luis.id])).status).toBe(201);
    expect(await t.avisos(ana.id)).toEqual(['Tienes que leer PRO-1 «Bloqueo del torno»']);
    const porLeer = async () => (await s.api('GET', '/api/documentos', { as: ana })).data[0]!.por_leer;
    expect(await porLeer()).toBe(true);
    // Cada uno ve lo suyo, no quién falta.
    expect(await t.ver(ana)).toMatchObject({ revision: 1, mia: { leido: null }, lecturas: [], puede: false });
    expect((await t.leido(ana, 2)).status).toBe(409);
    expect((await t.leido(ana)).status).toBe(200);
    expect((await t.leido(ana)).status).toBe(409);
    expect((await t.leido(jefe)).status).toBe(409);
    expect(await porLeer()).toBe(false);
    const { lecturas } = await t.ver();
    expect(lecturas.map((l) => l.leido !== null)).toEqual([false, true]);
    const quitar = (lectura: number) =>
      s.api('DELETE', '/api/documentos/{id}/lecturas/{lectura}', { as: jefe, params: { ...t.params, lectura } });
    expect((await quitar(lecturas.find((l) => l.leido)!.id)).status).toBe(409);
    expect((await quitar(lecturas.find((l) => !l.leido)!.id)).status).toBe(200);
    expect((await t.ver()).lecturas).toHaveLength(1);
  });

  it('con una revisión nueva hay que volver a leerlo, el día en que empieza a valer', async () => {
    const t = await taller();
    const { s, ana, luis } = t;
    await t.publicar();
    await t.pedir([ana.id, luis.id]);
    await t.leido(ana);
    await s.api('DELETE', '/api/documentos/{id}/lecturas/{lectura}', {
      as: t.jefe,
      params: { ...t.params, lectura: (await t.ver()).lecturas.find((l) => !l.leido)!.id },
    });
    await t.nueva();
    await t.publicar('2099-01-01');
    await revisarAvisos(s.db, HOY);
    expect((await t.ver(ana)).mia).toMatchObject({ leido: expect.any(String) });
    // Llega el día.
    await s.db.prepare("UPDATE documento_revisiones SET vigor_hasta = date('now') WHERE numero = 1").run();
    await s.db.prepare("UPDATE documento_revisiones SET vigor_desde = date('now') WHERE numero = 2").run();
    await revisarAvisos(s.db, HOY);
    await revisarAvisos(s.db, HOY);
    expect(await t.ver(ana)).toMatchObject({ revision: 2, mia: { leido: null } });
    expect((await t.ver(luis)).mia).toBe(null);
    expect((await t.avisos(ana.id)).filter((x) => x.startsWith('Tienes que leer'))).toHaveLength(2);
    await s.db.prepare("UPDATE documento_lecturas SET antes_de = '2020-01-01'").run();
    await revisarAvisos(s.db, HOY);
    expect((await t.avisos(ana.id)).at(-1)).toBe('Tenías que haber leído PRO-1 «Bloqueo del torno»');
  });
});

describe('copias en papel', () => {
  it('se numeran y, cuando dejan de valer, hay que recogerlas', async () => {
    const t = await taller();
    const { s, jefe, ana } = t;
    await t.publicar();
    const copiar = (donde: string, as = jefe) =>
      s.api('POST', '/api/documentos/{id}/copias', { as, params: t.params, body: { donde } });
    expect((await copiar('Taller', ana)).status).toBe(403);
    const { id } = (await copiar('Tablón del taller')).data;
    await copiar('Oficina');
    expect((await t.ver()).copias.map((k) => [k.numero, k.revision, k.vale])).toEqual([
      [1, 1, true],
      [2, 1, true],
    ]);
    await t.nueva();
    await t.publicar();
    await revisarAvisos(s.db, HOY);
    expect((await t.avisos(jefe.id)).some((x) => x.includes('recoger 2 copias en papel que ya no valen'))).toBe(true);
    const recoger = () =>
      s.api('POST', '/api/documentos/{id}/copias/{copia}/recoger', { as: jefe, params: { ...t.params, copia: id } });
    expect((await recoger()).status).toBe(200);
    expect((await recoger()).status).toBe(409);
    expect((await copiar('Otra vez en el taller')).status).toBe(201);
    expect((await t.ver()).copias.map((k) => [k.numero, k.vale, k.recogida !== null])).toEqual([
      [2, false, false],
      [3, true, false],
      [1, false, true],
    ]);
  });
});
