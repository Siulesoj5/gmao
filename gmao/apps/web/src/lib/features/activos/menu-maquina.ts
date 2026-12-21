import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';

/**
 * El clic derecho sobre una máquina (lista, árbol y tarjetas): abrir su ficha, crear una orden o avisar de una avería
 * en ella, ver sus órdenes, imprimir su etiqueta QR y copiar el código o el enlace de la etiqueta. Dar de baja se hace en la ficha.
 */
export interface MaquinaMenu {
  id: number;
  codigo: string;
  nombre: string;
}

export interface AccionesMaquina {
  ficha: (id: number) => void;
  fichaAparte: (id: number) => void;
  nuevaOrden: (id: number) => void;
  ordenes: (id: number) => void;
  copiar: (texto: string, hecho: string) => void;
  imprimirQr: (id: number) => void;
  enlaceQr: (codigo: string) => string;
}

export function menuMaquina(
  m: MaquinaMenu,
  q: { planifica: boolean; avisa: boolean; veOrdenes: boolean },
  a: AccionesMaquina,
): EntradaMenu[] {
  return [
    { titulo: `${m.codigo} · ${m.nombre}` },
    { texto: 'Abrir la ficha', icono: 'activos', hacer: () => a.ficha(m.id) },
    { texto: 'Abrir en una pestaña nueva', icono: 'external-link', hacer: () => a.fichaAparte(m.id) },
    'raya',
    (q.planifica || q.avisa) && {
      texto: q.planifica ? 'Nueva orden en esta máquina' : 'Avisar de una avería',
      icono: q.planifica ? 'plus' : 'averias',
      hacer: () => a.nuevaOrden(m.id),
    },
    q.veOrdenes && { texto: 'Ver sus órdenes', icono: 'ordenes', hacer: () => a.ordenes(m.id) },
    'raya',
    { texto: 'Imprimir la etiqueta QR', icono: 'printer', hacer: () => a.imprimirQr(m.id) },
    { texto: 'Copiar el código', icono: 'hash', hacer: () => a.copiar(m.codigo, 'Código copiado') },
    {
      texto: 'Copiar el enlace de la etiqueta QR',
      icono: 'qr-code',
      hacer: () => a.copiar(a.enlaceQr(m.codigo), 'Enlace copiado'),
    },
  ];
}
