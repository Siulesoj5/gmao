/**
 * Reglas de una auditoría, sin base de datos. ISO 9001:2015, apartado 9.2: se planifican según la importancia y lo que
 * salió antes, las hace alguien objetivo e imparcial, se informa del resultado y se corrige lo que haya sin demora.
 * ISO 19011:2018 da la guía: criterios, evidencias, hallazgos, conclusiones y seguimiento.
 */

export const TIPOS = ['interna', 'proveedor', 'externa'] as const;
export const RIESGOS = ['bajo', 'medio', 'alto'] as const;
export const RESULTADOS = ['conforme', 'no_conformidad', 'observacion', 'mejora', 'no_aplica'] as const;
export type Resultado = (typeof RESULTADOS)[number];

export interface Auditor {
  id: number;
  nombre: string;
  /** ¿Tiene la formación que pide esta auditoría? `caduca` null: no caduca. */
  formacion: { caduca: string | null } | null;
}

/** Por qué alguien del equipo no debería auditar esto: lleva lo que se audita o no tiene la formación que se pide. */
export function conflictos(x: {
  auditores: readonly Auditor[];
  responsable_id: number | null;
  habilitacion: string | null;
  fecha: string;
}): string[] {
  return x.auditores.flatMap((a) => [
    ...(a.id === x.responsable_id ? [`${a.nombre} lleva lo que se audita`] : []),
    ...(x.habilitacion !== null && !a.formacion ? [`${a.nombre} no tiene la formación «${x.habilitacion}»`] : []),
    ...(x.habilitacion !== null && a.formacion?.caduca && a.formacion.caduca < x.fecha
      ? [`A ${a.nombre} se le habrá caducado la formación «${x.habilitacion}»`]
      : []),
  ]);
}

export interface Punto {
  resultado: Resultado | null;
  evidencia: string;
  no_conformidad_id: number | null;
  no_conformidad_estado: string | null;
  accion_id: number | null;
  accion_estado: string | null;
  accion_eficacia: string | null;
}

const cuantos = (n: number, uno: string, varios: string) => n > 0 && (n === 1 ? uno : varios.replace('#', String(n)));

/** Lo que falta para poder mandar el informe. Vacío si ya se puede. */
export function faltaParaInforme(puntos: readonly Punto[]): string[] {
  return [
    !puntos.length && 'apuntar al menos un punto revisado',
    cuantos(
      puntos.filter((p) => !p.resultado).length,
      'contestar 1 punto de la lista',
      'contestar # puntos de la lista',
    ),
    cuantos(
      puntos.filter((p) => p.resultado && p.resultado !== 'no_aplica' && !p.evidencia).length,
      'apuntar qué se vio en 1 punto',
      'apuntar qué se vio en # puntos',
    ),
    cuantos(
      puntos.filter((p) => p.resultado === 'no_conformidad' && p.no_conformidad_id === null).length,
      'abrir la no conformidad de 1 punto',
      'abrir la no conformidad de # puntos',
    ),
  ].filter((f) => typeof f === 'string');
}

/** ¿Lo que salió de este punto sigue por resolver? Una acción hecha cuenta cuando alguien ha dicho si funciona. */
export const pendiente = (p: Punto): boolean =>
  (p.no_conformidad_id !== null && p.no_conformidad_estado !== 'cerrada') ||
  (p.accion_id !== null && p.accion_estado !== 'descartada' && !(p.accion_estado === 'hecha' && p.accion_eficacia));

/** Lo que falta para cerrarla, ya aprobado el informe. */
export function faltaParaCerrar(puntos: readonly Punto[]): string[] {
  const vivos = puntos.filter(pendiente);
  return [
    cuantos(
      vivos.filter((p) => p.no_conformidad_id !== null).length,
      'cerrar 1 no conformidad',
      'cerrar # no conformidades',
    ),
    cuantos(
      vivos.filter((p) => p.no_conformidad_id === null).length,
      'terminar 1 acción y decir si ha funcionado',
      'terminar # acciones y decir si han funcionado',
    ),
  ].filter((f) => typeof f === 'string');
}
