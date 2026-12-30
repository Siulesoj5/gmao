import { describe, expect, it } from 'vitest';
import { DE_ENTRADA } from '../../../apps/server/src/features/amfe/domain/amfe.ts';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const MALO = { gravedad: 8, frecuencia: 5, deteccion: 5 };
const BUENO = { gravedad: 8, frecuencia: 1, deteccion: 3 };

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const crear = async (b: object = {}) =>
    (await s.api('POST', '/api/amfes', { as: jefe, body: { titulo: 'Torno', activo_id: torno, ...b } })).data.id;
  const de = async (id: number, as = jefe) => (await s.api('GET', '/api/amfes/{id}', { as, params: { id } })).data;
  const fallo = async (id: number, b: object = {}, as = jefe) =>
    s.api('POST', '/api/amfes/{id}/filas', {
      ...{ as, params: { id } },
      body: { funcion: 'Girar', fallo: 'Se gripa', efecto: 'Se para', ...MALO, ...b },
    });
  const decidir = async (id: number, fila: number, b: object) =>
    (
      await s.api('POST', '/api/amfes/{id}/filas/{fila}/decidir', {
        ...{ as: jefe, params: { id, fila } },
        body: { motivo: 'Porque sí', ...b } as never,
      })
    ).status;
  const estado = async (id: number, accion: 'aprobar' | 'retirar' | 'recuperar', revisar?: string, as = jefe) =>
    (await s.api('POST', '/api/amfes/{id}/estado', { as, params: { id }, body: { accion, revisar } })).status;
  const accion = async (amfe_fila_id: number) =>
    (
      await s.api('POST', '/api/acciones', {
        as: jefe,
        body: { titulo: 'Poner sensor', amfe_fila_id, responsable_id: tec.id },
      })
    ).data.id;
  const hacer = async (id: number) =>
    (await s.api('PUT', '/api/acciones/{id}', { as: tec, params: { id }, body: { estado: 'hecha' } })).status;
  return { s, admin, jefe, tec, torno, crear, de, fallo, decidir, estado, accion, hacer };
}

