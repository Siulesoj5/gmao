import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { claveColumna as claveDelServidor } from '../../../apps/server/src/features/importar/domain/correspondencia.ts';
import {
  aObjetos,
  campoDeTitulo,
  claveColumna,
  columnaDe,
  fechaDeExcel,
  filasDeHoja,
  leerCsv,
  leerXlsx,
  textosCompartidos,
} from '#lib/features/importar/hoja.ts';

/** Un ZIP mínimo (cabeceras locales, directorio central y fin), como los que guarda Excel. */
function zip(archivos: Record<string, string>, comprimir = true): ArrayBuffer {
  const partes: Buffer[] = [];
  const central: Buffer[] = [];
  let desplazamiento = 0;
  for (const [nombre, texto] of Object.entries(archivos)) {
    const n = Buffer.from(nombre);
    const crudo = Buffer.from(texto);
    const datos = comprimir ? deflateRawSync(crudo) : crudo;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(comprimir ? 8 : 0, 8);
    local.writeUInt32LE(datos.length, 18);
    local.writeUInt32LE(crudo.length, 22);
    local.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(comprimir ? 8 : 0, 10);
    c.writeUInt32LE(datos.length, 20);
    c.writeUInt32LE(crudo.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(desplazamiento, 42);
    partes.push(local, n, datos);
    central.push(c, n);
    desplazamiento += 30 + n.length + datos.length;
  }
  const dir = Buffer.concat(central);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(Object.keys(archivos).length, 8);
  fin.writeUInt16LE(Object.keys(archivos).length, 10);
  fin.writeUInt32LE(dir.length, 12);
  fin.writeUInt32LE(desplazamiento, 16);
  const todo = Buffer.concat([...partes, dir, fin]);
  return todo.buffer.slice(todo.byteOffset, todo.byteOffset + todo.length) as ArrayBuffer;
}

const COMPARTIDOS =
  '<sst><si><t>Código</t></si><si><t>Nombre</t></si><si><r><t>Torno </t></r><r><t>CNC</t></r></si><si><t>A &amp; B</t></si></sst>';
const HOJA =
  '<worksheet><sheetData>' +
  '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="inlineStr"><is><t>Puesta en servicio</t></is></c></row>' +
  '<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2" t="s"><v>2</v></c><c r="D2"><v>45292</v></c></row>' +
  '<row r="3"><c r="A3"/></row>' +
  '</sheetData></worksheet>';

describe('leer hojas de cálculo', () => {
  it('CSV de Excel en español: punto y coma, comillas y saltos de línea dentro', () => {
    const t = '\ufeffcódigo;nombre;notas\r\nT-01;"Torno ""grande""";"dos\nlíneas"\r\n;;\r\n';
    expect(leerCsv(t)).toEqual([
      ['código', 'nombre', 'notas'],
      ['T-01', 'Torno "grande"', 'dos\nlíneas'],
    ]);
    expect(leerCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('letras de columna (A = 0, Z = 25, AA = 26, BA = 52)', () => {
    expect(columnaDe('A1')).toBe(0);
    expect(columnaDe('Z9')).toBe(25);
    expect(columnaDe('AA1')).toBe(26);
    expect(columnaDe('AB3')).toBe(27);
    expect(columnaDe('BA10')).toBe(52);
  });

  it('fechas de Excel: 45292 es el 1/1/2024 y 45658 el 1/1/2025 (2024 es bisiesto)', () => {
    expect(fechaDeExcel(45292)).toBe('2024-01-01');
    expect(fechaDeExcel(45658)).toBe('2025-01-01');
  });

  it('textos compartidos y filas, con huecos y filas vacías', () => {
    const t = textosCompartidos(COMPARTIDOS);
    expect(t).toEqual(['Código', 'Nombre', 'Torno CNC', 'A & B']);
    expect(filasDeHoja(HOJA, t)).toEqual([
      ['Código', 'Nombre', null, 'Puesta en servicio'],
      ['A & B', 'Torno CNC', null, 45292],
    ]);
  });

  it('títulos a campos: sin tildes, minúsculas y alias', () => {
    expect(campoDeTitulo(' Código ', {})).toBe('codigo');
    expect(campoDeTitulo('Puesta en servicio', { puesta_en_servicio: 'fecha_puesta_servicio' })).toBe(
      'fecha_puesta_servicio',
    );
  });

  it('quita el apóstrofo que se pone al bajar una hoja, y solo ese', () => {
    expect(leerCsv("codigo;nombre\n'=A1;'Torno'\n'-X;O'Hara")).toEqual([
      ['codigo', 'nombre'],
      ['=A1', "'Torno'"],
      ['-X', "O'Hara"],
    ]);
  });

  it('lee un .xlsx comprimido y otro sin comprimir', async () => {
    for (const comprimir of [true, false]) {
      const filas = await leerXlsx(
        zip({ 'xl/sharedStrings.xml': COMPARTIDOS, 'xl/worksheets/sheet1.xml': HOJA }, comprimir),
      );
      expect(aObjetos(filas, { puesta_en_servicio: 'fecha' }, ['fecha'])).toEqual([
        { codigo: 'A & B', nombre: 'Torno CNC', fecha: '2024-01-01' },
      ]);
    }
  });

  it('un archivo que no es ZIP da un error claro', async () => {
    await expect(leerXlsx(new ArrayBuffer(40))).rejects.toThrow('no es un .xlsx válido');
  });
});

describe('títulos de columna para las correspondencias', () => {
  it('la pantalla los deja igual que los compara el servidor', () => {
    for (const t of ['Nº Equipo', '  Denominación ', 'Año fab.', 'Coste/hora (€)', 'ÚLTIMA REVISIÓN']) {
      expect(claveColumna(t)).toBe(claveDelServidor(t));
    }
    expect(claveColumna('Coste/hora (€)')).toBe('coste_hora');
  });
});
