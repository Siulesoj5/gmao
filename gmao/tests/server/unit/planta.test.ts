import { describe, expect, it } from 'vitest';
import { horasDesdeContador } from '../../../apps/server/src/features/activos/domain/reglas.ts';
import { leerArchivo, nombreLimpio, tipoReal } from '../../../apps/server/src/features/adjuntos/domain/archivo.ts';
import {
  desviacion,
  partidas,
  presupuestoMensual,
  presupuestoPorMeses,
} from '../../../apps/server/src/features/costes/domain/coste.ts';
import { buscarOpcion, leerFilas, numeroCelda, siNo } from '../../../apps/server/src/features/importar/domain/filas.ts';
import { leerIshikawa, leerPorques } from '../../../apps/server/src/features/mejora/domain/analisis.ts';
import { resultadoTarea } from '../../../apps/server/src/features/ordenes/domain/trabajo.ts';
import {
  capacidadDiaria,
  cargaPorDia,
  diasEntre,
  semanasDeCartera,
} from '../../../apps/server/src/features/plan/domain/carga.ts';
import { proxima, sumarMeses } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { errorRegistro, oee, oeeConjunto } from '../../../apps/server/src/features/produccion/domain/oee.ts';
import { nifValido } from '../../../apps/server/src/features/proveedores/domain/nif.ts';

