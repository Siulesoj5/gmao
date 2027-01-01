import { describe, expect, it } from 'vitest';
import { generarPreventivas } from '../../../apps/server/src/features/preventivo/infra/generar.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const furgo = await s.maquina({ codigo: 'FUR-01' });
  const params = { id: furgo };
  const crear = (b: object = {}, as = jefe) =>
    s.api('POST', '/api/activos/{id}/contadores', {
      ...{ as, params, body: { nombre: 'Kilómetros', unidad: 'km', marca: 50_000, ...b } },
    });
  const contador = (await crear()).data.id;
  const apuntar = (marca: number, b: object = {}, as = tec) =>
    s.api('POST', '/api/activos/{id}/contadores/{contador}/lecturas', {
      ...{ as, params: { ...params, contador }, body: { marca, ...b } },
    });
  const ver = async () => (await s.api('GET', '/api/activos/{id}/contadores', { as: tec, params })).data;
  const plan = (
    await s.api('POST', '/api/planes', {
      as: jefe,
      body: { activo_id: furgo, titulo: 'Cambiar el aceite', frecuencia_tipo: 'meses', frecuencia_valor: 12 } as never,
    })
  ).data.id;
  const poner = (b: object, as = jefe) =>
    s.api('PUT', '/api/planes/{id}/contador', { as, params: { id: plan }, body: { contador_id: contador, ...b } });
  const verPlan = async () => (await s.api('GET', '/api/planes/{id}', { as: jefe, params: { id: plan } })).data;
  return { s, jefe, tec, furgo, params, crear, contador, apuntar, ver, plan, poner, verPlan };
}

describe('contadores de la máquina', () => {
  it('no van hacia atrás, y si cambian lo que llevaba sigue', async () => {
    const t = await taller();
    expect((await t.crear({ nombre: 'kilómetros' })).status).toBe(409);
    expect((await t.crear({ nombre: 'Ciclos' }, t.tec)).status).toBe(403);
    expect((await t.apuntar(49_000)).status).toBe(400);
    expect((await t.apuntar(50_400)).data).toEqual({ valor: 50_400 });
    expect((await t.apuntar(50_500, { fecha: sumarDias(HOY, -3) })).status).toBe(400);
    const nuevo = { cambio: true, motivo: 'Cuadro nuevo' };
    expect((await t.apuntar(10, nuevo)).status).toBe(403);
    expect((await t.apuntar(10, nuevo, t.jefe)).data).toEqual({ valor: 50_400 });
    // 90 km más con el nuevo: 50.400 + (100 − 10).
    expect((await t.apuntar(100)).data).toEqual({ valor: 50_490 });
    expect((await t.ver())[0]).toMatchObject({ valor: 50_490, marca: 100 });
  });

  it('la última lectura se corrige y queda lo que ponía', async () => {
    const t = await taller();
    await t.apuntar(504_000);
    const lectura = (await t.ver())[0]!.lecturas[0]!.id;
    const corregir = (marca: number) =>
      t.s.api('PUT', '/api/activos/{id}/contadores/{contador}/lecturas/{lectura}', {
        ...{ as: t.jefe, params: { ...t.params, contador: t.contador, lectura } },
        body: { marca, motivo: 'Un cero de más' },
      });
    expect((await corregir(49_999)).status).toBe(400);
    expect((await corregir(50_400)).data).toEqual({ valor: 50_400 });
    const x = await t.s.db.prepare('SELECT antes, motivo FROM correcciones').first();
    expect(x).toMatchObject({ motivo: 'Un cero de más' });
    expect(x!.antes).toContain('504000 km');
  });

  it('un plan toca al llegar a los kilómetros aunque falte para su fecha, y al hacerlo vuelve a contar', async () => {
    const t = await taller();
    expect((await t.poner({ cada: 10_000, ultimo: 60_000 })).status).toBe(400);
    expect((await t.poner({ cada: 10_000, ultimo: 45_000 }, t.tec)).status).toBe(403);
    expect((await t.poner({ cada: 10_000, ultimo: 45_000 })).data).toEqual({ por_aprobar: false });
    expect(await t.verPlan()).toMatchObject({ vencido: false, falta_contador: 5000, cada_contador: 10_000 });
    await t.apuntar(54_999);
    expect(await generarPreventivas(t.s.db, HOY)).toBe(0);
    await t.apuntar(55_200);
    expect(await t.verPlan()).toMatchObject({ vencido: true, falta_contador: -200 });
    expect(await generarPreventivas(t.s.db, HOY)).toBe(1);
    const o = await t.s.db.prepare('SELECT id, plan_toca FROM ordenes').first<{ id: number; plan_toca: string }>();
    expect(o!.plan_toca).toBe(HOY);
    await t.s.db
      .prepare("UPDATE ordenes SET estado = 'terminada', fin = ?, horas_trabajo = 1, trabajo_realizado = 'x'")
      .bind(`${HOY} 10:00:00`)
      .run();
    const cerrar = await t.s.api('POST', '/api/ordenes/{id}/acciones', {
      ...{ as: t.jefe, params: { id: o!.id }, body: { accion: 'cerrar' } as never },
    });
    expect(cerrar.status).toBe(200);
    expect(await t.verPlan()).toMatchObject({ vencido: false, falta_contador: 10_000 });
    const retirar = () =>
      t.s.api('POST', '/api/activos/{id}/contadores/{contador}/retirar', {
        ...{ as: t.jefe, params: { ...t.params, contador: t.contador } },
      });
    expect((await retirar()).status).toBe(409);
    await t.poner({ contador_id: null });
    expect((await retirar()).status).toBe(200);
    expect(await t.ver()).toEqual([]);
  });

  it('si los cambios de plan se aprueban, el contador no cuenta hasta entonces', async () => {
    const t = await taller();
    const otro = await t.s.persona({ rol: 'responsable' });
    await t.poner({ cada: 1000, ultimo: 40_000 });
    await t.s.db.prepare('UPDATE plan_contadores SET aprobado = NULL').run();
    expect((await t.verPlan()).vencido).toBe(false);
    const aprobar = (as: typeof otro) =>
      t.s.api('POST', '/api/planes/{id}/contador/aprobar', { as, params: { id: t.plan } });
    expect((await aprobar(t.jefe)).status).toBe(403);
    expect((await aprobar(otro)).status).toBe(200);
    expect((await t.verPlan()).vencido).toBe(true);
  });
});
