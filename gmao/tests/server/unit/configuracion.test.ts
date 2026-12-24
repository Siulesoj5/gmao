import { describe, expect, it } from 'vitest';
import {
  aplicarPeticion,
  comprobarCategoria,
  comprobarFechaEfecto,
  comprobarRevisor,
  diferencias,
  type EstadoConfiguracion,
  estadoPropio,
  leerEstado,
  motivosDeRiesgo,
  peticionHacia,
  resumen,
} from '../../../apps/server/src/features/organizaciones/domain/versiones.ts';

/** Una configuración propia de ejemplo: el almacén apagado y la moneda en dólares, impuesta a las de debajo. */
const base = (): EstadoConfiguracion => ({
  modulos: { almacen: { valor: false, obligatorio: false } },
  ajustes: { moneda: { valor: 'USD', obligatorio: true } },
});

describe('el estado propio de una organización', () => {
  it('se queda solo con lo puesto en ella, no con lo de las demás', () => {
    const e = estadoPropio(
      3,
      [
        { organizacion_id: 3, clave: 'almacen', valor: false },
        { organizacion_id: 1, clave: 'costes', valor: false, obligatorio: true },
      ],
      [{ organizacion_id: 3, clave: 'moneda', valor: 'USD', obligatorio: true }],
    );
    expect(e).toEqual(base());
  });

  it('al leer una versión guardada, se descarta lo que ya no existe en el programa', () => {
    const e = leerEstado(
      JSON.stringify({
        modulos: { almacen: { valor: false }, teletransporte: { valor: true } },
        ajustes: {
          moneda: { valor: 'USD', obligatorio: true },
          color_favorito: { valor: 'azul' },
          dias_aviso_caducidad: { valor: 7 },
        },
      }),
    );
    expect(e).toEqual(base());
    expect(leerEstado('esto no es JSON')).toEqual({ modulos: {}, ajustes: {} });
  });
});

describe('diferencias entre configuraciones', () => {
  it('dice qué cambia, de qué a qué, y null donde se hereda', () => {
    const despues: EstadoConfiguracion = {
      modulos: { almacen: { valor: true, obligatorio: false } },
      ajustes: { dias_aviso_caducidad: { valor: '15', obligatorio: false } },
    };
    expect(diferencias(base(), despues)).toEqual([
      {
        tipo: 'modulo',
        clave: 'almacen',
        nombre: 'Almacén de repuestos y herramientas',
        antes: { valor: false, obligatorio: false },
        despues: { valor: true, obligatorio: false },
      },
      expect.objectContaining({ clave: 'moneda', antes: { valor: 'USD', obligatorio: true }, despues: null }),
      expect.objectContaining({
        clave: 'dias_aviso_caducidad',
        antes: null,
        despues: { valor: '15', obligatorio: false },
      }),
    ]);
    expect(diferencias(base(), base())).toEqual([]);
  });

  it('el resumen cuenta cada cambio en una línea, antes → después', () => {
    const d = diferencias(base(), { modulos: {}, ajustes: { moneda: { valor: 'EUR', obligatorio: false } } });
    expect(resumen(d)).toBe('Almacén de repuestos y herramientas: no → heredado; Moneda: USD (obligatorio) → EUR');
    expect(
      resumen(
        diferencias(
          { modulos: {}, ajustes: {} },
          { modulos: {}, ajustes: { sugerencias_anonimas: { valor: '0', obligatorio: false } } },
        ),
      ),
    ).toBe('Se pueden enviar sugerencias anónimas: heredado → no');
  });
});

describe('aplicar una petición', () => {
  it('pone, quita (null: vuelve a heredar) y cambia solo lo obligatorio sin tocar el valor', () => {
    const e = aplicarPeticion(base(), {
      modulos: { almacen: null, costes: false },
      ajustes: { dias_aviso_caducidad: '10' },
      obligatorios: { moneda: false, costes: true },
    });
    expect(e).toEqual({
      modulos: { costes: { valor: false, obligatorio: true } },
      ajustes: {
        moneda: { valor: 'USD', obligatorio: false },
        dias_aviso_caducidad: { valor: '10', obligatorio: false },
      },
    });
  });

  it('no cambia el estado de partida', () => {
    const antes = base();
    aplicarPeticion(antes, { modulos: { almacen: true } });
    expect(antes).toEqual(base());
  });
});

