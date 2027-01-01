import { describe, expect, it } from 'vitest';
import { cerrarMeses } from '../../../apps/server/src/features/indicadores/infra/cierres.ts';
import { createTestServer } from '../support/server.ts';

/**
 * Noviembre de 2026, hecho a mano: 200 h de uso y tres averías con 1 h, 3 h y sin decir cuánto estuvo parada.
 *   MTTR = (1 + 3) / 2 = 2 h, y falta el dato de 1 de 3    MTBF = 200 / 3 = 66,7 h
 *   Disponibilidad = 200 / 204 = 98,04 %                   Averías por 1.000 h = 3 × 1.000 / 200 = 15
 *   Preventivas: dos que tocaban, una hecha a tiempo y otra tarde → 50 %
 */
async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const orden = (tipo: string, fin: string | null, parada: number | null, extra: [string, string] | null = null) =>
    s.db
      .prepare(
        `INSERT INTO ordenes (activo_id, tipo, estado, titulo, solicitante_id, creada, fin, horas_trabajo, horas_parada,
           plan_id, plan_limite) VALUES (?, ?, ?, 'Arreglo', ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        ...[torno, tipo, fin ? 'cerrada' : 'pendiente', jefe.id, extra?.[0] ?? '2026-11-02 08:00:00', fin],
        ...[fin ? 1 : null, parada, extra ? 1 : null, extra?.[1] ?? null],
      )
      .run();
  await orden('correctiva', '2026-11-10 10:00:00', 1);
  await orden('correctiva', '2026-11-12 10:00:00', 3);
  await orden('correctiva', '2026-11-14 10:00:00', null);
  await orden('correctiva', null, null);
  await orden('preventiva', '2026-11-15 10:00:00', null, ['2026-11-01 08:00:00', '2026-11-20']);
  await orden('preventiva', '2026-11-25 10:00:00', null, ['2026-11-01 08:00:00', '2026-11-20']);
  await s.db
    .prepare('INSERT INTO usos (activo_id, usuario_id, fecha, horas) VALUES (?, ?, ?, 200)')
    .bind(torno, jefe.id, '2026-11-05')
    .run();
  const query = { desde: '2026-11-01', hasta: '2026-11-30' };
  const ver = async (as = jefe, q: object = {}) => {
    const { data } = await s.api('GET', '/api/indicadores/catalogo', { as, query: { ...query, ...q } });
    return new Map(data.lista.map((x) => [x.codigo, x]));
  };
  const objetivo = (b: object, as = jefe) =>
    s.api('PUT', '/api/indicadores/objetivos', {
      ...{ as, body: { indicador: 'mttr', meta: 3, desde: '2026-11-15', motivo: 'Lo pide dirección', ...b } },
    });
  return { s, jefe, tec, torno, query, ver, objetivo };
}

describe('catálogo de indicadores', () => {
  it('calcula con lo que consta y dice lo que falta', async () => {
    const t = await taller();
    const m = await t.ver();
    const valor = (k: string) => m.get(k)?.valor;
    expect(m.get('mttr')).toMatchObject({ valor: 2, estado: 'parcial', nota: 'Falta el dato de 1 de 3' });
    expect([valor('mtbf'), valor('disponibilidad'), valor('tasa_fallos')]).toEqual([66.7, 98.04, 15]);
    expect([valor('parada_mediana'), valor('cumplimiento'), valor('pendientes')]).toEqual([2, 50, 1]);
    // Dos preventivas de 1 h y tres correctivas de 1 h: 2 / 5.
    expect(valor('preventivo')).toBe(40);
    expect(m.get('carga_pendiente')).toMatchObject({ valor: null, estado: 'no_evaluable' });
    expect(m.get('nc_a_tiempo')).toMatchObject({ valor: null, estado: 'no_evaluable' });
  });

  it('da lo mismo que el resumen', async () => {
    const t = await taller();
    const m = await t.ver();
    const { data } = await t.s.api('GET', '/api/indicadores/resumen', { as: t.jefe, query: t.query });
    for (const k of ['mtbf', 'mttr', 'disponibilidad'] as const) expect(data[k]).toBe(m.get(k)!.valor);
    expect(data.porcentaje_preventivo).toBe(m.get('preventivo')!.valor);
  });

  it('el técnico no ve los costes ni cambia los objetivos; de una máquina no salen los de almacén', async () => {
    const t = await taller();
    expect((await t.ver()).has('coste')).toBe(true);
    expect((await t.ver(t.tec)).has('coste')).toBe(false);
    expect((await t.objetivo({}, t.tec)).status).toBe(403);
    const una = await t.ver(t.jefe, { activo_id: t.torno });
    expect([una.has('mttr'), una.has('exactitud_almacen')]).toEqual([true, false]);
  });

  it('el detalle enseña las órdenes de las que sale', async () => {
    const t = await taller();
    const { data } = await t.s.api('GET', '/api/indicadores/{codigo}/detalle', {
      ...{ as: t.jefe, params: { codigo: 'mttr' }, query: t.query },
    });
    expect(data.map((x) => x.dato)).toEqual(['3 h', '1 h', 'Sin horas de parada']);
    for (const codigo of ['pendientes', 'plazo_averias', 'cumplimiento']) {
      const r = await t.s.api('GET', '/api/indicadores/{codigo}/detalle', {
        ...{ as: t.jefe, params: { codigo }, query: t.query },
      });
      expect([codigo, r.status]).toEqual([codigo, 200]);
    }
  });

  it('un objetivo vale desde su día y no cambia lo de antes', async () => {
    const t = await taller();
    expect((await t.objetivo({ limite: 2 })).status).toBe(400);
    expect((await t.objetivo({ indicador: 'coste' })).status).toBe(400);
    expect((await t.objetivo({ meta: 1, limite: 1.5 })).status).toBe(200);
    expect((await t.ver()).get('mttr')).toMatchObject({ cumple: 'mal', objetivo: { meta: 1 } });
    // Antes del día 15 seguía valiendo el que traía el programa: 4 h.
    expect((await t.ver(t.jefe, { hasta: '2026-11-13' })).get('mttr')).toMatchObject({
      ...{ cumple: 'bien', objetivo: { meta: 4 } },
    });
    await t.objetivo({ meta: null, desde: '2026-11-20' });
    expect((await t.ver()).get('mttr')).toMatchObject({ cumple: null, objetivo: null });
  });

  it('puede ser estar entre dos valores, y así se guarda al cerrar el mes', async () => {
    const t = await taller();
    expect((await t.objetivo({ meta: 3, hasta: 3 })).status).toBe(400);
    expect((await t.objetivo({ meta: 1, hasta: 2 })).status).toBe(200);
    expect((await t.ver()).get('mttr')).toMatchObject({ cumple: 'bien', objetivo: { meta: 1, hasta: 2 } });
    // Vale 2, medio por debajo de lo mínimo.
    await t.objetivo({ meta: 2.5, hasta: 4, limite: 0.5 });
    expect((await t.ver()).get('mttr')).toMatchObject({ cumple: 'aviso' });
    await t.objetivo({ meta: 2.5, hasta: 4, limite: 0.4 });
    await cerrarMeses(t.s.db, '2026-12-05');
    await t.objetivo({ meta: 9 });
    const { data } = await t.s.api('GET', '/api/indicadores/cierres', { as: t.jefe, query: { mes: '2026-11' } });
    expect(data.lista.find((x) => x.indicador === 'mttr')).toMatchObject({ meta: 2.5, meta_hasta: 4, cumple: 'mal' });
  });
});

describe('meses cerrados', () => {
  it('se cierra solo el día 5, una vez, y no cambia aunque se corrija una orden', async () => {
    const t = await taller();
    expect(await cerrarMeses(t.s.db, '2026-12-04')).toBe(0);
    expect(await cerrarMeses(t.s.db, '2026-12-05')).toBe(1);
    expect(await cerrarMeses(t.s.db, '2026-12-05')).toBe(0);
    await t.s.db.prepare('UPDATE ordenes SET horas_parada = 8 WHERE horas_parada IS NULL AND id = 3').run();
    const ver = async (query: object = {}) =>
      (await t.s.api('GET', '/api/indicadores/cierres', { as: t.jefe, query })).data;
    const mttr = async (query: object = {}) => (await ver(query)).lista.find((x) => x.indicador === 'mttr');
    // Hoy sale (1 + 3 + 8) / 3 = 4 h.
    expect(await mttr()).toMatchObject({ valor: 2, hoy: 4, estado: 'parcial', meta: 4, cumple: 'bien' });
    const otra = (motivo: string, mes = '2026-11', as = t.jefe) =>
      t.s.api('POST', '/api/indicadores/cierres', { as, body: { mes, motivo } });
    expect((await otra('')).status).toBe(400);
    expect((await otra('Error', '2999-01')).status).toBe(400);
    expect((await otra('Error', '2026-11', t.tec)).status).toBe(403);
    expect((await otra('Faltaban las horas de una avería')).data).toEqual({ revision: 2 });
    expect(await mttr()).toMatchObject({ valor: 4, hoy: 4 });
    expect(await mttr({ mes: '2026-11', revision: 1 })).toMatchObject({ valor: 2 });
    expect((await ver()).meses.map((m) => [m.mes, m.revision])).toEqual([
      ['2026-11', 2],
      ['2026-11', 1],
    ]);
  });

  it('avisa una vez de los que quedan lejos de su objetivo', async () => {
    const t = await taller();
    await cerrarMeses(t.s.db, '2026-12-05');
    const { data } = await t.s.api('GET', '/api/notificaciones', { as: t.jefe });
    const avisos = data.lista.filter((n) => n.enlace.startsWith('/indicadores/cierres'));
    expect(avisos.map((n) => n.texto)).toEqual([
      'Indicadores de 11/2026 lejos de su objetivo: preventivo sobre el total',
    ]);
  });
});

describe('objetivos por máquina y por sitio', () => {
  it('manda el más cercano, y al quitarlo vuelve el de más arriba', async () => {
    const t = await taller();
    const sitio = async (nombre: string, padre: number | null) =>
      Number(
        (
          await t.s.db
            .prepare('INSERT INTO ubicaciones (nombre, padre_id, organizacion_id) VALUES (?, ?, 1)')
            .bind(nombre, padre)
            .run()
        ).meta.last_row_id,
      );
    const nave = await sitio('Nave', null);
    const linea = await sitio('Línea', nave);
    const otra = await sitio('Otra nave', null);
    await t.s.db.prepare('UPDATE activos SET ubicacion_id = ? WHERE id = ?').bind(linea, t.torno).run();
    const mttr = async (q: object) => (await t.ver(t.jefe, q)).get('mttr');
    const maquina = { activo_id: t.torno };
    expect((await mttr(maquina))!.objetivo).toMatchObject({ meta: 4, de: 'toda la organización' });
    expect((await t.objetivo({ meta: 1, ubicacion_id: nave })).status).toBe(200);
    expect((await mttr(maquina))!.objetivo).toMatchObject({ meta: 1, de: 'Nave' });
    expect(await mttr({ ubicacion_id: nave })).toMatchObject({ valor: 2, cumple: 'mal', objetivo: { de: null } });
    expect(await mttr({ ubicacion_id: otra })).toMatchObject({ valor: null, objetivo: { meta: 4 } });
    await t.objetivo({ meta: 2.5, ...maquina });
    expect(await mttr(maquina)).toMatchObject({ cumple: 'bien', objetivo: { meta: 2.5, de: null } });
    await t.objetivo({ meta: null, ...maquina });
    expect((await mttr(maquina))!.objetivo).toMatchObject({ meta: 1, de: 'Nave' });
    // El general no ha cambiado, y uno de recuento de toda la planta no vale para una máquina.
    expect((await mttr({}))!.objetivo).toMatchObject({ meta: 4, de: null });
    await t.objetivo({ indicador: 'pendientes', meta: 5 });
    expect((await t.ver(t.jefe, maquina)).get('pendientes')!.objetivo).toBeNull();
    expect((await t.objetivo({ ...maquina, ubicacion_id: nave })).status).toBe(400);
    expect((await t.objetivo({ indicador: 'exactitud_almacen', ...maquina })).status).toBe(400);
    expect((await t.objetivo({ activo_id: 9999 })).status).toBe(404);
    const { data } = await t.s.api('GET', '/api/indicadores/{codigo}/detalle', {
      ...{ as: t.jefe, params: { codigo: 'mttr' }, query: { ...t.query, ubicacion_id: otra } },
    });
    expect(data).toEqual([]);
  });

  it('la alerta espera los meses que hagan falta, avisa una vez y se cierra al volver al objetivo', async () => {
    const t = await taller();
    await t.objetivo({ indicador: 'preventivo', meta: 65, limite: 50, meses: 2, desde: '2026-01-01' });
    const trabajo = (mes: string, preventivo: number, correctivo: number) =>
      t.s.db.batch(
        [
          ['preventiva', preventivo],
          ['correctiva', correctivo],
        ].map(([tipo, h]) =>
          t.s.db
            .prepare(
              `INSERT INTO ordenes (activo_id, tipo, estado, titulo, creada, fin, horas_trabajo)
               VALUES (?, ?, 'cerrada', 'Trabajo', ?, ?, ?)`,
            )
            .bind(t.torno, tipo!, `${mes}-10 08:00:00`, `${mes}-10 10:00:00`, h!),
        ),
      );
    // Noviembre, 40 %. Diciembre, 30 %. Enero, 55 %: cerca. Febrero, 80 %.
    await trabajo('2026-12', 3, 7);
    await trabajo('2027-01', 5.5, 4.5);
    await trabajo('2027-02', 8, 2);
    const alerta = async () => (await t.ver()).get('preventivo')!.alerta;
    const avisos = async () =>
      (await t.s.api('GET', '/api/notificaciones', { as: t.jefe })).data.lista.filter((n) =>
        n.enlace.startsWith('/indicadores/cierres'),
      ).length;
    await cerrarMeses(t.s.db, '2026-12-05');
    expect([await alerta(), await avisos()]).toEqual([null, 0]);
    await cerrarMeses(t.s.db, '2027-01-05');
    expect(await alerta()).toMatchObject({ desde_mes: '2026-11', meses: 2, reconocida: null });
    expect(await avisos()).toBe(1);
    const mirar = (id: number, as = t.jefe) =>
      t.s.api('PUT', '/api/indicadores/alertas/{id}', { as, params: { id }, body: { nota: 'Repasar los planes' } });
    const { id } = (await alerta())!;
    expect((await mirar(id, t.tec)).status).toBe(403);
    expect((await mirar(id)).status).toBe(200);
    await cerrarMeses(t.s.db, '2027-02-05');
    expect(await alerta()).toMatchObject({ nota: 'Repasar los planes', meses: 2 });
    await cerrarMeses(t.s.db, '2027-03-05');
    expect([await alerta(), await avisos()]).toEqual([null, 1]);
    expect((await mirar(id)).status).toBe(404);
  });
});
