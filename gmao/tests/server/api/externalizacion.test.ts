import { expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const nuevo = async (codigo: string) =>
    (await s.api('POST', '/api/proveedores', { as: admin, body: { codigo, nombre: codigo } })).data.id;
  const [norte, sur] = [await nuevo('NORTE'), await nuevo('SUR')];
  const [torno, otro, prensa] = [
    await s.maquina({ codigo: 'T1', clase: 'TOR', criticidad: 'A' }),
    await s.maquina({ codigo: 'T2', clase: 'TOR' }),
    await s.maquina({ codigo: 'P1', clase: 'FRE' }),
  ];
  const orden = async (
    activo: number,
    proveedor: number | null,
    coste: number,
    parada: number | null,
    hace = 100,
    tipo = 'correctiva',
  ) =>
    (await s.db
      .prepare(
        `INSERT INTO ordenes (activo_id, tipo, estado, titulo, creada, fin, coste_externo, horas_parada, proveedor_id, ejecucion)
         VALUES (?, ?, 'cerrada', 'x', ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(activo, tipo, dia(-hace), dia(-hace), coste, parada, proveedor, proveedor ? 'externa' : 'interna')
      .first<number>('id'))!;
  const proponer = (b: object = {}, as = jefe) =>
    s.api('POST', '/api/externalizacion', {
      as,
      body: { proveedor_id: norte, decision: 'dentro', motivo: 'Sale más barato', ...b } as never,
    });
  const ver = async (id: number, as = jefe) =>
    (await s.api('GET', '/api/externalizacion/{id}', { as, params: { id } })).data;
  const decidir = (id: number, accion: 'aprobar' | 'descartar', as = admin, respuesta = '') =>
    s.api('POST', '/api/externalizacion/{id}/estado', { as, params: { id }, body: { accion, respuesta } });
  return { s, admin, jefe, norte, sur, torno, otro, prensa, orden, proponer, ver, decidir };
}

it('compara lo del proveedor con lo nuestro y lo de otros, en máquinas de la misma clase y trabajos del mismo tipo', async () => {
  const t = await taller();
  // Norte: 300 y 500 €, con 4 y 8 horas de parada: 400 € y 6 h de media.
  await t.orden(t.torno, t.norte, 300, 4);
  const con = await t.orden(t.torno, t.norte, 500, 8);
  // Nosotros: 100 €, sin decir la parada. Sur: 900 €.
  await t.orden(t.otro, null, 100, null);
  await t.orden(t.otro, t.sur, 900, 2);
  // No se comparan: otra clase de máquina, otro tipo de trabajo y hace más de un año.
  await t.orden(t.prensa, null, 9999, 99);
  await t.orden(t.torno, null, 9999, 99, 100, 'preventiva');
  await t.orden(t.torno, t.norte, 9999, 99, 500);
  // Un contrato de Norte con 50 € al mes desde hace 70 días: tres cuotas.
  await t.s.db
    .prepare(
      `INSERT INTO coberturas (organizacion_id, clase, titulo, proveedor_id, desde, cuota, cuota_cada)
       VALUES (1, 'contrato', 'Tornos', ?, ?, 50, 'mes')`,
    )
    .bind(t.norte, dia(-70))
    .run();
  // Tenía que llegar en 4 horas y tardó 6; resolvió a tiempo.
  await t.s.db
    .prepare(
      `INSERT INTO orden_tiempos_proveedor (orden_id, avisado, llega, resuelve, horas_llegada, horas_solucion)
       VALUES (?, ?, ?, ?, 4, 24)`,
    )
    .bind(con, `${dia(-100)} 08:00:00`, `${dia(-100)} 14:00:00`, `${dia(-100)} 18:00:00`)
    .run();
  const { data } = await t.s.api('GET', '/api/externalizacion/cifras', {
    as: t.jefe,
    query: { proveedor_id: t.norte },
  });
  expect(data.resultado).toEqual({
    suyo: { trabajos: 2, coste: 950, coste_medio: 475, parada_media: 6, repite_pct: 0, plazos_pct: 50 },
    propio: { trabajos: 1, coste: 100, coste_medio: 100, parada_media: null, repite_pct: 0, plazos_pct: null },
    otros: { trabajos: 1, coste: 900, coste_medio: 900, parada_media: 2, repite_pct: 0, plazos_pct: null },
    ...{ maquinas: 1, criticas: 1, cuotas: 150 },
  });
});

it('un cambio lo aprueba otra persona, las cifras no cambian después y la siguiente enseña la anterior', async () => {
  const t = await taller();
  await t.orden(t.torno, t.norte, 300, 4);
  expect((await t.s.api('GET', '/api/externalizacion', { as: t.jefe })).data.sin_revisar).toMatchObject([
    { nombre: 'NORTE', trabajos: 1, proxima: null },
  ]);
  const propia = (await t.proponer({}, t.admin)).data.id;
  expect((await t.ver(propia, t.admin)).puede_aprobar).toBe(false);
  expect((await t.decidir(propia, 'aprobar')).status).toBe(403);
  expect((await t.decidir(propia, 'descartar')).status).toBe(400);
  expect((await t.proponer()).status).toBe(409);
  expect((await t.decidir(propia, 'descartar', t.admin, 'Falta mirar riesgos')).status).toBe(200);

  expect((await t.proponer({ proxima: dia(-1) })).status).toBe(400);
  const id = (await t.proponer({ proxima: dia(30), riesgos: 'Nos falta gente' })).data.id;
  expect((await t.decidir(id, 'aprobar', t.jefe)).status).toBe(403);
  expect((await t.decidir(id, 'aprobar')).status).toBe(200);
  expect((await t.decidir(id, 'aprobar')).status).toBe(409);
  await t.orden(t.torno, t.norte, 700, 4);
  expect((await t.ver(id)).resultado.suyo.trabajos).toBe(1);
  expect((await t.s.api('GET', '/api/externalizacion', { as: t.jefe })).data.sin_revisar).toEqual([]);

  const segunda = (await t.proponer({ decision: 'seguir' }, t.admin)).data.id;
  const v = await t.ver(segunda, t.admin);
  expect(v).toMatchObject({ puede_aprobar: true, resultado: { suyo: { trabajos: 2, coste: 1000 } } });
  expect(v.antes).toMatchObject({ id, decision: 'dentro', resultado: { suyo: { trabajos: 1 } } });
});

it('sus acciones se siguen con las demás y avisa cuando toca volver a mirarlo', async () => {
  const t = await taller();
  const id = (await t.proponer({ decision: 'seguir', proxima: dia(10) })).data.id;
  await t.decidir(id, 'aprobar');
  const { status } = await t.s.api('POST', '/api/acciones', {
    as: t.jefe,
    body: { titulo: 'Formar a dos personas', externalizacion_id: id, responsable_id: t.admin.id },
  });
  expect(status).toBe(201);
  expect((await t.ver(id)).acciones).toMatchObject([{ titulo: 'Formar a dos personas', externalizacion: 'NORTE' }]);
  const avisos = async () =>
    (await t.s.db
      .prepare(`SELECT COUNT(*) AS n FROM notificaciones WHERE texto LIKE 'Toca mirar%' AND enlace = ?`)
      .bind(`/proveedores/revisiones/${id}`)
      .first<number>('n'))!;
  await revisarAvisos(t.s.db, dia(9));
  expect(await avisos()).toBe(0);
  await revisarAvisos(t.s.db, dia(10));
  expect(await avisos()).toBeGreaterThan(0);
});

it('sin permiso para ver los costes no salen los euros', async () => {
  const t = await taller();
  await t.orden(t.torno, t.norte, 300, 4);
  const id = (await t.proponer()).data.id;
  expect((await t.ver(id)).resultado.suyo.coste).toBe(300);
  const rol = await t.s.api('POST', '/api/roles', {
    as: t.admin,
    body: { nombre: 'Sin costes', plantilla: 'responsable', cambios: [{ permiso: 'costes.ver', concedido: false }] },
  });
  const params = { id: t.jefe.id };
  const { status } = await t.s.api('PATCH', '/api/usuarios/{id}', {
    ...{ as: t.admin, params, body: { rol_propio_id: rol.data.id } },
  });
  expect(status).toBe(200);
  expect((await t.ver(id)).resultado).toMatchObject({
    suyo: { trabajos: 1, coste: null, coste_medio: null },
    ...{ propio: { coste: null }, cuotas: null },
  });
});
