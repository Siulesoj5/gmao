import { expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

it('clasifica, guarda, corrige a mano y apunta qué se hace con lo que sobra', async () => {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tecnico = await s.persona({ rol: 'tecnico' });
  const gen = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>())!.id;
  const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString().replace('T', ' ').slice(0, 19);
  const articulo = async (codigo: string, precio: number, entran: number, salen: number) => {
    const { data } = await s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo, descripcion: codigo } });
    const mover = (tipo: string, cantidad: number, dias: number) =>
      s.db
        .prepare(
          'INSERT INTO movimientos (repuesto_id, almacen_id, tipo, cantidad, precio, creado) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(data.id, gen, tipo, cantidad, precio, hace(dias))
        .run();
    await mover('entrada', entran, 500);
    if (salen) await mover('salida', -salen, 30);
    await s.db.prepare('UPDATE repuestos SET precio = ? WHERE id = ?').bind(precio, data.id).run();
    await s.db
      .prepare('INSERT INTO existencias (repuesto_id, almacen_id, cantidad) VALUES (?, ?, ?)')
      .bind(data.id, gen, entran - salen)
      .run();
    return data.id;
  };
  const caro = await articulo('CARO', 90, 15, 10); // 900 €
  const barato = await articulo('BARATO', 1, 150, 100); // 100 €
  const parado = await articulo('PARADO', 50, 4, 0);
  const ver = async () => (await s.api('GET', '/api/almacen/analisis', { as: jefe })).data;

  const a = await ver();
  expect(a).toMatchObject({ importe: 1000, valor: 5 * 90 + 50 + 200, valor_parado: 200 });
  expect(a.articulos.map((x) => [x.id, x.clase, x.acumulado, x.existencias, x.avisos])).toEqual([
    [caro, 'A', 90, 5, []],
    [barato, 'B', 100, 50, []],
    [parado, null, null, 4, ['parado']],
  ]);
  // Había 15 y quedan 5: media 10, y han salido 10.
  expect(a.articulos[0]!.rotacion).toBe(1);
  const otra = await s.api('GET', '/api/almacen/analisis', { as: jefe, query: { corte_a: 95, corte_b: 99 } });
  expect(otra.data.articulos.map((x) => x.clase)).toEqual(['A', 'A', null]);
  expect((await s.api('GET', '/api/almacen/analisis', { as: jefe, query: { corte_a: 96 } })).status).toBe(400);

  const guardar = (as = jefe) => s.api('POST', '/api/almacen/analisis', { as, body: { nombre: 'Año' } });
  expect((await guardar(tecnico)).status).toBe(403);
  const { id } = (await guardar()).data;
  const cambiar = (clase: 'A' | 'B' | 'C', motivo?: string) =>
    s.api('PUT', '/api/almacen/analisis/{id}/articulos/{articulo}', {
      as: jefe,
      params: { id, articulo: barato },
      body: { clase, ...(motivo ? { motivo } : {}) },
    });
  expect((await cambiar('A')).status).toBe(400);
  expect((await cambiar('A', 'Tarda mucho en llegar')).status).toBe(200);
  const linea = async () =>
    (await s.api('GET', '/api/almacen/analisis/{id}', { as: jefe, params: { id } })).data.articulos[1];
  expect(await linea()).toMatchObject({ clase: 'B', clase_revisada: 'A', motivo: 'Tarda mucho en llegar' });
  expect((await ver()).articulos[1]).toMatchObject({ clase: 'B', clase_guardada: 'A' });
  await cambiar('B');
  expect(await linea()).toMatchObject({ clase_revisada: null, motivo: '', revisada_por: null });

  const decidir = (as: typeof jefe, alternativa_id: number) =>
    s.api('POST', '/api/almacen/repuestos/{id}/sobrante', {
      ...{ as, params: { id: parado } },
      body: { decision: 'devolver', causa: 'Ya no está la máquina', alternativa_id },
    });
  expect((await decidir(tecnico, caro)).status).toBe(403);
  expect((await decidir(jefe, parado)).status).toBe(400);
  expect((await decidir(jefe, caro)).status).toBe(201);
  const d = (await ver()).articulos[2]!;
  expect(d).toMatchObject({ existencias: 4, decision: { decision: 'devolver', alternativa: 'CARO' } });
});
