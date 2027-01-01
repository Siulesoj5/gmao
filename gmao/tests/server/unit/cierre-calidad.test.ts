import { describe, expect, it } from 'vitest';
import { faltaParaCerrar, type ParaCerrar } from '../../../apps/server/src/features/calidad/domain/cierre.ts';

const lista: ParaCerrar = {
  ...{ gravedad: 'mayor', contencion: 'Piezas apartadas', disposicion: 'retrabajo', necesita_accion: 1 },
  ...{
    analisis_abierto: false,
    sin_autorizar: false,
    sin_mirar: 0,
    sin_contestar: 0,
    sin_resolver: 0,
    acciones: [{ estado: 'hecha', eficacia: 'eficaz' }],
  },
};
const falta = (b: Partial<ParaCerrar>) => faltaParaCerrar({ ...lista, ...b });

describe('lo que falta para cerrar una no conformidad', () => {
  it('nada, cuando está todo decidido, hecho y comprobado', () => {
    expect(falta({})).toEqual([]);
    expect(falta({ necesita_accion: 0, acciones: [] })).toEqual([]);
  });

  it('recién apuntada falta decidirlo todo', () => {
    expect(falta({ gravedad: null, contencion: '', disposicion: null, necesita_accion: null, acciones: [] })).toEqual([
      'decir cómo de grave es',
      'decidir qué se hace con lo que está mal',
      'decidir si hay que quitar la causa',
    ]);
  });

  it('lo que se hizo nada más verlo solo se pide si es mayor o crítica', () => {
    expect(falta({ contencion: '' })).toHaveLength(1);
    expect(falta({ contencion: '', gravedad: 'menor' })).toEqual([]);
  });

  it('las acciones tienen que estar hechas y comprobadas, y alguna tiene que haber funcionado', () => {
    expect(falta({ acciones: [] })).toEqual(['encargar alguna acción para quitar la causa']);
    expect(falta({ acciones: [{ estado: 'descartada', eficacia: '' }] })).toHaveLength(1);
    expect(falta({ acciones: [{ estado: 'en_curso', eficacia: '' }] })).toEqual(['terminar 1 acción']);
    expect(falta({ acciones: [{ estado: 'hecha', eficacia: '' }] })).toEqual(['comprobar si 1 acción ha funcionado']);
    const mala = { estado: 'hecha', eficacia: 'no_eficaz' } as const;
    expect(falta({ acciones: [mala] })).toEqual(['encargar otra acción: las que hay no han funcionado']);
    expect(falta({ acciones: [mala, ...lista.acciones] })).toEqual([]);
  });

  it('un análisis abierto no deja cerrarla', () => {
    expect(falta({ analisis_abierto: true })).toEqual(['cerrar el análisis de la causa']);
  });

  it('no deja cosas sin mirar ni concesiones sin autorizar', () => {
    expect(falta({ sin_mirar: 1 })).toEqual(['mirar si le pasa lo mismo a 1 cosa de la lista']);
    expect(falta({ sin_mirar: 3, sin_autorizar: true })).toEqual([
      'autorizar que se acepte así',
      'mirar si le pasa lo mismo a 3 cosas de la lista',
    ]);
  });
});
