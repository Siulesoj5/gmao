import { describe, expect, it } from 'vitest';
import { cambianDeContenido, rutasQueCambian } from '../../../apps/server/src/features/ubicaciones/domain/mudanza.ts';
import { loQuePasa } from '../../../apps/web/src/lib/features/maestros/ubicaciones.ts';
import { createTestServer } from '../support/server.ts';

async function planta() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'administrador' });
  const sitio = async (nombre: string, padre: number | null = null, tipo = '', org = 1) =>
    (await s.db
      .prepare('INSERT INTO ubicaciones (nombre, padre_id, tipo, organizacion_id) VALUES (?, ?, ?, ?) RETURNING id')
      .bind(nombre, padre, tipo, org)
      .first<{ id: number }>())!.id;
  const [nave1, nave2] = [await sitio('Nave 1', null, 'edificio'), await sitio('Nave 2', null, 'edificio')];
  const torneado = await sitio('Torneado', nave1, 'zona');
  const puesto = await sitio('Puesto A', torneado);
  const torno = await s.maquina({ codigo: 'TOR-1' });
  await s.db.prepare('UPDATE activos SET ubicacion_id = ? WHERE id = ?').bind(puesto, torno).run();
  const ver = async (id: number, destino: number, juntar = 0) =>
    (await s.api('GET', '/api/ubicaciones/{id}/mover', { as: jefe, params: { id }, query: { destino, juntar } })).data;
  const mover = (id: number, destino: number, sitios: number, maquinas: number, juntar = false, as = jefe) =>
    s.api('POST', '/api/ubicaciones/{id}/mover', {
      as,
      params: { id },
      body: { destino, juntar, motivo: 'Obras', sitios, maquinas },
    });
  const fila = (id: number) =>
    s.db
      .prepare('SELECT padre_id, activo FROM ubicaciones WHERE id = ?')
      .bind(id)
      .first<{ padre_id: number; activo: number }>();
  const eventos = async () =>
    (await s.db.prepare("SELECT antes, despues, motivo FROM activo_eventos WHERE tipo = 'traslado'").all()).results;
  return { s, jefe, sitio, nave1, nave2, torneado, puesto, torno, ver, mover, fila, eventos };
}

