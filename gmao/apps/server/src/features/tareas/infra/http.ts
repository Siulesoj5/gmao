import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { trabajosProgramados } from '../../../scheduled.ts';
import { conPermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { estadoTarea } from '../domain/reglas.ts';
import { ejecutarTarea } from './ejecutar.ts';

/**
 * Las tareas automáticas: cómo fue la última vez y volver a intentarlas. Son de toda la instalación, así que las ve
 * quien gestiona los ajustes generales. Se monta en /api/tareas-automaticas.
 */
export const tareas = new Hono<AppEnv>();
tareas.use('*', conPermiso('ajustes.gestionar'));

interface Fila {
  tarea: string;
  estado: 'en_curso' | 'bien' | 'error';
  inicio: string;
  duracion_ms: number | null;
  hechas: number | null;
  error: string;
  ultima_buena: string | null;
  fallos: number;
}

tareas.get('/', async (c) => {
  const ahora = new Date();
  const { results } = await c.env.DB.prepare(
    `WITH buenas AS (SELECT tarea, MAX(inicio) AS inicio FROM tareas_ejecuciones WHERE estado = 'bien' GROUP BY tarea)
     SELECT e.tarea, e.estado, MAX(e.inicio) AS inicio, e.duracion_ms, e.hechas, e.error, b.inicio AS ultima_buena,
       (SELECT COUNT(*) FROM tareas_ejecuciones f WHERE f.tarea = e.tarea AND f.estado = 'error'
          AND f.inicio > COALESCE(b.inicio, '')) AS fallos
     FROM tareas_ejecuciones e LEFT JOIN buenas b ON b.tarea = e.tarea GROUP BY e.tarea`,
  ).all<Fila>();
  return reply<'getTareasAutomaticas'>(
    c,
    trabajosProgramados(ahora).map((t) => {
      const f = results.find((x) => x.tarea === t.id) ?? null;
      return {
        id: t.id,
        nombre: t.nombre,
        estado: estadoTarea(f, ahora.getTime()),
        ultima: f?.inicio ?? null,
        ultima_buena: f?.ultima_buena ?? null,
        duracion_ms: f?.duracion_ms ?? null,
        hechas: f?.hechas ?? null,
        fallos_seguidos: f?.fallos ?? 0,
        error: f?.error ?? '',
      };
    }),
  );
});

tareas.post('/:tarea/ejecutar', async (c) => {
  const ahora = new Date();
  const t = trabajosProgramados(ahora).find((x) => x.id === c.req.param('tarea'));
  if (!t) return fail(404, 'Esa tarea no existe');
  await auditar(c, { accion: 'tarea.ejecutada', modulo: 'ajustes', objeto: `tarea:${t.id}` }).run();
  const resultado = await ejecutarTarea(c.env.DB, { ...t, run: () => t.run(c.env) }, `manual:${ahora.toISOString()}`, {
    pedidaPor: c.get('user').id,
    pausa: 500,
  });
  if (resultado === 'omitida') return fail(409, 'Esa tarea ya se está ejecutando: espera a que acabe');
  return reply<'postTareasAutomaticasByTareaEjecutar'>(c, { ok: resultado === 'bien' });
});
