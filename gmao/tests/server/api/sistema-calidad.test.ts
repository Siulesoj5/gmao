import { describe, expect, it } from 'vitest';
import { nivelDe } from '../../../apps/server/src/features/sistema-calidad/domain/riesgo.ts';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);
const B = '/api/sistema-calidad' as const;

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const ver = async (as = jefe) => (await s.api('GET', B, { as })).data;
  const proceso = (nombre: string, b: object = {}, as = jefe) =>
    s.api('POST', `${B}/procesos`, { as, body: { nombre, tipo: 'principal', ...b } });
  const riesgo = (b: object = {}, as = jefe) =>
    s.api('POST', `${B}/riesgos`, {
      as,
      body: { tipo: 'riesgo', titulo: 'Solo uno sabe ajustar la prensa', probabilidad: 3, impacto: 4, ...b },
    });
  const ficha = async (id: number) => (await s.api('GET', `${B}/riesgos/{id}`, { as: jefe, params: { id } })).data;
  const estado = (id: number, accion: 'cerrar' | 'reabrir') =>
    s.api('POST', `${B}/riesgos/{id}/estado`, { as: jefe, params: { id }, body: { accion, motivo: 'Ya no pasa' } });
  const pendientes = async () =>
    (await s.api('GET', '/api/calidad', { as: jefe })).data.pendientes.map((x) => [x.tipo, x.id, x.que]);
  const ajeno = async () => s.persona({ rol: 'responsable', organizacion_id: await s.organizacion() });
  return { s, jefe, tec, ver, proceso, riesgo, ficha, estado, pendientes, ajeno };
}

