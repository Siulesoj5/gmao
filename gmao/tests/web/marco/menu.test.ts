import { describe, expect, it } from 'vitest';
import { BLOQUES, menuPara, paginasPara, seccionDe } from '#lib/features/marco/menu.ts';

const secciones = (permisos: string[], modulos?: string[]) =>
  menuPara(permisos, modulos).flatMap((b) => b.map((s) => s.nombre));
const paginas = (permisos: string[], modulos?: string[]) => paginasPara(permisos, modulos).map((p) => p.nombre);
const TODOS = [
  ...new Set(BLOQUES.flat().flatMap((s) => s.paginas.flatMap((p) => [p.permiso ?? '', p.tambien ?? ''].flat()))),
];

describe('menú según los permisos', () => {
  it('con todos los permisos salen las quince secciones, en su orden', () => {
    expect(secciones(TODOS)).toEqual([
      'Panel de control',
      'Activos',
      'Avisos de avería',
      'Órdenes de trabajo',
      'Planes de mantenimiento',
      'Planificación',
      'Procedimientos y documentación',
      'Personal y recursos',
      'Repuestos',
      'Servicios externos',
      'Costes y presupuestos',
      'Gestión de calidad',
      'Indicadores e informes',
      'Maestros',
      'Administración',
    ]);
  });

  it('cada pantalla sale una sola vez', () => {
    const rutas = BLOQUES.flat().flatMap((s) => s.paginas.map((p) => p.ruta));
    expect(new Set(rutas).size).toBe(rutas.length);
  });

  it('el operador ve su resumen, sus avisos, las máquinas, la producción y la codificación; no los indicadores', () => {
    const permisos = ['activos.ver', 'uso.registrar', 'ordenes.avisar', 'taxonomia.ver', 'produccion.registrar'];
    expect(secciones(permisos)).toEqual([
      'Panel de control',
      'Activos',
      'Órdenes de trabajo',
      'Procedimientos y documentación',
    ]);
    expect(paginas(permisos)).toEqual([
      'Mi resumen',
      'Máquinas',
      'Modelos',
      'Puestos de máquina',
      'Inventarios',
      'Producción y OEE',
      'Órdenes de trabajo',
      'Codificación de averías',
    ]);
  });

  it('la consulta ve las órdenes, el correctivo, el historial, el almacén y los proveedores aunque no pueda avisar', () => {
    expect(
      paginas([
        'activos.ver',
        'ordenes.ver_todas',
        'preventivo.ver',
        'taxonomia.ver',
        'indicadores.ver',
        'almacen.ver',
        'proveedores.ver',
        'costes.ver',
        'panel.ver',
      ]),
    ).toEqual([
      'Mi resumen',
      'Taller',
      'Máquinas',
      'Modelos',
      'Puestos de máquina',
      'Inventarios',
      'Producción y OEE',
      'Avisos',
      'Historial de averías',
      'Órdenes de trabajo',
      'Planes',
      'Previsión',
      'Informes de especialistas',
      'Gamas de trabajo',
      'Codificación de averías',
      'Almacén',
      'Solicitudes de compra',
      'Material por revisar',
      'Piezas por arreglar',
      'Recuentos',
      'Cuentas del almacén',
      'Cómo va el almacén',
      'Gasto y sobrantes',
      'Los más importantes',
      'Material de otros',
      'Material protegido',
      'Proveedores',
      'Contratos y garantías',
      'Costes y presupuesto',
      'Presupuestos de trabajos',
      'Lo que cuesta cada máquina',
      'Repartir los gastos de todas',
      'Lo que costará',
      'Lo que cuesta lo que sale mal',
      'Coste de las paradas',
      'Unidades de obra',
      'Pendiente de calidad',
      'No conformidades',
      'Controles',
      'Auditorías',
      'Aparatos de medida',
      'Qué puede fallar',
      'Causa raíz y mejora',
      'Proyectos de mejora',
      'Procesos y riesgos',
      'Autoevaluación',
      'Indicadores',
      'Informe mensual',
    ]);
  });

  it('quien planifica ve el plan semanal y quien mide, las rondas', () => {
    expect(paginas(['ordenes.planificar', 'preventivo.medir'])).toEqual([
      'Mi resumen',
      'Rondas de medida',
      'Plan semanal',
      'Paradas programadas',
      'Ausencias',
      'Reuniones y otras tareas',
      'Turnos y guardias',
      'Competencias y formación',
      'Cambios en bloque',
    ]);
  });

  it('solo con los permisos de administración salen Tablas maestras, Personas, Roles, Organizaciones, Restricciones y Configuración', () => {
    expect(
      paginas(['maestros.gestionar', 'usuarios.gestionar', 'ajustes.gestionar', 'organizaciones.gestionar']),
    ).toEqual([
      'Mi resumen',
      'Personas',
      'Invitaciones',
      'Cuentas técnicas',
      'Integraciones',
      'Roles propios',
      'Tablas maestras',
      'Cargar desde Excel',
      'Consola',
      'Organizaciones',
      'Restricciones por campo',
      'Cambios en bloque',
      'Configuración',
    ]);
  });

  it('quien cuida las tablas comunes de la instalación también ve Tablas maestras', () => {
    expect(paginas(['catalogos.gestionar'])).toEqual(['Mi resumen', 'Tablas maestras']);
  });

  it('con un módulo apagado en la organización, sus pantallas no salen, ni la sección si se queda vacía', () => {
    const permisos = ['almacen.ver', 'proveedores.ver', 'preventivo.ver', 'sugerencias.enviar'];
    expect(secciones(permisos, ['proveedores', 'preventivo'])).toEqual([
      'Panel de control',
      'Planes de mantenimiento',
      'Procedimientos y documentación',
      'Servicios externos',
    ]);
  });

  it('no deja bloques vacíos', () => {
    const bloques = menuPara(['ordenes.avisar', 'usuarios.gestionar']);
    expect(bloques.map((b) => b.map((s) => s.nombre))).toEqual([
      ['Panel de control'],
      ['Órdenes de trabajo'],
      ['Personal y recursos'],
      // Quien gestiona personas las puede traer de una hoja, y suspenderlas o reactivarlas en bloque.
      ['Maestros', 'Administración'],
    ]);
  });
});

describe('sección de una dirección', () => {
  const todas = menuPara(TODOS).flat();
  const de = (ruta: string) => {
    const r = seccionDe(todas, ruta);
    return r && [r.seccion.nombre, r.pagina.nombre];
  };

  it('la raíz es el resumen del panel de control, y solo la raíz', () => {
    expect(de('/')).toEqual(['Panel de control', 'Mi resumen']);
    expect(de('/m/TOR-04')).toBeNull();
  });

  it('una ficha cae en la sección de su lista', () => {
    expect(de('/activos/12')).toEqual(['Activos', 'Máquinas']);
    expect(de('/almacen/pedidos/3')).toEqual(['Repuestos', 'Almacén']);
    expect(de('/preventivo/puntos/7')).toEqual(['Planes de mantenimiento', 'Planes']);
  });

  it('no confunde una ruta con otra que empieza igual', () => {
    expect(de('/plan')).toEqual(['Planificación', 'Plan semanal']);
    expect(de('/planes')).toBeNull();
  });
});
