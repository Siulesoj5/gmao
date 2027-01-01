import { describe, expect, it } from 'vitest';
import { porDueno } from '../../../apps/server/src/features/almacen/domain/inventario.ts';
import { finDelDia } from '../../../apps/server/src/features/calendario/domain/calendario.ts';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer } from '../support/server.ts';

/** El día en la planta, que de madrugada ya no es el de la hora universal. */
const d = (n: number) =>
  new Date(Date.now() + n * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const luis = await s.persona({ rol: 'tecnico' });
  const gen = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>())!.id;
  const mover = (repuesto_id: number, cantidad: number, almacen_id = gen, tipo: 'entrada' | 'ajuste' = 'ajuste') =>
    s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: { tipo, repuesto_id, almacen_id, cantidad, ...(tipo === 'entrada' ? { precio: 2 } : {}) },
    });
  const pieza = async (codigo: string, hay: number, almacen = gen, hueco = '') => {
    const { data } = await s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo, descripcion: codigo } });
    await mover(data.id, hay, almacen, 'entrada');
    // Ya estaba de antes, no de hoy.
    await s.db
      .prepare("UPDATE movimientos SET creado = '2020-01-01 00:00:00' WHERE repuesto_id = ?")
      .bind(data.id)
      .run();
    await s.db.prepare('UPDATE existencias SET hueco = ? WHERE repuesto_id = ?').bind(hueco, data.id).run();
    return data.id;
  };
  const preparar = async (b: object = {}, as = jefe) =>
    s.api('POST', '/api/almacen/inventarios', {
      as,
      body: { nombre: 'Fin de año', desde: d(-4), hasta: d(1), corte: d(-2), tolerancia: null, ...b },
    });
  const ver = async (id: number) =>
    (await s.api('GET', '/api/almacen/inventarios/{id}', { as: jefe, params: { id } })).data;
  const jornada = (id: number, b: object = {}) =>
    s.api('POST', '/api/almacen/inventarios/{id}/jornadas', {
      ...{ as: jefe, params: { id } },
      body: { almacen_id: gen, zona: '', dia: d(-4), responsable_id: null, ...b },
    });
  const empezar = (id: number, j: number, as = jefe) =>
    s.api('POST', '/api/almacen/inventarios/{id}/jornadas/{jornada}/empezar', { as, params: { id, jornada: j } });
  const contar = (id: number, repuesto: number, contada: number, as = ana) =>
    s.api('PUT', '/api/almacen/recuentos/{id}/repuestos/{repuesto}', {
      as,
      params: { id, repuesto },
      body: { contada },
    });
  const acabar = (id: number, justificacion = '') =>
    s.api('POST', '/api/almacen/recuentos/{id}/cerrar', { as: jefe, params: { id }, body: { justificacion } });
  const cerrar = (id: number, motivo = '', as = jefe) =>
    s.api('POST', '/api/almacen/inventarios/{id}/cerrar', { as, params: { id }, body: { motivo } });
  const informe = (id: number) => s.api('GET', '/api/almacen/inventarios/{id}/informe', { as: jefe, params: { id } });
  const hay = async (id: number) =>
    (await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id } })).data.existencias;
  return {
    s,
    admin,
    jefe,
    ana,
    luis,
    gen,
    mover,
    pieza,
    preparar,
    ver,
    jornada,
    empezar,
    contar,
    acabar,
    cerrar,
    informe,
    hay,
  };
}

