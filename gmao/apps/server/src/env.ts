import type { SesionAbierta, SessionUser } from './shared/user.ts';

/** Lo que Cloudflare entrega al Worker: enlaces (base de datos, archivos estáticos) y variables de `wrangler.toml`. */
export interface Env {
  ASSETS: Fetcher;
  /** Base de datos D1 con todos los datos. Sus tablas salen de `migrations/`. */
  DB: D1Database;
  /** '1': solo lectura (por ejemplo, al trasladar la base de datos). */
  MAINTENANCE?: string;
  /** Clave con la que se cifran los secretos guardados (ver shared/cifrado.ts). Se pone con `wrangler secret put`. */
  CLAVE_SECRETOS?: string;
  /** Versión desplegada, que pone Cloudflare. */
  CF_VERSION_METADATA?: { id: string };
}

/** Tipo de la aplicación Hono con su entorno, para compartirlo entre módulos. */
export interface AppEnv {
  Bindings: Env;
  Variables: {
    /** Quien hace la petición (o la persona que se está viendo en la «vista de usuario»). */
    user: SessionUser;
    /** La sesión con la que llega (una integración no tiene). */
    sesion?: SesionAbierta;
    /** En la «vista de usuario», el administrador que la está usando. */
    viewer?: SessionUser;
    /** Identificador de la petición, para unir los apuntes de auditoría de una misma operación. */
    correlacion?: string;
  };
}
