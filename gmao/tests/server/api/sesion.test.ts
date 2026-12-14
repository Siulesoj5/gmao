import { describe, expect, it } from 'vitest';
import { cookieFrom, createTestServer, GOOD_PASSWORD } from '../support/server.ts';

describe('primer arranque', () => {
  it('sin nadie dado de alta pide la primera cuenta, que es administradora', async () => {
    const s = createTestServer();
    expect((await s.api('GET', '/api/estado-inicial')).data).toEqual({ necesitaPrimeraCuenta: true });
    const res = await s.request('POST', '/api/primera-cuenta', {
      body: { nombre: 'Responsable del taller', email: 'admin@taller.test', password: GOOD_PASSWORD },
    });
    expect(res.status).toBe(200);
    const cookie = cookieFrom(res, 'gmao_sesion');
    const yo = await s.api('GET', '/api/yo', { cookie });
    expect(yo.data).toMatchObject({ rol: 'administrador', rol_nombre: 'Administrador' });
    expect((await s.api('GET', '/api/estado-inicial')).data).toEqual({ necesitaPrimeraCuenta: false });
  });

  it('cuando ya hay alguien, no se puede volver a crear la primera cuenta', async () => {
    const s = createTestServer();
    await s.persona({ rol: 'administrador' });
    const res = await s.request('POST', '/api/primera-cuenta', {
      body: { nombre: 'Intruso', email: 'x@taller.test', password: GOOD_PASSWORD },
    });
    expect(res.status).toBe(403);
  });
});

describe('entrar y salir', () => {
  it('entra con email y contraseña, y al salir la cookie deja de valer', async () => {
    const s = createTestServer();
    const p = await s.persona({ email: 'tecnica@taller.test', rol: 'tecnico' });
    const res = await s.request('POST', '/api/entrar', {
      body: { email: 'Tecnica@Taller.test', password: p.password },
    });
    expect(res.status).toBe(200);
    const cookie = cookieFrom(res, 'gmao_sesion');
    expect((await s.request('GET', '/api/yo', { cookie })).status).toBe(200);
    await s.request('POST', '/api/salir', { cookie });
    expect((await s.request('GET', '/api/yo', { cookie })).status).toBe(401);
  });

  it('sin sesión, todo lo que no es público responde 401', async () => {
    const s = createTestServer();
    expect((await s.request('GET', '/api/ordenes')).status).toBe(401);
    expect((await s.request('GET', '/api/salud')).status).toBe(200);
  });

  it('tras 5 intentos fallidos no deja entrar ni con la contraseña buena', async () => {
    const s = createTestServer();
    const p = await s.persona();
    for (let i = 0; i < 5; i++) {
      const r = await s.request('POST', '/api/entrar', { body: { email: p.email, password: 'mala-contraseña' } });
      expect(r.status).toBe(401);
    }
    const r = await s.request('POST', '/api/entrar', { body: { email: p.email, password: p.password } });
    expect(r.status).toBe(429);
  });

  it('con la contraseña inicial solo puede cambiarla; después ya puede trabajar', async () => {
    const s = createTestServer();
    const p = await s.persona({ debe_cambiar_contrasena: 1, nombre: 'Luis Gil' });
    expect((await s.request('GET', '/api/ordenes', { as: p })).status).toBe(403);
    const r = await s.api('POST', '/api/yo/contrasena', { as: p, body: { password: 'Husillo-a-bolas-2027' } });
    expect(r.status).toBe(200);
    expect((await s.request('GET', '/api/ordenes', { as: p })).status).toBe(200);
  });
});

describe('ver como otra persona', () => {
  it('el administrador ve lo que ve un operador, pero no puede cambiar nada', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const operador = await s.persona({ rol: 'operador' });
    const res = await s.request('POST', '/api/ver-como', { as: admin, body: { usuario_id: operador.id } });
    expect(res.status).toBe(200);
    const cookie = `${admin.cookie}; ${cookieFrom(res, 'gmao_ver_como')}`;
    const yo = await s.api('GET', '/api/yo', { cookie });
    expect(yo.data).toMatchObject({ id: operador.id, rol: 'operador', viendo_por: { id: admin.id } });
    const maquina = await s.maquina();
    const aviso = await s.request('POST', '/api/ordenes', { cookie, body: { activo_id: maquina, titulo: 'Ruido' } });
    expect(aviso.status).toBe(403);
  });

  it('solo un administrador puede usarlo', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const otro = await s.persona();
    expect((await s.request('POST', '/api/ver-como', { as: jefe, body: { usuario_id: otro.id } })).status).toBe(403);
  });
});
