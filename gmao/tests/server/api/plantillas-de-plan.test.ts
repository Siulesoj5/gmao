import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const ficha = { criticidad: 'B', estado: 'servicio' } as const;

async function escenario() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'administrador' });
  const clase_id = (await s.db.prepare("SELECT id FROM tax_clases WHERE codigo = 'CMZ'").first<{ id: number }>())!.id;
  const engrase = { titulo: 'Engrasar', frecuencia_tipo: 'meses' as const, frecuencia_valor: 3, margen_dias: 5 };
  const cabeza = { fabricante: 'Haas', nombre: 'VF-2', clase_id };
  const modelo = (await s.api('POST', '/api/modelos', { as: jefe, body: { ...cabeza, planes: [engrase] } })).data.id;
  const params = { id: modelo };
  const maquina = async (codigo: string) =>
    (
      await s.api('POST', '/api/activos', {
        as: jefe,
        body: { ...ficha, codigo, nombre: codigo, modelo_id: modelo },
      })
    ).data.id;
  const [a, b] = [await maquina('CM-1'), await maquina('CM-2')];
  const plantillas = async () => (await s.api('GET', '/api/modelos/{id}', { as: jefe, params })).data.planes!;
  type Entrada = { id?: number; titulo: string; frecuencia_tipo: 'meses' | 'dias'; frecuencia_valor: number };
  const cambiar = (planes: Entrada[]) =>
    s.api('PUT', '/api/modelos/{id}', { as: jefe, params, body: { ...cabeza, planes } });
  const estado = async (as = jefe) => (await s.api('GET', '/api/modelos/{id}/maquinas', { as, params })).data;
  const pasar = (aplicar: { activo_id: number; plantilla_id: number }[], as = jefe) =>
    s.api('POST', '/api/modelos/{id}/maquinas', { as, params, body: { aplicar } });
  const planes = async (activo: number) =>
    (await s.api('GET', '/api/planes', { as: jefe })).data.filter((p) => p.activo_id === activo);
  return { s, jefe, modelo, params, engrase, a, b, plantillas, cambiar, estado, pasar, planes, maquina };
}

