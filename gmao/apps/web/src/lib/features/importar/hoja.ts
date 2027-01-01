/**
 * Leer una hoja de cálculo en el navegador, sin bibliotecas: CSV (con punto y coma o coma, como lo guarda Excel en
 * español) y .xlsx (un ZIP con XML, formato Office Open XML de la ISO/IEC 29500). Del .xlsx se lee la primera hoja.
 * Devuelve filas de texto; la primera fila son los títulos de las columnas.
 */

export type Celda = string | number | boolean | null;

/** El texto de un CSV. Excel lo guarda a veces en UTF-8 y a veces en Windows-1252: con el que no toca se pierden las tildes. */
export function textoDeCsv(datos: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(datos);
  } catch {
    return new TextDecoder('windows-1252').decode(datos);
  }
}

/** Separa un CSV en filas y celdas, con comillas dobles y saltos de línea dentro de las comillas. */
export function leerCsv(texto: string): string[][] {
  const t = texto.replace(/^\ufeff/, '');
  const primera = t.split(/\r?\n/, 1)[0] ?? '';
  const sep = (primera.match(/;/g)?.length ?? 0) >= (primera.match(/,/g)?.length ?? 0) ? ';' : ',';
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = '';
  let comillas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') {
        celda += '"';
        i++;
      } else if (c === '"') comillas = false;
      else celda += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) {
      fila.push(celda);
      celda = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = '';
    } else celda += c;
  }
  if (celda || fila.length) {
    fila.push(celda);
    filas.push(fila);
  }
  // El apóstrofo que se pone al bajar una hoja para que no se tome por una fórmula no es parte del dato.
  const limpias = filas.map((f) => f.map((x) => (/^'[=+\-@\t\r]/.test(x) ? x.slice(1) : x)));
  return limpias.filter((f) => f.some((x) => x.trim()));
}

/** «B3» → columna 1 (empezando en 0). */
export function columnaDe(ref: string): number {
  const letras = ref.match(/^[A-Z]+/)?.[0] ?? 'A';
  return [...letras].reduce((n, l) => n * 26 + (l.charCodeAt(0) - 64), 0) - 1;
}

const entidades = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&');

/** Los textos compartidos de un .xlsx (xl/sharedStrings.xml), en orden. */
export function textosCompartidos(xml: string): string[] {
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    entidades([...m[1]!.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')),
  );
}

/** Las filas de una hoja de un .xlsx (xl/worksheets/sheetN.xml). */
export function filasDeHoja(xml: string, compartidos: readonly string[]): Celda[][] {
  const filas: Celda[][] = [];
  for (const f of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const fila: Celda[] = [];
    for (const c of f[1]!.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1]!;
      const dentro = c[2] ?? '';
      const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1];
      const tipo = attrs.match(/\bt="(\w+)"/)?.[1];
      const v = dentro.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let valor: Celda = null;
      if (tipo === 's' && v !== undefined) valor = compartidos[Number(v)] ?? '';
      else if (tipo === 'inlineStr')
        valor = entidades([...dentro.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''));
      else if (tipo === 'b') valor = v === '1';
      else if (tipo === 'str') valor = v === undefined ? '' : entidades(v);
      else if (v !== undefined) valor = Number(v);
      const col = ref ? columnaDe(ref) : fila.length;
      while (fila.length < col) fila.push(null);
      fila[col] = valor;
    }
    filas.push(fila);
  }
  return filas.filter((f) => f.some((x) => x !== null && String(x).trim() !== ''));
}

/** Una fecha de Excel (días desde el 30/12/1899) como AAAA-MM-DD. */
export function fechaDeExcel(n: number): string {
  return new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86_400_000).toISOString().slice(0, 10);
}

/** Lee los archivos de un ZIP (solo los que se piden), descomprimiendo con DecompressionStream del navegador. */
async function leerZip(datos: ArrayBuffer, nombres: (n: string) => boolean): Promise<Map<string, string>> {
  const v = new DataView(datos);
  let fin = datos.byteLength - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error('El archivo no es un .xlsx válido');
  const total = v.getUint16(fin + 10, true);
  let p = v.getUint32(fin + 16, true);
  const salida = new Map<string, string>();
  const dec = new TextDecoder();
  for (let i = 0; i < total; i++) {
    const metodo = v.getUint16(p + 10, true);
    const comprimido = v.getUint32(p + 20, true);
    const largoNombre = v.getUint16(p + 28, true);
    const largoExtra = v.getUint16(p + 30, true);
    const largoComentario = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const nombre = dec.decode(new Uint8Array(datos, p + 46, largoNombre));
    p += 46 + largoNombre + largoExtra + largoComentario;
    if (!nombres(nombre)) continue;
    const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const bytes = new Uint8Array(datos, inicio, comprimido);
    if (metodo === 0) salida.set(nombre, dec.decode(bytes));
    else {
      const flujo = new Response(bytes).body!.pipeThrough(new DecompressionStream('deflate-raw'));
      salida.set(nombre, await new Response(flujo).text());
    }
  }
  return salida;
}

/** Lee la primera hoja de un .xlsx. */
export async function leerXlsx(datos: ArrayBuffer): Promise<Celda[][]> {
  const zip = await leerZip(datos, (n) => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const hojas = [...zip.keys()].filter((n) => n.startsWith('xl/worksheets/')).sort();
  const primera = hojas.find((n) => n === 'xl/worksheets/sheet1.xml') ?? hojas[0];
  if (!primera) throw new Error('El archivo no tiene ninguna hoja');
  return filasDeHoja(zip.get(primera)!, textosCompartidos(zip.get('xl/sharedStrings.xml') ?? ''));
}

/** Un título de columna sin tildes, en minúsculas y con _ entre palabras (el servidor compara igual). */
export const claveColumna = (titulo: string): string =>
  titulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

/** Título de columna → nombre del campo: sin tildes, en minúsculas y con alias habituales. */
export function campoDeTitulo(titulo: string, alias: Record<string, string>): string {
  const n = claveColumna(titulo);
  return alias[n] ?? n;
}

/** Filas con títulos → objetos con los nombres de campo. Las fechas de Excel en columnas de fecha pasan a texto. */
export function aObjetos(filas: Celda[][], alias: Record<string, string>, fechas: readonly string[] = []) {
  const [titulos = [], ...resto] = filas;
  const campos = titulos.map((t) => campoDeTitulo(String(t ?? ''), alias));
  return resto.map((f) =>
    Object.fromEntries(
      campos
        .map((c, i) => {
          const v = f[i] ?? null;
          return [
            c,
            typeof v === 'number' && fechas.includes(c) ? fechaDeExcel(v) : typeof v === 'string' ? v.trim() : v,
          ];
        })
        .filter(([c]) => c),
    ),
  );
}
