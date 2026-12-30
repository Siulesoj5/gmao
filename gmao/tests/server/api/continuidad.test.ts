import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

type S = ReturnType<typeof createTestServer>;

async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const servicio = await s.api('POST', '/api/continuidad/servicios', {
    as: admin,
    body: {
      nombre: 'Órdenes de trabajo',
      criticidad: 'alta',
      prioridad: 1,
      rpo_horas: 24,
      rto_horas: 4,
      responsable_id: admin.id,
      comunicaciones: 'Jefes de turno por teléfono',
      procedimiento: 'Restaurar la última copia en una base nueva y desplegar apuntando a ella.',
    },
  });
  expect(servicio.status).toBe(201);
  return { s, admin, servicio: servicio.data.id };
}
const simulaciones = (s: S) => s.db.prepare('SELECT COUNT(*) AS n FROM simulaciones_recuperacion').first<number>('n');

describe('plan de continuidad', () => {
  it('un simulacro registra su secuencia y lo compara con los objetivos', async () => {
    const { s, admin, servicio } = await preparar();
    const r = await s.api('POST', '/api/continuidad/simulaciones', {
      as: admin,
      body: {
        servicio_id: servicio,
        tipo: 'simulacro',
        inicio: '2026-12-29 10:00',
        fin: '2026-12-29 15:00',
        perdida_horas: 12,
        datos_utilizables: true,
        pasos: [
          { paso: 'Avisar a los jefes de turno', hora: '2026-12-29 10:00', resultado: 'bien' },
          { paso: 'Restaurar la copia', hora: '2026-12-29 12:00', resultado: 'bien' },
          { paso: 'Comprobar las órdenes abiertas', hora: '2026-12-29 15:00', resultado: 'bien' },
        ],
        conclusiones: 'La restauración tarda más de lo previsto.',
      },
    });
    expect(r.status).toBe(201);
    // De 10:00 a 15:00 son 5 h y el objetivo son 4 h.
    expect(r.data).toMatchObject({
      resultado: 'no_cumple',
      duracion_horas: 5,
      incumple: ['Se tardó 5 h en recuperar y el objetivo es 4 h'],
    });
    const plan = await s.api('GET', '/api/continuidad', { as: admin });
    expect(plan.data.servicios[0]).toMatchObject({ nombre: 'Órdenes de trabajo', ultimo_resultado: 'no_cumple' });
    expect(plan.data.simulaciones[0]!.pasos.map((p) => p.paso)).toEqual([
      'Avisar a los jefes de turno',
      'Restaurar la copia',
      'Comprobar las órdenes abiertas',
    ]);
    const audit = await s.db
      .prepare("SELECT detalle FROM auditoria WHERE accion = 'continuidad.simulacion'")
      .first<string>('detalle');
    expect(audit).toBe('Simulacro de «Órdenes de trabajo»: no cumple (12 h perdidas, 5 h)');
    // No se cambian ni se borran.
    await expect(s.db.prepare('DELETE FROM simulaciones_recuperacion').run()).rejects.toThrow('no se borran');
    await expect(s.db.prepare("UPDATE simulaciones_recuperacion SET resultado = 'cumple'").run()).rejects.toThrow(
      'no se cambian',
    );
  });

  it('un ensayo de restauración toma lo medido del programa de copias', async () => {
    const { s, admin, servicio } = await preparar();
    const cuenta = await s.api('POST', '/api/cuentas-tecnicas', {
      as: admin,
      body: { nombre: 'Copias', finalidad: 'Informar de las copias', rol: 'administrador', responsable_id: admin.id },
    });
    const headers = { authorization: `Bearer ${cuenta.data.credencial}` };
    const informe = await s.request('POST', '/api/v1/copias/registro', {
      headers,
      body: {
        operacion: 'restaurar',
        resultado: 'bien',
        copia: 'gmao-2026-12-29.gmaocopia',
        entorno: 'produccion',
        segundos: 5400,
        horas_copia: 30,
      },
    });
    expect(informe.status).toBe(201);
    const { id: restauracion } = (await informe.json()) as { id: number };
    const plan = await s.api('GET', '/api/continuidad', { as: admin });
    expect(plan.data.restauraciones).toHaveLength(1);
    const body = { servicio_id: servicio, tipo: 'ensayo_restauracion' as const, copia_registro_id: restauracion };
    const r = await s.api('POST', '/api/continuidad/simulaciones', { as: admin, body });
    // 5400 s son 1,5 h (dentro de las 4 h); la copia tenía 30 h y el objetivo son 24 h.
    expect(r.data).toMatchObject({
      resultado: 'no_cumple',
      duracion_horas: 1.5,
      incumple: ['Se perderían 30 h de datos y el objetivo es 24 h'],
    });
    expect((await s.request('POST', '/api/continuidad/simulaciones', { as: admin, body })).status).toBe(409);
    expect((await s.api('GET', '/api/continuidad', { as: admin })).data.restauraciones).toEqual([]);
  });

  it('rechaza lo que no vale y quien no gestiona los ajustes no entra', async () => {
    const { s, admin, servicio } = await preparar();
    const base = {
      servicio_id: servicio,
      tipo: 'simulacro',
      inicio: '2026-12-29 10:00',
      fin: '2026-12-29 11:00',
      perdida_horas: 1,
      datos_utilizables: true,
      pasos: [{ paso: 'Restaurar', hora: '2026-12-29 10:30', resultado: 'bien' }],
    };
    for (const malo of [
      { ...base, fin: '2026-12-29 09:00' },
      { ...base, fin: '2099-01-01 10:00' },
      { ...base, datos_utilizables: undefined },
      { ...base, pasos: [] },
      { ...base, servicio_id: 999 },
      { ...base, tipo: 'ensayo_restauracion', copia_registro_id: 999 },
    ])
      expect((await s.request('POST', '/api/continuidad/simulaciones', { as: admin, body: malo })).status).toBe(400);
    expect(await simulaciones(s)).toBe(0);
    const tecnica = await s.persona({ rol: 'tecnico' });
    expect(
      (
        await s.request('POST', '/api/continuidad/servicios', {
          as: admin,
          body: {
            nombre: 'Otro',
            criticidad: 'media',
            prioridad: 2,
            rpo_horas: 0,
            rto_horas: 4,
            responsable_id: admin.id,
          },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await s.request('POST', '/api/continuidad/servicios', {
          as: admin,
          body: {
            nombre: 'Órdenes de trabajo',
            criticidad: 'media',
            prioridad: 2,
            rpo_horas: 1,
            rto_horas: 4,
            responsable_id: admin.id,
          },
        })
      ).status,
    ).toBe(409);
    expect((await s.request('GET', '/api/continuidad', { as: tecnica })).status).toBe(403);
    // Retirar un servicio: deja de admitir simulaciones.
    const retirar = await s.api('POST', '/api/continuidad/servicios/{id}', {
      as: admin,
      params: { id: servicio },
      body: {
        nombre: 'Órdenes de trabajo',
        criticidad: 'alta',
        prioridad: 1,
        rpo_horas: 24,
        rto_horas: 4,
        responsable_id: admin.id,
        activo: false,
      },
    });
    expect(retirar.status).toBe(200);
    expect((await s.request('POST', '/api/continuidad/simulaciones', { as: admin, body: base })).status).toBe(400);
  });
});
