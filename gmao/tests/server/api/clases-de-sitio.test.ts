import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const poner = (nombre: string, tipo?: string, padre_id: number | null = null) =>
    s.request('POST', '/api/ubicaciones', { as: admin, body: { nombre, padre_id, tipo } });
  const id = async (r: Promise<Response>) => ((await (await r).json()) as { id: number }).id;
  const cambiar = (sitio: number, body: object) => s.request('PUT', `/api/ubicaciones/${sitio}`, { as: admin, body });
  return { s, admin, poner, id, cambiar };
}

describe('clases de sitio', () => {
  it('una nave no cabe en una línea, aunque haya en medio sitios que no dicen qué son', async () => {
    const t = await taller();
    const linea = await t.id(t.poner('Línea 1', 'linea'));
    expect((await t.poner('Nave 1', 'edificio', linea)).status).toBe(400);
    const sin = await t.id(t.poner('Rincón', undefined, linea));
    expect((await t.poner('Nave 1', 'edificio', sin)).status).toBe(400);
    expect((await t.poner('Célula 1', 'celula', sin)).status).toBe(201);
    expect((await t.poner('X', 'inventada')).status).toBe(400);
    // Dos de la misma clase, sí.
    const zona = await t.id(t.poner('Zona A', 'zona'));
    expect((await t.poner('Zona A1', 'zona', zona)).status).toBe(201);
    // Al cambiarlo se mira también lo que cuelga de él.
    expect((await t.cambiar(linea, { nombre: 'Línea 1', tipo: 'puesto' })).status).toBe(400);
    expect((await t.cambiar(linea, { nombre: 'Línea 1', tipo: 'zona' })).status).toBe(200);
  });

  it('quien no dice nada de la clase no la borra', async () => {
    const t = await taller();
    const nave = await t.id(t.poner('Nave', 'edificio'));
    expect((await t.cambiar(nave, { nombre: 'Nave 1' })).status).toBe(200);
    const lista = (await t.s.api('GET', '/api/ubicaciones', { as: t.admin })).data;
    expect(lista[0]).toMatchObject({ nombre: 'Nave 1', tipo: 'edificio' });
  });

  it('cada organización añade las suyas, y las que deja de usar se quedan donde estaban', async () => {
    const t = await taller();
    const clase = (b: object) => t.s.request('POST', '/api/ubicaciones/clases', { as: t.admin, body: b });
    const muelle = await t.id(clase({ codigo: 'MUELLE', nombre: 'Muelle', nivel: 40 }));
    expect((await clase({ codigo: 'MUELLE2', nombre: 'muelle', nivel: 40 })).status).toBe(409);
    expect((await clase({ codigo: 'M3', nombre: 'Otro', nivel: 0 })).status).toBe(400);
    const sitio = await t.id(t.poner('Muelle 1', 'MUELLE'));
    await t.s.api('PUT', '/api/ubicaciones/clases/{id}', {
      ...{ as: t.admin, params: { id: muelle }, body: { activo: false } },
    });
    expect((await t.poner('Muelle 2', 'MUELLE')).status).toBe(400);
    expect((await t.cambiar(sitio, { nombre: 'Muelle norte', tipo: 'MUELLE' })).status).toBe(200);
    const ajeno = await t.s.persona({ rol: 'administrador', organizacion_id: await t.s.organizacion() });
    const otras = (await t.s.api('GET', '/api/ubicaciones/clases', { as: ajeno })).data;
    expect(otras.some((k) => k.codigo === 'MUELLE')).toBe(false);
  });
});

describe('números de una máquina en otros sitios', () => {
  it('se la encuentra por ellos y el mismo no vale para dos', async () => {
    const t = await taller();
    const [a, b] = [await t.s.maquina({ codigo: 'TOR-01' }), await t.s.maquina({ codigo: 'TOR-02' })];
    const poner = (id: number, body: object) =>
      t.s.request('POST', `/api/activos/${id}/externos`, { as: t.admin, body });
    expect((await poner(a, { tipo: 'erp', origen: 'SAP', valor: 'EQ-77812' })).status).toBe(201);
    const r = await poner(b, { tipo: 'erp', origen: 'sap', valor: 'eq-77812' });
    expect(r.status).toBe(409);
    expect(((await r.json()) as { error: string }).error).toContain('TOR-01');
    expect((await poner(b, { tipo: 'inventario', valor: 'EQ-77812' })).status).toBe(201);
    expect((await poner(b, { tipo: 'otro', valor: '' })).status).toBe(400);
    const buscar = async () => (await t.s.request('GET', '/api/busqueda?q=77812', { as: t.admin })).text();
    expect(await buscar()).toContain('TOR-01');
    const [x] = (await t.s.api('GET', '/api/activos/{id}/externos', { as: t.admin, params: { id: a } })).data;
    expect(x).toMatchObject({ tipo: 'erp', origen: 'SAP', valor: 'EQ-77812' });
    const quitar = () => t.s.request('DELETE', `/api/activos/${a}/externos/${x!.id}`, { as: t.admin });
    expect((await quitar()).status).toBe(200);
    expect((await quitar()).status).toBe(404);
    expect(await buscar()).not.toContain('TOR-01');
  });
});
