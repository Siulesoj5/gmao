// Catálogo de lo que completa la base sintética: seguridad y ficha de cada máquina, gamas, puntos de medida, rondas,
// análisis, sugerencias, instalaciones con inspección obligatoria… Lo usa apartados.mjs.
// Qué sale de una fuente y qué es un supuesto: docs/datos-sinteticos.md, «Apartados que faltaban».

const CONSIGNA_TORNO = [
  '1. Parar el husillo y esperar a que se detenga del todo.',
  '2. Cortar el interruptor general de la máquina y poner el candado y la etiqueta.',
  '3. Bajar el carro a un punto sin riesgo de caída y soltar los embragues.',
  '4. Pulsar marcha para comprobar que no arranca.',
];
const CONSIGNA_FRESADORA = [
  '1. Parar el husillo, retirar la herramienta y bajar la consola.',
  '2. Cortar el interruptor general de la máquina y poner el candado y la etiqueta.',
  '3. Pulsar marcha del husillo y del avance de la mesa para comprobar que no arrancan.',
];
const consignaCnc = (hidraulica) => [
  '1. Llevar los ejes a cero máquina, retirar la herramienta y apagar el control.',
  '2. Cortar el seccionador del armario y poner el candado y la etiqueta. Esperar 5 minutos a que se descarguen los condensadores de los accionamientos.',
  '3. Cerrar la llave de aire de la máquina, bloquearla y purgar la presión en el regulador.',
  ...(hidraulica ? ['4. Comprobar en el manómetro que el grupo hidráulico está sin presión.'] : []),
  `${hidraulica ? 5 : 4}. Dar tensión de mando para comprobar que no responde.`,
];
const EPI_TALLER = 'Gafas de protección, calzado de seguridad y ropa ajustada. Sin guantes con el husillo en marcha.';

const TORNO = { riesgos: ['ATR', 'COR', 'ELE', 'QUI'], consignacion: CONSIGNA_TORNO, epis: EPI_TALLER, centro: 'CONV' };
const FRESADORA = {
  riesgos: ['ATR', 'COR', 'ELE', 'QUI'],
  consignacion: CONSIGNA_FRESADORA,
  epis: EPI_TALLER,
  centro: 'CONV',
};
const CNC = {
  riesgos: ['ATR', 'COR', 'ELE', 'NEU', 'QUI'],
  epis: 'Gafas de protección y calzado de seguridad. Guantes anticorte para las herramientas y la viruta, con la máquina parada.',
  centro: 'CNC',
  proveedor: 'PRV-CNC',
};

/** Ficha de cada máquina que ya existe. valor: lo que costaría una equivalente hoy, en euros (estimación). */
export const FICHAS = {
  'TOR-01': { ...TORNO, valor: 21500, puesta: '2004-09-20', proveedor: 'PRV-REC' },
  'TOR-02': { ...TORNO, valor: 21500, puesta: '2004-09-20', proveedor: 'PRV-REC' },
  'TOR-03': { ...TORNO, valor: 21500, puesta: '2006-10-05', proveedor: 'PRV-REC' },
  'TOR-04': { ...TORNO, valor: 20500, puesta: '2001-11-12', proveedor: 'PRV-REC' },
  'TOR-05': { ...TORNO, valor: 19000, puesta: '1988-10-03', proveedor: 'PRV-REC' },
  'TOR-06': {
    ...CNC,
    riesgos: [...CNC.riesgos, 'HID'],
    consignacion: consignaCnc(true),
    valor: 62000,
    puesta: '2016-10-17',
    garantia: '2017-10-17',
    ciclo: 210,
  },
  'FRE-01': { ...FRESADORA, valor: 18500, puesta: '1999-10-18', proveedor: 'PRV-REC' },
  'FRE-02': { ...FRESADORA, valor: 18500, puesta: '2003-11-10', proveedor: 'PRV-REC' },
  'FRE-03': { ...FRESADORA, valor: 18500, puesta: '1992-10-05', proveedor: 'PRV-REC' },
  'FRE-04': {
    ...CNC,
    consignacion: consignaCnc(false),
    valor: 72000,
    puesta: '2014-11-03',
    garantia: '2015-11-03',
    ciclo: 420,
  },
  'NEU-01': {
    riesgos: ['NEU', 'ELE', 'ATR', 'TER', 'RUI'],
    consignacion: [
      '1. Parar el compresor en el presostato y cortar su interruptor. Poner el candado y la etiqueta.',
      '2. Cerrar la llave de salida a la red y vaciar el depósito por la purga hasta 0 bar en el manómetro.',
      '3. Esperar a que la culata se enfríe: después de trabajar pasa de 100 °C.',
      '4. Accionar el presostato para comprobar que no arranca.',
    ],
    epis: 'Protección auditiva, gafas de protección y guantes contra el calor en la culata.',
    centro: 'SERV',
    valor: 4200,
    puesta: '2012-09-24',
    garantia: '2014-09-24',
    proveedor: 'PRV-NEU',
  },
};

