import type { Env } from './env.ts';
import { medirConsumos } from './features/derechos/infra/http.ts';
import { revisarAvisos } from './features/notificaciones/infra/revisar.ts';
import { aplicarCambiosProgramados } from './features/organizaciones/infra/configuracion.ts';
import { generarCondicionales, generarPreventivas } from './features/preventivo/infra/generar.ts';
import { olvidarClaves } from './shared/repetidas.ts';

export interface Trabajo {
  nombre: string;
  run(env: Env): Promise<unknown>;
}

/** Lo que se hace en cada ejecución de la tarea programada (cada hora, ver wrangler.toml). */
export function trabajosProgramados(ahora: Date): Trabajo[] {
  const hoy = ahora.toISOString().slice(0, 10);
  return [
    { nombre: 'generar preventivas', run: (env) => generarPreventivas(env.DB, hoy) },
    { nombre: 'generar condicionales y predictivas', run: (env) => generarCondicionales(env.DB, hoy) },
    { nombre: 'revisar avisos', run: (env) => revisarAvisos(env.DB, hoy) },
    { nombre: 'aplicar cambios programados de la configuración', run: (env) => aplicarCambiosProgramados(env.DB, hoy) },
    { nombre: 'medir el consumo de las cuotas', run: (env) => medirConsumos(env.DB, hoy) },
    { nombre: 'olvidar las claves de peticiones', run: (env) => olvidarClaves(env.DB) },
  ];
}
