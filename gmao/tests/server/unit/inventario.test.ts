import { describe, expect, it } from 'vitest';
import {
  comprobarCierre,
  comprobarResolucion,
  esDiscrepancia,
  recuento,
  resultadoDe,
} from '../../../apps/server/src/features/inventarios/domain/inventario.ts';

type L = Parameters<typeof recuento>[0][number];
const l = (resultado: L['resultado'], prevista: 0 | 1 = 1, resolucion: L['resolucion'] = null): L => ({
  resultado,
  prevista,
  resolucion,
});

describe('inventario de máquinas', () => {
  it('compara dónde debería estar con dónde se ha visto', () => {
    expect(resultadoDe(false, 3, 3)).toBe('localizada');
    expect(resultadoDe(false, null, null)).toBe('localizada');
    expect(resultadoDe(false, 3, 4)).toBe('otro_sitio');
    expect(resultadoDe(true, 3, null)).toBe('no_localizada');
  });

  it('sin mirar no es una discrepancia; una que no se esperaba, sí', () => {
    expect([l(null), l('localizada'), l('localizada', 0), l('no_localizada')].map(esDiscrepancia)).toEqual([
      ...[false, false, true, true],
    ]);
  });

  it('cada máquina se cuenta una sola vez', () => {
    const lista = [l('localizada'), l('otro_sitio'), l('no_localizada', 1, 'investigar'), l('otro_sitio', 0), l(null)];
    expect(recuento(lista)).toEqual({
      ...{ previstas: 4, localizadas: 1, otro_sitio: 1, no_localizadas: 1, no_previstas: 1, pendientes: 1 },
      por_resolver: 2,
    });
  });

  it('solo se traslada lo que se ha visto en otro sitio, y lo demás se explica', () => {
    const visto = { ...l('otro_sitio'), vista_id: 4 };
    expect(() => comprobarResolucion(visto, 'traslado', '')).not.toThrow();
    expect(() => comprobarResolucion(visto, 'baja', '')).toThrow('por qué');
    expect(() => comprobarResolucion({ ...l('no_localizada'), vista_id: null }, 'traslado', '')).toThrow('otro sitio');
    expect(() => comprobarResolucion({ ...l(null), vista_id: null }, 'investigar', 'x')).toThrow('nada que resolver');
  });

  it('no se cierra con cosas por resolver, ni con máquinas sin mirar si no se explica', () => {
    expect(() => comprobarCierre([l('no_localizada')], 'x')).toThrow('por resolver');
    expect(() => comprobarCierre([l(null)], '')).toThrow('sin mirar');
    expect(() => comprobarCierre([l(null), l('no_localizada', 1, 'investigar')], 'De viaje')).not.toThrow();
  });
});
