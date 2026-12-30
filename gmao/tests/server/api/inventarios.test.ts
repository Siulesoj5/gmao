import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const op = await s.persona({ rol: 'operador' });
  const [a, b, c, fuera] = [
    await s.maquina({ codigo: 'A-1' }),
    await s.maquina({ codigo: 'B-1' }),
    await s.maquina({ codigo: 'C-1' }),
    await s.maquina({ codigo: 'F-1' }),
  ];
  await s.db.batch([
    s.db.prepare("INSERT INTO ubicaciones (id, nombre) VALUES (901, 'Nave 1'), (903, 'Nave 2')"),
    s.db.prepare("INSERT INTO ubicaciones (id, nombre, padre_id) VALUES (902, 'Torneado', 901)"),
    s.db.prepare('UPDATE activos SET ubicacion_id = 902 WHERE id IN (?, ?, ?)').bind(a, b, c),
    s.db.prepare('UPDATE activos SET ubicacion_id = 903 WHERE id = ?').bind(fuera),
  ]);
  const { id } = (await s.api('POST', '/api/inventarios', { as: jefe, body: { nombre: 'Enero', ubicacion_id: 901 } }))
    .data;
  const params = { id };
  const ver = async () => (await s.api('GET', '/api/inventarios/{id}', { as: jefe, params })).data;
  const mirar = (codigo: string, mas: object = {}, as = tec) =>
    s.api('POST', '/api/inventarios/{id}/comprobar', { as, params, body: { codigo, ...mas } });
  const linea = async (codigo: string) => (await ver()).lineas.find((l) => l.codigo === codigo)!;
  const resolver = async (codigo: string, que: 'traslado' | 'investigar' | 'baja' | 'correcta', nota = '', as = jefe) =>
    s.api('POST', '/api/inventarios/{id}/lineas/{linea}/resolver', {
      as,
      params: { id, linea: (await linea(codigo)).id },
      body: { que, nota },
    });
  const cerrar = (justificacion = '') =>
    s.api('POST', '/api/inventarios/{id}/cerrar', { as: jefe, params, body: { justificacion } });
  return { s, jefe, tec, op, a, b, c, fuera, id, params, ver, mirar, linea, resolver, cerrar };
}

describe('inventario de máquinas', () => {
  it('parte de las que debería haber ahí dentro y guarda dónde estaban', async () => {
    const { s, tec, ver, a } = await taller();
    const i = await ver();
    expect(i).toMatchObject({ alcance: 'Nave 1', estado: 'abierto' });
    expect(i.lineas.map((l) => [l.codigo, l.esperada, l.resultado])).toEqual([
      ['A-1', 'Nave 1 › Torneado', null],
      ['B-1', 'Nave 1 › Torneado', null],
      ['C-1', 'Nave 1 › Torneado', null],
    ]);
    await s.db.prepare('UPDATE activos SET ubicacion_id = 903 WHERE id = ?').bind(a).run();
    expect((await ver()).lineas[0]!.esperada).toBe('Nave 1 › Torneado');
    expect((await s.api('POST', '/api/inventarios', { as: tec, body: { nombre: 'x' } })).status).toBe(403);
  });

  it('se apunta con el código o con la etiqueta, y no cambia ninguna máquina hasta decidirlo', async () => {
    const { s, jefe, op, b, mirar, ver, resolver, fuera } = await taller();
    expect((await mirar('A-1', {}, op)).status).toBe(403);
    expect((await mirar('https://gmao.example/m/A-1')).data).toMatchObject({ codigo: 'A-1', resultado: 'localizada' });
    expect((await mirar('NADA')).status).toBe(404);
    expect((await mirar('B-1', { ubicacion_id: 903, condicion: 'danada' })).data.resultado).toBe('otro_sitio');
    expect((await mirar('F-1')).data).toMatchObject({ prevista: false, resultado: 'localizada' });
    expect((await mirar('F-1', { no_esta: true })).status).toBe(400);
    expect((await mirar('C-1', { no_esta: true })).data.resultado).toBe('no_localizada');
    expect((await ver()).recuento).toEqual({
      ...{ previstas: 3, localizadas: 1, otro_sitio: 1, no_localizadas: 1, no_previstas: 1, pendientes: 0 },
      por_resolver: 3,
    });
    const ficha = async (id: number) => (await s.api('GET', '/api/activos/{id}', { as: jefe, params: { id } })).data;
    expect((await ficha(b)).ubicacion_id).toBe(902);
    expect((await resolver('B-1', 'traslado')).status).toBe(200);
    expect((await ficha(b)).ubicacion_id).toBe(903);
    const vida = (await s.api('GET', '/api/activos/{id}/eventos', { as: jefe, params: { id: b } })).data;
    expect(vida[0]).toMatchObject({ tipo: 'traslado', despues: 'Nave 2', motivo: 'Inventario «Enero»' });
    expect((await ficha(fuera)).ubicacion_id).toBe(903);
  });

  it('proponer la baja no la da, y para cerrar hay que explicar lo que falta', async () => {
    const { s, jefe, tec, c, params, mirar, resolver, cerrar, ver } = await taller();
    await mirar('C-1', { no_esta: true });
    expect((await cerrar('Falta gente')).status).toBe(409);
    expect((await resolver('C-1', 'baja')).status).toBe(400);
    expect((await resolver('C-1', 'baja', 'Vendida', tec)).status).toBe(403);
    expect((await resolver('C-1', 'baja', 'Vendida')).status).toBe(200);
    const estado = await s.db.prepare('SELECT estado FROM activos WHERE id = ?').bind(c).first();
    expect(estado).toEqual({ estado: 'servicio' });
    expect((await cerrar()).status).toBe(400);
    expect((await cerrar('Falta gente')).status).toBe(200);
    expect((await mirar('A-1')).status).toBe(409);
    expect((await cerrar('Otra vez')).status).toBe(409);
    expect((await ver()).recuento.pendientes).toBe(2);
    const reabrir = (motivo: string) =>
      s.api('POST', '/api/inventarios/{id}/reabrir', { as: jefe, params, body: { motivo } });
    expect((await reabrir('')).status).toBe(400);
    expect((await reabrir('Apareció')).status).toBe(200);
    // Volver a mirarla corrige lo de antes, y la decisión ya no vale.
    expect((await mirar('C-1')).status).toBe(200);
    expect((await ver()).lineas.find((l) => l.codigo === 'C-1')).toMatchObject({
      ...{ resultado: 'localizada', resolucion: null },
    });
  });

  it('otra organización no lo ve', async () => {
    const { s, params } = await taller();
    await s.db
      .prepare("INSERT INTO organizaciones (id, codigo, nombre, estado) VALUES (50, 'OTRA', 'Otra', 'activa')")
      .run();
    const ajeno = await s.persona({ rol: 'responsable', organizacion_id: 50 });
    expect((await s.api('GET', '/api/inventarios/{id}', { as: ajeno, params })).status).toBe(404);
    expect((await s.api('GET', '/api/inventarios', { as: ajeno })).data).toEqual([]);
  });
});