describe('sistema de calidad', () => {
  it('cambiar lo que abarca no borra lo de antes', async () => {
    const t = await taller();
    const decir = (alcance: string, desde: string, as = t.jefe) =>
      t.s.api('POST', `${B}/alcance`, { as, body: { alcance, desde } });
    await decir('El taller', '2026-01-01');
    await decir('El taller y el almacén', '2026-06-01');
    expect((await decir('Otra cosa', HOY, t.tec)).status).toBe(403);
    expect((await t.ver()).alcances.map((a) => a.alcance)).toEqual(['El taller y el almacén', 'El taller']);
    expect((await t.ver(await t.ajeno())).alcances).toEqual([]);
    expect(
      await t.s.db.prepare("SELECT COUNT(*) AS n FROM auditoria WHERE accion = 'sistema_calidad.alcance'").first('n'),
    ).toBe(2);
  });

  it('los procesos se unen entre ellos, y no con los de otra organización', async () => {
    const t = await taller();
    const almacen = (await t.proceso('Almacén', { tipo: 'apoyo' })).data.id;
    const mant = (
      await t.proceso('Mantenimiento', {
        ...{ responsable_id: t.tec.id, da_a: [{ proceso_id: almacen, que: 'Lo que hace falta' }] },
      })
    ).data.id;
    const p = (await t.ver()).procesos.find((x) => x.id === mant)!;
    expect(p).toMatchObject({ responsable: t.tec.nombre, da_a: [{ proceso_id: almacen, que: 'Lo que hace falta' }] });
    expect((await t.proceso('Almacén')).status).toBe(409);
    const cambiar = (b: object) =>
      t.s.api('PUT', `${B}/procesos/{id}`, {
        ...{ as: t.jefe, params: { id: mant } },
        body: { nombre: 'Mantenimiento', tipo: 'principal', ...b },
      });
    expect((await cambiar({ da_a: [{ proceso_id: mant, que: 'Nada' }] })).status).toBe(400);
    const dos = [
      { proceso_id: almacen, que: 'Uno' },
      { proceso_id: almacen, que: 'Otro' },
    ];
    expect((await cambiar({ da_a: dos })).status).toBe(400);
    const ajeno = await t.ajeno();
    const suyo = (await t.proceso('Ventas', {}, ajeno)).data.id;
    expect((await cambiar({ da_a: [{ proceso_id: suyo, que: 'Pedidos' }] })).status).toBe(400);
    expect((await cambiar({ retirado: true })).status).toBe(200);
    expect((await t.ver()).procesos.find((x) => x.id === mant)).toMatchObject({ retirado: true, da_a: [] });
  });

  it('un requisito que no aplica pide por qué, y los vigentes se repasan', async () => {
    const t = await taller();
    const poner = (b: object) =>
      t.s.api('POST', `${B}/requisitos`, {
        as: t.jefe,
        body: { que: 'Guardar los registros 5 años', origen: 'cliente', fuente: 'Contrato 12', ...b },
      });
    expect((await poner({ aplica: false })).status).toBe(400);
    expect((await poner({ desde: '2026-02-01', hasta: '2026-01-01' })).status).toBe(400);
    const id = (await poner({ revisar: HOY })).data.id;
    // Ni el que ya no vale ni el que no aplica hay que repasarlos.
    await poner({ revisar: HOY, hasta: sumarDias(HOY, -1) });
    await poner({ aplica: false, como: 'No vendemos fuera', revisar: HOY });
    expect(await t.pendientes()).toEqual([['requisito', id, 'Toca comprobar que se sigue cumpliendo']]);
  });

  it('un riesgo alto sale en lo pendiente hasta que se encarga algo', async () => {
    const t = await taller();
    const id = (await t.riesgo()).data.id;
    expect(await t.ficha(id)).toMatchObject({ nivel: 'alto', acciones: 0 });
    expect(await t.pendientes()).toEqual([['riesgo', id, 'Riesgo alto, y no se está haciendo nada']]);
    const accion = (
      await t.s.api('POST', '/api/acciones', {
        as: t.jefe,
        body: { titulo: 'Enseñar a otro', sgc_riesgo_id: id, responsable_id: t.tec.id },
      })
    ).data.id;
    expect(await t.pendientes()).toEqual([['accion', accion, 'Por hacer']]);
    expect((await t.estado(id, 'cerrar')).status).toBe(409);
    await t.s.api('PUT', '/api/acciones/{id}', { as: t.tec, params: { id: accion }, body: { estado: 'hecha' } });
    expect((await t.estado(id, 'cerrar')).status).toBe(200);
    expect((await t.estado(id, 'cerrar')).status).toBe(409);
    expect(
      (await t.s.api('POST', '/api/acciones', { as: t.jefe, body: { titulo: 'Otra', sgc_riesgo_id: id } })).status,
    ).toBe(400);
    await t.estado(id, 'reabrir');
    expect(await t.ficha(id)).toMatchObject({ cerrado: null, cerrado_motivo: '' });
    // Una oportunidad alta no es un problema.
    await t.riesgo({ tipo: 'oportunidad', titulo: 'Vender piezas' });
    expect((await t.pendientes()).filter((x) => x[0] === 'riesgo')).toEqual([]);
  });

  it('valorarlo otra vez deja las de antes como estaban, aunque cambien los límites', async () => {
    const t = await taller();
    const id = (await t.riesgo()).data.id;
    await t.s.db
      .prepare(
        "INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'riesgo_calidad_alto', '20')",
      )
      .run();
    const valorar = (b: object) =>
      t.s.api('POST', `${B}/riesgos/{id}/valorar`, {
        ...{ as: t.jefe, params: { id } },
        body: { probabilidad: 3, impacto: 4, motivo: 'Ya saben dos', ...b },
      });
    expect((await valorar({ impacto: 6 })).status).toBe(400);
    expect((await valorar({})).status).toBe(200);
    expect((await t.ficha(id)).valoraciones.map((v) => v.nivel)).toEqual(['medio', 'alto']);
    expect((await t.s.request('GET', `${B}/riesgos/${id}`, { as: await t.ajeno() })).status).toBe(404);
  });

  it('avisa de lo que hay que repasar y del certificado que caduca, si no se ha renovado', async () => {
    const t = await taller();
    await t.riesgo({ responsable_id: t.tec.id, revisar: sumarDias(HOY, -1) });
    const certificado = (fecha: string, valido_hasta: string) =>
      t.s.api('POST', '/api/autoevaluaciones/reconocimientos', {
        as: t.jefe,
        body: {
          tipo: 'evaluacion',
          titulo: 'ISO 9001',
          entidad: 'Certifica',
          alcance: 'El taller',
          fecha,
          valido_hasta,
        },
      });
    const id = (await certificado('2024-01-10', sumarDias(HOY, 5))).data.id;
    await revisarAvisos(t.s.db, HOY);
    const textos = async () =>
      (await t.s.db.prepare('SELECT usuario_id, texto FROM notificaciones ORDER BY id').all()).results;
    expect(await textos()).toEqual(
      expect.arrayContaining([
        { usuario_id: t.tec.id, texto: expect.stringContaining('El repaso del riesgo «Solo uno sabe') },
        { usuario_id: t.jefe.id, texto: `«ISO 9001» caduca el ${sumarDias(HOY, 5)}` },
      ]),
    );
    expect(await t.pendientes()).toContainEqual(['certificado', id, 'Hay que renovarlo']);
    await certificado('2026-06-10', sumarDias(HOY, 900));
    expect((await t.pendientes()).filter((x) => x[0] === 'certificado')).toEqual([]);
  });

  it('los niveles: 2 × 2 = 4 es bajo, 1 × 5 medio, 3 × 4 = 12 alto', () => {
    const l = { medio: 5, alto: 12 };
    expect([nivelDe(2, 2, l), nivelDe(1, 5, l), nivelDe(2, 5, l), nivelDe(3, 4, l), nivelDe(5, 5, l)]).toEqual([
      ...['bajo', 'medio', 'medio', 'alto', 'alto'],
    ]);
  });
});
