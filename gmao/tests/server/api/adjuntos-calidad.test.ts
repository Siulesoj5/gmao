import { describe, expect, it } from 'vitest';
import { bytesAdjuntos } from '../../../apps/server/src/features/derechos/infra/repo.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);
const pdf = btoa('%PDF-1.4 abc');
type Entidad = 'control' | 'no_conformidad' | 'auditoria' | 'calibracion';

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const oper = await s.persona({ rol: 'operador' });
  const lector = await s.persona({ rol: 'consulta' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const subir = (entidad: Entidad, entidad_id: number, as = jefe, datos = pdf) =>
    s.api('POST', '/api/adjuntos', {
      as,
      body: { entidad, entidad_id, nombre: 'a.pdf', tipo: 'application/pdf', datos },
    });
  const lista = (entidad: Entidad, id: number, as = jefe) =>
    s.api('GET', '/api/adjuntos', { as, query: { entidad, id } });
  const quitar = (id: number, as = jefe) => s.api('DELETE', '/api/adjuntos/{id}', { as, params: { id } });
  const no = async () =>
    (
      await s.api('POST', '/api/no-conformidades', {
        as: jefe,
        body: {
          ...{ titulo: 'Eje rayado', origen: 'trabajo', detectada: HOY },
          ...{ descripcion: 'Rayado', requisito: 'Plano 12', activo_id: torno },
        },
      })
    ).data.id;
  return { s, admin, jefe, tec, oper, lector, torno, subir, lista, quitar, no };
}

describe('archivos de calidad', () => {
  it('la foto de una no conformidad la ve quien ve la ficha, y al cerrarla ya no se toca', async () => {
    const t = await taller();
    const id = await t.no();
    const sub = await t.subir('no_conformidad', id, t.tec);
    expect(sub.status).toBe(201);
    expect((await t.lista('no_conformidad', id)).data).toHaveLength(1);
    expect((await t.subir('no_conformidad', id, t.lector, btoa('%PDF-1.4 otro'))).status).toBe(403);
    expect((await t.lista('no_conformidad', id, t.oper)).status).toBe(403);
    expect((await t.subir('no_conformidad', 999)).status).toBe(404);
    // En otra organización no existe.
    const ajeno = await t.s.persona({ rol: 'responsable', organizacion_id: await t.s.organizacion() });
    expect((await t.lista('no_conformidad', id, ajeno)).status).toBe(404);
    await t.s.db.prepare("UPDATE no_conformidades SET estado = 'cerrada' WHERE id = ?").bind(id).run();
    expect((await t.quitar(sub.data.id)).status).toBe(409);
    expect((await t.quitar(sub.data.id, t.tec)).status).toBe(409);
    expect((await t.subir('no_conformidad', id, t.jefe, btoa('%PDF-1.4 otro'))).status).toBe(409);
    expect((await t.lista('no_conformidad', id)).data).toHaveLength(1);
  });

  it('en una auditoría guarda lo que encuentra quien audita, y nadie más sin planificar', async () => {
    const t = await taller();
    const id = (
      await t.s.api('POST', '/api/auditorias-calidad', {
        as: t.jefe,
        body: {
          ...{ titulo: 'Almacén', tipo: 'interna', alcance: 'El almacén', criterios: 'ISO 9001, 8.4', fecha: HOY },
          ...{ auditor_id: t.tec.id, responsable_id: t.jefe.id },
        },
      })
    ).data.id;
    const ajeno = await t.s.persona({ rol: 'tecnico' });
    expect((await t.subir('auditoria', id, ajeno)).status).toBe(403);
    const sub = await t.subir('auditoria', id, t.tec);
    expect(sub.status).toBe(201);
    expect((await t.quitar(sub.data.id, ajeno)).status).toBe(403);
    expect((await t.quitar(sub.data.id, t.tec)).status).toBe(200);
  });

  it('el certificado va con su calibración, y si se anula queda como estaba', async () => {
    const t = await taller();
    const instrumento = (
      await t.s.api('POST', '/api/instrumentos', {
        as: t.jefe,
        body: {
          ...{ codigo: 'VIB-01', nombre: 'Vibrómetro', magnitud: 'VIBV', error_maximo: 0.2, cada_meses: 12 },
          cada_motivo: 'Lo dice el fabricante',
        } as never,
      })
    ).data.id;
    const id = (await t.s.db
      .prepare(
        `INSERT INTO instrumento_actuaciones (instrumento_id, tipo, fecha, error_maximo, regla, usuario_id)
         VALUES (?, 'calibracion', ?, 0.2, 'simple', ?) RETURNING id`,
      )
      .bind(instrumento, HOY, t.jefe.id)
      .first<number>('id'))!;
    const sub = await t.subir('calibracion', id);
    expect(sub.status).toBe(201);
    expect((await t.subir('calibracion', id, t.tec, btoa('%PDF-1.4 otro'))).status).toBe(403);
    expect((await t.lista('calibracion', id, t.tec)).data).toHaveLength(1);
    await t.s.db.prepare("UPDATE instrumento_actuaciones SET anulada = datetime('now') WHERE id = ?").bind(id).run();
    expect((await t.quitar(sub.data.id)).status).toBe(409);
  });

  it('en un control, quien mide añade fotos hasta que se decide', async () => {
    const t = await taller();
    const plan_id = (
      await t.s.api('POST', '/api/controles/planes', {
        as: t.jefe,
        body: {
          ...{ nombre: 'Eje', para: 'trabajo', activo_id: t.torno, obligatorio: false },
          caracteristicas: [{ nombre: 'Sin golpes', tipo: 'si_no' }],
        } as never,
      })
    ).data.id;
    await t.s.api('POST', '/api/controles/planes/{id}/estado', {
      ...{ as: t.jefe, params: { id: plan_id } },
      body: { accion: 'aprobar' },
    });
    const orden_id = (
      await t.s.api('POST', '/api/ordenes', {
        as: t.jefe,
        body: { activo_id: t.torno, titulo: 'Rectificar', tipo: 'mejora', asignado_id: t.tec.id } as never,
      })
    ).data.id;
    await t.s.api('POST', '/api/ordenes/{id}/acciones', {
      ...{ as: t.tec, params: { id: orden_id } },
      body: { accion: 'iniciar' },
    });
    const id = (await t.s.api('POST', '/api/controles', { as: t.tec, body: { plan_id, orden_id } })).data.id;
    const sub = await t.subir('control', id, t.tec);
    expect(sub.status).toBe(201);
    expect((await t.subir('control', id, t.lector, btoa('%PDF-1.4 otro'))).status).toBe(403);
    await t.s.db.prepare("UPDATE controles SET estado = 'decidido' WHERE id = ?").bind(id).run();
    expect((await t.quitar(sub.data.id, t.tec)).status).toBe(409);
    // También cuenta para el espacio que ocupa la organización.
    expect(await bytesAdjuntos(t.s.db, [1])).toBe(12);
    const tabla = await t.s.api('GET', '/api/datos/{tabla}', { as: t.jefe, params: { tabla: 'adjuntos_calidad' } });
    expect(tabla.data.total).toBe(1);
  });

  it('lo revisa y lo firma otra persona, y lo firmado ya no se borra', async () => {
    const t = await taller();
    const id = await t.no();
    const uno = (await t.subir('no_conformidad', id, t.tec)).data.id;
    const mio = (await t.subir('no_conformidad', id, t.jefe, btoa('%PDF-1.4 mío'))).data.id;
    const de = async (n: number) => (await t.lista('no_conformidad', id)).data.find((a) => a.id === n)!;
    const huella = (await de(uno)).huella!;
    const firmar = (n: number, b: object = {}, as = t.jefe) =>
      t.s.api('POST', '/api/adjuntos/{id}/firmas', {
        ...{ as, params: { id: n }, body: { resultado: 'vale' as const, huella, ...b } },
      });
    expect((await firmar(uno, {}, t.tec)).status).toBe(403);
    expect((await firmar(mio, { huella: (await de(mio)).huella! })).status).toBe(403);
    expect((await firmar(uno, { huella: 'otra' })).status).toBe(409);
    expect((await firmar(uno, { resultado: 'no_vale' })).status).toBe(400);
    await firmar(uno, { resultado: 'no_vale', nota: 'Está borrosa' });
    expect(await de(uno)).toMatchObject({ firma: 'no_vale', firma_nota: 'Está borrosa' });
    expect((await firmar(uno)).status).toBe(201);
    expect(await de(uno)).toMatchObject({ firma: 'vale', firmado_por: t.jefe.nombre });
    expect((await t.quitar(uno)).status).toBe(409);
    expect((await t.quitar(mio)).status).toBe(200);
    const ajeno = await t.s.persona({ rol: 'responsable', organizacion_id: await t.s.organizacion() });
    expect((await firmar(uno, {}, ajeno)).status).toBe(404);
  });

  it('las fotos de una máquina no se firman', async () => {
    const t = await taller();
    const sub = await t.s.api('POST', '/api/adjuntos', {
      as: t.admin,
      body: { entidad: 'activo', entidad_id: t.torno, nombre: 'a.pdf', tipo: 'application/pdf', datos: pdf },
    });
    const r = await t.s.api('POST', '/api/adjuntos/{id}/firmas', {
      ...{ as: t.jefe, params: { id: sub.data.id }, body: { resultado: 'vale', huella: 'x' } },
    });
    expect(r.status).toBe(400);
  });
});
