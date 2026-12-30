import { describe, expect, it } from 'vitest';
import { haceMeses } from '../../../apps/server/src/features/sistema-calidad/infra/objetivos.ts';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);
const B = '/api/sistema-calidad' as const;

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const poner = (b: object = {}, as = jefe) =>
    s.api('POST', `${B}/objetivos`, {
      as,
      body: { titulo: 'Ninguna sin cerrar', indicador: 'nc_abiertas', meta: 5, plazo: sumarDias(HOY, 200), ...b },
    });
  const objetivos = async (as = jefe) => (await s.api('GET', `${B}/objetivos`, { as })).data;
  const terminar = (id: number, b: object = { accion: 'terminar' }, as = jefe) =>
    s.api('POST', `${B}/objetivos/{id}/cerrar`, { as, params: { id }, body: b as { accion: 'terminar' } });
  const datos = { titulo: 'Revisión del año', fecha: HOY, desde: sumarDias(HOY, -365), hasta: HOY };
  const revision = async (b: object = {}, as = jefe) =>
    s.api('POST', `${B}/revisiones`, { as, body: { ...datos, ...b } });
  const cambiar = (id: number, b: object, as = jefe) =>
    s.api('PUT', `${B}/revisiones/{id}`, { as, params: { id }, body: { ...datos, ...b } });
  const ficha = async (id: number, as = jefe) =>
    (await s.api('GET', `${B}/revisiones/{id}`, { as, params: { id } })).data;
  const estado = (id: number, accion: 'cerrar' | 'reabrir' | 'descartar', motivo = '') =>
    s.api('POST', `${B}/revisiones/{id}/estado`, { as: jefe, params: { id }, body: { accion, motivo } });
  const pendientes = async () =>
    (await s.api('GET', '/api/calidad', { as: jefe })).data.pendientes.map((x) => [x.tipo, x.id]);
  const ajeno = async () => s.persona({ rol: 'responsable', organizacion_id: await s.organizacion() });
  return { s, jefe, tec, poner, objetivos, terminar, revision, cambiar, ficha, estado, pendientes, ajeno };
}

it('los últimos meses cuentan el día de hoy, también a fin de mes', () => {
  expect([
    ...[haceMeses('2026-12-30', 12), haceMeses('2026-12-30', 3)],
    ...[haceMeses('2026-05-31', 3), haceMeses('2026-12-31', 12)],
  ]).toEqual(['2025-12-31', '2026-10-01', '2026-03-01', '2026-01-01']);
});

describe('objetivos de calidad', () => {
  it('cómo va lo dice el indicador, y al terminarlo se queda como estaba', async () => {
    const t = await taller();
    const id = (await t.poner()).data.id;
    const { objetivos, indicadores } = await t.objetivos();
    expect(indicadores.some((d) => d.codigo === 'nc_abiertas')).toBe(true);
    expect(objetivos[0]).toMatchObject({ id, valor: 0, llega: true, estado: 'abierto', meses: 12 });
    expect((await t.terminar(id)).data.estado).toBe('cumplido');
    expect((await t.objetivos()).objetivos[0]).toMatchObject({ estado: 'cumplido', valor: 0, llega: true });
    expect((await t.terminar(id)).status).toBe(409);
  });

  it('sin datos no se puede terminar, pero sí retirar diciendo por qué', async () => {
    const t = await taller();
    const id = (await t.poner({ indicador: 'mttr' })).data.id;
    expect((await t.objetivos()).objetivos[0]).toMatchObject({ valor: null, llega: null });
    expect((await t.terminar(id)).status).toBe(409);
    expect((await t.terminar(id, { accion: 'retirar' })).status).toBe(400);
    expect((await t.terminar(id, { accion: 'retirar', motivo: 'Ya no interesa' })).data.estado).toBe('retirado');
  });

  it('cada organización tiene los suyos, y solo los pone quien planifica', async () => {
    const t = await taller();
    const id = (await t.poner()).data.id;
    const otro = await t.ajeno();
    expect((await t.poner({}, t.tec)).status).toBe(403);
    expect((await t.objetivos(otro)).objetivos).toEqual([]);
    expect((await t.terminar(id, undefined, otro)).status).toBe(404);
    expect((await t.poner({ responsable_id: t.tec.id }, otro)).status).toBe(400);
    for (const mal of [{ indicador: 'coste' }, { indicador: 'nada' }, { meses: 7 }, { plazo: '' }])
      expect((await t.poner(mal)).status).toBe(400);
  });

  it('un objetivo de costes no enseña su cifra a quien no los ve', async () => {
    const t = await taller();
    const id = (await t.poner({ indicador: 'coste_hora', meta: 3 })).data.id;
    await t.s.db.prepare("UPDATE sgc_objetivos SET estado = 'cumplido', valor_final = 2.5 WHERE id = ?").bind(id).run();
    expect((await t.objetivos()).objetivos[0]!.valor).toBe(2.5);
    expect((await t.objetivos(t.tec)).objetivos[0]).toMatchObject({ valor: null, llega: null });
  });

  it('cuando se pasa el plazo avisa a quien lo lleva', async () => {
    const t = await taller();
    const id = (await t.poner({ plazo: sumarDias(HOY, -1), responsable_id: t.tec.id })).data.id;
    expect(await t.pendientes()).toContainEqual(['objetivo', id]);
    await revisarAvisos(t.s.db, HOY);
    const { data } = await t.s.api('GET', '/api/notificaciones', { as: t.tec });
    expect(data.lista.map((n) => n.enlace)).toContain('/sistema-calidad?ver=objetivos');
  });
});

