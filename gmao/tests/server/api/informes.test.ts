import { describe, expect, it } from 'vitest';
import { prepararInformes } from '../../../apps/server/src/features/informes/infra/preparar.ts';
import { createTestServer } from '../support/server.ts';

const TODOS = [
  ...['indicadores', 'ordenes', 'paradas', 'preventivo', 'costes', 'almacen', 'proveedores', 'calidad'],
  ...['mejora', 'datos'],
];

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const lee = await s.persona({ rol: 'consulta' });
  const m = await s.maquina();
  const orden = (fin: string, horas: number) =>
    s.db
      .prepare(
        `INSERT INTO ordenes (activo_id, tipo, estado, titulo, modalidad, creada, inicio, fin, horas_parada, coste_externo)
         VALUES (?, 'correctiva', 'cerrada', 'Avería', 'diferido', ?, ?, ?, ?, 100)`,
      )
      .bind(m, fin, fin, fin, horas)
      .run();
  await orden('2026-11-10 10:00:00', 3);
  await orden('2026-11-30 23:00:00', 2);
  await orden('2026-12-01 01:00:00', 50);
  const plantilla = async (mas: Record<string, unknown> = {}) =>
    s.api('POST', '/api/informes/plantillas', {
      as: jefe,
      body: { nombre: 'Mensual', periodo: 'mes' as const, apartados: TODOS, destinatarios: [lee.id], ...mas },
    });
  const preparar = (plantilla_id: number, dia = '2026-11-15') =>
    s.api('POST', '/api/informes', { as: jefe, body: { plantilla_id, dia } });
  const ver = (id: number, as = jefe) => s.api('GET', '/api/informes/{id}', { as, params: { id } });
  const paso = (id: number, p: 'revisar' | 'aprobar' | 'devolver', motivo = '', as = jefe) =>
    s.api('POST', '/api/informes/{id}/estado', { as, params: { id }, body: { paso: p, motivo } });
  return { s, jefe, lee, m, orden, plantilla, preparar, ver, paso };
}