describe('inventario del almacén en varios días', () => {
  // A mano: el día 28 el programa dice 10 y se cuentan 8. Antes del corte sale 1: al corte el programa dice 9 y hay 7.
  // Después del corte sale otra: quedan 8 antes de ajustar y 6 después.
  it('separa lo que se movió antes y después del corte', async () => {
    const t = await taller();
    const a = await t.pieza('A-1', 10);
    const { id } = (await t.preparar()).data;
    const j = (await t.jornada(id)).data.id;
    const r = (await t.empezar(id, j)).data.recuento_id;
    await t.contar(r, a, 8);
    const salida = async (dia: string) => {
      await t.mover(a, (await t.hay(a)) - 1);
      await t.s.db
        .prepare('UPDATE movimientos SET creado = ? WHERE id = (SELECT MAX(id) FROM movimientos)')
        .bind(`${dia} 09:00:00`)
        .run();
    };
    await salida(d(-3));
    await salida(d(-1));
    expect(await t.hay(a)).toBe(8);
    expect((await t.cerrar(id)).status).toBe(409);
    expect((await t.acabar(r)).data).toEqual({ ajustes: 1 });
    expect(await t.hay(a)).toBe(6);
    expect(await t.ver(id)).toMatchObject({ se_puede_cerrar: true, sin_contar: 0, jornadas_hechas: 1 });
    expect((await t.cerrar(id, '', t.ana)).status).toBe(403);
    expect((await t.cerrar(id)).status).toBe(200);
    // Lo de después ya no cambia el informe.
    await t.mover(a, 50);
    const { lineas, duenos } = (await t.informe(id)).data;
    expect(lineas).toMatchObject([{ libro: 9, diferencia: -2, hay: 7, precio: 2, valor: 14 }]);
    expect(duenos).toEqual([{ dueno: null, lineas: 1, libro: 18, valor: 14, falta: 4, sobra: 0 }]);
    expect((await t.cerrar(id)).status).toBe(409);
    expect((await t.jornada(id, { zona: 'B' })).status).toBe(409);
  });

  it('reparte el almacén por zonas sin que se pisen, y la empieza a quien le toca', async () => {
    const t = await taller();
    const a = await t.pieza('A-1', 3, t.gen, 'A-01');
    const b = await t.pieza('B-1', 3, t.gen, 'B-01');
    const { id } = (await t.preparar()).data;
    const ja = (await t.jornada(id, { zona: 'a', responsable_id: t.ana.id })).data.id;
    const jb = (await t.jornada(id, { zona: 'B', dia: d(0) })).data.id;
    expect((await t.jornada(id)).status).toBe(409);
    expect((await t.jornada(id, { zona: 'A-01' })).status).toBe(409);
    expect((await t.jornada(id, { zona: 'C', dia: d(9) })).status).toBe(400);
    expect((await t.empezar(id, ja, t.luis)).status).toBe(403);
    const ra = (await t.empezar(id, ja, t.ana)).data.recuento_id;
    expect((await t.empezar(id, ja)).status).toBe(409);
    const rb = (await t.empezar(id, jb)).data.recuento_id;
    const lineas = async (r: number) =>
      (await t.s.api('GET', '/api/almacen/recuentos/{id}', { as: t.ana, params: { id: r } })).data.lineas.map(
        (l) => l.repuesto_id,
      );
    expect([await lineas(ra), await lineas(rb)]).toEqual([[a], [b]]);
    expect((await t.contar(ra, b, 3)).status).toBe(409);
    await t.contar(ra, a, 3);
    await t.acabar(ra);
    expect((await t.ver(id)).jornadas).toMatchObject([
      { zona: 'A', estado: 'hecha', tarde: false, total: 1, contadas: 1 },
      { zona: 'B', estado: 'contando', tarde: false },
    ]);
    // Con una a medias no se cierra, y sin contar algo hay que explicarlo.
    expect((await t.cerrar(id, 'Da igual')).status).toBe(409);
    await t.acabar(rb, 'Estantería cerrada');
    expect((await t.cerrar(id)).status).toBe(400);
    expect((await t.cerrar(id, 'Estantería cerrada')).status).toBe(200);
    expect((await t.informe(id)).data.lineas.map((l) => l.diferencia)).toEqual([0, null]);
  });

  it('copia el del año pasado sin lo contado, y lo que no se ha empezado se puede borrar', async () => {
    const t = await taller();
    await t.pieza('A-1', 1);
    const { id } = (await t.preparar()).data;
    const j = (await t.jornada(id, { dia: d(-3), responsable_id: t.ana.id })).data.id;
    await t.empezar(id, j);
    const copia = (await t.preparar({ nombre: 'Otro año', desde: d(300), hasta: d(305), corte: d(305), copia_de: id }))
      .data.id;
    expect(await t.ver(copia)).toMatchObject({
      ...{ copia_de: id, total: 0, se_puede_cerrar: false },
      jornadas: [{ dia: d(301), responsable_id: t.ana.id, recuento_id: null, estado: 'sin_empezar' }],
    });
    const borrar = (n: number, as = t.jefe) =>
      t.s.api('DELETE', '/api/almacen/inventarios/{id}', { as, params: { id: n } });
    expect((await borrar(copia, t.ana)).status).toBe(403);
    expect((await borrar(id)).status).toBe(409);
    expect((await borrar(copia)).status).toBe(200);
    expect((await t.preparar({}, t.ana)).status).toBe(403);
    expect((await t.preparar({ hasta: d(-9) })).status).toBe(400);
  });

  it('avisa a quien le toca contar y de lo que se ha quedado atrás, y guarda el corte con el precio del día', async () => {
    const t = await taller();
    const a = await t.pieza('A-1', 5, t.gen, 'A');
    const { id } = (await t.preparar()).data;
    await t.jornada(id, { zona: 'A' });
    await t.jornada(id, { zona: 'B', dia: d(1), responsable_id: t.ana.id });
    await revisarAvisos(t.s.db, d(0));
    const textos = async (as: typeof t.ana) =>
      (await t.s.api('GET', '/api/notificaciones', { as })).data.lista.map((n: { texto: string }) => n.texto);
    expect(await textos(t.ana)).toEqual([expect.stringContaining('Te toca contar')]);
    expect(await textos(t.jefe)).toEqual([expect.stringContaining('no está acabado')]);
    await t.s.db.prepare('UPDATE repuestos SET precio = 9 WHERE id = ?').bind(a).run();
    const j = (await t.ver(id)).jornadas[0]!.id;
    const r = (await t.empezar(id, j)).data.recuento_id;
    await t.contar(r, a, 5);
    await t.acabar(r);
    await t.cerrar(id, 'La B está vacía');
    expect((await t.informe(id)).data.lineas).toMatchObject([{ precio: 2, valor: 10 }]);
  });
});

