import { describe, expect, it } from 'vitest';
import { avisosDeCiclo } from '../../../apps/server/src/features/almacen/infra/ciclo.ts';
import { createTestServer } from '../support/server.ts';

const SIN_REGLAS = { dias_criticos: null, dias_a: null, dias_b: null, dias_c: null, dias_resto: null };

/** Cinco repuestos: uno crítico (que también es A), uno de cada clase y uno sin clase. */
async function almacen() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const gen = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>())!.id;
  const ids: number[] = [];
  for (const codigo of ['CRI', 'AAA', 'BBB', 'CCC', 'RES', 'NADA']) {
    const r = await s.db
      .prepare('INSERT INTO repuestos (codigo, descripcion, critico) VALUES (?1, ?1, ?2) RETURNING id')
      .bind(codigo, codigo === 'CRI' ? 1 : 0)
      .first<{ id: number }>();
    ids.push(r!.id);
  }
  const [cri, a, b, c, res, nada] = ids as [number, number, number, number, number, number];
  // De «NADA» no queda: no hay que contarlo.
  await s.db
    .prepare(
      'INSERT INTO existencias (repuesto_id, almacen_id, cantidad) SELECT value, ?, value <> ? FROM json_each(?)',
    )
    .bind(gen, nada, JSON.stringify(ids))
    .run();
  await s.db.batch([
    s.db.prepare(
      "INSERT INTO abc_calculos (organizacion_id, nombre, desde, hasta, corte_a, corte_b) VALUES (1, 'x', '2026-01-01', '2026-12-31', 80, 95)",
    ),
    ...[
      [cri, 'A'],
      [a, 'A'],
      [b, 'B'],
      [c, 'B'],
    ].map(([id, clase]) =>
      s.db
        .prepare(
          'INSERT INTO abc_lineas (calculo_id, repuesto_id, unidades, importe, porcentaje, acumulado, clase) VALUES (1, ?, 1, 1, 1, 1, ?)',
        )
        .bind(id, clase),
    ),
    s.db.prepare("UPDATE abc_lineas SET clase_revisada = 'C', motivo = 'x' WHERE repuesto_id = ?").bind(c),
  ]);
  const poner = (reglas: Partial<Record<keyof typeof SIN_REGLAS, number>>, as = jefe) =>
    s.api('PUT', '/api/almacen/recuentos/ciclo', { as, body: { ...SIN_REGLAS, ...reglas } });
  const ver = async () => (await s.api('GET', '/api/almacen/recuentos/ciclo', { as: jefe })).data;
  const tocan = async () => Object.fromEntries((await ver()).grupos.map((g) => [g.grupo, `${g.tocan}/${g.articulos}`]));
  const empezar = (cuantos?: number, as = jefe) =>
    s.api('POST', '/api/almacen/recuentos/ciclo', { as, body: { almacen_id: gen, ...(cuantos ? { cuantos } : {}) } });
  const lineas = async (id: number) =>
    (await s.api('GET', '/api/almacen/recuentos/{id}', { as: jefe, params: { id } })).data.lineas.map((l) => l.codigo);
  /** Un recuento cerrado de hace `dias` días. */
  const contado = async (
    repuesto: number,
    dias: number,
    [habia, contada]: [number, number | null] = [1, 1],
    estado = 'cerrado',
  ) => {
    const r = await s.db
      .prepare("INSERT INTO recuentos (almacen_id, nombre, estado) VALUES (?, 'viejo', ?) RETURNING id")
      .bind(gen, estado)
      .first<{ id: number }>();
    await s.db
      .prepare(
        `INSERT INTO recuento_lineas (recuento_id, repuesto_id, prevista, habia, contada, contada_en)
         VALUES (?1, ?2, ?3, ?3, ?4, CASE WHEN ?4 IS NULL THEN NULL ELSE datetime('now', '-' || ?5 || ' days') END)`,
      )
      .bind(r!.id, repuesto, habia, contada, dias)
      .run();
    return r!.id;
  };
  return { s, jefe, tec, gen, cri, a, b, c, res, poner, ver, tocan, empezar, lineas, contado };
}

