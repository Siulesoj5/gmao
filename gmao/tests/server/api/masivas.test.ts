import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * Operaciones en bloque: se simulan sin cambiar nada, se hacen con las mismas reglas que una a una y dicen qué ha
 * pasado con cada ficha. Lo que no es del ámbito de quien la pide no se toca.
 *
 * Norte con su administradora, dos técnicos y dos máquinas; Sur con su técnico y su máquina.
 */
async function preparar() {
  const s = createTestServer();
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const ana = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Ana Norte' });
  const t1 = await s.persona({ rol: 'tecnico', organizacion_id: norte, nombre: 'Técnico Uno' });
  const t2 = await s.persona({ rol: 'tecnico', organizacion_id: norte, nombre: 'Técnico Dos' });
  const tSur = await s.persona({ rol: 'tecnico', organizacion_id: sur, nombre: 'Técnico Sur' });
  const jefe = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Jefe Norte' });
  const m1 = await s.maquina({ codigo: 'N-1', nombre: 'Torno', organizacion_id: norte });
  const m2 = await s.maquina({ codigo: 'N-2', nombre: 'Fresadora', organizacion_id: norte });
  const mSur = await s.maquina({ codigo: 'S-1', nombre: 'Prensa', organizacion_id: sur });
  const nave = await s.db
    .prepare("INSERT INTO ubicaciones (nombre, organizacion_id) VALUES ('Nave 2', ?) RETURNING id")
    .bind(norte)
    .first<number>('id');
  const naveSur = await s.db
    .prepare("INSERT INTO ubicaciones (nombre, organizacion_id) VALUES ('Nave Sur', ?) RETURNING id")
    .bind(sur)
    .first<number>('id');
  return { s, norte, ana, t1, t2, tSur, jefe, m1, m2, mSur, nave: nave!, naveSur: naveSur! };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];
type Respuesta = {
  simulada: boolean;
  resumen: Record<string, number>;
  filas: { id: number; resultado: string; antes: string | null; despues: string | null; mensaje: string }[];
};
const masiva = async (s: S, as: PersonaDePrueba, body: Record<string, unknown>) => {
  const r = await s.request('POST', '/api/masivas', { as, body });
  return { status: r.status, datos: (await r.json()) as Respuesta & { error?: string } };
};
const activo = (s: S, id: number) =>
  s.db.prepare('SELECT activo FROM usuarios WHERE id = ?').bind(id).first<number>('activo');

