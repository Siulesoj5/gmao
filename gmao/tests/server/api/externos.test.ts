import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

type Servidor = ReturnType<typeof createTestServer>;
type Persona = Awaited<ReturnType<Servidor['persona']>>;

/** Apunta algo a una persona y lo da por bueno. */
async function papel(s: Servidor, as: Persona, usuario_id: number, tipo: string, caduca: string) {
  const { data } = await s.api('POST', '/api/habilitaciones', {
    as,
    body: { usuario_id, tipo, clase: 'norma', caduca },
  });
  await s.api('POST', '/api/habilitaciones/{id}/estado', {
    as,
    params: { id: data.id },
    body: { estado: 'valida', nota: 'El carné original' },
  });
}

async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const op = await s.persona({ rol: 'operador' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const nueva = (activo_id = torno) =>
    s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id, titulo: 'Revisión', tipo: 'correctiva', prioridad: 3 },
    });
  return { s, admin, jefe, tec, op, torno, nueva };
}

describe('habilitaciones por persona y máquina', () => {
  it('no deja asignar la orden a quien no está habilitado para la máquina', async () => {
    const { s, admin, jefe, tec, torno, nueva } = await preparar();
    const trafo = await s.maquina({ codigo: 'CT-01' });
    await s.api('PUT', '/api/activos/{id}/habilitaciones', {
      as: jefe,
      params: { id: trafo },
      body: { tipos: ['ELEC-CUA'], personas: [] },
    });
    const o = await nueva(trafo);
    const params = { id: o.data.id };
    const asignar = () =>
      s.request('POST', `/api/ordenes/${o.data.id}/acciones`, {
        as: jefe,
        body: { accion: 'asignar', asignado_id: tec.id },
      });
    const r = await asignar();
    expect(r.status).toBe(409);
    expect((await r.json()).error).toMatch(/Trabajador cualificado en riesgo eléctrico/);
    const quien = await s.api('GET', '/api/asignables', { as: jefe, query: { activo_id: trafo } });
    expect(quien.data.find((p) => p.id === tec.id)?.le_falta).toEqual(['Trabajador cualificado en riesgo eléctrico']);

    await papel(s, admin, tec.id, 'ELEC-CUA', '2099-01-01');
    expect((await asignar()).status).toBe(200);
    expect((await s.api('GET', '/api/ordenes/{id}', { as: jefe, params })).data.asignado_id).toBe(tec.id);

    // Una máquina con lista de personas habilitadas solo admite a esas.
    await s.api('PUT', '/api/activos/{id}/habilitaciones', {
      as: jefe,
      params: { id: torno },
      body: { tipos: [], personas: [{ usuario_id: jefe.id, caduca: null }] },
    });
    const o2 = await nueva(torno);
    const r2 = await s.request('POST', `/api/ordenes/${o2.data.id}/acciones`, {
      as: jefe,
      body: { accion: 'asignar', asignado_id: tec.id },
    });
    expect(r2.status).toBe(409);
    const ficha = await s.api('GET', '/api/activos/{id}', { as: jefe, params: { id: torno } });
    expect(ficha.data.personas_habilitadas).toEqual([{ usuario_id: jefe.id, nombre: jefe.nombre, caduca: null }]);
  });
});

