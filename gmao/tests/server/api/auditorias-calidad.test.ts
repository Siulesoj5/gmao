import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);
const RUTA = '/api/auditorias-calidad/{id}' as const;

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const otro = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const lista = (
    await s.api('POST', '/api/auditorias-calidad/listas', {
      as: jefe,
      body: {
        nombre: 'Almacén',
        preguntas: [
          { pregunta: '¿Está apartado lo caducado?', requisito: 'ISO 9001, 8.7' },
          { pregunta: '¿Hay recuentos?' },
        ],
      },
    })
  ).data.id;
  const cuerpo = {
    ...{ titulo: 'Auditoría del almacén', tipo: 'interna' as const, alcance: 'El almacén', criterios: 'ISO 9001, 8.4' },
    ...{ fecha: HOY, auditor_id: tec.id, responsable_id: jefe.id, lista_id: lista },
  };
  const crear = async (b: object = {}) =>
    (await s.api('POST', '/api/auditorias-calidad', { as: jefe, body: { ...cuerpo, ...b } })).data.id;
  const ver = async (id: number, as = tec) => (await s.api('GET', RUTA, { as, params: { id } })).data;
  const pasar = (id: number, estado: string, as = tec, texto = 'Texto') =>
    s.api('POST', '/api/auditorias-calidad/{id}/estado', { as, params: { id }, body: { estado, texto } as never });
  const contestar = (id: number, punto: number, body: object, as = tec) =>
    s.api('PUT', '/api/auditorias-calidad/{id}/puntos/{punto}', { as, params: { id, punto }, body: body as never });
  const derivar = (id: number, punto: number, body: object = {}, as = tec) =>
    s.api('POST', '/api/auditorias-calidad/{id}/puntos/{punto}/derivar', {
      ...{ as, params: { id, punto } },
      body: { titulo: 'Latas caducadas en la estantería', responsable_id: jefe.id, ...body },
    });
  return { s, jefe, otro, tec, lista, cuerpo, crear, ver, pasar, contestar, derivar };
}

