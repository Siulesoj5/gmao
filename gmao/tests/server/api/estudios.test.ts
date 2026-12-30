import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const crear = (b: object = {}, as = jefe) =>
    s.api('POST', '/api/estudios', {
      ...{ as },
      body: {
        nombre: 'Eje',
        caracteristica: 'Diámetro',
        grafico: 'x_mr',
        activo_id: torno,
        min: 5,
        max: 20,
        ...b,
      } as never,
    });
  const nuevo = async (b: object = {}) => (await crear(b)).data.id;
  const poner = (id: number, filas: number[][], fecha = '2026-12-01') =>
    s.api('POST', '/api/estudios/{id}/puntos', { as: jefe, params: { id }, body: { filas, fecha } });
  const ver = async (id: number, con_apartados?: number) =>
    (await s.api('GET', '/api/estudios/{id}', { as: jefe, params: { id }, query: { con_apartados } })).data;
  const apartar = (id: number, numero: number, b: object) =>
    s.api('PUT', '/api/estudios/{id}/puntos/{numero}', { as: jefe, params: { id, numero }, body: b as never });
  const fijar = (id: number, motivo = 'Proceso ajustado') =>
    s.api('POST', '/api/estudios/{id}/limites', { as: jefe, params: { id }, body: { motivo } });
  return { s, jefe, tec, torno, crear, nuevo, poner, ver, apartar, fijar };
}

