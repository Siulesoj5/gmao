import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const fresa = await s.maquina({ codigo: 'FRE-01' });
  await s.api('POST', '/api/ubicaciones', { as: admin, body: { nombre: 'Nave 2' } });
  const cargar = (filas: Record<string, string | number | null>[], mas: object = {}) =>
    s.api('POST', '/api/importar/activos', {
      as: jefe,
      body: { filas, archivo: 'maquinas.xlsx', cambiar: true, ...mas },
    });
  const ver = async (id: number) => (await s.api('GET', '/api/activos/{id}', { as: jefe, params: { id } })).data;
  return { s, admin, jefe, torno, fresa, cargar, ver };
}

describe('cambiar máquinas que ya están con una hoja', () => {
  it('cambia lo que trae escrito, crea las nuevas y deja el historial', async () => {
    const { s, jefe, torno, fresa, cargar, ver } = await taller();
    await s.db.prepare("UPDATE activos SET notas = 'Ojo al eje X', anio = 2010 WHERE id = ?").bind(torno).run();
    const antes = await ver(torno);
    const filas: Record<string, string | number | null>[] = [
      { codigo: 'tor-01', fabricante: 'Pinacho', ubicacion: 'Nave 2', notas: '', anio: null },
      { codigo: 'FRE-01', nombre: (await ver(fresa)).nombre },
      { codigo: 'TAL-01', nombre: 'Taladro', clase: 'TOR' },
    ];
    const simulada = await cargar(filas, { validar: true });
    expect(simulada.data).toMatchObject({ validas: 3, nuevas: 1, errores: [], cambiadas: 0 });
    expect(simulada.data.cambios).toEqual([{ fila: 2, codigo: 'TOR-01', campos: ['Fabricante', 'Ubicación'] }]);
    expect((await ver(torno)).fabricante).toBe(antes.fabricante);

    const r = await cargar(filas);
    expect(r.data).toMatchObject({ creadas: 1, cambiadas: 1, conciliacion: { esperadas: 1, encontradas: 1 } });
    expect(await ver(torno)).toMatchObject({
      ...{ nombre: antes.nombre, fabricante: 'Pinacho', ubicacion: 'Nave 2', notas: 'Ojo al eje X', anio: 2010 },
      ...{ version: antes.version + 1, clase_id: antes.clase_id, horas_uso: antes.horas_uso, estado: antes.estado },
    });
    expect((await ver(fresa)).version).toBe(1);
    const vida = (await s.api('GET', '/api/activos/{id}/eventos', { as: jefe, params: { id: torno } })).data;
    expect(vida[0]).toMatchObject({
      ...{ tipo: 'traslado', despues: 'Nave 2', motivo: 'De una hoja de cálculo: maquinas.xlsx' },
    });
    const historial = (await s.api('GET', '/api/importar/historial', { as: jefe })).data;
    expect(historial[0]).toMatchObject({ filas: 3, creadas: 1, cambiadas: 1, encontradas: 1 });
    // Otra vez la misma hoja: no hay nada que cambiar.
    expect((await cargar(filas.slice(0, 2))).status).toBe(409);
  });

  it('sin pedirlo, una que ya está sigue siendo un duplicado', async () => {
    const { cargar } = await taller();
    const r = await cargar([{ codigo: 'TOR-01', fabricante: 'Pinacho' }], { cambiar: false });
    expect(r.data).toMatchObject({ validas: 0, errores: [{ fila: 2 }] });
  });

  it('no se salta las reglas de la ficha, y si falla una no cambia ninguna', async () => {
    const { s, torno, fresa, cargar, ver } = await taller();
    await s.db.prepare("UPDATE activos SET fabricante = 'X', numero_serie = '7' WHERE id = ?").bind(fresa).run();
    await s.db
      .prepare(
        `INSERT INTO criticidad_evaluaciones (activo_id, version, metodo, puntos, media, nivel, evidencias)
         VALUES (?, 1, '{}', '{}', 2, 'B', '')`,
      )
      .bind(torno)
      .run();
    const baja = await s.maquina({ codigo: 'OLD-01' });
    await s.db.prepare("UPDATE activos SET estado = 'baja' WHERE id = ?").bind(baja).run();
    await s.maquina({ codigo: 'SIE-01' });
    const r = await cargar([
      { codigo: 'FRE-01', notas: 'Bien' },
      { codigo: 'TOR-01', criticidad: 'A' },
      { codigo: 'OLD-01', notas: 'x' },
      { codigo: 'SIE-01', fabricante: 'x', numero_serie: 7 },
      { codigo: 'SIE-01', ubicacion: 'No existe' },
    ]);
    expect(r.data.errores.map((e) => [e.fila, e.tipo])).toEqual([
      [3, 'dato'],
      [4, 'dato'],
      [5, 'duplicado'],
      [6, 'referencia'],
    ]);
    expect((await ver(fresa)).notas).toBe('');
  });
});