export const CENTROS_COSTE = [
  ['CONV', 'Máquinas convencionales'],
  ['CNC', 'Máquinas de control numérico'],
  ['SERV', 'Instalaciones y servicios generales'],
];

export const PROVEEDORES_SERVICIO = [
  [
    'PRV-OCA',
    'Inspecciones Reglamentarias Micalet, S.L.',
    'otros',
    '2027-12-31',
    'Organismo de control: baja tensión y equipos a presión',
    10,
  ],
  [
    'PRV-PCI',
    'Protección Contra Incendios Rocafort, S.L.',
    'subcontrata',
    '2027-01-20',
    'Mantenimiento de extintores y detección',
    5,
  ],
  [
    'PRV-BOB',
    'Bobinados y Motores Carraixet, S.L.',
    'servicio_tecnico',
    '2027-10-31',
    'Rebobinado y reparación de motores',
    6,
  ],
  [
    'PRV-FRI',
    'Frío Industrial Benicalap, S.L.',
    'servicio_tecnico',
    '2028-02-28',
    'Secadores frigoríficos. Empresa habilitada para gases fluorados',
    4,
  ],
];

/** Instalaciones y equipos auxiliares que el taller tiene y no estaban dados de alta. */
export const EQUIPOS_NUEVOS = [
  {
    codigo: 'INS-BT',
    nombre: 'Instalación eléctrica del taller',
    ubicacion: 'Cuadro general',
    criticidad: 'A',
    notas: 'Cuadro general, líneas a máquinas, tomas y puesta a tierra.',
    riesgos: ['ELE'],
    consignacion: [
      '1. Desconectar la línea en el cuadro general y bloquear el magnetotérmico con candado y etiqueta.',
      '2. Comprobar la ausencia de tensión con el multímetro.',
      '3. Poner a tierra y en cortocircuito cuando el trabajo lo pida, y delimitar la zona.',
    ],
    epis: 'Guantes aislantes, pantalla facial y herramienta aislada de 1000 V.',
    centro: 'SERV',
    valor: 38000,
    puesta: '2002-03-11',
    proveedor: 'PRV-OCA',
  },
  {
    codigo: 'INS-PCI',
    nombre: 'Protección contra incendios',
    ubicacion: 'Edificio de talleres',
    criticidad: 'A',
    notas: 'Doce extintores de polvo ABC de 6 kg, dos de CO2 de 5 kg junto a los cuadros, pulsadores y señalización.',
    riesgos: [],
    consignacion: [],
    epis: '',
    centro: 'SERV',
    valor: 5200,
    puesta: '2002-03-11',
    proveedor: 'PRV-PCI',
  },
  {
    codigo: 'EXT-01',
    nombre: 'Extractor de neblina de taladrina',
    ubicacion: 'Aula de CNC',
    padre: 'FRE-04',
    criticidad: 'C',
    notas: 'Aspira la neblina de la cabina del centro de mecanizado y devuelve el aire filtrado al aula.',
    riesgos: ['ELE', 'QUI'],
    consignacion: [
      '1. Parar el centro de mecanizado y el extractor.',
      '2. Desenchufar el extractor y dejar la clavija a la vista.',
    ],
    epis: 'Guantes de nitrilo, gafas y mascarilla para cambiar los filtros.',
    centro: 'CNC',
    valor: 2650,
    anio: 2025,
    puesta: '2025-10-20',
    garantia: '2028-10-20',
    proveedor: 'PRV-NEU',
  },
];

const c = (texto) => ({ texto });
const m = (texto, unidad, minimo, maximo, media, desviacion, decimales = 1) => ({
  texto,
  unidad,
  minimo,
  maximo,
  media,
  desviacion,
  decimales,
});
const TALADRINA = m('Medir la concentración de la taladrina con el refractómetro', '%', 4, 8, 5.7, 0.6);
const FINAL = c('Dejar la máquina limpia y probarla en marcha: sin ruidos, fugas ni vibraciones raras');
const CAMBIO_TALADRINA = [
  c('Vaciar el depósito y entregar la taladrina usada al gestor de residuos'),
  c('Limpiar virutas y lodos del depósito y la rejilla de la bomba'),
  c('Circular limpiador bactericida y enjuagar'),
];

/**
 * Gamas: una por cada tipo de plan. `plan`: título del plan (como en catalogo.mjs). `repuestos`: lo que siempre gasta;
 * solo va lo que sale en todas las órdenes de ese plan. Los límites son los habituales de cada magnitud.
 */
