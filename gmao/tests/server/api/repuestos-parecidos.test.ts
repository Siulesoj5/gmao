import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function almacen() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const alta = (body: object) =>
    s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo: '', descripcion: '', ...body } });
  const r = await alta({
    ...{ codigo: 'ROD-6205', descripcion: 'Rodamiento rígido de bolas 6205-2RS', fabricante: 'SKF' },
    referencia_fabricante: '6205-2RSH',
  });
  expect(r.status).toBe(201);
  return { s, jefe, tec, alta };
}

describe('avisar de un repuesto parecido', () => {
  it('no se da de alta sin decir en qué se diferencia, y lo dicho queda en la ficha', async () => {
    const { s, jefe, alta } = await almacen();
    const otro = { codigo: 'X-77', descripcion: 'Rodamiento 6205 2RS' };
    const no = await alta(otro);
    expect(no.status).toBe(409);
    expect(JSON.stringify(no.data)).toContain('Se parece a ROD-6205');
    const si = await alta({ ...otro, parecido_motivo: 'Es de acero inoxidable' });
    expect(si.status).toBe(201);
    const ficha = await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id: si.data.id } });
    expect(ficha.data.parecido_motivo).toBe('Es de acero inoxidable');
  });

  it('si no se parece a ninguno, el motivo no se guarda', async () => {
    const { s, jefe, alta } = await almacen();
    const r = await alta({ codigo: 'FIL-1', descripcion: 'Filtro de aire', parecido_motivo: 'Porque sí' });
    const ficha = await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id: r.data.id } });
    expect(ficha.data.parecido_motivo).toBe('');
  });

  it('se pueden ver antes de guardar, también los de baja, y solo quien lleva el almacén', async () => {
    const { s, jefe, tec } = await almacen();
    await s.db.prepare('UPDATE repuestos SET activo = 0').run();
    const mirar = (as: typeof jefe) =>
      s.api('GET', '/api/almacen/repuestos/parecidos', { as, query: { referencia_fabricante: '6205 2rsh' } });
    expect((await mirar(jefe)).data).toMatchObject([{ codigo: 'ROD-6205', porque: 'referencia', activo: 0 }]);
    expect((await mirar(tec)).status).toBe(403);
  });

  it('al cargar una hoja se compara con el catálogo y las filas entre sí', async () => {
    const { s, jefe } = await almacen();
    const cargar = (filas: Record<string, string>[]) =>
      s.api('POST', '/api/importar/repuestos', { as: jefe, body: { filas } });
    const mala = await cargar([
      { codigo: 'ROD6205', descripcion: 'Otra cosa' },
      { codigo: 'TOR-1', descripcion: 'Tornillo M8x20' },
      { codigo: 'TOR-2', descripcion: 'Tornillos M8x20' },
      { codigo: 'TOR-3', descripcion: 'Tornillo M8x30' },
    ]);
    expect(mala.data.errores.map((e) => [e.fila, e.tipo])).toEqual([
      [2, 'duplicado'],
      [4, 'duplicado'],
    ]);
    const buena = await cargar([
      { codigo: 'TOR-1', descripcion: 'Tornillo M8x20' },
      { codigo: 'TOR-2', descripcion: 'Tornillos M8x20', parecido_motivo: 'De inoxidable' },
    ]);
    expect(buena.data.creadas).toBe(2);
  });
});
