import { describe, expect, it } from 'vitest';
import { CATALOGO } from '../../../apps/server/src/features/indicadores/domain/catalogo.ts';
import { DEL_PROGRAMA } from '../../../apps/server/src/features/indicadores/domain/cifras.ts';
import { cerrarMeses } from '../../../apps/server/src/features/indicadores/infra/cierres.ts';
import { createTestServer } from '../support/server.ts';

/** Noviembre de 2026: 200 h de uso y dos averías, de 1 h y 3 h de parada, con 2 h de trabajo y 50 € cada una. */
async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const torno = await s.maquina();
  for (const h of [1, 3])
    await s.db
      .prepare(
        `INSERT INTO ordenes (activo_id, tipo, estado, titulo, solicitante_id, creada, fin, horas_trabajo, horas_parada, coste_materiales)
         VALUES (?, 'correctiva', 'cerrada', 'Arreglo', ?, '2026-11-02 08:00:00', '2026-11-10 10:00:00', 2, ?, 50)`,
      )
      .bind(torno, jefe.id, h)
      .run();
  await s.db
    .prepare("INSERT INTO usos (activo_id, usuario_id, fecha, horas) VALUES (?, ?, '2026-11-05', 200)")
    .bind(torno, jefe.id)
    .run();
  const rango = { desde: '2026-11-01', hasta: '2026-11-30' };
  const crear = (b: object = {}, as = jefe) =>
    s.api('POST', '/api/indicadores/propios', {
      as,
      body: {
        ...{ nombre: 'Trabajo por avería', sentido: 'baja', nivel: 'operativo', formula: 'horas_trabajo / averias' },
        ...b,
      },
    });
  const estado = (id: number, accion: 'enviar' | 'devolver' | 'publicar' | 'descartar' | 'retirar', as = jefe) =>
    s.api('POST', '/api/indicadores/propios/{id}/estado', {
      as,
      params: { id },
      body: { accion, motivo: 'Porque sí' },
    });
  const catalogo = async (as = jefe) =>
    (await s.api('GET', '/api/indicadores/catalogo', { as, query: rango })).data.lista;
  const propio = async (as = jefe) => (await catalogo(as)).filter((x) => x.familia === 'Propios');
  return { s, jefe, torno, rango, crear, estado, catalogo, propio };
}

