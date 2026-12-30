import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * Alta guiada de una organización: la puesta en marcha dice qué falta, y lo obligatorio que dice es lo mismo que se
 * comprueba al activarla. Organización central (1) con una planta, Norte, que tiene su propia administración.
 */
async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador', nombre: 'Admin central' });
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const adminNorte = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const tecnico = await s.persona({ rol: 'tecnico', nombre: 'Técnico central' });
  const nueva = await s.api('POST', '/api/organizaciones', {
    as: admin,
    body: { codigo: 'ESTE', nombre: 'Planta Este', padre_id: 1 },
  });
  return { s, admin, norte, adminNorte, tecnico, id: nueva.data.id };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

const leer = async (s: S, as: PersonaDePrueba, id: number) =>
  (await s.api('GET', '/api/organizaciones/{id}/puesta-en-marcha', { as, params: { id } })).data;
const activar = (s: S, as: PersonaDePrueba, id: number) =>
  s.request('POST', `/api/organizaciones/${id}/estado`, { as, body: { estado: 'activa' } });
async function ponerResponsable(s: S, as: PersonaDePrueba, id: number) {
  const [org] = (await s.api('GET', '/api/organizaciones', { as })).data.filter((o) => o.id === id);
  await s.api('PUT', '/api/organizaciones/{id}', {
    as,
    params: { id },
    body: { nombre: org!.nombre, responsable_id: as.id, version: org!.version },
  });
}

describe('puesta en marcha', () => {
  it('recién creada falta la persona responsable, y la activación se niega por lo mismo hasta que se pone', async () => {
    const { s, admin, id } = await preparar();
    const antes = await leer(s, admin, id);
    expect(antes.estado).toBe('alta');
    expect(antes.preparacion).toMatchObject({ estado: 'incompleta', falta: ['una persona responsable (activa)'] });
    expect(antes.pasos.find((p) => p.clave === 'responsable')).toMatchObject({ hecho: false, apartado: 'datos' });
    const negada = await activar(s, admin, id);
    expect(negada.status).toBe(409);
    expect(((await negada.json()) as { error: string }).error).toContain('una persona responsable (activa)');

    await ponerResponsable(s, admin, id);
    const despues = await leer(s, admin, id);
    // Responsable, arriba y derecho hechos; configuración, personas y ubicaciones no: 3 × 100 / 6 = 50.
    expect(despues.preparacion).toEqual({ estado: 'usable', hechos: 3, total: 6, porcentaje: 50, falta: [] });
    expect((await activar(s, admin, id)).status).toBe(200);
  });

  it('un derecho de uso caducado es obligatorio: se ve en la puesta en marcha y frena la activación', async () => {
    const { s, admin, id } = await preparar();
    await ponerResponsable(s, admin, id);
    const dia = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
    const r = await s.request('POST', `/api/organizaciones/${id}/derechos`, {
      as: admin,
      body: { modalidad: 'comercial', motivo: 'Contrato vencido', desde: dia(-60), hasta: dia(-20), dias_gracia: 5 },
    });
    expect(r.status).toBe(201);
    const p = await leer(s, admin, id);
    expect(p.pasos.find((x) => x.clave === 'derecho')).toMatchObject({ hecho: false, apartado: 'derechos' });
    expect(p.preparacion.estado).toBe('incompleta');
    const negada = await activar(s, admin, id);
    expect(negada.status).toBe(409);
    expect(((await negada.json()) as { error: string }).error).toMatch(/derecho de uso/);
  });

  it('lo recomendado se marca hecho cuando lo hay en la propia organización', async () => {
    const { s, admin, id } = await preparar();
    await s.db.prepare("INSERT INTO ubicaciones (nombre, organizacion_id) VALUES ('Nave 1', ?)").bind(id).run();
    const p = await leer(s, admin, id);
    expect(p.pasos.find((x) => x.clave === 'ubicaciones')).toMatchObject({ hecho: true, detalle: '1 ubicación' });
    expect(p.pasos.find((x) => x.clave === 'personas')!.hecho).toBe(false);
  });

  it('solo la ve quien administra la organización', async () => {
    const { s, adminNorte, tecnico, id } = await preparar();
    for (const as of [adminNorte, tecnico]) {
      const r = await s.request('GET', `/api/organizaciones/${id}/puesta-en-marcha`, { as });
      expect([403, 404]).toContain(r.status);
    }
  });
});
