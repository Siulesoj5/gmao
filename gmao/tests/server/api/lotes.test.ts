import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { enAlmacen, queCaducaAntes } from '../../../apps/web/src/lib/features/almacen/lotes.ts';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function almacen(control: 'lote' | 'serie') {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'administrador' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const id = (
    await s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo: 'R-1', descripcion: 'Rodamiento' } })
  ).data.id;
  const gen = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>())!.id;
  const llevar = (c: 'no' | 'lote' | 'serie', as = jefe) =>
    s.api('PUT', '/api/almacen/repuestos/{id}/control', { as, params: { id }, body: { control: c } });
  type Lote = { codigo: string; cantidad?: number; caduca?: string | null };
  const entra = (cantidad: number, lotes?: Lote[]) =>
    s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: { tipo: 'entrada', repuesto_id: id, almacen_id: gen, cantidad, precio: 2, ...(lotes ? { lotes } : {}) },
    });
  const contar = (cantidad: number, lote_id: number | null) =>
    s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: { tipo: 'ajuste', repuesto_id: id, almacen_id: gen, cantidad, lote_id },
    });
  const ver = async () => (await s.api('GET', '/api/almacen/repuestos/{id}/lotes', { as: jefe, params: { id } })).data;
  const lote = async (codigo: string) => (await ver()).lotes.find((l) => l.codigo === codigo)!;
  const orden = (
    await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Cambiar', tipo: 'correctiva', asignado_id: tec.id },
    })
  ).data.id;
  const sacar = (cantidad: number, lote_id: number | null, devolver = false, motivo_lote = '') =>
    s.api('POST', '/api/ordenes/{id}/materiales', {
      as: tec,
      params: { id: orden },
      body: { repuesto_id: id, almacen_id: gen, cantidad, lote_id, devolver, motivo_lote },
    });
  if (control === 'serie') await llevar('serie');
  return { s, jefe, tec, id, gen, orden, llevar, entra, contar, ver, lote, sacar };
}

