import { INDICE } from '../maestros/indice.ts';
import type { NombreIcono } from '../marco/iconos.ts';
import { menuPara, type Modulo, type Ruta } from '../marco/menu.ts';
import type { Permiso } from '../sesion/sesion.svelte.ts';
import { parecido } from './texto.ts';

/** Un sitio del programa al que se puede ir desde la búsqueda, o algo que se puede empezar a hacer. */
export interface Destino {
  nombre: string;
  icono: NombreIcono;
  /** Ruta sin la base de la aplicación, con su consulta. */
  enlace: string;
  /** La sección en la que está. */
  detalle?: string;
  /** Otras formas de llamarlo. */
  sinonimos?: string;
}

/** Cómo llama la gente a cada pantalla, además de por su nombre. */
const SINONIMOS: Partial<Record<Ruta, string>> = {
  '/': 'inicio portada casa resumen',
  '/panel': 'dashboard tablero cifras hoy',
  '/activos': 'equipos inventario parque',
  '/produccion': 'turnos piezas eficiencia rendimiento',
  '/correctivo': 'fallos roturas incidencias correctivo',
  '/averias': 'fallos roturas correctivo mtbf mttr csv',
  '/ordenes': 'ot trabajos tareas partes',
  '/preventivo': 'preventivo revisiones engrase frecuencia sistemático',
  '/contratos': 'contrato garantía mantenimiento servicio cuota vencimiento renovación',
  '/preventivo/prevision': 'carga de trabajo horas repuestos próximos meses anual',
  '/diagnosticos':
    'vibraciones termografía termografías aceite lubricante análisis ultrasonidos predictivo diagnóstico pronóstico',
  '/rondas': 'lecturas mediciones inspección',
  '/paradas': 'gantt camino crítico ruta cpm pert campaña revisión general ventana fases hitos',
  '/plan': 'semana calendario carga programar reparto',
  '/procedimientos': 'instrucciones checklist pasos',
  '/activos/puestos': 'posición funcional sitio que ocupa cada máquina cambiar sustituir instalar',
  '/inventarios': 'inventario físico recuento comprobar máquinas etiquetas qr',
  '/normas': 'normativa real decreto reglamento iso une requisitos legislación cumplimiento versión',
  '/documentos': 'manuales planos esquemas certificados documentación instrucciones',
  '/taxonomia': 'iso 14224 taxonomía modos causas mecanismos códigos fallos',
  '/maletines': 'maleta caja kit herramientas juego brocas furgoneta falta reponer contar',
  '/entregas': 'epi equipos proteccion prestamo entregar devolver dotacion casco guantes botas talla quien tiene',
  '/competencias': 'nivel sabe hacer matriz polivalencia curso evaluar perfil puesto brecha aprender',
  '/turnos': 'horario jornada noche rotativo guardia localizable descanso libra cuadrante',
  '/actividades': 'reunión limpieza papeleo oficina horas sin orden tiempo improductivo curso',
  '/ausencias': 'vacaciones bajas suplente sustituto no está falta permiso',
  '/usuarios': 'usuarios técnicos operarios trabajadores cuentas roles permisos habilitaciones',
  '/almacen/solicitudes': 'pedir comprar compras necesidad aprobar solicitud',
  '/almacen/revisiones': 'recepción inspección cuarentena calidad material llegado',
  '/almacen/reparaciones': 'reparar arreglar reparable reacondicionar recuperar rebobinar pieza componente',
  '/almacen/cuentas': 'cuadrar descuadre conciliar reconciliación existencias movimientos lotes reservas precio cero',
  '/almacen/cuadro': 'indicadores kpi roturas agotados rotación proveedores a tiempo exactitud',
  '/almacen/protegido': 'protegido estratégico intocable blindado apartado',
  '/almacen/ajeno': 'ajeno terceros consigna propietario dueño titularidad cliente depósito autorización',
  '/almacen/importancia': 'criticidad repuestos críticos imprescindibles vitales importancia evaluar',
  '/almacen/analisis': 'abc rotación obsoleto parado sobra gasto análisis cobertura',
  '/almacen/recuentos': 'contar inventario físico almacén recuento anual fin de año campaña',
  '/almacen': 'stock existencias piezas recambios repuestos inventario',
  '/proveedores': 'servicios externos subcontratas empresas homologación valoración evaluación nota',
  '/costes': 'gastos dinero euros presupuesto',
  '/costes/trabajos': 'presupuesto detallado obra partidas capítulos oferta cliente',
  '/costes/maquinas':
    'renovar sustituir reparar cambiar coste por hora pieza pareto ciclo de vida valor de reposición amortizar',
  '/costes/comunes': 'gastos comunes generales indirectos luz compresor repartir imputar máquinas clave de reparto',
  '/costes/prevision':
    'previsión gasto años que vienen escenarios simular inflación subida precios presupuesto plurianual',
  '/costes/sale-mal': 'no calidad fallos retrabajo repetir averías garantía reclamación rechazado desechar',
  '/costes/paradas': 'pérdida producción parada lucro cesante margen tarifa hora',
  '/costes/unidades': 'precios descompuestos partidas metro catálogo tarifas',
  '/instrumentos': 'calibracion calibre micrometro instrumento metrologia patron certificado verificacion',
  '/controles':
    'control calidad inspeccion medidas tolerancia muestra muestreo recepcion plan de control estudio proceso grafica spc capacidad cpk',
  '/auditorias': 'auditoria calidad revision lista comprobacion hallazgo programa iso 9001 19011',
  '/calidad': 'panel calidad tareas vencido retraso pareto resumen',
  '/no-conformidades': 'calidad defecto rechazo fallo incumplimiento nc iso 9001',
  '/sistema-calidad':
    'sgc iso 9001 mapa de procesos alcance requisitos riesgos oportunidades normativa objetivos revision por la direccion',
  '/autoevaluacion': 'excelencia efqm reder radar certificaciones sellos premios puntos fuertes',
  '/amfe': 'amfe fmea npr modos de fallo efectos riesgo criticidad',
  '/mejora': '5 porqués ishikawa espina análisis rca',
  '/proyectos': 'pdca dmaic kaizen mejora continua objetivo lecciones aprendidas',
  '/sugerencias': 'ideas propuestas mejora',
  '/indicadores': 'kpi mtbf mttr disponibilidad pareto gráficas',
  '/informe': 'pdf imprimir mes report',
  '/maestros': 'catálogos listas',
  '/importar': 'xlsx csv hoja importar subir traer planes maquinas repuestos personas personal',
  '/administracion': 'empresas plantas módulos permisos soporte',
  '/configuracion': 'ajustes opciones preferencias',
};