describe('plantillas de plan', () => {
  it('cada plan recuerda su plantilla, y el número solo sube si cambia algo', async () => {
    const t = await escenario();
    const [p] = await t.plantillas();
    expect(p).toMatchObject({ revision: 1, margen_dias: 5 });
    expect((await t.planes(t.a))[0]).toMatchObject({ plantilla_id: p!.id, margen_dias: 5, modelo: 'Haas VF-2' });
    await t.cambiar([t.engrase]);
    expect((await t.plantillas())[0]).toMatchObject({ id: p!.id, revision: 1 });
    // Se le puede cambiar hasta el nombre, y lo que no se dice se queda.
    await t.cambiar([{ id: p!.id, titulo: 'Engrasar guías', frecuencia_tipo: 'meses', frecuencia_valor: 2 }]);
    expect((await t.plantillas())[0]).toMatchObject({ id: p!.id, revision: 2, margen_dias: 5 });
  });

  it('dice qué máquinas llevan lo de antes, cuáles son distintas a propósito, y cambia solo las que se marcan', async () => {
    const t = await escenario();
    const { s, jefe, a, b } = t;
    const [p] = await t.plantillas();
    const deB = (await t.planes(b))[0]!;
    await s.api('PUT', '/api/planes/{id}', {
      as: jefe,
      params: { id: deB.id },
      body: { titulo: deB.titulo, frecuencia_tipo: 'meses', frecuencia_valor: 1, ultima_fecha: '2026-11-02' },
    });
    expect((await t.estado()).map((m) => m.planes[0]!.estado)).toEqual(['igual', 'propia']);
    await t.cambiar([
      { ...t.engrase, id: p!.id, frecuencia_valor: 2 },
      { titulo: 'Medir juegos', frecuencia_tipo: 'dias', frecuencia_valor: 30 },
    ]);
    const antes = await t.estado();
    expect(antes.map((m) => m.planes.map((x) => x.estado))).toEqual([
      ['cambiada', 'falta'],
      ['cambiada', 'falta'],
    ]);
    expect(antes[0]!.planes[0]!.cambios).toBe('Cada cuánto: de 3 meses a 2 meses');

    const nueva = antes[0]!.planes[1]!.plantilla_id;
    const r = await t.pasar([
      { activo_id: b, plantilla_id: p!.id },
      { activo_id: a, plantilla_id: nueva },
    ]);
    expect(r.data).toEqual({ creados: 1, cambiados: 1, por_aprobar: false });
    expect((await t.estado()).map((m) => m.planes.map((x) => x.estado))).toEqual([
      ['cambiada', 'igual'],
      ['igual', 'falta'],
    ]);
    // Cuándo se hizo no se toca, y queda apuntado qué cambió.
    const plan = (await s.api('GET', '/api/planes/{id}', { as: jefe, params: { id: deB.id } })).data;
    expect(plan).toMatchObject({ frecuencia_valor: 2, ultima_fecha: '2026-11-02' });
    expect(plan.cambios[0]).toMatchObject({
      que: 'cambiado',
      detalle: 'De la plantilla de su modelo. Cada cuánto: de 1 meses a 2 meses',
    });
    const [, medir] = await t.planes(a);
    const creado = (await s.api('GET', '/api/planes/{id}', { as: jefe, params: { id: medir!.id } })).data;
    expect(creado.cambios).toMatchObject([{ que: 'creado' }]);
    // Repetirlo no hace nada.
    expect((await t.pasar([{ activo_id: a, plantilla_id: nueva }])).data).toEqual({
      creados: 0,
      cambiados: 0,
      por_aprobar: false,
    });
  });

  it('un plan suelto con el mismo nombre se une, y no se duplica', async () => {
    const t = await escenario();
    const [p] = await t.plantillas();
    await t.s.db.prepare('UPDATE planes SET plantilla_id = NULL, plantilla_revision = NULL, margen_dias = 0').run();
    expect((await t.estado())[0]!.planes[0]).toMatchObject({ estado: 'propia' });
    await t.pasar([{ activo_id: t.a, plantilla_id: p!.id }]);
    expect(await t.planes(t.a)).toMatchObject([{ plantilla_id: p!.id, margen_dias: 5 }]);
  });

  it('se quita una plantilla sin quitar los planes, y un plan bueno se guarda en el modelo', async () => {
    const t = await escenario();
    const { s, jefe } = t;
    await t.cambiar([]);
    const [plan] = await t.planes(t.a);
    expect(plan).toMatchObject({ plantilla_id: null });
    const guardar = (as = jefe) => s.api('POST', '/api/planes/{id}/plantilla', { as, params: { id: plan!.id } });
    expect((await guardar(await s.persona({ rol: 'tecnico' }))).status).toBe(403);
    expect((await guardar()).status).toBe(201);
    expect((await guardar()).status).toBe(409);
    expect(await t.plantillas()).toMatchObject([{ titulo: 'Engrasar', frecuencia_valor: 3, revision: 1 }]);
    const c = await t.maquina('CM-3');
    expect(await t.planes(c)).toHaveLength(1);
  });

  it('solo quien gestiona el preventivo, y solo en las máquinas de ese modelo', async () => {
    const t = await escenario();
    const [p] = await t.plantillas();
    const tec = await t.s.persona({ rol: 'tecnico' });
    expect((await t.pasar([{ activo_id: t.a, plantilla_id: p!.id }], tec)).status).toBe(403);
    const otra = await t.s.maquina({ codigo: 'TOR-1' });
    expect((await t.pasar([{ activo_id: otra, plantilla_id: p!.id }])).status).toBe(409);
    expect((await t.pasar([])).status).toBe(400);
  });
});
