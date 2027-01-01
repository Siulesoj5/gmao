import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';

const HOY = new Date().toISOString().slice(0, 10);
const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();
const sello = (iso: string) => iso.replace('T', ' ').slice(0, 19);

async function taller(ajustes: Record<string, string> = {}) {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const activo_id = await s.maquina();
  for (const [clave, valor] of Object.entries(ajustes))
    await s.db
      .prepare('INSERT OR REPLACE INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, ?, ?)')
      .bind(clave, valor)
      .run();
  const plan = async (titulo: string, mas: Record<string, unknown> = {}) => {
    const body = {
      ...{ activo_id, titulo, frecuencia_tipo: 'dias' as const, frecuencia_valor: 30 },
      ...{ ultima_fecha: sumarDias(HOY, -40), ...mas },
    };
    return (await s.api('POST', '/api/planes', { as: jefe, body })).data.id;
  };
  const generar = async () => (await s.api('POST', '/api/planes/generar', { as: jefe })).data;
  const esperan = async () => (await s.api('GET', '/api/planes/propuestas', { as: jefe })).data;
  const orden = async (id: number) => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } })).data;
  const hacer = (id: number, body: Record<string, unknown>, as = jefe) =>
    s.api('POST', '/api/ordenes/{id}/acciones', { as, params: { id }, body: body as { accion: 'aprobar' } });
  return { s, jefe, ana, activo_id, plan, generar, esperan, orden, hacer };
}

describe('propuestas del preventivo', () => {
  it('quien ya usaba el programa sigue igual; con la regla quitada, esperan a que alguien las acepte', async () => {
    const antes = await taller();
    await antes.plan('Engrase');
    expect(await antes.generar()).toMatchObject({ creadas: 1, propuestas: 0 });

    const t = await taller({ preventivo_solo: '0' });
    await t.plan('Engrase');
    await t.plan('Filtros', { emision: 'automatica' });
    await t.plan('Revisión del compresor', { tipo_inspeccion: 'BT' });
    expect(await t.generar()).toMatchObject({ creadas: 3, propuestas: 1 });
    const [p, ...mas] = await t.esperan();
    expect(mas).toEqual([]);
    expect(p).toMatchObject({ titulo: 'Engrase', por: 'organizacion', toca: sumarDias(HOY, -10) });
    // No se vuelve a crear mientras espera.
    expect((await t.generar()).creadas).toBe(0);

    const ids = { ordenes: [p!.id] };
    expect((await t.s.api('POST', '/api/planes/propuestas', { as: t.ana, body: ids })).status).toBe(403);
    expect((await t.s.api('POST', '/api/planes/propuestas', { as: t.jefe, body: ids })).data.aceptadas).toBe(1);
    expect((await t.orden(p!.id)).estado).toBe('pendiente');
    expect((await t.s.api('POST', '/api/planes/propuestas', { as: t.jefe, body: ids })).status).toBe(409);
  });

  it('decir que no pide hasta cuándo, no da el plan por hecho y se puede deshacer', async () => {
    const t = await taller();
    const id = await t.plan('Engrase', { emision: 'propuesta' });
    await t.generar();
    const [p] = await t.esperan();
    expect(p!.por).toBe('plan');
    const no = { accion: 'rechazar', comentario: 'Hay pedido urgente' };
    expect((await t.hacer(p!.id, no)).status).toBe(400);
    expect((await t.hacer(p!.id, { ...no, hasta: HOY })).status).toBe(400);
    const hasta = sumarDias(HOY, 7);
    expect((await t.hacer(p!.id, { ...no, hasta })).data.estado).toBe('cancelada');
    expect((await t.generar()).creadas).toBe(0);
    const ficha = async () => (await t.s.api('GET', '/api/planes/{id}', { as: t.jefe, params: { id } })).data;
    expect(await ficha()).toMatchObject({ aplazado_a: hasta, ultima_fecha: sumarDias(HOY, -40) });
    expect((await ficha()).cambios[0]).toMatchObject({ que: 'aplazado', motivo: 'Hay pedido urgente' });

    await t.s.api('POST', '/api/ordenes/{id}/deshacer', { as: t.jefe, params: { id: p!.id } });
    expect((await ficha()).aplazado_a).toBeNull();
    expect((await t.esperan()).map((x) => x.id)).toEqual([p!.id]);
  });

  it('a partir del tope del día, las demás esperan', async () => {
    const t = await taller({ preventivo_tope: '2' });
    for (const n of ['A', 'B', 'C', 'D']) await t.plan(n);
    expect(await t.generar()).toMatchObject({ creadas: 4, propuestas: 2 });
    expect((await t.esperan()).map((x) => x.por)).toEqual(['tope', 'tope']);
    await t.plan('E');
    expect(await t.generar()).toMatchObject({ creadas: 1, propuestas: 1 });
  });
});

