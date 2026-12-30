import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);
const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const prov = async (codigo: string, homologado = true) =>
    (await s.api('POST', '/api/proveedores', { as: admin, body: { codigo, nombre: `Taller ${codigo}`, homologado } }))
      .data.id;
  const [norte, sur] = [await prov('NORTE'), await prov('SUR')];
  const { id } = (
    await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Rectificar el husillo', tipo: 'mejora', asignado_id: tec.id },
    })
  ).data;
  const params = { id };
  const ver = async (as = jefe) => (await s.api('GET', '/api/ordenes/{id}/servicios', { as, params })).data;
  const orden = async () => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params })).data;
  const contrato = async (b: object = {}) => {
    const cob = await s.api('POST', '/api/coberturas', {
      as: jefe,
      body: {
        ...{ clase: 'contrato', titulo: 'Revisión', proveedor_id: norte, mano_obra: true },
        ...{ desde: sumarDias(HOY, -100), activos: [torno], horas_llegada: 4, horas_solucion: 24, ...b },
      } as never,
    });
    expect(cob.status).toBe(201);
    const r = await s.api('PUT', '/api/ordenes/{id}/cobertura', {
      ...{ as: jefe, params, body: { alcance: 'total', cobertura_id: cob.data.id } },
    });
    expect(r.status).toBe(200);
    return cob.data.id;
  };
  return { s, admin, jefe, tec, prov, norte, sur, params, ver, orden, contrato };
}

describe('ofertas', () => {
  const abrir = async () => {
    const t = await taller();
    const pedir = (proveedores: number[], as = t.jefe) =>
      t.s.api('POST', '/api/ordenes/{id}/ofertas', {
        ...{ as, params: t.params, body: { proveedores, pide: 'Rectificar', limite: sumarDias(HOY, 7) } },
      });
    const apuntar = (oferta: number, body: object) =>
      t.s.api('PUT', '/api/ordenes/{id}/ofertas/{oferta}', {
        ...{ as: t.jefe, params: { ...t.params, oferta }, body: body as never },
      });
    const elegir = (oferta: number, body: object = {}) =>
      t.s.api('POST', '/api/ordenes/{id}/ofertas/{oferta}/elegir', {
        ...{ as: t.jefe, params: { ...t.params, oferta }, body: body as never },
      });
    return { ...t, pedir, apuntar, elegir };
  };

  it('se piden a homologados, se comparan y la elegida pasa a la orden con el gasto sin aprobar', async () => {
    const t = await abrir();
    expect((await t.pedir([t.norte], t.tec)).status).toBe(403);
    expect((await t.pedir([await t.prov('MALO', false)])).status).toBe(409);
    expect((await t.pedir([t.norte, t.sur])).status).toBe(201);
    expect((await t.pedir([t.norte])).status).toBe(409);
    const [a, b] = (await t.ver()).ofertas!;
    expect((await t.elegir(a!.id)).status).toBe(409);
    await t.apuntar(a!.id, { importe: 900, plazo_dias: 5 });
    await t.apuntar(b!.id, { importe: 700, excluye: 'Portes', valida_hasta: sumarDias(HOY, 30) });
    // Es la más barata, pero deja los portes fuera: hay que decir por qué.
    expect((await t.elegir(b!.id, { motivo_externalizacion: 'MED' })).status).toBe(400);
    const motivos = (await t.s.api('GET', '/api/maestros/{lista}', {
      ...{ as: t.jefe, params: { lista: 'motivos_externalizacion' } },
    })) as unknown as { data: { filas: { codigo: string }[] } };
    const motivo_externalizacion = motivos.data.filas[0]!.codigo;
    expect((await t.elegir(b!.id, { motivo: 'Los portes son 50 €', motivo_externalizacion })).status).toBe(200);
    expect(await t.orden()).toMatchObject({
      ...{ ejecucion: 'externa', proveedor_id: t.sur, presupuesto_externo: 700, gasto_aprobado: null },
    });
    // Cambiar de idea mientras la orden sigue abierta deja solo una elegida.
    expect((await t.elegir(a!.id, { motivo: 'Tarda menos' })).status).toBe(200);
    expect((await t.ver()).ofertas!.map((o) => [o.importe, o.estado])).toEqual([
      [700, 'recibida'],
      [900, 'elegida'],
    ]);
    expect((await t.ver(t.tec)).ofertas).toBeNull();
  });

  it('una oferta cambiada guarda la anterior, y una caducada no se elige', async () => {
    const t = await abrir();
    await t.pedir([t.norte, t.sur]);
    const [a, b] = (await t.ver()).ofertas!;
    await t.apuntar(a!.id, { importe: 900 });
    expect((await t.apuntar(a!.id, { importe: 850, valida_hasta: sumarDias(HOY, -1) })).status).toBe(200);
    expect((await t.apuntar(b!.id, { no_llega: true })).status).toBe(200);
    const ofertas = (await t.ver()).ofertas!;
    expect(ofertas.map((o) => [o.version, o.importe, o.estado])).toEqual([
      [2, 850, 'recibida'],
      [1, 900, 'sustituida'],
      [1, null, 'no_recibida'],
    ]);
    expect((await t.elegir(ofertas[0]!.id, { motivo: 'Es la única' })).status).toBe(409);
    expect((await t.apuntar(a!.id, { importe: 1 })).status).toBe(409);
  });
});

