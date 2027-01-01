import type { Env } from './env.ts';
import { revisarPlazos } from './features/atencion/infra/plazos.ts';
import { revisarCopias } from './features/copias/infra/http.ts';
import { revisarExpedientes } from './features/expedientes/infra/http.ts';
import { revisarObservabilidad } from './features/observabilidad/infra/http.ts';
import { revisarVersion } from './features/version/infra/actualizaciones.ts';
import { apuntarCuotas } from './features/costes/infra/cargos.ts';
import { estrenarTarifas } from './features/costes/infra/tarifas-persona.ts';
import { medirConsumos } from './features/derechos/infra/http.ts';
import { prepararInformes } from './features/informes/infra/preparar.ts';
import { cerrarMeses } from './features/indicadores/infra/cierres.ts';
import { revisarAvisos } from './features/notificaciones/infra/revisar.ts';
import { aplicarCambiosProgramados } from './features/organizaciones/infra/configuracion.ts';
import { generarCondicionales, generarPreventivas } from './features/preventivo/infra/generar.ts';
import { ocurrenciaDe } from './features/tareas/domain/reglas.ts';
import { ejecutarTarea, olvidarEjecuciones } from './features/tareas/infra/ejecutar.ts';
import { olvidarClaves } from './shared/repetidas.ts';

export interface Trabajo {
  /** Con él se guardan sus ejecuciones: no se cambia. */
  id: string;
  nombre: string;
  /** Devuelve cuántas cosas ha hecho. Se puede repetir sin duplicar nada. */
  run(env: Env): Promise<number>;
}

/** Lo que se hace en cada ejecución de la tarea programada (cada hora, ver wrangler.toml). */
export function trabajosProgramados(ahora: Date): Trabajo[] {
  const hoy = ahora.toISOString().slice(0, 10);
  return [
    { id: 'preventivas', nombre: 'Generar preventivas', run: (env) => generarPreventivas(env.DB, hoy) },
    {
      id: 'condicionales',
      nombre: 'Generar condicionales y predictivas',
      run: (env) => generarCondicionales(env.DB, hoy),
    },
    {
      id: 'avisos',
      nombre: 'Revisar plazos y avisar',
      run: async (env) => (await revisarAvisos(env.DB, hoy)) + (await revisarPlazos(env.DB)),
    },
    {
      id: 'tarifas',
      nombre: 'Estrenar lo que cuesta la hora de cada persona',
      run: (env) => estrenarTarifas(env.DB, hoy),
    },
    { id: 'cuotas', nombre: 'Apuntar las cuotas de los contratos', run: (env) => apuntarCuotas(env.DB, hoy) },
    {
      id: 'configuracion',
      nombre: 'Aplicar cambios programados de la configuración',
      run: (env) => aplicarCambiosProgramados(env.DB, hoy),
    },
    { id: 'indicadores', nombre: 'Cerrar los indicadores del mes', run: (env) => cerrarMeses(env.DB, hoy) },
    {
      id: 'informes',
      nombre: 'Preparar los informes de los periodos acabados',
      run: (env) => prepararInformes(env.DB, hoy),
    },
    { id: 'consumos', nombre: 'Medir el consumo de las cuotas', run: (env) => medirConsumos(env.DB, hoy) },
    { id: 'copias', nombre: 'Revisar las copias de seguridad', run: (env) => revisarCopias(env.DB, ahora) },
    {
      id: 'expedientes',
      nombre: 'Avisar de los expedientes fuera de plazo',
      run: (env) => revisarExpedientes(env.DB, ahora),
    },
    {
      id: 'observabilidad',
      nombre: 'Medir la instalación y avisar si pasa de los umbrales',
      run: (env) => revisarObservabilidad(env.DB, ahora),
    },
    {
      id: 'version',
      nombre: 'Apuntar la versión instalada y dar por hechas las actualizaciones',
      run: (env) => revisarVersion(env, ahora),
    },
    {
      id: 'limpieza',
      nombre: 'Borrar registros temporales',
      run: async (env) => (await olvidarClaves(env.DB)) + (await olvidarEjecuciones(env.DB)),
    },
  ];
}

/** Ejecuta todas, cada una por su lado: que una falle no para a las demás. */
export const ejecutarProgramados = (env: Env, programada: Date): Promise<unknown>[] =>
  trabajosProgramados(programada).map((t) =>
    ejecutarTarea(env.DB, { ...t, run: () => t.run(env) }, ocurrenciaDe(programada)).catch((err: unknown) =>
      console.error(`No se ha podido apuntar «${t.nombre}»`, err),
    ),
  );
