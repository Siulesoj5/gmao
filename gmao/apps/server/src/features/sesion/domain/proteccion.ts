import type { ContextoPersona, PersonaSesion } from '../../../shared/user.ts';

/**
 * Reglas del segundo factor, de la confirmación reciente y de la inactividad, sin base de datos.
 */

/** Cuánto vale haber confirmado que se es quien se dice (al entrar o al pedirlo de nuevo). */
export const MINUTOS_VERIFICADA = 10;
/** La actividad se apunta como mucho cada minuto, para no escribir en cada petición. */
export const APUNTAR_ACTIVIDAD_MS = 60_000;

/**
 * Lo que da o quita acceso, cambia la seguridad o copia datos reales: hace falta haber confirmado la identidad hace
 * poco, aunque la sesión esté abierta. Así, una sesión olvidada en un ordenador no basta para hacerse con el programa.
 */
const SENSIBLES: readonly [metodo: string, ruta: RegExp][] = [
  ['POST', /^\/api\/usuarios$/],
  ['PATCH', /^\/api\/usuarios\/\d+$/],
  ['PUT', /^\/api\/usuarios\/\d+\/(permisos|activos)$/],
  ['POST', /^\/api\/usuarios\/\d+\/(contrasena|estado|baja|relacion\/baja|segundo-factor\/restablecer)$/],
  ['POST', /^\/api\/invitaciones$/],
  ['POST', /^\/api\/cuentas-tecnicas(\/\d+\/rotar)?$/],
  ['POST', /^\/api\/delegaciones$/],
  ['POST', /^\/api\/soporte\/solicitudes\/\d+\/resolver$/],
  ['POST', /^\/api\/emergencia$/],
  ['PUT', /^\/api\/organizaciones\/\d+\/(administradores|emergencia\/personas\/\d+)$/],
  ['POST', /^\/api\/organizaciones\/\d+\/(estado|entornos-prueba|derechos)$/],
  ['PUT', /^\/api\/organizaciones\/\d+\/configuracion$/],
  ['POST', /^\/api\/organizaciones\/\d+\/configuracion\/versiones\/\d+\/restaurar$/],
  ['POST', /^\/api\/organizaciones\/\d+\/configuracion\/cambios\/\d+\/aprobar$/],
  ['POST', /^\/api\/organizaciones\/\d+\/configuracion\/plantillas\/\d+\/aplicar$/],
  ['POST', /^\/api\/yo\/segundo-factor\/codigos$/],
  ['DELETE', /^\/api\/yo\/segundo-factor$/],
];
export const esSensible = (metodo: string, ruta: string): boolean => {
  // Hono atiende igual la ruta con una barra al final.
  const limpia = ruta.replace(/\/+$/, '');
  return SENSIBLES.some(([m, r]) => m === metodo && r.test(limpia));
};

/**
 * ¿Tiene que usar segundo factor? Siempre quien administra (la plataforma, el soporte, una organización o a sus
 * personas) o puede activar un acceso de emergencia; los demás, si lo pide su organización. Las integraciones entran con su credencial.
 */
export function segundoFactorObligatorio(
  p: Pick<PersonaSesion, 'rol' | 'tecnica'>,
  c: Pick<ContextoPersona, 'administra' | 'permisos' | 'seguridad' | 'emergencia'>,
): boolean {
  if (p.tecnica) return false;
  return (
    p.rol === 'administrador' ||
    p.rol === 'plataforma' ||
    p.rol === 'soporte' ||
    c.administra.length > 0 ||
    c.emergencia.en_alguna ||
    c.permisos.includes('usuarios.gestionar') ||
    c.seguridad.segundo_factor_para_todos
  );
}

export type EstadoSegundoFactor = 'no_usa' | 'por_configurar' | 'pendiente' | 'activo';

/**
 * - `pendiente`: ha puesto la contraseña y falta el código.
 * - `por_configurar`: es obligatorio y aún no lo tiene.
 */
export function estadoSegundoFactor(x: {
  configurado: boolean;
  comprobado: boolean;
  obligatorio: boolean;
}): EstadoSegundoFactor {
  if (x.configurado) return x.comprobado ? 'activo' : 'pendiente';
  return x.obligatorio ? 'por_configurar' : 'no_usa';
}

/** Lo que se puede hacer mientras falta el código o falta configurarlo. */
const CON_PENDIENTE = new Set(['/api/yo', '/api/entrar/segundo-factor', '/api/salir']);
const POR_CONFIGURAR = new Set([
  '/api/yo',
  '/api/yo/contrasena',
  '/api/yo/segundo-factor',
  '/api/yo/segundo-factor/preparar',
  '/api/yo/segundo-factor/confirmar',
  '/api/salir',
]);
export function permitidaSinSegundoFactor(estado: EstadoSegundoFactor, ruta: string): boolean {
  if (estado === 'pendiente') return CON_PENDIENTE.has(ruta);
  if (estado === 'por_configurar') return POR_CONFIGURAR.has(ruta);
  return true;
}

const aMs = (sello: string): number => Date.parse(`${sello.replace(' ', 'T')}Z`);

/** ¿Confirmó su identidad hace menos de `MINUTOS_VERIFICADA`? */
export const verificadaHacePoco = (verificada: string | null, ahora: number): boolean =>
  verificada !== null && ahora - aMs(verificada) < MINUTOS_VERIFICADA * 60_000;

/** ¿Ha caducado por no usarse? Las sesiones de antes de apuntar la actividad empiezan a contar ahora. */
export const caducadaPorInactividad = (ultima: string | null, minutos: number, ahora: number): boolean =>
  ultima !== null && ahora - aMs(ultima) >= minutos * 60_000;

/** La pantalla pregunta sola por los avisos cada minuto: eso no es que la persona esté delante. */
export const cuentaComoActividad = (metodo: string, ruta: string): boolean =>
  !(metodo === 'GET' && ruta === '/api/notificaciones');

export const tocaApuntarActividad = (ultima: string | null, ahora: number): boolean =>
  ultima === null || ahora - aMs(ultima) >= APUNTAR_ACTIVIDAD_MS;