describe('indicadores propios', () => {
  it('partir de los del programa da lo mismo que ellos', async () => {
    const t = await taller();
    const lista = await t.catalogo();
    expect(Object.keys(DEL_PROGRAMA).filter((k) => !CATALOGO.some((d) => d.codigo === k))).toEqual([]);
    for (const [codigo, { formula, porcentaje }] of Object.entries(DEL_PROGRAMA)) {
      const suyo = lista.find((x) => x.codigo === codigo)!;
      const { data } = await t.s.api('POST', '/api/indicadores/propios/probar', {
        as: t.jefe,
        body: { formula, porcentaje: porcentaje ?? false, ...t.rango },
      });
      if (suyo.valor === null) expect(data.valor, codigo).toBeNull();
      else expect(data.valor, codigo).toBeCloseTo(suyo.valor, suyo.decimales);
    }
  });

  it('solo sale cuando se publica, y cada cuenta publicada es otra versión', async () => {
    const t = await taller();
    const { id } = (await t.crear()).data;
    expect(await t.propio()).toEqual([]);
    expect((await t.estado(id, 'publicar')).status).toBe(200);
    // 4 h de trabajo ÷ 2 averías.
    expect(await t.propio()).toMatchObject([{ codigo: `propio${id}`, version: 1, valor: 2, unidad: 'h' }]);
    const cambiar = (formula: string) =>
      t.s.api('PUT', '/api/indicadores/propios/{id}/formula', {
        ...{ as: t.jefe, params: { id }, body: { formula, motivo: 'Con la parada' } },
      });
    expect((await cambiar('horas_trabajo + coste')).status).toBe(400);
    await cambiar('(horas_trabajo + horas_parada) / averias');
    expect(await t.propio()).toMatchObject([{ version: 1, valor: 2 }]);
    await t.estado(id, 'publicar');
    expect(await t.propio()).toMatchObject([{ version: 2, valor: 4 }]);
    expect((await t.estado(id, 'publicar')).status).toBe(409);
  });

  it('se le pone objetivo, entra en el mes cerrado con su versión y retirado sigue en él', async () => {
    const t = await taller();
    const { id } = (await t.crear()).data;
    await t.estado(id, 'publicar');
    const indicador = `propio${id}`;
    const r = await t.s.api('PUT', '/api/indicadores/objetivos', {
      as: t.jefe,
      body: { indicador, meta: 1, desde: '2026-11-01', motivo: 'Bajar' },
    });
    expect(r.status).toBe(200);
    expect(await cerrarMeses(t.s.db, '2026-12-05')).toBe(1);
    expect(await t.propio()).toMatchObject([{ cumple: 'mal', alerta: { meses: 1 } }]);
    await t.estado(id, 'retirar');
    expect(await t.propio()).toEqual([]);
    const { data } = await t.s.api('GET', '/api/indicadores/cierres', { as: t.jefe, query: { mes: '2026-11' } });
    expect(data.lista.find((x) => x.indicador === indicador)).toMatchObject({ valor: 2, version: 1, meta: 1, hoy: 2 });
    expect(data.lista.length).toBe(CATALOGO.length + 1);
  });

  it('si no mejora ni al subir ni al bajar, su objetivo solo puede estar entre dos valores', async () => {
    const t = await taller();
    const { id } = (await t.crear({ sentido: 'sin' })).data;
    await t.estado(id, 'publicar');
    const poner = (b: object) =>
      t.s.api('PUT', '/api/indicadores/objetivos', {
        as: t.jefe,
        body: { indicador: `propio${id}`, meta: 1, desde: '2026-11-01', motivo: 'Lo normal', ...b },
      });
    expect((await poner({})).status).toBe(400);
    expect((await poner({ hasta: 3 })).status).toBe(200);
    expect(await t.propio()).toMatchObject([{ cumple: 'bien' }]);
  });

  it('con quien lo revise, solo publica esa persona y se le avisa', async () => {
    const t = await taller();
    const revisa = await t.s.persona({ rol: 'responsable' });
    const tec = await t.s.persona({ rol: 'tecnico' });
    expect((await t.crear({ revisor_id: tec.id })).status).toBe(400);
    const { id } = (await t.crear({ revisor_id: revisa.id })).data;
    expect((await t.estado(id, 'publicar')).status).toBe(403);
    await t.estado(id, 'enviar');
    const avisos = await t.s.db
      .prepare('SELECT texto FROM notificaciones WHERE usuario_id = ?')
      .bind(revisa.id)
      .all<{ texto: string }>();
    expect(avisos.results[0]?.texto).toContain('espera tu visto bueno');
    expect((await t.estado(id, 'devolver')).status).toBe(403);
    expect((await t.estado(id, 'devolver', revisa)).status).toBe(200);
    expect((await t.estado(id, 'publicar', revisa)).status).toBe(200);
  });

  it('quien no ve los costes no ve los que los usan, aunque la cuenta de ahora ya no', async () => {
    const t = await taller();
    const tec = await t.s.persona({ rol: 'tecnico' });
    const { id } = (await t.crear({ nombre: 'Coste por avería', formula: 'coste / averias' })).data;
    await t.estado(id, 'publicar');
    expect(await t.propio()).toMatchObject([{ valor: 50, unidad: '€' }]);
    await t.s.api('PUT', '/api/indicadores/propios/{id}/formula', {
      ...{ as: t.jefe, params: { id }, body: { formula: 'averias', motivo: 'Otra' } },
    });
    await t.estado(id, 'publicar');
    const ve = await t.s.api('GET', '/api/indicadores/catalogo', { as: tec, query: t.rango });
    if (ve.status === 200) expect(ve.data.lista.filter((x) => x.familia === 'Propios')).toEqual([]);
    expect((await t.crear({}, tec)).status).toBe(403);
  });

  it('descartar lo que nunca se publicó lo borra, y los de otra organización no existen', async () => {
    const t = await taller();
    const { id } = (await t.crear()).data;
    const otro = await t.s.persona({ rol: 'responsable', organizacion_id: await t.s.organizacion() });
    expect((await t.estado(id, 'publicar', otro)).status).toBe(404);
    await t.estado(id, 'descartar');
    expect((await t.estado(id, 'publicar')).status).toBe(404);
  });
});
