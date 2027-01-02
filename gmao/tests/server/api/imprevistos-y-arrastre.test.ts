import { describe, expect, it } from 'vitest';
import { sePuedePasar } from '../../../apps/server/src/features/costes/domain/arrastre.ts';
import { createTestServer } from '../support/server.ts';

const ESTE = new Date().getUTCFullYear();

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable', nombre: 'Jefe' });
  const otro = await s.persona({ rol: 'responsable', nombre: 'Otro' });
  const mira = await s.persona({ rol: 'consulta', nombre: 'Mira' });
  // Planifica los trabajos, pero no lleva los presupuestos.
  const planifica = await s.persona({ rol: 'responsable', nombre: 'Plan' });
  await s.api('PUT', '/api/usuarios/{id}/permisos', {
    ...{ as: await s.persona({ rol: 'administrador' }), params: { id: planifica.id } },
    body: { permisos: [{ permiso: 'costes.gestionar', concedido: false }] },
  });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const poner = (importe: number, anio = ESTE, activo_id: number | null = null, motivo = '') =>
    s.api('PUT', '/api/costes/presupuestos', { as: jefe, body: { anio, activo_id, importe, notas: '', motivo } });
  const aprobar = (anio: number) => s.api('POST', '/api/costes/presupuestos/aprobar', { as: jefe, body: { anio } });
  const guardar = (importe: number, dos_personas = false, as = jefe) =>
    s.api('PUT', '/api/costes/imprevistos', {
      as,
      body: { anio: ESTE, importe, dos_personas, motivo: 'Por si acaso' },
    });
  const soltar = (importe: number, as = jefe, activo_id: number | null = null) =>
    s.api('POST', '/api/costes/imprevistos/liberaciones', {
      ...{ as, body: { anio: ESTE, importe, activo_id, motivo: 'Avería gorda' } },
    });
  const decidir = (id: number, vale: boolean, as = jefe) =>
    s.api('POST', '/api/costes/imprevistos/liberaciones/{id}/decision', {
      ...{ as, params: { id }, body: { vale, respuesta: vale ? '' : 'No toca' } },
    });
  const ver = async (as = jefe) => (await s.api('GET', '/api/costes/imprevistos', { as, query: { anio: ESTE } })).data;
  const costes = async (anio = ESTE) => (await s.api('GET', '/api/costes', { as: jefe, query: { anio } })).data;
  const pasar = (importe: number, as = jefe) =>
    s.api('POST', '/api/costes/arrastre', { as, body: { de_anio: ESTE - 1, importe, motivo: 'Obra a medias' } });
  return { s, jefe, otro, mira, planifica, torno, poner, aprobar, guardar, soltar, decidir, ver, costes, pasar };
}

