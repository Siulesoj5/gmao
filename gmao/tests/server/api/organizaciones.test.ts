import { describe, expect, it } from 'vitest';
import { cookieFrom, createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * Grupo (1, la de las migraciones) con dos plantas que cuelgan de él. El administrador es del grupo; cada planta
 * tiene su responsable y su máquina.
 */
async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const jefaNorte = await s.persona({ rol: 'responsable', organizacion_id: norte });
  const jefeSur = await s.persona({ rol: 'responsable', organizacion_id: sur });
  const tornoNorte = await s.maquina({ codigo: 'TOR-N', organizacion_id: norte });
  const tornoSur = await s.maquina({ codigo: 'TOR-S', organizacion_id: sur });
  return { s, admin, norte, sur, jefaNorte, jefeSur, tornoNorte, tornoSur };
}

type S = Awaited<ReturnType<typeof preparar>>['s'];

/** Cambia de organización y devuelve la cookie con la que seguir trabajando allí. */
async function entrarEn(s: S, p: PersonaDePrueba, organizacion_id: number): Promise<string> {
  const res = await s.request('PUT', '/api/organizacion-activa', { as: p, body: { organizacion_id } });
  expect(res.status).toBe(200);
  return `${p.cookie}; ${cookieFrom(res, 'gmao_organizacion')}`;
}

describe('datos aislados por organización', () => {
  it('cada planta ve solo sus máquinas y sus órdenes', async () => {
    const { s, jefaNorte, jefeSur, tornoNorte, tornoSur } = await preparar();
    const n = await s.api('GET', '/api/activos', { as: jefaNorte });
    expect(n.data.map((a) => a.codigo)).toEqual(['TOR-N']);
    const ver = await s.request('GET', `/api/activos/${tornoSur}`, { as: jefaNorte });
    expect(ver.status).toBe(404);
    const o = await s.request('POST', '/api/ordenes', {
      as: jefaNorte,
      body: { activo_id: tornoSur, titulo: 'Intento', tipo: 'correctiva', prioridad: 3 },
    });
    expect(o.status).toBe(404);
    await s.api('POST', '/api/ordenes', {
      as: jefeSur,
      body: { activo_id: tornoSur, titulo: 'Fuga', tipo: 'correctiva', prioridad: 3 },
    });
    expect((await s.api('GET', '/api/ordenes', { as: jefaNorte })).data).toHaveLength(0);
    expect((await s.api('GET', '/api/ordenes', { as: jefeSur })).data).toHaveLength(1);
    expect((await s.api('GET', '/api/activos/{id}', { as: jefaNorte, params: { id: tornoNorte } })).status).toBe(200);
  });

  it('las personas de otra planta no aparecen ni se pueden asignar', async () => {
    const { s, jefaNorte, jefeSur, tornoNorte } = await preparar();
    const personas = await s.api('GET', '/api/usuarios', { as: jefaNorte });
    expect(personas.status).toBe(403); // el responsable no gestiona personas
    const asignables = await s.api('GET', '/api/asignables', { as: jefaNorte });
    expect(asignables.data.map((p) => p.id)).not.toContain(jefeSur.id);
    const o = await s.request('POST', '/api/ordenes', {
      as: jefaNorte,
      body: { activo_id: tornoNorte, titulo: 'Ruido', tipo: 'correctiva', prioridad: 3, asignado_id: jefeSur.id },
    });
    expect(o.status).toBe(400);
  });

  it('quien es del grupo cambia de planta y trabaja en ella; la cookie no abre una que no le toca', async () => {
    const { s, admin, norte, sur, jefaNorte } = await preparar();
    const yo = await s.api('GET', '/api/yo', { as: admin });
    expect(yo.data.organizaciones.map((o) => o.nombre)).toEqual(expect.arrayContaining(['Planta Norte', 'Planta Sur']));
    const cookie = await entrarEn(s, admin, sur);
    expect((await s.api('GET', '/api/activos', { cookie })).data.map((a) => a.codigo)).toEqual(['TOR-S']);
    const res = await s.request('PUT', '/api/organizacion-activa', { as: jefaNorte, body: { organizacion_id: sur } });
    expect(res.status).toBe(404);
    // Aunque se fuerce la cookie, se queda en la suya.
    const forzada = `${jefaNorte.cookie}; gmao_organizacion=${sur}`;
    expect((await s.api('GET', '/api/yo', { cookie: forzada })).data.organizacion?.id).toBe(norte);
  });
});

