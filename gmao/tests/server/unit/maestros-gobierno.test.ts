import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  activoDe,
  comprobarConversion,
  comprobarExterno,
  comprobarIdioma,
  comprobarPaso,
  convertir,
  distancia,
  estadoDe,
  posiblesDuplicados,
  type UnidadConvertible,
} from '../../../apps/server/src/features/maestros/domain/gobierno.ts';
import { NOMBRES_LISTAS } from '../../../apps/server/src/features/maestros/domain/listas.ts';
import { ApiException } from '../../../apps/server/src/shared/errors.ts';

const error = (f: () => unknown): { status: number; message: string } => {
  try {
    f();
  } catch (e) {
    if (e instanceof ApiException) return { status: e.status, message: e.message };
    throw e;
  }
  throw new Error('No ha fallado');
};

describe('estados de un código', () => {
  it('sin ficha, el estado sale de «activo»; solo lo activo se ofrece', () => {
    expect(estadoDe(null, 1)).toBe('activo');
    expect(estadoDe(undefined, 0)).toBe('suspendido');
    expect(estadoDe({ estado: 'obsoleto' }, 0)).toBe('obsoleto');
    expect(activoDe('activo')).toBe(1);
    for (const e of ['borrador', 'pendiente', 'suspendido', 'obsoleto', 'archivado'] as const)
      expect(activoDe(e)).toBe(0);
  });

  it('los pasos que se pueden dar y los que no, explicando cuáles valen', () => {
    expect(() => comprobarPaso('pendiente', 'activo')).not.toThrow();
    expect(() => comprobarPaso('activo', 'obsoleto')).not.toThrow();
    expect(() => comprobarPaso('obsoleto', 'archivado')).not.toThrow();
    const e = error(() => comprobarPaso('activo', 'borrador'));
    expect(e.status).toBe(409);
    expect(e.message).toBe('De activo no se pasa a borrador: solo a suspendido, obsoleto');
    expect(error(() => comprobarPaso('archivado', 'activo')).message).toContain('ya no cambia de estado');
    expect(error(() => comprobarPaso('activo', 'activo')).status).toBe(400);
  });
});

describe('conversión de unidades (factores del SI, BIPM 9.ª ed.)', () => {
  const u = (codigo: string, simbolo: string, dimension: string, factor: number | null, desplazamiento = 0) =>
    ({ codigo, simbolo, dimension, factor, desplazamiento }) satisfies UnidadConvertible;
  const m = u('M', 'm', 'longitud', 1);
  const mm = u('MM', 'mm', 'longitud', 0.001);
  const um = u('UM', 'µm', 'longitud', 0.000001);
  const celsius = u('GRADO-C', '°C', 'temperatura', 1, 273.15);
  const kelvin = u('K', 'K', 'temperatura', 1);
  const bar = u('BAR', 'bar', 'presion', 100000);
  const kpa = u('KPA', 'kPa', 'presion', 1000);
  const litro = u('L', 'l', 'volumen', 0.001);
  const ml = u('ML', 'ml', 'volumen', 0.000001);
  const kg = u('KG', 'kg', 'masa', 1);
  const ud = u('UD', 'ud', 'cantidad', null);
  const juego = u('JUEGO', 'juego', 'cantidad', null);

  it('valores a mano: 2,5 m = 2500 mm; 1500 µm = 1,5 mm; 2 bar = 200 kPa; 1 l = 1000 ml', () => {
    // 2,5 × 1 / 0,001 = 2500
    expect(convertir(2.5, m, mm)).toBe(2500);
    // 1500 × 10⁻⁶ / 10⁻³ = 1,5
    expect(convertir(1500, um, mm)).toBe(1.5);
    // 2 × 10⁵ / 10³ = 200
    expect(convertir(2, bar, kpa)).toBe(200);
    // 1 × 10⁻³ / 10⁻⁶ = 1000
    expect(convertir(1, litro, ml)).toBe(1000);
    expect(convertir(0.3, mm, m)).toBe(0.0003);
  });

  it('con desplazamiento: 25 °C = 298,15 K y 300 K = 26,85 °C', () => {
    // 25 × 1 + 273,15 = 298,15
    expect(convertir(25, celsius, kelvin)).toBe(298.15);
    // (300 − 273,15) / 1 = 26,85
    expect(convertir(300, kelvin, celsius)).toBe(26.85);
  });

  it('entre magnitudes distintas no se convierte, ni entre unidades que solo cuentan', () => {
    const e = error(() => convertir(1, m, kg));
    expect(e.status).toBe(409);
    expect(e.message).toBe('No se convierte «m» (longitud) en «kg» (masa): son magnitudes distintas');
    expect(error(() => convertir(1, ud, juego)).status).toBe(409);
    expect(convertir(7, ud, ud)).toBe(7);
    expect(error(() => convertir(Number.NaN, m, mm)).status).toBe(400);
  });

  it('cómo se convierte una unidad se comprueba', () => {
    expect(comprobarConversion('cantidad', 5, 3)).toEqual({ dimension: 'cantidad', factor: null, desplazamiento: 0 });
    expect(comprobarConversion('longitud', '0.01', '')).toEqual({
      dimension: 'longitud',
      factor: 0.01,
      desplazamiento: 0,
    });
    expect(error(() => comprobarConversion('sabor', 1, 0)).status).toBe(400);
    expect(error(() => comprobarConversion('longitud', 0, 0)).status).toBe(400);
    expect(error(() => comprobarConversion('longitud', -1, 0)).status).toBe(400);
  });
});

