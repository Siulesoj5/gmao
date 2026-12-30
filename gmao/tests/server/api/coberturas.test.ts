import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const otra = await s.maquina({ codigo: 'FRE-01' });
  const proveedor = (
    await s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'SAT', nombre: 'Servicio Norte' } })
  ).data.id;
  const base = {
    ...{ clase: 'contrato' as const, titulo: 'Revisión anual', proveedor_id: proveedor, mano_obra: true },
    ...{ desde: sumarDias(HOY, -100), hasta: sumarDias(HOY, 265), activos: [torno] },
  };
  const crear = (b: object = {}, as = jefe) =>
    s.api('POST', '/api/coberturas', { as, body: { ...base, ...b } as never });
  const ver = async (id: number, as = jefe) =>
    (await s.api('GET', '/api/coberturas/{id}', { as, params: { id } })).data;
  const aviso = async (activo_id = torno) =>
    (await s.api('POST', '/api/ordenes', { as: jefe, body: { activo_id, titulo: 'No arranca', tipo: 'correctiva' } }))
      .data.id;
  const orden = async (id: number) =>
    (await s.api('GET', '/api/ordenes/{id}', { as: tec, params: { id } })).data.cobertura;
  const usar = (id: number, body: object, as = jefe) =>
    s.api('PUT', '/api/ordenes/{id}/cobertura', { as, params: { id }, body: body as never });
  return { s, admin, jefe, tec, torno, otra, proveedor, base, crear, ver, aviso, orden, usar };
}

describe('contratos y garantías', () => {
  it('se crea con sus máquinas, y el dinero solo lo ve quien puede ver los costes', async () => {
    const t = await taller();
    const { data, status } = await t.crear({ cuota: 100, cuota_cada: 'mes' });
    expect(status).toBe(201);
    expect(await t.ver(data.id)).toMatchObject({
      ...{ situacion: 'vigente', cuota: 100, cuota_anual: 1200, maquinas: 'TOR-01', puede_cambiar: true },
      activos: [expect.objectContaining({ id: t.torno })],
    });
    expect(await t.ver(data.id, t.tec)).toMatchObject({
      ...{ cuota: null, cuota_cada: null, cuota_anual: null, puede_cambiar: false },
    });
    expect((await t.crear({}, t.tec)).status).toBe(403);
    for (const mal of [
      { activos: [] },
      { activos: [999] },
      { hasta: sumarDias(HOY, -200) },
      { hasta: null, renueva_meses: 12 },
      { clase: 'garantia', renueva_meses: 12 },
      { cuota: 5 },
    ])
      expect((await t.crear(mal)).status).toBe(400);
  });

  it('apunta los cambios, sin decir importes, y pide el motivo para pararlo', async () => {
    const t = await taller();
    const { id } = (await t.crear()).data;
    const params = { id };
    const body = {
      ...t.base,
      cuota: 50,
      cuota_cada: 'mes' as const,
      activos: [t.torno, t.otra],
      motivo: 'Entra la fresadora',
    };
    expect((await t.s.api('PUT', '/api/coberturas/{id}', { as: t.jefe, params, body })).status).toBe(200);
    const estado = (b: object) =>
      t.s.api('POST', '/api/coberturas/{id}/estado', { as: t.jefe, params, body: b as never });
    expect((await estado({ estado: 'suspendida' })).status).toBe(400);
    expect((await estado({ estado: 'borrador' })).status).toBe(409);
    expect((await estado({ estado: 'terminada', motivo: 'Cambiamos de empresa' })).status).toBe(200);
    expect((await t.s.api('PUT', '/api/coberturas/{id}', { as: t.jefe, params, body })).status).toBe(409);
    expect((await t.ver(id)).cambios.map((c) => [c.que, c.detalle, c.motivo])).toEqual([
      ['terminada', '', 'Cambiamos de empresa'],
      ['cambiada', 'Cuota, Cada cuánto se paga, Máquinas', 'Entra la fresadora'],
      ['creada', '', ''],
    ]);
  });
});

describe('en una orden', () => {
  it('enseña lo que cubría la máquina, y se elige o se explica por qué no se usa', async () => {
    const t = await taller();
    const { id } = (await t.crear({ max_intervenciones: 1 })).data;
    const o = await t.aviso();
    expect(await t.orden(o)).toMatchObject({ alcance: null, posibles: [{ id, proveedor: 'Servicio Norte' }] });
    expect((await t.orden(await t.aviso(t.otra))).posibles).toEqual([]);
    expect((await t.usar(o, { alcance: 'total', cobertura_id: id }, t.tec)).status).toBe(403);
    expect((await t.usar(o, { alcance: 'parcial', cobertura_id: id })).status).toBe(400);
    expect((await t.usar(o, { alcance: 'no' })).status).toBe(400);
    expect((await t.usar(o, { alcance: 'parcial', cobertura_id: id, motivo: 'Los rodamientos' })).status).toBe(200);
    expect(await t.orden(o)).toMatchObject({ id, alcance: 'parcial', motivo: 'Los rodamientos' });
    // Entraba una intervención: el siguiente aviso ya no.
    const otro = await t.aviso();
    expect((await t.orden(otro)).posibles).toEqual([]);
    expect((await t.usar(otro, { alcance: 'total', cobertura_id: id })).status).toBe(409);
    expect(await t.ver(id)).toMatchObject({
      situacion: 'agotada',
      usadas: 1,
      ordenes: [{ id: o, alcance: 'parcial' }],
    });
    // Si al final no se usa, vuelve a quedar libre.
    expect((await t.usar(o, { alcance: 'no', motivo: 'Tardaban un mes' })).status).toBe(200);
    expect((await t.orden(otro)).posibles).toHaveLength(1);
  });

  it('cuenta el día del aviso, no el de hoy, y las horas de la máquina', async () => {
    const t = await taller();
    const { id } = (await t.crear({ clase: 'garantia', max_horas_uso: 500 })).data;
    const o = await t.aviso();
    await t.s.db.prepare('UPDATE coberturas SET hasta = ? WHERE id = ?').bind(sumarDias(HOY, -1), id).run();
    expect((await t.orden(o)).posibles).toEqual([]);
    await t.s.db
      .prepare('UPDATE ordenes SET creada = ? WHERE id = ?')
      .bind(`${sumarDias(HOY, -1)} 10:00:00`, o)
      .run();
    expect((await t.orden(o)).posibles).toHaveLength(1);
    await t.s.db.prepare('UPDATE activos SET horas_uso = 501').run();
    expect((await t.orden(o)).posibles).toEqual([]);
    // La fecha de garantía de la ficha de la máquina también avisa.
    await t.s.db.prepare('UPDATE activos SET garantia_hasta = ?').bind(sumarDias(HOY, 10)).run();
    expect((await t.orden(o)).garantia_ficha).toBe(sumarDias(HOY, 10));
  });
});

it('avisa una vez antes de que se acabe, y dice hasta cuándo se puede no renovar', async () => {
  const t = await taller();
  const hasta = sumarDias(HOY, 80);
  await t.crear({ hasta, preaviso_dias: 60, renueva_meses: 12 });
  await t.crear({ titulo: 'Lejano' });
  const textos = async () =>
    (await t.s.db.prepare("SELECT DISTINCT texto FROM notificaciones WHERE tipo = 'contrato'").all<{ texto: string }>())
      .results;
  await revisarAvisos(t.s.db, HOY);
  await revisarAvisos(t.s.db, sumarDias(HOY, 1));
  expect(await textos()).toEqual([{ texto: expect.stringContaining(`avisa antes del ${sumarDias(hasta, -60)}`) }]);
});
