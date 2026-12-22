import { api } from '#lib/api/client.ts';
import { avisos } from '#lib/ui/toast.svelte.ts';
import { ESTADOS, type Accion, type Estado } from './etiquetas.ts';

/**
 * El aviso de que una orden ha cambiado de estado, con «Deshacer». Terminar y cerrar no lo llevan: van con el parte de
 * cierre y con el plan preventivo (una terminada se reabre). Al pasar a otra persona una orden que ya estaba asignada,
 * el estado no cambia: se deshace devolviéndosela a la de antes (`asignadoAntes`).
 */
export function avisarCambioDeEstado(
  id: number,
  accion: Accion,
  estado: Estado,
  recargar: () => unknown,
  asignadoAntes: number | null,
): void {
  if (accion === 'terminar' || accion === 'cerrar') {
    avisos.ok(`Orden ${ESTADOS[estado].toLowerCase()}`);
    return;
  }
  const params = { id };
  const devolver = accion === 'asignar' && asignadoAntes ? asignadoAntes : null;
  avisos.hecho(
    devolver ? 'Orden asignada a otra persona' : `Orden ${ESTADOS[estado].toLowerCase()}`,
    () =>
      devolver
        ? api('POST', '/api/ordenes/{id}/acciones', { params, body: { accion, asignado_id: devolver } })
        : api('POST', '/api/ordenes/{id}/deshacer', { params }),
    recargar,
  );
}
