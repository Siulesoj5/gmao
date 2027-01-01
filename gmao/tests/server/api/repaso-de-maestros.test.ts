import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

describe('repaso de los datos maestros', () => {
  it('junta las tablas, los repuestos y los proveedores, cada uno con lo que puede ver', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const tec = await s.persona({ rol: 'tecnico' });
    expect((await s.request('GET', '/api/maestros/repaso', { as: tec })).status).toBe(403);
    await s.db.batch([
      s.db.prepare(`INSERT INTO proveedores (codigo, nombre, nif, telefono) VALUES ('P1', 'Uno', 'B1', '600')`),
      s.db.prepare(`INSERT INTO proveedores (codigo, nombre) VALUES ('P2', 'Dos')`),
      s.db.prepare(`INSERT INTO repuestos (codigo, descripcion, familia, proveedor_id)
        SELECT 'R1', 'Correa dentada', (SELECT codigo FROM familias_repuesto LIMIT 1), id FROM proveedores WHERE codigo = 'P1'`),
      s.db.prepare(`INSERT INTO repuestos (codigo, descripcion) VALUES ('R2', 'Filtro de aceite')`),
      s.db.prepare(`INSERT INTO maestro_renombres (lista, codigo, nombre_antes, nombre_nuevo, motivo, estado, resuelto,
          motivo_resolucion) SELECT 'causas', codigo, nombre, 'Otra', 'x', 'rechazado', datetime('now'), 'Confunde'
        FROM tax_causas LIMIT 1`),
    ]);
    const { data } = await s.api('GET', '/api/maestros/repaso', { as: admin });
    const pega = (clave: string, clase: string) =>
      data.find((g) => g.clave === clave)?.pegas.find((p) => p.clase === clase)?.ejemplos;
    expect(pega('repuestos', 'incompleto')).toMatchObject([{ codigo: 'R2', nota: 'falta familia y proveedor' }]);
    expect(pega('repuestos', 'sin_usar')).toHaveLength(2);
    expect(pega('proveedores', 'incompleto')).toMatchObject([{ codigo: 'P2', nota: 'falta NIF y teléfono o correo' }]);
    expect(pega('causas', 'rechazado')![0]!.nota).toBe('no se aceptó llamarlo «Otra»: Confunde');
    expect(data.filter((g) => g.tipo === 'lista').length).toBeGreaterThan(20);
  });
});
