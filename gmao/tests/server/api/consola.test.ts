import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * La consola de administración: dos administradores con ámbitos distintos ven partes, acciones y datos distintos.
 *
 * Central (1) con su administradora; Norte con su administrador, un técnico y una solicitud de soporte; Sur con su
 * administradora y dos técnicos. En Norte hay además quien solo gestiona personas (un rol propio de responsable con
 * `usuarios.gestionar`).
 */
async function preparar() {
  const s = createTestServer();
  const central = await s.persona({ rol: 'administrador', nombre: 'Admin central' });
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const adminNorte = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const adminSur = await s.persona({ rol: 'administrador', organizacion_id: sur, nombre: 'Admin Sur' });
  await s.persona({ rol: 'tecnico', organizacion_id: norte, nombre: 'Técnico Norte' });
  await s.persona({ rol: 'tecnico', organizacion_id: sur, nombre: 'Técnico Sur 1' });
  await s.persona({ rol: 'tecnico', organizacion_id: sur, nombre: 'Técnico Sur 2' });
  const tecnico = await s.persona({ rol: 'tecnico', organizacion_id: norte, nombre: 'Otro técnico' });
  const soporte = await s.persona({ rol: 'soporte', nombre: 'Soporte' });
  await s.db
    .prepare("INSERT INTO accesos_soporte (organizacion_id, usuario_id, motivo, horas) VALUES (?, ?, 'Un fallo', 2)")
    .bind(norte, soporte.id)
    .run();
  return { s, central, norte, sur, adminNorte, adminSur, tecnico };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];
const consola = async (s: S, as: PersonaDePrueba) => (await s.api('GET', '/api/consola', { as })).data;
const parte = (c: Awaited<ReturnType<typeof consola>>, clave: string) => c.partes.find((p) => p.clave === clave);

describe('consola de administración', () => {
  it('dos administradores de plantas distintas ven los datos de la suya', async () => {
    const { s, adminNorte, adminSur } = await preparar();
    const n = await consola(s, adminNorte);
    const sur = await consola(s, adminSur);
    expect(n.organizacion).toBe('Planta Norte');
    // Norte: su administrador y dos técnicos. Sur: su administradora y dos técnicos.
    expect(parte(n, 'identidades')!.resumen).toBe('3 personas, 0 invitaciones pendientes');
    expect(parte(sur, 'identidades')!.resumen).toBe('3 personas, 0 invitaciones pendientes');
    // La solicitud de soporte es de Norte: Sur no la ve.
    expect(parte(n, 'soporte')!.resumen).toBe('1 solicitud por resolver');
    expect(parte(sur, 'soporte')!.resumen).toBe('0 solicitudes por resolver');
  });

  it('la central ve más partes y acciones que una planta', async () => {
    const { s, central, adminNorte } = await preparar();
    const c = await consola(s, central);
    const n = await consola(s, adminNorte);
    // Solo la central cambia el derecho de uso y los ajustes de la instalación.
    expect(parte(c, 'derechos')!.acciones.map((a) => a.clave)).toEqual(['ver', 'cambiar']);
    expect(parte(n, 'derechos')!.acciones.map((a) => a.clave)).toEqual(['ver']);
    expect(parte(n, 'derechos')!.resumen).toBe('Solo lectura');
    expect(parte(c, 'copias')).toBeDefined();
    expect(parte(n, 'copias')).toBeUndefined();
    expect(parte(c, 'configuracion')!.acciones.map((a) => a.clave)).toEqual(['modulos', 'instalacion']);
    expect(parte(n, 'configuracion')!.acciones.map((a) => a.clave)).toEqual(['modulos']);
    // La central administra las tres organizaciones; Norte, la suya.
    expect(parte(c, 'organizaciones')!.resumen).toBe('3 organizaciones administradas');
    expect(parte(n, 'organizaciones')!.resumen).toBe('1 organización administrada');
  });

  it('quien solo gestiona personas ve solo eso; quien no administra nada no ve ninguna parte', async () => {
    const { s, adminNorte, norte, tecnico } = await preparar();
    const rol = await s.request('POST', '/api/roles', {
      as: adminNorte,
      body: {
        nombre: 'Personal',
        plantilla: 'responsable',
        cambios: [{ permiso: 'usuarios.gestionar', concedido: true }],
      },
    });
    const jefa = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Jefa de personal' });
    await s.request('PATCH', `/api/usuarios/${jefa.id}`, {
      as: adminNorte,
      body: { rol_propio_id: ((await rol.json()) as { id: number }).id },
    });
    await s.conSegundoFactor(jefa.id);
    const j = await consola(s, jefa);
    expect(j.partes.map((p) => p.clave)).toEqual(['identidades', 'roles', 'integraciones']);
    expect((await consola(s, tecnico)).partes).toEqual([]);
  });
});
