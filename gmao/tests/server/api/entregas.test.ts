import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const luis = await s.persona({ rol: 'tecnico' });
  const gen = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>())!.id;
  const articulo = async (codigo: string, b: object, hay = 5) => {
    const { data } = await s.api('POST', '/api/almacen/repuestos', {
      as: jefe,
      body: { codigo, descripcion: codigo, ...b },
    });
    if (hay)
      await s.api('POST', '/api/almacen/movimientos', {
        as: jefe,
        body: { tipo: 'entrada', repuesto_id: data.id, almacen_id: gen, cantidad: hay, precio: 10 },
      });
    return data.id;
  };
  const casco = await articulo('CASCO-M', { clase: 'epi', epi: 'CASCO', talla: 'M', vida_meses: 48 });
  const dar = (repuesto_id: number | null, b: object = {}, as = jefe) =>
    s.api('POST', '/api/entregas', {
      as,
      body: { persona_id: ana.id, modo: 'suyo', repuesto_id, almacen_id: gen, ...b },
    });
  const pasa = (id: number, que: string, b: object = {}, as = jefe) =>
    s.api('POST', '/api/entregas/{id}/sucesos', { as, params: { id }, body: { que, ...b } as never });
  const responde = (id: number, respuesta: 'recibido' | 'no_conforme', nota = '', as = ana) =>
    s.api('POST', '/api/entregas/{id}/respuesta', { as, params: { id }, body: { respuesta, nota } });
  const mias = async (as = ana) => (await s.api('GET', '/api/entregas/mias', { as })).data;
  const hay = async (id: number) =>
    (await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id } })).data.existencias;
  const resumen = async (id: number) =>
    (await s.api('GET', '/api/entregas', { as: jefe })).data.find((p) => p.id === id)!;
  return { s, jefe, ana, luis, gen, articulo, casco, dar, pasa, responde, mias, hay, resumen };
}

