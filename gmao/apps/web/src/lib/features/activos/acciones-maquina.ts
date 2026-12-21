import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { copiar } from '#lib/ui/portapapeles.ts';
import type { AccionesMaquina } from './menu-maquina.ts';

/** Lo que hacen de verdad las opciones del clic derecho de una máquina. */
export function accionesMaquina(): AccionesMaquina {
  return {
    ficha: (id) => void goto(resolve('/activos/[id]', { id: String(id) })),
    fichaAparte: (id) => window.open(resolve('/activos/[id]', { id: String(id) }), '_blank', 'noopener'),
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- la ruta va con resolve; solo se añade la consulta.
    nuevaOrden: (id) => void goto(`${resolve('/ordenes')}?nueva=1&activo_id=${id}`),
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- la ruta va con resolve; solo se añade la consulta.
    ordenes: (id) => void goto(`${resolve('/ordenes')}?estado=todas&activo_id=${id}`),
    copiar: (t, h) => void copiar(t, h),
    imprimirQr: (id) =>
      window.open(`${resolve('/activos/[id]/etiqueta', { id: String(id) })}?imprimir=1`, '_blank', 'noopener'),
    enlaceQr: (codigo) => `${location.origin}${resolve('/m/[codigo]', { codigo })}`,
  };
}