describe('lotes', () => {
  it('lo que ya había queda sin lote y se puede gastar; lo que entra después lleva el suyo', async () => {
    const t = await almacen('lote');
    await t.entra(3);
    expect((await t.llevar('lote', t.tec)).status).toBe(403);
    expect((await t.llevar('lote')).status).toBe(200);
    expect((await t.entra(5)).status).toBe(400);
    expect(
      (
        await t.entra(5, [
          { codigo: 'L1', cantidad: 2 },
          { codigo: 'L2', cantidad: 3 },
        ])
      ).status,
    ).toBe(201);
    expect(await t.ver()).toMatchObject({ control: 'lote', sueltas: [{ cantidad: 3 }] });
    expect((await t.sacar(4, null)).status).toBe(400);
    expect((await t.sacar(2, null)).status).toBe(201);
    expect(await t.ver()).toMatchObject({ sueltas: [{ cantidad: 1 }] });
    // Ya hay lotes: no se puede dejar de llevar así.
    expect((await t.llevar('no')).status).toBe(409);
  });

  it('para no usar el que antes caduca hay que decir por qué, y queda apuntado', async () => {
    const t = await almacen('lote');
    await t.llevar('lote');
    await t.entra(8, [
      { codigo: 'SIN', cantidad: 2 },
      { codigo: 'TARDE', cantidad: 2, caduca: dia(300) },
      { codigo: 'PRONTO', cantidad: 2, caduca: dia(30) },
      { codigo: 'PASADO', cantidad: 2, caduca: dia(-3) },
    ]);
    const id = async (c: string) => (await t.lote(c)).id;
    expect(await t.sacar(1, await id('TARDE'))).toMatchObject({
      ...{ status: 409, data: { error: expect.stringContaining('PRONTO caduca antes') } },
    });
    expect((await t.sacar(1, await id('SIN'))).status).toBe(409);
    expect((await t.sacar(1, await id('TARDE'), false, 'El otro está empezado')).status).toBe(201);
    const m = await t.s.db
      .prepare("SELECT comentario FROM movimientos WHERE tipo = 'salida' ORDER BY id DESC LIMIT 1")
      .first<{ comentario: string }>();
    expect(m!.comentario).toBe('Se deja PRONTO, que caduca antes: El otro está empezado');
    // Con el que antes caduca no se pregunta nada, ni con los demás cuando ya no queda de ese.
    expect((await t.sacar(2, await id('PRONTO'))).status).toBe(201);
    expect((await t.sacar(1, await id('TARDE'))).status).toBe(201);
    const d = await t.ver();
    expect(queCaducaAntes(enAlmacen(d, t.gen), await id('SIN'))).toBeNull();
  });

  it('sale de un lote, vuelve a él y queda en qué orden se usó', async () => {
    const t = await almacen('lote');
    await t.llevar('lote');
    await t.entra(5, [
      { codigo: 'L1', cantidad: 2 },
      { codigo: 'L2', cantidad: 3 },
    ]);
    const [l1, l2] = [await t.lote('L1'), await t.lote('L2')];
    expect((await t.sacar(3, l1.id)).status).toBe(409);
    expect((await t.sacar(2, l1.id)).status).toBe(201);
    expect(await t.lote('L1')).toMatchObject({
      hay: 0,
      ordenes: [{ orden_id: t.orden, maquina: 'TOR-1', cantidad: 2 }],
    });
    // Lo que salió de L1 no vuelve a L2.
    expect((await t.sacar(1, l2.id, true)).status).toBe(400);
    expect((await t.sacar(1, l1.id, true)).status).toBe(201);
    expect(await t.lote('L1')).toMatchObject({ hay: 1, ordenes: [{ cantidad: 1 }] });
    const o = (await t.s.api('GET', '/api/ordenes/{id}', { as: t.tec, params: { id: t.orden } })).data;
    expect(o.materiales).toMatchObject([{ lote: 'L1', cantidad: 1, coste: 2 }]);
  });

  it('un lote caducado o retirado no se usa, y avisa antes de caducar', async () => {
    const t = await almacen('lote');
    await t.llevar('lote');
    await t.entra(3, [
      { codigo: 'HOY', cantidad: 1, caduca: dia(0) },
      { codigo: 'AYER', cantidad: 1, caduca: dia(-1) },
      { codigo: 'LEJOS', cantidad: 1, caduca: dia(400) },
    ]);
    expect((await t.sacar(1, (await t.lote('AYER')).id)).status).toBe(409);
    expect((await t.sacar(1, (await t.lote('HOY')).id)).status).toBe(201);
    const lejos = await t.lote('LEJOS');
    const cambiar = (retirado: string, as = t.jefe) =>
      t.s.api('PUT', '/api/almacen/lotes/{id}', {
        ...{ as, params: { id: lejos.id }, body: { caduca: lejos.caduca, certificado: 'C-7', retirado } },
      });
    expect((await cambiar('Poros', t.tec)).status).toBe(403);
    await cambiar('Poros');
    expect((await t.sacar(1, lejos.id)).status).toBe(409);
    expect((await t.entra(1, [{ codigo: 'lejos' }])).status).toBe(409);
    await cambiar('');
    expect((await t.entra(1, [{ codigo: 'lejos', caduca: dia(300) }])).status).toBe(409);
    expect((await t.entra(1, [{ codigo: 'lejos' }])).status).toBe(201);
    expect(await t.lote('LEJOS')).toMatchObject({ hay: 2, certificado: 'C-7', caduca: dia(400) });
    const avisos = async () =>
      (await t.s.api('GET', '/api/notificaciones', { as: t.jefe })).data.lista.filter((n) =>
        n.texto.startsWith('R-1, '),
      );
    await revisarAvisos(t.s.db, dia(0));
    await revisarAvisos(t.s.db, dia(0));
    expect((await avisos()).map((n) => n.texto)).toEqual([`R-1, AYER: caducó el ${dia(-1)}`]);
  });

  it('se cuenta lote a lote, y el recuento general no adivina de cuál falta', async () => {
    const t = await almacen('lote');
    await t.llevar('lote');
    await t.entra(5, [{ codigo: 'L1' }]);
    const recuento = (
      await t.s.api('POST', '/api/almacen/recuentos', { as: t.jefe, body: { almacen_id: t.gen, nombre: 'Enero' } })
    ).data.id;
    const params = { id: recuento, repuesto: t.id };
    const contado = (contada: number) =>
      t.s.api('PUT', '/api/almacen/recuentos/{id}/repuestos/{repuesto}', { as: t.jefe, params, body: { contada } });
    const cerrar = () =>
      t.s.api('POST', '/api/almacen/recuentos/{id}/cerrar', { as: t.jefe, params: { id: recuento }, body: {} });
    await contado(4);
    expect((await cerrar()).status).toBe(409);
    expect((await t.contar(4, (await t.lote('L1')).id)).status).toBe(201);
    expect(await t.lote('L1')).toMatchObject({ hay: 4 });
    await contado(4);
    expect((await cerrar()).status).toBe(200);
  });
});