describe('herramientas y EPI de cada persona', () => {
  it('sale del almacén, la persona dice que lo ha recibido y al devolverlo vuelve', async () => {
    const t = await taller();
    const { status, data } = await t.dar(t.casco);
    expect(status).toBe(201);
    expect(await t.hay(t.casco)).toBe(4);
    const [e] = (await t.mias()).entregas;
    expect(e).toMatchObject({ quedan: 1, talla: 'M', respuesta: null });
    expect(e!.cambiar!.slice(0, 4)).toBe(String(Number(dia(0).slice(0, 4)) + 4));
    expect((await t.responde(data.id, 'recibido', '', t.jefe)).status).toBe(403);
    expect((await t.responde(data.id, 'recibido')).status).toBe(201);
    expect((await t.responde(data.id, 'no_conforme', 'Roto')).status).toBe(409);
    expect((await t.pasa(data.id, 'devuelve', { almacen_id: t.gen }, t.ana)).status).toBe(403);
    expect((await t.pasa(data.id, 'comprueba', {}, t.luis)).status).toBe(403);
    expect((await t.pasa(data.id, 'comprueba', {}, t.ana)).status).toBe(201);
    expect((await t.pasa(data.id, 'devuelve', { almacen_id: t.gen })).status).toBe(201);
    expect(await t.hay(t.casco)).toBe(5);
    expect((await t.pasa(data.id, 'perdido', { nota: 'No aparece' })).status).toBe(409);
    expect((await t.mias()).entregas[0]!.sucesos.map((x) => x.que)).toEqual(['devuelve', 'comprueba']);
  });

  it('no se da más de lo que hay, ni lo da cualquiera, ni a quien no es de aquí', async () => {
    const t = await taller();
    expect((await t.dar(t.casco, { cantidad: 6 })).status).toBe(409);
    expect((await t.dar(t.casco, {}, t.ana)).status).toBe(403);
    expect((await t.s.api('GET', '/api/entregas', { as: t.ana })).status).toBe(403);
    expect((await t.dar(t.casco, { persona_id: 99_999 })).status).toBe(400);
    expect((await t.dar(t.casco, { modo: 'prestamo' })).status).toBe(400);
    expect(await t.hay(t.casco)).toBe(5);
  });

  it('se devuelve una parte, otra se rompe y otra se pasa a otra persona', async () => {
    const t = await taller();
    const guantes = await t.articulo('GUANTES', { clase: 'epi', epi: 'GUANTES-MEC' }, 10);
    const { id } = (await t.dar(guantes, { cantidad: 4 })).data;
    expect((await t.pasa(id, 'devuelve', { cantidad: 5, almacen_id: t.gen })).status).toBe(400);
    expect((await t.pasa(id, 'devuelve', { cantidad: 1, almacen_id: t.gen })).status).toBe(201);
    expect((await t.pasa(id, 'desechado', { cantidad: 1 })).status).toBe(400);
    expect((await t.pasa(id, 'desechado', { cantidad: 1, nota: 'Rotos' })).status).toBe(201);
    expect((await t.pasa(id, 'pasa', { cantidad: 2, persona_id: t.luis.id })).status).toBe(201);
    // Solo ha vuelto uno, y pasarlo a otra persona no toca el almacén.
    expect(await t.hay(guantes)).toBe(7);
    expect((await t.mias()).entregas[0]!.quedan).toBe(0);
    expect((await t.mias(t.luis)).entregas[0]).toMatchObject({ quedan: 2, respuesta: null });
  });

  it('una pieza con número de serie estropeada vuelve apartada y no se puede volver a dar', async () => {
    const t = await taller();
    const taladro = await t.articulo('TALADRO', { clase: 'herramienta' }, 0);
    await t.s.api('PUT', '/api/almacen/repuestos/{id}/control', {
      ...{ as: t.jefe, params: { id: taladro }, body: { control: 'serie' } },
    });
    await t.s.api('POST', '/api/almacen/movimientos', {
      as: t.jefe,
      body: {
        ...{ tipo: 'entrada', repuesto_id: taladro, almacen_id: t.gen, cantidad: 1, precio: 90 },
        lotes: [{ codigo: 'S-1' }],
      },
    });
    const lote = async () =>
      (await t.s.api('GET', '/api/almacen/repuestos/{id}/lotes', { as: t.jefe, params: { id: taladro } })).data
        .lotes[0]!;
    const prestar = async () => t.dar(taladro, { modo: 'prestamo', vuelve: dia(3), lote_id: (await lote()).id });
    expect((await t.dar(taladro)).status).toBe(400);
    const { data } = await prestar();
    expect((await lote()).hay).toBe(0);
    expect((await t.pasa(data.id, 'amplia', { vuelve: dia(9) })).status).toBe(201);
    expect((await t.mias()).entregas[0]).toMatchObject({ vuelve: dia(9), lote: 'S-1' });
    expect((await t.pasa(data.id, 'danado', { almacen_id: t.gen, nota: 'Echa humo' })).status).toBe(201);
    expect(await lote()).toMatchObject({ hay: 1, retirado: 'Echa humo' });
    expect((await prestar()).status).toBe(409);
  });

  it('un aparato sin calibrar no se entrega, y uno que se pierde queda fuera de servicio', async () => {
    const t = await taller();
    const { data: vib } = await t.s.api('POST', '/api/instrumentos', {
      as: t.jefe,
      body: {
        ...{ codigo: 'VIB-01', nombre: 'Vibrómetro', magnitud: 'VIBV', error_maximo: 0.2 },
        ...{ cada_meses: 12, cada_motivo: 'Fabricante' },
      },
    });
    const prestar = () => t.dar(null, { instrumento_id: vib.id, modo: 'prestamo', vuelve: dia(1) });
    expect((await prestar()).status).toBe(409);
    await t.s.db
      .prepare(
        `INSERT INTO instrumento_actuaciones (instrumento_id, tipo, fecha, error_maximo, regla, resultado_antes, resultado,
           vence) VALUES (?, 'calibracion', ?, 0.2, 'simple', 'conforme', 'conforme', ?)`,
      )
      .bind(vib.id, dia(-10), dia(300))
      .run();
    const { status, data } = await prestar();
    expect(status).toBe(201);
    expect((await prestar()).status).toBe(409);
    expect((await t.pasa(data.id, 'perdido', { nota: 'En una obra' })).status).toBe(201);
    const x = (await t.s.api('GET', '/api/instrumentos/{id}', { as: t.jefe, params: { id: vib.id } })).data;
    expect(x).toMatchObject({ estado: 'fuera_servicio', estado_motivo: 'En una obra' });
  });

  it('dice a quién le falta algo de lo que pide su trabajo', async () => {
    const t = await taller();
    const body = {
      ...{ nombre: 'Obra', motivo: 'Evaluación de riesgos', personas: [t.ana.id] },
      lineas: [{ epi: 'CASCO' }, { epi: 'CALZADO', cantidad: 1 }],
    };
    const poner = (b: object = {}, as = t.jefe) =>
      t.s.api('POST', '/api/entregas/dotaciones', { as, body: { ...body, ...b } });
    expect((await poner({}, t.ana)).status).toBe(403);
    expect((await poner({ lineas: [{ epi: 'NO-HAY' }] })).status).toBe(400);
    expect((await poner({ personas: [99_999] })).status).toBe(400);
    const { data } = await poner();
    expect((await t.resumen(t.ana.id)).faltan).toEqual(['Casco de seguridad', 'Calzado de seguridad']);
    await t.dar(t.casco);
    expect((await t.resumen(t.ana.id)).faltan).toEqual(['Calzado de seguridad']);
    expect((await t.mias()).dotacion.map((d) => d.falta)).toEqual([0, 1]);
    const params = { id: data.id };
    const cambio = { ...body, personas: [t.luis.id] };
    await t.s.api('PUT', '/api/entregas/dotaciones/{id}', { as: t.jefe, params, body: cambio });
    expect((await t.resumen(t.ana.id)).faltan).toEqual([]);
    expect((await t.resumen(t.luis.id)).faltan).toHaveLength(2);
    expect((await t.s.api('DELETE', '/api/entregas/dotaciones/{id}', { as: t.jefe, params })).status).toBe(200);
    expect((await t.s.api('GET', '/api/entregas/dotaciones', { as: t.jefe })).data).toEqual([]);
  });

  it('avisa de lo que no ha vuelto, de lo que hay que cambiar y de lo que tiene quien ya no está', async () => {
    const t = await taller();
    const llave = await t.articulo('LLAVE', { clase: 'herramienta' });
    await t.dar(llave, { modo: 'prestamo', vuelve: dia(1) });
    await t.dar(t.casco);
    await t.dar(t.casco, { persona_id: t.luis.id });
    await t.s.db
      .prepare('UPDATE material_entregas SET vuelve = CASE WHEN vuelve IS NOT NULL THEN ?1 END, cambiar = ?1')
      .bind(dia(-1))
      .run();
    await t.s.db.prepare('UPDATE usuarios SET activo = 0 WHERE id = ?').bind(t.luis.id).run();
    const de = async (id: number) =>
      (
        await t.s.db
          .prepare(
            "SELECT texto FROM notificaciones WHERE usuario_id = ? AND tipo = 'material' AND clave <> '' ORDER BY id",
          )
          .bind(id)
          .all<{ texto: string }>()
      ).results.map((x) => x.texto);
    await revisarAvisos(t.s.db, dia(0));
    await revisarAvisos(t.s.db, dia(0));
    expect(await de(t.ana.id)).toEqual([`«LLAVE» tenía que volver el ${dia(-1)}`]);
    const jefe = await de(t.jefe.id);
    expect(jefe).toHaveLength(4);
    expect(jefe.at(-1)).toMatch(/ya no está y tiene 1 cosa sin devolver$/);
    expect(await t.resumen(t.luis.id)).toMatchObject({ sigue: false, tiene: 1 });
    expect(await t.resumen(t.ana.id)).toMatchObject({ no_vueltas: 1, por_cambiar: 2 });
    const pedir = () => t.s.api('POST', '/api/entregas/comprobar', { as: t.jefe });
    expect((await pedir()).data).toEqual({ personas: 1 });
    expect((await pedir()).data).toEqual({ personas: 0 });
  });
});
