/** Fotos que se pueden añadir a un aviso al crearlo; las demás se suben después desde la orden. */
export const MAX_FOTOS = 6;

const esFoto = (a: File) => a.type.startsWith('image/');
const esPdf = (a: File) => a.type === 'application/pdf';

/** Las terminaciones que se admiten además de fotos y PDF: las mismas que el servidor (lo comprueba una prueba). */
export const OTROS =
  'docx xlsx pptx docm xlsm pptm doc xls ppt odt ods odp txt csv dwg step stp igs iges 3mf dxf stl sldprt sldasm slddrw ipt iam idw scl awl st l5x xml zip zap13 zap14 zap15 zap16 zap17 zap18 zap19 zap20 acd mer apa cxp cxt gxw gx3 smc2'.split(
    ' ',
  );
export const terminacion = (nombre: string): string => /\.([a-z0-9]{1,8})$/i.exec(nombre)?.[1]!.toLowerCase() ?? '';
export const esOtro = (a: File): boolean => OTROS.includes(terminacion(a.name));
/** Lo que el navegador enseña al elegir con el botón. */
export const ACEPTA_TODO = ['image/*', 'application/pdf', ...OTROS.map((t) => `.${t}`)].join(',');

/**
 * Al arrastrar, el navegador no filtra por tipo como al elegir con el botón: aquí se separa lo que vale. Una carpeta
 * llega como un archivo sin tipo, así que tampoco pasa.
 */
export function separar(
  archivos: readonly File[],
  conPdf: boolean,
  conOtros = false,
): { validos: File[]; rechazados: File[] } {
  const vale = (a: File) => esFoto(a) || (conPdf && esPdf(a)) || (conOtros && esOtro(a));
  return { validos: archivos.filter(vale), rechazados: archivos.filter((a) => !vale(a)) };
}

/** ¿Lo que se arrastra son archivos? (y no un texto o una orden del plan semanal). */
export function traeArchivos(e: DragEvent): boolean {
  return !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
}
