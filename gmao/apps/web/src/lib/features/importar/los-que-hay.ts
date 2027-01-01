import type { Respuesta } from '#lib/api/client.ts';

/** Lo que hay ahora, con los títulos de la plantilla, para cambiarlo en una hoja y volver a subirlo. */
type Fila = Record<string, string | number | null>;

export function filaDeRepuesto(r: Respuesta<'/api/almacen/repuestos'>[number]): Fila {
  return {
    ...{ codigo: r.codigo, descripcion: r.descripcion, clase: r.clase, familia: r.familia, unidad: r.unidad },
    ...{ fabricante: r.fabricante, referencia_fabricante: r.referencia_fabricante, proveedor: r.proveedor },
    ...{ referencia_proveedor: r.referencia_proveedor, precio: r.precio, stock_minimo: r.stock_minimo },
    ...{ stock_maximo: r.stock_maximo, punto_pedido: r.punto_pedido, critico: r.critico ? 'sí' : 'no', notas: r.notas },
  };
}

/** Un dato que no se puede ver llega vacío, y una celda vacía no cambia nada. */
export function filaDeMaquina(a: Respuesta<'/api/activos'>[number]): Fila {
  return {
    ...{ codigo: a.codigo, nombre: a.nombre, clase: a.clase, ubicacion: a.ubicacion, criticidad: a.criticidad },
    ...{ fabricante: a.fabricante, modelo: a.modelo, anio: a.anio, numero_serie: a.numero_serie },
    ...{ fecha_puesta_servicio: a.fecha_puesta_servicio, valor_reposicion: a.valor_reposicion },
    ...{ ciclo_ideal_s: a.ciclo_ideal_s, notas: a.notas, titularidad: a.titularidad },
    ...{ fecha_compra: a.fecha_compra, coste_compra: a.coste_compra },
  };
}
