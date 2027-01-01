/**
 * Los archivos que no son fotos ni PDF: hojas de cálculo, planos y copias de autómatas. El programa no los abre ni los
 * enseña, solo los guarda y los descarga. El navegador no sabe qué es un plano, así que mandan la terminación y, donde
 * el formato la tiene, su firma.
 */
type Firma = 'zip' | 'ole' | 'texto' | 'dwg' | 'step' | 'libre';
interface Formato {
  mime: string;
  firma: readonly Firma[];
}

const OOXML = 'application/vnd.openxmlformats-officedocument.';
const ODF = 'application/vnd.oasis.opendocument.';
const DATOS = 'application/octet-stream';
const varios = (terminaciones: string, mime: string, ...firma: Firma[]): Record<string, Formato> =>
  Object.fromEntries(terminaciones.split(' ').map((t) => [t, { mime, firma }]));

export const FORMATOS: Readonly<Record<string, Formato>> = {
  // Ofimática
  ...varios('docx', `${OOXML}wordprocessingml.document`, 'zip'),
  ...varios('xlsx', `${OOXML}spreadsheetml.sheet`, 'zip'),
  ...varios('pptx', `${OOXML}presentationml.presentation`, 'zip'),
  ...varios('docm xlsm pptm', DATOS, 'zip'),
  ...varios('doc', 'application/msword', 'ole'),
  ...varios('xls', 'application/vnd.ms-excel', 'ole'),
  ...varios('ppt', 'application/vnd.ms-powerpoint', 'ole'),
  ...varios('odt', `${ODF}text`, 'zip'),
  ...varios('ods', `${ODF}spreadsheet`, 'zip'),
  ...varios('odp', `${ODF}presentation`, 'zip'),
  ...varios('txt', 'text/plain', 'texto'),
  ...varios('csv', 'text/csv', 'texto'),
  // Planos y modelos. Un STL y un DXF pueden ser de texto o binarios.
  ...varios('dwg', 'application/acad', 'dwg'),
  ...varios('step stp', 'model/step', 'step'),
  ...varios('igs iges', 'model/iges', 'texto'),
  ...varios('3mf', 'model/3mf', 'zip'),
  ...varios('dxf stl sldprt sldasm slddrw ipt iam idw', DATOS, 'libre'),
  // Copias de autómatas y pantallas: cada fabricante tiene su formato y no publica su firma.
  ...varios('scl awl st l5x xml', DATOS, 'texto'),
  ...varios('zip', 'application/zip', 'zip'),
  ...varios('zap13 zap14 zap15 zap16 zap17 zap18 zap19 zap20 acd mer apa cxp cxt gxw gx3 smc2', DATOS, 'libre'),
};

export const terminacion = (nombre: string): string =>
  /\.([a-z0-9]{1,8})$/i.exec(nombre.trim())?.[1]!.toLowerCase() ?? '';

const empieza = (d: Uint8Array, ...b: number[]): boolean => b.every((x, i) => d[i] === x);
const empiezaTexto = (d: Uint8Array, t: string): boolean => empieza(d, ...[...t].map((c) => c.charCodeAt(0)));

/** Programas de Windows, de Linux y guiones: no se guardan, tengan la terminación que tengan. */
export const esPrograma = (d: Uint8Array): boolean =>
  empiezaTexto(d, 'MZ') || empieza(d, 0x7f, 0x45, 0x4c, 0x46) || empiezaTexto(d, '#!');

const esTexto = (d: Uint8Array): boolean =>
  // UTF-16 con su marca, que es como exportan algunos programas, lleva ceros entre medias.
  empieza(d, 0xff, 0xfe) || empieza(d, 0xfe, 0xff) || !d.includes(0);

const FIRMAS: Record<Firma, (d: Uint8Array) => boolean> = {
  zip: (d) => empieza(d, 0x50, 0x4b, 0x03, 0x04),
  ole: (d) => empieza(d, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1),
  texto: esTexto,
  dwg: (d) => empiezaTexto(d, 'AC'),
  // ISO 10303-21: la primera línea es «ISO-10303-21;».
  step: (d) => new TextDecoder('latin1').decode(d.subarray(0, 200)).trimStart().startsWith('ISO-10303-21'),
  libre: () => true,
};
export const encaja = (f: Formato, d: Uint8Array): boolean => !esPrograma(d) && f.firma.some((x) => FIRMAS[x](d));