describe('lo que hay que explicar antes de ajustar', () => {
  it('una diferencia que vale más de lo marcado', async () => {
    const t = await taller();
    const a = await t.pieza('A-1', 10);
    const { id } = (await t.preparar({ tolerancia: 5 })).data;
    const r = (await t.empezar(id, (await t.jornada(id)).data.id)).data.recuento_id;
    await t.contar(r, a, 7);
    expect((await t.acabar(r)).status).toBe(409);
    const explicar = (as = t.jefe) =>
      t.s.api('PUT', '/api/almacen/recuentos/{id}/repuestos/{repuesto}/motivo', {
        ...{ as, params: { id: r, repuesto: a }, body: { motivo: 'Se usaron en el taller y no se apuntaron' } },
      });
    expect((await explicar(t.ana)).status).toBe(403);
    await explicar();
    // Contarlo otra vez borra la explicación.
    await t.contar(r, a, 6);
    expect((await t.acabar(r)).status).toBe(409);
    await explicar();
    expect((await t.acabar(r)).data).toEqual({ ajustes: 1 });
    expect(await t.hay(a)).toBe(6);
  });

  it('una falta que deja una orden sin su repuesto', async () => {
    const t = await taller();
    const a = await t.pieza('A-1', 10);
    const activo = await t.s.maquina({});
    const orden = (
      await t.s.api('POST', '/api/ordenes', {
        as: t.jefe,
        body: { activo_id: activo, titulo: 'Cambiar', tipo: 'mejora' },
      })
    ).data.id;
    await t.s.db
      .prepare('INSERT INTO orden_reservas (orden_id, repuesto_id, cantidad) VALUES (?, ?, 9)')
      .bind(orden, a)
      .run();
    const r = (
      await t.s.api('POST', '/api/almacen/recuentos', { as: t.jefe, body: { almacen_id: t.gen, nombre: 'Enero' } })
    ).data.id;
    await t.contar(r, a, 9);
    expect(
      (await t.s.api('GET', '/api/almacen/recuentos/{id}', { as: t.jefe, params: { id: r } })).data.lineas,
    ).toMatchObject([{ por_explicar: '' }]);
    await t.contar(r, a, 8);
    expect((await t.acabar(r)).status).toBe(409);
    await t.contar(r, a, 9);
    expect((await t.acabar(r)).status).toBe(200);
  });
});

