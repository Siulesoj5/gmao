import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  CIFRADO,
  controlar,
  controlarPdf,
  ILEGIBLE,
} from '../../../apps/server/src/features/adjuntos/domain/control.ts';

const bytes = (t: string | Buffer) => Uint8Array.from(Buffer.from(t as string, 'latin1'));
const pdf = (cuerpo: string) => bytes(`%PDF-1.7\n${cuerpo}\ntrailer << /Root 1 0 R >>\n%%EOF`);
/** Un PDF con sus objetos comprimidos juntos, como los escriben los programas actuales. */
const comprimido = (dentro: string, extra = '', largo?: string) => {
  const z = deflateSync(Buffer.from(dentro, 'latin1')).toString('latin1');
  return pdf(
    `4 0 obj\n<< /Length 3 >>\nstream\nabc\nendstream\nendobj\n5 0 obj\n<< /Type /ObjStm /Filter /FlateDecode ${extra}/Length ${largo ?? z.length} >>\nstream\n${z}\nendstream\nendobj`,
  );
};

describe('control de lo que lleva dentro un PDF', () => {
  it('deja pasar un PDF corriente, también con los objetos comprimidos', async () => {
    expect(await controlarPdf(pdf('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj'))).toBe('');
    expect(await controlarPdf(pdf('(JavaScript y Launch como texto) /Launcher /JavaScripto'))).toBe('');
    expect(await controlarPdf(comprimido('1 0 << /Type /Catalog >>'))).toBe('');
    expect(await controlarPdf(comprimido('1 0 << /Type /Catalog >>', '', '9 0 R'))).toBe('');
  });

  it.each([
    ['/S /JavaScript /JS (app.alert(1))', 'lleva programas dentro'],
    ['/S /J#61vaScript', 'lleva programas dentro'],
    ['/S/Launch/F(cmd.exe)', 'intenta abrir otros programas'],
    ['/Names << /EmbeddedFiles 3 0 R >>', 'lleva otros archivos dentro'],
    ['/AcroForm << /XFA 8 0 R >>', 'lleva un formulario con programas'],
    ['/S /SubmitForm', 'puede enviar datos fuera'],
    ['/Encrypt 9 0 R', CIFRADO],
  ])('retiene %s', async (cuerpo, motivo) => {
    expect(await controlarPdf(pdf(`1 0 obj << ${cuerpo} >> endobj`))).toBe(motivo);
  });

  it('mira dentro de los objetos comprimidos', async () => {
    expect(await controlarPdf(comprimido('1 0 << /S /JavaScript /JS (x) >>'))).toBe('lleva programas dentro');
    expect(await controlarPdf(comprimido('1 0 << /S /Launch >>', '/X (obj) '))).toBe('intenta abrir otros programas');
  });

  it('retiene lo que no se puede comprobar', async () => {
    expect(await controlarPdf(pdf('5 0 obj << /Type /ObjStm /Filter /FlateDecode >>\nstream\nroto\nendstream'))).toBe(
      ILEGIBLE,
    );
    expect(await controlarPdf(pdf('5 0 obj << /Type /ObjStm /Filter /LZWDecode >>\nstream\nx\nendstream'))).toBe(
      ILEGIBLE,
    );
    expect(await controlarPdf(pdf('5 0 obj << /Type /ObjStm >> stream sin salto endstream'))).toBe(ILEGIBLE);
    // Bomba de descompresión: 11 MB que caben en unos pocos kB.
    expect(await controlarPdf(comprimido(' '.repeat(11_000_000)))).toBe(ILEGIBLE);
  });

  it('las fotos no pasan por el control de PDF', async () => {
    expect(await controlar('image/png', bytes('/JavaScript '))).toBe('');
  });
});
