import { describe, expect, it } from 'vitest';
import { comparar } from '../../../apps/web/src/lib/features/activos/versiones-piezas.ts';
import { createTestServer } from '../support/server.ts';

const POTENCIA = { clave: 'potencia', nombre: 'Potencia', tipo: 'numero', unidad: 'kW', decimales: 2 } as const;

async function taller() {
  const s = await createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const id = await s.maquina({ codigo: 'TOR-1', clase: 'TOR' });
  const clase = (await s.api('GET', '/api/activos/{id}', { as: jefe, params: { id } })).data.clase_id!;
  const version = async () => (await s.api('GET', '/api/activos/{id}', { as: jefe, params: { id } })).data.version;
  return { s, admin, jefe, tec, id, clase, version };
}

describe('datos técnicos de una máquina', () => {
  it('se ponen con su versión, y lo que no se sabe es distinto de lo que falta', async () => {
    const { s, jefe, tec, id, version } = await taller();
    const leer = async () => (await s.api('GET', '/api/activos/{id}/tecnica', { as: tec, params: { id } })).data;
    const poner = async (as: typeof jefe, valores: object[], mas: object = {}) =>
      s.request('PUT', `/api/activos/${id}/tecnica`, {
        as,
        body: { version: 0, version_ficha: await version(), valores, ...mas },
      });
    const v = [
      { clave: 'potencia', estado: 'valor', valor: '7.5' },
      { clave: 'presion', estado: 'no_aplica' },
      { clave: 'masa', estado: 'desconocido' },
    ];
    expect((await poner(tec, v)).status).toBe(403);
    expect((await poner(jefe, v, { version_ficha: 99 })).status).toBe(409);
    expect((await poner(jefe, v, { version: 3 })).status).toBe(409);
    expect((await poner(jefe, [{ clave: 'potencia', estado: 'valor', valor: 'mucha' }])).status).toBe(400);
    expect((await poner(jefe, v)).status).toBe(200);
    expect((await leer()).campos.map((x) => [x.clave, x.estado, x.valor])).toEqual([
      ['potencia', 'valor', '7.5'],
      ['tension', 'pendiente', null],
      ['intensidad', 'pendiente', null],
      ['presion', 'no_aplica', null],
      ['velocidad', 'pendiente', null],
      ['masa', 'desconocido', null],
    ]);
    // Quitar un valor lo deja otra vez pendiente.
    expect((await poner(jefe, [{ clave: 'potencia', estado: 'pendiente' }])).status).toBe(200);
    expect((await leer()).campos[0]).toMatchObject({ estado: 'pendiente', valor: null });
  });

  it('mientras no tiene el suyo, enseña el de su modelo', async () => {
    const { s, tec, id } = await taller();
    await s.db.batch([
      s.db
        .prepare(
          `INSERT INTO modelos_maquina (id, clase_id, fabricante, nombre, potencia_kw)
         SELECT 77, clase_id, 'F', 'M', 5.5 FROM activos WHERE id = ?`,
        )
        .bind(id),
      s.db.prepare('UPDATE activos SET modelo_id = 77 WHERE id = ?').bind(id),
    ]);
    const t = (await s.api('GET', '/api/activos/{id}/tecnica', { as: tec, params: { id } })).data;
    expect(t.campos[0]).toMatchObject({ estado: 'pendiente', valor: null, del_modelo: '5.5' });
  });

  it('cambiar lo que se pide avisa de a cuántas afecta y no convierte ni borra nada', async () => {
    const { s, admin, jefe, tec, id, clase, version } = await taller();
    await s.api('PUT', '/api/activos/{id}/tecnica', {
      as: jefe,
      params: { id },
      body: {
        ...{ version: 0, version_ficha: await version() },
        valores: [{ clave: 'potencia', estado: 'valor', valor: '7.5' }],
      },
    });
    const params = { clase };
    const campos = [
      { ...POTENCIA, unidad: 'CV' },
      { nombre: 'Husillo', tipo: 'texto' as const },
    ];
    const guardar = (as: typeof jefe, v = 0) =>
      s.api('PUT', '/api/plantillas-tecnicas/{clase}', { as, params, body: { version: v, campos, motivo: 'Placa' } });
    expect((await guardar(jefe)).status).toBe(403);
    const impacto = (
      await s.api('POST', '/api/plantillas-tecnicas/{clase}/impacto', { as: admin, params, body: { campos } })
    ).data;
    expect(impacto).toHaveLength(6);
    expect(impacto[0]).toEqual({ nombre: 'Potencia', cambia: true, maquinas: 1 });
    expect(impacto[1]).toEqual({ nombre: 'Tensión', cambia: false, maquinas: 0 });
    expect((await guardar(admin)).status).toBe(200);
    expect((await guardar(admin)).status).toBe(409);
    const t = (await s.api('GET', '/api/activos/{id}/tecnica', { as: tec, params: { id } })).data;
    expect(t.version).toBe(1);
    expect(t.campos.map((x) => [x.clave, x.unidad, x.valor])).toEqual([
      ['potencia', 'CV', null],
      ['husillo', '', null],
    ]);
    expect(t.anteriores).toEqual([{ nombre: 'Potencia', tipo: 'numero', unidad: 'kW', valor: '7.5' }]);
  });
});