describe('tiempos del proveedor', () => {
  it('se miden con lo que decía el contrato al avisarle, y se avisa si se pasa', async () => {
    const t = await taller();
    const poner = (body: object) =>
      t.s.api('PUT', '/api/ordenes/{id}/tiempos-proveedor', {
        ...{ as: t.jefe, params: t.params, body: body as never },
      });
    expect((await poner({ avisado: hace(1) })).status).toBe(409);
    await t.contrato();
    expect((await poner({ avisado: hace(-5) })).status).toBe(400);
    expect((await poner({ avisado: hace(1), llega: hace(2) })).status).toBe(400);
    expect((await poner({ avisado: hace(6) })).status).toBe(200);
    expect((await t.ver()).tiempos).toMatchObject({
      llegada: { horas: 6, pactadas: 4, estado: 'tarde' },
      solucion: { pactadas: 24, estado: 'en_plazo' },
    });
    await revisarAvisos(t.s.db, HOY);
    const avisos = async () =>
      JSON.stringify((await t.s.api('GET', '/api/notificaciones', { as: t.jefe })).data).split('no ha llegado en las 4')
        .length - 1;
    expect(await avisos()).toBe(1);
    expect((await poner({ avisado: hace(6), llega: hace(3), espera_horas: 2 })).status).toBe(400);
    const body = { avisado: hace(6), llega: hace(3), resuelve: hace(1), espera_horas: 2, espera_motivo: 'Sin parar' };
    expect((await poner(body)).status).toBe(200);
    expect((await t.ver()).tiempos).toMatchObject({
      ...{ llegada: { horas: 3, estado: 'a_tiempo' }, solucion: { horas: 5, cuentan: 3, estado: 'a_tiempo' } },
    });
    const p = await t.s.api('GET', '/api/proveedores/{id}', { as: t.jefe, params: { id: t.norte } });
    expect(p.data.estadisticas.compromisos_cumplidos_pct).toBe(100);
  });
});

describe('reclamaciones', () => {
  it('se envía, se acepta en parte y el dinero que vuelve entra en los costes', async () => {
    const t = await taller();
    const enviar = (b: object = {}, as = t.jefe) =>
      t.s.api('POST', '/api/ordenes/{id}/reclamaciones', {
        ...{ as, params: t.params },
        body: { pide: 'abono', detalle: 'Se rompió', enviada: sumarDias(HOY, -20), importe: 300, ...b } as never,
      });
    expect((await enviar()).status).toBe(409);
    await t.contrato();
    expect((await enviar({}, t.tec)).status).toBe(403);
    expect((await enviar({ importe: null })).status).toBe(400);
    expect((await enviar()).status).toBe(201);
    expect((await enviar()).status).toBe(409);
    await revisarAvisos(t.s.db, HOY);
    expect(JSON.stringify((await t.s.api('GET', '/api/notificaciones', { as: t.jefe })).data)).toContain(
      'no ha contestado en 15 días',
    );
    const [x] = (await t.ver()).reclamaciones;
    const paso = (body: object) =>
      t.s.api('POST', '/api/ordenes/{id}/reclamaciones/{reclamacion}/paso', {
        ...{ as: t.jefe, params: { ...t.params, reclamacion: x!.id }, body: body as never },
      });
    expect((await paso({ a: 'resuelta', texto: 'Pagado' })).status).toBe(409);
    expect((await paso({ a: 'parcial', texto: 'Solo la pieza', importe: 400 })).status).toBe(400);
    expect((await paso({ a: 'parcial', texto: 'Solo la pieza', importe: 200 })).status).toBe(200);
    expect((await paso({ a: 'resuelta', texto: 'Transferencia recibida' })).status).toBe(200);
    const c = await t.s.api('GET', '/api/costes', { as: t.jefe, query: { anio: Number(HOY.slice(0, 4)) } });
    expect(c.data).toMatchObject({ real: 0, recuperado: 200 });
    // El técnico ve cómo va, pero no el dinero.
    expect((await t.ver(t.tec)).reclamaciones).toEqual([
      expect.objectContaining({ estado: 'resuelta', importe: null, importe_aceptado: null }),
    ]);
    expect((await enviar({ pide: 'reparacion', importe: null })).status).toBe(201);
  });
});
