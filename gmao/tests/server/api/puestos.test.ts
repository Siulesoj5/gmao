import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const [a, b] = [await s.maquina(), await s.maquina()];
  const puesto = async (codigo: string, mas: object = {}) =>
    (await s.api('POST', '/api/posiciones', { as: jefe, body: { codigo, nombre: `Bomba ${codigo}`, ...mas } })).data.id;
  const id = await puesto('P-1');
  const poner = (activo_id: number | null, mas: object = {}, puestoId = id) =>
    s.api('POST', '/api/posiciones/{id}/cambio', {
      ...{ as: jefe, params: { id: puestoId } },
      body: { activo_id, motivo: 'Se cambia', ...mas },
    });
  const ver = async () => (await s.api('GET', '/api/posiciones/{id}', { as: jefe, params: { id } })).data;
  const plan = async (mas: object = {}) =>
    (
      await s.api('POST', '/api/planes', {
        as: jefe,
        body: {
          ...{ activo_id: a, titulo: 'Cambio de aceite', frecuencia_tipo: 'horas', frecuencia_valor: 500 },
          ...{ ultimas_horas: 1000, en_puesto: true, ...mas },
        },
      })
    ).data.id;
  const elPlan = async (p: number) => (await s.api('GET', '/api/planes/{id}', { as: jefe, params: { id: p } })).data;
  const horas = (m: number, h: number) =>
    s.db.prepare('UPDATE activos SET horas_uso = ? WHERE id = ?').bind(h, m).run();
  const revisar = (p: number, body: { decision: 'sigue' | 'empieza' | 'no_vale'; comentario?: string }, as = jefe) =>
    s.api('POST', '/api/posiciones/{id}/planes/{plan}', { as, params: { id, plan: p }, body });
  return { s, jefe, ana, a, b, id, puesto, poner, ver, plan, elPlan, horas, revisar };
}

describe('puestos de máquina', () => {
  it('una máquina en cada puesto y un puesto para cada máquina, con fechas que cuadran', async () => {
    const t = await taller();
    const otro = await t.puesto('P-2');
    expect((await t.poner(t.a, { cuando: hace(10) })).status).toBe(200);
    expect((await t.poner(t.a, {}, otro)).status).toBe(409);
    expect((await t.poner(t.b, { cuando: hace(20) })).status).toBe(400);
    expect((await t.poner(t.b, { cuando: hace(-1) })).status).toBe(400);
    expect((await t.poner(t.b, { cuando: hace(5) })).status).toBe(200);
    // La que salió ya se puede poner en otro, pero no en un día en que estaba en este.
    expect((await t.poner(t.a, { cuando: hace(7) }, otro)).status).toBe(409);
    expect((await t.poner(t.a, {}, otro)).status).toBe(200);
    expect((await t.ver()).ocupaciones.map((x) => [x.activo_id, x.hasta === null])).toEqual([
      [t.b, true],
      [t.a, false],
    ]);
    const baja = { params: { id: t.b }, body: { motivo: 'Vieja', destino: 'Chatarra' } };
    expect((await t.s.api('POST', '/api/activos/{id}/baja', { as: t.jefe, ...baja })).status).toBe(409);
    expect((await t.poner(null)).status).toBe(200);
    expect((await t.poner(null)).status).toBe(409);
    expect((await t.s.api('POST', '/api/activos/{id}/baja', { as: t.jefe, ...baja })).status).toBe(200);
    expect((await t.s.api('POST', '/api/posiciones', { as: t.ana, body: { codigo: 'X', nombre: 'X' } })).status).toBe(
      403,
    );
    expect(
      (await t.s.api('POST', '/api/posiciones', { as: t.jefe, body: { codigo: 'p-1', nombre: 'X' } })).status,
    ).toBe(409);
  });

  it('lo que pasó es de la máquina que estaba, y el puesto lo enseña según cuándo', async () => {
    const t = await taller();
    await t.poner(t.a, { cuando: hace(10) });
    await t.poner(t.b, { cuando: hace(5) });
    const averia = (m: number, titulo: string, horas: number) =>
      t.s.db
        .prepare(
          "INSERT INTO ordenes (activo_id, tipo, estado, titulo, creada) VALUES (?, 'correctiva', 'cerrada', ?, ?)",
        )
        .bind(m, titulo, hace(horas).replace('T', ' ').slice(0, 19))
        .run();
    await averia(t.a, 'Antes de entrar', 12);
    await averia(t.a, 'En el puesto', 7);
    await averia(t.a, 'Ya fuera', 2);
    await averia(t.b, 'La nueva', 1);
    expect((await t.ver()).ordenes.map((o) => o.titulo)).toEqual(['La nueva', 'En el puesto']);
  });

  it('pide comprobar los requisitos y lleva la máquina a donde está el puesto', async () => {
    const t = await taller();
    const u = (
      await t.s.api('POST', '/api/ubicaciones', {
        as: await t.s.persona({ rol: 'administrador' }),
        body: { nombre: 'Sala de bombas' },
      })
    ).data.id;
    const p = await t.puesto('P-3', { requisitos: '20 m³/h', ubicacion_id: u });
    expect((await t.poner(t.a, {}, p)).status).toBe(400);
    expect((await t.poner(t.a, { cumple: true }, p)).status).toBe(200);
    const params = { id: t.a };
    expect((await t.s.api('GET', '/api/activos/{id}', { as: t.jefe, params })).data.ubicacion_id).toBe(u);
    const [e] = (await t.s.api('GET', '/api/activos/{id}/eventos', { as: t.jefe, params })).data;
    expect(e).toMatchObject({ tipo: 'traslado', despues: 'Sala de bombas' });
  });
});

