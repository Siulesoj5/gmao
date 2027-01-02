import { describe, expect, it } from 'vitest';
import { elegir, loQueDejan, type Permiso } from '../../../apps/server/src/features/almacen/domain/ajeno.ts';
import { avisosDePermisos } from '../../../apps/server/src/features/almacen/infra/ajeno.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const [torno, fresa] = [await s.maquina({ codigo: 'TOR-1' }), await s.maquina({ codigo: 'FRE-1' })];
  const dueno = (
    await s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'CLI', nombre: 'Cliente', homologado: true } })
  ).data.id;
  const almacen = async (codigo: string, tipo: 'propio' | 'consigna' | 'terceros') =>
    (
      await s.api('POST', '/api/almacen/almacenes', {
        ...{ as: admin, body: { codigo, nombre: codigo, tipo, propietario_id: tipo === 'propio' ? null : dueno } },
      })
    ).data.id;
  const [nuestro, suyo] = [await almacen('NUE', 'propio'), await almacen('AJE', 'terceros')];
  const r = (
    await s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo: 'R-1', descripcion: 'Husillo' } })
  ).data.id;
  const entra = (almacen_id: number, cantidad: number, precio: number) =>
    s.api('POST', '/api/almacen/movimientos', {
      ...{ as: jefe, body: { tipo: 'entrada', repuesto_id: r, almacen_id, cantidad, precio } },
    });
  await entra(suyo, 10, 50);
  const orden = async (activo_id: number) =>
    (await s.db
      .prepare(
        "INSERT INTO ordenes (activo_id, titulo, tipo, estado, asignado_id) VALUES (?, 'x', 'correctiva', 'en_curso', ?) RETURNING id",
      )
      .bind(activo_id, jefe.id)
      .first<{ id: number }>())!.id;
  const o = await orden(torno);
  const sacar = (cantidad: number, mas: { devolver?: boolean; almacen_id?: number; orden?: number } = {}) =>
    s.api('POST', '/api/ordenes/{id}/materiales', {
      ...{ as: jefe, params: { id: mas.orden ?? o } },
      body: { repuesto_id: r, almacen_id: mas.almacen_id ?? suyo, cantidad, devolver: mas.devolver ?? false },
    });
  const permitir = (body: object, as = jefe) =>
    s.api('POST', '/api/almacen/ajeno/permisos', {
      ...{ as, body: { almacen_id: suyo, desde: HOY, documento: 'Correo', ...body } },
    });
  const ver = async () => (await s.api('GET', '/api/almacen/ajeno', { as: jefe })).data;
  return { s, admin, jefe, torno, fresa, dueno, nuestro, suyo, r, entra, orden, sacar, permitir, ver };
}

