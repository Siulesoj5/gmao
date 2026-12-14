import { describe, expect, it } from 'vitest';
import { accionPrincipal, fechaCorta, tonoEstado } from '#lib/features/ordenes/etiquetas.ts';

describe('etiquetas de las órdenes', () => {
  it('destaca la acción que hace avanzar la orden, no la de pararla', () => {
    expect(accionPrincipal(['pausar', 'terminar'])).toBe('terminar');
    expect(accionPrincipal(['aprobar', 'rechazar'])).toBe('aprobar');
    expect(accionPrincipal(['cerrar', 'reabrir'])).toBe('cerrar');
    expect(accionPrincipal(['cancelar'])).toBeUndefined();
  });

  it('resalta lo que espera a alguien y pone en verde lo cerrado', () => {
    expect([tonoEstado('aviso'), tonoEstado('en_espera'), tonoEstado('cerrada'), tonoEstado('en_curso')]).toEqual([
      'alerta',
      'alerta',
      'bien',
      '',
    ]);
  });

  it('sin fecha, una raya', () => {
    expect(fechaCorta(null)).toBe('—');
  });
});
