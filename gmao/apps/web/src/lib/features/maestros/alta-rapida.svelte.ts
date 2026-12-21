import { resolve } from '$app/paths';
import type { Permiso, Sesion } from '#lib/features/sesion/sesion.svelte.ts';
import type { Creador } from '#lib/ui/menu.svelte.ts';
import { olvidarLista, QUE_ES } from './listas.ts';
import { type QueAlta, type TablaDeLista, tablaDe } from './tablas.ts';

/**
 * Dar de alta lo que falta en una lista sin salir del formulario en el que se está. La ventana es
 * `AltaRapida.svelte`; quien la abre espera a que se guarde (o a que se cancele) y elige lo nuevo.
 */
/** Lo que se ha añadido, o lo que ya existía y se ha elegido en su lugar. */
export interface Anadido {
  id: number;
  codigo: string;
  nombre: string;
}

const QUE: Record<Exclude<QueAlta['tipo'], 'maestro'>, string> = {
  ubicacion: 'una ubicación',
  proveedor: 'un proveedor',
  clase: 'una clase de equipo',
  elemento: 'un elemento',
  repuesto: 'un repuesto',
};
const PERMISO: Record<QueAlta['tipo'], Permiso> = {
  maestro: 'catalogos.gestionar',
  ubicacion: 'maestros.gestionar',
  proveedor: 'catalogos.gestionar',
  clase: 'catalogos.gestionar',
  elemento: 'catalogos.gestionar',
  repuesto: 'almacen.gestionar',
};

export const nombreDe = (q: QueAlta): string => (q.tipo === 'maestro' ? QUE_ES[q.lista] : QUE[q.tipo]);

/** La dirección de la tabla, con la base de la aplicación delante. */
export const direccionDe = (t: TablaDeLista): string => resolve(t.ruta) + t.busca;

/** Abre la tabla en otra pestaña, para no perder el formulario, y al volver relee la lista por si ha cambiado. */
export function abrirTabla(direccion: string, alVolver?: () => unknown): void {
  window.open(direccion, '_blank', 'noopener');
  if (alVolver) window.addEventListener('focus', () => void alVolver(), { once: true });
}

class AltaRapida {
  abierta = $state.raw<{ que: QueAlta; texto: string; volver: Element | null } | null>(null);
  private resolver: ((r: Anadido | null) => void) | null = null;

  pedir(que: QueAlta, texto: string): Promise<Anadido | null> {
    this.cerrar(null);
    this.abierta = { que, texto, volver: document.activeElement };
    return new Promise((r) => (this.resolver = r));
  }

  cerrar(r: Anadido | null): void {
    const volver = this.abierta?.volver;
    this.abierta = null;
    this.resolver?.(r);
    this.resolver = null;
    if (volver instanceof HTMLElement) volver.focus({ preventScroll: true });
  }
}
export const altaRapida = new AltaRapida();

/** La opción «Añadir…» de un desplegable: abre la ventana y, con lo nuevo ya guardado, llama a `alAnadir`. */
export function creadorPara(
  sesion: Sesion,
  que: QueAlta,
  alAnadir: (x: Anadido) => unknown,
  recargar: () => unknown,
): Creador {
  const tabla = tablaDe(sesion, que);
  return {
    tabla: tabla
      ? {
          texto: `Abrir ${tabla.nombre}`,
          hacer: () =>
            abrirTabla(direccionDe(tabla), () => {
              if (que.tipo === 'maestro') olvidarLista(que.lista);
              return recargar();
            }),
        }
      : undefined,
    que: nombreDe(que),
    impedido: sesion.puede(PERMISO[que.tipo])
      ? undefined
      : 'No está en la lista. Pide a un administrador que lo añada.',
    hacer: async (texto) => {
      const x = await altaRapida.pedir(que, texto);
      if (x) await alAnadir(x);
    },
  };
}