describe('números de serie', () => {
  it('uno por pieza, y la misma no entra dos veces hasta que sale', async () => {
    const t = await almacen('serie');
    expect((await t.entra(2, [{ codigo: 'S1' }])).status).toBe(400);
    expect((await t.entra(2, [{ codigo: 'S1' }, { codigo: 'S2' }])).status).toBe(201);
    expect((await t.entra(1, [{ codigo: 'S1' }])).status).toBe(409);
    const s1 = await t.lote('S1');
    expect((await t.sacar(1, null)).status).toBe(400);
    expect((await t.sacar(2, s1.id)).status).toBe(409);
    expect((await t.sacar(1, s1.id)).status).toBe(201);
    expect((await t.entra(1, [{ codigo: 'S1' }])).status).toBe(201);
    expect(await t.lote('S1')).toMatchObject({ hay: 1 });
  });

  it('se traslada, se recibe de un pedido y se devuelve al proveedor la que se dice', async () => {
    const t = await almacen('serie');
    const { s, jefe, id, gen } = t;
    const dos = (await s.api('POST', '/api/almacen/almacenes', { as: jefe, body: { codigo: 'DOS', nombre: 'Dos' } }))
      .data.id;
    const prov = (await s.api('POST', '/api/proveedores', { as: jefe, body: { codigo: 'ACE', nombre: 'Aceros' } })).data
      .id;
    const pedido = (
      await s.api('POST', '/api/almacen/pedidos', {
        as: jefe,
        body: { proveedor_id: prov, lineas: [{ repuesto_id: id, cantidad: 2, precio: 3 }] },
      })
    ).data.id;
    const params = { id: pedido };
    await s.api('POST', '/api/almacen/pedidos/{id}/acciones', { as: jefe, params, body: { accion: 'enviar' } });
    const linea = (await s.api('GET', '/api/almacen/pedidos/{id}', { as: jefe, params })).data.lineas[0]!;
    expect(linea.control).toBe('serie');
    const recibir = (lotes: { codigo: string }[]) =>
      s.api('POST', '/api/almacen/pedidos/{id}/recepcion', {
        ...{ as: jefe, params },
        body: { almacen_id: gen, lineas: [{ linea_id: linea.id, cantidad: 2, lotes }] },
      });
    expect((await recibir([])).status).toBe(400);
    expect((await recibir([{ codigo: 'P1' }, { codigo: 'P2' }])).status).toBe(200);
    const p1 = await t.lote('P1');
    const pasar = (lote_id: number | null) =>
      s.api('POST', '/api/almacen/traslados', {
        ...{ as: jefe, body: { repuesto_id: id, de_id: gen, a_id: dos, cantidad: 1, lote_id } },
      });
    expect((await pasar(null)).status).toBe(400);
    expect((await pasar(p1.id)).status).toBe(201);
    expect((await t.lote('P1')).por_almacen).toEqual([{ almacen_id: dos, almacen: 'Dos', cantidad: 1 }]);
    const devolver = (almacen_id: number) =>
      s.api('POST', '/api/almacen/pedidos/{id}/devolucion', {
        ...{ as: jefe, params },
        body: { linea_id: linea.id, almacen_id, cantidad: 1, motivo: 'Golpeado', lote_id: p1.id },
      });
    expect((await devolver(gen)).status).toBe(409);
    expect((await devolver(dos)).status).toBe(200);
    expect(await t.lote('P1')).toMatchObject({ hay: 0 });
  });

  it('lo que llega para revisar dice cuáles son al aceptarlo', async () => {
    const t = await almacen('serie');
    const { s, jefe, id, gen } = t;
    const prov = (await s.api('POST', '/api/proveedores', { as: jefe, body: { codigo: 'ACE', nombre: 'Aceros' } })).data
      .id;
    const params = {
      id: (
        await s.api('POST', '/api/almacen/pedidos', {
          as: jefe,
          body: { proveedor_id: prov, lineas: [{ repuesto_id: id, cantidad: 2, precio: 3 }] },
        })
      ).data.id,
    };
    await s.api('POST', '/api/almacen/pedidos/{id}/acciones', { as: jefe, params, body: { accion: 'enviar' } });
    const linea_id = (await s.api('GET', '/api/almacen/pedidos/{id}', { as: jefe, params })).data.lineas[0]!.id;
    const lineas = [{ linea_id, cantidad: 2, revisar: true }];
    const llega = await s.api('POST', '/api/almacen/pedidos/{id}/recepcion', {
      ...{ as: jefe, params, body: { almacen_id: gen, lineas } },
    });
    expect(llega.status).toBe(200);
    const rev = (await s.api('GET', '/api/almacen/revisiones', { as: jefe })).data[0]!;
    expect(rev.control).toBe('serie');
    const decidir = (lotes?: { codigo: string }[]) =>
      s.api('POST', '/api/almacen/revisiones/{id}/decision', {
        ...{ as: jefe, params: { id: rev.id } },
        body: { aceptada: 1, comentario: 'Golpe', destino: 'reponer', ...(lotes ? { lotes } : {}) },
      });
    expect((await decidir()).status).toBe(400);
    expect((await decidir([{ codigo: 'R1' }])).status).toBe(200);
    expect((await t.ver()).lotes).toMatchObject([{ codigo: 'R1', hay: 1 }]);
  });
});
