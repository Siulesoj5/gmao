import type { ContextoPersona, PersonaSesion } from '../../../shared/user.ts';
import {
  esPermiso,
  evaluarPermisos,
  ORGANIZACION_CENTRAL,
  type Permiso,
  type PermisoPropio,
} from '../../usuarios/domain/roles.ts';
import { cadena, dentroDe, ruta } from '../domain/arbol.ts';
import { acceso, type EstadoOrganizacion } from '../domain/estados.ts';
import {
  esClaveAjuste,
  esModulo,
  type ClaveAjuste,
  type Modulo,
  resolverModulos,
  type ValorPuesto,
} from '../domain/herencia.ts';

export interface FilaOrganizacion {
  id: number;
  codigo: string;
  nombre: string;
  padre_id: number | null;
  estado: EstadoOrganizacion;
  entorno: 'produccion' | 'prueba';
  origen_id: number | null;
}

/** Filas de `organizacion_modulos` tal como salen de la base de datos, quitando módulos que ya no existan. */
export const leerModulos = (filas: unknown[]): ValorPuesto<Modulo, boolean>[] =>
  (filas as { organizacion_id: number; modulo: string; activo: number; obligatorio: number }[])
    .filter((m) => esModulo(m.modulo))
    .map((m) => ({
      organizacion_id: m.organizacion_id,
      clave: m.modulo as Modulo,
      valor: Boolean(m.activo),
      obligatorio: Boolean(m.obligatorio),
    }));

/** Filas de `organizacion_ajustes`, quitando ajustes que ya no existan. */
export const leerAjustes = (filas: unknown[]): ValorPuesto<ClaveAjuste, string>[] =>
  (filas as { organizacion_id: number; clave: string; valor: string; obligatorio: number }[])
    .filter((a) => esClaveAjuste(a.clave))
    .map((a) => ({
      organizacion_id: a.organizacion_id,
      clave: a.clave as ClaveAjuste,
      valor: a.valor,
      obligatorio: Boolean(a.obligatorio),
    }));

/** Los permisos guardados como lista separada por comas, quitando los que ya no existan. */
export const leerPermisos = (s: string): Permiso[] =>
  s
    .split(',')
    .map((p) => p.trim())
    .filter(esPermiso);

interface Datos {
  filas: FilaOrganizacion[];
  alcances: { organizacion_id: number; permisos: string }[];
  conSoporte: Set<number>;
  propios: PermisoPropio[];
  limitados: number[];
  modulos: ValorPuesto<Modulo, boolean>[];
}

/** Todo lo que hace falta para calcular los permisos de una persona, en un solo viaje a la base de datos. */
async function leer(db: D1Database, p: PersonaSesion, ahora: string): Promise<Datos> {
  const [orgs, alcances, soporte, propios, activos, modulos] = await db.batch([
    db.prepare('SELECT id, codigo, nombre, padre_id, estado, entorno, origen_id FROM organizaciones ORDER BY nombre'),
    db.prepare('SELECT organizacion_id, permisos FROM administradores WHERE usuario_id = ?').bind(p.id),
    db
      .prepare(
        "SELECT DISTINCT organizacion_id FROM accesos_soporte WHERE usuario_id = ? AND estado = 'autorizado' AND hasta > ?",
      )
      .bind(p.id, ahora),
    db.prepare('SELECT permiso, concedido, hasta FROM usuario_permisos WHERE usuario_id = ?').bind(p.id),
    db.prepare('SELECT activo_id FROM usuario_activos WHERE usuario_id = ?').bind(p.id),
    db.prepare('SELECT organizacion_id, modulo, activo, obligatorio FROM organizacion_modulos'),
  ]);
  return {
    filas: (orgs?.results ?? []) as FilaOrganizacion[],
    alcances: (alcances?.results ?? []) as { organizacion_id: number; permisos: string }[],
    conSoporte: new Set(((soporte?.results ?? []) as { organizacion_id: number }[]).map((s) => s.organizacion_id)),
    propios: ((propios?.results ?? []) as { permiso: string; concedido: number; hasta: string | null }[])
      .filter((x) => esPermiso(x.permiso))
      .map((x) => ({ permiso: x.permiso as Permiso, concedido: Boolean(x.concedido), hasta: x.hasta })),
    limitados: ((activos?.results ?? []) as { activo_id: number }[]).map((a) => a.activo_id),
    modulos: leerModulos(modulos?.results ?? []),
  };
}