describe('planes que se quedan en el puesto', () => {
  it('pasan a la máquina nueva con lo que llevaban, y no crean órdenes hasta revisarlos', async () => {
    const t = await taller();
    await t.horas(t.a, 1000);
    await t.horas(t.b, 40);
    await t.poner(t.a, { cuando: hace(10) });
    const suyo = await t.plan();
    const deLaMaquina = await t.plan({ titulo: 'Engrase', en_puesto: false });
    await t.horas(t.a, 1600);
    await t.poner(t.b);
    expect(await t.elPlan(deLaMaquina)).toMatchObject({ activo_id: t.a, por_revisar: 0 });
    expect(await t.elPlan(suyo)).toMatchObject({ activo_id: t.b, por_revisar: 1 });
    const generar = async () => (await t.s.api('POST', '/api/planes/generar', { as: t.jefe })).data.creadas;
    // Solo el engrase, que va con la máquina que salió.
    expect(await generar()).toBe(1);
    expect((await t.s.api('POST', '/api/planes/{id}/orden', { as: t.jefe, params: { id: suyo } })).status).toBe(409);

    expect((await t.revisar(suyo, { decision: 'sigue' }, t.ana)).status).toBe(403);
    expect((await t.revisar(suyo, { decision: 'empieza' })).status).toBe(400);
    expect((await t.revisar(suyo, { decision: 'sigue' })).status).toBe(200);
    // Llevaba 600 h en la otra: 40 - 600 = -560, y tocaba a las 500.
    expect(await t.elPlan(suyo)).toMatchObject({ ultimas_horas: -560, por_revisar: 0, vencido: true });
    expect(await generar()).toBe(1);
    expect((await t.revisar(suyo, { decision: 'sigue' })).status).toBe(404);
    // Con su orden abierta no se cambia la máquina.
    expect((await t.poner(t.a)).status).toBe(409);
  });

  it('si vuelve la misma no hay nada que revisar; vacío, se espera; si no vale, se para', async () => {
    const t = await taller();
    await t.horas(t.a, 1100);
    await t.poner(t.a, { cuando: hace(10) });
    const p = await t.plan();
    await t.poner(null, { cuando: hace(8) });
    expect((await t.elPlan(p)).por_revisar).toBe(1);
    expect((await t.revisar(p, { decision: 'sigue' })).status).toBe(409);
    await t.poner(t.a, { cuando: hace(6) });
    expect(await t.elPlan(p)).toMatchObject({ por_revisar: 0, ultimas_horas: 1000 });
    await t.poner(t.b);
    expect((await t.revisar(p, { decision: 'no_vale', comentario: 'Va sin aceite' })).status).toBe(200);
    expect(await t.elPlan(p)).toMatchObject({ activo: 0, por_revisar: 0 });
  });

  it('un plan se pone o se quita del puesto al cambiarlo, y sin puesto no se puede', async () => {
    const t = await taller();
    const body = { ...{ titulo: 'Engrase', frecuencia_tipo: 'dias' as const, frecuencia_valor: 30 }, en_puesto: true };
    expect((await t.s.api('POST', '/api/planes', { as: t.jefe, body: { ...body, activo_id: t.a } })).status).toBe(409);
    await t.poner(t.a, { cuando: hace(10) });
    const p = await t.plan({ en_puesto: false });
    const cambiar = (en_puesto: boolean) =>
      t.s.api('PUT', '/api/planes/{id}', { as: t.jefe, params: { id: p }, body: { ...body, en_puesto } });
    await cambiar(true);
    expect((await t.elPlan(p)).posicion_id).toBe(t.id);
    await cambiar(false);
    expect((await t.elPlan(p)).posicion_id).toBeNull();
  });
});
