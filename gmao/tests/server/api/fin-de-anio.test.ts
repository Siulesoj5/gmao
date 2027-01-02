import { describe, expect, it } from 'vitest';
import { faltaDeLoHabitual, parteDelAnio } from '../../../apps/server/src/features/costes/domain/fin-de-anio.ts';
import { cuentaDelAnio } from '../../../apps/server/src/features/costes/infra/fin-de-anio.ts';
import { createTestServer } from '../support/server.ts';

describe('con cuánto se acabará el año', () => {
  it('mezcla lo de este año con la media según lo que ha pasado', () => {
    expect(parteDelAnio('2027-01-01')).toBeCloseTo(1 / 365, 9);
    expect(parteDelAnio('2028-12-31')).toBe(1);
    const x = { gastado: 600, media: 1000, parte: 0.5, encargado: 0 };
    // 600 + 0,5 · 1000 = 1100 al año; la mitad que falta, 550.
    expect(faltaDeLoHabitual(x)).toBe(550);
    expect(faltaDeLoHabitual({ ...x, encargado: 150 })).toBe(400);
    expect(faltaDeLoHabitual({ ...x, encargado: 900 })).toBe(0);
    // El primer día no se ha gastado nada: manda la media.
    expect(faltaDeLoHabitual({ ...x, gastado: 0, parte: 0 })).toBe(1000);
    expect(faltaDeLoHabitual({ ...x, parte: 1 })).toBe(0);
    // Sin otros años, al ritmo de este: 600 / 0,5 = 1200, y quedan 600. Antes de un mes, nada.
    expect(faltaDeLoHabitual({ ...x, media: null })).toBe(600);
    expect(faltaDeLoHabitual({ ...x, media: null, parte: 0.05 })).toBeNull();
  });

  async function taller() {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const torno = await s.maquina({ codigo: 'TOR-1' });
    const orden = (
      tipo: string,
      estado: string,
      mas: { externo?: number; fin?: string; encargo?: number; plan?: number },
    ) =>
      s.db
        .prepare(
          `INSERT INTO ordenes (activo_id, titulo, tipo, estado, coste_externo, fin, ejecucion, presupuesto_externo, gasto_aprobado, plan_id)
           VALUES (?, 'x', ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          ...[torno, tipo, estado, mas.externo ?? null, mas.fin ?? null, mas.encargo ? 'externa' : 'interna'],
          ...[mas.encargo ?? null, mas.encargo ? '2027-07-01 10:00:00' : null, mas.plan ?? null],
        )
        .run();
    // Con el día puesto: el 2 de julio de 2027 es el 183 de 365.
    const u = { org: { id: 1 }, activos: null } as unknown as Parameters<typeof cuentaDelAnio>[1];
    const ver = (hoy = '2027-07-02') => cuentaDelAnio(s.db as never, u, hoy);
    return { s, jefe, torno, orden, ver };
  }

  it('suma lo gastado, lo decidido y lo que falta, sin contar nada dos veces', async () => {
    const { s, torno, orden, ver } = await taller();
    await orden('correctiva', 'cerrada', { externo: 1000, fin: '2026-06-10 10:00:00' });
    await orden('correctiva', 'cerrada', { externo: 600, fin: '2027-03-10 10:00:00' });
    await orden('correctiva', 'en_curso', { encargo: 100 });
    const proveedor = (await s.db
      .prepare(`INSERT INTO proveedores (codigo, nombre) VALUES ('FS', 'Frío Sur') RETURNING id`)
      .first<{ id: number }>())!.id;
    const plan = async (ultima: string | null, precio: number | null) =>
      (await s.db
        .prepare(
          `INSERT INTO planes (activo_id, titulo, frecuencia_tipo, frecuencia_valor, proveedor_id, coste_servicio, ultima_fecha)
           VALUES (?, 'Revisión', 'meses', 3, ?, ?, ?) RETURNING id`,
        )
        .bind(torno, proveedor, precio, ultima)
        .first<{ id: number }>())!.id;
    // Toca el 1 de agosto y el 1 de noviembre: 2 · 50.
    const p = await plan('2027-05-01', 50);
    const antes = await ver();
    expect(antes).toMatchObject({ anio: 2027, gastado: 600, encargos: 100, preventivo: 100, mirados: [2026] });
    // Al año, 600 + 182/365 · 1000 = 1098,63; faltan 1098,63 · 182/365 = 547,81, menos los 100 encargados.
    expect(antes.averias).toBeCloseTo(447.81, 2);
    expect(antes.total).toBeCloseTo(600 + 100 + 100 + 447.81, 2);
    expect(antes.presupuesto).toBeNull();
    // Una ya encargada a un proveedor por 80: pasa a encargos y solo queda la de noviembre.
    await orden('preventiva', 'pendiente', { encargo: 80, plan: p });
    expect(await ver()).toMatchObject({ encargos: 180, preventivo: 50, averias: antes.averias });
    await plan('2027-05-01', null);
    expect((await ver()).sin_precio).toHaveLength(1);
  });

  it('en enero y sin otros años no se inventa un total', async () => {
    const { ver, orden } = await taller();
    await orden('correctiva', 'cerrada', { externo: 900, fin: '2027-01-05 10:00:00' });
    expect(await ver('2027-01-10')).toMatchObject({ gastado: 900, averias: null, total: null, mirados: [] });
  });

  it('responde por la API, sin permiso no', async () => {
    const { s, jefe } = await taller();
    expect((await s.api('GET', '/api/costes/fin-de-anio', { as: jefe })).status).toBe(200);
    const tecnico = await s.persona({ rol: 'tecnico' });
    expect((await s.api('GET', '/api/costes/fin-de-anio', { as: tecnico })).status).toBe(403);
  });
});
