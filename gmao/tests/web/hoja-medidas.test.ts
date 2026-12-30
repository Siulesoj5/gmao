import { describe, expect, it } from 'vitest';
import type { Caracteristica, FichaControl } from '#lib/features/calidad/controles.ts';
import { hojaVacia, leerMedidas, leerNumero, TITULOS } from '#lib/features/calidad/hoja-medidas.ts';
import { textoDeCsv } from '#lib/features/importar/hoja.ts';

const c = (x: Partial<Caracteristica>) =>
  ({ tipo: 'numero', unidad: '', opciones: [], magnitud: null, exige_aparato: false, ...x }) as Caracteristica;
const diametro = c({ clave: 'd', nombre: 'Diámetro', unidad: 'mm', magnitud: 'longitud' });
const x = {
  piezas: [3, 7],
  caracteristicas: [
    diametro,
    c({ clave: 'r', nombre: '¿Sin rebabas?', tipo: 'si_no' }),
    c({ clave: 'a', nombre: 'Acabado', tipo: 'lista', opciones: ['Fino', 'Basto'] }),
  ],
  medidas: [{ pieza: 3, clave: 'd', valor: 25.01, texto: '' }],
} as unknown as FichaControl;
const pie = { id: 4, codigo: 'PIE-1', magnitud: 'longitud', sirve: true };
const leer = (...filas: (string | number | boolean | null)[][]) => leerMedidas(x, [TITULOS, ...filas], [pie]);
const error = (...fila: (string | number | null)[]) => leer(fila).errores[0]?.texto;

describe('medidas desde una hoja', () => {
  it('la hoja trae una fila por cada medida que falta', () => {
    expect(hojaVacia(x).map((f) => f.slice(0, 3))).toEqual([
      [3, '¿Sin rebabas?', ''],
      [3, 'Acabado', ''],
      [7, 'Diámetro', 'mm'],
      [7, '¿Sin rebabas?', ''],
      [7, 'Acabado', ''],
    ]);
    expect(leerMedidas(x, [TITULOS, ...hojaVacia(x)], [])).toMatchObject({ medidas: [], errores: [], vacias: 5 });
  });

  it('entiende la coma, el punto, el sí y las opciones sin tildes ni mayúsculas', () => {
    const r = leer(
      ['7', 'diametro', 'mm', '25,013', 'pie-1', '0,002', ''],
      [7, '¿Sin rebabas?', '', true, '', '', ''],
      ['7', 'Acabado', '', 'fino', '', '', ''],
      ['3', '¿Sin rebabas?', '', '', '', '', 'Se ha caído'],
      ['3', 'Diámetro', 'mm', '25.01', '', '', ''],
    );
    expect(r.errores).toEqual([]);
    expect(r.iguales).toBe(1);
    expect(r.medidas).toEqual([
      { pieza: 7, clave: 'd', valor: 25.013, texto: '', incertidumbre: 0.002, instrumento_id: 4 },
      { pieza: 7, clave: 'r', valor: 1, texto: '', incertidumbre: null, instrumento_id: null },
      { pieza: 7, clave: 'a', valor: null, texto: 'Fino', incertidumbre: null, instrumento_id: null },
      { pieza: 3, clave: 'r', valor: null, texto: 'Se ha caído', incertidumbre: null, instrumento_id: null },
    ]);
  });

  it('dice qué está mal en cada fila', () => {
    expect(error(7, 'Diámetro', 'in', 0.98)).toBe('está en in y se pide en mm');
    expect(error(7, 'Diámetro', '', 25)).toBe('falta la unidad (mm)');
    expect(error(7, 'Diámetro', 'mm', '1.025,3')).toBe('«1.025,3» no es un número');
    expect(error(5, 'Diámetro', 'mm', 25)).toContain('la pieza 5 no es');
    expect(error(7, 'Largo', 'mm', 25)).toContain('no está en el plan');
    expect(error(7, 'Acabado', '', 'regular')).toContain('Fino, Basto');
    expect(error(7, 'Diámetro', 'mm', 25, 'PIE-9')).toBe('el aparato PIE-9 no existe');
    expect(error(3, 'Diámetro', 'mm', 25.02)).toContain('ya está apuntada con otro valor');
    expect(error(7, 'Diámetro', 'mm', 25, '', -1)).toContain('incertidumbre');
    const dos = leer([7, 'Diámetro', 'mm', 25], [7, 'Diámetro', 'mm', 26]);
    expect(dos.errores).toEqual([{ fila: 3, texto: 'Diámetro de la pieza 7 está dos veces' }]);
    expect(
      leerMedidas(
        x,
        [
          ['Pieza', 'Medida'],
          [7, 25],
        ],
        [],
      ).errores,
    ).toEqual([{ fila: 1, texto: 'Falta la columna «Qué se mide»' }]);
  });

  it('dos con el mismo nombre no se confunden, y el aparato tiene que servir', () => {
    const y = { ...x, medidas: [], caracteristicas: [diametro, { ...diametro, clave: 'd2', exige_aparato: true }] };
    expect(hojaVacia(y).map((f) => f[1])).toEqual(['Diámetro', 'Diámetro (2)', 'Diámetro', 'Diámetro (2)']);
    const con = (aparato: string, a = pie) => leerMedidas(y, [TITULOS, [7, 'Diámetro (2)', 'mm', 25, aparato]], [a]);
    expect(con('PIE-1').medidas[0]?.clave).toBe('d2');
    expect(con('').errores[0]?.texto).toBe('di con qué aparato se ha medido');
    expect(con('PIE-1', { ...pie, sirve: false }).errores[0]?.texto).toContain('no se puede medir');
    expect(con('PIE-1', { ...pie, magnitud: 'presion' }).errores[0]?.texto).toBe('PIE-1 no mide eso');
  });

  it('un vacío no es un cero, y un CSV de Excel antiguo conserva las tildes', () => {
    expect([leerNumero(''), leerNumero('0'), leerNumero('-1,5'), leerNumero('1 000')]).toEqual([null, 0, -1.5, null]);
    expect(textoDeCsv(new Uint8Array([68, 105, 0xe1]).buffer)).toBe('Diá');
    expect(textoDeCsv(new TextEncoder().encode('Diá').buffer as ArrayBuffer)).toBe('Diá');
  });
});
