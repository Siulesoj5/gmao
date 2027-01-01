/**
 * Un calendario en el formato que abren los del móvil y el ordenador (iCalendar, RFC 5545). Las órdenes se programan por
 * días, sin hora, así que cada una ocupa su día entero. Si se vuelve a abrir, cada orden sustituye a la de antes porque
 * lleva siempre el mismo identificador (UID).
 */
export interface Evento {
  id: string;
  /** AAAA-MM-DD */
  dia: string;
  titulo: string;
  detalle: string;
  enlace: string;
}

/** Los signos con significado propio (3.3.11). */
const limpio = (t: string) => t.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');

/** Ninguna línea pasa de 75 octetos; las que siguen empiezan por un espacio (3.1). */
export function doblar(linea: string): string {
  const medir = new TextEncoder();
  const trozos: string[] = [];
  let trozo = '';
  let octetos = 0;
  for (const c of linea) {
    const n = medir.encode(c).length;
    if (octetos + n > 75) {
      trozos.push(trozo);
      [trozo, octetos] = [' ', 1];
    }
    trozo += c;
    octetos += n;
  }
  return [...trozos, trozo].join('\r\n');
}

const compacto = (dia: string) => dia.replaceAll('-', '');
const siguiente = (dia: string) => new Date(Date.parse(`${dia}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

export function calendario(nombre: string, eventos: readonly Evento[], ahora = new Date()): string {
  const sello = ahora.toISOString().replace(/[-:]|\.\d+/g, '');
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//GMAO//Plan semanal//ES',
      `X-WR-CALNAME:${limpio(nombre)}`,
      ...eventos.flatMap((e) => [
        'BEGIN:VEVENT',
        `UID:${e.id}`,
        `DTSTAMP:${sello}`,
        `DTSTART;VALUE=DATE:${compacto(e.dia)}`,
        // El final no se incluye (3.6.1): un día entero acaba al empezar el siguiente.
        `DTEND;VALUE=DATE:${compacto(siguiente(e.dia))}`,
        `SUMMARY:${limpio(e.titulo)}`,
        ...(e.detalle ? [`DESCRIPTION:${limpio(e.detalle)}`] : []),
        `URL:${e.enlace}`,
        'END:VEVENT',
      ]),
      'END:VCALENDAR',
    ]
      .map(doblar)
      .join('\r\n') + '\r\n'
  );
}
