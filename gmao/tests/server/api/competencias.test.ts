import { describe, expect, it } from 'vitest';
import { avisosDeCompetencias } from '../../../apps/server/src/features/competencias/infra/avisos.ts';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const maquina = await s.maquina();
  const k = (await s.api('POST', '/api/competencias', { as: jefe, body: { nombre: 'Alinear', critica: true } })).data
    .id;
  const evaluar = (nivel: number, fecha = dia(0), mas: { revisar?: string } = {}, as = jefe, usuario_id = ana.id) =>
    s.api('POST', '/api/competencias/evaluaciones', {
      as,
      body: { usuario_id, competencia_id: k, nivel, metodo: 'observacion', fecha, ...mas },
    });
  const pedir = (
    body: { perfil_id?: number; clase_id?: number; activo_id?: number; obligatorio?: boolean },
    nivel = 2,
  ) => s.api('POST', '/api/competencias/requisitos', { as: jefe, body: { competencia_id: k, nivel, ...body } });
  const todo = async () => (await s.api('GET', '/api/competencias', { as: jefe })).data;
  const encargar = () =>
    s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: maquina, titulo: 'Alinear motor', tipo: 'mejora', asignado_id: ana.id },
    });
  return { s, jefe, ana, maquina, k, evaluar, pedir, todo, encargar };
}

