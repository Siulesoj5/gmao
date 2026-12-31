import { describe, expect, it } from 'vitest';
import { bytesAdjuntos } from '../../../apps/server/src/features/derechos/infra/repo.ts';
import { avisosDeHabilitaciones } from '../../../apps/server/src/features/habilitaciones/infra/avisos.ts';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const pdf = btoa('%PDF-1.4 abc');
type Estado = 'valida' | 'suspendida' | 'retirada';

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const luis = await s.persona({ rol: 'tecnico' });
  const trafo = await s.maquina({ codigo: 'CT-01' });
  await s.api('PUT', '/api/activos/{id}/habilitaciones', {
    ...{ as: jefe, params: { id: trafo }, body: { tipos: ['ELEC-CUA'], personas: [] } },
  });
  const apuntar = (as = ana, mas: { usuario_id?: number; desde?: string; caduca?: string } = {}) =>
    s.api('POST', '/api/habilitaciones', { as, body: { tipo: 'ELEC-CUA', clase: 'norma', ...mas } });
  const decidir = (id: number, estado: Estado, nota = 'El original', as = admin) =>
    s.api('POST', '/api/habilitaciones/{id}/estado', { as, params: { id }, body: { estado, nota } });
  const subir = (entidad_id: number, as = ana, datos = pdf) =>
    s.api('POST', '/api/adjuntos', {
      as,
      body: { entidad: 'habilitacion', entidad_id, nombre: 'carne.pdf', tipo: 'application/pdf', datos },
    });
  const encargar = () =>
    s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: trafo, titulo: 'Revisar el trafo', tipo: 'mejora', asignado_id: ana.id },
    });
  const mias = async () => (await s.api('GET', '/api/habilitaciones/mias', { as: ana })).data;
  return { s, admin, jefe, ana, luis, trafo, apuntar, decidir, subir, encargar, mias };
}

