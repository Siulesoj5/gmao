import { expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const hoy = new Date().toISOString().slice(0, 10);

async function calidad() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const campo = async (body: object, as = admin) => s.request('POST', '/api/campos-calidad', { as, body });
  const apuntar = (extra: object = {}) =>
    s.request('POST', '/api/no-conformidades', {
      as: jefe,
      body: {
        ...{ titulo: 'Eje torcido', origen: 'recepcion', detectada: hoy, descripcion: 'X', requisito: 'Y' },
        ...extra,
      },
    });
  const ver = async (id: number) =>
    (await s.api('GET', '/api/no-conformidades/{id}', { as: jefe, params: { id } })).data;
  const cambiar = async (id: number, cambio: object) => {
    const { datos, ...x } = await ver(id);
    void datos;
    return s.request('PUT', `/api/no-conformidades/${id}`, { as: jefe, body: { ...x, ...cambio } });
  };
  return { s, admin, jefe, campo, apuntar, ver, cambiar };
}

it('se piden en todas o en las de un tipo, y lo que hace falta no puede faltar', async () => {
  const { s, admin, jefe, campo, apuntar, ver, cambiar } = await calidad();
  await s.request('POST', '/api/tipos-no-conformidad', { as: admin, body: { nombre: 'Material defectuoso' } });
  expect((await campo({ nombre: 'Albarán', clase: 'texto', tipo_id: 1, cuando: 'apuntar' })).status).toBe(201);
  expect((await campo({ nombre: 'Piezas', clase: 'numero', cuando: 'cerrar' })).status).toBe(201);

  // Sin el tipo no se pide el albarán.
  expect((await apuntar()).status).toBe(201);
  const sin = await apuntar({ tipo_id: 1 });
  expect([sin.status, (await sin.json()).error]).toEqual([400, expect.stringContaining('Falta Albarán')]);
  const r = await apuntar({ tipo_id: 1, datos: [{ campo_id: 1, valor: ' A-77 ' }] });
  expect(r.status).toBe(201);
  const x = await ver(2);
  expect(x.datos).toEqual([{ campo_id: 1, nombre: 'Albarán', clase: 'texto', valor: 'A-77' }]);
  expect(x.falta).toContain('rellenar «Piezas»');

  expect((await cambiar(2, { datos: [{ campo_id: 2, valor: 'muchas' }] })).status).toBe(400);
  expect((await cambiar(2, { datos: [{ campo_id: 2, valor: '3,5' }] })).status).toBe(200);
  const y = await ver(2);
  // Lo que no se manda se queda como estaba.
  expect(y.datos.map((k) => k.valor)).toEqual(['A-77', '3.5']);
  expect(y.falta).not.toContain('rellenar «Piezas»');
  expect(y.cambios[0]!.detalle).toBe('Piezas');
  const cerrar = await s.request('POST', '/api/no-conformidades/1/estado', { as: jefe, body: { estado: 'cerrada' } });
  expect([cerrar.status, (await cerrar.json()).error]).toEqual([409, expect.stringContaining('rellenar «Piezas»')]);
});

it('cambiarlo o dejar de pedirlo no cambia lo ya apuntado', async () => {
  const { s, admin, jefe, campo, apuntar, ver } = await calidad();
  const lista = { nombre: 'Turno', clase: 'lista', opciones: ['Mañana', 'Tarde'] };
  await campo(lista);
  expect((await apuntar({ datos: [{ campo_id: 1, valor: 'Noche' }] })).status).toBe(400);
  await apuntar({ datos: [{ campo_id: 1, valor: 'Tarde' }] });
  const poner = (body: object, as = admin) => s.request('PUT', '/api/campos-calidad/1', { as, body });
  expect((await poner({ nombre: 'Relevo', opciones: ['A', 'B'] })).status).toBe(200);
  expect((await ver(1)).datos).toMatchObject([{ nombre: 'Turno', valor: 'Tarde' }]);
  expect((await poner({ nombre: 'Relevo', opciones: ['A', 'B'], retirado: true })).status).toBe(200);
  expect((await ver(1)).datos).toHaveLength(1);

  expect((await campo({ ...lista, opciones: ['Una'] })).status).toBe(400);
  expect((await campo({ nombre: 'Lote', clase: 'texto', tipo_id: 99 })).status).toBe(400);
  expect((await campo({ nombre: 'Lote', clase: 'texto' })).status).toBe(201);
  expect((await campo({ nombre: 'lote', clase: 'texto' })).status).toBe(409);
  expect((await campo(lista, jefe)).status).toBe(403);
});
