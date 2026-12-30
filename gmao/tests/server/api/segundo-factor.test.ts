import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deBase32, hotp, pasoDe, SEGUNDOS_PASO } from '../../../apps/server/src/features/sesion/domain/totp.ts';
import { cookieFrom, createTestServer, GOOD_PASSWORD, type TestServer } from '../support/server.ts';

type Persona = Awaited<ReturnType<TestServer['persona']>>;

/** El código que enseñaría la aplicación. `mas`: el del paso siguiente, porque cada uno vale una sola vez. */
const codigoDe = (secreto: string, mas = 0) => hotp(deBase32(secreto), pasoDe(Date.now()) + mas);

// El reloj se para a mitad de un paso: si no, el paso puede cambiar entre calcular un código y enviarlo.
beforeEach(() => {
  const paso = SEGUNDOS_PASO * 1000;
  vi.useFakeTimers({ toFake: ['Date'], now: Math.floor(Date.now() / paso) * paso + paso / 2 });
});
afterEach(() => void vi.useRealTimers());

async function entrar(s: TestServer, p: Persona): Promise<string> {
  const r = await s.request('POST', '/api/entrar', { body: { email: p.email, password: p.password } });
  expect(r.status).toBe(200);
  return cookieFrom(r, 'gmao_sesion');
}

/** Activa el segundo factor de alguien desde su sesión, como en la pantalla. */
async function activar(s: TestServer, cookie: string) {
  const alta = await s.api('POST', '/api/yo/segundo-factor/preparar', { cookie, body: { password: GOOD_PASSWORD } });
  expect(alta.status).toBe(200);
  const r = await s.api('POST', '/api/yo/segundo-factor/confirmar', {
    cookie,
    body: { codigo: await codigoDe(alta.data.secreto, -1) },
  });
  expect(r.status).toBe(200);
  return { secreto: alta.data.secreto, codigos: r.data.codigos };
}

const acciones = async (s: TestServer) =>
  (await s.db.prepare('SELECT accion FROM auditoria ORDER BY id').all<{ accion: string }>()).results.map(
    (x) => x.accion,
  );