describe('sumarMeses (inspecciones obligatorias, en meses)', () => {
  it('31 de enero + 1 mes es el último día de febrero', () => {
    expect(sumarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(sumarMeses('2028-01-31', 1)).toBe('2028-02-29'); // 2028 es bisiesto
  });
  it('cambia de año', () => {
    expect(sumarMeses('2026-11-15', 3)).toBe('2027-02-15');
  });
  it('5 años (60 meses) para la inspección de baja tensión', () => {
    expect(
      proxima({ frecuencia_tipo: 'meses', frecuencia_valor: 60, ultima_fecha: '2024-02-29', ultimas_horas: 0 }),
    ).toEqual({
      fecha: '2029-02-28',
      horas: null,
    });
  });
});

describe('plan semanal', () => {
  it('capacidad diaria: 40 h a la semana en 5 días son 8 h; 37,5 h son 7,5 h', () => {
    expect(capacidadDiaria(40)).toBe(8);
    expect(capacidadDiaria(37.5)).toBe(7.5);
  });
  it('cartera en semanas: 130 h pendientes con 3 personas de 40 h son 130 / 120 = 1,08… ≈ 1,1 semanas', () => {
    expect(semanasDeCartera(130, 120)).toBe(1.1);
    expect(semanasDeCartera(10, 0)).toBeNull();
  });
  it('suma las horas de cada persona por día y no cuenta lo sin programar', () => {
    expect(
      cargaPorDia([
        { asignado_id: 1, fecha_programada: '2026-12-21', horas_estimadas: 2 },
        { asignado_id: 1, fecha_programada: '2026-12-21', horas_estimadas: 1.5 },
        { asignado_id: 1, fecha_programada: null, horas_estimadas: 4 },
        { asignado_id: 2, fecha_programada: '2026-12-22', horas_estimadas: null },
      ]),
    ).toEqual({ 1: { '2026-12-21': 3.5 }, 2: { '2026-12-22': 0 } });
  });
  it('los días de un periodo, ambos incluidos', () => {
    expect(diasEntre('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });
});

describe('costes de una orden', () => {
  it('con partes: cada parte por el coste por hora de su persona', () => {
    // 2 h × 30 €/h + 1,5 h × 24 €/h = 60 + 36 = 96 €; repuestos 40 €; otros materiales 55 − 40 = 15 €; externo 100 €.
    expect(
      partidas({
        partes: [
          { horas: 2, coste_hora: 30 },
          { horas: 1.5, coste_hora: 24 },
        ],
        horas_trabajo: 10,
        coste_hora_asignado: 30,
        repuestos: 40,
        coste_materiales: 55,
        coste_externo: 100,
      }),
    ).toEqual({ mano_obra: 96, repuestos: 40, otros_materiales: 15, externo: 100, total: 251 });
  });
  it('sin partes: las horas del cierre por el coste por hora de quien la tenía asignada', () => {
    // 3,5 h × 28 €/h = 98 €
    expect(
      partidas({
        partes: [],
        horas_trabajo: 3.5,
        coste_hora_asignado: 28,
        repuestos: 0,
        coste_materiales: null,
        coste_externo: null,
      }),
    ).toEqual({ mano_obra: 98, repuestos: 0, otros_materiales: 0, externo: 0, total: 98 });
  });
  it('presupuesto mensual y desviación', () => {
    expect(presupuestoMensual(30_000)).toBe(2500);
    expect(presupuestoPorMeses(30_000, null)).toEqual(Array(12).fill(2500));
    // 1000 € en doce partes de 8,3 u 8,4 %: los céntimos no se pierden.
    const pct = [8.3, 8.3, 8.4, 8.3, 8.3, 8.4, 8.3, 8.3, 8.4, 8.3, 8.3, 8.4];
    const meses = presupuestoPorMeses(1000.01, pct);
    expect(meses.slice(0, 3)).toEqual([83, 83, 84]);
    expect(Math.round(meses.reduce((s, x) => s + x, 0) * 100) / 100).toBe(1000.01);
    // Gastado 33 000 € con 30 000 € previstos: (33 000 − 30 000) / 30 000 = +10 %.
    expect(desviacion(33_000, 30_000)).toBe(10);
    expect(desviacion(27_000, 30_000)).toBe(-10);
    expect(desviacion(1000, 0)).toBeNull();
  });
});

describe('tareas del checklist', () => {
  const medida = { tipo: 'medida' as const, minimo: 5, maximo: 7 };
  it('una medida dentro de los límites sale bien; fuera, mal', () => {
    expect(resultadoTarea(medida, undefined, 6.2).resultado).toBe('ok');
    expect(resultadoTarea(medida, undefined, 7.1).resultado).toBe('mal');
    expect(resultadoTarea({ tipo: 'medida', minimo: null, maximo: 80 }, undefined, -3).resultado).toBe('ok');
  });
  it('una comprobación se marca a mano; vacía es sin hacer', () => {
    const check = { tipo: 'check' as const, minimo: null, maximo: null };
    expect(resultadoTarea(check, 'na', null).resultado).toBe('na');
    expect(resultadoTarea(check, '', null).resultado).toBe('');
    expect(() => resultadoTarea(check, 'quizá', null)).toThrow('Resultado no válido');
  });
  it('una medida no se puede dar por buena sin el valor', () => {
    expect(() => resultadoTarea(medida, 'ok', null)).toThrow('escribe el valor');
  });
  it('en una de elegir manda la opción; lo escrito y las fechas se guardan tal cual', () => {
    const sin = { minimo: null, maximo: null };
    const correa = {
      ...{ ...sin, tipo: 'opcion' as const },
      opciones: [
        { texto: 'Nueva', mal: 0 as const },
        { texto: 'Rota', mal: 1 as const },
      ],
    };
    expect(resultadoTarea(correa, undefined, null, 'Rota')).toEqual({ resultado: 'mal', respuesta: 'Rota' });
    expect(resultadoTarea(correa, undefined, null, 'Nueva').resultado).toBe('ok');
    expect(() => resultadoTarea(correa, undefined, null, 'Otra')).toThrow('no está en la lista');
    expect(() => resultadoTarea(correa, 'ok', null, '')).toThrow('Falta contestar');
    expect(resultadoTarea(correa, 'na', null, '')).toEqual({ resultado: 'na', respuesta: '' });
    expect(resultadoTarea({ ...sin, tipo: 'texto' }, '', null, ' Ruido seco ').respuesta).toBe('Ruido seco');
    expect(() => resultadoTarea({ ...sin, tipo: 'fecha' }, '', null, '2027-02-30')).toThrow();
  });
});

describe('fotos y documentos', () => {
  const b64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes));
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d];
  it('reconoce el tipo real por los primeros bytes', () => {
    expect(tipoReal(new Uint8Array(png))).toBe('image/png');
    expect(tipoReal(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(tipoReal(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]))).toBe('application/pdf');
    expect(tipoReal(new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c]))).toBeNull(); // «<html»
  });
  it('rechaza lo que no es lo que dice ser', () => {
    expect(leerArchivo('image/png', b64(png)).datos.length).toBe(12);
    expect(() => leerArchivo('image/jpeg', b64(png))).toThrow();
    expect(() => leerArchivo('text/html', b64(png))).toThrow('Solo se admiten');
  });
  it('limpia el nombre del archivo', () => {
    expect(nombreLimpio('C:\\fotos\\avería <1>.jpg')).toBe('avería _1_.jpg');
    expect(nombreLimpio('../../etc/passwd')).toBe('passwd');
    expect(nombreLimpio('')).toBe('archivo');
  });
});

