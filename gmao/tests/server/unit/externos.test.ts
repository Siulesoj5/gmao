import { describe, expect, it } from 'vitest';
import {
  desviacionDiaria,
  nivelStock,
  stockSeguridadSugerido,
  Z_NIVEL_SERVICIO_95,
} from '../../../apps/server/src/features/almacen/domain/stock-critico.ts';
import {
  faltanHabilitaciones,
  FALTA_EN_MAQUINA,
} from '../../../apps/server/src/features/habilitaciones/domain/habilitaciones.ts';
import { comprobarEjecucion, faltaAprobarGasto } from '../../../apps/server/src/features/ordenes/domain/externos.ts';
import { estadoCaducidad } from '../../../apps/server/src/features/panel/domain/caducidades.ts';
import {
  caducaPronto,
  homologacionVigente,
} from '../../../apps/server/src/features/proveedores/domain/homologacion.ts';

describe('stock crítico y de seguridad', () => {
  const r = { stock_critico: 2, stock_minimo: 4, punto_pedido: 6 };

  it('distingue crítico, seguridad, punto de pedido y bien', () => {
    expect(nivelStock({ ...r, disponible: 1 })).toBe('critico');
    expect(nivelStock({ ...r, disponible: 2 })).toBe('seguridad');
    expect(nivelStock({ ...r, disponible: 6 })).toBe('pedir');
    expect(nivelStock({ ...r, disponible: 7 })).toBe('ok');
  });

  it('un límite a cero no cuenta y sin punto de pedido vale el stock de seguridad', () => {
    expect(nivelStock({ stock_critico: 0, stock_minimo: 0, punto_pedido: null, disponible: 0 })).toBe('ok');
    expect(nivelStock({ stock_critico: 0, stock_minimo: 3, punto_pedido: null, disponible: 3 })).toBe('pedir');
  });

  it('desviación típica del consumo diario contando los días sin salidas (comprobado a mano)', () => {
    // 4 días, salidas [2, 2, 0, 0]: media 1, Σx²/N = 8/4 = 2, σ = √(2 − 1) = 1.
    expect(desviacionDiaria([2, 2], 4)).toBe(1);
    // 3 días, salidas [3, 0, 0]: media 1, Σx²/N = 9/3 = 3, σ = √2 ≈ 1,4142.
    expect(desviacionDiaria([3], 3)).toBeCloseTo(1.4142, 4);
    expect(desviacionDiaria([], 365)).toBe(0);
  });

  it('stock de seguridad SS = z · σ · √L (Silver, Pyke y Thomas, cap. 6; comprobado a mano)', () => {
    // z = 1,645 (95 %), σ = 2 ud/día, L = 9 días: 1,645 · 2 · 3 = 9,87.
    expect(stockSeguridadSugerido(Z_NIVEL_SERVICIO_95, 2, 9)).toBe(9.87);
    // σ = 1, L = 4: 1,645 · 1 · 2 = 3,29.
    expect(stockSeguridadSugerido(Z_NIVEL_SERVICIO_95, 1, 4)).toBe(3.29);
    expect(stockSeguridadSugerido(Z_NIVEL_SERVICIO_95, 0, 9)).toBe(0);
  });
});

describe('habilitaciones', () => {
  const hoy = '2026-12-20';

  it('falta lo que no tiene o tiene caducado', () => {
    expect(
      faltanHabilitaciones({
        requeridas: ['ELEC-CUA', 'ALTURA'],
        tiene: [
          { tipo: 'ELEC-CUA', caduca: null },
          { tipo: 'ALTURA', caduca: '2026-12-19' },
        ],
        enMaquina: [],
        usuarioId: 1,
        hoy,
      }),
    ).toEqual(['ALTURA']);
  });

  it('si la máquina tiene lista de personas, solo valen esas y sin caducar', () => {
    const enMaquina = [
      { usuario_id: 1, caduca: '2026-12-20' },
      { usuario_id: 2, caduca: '2026-01-01' },
    ];
    const base = { requeridas: [], tiene: [], enMaquina, hoy };
    expect(faltanHabilitaciones({ ...base, usuarioId: 1 })).toEqual([]);
    expect(faltanHabilitaciones({ ...base, usuarioId: 2 })).toEqual([FALTA_EN_MAQUINA]);
    expect(faltanHabilitaciones({ ...base, usuarioId: 3 })).toEqual([FALTA_EN_MAQUINA]);
  });
});

describe('homologación de proveedores y caducidades', () => {
  it('vale si está homologado y no ha caducado', () => {
    expect(homologacionVigente({ homologado: 1, homologado_hasta: null }, '2026-12-20')).toBe(true);
    expect(homologacionVigente({ homologado: 1, homologado_hasta: '2026-12-20' }, '2026-12-20')).toBe(true);
    expect(homologacionVigente({ homologado: 1, homologado_hasta: '2026-12-19' }, '2026-12-20')).toBe(false);
    expect(homologacionVigente({ homologado: 0, homologado_hasta: null }, '2026-12-20')).toBe(false);
  });

  it('avisa de lo que caduca dentro del plazo y de lo ya caducado', () => {
    expect(caducaPronto('2027-01-19', '2026-12-20', 30)).toBe(true);
    expect(caducaPronto('2027-01-20', '2026-12-20', 30)).toBe(false);
    expect(estadoCaducidad('2026-12-01', '2026-12-20', 30)).toBe('caducada');
    expect(estadoCaducidad('2027-01-10', '2026-12-20', 30)).toBe('pronto');
    expect(estadoCaducidad('2027-06-01', '2026-12-20', 30)).toBeNull();
  });
});

describe('órdenes externas y mixtas', () => {
  it('el gasto se aprueba solo si pasa del umbral y aún no está aprobado', () => {
    const o = { ejecucion: 'externa' as const, presupuesto_externo: 1200, gasto_aprobado: null };
    expect(faltaAprobarGasto(o, 500)).toBe(true);
    expect(faltaAprobarGasto(o, 1200)).toBe(false);
    expect(faltaAprobarGasto({ ...o, gasto_aprobado: '2026-12-20 10:00:00' }, 500)).toBe(false);
    expect(faltaAprobarGasto({ ...o, ejecucion: 'interna' }, 0)).toBe(false);
    expect(faltaAprobarGasto({ ...o, presupuesto_externo: null }, 0)).toBe(false);
  });

  it('una externa o mixta necesita proveedor y motivo', () => {
    expect(() => comprobarEjecucion('interna', null, null)).not.toThrow();
    expect(() => comprobarEjecucion('externa', null, 'GARANTIA')).toThrow(/proveedor/);
    expect(() => comprobarEjecucion('mixta', 3, null)).toThrow(/motivo/);
    expect(() => comprobarEjecucion('mixta', 3, 'CAPACIDAD')).not.toThrow();
  });
});
