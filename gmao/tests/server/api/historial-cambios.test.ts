import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * Historial de cambios con lo de antes y lo de después, y comparación de dos versiones. Norte tiene un torno; su
 * administradora cambia la ficha dos veces. Otro administrador de Norte, con un rol propio sin `costes.ver`, ve el
 * historial pero no los valores del número de serie, que está restringido.
 */
async function preparar() {
  const s = createTestServer();
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const ana = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Ana Norte' });
  const otro = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Otro Norte' });
  const adminSur = await s.persona({ rol: 'administrador', organizacion_id: sur, nombre: 'Admin Sur' });
  const tec = await s.persona({ rol: 'tecnico', organizacion_id: norte, nombre: 'Técnico Norte' });
  const rol = await s.request('POST', '/api/roles', {
    as: ana,
    body: {
      nombre: 'Administración sin costes',
      plantilla: 'administrador',
      cambios: [{ permiso: 'costes.ver', concedido: false }],
    },
  });
  const rolId = ((await rol.json()) as { id: number }).id;
  expect(
    (await s.request('PATCH', `/api/usuarios/${otro.id}`, { as: ana, body: { rol_propio_id: rolId } })).status,
  ).toBe(200);
  expect(
    (
      await s.request('PUT', '/api/restricciones/activos/numero_serie', {
        as: ana,
        body: { ver: 'costes.ver', motivo: 'Lo pide el seguro' },
      })
    ).status,
  ).toBe(200);
  const torno = await s.maquina({ codigo: 'TOR-N', nombre: 'Torno', organizacion_id: norte });
  await s.db.prepare("UPDATE activos SET numero_serie = 'SN-1' WHERE id = ?").bind(torno).run();
  return { s, norte, ana, otro, adminSur, tec, torno };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

const guardar = async (s: S, as: PersonaDePrueba, id: number, cambios: Record<string, unknown>) => {
  const { data: f } = await s.api('GET', '/api/activos/{id}', { as, params: { id } });
  return s.request('PUT', `/api/activos/${id}`, {
    as,
    body: {
      codigo: f.codigo,
      nombre: f.nombre,
      clase_id: f.clase_id,
      criticidad: f.criticidad,
      estado: f.estado,
      numero_serie: f.numero_serie,
      version: f.version,
      ...cambios,
    },
  });
};
const historial = (s: S, as: PersonaDePrueba, org: number, objeto: string, query: Record<string, number> = {}) =>
  s.request(
    'GET',
    `/api/organizaciones/${org}/auditoria/historial?${new URLSearchParams({ objeto, ...Object.fromEntries(Object.entries(query).map(([k, v]) => [k, String(v)])) })}`,
    { as },
  );

describe('historial de cambios', () => {
  it('apunta lo de antes y lo de después de cada campo, y compara dos versiones', async () => {
    const { s, norte, ana, torno } = await preparar();
    expect((await guardar(s, ana, torno, { nombre: 'Torno CNC', numero_serie: 'SN-2' })).status).toBe(200);
    expect((await guardar(s, ana, torno, { nombre: 'Torno CNC 2', notas: 'Revisado' })).status).toBe(200);
    const r = await historial(s, ana, norte, `activo:${torno}`);
    expect(r.status).toBe(200);
    const { versiones } = (await r.json()) as { versiones: { id: number; usuario: string; cambios: unknown[] }[] };
    expect(versiones).toHaveLength(2);
    // Lo más nuevo primero.
    expect(versiones[0]).toMatchObject({
      usuario: 'Ana Norte',
      cambios: [
        { campo: 'nombre', antes: 'Torno CNC', despues: 'Torno CNC 2', oculto: false },
        { campo: 'notas', antes: null, despues: 'Revisado', oculto: false },
      ],
    });
    expect(versiones[1]!.cambios).toEqual([
      { campo: 'nombre', nombre: 'Nombre', antes: 'Torno', despues: 'Torno CNC', oculto: false },
      { campo: 'numero_serie', nombre: 'Número de serie', antes: 'SN-1', despues: 'SN-2', oculto: false },
    ]);
    // Comparar la primera con la segunda: el nombre y las notas cambian; el número de serie, no.
    const [nueva, vieja] = versiones.map((v) => v.id) as [number, number];
    const cmp = await historial(s, ana, norte, `activo:${torno}`, { a: vieja, b: nueva });
    expect(((await cmp.json()) as { comparacion: unknown[] }).comparacion).toEqual([
      { campo: 'nombre', nombre: 'Nombre', en_a: 'Torno CNC', en_b: 'Torno CNC 2', distinto: true, oculto: false },
      { campo: 'numero_serie', nombre: 'Número de serie', en_a: 'SN-2', en_b: 'SN-2', distinto: false, oculto: false },
      { campo: 'notas', nombre: 'Notas', en_a: null, en_b: 'Revisado', distinto: true, oculto: false },
    ]);
    // Y en la lista de la auditoría, con su filtro por objeto.
    const { data } = await s.api('GET', '/api/organizaciones/{id}/auditoria', {
      as: ana,
      params: { id: norte },
      query: { objeto: `activo:${torno}` },
    });
    expect(data.map((x) => x.accion)).toEqual(['activo.cambio', 'activo.cambio']);
    expect(data[0]!.cambios).toHaveLength(2);
  });

  it('quien no puede ver un campo restringido ve que cambió, pero no sus valores', async () => {
    const { s, norte, ana, otro, torno } = await preparar();
    await guardar(s, ana, torno, { nombre: 'Torno CNC', numero_serie: 'SN-2' });
    await guardar(s, ana, torno, { numero_serie: 'SN-3' });
    const { versiones } = (await (await historial(s, otro, norte, `activo:${torno}`)).json()) as {
      versiones: {
        id: number;
        cambios: { campo: string; antes: string | null; despues: string | null; oculto: boolean }[];
      }[];
    };
    const serie = versiones.flatMap((v) => v.cambios).filter((c) => c.campo === 'numero_serie');
    expect(serie).toEqual([
      expect.objectContaining({ antes: null, despues: null, oculto: true }),
      expect.objectContaining({ antes: null, despues: null, oculto: true }),
    ]);
    expect(JSON.stringify(versiones)).not.toContain('SN-');
    const [nueva, vieja] = versiones.map((v) => v.id) as [number, number];
    const cmp = (await (await historial(s, otro, norte, `activo:${torno}`, { a: vieja, b: nueva })).json()) as {
      comparacion: { campo: string; oculto: boolean; en_a: string | null }[];
    };
    expect(cmp.comparacion.find((c) => c.campo === 'numero_serie')).toMatchObject({ oculto: true, en_a: null });
    expect(JSON.stringify(cmp)).not.toContain('SN-');
  });

  it('solo quien puede ver la auditoría de la organización; una versión de otra cosa no se compara', async () => {
    const { s, norte, ana, adminSur, tec, torno } = await preparar();
    await guardar(s, ana, torno, { nombre: 'Torno CNC' });
    expect((await historial(s, adminSur, norte, `activo:${torno}`)).status).toBe(404);
    expect((await historial(s, tec, norte, `activo:${torno}`)).status).toBe(404);
    const { versiones } = (await (await historial(s, ana, norte, `activo:${torno}`)).json()) as {
      versiones: { id: number }[];
    };
    expect((await historial(s, ana, norte, `activo:${torno}`, { a: versiones[0]!.id })).status).toBe(400);
    expect((await historial(s, ana, norte, `activo:${torno}`, { a: versiones[0]!.id, b: 999999 })).status).toBe(404);
  });

  it('también en personas, organizaciones y tablas maestras', async () => {
    const { s, norte, ana, tec } = await preparar();
    expect(
      (await s.request('PATCH', `/api/usuarios/${tec.id}`, { as: ana, body: { puesto: 'Turno de noche' } })).status,
    ).toBe(200);
    const persona = (await (await historial(s, ana, norte, `usuario:${tec.id}`)).json()) as {
      versiones: { cambios: unknown[] }[];
    };
    expect(persona.versiones[0]!.cambios).toEqual([
      { campo: 'puesto', nombre: 'Puesto', antes: null, despues: 'Turno de noche', oculto: false },
    ]);
    const org = (await s.db
      .prepare('SELECT nivel, version FROM organizaciones WHERE id = ?')
      .bind(norte)
      .first<{ nivel: string; version: number }>())!;
    expect(
      (
        await s.request('PUT', `/api/organizaciones/${norte}`, {
          as: ana,
          body: { nombre: 'Planta Norte (Vigo)', nivel: org.nivel, version: org.version },
        })
      ).status,
    ).toBe(200);
    const o = (await (await historial(s, ana, norte, `organizacion:${norte}`)).json()) as {
      versiones: { cambios: unknown[] }[];
    };
    expect(o.versiones[0]!.cambios).toEqual([
      { campo: 'nombre', nombre: 'Nombre', antes: 'Planta Norte', despues: 'Planta Norte (Vigo)', oculto: false },
    ]);
  });
});
