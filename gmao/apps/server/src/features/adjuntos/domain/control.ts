/**
 * Control de lo que lleva dentro un PDF, sin base de datos. No es un antivirus: busca lo que hace que un PDF actúe por su
 * cuenta (ISO 32000-1:2008, 12.6.4 «Action types», 7.11.4 «Embedded file streams» y 12.7.8 «XFA forms»). Lo que no se
 * puede comprobar se trata como si lo llevara.
 */

/** Nombres de PDF que hacen que se retenga, con lo que se le dice a la persona. */
const ACTIVOS: readonly [nombre: string, motivo: string][] = [
  ['JavaScript', 'lleva programas dentro'],
  ['Launch', 'intenta abrir otros programas'],
  ['EmbeddedFile', 'lleva otros archivos dentro'],
  ['RichMedia', 'lleva contenido multimedia que se ejecuta'],
  ['SubmitForm', 'puede enviar datos fuera'],
  ['ImportData', 'puede traer datos de fuera'],
  ['XFA', 'lleva un formulario con programas'],
];
export const CIFRADO = 'está protegido y no se puede comprobar';
export const ILEGIBLE = 'tiene partes que no se pueden comprobar';

/** Lo más que se descomprime en total: un archivo pequeño puede ocupar muchísimo al abrirlo. */
const DESCOMPRIMIDO_MAXIMO = 10_000_000;

const aTexto = (d: Uint8Array): string => new TextDecoder('latin1').decode(d);
/** En un nombre, «#4a» es lo mismo que «J» (7.3.5): se deshace para que no sirva de escondite. */
const sinEscapes = (t: string): string =>
  t.replace(/#([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
// Un nombre acaba en un separador (7.2.2) o, como «EmbeddedFiles», en una «s».
const FIN = 's?(?=[\\s()<>[\\]{}/%]|$)';
const lleva = (texto: string, nombre: string): boolean => new RegExp(`/${nombre}${FIN}`).test(texto);
const activo = (texto: string): string | undefined => {
  const visto = new RegExp(`/(${ACTIVOS.map(([n]) => n).join('|')})${FIN}`).exec(texto)?.[1];
  return ACTIVOS.find(([n]) => n === visto)?.[1];
};

async function inflar(d: Uint8Array, maximo: number): Promise<Uint8Array | null> {
  const lector = new Blob([d.slice()]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const trozos: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      total += value.length;
      if (total > maximo) {
        await lector.cancel();
        return null;
      }
      trozos.push(value);
    }
  } catch {
    return null;
  }
  const todo = new Uint8Array(total);
  let i = 0;
  for (const t of trozos) {
    todo.set(t, i);
    i += t.length;
  }
  return todo;
}

/** Por qué hay que retener el PDF, o '' si no se ha encontrado nada. */
export async function controlarPdf(datos: Uint8Array): Promise<string> {
  const crudo = aTexto(datos);
  const texto = sinEscapes(crudo);
  const visto = activo(texto);
  if (visto) return visto;
  if (lleva(texto, 'Encrypt')) return CIFRADO;

  // Desde PDF 1.5 los objetos pueden ir comprimidos juntos (7.5.7 «Object streams»): hay que mirar dentro.
  const paquetes = texto.match(new RegExp(`/ObjStm${FIN}`, 'g'))?.length ?? 0;
  let mirados = 0;
  let queda = DESCOMPRIMIDO_MAXIMO;
  let anterior = 0;
  const inicio = /(?<!end)stream[ \t]*(?:\r\n|\n|\r)/g;
  for (let m = inicio.exec(crudo); m && mirados < paquetes; m = inicio.exec(crudo)) {
    const desde = m.index + m[0].length;
    const fin = crudo.indexOf('endstream', desde);
    const cabecera = sinEscapes(crudo.slice(anterior, m.index));
    if (fin >= 0) anterior = inicio.lastIndex = fin + 'endstream'.length;
    if (!lleva(cabecera, 'ObjStm')) continue;
    mirados++;
    if (fin < 0 || /\/(Predictor|LZWDecode|ASCII85Decode|ASCIIHexDecode|RunLengthDecode|Crypt)\b/.test(cabecera))
      return ILEGIBLE;
    let dentro = datos.subarray(desde, fin);
    if (lleva(cabecera, 'FlateDecode')) {
      const largo = Number([...cabecera.matchAll(/\/Length\s+(\d+)\b(?!\s+\d+\s+R)/g)].at(-1)?.[1] ?? NaN);
      const sinSalto = crudo.slice(desde, fin).replace(/\r?\n$/, '').length;
      const abierto = await inflar(datos.subarray(desde, desde + (largo <= dentro.length ? largo : sinSalto)), queda);
      if (!abierto) return ILEGIBLE;
      dentro = abierto;
      queda -= abierto.length;
    }
    const oculto = activo(sinEscapes(aTexto(dentro)));
    if (oculto) return oculto;
  }
  return mirados === paquetes ? '' : ILEGIBLE;
}

export const controlar = (tipo: string, datos: Uint8Array): Promise<string> =>
  tipo === 'application/pdf' ? controlarPdf(datos) : Promise.resolve('');
