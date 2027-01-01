import type { Esquema } from '#lib/api/client.ts';
import type { Paso } from '#lib/features/ordenes/pasos.ts';

/** Un paso mientras se escribe la gama. `si` es la `clave` del paso del que depende, que no cambia al moverlo. */
export interface PasoForm {
  clave: number;
  texto: string;
  tipo: Esquema<'Paso'>['tipo'];
  unidad: string;
  minimo: number | null;
  maximo: number | null;
  exige_aparato: boolean;
  apartado: string;
  ayuda: string;
  opcional: boolean;
  exige_foto: boolean;
  opciones: { texto: string; mal: boolean }[];
  si: number | null;
  si_es: string;
}

export const TIPOS_PASO = {
  check: 'Comprobar',
  medida: 'Medir',
  opcion: 'Elegir de una lista',
  texto: 'Escribir',
  fecha: 'Poner una fecha',
} as const;

export const pasoVacio = (pasos: readonly PasoForm[]): PasoForm => ({
  clave: Math.max(0, ...pasos.map((p) => p.clave)) + 1,
  ...{ texto: '', tipo: 'check', unidad: '', minimo: null, maximo: null, exige_aparato: false },
  // Los pasos seguidos suelen ser del mismo apartado.
  apartado: pasos.at(-1)?.apartado ?? '',
  ...{ ayuda: '', opcional: false, exige_foto: false, opciones: [], si: null, si_es: '' },
});

export const deGama = (tareas: readonly Esquema<'Paso'>[]): PasoForm[] =>
  tareas.map(({ posicion, si_paso, ...t }) => ({
    ...t,
    clave: posicion,
    exige_aparato: Boolean(t.exige_aparato),
    opcional: Boolean(t.opcional),
    exige_foto: Boolean(t.exige_foto),
    opciones: t.opciones.map((o) => ({ texto: o.texto, mal: Boolean(o.mal) })),
    si: si_paso,
  }));

const datos = (p: PasoForm): Omit<PasoForm, 'si' | 'clave'> => ({
  ...{ texto: p.texto, tipo: p.tipo, unidad: p.unidad, minimo: p.minimo, maximo: p.maximo },
  ...{ exige_aparato: p.exige_aparato, apartado: p.apartado, ayuda: p.ayuda, opcional: p.opcional },
  ...{ exige_foto: p.exige_foto, opciones: p.opciones, si_es: p.si_es },
});

/** Lo que se guarda: sin los pasos vacíos y con cada condición apuntando al sitio en el que ha quedado su paso. */
export function aCuerpo(pasos: readonly PasoForm[]) {
  const quedan = pasos.filter((p) => p.texto.trim());
  return quedan.map((p) => {
    const donde = p.si === null ? -1 : quedan.findIndex((x) => x.clave === p.si);
    return {
      ...datos(p),
      opciones: p.tipo === 'opcion' ? p.opciones.filter((o) => o.texto.trim()) : [],
      si_paso: donde < 0 ? null : donde + 1,
      si_es: donde < 0 ? '' : p.si_es,
    };
  });
}

/** Qué puede salir en un paso, para que otro dependa de ello. En los que se escribe, nada. */
export function salidas(p: PasoForm): { valor: string; nombre: string }[] {
  if (p.tipo === 'texto' || p.tipo === 'fecha') return [];
  const na = { valor: 'na', nombre: 'No aplica' };
  if (p.tipo === 'opcion')
    return [...p.opciones.filter((o) => o.texto.trim()).map((o) => ({ valor: o.texto, nombre: o.texto })), na];
  return [{ valor: 'ok', nombre: 'Bien' }, { valor: 'mal', nombre: 'Mal' }, na];
}

/** Los pasos como si fueran los de una orden, para probarlos sin guardar nada. */
export const paraProbar = (pasos: readonly PasoForm[]): Paso[] =>
  aCuerpo(pasos).map((p, i) => ({
    ...p,
    ...{ id: i + 1, posicion: i + 1, resultado: '', valor: null, respuesta: '', comentario: '', fotos: 0 },
    exige_aparato: 0,
    opcional: p.opcional ? 1 : 0,
    exige_foto: p.exige_foto ? 1 : 0,
    opciones: p.opciones.map((o) => ({ texto: o.texto.trim(), mal: o.mal ? 1 : 0 })),
    ...{ usuario: null, usuario_id: null, hecho: null, instrumento_id: null, instrumento: null, en_duda: null },
    ...{ queda: '', queda_nota: '', queda_orden_id: null, queda_usuario: null },
  }));
