/** Nombres para la pantalla de los proveedores y los pedidos. */

export const TIPOS_PROVEEDOR = {
  repuestos: 'Repuestos',
  servicio_tecnico: 'Servicio técnico',
  fabricante: 'Fabricante',
  subcontrata: 'Subcontrata',
  otros: 'Otros',
} as const;
export type TipoProveedor = keyof typeof TIPOS_PROVEEDOR;

export const ESTADOS_PEDIDO = {
  borrador: 'Borrador',
  pedido: 'Enviado',
  parcial: 'Recibido en parte',
  recibido: 'Recibido',
  cancelado: 'Cancelado',
} as const;

export const tonoPedido = (e: keyof typeof ESTADOS_PEDIDO): string =>
  e === 'recibido' ? 'bien' : e === 'parcial' ? 'aviso' : e === 'pedido' ? '' : 'gris';