describe('órdenes externas y mixtas', () => {
  async function conProveedor() {
    const x = await preparar();
    const prov = await x.s.api('POST', '/api/proveedores', {
      as: x.admin,
      body: {
        codigo: 'ELEC',
        nombre: 'Electricidad Ejemplo',
        tipo: 'servicio_tecnico',
        homologado_hasta: '2099-12-31',
      },
    });
    const caducado = await x.s.api('POST', '/api/proveedores', {
      as: x.admin,
      body: { codigo: 'VIEJO', nombre: 'Proveedor caducado', tipo: 'servicio_tecnico', homologado_hasta: '2020-01-01' },
    });
    return { ...x, prov: prov.data.id, caducado: caducado.data.id };
  }

  it('pide proveedor homologado y motivo, y el gasto lo aprueba quien tiene el permiso económico', async () => {
    const { s, admin, jefe, tec, prov, caducado, nueva } = await conProveedor();
    const o = await nueva();
    const id = o.data.id;
    const params = { id };
    const externalizar = (body: Record<string, unknown>) =>
      s.request('PUT', `/api/ordenes/${id}/externalizacion`, { as: jefe, body });
    expect((await externalizar({ ejecucion: 'externa', proveedor_id: prov })).status).toBe(400); // sin motivo
    expect(
      (await externalizar({ ejecucion: 'externa', proveedor_id: caducado, motivo_externalizacion: 'GARANTIA' })).status,
    ).toBe(409);
    const ok = await externalizar({
      ejecucion: 'mixta',
      proveedor_id: prov,
      motivo_externalizacion: 'ESPECIALISTA',
      presupuesto_externo: 800,
    });
    expect(ok.status).toBe(200);
    const det = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params });
    expect(det.data).toMatchObject({
      ejecucion: 'mixta',
      proveedor_id: prov,
      presupuesto_externo: 800,
      gasto_aprobado: null,
    });

    await s.api('POST', '/api/ordenes/{id}/acciones', {
      as: jefe,
      params,
      body: { accion: 'asignar', asignado_id: tec.id },
    });
    const iniciar = () => s.request('POST', `/api/ordenes/${id}/acciones`, { as: tec, body: { accion: 'iniciar' } });
    const bloqueada = await iniciar();
    expect(bloqueada.status).toBe(409);
    expect((await bloqueada.json()).error).toMatch(/aprueben el gasto/);

    // El responsable planifica pero no aprueba gastos; dirección, con el permiso económico, sí.
    expect((await s.request('POST', `/api/ordenes/${id}/aprobar-gasto`, { as: jefe })).status).toBe(403);
    const direccion = await s.persona({ rol: 'consulta' });
    await s.api('PUT', '/api/usuarios/{id}/permisos', {
      as: admin,
      params: { id: direccion.id },
      body: { permisos: [{ permiso: 'compras.aprobar', concedido: true }] },
    });
    expect((await s.api('POST', '/api/ordenes/{id}/aprobar-gasto', { as: direccion, params })).status).toBe(200);
    expect((await iniciar()).status).toBe(200);
    const fin = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params });
    expect(fin.data.gasto_aprobado_por).toBe(direccion.nombre);
  });

  it('por debajo del umbral de la organización no hace falta aprobar; cambiar el presupuesto anula la aprobación', async () => {
    const { s, admin, jefe, tec, prov, nueva } = await conProveedor();
    await s.api('PUT', '/api/organizaciones/{id}/configuracion', {
      as: admin,
      params: { id: 1 },
      body: { ajustes: { umbral_aprobacion_gasto: 500 } },
    });
    const o = await nueva();
    const params = { id: o.data.id };
    const poner = (presupuesto_externo: number) =>
      s.api('PUT', '/api/ordenes/{id}/externalizacion', {
        as: jefe,
        params,
        body: { ejecucion: 'externa', proveedor_id: prov, motivo_externalizacion: 'REGLAMENTO', presupuesto_externo },
      });
    await poner(900);
    await s.api('POST', '/api/ordenes/{id}/aprobar-gasto', { as: admin, params });
    await poner(950);
    expect((await s.api('GET', '/api/ordenes/{id}', { as: jefe, params })).data.gasto_aprobado).toBeNull();
    await poner(300);
    await s.api('POST', '/api/ordenes/{id}/acciones', {
      as: jefe,
      params,
      body: { accion: 'asignar', asignado_id: tec.id },
    });
    expect(
      (await s.api('POST', '/api/ordenes/{id}/acciones', { as: tec, params, body: { accion: 'iniciar' } })).status,
    ).toBe(200);
  });

  it('el gasto se puede rechazar con un motivo: no se empieza, sale del panel y cambiar el presupuesto lo quita', async () => {
    const { s, admin, jefe, tec, prov, nueva } = await conProveedor();
    const o = await nueva();
    const id = o.data.id;
    const params = { id };
    const poner = (presupuesto_externo: number) =>
      s.api('PUT', '/api/ordenes/{id}/externalizacion', {
        as: jefe,
        params,
        body: { ejecucion: 'externa', proveedor_id: prov, motivo_externalizacion: 'ESPECIALISTA', presupuesto_externo },
      });
    await poner(2340);
    await s.api('POST', '/api/ordenes/{id}/acciones', {
      as: jefe,
      params,
      body: { accion: 'asignar', asignado_id: tec.id },
    });
    const rechazar = (body: Record<string, unknown>, as = admin) =>
      s.request('POST', `/api/ordenes/${id}/rechazar-gasto`, { as, body });

    expect((await rechazar({ motivo: 'Caro' }, jefe)).status).toBe(403); // planifica, pero no tiene el permiso económico
    expect((await rechazar({ motivo: '' })).status).toBe(400);
    expect((await rechazar({ motivo: 'Pedir otro presupuesto: es el doble que el año pasado' })).status).toBe(200);
    expect((await rechazar({ motivo: 'Otra vez' })).status).toBe(409);

    const det = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params });
    expect(det.data).toMatchObject({
      gasto_aprobado: null,
      gasto_rechazado_por: admin.nombre,
      gasto_rechazo_motivo: 'Pedir otro presupuesto: es el doble que el año pasado',
    });
    const iniciar = await s.request('POST', `/api/ordenes/${id}/acciones`, { as: tec, body: { accion: 'iniciar' } });
    expect(iniciar.status).toBe(409);
    expect((await iniciar.json()).error).toMatch(/rechazado/);
    expect((await s.request('POST', `/api/ordenes/${id}/aprobar-gasto`, { as: admin })).status).toBe(409);
    const panel = await s.api('GET', '/api/panel', { as: admin });
    expect(panel.data.gastos_por_aprobar.map((g) => g.orden_id)).not.toContain(id);
    const audit = await s.db
      .prepare("SELECT motivo FROM auditoria WHERE accion = 'ordenes.rechazar_gasto'")
      .first<{ motivo: string }>();
    expect(audit?.motivo).toBe('Pedir otro presupuesto: es el doble que el año pasado');

    // Un presupuesto nuevo quita el rechazo y vuelve a pedir aprobación.
    await poner(1800);
    const otra = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params });
    expect(otra.data.gasto_rechazado).toBeNull();
    expect((await s.api('GET', '/api/panel', { as: admin })).data.gastos_por_aprobar.map((g) => g.orden_id)).toContain(
      id,
    );
    expect((await s.api('POST', '/api/ordenes/{id}/aprobar-gasto', { as: admin, params })).status).toBe(200);
  });

  it('con el módulo de servicios externos apagado solo hay órdenes internas', async () => {
    const { s, admin, jefe, prov, nueva } = await conProveedor();
    await s.api('PUT', '/api/organizaciones/{id}/configuracion', {
      as: admin,
      params: { id: 1 },
      body: { modulos: { externos: false } },
    });
    const o = await nueva();
    const r = await s.request('PUT', `/api/ordenes/${o.data.id}/externalizacion`, {
      as: jefe,
      body: { ejecucion: 'externa', proveedor_id: prov, motivo_externalizacion: 'COSTE' },
    });
    expect(r.status).toBe(403);
  });
});

