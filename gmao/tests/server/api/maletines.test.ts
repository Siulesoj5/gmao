import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const luis = await s.persona({ rol: 'tecnico' });
  const gen = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>())!.id;
  const articulo = async (codigo: string, hay: number, control?: 'lote', caduca?: string) => {
    const { data } = await s.api('POST', '/api/almacen/repuestos', {
      as: jefe,
      body: { codigo, descripcion: codigo, clase: 'consumible' },
    });
    if (control)
      await s.api('PUT', '/api/almacen/repuestos/{id}/control', {
        ...{ as: jefe, params: { id: data.id }, body: { control } },
      });
    await s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: {
        ...{ tipo: 'entrada', repuesto_id: data.id, almacen_id: gen, cantidad: hay, precio: 2 },
        ...(control ? { lotes: [{ codigo: 'L-1', cantidad: hay, caduca }] } : {}),
      },
    });
    return data.id;
  };
  const cinta = await articulo('CINTA', 10);
  const crear = (lineas: object[], as = jefe) =>
    s.api('POST', '/api/maletines', {
      as,
      body: { nombre: 'Eléctrico 1', donde: 'Furgoneta', persona_id: ana.id, lineas },
    });
  const ver = async (id: number, as = jefe) => (await s.api('GET', '/api/maletines/{id}', { as, params: { id } })).data;
  const meter = (id: number, linea_id: number, b: object = {}, as = jefe) =>
    s.api('POST', '/api/maletines/{id}/meter', { as, params: { id }, body: { linea_id, almacen_id: gen, ...b } });
  const sacar = (id: number, contenido_id: number, b: object = {}) =>
    s.api('POST', '/api/maletines/{id}/sacar', {
      ...{ as: jefe, params: { id }, body: { contenido_id, almacen_id: gen, ...b } },
    });
  const contar = (id: number, cuenta: { contenido_id: number; hay: number }[], as = ana) =>
    s.api('POST', '/api/maletines/{id}/revisiones', { as, params: { id }, body: { cuenta, nota: '' } });
  const hay = async (id: number) =>
    (await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id } })).data.existencias;
  return { s, jefe, ana, luis, gen, articulo, cinta, crear, ver, meter, sacar, contar, hay };
}

