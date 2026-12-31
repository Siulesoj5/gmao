import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

/** La exportación de otro programa, tal como la deja la pantalla al leer la hoja (títulos normalizados). */
const exportacion = [
  { n_equipo: 'GM-01', denominacion: 'Fresadora vieja', tipo: 'Torno CNC', importancia: 'Alta', coste_hora: 40 },
  { n_equipo: 'GM-02', denominacion: 'Torno viejo', tipo: 'Torno CNC', importancia: 'Media', coste_hora: 35 },
];
const correspondencia = {
  tipo: 'activos' as const,
  nombre: 'GMAO anterior',
  origen: 'Exportación del programa de antes',
  columnas: { 'Nº Equipo': 'codigo', Denominación: 'nombre', Tipo: 'clase', Importancia: 'criticidad' },
  valores: { clase: { 'Torno CNC': 'TOR' }, criticidad: { Alta: 'A', Media: 'B' } },
  fijos: { ubicacion: 'Nave 1' },
};

async function escenario() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const op = await s.persona({ rol: 'operador' });
  await s.api('POST', '/api/ubicaciones', { as: admin, body: { nombre: 'Nave 1' } });
  return { s, admin, jefe, op };
}

describe('migrar desde otro programa con una correspondencia guardada', () => {
  it('las filas del otro programa entran tal cual, se simulan, se cargan y queda con qué correspondencia', async () => {
    const { s, jefe } = await escenario();
    const creada = await s.api('POST', '/api/importar/correspondencias', { as: jefe, body: correspondencia });
    expect(creada.status).toBe(201);
    const id = creada.data.id;
    const lista = (await s.api('GET', '/api/importar/correspondencias', { as: jefe })).data;
    expect(lista).toEqual([
      expect.objectContaining({
        id,
        nombre: 'GMAO anterior',
        columnas: { n_equipo: 'codigo', denominacion: 'nombre', tipo: 'clase', importancia: 'criticidad' },
        valores: { clase: { 'torno cnc': 'TOR' }, criticidad: { alta: 'A', media: 'B' } },
        version: 1,
        usada: 0,
      }),
    ]);

    // Sin correspondencia, la hoja del otro programa no se entiende.
    const sin = await s.api('POST', '/api/importar/activos', { as: jefe, body: { filas: exportacion, validar: true } });
    expect(sin.data.validas).toBe(0);
    expect(sin.data.correspondencia).toBeNull();

    const simulada = await s.api('POST', '/api/importar/activos', {
      as: jefe,
      body: { filas: exportacion, validar: true, correspondencia_id: id },
    });
    expect(simulada.data).toMatchObject({
      validas: 2,
      errores: [],
      creadas: 0,
      correspondencia: { id, nombre: 'GMAO anterior', sin_usar: ['coste_hora'] },
    });

    const hecha = await s.api('POST', '/api/importar/activos', {
      as: jefe,
      body: { filas: exportacion, archivo: 'export.csv', correspondencia_id: id },
    });
    expect(hecha.data.creadas).toBe(2);
    const fichas = await s.db
      .prepare(
        `SELECT a.codigo, a.nombre, a.criticidad, c.codigo AS clase, u.nombre AS ubicacion FROM activos a
           JOIN tax_clases c ON c.id = a.clase_id JOIN ubicaciones u ON u.id = a.ubicacion_id
          WHERE a.codigo LIKE 'GM-%' ORDER BY a.codigo`,
      )
      .all();
    expect(fichas.results).toEqual([
      { codigo: 'GM-01', nombre: 'Fresadora vieja', criticidad: 'A', clase: 'TOR', ubicacion: 'Nave 1' },
      { codigo: 'GM-02', nombre: 'Torno viejo', criticidad: 'B', clase: 'TOR', ubicacion: 'Nave 1' },
    ]);
    const [carga] = (await s.api('GET', '/api/importar/historial', { as: jefe })).data;
    expect(carga).toMatchObject({ archivo: 'export.csv', creadas: 2, correspondencia: 'GMAO anterior' });
    const detalle = await s.db
      .prepare("SELECT detalle FROM auditoria WHERE accion = 'importacion.consolidar'")
      .first<string>('detalle');
    expect(detalle).toBe('2 activos desde export.csv con «GMAO anterior»');
    expect((await s.api('GET', '/api/importar/correspondencias', { as: jefe })).data[0]!.usada).toBe(1);
  });

  it('se cambia sin pisar el cambio de otra persona y, retirada, ya no se usa pero sigue en el historial', async () => {
    const { s, jefe, admin } = await escenario();
    const { id } = (await s.api('POST', '/api/importar/correspondencias', { as: jefe, body: correspondencia })).data;
    const cambio = { ...correspondencia, fijos: {}, version: 1 };
    const primero = await s.api('PUT', '/api/importar/correspondencias/{id}', {
      as: jefe,
      params: { id },
      body: cambio,
    });
    expect(primero.data).toEqual({ version: 2 });
    // La otra persona tenía abierta la versión 1.
    const segundo = await s.api('PUT', '/api/importar/correspondencias/{id}', {
      as: admin,
      params: { id },
      body: { ...cambio, nombre: 'Otro nombre' },
    });
    expect(segundo.status).toBe(409);
    expect((await s.api('GET', '/api/importar/correspondencias', { as: jefe })).data[0]).toMatchObject({
      nombre: 'GMAO anterior',
      fijos: {},
      version: 2,
    });

    expect(
      (await s.api('POST', '/api/importar/correspondencias/{id}/retirar', { as: jefe, params: { id } })).status,
    ).toBe(200);
    expect((await s.api('GET', '/api/importar/correspondencias', { as: jefe })).data).toEqual([]);
    const usarla = await s.api('POST', '/api/importar/activos', {
      as: jefe,
      body: { filas: exportacion, validar: true, correspondencia_id: id },
    });
    expect(usarla.status).toBe(404);
    // Retirada, el nombre queda libre para una nueva.
    expect((await s.api('POST', '/api/importar/correspondencias', { as: jefe, body: correspondencia })).status).toBe(
      201,
    );
    const apuntes = await s.db
      .prepare("SELECT detalle FROM auditoria WHERE accion = 'importacion.correspondencia' ORDER BY id")
      .all<{ detalle: string }>();
    expect(apuntes.results.map((a) => a.detalle)).toEqual([
      'Nueva «GMAO anterior»: 4 columnas',
      'Cambiada «GMAO anterior» (versión 2)',
      'Retirada «GMAO anterior»',
      'Nueva «GMAO anterior»: 4 columnas',
    ]);
  });

  it('es de su organización, de su tipo y de quien puede hacer esa carga', async () => {
    const { s, jefe, op } = await escenario();
    const { id } = (await s.api('POST', '/api/importar/correspondencias', { as: jefe, body: correspondencia })).data;
    // Sin permiso para cargar máquinas, ni se ven ni se crean.
    expect((await s.api('GET', '/api/importar/correspondencias', { as: op })).status).toBe(403);
    expect((await s.api('POST', '/api/importar/correspondencias', { as: op, body: correspondencia })).status).toBe(403);
    expect(
      (await s.api('POST', '/api/importar/correspondencias/{id}/retirar', { as: op, params: { id } })).status,
    ).toBe(403);
    // Otra organización no la ve ni la usa.
    const otra = await s.organizacion({ nombre: 'Otra planta', estado: 'activa' });
    const ajeno = await s.persona({ rol: 'responsable', organizacion_id: otra });
    expect((await s.api('GET', '/api/importar/correspondencias', { as: ajeno })).data).toEqual([]);
    const ajena = await s.api('POST', '/api/importar/activos', {
      as: ajeno,
      body: { filas: exportacion, validar: true, correspondencia_id: id },
    });
    expect(ajena.status).toBe(404);
    expect(
      (
        await s.api('PUT', '/api/importar/correspondencias/{id}', {
          as: ajeno,
          params: { id },
          body: { ...correspondencia, version: 1 },
        })
      ).status,
    ).toBe(404);
    // Una de máquinas no sirve para cargar repuestos.
    const repuestos = await s.api('POST', '/api/importar/repuestos', {
      as: jefe,
      body: { filas: [{ codigo: 'R-1' }], validar: true, correspondencia_id: id },
    });
    expect(repuestos.status).toBe(400);
    // Mismo nombre, columnas a campos que no existen o dos al mismo campo: no se guarda.
    expect((await s.api('POST', '/api/importar/correspondencias', { as: jefe, body: correspondencia })).status).toBe(
      409,
    );
    const mal = (columnas: Record<string, string>) =>
      s.api('POST', '/api/importar/correspondencias', {
        as: jefe,
        body: { ...correspondencia, nombre: 'Mal', columnas },
      });
    expect((await mal({ Equipo: 'familia' })).status).toBe(400);
    expect((await mal({ Equipo: 'codigo', Código: 'codigo' })).status).toBe(400);
    // Una versión que no es un número no pasa del servidor.
    const sinVersion = await s.request('PUT', `/api/importar/correspondencias/${String(id)}`, {
      as: jefe,
      body: { ...correspondencia, version: 'última' },
    });
    expect(sinVersion.status).toBe(400);
  });
});