describe('segundo factor', () => {
  it('quien administra no puede hacer nada hasta configurarlo; después, sí', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    await s.db.prepare('DELETE FROM segundo_factor').run();
    const cookie = await entrar(s, admin);
    expect((await s.api('GET', '/api/yo', { cookie })).data.segundo_factor).toBe('por_configurar');
    expect((await s.request('GET', '/api/usuarios', { cookie })).status).toBe(403);
    const { codigos } = await activar(s, cookie);
    expect(new Set(codigos).size).toBe(10);
    expect((await s.api('GET', '/api/yo', { cookie })).data.segundo_factor).toBe('activo');
    expect((await s.request('GET', '/api/usuarios', { cookie })).status).toBe(200);
    // La otra sesión que tenía abierta se ha cerrado.
    expect((await s.request('GET', '/api/yo', { as: admin })).status).toBe(401);
    expect(await acciones(s)).toContain('segundo_factor.alta');
  });

  it('con la contraseña sola no se ve nada: hace falta el código, y cada código vale una vez', async () => {
    const s = createTestServer();
    const tec = await s.persona({ rol: 'tecnico' });
    const { secreto } = await activar(s, tec.cookie);
    const cookie = await entrar(s, tec);
    const yo = await s.api('GET', '/api/yo', { cookie });
    expect(yo.data).toMatchObject({
      segundo_factor: 'pendiente',
      permisos: [],
      organizacion: null,
      organizaciones: [],
    });
    expect((await s.request('GET', '/api/ordenes', { cookie })).status).toBe(403);
    expect(
      (await s.request('POST', '/api/yo/segundo-factor/preparar', { cookie, body: { password: tec.password } })).status,
    ).toBe(403);
    const codigo = await codigoDe(secreto);
    const mal = codigo === '000000' ? '000001' : '000000';
    expect((await s.api('POST', '/api/entrar/segundo-factor', { cookie, body: { codigo: mal } })).status).toBe(400);
    expect((await s.api('POST', '/api/entrar/segundo-factor', { cookie, body: { codigo } })).status).toBe(200);
    expect((await s.request('GET', '/api/ordenes', { cookie })).status).toBe(200);
    // El mismo código, en otra sesión, ya no vale.
    const otra = await entrar(s, tec);
    expect((await s.api('POST', '/api/entrar/segundo-factor', { cookie: otra, body: { codigo } })).status).toBe(400);
  });

  it('un código de recuperación entra una sola vez, y el de otra persona no vale', async () => {
    const s = createTestServer();
    const ana = await s.persona({ rol: 'tecnico' });
    const luis = await s.persona({ rol: 'tecnico' });
    const { codigos } = await activar(s, ana.cookie);
    await activar(s, luis.cookie);
    const deLuis = await entrar(s, luis);
    const probar = (cookie: string) =>
      s.api('POST', '/api/entrar/segundo-factor', { cookie, body: { codigo: codigos[0]!.toLowerCase() } });
    expect((await probar(deLuis)).status).toBe(400);
    const cookie = await entrar(s, ana);
    expect((await probar(cookie)).status).toBe(200);
    expect((await s.api('GET', '/api/yo/segundo-factor', { cookie })).data.codigos_recuperacion).toBe(9);
    expect((await probar(await entrar(s, ana))).status).toBe(400);
  });

  it('tras 5 códigos fallidos no vale ni el bueno', async () => {
    const s = createTestServer();
    const tec = await s.persona({ rol: 'tecnico' });
    const { secreto } = await activar(s, tec.cookie);
    const cookie = await entrar(s, tec);
    const probar = (codigo: string) => s.api('POST', '/api/entrar/segundo-factor', { cookie, body: { codigo } });
    for (let i = 0; i < 5; i++) expect((await probar('no-es')).status).toBe(400);
    expect((await probar(await codigoDe(secreto))).status).toBe(429);
  });

  it('cambiar de móvil pide el código de ahora, y el de antes vale hasta confirmar el nuevo', async () => {
    const s = createTestServer();
    const tec = await s.persona({ rol: 'tecnico' });
    const { secreto } = await activar(s, tec.cookie);
    const preparar = (codigo?: string) =>
      s.api('POST', '/api/yo/segundo-factor/preparar', { as: tec, body: { password: tec.password, codigo } });
    expect((await preparar()).status).toBe(400);
    const nuevo = await preparar(await codigoDe(secreto));
    expect(nuevo.status).toBe(200);
    const cookie = await entrar(s, tec);
    const con = async (x: string, mas: number) =>
      (await s.api('POST', '/api/entrar/segundo-factor', { cookie, body: { codigo: await codigoDe(x, mas) } })).status;
    expect(await con(nuevo.data.secreto, 1)).toBe(400);
    expect(await con(secreto, 1)).toBe(200);
  });

  it('quien no administra lo puede quitar; quien administra, no', async () => {
    const s = createTestServer();
    const tec = await s.persona({ rol: 'tecnico' });
    await activar(s, tec.cookie);
    expect((await s.api('DELETE', '/api/yo/segundo-factor', { as: tec })).status).toBe(200);
    expect((await s.api('GET', '/api/yo', { as: tec })).data.segundo_factor).toBe('no_usa');
    const admin = await s.persona({ rol: 'administrador' });
    expect((await s.api('DELETE', '/api/yo/segundo-factor', { as: admin })).status).toBe(403);
  });

  it('la organización lo puede pedir a todas las personas', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const tec = await s.persona({ rol: 'tecnico' });
    const r = await s.request('PUT', '/api/organizaciones/1/configuracion', {
      as: admin,
      body: { ajustes: { segundo_factor_para_todos: '1' }, motivo: 'Política de acceso' },
    });
    expect(r.status).toBe(200);
    expect((await s.api('GET', '/api/yo', { as: tec })).data.segundo_factor).toBe('por_configurar');
    expect((await s.request('GET', '/api/ordenes', { as: tec })).status).toBe(403);
  });

  it('quien administra lo restablece con un motivo; nadie se lo restablece a sí mismo', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const tec = await s.persona({ rol: 'tecnico' });
    await activar(s, tec.cookie);
    const restablecer = (id: number, motivo: string, as = admin) =>
      s.api('POST', '/api/usuarios/{id}/segundo-factor/restablecer', { as, params: { id }, body: { motivo } });
    expect((await restablecer(tec.id, '')).status).toBe(400);
    expect((await restablecer(admin.id, 'Lo perdí')).status).toBe(400);
    expect((await restablecer(admin.id, 'Lo perdió', tec)).status).toBe(403);
    expect((await restablecer(tec.id, 'Ha perdido el móvil')).status).toBe(200);
    expect((await s.request('GET', '/api/yo', { as: tec })).status).toBe(401);
    const cookie = await entrar(s, tec);
    expect((await s.api('GET', '/api/yo', { cookie })).data.segundo_factor).toBe('no_usa');
    const quedan = await s.db.prepare('SELECT COUNT(*) AS n FROM codigos_recuperacion').first<{ n: number }>();
    expect(quedan?.n).toBe(0);
  });

  it('con la contraseña que le ha puesto un administrador, primero el código y luego cambiarla', async () => {
    const s = createTestServer();
    const tec = await s.persona({ rol: 'tecnico' });
    const { secreto } = await activar(s, tec.cookie);
    await s.db.prepare('UPDATE usuarios SET debe_cambiar_contrasena = 1 WHERE id = ?').bind(tec.id).run();
    const cookie = await entrar(s, tec);
    const nueva = { password: 'Husillo-a-bolas-2027' };
    expect((await s.api('POST', '/api/yo/contrasena', { cookie, body: nueva })).status).toBe(403);
    const codigo = await codigoDe(secreto);
    expect((await s.api('POST', '/api/entrar/segundo-factor', { cookie, body: { codigo } })).status).toBe(200);
    expect((await s.api('POST', '/api/yo/contrasena', { cookie, body: nueva })).status).toBe(200);
    // Las demás sesiones se cierran al cambiar la contraseña.
    expect((await s.request('GET', '/api/yo', { as: tec })).status).toBe(401);
  });

  it('el secreto se guarda cifrado si la instalación tiene clave', async () => {
    const s = createTestServer({ env: { CLAVE_SECRETOS: 'clave de la instalación' } });
    const tec = await s.persona({ rol: 'tecnico' });
    const { secreto } = await activar(s, tec.cookie);
    const f = await s.db.prepare('SELECT secreto FROM segundo_factor').first<{ secreto: string }>();
    expect(f?.secreto).toMatch(/^gcm1:/);
    expect(f?.secreto).not.toContain(secreto);
    const cookie = await entrar(s, tec);
    const codigo = await codigoDe(secreto);
    expect((await s.api('POST', '/api/entrar/segundo-factor', { cookie, body: { codigo } })).status).toBe(200);
  });
});

