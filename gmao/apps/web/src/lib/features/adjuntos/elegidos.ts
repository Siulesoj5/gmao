/** Fotos que se pueden añadir a un aviso al crearlo; las demás se suben después desde la orden. */
export const MAX_FOTOS = 6;

const esFoto = (a: File) => a.type.startsWith('image/');
const esPdf = (a: File) => a.type === 'application/pdf';

/**
 * Al arrastrar, el navegador no filtra por tipo como al elegir con el botón: aquí se separa lo que vale. Una carpeta
 * llega como un archivo sin tipo, así que tampoco pasa.
 */
export function separar(archivos: readonly File[], conPdf: boolean): { validos: File[]; rechazados: File[] } {
  const vale = (a: File) => esFoto(a) || (conPdf && esPdf(a));
  return { validos: archivos.filter(vale), rechazados: archivos.filter((a) => !vale(a)) };
}

/** ¿Lo que se arrastra son archivos? (y no un texto o una orden del plan semanal). */
export function traeArchivos(e: DragEvent): boolean {
  return !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
}
