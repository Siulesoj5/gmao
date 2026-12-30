import { describe, expect, it } from 'vitest';
import { DE_ENTRADA } from '../../../apps/server/src/features/autoevaluacion/domain/autoevaluacion.ts';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const MODELO = {
  nombre: 'El nuestro',
  ...{ como: ['Está pensado', 'Se hace'], resultados: ['Va bien'] },
  criterios: [
    { codigo: '1', nombre: 'Taller', guia: '', peso: 100, tipo: 'como' as const },
    { codigo: '2', nombre: 'Averías', guia: '', peso: 300, tipo: 'resultados' as const },
  ],
};

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const modelo = async (b: object = {}, as = admin) =>
    s.api('POST', '/api/autoevaluaciones/modelos', { as, body: { ...MODELO, ...b } });
  const crear = async (b: object = {}, as = jefe) =>
    (await s.api('POST', '/api/autoevaluaciones', { as, body: { titulo: 'La de 2026', ...b } })).data.id;
  const de = async (id: number, as = jefe) =>
    (await s.api('GET', '/api/autoevaluaciones/{id}', { as, params: { id } })).data;
  const puntuar = async (id: number, criterio: string, puntos: number[], b: object = {}, as = jefe) =>
    (
      await s.api('PUT', '/api/autoevaluaciones/{id}/notas', {
        ...{ as, params: { id } },
        body: { criterio, puntos, consenso: false, evidencias: 'Lo he visto', ...b },
      })
    ).status;
  const estado = async (id: number, accion: 'juntar' | 'cerrar' | 'volver' | 'descartar', as = jefe) =>
    (await s.api('POST', '/api/autoevaluaciones/{id}/estado', { as, params: { id }, body: { accion } })).status;
  return { s, admin, jefe, modelo, crear, de, puntuar, estado };
}