describe('reservas de repuestos para una orden', () => {
  it('lo reservado deja de estar disponible para otras órdenes', async () => {
    const { s, jefe, nueva } = await preparar();
    const rep = await s.api('POST', '/api/almacen/repuestos', {
      as: jefe,
      body: { codigo: '6205', descripcion: 'Rodamiento 6205', stock_minimo: 2, stock_critico: 1 },
    });
    const gen = await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>();
    await s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: { tipo: 'entrada', repuesto_id: rep.data.id, almacen_id: gen!.id, cantidad: 3, precio: 6 },
    });
    const o1 = await nueva();
    const o2 = await nueva();
    const reservar = (id: number, cantidad: number) =>
      s.request('POST', `/api/ordenes/${id}/reservas`, { as: jefe, body: { repuesto_id: rep.data.id, cantidad } });
    expect((await reservar(o1.data.id, 2)).status).toBe(201);
    const r2 = await reservar(o2.data.id, 2);
    expect(r2.status).toBe(409);
    expect((await r2.json()).error).toMatch(/quedan 1/);
    // Cambiar la propia reserva no cuenta lo que ya tenía reservado.
    expect((await reservar(o1.data.id, 3)).status).toBe(201);
    const ficha = await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id: rep.data.id } });
    expect(ficha.data).toMatchObject({ existencias: 3, reservado: 3, nivel: 'critico' });
    const det = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id: o1.data.id } });
    expect(det.data.reservas).toEqual([expect.objectContaining({ codigo: '6205', cantidad: 3, sacada: 0 })]);
    await s.api('DELETE', '/api/ordenes/{id}/reservas/{repuesto}', {
      as: jefe,
      params: { id: o1.data.id, repuesto: rep.data.id },
    });
    expect((await reservar(o2.data.id, 2)).status).toBe(201);
  });

  it('herramientas e instrumentos van en el mismo catálogo y se filtran por clase', async () => {
    const { s, jefe } = await preparar();
    await s.api('POST', '/api/almacen/repuestos', {
      as: jefe,
      body: {
        codigo: 'MIC-25',
        descripcion: 'Micrómetro 0-25',
        clase: 'instrumento',
        proxima_calibracion: '2027-03-01',
      },
    });
    await s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo: 'R-1', descripcion: 'Retén' } });
    const inst = await s.api('GET', '/api/almacen/repuestos', { as: jefe, query: { clase: 'instrumento' } });
    expect(inst.data.map((r) => [r.codigo, r.clase, r.proxima_calibracion])).toEqual([
      ['MIC-25', 'instrumento', '2027-03-01'],
    ]);
  });

  it('las existencias en consigna están disponibles pero no se valoran como propias', async () => {
    const { s, admin, jefe } = await preparar();
    const prov = await s.api('POST', '/api/proveedores', {
      as: admin,
      body: { codigo: 'ROD', nombre: 'Rodamientos Ejemplo', tipo: 'repuestos' },
    });
    const cons = await s.api('POST', '/api/almacen/almacenes', {
      as: admin,
      body: { codigo: 'CONS', nombre: 'Consigna', tipo: 'consigna', propietario_id: prov.data.id },
    });
    const sinDueno = await s.request('POST', '/api/almacen/almacenes', {
      as: admin,
      body: { codigo: 'CONS2', nombre: 'Consigna 2', tipo: 'consigna' },
    });
    expect(sinDueno.status).toBe(400);
    const rep = await s.api('POST', '/api/almacen/repuestos', {
      as: jefe,
      body: { codigo: '6206', descripcion: 'Rodamiento' },
    });
    await s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: { tipo: 'entrada', repuesto_id: rep.data.id, almacen_id: cons.data.id, cantidad: 10, precio: 5 },
    });
    const r = await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id: rep.data.id } });
    expect(r.data).toMatchObject({ existencias: 10, existencias_propias: 0, valor: 0 });
    expect(r.data.por_almacen.find((a) => a.almacen_codigo === 'CONS')?.almacen_tipo).toBe('consigna');
  });
});

