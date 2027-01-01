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
  /** Lo que falta de los ocho pasos, si se siguen. */
  pasos?: readonly (string | null)[];
}

const ENCARGAR = 'encargar alguna acción para quitar la causa';
const CONTENER = 'apuntar qué se hizo nada más verlo';
const ANALISIS = 'cerrar el análisis de la causa';

/** Lo que falta por hacer o comprobar en las acciones encargadas. */
function faltaDeAcciones(acciones: ParaCerrar['acciones'], necesita: boolean): string[] {
  const vivas = acciones.filter((a) => a.estado !== 'descartada');
  const sinHacer = vivas.filter((a) => a.estado !== 'hecha').length;
  const sinValorar = vivas.filter((a) => a.estado === 'hecha' && !a.eficacia).length;
  // Una que no funciona no cierra nada, pero otra posterior sí puede: tiene que haber alguna eficaz.
  const eficaz = vivas.some((a) => a.eficacia === 'eficaz');
  return [
    sinHacer > 0 && (sinHacer === 1 ? 'terminar 1 acción' : `terminar ${sinHacer} acciones`),
    sinValorar > 0 &&
      (sinValorar === 1 ? 'comprobar si 1 acción ha funcionado' : `comprobar si ${sinValorar} acciones han funcionado`),
    necesita &&
      vivas.length > 0 &&
      !sinHacer &&
      !sinValorar &&
      !eficaz &&
      'encargar otra acción: las que hay no han funcionado',
  ].filter((f) => typeof f === 'string');
}

/** Lo que falta para cerrarla, en palabras. Vacío si ya se puede. */
export function faltaParaCerrar(x: ParaCerrar): string[] {
  const vivas = x.acciones.filter((a) => a.estado !== 'descartada');
  const falta = [
    !x.gravedad && 'decir cómo de grave es',
    x.gravedad && x.gravedad !== 'menor' && !x.contencion && CONTENER,
    !x.disposicion && 'decidir qué se hace con lo que está mal',
    x.sin_autorizar && 'autorizar que se acepte así',
    x.sin_mirar > 0 && `mirar si le pasa lo mismo a ${x.sin_mirar} ${x.sin_mirar === 1 ? 'cosa' : 'cosas'} de la lista`,
    x.sin_contestar > 0 && `que contesten a ${x.sin_contestar} ${x.sin_contestar === 1 ? 'petición' : 'peticiones'}`,
    x.sin_resolver > 0 &&
      `apuntar qué se contestó a ${x.sin_resolver} ${x.sin_resolver === 1 ? 'reclamación' : 'reclamaciones'}`,
    x.necesita_accion === null && 'decidir si hay que quitar la causa',
    x.necesita_accion === 1 && !vivas.length && ENCARGAR,
    ...faltaDeAcciones(x.acciones, x.necesita_accion === 1 || !!x.pasos),
    x.analisis_abierto && ANALISIS,
    // El sexto son las mismas acciones de antes: no se dice dos veces.
    ...(x.pasos ?? []).filter((_, i) => i !== 5),
  ].filter((f) => typeof f === 'string');
  return [...new Set(falta)];
}

export interface ParaOchoPasos extends Pick<ParaCerrar, 'contencion' | 'analisis_abierto'> {
  equipo: readonly { lidera: boolean }[];
  evidencia: string;
  analisis_id: number | null;
  causa: string;
  acciones: readonly (ParaCerrar['acciones'][number] & { criterio: string; responsable_id: number | null })[];
  prevencion: string;
  lecciones: string;
}

/**
 * Lo que falta en cada uno de los ocho pasos, o null si está hecho. Son las disciplinas del método 8D («Team Oriented
 * Problem Solving», Ford, 1987): equipo, problema, contención, causa, elegir las acciones, hacerlas y comprobarlas, evitar
 * que se repita y reconocer al equipo, que aquí es dejar escrito lo aprendido.
 */
export function ochoPasos(x: ParaOchoPasos): (string | null)[] {
  const vivas = x.acciones.filter((a) => a.estado !== 'descartada');
  return [
    x.equipo.length < 2
      ? 'decir quién forma el equipo: al menos dos personas'
      : x.equipo.some((p) => p.lidera)
        ? null
        : 'decir quién lleva el equipo',
    x.evidencia ? null : 'decir cómo se sabe lo que ha pasado',
    x.contencion ? null : CONTENER,
    x.analisis_id === null
      ? 'hacer el análisis de la causa'
      : x.analisis_abierto
        ? ANALISIS
        : x.causa
          ? null
          : 'escribir la causa en el análisis',
    !vivas.length
      ? ENCARGAR
      : vivas.some((a) => !a.criterio || a.responsable_id === null)
        ? 'decir quién hace cada acción y cómo se sabrá si ha funcionado'
        : null,
    vivas.length ? faltaDeAcciones(x.acciones, true).join(' y ') || null : 'hacer las acciones',
    x.prevencion ? null : 'decir qué se cambia para que no vuelva a pasar',
    x.lecciones ? null : 'apuntar qué se ha aprendido',
  ];
}