export const GAMAS = [
  {
    codigo: 'TOR-MEN',
    plan: 'Revisión mensual: niveles, engrase, taladrina y holguras',
    horas: 0.75,
    repuestos: { 'LUB-001': 0.5 },
    tareas: [
      c('Comprobar por las mirillas el aceite del cabezal, la caja de avances y el delantal'),
      c('Engrasar guías, husillo y barra de cilindrar'),
      TALADRINA,
      c('Comprobar el caudal de taladrina, la manguera y la boquilla'),
      c('Comprobar el plato y las garras: sin virutas y bien centrado'),
      m('Medir el juego del carro transversal con el reloj comparador', 'mm', null, 0.2, 0.09, 0.03, 2),
      c('Probar la seta de emergencia y el microrruptor de la pantalla'),
      FINAL,
    ],
  },
  {
    codigo: 'FRE-MEN',
    plan: 'Revisión mensual: engrase, taladrina y holguras',
    horas: 0.75,
    repuestos: {},
    tareas: [
      c('Accionar la bomba de engrase y comprobar que llega aceite a las guías'),
      c('Comprobar el nivel de aceite de la caja de velocidades'),
      TALADRINA,
      c('Comprobar el caudal de taladrina, la manguera y la boquilla'),
      m('Medir el juego de la mesa con el reloj comparador', 'mm', null, 0.2, 0.08, 0.03, 2),
      c('Probar la seta de emergencia y la pantalla del husillo'),
      FINAL,
    ],
  },
  {
    codigo: 'CNC-SEM',
    plan: 'Control semanal de la taladrina',
    horas: 0.25,
    repuestos: {},
    tareas: [c('Comprobar el nivel del depósito y rellenar'), TALADRINA],
  },
  {
    codigo: 'TCN-MEN',
    plan: 'Revisión mensual: engrase de ejes, grupo hidráulico y filtro de taladrina',
    horas: 1,
    repuestos: { 'LUB-001': 1.5 },
    tareas: [
      c('Rellenar el depósito de engrase automático de los ejes'),
      m('Leer la presión del grupo hidráulico', 'bar', 25, 40, 31, 1.5, 0),
      c('Limpiar el filtro de la taladrina'),
      c('Revisar los rascadores y las protecciones de las guías'),
      FINAL,
    ],
  },
  {
    codigo: 'CMV-MEN',
    plan: 'Revisión mensual: engrase, aire, almacén y protecciones',
    horas: 1,
    repuestos: { 'LUB-001': 1.5 },
    tareas: [
      c('Rellenar el depósito de engrase automático de los ejes'),
      m('Leer la presión de aire en el regulador', 'bar', 5.5, 7, 6.2, 0.2),
      c('Purgar el filtro-regulador de aire'),
      c('Limpiar los conos del almacén y probar el soplado'),
      c('Revisar fuelles y protecciones telescópicas'),
      FINAL,
    ],
  },
  {
    codigo: 'CNV-TAL',
    plan: 'Cambio de taladrina y limpieza del depósito',
    horas: 2.5,
    repuestos: {},
    tareas: [...CAMBIO_TALADRINA, m('Llenar con taladrina nueva y medir la concentración', '%', 4, 6, 5, 0.3), FINAL],
  },
  {
    codigo: 'CNC-TAL',
    plan: 'Prueba de lubricación de ejes y cambio de taladrina',
    horas: 3,
    repuestos: {},
    tareas: [
      c('Hacer la prueba de lubricación desde el control y ver que llega aceite a todos los ejes'),
      ...CAMBIO_TALADRINA,
      m('Llenar con taladrina nueva y medir la concentración', '%', 5, 8, 6.3, 0.4),
      FINAL,
    ],
  },
  {
    codigo: 'TOR-ACE',
    plan: 'Cambio de aceite del cabezal y de la caja de avances',
    horas: 3,
    repuestos: {},
    tareas: [
      c('Vaciar en caliente el aceite del cabezal y de la caja de avances'),
      c('Limpiar los filtros y los imanes y mirar si hay partículas'),
      c('Llenar hasta la mitad de la mirilla'),
      c('Revisar el estado y la tensión de las correas'),
      FINAL,
    ],
  },
  {
    codigo: 'FRE-ACE',
    plan: 'Cambio de aceite de la caja y revisión del cabezal',
    horas: 2.5,
    repuestos: {},
    tareas: [
      c('Cambiar el aceite de la caja de velocidades y del depósito de engrase'),
      c('Revisar la correa del cabezal'),
      c('Revisar el tirante y el cono del husillo'),
      m('Medir el salto del cono con el reloj comparador', 'mm', null, 0.02, 0.008, 0.002, 3),
      FINAL,
    ],
  },
  {
    codigo: 'ELE-ANU',
    plan: 'Revisión anual eléctrica y de seguridades',
    horas: 1.5,
    repuestos: {},
    tareas: [
      c('Limpiar el armario y reapretar las bornas'),
      c('Revisar los contactos de los contactores y el relé térmico'),
      c('Probar la seta de emergencia y los microrruptores'),
      m('Medir el aislamiento del motor principal a 500 V', 'MΩ', 5, null, 160, 40, 0),
      m('Medir la continuidad del conductor de protección', 'Ω', null, 0.5, 0.14, 0.04, 2),
      FINAL,
    ],
  },
  {
    codigo: 'TCN-ANU',
    plan: 'Revisión anual: aceite hidráulico, seguridades y alineación de la torreta',
    horas: 4,
    repuestos: {},
    tareas: [
      c('Cambiar el aceite y el filtro del grupo hidráulico'),
      c('Probar los enclavamientos de la puerta y la seta de emergencia'),
      m('Comprobar la alineación de la torreta', 'mm', null, 0.02, 0.01, 0.003, 3),
      c('Comprobar la nivelación de la máquina'),
      c('Limpiar el filtro del armario eléctrico'),
      FINAL,
    ],
  },
  {
    codigo: 'CMV-ANU',
    plan: 'Revisión anual: fuerza de amarre, seguridades y nivelación',
    horas: 4,
    repuestos: {},
    tareas: [
      m('Medir la fuerza de amarre del tirante', 'kN', 6, null, 7.6, 0.4),
      c('Probar los enclavamientos de la puerta y la seta de emergencia'),
      c('Comprobar la nivelación de la máquina'),
      m('Medir el salto del husillo con el mandril', 'mm', null, 0.015, 0.007, 0.002, 3),
      c('Limpiar el filtro del armario eléctrico'),
      FINAL,
    ],
  },
  {
    codigo: 'NEU-SEM',
    plan: 'Purga del depósito y comprobación del nivel de aceite',
    horas: 0.25,
    repuestos: {},
    tareas: [
      c('Purgar el depósito y el filtro de la red'),
      c('Comprobar el nivel de aceite por la mirilla y rellenar'),
    ],
  },
  {
    codigo: 'NEU-ACE',
    plan: 'Cambio de aceite del compresor',
    horas: 1,
    repuestos: {},
    tareas: [c('Vaciar el aceite del cárter en caliente'), c('Llenar con aceite para compresores de pistón'), FINAL],
  },
  {
    codigo: 'NEU-FIL',
    plan: 'Limpieza o cambio del filtro de aspiración',
    horas: 0.25,
    repuestos: {},
    tareas: [c('Sacar el cartucho y soplarlo de dentro afuera'), c('Cambiar el cartucho si está deteriorado')],
  },
  {
    codigo: 'NEU-FUG',
    plan: 'Revisión de fugas de la red con el compresor en carga',
    horas: 2.25,
    repuestos: {},
    tareas: [
      c('Recorrer la red con el taller en silencio y marcar las fugas'),
      m('Fugas de la red según el tiempo de carga y descarga sin consumo', '%', null, 20, 13, 2.5, 0),
      c('Reparar las fugas pequeñas o abrir una orden para las demás'),
    ],
  },
  {
    codigo: 'NEU-ANU',
    plan: 'Revisión anual: válvula de seguridad, correa, presostato, culata y secador',
    horas: 3,
    repuestos: {},
    tareas: [
      c('Accionar la válvula de seguridad y ver que cierra bien'),
      c('Revisar el estado y la tensión de la correa'),
      m('Presión de parada del presostato', 'bar', 9.5, 10.5, 10, 0.15),
      c('Reapretar la culata al par indicado'),
      c('Limpiar el condensador del secador frigorífico'),
      FINAL,
    ],
  },
  {
    codigo: 'EXT-FIL',
    plan: 'Cambio de filtros del extractor de neblina',
    horas: 0.5,
    repuestos: {},
    tareas: [
      c('Cambiar el prefiltro y limpiar el separador de gotas'),
      c('Revisar el filtro fino y vaciar el condensado'),
      c('Comprobar que aspira bien y no vibra'),
    ],
  },
];