interface Atajo extends Destino {
  de: Ruta;
  permiso?: Permiso;
}

/** Partes de una pantalla a las que se llega con el filtro o la pestaña ya puestos. */
const ATAJOS: readonly Atajo[] = [
  {
    de: '/ordenes',
    nombre: 'Mis órdenes',
    icono: 'user',
    enlace: '/ordenes?mias=1',
    sinonimos: 'asignadas pendientes',
  },
  {
    de: '/ordenes',
    permiso: 'ordenes.planificar',
    nombre: 'Avisos por aprobar',
    icono: 'inbox',
    enlace: '/ordenes?estado=aviso',
  },
  { de: '/ordenes', nombre: 'Órdenes en curso', icono: 'circle-play', enlace: '/ordenes?estado=en_curso' },
  {
    de: '/ordenes',
    nombre: 'Órdenes en espera',
    icono: 'circle-pause',
    enlace: '/ordenes?estado=en_espera',
    sinonimos: 'paradas bloqueadas',
  },
  {
    de: '/ordenes',
    nombre: 'Órdenes correctivas',
    icono: 'wrench',
    enlace: '/ordenes?tipo=correctiva',
    sinonimos: 'averías',
  },
  { de: '/ordenes', nombre: 'Órdenes preventivas', icono: 'planes', enlace: '/ordenes?tipo=preventiva' },
  { de: '/ordenes', nombre: 'Órdenes de mejora', icono: 'lightbulb', enlace: '/ordenes?tipo=mejora' },
  {
    de: '/ordenes',
    nombre: 'Órdenes cerradas y canceladas',
    icono: 'archive',
    enlace: '/ordenes?estado=todas',
    sinonimos: 'todas historial terminadas',
  },
  {
    de: '/averias',
    nombre: 'Averías que se repiten',
    icono: 'repeat',
    enlace: '/averias?repetitivas=1',
    sinonimos: 'repetitivas',
  },
  {
    de: '/preventivo',
    nombre: 'Mantenimiento por condición',
    icono: 'activity',
    enlace: '/preventivo?vista=condicion',
    sinonimos: 'puntos de medida vibraciones temperatura predictivo',
  },
  {
    de: '/preventivo',
    nombre: 'Inspecciones obligatorias',
    icono: 'shield-check',
    enlace: '/preventivo?vista=reglamentario',
    sinonimos: 'reglamentarias oca legal',
  },
  {
    de: '/almacen',
    nombre: 'Pedidos',
    icono: 'shopping-cart',
    enlace: '/almacen?pestana=pedidos',
    sinonimos: 'compras',
  },
  {
    de: '/almacen',
    nombre: 'Movimientos de almacén',
    icono: 'arrow-left-right',
    enlace: '/almacen?pestana=movimientos',
    sinonimos: 'entradas salidas consumo',
  },
  {
    de: '/indicadores',
    nombre: 'Análisis de averías',
    icono: 'chart-bar-big',
    enlace: '/indicadores?pestana=analisis',
    sinonimos: 'pareto jackknife',
  },
  { de: '/mejora', nombre: 'Acciones de mejora', icono: 'list-checks', enlace: '/mejora?pestana=acciones' },
  {
    de: '/administracion',
    permiso: 'auditoria.ver',
    nombre: 'Auditoría',
    icono: 'history',
    enlace: '/administracion?pestana=auditoria',
    sinonimos: 'registro log cambios',
  },
  ...INDICE.flatMap((g) =>
    g.tablas.map((t): Atajo => ({
      de: '/maestros',
      // Las de la instalación son de cada organización; las demás, comunes (ver routes/maestros).
      permiso: t.clave === 'ubicaciones' || t.clave === 'almacenes' ? 'maestros.gestionar' : undefined,
      nombre: t.nombre,
      icono: t.icono,
      enlace: `/maestros?tabla=${t.clave}`,
      sinonimos: g.grupo,
    })),
  ),
];

