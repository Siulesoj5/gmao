import { describe, expect, it } from 'vitest';
import { avisosDeCuentas } from '../../../apps/server/src/features/almacen/infra/cuentas.ts';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const mira = await s.persona({ rol: 'consulta' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const alta = async (sql: string, ...v: unknown[]) =>
    (await s.db
      .prepare(`${sql} RETURNING id`)
      .bind(...v)
      .first<{ id: number }>())!.id;
  const almacen = await alta(`INSERT INTO almacenes (codigo, nombre, organizacion_id) VALUES ('ALX', 'Nave', 1)`);
  const correa = await alta(`INSERT INTO repuestos (codigo, descripcion, precio) VALUES ('COR-1', 'Correa', 10)`);
  const mover = (cantidad: number, extra: { orden?: number; lote?: number; precio?: number; tipo?: string } = {}) =>
    s.db
      .prepare(
        `INSERT INTO movimientos (repuesto_id, almacen_id, tipo, cantidad, precio, orden_id, lote_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        ...[correa, almacen, extra.tipo ?? (cantidad > 0 ? 'entrada' : 'salida'), cantidad, extra.precio ?? 10],
        ...[extra.orden ?? null, extra.lote ?? null],
      )
      .run();
  const hay = (cantidad: number) =>
    s.db
      .prepare('INSERT OR REPLACE INTO existencias (repuesto_id, almacen_id, cantidad) VALUES (?, ?, ?)')
      .bind(correa, almacen, cantidad)
      .run();
  const ver = async (as = jefe) => (await s.api('GET', '/api/almacen/cuentas', { as })).data;
  const arreglar = (hayAhora: number, libro: number, contado: number, as = jefe) =>
    s.api('POST', '/api/almacen/cuentas', {
      as,
      body: { repuesto_id: correa, almacen_id: almacen, hay: hayAhora, libro, contado, motivo: 'Lo conté' },
    });
  return { s, jefe, mira, torno, almacen, correa, alta, mover, hay, ver, arreglar };
}

describe('las cuentas del almacén', () => {
  it('sin diferencias, todo cuadra', async () => {
    const { mover, hay, ver } = await taller();
    await mover(5);
    await mover(-2);
    await hay(3);
    expect(await ver()).toEqual({
      ...{ revisados: 1, descuadres: [], lotes: [], reservas: [], devueltas: [], sin_precio: [] },
    });
  });

  it('se arregla con lo contado, y después las tres cosas dicen lo mismo', async () => {
    const { s, almacen, correa, mover, hay, ver, arreglar } = await taller();
    await mover(5);
    await hay(9);
    expect((await ver()).descuadres).toMatchObject([{ codigo: 'COR-1', almacen: 'Nave', hay: 9, libro: 5 }]);
    expect((await arreglar(9, 5, 4)).status).toBe(200);
    expect((await ver()).descuadres).toEqual([]);
    const total = await s.db
      .prepare(
        `SELECT (SELECT cantidad FROM existencias WHERE repuesto_id = ?1 AND almacen_id = ?2) AS hay,
           (SELECT SUM(cantidad) FROM movimientos WHERE repuesto_id = ?1) AS libro,
           (SELECT comentario FROM movimientos WHERE tipo = 'ajuste') AS comentario`,
      )
      .bind(correa, almacen)
      .first();
    expect(total).toEqual({ hay: 4, libro: 4, comentario: 'Lo conté' });
    expect((await arreglar(9, 5, 4)).status).toBe(409);
  });

  it('si lo contado es lo que suman los movimientos, no se apunta ninguno', async () => {
    const { s, mover, hay, ver, arreglar } = await taller();
    await mover(5);
    await hay(9);
    await arreglar(9, 5, 5);
    expect((await ver()).descuadres).toEqual([]);
    expect(await s.db.prepare('SELECT COUNT(*) AS n FROM movimientos').first('n')).toBe(1);
  });

  it('no se arregla con números viejos, ni sin permiso, ni desde otra empresa', async () => {
    const { s, mira, mover, hay, ver, arreglar } = await taller();
    await mover(5);
    await hay(9);
    expect((await arreglar(8, 5, 4)).status).toBe(409);
    expect((await arreglar(9, 5, 4, mira)).status).toBe(403);
    const otra = await s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
    const ajeno = await s.persona({ rol: 'responsable', organizacion_id: otra });
    expect((await ver(ajeno)).descuadres).toEqual([]);
    expect((await arreglar(9, 5, 4, ajeno)).status).toBe(400);
  });

  it('un almacén copiado a una prueba empieza sin movimientos: no es un descuadre', async () => {
    const { s, almacen, hay, ver } = await taller();
    await hay(9);
    expect((await ver()).descuadres).toHaveLength(1);
    await s.db.prepare('UPDATE almacenes SET copia_de = id WHERE id = ?').bind(almacen).run();
    expect((await ver()).descuadres).toEqual([]);
  });

  it('dice qué lote, qué reserva, qué devolución y qué precio están mal', async () => {
    const { correa, torno, alta, mover, hay, ver, s } = await taller();
    const lote = await alta(`INSERT INTO lotes (organizacion_id, repuesto_id, codigo) VALUES (1, ?, 'L-7')`, correa);
    const orden = await alta(
      `INSERT INTO ordenes (activo_id, titulo, tipo, estado) VALUES (?, 'Cambiar correa', 'correctiva', 'en_curso')`,
      torno,
    );
    await mover(5);
    await mover(-1, { lote, orden, precio: 0 });
    await mover(3, { orden, tipo: 'devolucion' });
    await hay(7);
    await s.db
      .prepare('INSERT INTO orden_reservas (orden_id, repuesto_id, cantidad) VALUES (?, ?, 20)')
      .bind(orden, correa)
      .run();
    const d = await ver();
    expect(d.descuadres).toEqual([]);
    expect(d.lotes).toMatchObject([{ bajo_cero: 'L-7', en_lotes: -1, hay: 7 }]);
    // Reservados 20, y han vuelto 2 más de los que salieron: faltan 22 por sacar.
    expect(d.reservas).toMatchObject([{ hay: 7, reservado: 22 }]);
    expect(d.devueltas).toMatchObject([{ orden_id: orden, titulo: 'Cambiar correa', de_mas: 2 }]);
    expect(d.sin_precio).toMatchObject([{ veces: 1, cantidad: 1 }]);
  });

  it('avisa una vez, y otra si cambia lo que no cuadra', async () => {
    const { s, mover, hay } = await taller();
    await mover(5);
    await hay(5);
    expect(await avisosDeCuentas(s.db)).toEqual([]);
    await hay(6);
    const [uno] = await avisosDeCuentas(s.db);
    expect(uno).toMatchObject({ para: 'almacen.gestionar', organizacion: 1, enlace: '/almacen/cuentas' });
    await hay(8);
    expect((await avisosDeCuentas(s.db))[0]!.clave).not.toBe(uno!.clave);
  });
});