describe('lo guardado para imprevistos', () => {
  it('no cuenta como libre hasta que se suelta, y no se suelta más de lo que hay', async () => {
    const t = await taller();
    expect((await t.guardar(100)).status).toBe(409);
    await t.poner(1000);
    expect((await t.guardar(1200)).status).toBe(400);
    expect((await t.guardar(300, false, t.mira)).status).toBe(403);
    expect((await t.guardar(300)).status).toBe(200);
    expect(await t.costes()).toMatchObject({ presupuesto: 1000, guardado: 300, disponible: 700 });
    expect((await t.soltar(301)).status).toBe(409);
    expect((await t.soltar(100)).data.vale).toBe(true);
    expect(await t.costes()).toMatchObject({ guardado: 200, disponible: 800 });
    expect((await t.ver()).guardado).toMatchObject({ importe: 300, soltado: 100, libre: 200 });
    // No se puede guardar menos de lo que ya se ha soltado.
    expect((await t.guardar(50)).status).toBe(409);
    expect((await t.ver()).guardado).toMatchObject({ importe: 300 });
  });

  it('quien no lleva los costes lo pide, y al soltarlo para una máquina sube su presupuesto', async () => {
    const t = await taller();
    await t.poner(1000);
    await t.poner(200, ESTE, t.torno);
    await t.aprobar(ESTE);
    await t.guardar(300);
    expect((await t.soltar(150, t.mira)).status).toBe(403);
    const { id, vale } = (await t.soltar(150, t.planifica, t.torno)).data;
    expect(vale).toBe(false);
    expect((await t.costes()).guardado).toBe(300);
    expect((await t.decidir(id, true, t.planifica)).status).toBe(403);
    expect((await t.decidir(id, true)).status).toBe(200);
    expect((await t.decidir(id, true)).status).toBe(409);
    const d = await t.costes();
    expect(d).toMatchObject({ presupuesto: 1000, guardado: 150 });
    const pres = (await t.s.api('GET', '/api/costes/presupuestos', { as: t.jefe, query: { anio: ESTE } })).data;
    expect(pres.find((p) => p.activo_id === t.torno)?.importe).toBe(350);
    const a = (await t.s.api('GET', '/api/costes/presupuestos/aprobacion', { as: t.jefe, query: { anio: ESTE } })).data;
    expect(a.cambios[0]).toMatchObject({ antes: 200, despues: 350 });
  });

  it('con dos personas no lo suelta quien lo pide', async () => {
    const t = await taller();
    await t.poner(1000);
    await t.guardar(300, true);
    const { id, vale } = (await t.soltar(100)).data;
    expect(vale).toBe(false);
    expect((await t.decidir(id, true)).status).toBe(403);
    expect((await t.decidir(id, true, t.otro)).status).toBe(200);
    const no = (await t.soltar(100)).data.id;
    expect((await t.decidir(no, false, t.otro)).status).toBe(200);
    expect((await t.ver()).guardado?.libre).toBe(200);
  });
});

describe('pasar presupuesto al año siguiente', () => {
  it('nunca más de lo que sobró, y solo lo encargado si no se deja todo', () => {
    expect(sePuedePasar(500, 200, false)).toBe(200);
    expect(sePuedePasar(150, 200, false)).toBe(150);
    expect(sePuedePasar(500, 200, true)).toBe(500);
    expect(sePuedePasar(-20, 200, true)).toBe(0);
  });

  it('baja un año y sube el otro, una sola vez', async () => {
    const t = await taller();
    await t.poner(1000, ESTE - 1);
    await t.aprobar(ESTE - 1);
    const orden = (estado: string, externo: number | null, fin: string | null, encargo: number | null) =>
      t.s.db
        .prepare(
          `INSERT INTO ordenes (activo_id, titulo, tipo, estado, coste_externo, fin, ejecucion, presupuesto_externo,
             gasto_aprobado, creada) VALUES (?, 'x', 'correctiva', ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          ...[t.torno, estado, externo, fin, encargo ? 'externa' : 'interna', encargo],
          ...[encargo ? `${ESTE - 1}-11-02 10:00:00` : null, `${ESTE - 1}-11-01 10:00:00`],
        )
        .run();
    await orden('cerrada', 600, `${ESTE - 1}-12-01 10:00:00`, null);
    await orden('en_curso', null, null, 250);
    // Terminada en enero: se encargó el año pasado y se paga este.
    await orden('cerrada', 60, `${ESTE}-01-01 08:00:00`, 50);
    expect((await t.ver()).por_pasar).toEqual({ sobro: 400, encargado: 300, todo: false, como_mucho: 300 });
    expect((await t.ver(t.mira)).por_pasar).toBeNull();
    expect((await t.pasar(300)).status).toBe(409);
    await t.poner(2000);
    expect((await t.pasar(301)).status).toBe(409);
    expect((await t.pasar(300, t.mira)).status).toBe(403);
    expect((await t.pasar(300)).status).toBe(201);
    expect((await t.costes(ESTE - 1)).presupuesto).toBe(700);
    expect((await t.costes()).presupuesto).toBe(2300);
    expect((await t.ver()).pasado).toMatchObject({ importe: 300, sobraba: 400, encargado: 300 });
    expect((await t.pasar(1)).status).toBe(409);
  });

  it('si la empresa lo deja, todo lo que sobra', async () => {
    const t = await taller();
    await t.poner(1000, ESTE - 1);
    await t.s.db
      .prepare(
        "INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'pasar_todo_lo_que_sobra', '1')",
      )
      .run();
    expect((await t.ver()).por_pasar).toMatchObject({ todo: true, como_mucho: 1000 });
  });
});
