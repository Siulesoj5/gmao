import { expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const hoy = new Date().toISOString().slice(0, 10);
const anio = hoy.slice(0, 4);

async function calidad() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const poner = (body: object, as = admin) => s.request('PUT', '/api/numeracion-calidad', { as, body });
  const nueva = async (as = jefe) => {
    const r = await s.api('POST', '/api/no-conformidades', {
      as,
      body: { titulo: 'Eje torcido', origen: 'recepcion', detectada: hoy, descripcion: 'X', requisito: 'Y' },
    });
    return (await s.api('GET', '/api/no-conformidades/{id}', { as, params: { id: r.data.id } })).data.referencia;
  };
  const proximos = async () =>
    (await s.api('GET', '/api/numeracion-calidad', { as: jefe })).data.map((x) => x.siguiente);
  return { s, admin, jefe, poner, nueva, proximos };
}

it('sin decir nada, cada organización cuenta las suyas desde el 1', async () => {
  const { s, nueva, proximos } = await calidad();
  expect([await nueva(), await nueva()]).toEqual(['1', '2']);
  const otra = await s.persona({ rol: 'responsable', organizacion_id: await s.organizacion() });
  expect(await nueva(otra)).toBe('1');
  expect(await nueva()).toBe('3');
  expect(await proximos()).toEqual(['4', '1', '1']);
});

it('con principio y año, y sin dar dos veces el mismo al volver a la de antes', async () => {
  const { s, admin, jefe, poner, nueva, proximos } = await calidad();
  await nueva();
  const nc = { clase: 'no_conformidad', prefijo: 'nc-', con_anio: true, cifras: 3 };
  expect((await poner(nc)).status).toBe(200);
  expect((await proximos())[0]).toBe(`NC-${anio}-001`);
  expect([await nueva(), await nueva()]).toEqual([`NC-${anio}-001`, `NC-${anio}-002`]);
  // Lo mismo escrito de otra manera es la misma serie.
  await poner({ clase: 'no_conformidad', prefijo: `NC-${anio}-`, cifras: 1 });
  expect(await nueva()).toBe(`NC-${anio}-3`);
  await poner({ clase: 'no_conformidad', prefijo: '', cifras: 1 });
  expect(await nueva()).toBe('2');

  // Se encuentra por su número, sin guiones ni mayúsculas.
  const r = await s.api('GET', '/api/busqueda', { as: admin, query: { q: `nc${anio}002` } });
  expect(r.data.grupos.map((g) => [g.tipo, g.resultados[0]!.codigo])).toEqual([['no_conformidad', `NC-${anio}-002`]]);
  expect((await poner({ ...nc, prefijo: 'NC2' })).status).toBe(400);
  expect((await poner({ ...nc, cifras: 9 })).status).toBe(400);
  expect((await poner(nc, jefe)).status).toBe(403);
});

it('las auditorías llevan su propia cuenta', async () => {
  const { s, jefe, poner, nueva } = await calidad();
  await poner({ clase: 'auditoria', prefijo: 'AU-', cifras: 2 });
  const ins = () =>
    s.db
      .prepare(
        `INSERT INTO calidad_auditorias (organizacion_id, titulo, tipo, objetivo, alcance, criterios, riesgo, fecha,
           auditor_id) VALUES (1, 'Compras', 'interna', 'X', 'X', 'X', 'bajo', ?, ?)`,
      )
      .bind(hoy, jefe.id)
      .run();
  await ins();
  await ins();
  expect(await nueva()).toBe('1');
  const { data } = await s.api('GET', '/api/auditorias-calidad', { as: jefe });
  expect(data.map((x) => x.referencia)).toEqual(['AU-01', 'AU-02']);
});