describe('contador de horas', () => {
  it('las horas son lo que ha avanzado el contador', () => {
    expect(horasDesdeContador(3880.5, 3875.75)).toBe(4.75);
  });
  it('tiene que avanzar, y no una barbaridad', () => {
    expect(() => horasDesdeContador(3870, 3875.75)).toThrow('tiene que marcar más');
    expect(() => horasDesdeContador(20_000, 3875.75)).toThrow('revísala');
  });
});

describe('NIF de proveedores', () => {
  it('DNI: 12345678 entre 23 da resto 14, letra Z', () => {
    expect(nifValido('12345678Z')).toBe(true);
    expect(nifValido('12345678-z')).toBe(true);
    expect(nifValido('12345678A')).toBe(false);
  });
  it('NIE: X1234567 es 01234567, resto 19, letra L', () => {
    expect(nifValido('X1234567L')).toBe(true);
    expect(nifValido('X1234567T')).toBe(false);
  });
  it('sociedad: B1234567 → 2+6+(1+0)+(1+4) = 14 de las impares y 2+4+6 = 12 de las pares; 26 → control 4', () => {
    expect(nifValido('B12345674')).toBe(true);
    expect(nifValido('ESB12345674')).toBe(true);
    expect(nifValido('B12345675')).toBe(false);
    // A5881850: impares 5,8,8,0 → 10,16,16,0 → 1+7+7+0 = 15; pares 8+1+5 = 14; 29 → control 1
    expect(nifValido('A58818501')).toBe(true);
  });
  it('con letra de control (P, Q, S…): 4 → D', () => {
    expect(nifValido('Q1234567D')).toBe(true);
    expect(nifValido('Q12345674')).toBe(false);
  });
  it('vacío vale; un NIF-IVA de otro país se acepta por su forma', () => {
    expect(nifValido('')).toBe(true);
    expect(nifValido('FR12345678901')).toBe(true);
    expect(nifValido('1234')).toBe(false);
  });
});

