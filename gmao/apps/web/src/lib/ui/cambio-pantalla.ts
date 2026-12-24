import { onNavigate } from '$app/navigation';
import { datosListos } from '#lib/api/client.ts';

/** Lo más que se deja a la vista la pantalla anterior esperando los datos de la nueva. */
const ESPERA_MAXIMA = 400;

/**
 * Al ir a otra pantalla, la anterior se queda a la vista hasta que la nueva tiene sus datos, en vez de enseñar un hueco
 * con «Cargando…». Si tardan más de `ESPERA_MAXIMA`, se cambia igualmente. Usa las transiciones de vista del navegador
 * (View Transitions); en uno que no las tenga, el cambio es directo. Se llama una vez, desde el marco de la aplicación.
 */
export function suavizarCambioDePantalla(): void {
  onNavigate((nav) => {
    if (!document.startViewTransition || nav.from?.url.pathname === nav.to?.url.pathname) return;
    return new Promise<void>((seguir) => {
      const transicion = document.startViewTransition(async () => {
        seguir();
        await Promise.race([
          nav.complete.catch(() => undefined).then(() => datosListos()),
          new Promise((ok) => setTimeout(ok, ESPERA_MAXIMA)),
        ]);
      });
      // Si otra navegación la corta o la pestaña está oculta, el navegador rechaza estas promesas: no es un fallo.
      transicion.ready.catch(() => undefined);
      transicion.finished.catch(() => undefined);
    });
  });
}
