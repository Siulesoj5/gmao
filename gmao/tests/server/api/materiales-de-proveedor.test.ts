import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const norte = (
    await s.api('POST', '/api/proveedores', {
      ...{ as: admin, body: { codigo: 'NORTE', nombre: 'Taller Norte', homologado: true } },
    })
  ).data.id;
  const { id } = (
    await s.api('POST', '/api/ordenes', {
      ...{ as: jefe, body: { activo_id: torno, titulo: 'Rectificar', tipo: 'mejora', asignado_id: tec.id } },
    })
  ).data;
  await s.db.prepare("UPDATE ordenes SET ejecucion = 'externa', proveedor_id = ?").bind(norte).run();
  const params = { id };
  const apuntar = async (body: object, as = jefe) =>
    (
      await s.api('POST', '/api/ordenes/{id}/materiales-proveedor', {
        ...{ as, params, body: { concepto: 'Husillo', cantidad: 1, ...body } as never },
      })
    ).status;
  const ver = async () => (await s.api('GET', '/api/ordenes/{id}/servicios', { as: jefe, params })).data.materiales;
  const volver = async (material: number, dia = HOY) =>
    (
      await s.api('POST', '/api/ordenes/{id}/materiales-proveedor/{material}/vuelta', {
        ...{ as: jefe, params: { id, material }, body: { dia, como: 'Reparado' } },
      })
    ).status;
  const entreManos = async () => (await s.api('GET', '/api/externos/pendientes', { as: jefe })).data;
  return { s, jefe, tec, id, params, apuntar, ver, volver, entreManos };
}

describe('lo que trae y se lleva un proveedor', () => {
  it('lo que se lleva tiene que volver, y se avisa si se retrasa', async () => {
    const t = await taller();
    const lleva = { que: 'se_lleva', motivo: 'reparar' };
    expect(await t.apuntar({ ...lleva, antes_de: HOY }, t.tec)).toBe(403);
    expect(await t.apuntar(lleva)).toBe(400);
    expect(await t.apuntar({ ...lleva, motivo: 'incluido', antes_de: HOY })).toBe(400);
    expect(await t.apuntar({ ...lleva, antes_de: sumarDias(HOY, -1) })).toBe(201);
    const [x] = await t.ver();
    expect(await t.entreManos()).toMatchObject([{ clase: 'por_volver', que: 'Husillo', tarde: true }]);
    await revisarAvisos(t.s.db, HOY);
    const avisos = await t.s.db
      .prepare('SELECT texto FROM notificaciones WHERE usuario_id = ?')
      .bind(t.jefe.id)
      .all<{ texto: string }>();
    expect(avisos.results.some((n) => n.texto.includes('tenía que devolver Husillo'))).toBe(true);
    // Vuelve aunque la orden ya esté cerrada, y una sola vez.
    await t.s.db.prepare("UPDATE ordenes SET estado = 'cerrada', fin = datetime('now')").run();
    expect(await t.apuntar({ que: 'pone', motivo: 'incluido' })).toBe(409);
    expect(await t.volver(x!.id, sumarDias(HOY, 9))).toBe(400);
    expect(await t.volver(x!.id)).toBe(200);
    expect(await t.volver(x!.id)).toBe(409);
    expect(await t.entreManos()).toEqual([]);
  });

  it('lo que pone se queda, y no toca ni el almacén ni el coste', async () => {
    const t = await taller();
    expect(await t.apuntar({ que: 'pone', motivo: 'incluido', lote: 'L-7' })).toBe(201);
    const [x] = await t.ver();
    expect(x).toMatchObject({ concepto: 'Husillo', unidad: 'ud', lote: 'L-7', antes_de: null });
    expect(await t.volver(x!.id)).toBe(409);
    const n = (tabla: string) => t.s.db.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).first<number>('n');
    expect(await n('movimientos')).toBe(0);
    expect(await n('cargos')).toBe(0);
  });
});

describe('entre manos', () => {
  it('junta las visitas, los trabajos por aceptar y las ofertas, con lo atrasado primero', async () => {
    const t = await taller();
    await t.s.api('POST', '/api/ordenes/{id}/visitas', {
      ...{ as: t.jefe, params: t.params, body: { dia: sumarDias(HOY, 3), hora: '09:00', horas: 1 } },
    });
    expect(await t.entreManos()).toMatchObject([{ clase: 'visita_sin', fecha: sumarDias(HOY, 3), tarde: false }]);
    await t.s.db.prepare('UPDATE visitas_proveedor SET dia = ?').bind(sumarDias(HOY, -2)).run();
    await t.s.db.prepare("UPDATE ordenes SET estado = 'terminada', fin = datetime('now')").run();
    expect((await t.entreManos()).map((x) => [x.clase, x.tarde])).toEqual([
      ['visita_pasada', true],
      ['por_aceptar', false],
    ]);
    await t.s.api('POST', '/api/ordenes/{id}/recepcion', {
      as: t.jefe,
      params: t.params,
      body: { resultado: 'parte', comprobado: 'Gira', falta: 'Ruido', antes_de: sumarDias(HOY, 4) },
    });
    expect((await t.entreManos()).map((x) => x.clase)).toEqual(['visita_pasada', 'por_arreglar']);
  });
});
