import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable', nombre: 'Jefa' });
  const tec = await s.persona({ rol: 'tecnico', nombre: 'Ana' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const orden = async (horas_estimadas: number | null) => {
    const body = {
      activo_id: torno,
      tipo: 'preventiva',
      titulo: 'Engrase',
      ...(horas_estimadas === null ? {} : { horas_estimadas }),
    };
    return (await s.api('POST', '/api/ordenes', { as: jefe, body: body as never })).data.id;
  };
  const masiva = (ids: number[], valores: object, mas: object = {}, as = jefe) =>
    s.api('POST', '/api/masivas', { as, body: { operacion: 'ordenes.planificar', ids, valores, ...mas } });
  const ver = async (id: number) => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } })).data;
  return { s, jefe, tec, torno, orden, masiva, ver };
}
// Un martes que no es festivo, para que haya jornada.
const DIA = '2027-02-09';

describe('poner día y persona a varias órdenes', () => {
  it('se simula diciendo qué cambia y a quién se le junta trabajo, sin tocar nada', async () => {
    const t = await taller();
    const [a, b, c] = [await t.orden(6), await t.orden(5), await t.orden(null)];
    await t.s.db.prepare("UPDATE ordenes SET estado = 'cerrada' WHERE id = ?").bind(c).run();
    const valores = { fecha_programada: DIA, asignado_id: t.tec.id };
    const r = (await t.masiva([a, b, c, 9999], valores)).data;
    expect(r.resumen).toEqual({ total: 4, cambian: 2, sin_cambio: 0, errores: 1, fuera: 1 });
    expect(r.filas[0]).toMatchObject({ antes: 'sin día, sin asignar', despues: '09/02/2027, Ana' });
    expect(r.avisos).toEqual([
      expect.stringMatching(/^Ana tendría 11 h de trabajo el 09\/02\/2027 y su jornada es de/),
    ]);
    expect((await t.ver(a)).asignado_id).toBeNull();
    // Con una sola, cabe.
    expect((await t.masiva([a], valores)).data.avisos).toEqual([]);
  });

  it('al hacerlo cada una sigue sus reglas, y van de dos en dos', async () => {
    const t = await taller();
    const [a, b, c] = [await t.orden(1), await t.orden(1), await t.orden(1)];
    const valores = { fecha_programada: DIA, asignado_id: t.tec.id };
    expect((await t.masiva([a, b, c], valores, { simular: false })).status).toBe(400);
    const r = (await t.masiva([a, b], valores, { simular: false, motivo: 'Campaña' })).data;
    expect(r.filas.map((f) => f.resultado)).toEqual(['hecho', 'hecho']);
    expect(await t.ver(a)).toMatchObject({ estado: 'asignada', asignado_id: t.tec.id, fecha_programada: DIA });
    const avisos = await t.s.db
      .prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND tipo = 'asignada'")
      .bind(t.tec.id)
      .first<number>('n');
    expect(avisos).toBe(2);
    expect((await t.masiva([a], valores)).data.filas[0]!.resultado).toBe('sin_cambio');
    // Solo el día: la persona se queda.
    await t.masiva([a], { fecha_programada: '2027-02-10' }, { simular: false });
    expect(await t.ver(a)).toMatchObject({ asignado_id: t.tec.id, fecha_programada: '2027-02-10' });
  });

  it('pide un día o una persona que pueda, y permiso para planificar', async () => {
    const t = await taller();
    const a = await t.orden(1);
    const oper = await t.s.persona({ rol: 'operador' });
    expect((await t.masiva([a], {})).status).toBe(400);
    expect((await t.masiva([a], { asignado_id: oper.id })).status).toBe(400);
    expect((await t.masiva([a], { fecha_programada: '2027-02-30' })).status).toBe(400);
    expect((await t.masiva([a], { fecha_programada: DIA }, {}, t.tec)).status).toBe(403);
  });

  it('en una semana acordada hace falta decir por qué', async () => {
    const t = await taller();
    const a = await t.orden(1);
    await t.s.db
      .prepare('INSERT INTO semanas_acordadas (organizacion_id, lunes, usuario_id) VALUES (1, ?, ?)')
      .bind('2027-02-08', t.jefe.id)
      .run();
    expect((await t.masiva([a], { fecha_programada: DIA })).data.filas[0]!.resultado).toBe('error');
    const motivo_fecha = await t.s.db.prepare('SELECT codigo FROM motivos_fecha LIMIT 1').first<string>('codigo');
    const r = (await t.masiva([a], { fecha_programada: DIA, motivo_fecha }, { simular: false })).data;
    expect(r.filas[0]!.resultado).toBe('hecho');
  });
});
