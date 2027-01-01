/**
 * Cuándo se puede cerrar una no conformidad. Sigue los pasos de la ISO 9001:2015, apartado 10.2: reaccionar, decidir si
 * hay que quitar la causa, hacerlo y comprobar que ha funcionado. Sin base de datos.
 */

export const ORIGENES = ['trabajo', 'recepcion', 'proveedor', 'medicion', 'auditoria', 'cliente', 'otro'] as const;
export const GRAVEDADES = ['menor', 'mayor', 'critica'] as const;
export const DISPOSICIONES = ['correccion', 'retrabajo', 'devolucion', 'desecho', 'concesion'] as const;

/** A qué perjudica. Sin valorar no es lo mismo que «no». */
export const IMPACTOS = ['seguridad', 'ambiente', 'produccion', 'coste', 'calidad'] as const;
export const CUANTO = ['no', 'poco', 'mucho'] as const;

export interface ParaCerrar {
  gravedad: (typeof GRAVEDADES)[number] | null;
  contencion: string;
  disposicion: (typeof DISPOSICIONES)[number] | null;
  necesita_accion: 0 | 1 | null;
  /** Del análisis de causa raíz enlazado, si lo hay. */
  analisis_abierto: boolean;
  /** Se acepta así, pero nadie lo ha autorizado. */
  sin_autorizar: boolean;
  /** Cosas a las que les puede pasar lo mismo y que nadie ha mirado. */
  sin_mirar: number;
  /** Lo que se ha pedido a otros y nadie ha contestado. */
  sin_contestar: number;
  /** Reclamaciones de clientes o a proveedores sin respuesta. */
  sin_resolver: number;
  acciones: readonly { estado: 'pendiente' | 'en_curso' | 'hecha' | 'descartada'; eficacia: string }[];
}

/** Lo que falta para cerrarla, en palabras. Vacío si ya se puede. */
export function faltaParaCerrar(x: ParaCerrar): string[] {
  const vivas = x.acciones.filter((a) => a.estado !== 'descartada');
  const sinHacer = vivas.filter((a) => a.estado !== 'hecha').length;
  const sinValorar = vivas.filter((a) => a.estado === 'hecha' && !a.eficacia).length;
  // Una que no funciona no cierra nada, pero otra posterior sí puede: tiene que haber alguna eficaz.
  const eficaz = vivas.some((a) => a.eficacia === 'eficaz');
  return [
    !x.gravedad && 'decir cómo de grave es',
    x.gravedad && x.gravedad !== 'menor' && !x.contencion && 'apuntar qué se hizo nada más verlo',
    !x.disposicion && 'decidir qué se hace con lo que está mal',
    x.sin_autorizar && 'autorizar que se acepte así',
    x.sin_mirar > 0 && `mirar si le pasa lo mismo a ${x.sin_mirar} ${x.sin_mirar === 1 ? 'cosa' : 'cosas'} de la lista`,
    x.sin_contestar > 0 && `que contesten a ${x.sin_contestar} ${x.sin_contestar === 1 ? 'petición' : 'peticiones'}`,
    x.sin_resolver > 0 &&
      `apuntar qué se contestó a ${x.sin_resolver} ${x.sin_resolver === 1 ? 'reclamación' : 'reclamaciones'}`,
    x.necesita_accion === null && 'decidir si hay que quitar la causa',
    x.necesita_accion === 1 && !vivas.length && 'encargar alguna acción para quitar la causa',
    sinHacer > 0 && (sinHacer === 1 ? 'terminar 1 acción' : `terminar ${sinHacer} acciones`),
    sinValorar > 0 &&
      (sinValorar === 1 ? 'comprobar si 1 acción ha funcionado' : `comprobar si ${sinValorar} acciones han funcionado`),
    x.necesita_accion === 1 &&
      vivas.length > 0 &&
      !sinHacer &&
      !sinValorar &&
      !eficaz &&
      'encargar otra acción: las que hay no han funcionado',
    x.analisis_abierto && 'cerrar el análisis de la causa',
  ].filter((f) => typeof f === 'string');
}
