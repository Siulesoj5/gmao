import { expect, it } from 'vitest';
import { fechaDelTipo, fechaQueQueda, pocoGrave } from '../../../apps/server/src/features/calidad/domain/tipos.ts';
import { avisosDeCalidad } from '../../../apps/server/src/features/calidad/infra/avisos.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const hoy = new Date().toISOString().slice(0, 10);
const d = (n: number) => sumarDias(hoy, n);

it('la fecha sale del tipo salvo que se escriba otra', () => {
  const t = { gravedad_minima: null, dias_menor: 30, dias_mayor: 10, dias_critica: null };
  expect(fechaDelTipo('2027-02-20', 'mayor', t)).toBe('2027-03-02');
  expect(fechaDelTipo('2027-02-20', 'critica', t)).toBeNull();
  expect(fechaQueQueda(null, null, null, '2027-03-02')).toBe('2027-03-02');
  // Era la del tipo y ha cambiado la gravedad: pasa a la nueva. Escrita a mano, se queda.
  expect(fechaQueQueda('2027-03-22', '2027-03-22', '2027-03-22', '2027-03-02')).toBe('2027-03-02');
  expect(fechaQueQueda('2027-04-01', '2027-03-22', '2027-03-22', '2027-03-02')).toBe('2027-04-01');
  expect([pocoGrave('menor', 'mayor'), pocoGrave('critica', 'mayor'), pocoGrave(null, 'mayor')]).toEqual([
    ...[true, false, false],
  ]);
});

async function calidad() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const lola = await s.persona({ rol: 'responsable', nombre: 'Lola' });
  const pepe = await s.persona({ rol: 'responsable', nombre: 'Pepe' });
  const tipo = {
    ...{ nombre: 'Material defectuoso', cuando: 'Lo que llega mal', gravedad_minima: 'mayor', responsable_id: lola.id },
    ...{ autoriza_id: lola.id, dias_mayor: 10, dias_critica: 2 },
  };
  const crear = (body: Record<string, unknown> = tipo, as = admin) =>
    s.request('POST', '/api/tipos-no-conformidad', { as, body });
  const nueva = async (tipo_id: number | null) => {
    const r = await s.api('POST', '/api/no-conformidades', {
      as: pepe,
      body: { titulo: 'Eje torcido', origen: 'recepcion', detectada: hoy, descripcion: 'X', requisito: 'Y', tipo_id },
    });
    return r.data.id;
  };
  const ver = async (id: number) =>
    (await s.api('GET', '/api/no-conformidades/{id}', { as: pepe, params: { id } })).data;
  const cambiar = async (id: number, cambio: Record<string, unknown>) => {
    const x = await ver(id);
    return s.request('PUT', `/api/no-conformidades/${id}`, { as: pepe, body: { ...x, ...cambio } });
  };
  return { s, admin, lola, pepe, tipo, crear, nueva, ver, cambiar };
}