describe('títulos, carnés y autorizaciones', () => {
  it('no cuenta hasta que otra persona lo comprueba', async () => {
    const t = await taller();
    const { data, status } = await t.apuntar();
    expect(status).toBe(201);
    expect((await t.encargar()).status).toBe(409);
    // Sin archivo hay que decir qué se ha visto; con él, no.
    expect((await t.decidir(data.id, 'valida', '')).status).toBe(400);
    expect((await t.subir(data.id)).status).toBe(201);
    expect((await t.decidir(data.id, 'valida', '')).status).toBe(200);
    expect((await t.encargar()).status).toBe(201);
    expect(await t.mias()).toMatchObject([{ estado: 'valida', archivos: 1, decidida_por: t.admin.nombre }]);
    // Desde entonces no se cambia, ni él ni su archivo.
    const params = { id: data.id };
    const body = { tipo: 'ALTURA', clase: 'norma' } as const;
    expect((await t.s.api('PUT', '/api/habilitaciones/{id}', { as: t.ana, params, body })).status).toBe(409);
    expect((await t.s.api('DELETE', '/api/habilitaciones/{id}', { as: t.ana, params })).status).toBe(409);
    expect((await t.subir(data.id, t.ana, btoa('%PDF-1.4 otro'))).status).toBe(409);
  });

  it('nadie comprueba lo suyo, y lo de los demás no se ve', async () => {
    const t = await taller();
    const suyo = (await t.apuntar(t.admin)).data.id;
    expect((await t.decidir(suyo, 'valida')).status).toBe(403);
    const { id } = (await t.apuntar()).data;
    await t.subir(id);
    for (const as of [t.luis, t.jefe]) {
      expect((await t.decidir(id, 'valida', 'x', as)).status).toBe(404);
      expect((await t.subir(id, as)).status).toBe(404);
      const q = { entidad: 'habilitacion', id } as const;
      expect((await t.s.api('GET', '/api/adjuntos', { as, query: q })).status).toBe(404);
      const de = { as, params: { id: t.ana.id } };
      expect((await t.s.api('GET', '/api/habilitaciones/personas/{id}', de)).status).toBe(404);
      expect((await t.apuntar(as, { usuario_id: t.ana.id })).status).toBe(404);
    }
    const ajeno = await t.s.persona({ rol: 'administrador', organizacion_id: await t.s.organizacion() });
    expect((await t.decidir(id, 'valida', 'x', ajeno)).status).toBe(404);
  });

  it('al renovar vale el de antes hasta que se comprueba el nuevo', async () => {
    const t = await taller();
    const viejo = (await t.apuntar(t.ana, { caduca: dia(5) })).data.id;
    await t.decidir(viejo, 'valida');
    const nuevo = (await t.apuntar(t.ana, { caduca: dia(400) })).data.id;
    expect((await t.encargar()).status).toBe(201);
    const caduca = async () =>
      (await t.s.api('GET', '/api/usuarios/{id}/accesos', { as: t.admin, params: { id: t.ana.id } })).data
        .habilitaciones;
    expect(await caduca()).toMatchObject([{ tipo: 'ELEC-CUA', caduca: dia(5) }]);
    await t.decidir(nuevo, 'valida');
    expect(await caduca()).toMatchObject([{ tipo: 'ELEC-CUA', caduca: dia(400) }]);
  });

  it('al retirarlo dice qué órdenes se quedan colgadas y no deja empezarlas', async () => {
    const t = await taller();
    const { id } = (await t.apuntar()).data;
    await t.decidir(id, 'valida');
    const orden = (await t.encargar()).data.id;
    expect((await t.decidir(id, 'suspendida', '')).status).toBe(400);
    const r = await t.decidir(id, 'suspendida', 'Falta la revisión');
    expect(r.data.ordenes).toEqual([{ id: orden, titulo: 'Revisar el trafo' }]);
    const empezar = () =>
      t.s.api('POST', '/api/ordenes/{id}/acciones', {
        ...{ as: t.ana, params: { id: orden }, body: { accion: 'iniciar', seguridad: true } },
      });
    const no = await empezar();
    expect(no.status).toBe(409);
    expect(JSON.stringify(no.data)).toContain('riesgo eléctrico');
    await t.decidir(id, 'valida', 'Revisión pasada');
    expect((await empezar()).status).toBe(200);
    expect((await t.decidir(id, 'retirada', 'Ya no')).status).toBe(200);
    expect((await t.decidir(id, 'valida')).status).toBe(409);
  });

  it('todavía no vale si empieza más tarde, y las fechas tienen que cuadrar', async () => {
    const t = await taller();
    expect((await t.apuntar(t.ana, { desde: dia(10), caduca: dia(5) })).status).toBe(400);
    const { id } = (await t.apuntar(t.ana, { desde: dia(10) })).data;
    await t.decidir(id, 'valida');
    expect((await t.encargar()).status).toBe(409);
  });

  it('avisa antes de que caduque a la persona y a quien lleva a las personas, una vez cada plazo', async () => {
    const t = await taller();
    await t.decidir((await t.apuntar(t.ana, { caduca: dia(60) })).data.id, 'valida');
    const avisos = await avisosDeHabilitaciones(t.s.db, dia(0));
    expect(avisos.map((a) => [a.para, a.enlace])).toEqual([
      [[t.ana.id], '/cuenta'],
      ['usuarios.gestionar', `/usuarios/${t.ana.id}`],
    ]);
    expect(avisos[0]!.clave).toMatch(/:60$/);
    expect((await avisosDeHabilitaciones(t.s.db, dia(1)))[0]!.clave).toBe(avisos[0]!.clave);
    expect((await avisosDeHabilitaciones(t.s.db, dia(30)))[0]!.clave).toMatch(/:30$/);
  });

  it('se borra lo que se apuntó mal, con su archivo, que cuenta en el espacio de su organización', async () => {
    const t = await taller();
    const { id } = (await t.apuntar()).data;
    await t.subir(id);
    const org = (await t.s.db
      .prepare('SELECT organizacion_id AS o FROM usuarios WHERE id = ?')
      .bind(t.ana.id)
      .first<number>('o'))!;
    expect(await bytesAdjuntos(t.s.db, [org])).toBeGreaterThan(0);
    const tabla = await t.s.api('GET', '/api/datos/{tabla}', {
      ...{ as: t.admin, params: { tabla: 'adjuntos_habilitaciones' } },
    });
    expect(tabla.status).toBe(200);
    expect((await t.s.api('DELETE', '/api/habilitaciones/{id}', { as: t.ana, params: { id } })).status).toBe(200);
    expect(await bytesAdjuntos(t.s.db, [org])).toBe(0);
    expect(await t.mias()).toEqual([]);
  });
});
