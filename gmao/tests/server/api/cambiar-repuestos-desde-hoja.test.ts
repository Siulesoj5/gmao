import { describe, expect, it } from 'vitest';
import { filaDeRepuesto } from '../../../apps/web/src/lib/features/importar/los-que-hay.ts';
import { createTestServer } from '../support/server.ts';

type Fila = Record<string, string | number | null>;

async function almacen() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const sql = (q: string) => s.db.prepare(q).run();
  await sql(
    "INSERT OR IGNORE INTO familias_repuesto (codigo, nombre) VALUES ('F1', 'Familia una'), ('F2', 'Familia dos')",
  );
  await sql("INSERT INTO proveedores (id, codigo, nombre) VALUES (71, 'PA', 'Casa Alfa'), (72, 'PB', 'Casa Beta')");
  await sql(`INSERT INTO repuestos (id, codigo, descripcion, familia, unidad, fabricante, referencia_fabricante, precio, stock_minimo, notas)
    VALUES (501, 'ROD-1', 'Rodamiento 6205', 'F1', 'ud', 'SKF', '6205-2RSH', 6.4, 2, 'Ojo'),
           (502, 'COR-1', 'Correa SPA 1250', 'F1', 'ud', 'Gates', 'SPA1250', 9, 0, '')`);
  const cargar = (filas: Fila[], mas: object = {}) =>
    s.api('POST', '/api/importar/repuestos', {
      as: jefe,
      body: { filas, archivo: 'repuestos.xlsx', cambiar: true, ...mas },
    });
  const ver = async (id: number) =>
    (await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id } })).data;
  return { s, admin, jefe, sql, cargar, ver };
}

describe('cambiar repuestos que ya están con una hoja', () => {
  it('simula, cambia lo que trae escrito, crea los nuevos y lo deja apuntado', async () => {
    const { s, admin, sql, cargar, ver } = await almacen();
    await sql(`INSERT INTO repuesto_proveedores (repuesto_id, proveedor_id, marca, referencia_fabricante, referencia_proveedor, habitual)
      VALUES (501, 71, '', '', 'a', 1), (501, 72, '', '', 'b', 0)`);
    await sql('UPDATE repuestos SET proveedor_id = 71 WHERE id = 501');
    const filas: Fila[] = [
      { codigo: 'rod-1', familia: 'Familia dos', proveedor: 'Casa Beta', stock_maximo: '12,5', notas: '', precio: 6.4 },
      { codigo: 'COR-1', familia: 'F1', proveedor: 'PA', clase: 'Consumible' },
      { codigo: 'JUN-9', descripcion: 'Junta plana 40', clase: 'consumible' },
    ];
    const antes = await cargar(filas, { validar: true });
    expect(antes.data).toMatchObject({ validas: 3, nuevas: 1, errores: [], cambiadas: 0 });
    expect(antes.data.cambios).toEqual([
      { fila: 2, codigo: 'ROD-1', campos: ['Familia', 'Proveedor', 'Stock máximo'] },
      { fila: 3, codigo: 'COR-1', campos: ['Clase', 'Proveedor'] },
    ]);
    expect((await ver(501)).familia).toBe('F1');

    expect((await cargar(filas)).data).toMatchObject({ creadas: 1, cambiadas: 2 });
    expect(await ver(501)).toMatchObject({
      ...{ familia: 'F2', proveedor_id: 72, stock_maximo: 12.5, stock_minimo: 2, notas: 'Ojo', precio: 6.4 },
    });
    const { results } = await s.db
      .prepare(
        'SELECT repuesto_id, proveedor_id, habitual FROM repuesto_proveedores ORDER BY repuesto_id, proveedor_id',
      )
      .all();
    expect(results).toEqual([
      { repuesto_id: 501, proveedor_id: 71, habitual: 0 },
      { repuesto_id: 501, proveedor_id: 72, habitual: 1 },
      { repuesto_id: 502, proveedor_id: 71, habitual: 1 },
    ]);
    const { results: nota } = await s.db
      .prepare("SELECT motivo, cambios FROM auditoria WHERE accion = 'repuesto.cambio' ORDER BY id")
      .all<{ motivo: string; cambios: string }>();
    expect(nota).toHaveLength(2);
    expect(nota[0]!.motivo).toBe('De una hoja de cálculo: repuestos.xlsx');
    expect(JSON.parse(nota[0]!.cambios)[0]).toMatchObject({ antes: 'Familia una', despues: 'Familia dos' });

    // La hoja que se descarga, subida sin tocar, no cambia nada.
    const hay = (await s.api('GET', '/api/almacen/repuestos', { as: admin })).data.map(filaDeRepuesto);
    const igual = await cargar(hay, { validar: true });
    expect(igual.data).toMatchObject({ validas: 3, nuevas: 0, cambios: [], errores: [] });
    expect((await cargar(hay)).status).toBe(409);
  });

  it('dice cuáles no se pueden cambiar sin más, y entonces no cambia ninguno', async () => {
    const { sql, cargar, ver } = await almacen();
    await sql("INSERT INTO almacenes (id, codigo, nombre, organizacion_id) VALUES (9, 'AX', 'Otro', 1)");
    await sql("INSERT INTO movimientos (repuesto_id, almacen_id, tipo, cantidad) VALUES (501, 9, 'entrada', 1)");
    await sql("INSERT INTO repuestos (id, codigo, descripcion, activo) VALUES (503, 'VIE-1', 'Viejo', 0)");
    await sql("INSERT INTO repuestos (id, codigo, descripcion) VALUES (504, 'A-4', 'Aceite'), (505, 'A-5', 'Grasa')");
    const r = await cargar([
      { codigo: 'ROD-1', unidad: 'm' },
      { codigo: 'COR-1', unidad: 'm', notas: 'Bien' },
      { codigo: 'VIE-1', notas: 'x' },
      { codigo: 'A-4', fabricante: 'skf', referencia_fabricante: '6205-2rsh' },
      { codigo: 'A-5', precio: 3 },
      { codigo: 'rod-1', familia: 'No existe' },
      { codigo: 'ROD-1', stock_maximo: 1 },
    ]);
    expect(r.data.errores.map((e) => [e.fila, e.tipo])).toEqual([
      [2, 'dato'],
      [4, 'dato'],
      [5, 'duplicado'],
      [6, 'dato'],
      [7, 'referencia'],
      [8, 'dato'],
    ]);
    expect((await ver(502)).notas).toBe('');
  });

  it('sin pedirlo, uno que ya está sigue siendo un duplicado; y hace falta el permiso', async () => {
    const { s, cargar } = await almacen();
    const r = await cargar([{ codigo: 'ROD-1', descripcion: 'Rodamiento 6205' }], { cambiar: false });
    expect(r.data).toMatchObject({ validas: 0, errores: [{ fila: 2, tipo: 'duplicado' }] });
    const tecnico = await s.persona({ rol: 'tecnico' });
    const no = await s.api('POST', '/api/importar/repuestos', {
      as: tecnico,
      body: { filas: [{ codigo: 'ROD-1', notas: 'x' }], cambiar: true },
    });
    expect(no.status).toBe(403);
  });
});