interface Accion extends Destino {
  permiso: Permiso;
  modulo?: Modulo;
  /** No sale a quien tiene este permiso, porque ya tiene otra acción mejor. */
  salvo?: Permiso;
}

/** Lo que se puede empezar a hacer. Abren el formulario de su pantalla. */
const ACCIONES: readonly Accion[] = [
  {
    permiso: 'ordenes.planificar',
    nombre: 'Crear una orden de trabajo',
    icono: 'plus',
    enlace: '/ordenes?nueva=1',
    sinonimos: 'nueva ot avisar avería',
  },
  {
    permiso: 'ordenes.avisar',
    salvo: 'ordenes.planificar',
    nombre: 'Avisar de una avería',
    icono: 'averias',
    enlace: '/ordenes?nueva=1',
    sinonimos: 'nuevo aviso crear orden fallo rotura',
  },
  {
    permiso: 'almacen.gestionar',
    modulo: 'almacen',
    nombre: 'Pedir repuestos',
    icono: 'shopping-cart',
    enlace: '/almacen?pedir=0',
    sinonimos: 'nuevo pedido comprar',
  },
  {
    permiso: 'sugerencias.enviar',
    modulo: 'sugerencias',
    nombre: 'Proponer una mejora',
    icono: 'lightbulb',
    enlace: '/sugerencias?nueva=1',
    sinonimos: 'nueva sugerencia idea',
  },
  {
    permiso: 'activos.editar',
    nombre: 'Añadir una máquina',
    icono: 'plus',
    enlace: '/activos?nueva=1',
    sinonimos: 'nueva crear alta equipo activo',
  },
  {
    permiso: 'preventivo.gestionar',
    modulo: 'preventivo',
    nombre: 'Añadir un plan de mantenimiento',
    icono: 'plus',
    enlace: '/preventivo?nueva=1',
    sinonimos: 'nuevo crear preventivo',
  },
  {
    permiso: 'preventivo.gestionar',
    modulo: 'preventivo',
    nombre: 'Añadir una gama de trabajo',
    icono: 'plus',
    enlace: '/procedimientos?nueva=1',
    sinonimos: 'nueva crear procedimiento',
  },
  {
    permiso: 'almacen.gestionar',
    modulo: 'almacen',
    nombre: 'Añadir un repuesto',
    icono: 'plus',
    enlace: '/almacen?nueva=1',
    sinonimos: 'nuevo crear alta recambio artículo',
  },
  {
    permiso: 'catalogos.gestionar',
    modulo: 'proveedores',
    nombre: 'Añadir un proveedor',
    icono: 'plus',
    enlace: '/proveedores?nueva=1',
    sinonimos: 'nuevo crear alta empresa',
  },
  {
    permiso: 'usuarios.gestionar',
    nombre: 'Añadir una persona',
    icono: 'plus',
    enlace: '/usuarios?nueva=1',
    sinonimos: 'nuevo crear alta usuario cuenta',
  },
];

