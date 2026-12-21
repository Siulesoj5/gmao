import type { Permiso, Sesion } from '#lib/features/sesion/sesion.svelte.ts';
import type { Creador } from '#lib/ui/menu.svelte.ts';
import { type ListaMaestra, QUE_ES } from './listas.ts';

/**
 * Dar de alta lo que falta en una lista sin salir del formulario en el que se está. La ventana es
 * `AltaRapida.svelte`; quien la abre espera a que se guarde (o a que se cancele) y elige lo nuevo.
 */
export type QueAlta =
  | { tipo: 'maestro'; lista: ListaMaestra }
  | { tipo: 'ubicacion' }
  /** `servicio`: hace trabajos (no solo vende). `homologado`: la lista solo admite homologados. */
  | { tipo: 'proveedor'; servicio?: boolean; homologado?: boolean }
  | { tipo: 'clase' }
  | { tipo: 'elemento'; clase_id: number | null }
  | { tipo: 'repuesto' };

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
export function creadorPara(sesion: Sesion, que: QueAlta, alAnadir: (x: Anadido) => unknown): Creador {
  return {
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