describe('buzón de sugerencias', () => {
  it('se envía, se contesta, se convierte en orden de mejora, y la anónima no dice de quién es', async () => {
    const { s, admin, jefe, op, torno } = await preparar();
    const anonima = await s.api('POST', '/api/sugerencias', {
      as: op,
      body: { categoria: 'seguridad', texto: 'Falta una barandilla en la escalera', anonima: true },
    });
    expect(anonima.status).toBe(201);
    const mia = await s.api('POST', '/api/sugerencias', {
      as: op,
      body: { categoria: 'mejora', texto: 'Juego de llaves a pie de máquina', activo_id: torno },
    });
    const todas = await s.api('GET', '/api/sugerencias', { as: jefe });
    expect(todas.data).toHaveLength(2);
    expect(todas.data.find((x) => x.id === anonima.data.id)).toMatchObject({ anonima: true, autor: null });
    expect(todas.data.find((x) => x.id === mia.data.id)?.autor).toBe(op.nombre);
    const propias = await s.api('GET', '/api/sugerencias', { as: op });
    expect(propias.data.map((x) => x.id)).toEqual([mia.data.id]);
    expect(propias.data[0]?.mia).toBe(true);
    expect(
      (await s.request('PUT', `/api/sugerencias/${mia.data.id}`, { as: op, body: { estado: 'hecha' } })).status,
    ).toBe(403);

    await s.api('PUT', '/api/sugerencias/{id}', {
      as: jefe,
      params: { id: mia.data.id },
      body: { estado: 'en_estudio', respuesta: 'Lo miramos esta semana' },
    });
    const aviso = await s.api('GET', '/api/notificaciones', { as: op });
    expect(JSON.stringify(aviso.data)).toMatch(/en estudio/);
    const orden = await s.api('POST', '/api/sugerencias/{id}/orden', {
      as: jefe,
      params: { id: mia.data.id },
      body: {},
    });
    expect(orden.status).toBe(201);
    const o = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id: orden.data.id } });
    expect(o.data).toMatchObject({ tipo: 'mejora', activo_id: torno, descripcion: 'Juego de llaves a pie de máquina' });
    const sin = await s.request('POST', `/api/sugerencias/${anonima.data.id}/orden`, { as: jefe, body: {} });
    expect(sin.status).toBe(400); // no dice sobre qué máquina

    await s.api('PUT', '/api/organizaciones/{id}/configuracion', {
      as: admin,
      params: { id: 1 },
      body: { ajustes: { sugerencias_anonimas: '0' } },
    });
    const prohibida = await s.request('POST', '/api/sugerencias', { as: op, body: { texto: 'Otra', anonima: true } });
    expect(prohibida.status).toBe(400);
  });

  it('cada organización tiene su buzón', async () => {
    const { s, jefe, op } = await preparar();
    const otra = await s.organizacion();
    const jefaOtra = await s.persona({ rol: 'responsable', organizacion_id: otra });
    await s.api('POST', '/api/sugerencias', { as: op, body: { texto: 'Mejorar la luz' } });
    expect((await s.api('GET', '/api/sugerencias', { as: jefe })).data).toHaveLength(1);
    expect((await s.api('GET', '/api/sugerencias', { as: jefaOtra })).data).toHaveLength(0);
  });
});

