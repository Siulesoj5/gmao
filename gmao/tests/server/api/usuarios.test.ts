import { describe, expect, it } from 'vitest';
import { createTestServer, GOOD_PASSWORD } from '../support/server.ts';

describe('personas', () => {
  it('el administrador da de alta a un técnico de eléctrica con contraseña inicial', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const { status, data } = await s.api('POST', '/api/usuarios', {
      as: admin,
      body: {
        nombre: 'Marta',
        email: 'marta@taller.test',
        password: GOOD_PASSWORD,
        rol: 'tecnico',
        especialidad: 'electrica',
      },
    });
    expect(status).toBe(201);
    const lista = await s.api('GET', '/api/usuarios', { as: admin });
    expect(lista.data).toContainEqual(
      expect.objectContaining({ id: data.id, rol: 'tecnico', especialidad: 'electrica' }),
    );
    const fila = await s.db.prepare('SELECT debe_cambiar_contrasena FROM usuarios WHERE id = ?').bind(data.id).first();
    expect(fila).toEqual({ debe_cambiar_contrasena: 1 });
  });

  it('un email repetido no se puede dar de alta', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador', email: 'admin@taller.test' });
    const r = await s.request('POST', '/api/usuarios', {
      as: admin,
      body: { nombre: 'Otra', email: 'ADMIN@taller.test', password: GOOD_PASSWORD, rol: 'consulta' },
    });
    expect(r.status).toBe(409);
  });

  it('nadie más que el administrador gestiona personas', async () => {
    const s = createTestServer();
    for (const rol of ['responsable', 'tecnico', 'operador', 'consulta'] as const) {
      const p = await s.persona({ rol });
      expect((await s.request('GET', '/api/usuarios', { as: p })).status).toBe(403);
    }
  });

  it('al desactivar a alguien se le cierran las sesiones', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const p = await s.persona();
    expect((await s.request('GET', '/api/yo', { as: p })).status).toBe(200);
    await s.api('PATCH', '/api/usuarios/{id}', { as: admin, params: { id: p.id }, body: { activo: false } });
    expect((await s.request('GET', '/api/yo', { as: p })).status).toBe(401);
  });

  it('el administrador no puede quitarse su propio rol', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const r = await s.request('PATCH', `/api/usuarios/${admin.id}`, { as: admin, body: { rol: 'tecnico' } });
    expect(r.status).toBe(400);
  });

  it('cada persona recibe en /api/yo los permisos de su rol, para que la pantalla enseñe solo lo suyo', async () => {
    const s = createTestServer();
    const op = await s.persona({ rol: 'operador', especialidad: 'neumatica_hidraulica' });
    const { data } = await s.api('GET', '/api/yo', { as: op });
    expect(data).toMatchObject({ rol_nombre: 'Operador de máquina', especialidad: 'neumatica_hidraulica' });
    expect(data.permisos.sort()).toEqual([
      'activos.ver',
      'documentos.ver',
      'ordenes.avisar',
      'produccion.registrar',
      'sugerencias.enviar',
      'taxonomia.ver',
      'uso.registrar',
    ]);
  });
});

describe('a quién se puede asignar', () => {
  it('el responsable ve técnicos, responsables y administradores activos, pero no operadores ni consulta', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable', nombre: 'B Responsable' });
    await s.persona({ rol: 'tecnico', nombre: 'A Técnica', especialidad: 'electrica' });
    await s.persona({ rol: 'operador', nombre: 'C Operador' });
    await s.persona({ rol: 'consulta', nombre: 'D Consulta' });
    const { data } = await s.api('GET', '/api/asignables', { as: jefe });
    expect(data.map((p) => [p.nombre, p.especialidad])).toEqual([
      ['A Técnica', 'electrica'],
      ['B Responsable', ''],
    ]);
  });

  it('el técnico no planifica, así que no lo necesita', async () => {
    const s = createTestServer();
    const t = await s.persona({ rol: 'tecnico' });
    expect((await s.request('GET', '/api/asignables', { as: t })).status).toBe(403);
  });
});
