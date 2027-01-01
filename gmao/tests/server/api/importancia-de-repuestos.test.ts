import { describe, expect, it } from 'vitest';
import { laMayor, nivelDe, recomendar } from '../../../apps/server/src/features/almacen/domain/importancia.ts';
import { avisosDeImportancia } from '../../../apps/server/src/features/almacen/infra/importancia.ts';
import { createTestServer } from '../support/server.ts';

const grave = { si_falla: 'para', peligro: false, apano: false, plazo: 'semanas' } as const;
const leve = { si_falla: 'peor', peligro: false, apano: true, plazo: 'dias' } as const;

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico', nombre: 'Marta' });
  const [a, b] = [await s.maquina({ codigo: 'M-1' }), await s.maquina({ codigo: 'M-2' })];
  const r = (
    await s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo: 'R-1', descripcion: 'Correa' } })
  ).data.id;
  await s.api('PUT', '/api/almacen/repuestos/{id}/maquinas', {
    as: jefe,
    params: { id: r },
    body: {
      maquinas: [
        { activo_id: a, cantidad: 2 },
        { activo_id: b, cantidad: 5 },
      ],
    },
  });
  const ver = async (as = jefe) =>
    (await s.api('GET', '/api/almacen/repuestos/{id}/importancia', { as, params: { id: r } })).data;
  const mirar = (activo_id: number, body: typeof grave | typeof leve, as = jefe) =>
    s.api('POST', '/api/almacen/repuestos/{id}/importancia', { as, params: { id: r }, body: { activo_id, ...body } });
  const decidir = (id: number, body: { vale: boolean; motivo?: string }, as = jefe) =>
    s.api('POST', '/api/almacen/importancia/{id}/decision', { as, params: { id }, body });
  return { s, jefe, tec, a, b, r, ver, mirar, decidir };
}

describe('importancia de los repuestos', () => {
  it('la regla, caso a caso', () => {
    const r = { si_falla: 'para', peligro: false, apano: false, plazo: 'meses', maquina: 'A' } as const;
    expect(nivelDe(r)).toBe('alta');
    // Sin apaño y tarda: dos agravantes aunque la máquina sea C.
    expect(nivelDe({ ...r, maquina: 'C' })).toBe('alta');
    expect(nivelDe({ ...r, maquina: 'C', plazo: 'dias' })).toBe('media');
    expect(nivelDe({ ...r, si_falla: 'peor' })).toBe('media');
    expect(nivelDe({ ...r, si_falla: 'peor', apano: true, plazo: 'dias' })).toBe('baja');
    expect(nivelDe({ ...r, si_falla: 'sigue' })).toBe('baja');
    expect(nivelDe({ ...r, si_falla: 'sigue', peligro: true })).toBe('alta');
    expect(laMayor(['baja', 'alta', 'media'])).toBe('alta');
    expect(laMayor([])).toBeNull();
    // Solo cuentan las de importancia alta, y de esas la que más lleva.
    expect(
      recomendar([
        { nivel: 'alta', cantidad: 2 },
        { nivel: 'alta', cantidad: 3 },
        { nivel: 'baja', cantidad: 9 },
      ]),
    ).toEqual({ critico: true, stock_critico: 3 });
    expect(recomendar([{ nivel: 'media', cantidad: 4 }])).toEqual({ critico: false, stock_critico: 0 });
  });

  it('cuenta la más alta de sus máquinas, y la ficha no cambia hasta que alguien lo decide', async () => {
    const t = await taller();
    expect(await t.ver()).toMatchObject({ nivel: null, recomendado: null, maquinas: [{ vale: null }, { vale: null }] });
    expect((await t.mirar(t.a, grave)).data).toEqual({ nivel: 'alta' });
    expect((await t.mirar(t.b, leve)).data).toEqual({ nivel: 'baja' });
    expect(await t.ver()).toMatchObject({
      ...{ nivel: 'alta', critico: false, stock_critico: 0 },
      recomendado: { critico: true, stock_critico: 2, meses: 6 },
    });
    await t.s.api('POST', '/api/almacen/repuestos/{id}/importancia/aplicar', {
      ...{ as: t.jefe, params: { id: t.r }, body: { critico: true, stock_critico: 2 } },
    });
    const [fila] = (await t.s.api('GET', '/api/almacen/importancia', { as: t.jefe })).data;
    expect(fila).toMatchObject({ nivel: 'alta', critico: true, stock_critico: 2, maquinas: 2, sin_mirar: 0 });
    // Al volver a mirarlo, lo de antes se conserva.
    await t.mirar(t.a, leve);
    const d = await t.ver();
    expect(d.nivel).toBe('baja');
    expect(d.maquinas[0]!.antes).toMatchObject([{ nivel: 'alta' }]);
  });

  it('el técnico propone y quien lleva el almacén decide', async () => {
    const t = await taller();
    await t.mirar(t.a, grave, t.tec);
    const p = (await t.ver()).maquinas[0]!;
    expect(p).toMatchObject({ vale: null, propuesta: { nivel: 'alta', usuario: 'Marta' } });
    expect((await t.decidir(p.propuesta!.id, { vale: true }, t.tec)).status).toBe(403);
    expect((await t.decidir(p.propuesta!.id, { vale: false })).status).toBe(400);
    expect((await t.decidir(p.propuesta!.id, { vale: true })).status).toBe(200);
    expect((await t.decidir(p.propuesta!.id, { vale: true })).status).toBe(409);
    const d = await t.ver();
    expect(d.nivel).toBe('alta');
    expect(d.maquinas[0]!.vale!.revisar).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const { results } = await t.s.db
      .prepare('SELECT texto FROM notificaciones WHERE usuario_id = ?')
      .bind(t.tec.id)
      .all<{ texto: string }>();
    expect(results.map((n) => n.texto)).toContain('Dan por buena la importancia que propusiste para R-1 en M-1');
  });

  it('solo en las máquinas en las que va, y de las que no se ven solo se dice cuántas son', async () => {
    const t = await taller();
    const otra = await t.s.maquina({ codigo: 'M-3' });
    expect((await t.mirar(otra, grave)).status).toBe(404);
    const mira = await t.s.persona({ rol: 'consulta' });
    expect((await t.mirar(t.a, grave, mira)).status).toBe(403);
    await t.mirar(t.b, grave);
    await t.s.db.prepare('INSERT INTO usuario_activos (usuario_id, activo_id) VALUES (?, ?)').bind(t.tec.id, t.a).run();
    const d = await t.ver(t.tec);
    expect(d).toMatchObject({ nivel: 'alta', otras: 1 });
    expect(d.maquinas.map((m) => m.codigo)).toEqual(['M-1']);
    expect((await t.mirar(t.b, grave, t.tec)).status).toBe(404);
  });

  it('avisa una vez cuando toca volver a mirarlo', async () => {
    const t = await taller();
    await t.mirar(t.a, grave);
    expect(await avisosDeImportancia(t.s.db, '2000-01-01')).toEqual([]);
    expect(await avisosDeImportancia(t.s.db, '2099-03-01')).toMatchObject([
      { texto: 'Toca volver a mirar cuánto importa un repuesto', clave: expect.stringMatching(/:2099-03$/) },
    ]);
  });
});
