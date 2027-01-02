import { describe, expect, it } from 'vitest';
import { contestado, queToca } from '#lib/features/ordenes/pasos.ts';
import { aCuerpo, deGama, paraProbar, type PasoForm, pasoVacio, salidas } from '#lib/features/preventivo/pasos-gama.ts';

const paso = (clave: number, mas: Partial<PasoForm> = {}): PasoForm => ({
  ...{ ...pasoVacio([]), clave, texto: `Paso ${clave}` },
  ...mas,
});

describe('pasos de una gama', () => {
  it('la condición sigue a su paso aunque se mueva, y los vacíos no cuentan', () => {
    const c = aCuerpo([paso(3, { texto: ' ' }), paso(2), paso(1), paso(4, { si: 1, si_es: 'mal' })]);
    expect(c.map((p) => [p.texto, p.si_paso, p.si_es])).toEqual([
      ['Paso 2', null, ''],
      ['Paso 1', null, ''],
      ['Paso 4', 2, 'mal'],
    ]);
    // Si se quita el paso del que depende, sale siempre.
    expect(aCuerpo([paso(4, { si: 1, si_es: 'mal' })])[0]).toMatchObject({ si_paso: null, si_es: '' });
  });

  it('lo guardado vuelve igual al formulario', () => {
    const c = aCuerpo([paso(1), paso(2, { si: 1, si_es: 'mal', exige_foto: true })]);
    const guardado = c.map((p, i) => ({
      ...p,
      ...{ posicion: i + 1, exige_aparato: 0 as const, opcional: 0 as const, opciones: [] },
      exige_foto: p.exige_foto ? (1 as const) : (0 as const),
      ...{ firma_otro: 0 as const, tabla: null },
    }));
    expect(aCuerpo(deGama(guardado))).toEqual(c);
  });

  it('solo se puede depender de lo que se marca o se elige', () => {
    const opciones = [{ texto: 'Rota', mal: true }];
    expect(salidas(paso(1, { tipo: 'opcion', opciones })).map((s) => s.valor)).toEqual(['Rota', 'na']);
    expect(salidas(paso(1, { tipo: 'texto' }))).toEqual([]);
  });

  it('al probarla salen los pasos según lo que se contesta', () => {
    const opciones = [
      { texto: 'Bien', mal: false },
      { texto: 'Rota', mal: true },
    ];
    let pasos = paraProbar([
      paso(1, { tipo: 'opcion', opciones }),
      paso(2, { si: 1, si_es: 'Rota' }),
      paso(3, { si: 2, si_es: 'mal' }),
    ]);
    const salen = () => queToca(pasos).tocan.map((p) => p.posicion);
    const contestar = (n: number, c: Parameters<typeof contestado>[1]) =>
      (pasos = pasos.map((p) => (p.posicion === n ? contestado(p, c) : p)));
    expect(salen()).toEqual([1]);
    contestar(1, { respuesta: 'Rota' });
    expect(pasos[0]!.resultado).toBe('mal');
    contestar(2, { resultado: 'mal' });
    expect(salen()).toEqual([1, 2, 3]);
    contestar(1, { respuesta: 'Bien' });
    expect(salen()).toEqual([1]);
    expect(queToca(pasos).descartados.map((p) => p.posicion)).toEqual([2, 3]);
  });

  it('la tabla se prueba como la contará el servidor: a medias no está hecha y fuera de los límites está mal', () => {
    const columna = { unidad: '°C', minimo: null, maximo: null };
    const tabla = {
      columnas: [
        { ...columna, id: 7, texto: 'Temperatura', tipo: 'numero' as const, maximo: 80 },
        { ...columna, id: null, texto: 'Notas', tipo: 'texto' as const },
        { ...columna, id: null, texto: ' ', tipo: 'texto' as const },
      ],
      puntos: [
        { id: null, texto: 'Delante' },
        { id: null, texto: 'Detrás' },
      ],
      ultimo: 9,
    };
    const [p] = paraProbar([paso(1, { tipo: 'tabla', tabla })]);
    expect(p!.tabla).toMatchObject({ columnas: [{ id: 7 }, { id: 10 }], puntos: [{ id: 11 }, { id: 12 }] });
    const con = (...valores: number[]) =>
      contestado(p!, {
        filas: valores.map((valor, i) => ({ fila: 11 + i, punto: 'x', casillas: [{ columna: 7, valor }] })),
      }).resultado;
    expect([con(), con(20), con(20, 80), con(20, 80.1)]).toEqual(['', '', 'ok', 'mal']);
    expect(contestado(p!, { resultado: 'na' }).resultado).toBe('na');
    // Lo de otro tipo no se guarda si al final no es una tabla.
    expect(aCuerpo([paso(1, { tipo: 'check', tabla, firma_otro: true })])[0]).toMatchObject({
      ...{ tabla: null, firma_otro: false },
    });
  });
});