describe('estudios de proceso', () => {
  it('con medidas pegadas salen los límites y la capacidad', async () => {
    const t = await taller();
    const id = await t.nuevo();
    expect((await t.ver(id)).principal).toBeUndefined();
    expect((await t.poner(id, [[10], [12], [11], [13], [12]])).data).toEqual({ nuevos: 5 });
    const x = await t.ver(id);
    // Media 11,6 y saltos de 1,5 de media: 11,6 + 2,66·1,5 = 15,59.
    expect(x.principal!.centro).toBeCloseTo(11.6, 10);
    expect(x.principal!.puntos[0]!.lsc).toBeCloseTo(15.59, 2);
    expect(x.capacidad!.avisos).toContain('pocos');
    expect(x.datos[4]).toMatchObject({ numero: 5, fecha: '2026-12-01', valores: [12] });
    expect((await t.poner(id, [[1, 2]])).status).toBe(400);
    expect((await t.poner(id, [])).status).toBe(400);
  });

  it('los límites fijados no se mueven con lo que llega, y así se ve si cambia', async () => {
    const t = await taller();
    const id = await t.nuevo();
    expect((await t.fijar(id)).status).toBe(409);
    await t.poner(id, [[10], [12], [11], [13], [12]]);
    expect((await t.fijar(id, '')).status).toBe(400);
    expect((await t.fijar(id)).status).toBe(200);
    await t.poner(id, [[16], [17]]);
    const x = await t.ver(id);
    expect(x.principal!.centro).toBeCloseTo(11.6, 10);
    expect(x.principal!.puntos[5]!.senales).toEqual(['fuera']);
    expect(x.limites).toMatchObject([{ numero: 1, hasta: 5, puntos: 5, motivo: 'Proceso ajustado' }]);
    await t.fijar(id, 'Herramienta nueva');
    expect((await t.ver(id)).limites.map((l) => l.numero)).toEqual([2, 1]);
  });

  it('un punto se aparta con su causa, se sigue viendo y se compara con y sin él', async () => {
    const t = await taller();
    const id = await t.nuevo();
    await t.poner(id, [[10], [12], [99], [11], [13], [12]]);
    expect((await t.apartar(id, 3, { apartado: true })).status).toBe(400);
    expect((await t.apartar(id, 9, { apartado: true, motivo: 'x' })).status).toBe(404);
    await t.apartar(id, 3, { apartado: true, motivo: 'Viruta en el palpador', nota: 'Se limpió' });
    const x = await t.ver(id);
    expect(x.principal!.centro).toBeCloseTo(11.6, 10);
    expect(x.datos[2]).toMatchObject({ apartado: true, motivo: 'Viruta en el palpador', nota: 'Se limpió' });
    expect((await t.ver(id, 1)).principal!.centro).toBeCloseTo(157 / 6, 10);
    await t.apartar(id, 3, { apartado: false });
    expect((await t.ver(id)).datos[2]).toMatchObject({ apartado: false, motivo: '', nota: 'Se limpió' });
  });

  it('trae lo medido en los controles, una sola vez', async () => {
    const t = await taller();
    const plan = async (b: object) => {
      const id = (await t.s.api('POST', '/api/controles/planes', { as: t.jefe, body: b as never })).data.id;
      const params = { id };
      await t.s.api('POST', '/api/controles/planes/{id}/estado', { as: t.jefe, params, body: { accion: 'aprobar' } });
      return id;
    };
    const plan_id = await plan({
      ...{ nombre: 'Eje', para: 'trabajo', activo_id: t.torno },
      caracteristicas: [
        { nombre: 'Golpes', tipo: 'si_no' },
        { nombre: 'Diámetro', tipo: 'numero', unidad: 'mm', min: 9, max: 12 },
      ],
    });
    const control = async (valores: number[], terminar = true) => {
      const orden = { activo_id: t.torno, titulo: 'Tornear', tipo: 'mejora', asignado_id: t.tec.id };
      const orden_id = (await t.s.api('POST', '/api/ordenes', { as: t.jefe, body: orden as never })).data.id;
      const id = (
        await t.s.api('POST', '/api/controles', { as: t.jefe, body: { plan_id, orden_id, cantidad: valores.length } })
      ).data.id;
      const medidas = valores.flatMap((valor, i) => [
        { pieza: i + 1, clave: 'c1', valor: 1 },
        { pieza: i + 1, clave: 'c2', valor },
      ]);
      const as = t.jefe;
      await t.s.api('POST', '/api/controles/{id}/medidas', { as, params: { id }, body: { medidas } });
      // Una corregida: solo cuenta la buena.
      await t.s.api('POST', '/api/controles/{id}/medidas', {
        ...{ as, params: { id } },
        body: { motivo: 'Mal leída', medidas: [{ pieza: 1, clave: 'c2', valor: valores[0]! + 0.5 }] },
      });
      if (terminar)
        expect((await t.s.api('POST', '/api/controles/{id}/terminar', { as, params: { id } })).status).toBe(200);
      return id;
    };
    const primero = await control([10, 11, 13]);
    await control([10]);
    await control([11, 11, 11], false);
    const traer = async (id: number) =>
      (await t.s.api('POST', '/api/estudios/{id}/traer', { as: t.jefe, params: { id } })).data;

    const xr = await t.nuevo({ plan_id, grafico: 'x_r', tamano: 2 });
    expect(await traer(xr)).toEqual({ nuevos: 1, saltados: 1 });
    const x = await t.ver(xr);
    expect(x).toMatchObject({ unidad: 'mm', activo: 'TOR-01', plan: 'Eje' });
    expect(x.datos).toMatchObject([{ control_id: primero, valores: [10.5, 11] }]);
    expect((await traer(xr)).nuevos).toBe(0);

    const p = await t.nuevo({ plan_id, grafico: 'p' });
    expect(await traer(p)).toEqual({ nuevos: 2, saltados: 0 });
    expect((await t.ver(p)).datos.map((d) => [d.valores[0], d.tamano])).toEqual([
      [1, 3],
      [0, 1],
    ]);
    expect((await t.crear({ plan_id, caracteristica: 'Otra' })).status).toBe(400);
    expect((await t.crear({ plan_id, caracteristica: 'Golpes' })).status).toBe(400);
    expect((await t.crear({ plan_id, grafico: 'u' })).status).toBe(400);
  });

  it('los que cuentan piden números con sentido', async () => {
    const t = await taller();
    const p = await t.nuevo({ grafico: 'p' });
    expect((await t.poner(p, [[2, 50]])).status).toBe(200);
    for (const mala of [[2], [60, 50], [1.5, 50], [-1, 50], [1, 0]])
      expect((await t.poner(p, [mala])).status).toBe(400);
    const np = await t.nuevo({ grafico: 'np', tamano: 20 });
    expect((await t.poner(np, [[21]])).status).toBe(400);
    expect((await t.crear({ grafico: 'np' })).status).toBe(400);
    expect((await t.crear({ grafico: 'x_r', tamano: 11 })).status).toBe(400);
  });

  it('se concluye y se archiva, y entonces no se toca', async () => {
    const t = await taller();
    const id = await t.nuevo();
    const params = { id };
    await t.s.api('POST', '/api/estudios/{id}/conclusion', { as: t.jefe, params, body: { texto: 'Cabe de sobra' } });
    expect(await t.ver(id)).toMatchObject({ conclusion: 'Cabe de sobra' });
    await t.s.api('POST', '/api/estudios/{id}/estado', { as: t.jefe, params, body: { archivado: true } });
    expect((await t.poner(id, [[1]])).status).toBe(409);
    await t.s.api('POST', '/api/estudios/{id}/estado', { as: t.jefe, params, body: { archivado: false } });
    const cambio = { nombre: 'Eje 40', min: null, max: 15, objetivo: 1.33, reglas: ['fuera' as const] };
    expect((await t.s.api('PUT', '/api/estudios/{id}', { as: t.jefe, params, body: cambio })).status).toBe(200);
    expect(await t.ver(id)).toMatchObject(cambio);
  });

  it('un técnico no los cambia, y quien solo ve otra máquina no los ve', async () => {
    const t = await taller();
    expect((await t.crear({}, t.tec)).status).toBe(403);
    const id = await t.nuevo();
    const otra = await t.s.maquina({ codigo: 'FRE-01' });
    const otro = await t.s.persona({ rol: 'responsable' });
    await t.s.db.prepare('INSERT INTO usuario_activos (usuario_id, activo_id) VALUES (?, ?)').bind(otro.id, otra).run();
    expect((await t.s.api('GET', '/api/estudios/{id}', { as: otro, params: { id } })).status).toBe(404);
    expect((await t.s.api('GET', '/api/estudios', { as: otro })).data).toEqual([]);
    expect((await t.crear({}, otro)).status).toBe(400);
    expect((await t.crear({ activo_id: null }, otro)).status).toBe(400);
    expect((await t.crear({ activo_id: otra }, otro)).status).toBe(201);
  });
});