describe('operaciones en bloque', () => {
  it('se simula sin cambiar nada, y lo de otra organización sale fuera del ámbito', async () => {
    const { s, ana, t1, t2, tSur } = await preparar();
    const { status, datos } = await masiva(s, ana, {
      operacion: 'personas.suspender',
      ids: [t1.id, t2.id, tSur.id, ana.id],
      motivo: 'Fin de la campaña',
    });
    expect(status).toBe(200);
    expect(datos.simulada).toBe(true);
    expect(datos.resumen).toEqual({ total: 4, cambian: 2, sin_cambio: 0, errores: 1, fuera: 1 });
    expect(datos.filas.map((f) => f.resultado)).toEqual(['cambia', 'cambia', 'fuera_de_ambito', 'error']);
    expect(datos.filas[0]).toMatchObject({ antes: 'con acceso', despues: 'sin acceso' });
    // Nada ha cambiado.
    expect(await activo(s, t1.id)).toBe(1);
    expect(await activo(s, tSur.id)).toBe(1);
  });

  it('al hacerla, cada ficha dice qué ha pasado, queda auditada y lo de fuera no se toca', async () => {
    const { s, ana, t1, t2, tSur } = await preparar();
    const { datos } = await masiva(s, ana, {
      operacion: 'personas.suspender',
      ids: [t1.id, t2.id, tSur.id],
      motivo: 'Fin de la campaña',
      simular: false,
    });
    expect(datos.simulada).toBe(false);
    expect(datos.filas.map((f) => f.resultado)).toEqual(['hecho', 'hecho', 'fuera_de_ambito']);
    expect(await activo(s, t1.id)).toBe(0);
    expect(await activo(s, t2.id)).toBe(0);
    expect(await activo(s, tSur.id)).toBe(1);
    // Un apunte por persona (con lo de antes y lo de después) y uno de la operación, unidos por la misma operación.
    const apuntes = await s.db
      .prepare(
        "SELECT accion, objeto, cambios, correlacion FROM auditoria WHERE accion IN ('usuario.cambio', 'masiva.hecha') ORDER BY id",
      )
      .all<{ accion: string; objeto: string; cambios: string; correlacion: string }>();
    expect(apuntes.results.map((a) => a.accion)).toEqual(['usuario.cambio', 'usuario.cambio', 'masiva.hecha']);
    expect(JSON.parse(apuntes.results[0]!.cambios)).toEqual([
      { campo: 'activo', nombre: 'Activa', antes: '1', despues: '0' },
    ]);
    expect(new Set(apuntes.results.map((a) => a.correlacion)).size).toBe(1);
    // Repetirla ya no cambia nada.
    const otra = await masiva(s, ana, { operacion: 'personas.suspender', ids: [t1.id], motivo: 'x', simular: false });
    expect(otra.datos.filas[0]!.resultado).toBe('sin_cambio');
  });

  it('en máquinas: criticidad y traslado con las reglas de siempre; una ubicación de otra planta no vale', async () => {
    const { s, ana, m1, m2, mSur, nave, naveSur } = await preparar();
    await s.db.prepare("UPDATE activos SET criticidad = 'A' WHERE id = ?").bind(m2).run();
    const crit = await masiva(s, ana, {
      operacion: 'activos.criticidad',
      ids: [m1, m2, mSur],
      valores: { criticidad: 'A' },
      simular: false,
    });
    expect(crit.datos.filas.map((f) => f.resultado)).toEqual(['hecho', 'sin_cambio', 'fuera_de_ambito']);
    expect(await s.db.prepare('SELECT criticidad FROM activos WHERE id = ?').bind(m1).first('criticidad')).toBe('A');
    expect(await s.db.prepare('SELECT criticidad FROM activos WHERE id = ?').bind(mSur).first('criticidad')).not.toBe(
      'A',
    );
    // Trasladar pide motivo, y la ubicación tiene que ser de aquí.
    expect(
      (await masiva(s, ana, { operacion: 'activos.trasladar', ids: [m1], valores: { ubicacion_id: nave } })).status,
    ).toBe(400);
    expect(
      (
        await masiva(s, ana, {
          operacion: 'activos.trasladar',
          ids: [m1],
          valores: { ubicacion_id: naveSur },
          motivo: 'x',
        })
      ).status,
    ).toBe(400);
    const tras = await masiva(s, ana, {
      operacion: 'activos.trasladar',
      ids: [m1, m2],
      valores: { ubicacion_id: nave },
      motivo: 'Reorganización de la nave',
      simular: false,
    });
    expect(tras.datos.resumen).toMatchObject({ cambian: 2, errores: 0 });
    expect(tras.datos.filas[0]).toMatchObject({ despues: 'Nave 2' });
    const fila = await s.db
      .prepare('SELECT ubicacion_id, nombre FROM activos WHERE id = ?')
      .bind(m1)
      .first<{ ubicacion_id: number; nombre: string }>();
    // Lo demás de la ficha sigue igual.
    expect(fila).toEqual({ ubicacion_id: nave, nombre: 'Torno' });
  });

  it('pide el permiso de la operación, ids que valgan y como mucho 200', async () => {
    const { s, ana, jefe, t1 } = await preparar();
    expect((await masiva(s, jefe, { operacion: 'personas.suspender', ids: [t1.id], motivo: 'x' })).status).toBe(403);
    expect((await masiva(s, ana, { operacion: 'borrar.todo', ids: [t1.id] })).status).toBe(400);
    expect((await masiva(s, ana, { operacion: 'personas.suspender', ids: [], motivo: 'x' })).status).toBe(400);
    expect((await masiva(s, ana, { operacion: 'personas.suspender', ids: [t1.id] })).status).toBe(400);
    expect((await masiva(s, ana, { operacion: 'personas.reactivar', ids: [-1] })).status).toBe(400);
    const muchas = Array.from({ length: 201 }, (_, i) => i + 1);
    expect((await masiva(s, ana, { operacion: 'personas.reactivar', ids: muchas })).status).toBe(400);
  });
});