/** Inspecciones obligatorias. `hechas`: fecha, coste y lo que se hizo. La última marca cuándo toca la próxima. */
export const INSPECCIONES = [
  {
    activo: 'INS-BT',
    tipo: 'BT',
    titulo: 'Inspección periódica de la instalación eléctrica',
    meses: 60,
    proveedor: 'PRV-OCA',
    especialidad: 'electrica',
    hechas: [
      [
        '2022-02-10',
        420,
        'Inspección del organismo de control: aislamiento, tierras, diferenciales y cuadros. Resultado favorable.',
      ],
    ],
  },
  {
    activo: 'NEU-01',
    tipo: 'AP',
    titulo: 'Inspección periódica del depósito de aire (nivel A)',
    meses: 36,
    proveedor: 'PRV-OCA',
    especialidad: 'neumatica_hidraulica',
    hechas: [
      ['2021-01-21', 145, 'Nivel A: documentación, inspección visual y válvula de seguridad. Resultado favorable.'],
      ['2024-01-18', 390, 'Nivel C: espesores y prueba hidrostática, además de lo del nivel A. Resultado favorable.'],
    ],
  },
  {
    activo: 'INS-PCI',
    tipo: 'PCI-T',
    titulo: 'Revisión trimestral de los extintores',
    meses: 3,
    proveedor: 'PRV-PCI',
    especialidad: 'general',
    hechas: [
      '2024-03-20',
      '2024-06-19',
      '2024-09-19',
      '2024-12-18',
      '2025-03-19',
      '2025-06-18',
      '2025-09-24',
      '2025-12-17',
      '2026-03-18',
      '2026-06-17',
      '2026-09-24',
    ].map((f) => [
      f,
      48,
      'Revisados los catorce extintores: acceso, precinto, presión y señalización. Todos correctos.',
    ]),
  },
  {
    activo: 'INS-PCI',
    tipo: 'PCI-A',
    titulo: 'Mantenimiento anual de los extintores',
    meses: 12,
    proveedor: 'PRV-PCI',
    especialidad: 'general',
    hechas: ['2024-03-20', '2025-03-19', '2026-03-18'].map((f) => [
      f,
      126,
      'Comprobados peso, presión, mangueras y válvulas de los catorce extintores. Etiquetas puestas al día.',
    ]),
  },
];

