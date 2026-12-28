import { createApp } from './app.ts';
import type { Env } from './env.ts';
import { ejecutarProgramados } from './scheduled.ts';

const app = createApp();

/** Punto de entrada del Worker: peticiones (fetch) y tareas programadas (cron, cada hora en wrangler.toml). */
export default {
  fetch: (request, env, ctx) => app.fetch(request, env, ctx),
  scheduled(event, env, ctx) {
    if (env.MAINTENANCE === '1') return;
    for (const p of ejecutarProgramados(env, new Date(event.scheduledTime))) ctx.waitUntil(p);
  },
} satisfies ExportedHandler<Env>;