describe('estados y configuración', () => {
  it('una organización suspendida se puede mirar pero no cambiar', async () => {
    const { s, admin, norte, jefaNorte, tornoNorte } = await preparar();
    const r = await s.api('POST', '/api/organizaciones/{id}/estado', {
      as: admin,
      params: { id: norte },
      body: { estado: 'suspendida', motivo: 'Incidencia' },
    });
    expect(r.data).toEqual({ ok: true, estado: 'suspendida' });
    expect((await s.api('GET', '/api/activos', { as: jefaNorte })).status).toBe(200);
    const o = await s.request('POST', '/api/ordenes', {
      as: jefaNorte,
      body: { activo_id: tornoNorte, titulo: 'Ruido', tipo: 'correctiva', prioridad: 3 },
    });
    expect(o.status).toBe(403);
    expect((await s.api('GET', '/api/yo', { as: jefaNorte })).data.organizacion?.solo_lectura).toBe(true);
    const mal = await s.request('POST', `/api/organizaciones/${norte}/estado`, {
      as: admin,
      body: { estado: 'eliminada' },
    });
    expect(mal.status).toBe(409); // de suspendida no se elimina directamente
    const audit = await s.api('GET', '/api/organizaciones/{id}/auditoria', { as: admin, params: { id: norte } });
    expect(audit.data[0]).toMatchObject({ accion: 'organizacion.estado', detalle: 'activa → suspendida: Incidencia' });
  });

  it('en alta solo entra quien la administra; al eliminarla se borran los datos personales', async () => {
    const { s, admin } = await preparar();
    const nueva = await s.api('POST', '/api/organizaciones', {
      as: admin,
      body: { codigo: 'este', nombre: 'Planta Este', nivel: 'PLANTA', padre_id: 1 },
    });
    expect(nueva.status).toBe(201);
    const id = nueva.data.id;
    const gente = await s.persona({ rol: 'tecnico', organizacion_id: id, nombre: 'Ana Pérez' });
    expect((await s.api('GET', '/api/yo', { as: gente })).data.organizacion).toBeNull();
    await s.api('POST', '/api/organizaciones/{id}/estado', {
      as: admin,
      params: { id },
      body: { estado: 'eliminada', motivo: 'Alta por error' },
    });
    const fila = await s.db.prepare('SELECT nombre, email, activo FROM usuarios WHERE id = ?').bind(gente.id).first();
    expect(fila).toEqual({
      nombre: 'Persona eliminada',
      email: `eliminada-${gente.id}@organizacion.invalid`,
      activo: 0,
    });
    expect((await s.request('GET', '/api/yo', { as: gente })).status).toBe(401);
  });

  it('nadie elimina la organización a la que pertenece', async () => {
    const { s, admin } = await preparar();
    const r = await s.request('POST', '/api/organizaciones/1/estado', {
      as: admin,
      body: { estado: 'suspendida', motivo: 'Prueba' },
    });
    expect(r.status).toBe(200);
    // La 1 está ahora suspendida: la administración sigue funcionando.
    await s.api('POST', '/api/organizaciones/{id}/estado', {
      as: admin,
      params: { id: 1 },
      body: { estado: 'baja', motivo: 'Prueba' },
    });
    await s.api('POST', '/api/organizaciones/{id}/estado', {
      as: admin,
      params: { id: 1 },
      body: { estado: 'archivada', motivo: 'Prueba' },
    });
    const e = await s.request('POST', '/api/organizaciones/1/estado', {
      as: admin,
      body: { estado: 'eliminada', motivo: 'Prueba' },
    });
    expect(e.status).toBe(409);
  });

  it('módulos y ajustes se heredan del grupo y se pueden cambiar en cada planta', async () => {
    const { s, admin, norte, jefaNorte } = await preparar();
    await s.api('PUT', '/api/organizaciones/{id}/configuracion', {
      as: admin,
      params: { id: 1 },
      body: { modulos: { almacen: false }, ajustes: { moneda: 'USD' } },
    });
    const conf = await s.api('GET', '/api/organizaciones/{id}/configuracion', { as: admin, params: { id: norte } });
    expect(conf.data.ajustes.find((a) => a.clave === 'moneda')).toMatchObject({
      valor: 'USD',
      propio: false,
      heredado_de: 'Organización principal',
    });
    expect(conf.data.modulos.find((m) => m.modulo === 'almacen')).toMatchObject({ activo: false, propio: false });
    expect((await s.request('GET', '/api/almacen/repuestos', { as: jefaNorte })).status).toBe(403);
    expect((await s.api('GET', '/api/yo', { as: jefaNorte })).data.modulos).not.toContain('almacen');

    await s.api('PUT', '/api/organizaciones/{id}/configuracion', {
      as: admin,
      params: { id: norte },
      body: { modulos: { almacen: true } },
    });
    expect((await s.request('GET', '/api/almacen/repuestos', { as: jefaNorte })).status).toBe(200);
    const mala = await s.request('PUT', `/api/organizaciones/${norte}/configuracion`, {
      as: admin,
      body: { ajustes: { moneda: 'XXX' } },
    });
    expect(mala.status).toBe(400);
  });
});

