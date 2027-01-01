import { describe, expect, it } from 'vitest';
import { generarCondicionales } from '../../../apps/server/src/features/preventivo/infra/generar.ts';
import { createTestServer } from '../support/server.ts';

const hoy = new Date().toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const lector = await s.persona({ rol: 'consulta' });
  const activo_id = await s.maquina();
  const otra = await s.maquina();
  const punto = (
    await s.api('POST', '/api/puntos', {
      as: jefe,
      body: { activo_id, nombre: 'Rodamiento', magnitud: 'VIBV', valor_alerta: 4, valor_alarma: 7 },
    })
  ).data.id;
  const base = { activo_id, tecnica: 'vibraciones' as const, fecha: hoy, resultado: 'actuar' as const };
  const alta = (mas: object = {}, as = tec) =>
    s.api('POST', '/api/diagnosticos', { as, body: { ...base, observacion: 'Banda lateral a 1×', ...mas } });
  const ver = async (id: number) => (await s.api('GET', '/api/diagnosticos/{id}', { as: jefe, params: { id } })).data;
  const decidir = (
    id: number,
    body: { decision: 'orden' | 'nada'; motivo?: string; titulo?: string; prioridad?: number; orden_id?: number },
    as = jefe,
  ) => s.api('POST', '/api/diagnosticos/{id}/decidir', { as, params: { id }, body });
  const lecturas = async () =>
    (await s.api('GET', '/api/puntos/{id}', { as: jefe, params: { id: punto } })).data.lecturas.map((l) => l.valor);
  return { s, jefe, tec, lector, activo_id, otra, punto, alta, ver, decidir, lecturas };
}

