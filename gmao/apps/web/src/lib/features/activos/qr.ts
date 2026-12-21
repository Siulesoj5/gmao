import { encode } from 'uqr';

/**
 * El dibujo de la etiqueta QR de una máquina (con la biblioteca uqr, ISO/IEC 18004): un solo trazado SVG con un
 * cuadrado de 1×1 por cada módulo negro, y el lado en módulos (con el margen en blanco de 4 módulos que pide la norma).
 */
export function trazadoQr(texto: string): { lado: number; d: string } {
  const qr = encode(texto, { border: 4, ecc: 'M' });
  const partes: string[] = [];
  qr.data.forEach((fila, y) =>
    fila.forEach((negro, x) => {
      if (negro) partes.push(`M${x} ${y}h1v1h-1z`);
    }),
  );
  return { lado: qr.size, d: partes.join('') };
}
