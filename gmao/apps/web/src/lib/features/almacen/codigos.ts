import type { Respuesta } from '#lib/api/client.ts';

export type Leido = Respuesta<'/api/almacen/leer'>;
export type Codigo = Respuesta<'/api/almacen/repuestos/{id}/codigos'>[number];

export const TIPOS: Record<Codigo['tipo'], string> = {
  barras: 'De barras',
  proveedor: 'Del proveedor',
  antiguo: 'El que tenía antes',
  radio: 'Etiqueta de radio',
  otro: 'Otro',
};
export const POR: Record<Leido['repuestos'][number]['por'], string> = {
  codigo: 'Es su código',
  barras: 'Es su código de barras',
  proveedor: 'Es su código del proveedor',
  antiguo: 'Es el código que tenía antes',
  radio: 'Es su etiqueta de radio',
  otro: 'Es otro de sus códigos',
  referencia: 'Es su referencia',
  lote: 'Es un lote o serie suyo',
};

/**
 * Las etiquetas de la aplicación llevan una dirección. Si lo leído es una de esta misma web, la parte que hay que abrir;
 * si no, nada.
 */
export function direccionPropia(leido: string, origen: string): string | null {
  if (!/^https?:\/\//i.test(leido.trim())) return null;
  try {
    const u = new URL(leido.trim());
    return u.origin === origen && /^\/(almacen|activos|instrumentos|m)\//.test(u.pathname)
      ? u.pathname + u.search
      : null;
  } catch {
    return null;
  }
}

/** Si solo hay una cosa con ese código, se abre sin preguntar. */
export const unico = (l: Leido): boolean => l.repuestos.length + l.huecos.length + l.maquinas.length === 1;

export interface Etiqueta {
  clave: string;
  codigo: string;
  nombre: string;
  ruta: string;
}
/** Cada una, las veces que se ha dicho. */
export const repetir = (lista: readonly Etiqueta[], copias: Readonly<Record<string, number>>): Etiqueta[] =>
  lista.flatMap((e) =>
    Array.from({ length: Math.min(50, Math.max(0, Math.trunc(copias[e.clave] ?? 0))) }, (_, i) => ({
      ...e,
      clave: `${e.clave}-${i}`,
    })),
  );
