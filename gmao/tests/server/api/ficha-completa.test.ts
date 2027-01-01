import { describe, expect, it } from 'vitest';
import { avisosDeTitularidad } from '../../../apps/server/src/features/activos/infra/ficha.ts';
import { createTestServer } from '../support/server.ts';

async function preparar() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable', nombre: 'Rosa' });
  const tecnico = await s.persona({ rol: 'tecnico' });
  const id = await s.maquina({ codigo: 'TOR-1' });
  const pedir = (method: 'PUT' | 'POST', ruta: string, body: object = {}, as = jefe) =>
    s.request(method, `/api/activos/${id}/${ruta}`, { as, body });
  const ver = async () => (await s.api('GET', '/api/activos/{id}/completa', { as: jefe, params: { id } })).data;
  const estado = async (clave: string) => (await ver()).campos.find((x) => x.clave === clave)?.estado;
  const ficha = async () => (await s.api('GET', '/api/activos/{id}', { as: jefe, params: { id } })).data;
  return { s, jefe, tecnico, id, pedir, ver, estado, ficha };
}

describe('ficha de la máquina', () => {
  it('un dato que no se sabe deja de estar pendiente, y se puede volver a dejar', async () => {
    const { tecnico, pedir, ver, estado } = await preparar();
    expect(await estado('anio')).toBe('pendiente');
    expect((await pedir('PUT', 'completa', { campo: 'anio', estado: 'desconocido' })).status).toBe(200);
    expect((await pedir('PUT', 'completa', { campo: 'modelo', estado: 'no_aplica' })).status).toBe(200);
    expect([await estado('anio'), await estado('modelo')]).toEqual(['desconocido', 'no_aplica']);
    expect((await pedir('PUT', 'completa', { campo: 'anio', estado: 'pendiente' })).status).toBe(200);
    expect([await estado('anio'), await estado('modelo')]).toEqual(['pendiente', 'no_aplica']);
    expect((await pedir('PUT', 'completa', { campo: 'estado', estado: 'no_aplica' })).status).toBe(400);
    expect((await pedir('POST', 'completa/revisada', {}, tecnico)).status).toBe(403);
    expect((await pedir('POST', 'completa/revisada')).status).toBe(200);
    expect(await ver()).toMatchObject({ revisada_por: 'Rosa', revisada: expect.any(String) });
  });

  it('la foto principal es una foto suya, y si se borra se queda sin ella', async () => {
    const { s, jefe, id, pedir, ficha } = await preparar();
    const otra = await s.maquina({ codigo: 'TOR-2' });
    const poner = async (entidad_id: number, tipo = 'image/png') =>
      (await s.db
        .prepare(
          `INSERT INTO adjuntos (entidad, entidad_id, nombre, tipo, tamano, datos) VALUES ('activo', ?, 'x', ?, 1, x'00')
           RETURNING id`,
        )
        .bind(entidad_id, tipo)
        .first<number>('id'))!;
    const [mia, pdf, ajena] = [await poner(id), await poner(id, 'application/pdf'), await poner(otra)];
    expect((await pedir('PUT', 'foto', { adjunto_id: pdf })).status).toBe(400);
    expect((await pedir('PUT', 'foto', { adjunto_id: ajena })).status).toBe(400);
    expect((await pedir('PUT', 'foto', { adjunto_id: mia })).status).toBe(200);
    expect((await ficha()).foto_id).toBe(mia);
    expect((await s.request('DELETE', `/api/adjuntos/${mia}`, { as: jefe })).status).toBe(200);
    expect((await ficha()).foto_id).toBeNull();
  });

  it('avisa un mes antes de que se acabe el tiempo de una alquilada, y lo de la empresa no tiene fecha', async () => {
    const { s, jefe, id, ficha } = await preparar();
    const f = await ficha();
    const guardar = (mas: object) =>
      s.request('PUT', `/api/activos/${id}`, {
        as: jefe,
        body: { codigo: f.codigo, nombre: f.nombre, clase_id: f.clase_id, ...mas },
      });
    const alquiler = {
      titularidad: 'alquilada',
      titularidad_hasta: '2027-03-31',
      titularidad_notas: 'La mantiene el dueño',
    };
    expect((await guardar(alquiler)).status).toBe(200);
    expect(await avisosDeTitularidad(s.db, '2027-02-28')).toEqual([]);
    expect(await avisosDeTitularidad(s.db, '2027-03-01')).toMatchObject([
      { para: 'activos.editar', texto: 'TOR-1 no es de la empresa y se tiene hasta el 31/03/2027' },
    ]);
    expect((await guardar({ titularidad: 'propia' })).status).toBe(200);
    expect(await ficha()).toMatchObject({ titularidad_hasta: null, titularidad_notas: '' });
  });
});