describe('informes de especialistas', () => {
  it('guarda lo visto, lo que se cree y lo que se espera, con los límites de ese día', async () => {
    const t = await taller();
    const r = await t.alta({
      ...{ diagnostico: 'Desalineación', pronostico: 'Fallo del rodamiento', horizonte_dias: 30, confianza: 'media' },
      medidas: [
        { punto_id: t.punto, valor: 7.5 },
        { nombre: 'Temperatura', valor: 60, unidad: '°C' },
      ],
    });
    expect(r.status).toBe(201);
    await t.s.db.prepare('UPDATE puntos_medida SET valor_alarma = 20').run();
    const d = await t.ver(r.data.id);
    expect(d).toMatchObject({ diagnostico: 'Desalineación', horizonte_dias: 30, confianza: 'media' });
    expect(d.medidas).toMatchObject([
      { nombre: 'Rodamiento', valor: 7.5, alarma: 7, nivel: 'alarma', antes: null },
      { nombre: 'Temperatura', nivel: 'sin_datos' },
    ]);
    expect(await t.lecturas()).toEqual([7.5]);
    const avisos = (await t.s.api('GET', '/api/notificaciones', { as: t.jefe })).data.lista;
    expect(avisos).toMatchObject([{ enlace: `/diagnosticos/${r.data.id}`, gravedad: 'alta' }]);
  });

  it('compara con la vez anterior de la misma técnica', async () => {
    const t = await taller();
    const medidas = (valor: number) => [{ nombre: 'Hierro', valor, unidad: 'ppm', alerta: 50, alarma: 100 }];
    await t.alta({ tecnica: 'aceite', fecha: '2026-06-01', resultado: 'bien', medidas: medidas(30) });
    await t.alta({ tecnica: 'termografia', fecha: '2026-07-01', resultado: 'bien', medidas: medidas(99) });
    const { data } = await t.alta({ tecnica: 'aceite', resultado: 'vigilar', medidas: medidas(60) });
    expect((await t.ver(data.id)).medidas[0]).toMatchObject({
      nivel: 'alerta',
      antes: { valor: 30, fecha: '2026-06-01' },
    });
  });

  it('decide quien planifica; la orden lleva el punto y no se abre otra por lo mismo', async () => {
    const t = await taller();
    const { id } = (await t.alta({ medidas: [{ punto_id: t.punto, valor: 9 }] })).data;
    expect((await t.decidir(id, { decision: 'orden', titulo: 'Alinear' }, t.tec)).status).toBe(403);
    expect((await t.decidir(id, { decision: 'nada' })).status).toBe(400);
    const r = await t.decidir(id, { decision: 'orden', titulo: 'Alinear', prioridad: 2 });
    expect(r.status).toBe(200);
    expect(await generarCondicionales(t.s.db, hoy)).toBe(0);
    const o = await t.s.db.prepare('SELECT titulo, prioridad, punto_id, modalidad FROM ordenes').all();
    expect(o.results).toEqual([{ titulo: 'Alinear', prioridad: 2, punto_id: t.punto, modalidad: 'condicional' }]);
    expect((await t.decidir(id, { decision: 'nada', motivo: 'x' })).status).toBe(409);
    expect((await t.ver(id)).orden_id).toBe(r.data.orden_id);
  });

  it('puede enlazarse con una orden que ya hay, pero de esa máquina', async () => {
    const t = await taller();
    const orden = async (activo_id: number) =>
      (
        await t.s.api('POST', '/api/ordenes', {
          as: t.jefe,
          body: { activo_id, titulo: 'Ruido', tipo: 'correctiva', prioridad: 3 },
        })
      ).data.id;
    const { id } = (await t.alta()).data;
    expect((await t.decidir(id, { decision: 'orden', orden_id: await orden(t.otra) })).status).toBe(400);
    expect((await t.decidir(id, { decision: 'orden', orden_id: await orden(t.activo_id) })).status).toBe(200);
    const pendientes = await t.s.api('GET', '/api/diagnosticos', { as: t.jefe, query: { por_decidir: 1 } });
    expect(pendientes.data).toEqual({ por_decidir: 0, lista: [] });
  });

  it('al anularlo sus medidas salen de la gráfica', async () => {
    const t = await taller();
    const { id } = (await t.alta({ medidas: [{ punto_id: t.punto, valor: 5 }] })).data;
    const anular = (as: typeof t.jefe) =>
      t.s.api('POST', '/api/diagnosticos/{id}/anular', { as, params: { id }, body: { motivo: 'Era otra máquina' } });
    expect((await anular(t.tec)).status).toBe(403);
    expect((await anular(t.jefe)).status).toBe(200);
    expect(await t.lecturas()).toEqual([]);
    expect((await t.decidir(id, { decision: 'nada', motivo: 'x' })).status).toBe(409);
    expect((await t.ver(id)).anulado_motivo).toBe('Era otra máquina');
  });

  it('lleva sus archivos hasta que se decide', async () => {
    const t = await taller();
    const { id } = (await t.alta()).data;
    const subir = (texto: string, as = t.tec) =>
      t.s.api('POST', '/api/adjuntos', {
        as,
        body: {
          ...{ entidad: 'diagnostico', entidad_id: id, nombre: 'informe.pdf', tipo: 'application/pdf' },
          datos: btoa(`%PDF-1.4 ${texto}`),
        },
      });
    expect((await subir('uno', t.lector)).status).toBe(403);
    expect((await subir('uno')).status).toBe(201);
    await t.decidir(id, { decision: 'nada', motivo: 'Se cambia en verano' });
    expect((await subir('dos')).status).toBe(409);
  });

  it('no admite datos que no cuadran', async () => {
    const t = await taller();
    const mal = async (mas: object, as = t.tec) => (await t.alta(mas, as)).status;
    expect(await mal({ fecha: '2099-01-01' })).toBe(400);
    expect(await mal({ observacion: '' })).toBe(400);
    expect(await mal({ horizonte_dias: 10 })).toBe(400);
    expect(await mal({ activo_id: t.otra, medidas: [{ punto_id: t.punto, valor: 1 }] })).toBe(400);
    expect(await mal({ medidas: [{ nombre: 'Hierro', valor: 1, alerta: 9, alarma: 5 }] })).toBe(400);
    expect(await mal({}, t.lector)).toBe(403);
  });
});
