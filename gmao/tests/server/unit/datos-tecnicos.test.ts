import { describe, expect, it } from 'vitest';
import {
  camposHusillo,
  camposRodamiento,
  frecuenciasDefecto,
} from '../../../apps/server/src/features/almacen/domain/datos-tecnicos.ts';
import {
  camposDesmontaje,
  comprobarContador,
  horasDePieza,
} from '../../../apps/server/src/features/componentes/domain/vida.ts';

describe('datos técnicos de rodamientos y husillos', () => {
  // SKF 6205-2RS del banco de ensayos de la Case Western Reserve University: 9 bolas de 0,3126 pulgadas en un diámetro
  // de paso de 1,537 pulgadas. Su web publica 3,5848 · 5,4152 · 0,39828 y, para la bola, 4,7135 (dos golpes por giro).
  it('las frecuencias de defecto coinciden con las comprobadas a mano para un 6205', () => {
    const f = frecuenciasDefecto({
      elementos: 9,
      diametro_elemento: 0.3126 * 25.4,
      diametro_paso: 1.537 * 25.4,
      angulo_contacto: 0,
    })!;
    // k = 0,3126 / 1,537 = 0,20338; 4,5 × (1 − k) = 3,5848; 4,5 × (1 + k) = 5,4152; (1 − k) / 2 = 0,3983.
    expect(f.pista_exterior).toBeCloseTo(3.5848, 4);
    expect(f.pista_interior).toBeCloseTo(5.4152, 4);
    expect(f.jaula).toBeCloseTo(0.3983, 4);
    // 1,537 / (2 × 0,3126) × (1 − k²) = 2,4584 × 0,95864 = 2,3567, la mitad de 4,7135.
    expect(f.elemento).toBeCloseTo(2.3567, 3);
    // Entre las dos pistas suman un golpe por cada bola y vuelta.
    expect(f.pista_exterior + f.pista_interior).toBeCloseTo(9, 10);
  });

  it('el ángulo de contacto cuenta: 16 bolas, d/D = 0,2 y 60° (coseno 0,5) dan k = 0,1', () => {
    const f = frecuenciasDefecto({ elementos: 16, diametro_elemento: 10, diametro_paso: 50, angulo_contacto: 60 })!;
    expect(f.pista_exterior).toBeCloseTo(7.2, 10);
    expect(f.pista_interior).toBeCloseTo(8.8, 10);
    expect(f.elemento).toBeCloseTo(2.475, 10);
    expect(f.jaula).toBeCloseTo(0.45, 10);
  });

  it('sin la geometría completa no hay frecuencias', () => {
    expect(
      frecuenciasDefecto({ elementos: 9, diametro_elemento: null, diametro_paso: 39, angulo_contacto: 0 }),
    ).toBeNull();
  });

  it('rechaza medidas imposibles', () => {
    const r = { tipo: 'rigido_bolas', diametro_interior: 25, diametro_exterior: 52 };
    expect(camposRodamiento(r)).toMatchObject({ angulo_contacto: 0, carga_dinamica: null });
    expect(() => camposRodamiento({ ...r, diametro_exterior: 25 })).toThrow('mayor que el interior');
    expect(() => camposRodamiento({ ...r, diametro_paso: 60 })).toThrow('entre el interior y el exterior');
    expect(() => camposRodamiento({ ...r, diametro_elemento: 14 })).toThrow('no cabe');
    expect(() => camposRodamiento({ ...r, elementos: 8.5 })).toThrow('entero');
    expect(() => camposRodamiento({ ...r, carga_dinamica: 0 })).toThrow('mayor que cero');
    expect(() => camposHusillo({ diametro_nominal: 32, paso: 10, clase_tolerancia: 4 })).toThrow('ISO 3408-3');
    expect(() => camposHusillo({ diametro_nominal: 32 })).toThrow('Paso');
  });
});

describe('horas de una pieza montada', () => {
  it('cuentan las del contador desde que se montó, más las que ya traía', () => {
    const p = { horas_montaje: 1000, horas_previas: 0, horas_desmontaje: null };
    expect(horasDePieza(p, 1450.5)).toBe(450.5);
    expect(horasDePieza({ ...p, horas_previas: 200 }, 1450)).toBe(650);
    expect(horasDePieza({ ...p, horas_desmontaje: 1300 }, 1450)).toBe(300);
  });

  it('el contador no va hacia atrás ni se adelanta, y no se quita antes de montar', () => {
    expect(() => comprobarContador(2000, null, 1450)).toThrow('no pueden pasar');
    expect(() => comprobarContador(1000, 900, 1450)).toThrow('menos horas');
    expect(() => camposDesmontaje({ desmontado: '2026-01-01', motivo: 'fallo' }, '2026-02-01')).toThrow('antes');
    expect(() => camposDesmontaje({ desmontado: '2999-01-01', motivo: 'fallo' }, '2026-02-01')).toThrow(
      'no ha llegado',
    );
  });
});
