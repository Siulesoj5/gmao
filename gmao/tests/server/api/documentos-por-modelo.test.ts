import { describe, expect, it } from 'vitest';
import { enTramo, leerTramo } from '../../../apps/server/src/features/documentos/domain/aplica.ts';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const modelo = async (nombre: string) =>
    Number(
      (
        await s.db
          .prepare(
            `INSERT INTO modelos_maquina (fabricante, nombre, clase_id) SELECT 'Acme', ?, MIN(id) FROM tax_clases`,
          )
          .bind(nombre)
          .run()
      ).meta.last_row_id,
    );
  const m1 = await modelo('X1');
  const maquina = async (modelo_id: number | null, numero_serie: string) => {
    const id = await s.maquina();
    await s.db
      .prepare('UPDATE activos SET modelo_id = ?, numero_serie = ? WHERE id = ?')
      .bind(modelo_id, numero_serie, id)
      .run();
    return id;
  };
  let n = 0;
  const alta = (body: object) =>
    s.api('POST', '/api/documentos', {
      as: jefe,
      body: { codigo: `D-${String(++n)}`, titulo: 'Manual', tipo: 'manual', procedencia: 'fabricante', ...body },
    });
  const de = async (activo_id: number) =>
    (await s.api('GET', '/api/documentos', { as: jefe, query: { activo_id } })).data.map((d) => d.id);
  const ver = async (id: number) => (await s.api('GET', '/api/documentos/{id}', { as: jefe, params: { id } })).data;
  return { s, jefe, m1, modelo, maquina, alta, de, ver };
}

describe('documentos por modelo y número de serie', () => {
  it('lee el tramo y no deja uno que no se pueda comparar', () => {
    expect(leerTramo('a-0990', 'A-1200')).toMatchObject({ prefijo: 'A-', desde: 990, hasta: 1200 });
    expect(() => leerTramo('A-1', 'B-9')).toThrow();
    expect(() => leerTramo('A-9', 'A-1')).toThrow();
    expect(() => leerTramo('ABC', '')).toThrow();
  });

  it('en SQL y en TypeScript dice lo mismo', async () => {
    const t = await taller();
    const tramos = [
      ['', ''],
      ['A-990', 'A-1200'],
      ['A-990', ''],
      ['', 'A-1200'],
      ['100', '200'],
    ] as const;
    const series = ['A-0990', 'a-1200', 'A-1201', 'A-989', 'B-1000', '150', '99', 'A-1000X', 'A-', '', ' A-1100 '];
    const maquinas = await Promise.all(series.map(async (x) => ({ x, id: await t.maquina(t.m1, x) })));
    for (const [serie_desde, serie_hasta] of tramos) {
      const { id } = (await t.alta({ modelos: [{ modelo_id: t.m1, serie_desde, serie_hasta }] })).data;
      for (const m of maquinas)
        expect((await t.de(m.id)).includes(id), `${m.x} en ${serie_desde}…${serie_hasta}`).toBe(
          enTramo(leerTramo(serie_desde, serie_hasta), m.x) === true,
        );
    }
  }, 20_000);

  it('dice de qué máquinas no se sabe y respeta las que se quitan a mano', async () => {
    const t = await taller();
    const [dentro, sin, quitada, otro] = [
      await t.maquina(t.m1, 'A-10'),
      await t.maquina(t.m1, ''),
      await t.maquina(t.m1, 'A-11'),
      await t.maquina(await t.modelo('X2'), 'A-10'),
    ];
    const modelos = [{ modelo_id: t.m1, serie_desde: 'A-5', serie_hasta: 'A-20' }];
    const { id } = (await t.alta({ modelos, excluidas: [quitada] })).data;
    expect([await t.de(dentro), await t.de(sin), await t.de(quitada), await t.de(otro)]).toEqual([[id], [], [], []]);
    const d = await t.ver(id);
    expect(d).toMatchObject({ modelos: [{ nombre: 'Acme X1', serie_desde: 'A-5' }], excluidas: [{ id: quitada }] });
    expect(d.sin_saber.map((a) => a.id)).toEqual([sin]);
    const afecta = await t.s.api('GET', '/api/documentos/{id}/afecta', { as: t.jefe, params: { id } });
    expect(afecta.data.maquinas).toBe(1);
    // Quitarla manda también sobre uno que vale para todo.
    const general = (await t.alta({ general: true, excluidas: [quitada] })).data.id;
    expect(await t.de(quitada)).toEqual([]);
    expect(await t.de(otro)).toEqual([general]);
  });

  it('al cambiar la ficha se cambian los modelos', async () => {
    const t = await taller();
    const m = await t.maquina(t.m1, 'A-10');
    const { id } = (await t.alta({ modelos: [{ modelo_id: t.m1 }], excluidas: [m] })).data;
    const d = await t.ver(id);
    const cambiar = (mas: object) =>
      t.s.api('PUT', '/api/documentos/{id}', {
        as: t.jefe,
        params: { id },
        body: {
          codigo: d.codigo,
          titulo: d.titulo,
          tipo: d.tipo,
          procedencia: d.procedencia,
          version: d.version,
          ...mas,
        },
      });
    expect((await cambiar({})).status).toBe(400);
    expect((await cambiar({ activos: [m], excluidas: [m] })).status).toBe(400);
    expect((await cambiar({ modelos: [{ modelo_id: 999 }] })).status).toBe(400);
    expect((await cambiar({ modelos: [{ modelo_id: t.m1, serie_hasta: 'A-10' }] })).status).toBe(200);
    expect(await t.de(m)).toEqual([id]);
  });
});
