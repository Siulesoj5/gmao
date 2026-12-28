import { describe, expect, it } from 'vitest';
import { cookieFrom, createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * Fundamentos de la administración: aislamiento entre organizaciones, ámbito central, administración de la plataforma
 * sin acceso a los datos, prohibiciones y permisos temporales, simulación, auditoría inalterable, configuración
 * obligatoria, dependencias de módulos, requisitos de los cambios de estado, concurrencia, doble aprobación del gasto
 * y entornos de prueba que no tocan lo real.
 *
 * Organización central (1) con dos plantas que cuelgan de ella. Cada planta tiene su administrador, su responsable y
 * su máquina.
 */
async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador', nombre: 'Admin central' });
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const adminNorte = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const jefaNorte = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Jefa Norte' });
  const jefeSur = await s.persona({ rol: 'responsable', organizacion_id: sur, nombre: 'Jefe Sur' });
  const tornoNorte = await s.maquina({ codigo: 'TOR-N', organizacion_id: norte });
  const tornoSur = await s.maquina({ codigo: 'TOR-S', organizacion_id: sur });
  return { s, admin, norte, sur, adminNorte, jefaNorte, jefeSur, tornoNorte, tornoSur };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

/** Cambia de organización y devuelve la cookie con la que seguir trabajando allí. */
async function entrarEn(s: S, p: PersonaDePrueba, organizacion_id: number): Promise<string> {
  const res = await s.request('PUT', '/api/organizacion-activa', { as: p, body: { organizacion_id } });
  expect(res.status).toBe(200);
  return `${p.cookie}; ${cookieFrom(res, 'gmao_organizacion')}`;
}

const apuntes = (s: S, where: string, ...binds: (string | number)[]) =>
  s.db
    .prepare(`SELECT * FROM auditoria WHERE ${where} ORDER BY id`)
    .bind(...binds)
    .all<Record<string, unknown>>()
    .then((r) => r.results);

describe('lo de otra organización no existe para quien no le toca', () => {
  it('por id, por código, en listados y en recuentos responde igual que algo que no existe', async () => {
    const { s, jefaNorte, jefeSur, tornoSur } = await preparar();
    const orden = await s.api('POST', '/api/ordenes', {
      as: jefeSur,
      body: { activo_id: tornoSur, titulo: 'Fuga de taladrina', tipo: 'correctiva', prioridad: 2 },
    });
    const plan = await s.api('POST', '/api/planes', {
      as: jefeSur,
      body: { activo_id: tornoSur, titulo: 'Engrase', frecuencia_tipo: 'dias', frecuencia_valor: 30 },
    });
    expect(orden.status).toBe(201);
    expect(plan.status).toBe(201);

    const NO_EXISTE = 999_999;
    const intentos: [string, (id: number) => string, number][] = [
      ['GET', (id) => `/api/activos/${id}`, tornoSur],
      ['GET', (id) => `/api/ordenes/${id}`, orden.data.id],
      ['PUT', (id) => `/api/planes/${id}`, plan.data.id],
      ['GET', (id) => `/api/puntos/${id}`, plan.data.id],
      ['POST', (id) => `/api/ordenes/${id}/acciones`, orden.data.id],
      ['PATCH', (id) => `/api/usuarios/${id}`, jefeSur.id],
    ];
    for (const [metodo, ruta, id] of intentos) {
      const body =
        metodo === 'GET'
          ? undefined
          : {
              titulo: 'Intento',
              accion: 'cancelar',
              nombre: 'X',
              activo_id: tornoSur,
              frecuencia_tipo: 'dias',
              frecuencia_valor: 30,
            };
      const ajeno = await s.request(metodo, ruta(id), { as: jefaNorte, body });
      const inexistente = await s.request(metodo, ruta(NO_EXISTE), { as: jefaNorte, body });
      // Mismo código y mismo mensaje: no se distingue «es de otra organización» de «no existe».
      expect([metodo, ruta(id), ajeno.status]).toEqual([metodo, ruta(id), inexistente.status]);
      expect(await ajeno.json()).toEqual(await inexistente.json());
      expect([ruta(id), [403, 404].includes(ajeno.status)]).toEqual([ruta(id), true]);
    }
    // Búsqueda por código (la de la etiqueta QR), listados y panel: ni rastro de la otra planta.
    expect((await s.request('GET', '/api/activos/codigo/TOR-S', { as: jefaNorte })).status).toBe(404);
    expect((await s.api('GET', '/api/ordenes', { as: jefaNorte })).data).toHaveLength(0);
    expect((await s.api('GET', '/api/planes', { as: jefaNorte })).data).toHaveLength(0);
    expect((await s.api('GET', '/api/averias', { as: jefaNorte })).status).toBe(200);
    const panel = await s.request('GET', '/api/panel', { as: jefaNorte });
    expect(JSON.stringify(await panel.json())).not.toContain('Fuga de taladrina');
  });

  it('la tarea programada del preventivo solo crea órdenes en la organización de cada máquina', async () => {
    const { s, jefaNorte, jefeSur, tornoSur } = await preparar();
    await s.api('POST', '/api/planes', {
      as: jefeSur,
      body: {
        activo_id: tornoSur,
        titulo: 'Revisión vencida',
        frecuencia_tipo: 'dias',
        frecuencia_valor: 30,
        ultima_fecha: '2020-01-01',
      },
    });
    const { generarPreventivas } = await import('../../../apps/server/src/features/preventivo/infra/generar.ts');
    await generarPreventivas(s.db, '2027-01-10');
    expect((await s.api('GET', '/api/ordenes', { as: jefeSur })).data.length).toBeGreaterThan(0);
    expect((await s.api('GET', '/api/ordenes', { as: jefaNorte })).data).toHaveLength(0);
  });
});

describe('administración de la plataforma y soporte', () => {
  it('administra organizaciones sin ver sus datos; con un acceso autorizado solo mira, y al revocarlo lo pierde', async () => {
    const { s, norte, adminNorte, jefaNorte, tornoNorte } = await preparar();
    await s.api('POST', '/api/ordenes', {
      as: jefaNorte,
      body: { activo_id: tornoNorte, titulo: 'Holgura en el carro', tipo: 'correctiva', prioridad: 3 },
    });
    const plataforma = await s.persona({ rol: 'plataforma', nombre: 'Plataforma' });
    const cookie = await entrarEn(s, plataforma, norte);
    // Ve la organización para administrarla…
    const orgs = await s.api('GET', '/api/organizaciones', { cookie });
    expect(orgs.data.map((o) => o.codigo)).toContain('NORTE');
    // …pero no sus órdenes ni sus máquinas, ni puede copiar sus datos a un entorno de prueba.
    expect((await s.request('GET', '/api/ordenes', { cookie })).status).toBe(403);
    expect((await s.request('GET', '/api/activos', { cookie })).status).toBe(403);
    const copia = await s.request('POST', `/api/organizaciones/${norte}/entornos-prueba`, { cookie, body: {} });
    expect(copia.status).toBe(403);

    // Pide acceso; lo autoriza el administrador de la planta.
    const sol = await s.api('POST', '/api/soporte/solicitudes', {
      cookie,
      body: { codigo: 'NORTE', motivo: 'Incidencia 42: no carga el plan', horas: 2 },
    });
    expect(sol.status).toBe(201);
    await s.api('POST', '/api/soporte/solicitudes/{id}/resolver', {
      as: adminNorte,
      params: { id: sol.data.id },
      body: { decision: 'autorizar' },
    });
    const ordenes = await s.api('GET', '/api/ordenes', { cookie });
    expect(ordenes.status).toBe(200);
    expect(ordenes.data.map((o) => o.titulo)).toEqual(['Holgura en el carro']);
    // Mientras dura, solo mira (también en la administración) y cada consulta queda auditada como soporte.
    const escribir = await s.request('POST', '/api/ordenes', {
      cookie,
      body: { activo_id: tornoNorte, titulo: 'X', tipo: 'correctiva', prioridad: 3 },
    });
    expect(escribir.status).toBe(403);
    await s.settle();
    const vistos = await apuntes(s, "organizacion_id = ? AND accion = 'soporte.consulta'", norte);
    expect(vistos.length).toBeGreaterThan(0);
    expect(vistos[0]).toMatchObject({ usuario_id: plataforma.id, iniciador: 'soporte', modulo: 'soporte' });

    await s.api('POST', '/api/soporte/solicitudes/{id}/resolver', {
      as: adminNorte,
      params: { id: sol.data.id },
      body: { decision: 'revocar' },
    });
    expect((await s.request('GET', '/api/ordenes', { cookie })).status).toBe(403);
  });

  it('un acceso de soporte que caduca deja de valer en la siguiente petición', async () => {
    const { s, norte, adminNorte } = await preparar();
    const soporte = await s.persona({ rol: 'soporte' });
    const sol = await s.api('POST', '/api/soporte/solicitudes', {
      as: soporte,
      body: { codigo: 'NORTE', motivo: 'Revisión', horas: 1 },
    });
    await s.api('POST', '/api/soporte/solicitudes/{id}/resolver', {
      as: adminNorte,
      params: { id: sol.data.id },
      body: { decision: 'autorizar' },
    });
    expect((await s.api('GET', '/api/yo', { as: soporte })).data.organizacion?.id).toBe(norte);
    await s.db
      .prepare("UPDATE accesos_soporte SET hasta = datetime('now', '-1 minute') WHERE id = ?")
      .bind(sol.data.id)
      .run();
    const yo = await s.api('GET', '/api/yo', { as: soporte });
    expect(yo.data.organizacion).toBeNull();
    expect(yo.data.permisos).toEqual([]);
  });
});

describe('ámbito central y entornos de prueba', () => {
  it('el administrador de una planta gestiona lo suyo, pero no los catálogos comunes ni los ajustes generales', async () => {
    const { s, admin, adminNorte } = await preparar();
    const yo = await s.api('GET', '/api/yo', { as: adminNorte });
    expect(yo.data.permisos).toContain('usuarios.gestionar');
    expect(yo.data.permisos).not.toContain('catalogos.gestionar');
    const moneda = { codigo: 'JPY', nombre: 'Yen', detalle: '¥' };
    // Un código del catálogo común solo lo propone: queda pendiente hasta que la central lo valide.
    const propuesta = await s.api('POST', '/api/maestros/{lista}', {
      as: adminNorte,
      params: { lista: 'monedas' },
      body: moneda,
    });
    expect(propuesta.data).toEqual({ ok: true, estado: 'pendiente' });
    const validar = await s.request('POST', '/api/maestros/monedas/JPY/estado', {
      as: adminNorte,
      body: { estado: 'activo' },
    });
    expect(validar.status).toBe(403);
    expect((await s.request('PUT', '/api/ajustes', { as: adminNorte, body: { nombre_taller: 'Mío' } })).status).toBe(
      403,
    );
    // Sus ubicaciones sí (son de su organización).
    expect((await s.api('POST', '/api/ubicaciones', { as: adminNorte, body: { nombre: 'Nave Norte' } })).status).toBe(
      201,
    );
    // La administración central sí cambia los catálogos: valida la propuesta.
    expect(
      (await s.request('POST', '/api/maestros/monedas/JPY/estado', { as: admin, body: { estado: 'activo' } })).status,
    ).toBe(200);
    // El intento denegado queda en la auditoría de la planta, sin datos de más.
    await s.settle();
    const [denegado] = await apuntes(s, "accion = 'acceso.denegado' AND usuario_id = ?", adminNorte.id);
    expect(denegado).toMatchObject({ resultado: 'denegado', modulo: 'maestros' });
  });

  it('desde un entorno de prueba no se cambia nada común ni el precio de los repuestos reales', async () => {
    const { s, admin, norte } = await preparar();
    const cookieNorte = await entrarEn(s, admin, norte);
    const alm = await s.api('POST', '/api/almacen/almacenes', {
      cookie: cookieNorte,
      body: { codigo: 'ALN', nombre: 'Almacén Norte' },
    });
    expect(alm.status).toBe(201);
    const rep = await s.api('POST', '/api/almacen/repuestos', {
      as: admin,
      body: { codigo: 'R-1', descripcion: 'Correa', familia: 'ROD' },
    });
    await s.api('POST', '/api/almacen/movimientos', {
      cookie: cookieNorte,
      body: { tipo: 'entrada', repuesto_id: rep.data.id, almacen_id: alm.data.id, cantidad: 10, precio: 5 },
    });
    const copia = await s.api('POST', '/api/organizaciones/{id}/entornos-prueba', {
      as: admin,
      params: { id: norte },
      body: {},
    });
    expect(copia.status).toBe(201);
    const prueba = copia.data.id;
    const cookie = await entrarEn(s, admin, prueba);
    const yo = await s.api('GET', '/api/yo', { cookie });
    expect(yo.data.organizacion?.entorno).toBe('prueba');
    expect(yo.data.permisos).not.toContain('catalogos.gestionar');
    expect(yo.data.permisos).not.toContain('ajustes.gestionar');

    const intentos = [
      s.request('POST', '/api/maestros/monedas', { cookie, body: { codigo: 'JPY', nombre: 'Yen' } }),
      s.request('POST', '/api/almacen/repuestos', {
        cookie,
        body: { codigo: 'R-2', descripcion: 'X', familia: 'ROD' },
      }),
      s.request('PUT', `/api/almacen/repuestos/${rep.data.id}`, {
        cookie,
        body: { codigo: 'R-1', descripcion: 'Cambiada', familia: 'ROD' },
      }),
      s.request('POST', '/api/gamas', { cookie, body: { codigo: 'G-1', nombre: 'Gama' } }),
      s.request('PUT', '/api/ajustes', { cookie, body: { nombre_taller: 'Copia' } }),
    ];
    for (const r of await Promise.all(intentos)) expect(r.status).toBe(403);

    // Una entrada en el almacén de la copia suma existencias en la copia, pero no cambia el precio real.
    const almPrueba = await s.db
      .prepare('SELECT id FROM almacenes WHERE organizacion_id = ?')
      .bind(prueba)
      .first<{ id: number }>();
    const entrada = await s.api('POST', '/api/almacen/movimientos', {
      cookie,
      body: { tipo: 'entrada', repuesto_id: rep.data.id, almacen_id: almPrueba!.id, cantidad: 10, precio: 50 },
    });
    expect(entrada.status).toBe(201);
    const precio = await s.db.prepare('SELECT precio FROM repuestos WHERE id = ?').bind(rep.data.id).first();
    expect(precio).toEqual({ precio: 5 });
    const enReal = await s.db
      .prepare('SELECT cantidad FROM existencias WHERE almacen_id = ?')
      .bind(alm.data.id)
      .first();
    expect(enReal).toEqual({ cantidad: 10 });
    // Lo que se crea debajo de un entorno de prueba también es de prueba.
    const hija = await s.api('POST', '/api/organizaciones', {
      as: admin,
      body: { codigo: 'HIJA', nombre: 'Hija de la copia', padre_id: prueba },
    });
    const fila = await s.db.prepare('SELECT entorno FROM organizaciones WHERE id = ?').bind(hija.data.id).first();
    expect(fila).toEqual({ entorno: 'prueba' });
  });
});

describe('permisos: prohibiciones, temporales y simulación', () => {
  it('una prohibición prevalece sobre un alcance de administración que lo concede', async () => {
    const { s, admin, norte, jefaNorte } = await preparar();
    await s.api('PUT', '/api/organizaciones/{id}/administradores', {
      as: admin,
      params: { id: norte },
      body: { administradores: [{ usuario_id: jefaNorte.id, permisos: ['usuarios.gestionar', 'auditoria.ver'] }] },
    });
    expect((await s.api('GET', '/api/yo', { as: jefaNorte })).data.permisos).toContain('usuarios.gestionar');
    const cookieNorte = await entrarEn(s, admin, norte);
    await s.api('PUT', '/api/usuarios/{id}/permisos', {
      cookie: cookieNorte,
      params: { id: jefaNorte.id },
      body: { permisos: [{ permiso: 'usuarios.gestionar', concedido: false }] },
    });
    const yo = await s.api('GET', '/api/yo', { as: jefaNorte });
    expect(yo.data.permisos).not.toContain('usuarios.gestionar');
    expect(yo.data.permisos).toContain('auditoria.ver');
    expect((await s.request('GET', '/api/usuarios', { as: jefaNorte })).status).toBe(403);
    const sim = await s.api('GET', '/api/organizaciones/{id}/permisos', {
      as: admin,
      params: { id: norte },
      query: { usuario_id: jefaNorte.id, permiso: 'usuarios.gestionar' },
    });
    expect(sim.data.decision).toBe(false);
    expect(sim.data.descartados).toContainEqual(
      expect.objectContaining({ permiso: 'usuarios.gestionar', motivo: 'prohibido' }),
    );
    // Cambiar privilegios avisa a quien administra la organización.
    const avisos = await s.db
      .prepare(
        'SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id IN (SELECT id FROM usuarios WHERE organizacion_id = ?)',
      )
      .bind(norte)
      .first<{ n: number }>();
    expect(avisos!.n).toBeGreaterThan(0);
  });

  it('un permiso temporal pide motivo y, al caducar, se pierde sin tocar el rol', async () => {
    const { s, admin, norte, jefaNorte } = await preparar();
    const cookie = await entrarEn(s, admin, norte);
    const poner = (permisos: unknown[]) =>
      s.request('PUT', `/api/usuarios/${jefaNorte.id}/permisos`, { cookie, body: { permisos } });
    expect((await poner([{ permiso: 'compras.aprobar', concedido: true, hasta: '2099-01-31' }])).status).toBe(400);
    expect(
      (await poner([{ permiso: 'compras.aprobar', concedido: true, hasta: '2020-01-31', motivo: 'x' }])).status,
    ).toBe(400);
    const ok = await poner([
      { permiso: 'compras.aprobar', concedido: true, hasta: '2099-01-31', motivo: 'Vacaciones de dirección' },
    ]);
    expect(ok.status).toBe(200);
    const antes = (await s.api('GET', '/api/yo', { as: jefaNorte })).data.permisos;
    expect(antes).toContain('compras.aprobar');
    const sim = await s.api('GET', '/api/organizaciones/{id}/permisos', {
      as: admin,
      params: { id: norte },
      query: { usuario_id: jefaNorte.id },
    });
    expect(sim.data.permisos.find((p) => p.permiso === 'compras.aprobar')?.origenes).toEqual([
      {
        tipo: 'propio',
        texto: 'Permiso propio hasta 2099-01-31 23:59:59 UTC',
        organizacion_id: null,
        hasta: '2099-01-31 23:59:59',
      },
    ]);
    await s.db
      .prepare("UPDATE usuario_permisos SET hasta = datetime('now', '-1 second') WHERE usuario_id = ?")
      .bind(jefaNorte.id)
      .run();
    const despues = (await s.api('GET', '/api/yo', { as: jefaNorte })).data.permisos;
    expect(despues).not.toContain('compras.aprobar');
    expect(despues).toEqual(antes.filter((p) => p !== 'compras.aprobar'));
    const [apunte] = await apuntes(s, "accion = 'usuario.permisos'");
    expect(apunte).toMatchObject({ motivo: 'Vacaciones de dirección', objeto: `usuario:${jefaNorte.id}` });
  });

  it('la simulación coincide con lo que el servidor decide para cada persona', async () => {
    const { s, admin, norte, sur, adminNorte, jefaNorte, jefeSur } = await preparar();
    const tec = await s.persona({ rol: 'tecnico', organizacion_id: norte });
    const plataforma = await s.persona({ rol: 'plataforma' });
    for (const p of [admin, adminNorte, jefaNorte, tec, plataforma, jefeSur]) {
      for (const org of [norte, sur]) {
        const sim = await s.api('GET', '/api/organizaciones/{id}/permisos', {
          as: admin,
          params: { id: org },
          query: { usuario_id: p.id },
        });
        expect(sim.status).toBe(200);
        const res = await s.request('PUT', '/api/organizacion-activa', { as: p, body: { organizacion_id: org } });
        const cookie = res.status === 200 ? `${p.cookie}; ${cookieFrom(res, 'gmao_organizacion')}` : p.cookie;
        const yo = await s.api('GET', '/api/yo', { cookie });
        const dentro = yo.data.organizacion?.id === org;
        expect([p.nombre, org, sim.data.acceso]).toEqual([p.nombre, org, dentro]);
        if (dentro) expect(sim.data.permisos.map((x) => x.permiso)).toEqual(yo.data.permisos);
        for (const x of sim.data.permisos) expect(x.origenes.length).toBeGreaterThan(0);
      }
    }
    // Quien administra una planta no simula a gente que no administra.
    const ajena = await s.request('GET', `/api/organizaciones/${norte}/permisos?usuario_id=${admin.id}`, {
      as: adminNorte,
    });
    expect(ajena.status).toBe(404);
  });
});

describe('auditoría', () => {
  it('nadie cambia ni borra un apunte, ni por la API ni con una sentencia directa', async () => {
    const { s, admin, norte } = await preparar();
    await s.api('POST', '/api/organizaciones/{id}/estado', {
      as: admin,
      params: { id: norte },
      body: { estado: 'suspendida', motivo: 'Impago' },
    });
    const [apunte] = await apuntes(s, "accion = 'organizacion.estado'");
    expect(apunte).toMatchObject({
      organizacion_id: norte,
      usuario_id: admin.id,
      modulo: 'organizaciones',
      objeto: `organizacion:${norte}`,
      motivo: 'Impago',
      resultado: 'ok',
      iniciador: 'persona',
    });
    expect(String(apunte!.correlacion)).not.toBe('');
    for (const metodo of ['PUT', 'PATCH', 'DELETE']) {
      const r = await s.request(metodo, `/api/organizaciones/${norte}/auditoria`, { as: admin, body: {} });
      expect(r.status).toBe(404);
    }
    await expect(
      s.db
        .prepare("UPDATE auditoria SET detalle = 'nada' WHERE id = ?")
        .bind(apunte!.id as number)
        .run(),
    ).rejects.toThrow(/no se puede cambiar/);
    await expect(s.db.prepare('DELETE FROM auditoria').run()).rejects.toThrow(/no se puede borrar/);
    // Ni borrando a la persona (se da de baja; así el historial sigue diciendo quién fue).
    await expect(s.db.prepare('DELETE FROM usuarios WHERE id = ?').bind(admin.id).run()).rejects.toThrow();
  });

  it('las entradas, los fallos y las salidas quedan apuntados sin el email ni la contraseña', async () => {
    const { s, jefaNorte, norte } = await preparar();
    const jefa = await s.db
      .prepare('SELECT email FROM usuarios WHERE id = ?')
      .bind(jefaNorte.id)
      .first<{ email: string }>();
    await s.request('POST', '/api/entrar', { body: { email: jefa!.email, password: 'mal-mal-mal' } });
    await s.request('POST', '/api/entrar', { body: { email: 'nadie@ejemplo.org', password: 'x' } });
    const ok = await s.request('POST', '/api/entrar', { body: { email: jefa!.email, password: jefaNorte.password } });
    expect(ok.status).toBe(200);
    await s.request('POST', '/api/salir', { as: jefaNorte });
    const filas = await apuntes(s, "modulo = 'sesion'");
    expect(filas.map((f) => [f.accion, f.resultado, f.usuario_id, f.organizacion_id])).toEqual([
      ['sesion.fallo', 'denegado', jefaNorte.id, norte],
      ['sesion.fallo', 'denegado', null, null],
      ['sesion.entrada', 'ok', jefaNorte.id, norte],
      ['sesion.salida', 'ok', jefaNorte.id, norte],
    ]);
    const texto = JSON.stringify(filas);
    expect(texto).not.toContain(jefa!.email);
    expect(texto).not.toContain('nadie@ejemplo.org');
    expect(texto).not.toContain('mal-mal-mal');
    expect(texto).not.toContain(jefaNorte.password);
  });

  it('se consulta con filtros y por páginas, y solo quien puede verla', async () => {
    const { s, admin, norte, jefaNorte, adminNorte } = await preparar();
    for (const motivo of ['Uno', 'Dos']) {
      await s.api('POST', '/api/organizaciones/{id}/estado', {
        as: admin,
        params: { id: norte },
        body: { estado: 'suspendida', motivo },
      });
      await s.api('POST', '/api/organizaciones/{id}/estado', {
        as: admin,
        params: { id: norte },
        body: { estado: 'activa', motivo: `Fin ${motivo}` },
      });
    }
    const pagina1 = await s.api('GET', '/api/organizaciones/{id}/auditoria', {
      as: adminNorte,
      params: { id: norte },
      query: { accion: 'organizacion.', limite: 3 },
    });
    expect(pagina1.data.map((a) => a.motivo)).toEqual(['Fin Dos', 'Dos', 'Fin Uno']);
    const pagina2 = await s.api('GET', '/api/organizaciones/{id}/auditoria', {
      as: adminNorte,
      params: { id: norte },
      query: { accion: 'organizacion.', limite: 3, antes_de: pagina1.data.at(-1)!.id },
    });
    expect(pagina2.data.map((a) => a.motivo)).toEqual(['Uno']);
    // La responsable no administra ni audita: como si no existiera.
    expect((await s.request('GET', `/api/organizaciones/${norte}/auditoria`, { as: jefaNorte })).status).toBe(404);
    // Con el permiso de ver la auditoría (sin administrar), sí.
    await s.api('PUT', '/api/organizaciones/{id}/administradores', {
      as: admin,
      params: { id: norte },
      body: { administradores: [{ usuario_id: jefaNorte.id, permisos: ['auditoria.ver'] }] },
    });
    expect((await s.request('GET', `/api/organizaciones/${norte}/auditoria`, { as: jefaNorte })).status).toBe(200);
    expect(
      (
        await s.request('POST', `/api/organizaciones/${norte}/estado`, {
          as: jefaNorte,
          body: { estado: 'baja', motivo: 'x' },
        })
      ).status,
    ).toBe(404);
  });

  it('cerrar las sesiones de una persona la saca en la siguiente petición y queda apuntado', async () => {
    const { s, admin, norte, jefaNorte } = await preparar();
    const cookie = await entrarEn(s, admin, norte);
    const r = await s.api('POST', '/api/usuarios/{id}/cerrar-sesiones', { cookie, params: { id: jefaNorte.id } });
    expect(r.data).toEqual({ ok: true, cerradas: 1 });
    expect((await s.request('GET', '/api/yo', { as: jefaNorte })).status).toBe(401);
    const [apunte] = await apuntes(s, "accion = 'usuario.sesiones_cerradas'");
    expect(apunte).toMatchObject({ organizacion_id: norte, objeto: `usuario:${jefaNorte.id}`, usuario_id: admin.id });
  });
});

describe('configuración obligatoria y módulos', () => {
  it('lo obligatorio de arriba no se cambia abajo; el valor que vale y su origen son los de arriba', async () => {
    const { s, admin, norte, adminNorte } = await preparar();
    await s.api('PUT', '/api/organizaciones/{id}/configuracion', {
      as: admin,
      params: { id: 1 },
      body: { ajustes: { moneda: 'USD' }, obligatorios: { moneda: true } },
    });
    // Aunque la planta tuviera ya su propio valor, manda el obligatorio.
    await s.db
      .prepare("INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (?, 'moneda', 'GBP')")
      .bind(norte)
      .run();
    const conf = await s.api('GET', '/api/organizaciones/{id}/configuracion', {
      as: adminNorte,
      params: { id: norte },
    });
    expect(conf.data.ajustes.find((a) => a.clave === 'moneda')).toMatchObject({
      valor: 'USD',
      impuesto_por: expect.stringMatching(/./),
      obligatorio: true,
    });
    const cambio = await s.request('PUT', `/api/organizaciones/${norte}/configuracion`, {
      as: adminNorte,
      body: { ajustes: { moneda: 'EUR' } },
    });
    expect(cambio.status).toBe(409);
    expect((await cambio.json()).error).toMatch(/obligatorio/);
    const quitar = await s.request('PUT', `/api/organizaciones/${norte}/configuracion`, {
      as: adminNorte,
      body: { ajustes: { moneda: null } },
    });
    expect(quitar.status).toBe(409);
    // La organización de arriba la puede quitar; entonces vuelve a valer lo de la planta.
    await s.api('PUT', '/api/organizaciones/{id}/configuracion', {
      as: admin,
      params: { id: 1 },
      body: { obligatorios: { moneda: false } },
    });
    const otra = await s.api('GET', '/api/organizaciones/{id}/configuracion', {
      as: adminNorte,
      params: { id: norte },
    });
    expect(otra.data.ajustes.find((a) => a.clave === 'moneda')).toMatchObject({ valor: 'GBP', impuesto_por: null });
  });

  it('no se apaga un módulo que otro necesita; apagarlos no borra datos', async () => {
    const { s, admin, norte, adminNorte } = await preparar();
    await s.api('POST', '/api/proveedores', {
      as: admin,
      body: { codigo: 'P1', nombre: 'Proveedor uno', tipo: 'servicio_tecnico' },
    });
    const solo = await s.request('PUT', `/api/organizaciones/${norte}/configuracion`, {
      as: adminNorte,
      body: { modulos: { proveedores: false } },
    });
    expect(solo.status).toBe(409);
    expect((await solo.json()).error).toMatch(/Servicios externos.*necesita.*Proveedores/);
    const conf = await s.api('GET', '/api/organizaciones/{id}/configuracion', {
      as: adminNorte,
      params: { id: norte },
    });
    expect(conf.data.modulos.find((m) => m.modulo === 'externos')?.requiere).toEqual(['proveedores']);
    const ambos = await s.api('PUT', '/api/organizaciones/{id}/configuracion', {
      as: adminNorte,
      params: { id: norte },
      body: { modulos: { proveedores: false, externos: false } },
    });
    expect(ambos.status).toBe(200);
    expect((await s.request('GET', '/api/proveedores', { as: adminNorte })).status).toBe(403);
    expect(await s.db.prepare('SELECT COUNT(*) AS n FROM proveedores').first()).toEqual({ n: 1 });
    await s.api('PUT', '/api/organizaciones/{id}/configuracion', {
      as: adminNorte,
      params: { id: norte },
      body: { modulos: { proveedores: null, externos: null } },
    });
    expect((await s.api('GET', '/api/proveedores', { as: adminNorte })).data).toHaveLength(1);
  });
});

describe('estados y edición a la vez', () => {
  it('pide motivo para suspender y una persona responsable para empezar a usarla', async () => {
    const { s, admin, norte } = await preparar();
    const sinMotivo = await s.request('POST', `/api/organizaciones/${norte}/estado`, {
      as: admin,
      body: { estado: 'suspendida' },
    });
    expect(sinMotivo.status).toBe(400);
    const nueva = await s.api('POST', '/api/organizaciones', {
      as: admin,
      body: { codigo: 'ESTE', nombre: 'Planta Este', padre_id: 1 },
    });
    const id = nueva.data.id;
    const activar = () =>
      s.request('POST', `/api/organizaciones/${id}/estado`, { as: admin, body: { estado: 'activa' } });
    const falta = await activar();
    expect(falta.status).toBe(409);
    expect((await falta.json()).error).toMatch(/responsable/);
    const [org] = (await s.api('GET', '/api/organizaciones', { as: admin })).data.filter((o) => o.id === id);
    // Alguien de otra planta no puede ser su responsable.
    const otra = await s.persona({ rol: 'responsable', organizacion_id: norte });
    const mal = await s.request('PUT', `/api/organizaciones/${id}`, {
      as: admin,
      body: { nombre: org!.nombre, responsable_id: otra.id, version: org!.version },
    });
    expect(mal.status).toBe(400);
    await s.api('PUT', '/api/organizaciones/{id}', {
      as: admin,
      params: { id },
      body: { nombre: org!.nombre, responsable_id: admin.id, version: org!.version },
    });
    expect((await activar()).status).toBe(200);
  });

  it('dos administradores que editan a la vez: el segundo recibe un conflicto en lugar de pisar al primero', async () => {
    const { s, admin, norte, adminNorte } = await preparar();
    const [org] = (await s.api('GET', '/api/organizaciones', { as: admin })).data.filter((o) => o.id === norte);
    const primero = await s.api('PUT', '/api/organizaciones/{id}', {
      as: admin,
      params: { id: norte },
      body: { nombre: 'Planta Norte (A)', version: org!.version },
    });
    expect(primero.data).toEqual({ ok: true, version: org!.version + 1 });
    const segundo = await s.request('PUT', `/api/organizaciones/${norte}`, {
      as: adminNorte,
      body: { nombre: 'Planta Norte (B)', version: org!.version },
    });
    expect(segundo.status).toBe(409);
    const fila = await s.db.prepare('SELECT nombre FROM organizaciones WHERE id = ?').bind(norte).first();
    expect(fila).toEqual({ nombre: 'Planta Norte (A)' });
    expect(await apuntes(s, "accion = 'organizacion.cambio'")).toHaveLength(1);
  });
});

describe('aprobación del gasto por personas distintas', () => {
  async function conGasto(presupuesto: number, umbralDoble: number) {
    const x = await preparar();
    const { s, admin, norte, jefaNorte, tornoNorte } = x;
    const prov = await s.api('POST', '/api/proveedores', {
      as: admin,
      body: { codigo: 'ELEC', nombre: 'Electricidad', tipo: 'servicio_tecnico', homologado_hasta: '2099-12-31' },
    });
    await s.api('PUT', '/api/organizaciones/{id}/configuracion', {
      as: admin,
      params: { id: norte },
      body: { ajustes: { umbral_doble_aprobacion: String(umbralDoble) } },
    });
    const cookie = await entrarEn(s, admin, norte);
    const aprobadores: PersonaDePrueba[] = [];
    for (const nombre of ['Dirección A', 'Dirección B']) {
      const p = await s.persona({ rol: 'consulta', organizacion_id: norte, nombre });
      await s.api('PUT', '/api/usuarios/{id}/permisos', {
        cookie,
        params: { id: p.id },
        body: { permisos: [{ permiso: 'compras.aprobar', concedido: true }] },
      });
      aprobadores.push(p);
    }
    const orden = await s.api('POST', '/api/ordenes', {
      as: jefaNorte,
      body: { activo_id: tornoNorte, titulo: 'Cuadro eléctrico', tipo: 'correctiva', prioridad: 2 },
    });
    // Quien pone el presupuesto es el administrador de la organización (que también tiene el permiso económico).
    await s.api('PUT', '/api/ordenes/{id}/externalizacion', {
      cookie,
      params: { id: orden.data.id },
      body: {
        ejecucion: 'externa',
        proveedor_id: prov.data.id,
        motivo_externalizacion: 'ESPECIALISTA',
        presupuesto_externo: presupuesto,
      },
    });
    return { ...x, cookie, aprobadores, id: orden.data.id };
  }

  it('quien pone el presupuesto no aprueba su propio gasto', async () => {
    const { s, cookie, aprobadores, id } = await conGasto(800, 0);
    const propio = await s.request('POST', `/api/ordenes/${id}/aprobar-gasto`, { cookie });
    expect(propio.status).toBe(403);
    const r = await s.api('POST', '/api/ordenes/{id}/aprobar-gasto', { as: aprobadores[0]!, params: { id } });
    expect(r.data).toEqual({ ok: true, aprobado: true, faltan: 0 });
  });

  it('por encima del umbral hacen falta dos personas distintas; la misma no cuenta dos veces', async () => {
    const { s, aprobadores, jefaNorte, id } = await conGasto(5000, 1000);
    const [a, b] = aprobadores as [PersonaDePrueba, PersonaDePrueba];
    const primera = await s.api('POST', '/api/ordenes/{id}/aprobar-gasto', { as: a, params: { id } });
    expect(primera.data).toEqual({ ok: true, aprobado: false, faltan: 1 });
    expect((await s.api('GET', '/api/ordenes/{id}', { as: jefaNorte, params: { id } })).data.gasto_aprobado).toBeNull();
    const repetida = await s.request('POST', `/api/ordenes/${id}/aprobar-gasto`, { as: a });
    expect(repetida.status).toBe(409);
    const segunda = await s.api('POST', '/api/ordenes/{id}/aprobar-gasto', { as: b, params: { id } });
    expect(segunda.data).toEqual({ ok: true, aprobado: true, faltan: 0 });
    const filas = await apuntes(s, "accion = 'ordenes.aprobar_gasto'");
    expect(filas.map((f) => f.usuario_id)).toEqual([a.id, b.id]);
  });
});

describe('cada ajuste con su tipo', () => {
  it('la configuración dice cómo se pide cada ajuste: moneda de la lista, días con límites, importes en la moneda', async () => {
    const { s, norte, adminNorte } = await preparar();
    await s.api('PUT', '/api/organizaciones/{id}/configuracion', {
      as: adminNorte,
      params: { id: norte },
      body: { ajustes: { moneda: 'USD' } },
    });
    const conf = await s.api('GET', '/api/organizaciones/{id}/configuracion', {
      as: adminNorte,
      params: { id: norte },
    });
    const a = Object.fromEntries(conf.data.ajustes.map((x) => [x.clave, x]));
    expect(a.moneda).toMatchObject({ tipo: 'moneda', unidad: null });
    expect(a.moneda?.opciones?.map((o) => o.valor)).toEqual(expect.arrayContaining(['EUR', 'USD']));
    expect(a.dias_aviso_caducidad).toMatchObject({ tipo: 'entero', min: 0, max: 365, unidad: 'días', opciones: null });
    expect(a.umbral_aprobacion_gasto).toMatchObject({ tipo: 'importe', min: 0, unidad: 'USD' });
    expect(a.umbral_doble_aprobacion?.ayuda).toMatch(/0: nunca/);
    expect(a.sugerencias_anonimas).toMatchObject({ tipo: 'si_no', nombre: 'Se pueden enviar sugerencias anónimas' });
  });

  it('no se guarda cualquier cosa: cada valor se comprueba según su tipo y nada queda a medias', async () => {
    const { s, norte, adminNorte } = await preparar();
    const poner = (ajustes: Record<string, string | number>) =>
      s.request('PUT', `/api/organizaciones/${norte}/configuracion`, { as: adminNorte, body: { ajustes } });
    const malos: Record<string, string>[] = [
      { moneda: 'XYZ' },
      { moneda: 'euros' },
      { dias_aviso_caducidad: 'treinta' },
      { dias_aviso_caducidad: '-5' },
      { dias_aviso_caducidad: '7.5' },
      { dias_aviso_caducidad: '366' },
      { umbral_aprobacion_gasto: 'mucho' },
      { umbral_aprobacion_gasto: '-100' },
      { umbral_aprobacion_gasto: '1e5' },
      { umbral_aprobacion_gasto: '0x10' },
      { umbral_aprobacion_gasto: '12.345' },
      { umbral_doble_aprobacion: '2000000000' },
      { sugerencias_anonimas: 'sí' },
      { sugerencias_anonimas: '2' },
      // Uno bueno con uno malo: no se guarda ninguno.
      { dias_aviso_caducidad: '15', umbral_aprobacion_gasto: 'abc' },
    ];
    for (const malo of malos) {
      const r = await poner(malo);
      expect(r.status, JSON.stringify(malo)).toBe(400);
    }
    const propios = await s.db
      .prepare('SELECT COUNT(*) AS n FROM organizacion_ajustes WHERE organizacion_id = ?')
      .bind(norte)
      .first<{ n: number }>();
    expect(propios?.n).toBe(0);

    // Lo bueno se guarda normalizado: coma decimal a punto, sin ceros de más, la moneda en mayúsculas.
    expect((await poner({ umbral_aprobacion_gasto: '250,5', dias_aviso_caducidad: '007', moneda: 'usd' })).status).toBe(
      200,
    );
    const conf = await s.api('GET', '/api/organizaciones/{id}/configuracion', {
      as: adminNorte,
      params: { id: norte },
    });
    const valor = (k: string) => conf.data.ajustes.find((x) => x.clave === k)?.valor;
    expect([valor('umbral_aprobacion_gasto'), valor('dias_aviso_caducidad'), valor('moneda')]).toEqual([
      '250.5',
      '7',
      'USD',
    ]);
  });
});