describe('AMFE', () => {
  it('no se aprueba sin decidir qué se hace con lo peor, y una acción hecha pide volver a mirarlo', async () => {
    const t = await taller();
    const id = await t.crear();
    expect(await t.estado(id, 'aprobar', dia(365))).toBe(409);
    const f = (await t.fallo(id)).data.id;
    await t.fallo(id, { fallo: 'Se afloja', ...BUENO });
    const x = await t.de(id);
    // 8 × 5 × 5 = 200 y 8 × 1 × 3 = 24: el peor, delante.
    expect(x.filas.map((z) => [z.npr, z.situacion])).toEqual([
      [200, 'sin_decidir'],
      [24, 'bien'],
    ]);
    expect(await t.estado(id, 'aprobar', dia(365))).toBe(409);
    const a = await t.accion(f);
    const n = await t.s.db.prepare('SELECT enlace FROM notificaciones WHERE usuario_id = ?').bind(t.tec.id).first();
    expect(n).toEqual({ enlace: `/amfe/${id}` });
    expect((await t.de(id)).falta).toEqual([]);
    expect(await t.estado(id, 'aprobar')).toBe(400);
    expect(await t.estado(id, 'aprobar', dia(0))).toBe(400);
    expect(await t.estado(id, 'aprobar', dia(365), t.tec)).toBe(403);
    expect(await t.estado(id, 'aprobar', dia(365))).toBe(200);
    expect(await t.hacer(a)).toBe(200);
    expect((await t.de(id)).filas[0]!.situacion).toBe('por_revalorar');
    expect(await t.decidir(id, f, { que: 'puntuar', ...BUENO, motivo: '' })).toBe(400);
    expect(await t.decidir(id, f, { que: 'puntuar', ...BUENO, gravedad: 7 })).toBe(400);
    expect(await t.decidir(id, f, { que: 'puntuar', ...BUENO, motivo: 'Ya hay sensor' })).toBe(200);
    const y = await t.de(id);
    expect(y).toMatchObject({ estado: 'con_cambios', falta: [] });
    expect(y.filas[0]!.veces.map((v) => [v.npr, v.motivo])).toEqual([
      [24, 'Ya hay sensor'],
      [200, ''],
    ]);
  });

  it('se puede dejar como está diciendo por qué, hasta que se vuelva a puntuar', async () => {
    const t = await taller();
    const id = await t.crear();
    const f = (await t.fallo(id)).data.id;
    expect(await t.decidir(id, f, { que: 'aceptar', motivo: 'Se cambia en marzo' })).toBe(200);
    expect((await t.de(id)).filas[0]).toMatchObject({ situacion: 'aceptada', aceptado: 'Se cambia en marzo' });
    expect(await t.decidir(id, f, { que: 'puntuar', ...MALO })).toBe(200);
    expect((await t.de(id)).filas[0]!.situacion).toBe('sin_decidir');
    const a = await t.accion(f);
    expect(await t.decidir(id, f, { que: 'quitar' })).toBe(200);
    expect((await t.de(id)).filas).toEqual([]);
    expect(await t.s.db.prepare('SELECT estado FROM acciones WHERE id = ?').bind(a).first('estado')).toBe('descartada');
  });

  it('cambiar la escala no toca lo ya hecho', async () => {
    const t = await taller();
    const id = await t.crear();
    await t.fallo(id);
    const dos = [
      { valor: 1, texto: 'Poco' },
      { valor: 9, texto: 'Mucho' },
    ];
    const nueva = { gravedad: dos, frecuencia: dos, deteccion: dos, limite_npr: 81, limite_gravedad: 10 };
    const poner = async (as = t.admin, b: object = {}) =>
      (await t.s.api('POST', '/api/amfes/escala', { as, body: { ...nueva, ...b } })).status;
    expect(await poner(t.jefe)).toBe(403);
    expect(await poner(t.admin, { gravedad: [] })).toBe(400);
    expect(await poner()).toBe(201);
    expect((await t.s.api('GET', '/api/amfes/escala', { as: t.jefe })).data).toMatchObject({ numero: 1, puede: false });
    expect((await t.de(id)).escala).toEqual(DE_ENTRADA);
    const otro = await t.crear();
    expect((await t.fallo(otro)).status).toBe(400);
    expect((await t.fallo(otro, { gravedad: 9, frecuencia: 9, deteccion: 1 })).status).toBe(201);
    expect((await t.de(otro)).filas[0]).toMatchObject({ npr: 81, situacion: 'sin_decidir' });
  });

  it('dice cuántas veces ha pasado de verdad en el último año', async () => {
    const t = await taller();
    const e = await t.s.db.prepare('SELECT id FROM tax_elementos LIMIT 1').first<{ id: number }>();
    for (const hace of [10, 100, 500])
      await t.s.db
        .prepare(
          `INSERT INTO ordenes (activo_id, titulo, tipo, estado, elemento_id, creada) VALUES (?, 'x', 'correctiva', 'cerrada', ?, ?)`,
        )
        .bind(t.torno, e!.id, `${dia(-hace)} 08:00:00`)
        .run();
    const id = await t.crear();
    await t.fallo(id, { elemento_id: e!.id });
    await t.fallo(id);
    expect((await t.de(id)).filas.map((f) => f.averias)).toEqual([2, null]);
  });

  it('quien solo ve otra máquina no lo ve, y retirado no se toca', async () => {
    const t = await taller();
    const id = await t.crear();
    const otra = await t.s.maquina({ codigo: 'FRE-01' });
    const poco = await t.s.persona({ rol: 'responsable' });
    await t.s.db.prepare('INSERT INTO usuario_activos (usuario_id, activo_id) VALUES (?, ?)').bind(poco.id, otra).run();
    expect((await t.s.api('GET', '/api/amfes', { as: poco })).data).toEqual([]);
    expect((await t.s.api('GET', '/api/amfes/{id}', { as: poco, params: { id } })).status).toBe(404);
    expect((await t.fallo(id, {}, t.tec)).status).toBe(403);
    expect(await t.estado(id, 'retirar')).toBe(200);
    expect((await t.fallo(id)).status).toBe(409);
    expect(await t.estado(id, 'recuperar')).toBe(200);
    expect((await t.fallo(id)).status).toBe(201);
    expect((await t.s.api('GET', '/api/amfes', { as: t.jefe })).data).toMatchObject([
      { fallos: 1, por_decidir: 1, peor: 200, estado: 'borrador' },
    ]);
  });

  it('avisa cuando toca revisarlo y sale en lo pendiente', async () => {
    const t = await taller();
    const id = await t.crear({ responsable_id: t.tec.id, revisar: dia(-1) });
    const f = (await t.fallo(id)).data.id;
    await t.accion(f);
    await revisarAvisos(t.s.db, dia(0));
    const suyos = await t.s.db
      .prepare('SELECT texto FROM notificaciones WHERE usuario_id = ? ORDER BY id DESC LIMIT 1')
      .bind(t.tec.id)
      .first('texto');
    expect(suyos).toContain('La revisión del AMFE «Torno»');
    const d = (await t.s.api('GET', '/api/calidad', { as: t.jefe })).data;
    expect(d.pendientes).toMatchObject([
      { tipo: 'amfe', id, prisa: true },
      { tipo: 'accion', de: { tipo: 'amfe', id } },
    ]);
  });
});