it('con su tipo sale quién la lleva y para cuándo, y un cambio no toca las que ya había', async () => {
  const { s, admin, lola, tipo, crear, nueva, ver, cambiar } = await calidad();
  const { id: t } = (await (await crear()).json()) as { id: number };
  const id = await nueva(t);
  expect(await ver(id)).toMatchObject({ tipo: 'Material defectuoso', responsable_id: lola.id, fecha_objetivo: null });
  const suyos = (await s.api('GET', '/api/notificaciones', { as: lola })).data;
  expect(JSON.stringify(suyos)).toContain('Te toca llevar');
  expect((await cambiar(id, { gravedad: 'menor' })).status).toBe(400);
  expect((await cambiar(id, { gravedad: 'mayor' })).status).toBe(200);
  expect((await ver(id)).fecha_objetivo).toBe(d(10));
  await cambiar(id, { gravedad: 'critica' });
  expect((await ver(id)).fecha_objetivo).toBe(d(2));

  const poner = (body: Record<string, unknown>) =>
    s.request('PUT', `/api/tipos-no-conformidad/${t}`, { as: admin, body: { ...tipo, ...body } });
  expect((await poner({ dias_mayor: 5, desde: d(-1) })).status).toBe(400);
  // Un cambio para dentro de unos días todavía no vale.
  expect((await poner({ nombre: 'Material malo', dias_mayor: 5, desde: d(4) })).status).toBe(200);
  const [x] = (await s.api('GET', '/api/tipos-no-conformidad', { as: admin })).data;
  expect(x).toMatchObject({ vigente: 1, versiones: [{ numero: 2 }, { numero: 1 }] });
  expect((await poner({ dias_mayor: 7, version: 1 })).status).toBe(409);
  await poner({ nombre: 'Material malo', dias_mayor: 5 });
  await cambiar(id, { gravedad: 'mayor' });
  expect(await ver(id)).toMatchObject({ tipo: 'Material defectuoso', fecha_objetivo: d(10) });
  const otra = await nueva(t);
  await cambiar(otra, { gravedad: 'mayor' });
  expect(await ver(otra)).toMatchObject({ tipo: 'Material malo', fecha_objetivo: d(5) });
  // Retirado no se puede poner, pero quien lo tiene lo conserva.
  await poner({ nombre: 'Material malo', activo: false });
  const r = await s.request('POST', '/api/no-conformidades', {
    as: admin,
    body: { titulo: 'X', origen: 'otro', detectada: hoy, descripcion: 'X', requisito: 'Y', tipo_id: t },
  });
  expect(r.status).toBe(400);
  expect((await cambiar(otra, { evidencia: 'Foto' })).status).toBe(200);
  expect((await ver(otra)).tipo).toBe('Material malo');
});

it('aceptarlo así lo autoriza quien diga el tipo, o quien le suple', async () => {
  const { s, lola, pepe, crear, nueva, cambiar } = await calidad();
  const { id: t } = (await (await crear()).json()) as { id: number };
  const id = await nueva(t);
  await cambiar(id, { gravedad: 'mayor', disposicion: 'concesion', disposicion_detalle: 'Solo 3 piezas' });
  await s.db.prepare('UPDATE no_conformidades SET propuesta_por = NULL').run();
  const autorizar = async () =>
    (await s.request('POST', `/api/no-conformidades/${id}/autorizacion`, { as: pepe })).status;
  expect(await autorizar()).toBe(403);
  await s.db
    .prepare('INSERT INTO ausencias (organizacion_id, usuario_id, desde, hasta, suplente_id) VALUES (1, ?, ?, ?, ?)')
    .bind(lola.id, d(-1), d(1), pepe.id)
    .run();
  expect(await autorizar()).toBe(200);
});

it('una fecha de un contrato o de una ley avisa antes y al pasarse', async () => {
  const { s, nueva, cambiar } = await calidad();
  const id = await nueva(null);
  expect((await cambiar(id, { fecha_clase: 'ley' })).status).toBe(400);
  await cambiar(id, { fecha_clase: 'ley', fecha_objetivo: d(5) });
  const textos = async (dia: string) =>
    (await avisosDeCalidad(s.db, dia)).map((n) => n.texto).filter((x) => x.includes('la ley'));
  expect(await textos(hoy)).toEqual([]);
  expect((await textos(d(2)))[0]).toContain('Se acerca');
  expect((await textos(d(6)))[0]).toContain('Se ha pasado');
});

it('los prepara quien gestiona las tablas, sin repetir y con plazos que tengan sentido', async () => {
  const { s, pepe, tipo, crear } = await calidad();
  expect((await crear(tipo, pepe)).status).toBe(403);
  expect((await crear({ ...tipo, dias_critica: 20 })).status).toBe(400);
  expect((await crear({ ...tipo, responsable_id: 999 })).status).toBe(400);
  expect((await crear()).status).toBe(201);
  expect((await crear({ ...tipo, nombre: 'material DEFECTUOSO' })).status).toBe(409);
  const org = await s.organizacion({ codigo: 'SUR', nombre: 'Sur' });
  const otra = await s.persona({ rol: 'administrador', organizacion_id: org });
  expect((await s.api('GET', '/api/tipos-no-conformidad', { as: otra })).data).toEqual([]);
  expect((await s.request('PUT', '/api/tipos-no-conformidad/1', { as: otra, body: tipo })).status).toBe(404);
});
