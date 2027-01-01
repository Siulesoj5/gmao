import { describe, expect, it } from 'vitest';
import { horasDelDia } from '../../../apps/server/src/features/turnos/domain/jornada.ts';
import { horasPor, nombreMes, otroMes } from '../../../apps/web/src/lib/features/actividades/resumen.ts';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico', nombre: 'Ana' });
  const luis = await s.persona({ rol: 'tecnico', nombre: 'Luis' });
  await s.db.prepare('UPDATE usuarios SET horas_semana = 40').run();
  const apuntar = (as: typeof jefe, personas: number[], x: Record<string, unknown> = {}) =>
    s.api('POST', '/api/actividades', {
      as,
      body: { tipo: 'REU', nombre: 'Reunión', dia: '2027-03-01', horas: 1.5, personas, ...x },
    });
  const ver = async (as = jefe, mes = '2027-03') =>
    (await s.api('GET', '/api/actividades', { as, query: { mes } })).data.actividades;
  const dia = async (quien: { id: number }, d: string) =>
    (await s.api('GET', '/api/plan', { as: jefe, query: { desde: d, hasta: d } })).data.personas.find(
      (p) => p.id === quien.id,
    )!.dias[0];
  return { s, jefe, ana, luis, apuntar, ver, dia };
}

describe('reuniones y otras tareas', () => {
  it('el plan descuenta las horas a quien las tiene apuntadas, y solo ese día', async () => {
    const { jefe, ana, luis, apuntar, dia } = await taller();
    expect((await apuntar(jefe, [ana.id])).status).toBe(201);
    expect((await apuntar(jefe, [ana.id], { horas: 2, tipo: 'ORD' })).status).toBe(201);
    // 40 h a la semana son 8 al día; menos 1,5 y 2 quedan 4,5.
    expect(await dia(ana, '2027-03-01')).toMatchObject({ horas: 8, otras: 3.5, libres: 4.5 });
    expect(await dia(ana, '2027-03-02')).toMatchObject({ otras: 0, libres: 8 });
    expect(await dia(luis, '2027-03-01')).toMatchObject({ otras: 0, libres: 8 });
  });

  it('un curso también se descuenta, repartido entre los días de lunes a viernes', async () => {
    const { s, jefe, ana, luis, dia } = await taller();
    // De jueves a lunes: tres días de trabajo para 12 horas.
    const curso = {
      nombre: 'Láser',
      modalidad: 'presencial' as const,
      horas: 12,
      desde: '2027-03-04',
      hasta: '2027-03-08',
    };
    await s.api('POST', '/api/competencias/formaciones', {
      as: jefe,
      body: { ...curso, personas: [{ usuario_id: ana.id }, { usuario_id: luis.id, resultado: 'no_fue' }] },
    });
    expect(await dia(ana, '2027-03-05')).toMatchObject({ otras: 4, libres: 4 });
    expect(await dia(ana, '2027-03-06')).toMatchObject({ otras: 0 });
    expect(await dia(luis, '2027-03-05')).toMatchObject({ otras: 0, libres: 8 });
    const finde = { desde: '2027-03-06', hasta: '2027-03-07', horas: 10 };
    expect([horasDelDia(finde, '2027-03-06'), horasDelDia(finde, '2027-03-08')]).toEqual([5, 0]);
  });

  it('se repite varias semanas y se quita un día o desde ese día', async () => {
    const { s, jefe, ana, luis, apuntar, ver } = await taller();
    await apuntar(jefe, [ana.id, luis.id], { semanas: 5 });
    const l = await ver();
    expect(l.map((a) => [a.dia, a.siguen, a.personas.map((p) => p.nombre)])).toEqual(
      ['01', '08', '15', '22', '29'].map((d, i) => [`2027-03-${d}`, i < 4, ['Ana', 'Luis']]),
    );
    const quitar = (id: number, cuales: 'esta' | 'siguientes') =>
      s.api('DELETE', '/api/actividades/{id}', { as: jefe, params: { id }, query: { cuales } });
    expect((await quitar(l[1]!.id, 'esta')).status).toBe(200);
    expect((await quitar(l[3]!.id, 'siguientes')).status).toBe(200);
    expect((await ver()).map((a) => a.dia)).toEqual(['2027-03-01', '2027-03-15']);
  });

  it('quien no planifica apunta, ve y quita solo lo suyo', async () => {
    const { s, jefe, ana, luis, apuntar, ver } = await taller();
    expect((await apuntar(ana, [luis.id])).status).toBe(403);
    expect((await apuntar(ana, [ana.id])).status).toBe(201);
    await apuntar(jefe, [ana.id, luis.id]);
    expect(await ver(luis)).toMatchObject([{ suya: false, personas: [{ nombre: 'Luis' }] }]);
    expect((await ver(ana)).map((a) => a.suya).sort()).toEqual([false, true]);
    const quitar = (as: typeof jefe, id: number) => s.api('DELETE', '/api/actividades/{id}', { as, params: { id } });
    const [deJefe, deAna] = [(await ver(ana)).find((a) => !a.suya)!, (await ver(ana)).find((a) => a.suya)!];
    expect((await quitar(ana, deJefe.id)).status).toBe(403);
    expect((await quitar(luis, deAna.id)).status).toBe(403);
    expect((await quitar(ana, deAna.id)).status).toBe(200);
    const operador = await s.persona({ rol: 'operador' });
    expect((await apuntar(operador, [operador.id])).status).toBe(403);
  });

  it('no deja pasar de 24 horas al día, ni un tipo de baja, ni gente de otra organización', async () => {
    const { s, jefe, ana, apuntar, ver } = await taller();
    await apuntar(jefe, [ana.id], { horas: 20 });
    expect((await apuntar(jefe, [ana.id], { horas: 5 })).status).toBe(409);
    await s.db.prepare("UPDATE tipos_actividad SET activo = 0 WHERE codigo = 'VIA'").run();
    expect((await apuntar(jefe, [ana.id], { tipo: 'VIA', horas: 1 })).status).toBe(400);
    const otra = await s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
    const ajeno = await s.persona({ rol: 'responsable', organizacion_id: otra });
    expect((await apuntar(jefe, [ajeno.id])).status).toBe(400);
    expect(await ver(ajeno)).toEqual([]);
    const id = (await ver())[0]!.id;
    expect((await s.api('DELETE', '/api/actividades/{id}', { as: ajeno, params: { id } })).status).toBe(404);
  });

  it('suma las horas de cada uno', () => {
    const a = (horas: number, tipo_nombre: string, ...nombres: string[]) => ({
      ...{ id: 1, serie: 'x', dia: '2027-03-01', tipo: 'X', nombre: 'x', siguen: false, suya: true },
      ...{ horas, tipo_nombre, personas: nombres.map((nombre, id) => ({ id, nombre })) },
    });
    expect(horasPor([a(1.5, 'Reunión', 'Ana', 'Luis'), a(4, 'Papeleo', 'Luis')])).toEqual({
      total: 7,
      tipos: [
        { nombre: 'Papeleo', horas: 4 },
        { nombre: 'Reunión', horas: 3 },
      ],
      personas: [
        { nombre: 'Luis', horas: 5.5 },
        { nombre: 'Ana', horas: 1.5 },
      ],
    });
    expect([otroMes('2027-01', -1), otroMes('2027-12', 1), nombreMes('2027-03')]).toEqual([
      ...['2026-12', '2028-01', 'Marzo 2027'],
    ]);
  });
});
