import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * Roles propios de cada organización: parten de un rol del programa (la plantilla) y le añaden o le quitan permisos.
 * Cambiar el de una organización no cambia la plantilla ni el de otra, y nadie da un permiso que no tiene.
 *
 * Norte (con una nave debajo) y Sur, cada una con su administración y un técnico.
 */
async function preparar() {
  const s = createTestServer();
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const nave = await s.organizacion({ codigo: 'NAVE', nombre: 'Nave Norte', padre_id: norte });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const adminNorte = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const adminNave = await s.persona({ rol: 'administrador', organizacion_id: nave, nombre: 'Admin Nave' });
  const adminSur = await s.persona({ rol: 'administrador', organizacion_id: sur, nombre: 'Admin Sur' });
  const tecNorte = await s.persona({ rol: 'tecnico', organizacion_id: norte, nombre: 'Técnico Norte' });
  const tecNave = await s.persona({ rol: 'tecnico', organizacion_id: nave, nombre: 'Técnico Nave' });
  const tecSur = await s.persona({ rol: 'tecnico', organizacion_id: sur, nombre: 'Técnico Sur' });
  return { s, norte, nave, sur, adminNorte, adminNave, adminSur, tecNorte, tecNave, tecSur };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

const crear = (s: S, as: PersonaDePrueba, body: Record<string, unknown>) =>
  s.request('POST', '/api/roles', { as, body });
const lista = async (s: S, as: PersonaDePrueba) => (await s.api('GET', '/api/roles', { as })).data;
const permisos = async (s: S, as: PersonaDePrueba) => (await s.api('GET', '/api/yo', { as })).data.permisos;
const dar = (s: S, as: PersonaDePrueba, a: PersonaDePrueba, rol_propio_id: number | null) =>
  s.request('PATCH', `/api/usuarios/${a.id}`, { as, body: { rol_propio_id } });

/** Técnico que no saca repuestos del almacén y ve los costes. */
const SIN_ALMACEN = {
  nombre: 'Técnico sin almacén',
  plantilla: 'tecnico',
  descripcion: 'Para quien no saca repuestos',
  cambios: [
    { permiso: 'almacen.consumir', concedido: false },
    { permiso: 'costes.ver', concedido: true },
  ],
};

async function creado(s: S, as: PersonaDePrueba, body: Record<string, unknown> = SIN_ALMACEN): Promise<number> {
  const r = await crear(s, as, body);
  expect(r.status).toBe(201);
  return ((await r.json()) as { id: number }).id;
}

describe('roles propios', () => {
  it('un rol propio cambia lo que puede quien lo tiene, y la plantilla sigue igual para los demás', async () => {
    const { s, adminNorte, tecNorte, tecSur } = await preparar();
    const id = await creado(s, adminNorte);
    expect((await dar(s, adminNorte, tecNorte, id)).status).toBe(200);
    const suyos = await permisos(s, tecNorte);
    expect(suyos).toContain('costes.ver');
    expect(suyos).not.toContain('almacen.consumir');
    expect(suyos).toContain('ordenes.ejecutar');
    // El técnico de Sur sigue con el rol del programa tal cual.
    const otros = await permisos(s, tecSur);
    expect(otros).toContain('almacen.consumir');
    expect(otros).not.toContain('costes.ver');
    const r = (await lista(s, adminNorte)).roles.find((x) => x.id === id)!;
    expect(r).toMatchObject({ plantilla: 'tecnico', personas: 1, heredado: false, quitados: ['almacen.consumir'] });
    expect((await lista(s, adminNorte)).plantillas.find((p) => p.rol === 'tecnico')!.permisos).toContain(
      'almacen.consumir',
    );
    // La persona sale con su rol propio, y en la simulación de permisos se ve de dónde viene.
    const yo = await s.api('GET', '/api/usuarios', { as: adminNorte });
    expect(yo.data.find((p) => p.id === tecNorte.id)).toMatchObject({ rol: 'tecnico', rol_propio_id: id });
  });

  it('cambiar el rol de una organización no cambia el de otra con el mismo nombre', async () => {
    const { s, adminNorte, adminSur, tecNorte, tecSur } = await preparar();
    const deNorte = await creado(s, adminNorte);
    const deSur = await creado(s, adminSur);
    await dar(s, adminNorte, tecNorte, deNorte);
    await dar(s, adminSur, tecSur, deSur);
    const cambio = await s.request('PUT', `/api/roles/${deNorte}`, {
      as: adminNorte,
      body: { cambios: [{ permiso: 'costes.ver', concedido: true }], motivo: 'Vuelven a sacar repuestos' },
    });
    expect(cambio.status).toBe(200);
    expect(await permisos(s, tecNorte)).toContain('almacen.consumir');
    expect(await permisos(s, tecSur)).not.toContain('almacen.consumir');
    // Sur no ve el de Norte, ni lo cambia.
    expect((await lista(s, adminSur)).roles.map((r) => r.id)).toEqual([deSur]);
    expect((await s.request('PUT', `/api/roles/${deNorte}`, { as: adminSur, body: { nombre: 'Otro' } })).status).toBe(
      404,
    );
    expect((await dar(s, adminSur, tecSur, deNorte)).status).toBe(404);
  });

  it('la nave ve el rol de Norte y lo da, pero solo se cambia en Norte', async () => {
    const { s, adminNorte, adminNave, tecNave } = await preparar();
    const id = await creado(s, adminNorte);
    const r = (await lista(s, adminNave)).roles.find((x) => x.id === id);
    expect(r).toMatchObject({ heredado: true, organizacion: 'Planta Norte' });
    expect((await dar(s, adminNave, tecNave, id)).status).toBe(200);
    expect(await permisos(s, tecNave)).toContain('costes.ver');
    const cambio = await s.request('PUT', `/api/roles/${id}`, { as: adminNave, body: { nombre: 'Mío' } });
    expect(cambio.status).toBe(403);
    expect(await cambio.text()).toContain('se cambia allí');
  });

  it('nadie añade ni da un permiso que no tiene; los centrales no se añaden', async () => {
    const { s, norte, adminNorte, tecNorte } = await preparar();
    // Una responsable que gestiona las personas, pero que no aprueba gastos.
    const jefa = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Jefa Norte' });
    await s.db
      .prepare(
        "INSERT INTO usuario_permisos (usuario_id, organizacion_id, permiso, concedido, motivo) VALUES (?, ?, 'usuarios.gestionar', 1, 'prueba')",
      )
      .bind(jefa.id, norte)
      .run();
    await s.conSegundoFactor(jefa.id);
    const mas = await crear(s, jefa, {
      nombre: 'Técnico que aprueba',
      plantilla: 'tecnico',
      cambios: [{ permiso: 'compras.aprobar', concedido: true }],
    });
    expect(mas.status).toBe(403);
    expect(await mas.text()).toContain('compras.aprobar');
    // El que crea quien sí lo tiene, ella no lo da.
    const id = await creado(s, adminNorte, {
      nombre: 'Técnico que aprueba',
      plantilla: 'tecnico',
      cambios: [{ permiso: 'compras.aprobar', concedido: true }],
    });
    expect((await dar(s, jefa, tecNorte, id)).status).toBe(403);
    const central = await crear(s, adminNorte, {
      nombre: 'Con catálogos',
      plantilla: 'tecnico',
      cambios: [{ permiso: 'catalogos.gestionar', concedido: true }],
    });
    expect(central.status).toBe(409);
    // Ni plantillas que no lo son, ni nombres de los roles del programa, ni cambios que no cambian nada.
    expect((await crear(s, adminNorte, { nombre: 'Soporte propio', plantilla: 'soporte', cambios: [] })).status).toBe(
      400,
    );
    expect(
      (await crear(s, adminNorte, { nombre: 'Técnico de mantenimiento', plantilla: 'tecnico', cambios: [] })).status,
    ).toBe(409);
    const nada = await crear(s, adminNorte, {
      nombre: 'Igual',
      plantilla: 'tecnico',
      cambios: [{ permiso: 'ordenes.ejecutar', concedido: true }],
    });
    expect(nada.status).toBe(400);
    // Nadie se da un rol a sí mismo, y quien no gestiona personas no ve los roles.
    expect((await dar(s, adminNorte, adminNorte, id)).status).toBe(400);
    expect((await s.request('GET', '/api/roles', { as: tecNorte })).status).toBe(403);
  });

  it('un rol que alguien tiene no se borra; desactivarlo pide motivo y devuelve a la plantilla', async () => {
    const { s, adminNorte, tecNorte } = await preparar();
    const id = await creado(s, adminNorte);
    await dar(s, adminNorte, tecNorte, id);
    expect((await s.request('DELETE', `/api/roles/${id}`, { as: adminNorte })).status).toBe(409);
    expect((await s.request('PUT', `/api/roles/${id}`, { as: adminNorte, body: { activo: false } })).status).toBe(400);
    const r = await s.request('PUT', `/api/roles/${id}`, {
      as: adminNorte,
      body: { activo: false, motivo: 'Se reorganiza el taller' },
    });
    expect(r.status).toBe(200);
    const suyos = await permisos(s, tecNorte);
    expect(suyos).toContain('almacen.consumir');
    expect(suyos).not.toContain('costes.ver');
    // Desactivado no se da; quitado de la persona, se borra.
    const otro = await s.persona({
      rol: 'tecnico',
      organizacion_id: (await lista(s, adminNorte)).roles[0]!.organizacion_id,
    });
    expect((await dar(s, adminNorte, otro, id)).status).toBe(409);
    expect((await dar(s, adminNorte, tecNorte, null)).status).toBe(200);
    expect((await s.request('DELETE', `/api/roles/${id}`, { as: adminNorte })).status).toBe(200);
    const apuntes = await s.db
      .prepare("SELECT accion, detalle, motivo FROM auditoria WHERE accion LIKE 'rol.%' ORDER BY id")
      .all<{ accion: string; detalle: string; motivo: string }>();
    expect(apuntes.results.map((a) => a.accion)).toEqual(['rol.creado', 'rol.cambiado', 'rol.borrado']);
    expect(apuntes.results[1]).toMatchObject({ motivo: 'Se reorganiza el taller' });
  });

  it('cambiar el rol del programa quita el rol propio', async () => {
    const { s, adminNorte, tecNorte } = await preparar();
    const id = await creado(s, adminNorte);
    await dar(s, adminNorte, tecNorte, id);
    expect(
      (await s.request('PATCH', `/api/usuarios/${tecNorte.id}`, { as: adminNorte, body: { rol: 'operador' } })).status,
    ).toBe(200);
    const yo = await s.api('GET', '/api/usuarios', { as: adminNorte });
    expect(yo.data.find((p) => p.id === tecNorte.id)).toMatchObject({ rol: 'operador', rol_propio_id: null });
    // El rol y el rol propio a la vez solo si el rol es su plantilla.
    const mal = await s.request('PATCH', `/api/usuarios/${tecNorte.id}`, {
      as: adminNorte,
      body: { rol: 'operador', rol_propio_id: id },
    });
    expect(mal.status).toBe(400);
  });

  it('los avisos por permiso llegan a quien lo tiene por su rol propio, y no a quien se lo quita', async () => {
    const { s, norte, adminNorte, tecNorte } = await preparar();
    const jefa = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Jefa Norte' });
    const gestiona = await creado(s, adminNorte, {
      nombre: 'Técnico que gestiona sugerencias',
      plantilla: 'tecnico',
      cambios: [{ permiso: 'sugerencias.gestionar', concedido: true }],
    });
    const noGestiona = await creado(s, adminNorte, {
      nombre: 'Responsable sin sugerencias',
      plantilla: 'responsable',
      cambios: [{ permiso: 'sugerencias.gestionar', concedido: false }],
    });
    await dar(s, adminNorte, tecNorte, gestiona);
    await dar(s, adminNorte, jefa, noGestiona);
    const operario = await s.persona({ rol: 'operador', organizacion_id: norte });
    expect(
      (await s.request('POST', '/api/sugerencias', { as: operario, body: { texto: 'Poner una luz en el torno' } }))
        .status,
    ).toBe(201);
    const { results } = await s.db
      .prepare("SELECT usuario_id FROM notificaciones WHERE texto LIKE 'Sugerencia nueva%'")
      .all<{ usuario_id: number }>();
    const avisados = results.map((r) => r.usuario_id);
    expect(avisados).toContain(tecNorte.id);
    expect(avisados).toContain(adminNorte.id);
    expect(avisados).not.toContain(jefa.id);
  });
});