describe('material de otras empresas', () => {
  it('elige el permiso más concreto en el que cabe todo', () => {
    const p = (id: number, mas: Partial<Permiso>): Permiso => ({
      ...{ id, repuesto_id: null, activo_id: null, cantidad: null, usado: 0, desde: '2027-01-01', hasta: null },
      retirado: null,
      ...mas,
    });
    const x = { repuesto: 7, activo: 3, cantidad: 2, hoy: '2027-01-10' };
    const todo = p(1, {});
    const suyo = p(2, { repuesto_id: 7, cantidad: 5, usado: 3 });
    expect(elegir([todo, suyo], x)?.id).toBe(2);
    // Quedan 2: para 3 hay que usar el abierto.
    expect(elegir([todo, suyo], { ...x, cantidad: 3 })?.id).toBe(1);
    expect(elegir([p(3, { activo_id: 4 })], x)).toBeNull();
    expect(elegir([p(3, { hasta: '2027-01-09' })], x)).toBeNull();
    expect(elegir([p(3, { hasta: '2027-01-10' })], x)?.id).toBe(3);
    expect(loQueDejan([suyo])).toBe(2);
    expect(loQueDejan([suyo, todo])).toBeNull();
    expect(loQueDejan([])).toBe(0);
  });

  it('sin permiso no sale; con él, hasta su tope, y lo devuelto vuelve a contar', async () => {
    const t = await taller();
    expect((await t.sacar(1)).status).toBe(409);
    expect((await t.ver()).almacenes[0]!.articulos[0]).toMatchObject({ cantidad: 10, permiso: 'falta' });
    expect((await t.permitir({ repuesto_id: t.r, cantidad: 4 })).status).toBe(201);
    expect((await t.sacar(5)).status).toBe(409);
    expect((await t.sacar(3)).status).toBe(201);
    expect((await t.ver()).permisos[0]).toMatchObject({ usado: 3, cantidad: 4 });
    expect((await t.sacar(2)).status).toBe(409);
    expect((await t.sacar(2, { devolver: true })).status).toBe(201);
    expect((await t.ver()).almacenes[0]!.articulos[0]).toMatchObject({ cantidad: 9, permiso: 'hay', dejan: 3 });
    expect((await t.sacar(3)).status).toBe(201);
  });

  it('uno para una máquina no vale en otra, y retirado deja de valer', async () => {
    const t = await taller();
    const { id } = (await t.permitir({ activo_id: t.fresa })).data;
    expect((await t.sacar(1)).status).toBe(409);
    expect((await t.sacar(1, { orden: await t.orden(t.fresa) })).status).toBe(201);
    const retirar = (motivo: string) =>
      t.s.api('POST', '/api/almacen/ajeno/permisos/{id}/retirar', { as: t.jefe, params: { id }, body: { motivo } });
    expect((await retirar('')).status).toBe(400);
    expect((await retirar('Lo piden')).status).toBe(200);
    expect((await retirar('Lo piden')).status).toBe(409);
    expect((await t.sacar(1, { orden: await t.orden(t.fresa) })).status).toBe(409);
  });

  it('lo nuestro sale como siempre', async () => {
    const t = await taller();
    await t.entra(t.nuestro, 2, 50);
    expect((await t.sacar(1, { almacen_id: t.nuestro })).status).toBe(201);
  });

  it('al comprarlo pasa a ser nuestro y cuenta en el precio medio', async () => {
    const t = await taller();
    await t.entra(t.nuestro, 10, 50);
    await t.s.db.prepare('UPDATE repuestos SET precio = 50 WHERE id = ?').bind(t.r).run();
    const cambiar = (body: object) =>
      t.s.api('POST', '/api/almacen/ajeno/cambios', {
        as: t.jefe,
        body: {
          ...{ repuesto_id: t.r, de_id: t.suyo, a_id: t.nuestro, cantidad: 10, precio: 70, causa: 'compra' },
          ...{ documento: 'Factura 12', ...body },
        },
      });
    expect((await cambiar({ cantidad: 11 })).status).toBe(409);
    expect((await cambiar({ documento: '' })).status).toBe(400);
    expect((await cambiar({ a_id: t.suyo })).status).toBe(409);
    expect((await cambiar({})).status).toBe(201);
    // Había 10 nuestros a 50 € y entran 10 a 70 €: (500 + 700) / 20 = 60 €.
    const r = await t.s.db.prepare('SELECT precio FROM repuestos WHERE id = ?').bind(t.r).first<number>('precio');
    expect(r).toBe(60);
    const d = await t.ver();
    expect(d.almacenes[0]!.articulos).toEqual([]);
    expect(d.cambios).toMatchObject([{ codigo: 'R-1', cantidad: 10, precio: 70, de: 'Cliente', a: null }]);
  });

  it('un almacén con material no cambia de dueño editándolo', async () => {
    const t = await taller();
    const poner = (tipo: 'propio' | 'terceros') =>
      t.s.api('PUT', '/api/almacen/almacenes/{id}', {
        ...{ as: t.admin, params: { id: t.suyo } },
        body: { codigo: 'AJE', nombre: 'Ajeno', tipo, propietario_id: tipo === 'propio' ? null : t.dueno },
      });
    expect((await poner('propio')).status).toBe(409);
    expect((await poner('terceros')).status).toBe(200);
  });

  it('avisa antes de que se acabe un permiso, y solo lo apunta quien lleva el almacén', async () => {
    const t = await taller();
    const tecnico = await t.s.persona({ rol: 'tecnico' });
    expect((await t.permitir({}, tecnico)).status).toBe(403);
    await t.permitir({ desde: '2027-01-01', hasta: '2027-03-15' });
    expect(await avisosDePermisos(t.s.db, '2027-02-01')).toEqual([]);
    expect(await avisosDePermisos(t.s.db, '2027-03-01')).toMatchObject([
      { texto: 'El permiso para gastar lo de AJE se acaba el 15/03/2027' },
    ]);
  });
});