describe('revisión por la dirección', () => {
  it('no se cierra sin decir quién ha estado y qué se ha decidido', async () => {
    const t = await taller();
    const id = (await t.revision()).data.id;
    expect((await t.ficha(id)).falta).toHaveLength(2);
    expect((await t.estado(id, 'cerrar')).status).toBe(409);
    await t.cambiar(id, { asistentes: 'La gerente', decisiones: 'Comprar otro torno' });
    expect((await t.estado(id, 'cerrar')).status).toBe(200);
    expect((await t.cambiar(id, {})).status).toBe(409);
    expect(await t.ficha(id)).toMatchObject({ estado: 'cerrada', cerrada_por: t.jefe.nombre, falta: [] });
  });

  it('al cerrarla se guardan las cifras, aunque luego cambien', async () => {
    const t = await taller();
    const objetivo = (await t.poner()).data.id;
    const riesgo = () =>
      t.s.api('POST', `${B}/riesgos`, {
        as: t.jefe,
        body: { tipo: 'riesgo', titulo: 'Solo uno sabe', probabilidad: 5, impacto: 5 },
      });
    await riesgo();
    const id = (await t.revision({ asistentes: 'Todos', decisiones: 'Seguir igual' })).data.id;
    expect((await t.ficha(id)).cifras.riesgos_altos).toBe(1);
    await t.estado(id, 'cerrar');
    await riesgo();
    await t.terminar(objetivo);
    const f = await t.ficha(id);
    expect(f.cifras.riesgos_altos).toBe(1);
    expect(f.objetivos).toMatchObject([{ id: objetivo, estado: 'abierto', valor: 0 }]);
    expect((await t.estado(id, 'reabrir')).status).toBe(400);
    await t.estado(id, 'reabrir', 'Faltaba una cosa');
    expect((await t.ficha(id)).cifras.riesgos_altos).toBe(2);
  });

  it('quien no ve los costes tampoco los ve en una revisión cerrada', async () => {
    const t = await taller();
    const o = (await t.poner({ indicador: 'coste_hora', meta: 3 })).data.id;
    await t.s.db
      .prepare("UPDATE sgc_objetivos SET estado = 'cumplido', valor_final = 2.5, cerrado = ? WHERE id = ?")
      .bind(`${HOY} 08:00:00`, o)
      .run();
    const id = (await t.revision({ asistentes: 'Todos', decisiones: 'Seguir' })).data.id;
    await t.estado(id, 'cerrar');
    expect((await t.ficha(id)).objetivos[0]!.valor).toBe(2.5);
    expect((await t.ficha(id, t.tec)).objetivos[0]).toMatchObject({ valor: null, llega: null });
  });

  it('los encargos salen de ella y la siguiente empieza por ellos', async () => {
    const t = await taller();
    const hace = sumarDias(HOY, -300);
    const una = (await t.revision({ fecha: hace, asistentes: 'Todos', decisiones: 'Formar a dos personas' })).data.id;
    const accion = (as = t.jefe) =>
      t.s.api('POST', '/api/acciones', {
        as,
        body: { titulo: 'Buscar el curso', responsable_id: as.id, sgc_revision_id: una },
      });
    expect((await accion()).status).toBe(201);
    expect((await accion(await t.ajeno())).status).toBe(400);
    await t.estado(una, 'cerrar');
    const dos = (await t.revision()).data.id;
    expect((await t.ficha(dos)).antes).toMatchObject({
      ...{ id: una, decisiones: 'Formar a dos personas', acciones: [{ titulo: 'Buscar el curso' }] },
    });
    const { data } = await t.s.api('GET', `${B}/revisiones`, { as: t.jefe });
    expect(data.map((x) => [x.id, x.acciones, x.abiertas])).toEqual([
      [dos, 0, 0],
      [una, 1, 1],
    ]);
  });

  it('recuerda cuándo toca la siguiente, hasta que se prepara', async () => {
    const t = await taller();
    const hace = sumarDias(HOY, -400);
    const una = (await t.revision({ fecha: hace, asistentes: 'Todos', decisiones: 'Nada', proxima: HOY })).data.id;
    await t.estado(una, 'cerrar');
    expect(await t.pendientes()).toEqual([['revision', una]]);
    const dos = (await t.revision()).data.id;
    expect(await t.pendientes()).toEqual([['revision', dos]]);
    await t.estado(dos, 'descartar');
    expect(await t.pendientes()).toEqual([['revision', una]]);
  });

  it('cada organización tiene las suyas, y solo las prepara quien planifica', async () => {
    const t = await taller();
    const id = (await t.revision()).data.id;
    const otro = await t.ajeno();
    expect((await t.revision({}, t.tec)).status).toBe(403);
    expect((await t.cambiar(id, {}, otro)).status).toBe(404);
    expect((await t.s.api('GET', `${B}/revisiones`, { as: otro })).data).toEqual([]);
    expect((await t.revision({ desde: HOY, hasta: sumarDias(HOY, -1) })).status).toBe(400);
    expect((await t.revision({ proxima: HOY })).status).toBe(400);
  });
});