/**
 * Puntos de medida. `serie`: [mes de la primera medida, valor inicial, cambio por mes, ruido]. `saltos`: a partir de
 * esa fecha el valor vuelve a otro nivel, porque hubo un trabajo. `orden`: condicional o predictiva que salió de él.
 */
const vib = (activo, serie, extra = {}) => ({
  activo,
  sub: 'Cabezal y husillo',
  elemento: 'ROD',
  nombre: `Vibración del cabezal de ${activo}`,
  magnitud: 'VIBV',
  alerta: 1.8,
  alarma: 4.5,
  dias: 30,
  antelacion: 30,
  dia: 10,
  especialidad: 'mecanica',
  instrucciones: 'Husillo a 1000 rpm en vacío. Sensor en el alojamiento del rodamiento delantero, en radial.',
  serie,
  ...extra,
});
const juego = (activo, serie, extra = {}) => ({
  activo,
  sub: activo.startsWith('TOR') ? 'Ejes de avance' : 'Mesa y ejes',
  elemento: 'GUI',
  nombre: `Juego del ${activo.startsWith('TOR') ? 'carro transversal' : 'eje de la mesa'} de ${activo}`,
  magnitud: 'HOLG',
  alerta: 0.15,
  alarma: 0.25,
  dias: 30,
  antelacion: 30,
  dia: 18,
  decimales: 2,
  especialidad: 'mecanica',
  instrucciones: 'Reloj comparador apoyado en el carro. Empujar en los dos sentidos y anotar la diferencia.',
  serie,
  ...extra,
});
export const PUNTOS = [
  vib('TOR-01', ['2025-01', 1.05, 0.006, 0.07]),
  vib('TOR-02', ['2025-01', 1.12, 0.008, 0.07]),
  vib('TOR-03', ['2025-01', 0.82, 0.006, 0.05]),
  vib('TOR-04', ['2025-01', 1.24, 0.012, 0.07]),
  vib('TOR-05', ['2025-01', 1.62, 0.028, 0.07]),
  vib('TOR-06', ['2025-01', 0.68, 0.005, 0.04], {
    instrucciones: 'Husillo a 2000 rpm en vacío, sin pieza en el plato. Sensor en el cabezal, en radial.',
  }),
  vib('FRE-03', ['2025-01', 0.88, 0.009, 0.06]),
  vib('FRE-04', ['2026-01', 1.3, 0.262, 0.05], {
    alerta: 2.8,
    antelacion: 45,
    instrucciones: 'Husillo a 5000 rpm en vacío, sin herramienta. Sensor en el morro del husillo, en radial.',
    orden: {
      modalidad: 'predictivo',
      abierta: true,
      asignado: 'vicente',
      programada: '2027-01-11',
      horas: 14,
    },
  }),
  juego('TOR-04', ['2025-01', 0.1, 0.005, 0.004], {
    orden: {
      modalidad: 'condicional',
      fecha: '2026-03-18',
      valor: 0.26,
      despues: 0.05,
      pendiente: 0.003,
      horas: 2,
      trabajo:
        'Golpe del carro contra el plato. Ajustadas las regletas del carro transversal. El juego baja de 0,26 a 0,05 mm.',
    },
  }),
  juego('TOR-05', ['2025-01', 0.07, 0.0042, 0.004]),
  juego('FRE-02', ['2025-01', 0.06, 0.0088, 0.002], {
    orden: {
      modalidad: 'predictivo',
      fecha: '2026-10-19',
      valor: 0.24,
      despues: 0.04,
      pendiente: 0.003,
      horas: 1.75,
      trabajo: 'Ajustadas las regletas de la mesa antes de llegar a la alarma. El juego queda en 0,04 mm.',
    },
  }),
  {
    activo: 'NEU-01',
    sub: 'Compresor',
    elemento: 'VAL',
    nombre: 'Tiempo de llenado del depósito, de 0 a 10 bar',
    magnitud: 'TIEMPO',
    alerta: 330,
    alarma: 370,
    dias: 30,
    antelacion: 30,
    dia: 16,
    decimales: 0,
    especialidad: 'neumatica_hidraulica',
    instrucciones: 'Con la llave de salida cerrada, cronometrar desde 0 bar hasta que para el presostato.',
    serie: ['2025-01', 268, 1.4, 3],
  },
  {
    activo: 'NEU-01',
    sub: 'Compresor',
    elemento: 'MOT',
    nombre: 'Intensidad del motor en carga',
    magnitud: 'INT',
    alerta: 12,
    alarma: 13,
    dias: 30,
    antelacion: 30,
    dia: 16,
    especialidad: 'electrica',
    instrucciones: 'Pinza amperimétrica en una fase, con el depósito por encima de 9 bar.',
    serie: ['2025-01', 10.7, 0.015, 0.12],
  },
  {
    activo: 'NEU-01',
    sub: 'Compresor',
    elemento: 'PIS',
    nombre: 'Ruido en la puerta del cuarto del compresor',
    magnitud: 'RUIDO',
    alerta: 80,
    alarma: 85,
    dias: 90,
    antelacion: 30,
    dia: 16,
    decimales: 0,
    especialidad: 'neumatica_hidraulica',
    instrucciones: 'Sonómetro a 1,5 m de altura, con el compresor en carga y la puerta cerrada.',
    serie: ['2025-01', 76, 0.05, 0.6],
  },
  {
    activo: 'TOR-01',
    sub: 'Transmisión principal',
    elemento: 'MOT',
    nombre: 'Aislamiento del motor principal de TOR-01',
    magnitud: 'AISL',
    sentido: 'baja',
    alerta: 5,
    alarma: 1,
    dias: 180,
    antelacion: 30,
    dia: 14,
    cada: 5,
    decimales: 0,
    especialidad: 'electrica',
    instrucciones:
      'Medidor de aislamiento a 500 V entre cada fase y tierra, con el motor desconectado. Anotar la menor.',
    serie: ['2025-01', 42, -2.3, 1.5],
    // El motor se rebobinó en mayo de 2026.
    saltos: [['2026-05-28', 480, -4]],
  },
];

