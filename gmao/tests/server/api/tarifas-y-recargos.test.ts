import { describe, expect, it } from 'vitest';
import { estrenarTarifas } from '../../../apps/server/src/features/costes/infra/tarifas-persona.ts';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const HOY = dia(0);

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const { id: orden } = (
    await s.api('POST', '/api/ordenes', {
      as: admin,
      body: { activo_id: torno, titulo: 'Reparar', tipo: 'mejora', asignado_id: tec.id },
    })
  ).data;
  await s.api('POST', '/api/ordenes/{id}/acciones', { as: tec, params: { id: orden }, body: { accion: 'iniciar' } });
  const tarifa = (body: object, as = admin) =>
    s.request('POST', `/api/usuarios/${tec.id}/tarifas`, { as, body: { desde: HOY, ...body } });
  const tarifas = async () =>
    (await s.api('GET', '/api/usuarios/{id}/tarifas', { as: admin, params: { id: tec.id } })).data;
  const ahora = async () =>
    (await s.api('GET', '/api/usuarios', { as: admin })).data.find((p) => p.id === tec.id)!.coste_hora;
  const parte = (body: object) => s.request('POST', `/api/ordenes/${orden}/partes`, { as: tec, body });
  const clase = async (nombre: string, recargo_pct: number) =>
    (await s.api('POST', '/api/clases-hora', { as: admin, body: { nombre, recargo_pct } })).data.id;
  const manoDeObra = async () => {
    await s.db
      .prepare("UPDATE ordenes SET estado = 'cerrada', fin = ? WHERE id = ?")
      .bind(`${HOY} 10:00:00`, orden)
      .run();
    const c = (await s.api('GET', '/api/costes', { as: admin, query: { anio: Number(HOY.slice(0, 4)) } })).data;
    return c.por_tipo.mejora.mano_obra;
  };
  return { s, admin, tec, orden, tarifa, tarifas, ahora, parte, clase, manoDeObra };
}

describe('lo que cuesta la hora desde cada fecha', () => {
  // A mano: 2 h de anteayer a 20 € son 40 €, y 3 h de hoy a 25 € son 75 €. Total 115 €.
  it('cada hora cuesta lo que valía el día en que se trabajó', async () => {
    const t = await taller();
    expect((await t.tarifa({ desde: dia(-30), coste_hora: 20 })).status).toBe(201);
    expect((await t.tarifa({ desde: HOY, coste_hora: 25 })).status).toBe(201);
    expect(await t.ahora()).toBe(25);
    await t.parte({ horas: 2, fecha: dia(-2) });
    await t.parte({ horas: 3, fecha: HOY });
    expect(await t.manoDeObra()).toBe(115);
  });

  it('una subida futura no vale hasta su día, y entonces se pone sola', async () => {
    const t = await taller();
    await t.tarifa({ coste_hora: 20 });
    await t.tarifa({ desde: dia(3), coste_hora: 30 });
    expect(await t.ahora()).toBe(20);
    expect(await estrenarTarifas(t.s.db, dia(2))).toBe(0);
    expect(await estrenarTarifas(t.s.db, dia(3))).toBe(1);
    expect(await estrenarTarifas(t.s.db, dia(3))).toBe(0);
    expect(await t.ahora()).toBe(30);
  });

  // A mano: 42.000 € entre 1.680 h son 25 €.
  it('se puede calcular con lo que cuesta al año, y hacen falta los dos datos', async () => {
    const t = await taller();
    const r = await t.tarifa({ coste_anual: 42_000, horas_anuales: 1680 });
    expect(await r.json()).toEqual({ coste_hora: 25 });
    expect((await t.tarifa({ coste_anual: 42_000 })).status).toBe(400);
    expect((await t.tarifa({ coste_anual: 42_000, horas_anuales: 1 })).status).toBe(400);
    expect((await t.tarifa({})).status).toBe(400);
  });

  it('cambiarlo en la ficha también queda apuntado desde hoy, y guardar sin cambiarlo no', async () => {
    const t = await taller();
    const ficha = (coste_hora: number) =>
      t.s.api('PATCH', '/api/usuarios/{id}', { as: t.admin, params: { id: t.tec.id }, body: { coste_hora } });
    await t.tarifa({ desde: dia(-10), coste_hora: 20 });
    await ficha(20);
    expect((await t.tarifas()).tarifas).toHaveLength(1);
    await ficha(22);
    expect((await t.tarifas()).tarifas).toMatchObject([
      { desde: HOY, coste_hora: 22 },
      { desde: dia(-10), coste_hora: 20 },
    ]);
  });

  it('no lo ve ni lo cambia quien no gestiona a las personas', async () => {
    const t = await taller();
    expect((await t.tarifa({ coste_hora: 9 }, t.tec)).status).toBe(403);
    expect((await t.s.request('GET', `/api/usuarios/${t.tec.id}/tarifas`, { as: t.tec })).status).toBe(403);
  });
});

describe('horas con recargo', () => {
  // A mano: 2 h normales a 20 € son 40 €, y 2 h extra con un 75 % más son 2 × 20 × 1,75 = 70 €. Total 110 €.
  it('el recargo se suma a lo que cuesta la hora, y cambiarlo no toca lo apuntado', async () => {
    const t = await taller();
    await t.tarifa({ coste_hora: 20 });
    const extra = await t.clase('Extra', 75);
    await t.parte({ horas: 2 });
    expect((await t.parte({ horas: 2, clase_hora_id: extra })).status).toBe(201);
    await t.s.api('PUT', '/api/clases-hora/{id}', {
      ...{ as: t.admin, params: { id: extra } },
      body: { nombre: 'Extra', recargo_pct: 100, retirada: true },
    });
    expect((await t.parte({ horas: 1, clase_hora_id: extra })).status).toBe(400);
    const o = (await t.s.api('GET', '/api/ordenes/{id}', { as: t.tec, params: { id: t.orden } })).data;
    expect(o.partes.map((p) => p.clase)).toEqual([null, 'Extra']);
    expect(await t.manoDeObra()).toBe(110);
  });

  it('quien apunta horas ve los nombres pero no el recargo, y no las cambia', async () => {
    const t = await taller();
    await t.clase('Noche', 25);
    const ve = (await t.s.api('GET', '/api/clases-hora', { as: t.tec })).data;
    expect(ve).toMatchObject({ puede: false, clases: [{ nombre: 'Noche', recargo_pct: null }] });
    const body = { nombre: 'Fiesta', recargo_pct: 50 };
    expect((await t.s.request('POST', '/api/clases-hora', { as: t.tec, body })).status).toBe(403);
    expect(
      (await t.s.request('POST', '/api/clases-hora', { as: t.admin, body: { ...body, nombre: 'noche' } })).status,
    ).toBe(409);
  });

  it('las de otra empresa no valen', async () => {
    const t = await taller();
    const otra = await t.s.organizacion({ codigo: 'SUR', nombre: 'Sur' });
    await t.s.db
      .prepare("INSERT INTO clases_hora (id, organizacion_id, nombre, recargo_pct) VALUES (99, ?, 'Extra', 75)")
      .bind(otra)
      .run();
    expect((await t.parte({ horas: 1, clase_hora_id: 99 })).status).toBe(400);
  });
});
