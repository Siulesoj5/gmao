import { describe, expect, it } from 'vitest';
import { leerArchivo, nombreLimpio } from '../../../apps/server/src/features/adjuntos/domain/archivo.ts';
import {
  CIFRADO,
  controlar,
  controlarZip,
  ILEGIBLE,
  MACROS,
} from '../../../apps/server/src/features/adjuntos/domain/control.ts';
import { FORMATOS } from '../../../apps/server/src/features/adjuntos/domain/formatos.ts';
import { OTROS } from '../../../apps/web/src/lib/features/adjuntos/elegidos.ts';
import { zip } from '../support/zip.ts';

const OTRO = 'application/octet-stream';
const b64 = (t: string | Uint8Array) => Buffer.from(t as string, 'latin1').toString('base64');
const lee = (nombre: string, datos: string | Uint8Array, solo = false) => leerArchivo(OTRO, b64(datos), nombre, solo);

describe('formatos que se guardan además de fotos y PDF', () => {
  it('la web y el servidor admiten los mismos', () => {
    expect([...OTROS].sort()).toEqual(Object.keys(FORMATOS).sort());
  });

  it('reconoce cada uno por su terminación y su contenido', () => {
    expect(lee('Plano.DWG', 'AC1032 resto\0').tipo).toBe('application/acad');
    expect(lee('pieza.step', 'ISO-10303-21;\nHEADER;').tipo).toBe('model/step');
    expect(lee('horas.csv', 'a;b\n1;2').tipo).toBe('text/csv');
    expect(lee('horas.xlsx', zip(['xl/workbook.xml'])).tipo).toContain('spreadsheetml');
    expect(lee('linea.zap17', '\x01\x02\0').tipo).toBe(OTRO);
  });

  it.each([
    ['plano.dwg', 'esto no es un plano'],
    ['horas.xlsx', 'a;b'],
    ['horas.csv', 'a\0b'],
    ['viejo.xls', 'PK\x03\x04'],
    ['copia.zap17', 'MZ\x90\0'],
    ['copia.acd', '\x7fELF'],
  ])('rechaza %s si por dentro es otra cosa', (nombre, datos) => {
    expect(() => lee(nombre, datos)).toThrow('no coincide con su tipo');
  });

  it('rechaza lo que no está en la lista, y en un título solo valen fotos y PDF', () => {
    for (const n of ['programa.exe', 'pagina.html', 'sin-nada', 'dibujo.svg', 'x.constructor'])
      expect(() => lee(n, 'hola')).toThrow('no se admite');
    expect(() => lee('horas.csv', 'a;b', true)).toThrow('Solo se admiten fotos');
  });

  it('un nombre muy largo conserva la terminación', () => {
    const n = nombreLimpio(`${'a'.repeat(200)}.xlsx`);
    expect(n).toHaveLength(120);
    expect(n.endsWith('.xlsx')).toBe(true);
  });
});

describe('control de lo que llevan dentro', () => {
  it('deja pasar lo corriente', async () => {
    expect(await controlar(OTRO, zip(['xl/workbook.xml', 'xl/embeddings/Microsoft_Excel_Sheet1.xlsx']))).toBe('');
    expect(await controlar('text/csv', Uint8Array.from(Buffer.from('a;b')))).toBe('');
  });

  it.each([
    ['xl/vbaProject.bin', MACROS],
    ['Basic/Standard/Modulo.xml', MACROS],
    ['word/embeddings/oleObject1.bin', 'lleva otros archivos dentro'],
    ['copia/instalar.EXE', 'lleva programas dentro'],
  ])('retiene un archivo con %s', (dentro, motivo) => {
    expect(controlarZip(zip(['a.txt', dentro]))).toBe(motivo);
  });

  it('retiene lo que no puede mirar', () => {
    expect(controlarZip(zip(['a.txt'], { cifrado: true }))).toBe(CIFRADO);
    expect(controlarZip(zip([]))).toBe(ILEGIBLE);
    expect(controlarZip(zip(['a.txt']).subarray(0, 40))).toBe(ILEGIBLE);
    expect(controlarZip(zip(['a.txt'], { cuantos: 3 }))).toBe(ILEGIBLE);
  });

  it('también las macros de un Excel antiguo', async () => {
    const ole = (t: string) =>
      Uint8Array.from([...[0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], ...Buffer.from(t, 'utf16le')]);
    expect(await controlar('application/vnd.ms-excel', ole('Workbook'))).toBe('');
    expect(await controlar('application/vnd.ms-excel', ole('_VBA_PROJECT'))).toBe(MACROS);
  });
});