describe('administradores con alcance', () => {
  it('administra solo su planta y solo da permisos que tiene', async () => {
    const { s, admin, norte, sur, jefaNorte } = await preparar();
    await s.conSegundoFactor(jefaNorte.id);
    const r = await s.api('PUT', '/api/organizaciones/{id}/administradores', {
      as: admin,
      params: { id: norte },
      body: {
        administradores: [{ usuario_id: jefaNorte.id, permisos: ['organizaciones.gestionar', 'usuarios.gestionar'] }],
      },
    });
    expect(r.status).toBe(200);
    const lista = await s.api('GET', '/api/organizaciones', { as: jefaNorte });
    expect(lista.data.map((o) => o.id)).toEqual([norte]);
    expect((await s.request('GET', `/api/organizaciones/${sur}/configuracion`, { as: jefaNorte })).status).toBe(404);
    // Ahora gestiona las personas de su planta.
    expect((await s.api('GET', '/api/usuarios', { as: jefaNorte })).status).toBe(200);
    const tec = await s.persona({ rol: 'tecnico', organizacion_id: norte });
    const dar = await s.request('PUT', `/api/usuarios/${tec.id}/permisos`, {
      as: jefaNorte,
      body: { permisos: [{ permiso: 'compras.aprobar', concedido: true }] },
    });
    expect(dar.status).toBe(403);
    const otraRaiz = await s.request('POST', '/api/organizaciones', {
      as: jefaNorte,
      body: { codigo: 'FUERA', nombre: 'Fuera', padre_id: null },
    });
    expect(otraRaiz.status).toBe(403);
  });
});

describe('permisos por persona y por máquina', () => {
  it('limita las máquinas que ve una persona y da el permiso económico sin más permisos técnicos', async () => {
    const { s, admin, norte, tornoNorte } = await preparar();
    const fresa = await s.maquina({ codigo: 'FRE-N', organizacion_id: norte });
    const op = await s.persona({ rol: 'operador', organizacion_id: norte });
    const direccion = await s.persona({ rol: 'consulta', organizacion_id: norte });
    const cookie = await entrarEn(s, admin, norte);
    expect(
      (await s.api('PUT', '/api/usuarios/{id}/activos', { cookie, params: { id: op.id }, body: { activos: [fresa] } }))
        .status,
    ).toBe(200);
    expect((await s.api('GET', '/api/activos', { as: op })).data.map((a) => a.codigo)).toEqual(['FRE-N']);
    expect((await s.request('GET', `/api/activos/${tornoNorte}`, { as: op })).status).toBe(404);
    expect((await s.api('GET', '/api/yo', { as: op })).data.activos_limitados).toBe(true);

    await s.api('PUT', '/api/usuarios/{id}/permisos', {
      cookie,
      params: { id: direccion.id },
      body: { permisos: [{ permiso: 'compras.aprobar', concedido: true }] },
    });
    const yo = await s.api('GET', '/api/yo', { as: direccion });
    expect(yo.data.permisos).toContain('compras.aprobar');
    expect(yo.data.permisos).not.toContain('ordenes.planificar');
    const acc = await s.api('GET', '/api/usuarios/{id}/accesos', { cookie, params: { id: direccion.id } });
    expect(acc.data.permisos).toEqual([
      { permiso: 'compras.aprobar', concedido: true, hasta: null, motivo: '', vigente: true },
    ]);
  });
});

