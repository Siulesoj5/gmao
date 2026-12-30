import { describe, expect, it } from 'vitest';
import { generarPreventivas } from '../../../apps/server/src/features/preventivo/infra/generar.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

async function conPlan(mas: object = {}) {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina();
  const cuerpo = {
    ...{ titulo: 'Engrase', frecuencia_tipo: 'dias' as const, frecuencia_valor: 30 },
    ...{ ultima_fecha: sumarDias(HOY, -40), fija: true, margen_dias: 5 },
    ...mas,
  };
  const { id } = (await s.api('POST', '/api/planes', { as: jefe, body: { activo_id: torno, ...cuerpo } })).data;
  const params = { id };
  const ver = async () => (await s.api('GET', '/api/planes/{id}', { as: tec, params })).data;
  const cambiar = (b: object, as = jefe) =>
    s.api('PUT', '/api/planes/{id}', { as, params, body: { ...cuerpo, ultima_fecha: undefined, ...b } as never });
  const hacer = async () => {
    const [o] = (await s.api('GET', '/api/ordenes', { as: jefe })).data;
    for (const body of [
      { accion: 'asignar', asignado_id: jefe.id },
      { accion: 'iniciar' },
      { accion: 'terminar', trabajo_realizado: 'Hecho', horas_trabajo: 1 },
      { accion: 'cerrar' },
    ])
      await s.api('POST', '/api/ordenes/{id}/acciones', { as: jefe, params: { id: o!.id }, body: body as never });
  };
  return { s, jefe, tec, torno, params, ver, cambiar, hacer };
}

describe('la ficha de un plan', () => {
  it('guarda lo que tocaba, si se hizo a tiempo, y en fecha fija cuenta desde la que tocaba', async () => {
    const t = await conPlan();
    expect(await generarPreventivas(t.s.db, HOY)).toBe(1);
    await t.hacer();
    const p = await t.ver();
    // Tocaba hace 10 días, con 5 de margen.
    expect(p.ordenes).toEqual([
      expect.objectContaining({ estado: 'cerrada', hecha: HOY, toca: sumarDias(HOY, -10), limite: sumarDias(HOY, -5) }),
    ]);
    expect(p).toMatchObject({ ultima_fecha: sumarDias(HOY, -10), proxima_fecha: sumarDias(HOY, 20), vencido: false });
  });

  it('crea la orden con los días de antelación que se pidan', async () => {
    const t = await conPlan({ ultima_fecha: HOY, antelacion_dias: 7 });
    expect(await generarPreventivas(t.s.db, sumarDias(HOY, 22))).toBe(0);
    expect(await generarPreventivas(t.s.db, sumarDias(HOY, 23))).toBe(1);
  });

  it('se aplaza con motivo, y al hacerlo se olvida el aplazamiento', async () => {
    const t = await conPlan();
    const aplazar = (fecha: string, motivo = 'La máquina no puede parar', as = t.jefe) =>
      t.s.api('POST', '/api/planes/{id}/aplazar', { as, params: t.params, body: { fecha, motivo } });
    const dentro = sumarDias(HOY, 15);
    expect((await aplazar(dentro, 'x', t.tec)).status).toBe(403);
    expect((await aplazar(dentro, '')).status).toBe(400);
    expect((await aplazar(HOY)).status).toBe(400);
    expect((await aplazar(sumarDias(HOY, 400))).status).toBe(400);
    expect((await aplazar(dentro)).status).toBe(200);
    expect(await generarPreventivas(t.s.db, sumarDias(HOY, 14))).toBe(0);
    expect(await generarPreventivas(t.s.db, dentro)).toBe(1);
    expect((await aplazar(sumarDias(HOY, 20))).status).toBe(409);
    await t.hacer();
    expect((await t.ver()).aplazado_a).toBeNull();
    const { cambios } = await t.ver();
    expect(cambios.map((c) => c.que)).toEqual(['aplazado', 'creado']);
    expect(cambios[0]!.detalle).toMatch(/ a \d\d\/\d\d\/\d{4}$/);
  });

  it('una inspección obligatoria no se aplaza', async () => {
    const t = await conPlan();
    const tipo = (await t.s.db.prepare('SELECT codigo FROM tipos_inspeccion LIMIT 1').first<{ codigo: string }>())!;
    await t.cambiar({ tipo_inspeccion: tipo.codigo });
    const body = { fecha: sumarDias(HOY, 15), motivo: 'No hay tiempo' };
    const r = await t.s.api('POST', '/api/planes/{id}/aplazar', { as: t.jefe, params: t.params, body });
    expect(r.status).toBe(409);
  });

  it('apunta quién lo cambia y por qué, y no toca lo que no se manda', async () => {
    const t = await conPlan({ origen: 'fabricante', evita: 'Que se gripen las guías', cada_horas: 200 });
    expect((await t.cambiar({}, t.tec)).status).toBe(403);
    await t.cambiar({ frecuencia_valor: 45, motivo: 'Se engrasaba de más' });
    await t.cambiar({ frecuencia_valor: 45, activo: false, motivo: 'Fuera de servicio' });
    await t.cambiar({ frecuencia_valor: 45, activo: false });
    const p = await t.ver();
    expect(p).toMatchObject({ origen: 'fabricante', evita: 'Que se gripen las guías', cada_horas: 200, fija: 1 });
    expect(p.cambios.map((c) => [c.que, c.detalle, c.motivo])).toEqual([
      ['parado', '', 'Fuera de servicio'],
      ['cambiado', 'Cada cuánto: de 30 días a 45 días', 'Se engrasaba de más'],
      ['creado', '', ''],
    ]);
  });

  it('estima qué día llegará a las horas, con el uso de los últimos meses', async () => {
    const t = await conPlan({ frecuencia_tipo: 'horas', frecuencia_valor: 100, fija: undefined, ultimas_horas: 0 });
    expect((await t.ver()).estimada).toBeNull();
    const usar = (fecha: string, horas: number) =>
      t.s.api('POST', '/api/activos/{id}/uso', { as: t.jefe, params: { id: t.torno }, body: { fecha, horas } });
    await usar(sumarDias(HOY, -10), 20);
    await usar(HOY, 20);
    // 40 h en algo más de 10 días, así que casi 4 h al día. Faltan 60 h: entre 15 y 17 días.
    const e = (await t.ver()).estimada!;
    expect(e >= sumarDias(HOY, 15) && e <= sumarDias(HOY, 17)).toBe(true);
  });
});
