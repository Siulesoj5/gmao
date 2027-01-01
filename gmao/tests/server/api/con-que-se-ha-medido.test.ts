import { describe, expect, it } from 'vitest';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);
const hace = (d: number) => sumarDias(HOY, -d);

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const lab = (await s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'LAB', nombre: 'Laboratorio' } }))
    .data.id;
  const aparato = async (codigo: string, magnitud: string, calibrado = true) => {
    const { id } = (
      await s.api('POST', '/api/instrumentos', {
        as: jefe,
        body: {
          ...{ codigo, nombre: codigo, magnitud, error_maximo: 0.2 },
          ...{ cada_meses: 12, cada_motivo: 'Lo dice el fabricante' },
        },
      })
    ).data;
    if (calibrado) await actuar(id, hace(100), 5.1);
    return id;
  };
  const actuar = (id: number, fecha: string, indicacion: number) =>
    s.api('POST', '/api/instrumentos/{id}/actuaciones', {
      ...{ as: jefe, params: { id } },
      body: {
        ...{ tipo: 'calibracion', fecha, proveedor_id: lab, certificado: 'C-1' },
        resultados: [{ momento: 'antes', referencia: 5, indicacion }],
      } as never,
    });
  const gama = (tarea: object) =>
    s.api('POST', '/api/gamas', {
      as: jefe,
      body: { codigo: 'G-1', nombre: 'Holguras', tareas: [{ texto: 'Holgura del carro', tipo: 'medida', ...tarea }] },
    });
  const orden = async () => {
    const g = (await gama({ unidad: 'mm', maximo: 0.5, exige_aparato: true })).data.id;
    const { id } = (
      await s.api('POST', '/api/ordenes', {
        as: jefe,
        body: { activo_id: torno, tipo: 'preventiva', titulo: 'Revisar', asignado_id: tec.id, gama_id: g } as never,
      })
    ).data;
    await s.db.prepare("UPDATE ordenes SET estado = 'en_curso' WHERE id = ?").bind(id).run();
    return id;
  };
  const ver = async (id: number) => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } })).data;
  const medir = async (id: number, valor: number, instrumento_id: number | null) =>
    s.api('PUT', '/api/ordenes/{id}/tareas/{tarea}', {
      as: tec,
      params: { id, tarea: (await ver(id)).tareas[0]!.id },
      body: { valor, instrumento_id },
    });
  const ficha = async (id: number) => (await s.api('GET', '/api/instrumentos/{id}', { as: jefe, params: { id } })).data;
  return { s, jefe, tec, aparato, actuar, gama, orden, ver, medir, ficha };
}

describe('con qué se ha medido en una orden', () => {
  it('pide el aparato si la gama lo dice, y tiene que medir eso y estar calibrado', async () => {
    const t = await taller();
    expect((await t.gama({ exige_aparato: true })).status).toBe(400);
    const id = await t.orden();
    const galga = await t.aparato('GAL-1', 'HOLG');
    expect((await t.medir(id, 0.3, null)).status).toBe(400);
    expect((await t.medir(id, 0.3, await t.aparato('TER-1', 'TEMP'))).status).toBe(400);
    expect((await t.medir(id, 0.3, await t.aparato('GAL-2', 'HOLG', false))).status).toBe(400);
    expect((await t.medir(id, 0.3, galga)).data).toMatchObject({ resultado: 'ok' });
    expect((await t.ver(id)).tareas[0]).toMatchObject({ instrumento: 'GAL-1', valor: 0.3, en_duda: null });
    // Con medidas hechas ya no se puede cambiar lo que mide el aparato.
    const lista = (await t.s.api('GET', '/api/instrumentos', { as: t.tec, query: { unidad: 'mm' } })).data;
    expect(lista.map((x) => x.codigo).toSorted()).toEqual(['GAL-1', 'GAL-2']);
  });

  it('si el aparato medía mal, la medida de la orden queda en duda hasta que se mira o se repite', async () => {
    const t = await taller();
    const id = await t.orden();
    const galga = await t.aparato('GAL-1', 'HOLG');
    const otra = await t.aparato('GAL-2', 'HOLG');
    await t.medir(id, 0.3, galga);
    expect((await t.actuar(galga, HOY, 5.6)).data).toMatchObject({ resultado: 'no_conforme', dudosas: 1 });
    expect((await t.ver(id)).tareas[0]!.en_duda).toBe(1);
    expect((await t.ficha(galga)).impactos).toMatchObject([
      { que: 'Holgura del carro', activo: 'TOR-01', orden_id: id, valor: 0.3, repetida: null },
    ]);
    expect((await t.medir(id, 0.4, galga)).status).toBe(400);
    expect((await t.medir(id, 0.4, otra)).status).toBe(200);
    expect((await t.ver(id)).tareas[0]!.en_duda).toBe(0);
    const [x] = (await t.ficha(galga)).impactos;
    expect(x).toMatchObject({ valor: null });
    expect(x!.repetida).not.toBeNull();
  });

  it('también lo medido en los controles de calidad', async () => {
    const t = await taller();
    const galga = await t.aparato('GAL-1', 'HOLG');
    const jefe = t.jefe.id;
    const q = (sql: string) => t.s.db.prepare(sql).run();
    await q(`INSERT INTO control_planes (id, organizacion_id, nombre, para) VALUES (1, 1, 'Ejes', 'trabajo')`);
    await q(
      `INSERT INTO control_plan_versiones (id, plan_id, numero, caracteristicas, muestreo) VALUES (1, 1, 1, '[]', '{}')`,
    );
    await q(`INSERT INTO controles (id, organizacion_id, plan_id, version_id, orden_id, cantidad, piezas, semilla)
      SELECT 1, 1, 1, 1, ${await t.orden()}, 1, '[1]', 1`);
    await q(`INSERT INTO control_medidas (id, control_id, pieza, clave, valor, instrumento_id, resultado, usuario_id)
      VALUES (1, 1, 1, 'd', 0.9, ${galga}, 'conforme', ${jefe}), (3, 1, 2, 'd', 0.8, ${galga}, 'conforme', ${jefe})`);
    await q(`INSERT INTO control_medidas (id, control_id, pieza, clave, valor, instrumento_id, resultado, sustituye_a)
      VALUES (2, 1, 1, 'd', 0.7, NULL, 'conforme', 1)`);
    // La que ya se corrigió no cuenta.
    expect((await t.actuar(galga, HOY, 5.6)).data.dudosas).toBe(1);
    expect((await t.ficha(galga)).impactos).toMatchObject([{ que: 'Ejes, pieza 2', control_id: 1, valor: 0.8 }]);
  });
});
