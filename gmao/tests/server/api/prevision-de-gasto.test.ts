import { describe, expect, it } from 'vitest';
import { media } from '../../../apps/server/src/features/costes/domain/prevision.ts';
import { createTestServer } from '../support/server.ts';

const ESTE = new Date().getUTCFullYear();

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const mira = await s.persona({ rol: 'consulta' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const orden = async (tipo: string, externo: number, anio: number, estado = 'cerrada') =>
    (await s.db
      .prepare(
        `INSERT INTO ordenes (activo_id, titulo, tipo, estado, coste_externo, fin) VALUES (?, 'x', ?, ?, ?, ?) RETURNING id`,
      )
      .bind(torno, tipo, estado, externo, `${anio}-06-10 10:00:00`)
      .first<{ id: number }>())!.id;
  const ver = async (as = jefe) => (await s.api('GET', '/api/costes/prevision', { as })).data;
  const importe = (d: Awaited<ReturnType<typeof ver>>, concepto: string, i = 0) => {
    const l = d.anios[i]!.lineas.find((x) => x.concepto === concepto)!;
    return l.mano_obra + l.materiales + l.externo;
  };
  return { s, jefe, mira, torno, orden, ver, importe };
}

const caso = { nombre: 'Peor', mano_obra: 3, materiales: 4, externo: 5, averias: 20, imprevistos: 5 };

describe('lo que costará el mantenimiento', () => {
  it('hace la media partida a partida', () => {
    const p = (n: number) => ({ mano_obra: n, materiales: 2 * n, externo: 0 });
    expect(media([p(100), p(200)])).toEqual({ mano_obra: 150, materiales: 300, externo: 0 });
    expect(media([])).toEqual({ mano_obra: 0, materiales: 0, externo: 0 });
  });

  it('las averías son la media de los años con gasto, sin este año ni las inversiones', async () => {
    const { s, orden, ver, importe } = await taller();
    await orden('correctiva', 1000, ESTE - 1);
    await orden('correctiva', 400, ESTE - 2);
    await orden('correctiva', 9999, ESTE);
    await orden('correctiva', 9999, ESTE - 4);
    await orden('mejora', 600, ESTE - 1);
    const grande = await orden('mejora', 5000, ESTE - 1);
    await s.db
      .prepare(
        `INSERT INTO orden_inversiones (orden_id, motivo, estado, propuesta) VALUES (?, 'x', 'si', datetime('now'))`,
      )
      .bind(grande)
      .run();
    const d = await ver();
    expect(d.anios.map((a) => a.anio)).toEqual([ESTE + 1, ESTE + 2, ESTE + 3]);
    expect(d.mirados).toEqual([ESTE - 2, ESTE - 1]);
    // (1000 + 400) / 2 y (600 + 0) / 2.
    expect([importe(d, 'averias'), importe(d, 'mejoras'), importe(d, 'averias', 2)]).toEqual([700, 300, 700]);
  });

  it('el preventivo sale de las veces que toca cada plan, también si toca todos los días', async () => {
    const { s, torno, ver, importe } = await taller();
    const proveedor = (await s.db
      .prepare(`INSERT INTO proveedores (codigo, nombre) VALUES ('FS', 'Frío Sur') RETURNING id`)
      .first<{ id: number }>())!.id;
    const plan = (titulo: string, tipo: string, valor: number, precio: number | null) =>
      s.db
        .prepare(
          `INSERT INTO planes (activo_id, titulo, frecuencia_tipo, frecuencia_valor, proveedor_id, coste_servicio, ultima_fecha)
           VALUES (?, ?, ?, ?, ?, ?, date('now'))`,
        )
        .bind(torno, titulo, tipo, valor, proveedor, precio)
        .run();
    await plan('Diario', 'dias', 1, 2);
    await plan('Sin precio', 'dias', 30, null);
    const d = await ver();
    const dias = (a: number) => (new Date(a, 1, 29).getMonth() === 1 ? 366 : 365);
    expect([0, 1, 2].map((i) => importe(d, 'preventivo', i))).toEqual([1, 2, 3].map((k) => 2 * dias(ESTE + k)));
    expect(d.sin_precio.map((p) => p.titulo)).toEqual(['Sin precio']);
  });

  it('las cuotas de cada año son las de sus contratos', async () => {
    const { s, torno, ver, importe } = await taller();
    await s.db.prepare(`INSERT INTO proveedores (codigo, nombre) VALUES ('FS', 'Frío Sur')`).run();
    const id = (await s.db
      .prepare(
        `INSERT INTO coberturas (organizacion_id, clase, titulo, proveedor_id, estado, desde, hasta, cuota, cuota_cada)
         SELECT 1, 'contrato', 'Compresores', MIN(id), 'vigente', ?, ?, 100, 'mes' FROM proveedores RETURNING id`,
      )
      .bind(`${ESTE}-01-01`, `${ESTE + 1}-06-30`)
      .first<{ id: number }>())!.id;
    await s.db.prepare('INSERT INTO cobertura_activos (cobertura_id, activo_id) VALUES (?, ?)').bind(id, torno).run();
    const d = await ver();
    // De enero a junio del año que viene, y nada después.
    expect([0, 1].map((i) => importe(d, 'contratos', i))).toEqual([600, 0]);
  });

  it('lo guardado no cambia aunque después cambien los gastos', async () => {
    const { s, jefe, orden, ver } = await taller();
    await orden('correctiva', 1000, ESTE - 1);
    await s.api('POST', '/api/costes/prevision', { as: jefe, body: { notas: 'IPC', escenarios: [caso] } });
    await orden('correctiva', 1000, ESTE - 1);
    const d = await ver();
    expect(d.guardadas).toHaveLength(1);
    expect(d.guardadas[0]).toMatchObject({ notas: 'IPC', escenarios: [caso] });
    expect(d.guardadas[0]!.anios).toHaveLength(3);
    expect(d.guardadas[0]!.anios[0]!.lineas.find((l) => l.concepto === 'averias')!.externo).toBe(1000);
    expect(d.anios[0]!.lineas.find((l) => l.concepto === 'averias')!.externo).toBe(2000);
    const { status } = await s.api('DELETE', '/api/costes/prevision/{id}', {
      as: jefe,
      params: { id: d.guardadas[0]!.id },
    });
    expect(status).toBe(200);
    expect((await ver()).guardadas).toEqual([]);
  });

  it('quien solo mira no guarda, y otra empresa no ve ni quita las de esta', async () => {
    const { s, jefe, mira, ver } = await taller();
    const body = { escenarios: [caso] };
    expect((await s.api('POST', '/api/costes/prevision', { as: mira, body })).status).toBe(403);
    expect((await s.api('POST', '/api/costes/prevision', { as: jefe, body: { escenarios: [] } })).status).toBe(400);
    const { data } = await s.api('POST', '/api/costes/prevision', { as: jefe, body });
    const otra = await s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
    const ajeno = await s.persona({ rol: 'responsable', organizacion_id: otra });
    expect((await ver(ajeno)).guardadas).toEqual([]);
    const params = { id: (data as { id: number }).id };
    expect((await s.api('DELETE', '/api/costes/prevision/{id}', { as: ajeno, params })).status).toBe(404);
  });
});