describe('informes', () => {
  it('cuenta lo de esos días y guarda las cifras aunque luego cambien los datos', async () => {
    const t = await taller();
    const p = (await t.plantilla()).data.id;
    const r = await t.preparar(p);
    expect(r.status).toBe(201);
    const { data } = await t.ver(r.data.id);
    expect(data.informe).toMatchObject({ desde: '2026-11-01', hasta: '2026-11-30', estado: 'borrador', revision: 1 });
    expect(data.apartados.map((a) => a.clave)).toEqual(TODOS);
    const de = (clave: string) => data.apartados.find((a) => a.clave === clave)!;
    // Sin horas de uso apuntadas, la disponibilidad no es cero: no se puede calcular.
    expect(de('indicadores').filas.find((f) => f[0] === 'Disponibilidad')![1]).toBeNull();
    expect(de('paradas').filas).toEqual([[expect.any(String), 5, 2]]);
    expect(de('costes').filas).toEqual([['Averías', 0, 0, 200, 200]]);
    expect(de('ordenes').filas[0]!.slice(0, 4)).toEqual(['Averías', 2, 2, 0]);
    for (const a of data.apartados) for (const f of a.filas) expect(f).toHaveLength(a.columnas.length);
    await t.orden('2026-11-20 10:00:00', 9);
    expect((await t.ver(r.data.id)).data.apartados.find((a) => a.clave === 'paradas')!.filas[0]![1]).toBe(5);
    // El mismo periodo no se prepara dos veces, ni uno que no ha acabado.
    expect((await t.preparar(p, '2026-11-02')).status).toBe(409);
    expect((await t.preparar(p, new Date().toISOString().slice(0, 10))).status).toBe(409);
  });

  it('se comenta, se aprueba, se avisa y al rectificar queda el de antes', async () => {
    const t = await taller();
    const p = (await t.plantilla()).data.id;
    const id = (await t.preparar(p)).data.id;
    expect((await t.ver(id, t.lee)).status).toBe(404);
    const comentar = (apartado: string) =>
      t.s.api('POST', '/api/informes/{id}/comentarios', {
        as: t.jefe,
        params: { id },
        body: { apartado, texto: 'Fue por el calor' },
      });
    expect((await comentar('costes')).status).toBe(201);
    expect((await comentar('otro')).status).toBe(400);
    const concluir = () =>
      t.s.api('PUT', '/api/informes/{id}', { as: t.jefe, params: { id }, body: { conclusiones: 'Va bien' } });
    expect((await concluir()).status).toBe(200);
    expect((await t.paso(id, 'aprobar')).status).toBe(409);
    expect((await t.paso(id, 'revisar')).status).toBe(200);
    expect((await concluir()).status).toBe(409);
    expect((await t.paso(id, 'devolver')).status).toBe(400);
    expect((await t.paso(id, 'aprobar')).status).toBe(200);
    expect((await comentar('costes')).status).toBe(409);
    const aviso = await t.s.db
      .prepare('SELECT enlace FROM notificaciones WHERE usuario_id = ?')
      .bind(t.lee.id)
      .first<{ enlace: string }>();
    expect(aviso?.enlace).toBe(`/informes/${id}`);

    await t.orden('2026-11-20 10:00:00', 9);
    const rectificar = () =>
      t.s.api('POST', '/api/informes/{id}/rectificar', { as: t.jefe, params: { id }, body: { motivo: 'Faltaba una' } });
    const nuevo = (await rectificar()).data.id;
    expect((await rectificar()).status).toBe(409);
    const dos = (await t.ver(nuevo)).data;
    expect(dos.informe).toMatchObject({
      revision: 2,
      motivo: 'Faltaba una',
      conclusiones: 'Va bien',
      estado: 'borrador',
    });
    expect(dos.apartados.find((a) => a.clave === 'paradas')!.filas[0]![1]).toBe(14);
    // Hasta que se aprueba el nuevo, vale el de antes.
    expect((await t.ver(id, t.lee)).data.informe.estado).toBe('aprobado');
    await t.paso(nuevo, 'revisar');
    await t.paso(nuevo, 'aprobar');
    expect((await t.ver(id)).data.informe.estado).toBe('sustituido');
  });

  it('cada apartado lo ve quien puede ver eso, y nada sale de su organización', async () => {
    const t = await taller();
    const p = (await t.plantilla()).data.id;
    const id = (await t.preparar(p)).data.id;
    await t.paso(id, 'revisar');
    await t.paso(id, 'aprobar');
    const tecnico = await t.s.persona({ rol: 'tecnico' });
    const r = await t.ver(id, tecnico);
    if (r.status === 200) expect(r.data.apartados.map((a) => a.clave)).not.toContain('costes');
    const visto = (await t.ver(id, t.lee)).data;
    expect(visto.ocultos + visto.apartados.length).toBe(TODOS.length);
    const fuera = await t.s.persona({ rol: 'responsable', organizacion_id: await t.s.organizacion() });
    expect((await t.ver(id, fuera)).status).toBe(404);
    expect((await t.s.api('GET', '/api/informes', { as: fuera })).data.informes).toEqual([]);
    expect((await t.plantilla({ nombre: 'Otra', destinatarios: [fuera.id] })).status).toBe(400);
    expect((await t.plantilla({ nombre: 'mensual' })).status).toBe(409);
    expect((await t.plantilla({ nombre: 'Vacía', apartados: [] })).status).toBe(400);
  });

  it('se preparan solos una vez por periodo, y no los de antes de pedirlo', async () => {
    const t = await taller();
    const p = (await t.plantilla({ sola: true })).data.id;
    await t.s.db.prepare("UPDATE informe_plantillas SET sola_desde = '2026-12-10' WHERE id = ?").bind(p).run();
    expect(await prepararInformes(t.s.db, '2026-12-31')).toBe(0);
    expect(await prepararInformes(t.s.db, '2027-01-01')).toBe(1);
    expect(await prepararInformes(t.s.db, '2027-01-02')).toBe(0);
    const { data } = await t.s.api('GET', '/api/informes', { as: t.jefe });
    expect(data.informes).toMatchObject([{ desde: '2026-12-01', hasta: '2026-12-31', estado: 'borrador' }]);
  });
});
