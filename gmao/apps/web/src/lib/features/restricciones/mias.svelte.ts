import { api, type Respuesta } from '#lib/api/client.ts';

/**
 * Lo que la persona no ve o no puede cambiar en la organización en la que trabaja (restricciones por campo). El
 * servidor ya lo aplica: aquí solo sirve para decirlo en los formularios en vez de dejar el campo vacío sin más.
 */
type Mias = Respuesta<'/api/restricciones/mias'>;
type Recurso = keyof Mias;

class Restricciones {
  datos = $state<Mias | null>(null);
  #pedido: Promise<void> | null = null;
  cargar() {
    this.#pedido ??= api('GET', '/api/restricciones/mias')
      .then((d) => {
        this.datos = d;
      })
      .catch(() => {});
    return this.#pedido;
  }
  /** Vuelve a pedirlas (al cambiar de organización o de restricciones). */
  olvidar() {
    this.#pedido = null;
    void this.cargar();
  }
  oculto = (r: Recurso, campo: string) => this.datos?.[r].ocultos.includes(campo) ?? false;
  fijo = (r: Recurso, campo: string) => this.datos?.[r].fijos.includes(campo) ?? false;
}

export const restricciones = new Restricciones();
