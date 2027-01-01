import { describe, expect, it } from 'vitest';
import { perdidas } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { generarPreventivas } from '../../../apps/server/src/features/preventivo/infra/generar.ts';
import { createTestServer } from '../support/server.ts';

const DIA = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const plan = async (titulo: string, dias: number, mas = '', activo = torno) => {
    const id = (await s.db
      .prepare(
        `INSERT INTO planes (activo_id, titulo, frecuencia_tipo, frecuencia_valor, ultima_fecha, emision)
         VALUES (?, ?, 'dias', ?, ?, 'automatica') RETURNING id`,
      )
      .bind(activo, titulo, dias, DIA(-dias))
      .first<number>('id'))!;
    if (mas) await s.db.prepare(`UPDATE planes SET ${mas} WHERE id = ?`).bind(id).run();
    return id;
  };
  const cubre = (id: number, plan_id: number, as = jefe, motivo = 'Hace lo mismo y más') =>
    s.api('POST', '/api/planes/{id}/cubre', { as, params: { id }, body: { plan_id, motivo } });
  const ver = async (id: number) => (await s.api('GET', '/api/planes/{id}', { as: jefe, params: { id } })).data;
  const abiertas = async () =>
    (
      await s.db
        .prepare("SELECT id, plan_id FROM ordenes WHERE estado NOT IN ('cerrada', 'cancelada') ORDER BY id")
        .all<{ id: number; plan_id: number }>()
    ).results;
  const cerrar = async (id: number) => {
    await s.db
      .prepare("UPDATE ordenes SET estado = 'terminada', fin = datetime('now'), asignado_id = ? WHERE id = ?")
      .bind(tec.id, id)
      .run();
    return s.request('POST', `/api/ordenes/${id}/acciones`, { as: jefe, body: { accion: 'cerrar' } });
  };
  return { s, jefe, tec, torno, plan, cubre, ver, abiertas, cerrar };
}

describe('una revisión que ya incluye otra', () => {
  it('la pequeña espera sus días de margen y cuenta como hecha con la grande', async () => {
    const { s, tec, plan, cubre, ver, abiertas, cerrar } = await taller();
    const anual = await plan('Revisión anual', 365);
    const mensual = await plan('Revisión mensual', 30, 'margen_dias = 5');
    expect((await cubre(anual, mensual, tec)).status).toBe(403);
    expect((await cubre(anual, mensual)).data.por_aprobar).toBe(false);
    expect((await cubre(mensual, anual)).status).toBe(409);
    await generarPreventivas(s.db, DIA(0));
    expect((await abiertas()).map((o) => o.plan_id)).toEqual([anual]);
    await generarPreventivas(s.db, DIA(5));
    expect(await abiertas()).toHaveLength(1);
    // Pasado el margen, sale la pequeña aunque la grande siga sin hacer.
    await generarPreventivas(s.db, DIA(6));
    const [grande, pequena] = await abiertas();
    expect(pequena!.plan_id).toBe(mensual);

    expect((await cerrar(grande!.id)).status).toBe(200);
    expect(await abiertas()).toEqual([]);
    const p = await ver(mensual);
    expect(p).toMatchObject({ ultima_fecha: DIA(0), proxima_fecha: DIA(30) });
    expect(p.cumplidos).toMatchObject([{ orden_id: grande!.id, fecha: DIA(0) }]);
    const h = await s.db
      .prepare('SELECT comentario FROM ordenes_historial WHERE orden_id = ? ORDER BY id DESC LIMIT 1')
      .bind(pequena!.id)
      .first<string>('comentario');
    expect(h).toBe(`Ya está hecho con la orden ${grande!.id}`);
  });

  it('una orden pequeña ya empezada no se toca', async () => {
    const { s, plan, cubre, abiertas, cerrar } = await taller();
    const anual = await plan('Anual', 365);
    const mensual = await plan('Mensual', 30);
    await generarPreventivas(s.db, DIA(0));
    await cubre(anual, mensual);
    const [grande, pequena] = await abiertas();
    await s.db.prepare("UPDATE ordenes SET estado = 'en_curso' WHERE id = ?").bind(pequena!.id).run();
    await cerrar(grande!.id);
    expect((await abiertas()).map((o) => o.id)).toEqual([pequena!.id]);
  });

  it('deja de valer si cambia un plan, y repasarlo lo arregla', async () => {
    const { s, jefe, plan, cubre, ver, abiertas } = await taller();
    const anual = await plan('Anual', 365);
    const mensual = await plan('Mensual', 30);
    await cubre(anual, mensual);
    await s.db.prepare('UPDATE planes SET version = version + 1 WHERE id = ?').bind(mensual).run();
    const k = (await ver(anual)).cubre[0]!;
    expect(k.estado).toBe('cambiado');
    const decir = (accion: 'repasar' | 'quitar') =>
      s.api('POST', '/api/planes/{id}/cubre/{cual}', { as: jefe, params: { id: anual, cual: k.id }, body: { accion } });
    await decir('repasar');
    expect((await ver(mensual)).cubierto_por).toMatchObject([{ plan_id: anual, estado: 'vale' }]);
    await decir('quitar');
    await generarPreventivas(s.db, DIA(0));
    expect(await abiertas()).toHaveLength(2);
  });

  it('pide otra persona si los planes se aprueban, y no vale con inspecciones ni con otra máquina', async () => {
    const { s, jefe, plan, cubre, ver } = await taller();
    const anual = await plan('Anual', 365);
    const mensual = await plan('Mensual', 30);
    const legal = await plan('Legal', 365, 'tipo_inspeccion = (SELECT MIN(codigo) FROM tipos_inspeccion)');
    const ajeno = await plan('De otra', 30, '', await s.maquina({ codigo: 'FRE-1' }));
    expect((await cubre(anual, legal)).status).toBe(409);
    expect((await cubre(anual, ajeno)).status).toBe(400);
    expect((await cubre(anual, anual)).status).toBe(400);
    const org = await s.db.prepare('SELECT organizacion_id AS o FROM activos LIMIT 1').first<number>('o');
    await s.db
      .prepare(
        "INSERT OR REPLACE INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (?, 'aprobar_planes', '1')",
      )
      .bind(org)
      .run();
    expect((await cubre(anual, mensual)).data.por_aprobar).toBe(true);
    const k = (await ver(anual)).cubre[0]!;
    const aprobar = (as: typeof jefe) =>
      s.api('POST', '/api/planes/{id}/cubre/{cual}', {
        ...{ as, params: { id: anual, cual: k.id } },
        body: { accion: 'aprobar' },
      });
    expect((await aprobar(jefe)).status).toBe(403);
    expect((await aprobar(await s.persona({ rol: 'responsable' }))).status).toBe(200);
    expect((await ver(anual)).cubre[0]!.estado).toBe('vale');
  });
});

it('en fecha fija, dice qué días valen por la misma vez', () => {
  const p = { frecuencia_tipo: 'meses', frecuencia_valor: 1, fija: 1, dia_mes: 31 } as const;
  const base = { ...p, ultima_fecha: '2026-12-31', ultimas_horas: 0 };
  expect(perdidas(base, '2027-02-10')).toEqual([]);
  expect(perdidas(base, '2027-04-05')).toEqual(['2027-01-31', '2027-02-28']);
  expect(perdidas({ ...base, fija: 0 }, '2027-04-05')).toEqual([]);
});
