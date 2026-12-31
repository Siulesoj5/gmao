import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function preparar() {
  const s = createTestServer();
  const central = await s.persona({ rol: 'administrador', nombre: 'Admin central' });
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte', estado: 'activa' });
  const taller = await s.organizacion({ codigo: 'TALLER', nombre: 'Taller', padre_id: norte, estado: 'activa' });
  const adminNorte = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const operador = await s.persona({ rol: 'operador', organizacion_id: taller, nombre: 'Operador' });
  const tecnico = await s.persona({ rol: 'tecnico', organizacion_id: taller, nombre: 'Técnica' });
  const torno = await s.maquina({ codigo: 'TOR-T', organizacion_id: taller });
  return { s, central, norte, taller, adminNorte, operador, tecnico, torno };
}

describe('personalizar la interfaz por organización y perfil', () => {
  it('cada nivel oculta lo suyo, el perfil se suma y la persona lo recibe al entrar', async () => {
    const { s, central, norte, taller, adminNorte, operador, tecnico } = await preparar();
    const poner = (
      as: typeof central,
      id: number,
      body: { perfil?: string; ocultas: string[]; inicio?: string | null },
    ) => s.request('PUT', `/api/organizaciones/${String(id)}/interfaz`, { as, body });
    // Global: la central oculta los costes a todas.
    expect((await poner(central, 1, { ocultas: ['/costes'] })).status).toBe(200);
    // La planta, a sus operadores, los indicadores, y les abre en órdenes.
    expect(
      (await poner(adminNorte, norte, { perfil: 'operador', ocultas: ['/indicadores'], inicio: '/ordenes' })).status,
    ).toBe(200);
    // La unidad, a todos, los proyectos.
    expect((await poner(adminNorte, taller, { ocultas: ['/proyectos'] })).status).toBe(200);

    const op = (await s.api('GET', '/api/yo', { as: operador })).data.interfaz;
    expect({ ...op, ocultas: [...op.ocultas].sort() }).toEqual({
      ocultas: ['/costes', '/indicadores', '/proyectos'],
      inicio: '/ordenes',
    });
    const tec = (await s.api('GET', '/api/yo', { as: tecnico })).data.interfaz;
    expect({ ...tec, ocultas: [...tec.ocultas].sort() }).toEqual({ ocultas: ['/costes', '/proyectos'], inicio: null });

    // La planta ve lo suyo y lo que le viene de arriba, que no puede quitar.
    const vista = await s.api('GET', '/api/organizaciones/{id}/interfaz', { as: adminNorte, params: { id: taller } });
    const todos = vista.data.find((x) => x.perfil === '')!;
    expect(todos.propio.ocultas).toEqual(['/proyectos']);
    expect(todos.heredado.ocultas).toEqual(['/costes']);
    const deOperador = vista.data.find((x) => x.perfil === 'operador')!;
    expect([...deOperador.heredado.ocultas].sort()).toEqual(['/costes', '/indicadores']);
    expect(deOperador.heredado.inicio).toBe('/ordenes');

    // Guardarlo vacío lo quita.
    await poner(adminNorte, taller, { ocultas: [] });
    expect((await s.api('GET', '/api/yo', { as: tecnico })).data.interfaz.ocultas).toEqual(['/costes']);
    const apuntes = await s.db
      .prepare("SELECT detalle FROM auditoria WHERE accion = 'organizacion.interfaz' ORDER BY id")
      .all<{ detalle: string }>();
    expect(apuntes.results.map((a) => a.detalle)).toEqual([
      'Todos: oculta /costes',
      'Perfil operador: oculta /indicadores; abre en /ordenes',
      'Todos: oculta /proyectos',
      'Todos: no oculta nada',
    ]);
  });

  it('ocultar una pantalla no quita ningún permiso: el servidor decide igual', async () => {
    const { s, adminNorte, norte, operador, torno } = await preparar();
    await s.request('PUT', `/api/organizaciones/${String(norte)}/interfaz`, {
      as: adminNorte,
      body: { perfil: 'operador', ocultas: ['/ordenes'] },
    });
    const yo = (await s.api('GET', '/api/yo', { as: operador })).data;
    expect(yo.interfaz.ocultas).toContain('/ordenes');
    expect(yo.permisos).toContain('ordenes.avisar');
    const aviso = await s.request('POST', '/api/ordenes', {
      as: operador,
      body: { activo_id: torno, titulo: 'Gotea aceite', tipo: 'correctiva', prioridad: 2 },
    });
    expect(aviso.status).toBe(201);
  });

  it('solo quien administra la organización, y con pantallas que existen', async () => {
    const { s, norte, taller, operador, adminNorte } = await preparar();
    const otra = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur', estado: 'activa' });
    const poner = (as: typeof operador, id: number, body: Record<string, unknown>) =>
      s.request('PUT', `/api/organizaciones/${String(id)}/interfaz`, { as, body });
    expect((await poner(operador, taller, { ocultas: ['/costes'] })).status).toBe(404);
    expect((await poner(adminNorte, otra, { ocultas: ['/costes'] })).status).toBe(404);
    expect((await s.request('GET', `/api/organizaciones/${String(otra)}/interfaz`, { as: adminNorte })).status).toBe(
      404,
    );
    expect((await poner(adminNorte, norte, { ocultas: ['/no-existe'] })).status).toBe(400);
    expect((await poner(adminNorte, norte, { ocultas: ['/'] })).status).toBe(400);
    expect((await poner(adminNorte, norte, { perfil: 'soporte', ocultas: [] })).status).toBe(400);
    expect((await poner(adminNorte, norte, { ocultas: ['/costes'], inicio: '/costes' })).status).toBe(400);
  });
});
