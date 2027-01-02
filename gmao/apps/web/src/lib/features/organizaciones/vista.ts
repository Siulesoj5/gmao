import type { NombreIcono } from '#lib/features/marco/iconos.ts';
import type { EstadoOrganizacion } from './etiquetas.ts';

/** Color de la pastilla de cada estado de una organización (clases de `.chapa` en app.css; sin clase, azul). */
export const TONO_ESTADO_ORG: Record<EstadoOrganizacion, string> = {
  alta: 'violeta',
  prueba: '',
  activa: 'bien',
  suspendida: 'aviso',
  baja: 'alerta',
  archivada: 'gris',
  eliminada: 'gris',
};

/** Icono de cada nivel del árbol de organizaciones (los códigos de la tabla maestra «Niveles de organización»). */
export function iconoNivel(nivel: string, prueba = false): NombreIcono {
  if (prueba) return 'flask-conical';
  if (nivel === 'GRUPO') return 'building-2';
  if (nivel === 'PLANTA' || nivel === 'CENTRO' || nivel === 'AREA') return 'factory';
  return 'building';
}

export interface OrgPlana {
  id: number;
  nombre: string;
  codigo: string;
  padre_id: number | null;
  estado: EstadoOrganizacion;
  personas: number;
}

export interface FilaOrg<O> {
  o: O;
  nivel: number;
  hijos: number;
}

/** Las archivadas y las eliminadas solo salen si se piden. */
export const oculta = (o: { estado: EstadoOrganizacion }) => o.estado === 'archivada' || o.estado === 'eliminada';

/**
 * El árbol de organizaciones aplanado en el orden en que se lee: cada una seguida de las suyas, por nombre, sin las
 * que cuelgan de una plegada. Si la de arriba no está en la lista (no se administra), sale arriba del todo. Con una
 * búsqueda, solo las que coinciden por nombre o código, sin sangrar.
 */
export function filasOrganizaciones<O extends OrgPlana>(
  lista: readonly O[],
  {
    plegadas = [],
    buscar = '',
    archivadas = false,
  }: { plegadas?: readonly number[]; buscar?: string; archivadas?: boolean } = {},
): FilaOrg<O>[] {
  const visibles = lista.filter((o) => archivadas || !oculta(o));
  const q = buscar.trim().toLocaleLowerCase('es');
  if (q)
    return visibles
      .filter((o) => `${o.nombre} ${o.codigo}`.toLocaleLowerCase('es').includes(q))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      .map((o) => ({ o, nivel: 0, hijos: 0 }));
  const ids = new Set(visibles.map((o) => o.id));
  const hijos = new Map<number | null, O[]>();
  for (const o of visibles) {
    const p = o.padre_id !== null && ids.has(o.padre_id) ? o.padre_id : null;
    hijos.set(p, [...(hijos.get(p) ?? []), o]);
  }
  for (const l of hijos.values()) l.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const filas: FilaOrg<O>[] = [];
  const recorrer = (p: number | null, nivel: number) => {
    for (const o of hijos.get(p) ?? []) {
      const dentro = hijos.get(o.id) ?? [];
      filas.push({ o, nivel, hijos: dentro.length });
      if (!plegadas.includes(o.id)) recorrer(o.id, nivel + 1);
    }
  };
  recorrer(null, 0);
  return filas;
}

/** Las cifras de la línea de arriba: cuántas hay, cuántas funcionan, en alta, suspendidas y la gente de todas. */
export function resumenOrganizaciones(lista: readonly OrgPlana[]) {
  const vivas = lista.filter((o) => !oculta(o));
  return {
    total: vivas.length,
    enUso: vivas.filter((o) => o.estado === 'activa' || o.estado === 'prueba').length,
    alta: vivas.filter((o) => o.estado === 'alta').length,
    suspendidas: vivas.filter((o) => o.estado === 'suspendida').length,
    personas: vivas.reduce((s, o) => s + o.personas, 0),
  };
}

/** Las columnas del Kanban por estado, en el orden en que suele avanzar una organización. */
export const COLUMNAS_ORG: readonly EstadoOrganizacion[] = [
  'alta',
  'prueba',
  'activa',
  'suspendida',
  'baja',
  'archivada',
];