describe('traer lo contado de una hoja', () => {
  it('un cero es cero, una casilla vacía falta, y repetirla no cambia nada', async () => {
    const t = await taller();
    const [a, b, c] = [await t.pieza('A-1', 10), await t.pieza('B-1', 5), await t.pieza('C-1', 5)];
    const r = (
      await t.s.api('POST', '/api/almacen/recuentos', { as: t.jefe, body: { almacen_id: t.gen, nombre: 'Enero' } })
    ).data.id;
    const mandar = async (filas: Record<string, unknown>[], contado_el: string | null = null, validar = false) =>
      t.s.api('POST', '/api/almacen/recuentos/{id}/importar', {
        ...{ as: t.ana, params: { id: r }, body: { filas, validar, contado_el } },
      });
    const mal = (
      await mandar([
        { codigo: 'A-1', contada: 3 },
        { codigo: 'NO', contada: 1 },
        { codigo: 'a-1', contada: 1 },
      ])
    ).data;
    expect(mal.errores.map((e) => e.fila)).toEqual([3, 4]);
    // Se contó hace una hora y después ha salido una: se compara con lo que había entonces.
    const antes = new Date(Date.now() - 3_600_000).toISOString();
    await t.mover(a, 9);
    const filas = [
      { codigo: 'a-1', contada: '9,0' },
      { codigo: 'B-1', contada: 0 },
      { codigo: 'C-1', contada: '' },
    ];
    expect((await mandar(filas, antes, true)).data).toMatchObject({ contadas: 2, vacias: 1, errores: [] });
    expect((await mandar(filas, antes)).data).toEqual({ contadas: 2, iguales: 0, vacias: 1, errores: [] });
    expect((await mandar(filas, antes)).data).toMatchObject({ contadas: 0, iguales: 2 });
    const { lineas } = (await t.s.api('GET', '/api/almacen/recuentos/{id}', { as: t.ana, params: { id: r } })).data;
    expect(Object.fromEntries(lineas.map((l) => [l.repuesto_id, [l.habia, l.contada]]))).toEqual({
      ...{ [a]: [10, 9], [b]: [5, 0], [c]: [null, null] },
    });
    expect([await t.hay(a), await t.hay(b)]).toEqual([9, 5]);
    await t.acabar(r, 'Falta uno');
    expect([await t.hay(a), await t.hay(b), await t.hay(c)]).toEqual([8, 0, 5]);
  });
});

// A mano: nuestro, 9 a 2 € son 18 €, faltan 2 (4 €): 14 €. Del proveedor, 3 a 10 € son 30 € y sobra 1: 40 €.
it('no suma lo nuestro con lo de otros', () => {
  expect(
    porDueno([
      { dueno: 'Norte', libro: 3, diferencia: 1, precio: 10 },
      { dueno: null, libro: 9, diferencia: -2, precio: 2 },
    ]),
  ).toEqual([
    { dueno: null, lineas: 1, libro: 18, valor: 14, falta: 4, sobra: 0 },
    { dueno: 'Norte', lineas: 1, libro: 30, valor: 40, falta: 0, sobra: 10 },
  ]);
});

// En la península son dos horas más que UTC en verano y una en invierno; en Canarias, una menos.
it('sabe cuándo acaba un día con el reloj de cada sitio', () => {
  expect(finDelDia('Europe/Madrid', '2026-12-31')).toBe('2026-12-31 22:59:59');
  expect(finDelDia('Europe/Madrid', '2026-07-01')).toBe('2026-07-01 21:59:59');
  expect(finDelDia('Atlantic/Canary', '2026-12-31')).toBe('2026-12-31 23:59:59');
});

it('la planificación enseña qué días se cuenta cada almacén', async () => {
  const t = await taller();
  await t.pieza('A-1', 10);
  const { id } = (await t.preparar()).data;
  const j = (await t.jornada(id, { dia: d(-3) })).data.id;
  const plan = async () =>
    (await t.s.api('GET', '/api/plan', { as: t.jefe, query: { desde: d(-3), hasta: d(0) } })).data.recuentos;
  expect(await plan()).toMatchObject([{ id: j, inventario: 'Fin de año', dia: d(-3), zona: '', hecho: false }]);
  await t.acabar((await t.empezar(id, j)).data.recuento_id, 'No dio tiempo');
  expect((await plan())[0]!.hecho).toBe(true);
});
