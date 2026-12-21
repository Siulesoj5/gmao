/**
 * Un valor de la pantalla que se recuerda en este navegador (la vista elegida, los grupos plegados), para encontrarlo
 * igual al volver. Si el navegador no deja guardar, funciona igual pero se olvida al salir.
 */
function leer(clave: string): string | null {
  try {
    return globalThis.localStorage?.getItem(clave) ?? null;
  } catch {
    return null;
  }
}

export class Recordado<T extends string> {
  #clave: string;
  valor = $state() as T;

  constructor(clave: string, inicial: T, validos?: readonly T[]) {
    this.#clave = `gmao.${clave}`;
    const guardado = leer(this.#clave);
    this.valor = guardado !== null && (!validos || validos.includes(guardado as T)) ? (guardado as T) : inicial;
  }

  poner(v: T) {
    this.valor = v;
    try {
      globalThis.localStorage?.setItem(this.#clave, v);
    } catch {
      // Sin almacenamiento (modo privado): solo dura mientras la página está abierta.
    }
  }
}

/** Los grupos plegados de una lista, por su clave. */
export class Plegados {
  #recordado: Recordado<string>;
  #plegados = $state<string[]>([]);

  constructor(clave: string, plegadosAlEmpezar: readonly string[] = []) {
    this.#recordado = new Recordado(`plegados.${clave}`, plegadosAlEmpezar.join('|'));
    this.#plegados = this.#recordado.valor ? this.#recordado.valor.split('|') : [];
  }

  plegado(grupo: string): boolean {
    return this.#plegados.includes(grupo);
  }

  alternar(grupo: string) {
    this.#plegados = this.plegado(grupo) ? this.#plegados.filter((g) => g !== grupo) : [...this.#plegados, grupo];
    this.#recordado.poner(this.#plegados.join('|'));
  }
}
