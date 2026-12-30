import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const nc = async (titulo: string, extra: Record<string, string | number | null> = {}) => {
    const f = {
      organizacion_id: 1,
      titulo,
      origen: 'trabajo',
      detectada: dia(-5),
      descripcion: 'x',
      requisito: 'x',
      ...extra,
    };
    const r = await s.db
      .prepare(
        `INSERT INTO no_conformidades (${Object.keys(f).join(', ')}) VALUES (${Object.keys(f)
          .map(() => '?')
          .join(', ')})`,
      )
      .bind(...Object.values(f))
      .run();
    return r.meta.last_row_id;
  };
  const accion = async (titulo: string, extra: object = {}) =>
    (await s.api('POST', '/api/acciones', { as: jefe, body: { titulo, responsable_id: tec.id, ...extra } })).data.id;
  const panel = async (as = jefe, meses = 12) => (await s.api('GET', '/api/calidad', { as, query: { meses } })).data;
  const avisos = async (id: number) =>
    (
      await s.db
        .prepare('SELECT texto, enlace FROM notificaciones WHERE usuario_id = ? ORDER BY id')
        .bind(id)
        .all<{ texto: string; enlace: string }>()
    ).results;
  return { s, jefe, tec, torno, nc, accion, panel, avisos };
}

describe('panel de calidad', () => {
  it('junta lo pendiente de todas partes, con lo que corre prisa delante', async () => {
    const t = await taller();
    const suave = await t.nc('Rebaba', { gravedad: 'menor', fecha_objetivo: dia(9), activo_id: t.torno });
    await t.nc('Se cayó', { gravedad: 'critica' });
    await t.nc('Cerrada', { estado: 'cerrada', origen: 'recepcion', cerrada: dia(-1) });
    await t.nc('Vieja', { estado: 'cerrada', detectada: dia(-200) });
    await t.nc('Repetida', { estado: 'duplicada' });
    const tarde = await t.accion('Engrasar', { fecha_limite: dia(-2), no_conformidad_id: suave, criterio: 'x' });
    await t.s.api('POST', '/api/proyectos', {
      as: t.jefe,
      body: { titulo: 'Menos paradas', problema: 'x', medida: 'h' },
    });
    const auditoria = (fecha: string) =>
      t.s.db
        .prepare(
          `INSERT INTO calidad_auditorias (organizacion_id, titulo, tipo, alcance, criterios, fecha)
           VALUES (1, 'Almacén', 'interna', 'x', 'x', ?)`,
        )
        .bind(fecha)
        .run();
    await auditoria(dia(20));
    await auditoria(dia(60));
    const d = await t.panel();
    expect(d.pendientes.map((x) => [x.tipo, x.titulo, x.prisa])).toEqual([
      ['accion', 'Engrasar', true],
      ['no_conformidad', 'Se cayó', true],
      ['no_conformidad', 'Rebaba', false],
      ['auditoria', 'Almacén', false],
      ['proyecto', 'Menos paradas', false],
    ]);
    expect(d.pendientes[0]).toMatchObject({ id: tarde, de: { tipo: 'no_conformidad', id: suave } });
    // Cuatro en doce meses: tres de trabajo (75 %) y una de recepción.
    expect(d.no_conformidades).toBe(4);
    expect(d.pareto.origen).toEqual([
      { clave: 'trabajo', valor: 3, porcentaje: 75, acumulado: 75 },
      { clave: 'recepcion', valor: 1, porcentaje: 25, acumulado: 100 },
    ]);
    expect((await t.panel(t.jefe, 3)).no_conformidades).toBe(3);
    expect((await t.s.api('GET', '/api/calidad', { as: t.jefe, query: { meses: 5 } })).status).toBe(400);
  });

  it('quien solo ve algunas máquinas no ve lo de las demás', async () => {
    const t = await taller();
    const otra = await t.s.maquina({ codigo: 'FRE-01' });
    await t.nc('De la fresa', { activo_id: otra });
    await t.nc('Del torno', { activo_id: t.torno });
    await t.s.db
      .prepare('INSERT INTO usuario_activos (usuario_id, activo_id) VALUES (?, ?)')
      .bind(t.jefe.id, t.torno)
      .run();
    const d = await t.panel();
    expect(d.pendientes.map((x) => x.titulo)).toEqual(['Del torno']);
    expect(d.no_conformidades).toBe(1);
  });

  it('los aparatos sin calibrar salen; los que no ve quien mira, no', async () => {
    const t = await taller();
    const m = await t.s.db.prepare('SELECT codigo FROM magnitudes LIMIT 1').first<{ codigo: string }>();
    await t.s.db
      .prepare(
        `INSERT INTO instrumentos (organizacion_id, codigo, nombre, magnitud, error_maximo, cada_meses, cada_motivo)
         VALUES (1, 'CAL-1', 'Calibre', ?, 0.1, 12, 'x')`,
      )
      .bind(m!.codigo)
      .run();
    expect((await t.panel()).pendientes).toMatchObject([
      { tipo: 'aparato', titulo: 'CAL-1 · Calibre', que: 'Todavía no se ha calibrado', prisa: false },
    ]);
  });

  it('lo que se retrasa llega a quien planifica cuando dice la organización, una sola vez', async () => {
    const t = await taller();
    await t.accion('Tarde', { fecha_limite: dia(-7) });
    await t.accion('Poco tarde', { fecha_limite: dia(-6) });
    for (let i = 0; i < 2; i++) await revisarAvisos(t.s.db, dia(0));
    const suyos = await t.avisos(t.jefe.id);
    expect(suyos.map((a) => a.texto)).toEqual(['La acción «Tarde» lleva 7 días o más de retraso']);
    // Quien la lleva ya lo sabía.
    expect((await t.avisos(t.tec.id)).filter((a) => a.texto.includes('o más de retraso'))).toEqual([]);
  });

  it('con 0 días no se avisa a nadie más', async () => {
    const t = await taller();
    await t.s.db
      .prepare(
        "INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'dias_escalar_calidad', '0')",
      )
      .run();
    await t.accion('Tarde', { fecha_limite: dia(-70) });
    await revisarAvisos(t.s.db, dia(0));
    expect(await t.avisos(t.jefe.id)).toEqual([]);
  });

  it('avisa de los proyectos y de las condiciones de un proveedor que se pasan de fecha', async () => {
    const t = await taller();
    const { id } = (
      await t.s.api('POST', '/api/proyectos', {
        as: t.jefe,
        body: { titulo: 'P', problema: 'x', medida: 'h', fecha_limite: dia(-1), responsable_id: t.tec.id },
      })
    ).data;
    const prov = (
      await t.s.api('POST', '/api/proveedores', {
        as: await t.s.persona({ rol: 'administrador' }),
        body: { codigo: 'ACE', nombre: 'Aceros' },
      })
    ).data.id;
    await t.s.db
      .prepare(
        `INSERT INTO valoraciones (organizacion_id, proveedor_id, para, desde, hasta, calculo, nota, recomendacion, condiciones, plazo, estado)
         VALUES (1, ?, 'material', '2026-01-01', '2026-06-01', '{}', 50, 'condicionar', 'Avisar', ?, 'aprobada')`,
      )
      .bind(prov, dia(-1))
      .run();
    await revisarAvisos(t.s.db, dia(0));
    expect((await t.avisos(t.tec.id)).map((a) => a.enlace)).toContain(`/proyectos/${id}`);
    expect((await t.avisos(t.jefe.id)).map((a) => a.enlace)).toEqual([`/proveedores/${prov}`]);
    expect((await t.panel()).pendientes.map((x) => x.tipo).sort()).toEqual(['proveedor', 'proyecto']);
  });

  it('una no conformidad crítica se avisa al momento a quien planifica', async () => {
    const t = await taller();
    const otro = await t.s.persona({ rol: 'responsable' });
    const id = await t.nc('Se cayó');
    const tratar = () =>
      t.s.api('PUT', '/api/no-conformidades/{id}', {
        ...{ as: t.jefe, params: { id } },
        body: { titulo: 'Se cayó', descripcion: 'x', requisito: 'x', gravedad: 'critica' } as never,
      });
    expect((await tratar()).status).toBe(200);
    await tratar();
    expect(await t.avisos(otro.id)).toEqual([
      { texto: 'No conformidad crítica: «Se cayó»', enlace: `/no-conformidades/${id}` },
    ]);
    expect(await t.avisos(t.jefe.id)).toEqual([]);
  });
});