export const RONDAS = [
  [
    'Ronda de vibraciones',
    'Una vez al mes, con las máquinas en vacío y calientes. Se tarda una hora.',
    (p) => p.magnitud === 'VIBV',
  ],
  [
    'Ronda de juegos y holguras',
    'Después de la ronda de vibraciones, con el reloj comparador y la base magnética.',
    (p) => p.magnitud === 'HOLG',
  ],
  ['Ronda del cuarto del compresor', 'Con el compresor en carga y protección auditiva.', (p) => p.activo === 'NEU-01'],
];

/**
 * Análisis de causa raíz. `ordenes`: elemento de la clasificación cuyas averías se analizan.
 * `acciones`: [título, descripción, responsable, fecha límite, estado, eficacia, hecha].
 */
export const ANALISIS = [
  {
    titulo: 'Se rompe a menudo el pasador de la barra de cilindrar',
    activo: 'TOR-05',
    sub: 'Ejes de avance',
    elemento: 'PAS',
    todosLosTornos: true,
    metodo: 'ishikawa',
    problema:
      'El pasador de seguridad de la barra de cilindrar se rompe varias veces cada curso en los tornos paralelos. La reparación es corta, pero corta la práctica.',
    porques: [],
    ishikawa: {
      mano_obra: ['El carro llega al plato con el avance puesto', 'Primeras semanas de curso, sin práctica'],
      metodo: [
        'No siempre se coloca el tope de la bancada',
        'Profundidad de pasada mayor que la de la hoja de proceso',
      ],
      maquina: ['El embrague del avance va duro y no se suelta a tiempo'],
      material: ['Alguna vez se montó un pasador más duro que el original'],
      medicion: [],
      medio_ambiente: [],
    },
    causa_raiz:
      'El carro choca con el plato porque se trabaja sin el tope de la bancada. El pasador hace su función: lo que falla es el método.',
    estado: 'cerrado',
    creado: '2025-11-12 10:20',
    cerrado: '2026-02-05 12:40',
    responsable: 'rosa',
    acciones: [
      [
        'Poner el tope de la bancada en la hoja de preparación',
        'Paso obligatorio antes de dar el avance automático.',
        'rosa',
        '2025-12-05',
        'hecha',
        'eficaz',
        '2025-12-02 11:10',
      ],
      [
        'Tener solo pasadores del material original',
        'Acero F-1140 de 6 × 40. Retirados los sueltos del cajón.',
        'vicente',
        '2025-12-19',
        'hecha',
        'eficaz',
        '2025-12-15 09:35',
      ],
    ],
  },
  {
    titulo: 'El plato de TOR-01 no centra la pieza',
    activo: 'TOR-01',
    sub: 'Cabezal y husillo',
    elemento: 'PLA',
    metodo: '5porques',
    problema:
      'Dos averías del plato en un mes, en abril y mayo de 2026. La pieza baila y las garras se cambian antes de tiempo.',
    porques: [
      'La pieza no queda centrada porque las garras no apoyan en toda su longitud.',
      'No apoyan porque hay viruta entre la garra y la espiral.',
      'La viruta se queda dentro porque el plato solo se desmonta cuando falla.',
      'No se desmonta antes porque la limpieza del plato no está en ninguna gama.',
    ],
    causa_raiz: 'La limpieza interior del plato no estaba en el plan preventivo.',
    estado: 'cerrado',
    creado: '2026-05-11 09:15',
    cerrado: '2026-06-18 13:05',
    responsable: 'rosa',
    acciones: [
      [
        'Añadir la revisión del plato a la gama mensual de los tornos',
        '',
        'rosa',
        '2026-06-12',
        'hecha',
        'eficaz',
        '2026-06-10 10:25',
      ],
      [
        'Desmontar y limpiar el plato de los cinco tornos',
        'Antes de empezar el curso.',
        'vicente',
        '2026-07-24',
        'hecha',
        '',
        '2026-07-21 12:50',
      ],
    ],
  },
  {
    titulo: 'La herramienta se afloja en FRE-03',
    activo: 'FRE-03',
    sub: 'Cabezal y husillo',
    elemento: 'TIR',
    metodo: '5porques',
    problema:
      'Tres averías del amarre de la herramienta desde octubre de 2025. Con una fresa suelta hay riesgo de proyección.',
    porques: [
      'La fresa se suelta porque la pinza no aprieta lo suficiente.',
      'La pinza no aprieta porque el tirante no llega a su par.',
      'No llega al par porque la rosca del tirante está gastada.',
    ],
    causa_raiz: '',
    estado: 'abierto',
    creado: '2026-11-24 11:30',
    responsable: 'rosa',
    acciones: [
      [
        'Medir el desgaste del tirante y del cono',
        'Comparar con el tirante nuevo del almacén.',
        'vicente',
        '2027-01-15',
        'en_curso',
        '',
        null,
      ],
      [
        'Marcar el par de apriete junto a la palanca',
        'Etiqueta grabada, con la llave dinamométrica al lado.',
        'sergio',
        '2027-01-29',
        'pendiente',
        '',
        null,
      ],
      [
        'Comprobar las pinzas de 12 mm del pañol',
        'Retirar las que tengan marcas o estén abiertas.',
        'vicente',
        '2026-12-11',
        'pendiente',
        '',
        null,
      ],
    ],
  },
  {
    titulo: 'Las pistolas de soplado duran poco',
    activo: 'NEU-01',
    sub: 'Actuadores',
    elemento: 'PIS',
    metodo: 'ishikawa',
    problema: 'Tres pistolas cambiadas en dieciséis meses. Se dejan de cerrar y pierden aire todo el día.',
    porques: [],
    ishikawa: {
      mano_obra: ['Se dejan caer al suelo al terminar'],
      metodo: ['No tienen un sitio fijo donde colgarlas'],
      maquina: ['La manguera espiral tira de la pistola'],
      material: ['Cuerpo de plástico en las compradas en 2025'],
      medicion: [],
      medio_ambiente: ['Viruta y taladrina en la válvula'],
    },
    causa_raiz: '',
    estado: 'abierto',
    creado: '2026-10-06 12:10',
    responsable: 'sergio',
    acciones: [
      ['Poner ganchos junto a cada máquina', '', 'sergio', '2027-01-22', 'en_curso', '', null],
      [
        'Comprar pistolas de cuerpo metálico',
        'Pedir muestra a dos proveedores y comparar.',
        'rosa',
        '2026-11-20',
        'descartada',
        '',
        null,
      ],
    ],
  },
];

