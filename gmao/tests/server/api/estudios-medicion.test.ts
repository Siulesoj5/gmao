import { expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);
const E = '/api/instrumentos/{id}/estudios' as const;

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const otro = await s.persona({ rol: 'responsable', organizacion_id: await s.organizacion() });
  const ficha = {
    ...{ codigo: 'VIB-01', nombre: 'Vibrómetro', magnitud: 'VIBV', error_maximo: 0.2 },
    ...{ cada_meses: 12, cada_motivo: 'Lo dice el fabricante' },
  };
  const id = (await s.api('POST', '/api/instrumentos', { as: jefe, body: ficha })).data.id;
  const nuevo = (b: object = {}, as = jefe) =>
    s.api('POST', E, {
      ...{ as, params: { id } },
      body: {
        ...{ tipo: 'repetir', titulo: 'Ejes', fecha: HOY, personas: ['A', 'B'], piezas: 2, repeticiones: 2 },
        ...{ diseno: 'Sin orden', ...b },
      },
    });
  const ver = async (estudio: number, as = jefe) => s.api('GET', `${E}/{estudio}`, { as, params: { id, estudio } });
  const guardar = (estudio: number, medidas: object[], as = jefe) =>
    s.api('PUT', `${E}/{estudio}/medidas`, { as, params: { id, estudio }, body: { medidas: medidas as never } });
  const estado = (estudio: number, body: object, as = jefe) =>
    s.api('POST', `${E}/{estudio}/estado`, { as, params: { id, estudio }, body: body as never });
  return { s, jefe, tec, otro, id, nuevo, ver, guardar, estado };
}
const OCHO = [0, 1].flatMap((persona) =>
  [0, 1].flatMap((pieza) =>
    [0, 1].map((repeticion) => ({ persona, pieza, repeticion, valor: 10 + 10 * pieza + persona })),
  ),
);

it('sale cuando están todas las medidas, y al cerrarlo no cambian', async () => {
  const t = await taller();
  const id = (await t.nuevo({ tolerancia: 60 })).data.id;
  await t.guardar(id, OCHO.slice(1));
  expect((await t.ver(id)).data.repetir).toBeNull();
  expect((await t.estado(id, { accion: 'cerrar', decision: 'sirve', conclusion: 'Vale' })).status).toBe(409);
  await t.guardar(id, OCHO);
  expect((await t.ver(id)).data).toMatchObject({
    ...{ personas: ['A', 'B'], sesgo: null, repetir: { veredicto: 'bien', categorias: 14 } },
  });
  expect((await t.estado(id, { accion: 'cerrar', conclusion: 'Vale' })).status).toBe(400);
  expect((await t.estado(id, { accion: 'cerrar', decision: 'sirve', conclusion: 'Vale' })).status).toBe(200);
  expect((await t.guardar(id, [])).status).toBe(409);
  expect((await t.ver(id)).data).toMatchObject({ estado: 'cerrado', decision: 'sirve', cerrado_por: t.jefe.nombre });
  await t.estado(id, { accion: 'anular', conclusion: 'Eran otras piezas' });
  expect((await t.ver(id)).data).toMatchObject({ estado: 'anulado', conclusion: 'Vale\nAnulado: Eran otras piezas' });
});

it('el sesgo y la estabilidad', async () => {
  const t = await taller();
  const s = (await t.nuevo({ tipo: 'sesgo', referencia: 5, repeticiones: 10 })).data.id;
  await t.guardar(
    s,
    Array.from({ length: 10 }, (_, repeticion) => ({
      persona: 0,
      pieza: 0,
      repeticion,
      valor: 5.2 + (repeticion % 2) / 100,
    })),
  );
  expect((await t.ver(s)).data.sesgo).toMatchObject({ veredicto: 'mal', pocos: false });
  const e = (await t.nuevo({ tipo: 'estabilidad', repeticiones: 2 })).data.id;
  const dias = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      persona: 0,
      pieza: i >> 1,
      repeticion: i % 2,
      valor: 5 + (i % 2),
      fecha: HOY,
    }));
  // El tercer día está a medias: no cuenta todavía.
  await t.guardar(e, dias(5));
  const { estabilidad } = (await t.ver(e)).data;
  expect(estabilidad).toMatchObject({ veredicto: 'bien', pocos: true, principal: { centro: 5.5 } });
  expect(estabilidad!.principal.puntos.map((p) => p.numero)).toEqual([1, 2]);
  expect((await t.guardar(e, [{ persona: 0, pieza: 0, repeticion: 0, valor: 5 }])).status).toBe(400);
});

it('no admite medidas que no tocan', async () => {
  const t = await taller();
  const id = (await t.nuevo()).data.id;
  for (const mal of [{ pieza: 2 }, { persona: 2 }, { repeticion: -1 }])
    expect((await t.guardar(id, [{ ...OCHO[0], ...mal }])).status).toBe(400);
  expect((await t.guardar(id, [OCHO[0]!, OCHO[0]!])).status).toBe(400);
  for (const mal of [{ personas: ['A'] }, { personas: ['A', 'A'] }, { piezas: 1 }, { tipo: 'sesgo', repeticiones: 10 }])
    expect((await t.nuevo(mal)).status).toBe(400);
});

it('solo lo lleva quien gestiona el preventivo de su organización', async () => {
  const t = await taller();
  const id = (await t.nuevo()).data.id;
  expect((await t.nuevo({}, t.tec)).status).toBe(403);
  expect((await t.guardar(id, OCHO, t.tec)).status).toBe(403);
  expect((await t.ver(id, t.tec)).data.puede).toBe(false);
  expect((await t.nuevo({}, t.otro)).status).toBe(404);
  expect((await t.ver(id, t.otro)).status).toBe(404);
  expect((await t.estado(id, { accion: 'anular', conclusion: 'No' }, t.otro)).status).toBe(404);
});
