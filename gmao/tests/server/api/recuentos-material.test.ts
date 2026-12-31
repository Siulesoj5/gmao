import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const luis = await s.persona({ rol: 'tecnico' });
  const gen = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>())!.id;
  const articulo = async (codigo: string, clase: 'epi' | 'herramienta') => {
    const { data } = await s.api('POST', '/api/almacen/repuestos', {
      as: jefe,
      body: { codigo, descripcion: codigo, clase, ...(clase === 'epi' ? { epi: 'CASCO' } : {}) },
    });
    await s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: { tipo: 'entrada', repuesto_id: data.id, almacen_id: gen, cantidad: 10, precio: 5 },
    });
    return data.id;
  };
  const dar = async (persona: typeof ana, repuesto_id: number, cantidad: number) =>
    (
      await s.api('POST', '/api/entregas', {
        as: jefe,
        body: { persona_id: persona.id, modo: 'suyo', repuesto_id, almacen_id: gen, cantidad },
      })
    ).data.id;
  const llave = await articulo('LLAVE', 'herramienta');
  const casco = await articulo('CASCO', 'epi');
  const suyas = await dar(ana, llave, 3);
  await dar(ana, casco, 1);
  await dar(luis, llave, 1);
  const empezar = (b: object = {}, as = jefe) =>
    s.api('POST', '/api/entregas/recuentos', { as, body: { nombre: 'Anual', ...b } });
  const mias = async (as: typeof ana) => (await s.api('GET', '/api/entregas/recuentos/mios', { as })).data;
  const ver = async (id: number) =>
    (await s.api('GET', '/api/entregas/recuentos/{id}', { as: jefe, params: { id } })).data;
  const contar = (l: { id: number; recuento_id: number }, hay: number, as = ana) =>
    s.api('POST', '/api/entregas/recuentos/{id}/lineas/{linea}/contar', {
      ...{ as, params: { id: l.recuento_id, linea: l.id } },
      body: { hay },
    });
  const resolver = (
    l: { id: number; recuento_id: number },
    que: 'perdido' | 'correcta',
    nota = 'En una obra',
    as = jefe,
  ) =>
    s.api('POST', '/api/entregas/recuentos/{id}/lineas/{linea}/resolver', {
      ...{ as, params: { id: l.recuento_id, linea: l.id } },
      body: { que, nota },
    });
  const cerrar = (id: number, justificacion = '') =>
    s.api('POST', '/api/entregas/recuentos/{id}/cerrar', { as: jefe, params: { id }, body: { justificacion } });
  return { s, jefe, ana, luis, gen, llave, suyas, empezar, mias, ver, contar, resolver, cerrar };
}

describe('recuento de lo entregado', () => {
  it('cada uno cuenta lo suyo, lo que falta se decide y deja de constar sin tocar el almacén', async () => {
    const t = await taller();
    expect((await t.empezar({}, t.ana)).status).toBe(403);
    const { id } = (await t.empezar()).data;
    const [casco, llaves] = await t.mias(t.ana);
    expect([casco!.nombre, llaves!.nombre]).toEqual(['CASCO', 'LLAVE']);
    expect((await t.contar(llaves!, 1, t.luis)).status).toBe(404);
    expect((await t.contar(casco!, 1)).status).toBe(201);
    expect((await t.contar(llaves!, 1)).status).toBe(201);
    expect(await t.mias(t.ana)).toEqual([]);
    expect((await t.ver(id)).resumen).toEqual({ total: 3, faltan: 1, no_cuadran: 1 });
    expect((await t.cerrar(id, 'Da igual')).status).toBe(409);
    expect((await t.resolver(casco!, 'perdido')).status).toBe(409);
    expect((await t.resolver(llaves!, 'perdido', 'En una obra', t.ana)).status).toBe(403);
    expect((await t.resolver(llaves!, 'perdido')).status).toBe(201);
    expect((await t.contar(llaves!, 3)).status).toBe(409);
    const suya = (await t.s.api('GET', '/api/entregas/mias', { as: t.ana })).data.entregas.find(
      (e) => e.id === t.suyas,
    )!;
    expect(suya).toMatchObject({ quedan: 1, sucesos: [{ que: 'perdido', cantidad: 2, nota: 'En una obra' }] });
    const almacen = await t.s.api('GET', '/api/almacen/repuestos/{id}', { as: t.jefe, params: { id: t.llave } });
    expect(almacen.data.existencias).toBe(6);
    expect((await t.cerrar(id)).status).toBe(400);
    expect((await t.cerrar(id, 'Luis está de baja')).status).toBe(200);
    expect(await t.mias(t.luis)).toEqual([]);
    expect((await t.cerrar(id, 'Otra vez')).status).toBe(409);
  });

  it('se elige qué se cuenta; lo devuelto no se cuenta y si hay de más no se pierde nada', async () => {
    const t = await taller();
    expect((await t.empezar({ clase: 'aparato' })).status).toBe(409);
    expect((await t.empezar({ dotacion_id: 99 })).status).toBe(400);
    const { id } = (await t.empezar({ clase: 'herramienta', persona_id: t.ana.id })).data;
    const k = await t.ver(id);
    expect(k.alcance).toMatch(/^Herramientas · /);
    const [l] = k.lineas;
    expect(k.lineas).toHaveLength(1);
    await t.contar(l!, 5);
    expect((await t.resolver(l!, 'perdido')).status).toBe(400);
    expect((await t.resolver(l!, 'correcta', 'Dos son suyas')).status).toBe(201);
    const otro = (await t.empezar({ clase: 'herramienta', persona_id: t.ana.id })).data.id;
    await t.s.api('POST', '/api/entregas/{id}/sucesos', {
      ...{ as: t.jefe, params: { id: t.suyas } },
      body: { que: 'devuelve', almacen_id: t.gen },
    });
    expect(await t.mias(t.ana)).toEqual([]);
    expect((await t.ver(otro)).resumen.faltan).toBe(0);
    expect((await t.cerrar(otro)).status).toBe(200);
  });
});
