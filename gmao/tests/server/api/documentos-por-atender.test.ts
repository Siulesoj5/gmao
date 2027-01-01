import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina();
  /** Un documento con una revisión aprobada. */
  const poner = async (codigo: string, r: Record<string, string | null> = {}) => {
    const { id } = (
      await s.api('POST', '/api/documentos', {
        as: jefe,
        body: { codigo, titulo: codigo, tipo: 'manual', procedencia: 'interno', general: true },
      })
    ).data;
    const f = { vigor_desde: dia(-10), publicada: `${dia(-10)} 08:00:00`, ...r };
    for (const [k, v] of Object.entries(f))
      await s.db.prepare(`UPDATE documento_revisiones SET ${k} = ? WHERE documento_id = ?`).bind(v, id).run();
    await s.db.prepare("UPDATE documento_revisiones SET estado = 'publicada' WHERE documento_id = ?").bind(id).run();
    const rev = await s.db
      .prepare('SELECT id FROM documento_revisiones WHERE documento_id = ?')
      .bind(id)
      .first<number>('id');
    return { id, rev: rev! };
  };
  const ver = async () => {
    const { data } = await s.api('GET', '/api/documentos/atender', { as: jefe });
    return Object.fromEntries(data.filter((g) => g.lineas.length).map((g) => [g.clave, g.lineas.map((l) => l.codigo)]));
  };
  return { s, jefe, tec, torno, poner, ver };
}

describe('documentos por atender', () => {
  it('junta lo caducado, lo que toca revisar y lo que va a caducar; lo que está bien no sale', async () => {
    const t = await taller();
    await t.poner('BIEN', { revisar: dia(90), caduca: dia(90) });
    await t.poner('CADUCO', { caduca: dia(-1) });
    await t.poner('CASI', { caduca: dia(5) });
    await t.poner('REVISAR', { revisar: dia(5) });
    expect(await t.ver()).toEqual({ caducados: ['CADUCO'], caducan: ['CASI'], revisar: ['REVISAR'] });
  });

  it('avisa de lo que queda de una revisión que ya no vale: órdenes abiertas y copias en papel', async () => {
    const t = await taller();
    const viejo = await t.poner('VIEJO', { vigor_hasta: dia(-2) });
    const orden = async (estado: string) => {
      const r = await t.s.db
        .prepare(
          `INSERT INTO ordenes (activo_id, tipo, estado, titulo, solicitante_id) VALUES (?, 'correctiva', ?, 'Fuga', ?)`,
        )
        .bind(t.torno, estado, t.jefe.id)
        .run();
      await t.s.db
        .prepare('INSERT INTO orden_documentos (orden_id, revision_id) VALUES (?, ?)')
        .bind(r.meta.last_row_id, viejo.rev)
        .run();
    };
    await orden('en_curso');
    await orden('cancelada');
    await t.s.db
      .prepare("INSERT INTO documento_copias (revision_id, numero, donde) VALUES (?, 1, 'Junto al torno')")
      .bind(viejo.rev)
      .run();
    expect(await t.ver()).toEqual({ ordenes: ['VIEJO'], copias: ['VIEJO'] });
  });

  it('cuenta a quién le falta leer', async () => {
    const t = await taller();
    const { id } = await t.poner('LEER');
    await t.s.api('POST', '/api/documentos/{id}/lecturas', {
      ...{ as: t.jefe, params: { id }, body: { personas: [t.tec.id, t.jefe.id] } },
    });
    const { data } = await t.s.api('GET', '/api/documentos/atender', { as: t.jefe });
    expect(data.find((g) => g.clave === 'sin_leer')?.lineas).toMatchObject([{ dato: 'Faltan 2 personas' }]);
  });

  it('el enlace lo mira una persona: al que no funciona se le pone, y a los seis meses se vuelve a pedir', async () => {
    const t = await taller();
    const { id, rev } = await t.poner('WEB', {
      enlace: 'https://ejemplo.es/m.pdf',
      publicada: `${dia(-200)} 08:00:00`,
    });
    expect(await t.ver()).toEqual({ enlaces_sin_mirar: ['WEB'] });
    const mirar = (funciona: boolean, as = t.jefe, revision_id = rev) =>
      t.s.api('POST', '/api/documentos/{id}/enlace', { as, params: { id }, body: { revision_id, funciona } });
    expect((await mirar(true, t.tec)).status).toBe(403);
    expect((await mirar(true, t.jefe, 999)).status).toBe(404);
    await mirar(false);
    expect(await t.ver()).toEqual({ enlaces_rotos: ['WEB'] });
    await mirar(true);
    expect(await t.ver()).toEqual({});
    const d = (await t.s.api('GET', '/api/documentos/{id}', { as: t.jefe, params: { id } })).data;
    expect(d.revisiones[0]).toMatchObject({ enlace_mirado: dia(0), enlace_funciona: true });
    const { id: sin, rev: r2 } = await t.poner('SIN');
    const r = await t.s.api('POST', '/api/documentos/{id}/enlace', {
      ...{ as: t.jefe, params: { id: sin }, body: { revision_id: r2, funciona: true } },
    });
    expect(r.status).toBe(409);
  });

  it('se puede pedir un documento solo para las máquinas con un plan en marcha', async () => {
    const t = await taller();
    await t.s.maquina();
    await t.s.db
      .prepare(
        "INSERT INTO planes (activo_id, titulo, frecuencia_tipo, frecuencia_valor, ultima_fecha) VALUES (?, 'Engrase', 'dias', 30, ?)",
      )
      .bind(t.torno, dia(0))
      .run();
    const pedir = (solo_con_plan: boolean) =>
      t.s.api('POST', '/api/documentos/exigencias', { as: t.jefe, body: { tipo: 'instruccion', solo_con_plan } });
    expect((await pedir(true)).status).toBe(201);
    expect((await pedir(true)).status).toBe(409);
    expect((await pedir(false)).status).toBe(201);
    const { data } = await t.s.api('GET', '/api/documentos/exigencias', { as: t.jefe });
    expect(data.map((e) => [e.solo_con_plan, e.faltan.length])).toEqual([
      [true, 1],
      [false, 2],
    ]);
  });
});