describe('restaurar una versión y aplicar una plantilla', () => {
  const ahora: EstadoConfiguracion = {
    modulos: { costes: { valor: false, obligatorio: false } },
    ajustes: { moneda: { valor: 'EUR', obligatorio: false } },
  };

  it('restaurar deja exactamente lo que había: quita lo que entonces no estaba', () => {
    const p = peticionHacia(ahora, base());
    expect(aplicarPeticion(ahora, p)).toEqual(base());
    expect(p.modulos).toEqual({ almacen: false, costes: null });
  });

  it('una plantilla solo pone sus valores: lo que no trae se queda como está', () => {
    const p = peticionHacia(ahora, base(), true);
    expect(aplicarPeticion(ahora, p)).toEqual({
      modulos: { almacen: { valor: false, obligatorio: false }, costes: { valor: false, obligatorio: false } },
      ajustes: { moneda: { valor: 'USD', obligatorio: true } },
    });
  });
});

describe('cambios de riesgo', () => {
  const de = (antes: EstadoConfiguracion, despues: EstadoConfiguracion) => motivosDeRiesgo(diferencias(antes, despues));
  const vacio: EstadoConfiguracion = { modulos: {}, ajustes: {} };

  it('apagar un módulo, cambiar un umbral de gasto o imponer algo a las de debajo es de riesgo', () => {
    expect(de(vacio, { modulos: { almacen: { valor: false, obligatorio: false } }, ajustes: {} })).toEqual([
      'apagar «Almacén de repuestos y herramientas»',
    ]);
    expect(
      de(vacio, { modulos: {}, ajustes: { umbral_aprobacion_gasto: { valor: '500', obligatorio: false } } }),
    ).toEqual(['cambiar «Presupuesto externo por debajo del cual no hace falta aprobar el gasto»']);
    expect(de(vacio, { modulos: {}, ajustes: { moneda: { valor: 'EUR', obligatorio: true } } })).toEqual([
      'imponer «Moneda» a las de debajo',
    ]);
    expect(de(base(), { modulos: base().modulos, ajustes: { moneda: { valor: 'USD', obligatorio: false } } })).toEqual([
      'dejar de imponer «Moneda» a las de debajo',
    ]);
  });

  it('encender un módulo o cambiar la moneda o los días de aviso no lo es', () => {
    expect(
      de(base(), {
        modulos: { almacen: { valor: true, obligatorio: false } },
        ajustes: {
          moneda: { valor: 'GBP', obligatorio: true },
          dias_aviso_caducidad: { valor: '7', obligatorio: false },
        },
      }),
    ).toEqual([]);
  });

  it('desactivar la aprobación de los cambios de riesgo es, a su vez, un cambio de riesgo', () => {
    expect(
      de(
        { modulos: {}, ajustes: { aprobar_cambios_de_riesgo: { valor: '1', obligatorio: false } } },
        { modulos: {}, ajustes: { aprobar_cambios_de_riesgo: { valor: '0', obligatorio: false } } },
      ),
    ).toHaveLength(1);
  });

  it('lo aprueba o lo rechaza otra persona', () => {
    expect(() => comprobarRevisor(4, 4)).toThrow(/otra persona/);
    expect(() => comprobarRevisor(4, 5)).not.toThrow();
  });
});

describe('parámetros técnicos', () => {
  const cambio = diferencias(
    { modulos: {}, ajustes: {} },
    { modulos: {}, ajustes: { moneda: { valor: 'EUR', obligatorio: false } } },
  );

  it('solo los cambia quien puede desde la organización central', () => {
    const tecnico = () => 'tecnico' as const;
    expect(() => comprobarCategoria(cambio, false, tecnico)).toThrow(/técnico/);
    expect(() => comprobarCategoria(cambio, true, tecnico)).not.toThrow();
  });

  it('los demás los cambia quien administra la organización', () => {
    expect(() => comprobarCategoria(cambio, false)).not.toThrow();
  });
});

describe('fecha de efecto de un cambio programado', () => {
  it('es a partir de mañana y como mucho dentro de un año', () => {
    expect(() => comprobarFechaEfecto('2027-03-02', '2027-03-01')).not.toThrow();
    expect(() => comprobarFechaEfecto('2028-02-29', '2027-03-01')).not.toThrow();
    expect(() => comprobarFechaEfecto('2027-03-01', '2027-03-01')).toThrow(/mañana/);
    expect(() => comprobarFechaEfecto('2026-12-31', '2027-03-01')).toThrow(/mañana/);
    expect(() => comprobarFechaEfecto('2028-03-01', '2027-03-01')).toThrow(/365/);
    expect(() => comprobarFechaEfecto('el lunes', '2027-03-01')).toThrow(/AAAA-MM-DD/);
  });
});
