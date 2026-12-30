import { describe, expect, it } from 'vitest';
import {
  type DatosPuestaEnMarcha,
  faltaParaActivar,
  pasosPuestaEnMarcha,
  preparacion,
} from '../../../apps/server/src/features/organizaciones/domain/puesta-en-marcha.ts';

/** Puesta en marcha de una organización: qué pasos hay, cuáles frenan la activación y cómo se cuenta lo hecho. */
const base: DatosPuestaEnMarcha = {
  responsable: true,
  estadoPadre: 'activa',
  derecho: 'vigente',
  versionesConfiguracion: 0,
  plantillas: 2,
  personas: 3,
  invitaciones: 1,
  ubicaciones: 0,
};

describe('pasos de la puesta en marcha', () => {
  it('primero los obligatorios y luego los recomendados; sin organización de arriba no se pide que esté en uso', () => {
    expect(pasosPuestaEnMarcha(base).map((p) => [p.clave, p.obligatorio])).toEqual([
      ['responsable', true],
      ['arriba', true],
      ['derecho', true],
      ['configuracion', false],
      ['personas', false],
      ['ubicaciones', false],
    ]);
    expect(pasosPuestaEnMarcha({ ...base, estadoPadre: null }).map((p) => p.clave)).not.toContain('arriba');
  });

  it('dice lo que hay en palabras de la persona', () => {
    const [, , , configuracion, personas, ubicaciones] = pasosPuestaEnMarcha(base);
    expect(configuracion!.detalle).toBe('Lo hereda todo de arriba. Hay 2 plantillas que puedes aplicar');
    expect(personas!.detalle).toBe('3 personas, 1 invitación pendiente');
    expect(ubicaciones!.detalle).toMatch(/Aún no hay ninguna/);
  });
});

describe('estado de preparación', () => {
  it('cuenta a mano: 4 de 6 hechos son el 66 % (hacia abajo), y sin nada obligatorio pendiente se puede usar', () => {
    // Hechos: responsable, arriba, derecho y personas. Faltan configuración y ubicaciones. 4 × 100 / 6 = 66,7 → 66.
    expect(preparacion(pasosPuestaEnMarcha(base))).toEqual({
      estado: 'usable',
      hechos: 4,
      total: 6,
      porcentaje: 66,
      falta: [],
    });
    // 5 de 6: 83,3 → 83. Con todo hecho, 100 y «lista».
    expect(preparacion(pasosPuestaEnMarcha({ ...base, ubicaciones: 4 })).porcentaje).toBe(83);
    expect(preparacion(pasosPuestaEnMarcha({ ...base, ubicaciones: 4, versionesConfiguracion: 1 }))).toMatchObject({
      estado: 'lista',
      porcentaje: 100,
    });
  });

  it('un derecho caducado, por empezar o suspendido es obligatorio y frena la activación; la gracia o no tener, no', () => {
    for (const derecho of ['caducado', 'por_empezar', 'suspendido'] as const) {
      const p = preparacion(pasosPuestaEnMarcha({ ...base, derecho }));
      expect(p.estado).toBe('incompleta');
      expect(p.falta).toHaveLength(1);
      expect(faltaParaActivar('alta', 'activa', { ...base, derecho })[0]).toMatch(/derecho de uso/);
    }
    for (const derecho of ['gracia', 'sin_derecho'] as const)
      expect(faltaParaActivar('alta', 'prueba', { ...base, derecho })).toEqual([]);
  });

  it('lo recomendado no frena: sin personas ni ubicaciones ni configuración propia se puede activar', () => {
    const vacia = { ...base, personas: 0, invitaciones: 0, ubicaciones: 0 };
    expect(preparacion(pasosPuestaEnMarcha(vacia))).toMatchObject({ estado: 'usable', hechos: 3, porcentaje: 50 });
    expect(faltaParaActivar('alta', 'activa', vacia)).toEqual([]);
  });
});
