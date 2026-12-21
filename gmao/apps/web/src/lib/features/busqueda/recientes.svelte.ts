import type { Resultado } from './resultados.ts';
import { TIPOS } from './resultados.ts';

/**
 * Lo último que se ha abierto desde la búsqueda, para volver a ello. Se guarda en este navegador, aparte para cada
 * persona y organización, y se borra al salir: en el taller varias personas usan el mismo ordenador.
 */
export type Reciente = Pick<Resultado, 'tipo' | 'id' | 'codigo' | 'titulo' | 'enlace'>;

const PREFIJO = 'gmao.recientes.';
export const MAX_RECIENTES = 6;

const valido = (r: unknown): r is Reciente => {
  const x = r as Partial<Reciente> | null;
  return (
    typeof x === 'object' &&
    x !== null &&
    typeof x.tipo === 'string' &&
    x.tipo in TIPOS &&
    typeof x.id === 'number' &&
    typeof x.codigo === 'string' &&
    typeof x.titulo === 'string' &&
    typeof x.enlace === 'string' &&
    /^\/(?!\/)/.test(x.enlace)
  );
};

export class Recientes {
  #clave: string;
  lista = $state<Reciente[]>([]);

  constructor(usuario: number, organizacion: number) {
    this.#clave = `${PREFIJO}${usuario}.${organizacion}`;
    try {
      const l: unknown = JSON.parse(localStorage.getItem(this.#clave) ?? '[]');
      if (Array.isArray(l)) this.lista = l.filter(valido).slice(0, MAX_RECIENTES);
    } catch {
      // Sin almacenamiento, o con algo que no se entiende: se empieza de cero.
    }
  }

  apuntar({ tipo, id, codigo, titulo, enlace }: Reciente) {
    const resto = this.lista.filter((r) => r.tipo !== tipo || r.id !== id);
    this.lista = [{ tipo, id, codigo, titulo, enlace }, ...resto].slice(0, MAX_RECIENTES);
    this.#guardar();
  }

  borrar() {
    this.lista = [];
    this.#guardar();
  }

  #guardar() {
    try {
      localStorage.setItem(this.#clave, JSON.stringify(this.lista));
    } catch {
      // Sin almacenamiento: dura mientras la página está abierta.
    }
  }
}

/** Al salir no queda en el navegador nada de lo que ha abierto nadie. */
export function olvidarRecientes(): void {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIJO)) localStorage.removeItem(k);
  } catch {
    // Sin almacenamiento no hay nada que borrar.
  }
}
