import { describe, expect, it } from 'vitest';
import {
  comprobarCambio,
  comprobarMantenimiento,
  plazos,
} from '../../../apps/server/src/features/expedientes/domain/expedientes.ts';

const cierre = { solucion: '', causa_raiz: '' };

describe('expedientes de soporte', () => {
  it('calcula los plazos de respuesta y resolución según la prioridad', () => {
    const desde = new Date('2026-12-30T10:00:00Z');
    // Urgente: respuesta en 1 h (11:00) y resolución en 8 h (18:00) del mismo día.
    expect(plazos(1, desde)).toEqual({ respuesta: '2026-12-30 11:00:00', resolucion: '2026-12-30 18:00:00' });
    // Normal: 8 h (18:00) y 72 h = 3 días (2 de enero a las 10:00, pasando el cambio de año).
    expect(plazos(3, desde)).toEqual({ respuesta: '2026-12-30 18:00:00', resolucion: '2027-01-02 10:00:00' });
    // Baja: 24 h (31 de diciembre, 10:00) y 168 h = 7 días (6 de enero, 10:00).
    expect(plazos(4, desde)).toEqual({ respuesta: '2026-12-31 10:00:00', resolucion: '2027-01-06 10:00:00' });
  });

  it('solo deja los cambios de estado previstos a cada uno', () => {
    expect(() => comprobarCambio('incidencia', 'abierto', 'en_curso', true, cierre)).not.toThrow();
    // Quien lo abrió no lo pone en curso ni lo resuelve él mismo.
    expect(() => comprobarCambio('incidencia', 'abierto', 'en_curso', false, cierre)).toThrow('no pasa a');
    expect(() =>
      comprobarCambio('incidencia', 'en_curso', 'resuelto', false, { solucion: 'x', causa_raiz: '' }),
    ).toThrow('no pasa a');
    // Pero sí lo reabre o lo cierra cuando está resuelto, y lo reactiva si el soporte espera algo de él.
    expect(() => comprobarCambio('incidencia', 'resuelto', 'en_curso', false, cierre)).not.toThrow();
    expect(() => comprobarCambio('incidencia', 'resuelto', 'cerrado', false, cierre)).not.toThrow();
    expect(() => comprobarCambio('incidencia', 'en_espera', 'en_curso', false, cierre)).not.toThrow();
    // Un expediente cerrado no se mueve.
    expect(() => comprobarCambio('incidencia', 'cerrado', 'en_curso', true, cierre)).toThrow('no pasa a');
  });

  it('para resolver hace falta la solución, y en un problema la causa raíz', () => {
    expect(() => comprobarCambio('incidencia', 'en_curso', 'resuelto', true, cierre)).toThrow('explica la solución');
    expect(() =>
      comprobarCambio('incidencia', 'en_curso', 'resuelto', true, { solucion: 'Reiniciado', causa_raiz: '' }),
    ).not.toThrow();
    expect(() =>
      comprobarCambio('problema', 'en_curso', 'resuelto', true, { solucion: 'Parche', causa_raiz: '' }),
    ).toThrow('causa raíz');
    expect(() =>
      comprobarCambio('problema', 'en_curso', 'resuelto', true, { solucion: 'Parche', causa_raiz: 'Índice que falta' }),
    ).not.toThrow();
  });

  it('el ámbito y la clase son de las intervenciones técnicas, y en ellas son obligatorios', () => {
    expect(() => comprobarMantenimiento('mantenimiento', 'certificados', 'preventivo')).not.toThrow();
    expect(() => comprobarMantenimiento('mantenimiento', '', 'preventivo')).toThrow('qué parte');
    expect(() => comprobarMantenimiento('mantenimiento', 'certificados', 'cualquiera')).toThrow('qué clase');
    expect(() => comprobarMantenimiento('incidencia', 'certificados', '')).toThrow('solo de las intervenciones');
    expect(() => comprobarMantenimiento('incidencia', '', '')).not.toThrow();
  });
});