describe('autoevaluación', () => {
  it('cada uno puntúa sin ver a los demás, luego se acuerda, y al terminar da los puntos', async () => {
    const t = await taller();
    const id = await t.crear({ modelo_id: (await t.modelo()).data.id });
    expect(await t.puntuar(id, '1', [50, 100])).toBe(200);
    expect(await t.puntuar(id, '1', [50, 90])).toBe(200);
    expect(await t.puntuar(id, '1', [0, 20], {}, t.admin)).toBe(200);
    const x = await t.de(id);
    expect(x.criterios[0]).toMatchObject({ personas: 2, mia: { nota: 70 }, notas: [], acordada: null });
    expect(x).toMatchObject({ puntos: null, falta: ['que alguien puntúe Averías'] });
    expect(await t.estado(id, 'juntar')).toBe(409);
    expect(await t.puntuar(id, '2', [40])).toBe(200);
    expect(await t.puntuar(id, '2', [40], { consenso: true })).toBe(409);
    expect(await t.estado(id, 'cerrar')).toBe(409);
    expect(await t.estado(id, 'juntar')).toBe(200);
    // Quien seguía con la página de antes no cambia la acordada creyendo que es la suya.
    expect(await t.puntuar(id, '1', [0, 0])).toBe(409);
    expect((await t.de(id)).criterios[0]!.notas.map((n) => n.nota)).toEqual([70, 10]);
    expect(await t.puntuar(id, '1', [40, 60], { consenso: true, mejorar: 'Escribirlo' })).toBe(200);
    expect(await t.estado(id, 'cerrar')).toBe(409);
    expect(await t.puntuar(id, '2', [20], { consenso: true })).toBe(200);
    expect(await t.estado(id, 'cerrar')).toBe(200);
    // 100 × 50 % + 300 × 20 % = 110 de 400.
    expect(await t.de(id)).toMatchObject({ estado: 'cerrada', puntos: 110, maximo: 400, antes: null });
    expect(await t.puntuar(id, '1', [0, 0], { consenso: true })).toBe(409);
    expect(await t.estado(id, 'descartar')).toBe(409);
    expect((await t.s.api('GET', '/api/autoevaluaciones', { as: t.jefe })).data[0]).toMatchObject({
      puntos: 110,
      hechos: 2,
    });
  });

  it('se compara con la anterior del mismo modelo, aunque el modelo haya cambiado', async () => {
    const t = await taller();
    const hacer = async (modelo_id: number, n: number) => {
      const id = await t.crear({ modelo_id });
      for (const consenso of [false, true]) {
        await t.puntuar(id, '1', [n, n], { consenso });
        await t.puntuar(id, '2', [n], { consenso });
        expect(await t.estado(id, consenso ? 'cerrar' : 'juntar')).toBe(200);
      }
      return id;
    };
    const a = await hacer((await t.modelo()).data.id, 20);
    await t.s.db.prepare(`UPDATE autoevaluaciones SET cerrada = '2025-01-01 00:00:00'`).run();
    const otra = [{ ...MODELO.criterios[0]!, peso: 200 }, MODELO.criterios[1]!];
    const b = await hacer((await t.modelo({ criterios: otra })).data.id, 30);
    // La primera sigue con su escala: 20 % de 400. La segunda, 30 % de 500.
    expect(await t.de(b)).toMatchObject({
      puntos: 150,
      maximo: 500,
      version: 2,
      antes: { id: a, puntos: 80, maximo: 400 },
    });
    expect((await t.de(b)).criterios[0]!.antes).toBe(20);
    expect((await t.de(a)).antes).toBeNull();
    const m = (await t.s.api('GET', '/api/autoevaluaciones/modelos', { as: t.jefe })).data;
    expect(m.modelos.map((x) => [x.nombre, x.numero])).toEqual([
      ['El del programa', 0],
      ['El nuestro', 2],
    ]);
    expect(m.puede).toBe(false);
    expect((await t.modelo({}, t.jefe)).status).toBe(403);
    expect((await t.modelo({ nombre: 'El del programa' })).status).toBe(400);
  });

  it('sin decir en qué se basa solo se puede poner un 0', async () => {
    const t = await taller();
    const id = await t.crear();
    expect((await t.de(id)).criterios).toHaveLength(DE_ENTRADA.criterios.length);
    expect(await t.puntuar(id, '4', [50, 0, 0], { evidencias: '' })).toBe(400);
    expect(await t.puntuar(id, '4', [0, 0, 0], { evidencias: '' })).toBe(200);
    expect(await t.puntuar(id, '4', [0, 0])).toBe(400);
    expect(await t.puntuar(id, 'zz', [0, 0, 0])).toBe(400);
  });

  it('lo que hay que mejorar se encarga, sale en lo pendiente y se avisa si se pasa', async () => {
    const t = await taller();
    const id = await t.crear({ fecha_limite: dia(-1), responsable_id: t.jefe.id });
    const a = await t.s.api('POST', '/api/acciones', {
      as: t.jefe,
      body: { titulo: 'Escribir cómo se hace', autoevaluacion_id: id, responsable_id: t.admin.id },
    });
    expect(a.status).toBe(201);
    expect((await t.de(id)).acciones).toMatchObject([{ autoevaluacion_id: id, autoevaluacion: 'La de 2026' }]);
    const p = (await t.s.api('GET', '/api/calidad', { as: t.jefe })).data.pendientes;
    expect(p.find((x) => x.tipo === 'autoevaluacion')).toMatchObject({ id, prisa: true });
    expect(p.find((x) => x.tipo === 'accion')!.de).toEqual({ tipo: 'autoevaluacion', id });
    await revisarAvisos(t.s.db, dia(0));
    await revisarAvisos(t.s.db, dia(0));
    const { results } = await t.s.db
      .prepare('SELECT usuario_id, enlace FROM notificaciones WHERE enlace LIKE ? ORDER BY id')
      .bind('/autoevaluacion/%')
      .all();
    expect(results).toEqual([
      { usuario_id: t.admin.id, enlace: `/autoevaluacion/${id}` },
      { usuario_id: t.jefe.id, enlace: `/autoevaluacion/${id}` },
    ]);
    expect(await t.estado(id, 'descartar')).toBe(200);
    expect((await t.s.api('GET', '/api/autoevaluaciones', { as: t.jefe })).data).toEqual([]);
    expect((await t.s.api('GET', '/api/calidad', { as: t.jefe })).data.pendientes).toEqual([]);
  });

  it('las de otra organización ni se ven ni se usan', async () => {
    const t = await taller();
    await t.s.db.prepare(`INSERT INTO organizaciones (id, codigo, nombre) VALUES (2, 'OTRA', 'Otra')`).run();
    await t.s.db
      .prepare(
        `INSERT INTO excelencia_modelos (id, organizacion_id, nombre, numero, modelo) VALUES (9, 2, 'Suyo', 1, ?)`,
      )
      .bind(JSON.stringify(DE_ENTRADA))
      .run();
    await t.s.db.prepare(`INSERT INTO autoevaluaciones (id, organizacion_id, titulo) VALUES (9, 2, 'Suya')`).run();
    await t.s.db
      .prepare(
        `INSERT INTO reconocimientos (id, organizacion_id, tipo, titulo, entidad, fecha) VALUES (9, 2, 'evaluacion', 'x', 'x', '2026-01-01')`,
      )
      .run();
    const pide = (await t.s.api('GET', '/api/autoevaluaciones/{id}', { as: t.jefe, params: { id: 9 } })).status;
    expect(pide).toBe(404);
    expect(
      (await t.s.api('POST', '/api/autoevaluaciones', { as: t.jefe, body: { titulo: 'x', modelo_id: 9 } })).status,
    ).toBe(400);
    expect(
      (await t.s.api('POST', '/api/acciones', { as: t.jefe, body: { titulo: 'x', autoevaluacion_id: 9 } })).status,
    ).toBe(400);
    expect(
      (await t.s.api('DELETE', '/api/autoevaluaciones/reconocimientos/{id}', { as: t.jefe, params: { id: 9 } })).status,
    ).toBe(404);
    expect((await t.s.api('GET', '/api/autoevaluaciones/reconocimientos', { as: t.jefe })).data).toEqual([]);
  });

  it('se apunta, se cambia y se borra lo que dicen los de fuera', async () => {
    const t = await taller();
    const body = { tipo: 'evaluacion' as const, titulo: 'ISO 9001', entidad: 'Certificadora', fecha: '2026-05-01' };
    const crear = (b: object) =>
      t.s.api('POST', '/api/autoevaluaciones/reconocimientos', { as: t.jefe, body: { ...body, ...b } });
    expect((await crear({ valido_hasta: '2026-04-01' })).status).toBe(400);
    expect((await crear({ documento_id: 99 })).status).toBe(400);
    const { id } = (await crear({ valido_hasta: '2029-05-01' })).data;
    const params = { id };
    await t.s.api('PUT', '/api/autoevaluaciones/reconocimientos/{id}', {
      as: t.jefe,
      params,
      body: { ...body, resultado: 'Bien' },
    });
    const lista = async () => (await t.s.api('GET', '/api/autoevaluaciones/reconocimientos', { as: t.jefe })).data;
    expect(await lista()).toMatchObject([{ ...body, id, resultado: 'Bien', valido_hasta: null, documento: null }]);
    expect((await t.s.api('DELETE', '/api/autoevaluaciones/reconocimientos/{id}', { as: t.jefe, params })).status).toBe(
      200,
    );
    expect(await lista()).toEqual([]);
  });
});