describe('auditorías de calidad', () => {
  it('del plan al cierre: lista, hallazgo, no conformidad, informe aprobado por otro y la siguiente ya prevista', async () => {
    const t = await taller();
    const id = await t.crear({ repite_meses: 12 });
    expect((await t.ver(id)).puntos).toEqual([]);
    expect((await t.pasar(id, 'en_curso')).status).toBe(200);
    let x = await t.ver(id);
    expect(x.lista_version).toBe(1);
    const [p1, p2] = x.puntos;
    expect(p1).toMatchObject({ pregunta: '¿Está apartado lo caducado?', requisito: 'ISO 9001, 8.7', resultado: null });

    expect((await t.contestar(id, p1!.id, { resultado: 'no_conformidad' })).status).toBe(400);
    await t.contestar(id, p1!.id, {
      ...{ resultado: 'no_conformidad', evidencia: '3 latas de julio en la A2', reservado: 'Lo contó Marta' },
    });
    await t.contestar(id, p2!.id, { resultado: 'conforme', evidencia: 'Recuento de noviembre' });
    expect((await t.pasar(id, 'informe')).status).toBe(409);
    const nc = (await t.derivar(id, p1!.id)).data.id;
    expect((await t.derivar(id, p1!.id)).status).toBe(409);
    expect((await t.contestar(id, p1!.id, { resultado: 'conforme', evidencia: 'x' })).status).toBe(409);
    const ficha = (await t.s.api('GET', '/api/no-conformidades/{id}', { as: t.jefe, params: { id: nc } })).data;
    expect(ficha).toMatchObject({ origen: 'auditoria', requisito: 'ISO 9001, 8.7', responsable_id: t.jefe.id });

    // Lo reservado solo lo lee el equipo, y quien no es del equipo no lo borra al guardar.
    expect((await t.ver(id, t.jefe)).puntos[0]!.reservado).toBe('');
    await t.contestar(id, p1!.id, { resultado: 'no_conformidad', evidencia: '3 latas' }, t.jefe);
    expect((await t.ver(id)).puntos[0]!.reservado).toBe('Lo contó Marta');

    expect((await t.pasar(id, 'informe', t.tec, 'Está bien salvo lo caducado')).status).toBe(200);
    expect((await t.pasar(id, 'seguimiento')).status).toBe(403);
    expect((await t.pasar(id, 'en_curso', t.jefe, 'Falta la foto')).status).toBe(200);
    expect((await t.pasar(id, 'informe')).status).toBe(200);
    expect((await t.pasar(id, 'seguimiento', t.jefe)).status).toBe(200);
    x = await t.ver(id);
    expect(x).toMatchObject({ estado: 'seguimiento', falta: ['cerrar 1 no conformidad'] });
    expect((await t.pasar(id, 'cerrada', t.jefe)).status).toBe(409);
    await t.s.db.prepare("UPDATE no_conformidades SET estado = 'cerrada' WHERE id = ?").bind(nc).run();
    expect((await t.pasar(id, 'cerrada', t.jefe)).status).toBe(200);

    const l = (await t.s.api('GET', '/api/auditorias-calidad', { as: t.jefe })).data;
    expect(l).toHaveLength(2);
    expect(l.find((y) => y.id === id)).toMatchObject({ no_conformidades: 1, pendientes: 0, puntos: 2 });
    const siguiente = l.find((y) => y.id !== id)!;
    expect(siguiente).toMatchObject({ estado: 'planificada', repite_meses: 12, auditor_id: t.tec.id });
    expect(siguiente.fecha.slice(0, 4)).toBe(String(Number(HOY.slice(0, 4)) + 1));
    expect((await t.ver(siguiente.id)).anterior_id).toBe(id);
  });

  it('si audita quien lleva lo que se revisa, se pide por qué y queda escrito', async () => {
    const t = await taller();
    const id = await t.crear({ auditor_id: t.jefe.id });
    expect((await t.ver(id)).conflictos).toHaveLength(1);
    expect((await t.pasar(id, 'en_curso', t.jefe, '')).status).toBe(400);
    expect((await t.pasar(id, 'en_curso', t.jefe, 'No hay nadie más este mes')).status).toBe(200);
    expect((await t.ver(id)).conflicto_motivo).toBe('No hay nadie más este mes');
    const p = (await t.ver(id)).puntos;
    for (const y of p) await t.contestar(id, y.id, { resultado: 'no_aplica' }, t.jefe);
    expect((await t.pasar(id, 'informe', t.jefe)).status).toBe(200);
    expect((await t.pasar(id, 'seguimiento', t.jefe)).status).toBe(403);
    expect((await t.pasar(id, 'seguimiento', t.otro)).status).toBe(200);
  });

  it('cambiar la lista no toca lo empezado y una observación pasa a acción', async () => {
    const t = await taller();
    const id = await t.crear();
    await t.pasar(id, 'en_curso');
    await t.s.api('PUT', '/api/auditorias-calidad/listas/{id}', {
      ...{ as: t.jefe, params: { id: t.lista } },
      body: { nombre: 'Almacén', preguntas: [{ pregunta: '¿Se etiqueta lo que entra?' }] },
    });
    expect((await t.ver(id)).puntos).toHaveLength(2);
    const otra = await t.crear();
    await t.pasar(otra, 'en_curso');
    expect(await t.ver(otra)).toMatchObject({ lista_version: 2, puntos: [{ pregunta: '¿Se etiqueta lo que entra?' }] });

    const p = (await t.ver(otra)).puntos[0]!.id;
    expect((await t.derivar(otra, p)).status).toBe(400);
    await t.contestar(otra, p, { resultado: 'mejora', evidencia: 'A mano' });
    const a = (await t.derivar(otra, p, { titulo: 'Comprar una etiquetadora' })).data.id;
    expect((await t.ver(otra)).puntos[0]).toMatchObject({ accion_id: a, no_conformidad_id: null, pendiente: true });
  });

  it('solo la rellena el equipo o quien planifica, y no se ve desde otra organización', async () => {
    const t = await taller();
    const id = await t.crear();
    const ajeno = await t.s.persona({ rol: 'tecnico' });
    expect((await t.pasar(id, 'en_curso', ajeno)).status).toBe(403);
    expect((await t.pasar(id, 'cancelada')).status).toBe(403);
    expect((await t.pasar(id, 'cancelada', t.jefe, '')).status).toBe(400);
    expect((await t.pasar(id, 'cancelada', t.jefe)).status).toBe(200);
    expect((await t.pasar(id, 'en_curso')).status).toBe(409);
    const [{ id: org }] = (
      await t.s.db.prepare("INSERT INTO organizaciones (codigo, nombre) VALUES ('OTRA', 'Otra') RETURNING id").all<{
        id: number;
      }>()
    ).results as [{ id: number }];
    await t.s.db.prepare('UPDATE calidad_auditorias SET organizacion_id = ? WHERE id = ?').bind(org, id).run();
    expect((await t.s.request('GET', `/api/auditorias-calidad/${id}`, { as: t.jefe })).status).toBe(404);
  });

  it('una no conformidad repetida deja enlazada la que sigue', async () => {
    const t = await taller();
    const id = await t.crear();
    await t.pasar(id, 'en_curso');
    const [p1, p2] = (await t.ver(id)).puntos;
    for (const p of [p1!, p2!]) await t.contestar(id, p.id, { resultado: 'no_conformidad', evidencia: 'x' });
    const a = (await t.derivar(id, p1!.id)).data.id;
    const b = (await t.derivar(id, p2!.id)).data.id;
    await t.s.api('POST', '/api/no-conformidades/{id}/estado', {
      ...{ as: t.jefe, params: { id: b } },
      body: { estado: 'duplicada', duplicada_de: a },
    });
    expect((await t.ver(id)).puntos.map((p) => p.no_conformidad_id)).toEqual([a, a]);
  });

  it('avisa a quien la dirige una semana antes', async () => {
    const t = await taller();
    const id = await t.crear({ fecha: sumarDias(HOY, 7) });
    await t.crear({ fecha: sumarDias(HOY, 8) });
    await revisarAvisos(t.s.env.DB, HOY);
    const { results } = await t.s.db
      .prepare("SELECT enlace FROM notificaciones WHERE usuario_id = ? AND clave LIKE 'auditoria:%'")
      .bind(t.tec.id)
      .all();
    expect(results).toEqual([{ enlace: `/auditorias/${id}` }]);
  });
});