describe('acceso del soporte', () => {
  it('pide acceso, se autoriza, solo mira, queda en la auditoría y se revoca', async () => {
    const { s, admin, norte, jefaNorte } = await preparar();
    const soporte = await s.persona({ rol: 'soporte' });
    // Sin un acceso autorizado, el rol de soporte no puede ver nada.
    expect((await s.request('GET', '/api/activos', { as: soporte })).status).toBe(403);
    const sol = await s.api('POST', '/api/soporte/solicitudes', {
      as: soporte,
      body: { codigo: 'norte', motivo: 'Revisar los avisos', horas: 2 },
    });
    expect(sol.status).toBe(201);
    const id = sol.data.id;
    // Ni quien la pide ni quien no administra la planta la autoriza.
    expect(
      (
        await s.request('POST', `/api/soporte/solicitudes/${id}/resolver`, {
          as: soporte,
          body: { decision: 'autorizar' },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await s.request('POST', `/api/soporte/solicitudes/${id}/resolver`, {
          as: jefaNorte,
          body: { decision: 'autorizar' },
        })
      ).status,
    ).toBe(404);
    const ok = await s.api('POST', '/api/soporte/solicitudes/{id}/resolver', {
      as: admin,
      params: { id },
      body: { decision: 'autorizar' },
    });
    expect(ok.data.estado).toBe('autorizado');
    expect(ok.data.hasta).toMatch(/^\d{4}-\d{2}-\d{2} /);

    const yo = await s.api('GET', '/api/yo', { as: soporte });
    expect(yo.data).toMatchObject({ soporte: true, organizacion: { id: norte } });
    expect((await s.api('GET', '/api/activos', { as: soporte })).data.map((a) => a.codigo)).toEqual(['TOR-N']);
    const escribir = await s.request('POST', '/api/activos', { as: soporte, body: { codigo: 'X', nombre: 'X' } });
    expect(escribir.status).toBe(403);
    await s.settle();
    const audit = await s.api('GET', '/api/organizaciones/{id}/auditoria', { as: admin, params: { id: norte } });
    expect(audit.data.map((a) => a.accion)).toEqual(
      expect.arrayContaining(['soporte.solicitud', 'soporte.autorizado', 'soporte.consulta']),
    );

    await s.api('POST', '/api/soporte/solicitudes/{id}/resolver', {
      as: admin,
      params: { id },
      body: { decision: 'revocar' },
    });
    expect((await s.request('GET', '/api/activos', { as: soporte })).status).toBe(403);
  });
});

describe('entornos de prueba', () => {
  it('copia los datos de la planta real a su entorno de prueba, y nunca al revés', async () => {
    const { s, admin, norte, jefaNorte } = await preparar();
    const r = await s.api('POST', '/api/organizaciones/{id}/entornos-prueba', {
      as: admin,
      params: { id: norte },
      body: {},
    });
    expect(r.status).toBe(201);
    expect(r.data.copiado).toMatchObject({ activos: 1 });
    const prueba = r.data.id;
    const cookie = await entrarEn(s, admin, prueba);
    const maquinas = await s.api('GET', '/api/activos', { cookie });
    expect(maquinas.data.map((a) => a.codigo)).toEqual([`TOR-N-P${prueba}`]);
    // Lo que se hace en la prueba no aparece en la real.
    const ensayo = { codigo: 'ENSAYO', nombre: 'Máquina de ensayo', clase_id: 1 };
    expect((await s.api('POST', '/api/activos', { cookie, body: ensayo })).status).toBe(201);
    expect((await s.api('GET', '/api/activos', { as: jefaNorte })).data.map((a) => a.codigo)).toEqual(['TOR-N']);
    const alReves = await s.request('POST', `/api/organizaciones/${prueba}/entornos-prueba`, { as: admin, body: {} });
    expect(alReves.status).toBe(409);
    const lista = await s.api('GET', '/api/organizaciones', { as: admin });
    expect(lista.data.find((o) => o.id === prueba)).toMatchObject({
      entorno: 'prueba',
      origen_id: norte,
      estado: 'prueba',
    });
  });
});

describe('datos de demostración', () => {
  it('la primera cuenta puede cargar un grupo de ejemplo con varias plantas', async () => {
    const s = createTestServer();
    const res = await s.request('POST', '/api/primera-cuenta', {
      body: { nombre: 'Administración', email: 'admin@demo.test', password: 'Contraseña-segura-123', demo: true },
    });
    expect(res.status).toBe(200);
    const cookie = `${cookieFrom(res, 'gmao_sesion')}; ${cookieFrom(res, 'gmao_organizacion')}`;
    const yo = await s.api('GET', '/api/yo', { cookie });
    expect(yo.data.organizacion?.nombre).toBe('Planta Norte');
    expect(yo.data.organizaciones.length).toBeGreaterThanOrEqual(4);
    // Quien administra configura su segundo factor antes de seguir.
    expect(yo.data.segundo_factor).toBe('por_configurar');
    await s.conSegundoFactor(yo.data.id);
    await s.db.prepare("UPDATE sesiones SET segundo_factor = datetime('now')").run();
    const activos = await s.api('GET', '/api/activos', { cookie });
    expect(activos.data.length).toBeGreaterThan(5);
    expect(activos.data.find((a) => a.codigo === 'DEMO-TOR1')?.padre_codigo).toBe('DEMO-LIN1');
    const panel = await s.api('GET', '/api/panel', { cookie });
    expect(panel.data.gastos_por_aprobar).toHaveLength(1);
    expect(panel.data.stock?.critico).toBeGreaterThanOrEqual(1);
    expect(panel.data.caducidades.length).toBeGreaterThan(0);
    const sug = await s.api('GET', '/api/sugerencias', { cookie });
    expect(sug.data.find((x) => x.anonima)?.autor).toBeNull();
    // Las cuentas de ejemplo entran con la misma contraseña.
    const entrar = await s.request('POST', '/api/entrar', {
      body: { email: 'lucia@demo.example', password: 'Contraseña-segura-123' },
    });
    expect(entrar.status).toBe(200);
  });
});
