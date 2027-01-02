import { resolve } from '$app/paths';

/** Páginas con ficha a las que puede llevar un aviso. */
const FICHAS = [
  '/ordenes/[id]',
  '/almacen/pedidos/[id]',
  '/almacen/solicitudes/[id]',
  '/almacen/inventarios/[id]',
  '/almacen/[id]',
  '/activos/[id]',
  '/activos/puestos/[id]',
  '/amfe/[id]',
  '/autoevaluacion/[id]',
  '/sistema-calidad/riesgos/[id]',
  '/sistema-calidad/revisiones/[id]',
  '/auditorias/[id]',
  '/contratos/[id]',
  '/costes/trabajos/[id]',
  '/controles/[id]',
  '/diagnosticos/[id]',
  '/documentos/[id]',
  '/entregas/[id]',
  '/informes/[id]',
  '/instrumentos/[id]',
  '/maletines/[id]',
  '/modelos/[id]',
  '/no-conformidades/[id]',
  '/preventivo/planes/[id]',
  '/preventivo/puntos/[id]',
  '/proveedores/[id]',
  '/proveedores/revisiones/[id]',
  '/proyectos/[id]',
  '/soporte/[id]',
  '/paradas/[id]',
  '/normas/[id]',
  '/usuarios/[id]',
] as const;
const PAGINAS = [
  ...[
    '/administracion',
    '/almacen',
    '/autoevaluacion',
    '/sistema-calidad',
    '/almacen/recuentos',
    '/almacen/cuentas',
    '/almacen/importancia',
    '/almacen/ajeno',
    '/almacen/protegido',
    '/almacen/revisiones',
    '/competencias',
    '/configuracion',
    '/costes',
    '/cuenta',
    '/indicadores/cierres',
    '/indicadores/datos',
    '/indicadores/propios',
  ],
  ...[
    '/maestros',
    '/mejora',
    '/observabilidad',
    '/ordenes',
    '/plan',
    '/preventivo',
    '/proveedores/revisiones',
    '/roles',
    '/sugerencias',
    '/usuarios',
    '/version',
  ],
];

/**
 * Convierte el enlace de un aviso («/ordenes/12», «/almacen/pedidos/3»…) en una dirección de la pantalla. Solo se
 * aceptan las rutas conocidas: un enlace raro lleva al inicio.
 */
export function rutaDeAviso(enlace: string): string {
  const [ruta = '', consulta = ''] = enlace.split('?');
  const q = consulta ? `?${new URLSearchParams(consulta).toString()}` : '';
  const [, base, id] = ruta.match(/^(.+)\/(\d+)$/) ?? [];
  const ficha = FICHAS.find((f) => f === `${base}/[id]`);
  if (ficha) return resolve(ficha as '/usuarios/[id]', { id: id! }) + q;
  return PAGINAS.includes(ruta) ? resolve(ruta as '/') + q : resolve('/');
}
