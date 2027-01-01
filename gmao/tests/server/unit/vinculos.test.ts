import { describe, expect, it } from 'vitest';
import { porQueNoSeCierra, tituloPara } from '../../../apps/server/src/features/ordenes/domain/vinculos.ts';

describe('órdenes de una misma avería', () => {
  it('espera a las abiertas, pide explicación por las canceladas y no frena si están cerradas', () => {
    expect(porQueNoSeCierra([], '')).toBeNull();
    expect(porQueNoSeCierra([{ id: 3, estado: 'cerrada' }], '')).toBeNull();
    // Terminada no basta: falta validarla. Un comentario no se la salta.
    expect(porQueNoSeCierra([{ id: 3, estado: 'terminada' }], 'Da igual')).toContain('orden 3');
    expect(porQueNoSeCierra([{ id: 3, estado: 'cancelada' }], '')).toContain('explica');
    expect(porQueNoSeCierra([{ id: 3, estado: 'cancelada' }], 'Lo hizo el fabricante')).toBeNull();
  });

  it('propone un título que cabe', () => {
    expect(tituloPara('diagnostico', 'No arranca')).toBe('Averiguar qué pasa: No arranca');
    expect(tituloPara('verificacion', 'x'.repeat(200))).toHaveLength(160);
  });
});