describe('operaciones sensibles', () => {
  it('una sesión abierta no basta: hay que haber confirmado quién se es hace poco', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    await s.db.prepare('DELETE FROM segundo_factor').run();
    const { secreto } = await activar(s, admin.cookie);
    const tec = await s.persona({ rol: 'tecnico' });
    await s.db.prepare("UPDATE sesiones SET verificada = datetime('now', '-11 minutes')").run();
    const dar = () =>
      s.request('PUT', `/api/usuarios/${tec.id}/permisos`, {
        as: admin,
        body: { permisos: [{ permiso: 'costes.ver', concedido: true }] },
      });
    expect((await dar()).status).toBe(428);
    const propios = await s.db.prepare('SELECT COUNT(*) AS n FROM usuario_permisos').first<{ n: number }>();
    expect(propios?.n).toBe(0);
    // Con segundo factor, la contraseña no sirve para confirmar.
    const conClave = await s.api('POST', '/api/yo/verificar', { as: admin, body: { password: admin.password } });
    expect(conClave.status).toBe(400);
    const codigo = await codigoDe(secreto);
    expect((await s.api('POST', '/api/yo/verificar', { as: admin, body: { codigo } })).status).toBe(200);
    expect((await dar()).status).toBe(200);
  });

  it('sin segundo factor se confirma con la contraseña', async () => {
    const s = createTestServer();
    const jefa = await s.persona({ rol: 'responsable' });
    const otra = await s.persona({ rol: 'tecnico' });
    await s.db.prepare('UPDATE sesiones SET verificada = NULL').run();
    const hasta = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const delegar = () =>
      s.request('POST', '/api/delegaciones', {
        as: jefa,
        body: { beneficiario_id: otra.id, permisos: ['ordenes.planificar'], motivo: 'Vacaciones', hasta },
      });
    expect((await delegar()).status).toBe(428);
    const mal = await s.api('POST', '/api/yo/verificar', { as: jefa, body: { password: 'no-es' } });
    expect(mal.status).toBe(400);
    const bien = await s.api('POST', '/api/yo/verificar', { as: jefa, body: { password: jefa.password } });
    expect(bien.status).toBe(200);
    expect((await delegar()).status).toBe(201);
  });
});

describe('sesión sin usar', () => {
  it('se cierra al pasar el tiempo de la organización, y queda apuntado', async () => {
    const s = createTestServer();
    const tec = await s.persona({ rol: 'tecnico' });
    await s.db.prepare("UPDATE sesiones SET ultima_actividad = datetime('now', '-479 minutes')").run();
    expect((await s.request('GET', '/api/ordenes', { as: tec })).status).toBe(200);
    await s.settle();
    await s.db.prepare("UPDATE sesiones SET ultima_actividad = datetime('now', '-16 minutes')").run();
    expect((await s.request('GET', '/api/ordenes', { as: tec })).status).toBe(200);
    await s.settle();
    await s.db
      .prepare(
        "INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'minutos_inactividad', '15')",
      )
      .run();
    await s.db.prepare("UPDATE sesiones SET ultima_actividad = datetime('now', '-16 minutes')").run();
    expect((await s.request('GET', '/api/ordenes', { as: tec })).status).toBe(401);
    const abiertas = await s.db.prepare('SELECT COUNT(*) AS n FROM sesiones').first<{ n: number }>();
    expect(abiertas?.n).toBe(0);
    expect(await acciones(s)).toContain('sesion.inactividad');
  });

  it('usar el programa la mantiene; que la pantalla mire sola los avisos, no', async () => {
    const s = createTestServer();
    const tec = await s.persona({ rol: 'tecnico' });
    const actividad = async () =>
      (await s.db.prepare('SELECT ultima_actividad AS u FROM sesiones').first<{ u: string }>())!.u;
    await s.db.prepare("UPDATE sesiones SET ultima_actividad = datetime('now', '-5 minutes')").run();
    const previa = await actividad();
    await s.request('GET', '/api/notificaciones', { as: tec });
    await s.settle();
    expect(await actividad()).toBe(previa);
    await s.request('GET', '/api/ordenes', { as: tec });
    await s.settle();
    expect((await actividad()) > previa).toBe(true);
  });
});
