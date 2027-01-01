import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);
const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const punto = async (nombre: string, medido: string | null) => {
    const { id } = (await s.db
      .prepare(
        `INSERT INTO puntos_medida (activo_id, nombre, magnitud, valor_alarma, frecuencia_dias, creado)
         VALUES (?, ?, (SELECT codigo FROM magnitudes LIMIT 1), 100, 7, ?) RETURNING id`,
      )
      .bind(torno, nombre, hace(40))
      .first<{ id: number }>())!;
    if (medido)
      await s.db.prepare('INSERT INTO lecturas (punto_id, fecha, valor) VALUES (?, ?, 5)').bind(id, medido).run();
    return id;
  };
  const avisos = async () => {
    await revisarAvisos(s.db, HOY);
    const { results } = await s.db
      .prepare("SELECT texto, enlace FROM notificaciones WHERE usuario_id = ? AND clave LIKE 'sin_medir:%' ORDER BY id")
      .bind(jefe.id)
      .all<{ texto: string; enlace: string }>();
    return results;
  };
  return { s, jefe, torno, punto, avisos };
}
const es = (dia: string) => dia.split('-').reverse().join('/');

describe('un punto de medida que nadie mide', () => {
  it('avisa una vez por máquina, y otra si se queda sin medir un punto más', async () => {
    const { s, jefe, punto, avisos } = await taller();
    const aceite = await punto('Aceite', hace(20));
    await punto('Vibración', hace(10));
    expect(await avisos()).toEqual([
      { texto: `TOR-01: nadie mide «Aceite» desde el ${es(hace(20))}`, enlace: `/preventivo/puntos/${aceite}` },
    ]);
    expect(await avisos()).toHaveLength(1);
    // Uno que nunca se ha medido cuenta desde que se creó.
    await punto('Temperatura', null);
    expect((await avisos())[1]).toEqual({
      texto: `TOR-01: nadie mide «Temperatura» desde el ${es(hace(40))} y 1 punto más`,
      enlace: '/preventivo?vista=condicion',
    });
    const lista = (await s.api('GET', '/api/puntos', { as: jefe })).data;
    expect(lista.map((p) => [p.nombre, p.sin_medir_desde])).toEqual([
      ['Aceite', hace(20)],
      ['Temperatura', hace(40)],
      ['Vibración', null],
    ]);
  });

  it('no avisa de un punto retirado ni de una máquina que no está en servicio', async () => {
    const { s, torno, punto, avisos } = await taller();
    const retirado = await punto('Retirado', hace(30));
    await s.db.prepare('UPDATE puntos_medida SET activo = 0 WHERE id = ?').bind(retirado).run();
    expect(await avisos()).toEqual([]);
    await punto('Ruido', hace(30));
    await s.db.prepare("UPDATE activos SET estado = 'parada' WHERE id = ?").bind(torno).run();
    expect(await avisos()).toEqual([]);
  });

  it('se guardan los límites por los dos lados y cuántas medidas confirman la alarma', async () => {
    const { s, jefe, torno } = await taller();
    const base = { activo_id: torno, nombre: 'Presión', magnitud: 'PRES', valor_alerta: 7, valor_alarma: 8 };
    const crear = (mas: object) => s.api('POST', '/api/puntos', { as: jefe, body: { ...base, ...mas } });
    expect((await crear({ alerta_contraria: 5 })).status).toBe(400);
    expect((await crear({ alerta_contraria: 7.5, alarma_contraria: 4 })).status).toBe(400);
    expect((await crear({ alarma_contraria: 9 })).status).toBe(400);
    const r = await crear({ alerta_contraria: 5, alarma_contraria: 4, muestras: 2 });
    expect(r.status).toBe(201);
    const params = { id: r.data.id };
    const medir = (valor: number, fecha: string) =>
      s.api('POST', '/api/puntos/{id}/lecturas', { as: jefe, params, body: { valor, fecha } });
    expect((await medir(3, hace(2))).data).toEqual({ nivel: 'alarma', orden_id: null });
    expect((await medir(3.5, hace(1))).data).toMatchObject({ nivel: 'alarma', orden_id: expect.any(Number) });
    // Quitar el otro lado es cambiar los límites: pide por qué y guarda los de antes.
    const cambio = { ...base, muestras: 2 };
    expect((await s.api('PUT', '/api/puntos/{id}', { as: jefe, params, body: cambio })).status).toBe(400);
    await s.api('PUT', '/api/puntos/{id}', { as: jefe, params, body: { ...cambio, motivo: 'Solo importa arriba' } });
    expect((await s.api('GET', '/api/puntos/{id}', { as: jefe, params })).data).toMatchObject({
      ...{ alarma_contraria: null, limites_antes: [{ alerta_contraria: 5, alarma_contraria: 4 }] },
    });
  });
});
