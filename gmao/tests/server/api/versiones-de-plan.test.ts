import { describe, expect, it } from 'vitest';
import { ponerVigentes } from '../../../apps/server/src/features/preventivo/infra/versiones.ts';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function escenario(aprobar = true) {
  const s = createTestServer();
  const ana = await s.persona({ rol: 'administrador' });
  const luis = await s.persona({ rol: 'responsable' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const crear = (as = ana) =>
    s.api('POST', '/api/planes', {
      as,
      body: { activo_id: torno, titulo: 'Engrasar', frecuencia_tipo: 'meses', frecuencia_valor: 3 },
    });
  const pedirAprobacion = (si: boolean) =>
    s.db
      .prepare(
        `INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'aprobar_planes', ?1)
         ON CONFLICT (organizacion_id, clave) DO UPDATE SET valor = ?1`,
      )
      .bind(si ? '1' : '0')
      .run();
  const id = (await crear()).data.id;
  if (aprobar) await pedirAprobacion(true);
  const params = { id };
  const ver = async (cual = id) => (await s.api('GET', '/api/planes/{id}', { as: ana, params: { id: cual } })).data;
  const cambiar = (frecuencia_valor: number, mas: { desde?: string; activo?: boolean } = {}, as = ana, cual = id) =>
    s.api('PUT', '/api/planes/{id}', {
      as,
      params: { id: cual },
      body: { titulo: 'Engrasar', frecuencia_tipo: 'meses', frecuencia_valor, motivo: 'Sale seco', ...mas },
    });
  const decidir = async (accion: 'aprobar' | 'rechazar' | 'retirar', as = luis, comentario = '', cual = id) =>
    s.api('POST', '/api/planes/{id}/version', {
      as,
      params: { id: cual },
      body: { id: (await ver(cual)).versiones[0]!.id, accion, comentario },
    });
  const avisos = async (as = luis) =>
    (await s.api('GET', '/api/notificaciones', { as })).data.lista.filter((n) => n.tipo === 'plan').map((n) => n.texto);
  return { s, ana, luis, torno, id, params, crear, pedirAprobacion, ver, cambiar, decidir, avisos };
}

describe('versiones de un plan', () => {
  it('sin aprobación, cada cambio vale ya y se guarda cómo era antes', async () => {
    const t = await escenario(false);
    expect((await t.ver()).versiones).toEqual([]);
    expect((await t.cambiar(2)).data).toEqual({ ok: true, por_aprobar: false });
    const p = await t.ver();
    expect(p).toMatchObject({ version: 2, frecuencia_valor: 2, por_aprobar: 0 });
    expect(p.versiones).toMatchObject([
      { version: 2, estado: 'vigente', frecuencia_valor: 2, motivo: 'Sale seco' },
      { version: 1, estado: 'sustituida', frecuencia_valor: 3 },
    ]);
    // Guardar sin cambiar nada, o pararlo, no es otra versión.
    await t.cambiar(2);
    await t.cambiar(2, { activo: false });
    expect(await t.ver()).toMatchObject({ version: 2, activo: 0 });
    expect((await t.ver()).versiones).toHaveLength(2);
  });

  it('con aprobación, vale lo de antes hasta que otra persona dice que sí', async () => {
    const t = await escenario();
    expect((await t.cambiar(2)).data).toEqual({ ok: true, por_aprobar: true });
    expect(await t.ver()).toMatchObject({ version: 1, frecuencia_valor: 3, por_aprobar: 1 });
    expect(await t.avisos()).toEqual(['Cambio por aprobar en el plan «Engrasar»']);
    // No hay dos a la vez, y no lo aprueba quien lo pide ni quien no gestiona los planes.
    expect((await t.cambiar(1, {}, t.luis)).status).toBe(409);
    expect((await t.decidir('aprobar', t.ana)).status).toBe(403);
    expect((await t.decidir('aprobar', await t.s.persona({ rol: 'tecnico' }))).status).toBe(403);
    expect((await t.decidir('aprobar')).status).toBe(200);
    expect(await t.ver()).toMatchObject({ version: 2, frecuencia_valor: 2, por_aprobar: 0 });
    expect(await t.avisos(t.ana)).toEqual(['Aprobado tu cambio en el plan «Engrasar»']);
    expect((await t.decidir('aprobar')).status).toBe(409);
  });

  it('se rechaza diciendo por qué, y se retira quien lo pidió', async () => {
    const t = await escenario();
    await t.cambiar(2);
    expect((await t.decidir('rechazar')).status).toBe(400);
    expect((await t.decidir('retirar')).status).toBe(403);
    expect((await t.decidir('rechazar', t.luis, 'Mejor otra grasa')).status).toBe(200);
    expect((await t.ver()).versiones[0]).toMatchObject({ estado: 'rechazada', comentario: 'Mejor otra grasa' });
    await t.cambiar(1);
    expect((await t.decidir('retirar', t.ana)).status).toBe(200);
    expect(await t.ver()).toMatchObject({ version: 1, frecuencia_valor: 3 });
  });

  it('un plan nuevo espera parado y no crea órdenes', async () => {
    const t = await escenario();
    const id = (await t.crear()).data.id;
    expect(await t.ver(id)).toMatchObject({ version: 0, activo: 0, por_aprobar: 1 });
    expect((await t.cambiar(3, { activo: true }, t.ana, id)).status).toBe(409);
    expect((await t.decidir('rechazar', t.luis, 'Más a menudo', id)).status).toBe(200);
    // Ponerlo en uso o corregirlo vuelve a pedir la aprobación.
    expect((await t.cambiar(2, { activo: true }, t.ana, id)).data.por_aprobar).toBe(true);
    expect(await t.ver(id)).toMatchObject({ version: 0, activo: 0 });
    await t.decidir('aprobar', t.luis, '', id);
    expect(await t.ver(id)).toMatchObject({ version: 1, activo: 1, frecuencia_valor: 2 });
    expect((await t.ver(id)).versiones.map((v) => v.estado)).toEqual(['vigente', 'rechazada']);
  });

  it('puede empezar a valer otro día, y la orden dice con qué versión se hizo', async () => {
    const t = await escenario();
    expect((await t.cambiar(2, { desde: dia(-1) })).status).toBe(400);
    await t.cambiar(2, { desde: dia(10) });
    await t.decidir('aprobar');
    expect(await t.ver()).toMatchObject({ version: 1, frecuencia_valor: 3 });
    const orden = () => t.s.api('POST', '/api/planes/{id}/orden', { as: t.ana, params: t.params });
    const primera = (await orden()).data.id;
    await t.s.db.prepare("UPDATE plan_versiones SET desde = date('now') WHERE estado = 'aprobada'").run();
    await ponerVigentes(t.s.db);
    await ponerVigentes(t.s.db);
    expect(await t.ver()).toMatchObject({ version: 2, frecuencia_valor: 2 });
    await t.s.db.prepare("UPDATE ordenes SET estado = 'cancelada' WHERE id = ?").bind(primera).run();
    await orden();
    expect((await t.ver()).ordenes.map((o) => o.version)).toEqual([2, 1]);
  });

  it('lo que llega de la plantilla de un modelo también se aprueba', async () => {
    const t = await escenario();
    const clase_id = (await t.s.db.prepare("SELECT id FROM tax_clases WHERE codigo = 'CMZ'").first<{ id: number }>())!
      .id;
    const cabeza = { fabricante: 'Haas', nombre: 'VF-2', clase_id };
    const plan = { titulo: 'Engrasar', frecuencia_tipo: 'meses' as const, frecuencia_valor: 1 };
    const modelo = (await t.s.api('POST', '/api/modelos', { as: t.ana, body: { ...cabeza, planes: [plan] } })).data.id;
    await t.s.db.prepare('UPDATE activos SET modelo_id = ?').bind(modelo).run();
    const nueva = await t.s.api('POST', '/api/activos', {
      as: t.ana,
      body: { codigo: 'CM-9', nombre: 'Nueva', criticidad: 'B', estado: 'servicio', modelo_id: modelo },
    });
    const suyo = (await t.s.api('GET', '/api/planes', { as: t.ana })).data.find((p) => p.activo_id === nueva.data.id)!;
    expect(suyo).toMatchObject({ version: 0, activo: 0, por_aprobar: 1 });

    const params = { id: modelo };
    const deTorno = async () =>
      (await t.s.api('GET', '/api/modelos/{id}/maquinas', { as: t.ana, params })).data.find((m) => m.id === t.torno)!
        .planes[0]!;
    const { plantilla_id } = await deTorno();
    const pasar = () =>
      t.s.api('POST', '/api/modelos/{id}/maquinas', {
        ...{ as: t.ana, params, body: { aplicar: [{ activo_id: t.torno, plantilla_id }] } },
      });
    expect((await pasar()).data).toEqual({ creados: 0, cambiados: 1, por_aprobar: true });
    expect(await deTorno()).toMatchObject({ estado: 'propia', esperando: true });
    expect((await pasar()).status).toBe(409);
    await t.decidir('aprobar');
    expect(await deTorno()).toMatchObject({ estado: 'igual', esperando: false });
  });
});