describe('mover y juntar ubicaciones', () => {
  it('sabe qué rutas cambian y qué sitios ganan o pierden lo de dentro', () => {
    const f = (id: number, nombre: string, padre_id: number | null) => ({ id, nombre, padre_id });
    const filas = [f(1, 'Centro', null), f(2, 'N1', 1), f(3, 'N2', 1), f(4, 'Zona', 2), f(5, 'P', 4)];
    expect(rutasQueCambian(filas, { id: 4, destino: 3, juntar: false })).toEqual([
      { id: 4, antes: 'Centro › N1 › Zona', despues: 'Centro › N2 › Zona' },
      { id: 5, antes: 'Centro › N1 › Zona › P', despues: 'Centro › N2 › Zona › P' },
    ]);
    // El centro sigue teniéndolo dentro.
    expect(cambianDeContenido(filas, { id: 4, destino: 3, juntar: false }).sort()).toEqual([2, 3]);
    expect(rutasQueCambian(filas, { id: 2, destino: 3, juntar: true })[0]!.despues).toBe('Centro › N2');
  });

  it('enseña lo que va a pasar y mueve todo lo de dentro, con el historial de cada máquina', async () => {
    const { s, nave1, nave2, torneado, ver, mover, fila, eventos } = await planta();
    await s.db
      .prepare(
        `INSERT INTO indicador_objetivos (organizacion_id, indicador, meta, desde, motivo, ubicacion_id)
         VALUES (1, 'mttr', 4, '2026-01-01', 'x', ?)`,
      )
      .bind(nave1)
      .run();
    const p = await ver(torneado, nave2);
    expect(p).toMatchObject({
      ...{ antes: 'Nave 1 › Torneado', despues: 'Nave 2 › Torneado', impide: null, sitios: 1, maquinas: 1 },
      objetivos: ['Nave 1'],
    });
    expect(loQuePasa(p, 'Torneado', false)[0]).toBe('Dentro hay 1 sitio y 1 máquina. Todo va con ella.');
    expect((await mover(torneado, nave2, 1, 7)).status).toBe(409);
    expect((await mover(torneado, nave2, 1, 1)).status).toBe(200);
    expect((await fila(torneado))!.padre_id).toBe(nave2);
    expect(await eventos()).toEqual([
      { antes: 'Nave 1 › Torneado › Puesto A', despues: 'Nave 2 › Torneado › Puesto A', motivo: 'Obras' },
    ]);
  });

  it('no deja hacer bucles, repetir nombres ni meter lo grande en lo pequeño', async () => {
    const { sitio, nave1, nave2, torneado, puesto, ver, mover } = await planta();
    expect((await ver(torneado, puesto)).impide).toMatch(/dentro de sí misma/);
    expect((await ver(nave2, torneado)).impide).toMatch(/no puede ir dentro/);
    expect((await ver(torneado, nave1)).impide).toBe('Ya está ahí');
    await sitio('torneado', nave2);
    expect((await ver(torneado, nave2)).impide).toMatch(/Ya existe/);
    expect((await mover(torneado, nave2, 0, 0)).status).toBe(409);
  });

  it('al juntar, todo pasa a la que se queda y la otra queda de baja', async () => {
    const { s, sitio, nave2, torneado, puesto, torno, ver, mover, fila, eventos } = await planta();
    const otra = await sitio('Tornos', nave2, 'zona');
    await s.db.prepare('UPDATE activos SET ubicacion_id = ? WHERE id = ?').bind(torneado, torno).run();
    await s.db
      .prepare("INSERT INTO almacenes (codigo, nombre, organizacion_id, ubicacion_id) VALUES ('ALX', 'Útiles', 1, ?)")
      .bind(torneado)
      .run();
    expect(await ver(torneado, otra, 1)).toMatchObject({
      ...{ despues: 'Nave 2 › Tornos', sitios: 1, maquinas: 1, almacenes: 1, impide: null },
    });
    expect((await mover(torneado, otra, 1, 1, true)).status).toBe(200);
    expect(await fila(torneado)).toMatchObject({ activo: 0 });
    expect((await fila(puesto))!.padre_id).toBe(otra);
    const sitios = await s.db
      .prepare(
        `SELECT (SELECT ubicacion_id FROM activos WHERE id = ?) AS maquina,
           (SELECT ubicacion_id FROM almacenes WHERE codigo = 'ALX') AS almacen`,
      )
      .bind(torno)
      .first();
    expect(sitios).toEqual({ maquina: otra, almacen: otra });
    expect(await eventos()).toMatchObject([{ antes: 'Nave 1 › Torneado', despues: 'Nave 2 › Tornos' }]);
  });

  it('no junta con un inventario abierto', async () => {
    const { s, sitio, nave2, torneado, ver } = await planta();
    const otra = await sitio('Tornos', nave2, 'zona');
    await s.db
      .prepare("INSERT INTO inventarios (organizacion_id, nombre, ubicacion_id, alcance) VALUES (1, 'x', ?, 'x')")
      .bind(torneado)
      .run();
    expect((await ver(torneado, otra, 1)).impide).toMatch(/inventario abierto/);
  });

  it('solo quien lleva los maestros, y nunca a una de otra empresa', async () => {
    const { s, sitio, nave2, torneado, ver, mover } = await planta();
    const tecnico = await s.persona({ rol: 'tecnico' });
    expect((await mover(torneado, nave2, 1, 1, false, tecnico)).status).toBe(403);
    const otraOrg = await s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
    const ajena = await sitio('Ajena', null, '', otraOrg);
    expect((await ver(torneado, ajena)).impide).toMatch(/no existe/);
  });
});
