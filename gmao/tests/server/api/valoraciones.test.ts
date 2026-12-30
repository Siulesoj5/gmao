import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const prov = (await s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'ACE', nombre: 'Aceros' } })).data
    .id;
  const pedido = (hace: number, tarde: number, incidencia = '', org = 1) =>
    s.db
      .prepare(
        `INSERT INTO pedidos (proveedor_id, organizacion_id, estado, fecha_pedido, fecha_prevista, fecha_recepcion, incidencia)
         VALUES (?, ?, 'recibido', ?, ?, ?, ?)`,
      )
      .bind(prov, org, dia(-hace - 9), dia(-hace - tarde), dia(-hace), incidencia)
      .run();
  const lista = async (as = jefe) => (await s.api('GET', '/api/valoraciones', { as })).data;
  const proponer = (b: object = {}, as = jefe) =>
    s.api('POST', '/api/valoraciones', {
      as,
      body: { proveedor_id: prov, para: 'material', recomendacion: 'mantener', ...b } as never,
    });
  const decidir = (id: number, accion: 'aprobar' | 'descartar', as = admin) =>
    s.api('POST', '/api/valoraciones/{id}/estado', { as, params: { id }, body: { accion } });
  const de = async () => (await s.api('GET', '/api/valoraciones/de/{id}', { as: jefe, params: { id: prov } })).data;
  return { s, admin, jefe, tec, prov, pedido, lista, proponer, decidir, de };
}

describe('valoración de proveedores', () => {
  it('sale de los pedidos y las no conformidades del último año, de esta organización', async () => {
    const t = await taller();
    expect((await t.lista()).proveedores).toEqual([]);
    // Cuatro: uno tarde y otro con incidencia. Uno viejo no cuenta.
    await t.pedido(10, 0);
    await t.pedido(20, 0);
    await t.pedido(30, 0, 'Dos rotos');
    await t.pedido(40, 3);
    await t.pedido(500, 9, 'Todo mal');
    await t.s.db
      .prepare(
        `INSERT INTO no_conformidades (organizacion_id, titulo, origen, detectada, descripcion, requisito, proveedor_id)
         VALUES (1, 'Rosca mal', 'proveedor', ?, 'x', 'x', ?)`,
      )
      .bind(dia(-5), t.prov)
      .run();
    const [p] = (await t.lista()).proveedores;
    // 75 % en los tres con datos: el material revisado no tiene casos.
    expect(p).toMatchObject({ para: 'material', nota: 75, cobertura: 70, sugerida: 'condicionar', hechas: [] });
    expect(p!.criterios.map((c) => [c.criterio, c.casos, c.valor])).toEqual([
      ['entregas', 4, 75],
      ['material', 0, null],
      ['incidencias', 4, 75],
      ['no_conformidades', 4, 75],
    ]);
  });

  it('se propone, avisa, se aprueba y lo que salía ese día no cambia', async () => {
    const t = await taller();
    for (const d of [1, 2, 3]) await t.pedido(d, 0);
    expect((await t.proponer({ recomendacion: 'condicionar' })).status).toBe(400);
    expect((await t.proponer({}, t.tec)).status).toBe(403);
    const { id } = (await t.proponer()).data;
    expect((await t.proponer()).status).toBe(409);
    const avisos = await t.s.db
      .prepare('SELECT enlace FROM notificaciones WHERE usuario_id = ?')
      .bind(t.admin.id)
      .all<{ enlace: string }>();
    expect(avisos.results.map((a) => a.enlace)).toContain(`/proveedores/${t.prov}`);
    expect((await t.decidir(id, 'aprobar', t.tec)).status).toBe(403);
    expect((await t.decidir(id, 'aprobar')).status).toBe(200);
    expect((await t.decidir(id, 'descartar')).status).toBe(409);
    for (const d of [1, 2, 3]) await t.pedido(d, 5);
    expect((await t.de())[0]).toMatchObject({ nota: 100, calculada: 100, estado: 'aprobada' });
    expect((await t.lista()).proveedores[0]).toMatchObject({ hechas: [{ nota: 100, estado: 'aprobada' }] });
    // La homologación, que es de todos, no se toca sola.
    const p = await t.s.api('GET', '/api/proveedores/{id}', { as: t.jefe, params: { id: t.prov } });
    expect(p.data.homologado).toBeTruthy();
  });

  it('una nota puesta a mano lleva motivo y la aprueba otra persona', async () => {
    const t = await taller();
    expect((await t.proponer({}, t.admin)).status).toBe(400);
    expect((await t.proponer({ nota: 70 }, t.admin)).status).toBe(400);
    const { id } = (await t.proponer({ nota: 70, motivo: 'Se ha visitado' }, t.admin)).data;
    expect((await t.decidir(id, 'aprobar')).status).toBe(403);
    const otro = await t.s.persona({ rol: 'administrador' });
    expect((await t.decidir(id, 'aprobar', otro)).status).toBe(200);
    expect((await t.de())[0]).toMatchObject({ calculada: null, nota: 70, motivo: 'Se ha visitado' });
  });

  it('cada cambio de los pesos es otra versión', async () => {
    const t = await taller();
    for (const d of [1, 2, 3]) await t.pedido(d, 1);
    const cambiar = (b: object, as = t.admin) =>
      t.s.api('POST', '/api/valoraciones/modelos', {
        as,
        body: { para: 'material', meses: 6, minimo: 3, bien: 90, mal: 50, ...b } as never,
      });
    const solo = [{ criterio: 'entregas', peso: 100 }];
    expect((await cambiar({ criterios: solo }, t.tec)).status).toBe(403);
    expect((await cambiar({ criterios: [{ criterio: 'entregas', peso: 90 }] })).status).toBe(400);
    expect((await cambiar({ criterios: [{ criterio: 'plazos', peso: 100 }] })).status).toBe(400);
    expect((await cambiar({ criterios: solo, mal: 95 })).status).toBe(400);
    expect((await cambiar({ criterios: solo })).status).toBe(201);
    const l = await t.lista();
    expect(l.modelos[0]).toMatchObject({ numero: 1, meses: 6, criterios: solo });
    expect(l.modelos[1]).toMatchObject({ para: 'servicio', numero: 0 });
    expect(l.proveedores[0]).toMatchObject({ nota: 0, sugerida: 'suspender' });
  });

  it('en los trabajos cuenta si la avería vuelve', async () => {
    const t = await taller();
    const torno = await t.s.maquina({ codigo: 'TOR-01' });
    for (const d of [5, 8, 12, 15])
      await t.s.db
        .prepare(
          `INSERT INTO ordenes (activo_id, titulo, tipo, estado, proveedor_id, creada, fin)
           VALUES (?, 'Trabajo', 'correctiva', 'cerrada', ?, ?, ?)`,
        )
        .bind(torno, t.prov, `${dia(-d)} 08:00:00`, `${dia(-d)} 10:00:00`)
        .run();
    const [p] = (await t.lista()).proveedores;
    expect(p).toMatchObject({ para: 'servicio', nota: 100, cobertura: 60 });
  });
});
