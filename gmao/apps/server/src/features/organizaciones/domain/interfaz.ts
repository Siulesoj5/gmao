import { fail } from '../../../shared/errors.ts';
import { ROLES, type Rol } from '../../usuarios/domain/roles.ts';

/**
 * Personalización de la interfaz por niveles (ADR 0202): la organización central para todas, cada organización y cada
 * unidad que cuelga de ella, para todos o para un perfil. Cada nivel puede ocultar pantallas del menú y elegir la que
 * se abre al entrar; la persona, además, sus preferencias (idioma, tema, densidad). Es solo presentación: ocultar una
 * pantalla no quita ningún permiso, y el servidor sigue decidiendo cada operación.
 */

/** Las pantallas del menú (las mismas que el menú de la web; una prueba lo comprueba). */
export const RUTAS_MENU = [
  '/',
  '/panel',
  '/ordenes',
  '/plan',
  '/paradas',
  '/correctivo',
  '/preventivo',
  '/contratos',
  '/preventivo/prevision',
  '/averias',
  '/rondas',
  '/diagnosticos',
  '/procedimientos',
  '/documentos',
  '/normas',
  '/mejora',
  '/instrumentos',
  '/calidad',
  '/amfe',
  '/autoevaluacion',
  '/sistema-calidad',
  '/no-conformidades',
  '/auditorias',
  '/proyectos',
  '/controles',
  '/sugerencias',
  '/activos',
  '/modelos',
  '/activos/puestos',
  '/inventarios',
  '/almacen',
  '/almacen/solicitudes',
  '/almacen/revisiones',
  '/almacen/reparaciones',
  '/almacen/recuentos',
  '/almacen/cuentas',
  '/almacen/analisis',
  '/almacen/importancia',
  '/almacen/ajeno',
  '/almacen/protegido',
  '/almacen/cuadro',
  '/proveedores',
  '/produccion',
  '/indicadores',
  '/costes',
  '/costes/trabajos',
  '/costes/unidades',
  '/costes/paradas',
  '/costes/maquinas',
  '/costes/sale-mal',
  '/costes/comunes',
  '/costes/prevision',
  '/informe',
  '/taxonomia',
  '/maestros',
  '/administracion',
  '/ausencias',
  '/actividades',
  '/turnos',
  '/competencias',
  '/entregas',
  '/maletines',
  '/usuarios',
  '/importar',
  '/configuracion',
  '/restricciones',
  '/masivas',
  '/consola',
  '/invitaciones',
  '/roles',
  '/cuentas-tecnicas',
  '/integraciones',
] as const;
export type RutaMenu = (typeof RUTAS_MENU)[number];

/** «Mi resumen» siempre está: es donde se cae si todo lo demás se oculta. */
export const SIEMPRE_VISIBLE: RutaMenu = '/';

/** Los perfiles a los que se puede personalizar: los roles de las organizaciones (no el soporte ni la plataforma). */
export const PERFILES = ROLES.filter((r) => r !== 'soporte' && r !== 'plataforma');
export type Perfil = (typeof PERFILES)[number];

const esRuta = (v: unknown): v is RutaMenu => typeof v === 'string' && (RUTAS_MENU as readonly string[]).includes(v);

export interface Personalizacion {
  ocultas: RutaMenu[];
  inicio: RutaMenu | null;
}

/** Comprueba lo que se quiere guardar en un nivel. */
export function leerPersonalizacion(v: { ocultas?: unknown; inicio?: unknown }): Personalizacion {
  const ocultas = v.ocultas ?? [];
  if (!Array.isArray(ocultas)) fail(400, 'Pantallas ocultas no válidas');
  const malas = ocultas.filter((r) => !esRuta(r));
  if (malas.length) fail(400, `No hay ninguna pantalla ${malas.map(String).join(', ')}`);
  if (ocultas.includes(SIEMPRE_VISIBLE)) fail(400, '«Mi resumen» no se puede ocultar');
  const inicio = v.inicio === undefined || v.inicio === null || v.inicio === '' ? null : v.inicio;
  if (inicio !== null && !esRuta(inicio)) fail(400, 'La pantalla de inicio no existe');
  if (inicio !== null && ocultas.includes(inicio)) fail(400, 'La pantalla de inicio no puede estar oculta');
  return { ocultas: RUTAS_MENU.filter((r) => ocultas.includes(r)), inicio };
}

export interface NivelPersonalizacion extends Personalizacion {
  organizacion_id: number;
  /** '' para todos los perfiles. */
  perfil: string;
}

/**
 * Lo que vale para una persona con el perfil `rol` en la primera organización de `cadenaIds` (de abajo arriba, como
 * `cadena`: [unidad, planta, central]).
 * En cada nivel se aplica primero lo de todos y después lo de su perfil. Las ocultas se suman: lo que oculta un nivel
 * de arriba sigue oculto abajo. La pantalla de inicio la elige el nivel más cercano que diga una; si queda oculta por
 * debajo, no vale.
 */
export function resolverInterfaz(
  cadenaIds: readonly number[],
  niveles: readonly NivelPersonalizacion[],
  rol: Rol | '',
): Personalizacion {
  const ocultas = new Set<RutaMenu>();
  let inicio: RutaMenu | null = null;
  for (const id of [...cadenaIds].reverse())
    for (const perfil of rol ? ['', rol] : ['']) {
      const n = niveles.find((x) => x.organizacion_id === id && x.perfil === perfil);
      if (!n) continue;
      for (const r of n.ocultas) if (esRuta(r) && r !== SIEMPRE_VISIBLE) ocultas.add(r);
      if (n.inicio !== null && esRuta(n.inicio)) inicio = n.inicio;
    }
  return {
    ocultas: RUTAS_MENU.filter((r) => ocultas.has(r)),
    inicio: inicio !== null && !ocultas.has(inicio) ? inicio : null,
  };
}
