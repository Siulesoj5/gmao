import { describe, expect, it } from 'vitest';
import { acumuladas, lasDelOchenta, loQueCambia } from '../../../apps/web/src/lib/features/costes/maquinas.ts';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const mira = await s.persona({ rol: 'consulta' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const fresa = await s.maquina({ codigo: 'FRE-1' });
  const orden = async (activo: number, tipo: string, externo: number, hace: number, estado = 'cerrada') =>
    (await s.db
      .prepare(
        `INSERT INTO ordenes (activo_id, titulo, tipo, estado, coste_externo, fin) VALUES (?, 'x', ?, ?, ?, ?) RETURNING id`,
      )
      .bind(activo, tipo, estado, externo, `${dia(-hace)} 10:00:00`)
      .first<{ id: number }>())!.id;
  const ver = async (anios = 3, as = jefe) =>
    (await s.api('GET', '/api/costes/maquinas', { as, query: { anios } })).data.maquinas;
  const de = async (id: number, anios = 3) => (await ver(anios)).find((m) => m.id === id)!;
  return { s, jefe, mira, torno, fresa, orden, ver, de };
}

const numeros = {
  ...{ interes: 5, seguir_arreglo: 3000, seguir_venta: 1000, seguir_anual: 1200, seguir_anios: 4 },
  ...{ cambiar_precio: 12_000, cambiar_anual: 500, cambiar_anios: 10, cambiar_final: 2000 },
};

describe('lo que cuesta cada máquina', () => {
  it('suma por tipo lo del periodo, y lo divide entre horas, piezas y valor', async () => {
    const { s, torno, fresa, orden, de } = await taller();
    await orden(torno, 'correctiva', 1000, 10);
    await orden(torno, 'correctiva', 500, 700);
    await orden(torno, 'preventiva', 300, 20);
    await orden(torno, 'preventiva', 999, 20, 'en_curso');
    await orden(torno, 'correctiva', 7777, 1200);
    await s.db.batch([
      s.db.prepare('UPDATE activos SET valor_reposicion = 20000 WHERE id = ?').bind(torno),
      s.db
        .prepare('INSERT INTO usos (activo_id, fecha, horas) VALUES (?, ?, 90), (?, ?, 999)')
        .bind(...[torno, dia(-5), torno, dia(-1200)]),
      s.db
        .prepare('INSERT INTO produccion (activo_id, fecha, minutos_planificados, piezas) VALUES (?, ?, 480, 400)')
        .bind(torno, dia(-5)),
      s.db
        .prepare(
          `INSERT INTO cargos (organizacion_id, fecha, concepto, clase, partida, importe, activo_id)
           VALUES (1, ?1, 'x', 'gasto', 'externo', 200, ?2), (1, ?1, 'x', 'recuperacion', 'externo', 50, ?2)`,
        )
        .bind(dia(-3), torno),
    ]);
    const m = await de(torno);
    expect(m).toMatchObject({
      ...{ correctiva: 1500, preventiva: 300, mejora: 0, gastos: 200, total: 2000, recuperado: 50, averias: 2 },
      // 2000 € entre 90 h y entre 400 piezas.
      ...{ horas: 90, por_hora: 22.22, piezas: 400, por_pieza: 5 },
    });
    // 2000 / 3 años son 666,67 al año: el 3,33 % de 20 000.
    expect(m.al_anio).toBeCloseTo(666.67, -1);
    expect(m.pct_valor).toBeCloseTo(3.33, 1);
    expect((await de(torno, 1)).correctiva).toBe(1000);
    expect(await de(fresa)).toMatchObject({ total: 0, por_hora: null, por_pieza: null, pct_valor: null });
  });

  it('una orden repartida cuenta en cada máquina por su parte, y la inversión va aparte', async () => {
    const { s, torno, fresa, orden, de } = await taller();
    const o = await orden(torno, 'mejora', 1000, 10);
    await s.db
      .prepare("INSERT INTO orden_repartos (orden_id, motivo, creado) VALUES (?, 'x', '2027-01-01')")
      .bind(o)
      .run();
    await s.db
      .prepare('INSERT INTO orden_reparto_partes (orden_id, activo_id, pct) VALUES (?, ?, 75), (?, ?, 25)')
      .bind(o, torno, o, fresa)
      .run();
    expect([(await de(torno)).mejora, (await de(fresa)).mejora]).toEqual([750, 250]);
    await s.db
      .prepare(
        "INSERT INTO orden_inversiones (orden_id, estado, motivo, propuesta) VALUES (?, 'si', 'x', '2027-01-01')",
      )
      .bind(o)
      .run();
    expect(await de(torno)).toMatchObject({ mejora: 0, total: 0, inversion: 750 });
  });

  it('si es más nueva que el periodo, los años son los que lleva', async () => {
    const { s, torno, orden, de } = await taller();
    await orden(torno, 'correctiva', 1000, 10);
    await s.db.prepare('UPDATE activos SET fecha_puesta_servicio = ? WHERE id = ?').bind(dia(-365), torno).run();
    expect(await de(torno)).toMatchObject({ anios: 1 });
    expect((await de(torno)).al_anio).toBeCloseTo(1000.7, 0);
  });

  it('dice cuántas se llevan el 80 %', () => {
    const l = [10, 60, 30].map((total, id) => ({ id, total }) as Parameters<typeof acumuladas>[0][number]);
    const a = acumuladas(l);
    expect(a.map((m) => [m.total, Math.round(m.acumulado)])).toEqual([
      [60, 60],
      [30, 90],
      [10, 100],
    ]);
    expect([lasDelOchenta(a), lasDelOchenta([])]).toEqual([2, 0]);
  });
});

describe('arreglarla o cambiarla', () => {
  it('guarda los números, dice qué sale y lo decide una persona una sola vez', async () => {
    const { s, jefe, mira, torno } = await taller();
    const params = { id: torno };
    const crear = (x: object = {}, as = jefe) =>
      s.api('POST', '/api/costes/maquinas/{id}/comparaciones', { as, params, body: { ...numeros, ...x } });
    expect((await crear({}, mira)).status).toBe(403);
    expect((await crear({ cambiar_final: 13_000 })).status).toBe(400);
    const { id } = (await crear()).data;
    const ver = async (as = mira) =>
      (await s.api('GET', '/api/costes/maquinas/{id}/comparaciones', { as, params })).data;
    const [x] = await ver();
    expect(x!.resultado).toMatchObject({ seguir: 2328.05, cambiar: 1895.05, sale: 'cambiar' });
    expect(loQueCambia(x!.resultado)).toContain('sale lo mismo');
    const dudoso = {
      ...x!.resultado,
      dudas: [{ clave: 'interes' as const, menos: 'cambiar' as const, mas: 'parecido' as const }],
    };
    expect(loQueCambia(dudoso)).toBe('Ojo: con el interés un 20 % más, saldría parecido.');
    expect(loQueCambia({ ...dudoso, sale: 'parecido' })).toContain('tan justo');
    const decidir = (motivo: string, as = jefe) =>
      s.api('POST', '/api/costes/comparaciones/{id}/decidir', {
        ...{ as, params: { id }, body: { decision: 'seguir' as const, motivo } },
      });
    expect((await decidir('x', mira)).status).toBe(403);
    expect((await decidir(' ')).status).toBe(400);
    expect((await decidir('No hay dinero este año')).status).toBe(200);
    expect((await ver())[0]).toMatchObject({ decision: 'seguir', decision_motivo: 'No hay dinero este año' });
    expect((await decidir('Otra vez')).status).toBe(409);
    const quitar = (n: number, as = jefe) =>
      s.api('DELETE', '/api/costes/comparaciones/{id}', { as, params: { id: n } });
    expect((await quitar(id)).status).toBe(409);
    const otra = await s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
    const ajeno = await s.persona({ rol: 'responsable', organizacion_id: otra });
    const segunda = (await crear()).data.id;
    expect((await quitar(segunda, ajeno)).status).toBe(404);
    expect((await quitar(segunda)).status).toBe(200);
    expect((await s.api('GET', '/api/costes/maquinas', { as: ajeno })).data.maquinas).toEqual([]);
  });
});