/** Nombre de cada permiso tal como lo lee una persona, y el grupo en que sale en la simulación. */
export const PERMISOS: Record<string, { nombre: string; grupo: string }> = {
  'ordenes.ver_todas': { nombre: 'Ver todas las órdenes', grupo: 'Órdenes' },
  'ordenes.avisar': { nombre: 'Avisar de una avería', grupo: 'Órdenes' },
  'ordenes.planificar': { nombre: 'Planificar las órdenes', grupo: 'Órdenes' },
  'ordenes.quitar_peligro': { nombre: 'Quitar un peligro declarado', grupo: 'Órdenes' },
  'ordenes.ejecutar': { nombre: 'Hacer y cerrar órdenes', grupo: 'Órdenes' },
  'activos.ver': { nombre: 'Ver las máquinas', grupo: 'Máquinas' },
  'activos.editar': { nombre: 'Cambiar las máquinas', grupo: 'Máquinas' },
  'uso.registrar': { nombre: 'Apuntar horas de uso', grupo: 'Máquinas' },
  'produccion.registrar': { nombre: 'Apuntar la producción', grupo: 'Máquinas' },
  'preventivo.ver': { nombre: 'Ver el preventivo', grupo: 'Preventivo' },
  'preventivo.gestionar': { nombre: 'Cambiar los planes', grupo: 'Preventivo' },
  'preventivo.medir': { nombre: 'Tomar medidas', grupo: 'Preventivo' },
  'almacen.ver': { nombre: 'Ver el almacén', grupo: 'Repuestos' },
  'almacen.consumir': { nombre: 'Sacar repuestos', grupo: 'Repuestos' },
  'almacen.gestionar': { nombre: 'Gestionar el almacén', grupo: 'Repuestos' },
  'proveedores.ver': { nombre: 'Ver los proveedores', grupo: 'Repuestos' },
  'costes.ver': { nombre: 'Ver los costes', grupo: 'Costes' },
  'costes.gestionar': { nombre: 'Cambiar los presupuestos', grupo: 'Costes' },
  'compras.aprobar': { nombre: 'Aprobar gastos', grupo: 'Costes' },
  'indicadores.ver': { nombre: 'Ver los indicadores', grupo: 'Indicadores' },
  'panel.ver': { nombre: 'Ver el panel de control', grupo: 'Indicadores' },
  'sugerencias.enviar': { nombre: 'Proponer mejoras', grupo: 'Calidad' },
  'sugerencias.gestionar': { nombre: 'Gestionar el buzón de sugerencias', grupo: 'Calidad' },
  'documentos.ver': { nombre: 'Ver los documentos', grupo: 'Documentos' },
  'documentos.editar': { nombre: 'Preparar documentos', grupo: 'Documentos' },
  'documentos.aprobar': { nombre: 'Aprobar y retirar documentos', grupo: 'Documentos' },
  'taxonomia.ver': { nombre: 'Ver la codificación de averías', grupo: 'Maestros' },
  'maestros.gestionar': { nombre: 'Ubicaciones y almacenes', grupo: 'Maestros' },
  'catalogos.gestionar': { nombre: 'Tablas comunes de la instalación', grupo: 'Maestros' },
  'derechos.gestionar': { nombre: 'Derechos de uso y cuotas', grupo: 'Administración' },
  'usuarios.gestionar': { nombre: 'Gestionar personas', grupo: 'Administración' },
  'organizaciones.gestionar': { nombre: 'Administrar la organización', grupo: 'Administración' },
  'ajustes.gestionar': { nombre: 'Ajustes generales', grupo: 'Administración' },
  'auditoria.ver': { nombre: 'Ver la auditoría', grupo: 'Administración' },
};
const ORDEN_GRUPOS = [
  'Órdenes',
  'Máquinas',
  'Preventivo',
  'Documentos',
  'Repuestos',
  'Costes',
  'Indicadores',
  'Calidad',
  'Maestros',
  'Administración',
  'Otros',
];
export const nombrePermiso = (p: string) => PERMISOS[p]?.nombre ?? p;

/** Una fila de la simulación: concedido con sus orígenes o descartado con su motivo. */
export interface FilaPermiso {
  permiso: string;
  tiene: boolean;
  origenes: readonly { tipo: string; texto: string; hasta: string | null }[];
  motivo?: string;
  texto?: string;
}

/** Los permisos simulados (los que tiene y los descartados) por grupos, en el orden de arriba y por nombre. */
export function porGrupoPermiso(filas: readonly FilaPermiso[]): { grupo: string; filas: FilaPermiso[] }[] {
  const grupos = new Map<string, FilaPermiso[]>();
  for (const f of filas) {
    const g = PERMISOS[f.permiso]?.grupo ?? 'Otros';
    grupos.set(g, [...(grupos.get(g) ?? []), f]);
  }
  return ORDEN_GRUPOS.filter((g) => grupos.has(g)).map((g) => ({
    grupo: g,
    filas: grupos.get(g)!.sort((a, b) => nombrePermiso(a.permiso).localeCompare(nombrePermiso(b.permiso), 'es')),
  }));
}

/** La pastilla de «De dónde sale» de cada origen de un permiso. */
export function chapaOrigen(o: { tipo: string; hasta: string | null }): { nombre: string; tono: string } {
  if (o.tipo === 'rol') return { nombre: 'Rol', tono: 'gris' };
  if (o.tipo === 'rol_propio') return { nombre: 'Rol propio', tono: 'violeta' };
  if (o.tipo === 'propio')
    return o.hasta ? { nombre: 'Propio temporal', tono: 'aviso' } : { nombre: 'Propio', tono: 'violeta' };
  if (o.tipo === 'alcance') return { nombre: 'Alcance', tono: '' };
  return { nombre: 'Soporte', tono: 'aviso' };
}

/** La pastilla de un permiso descartado. */
export const chapaDescartado = (motivo: string) =>
  motivo === 'prohibido'
    ? { nombre: 'Prohibido', tono: 'alerta' }
    : motivo === 'solo_central'
      ? { nombre: 'Solo la central', tono: 'gris' }
      : { nombre: 'No en pruebas', tono: 'gris' };

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/**
 * El título de un día de la auditoría: «Hoy, 20 de diciembre», «Ayer, 19 de diciembre» o «Lunes, 14 de diciembre».
 * Fechas en AAAA-MM-DD.
 */