describe('panel de control', () => {
  it('resume órdenes, gastos por aprobar, stock y caducidades de la organización', async () => {
    const { s, admin, jefe, tec, torno, nueva } = await preparar();
    const prov = await s.api('POST', '/api/proveedores', {
      as: admin,
      body: { codigo: 'P', nombre: 'Proveedor que caduca', tipo: 'servicio_tecnico', homologado_hasta: '2099-01-01' },
    });
    const o = await nueva();
    await s.api('PUT', '/api/ordenes/{id}/externalizacion', {
      as: jefe,
      params: { id: o.data.id },
      body: {
        ejecucion: 'externa',
        proveedor_id: prov.data.id,
        motivo_externalizacion: 'CAPACIDAD',
        presupuesto_externo: 450,
      },
    });
    await nueva();
    await papel(s, admin, tec.id, 'ALTURA', '2020-01-01');
    const p = await s.api('GET', '/api/panel', { as: jefe });
    expect(p.status).toBe(200);
    expect(p.data.ordenes).toMatchObject({ abiertas: 2, por_ejecucion: { interna: 1, externa: 1, mixta: 0 } });
    expect(p.data.gastos_por_aprobar).toEqual([
      expect.objectContaining({ orden_id: o.data.id, importe: 450, activo_codigo: 'TOR-01' }),
    ]);
    expect(p.data.caducidades).toEqual([
      expect.objectContaining({ tipo: 'habilitacion', id: tec.id, estado: 'caducada', fecha: '2020-01-01' }),
    ]);
    expect(p.data.moneda).toEqual({ codigo: 'EUR', simbolo: '€' });
    expect(p.data.sugerencias_nuevas).toBe(0);
    expect(torno).toBeGreaterThan(0);
    expect((await s.request('GET', '/api/panel', { as: tec })).status).toBe(403);
  });
});

describe('tablas maestras nuevas', () => {
  it('monedas, centros de coste, motivos, habilitaciones y niveles se administran como las demás', async () => {
    const { s, admin } = await preparar();
    const m = await s.api('GET', '/api/maestros/{lista}', { as: admin, params: { lista: 'monedas' } });
    expect(m.data.filas.find((f) => f.codigo === 'EUR')).toMatchObject({ detalle: '€' });
    const h = await s.api('GET', '/api/maestros/{lista}', { as: admin, params: { lista: 'habilitaciones' } });
    expect(h.data.filas.find((f) => f.codigo === 'ELEC-CUA')?.detalle).toMatch(/RD 614\/2001/);
    const alta = await s.api('POST', '/api/maestros/{lista}', {
      as: admin,
      params: { lista: 'centros_coste' },
      body: { codigo: 'PROD', nombre: 'Producción' },
    });
    expect(alta.status).toBe(201);
  });
});