describe('posibles duplicados', () => {
  it('distancia de edición contada a mano', () => {
    expect(distancia('rodamiento', 'rodamientos')).toBe(1);
    expect(distancia('kitten', 'sitting')).toBe(3);
    expect(distancia('', 'abc')).toBe(3);
    expect(distancia('igual', 'igual')).toBe(0);
  });

  it('las mismas palabras en otro orden, o casi el mismo nombre; los cortos y distintos no', () => {
    const f = (codigo: string, nombre: string) => ({ codigo, nombre });
    const r = posiblesDuplicados([
      f('A', 'Rodamiento de bolas'),
      f('B', 'Bolas, rodamiento'),
      f('C', 'Rodamiento'),
      f('D', 'Rodamientos'),
      f('E', 'Eje'),
      f('F', 'Ejes'),
      f('G', 'Correa trapezoidal'),
    ]);
    expect(r.map((d) => [d.a.codigo, d.b.codigo, d.motivo])).toEqual([
      ['A', 'B', 'Las mismas palabras'],
      ['C', 'D', 'Casi el mismo nombre'],
    ]);
  });
});

describe('códigos externos e idiomas', () => {
  it('sistema y código externo con su tamaño; el idioma con dos letras y que no sea el español', () => {
    expect(comprobarExterno(' SAP ', ' 4711 ')).toEqual({ sistema: 'SAP', codigo: '4711' });
    expect(error(() => comprobarExterno('', 'x')).status).toBe(400);
    expect(error(() => comprobarExterno('SAP', '')).status).toBe(400);
    expect(comprobarIdioma('en')).toBe('en');
    expect(error(() => comprobarIdioma('es')).status).toBe(400);
    expect(error(() => comprobarIdioma('english')).status).toBe(400);
  });
});

describe('el contrato y las tablas maestras', () => {
  it('el contrato lista las mismas tablas maestras que el programa', () => {
    const yaml = readFileSync(
      new URL('../../../packages/contracts/components/schemas/ListaMaestra.yaml', import.meta.url),
      'utf8',
    );
    const enContrato = [...yaml.matchAll(/^ {2}- (\S+)$/gm)].map((m) => m[1]);
    expect(enContrato).toEqual(NOMBRES_LISTAS);
  });
});
