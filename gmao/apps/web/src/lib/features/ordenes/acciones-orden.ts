import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { api, mensajeDeError } from '#lib/api/client.ts';
import { copiar } from '#lib/ui/portapapeles.ts';
import { avisos } from '#lib/ui/toast.svelte.ts';
import { avisarCambioDeEstado } from './deshacer.ts';
import type { AccionesOrden } from './menu-orden.ts';

/**
 * Lo que hacen de verdad las opciones del clic derecho de una orden. `alCambiar` vuelve a cargar la pantalla. Si
 * empezar no se puede desde el menú (la máquina pide confirmar la seguridad o el permiso de trabajo), se abre la orden.
 */
export function accionesOrden(planifica: boolean, alCambiar: () => void): AccionesOrden {
  const ir = (id: number) => void goto(resolve('/ordenes/[id]', { id: String(id) }));
  const mal = (e: unknown) => avisos.error(mensajeDeError(e));
  return {
    abrir: ir,
    abrirAparte: (id) => window.open(resolve('/ordenes/[id]', { id: String(id) }), '_blank', 'noopener'),
    copiar: (t, h) => void copiar(t, h),
    accion: ({ id, asignado_id }, accion, extra = {}) =>
      void api('POST', '/api/ordenes/{id}/acciones', { params: { id }, body: { accion, ...extra } }).then(
        ({ estado }) => {
          avisarCambioDeEstado(id, accion, estado, alCambiar, asignado_id);
          alCambiar();
        },
        (e: unknown) => {
          mal(e);
          if (accion === 'iniciar') ir(id);
        },
      ),
    prioridad: (o, prioridad) => {
      const poner = (p: number) =>
        api('PUT', '/api/ordenes/{id}/planificacion', { params: { id: o.id }, body: { prioridad: p } });
      const antes = o.prioridad;
      void poner(prioridad).then(() => {
        avisos.hecho('Prioridad cambiada', () => poner(antes), alCambiar);
        alCambiar();
      }, mal);
    },
    duplicar: (o) =>
      void api('POST', '/api/ordenes', {
        body: {
          activo_id: o.activo_id,
          titulo: o.titulo,
          descripcion: o.descripcion ?? '',
          prioridad: o.prioridad,
          ...(planifica ? { tipo: o.tipo, ...(o.especialidad ? { especialidad: o.especialidad } : {}) } : {}),
        },
      }).then(({ id }) => {
        avisos.ok(`Creada la orden ${id}`);
        ir(id);
      }, mal),
  };
}