describe('urgencias que se apuntan después', () => {
  const cuerpo = (activo_id: number) => ({
    ...{ activo_id, titulo: 'Fuga de aceite', motivo: 'Caía sobre el cuadro', medidas: 'Corté la corriente' },
    ...{ empezo: hace(5), acabo: hace(3) },
  });
  const cierre = {
    ...{ accion: 'terminar', trabajo_realizado: 'Junta nueva', horas_trabajo: 2, horas_parada: 2 },
  };

  it('cuenta con sus horas de verdad y no se cierra hasta que la revisa otra persona', async () => {
    const t = await taller();
    const body = cuerpo(t.activo_id);
    const { id } = (await t.s.api('POST', '/api/urgencias', { as: t.ana, body })).data;
    const o = await t.orden(id);
    expect(o).toMatchObject({ estado: 'en_curso', creada: sello(body.empezo), inicio: sello(body.empezo) });
    expect(o).toMatchObject({ asignado_id: t.ana.id, prioridad: 1, maquina_parada: 0 });
    await t.s.db.prepare("UPDATE ordenes SET estado = 'terminada' WHERE id = ?").bind(id).run();
    expect((await t.hacer(id, { accion: 'cerrar' })).status).toBe(409);

    const ver = async (as = t.jefe) =>
      (await t.s.api('GET', '/api/urgencias/{id}', { as, params: { id } })).data.urgencia!;
    expect(await ver()).toMatchObject({ segura: 1, resultado: '', puede_revisar: true });
    expect((await ver(t.ana)).puede_revisar).toBe(false);
    const revisar = (b: { resultado: 'bien' | 'mejorar'; comentario?: string }, as = t.jefe) =>
      t.s.api('POST', '/api/urgencias/{id}/revision', { as, params: { id }, body: b });
    expect((await revisar({ resultado: 'bien' }, t.ana)).status).toBe(403);
    expect((await revisar({ resultado: 'mejorar' })).status).toBe(400);
    expect((await revisar({ resultado: 'bien' })).status).toBe(200);
    expect((await revisar({ resultado: 'bien' })).status).toBe(409);
    expect((await t.hacer(id, { accion: 'cerrar' })).status).toBe(200);
  });

  it('al terminar el parte, la orden acaba cuando acabó el trabajo', async () => {
    const t = await taller();
    const body = cuerpo(t.activo_id);
    const { id } = (await t.s.api('POST', '/api/urgencias', { as: t.ana, body })).data;
    await t.s.db.prepare("UPDATE ordenes SET tipo = 'mejora' WHERE id = ?").bind(id).run();
    expect((await t.hacer(id, cierre, t.ana)).status).toBe(200);
    expect((await t.orden(id)).fin).toBe(sello(body.acabo));
  });

  it('si la máquina pide seguridad hay que decir si se siguió, y sin ella la revisión se explica', async () => {
    const t = await taller();
    await t.s.db
      .prepare("UPDATE activos SET consignacion = 'Bloquear el seccionador' WHERE id = ?")
      .bind(t.activo_id)
      .run();
    const body = cuerpo(t.activo_id);
    const apuntar = (mas: object) => t.s.api('POST', '/api/urgencias', { as: t.ana, body: { ...body, ...mas } });
    expect((await apuntar({})).status).toBe(400);
    expect((await apuntar({ segura: false })).status).toBe(400);
    const r = await apuntar({ segura: false, sin_seguridad: 'No llegaba al seccionador', sigue_parada: true });
    const params = { id: r.data.id };
    expect((await t.orden(params.id)).maquina_parada).toBe(1);
    const aviso = await t.s.db
      .prepare("SELECT texto FROM notificaciones WHERE usuario_id = ? AND tipo = 'averia_urgente'")
      .bind(t.jefe.id)
      .first<string>('texto');
    expect(aviso).toContain('sin consignar');
    const revisar = (comentario?: string) =>
      t.s.api('POST', '/api/urgencias/{id}/revision', {
        ...{ as: t.jefe, params },
        body: { resultado: 'bien', ...(comentario ? { comentario } : {}) },
      });
    expect((await revisar()).status).toBe(400);
    expect((await revisar('Se pone otro seccionador a mano')).status).toBe(200);
  });

  it('no vale una fecha futura, ni acabar antes de empezar, ni una de hace meses, ni sin zona', async () => {
    const t = await taller();
    const mal = async (b: object) =>
      (await t.s.api('POST', '/api/urgencias', { as: t.ana, body: { ...cuerpo(t.activo_id), ...b } })).status;
    expect(await mal({ empezo: hace(-2), acabo: null })).toBe(400);
    expect(await mal({ acabo: hace(6) })).toBe(400);
    expect(await mal({ empezo: hace(24 * 40) })).toBe(400);
    expect(await mal({ empezo: '2027-01-01T10:00' })).toBe(400);
    const oper = await t.s.persona({ rol: 'operador' });
    expect((await t.s.api('POST', '/api/urgencias', { as: oper, body: cuerpo(t.activo_id) })).status).toBe(403);
  });
});