/** Acciones sueltas, que no salen de un análisis. */
export const ACCIONES_SUELTAS = [
  [
    'Repasar la consignación con el profesorado nuevo',
    'Con los candados y las etiquetas del pañol.',
    'rosa',
    '2026-10-09',
    'hecha',
    'eficaz',
    '2026-10-07 13:20',
    '2026-09-21 09:00',
  ],
  [
    'Pintar las zonas de paso alrededor de las fresadoras',
    'Aprovechar la parada de Navidad.',
    'sergio',
    '2027-01-07',
    'pendiente',
    '',
    null,
    '2026-12-03 10:45',
  ],
];

/** Sugerencias: [autor, máquina, categoría, texto, enviada, estado, respuesta, respondida]. Autor null: anónima. */
export const SUGERENCIAS = [
  [
    'elena',
    'TOR-05',
    'seguridad',
    'La pantalla del plato queda abierta al medir y el torno arranca igual si se acciona la palanca.',
    '2025-10-21 17:20',
    'hecha',
    'Revisado el microrruptor en el mantenimiento mensual. Ya no arranca con la pantalla abierta.',
    '2025-11-04 10:15',
  ],
  [
    'francisco',
    'NEU-01',
    'mejora',
    'Las mangueras del aire quedan por el suelo entre los tornos. Con enrolladores no estorbarían.',
    '2026-03-24 12:35',
    'hecha',
    'Montados dos enrolladores en la zona de tornos.',
    '2026-04-16 12:00',
    'Cambiar mangueras espirales por enrolladores',
  ],
  [
    'oscar',
    'TOR-03',
    'mejora',
    'La viruta cae al suelo al limpiar la bancada. La bandeja que tiene TOR-05 va muy bien.',
    '2026-10-27 09:40',
    'hecha',
    'Fabricada una bandeja igual para TOR-03.',
    '2026-11-12 13:05',
    'Instalar bandeja recogevirutas',
  ],
  [
    'laura',
    null,
    'calidad',
    'Tener un juego de galgas en el aula de CNC, para no ir al pañol cada vez que se mide.',
    '2026-11-05 18:10',
    'rechazada',
    'Las galgas tienen que quedarse en el pañol por el control de calibración. Se pueden reservar para toda la sesión.',
    '2026-11-10 09:20',
  ],
  [
    'daniel',
    'FRE-04',
    'medio_ambiente',
    'La taladrina que escurre de las piezas acaba en el suelo. Estaría bien una bandeja con rejilla junto a la puerta.',
    '2026-11-26 13:15',
    'aceptada',
    'Buena idea. Se hace a la vuelta de Navidad.',
    '2026-12-10 11:30',
    '·orden',
  ],
  [
    'francisco',
    'FRE-03',
    'mejora',
    'Cambiar el visualizador de cotas por uno nuevo, porque pierde el cero cuando se apaga.',
    '2026-11-30 10:05',
    'en_estudio',
    'Pedido presupuesto. Es caro para una fresadora de 1992, estamos mirando otras opciones.',
    '2026-12-14 12:10',
  ],
  [
    null,
    null,
    'seguridad',
    'En el cambio de turno hay demasiada gente entre los tornos y las taquillas. Convendría escalonar la salida.',
    '2026-12-15 14:50',
    'nueva',
    '',
    null,
  ],
  [
    'laura',
    'TOR-06',
    'mejora',
    'Un armario pequeño para las garras blandas junto al torno CNC, con el número de cada juego.',
    '2026-12-17 19:05',
    'nueva',
    '',
    null,
  ],
  [
    'vicente',
    null,
    'otra',
    'Cerrar la puerta del cuarto del compresor cuando está en carga. El ruido llega al aula de al lado.',
    '2026-12-21 12:25',
    'nueva',
    '',
    null,
  ],
];