export function tituloDia(dia: string, hoy: string): string {
  const d = new Date(`${dia}T00:00:00Z`);
  const fecha = `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
  const dif = Math.round((Date.parse(`${hoy}T00:00:00Z`) - d.getTime()) / 86_400_000);
  const nombre = dif === 0 ? 'Hoy' : dif === 1 ? 'Ayer' : DIAS[d.getUTCDay()]!;
  return `${nombre[0]!.toUpperCase()}${nombre.slice(1)}, ${fecha}`;
}

/**
 * Los apuntes de la auditoría (que llegan del más nuevo al más viejo) agrupados por día, sin cambiar el orden. El día
 * de cada uno lo da `diaDe` (en la pantalla, el día en la hora de la persona); por defecto, el del sello.
 */
export function porDia<A extends { creado: string }>(
  apuntes: readonly A[],
  diaDe: (a: A) => string = (a) => a.creado.slice(0, 10),
): { dia: string; apuntes: A[] }[] {
  const dias = new Map<string, A[]>();
  for (const a of apuntes) {
    const d = diaDe(a);
    dias.set(d, [...(dias.get(d) ?? []), a]);
  }
  return [...dias].map(([dia, l]) => ({ dia, apuntes: l }));
}

/** La pastilla del resultado de un apunte. */
export const CHAPA_RESULTADO: Record<'ok' | 'denegado' | 'error', { nombre: string; tono: string }> = {
  ok: { nombre: 'Hecho', tono: 'bien' },
  denegado: { nombre: 'Denegado', tono: 'alerta' },
  error: { nombre: 'Error', tono: 'aviso' },
};

/** Icono de cada módulo: el mismo de su sección en el menú. */
export const ICONO_MODULO: Record<string, NombreIcono> = {
  correctivo: 'averias',
  preventivo: 'planes',
  rondas: 'activos',
  plan: 'planificacion',
  almacen: 'repuestos',
  proveedores: 'externos',
  externos: 'externos',
  costes: 'costes',
  produccion: 'indicadores',
  mejora: 'calidad',
  indicadores: 'indicadores',
  sugerencias: 'calidad',
};

/** De dónde viene un módulo o un ajuste, con su icono: impuesto desde arriba, puesto aquí, heredado o por defecto. */
export function origenValor(x: { propio: boolean; heredado_de: string | null; impuesto_por: string | null }): {
  texto: string;
  icono: NombreIcono;
} {
  if (x.impuesto_por) return { texto: `Obligatorio desde ${x.impuesto_por}`, icono: 'lock' };
  if (x.propio) return { texto: 'Propio de esta organización', icono: 'pencil' };
  if (x.heredado_de) return { texto: `Heredado de ${x.heredado_de}`, icono: 'corner-left-up' };
  return { texto: 'Valor por defecto', icono: 'corner-left-up' };
}

/** Lo que hace falta de un ajuste para comprobar su valor antes de enviarlo (el servidor lo vuelve a comprobar). */
export interface LimitesAjuste {
  nombre: string;
  tipo: 'moneda' | 'entero' | 'importe' | 'si_no';
  min: number | null;
  max: number | null;
  opciones: readonly { valor: string; nombre: string }[] | null;
}

/**
 * Por qué no vale lo escrito en un ajuste, o '' si vale. Las mismas reglas que el servidor: entero dentro de sus
 * límites; importe sin signo, con dos decimales como mucho (con coma o con punto); moneda de la lista; sí o no.
 */
export function errorAjuste(a: LimitesAjuste, texto: string): string {
  const s = texto.trim();
  if (!s) return 'Pon un valor';
  if (a.tipo === 'entero') {
    const min = a.min ?? 0;
    if (!/^\d+$/.test(s)) return 'Un número entero, sin decimales';
    if (Number(s) < min || (a.max !== null && Number(s) > a.max)) return `Entre ${min} y ${a.max ?? '…'}`;
    return '';
  }
  if (a.tipo === 'importe') {
    if (!/^\d+([.,]\d{1,2})?$/.test(s)) return 'Un importe sin signo, con dos decimales como mucho';
    if (a.max !== null && Number(s.replace(',', '.')) > a.max) return `Como mucho ${a.max.toLocaleString('es-ES')}`;
    return '';
  }
  if (a.tipo === 'moneda') return a.opciones?.some((o) => o.valor === s) ? '' : 'Elige una moneda de la lista';
  return s === '0' || s === '1' ? '' : 'Sí o no';
}

/**
 * Lo puesto en un módulo o un ajuste, dicho para la pantalla: «Sí», «No», el valor, o «Heredado» si no hay nada. Con
 * el tipo del ajuste, un sí/no guardado como '1' o '0' también se dice «Sí» o «No».
 */
export function textoPuesto(p: { valor: boolean | string; obligatorio: boolean } | null, tipo?: string): string {
  if (p === null) return 'Heredado';
  const siNo = typeof p.valor === 'boolean' ? p.valor : tipo === 'si_no' ? p.valor === '1' : null;
  const v = siNo === null ? String(p.valor) : siNo ? 'Sí' : 'No';
  return p.obligatorio ? `${v}, obligatorio abajo` : v;
}

/** De dónde sale cada versión de la configuración. */
export const ORIGEN_VERSION: Record<string, string> = {
  cambio: 'Cambio',
  restauracion: 'Restauración',
  plantilla: 'Plantilla',
  plazos: 'Plazos de atención',
  programado: 'Programado',
  inicial: 'Lo que había antes',
};

/** Cómo está un cambio de la configuración guardado para después, con su color de pastilla. */
export const ESTADO_CAMBIO: Record<string, { texto: string; tono: string }> = {
  pendiente: { texto: 'Pendiente de aprobar', tono: 'aviso' },
  aprobado: { texto: 'Programado', tono: 'violeta' },
  aplicado: { texto: 'Aplicado', tono: 'bien' },
  rechazado: { texto: 'Rechazado', tono: 'alerta' },
  anulado: { texto: 'Anulado', tono: 'gris' },
  fallido: { texto: 'No se pudo aplicar', tono: 'alerta' },
};

/** Lo que se le dice a quien guarda un cambio de la configuración, según lo que haya pasado con él. */
export function mensajeCambio(
  r: { version: number | null; pendiente: { estado: 'pendiente' | 'aprobado' } | null },
  efectivo: string | null,
): string {
  if (r.pendiente?.estado === 'pendiente')
    return 'Es un cambio de riesgo: queda pendiente de que lo apruebe otra persona';
  if (r.pendiente?.estado === 'aprobado') return `Programado: se aplicará el ${efectivo ?? 'día indicado'}`;
  return r.version ? `Guardado (versión ${r.version})` : 'Guardado';
}

/** Lo que hizo cada acción de la auditoría, dicho como una frase, para cuando el apunte no trae detalle. */
export const ACCIONES_AUDITORIA: Record<string, string> = {
  'sesion.entrada': 'Entró en el programa',
  'sesion.salida': 'Salió del programa',
  'sesion.fallo': 'Intento fallido de entrar',
  'sesion.bloqueo': 'Cuenta bloqueada por intentos fallidos',
  'sesion.inactividad': 'Se cerró su sesión por no usarla',
  'sesion.segundo_factor': 'Pasó el segundo factor',
  'sesion.verificada': 'Confirmó su identidad',
  'sesion.codigo_fallido': 'Código o contraseña que no vale al confirmar quién es',
  'sesion.codigo_recuperacion': 'Usó un código de recuperación',
  'segundo_factor.alta': 'Activó su segundo factor',
  'segundo_factor.cambio': 'Cambió el móvil de su segundo factor',
  'segundo_factor.codigos': 'Creó códigos de recuperación nuevos',
  'segundo_factor.baja': 'Quitó su segundo factor',
  'segundo_factor.restablecido': 'Restableció el segundo factor de otra persona',
  'acceso.denegado': 'Intentó algo sin permiso',
  'demo.carga': 'Cargó los datos de ejemplo',
  'entorno_prueba.copia': 'Creó un entorno de prueba',
  'organizacion.alta': 'Dio de alta una organización',
  'organizacion.cambio': 'Cambió los datos de una organización',
  'organizacion.estado': 'Cambió el estado de una organización',
  'organizacion.configuracion': 'Cambió módulos o ajustes',
  'configuracion.solicitud': 'Pidió un cambio de riesgo en la configuración',
  'configuracion.programada': 'Programó un cambio de la configuración',
  'configuracion.aprobacion': 'Aprobó un cambio de la configuración',
  'configuracion.rechazo': 'Rechazó un cambio de la configuración',
  'configuracion.anulacion': 'Anuló su cambio de la configuración',
  'configuracion.fallo': 'Un cambio de la configuración no se pudo aplicar',
  'configuracion.plantilla': 'Guardó o archivó una plantilla de configuración',
  'organizacion.administradores': 'Cambió los administradores',
  'soporte.solicitud': 'Pidió acceso de soporte',
  'soporte.consulta': 'Consultó con un acceso de soporte',
  'ordenes.aprobar_gasto': 'Aprobó el gasto de un proveedor',
  'ordenes.rechazar_gasto': 'Rechazó el gasto de un proveedor',
  'maestros.alta': 'Añadió un código a una tabla maestra',
  'maestros.cambio': 'Cambió un código de una tabla maestra',
  'maestros.sinonimos': 'Cambió las otras formas de llamar a un código',
  'costes.comunes': 'Repartió los gastos de todas las máquinas',
  'marcas.alta': 'Apuntó una marca',
  'marcas.cambio': 'Cambió una marca',
  'marcas.juntar': 'Juntó dos marcas',
  'maestros.borrado': 'Borró un código de una tabla maestra',
  'servicios.elegir_oferta': 'Eligió una oferta',
  'servicios.reclamar': 'Reclamó a un proveedor',
  'indicadores.objetivo': 'Cambió un objetivo',
  'indicadores.propio': 'Cambió un indicador propio',
  'informes.plantilla': 'Cambió una plantilla de informe',
  'informes.revisar': 'Mandó un informe a revisar',
  'informes.devolver': 'Devolvió un informe',
  'informes.aprobar': 'Aprobó un informe',
  'indicadores.alerta': 'Dijo que miraba un indicador lejos de su objetivo',
  'indicadores.dato': 'Revisó un dato que no cuadraba',
  'indicadores.cierre': 'Volvió a calcular un mes cerrado',
  'instrumentos.crear': 'Dio de alta un aparato de medida',
  'instrumentos.cambiar': 'Cambió un aparato de medida',
  'instrumentos.estudio': 'Cerró o anuló un estudio de medición',
  'instrumentos.actuacion': 'Apuntó o anuló una calibración',
  'alcance.poner': 'Dijo si un proveedor puede atender unas máquinas',
  'alcance.quitar': 'Quitó lo dicho de un proveedor y sus máquinas',
  'papeles.pedir': 'Cambió los papeles que se piden a los proveedores',
  'papeles.revisar': 'Dijo si vale un papel de un proveedor',
  'papeles.permiso': 'Quitó o devolvió a alguien de fuera el permiso para venir',
  'papeles.borrar_persona': 'Borró a alguien de un proveedor con sus papeles',
  'valoraciones.modelo': 'Cambió con qué se valora a los proveedores',
  'ofertas_material.pedir': 'Pidió precio a varios proveedores',
  'ofertas_material.elegir': 'Eligió a quién comprar entre varias ofertas',
  'externalizacion.decidir': 'Aprobó o descartó la revisión de un proveedor',
  'valoraciones.decidir': 'Aprobó o descartó la valoración de un proveedor',
  'proyectos.requisitos': 'Cambió lo que se pide en las fases de los proyectos',
  'proyectos.paso': 'Pasó de fase o terminó un proyecto de mejora',
  'autoevaluacion.estado': 'Juntó las notas, terminó, reabrió o quitó una autoevaluación',
  'autoevaluacion.modelo': 'Guardó un modelo de autoevaluación',
  'sistema_calidad.alcance': 'Cambió qué abarca el sistema de calidad',
  'sistema_calidad.proceso': 'Cambió un proceso',
  'sistema_calidad.requisito': 'Cambió un requisito',
  'sistema_calidad.objetivo': 'Cambió, terminó o retiró un objetivo de calidad',
  'sistema_calidad.revision': 'Cerró, reabrió o quitó una revisión por la dirección',
  'sistema_calidad.riesgo': 'Cerró o reabrió un riesgo o una oportunidad',
  'reconocimiento.borrar': 'Borró una evaluación de fuera o un premio',
  'amfe.escala': 'Cambió con qué se puntúan los fallos posibles',
  'amfe.estado': 'Aprobó, retiró o recuperó un AMFE',
  'amfe.fallo': 'Puntuó, aceptó o quitó un fallo de un AMFE',
  'controles.plan': 'Aprobó, descartó o retiró un plan de control',
  'controles.decidir': 'Decidió qué se hace con lo controlado',
  'estudios.cambiar': 'Cambió un estudio de proceso',
  'estudios.apartar': 'Apartó o recuperó un punto de un estudio de proceso',
  'estudios.limites': 'Fijó los límites de un estudio de proceso',
  'estudios.conclusion': 'Escribió la conclusión de un estudio de proceso',
  'controles.anular': 'Anuló un control de calidad',
  'auditorias.crear': 'Preparó una auditoría de calidad',
  'auditorias.estado': 'Pasó una auditoría de calidad a otro paso',
  'calidad.campo': 'Cambió los datos que se piden en calidad',
  'calidad.area': 'Cambió un área de calidad',
  'maestros.codigos': 'Cambió los códigos que pone el programa',
  'calidad.numeracion': 'Cambió cómo se numera en calidad',
  'calidad.tipo': 'Cambió un tipo de no conformidad',
  'calidad.crear': 'Apuntó una no conformidad',
  'calidad.peticion': 'Contestó a algo pedido por una no conformidad',
  'calidad.reclamacion': 'Apuntó una reclamación de un cliente o a un proveedor',
  'calidad.autorizar': 'Autorizó aceptar algo que no cumple',
  'calidad.ocho_pasos': 'Cambió el equipo o los ocho pasos de una no conformidad',
  'calidad.orden': 'Apuntó o quitó una orden de una no conformidad',
  'calidad.estado': 'Cerró o reabrió una no conformidad',
  'cargos.crear': 'Apuntó un gasto',
  'cargos.factura': 'Apuntó la factura de un gasto estimado',
  'costes.proponer_inversion': 'Propuso contar una orden como inversión',
  'costes.aceptar_inversion': 'Aceptó una orden como inversión',
  'costes.rechazar_inversion': 'No aceptó una orden como inversión',
  'costes.factura': 'Apuntó la factura del proveedor de una orden',
  'cargos.anular': 'Anuló un gasto',
  'coberturas.crear': 'Creó un contrato o una garantía',
  'coberturas.cambiar': 'Cambió un contrato o una garantía',
  'coberturas.estado': 'Cambió el estado de un contrato o una garantía',
  'costes.reparto': 'Repartió el coste de una orden',
  'puntos.importar': 'Trajo medidas de una hoja',
  'planes.contador': 'Cambió el contador de un plan',
  'planes.cubre': 'Cambió qué revisiones van incluidas en otra',
  'planes.aplazar': 'Aplazó un plan preventivo',
  'planes.aprobar': 'Aprobó un cambio de un plan',
  'planes.rechazar': 'No aprobó un cambio de un plan',
  'planes.retirar': 'Retiró un cambio de un plan',
  'planes.plantilla': 'Pasó plantillas de un modelo a los planes de sus máquinas',
  'planes.saltar': 'Saltó una vez de un plan preventivo',
  'repuesto.cambio': 'Cambió un repuesto desde una hoja',
  'proveedor.juntar': 'Juntó dos proveedores repetidos',
  'repuesto.familia': 'Cambió las características que se piden a una familia de repuestos',
  'repuesto.caracteristicas': 'Cambió las características de un repuesto',
  'repuesto.equivalente': 'Propuso, dio por bueno o quitó un repuesto equivalente',
  'orden.equivalente': 'Cambió un repuesto de una orden por otro equivalente',
  'almacen.consigna': 'Dio por pagado lo gastado de un almacén en consigna',
  'almacen.proteger': 'Cambió lo que no se puede gastar de un repuesto sin permiso',
  'almacen.autorizar': 'Pidió, dio o retiró un permiso para gastar material protegido',
  'costes.imprevistos': 'Cambió lo que se guarda para imprevistos',
  'costes.soltar_imprevistos': 'Pidió, soltó o rechazó dinero de los imprevistos',
  'costes.pasar_de_anio': 'Pasó presupuesto al año siguiente',
  'almacen.permiso': 'Apuntó o retiró un permiso para gastar material de otra empresa',
  'almacen.dueno': 'Cambió material de dueño',
  'repuesto.codigos': 'Cambió los otros códigos de un repuesto',
  'repuesto.importancia': 'Dijo cuánto importa un repuesto en una máquina',
  'repuesto.juntar': 'Juntó dos repuestos repetidos',
  'usuario.alta': 'Dio de alta a una persona',
  'usuario.baja': 'Dio de baja a una persona',
  'usuario.estado': 'Cambió el estado de una cuenta',
  'usuario.relacion_baja': 'Terminó la relación de una persona con la organización',
  'invitacion.alta': 'Invitó a una persona',
  'invitacion.aceptada': 'Aceptó una invitación',
  'invitacion.revocada': 'Anuló una invitación',
  'emergencia.designada': 'Designó a una persona para emergencias',
  'emergencia.retirada': 'Quitó a una persona de las designadas para emergencias',
  'emergencia.activada': 'Activó un acceso de emergencia',
  'emergencia.uso': 'Cambió algo con un acceso de emergencia',
  'emergencia.terminada': 'Terminó un acceso de emergencia',
  'emergencia.revisada': 'Revisó un acceso de emergencia',
  'tarea.ejecutada': 'Ejecutó una tarea automática',
  'adjunto.retenido': 'Se retuvo un archivo',
  'adjunto.liberado': 'Liberó un archivo retenido',
  'adjunto.firmado': 'Revisó y firmó un archivo de calidad',
  'adjunto.borrado': 'Borró un archivo',
  'adjunto.alterado': 'Un archivo no coincide con el que se subió',
  'activo.criticidad': 'Evaluó la criticidad de una máquina',
  'lote.cambio': 'Cambió la caducidad de un lote o lo retiró',
  'material.entrega': 'Entregó una herramienta, un EPI o un aparato',
  'material.respuesta': 'Dijo si había recibido bien lo entregado',
  'material.suceso': 'Apuntó qué pasó con algo entregado',
  'costes.resolver_exceso': 'Apuntó cómo se arregló un encargo sin presupuesto',
  'costes.enviar_trabajo': 'Mandó a aprobar el presupuesto de un trabajo',
  'costes.aprobar_trabajo': 'Aprobó el presupuesto de un trabajo',
  'costes.rechazar_trabajo': 'Rechazó el presupuesto de un trabajo',
  'costes.retirar_trabajo': 'Retiró el presupuesto de un trabajo',
  'costes.cancelar_trabajo': 'Canceló el presupuesto de un trabajo',
  'costes.aprobar_unidad': 'Aprobó el precio de una unidad de obra',
  'costes.tarifa_parada': 'Dijo lo que se pierde en una hora de parada',
  'costes.aprobar_tarifa_parada': 'Aprobó lo que se pierde en una hora de parada',
  'costes.descartar_tarifa_parada': 'Descartó una tarifa de parada sin aprobar',
  'costes.quitar_prevision': 'Quitó una previsión de gasto guardada',
  'ubicacion.mover': 'Movió una ubicación con lo que tiene dentro',
  'ubicacion.juntar': 'Juntó dos ubicaciones',
  'costes.renovar': 'Decidió si seguir con una máquina o cambiarla',
  'costes.parada_recuperada': 'Apuntó horas recuperadas de una parada',
  'diagnostico.anular': 'Anuló el informe de un especialista',
  'costes.importar_unidades': 'Trajo unidades de obra de una hoja',
  'costes.clase_hora': 'Cambió las horas con recargo',
  'usuario.tarifa': 'Cambió lo que cuesta la hora de una persona',
  'costes.cerrar_mes': 'Cerró un mes de gasto',
  'costes.reabrir_mes': 'Volvió a abrir un mes de gasto',
  'costes.presupuesto_meses': 'Cambió cómo se reparte el presupuesto por meses',
  'costes.aprobar_presupuesto': 'Aprobó el presupuesto',
  'almacen.inventario': 'Cambió un inventario del almacén',
  'almacen.guardado': 'Cambió cómo se guarda un repuesto o cuánto cabe',
  'almacen.cuadrar': 'Arregló la cuenta de un repuesto que no cuadraba',
  'almacen.ciclo': 'Cambió cada cuánto se cuenta el almacén',
  'almacen.clasificar': 'Guardó una clasificación ABC',
  'almacen.cambiar_clase': 'Cambió la clase ABC de un repuesto',
  'almacen.decidir_sobrante': 'Decidió qué hacer con un repuesto que sobra',
  'ordenes.importar': 'Trajo avisos de una hoja',
  'ordenes.etiquetas': 'Cambió las etiquetas de una orden',
  'busqueda.quitar': 'Quitó una búsqueda compartida',
  'material.recuento': 'Hizo un recuento de lo entregado',
  'material.comprobar': 'Pidió comprobar lo entregado',
  'dotacion.cambio': 'Cambió lo que hace falta en un trabajo',
  'maletin.cambio': 'Cambió un maletín',
  'maletin.mete': 'Metió algo en un maletín',
  'maletin.saca': 'Sacó algo de un maletín',
  'maletin.cuenta': 'Contó lo que hay en un maletín',
  'norma.alta': 'Apuntó una ley o norma',
  'norma.cambio': 'Cambió los datos de una ley o norma',
  'norma.alcance': 'Cambió a qué afecta una ley o norma',
  'norma.version': 'Preparó o descartó una versión de una ley o norma',
  'norma.aprobada': 'Aprobó una versión de una ley o norma',
  'norma.comprobada': 'Miró si una ley o norma sigue igual',
  'norma.retirada': 'Dejó de aplicar una ley o norma',
  'habilitacion.alta': 'Apuntó un título, carné o autorización',
  'habilitacion.cambio': 'Corrigió un título, carné o autorización',
  'habilitacion.valida': 'Comprobó un título, carné o autorización',
  'habilitacion.suspendida': 'Suspendió un título, carné o autorización',
  'habilitacion.retirada': 'Retiró un título, carné o autorización',
  'habilitacion.borrado': 'Borró un título, carné o autorización sin comprobar',
  'competencia.cambio': 'Cambió algo que hay que saber hacer',
  'competencia.evaluacion': 'Puso el nivel de una persona',
  'competencia.retirada': 'Retiró el nivel de una persona',
  'competencia.requisito': 'Cambió lo que hay que saber para un trabajo',
  'perfil.cambio': 'Cambió un perfil de trabajo',
  'plan.publicar_borrador': 'Llevó un borrador al plan',
  'plan.acordar_semana': 'Acordó el plan de una semana',
  'parada.cambio': 'Cambió una parada programada',
  'formacion.cambio': 'Cambió una formación',
  'turno.cambio': 'Cambió un turno',
  'turno.persona': 'Cambió el turno de una persona',
  'turno.importado': 'Trajo los turnos de una hoja',
  'turno.dia': 'Cambió las horas de una persona un día',
  'guardia.alta': 'Puso una guardia',
  'guardia.llamada': 'Apuntó o quitó una llamada de guardia',
  'turno.reglas': 'Cambió los descansos y horas del convenio',
  'guardia.baja': 'Quitó una guardia',
  'actividad.alta': 'Apuntó una reunión u otra tarea',
  'actividad.baja': 'Quitó una reunión u otra tarea',
  'ausencia.alta': 'Apuntó una ausencia',
  'ausencia.baja': 'Quitó una ausencia',
  'calendario.cambio': 'Cambió el horario del taller',
  'plazos.cambio': 'Cambió las prioridades o los plazos de las averías',
  'activo.plantilla': 'Cambió los datos que se piden a una clase de máquina',
  'activo.tecnica': 'Cambió los datos técnicos de una máquina',
  'activo.enlace': 'Cambió qué une a una máquina con otras',
  'activo.programa': 'Cambió los programas de una máquina',
  'activo.condiciones': 'Apuntó en qué condiciones trabaja una máquina',
  'activo.ficha': 'Completó o revisó la ficha de una máquina',
  'activo.salida': 'Apuntó que una máquina sale o vuelve',
  'activo.numero': 'Cambió los números de una máquina en otros sitios',
  'activo.piezas': 'Cambió las piezas de una máquina',
  'inventario.inicio': 'Empezó un inventario',
  'inventario.resolucion': 'Decidió qué hacer con una máquina que no cuadraba',
  'inventario.cierre': 'Cerró un inventario',
  'inventario.reapertura': 'Volvió a abrir un inventario',
  'criticidad.metodo': 'Cambió los criterios de criticidad',
  'organizacion.panel': 'Cambió un panel de la organización',
  'organizacion.pantalla': 'Cambió una pantalla del taller',
  'planes.aceptar': 'Aceptar propuestas del preventivo',
  'urgencias.apuntar': 'Apuntar una urgencia ya atendida',
  'urgencias.revisar': 'Revisar una urgencia',
  'puesto.alta': 'Añadir un puesto de máquina',
  'puesto.cambio': 'Cambiar un puesto de máquina',
  'puesto.maquina': 'Cambiar la máquina de un puesto',
  'puesto.plan': 'Revisar un plan al cambiar la máquina',
  'documento.ficha': 'Cambió la ficha de un documento',
  'documento.descartado': 'Descartó una revisión sin publicar',
  'documento.aprobado': 'Aprobó un documento',
  'documento.enlace': 'Miró si funciona el enlace de un documento',
  'documento.ajustes': 'Cambió los códigos o los datos de los documentos',
  'documento.exigencia': 'Cambió qué documentos no pueden faltar',
  'documento.retirado': 'Retiró un documento',
  'activo.horas': 'Corrigió las horas de una máquina',
  'activo.contadores': 'Cambió los contadores de una máquina',
  'activo.contador': 'Cambió el cuentahoras de una máquina',
  'activo.cambio': 'Cambió una máquina',
  'activo.baja': 'Dio de baja una máquina',
  'activo.reactivacion': 'Volvió a poner en uso una máquina',
  'copia.restaurada': 'Se restauró una copia de seguridad',
  'delegacion.alta': 'Delegó sus permisos',
  'delegacion.revocada': 'Quitó una delegación',
  'cuenta_tecnica.alta': 'Creó una cuenta técnica',
  'cuenta_tecnica.rotada': 'Cambió la clave de una cuenta técnica',
  'usuario.permisos': 'Cambió los permisos de una persona',
  'usuario.activos': 'Cambió las máquinas de una persona',
  'usuario.sesiones_cerradas': 'Cerró las sesiones de una persona',
  'derecho.cambio': 'Cambió el derecho de uso',
  'derecho.cuota': 'Cambió una cuota del derecho de uso',
  'derecho.consumo': 'Corrigió el consumo',
  'derecho.aviso_cuota': 'Aviso de cuota',
};
export const textoApunte = (a: { accion: string; detalle: string }) =>
  a.detalle || ACCIONES_AUDITORIA[a.accion] || a.accion;

/** El nombre del módulo de un apunte, con mayúscula y acentos. */
const MODULOS_AUDITORIA: Record<string, string> = {
  sesion: 'Sesión',
  ordenes: 'Órdenes',
  organizacion: 'Organizaciones',
  organizaciones: 'Organizaciones',
  usuario: 'Personas',
  usuarios: 'Personas',
  soporte: 'Soporte',
  adjunto: 'Archivos',
  activo: 'Máquinas',
  criticidad: 'Criticidad',
  inventario: 'Inventarios',
  emergencia: 'Emergencias',
  entorno_prueba: 'Entornos de prueba',
  acceso: 'Permisos',
  invitacion: 'Invitaciones',
  delegacion: 'Delegaciones',
  cuenta_tecnica: 'Cuentas técnicas',
  planes: 'Preventivo',
  preventivo: 'Preventivo',
  demo: 'Datos de ejemplo',
  maestros: 'Tablas maestras',
};
export const moduloApunte = (a: { accion: string; modulo: string }) => {
  const m = a.modulo || a.accion.split('.')[0]!;
  return MODULOS_AUDITORIA[m] ?? `${m[0]?.toUpperCase() ?? ''}${m.slice(1)}`;
};

/** El texto del botón que lleva una organización a cada estado. */
export const VERBO_ESTADO: Record<EstadoOrganizacion, string> = {
  alta: 'Volver a alta',
  prueba: 'Pasar a prueba',
  activa: 'Activar',
  suspendida: 'Suspender',
  baja: 'Dar de baja',
  archivada: 'Archivar',
  eliminada: 'Eliminar',
};

/** Cómo está el derecho de uso que vale hoy, con el color de su pastilla. */
export const ESTADO_DERECHO: Record<string, { texto: string; tono: string }> = {
  sin_derecho: { texto: 'Sin derecho puesto', tono: 'gris' },
  vigente: { texto: 'Vigente', tono: 'bien' },
  gracia: { texto: 'En días de gracia', tono: 'aviso' },
  caducado: { texto: 'Caducado: solo lectura', tono: 'alerta' },
  por_empezar: { texto: 'Aún no ha empezado: solo lectura', tono: 'violeta' },
  suspendido: { texto: 'Suspendido: solo lectura', tono: 'alerta' },
};

/** Lo que se dice arriba de todo cuando el derecho de uso pide atención (null: nada que decir). */
export function avisoDerecho(
  d: { estado: string; hasta: string | null; fin_gracia: string | null },
  fecha: (f: string) => string,
): string | null {
  if (d.estado === 'gracia')
    return `El derecho de uso terminó el ${fecha(d.hasta ?? '')}. Se puede seguir trabajando hasta el ${fecha(
      d.fin_gracia ?? '',
    )}; después quedará en solo lectura. No se borra nada.`;
  if (d.estado === 'caducado')
    return 'El derecho de uso ha caducado: se puede consultar y exportar, pero no cambiar. No se ha borrado nada.';
  if (d.estado === 'suspendido')
    return 'El derecho de uso está suspendido: se puede consultar y exportar, pero no cambiar.';
  if (d.estado === 'por_empezar') return 'El derecho de uso aún no ha empezado: de momento solo se puede consultar.';
  return null;
}

/** Color de la pastilla del consumo frente a su cuota. */
export const NIVEL_CONSUMO: Record<string, { texto: string; tono: string }> = {
  normal: { texto: 'Bien', tono: 'bien' },
  aviso: { texto: 'Cerca del límite', tono: 'aviso' },
  lleno: { texto: 'En el límite', tono: 'alerta' },
};

/** Los módulos de un derecho, dichos para la persona. */
export function textoModulos(modulos: readonly string[] | null, nombres: Readonly<Record<string, string>>): string {
  if (modulos === null) return 'Todos';
  if (!modulos.length) return 'Solo lo básico';
  return modulos.map((m) => nombres[m] ?? m).join(', ');
}