describe('maletines', () => {
  it('lo que se mete sale del almacén, lo que no está al contarlo falta, y lo que se saca vuelve', async () => {
    const t = await taller();
    const { status, data } = await t.crear([{ repuesto_id: t.cinta, cantidad: 3 }]);
    expect(status).toBe(201);
    const linea = (await t.ver(data.id)).lineas[0]!;
    expect(linea).toMatchObject({ hay: 0, falta: 3 });
    expect((await t.meter(data.id, linea.id, { cantidad: 4 })).status).toBe(400);
    expect((await t.meter(data.id, linea.id)).status).toBe(201);
    expect((await t.meter(data.id, linea.id)).status).toBe(409);
    expect(await t.hay(t.cinta)).toBe(7);
    const dentro = (await t.ver(data.id)).contenido[0]!;
    expect((await t.contar(data.id, [])).status).toBe(409);
    expect((await t.contar(data.id, [{ contenido_id: dentro.id, hay: 4 }])).status).toBe(400);
    const r = await t.contar(data.id, [{ contenido_id: dentro.id, hay: 1 }]);
    expect(r.data).toEqual({ falta: 'CINTA (2)' });
    const m = await t.ver(data.id);
    expect(m.revisiones[0]).toMatchObject({ no_estaba: 'CINTA (2)', falta: 'CINTA (2)' });
    expect(m.lineas[0]).toMatchObject({ hay: 1, falta: 2 });
    // Lo gastado no vuelve a las existencias; lo que se saca, sí.
    expect(await t.hay(t.cinta)).toBe(7);
    const dejar = () => t.s.api('DELETE', '/api/maletines/{id}', { as: t.jefe, params: { id: data.id } });
    expect((await dejar()).status).toBe(409);
    expect((await t.sacar(data.id, dentro.id, { cantidad: 2 })).status).toBe(400);
    expect((await t.sacar(data.id, dentro.id)).status).toBe(201);
    expect(await t.hay(t.cinta)).toBe(8);
    expect((await dejar()).status).toBe(200);
    expect((await t.s.api('GET', '/api/maletines', { as: t.jefe })).data).toEqual([]);
  });

  it('lo ve y lo cuenta quien lo lleva; lo prepara quien lleva el almacén', async () => {
    const t = await taller();
    const cosas = [{ repuesto_id: t.cinta, cantidad: 1 }];
    expect((await t.crear(cosas, t.ana)).status).toBe(403);
    expect((await t.crear([...cosas, ...cosas])).status).toBe(400);
    expect((await t.crear([{ repuesto_id: 99_999 }])).status).toBe(400);
    const { id } = (await t.crear(cosas)).data;
    const de = async (as: typeof t.ana) => (await t.s.api('GET', '/api/maletines', { as })).data.length;
    expect([await de(t.jefe), await de(t.ana), await de(t.luis)]).toEqual([1, 1, 0]);
    expect((await t.contar(id, [], t.luis)).status).toBe(404);
    expect((await t.contar(id, [])).status).toBe(201);
    expect((await t.meter(id, (await t.ver(id)).lineas[0]!.id, {}, t.ana)).status).toBe(403);
  });

  it('un aparato de medida solo está en un sitio, y si no aparece queda fuera de servicio', async () => {
    const t = await taller();
    const { data } = await t.s.api('POST', '/api/instrumentos', {
      as: t.jefe,
      body: {
        ...{ codigo: 'VIB-01', nombre: 'Vibrómetro', magnitud: 'VIBV', error_maximo: 0.2 },
        ...{ cada_meses: 12, cada_motivo: 'Fabricante' },
      },
    });
    const aparato = data.id;
    const uno = (await t.crear([{ instrumento_id: aparato }])).data.id;
    const otro = (await t.crear([{ instrumento_id: aparato }])).data.id;
    const linea = async (id: number) => (await t.ver(id)).lineas[0]!.id;
    // Sin calibrar no se mete.
    expect((await t.meter(uno, await linea(uno))).status).toBe(409);
    await t.s.db
      .prepare(
        `INSERT INTO instrumento_actuaciones (instrumento_id, tipo, fecha, error_maximo, regla, resultado_antes, resultado,
           vence) VALUES (?, 'calibracion', ?, 0.2, 'simple', 'conforme', 'conforme', ?)`,
      )
      .bind(aparato, dia(-1), dia(300))
      .run();
    expect((await t.meter(uno, await linea(uno))).status).toBe(201);
    expect((await t.meter(otro, await linea(otro))).status).toBe(409);
    const dar = await t.s.api('POST', '/api/entregas', {
      as: t.jefe,
      body: { persona_id: t.luis.id, modo: 'suyo', instrumento_id: aparato },
    });
    expect(dar.status).toBe(409);
    await t.contar(uno, [{ contenido_id: (await t.ver(uno)).contenido[0]!.id, hay: 0 }]);
    const x = await t.s.db.prepare('SELECT estado, estado_motivo FROM instrumentos WHERE id = ?').bind(aparato).first();
    expect(x).toEqual({ estado: 'fuera_servicio', estado_motivo: 'No estaba en el maletín Eléctrico 1' });
    expect((await t.meter(otro, await linea(otro))).status).toBe(409);
  });

  it('lo caducado no cuenta como que está, y se avisa de contarlo y de lo que caduca', async () => {
    const t = await taller();
    const cola = await t.articulo('COLA', 5, 'lote', dia(10));
    const { id } = (await t.crear([{ repuesto_id: cola, cantidad: 2 }])).data;
    const linea = (await t.ver(id)).lineas[0]!.id;
    expect((await t.meter(id, linea)).status).toBe(400);
    const lote = (await t.s.db.prepare("SELECT id FROM lotes WHERE codigo = 'L-1'").first<{ id: number }>())!.id;
    expect((await t.meter(id, linea, { lote_id: lote })).status).toBe(201);
    expect((await t.ver(id)).falta).toBe('');
    await t.s.db.prepare('UPDATE lotes SET caduca = ? WHERE id = ?').bind(dia(-1), lote).run();
    expect((await t.ver(id)).falta).toBe('COLA (2)');
    await t.s.db.prepare("UPDATE maletines SET creado = '2020-01-01 00:00:00' WHERE id = ?").bind(id).run();
    await revisarAvisos(t.s.db, dia(0));
    const textos = async (as: typeof t.ana) =>
      (
        await t.s.db
          .prepare('SELECT texto FROM notificaciones WHERE usuario_id = ? AND enlace = ?')
          .bind(as.id, `/maletines/${id}`)
          .all<{ texto: string }>()
      ).results.map((x) => x.texto);
    expect(await textos(t.ana)).toEqual(['Toca contar lo que hay en el maletín «Eléctrico 1»']);
    expect(await textos(t.jefe)).toEqual([`Maletín «Eléctrico 1»: «COLA» caducó el ${dia(-1)}`]);
  });
});