describe('piezas de una máquina', () => {
  it('salen con las de sus partes, y cambiarlas no toca el almacén', async () => {
    const { s, jefe, tec, id, version } = await taller();
    const husillo = await s.maquina({ codigo: 'TOR-1-H' });
    const nuevo = async (codigo: string) =>
      (
        await s.api('POST', '/api/almacen/repuestos', {
          as: jefe,
          body: { codigo, descripcion: `Pieza ${codigo}`, familia: 'ROD', stock_minimo: 0, punto_pedido: 0 },
        })
      ).data.id;
    const [r1, r2] = [await nuevo('R-1'), await nuevo('R-2')];
    await s.db.batch([
      s.db.prepare('UPDATE activos SET padre_id = ? WHERE id = ?').bind(id, husillo),
      s.db
        .prepare('INSERT INTO repuestos_activos (repuesto_id, activo_id, cantidad) VALUES (?, ?, 1)')
        .bind(r2, husillo),
    ]);
    const params = { id };
    const pieza = { repuesto_id: r1, cantidad: 2, posicion: 'Cabezal', funcion: 'Apoyo del eje', notas: 'Con grasa' };
    const poner = async (piezas: object[], as = jefe) =>
      s.request('PUT', `/api/activos/${id}/piezas`, { as, body: { version: await version(), piezas } });
    expect((await poner([pieza], tec)).status).toBe(403);
    expect((await poner([pieza, pieza])).status).toBe(400);
    expect((await poner([{ repuesto_id: 9999, cantidad: 1 }])).status).toBe(400);
    expect((await poner([{ ...pieza, cantidad: 0 }])).status).toBe(400);
    const antes = await s.db.prepare('SELECT COUNT(*) AS n FROM movimientos').first();
    expect((await poner([pieza])).status).toBe(200);
    expect(await s.db.prepare('SELECT COUNT(*) AS n FROM movimientos').first()).toEqual(antes);
    const leer = async () => (await s.api('GET', '/api/activos/{id}/piezas', { as: tec, params })).data;
    const arbol = await leer();
    expect(arbol.map((n) => [n.codigo, n.nivel, n.piezas.map((p) => p.codigo)])).toEqual([
      ['TOR-1', 0, ['R-1']],
      ['TOR-1-H', 1, ['R-2']],
    ]);
    expect(arbol[0]!.piezas[0]).toMatchObject({ ...pieza, existencias: 0 });

    // Cambiar las máquinas desde el repuesto conserva dónde va y para qué.
    await s.api('PUT', '/api/almacen/repuestos/{id}/maquinas', {
      as: jefe,
      params: { id: r1 },
      body: { maquinas: [{ activo_id: id, cantidad: 4 }] },
    });
    expect((await leer())[0]!.piezas[0]).toMatchObject({ ...pieza, cantidad: 4 });
  });

  it('cada cambio guarda la lista entera, desde cuándo vale y por qué', async () => {
    const { s, jefe, tec, id, version } = await taller();
    const nuevo = async (codigo: string) =>
      (await s.db
        .prepare('INSERT INTO repuestos (codigo, descripcion) VALUES (?1, ?1) RETURNING id')
        .bind(codigo)
        .first<{ id: number }>())!.id;
    const [r1, r2] = [await nuevo('R-1'), await nuevo('R-2')];
    // Lo que ya llevaba antes de que se guardaran las versiones.
    await s.db
      .prepare('INSERT INTO repuestos_activos (repuesto_id, activo_id, cantidad) VALUES (?, ?, 2)')
      .bind(r1, id)
      .run();
    const poner = async (piezas: object[], x: object = {}) =>
      s.request('PUT', `/api/activos/${id}/piezas`, { as: jefe, body: { version: await version(), piezas, ...x } });
    const ver = async () =>
      (await s.api('GET', '/api/activos/{id}/piezas/versiones', { as: tec, params: { id } })).data;
    const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const dos = { repuesto_id: r2, cantidad: 1, posicion: 'Mesa' };
    expect((await poner([dos])).status).toBe(400);
    expect((await poner([dos], { motivo: 'x', desde: dia(1) })).status).toBe(400);
    expect((await poner([{ repuesto_id: r1, cantidad: 4 }, dos], { motivo: 'Refuerzo', desde: dia(-5) })).status).toBe(
      200,
    );
    const l = await ver();
    expect(l.map((v) => [v.numero, v.desde, v.motivo])).toEqual([
      [2, dia(-5), 'Refuerzo'],
      [1, null, 'Como estaba'],
    ]);
    expect(comparar(l[1]!.piezas, l[0]!.piezas).map((d) => [d.codigo, d.que, d.detalle])).toEqual([
      ['R-1', 'cambia', 'de 2 a 4 ud'],
      ['R-2', 'entra', '1 ud'],
    ]);
    expect(comparar(l[0]!.piezas, l[1]!.piezas).map((d) => d.que)).toEqual(['cambia', 'sale']);
    expect(comparar(l[0]!.piezas, l[0]!.piezas)).toEqual([]);
    expect((await poner([dos], { motivo: 'x', desde: dia(-6) })).status).toBe(400);

    // Guardar lo mismo no hace otra versión; quitarla desde el repuesto, sí.
    await poner([{ repuesto_id: r1, cantidad: 4 }, dos], { motivo: 'Nada' });
    expect(await ver()).toHaveLength(2);
    await s.api('PUT', '/api/almacen/repuestos/{id}/maquinas', {
      ...{ as: jefe, params: { id: r1 }, body: { maquinas: [] } },
    });
    expect((await ver())[0]).toMatchObject({
      ...{ numero: 3, motivo: 'Desde la ficha del repuesto', piezas: [{ codigo: 'R-2', posicion: 'Mesa' }] },
    });
    const otra = await s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
    const ajeno = await s.persona({ rol: 'responsable', organizacion_id: otra });
    expect((await s.api('GET', '/api/activos/{id}/piezas/versiones', { as: ajeno, params: { id } })).status).toBe(404);
  });
});
