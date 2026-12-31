import { describe, expect, it } from 'vitest';
import { leerDia, leerHoras } from '../../../apps/server/src/features/turnos/domain/importar.ts';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable', nombre: 'Marta Ruiz' });
  const ana = await s.persona({ rol: 'tecnico', nombre: 'Ana García' });
  const traer = async (filas: Record<string, unknown>[], b: object = {}, as = jefe) =>
    s.api('POST', '/api/turnos/importar', { as, body: { filas, ...b } });
  const cambios = async () => (await s.api('GET', '/api/turnos', { as: jefe })).data.cambios;
  return { s, jefe, ana, traer, cambios };
}

describe('traer los turnos de una hoja', () => {
  it('primero se comprueba, después se guarda, y repetir la hoja no hace nada', async () => {
    const t = await taller();
    const filas = [
      { persona: 'ana garcia', dia: dia(1), horas: '6:00-14:00' },
      { persona: 'Ana García', dia: dia(2), horas: 'Libra', nota: 'Lo cambia' },
    ];
    expect((await t.traer(filas, { validar: true })).data).toMatchObject({ nuevas: 2, puestas: 0, errores: [] });
    expect(await t.cambios()).toEqual([]);
    expect((await t.traer(filas)).data).toMatchObject({ nuevas: 2, puestas: 2 });
    expect((await t.cambios()).map((x) => [x.dia, x.tramos, x.nota])).toEqual([
      [dia(1), [{ de: '06:00', a: '14:00' }], ''],
      [dia(2), [], 'Lo cambia'],
    ]);
    expect((await t.traer(filas)).data).toMatchObject({ nuevas: 0, iguales: 2, puestas: 0, errores: [] });
    const { results } = await t.s.db
      .prepare('SELECT texto FROM notificaciones WHERE usuario_id = ?')
      .bind(t.ana.id)
      .all();
    expect(results).toEqual([{ texto: `Ya están tus horas entre el ${dia(1)} y el ${dia(2)}` }]);
  });

  it('con una fila mal no entra ninguna, y dice qué le pasa a cada una', async () => {
    const t = await taller();
    const { data } = await t.traer([
      { persona: 'Ana García', dia: dia(1), horas: '6-14' },
      { persona: 'Ana García', dia: dia(1), horas: '14-22' },
      { persona: 'Nadie', dia: dia(1), horas: '6-14' },
      { persona: 'Ana García', dia: dia(-1), horas: '6-14' },
      { persona: 'Ana García', dia: dia(3), horas: 'por la mañana' },
      { persona: 'Ana García', dia: dia(4) },
    ]);
    expect(data.errores.map((e) => [e.fila, e.tipo])).toEqual([
      [3, 'duplicado'],
      [4, 'referencia'],
      [5, 'dato'],
      [6, 'dato'],
      [7, 'dato'],
    ]);
    expect(data.puestas).toBe(0);
    expect(await t.cambios()).toEqual([]);
  });

  it('un día que ya tiene otras horas solo cambia si se pide', async () => {
    const t = await taller();
    const fila = (horas: string) => [{ persona: t.ana.email, dia: dia(1), horas }];
    await t.traer(fila('6-14'));
    expect((await t.traer(fila('14-22'))).data).toMatchObject({ puestas: 0, errores: [{ tipo: 'duplicado' }] });
    expect((await t.traer(fila('14-22'), { cambiar: true })).data).toMatchObject({ cambiadas: 1, puestas: 1 });
    expect((await t.cambios())[0]!.tramos).toEqual([{ de: '14:00', a: '22:00' }]);
    expect((await t.traer(fila('6-14'), {}, t.ana)).status).toBe(403);
  });
});

describe('leer el día y las horas de una hoja', () => {
  const semana = Array.from({ length: 7 }, (_, i) => (i < 5 ? [{ de: '06:00', a: '14:00' }] : []));
  const turnos = [
    { nombre: 'Mañanas', semanas: [semana] },
    { nombre: 'Rota', semanas: [semana, semana] },
  ];
  // El 4 de enero de 2027 es lunes, y el 9, sábado.
  const horas = (v: unknown, d = '2027-01-04') => leerHoras(v, d, turnos);
  it('entiende las maneras habituales de escribirlo', () => {
    expect(['2027-01-31', '31/01/2027', '31-1-2027'].map(leerDia)).toEqual(Array(3).fill('2027-01-31'));
    expect(horas('de 22:00 a 6:00')).toEqual([{ de: '22:00', a: '06:00' }]);
    expect(horas('8 a 13 y 15:30 a 18h')).toEqual([
      { de: '08:00', a: '13:00' },
      { de: '15:30', a: '18:00' },
    ]);
    expect(horas('16-24')).toEqual([{ de: '16:00', a: '00:00' }]);
    expect(horas('mañanas')).toEqual([{ de: '06:00', a: '14:00' }]);
    expect(horas('mañanas', '2027-01-09')).toEqual([]);
  });
  it('lo que no se entiende se rechaza', () => {
    for (const v of ['31/02/2027', '1/2/27', '', 'mañana']) expect(() => leerDia(v)).toThrow();
    for (const v of ['25-30', 'Rota', '8-14 y 13-18', '8']) expect(() => horas(v)).toThrow();
  });
});