/** Las pantallas que ve alguien y, aparte, sus partes (que salen al buscar, no de entrada). */
export function paginasDe(permisos: readonly string[], modulos?: readonly string[]) {
  const pantallas = menuPara(permisos, modulos)
    .flat()
    .flatMap((s) =>
      s.paginas.map((p) => ({
        ruta: p.ruta,
        nombre: p.nombre,
        icono: s.icono,
        enlace: p.ruta as string,
        detalle: s.nombre === p.nombre ? undefined : s.nombre,
        sinonimos: `${s.nombre} ${SINONIMOS[p.ruta] ?? ''}`,
      })),
    );
  const partes = ATAJOS.flatMap(({ de, permiso, ...a }): Destino[] => {
    const madre = pantallas.find((p) => p.ruta === de);
    return madre && (!permiso || permisos.includes(permiso)) ? [{ ...a, detalle: madre.nombre }] : [];
  });
  return { pantallas: pantallas as Destino[], partes };
}

/** Lo que puede empezar a hacer alguien. En solo lectura, nada. */
export const accionesDe = (permisos: readonly string[], modulos: readonly string[], soloMirar: boolean): Destino[] =>
  soloMirar
    ? []
    : ACCIONES.filter(
        (a) =>
          permisos.includes(a.permiso) &&
          !(a.salvo && permisos.includes(a.salvo)) &&
          (!a.modulo || modulos.includes(a.modulo)),
      );

/** Los que coinciden con lo escrito, los más parecidos primero. Si no hay ninguno, se perdona una errata. */
export function buscarDestinos<D extends { nombre: string; sinonimos?: string }>(
  destinos: readonly D[],
  q: string,
  limite: number,
): D[] {
  for (const conErratas of [false, true]) {
    const l = destinos
      .map((d) => ({ d, n: parecido(q, d.nombre, d.sinonimos, conErratas) }))
      .filter((x): x is { d: D; n: number } => x.n !== null)
      .sort((a, b) => a.n - b.n);
    if (l.length > 0) return l.slice(0, limite).map((x) => x.d);
  }
  return [];
}