describe('OEE (ISO 22400-2:2014)', () => {
  // Turno de 480 min con 60 min de paradas: disponibilidad 420 / 480 = 0,875. Ciclo ideal 30 s, 700 piezas:
  // 700 × 30 s = 350 min; rendimiento 350 / 420 = 0,8333. 665 buenas: calidad 665 / 700 = 0,95.
  // OEE = 0,875 × 0,8333 × 0,95 = 0,6927, que es también 665 × 30 s / 480 min = 332,5 / 480.
  const turno = { minutos_planificados: 480, minutos_parada: 60, piezas: 700, piezas_buenas: 665 };
  it('una máquina', () => {
    expect(oee(turno, 30)).toEqual({ disponibilidad: 0.875, rendimiento: 0.8333, calidad: 0.95, oee: 0.6927 });
  });
  it('sin ciclo ideal hay disponibilidad y calidad, pero no rendimiento ni OEE', () => {
    expect(oee(turno, null)).toEqual({ disponibilidad: 0.875, rendimiento: null, calidad: 0.95, oee: null });
  });
  it('varias máquinas se suman en tiempo, no en piezas', () => {
    // Otra máquina: 480 min sin paradas, ciclo 60 s, 400 piezas (400 min), 400 buenas.
    // Disponibilidad (420 + 480) / 960 = 0,9375. Hecho 350 + 400 = 750 min; rendimiento 750 / 900 = 0,8333.
    // Bueno 332,5 + 400 = 732,5 min; calidad 732,5 / 750 = 0,9767; OEE 732,5 / 960 = 0,763.
    const otra = { minutos_planificados: 480, minutos_parada: 0, piezas: 400, piezas_buenas: 400 };
    expect(
      oeeConjunto([
        { totales: turno, ciclo_ideal_s: 30 },
        { totales: otra, ciclo_ideal_s: 60 },
      ]),
    ).toEqual({ disponibilidad: 0.9375, rendimiento: 0.8333, calidad: 0.9767, oee: 0.763 });
  });
  it('valida el registro', () => {
    expect(errorRegistro({ ...turno, minutos_parada: 500 })).toMatch('paradas');
    expect(errorRegistro({ ...turno, piezas_buenas: 701 })).toMatch('buenas');
    expect(errorRegistro(turno)).toBeNull();
  });
});

describe('análisis de causa raíz', () => {
  it('los porqués: sin vacíos y como mucho 7', () => {
    expect(leerPorques(['Se rompió la correa', ' ', 'Estaba destensada'])).toEqual([
      'Se rompió la correa',
      'Estaba destensada',
    ]);
    expect(() => leerPorques(Array(8).fill('¿por qué?'))).toThrow('Como mucho 7');
  });
  it('el diagrama de causa y efecto: solo las 6 M', () => {
    const d = leerIshikawa({ maquina: ['Tensor gastado'], metodo: ['La gama no dice cómo tensar'] });
    expect(d.maquina).toEqual(['Tensor gastado']);
    expect(d.medio_ambiente).toEqual([]);
    expect(() => leerIshikawa({ dinero: ['x'] })).toThrow('6 M');
  });
});

describe('importar desde una hoja de cálculo', () => {
  const ubicaciones = [
    { id: 1, nombre: 'Nave 1', ruta: 'Nave 1' },
    { id: 2, nombre: 'Torneado', ruta: 'Nave 1 › Torneado' },
    { id: 3, nombre: 'Torneado', ruta: 'Nave 2 › Torneado' },
  ];
  it('encuentra la opción sin tildes ni mayúsculas, o por la ruta completa', () => {
    expect(buscarOpcion('nave-1', ubicaciones, 'ubicación')).toEqual({ id: 1 });
    expect(buscarOpcion('Nave 2 / torneado', ubicaciones, 'ubicación')).toEqual({ id: 3 });
    expect(buscarOpcion('', ubicaciones, 'ubicación')).toEqual({ id: null });
  });
  it('si hay dos iguales o no existe, lo dice (y no la crea)', () => {
    expect(buscarOpcion('Torneado', ubicaciones, 'ubicaciones').error).toMatch('ruta completa');
    expect(buscarOpcion('Nave 3', ubicaciones, 'ubicación').error).toMatch('no existe');
  });
  it('por código', () => {
    expect(buscarOpcion('rod', [{ id: 'ROD', codigo: 'ROD', nombre: 'Rodamientos' }], 'familia')).toEqual({
      id: 'ROD',
    });
  });
  it('números con coma decimal y sí/no', () => {
    expect(numeroCelda('1.234,5')).toBe('1234.5');
    expect(numeroCelda('12.5')).toBe('12.5');
    expect(numeroCelda('')).toBeUndefined();
    expect(siNo('Sí')).toBe(true);
    expect(siNo('no')).toBe(false);
  });
  it('filas: al menos una y como mucho 1000', () => {
    expect(() => leerFilas([])).toThrow('No hay filas');
    expect(() => leerFilas(Array(1001).fill({}))).toThrow('1000');
  });
});