describe('competencias y formación', () => {
  it('lo obligatorio de un tipo de máquina impide asignar a quien no llega', async () => {
    const t = await taller();
    const { clase_id } = (await t.s.db
      .prepare('SELECT clase_id FROM activos WHERE id = ?')
      .bind(t.maquina)
      .first<{ clase_id: number }>())!;
    expect((await t.pedir({ clase_id, obligatorio: true })).status).toBe(201);
    const no = await t.encargar();
    expect(no.status).toBe(409);
    expect(JSON.stringify(no.data)).toContain('Alinear (sin ayuda)');
    const { data } = await t.s.api('GET', '/api/asignables', { as: t.jefe, query: { activo_id: t.maquina } });
    expect(data.find((p) => p.id === t.ana.id)!.le_falta).toEqual(['Alinear (sin ayuda)']);
    await t.evaluar(1);
    expect((await t.encargar()).status).toBe(409);
    await t.evaluar(2);
    expect((await t.encargar()).status).toBe(201);
  });

  it('lo que solo conviene no impide nada', async () => {
    const t = await taller();
    await t.pedir({ activo_id: t.maquina });
    expect((await t.encargar()).status).toBe(201);
  });

  it('al retirar el nivel queda sin evaluar y salen sus órdenes', async () => {
    const t = await taller();
    await t.evaluar(3, dia(-10));
    await t.evaluar(2);
    await t.pedir({ activo_id: t.maquina, obligatorio: true });
    expect((await t.encargar()).status).toBe(201);
    expect((await t.todo()).ordenes).toEqual([]);
    const id = (await t.todo()).niveles[0]!.id;
    const retirar = () =>
      t.s.api('POST', '/api/competencias/evaluaciones/{id}/retirar', {
        ...{ as: t.jefe, params: { id }, body: { motivo: 'Lleva tiempo sin hacerlo' } },
      });
    expect((await retirar()).status).toBe(200);
    expect((await retirar()).status).toBe(409);
    const d = await t.todo();
    expect(d.niveles).toMatchObject([{ usuario_id: t.ana.id, nivel: null }]);
    expect(d.ordenes).toMatchObject([{ titulo: 'Alinear motor', falta: ['Alinear (sin ayuda)'] }]);
    const historia = await t.s.api('GET', '/api/competencias/personas/{id}', { as: t.jefe, params: { id: t.ana.id } });
    expect(historia.data).toHaveLength(2);
  });

  it('vale la última por fecha, y lo que dice una misma va aparte', async () => {
    const t = await taller();
    await t.evaluar(3);
    await t.evaluar(1, dia(-30));
    await t.s.api('PUT', '/api/competencias/mias/{id}', { as: t.ana, params: { id: t.k }, body: { nivel: 4 } });
    const d = await t.todo();
    expect(d.niveles).toMatchObject([{ nivel: 3 }]);
    expect(d.propias).toMatchObject([{ usuario_id: t.ana.id, nivel: 4 }]);
    expect((await t.evaluar(4, dia(0), {}, t.jefe, t.jefe.id)).status).toBe(400);
    expect((await t.evaluar(5)).status).toBe(400);
    expect((await t.evaluar(2, dia(1))).status).toBe(400);
  });

  it('un perfil pide un nivel a quien hace ese trabajo', async () => {
    const t = await taller();
    const perfil = { nombre: 'Mecánica', clasificacion: '', personas: [t.ana.id] };
    const { data } = await t.s.api('POST', '/api/competencias/perfiles', { as: t.jefe, body: perfil });
    await t.pedir({ perfil_id: data.id }, 1);
    await t.pedir({ perfil_id: data.id }, 3);
    expect((await t.todo()).requisitos).toMatchObject([{ nivel: 3, donde: 'Mecánica', obligatorio: false }]);
    const mias = (await t.s.api('GET', '/api/competencias/mias', { as: t.ana })).data;
    expect(mias.competencias).toMatchObject([{ nombre: 'Alinear', nivel: null, propia: null, pide: 3 }]);
    expect((await t.pedir({ perfil_id: data.id, activo_id: t.maquina })).status).toBe(400);
    const params = { id: data.id };
    await t.s.api('PUT', '/api/competencias/perfiles/{id}', { as: t.jefe, params, body: { ...perfil, personas: [] } });
    expect((await t.todo()).perfiles[0]!.personas).toEqual([]);
    await t.s.api('DELETE', '/api/competencias/perfiles/{id}', { as: t.jefe, params });
    expect((await t.todo()).requisitos).toEqual([]);
  });

  it('una formación avisa a quien va y guarda cómo acabó', async () => {
    const t = await taller();
    const curso = {
      ...{ nombre: 'Alineación láser', modalidad: 'presencial' as const, horas: 8, desde: dia(3) },
      ...{ competencias: [t.k], personas: [{ usuario_id: t.ana.id }] },
    };
    const { status, data } = await t.s.api('POST', '/api/competencias/formaciones', { as: t.jefe, body: curso });
    expect(status).toBe(201);
    const avisos = await t.s.db
      .prepare("SELECT texto FROM notificaciones WHERE usuario_id = ? AND texto LIKE '%láser%'")
      .bind(t.ana.id)
      .all();
    expect(avisos.results).toHaveLength(1);
    await t.s.api('PUT', '/api/competencias/formaciones/{id}', {
      ...{ as: t.jefe, params: { id: data.id } },
      body: { ...curso, personas: [{ usuario_id: t.ana.id, resultado: 'superada' }] },
    });
    expect((await t.s.api('GET', '/api/competencias/mias', { as: t.ana })).data.formaciones).toMatchObject([
      { nombre: 'Alineación láser', resultado: 'superada', hasta: dia(3) },
    ]);
    expect((await t.todo()).niveles).toEqual([]);
  });

  it('avisa de lo que toca revisar y de los cursos que empiezan', async () => {
    const t = await taller();
    await t.evaluar(2, dia(-300), { revisar: dia(10) });
    await t.s.api('POST', '/api/competencias/formaciones', {
      ...{ as: t.jefe },
      body: { nombre: 'Curso', modalidad: 'puesto', desde: dia(5), personas: [{ usuario_id: t.ana.id }] },
    });
    const ns = await avisosDeCompetencias(t.s.db, dia(0));
    expect(ns.map((n) => n.enlace)).toEqual(['/competencias', '/cuenta']);
    await t.evaluar(2);
    expect(await avisosDeCompetencias(t.s.db, dia(0))).toHaveLength(1);
  });

  it('solo lo lleva quien planifica, y no se mezclan organizaciones', async () => {
    const t = await taller();
    expect((await t.s.api('GET', '/api/competencias', { as: t.ana })).status).toBe(403);
    expect((await t.evaluar(2, dia(0), {}, t.ana)).status).toBe(403);
    const org = await t.s.organizacion();
    const ajena = await t.s.persona({ rol: 'responsable', organizacion_id: org });
    const d = (await t.s.api('GET', '/api/competencias', { as: ajena })).data;
    expect(d.competencias).toEqual([]);
    expect((await t.evaluar(2, dia(0), {}, ajena)).status).toBe(400);
    const editar = await t.s.api('PUT', '/api/competencias/{id}', {
      ...{ as: ajena, params: { id: t.k }, body: { nombre: 'Otra' } },
    });
    expect(editar.status).toBe(404);
    expect((await t.evaluar(2, dia(0), {}, t.jefe, ajena.id)).status).toBe(400);
  });
});