/** Los permisos de la persona en una organización, con su origen, y si los tiene solo por un acceso de soporte. */
function evaluarEn(d: Datos, p: PersonaSesion, o: FilaOrganizacion, ahora: string) {
  const base = {
    rol: p.rol,
    enSuRama: dentroDe(d.filas, o.id, p.organizacion_id),
    rolCentral: p.organizacion_id === ORGANIZACION_CENTRAL,
    alcances: d.alcances
      .filter((a) => dentroDe(d.filas, o.id, a.organizacion_id))
      .map((a) => ({ organizacion_id: a.organizacion_id, permisos: leerPermisos(a.permisos) })),
    propios: d.propios,
    entornoPrueba: o.entorno === 'prueba',
    ahora,
  };
  const sinSoporte = evaluarPermisos({ ...base, soporte: false });
  const evaluacion = evaluarPermisos({ ...base, soporte: d.conSoporte.has(o.id) });
  return {
    evaluacion,
    permisos: evaluacion.permisos,
    // El acceso de soporte le da algo que no tendría sin él: mientras dure, solo mira y todo queda en la auditoría.
    soloSoporte: evaluacion.permisos.length > sinSoporte.permisos.length,
  };
}

/** ¿Puede entrar a trabajar en la organización con estos permisos? */
function puedeEntrar(o: FilaOrganizacion, permisos: readonly Permiso[]): boolean {
  const quien = acceso(o.estado);
  if (quien === 'nadie' || !permisos.length) return false;
  return quien === 'todos' || permisos.includes('organizaciones.gestionar');
}

/**
 * Calcula en qué organización trabaja la persona en esta petición y qué puede hacer allí. Se llama en cada petición
 * (un solo viaje a la base de datos), así un cambio de permisos, de estado o de módulos se nota al momento.
 *
 * `pedida` es la organización elegida en la pantalla (cookie); si no puede entrar en ella, se queda en la suya o en
 * la primera en la que pueda.
 */
export async function cargarContexto(
  db: D1Database,
  p: PersonaSesion,
  pedida: number | null,
  ahora: string,
): Promise<ContextoPersona> {
  const d = await leer(db, p, ahora);
  const todas = d.filas.map((o) => ({ o, ...evaluarEn(d, p, o, ahora) }));
  const administra = todas
    .filter((x) => x.o.estado !== 'eliminada' && x.permisos.includes('organizaciones.gestionar'))
    .map((x) => x.o.id);
  const audita = todas
    .filter((x) => x.o.estado !== 'eliminada' && x.permisos.includes('auditoria.ver'))
    .map((x) => x.o.id);
  const accesibles = todas.filter(({ o, permisos }) => puedeEntrar(o, permisos));
  const activa =
    accesibles.find((x) => x.o.id === pedida) ??
    accesibles.find((x) => x.o.id === p.organizacion_id) ??
    accesibles[0] ??
    null;

  const cadenaIds = activa ? cadena(d.filas, activa.o.id).map((o) => o.id) : [];
  const resueltos = resolverModulos(cadenaIds, d.modulos);

  return {
    org: activa
      ? {
          id: activa.o.id,
          codigo: activa.o.codigo,
          nombre: activa.o.nombre,
          estado: activa.o.estado,
          entorno: activa.o.entorno,
        }
      : null,
    permisos: activa?.permisos ?? [],
    modulos: Object.fromEntries(Object.entries(resueltos).map(([k, v]) => [k, v.valor])) as Record<Modulo, boolean>,
    activos: d.limitados.length ? d.limitados : null,
    soporte: activa?.soloSoporte ?? false,
    administra,
    audita,
    organizaciones: accesibles.map(({ o }) => ({
      id: o.id,
      nombre: o.nombre,
      ruta: ruta(d.filas, o.id),
      estado: o.estado,
      entorno: o.entorno,
    })),
  };
}

/**
 * Simulación: qué podría hacer la persona si trabajara en la organización `id`, de dónde sale cada permiso y cuáles
 * se descartan. Usa exactamente el mismo cálculo que cada petición, así la simulación y el servidor no discrepan.
 */
export async function simularPermisos(db: D1Database, p: PersonaSesion, id: number, ahora: string) {
  const d = await leer(db, p, ahora);
  const o = d.filas.find((f) => f.id === id);
  if (!o) return null;
  const r = evaluarEn(d, p, o, ahora);
  const entra = puedeEntrar(o, r.permisos);
  return {
    // Si no puede entrar, en la práctica no tiene ningún permiso allí.
    acceso: entra,
    permisos: entra ? r.permisos : [],
    evaluacion: r.evaluacion,
    soporte: entra && r.soloSoporte,
    activos: d.limitados.length ? d.limitados : null,
  };
}