/** Puesto, coste por hora (€) y extensión interna de cada persona. El servicio externo factura aparte. */
export const PERSONAS = {
  marta: ['Administración del centro', null, '2001'],
  andres: ['Responsable de mantenimiento (jubilado en 2023)', 29, ''],
  rosa: ['Responsable de mantenimiento', 29, '2010'],
  vicente: ['Técnico mecánico', 23.5, '2011'],
  javier: ['Técnico eléctrico', 22.5, ''],
  lucia: ['Técnica eléctrica', 23, '2012'],
  sergio: ['Técnico de neumática e hidráulica', 23, '2013'],
  sat: ['Servicio técnico del fabricante', null, ''],
  consuelo: ['Dirección', null, '2000'],
  tomas: ['Jefatura de estudios', null, '2002'],
};
export const PUESTO_OPERADOR = 'Profesorado del taller';

/** Habilitaciones: [persona, tipo, caducidad]. MAQUINA la tiene además todo el profesorado en activo. */
export const HABILITACIONES = [
  ['rosa', 'ELEC-AUT', '2028-05-31'],
  ['rosa', 'MAQUINA', null],
  ['vicente', 'MAQUINA', null],
  ['vicente', 'ELEC-AUT', '2028-05-31'],
  ['vicente', 'SOLDADURA', '2027-09-15'],
  ['vicente', 'CARRETILLA', '2027-01-14'],
  ['lucia', 'MAQUINA', null],
  ['lucia', 'ELEC-AUT', '2028-05-31'],
  ['lucia', 'ELEC-CUA', '2028-05-31'],
  ['lucia', 'ALTURA', '2026-11-30'],
  ['sergio', 'MAQUINA', null],
  ['sergio', 'ELEC-AUT', '2028-05-31'],
  ['sergio', 'SOLDADURA', '2027-11-20'],
  ['sergio', 'ALTURA', '2028-03-10'],
  ['sat', 'MAQUINA', null],
  ['sat', 'ELEC-CUA', '2027-06-30'],
];

/** Trabajos hechos por un tercero: cómo empieza el trabajo, proveedor, motivo y si lo apuntado incluye su factura. */
export const EXTERNOS = [
  ['Motor principal con un devanado', 'PRV-BOB', 'MEDIOS', 280],
  ['Motor del cabezal con aislamiento bajo', 'PRV-BOB', 'MEDIOS', 280],
  ['Rodamientos del cabezal dañados', 'PRV-REC', 'ESPECIALISTA'],
  ['Rodamientos del husillo dañados', 'PRV-REC', 'ESPECIALISTA'],
  ['Fuga de refrigerante', 'PRV-FRI', 'HABILITACION'],
];
