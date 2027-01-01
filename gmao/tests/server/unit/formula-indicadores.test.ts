import { describe, expect, it } from 'vitest';
import { CIFRAS, type ClaveCifra, type Valores } from '../../../apps/server/src/features/indicadores/domain/cifras.ts';
import {
  calcular,
  cifrasDe,
  leerFormula,
  legible,
  unidadDe,
} from '../../../apps/server/src/features/indicadores/domain/formula.ts';

const valores = (x: Partial<Record<ClaveCifra, number>>): Valores =>
  Object.fromEntries((Object.keys(CIFRAS) as ClaveCifra[]).map((k) => [k, { valor: x[k] ?? 0 }])) as unknown as Valores;
const v = valores({ horas_uso: 200, averias: 4, horas_parada: 8, coste: 1000, horas_trabajo: 10 });
const sale = (f: string) => calcular(leerFormula(f), v);

describe('la cuenta de un indicador propio', () => {
  it('respeta el orden de las operaciones y los paréntesis', () => {
    expect(sale('horas_uso / averias')).toBe(50);
    expect(sale('2 + 3 * averias')).toBe(14);
    expect(sale('(2 + 3) * averias')).toBe(20);
    // De izquierda a derecha: (200 / 4) / 2 = 25 y 20 - 4 - 1 = 15.
    expect(sale('horas_uso / averias / 2')).toBe(25);
    expect(sale('20 - averias - 1')).toBe(15);
    expect(sale('-averias + 1,5')).toBe(-2.5);
    expect(sale('AVERIAS*0.5')).toBe(2);
  });

  it('condiciones, mínimo, máximo y valor absoluto', () => {
    expect(sale('si(averias > 3; horas_parada; horas_uso)')).toBe(8);
    expect(sale('si(averias <= 3; horas_parada; horas_uso)')).toBe(200);
    expect(sale('min(horas_uso; horas_parada; 50)')).toBe(8);
    expect(sale('max(averias; 10)')).toBe(10);
    expect(sale('abs(horas_parada - horas_uso)')).toBe(192);
  });

  it('dividir entre cero no es cero, y lo que no se usa de un «si» no estorba', () => {
    expect(sale('coste / nc_abiertas')).toBeNull();
    expect(sale('si(nc_abiertas = 0; 0; averias / nc_abiertas)')).toBe(0);
    const sin = { ...v, horas_parada: { valor: 0, cobertura: { con: 0, de: 3 } } };
    expect(calcular(leerFormula('horas_parada / averias'), sin)).toBeNull();
  });

  it('dice en qué sale y no mezcla horas con euros', () => {
    const u = (f: string) => unidadDe(leerFormula(f));
    expect(u('coste / horas_uso')).toBe('€/h');
    expect(u('averias * 1000 / horas_uso')).toBe('1/h');
    expect(u('horas_uso / (horas_uso + horas_parada)')).toBe('');
    expect(u('horas_parada + 2')).toBe('h');
    expect(u('horas_trabajo * 30')).toBe('h');
    expect(u('horas_uso * horas_uso')).toBe('h²');
    expect(() => u('coste + horas_uso')).toThrow('sumar € con h');
    expect(() => u('si(averias > horas_uso; 1; 2)')).toThrow('comparar');
    expect(() => u('2 + 2')).toThrow('alguna cifra');
  });

  it('lo que no se entiende se dice, y no se ejecuta nada', () => {
    const casos: [string, string][] = [
      ['', 'Escribe la cuenta'],
      ['averias +', 'a medias'],
      ['(averias', 'Falta «)»'],
      ['averias averias', 'Sobra «averias»'],
      ['averias > 3', 'Sobra «>»'],
      ['constructor', 'No hay ninguna cifra'],
      ['__proto__', 'No hay ninguna cifra'],
      ['averias; DROP TABLE ordenes', 'Sobra «;»'],
      ["averias'", 'No entiendo'],
      ['process.exit(1)', 'No entiendo'],
      ['si(averias; 1)', 'tres partes'],
      ['abs(1; 2)', 'le sobran'],
      ['('.repeat(40) + 'averias' + ')'.repeat(40), 'demasiados paréntesis'],
      ['averias+'.repeat(80) + '1', 'demasiado larga'],
    ];
    for (const [f, dice] of casos) expect(() => leerFormula(f), f).toThrow(dice);
  });

  it('se lee con sus nombres', () => {
    expect(cifrasDe(leerFormula('coste / (coste + averias)'))).toEqual(['coste', 'averias']);
    expect(legible('horas_uso / averias', false)).toBe('Horas de uso ÷ Averías terminadas');
  });
});
