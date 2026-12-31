import { describe, expect, it } from 'vitest';
import {
  aplicarCorrespondencia,
  claveColumna,
  leerCorrespondencia,
} from '../../../apps/server/src/features/importar/domain/correspondencia.ts';

describe('correspondencias para migrar desde otro programa', () => {
  it('los títulos de columna se comparan como los deja la pantalla al leer la hoja', () => {
    expect(claveColumna('Nº Equipo')).toBe('n_equipo');
    expect(claveColumna('  Denominación ')).toBe('denominacion');
    expect(claveColumna('Año fab.')).toBe('ano_fab');
  });

  it('cada columna va a un campo de la carga, sin dos al mismo y sin código fijo', () => {
    const k = leerCorrespondencia('activos', {
      columnas: { 'Nº Equipo': 'codigo', Denominación: 'nombre', Importancia: 'criticidad' },
      valores: { criticidad: { Alta: 'A', 'Media ': 'B' } },
      fijos: { ubicacion: 'Nave 1', notas: '' },
    });
    expect(k).toEqual({
      columnas: { n_equipo: 'codigo', denominacion: 'nombre', importancia: 'criticidad' },
      valores: { criticidad: { alta: 'A', media: 'B' } },
      // Un fijo vacío no es un fijo.
      fijos: { ubicacion: 'Nave 1' },
    });
    expect(() => leerCorrespondencia('activos', { columnas: {} })).toThrow('al menos');
    expect(() => leerCorrespondencia('activos', { columnas: { Equipo: 'familia' } })).toThrow('no es un campo');
    expect(() => leerCorrespondencia('activos', { columnas: { Equipo: 'codigo', Código: 'codigo' } })).toThrow(
      'van las dos a codigo',
    );
    expect(() =>
      leerCorrespondencia('activos', { columnas: { 'Nº equipo': 'codigo', 'Nº Equipo': 'nombre' } }),
    ).toThrow('dos veces');
    expect(() => leerCorrespondencia('activos', { columnas: { Equipo: 'codigo' }, fijos: { codigo: 'X' } })).toThrow(
      'mismo para todas',
    );
    expect(() =>
      leerCorrespondencia('activos', {
        columnas: { Equipo: 'codigo' },
        valores: { criticidad: { Alta: 'A', alta: 'B' } },
      }),
    ).toThrow('dos veces');
    // En repuestos, «familia» sí es un campo.
    expect(leerCorrespondencia('repuestos', { columnas: { Grupo: 'familia' } }).columnas).toEqual({ grupo: 'familia' });
  });

  it('pasa cada fila a los campos de aquí, cambia los valores, pone los fijos y dice qué columnas no usa', () => {
    const k = leerCorrespondencia('activos', {
      columnas: { 'Nº Equipo': 'codigo', Denominación: 'nombre', Importancia: 'criticidad' },
      valores: { criticidad: { Alta: 'A', Media: 'B' }, clase: { 'Torno CNC': 'TOR' } },
      fijos: { ubicacion: 'Nave 1' },
    });
    // Las filas llegan como las deja la pantalla: títulos normalizados.
    const r = aplicarCorrespondencia(
      'activos',
      [
        { n_equipo: 'T-1', denominacion: 'Torno 1', importancia: 'ALTA', clase: 'Torno CNC', coste_hora: 40 },
        { n_equipo: 'T-2', denominacion: 'Torno 2', importancia: 'Baja', clase: 'TOR', ubicacion: 'Nave 2' },
        // «nombre» ya se llama como un campo, pero «Denominación» va a ese campo: manda la correspondencia.
        { n_equipo: 'T-3', denominacion: 'Torno 3', nombre: 'Otro', importancia: '', clase: 'TOR' },
      ],
      k,
    );
    expect(r.filas).toEqual([
      { codigo: 'T-1', nombre: 'Torno 1', criticidad: 'A', clase: 'TOR', ubicacion: 'Nave 1' },
      // «Baja» no está en la tabla: llega tal cual y la validación dirá si vale. La ubicación de la fila manda.
      { codigo: 'T-2', nombre: 'Torno 2', criticidad: 'Baja', clase: 'TOR', ubicacion: 'Nave 2' },
      { codigo: 'T-3', nombre: 'Torno 3', criticidad: '', clase: 'TOR', ubicacion: 'Nave 1' },
    ]);
    expect(r.sin_usar).toEqual(['coste_hora', 'nombre']);
  });
});