describe('contar el almacén por partes', () => {
  it('sin reglas no toca nada, y solo las pone quien lleva el almacén', async () => {
    const { ver, tec, poner, empezar } = await almacen();
    expect((await ver()).reglas).toEqual(SIN_REGLAS);
    expect((await ver()).almacenes).toEqual([]);
    expect((await empezar()).status).toBe(409);
    expect((await poner({ dias_a: 30 }, tec)).status).toBe(403);
    expect((await empezar(5, tec)).status).toBe(403);
  });

  it('cada repuesto está en un grupo: el de los críticos si se cuentan aparte, o el de su clase', async () => {
    const { poner, tocan } = await almacen();
    await poner({ dias_a: 90 });
    expect(await tocan()).toEqual({
      ...{ dias_criticos: '0/0', dias_a: '2/2', dias_b: '0/1', dias_c: '0/1', dias_resto: '0/1' },
    });
    await poner({ dias_criticos: 30, dias_a: 90, dias_c: 365 });
    expect(await tocan()).toEqual({
      ...{ dias_criticos: '1/1', dias_a: '1/1', dias_b: '0/1', dias_c: '1/1', dias_resto: '0/1' },
    });
  });

  it('vuelve a tocar cuando pasan los días, y no cuenta lo que no se cerró o no se llegó a contar', async () => {
    const { poner, tocan, contado, a, b, c, res } = await almacen();
    await poner({ dias_a: 30, dias_b: 30, dias_c: 30, dias_resto: 30 });
    await contado(a, 29);
    await contado(b, 30);
    await contado(c, 1, [1, 1], 'abierto');
    await contado(res, 1, [1, null]);
    // CRI es de la clase A y no se ha contado nunca.
    expect(await tocan()).toEqual({
      ...{ dias_criticos: '0/0', dias_a: '1/2', dias_b: '1/1', dias_c: '1/1', dias_resto: '1/1' },
    });
  });

  it('abre un recuento solo con lo que toca: primero lo crítico y lo que más vale', async () => {
    const { s, jefe, gen, poner, empezar, lineas, tocan, cri, a, contado } = await almacen();
    await poner({ dias_criticos: 30, dias_a: 30, dias_b: 30, dias_c: 30, dias_resto: 30 });
    await contado(a, 400);
    const r = await empezar(2);
    expect(r.status).toBe(201);
    expect(await lineas(r.data.id)).toEqual(['AAA', 'CRI']);
    expect((await empezar()).status).toBe(409);
    expect(
      (await s.api('POST', '/api/almacen/recuentos', { as: jefe, body: { almacen_id: gen, nombre: 'Otro' } })).status,
    ).toBe(409);
    for (const repuesto of [cri, a])
      await s.api('PUT', '/api/almacen/recuentos/{id}/repuestos/{repuesto}', {
        ...{ as: jefe, params: { id: r.data.id, repuesto }, body: { contada: 1 } },
      });
    await s.api('POST', '/api/almacen/recuentos/{id}/cerrar', { as: jefe, params: { id: r.data.id }, body: {} });
    expect(await tocan()).toMatchObject({ dias_criticos: '0/1', dias_a: '0/1', dias_b: '1/1' });
    expect(await lineas((await empezar()).data.id)).toEqual(['BBB', 'CCC', 'RES']);
  });

  it('la exactitud es la del último año: dos de tres', async () => {
    const { poner, ver, contado, b } = await almacen();
    await poner({ dias_b: 30 });
    await contado(b, 10);
    await contado(b, 50, [3, 2]);
    await contado(b, 90);
    await contado(b, 800, [9, 1]);
    expect((await ver()).grupos.find((g) => g.grupo === 'dias_b')).toMatchObject({ contados: 3, bien: 2, nunca: 0 });
  });

  it('avisa una vez por semana, y otra organización no ve nada de esto', async () => {
    const { s, poner } = await almacen();
    expect(await avisosDeCiclo(s.db, '2027-01-06')).toEqual([]);
    await poner({ dias_a: 30, dias_b: 30 });
    const [lunes, jueves, siguiente] = [
      await avisosDeCiclo(s.db, '2027-01-04'),
      await avisosDeCiclo(s.db, '2027-01-07'),
      await avisosDeCiclo(s.db, '2027-01-11'),
    ];
    expect(lunes).toHaveLength(1);
    expect(lunes[0]).toMatchObject({ texto: 'Toca contar 3 repuestos del almacén', para: 'almacen.gestionar' });
    expect(jueves[0]!.clave).toBe(lunes[0]!.clave);
    expect(siguiente[0]!.clave).not.toBe(lunes[0]!.clave);
    const otra = await s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
    const ajeno = await s.persona({ rol: 'responsable', organizacion_id: otra });
    const visto = (await s.api('GET', '/api/almacen/recuentos/ciclo', { as: ajeno })).data;
    expect([visto.reglas, visto.almacenes]).toEqual([SIN_REGLAS, []]);
  });
});
