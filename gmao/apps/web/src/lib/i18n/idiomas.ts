import { CA } from './ca.ts';
import { EN } from './en.ts';

/**
 * Idiomas de la interfaz. El español es el del programa: los textos se escriben en español y cada diccionario dice
 * cómo se dicen en otro idioma. Lo que un diccionario aún no tiene sale en español, nunca vacío. Los códigos e
 * identificadores no cambian con el idioma: solo cambia lo que se lee.
 */
export const IDIOMAS = { es: 'Español', ca: 'Català', en: 'English' } as const;
export type Idioma = keyof typeof IDIOMAS;

export const DICCIONARIOS: Readonly<Record<Exclude<Idioma, 'es'>, Readonly<Record<string, string>>>> = {
  ca: CA,
  en: EN,
};

export const esIdioma = (v: unknown): v is Idioma => typeof v === 'string' && Object.hasOwn(IDIOMAS, v);

/** El texto en el idioma pedido, o el de siempre (en español) si no está traducido. */
export function traducir(texto: string, idioma: Idioma): string {
  return idioma === 'es' ? texto : (DICCIONARIOS[idioma][texto] ?? texto);
}
