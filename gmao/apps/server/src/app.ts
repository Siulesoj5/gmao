import { Hono } from 'hono';
import type { AppEnv } from './env.ts';
import { activos } from './features/activos/infra/http.ts';
import { acerca, ajustes } from './features/ajustes/infra/http.ts';
import { indicadores } from './features/indicadores/infra/http.ts';
import { ordenes } from './features/ordenes/infra/http.ts';
import { planes } from './features/preventivo/infra/http.ts';
import { salud } from './features/salud/infra/http.ts';
import { sesion } from './features/sesion/infra/http.ts';
import { requireSession } from './features/sesion/infra/sesion.ts';
import { taxonomia } from './features/taxonomia/infra/http.ts';
import { asignables } from './features/usuarios/infra/http-asignables.ts';
import { usuarios } from './features/usuarios/infra/http-usuarios.ts';
import { yo } from './features/usuarios/infra/http-yo.ts';
import { handleError, notFound } from './shared/errors.ts';
import { maintenance, sameOrigin, securityHeaders } from './shared/security.ts';

/**
 * La API entera. Cada funcionalidad vive en `features/<nombre>/` y se monta aquí.
 * Se exporta aparte de `index.ts` para que las pruebas la llamen sin arrancar Cloudflare.
 * El orden importa: cabeceras, mantenimiento, origen y sesión van antes que cualquier ruta.
 */
export function createApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use('*', securityHeaders);
  app.use('/api/*', maintenance, sameOrigin, requireSession);

  app.route('/api/salud', salud);
  app.route('/api/acerca', acerca);
  app.route('/api', sesion);
  app.route('/api', yo);
  app.route('/api/usuarios', usuarios);
  app.route('/api/asignables', asignables);
  app.route('/api/ajustes', ajustes);
  app.route('/api/taxonomia', taxonomia);
  app.route('/api/activos', activos);
  app.route('/api/ordenes', ordenes);
  app.route('/api/planes', planes);
  app.route('/api/indicadores', indicadores);

  app.all('/api/*', notFound);
  app.onError(handleError);
  return app;
}
