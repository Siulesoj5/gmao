import type { ContextoPersona, PersonaSesion } from '../../../shared/user.ts';
import { esPermiso, type Permiso, type PermisoPropio, permisosEfectivos } from '../../usuarios/domain/roles.ts';
import { cadena, dentroDe, ruta } from '../domain/arbol.ts';
import { acceso, type EstadoOrganizacion } from '../domain/estados.ts';
import { esModulo, type Modulo, resolverModulos } from '../domain/herencia.ts';

export interface FilaOrganizacion {
  id: number;
  codigo: string;
  nombre: string;
  padre_id: number | null;
  estado: EstadoOrganizacion;
  entorno: 'produccion' | 'prueba';
  origen_id: number | null;
}

/** Los permisos guardados como lista separada por comas, quitando los que ya no existan. */
export const leerPermisos = (s: string): Permiso[] =>
  s
    .split(',')
    .map((p) => p.trim())
    .filter(esPermiso);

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
  const [orgs, alcances, soporte, propios, activos, modulos] = await db.batch([
    db.prepare('SELECT id, codigo, nombre, padre_id, estado, entorno, origen_id FROM organizaciones ORDER BY nombre'),
    db.prepare('SELECT organizacion_id, permisos FROM administradores WHERE usuario_id = ?').bind(p.id),
    db
      .prepare(
        "SELECT DISTINCT organizacion_id FROM accesos_soporte WHERE usuario_id = ? AND estado = 'autorizado' AND hasta > ?",
      )
      .bind(p.id, ahora),
    db.prepare('SELECT permiso, concedido FROM usuario_permisos WHERE usuario_id = ?').bind(p.id),
    db.prepare('SELECT activo_id FROM usuario_activos WHERE usuario_id = ?').bind(p.id),
    db.prepare('SELECT organizacion_id, modulo, activo FROM organizacion_modulos'),
  ]);
  const filas = (orgs?.results ?? []) as FilaOrganizacion[];
  const filasAlcance = (alcances?.results ?? []) as { organizacion_id: number; permisos: string }[];
  const conSoporte = new Set(((soporte?.results ?? []) as { organizacion_id: number }[]).map((s) => s.organizacion_id));
  const misPropios: PermisoPropio[] = ((propios?.results ?? []) as { permiso: string; concedido: number }[])
    .filter((x) => esPermiso(x.permiso))
    .map((x) => ({ permiso: x.permiso as Permiso, concedido: Boolean(x.concedido) }));

  const permisosEn = (o: FilaOrganizacion) => {
    const enSuRama = dentroDe(filas, o.id, p.organizacion_id);
    const deAlcance = filasAlcance.filter((a) => dentroDe(filas, o.id, a.organizacion_id));
    const base = {
      rol: p.rol,
      enSuRama,
      alcances: deAlcance.map((a) => leerPermisos(a.permisos)),
      propios: misPropios,
    };
    const sinSoporte = permisosEfectivos({ ...base, soporte: false });
    return {
      permisos: permisosEfectivos({ ...base, soporte: conSoporte.has(o.id) }),
      // Entra solo por el acceso de soporte: sin él no tendría ningún permiso aquí.
      soloSoporte: conSoporte.has(o.id) && !sinSoporte.length,
    };
  };

  const todas = filas.map((o) => ({ o, ...permisosEn(o) }));
  const administra = todas
    .filter((x) => x.o.estado !== 'eliminada' && x.permisos.includes('organizaciones.gestionar'))
    .map((x) => x.o.id);
  const accesibles = todas.filter(({ o, permisos }) => {
    const quien = acceso(o.estado);
    if (quien === 'nadie' || !permisos.length) return false;
    return quien === 'todos' || permisos.includes('organizaciones.gestionar');
  });
  const activa =
    accesibles.find((x) => x.o.id === pedida) ??
    accesibles.find((x) => x.o.id === p.organizacion_id) ??
    accesibles[0] ??
    null;

  const filasModulos = ((modulos?.results ?? []) as { organizacion_id: number; modulo: string; activo: number }[])
    .filter((m) => esModulo(m.modulo))
    .map((m) => ({ organizacion_id: m.organizacion_id, clave: m.modulo as Modulo, valor: Boolean(m.activo) }));
  const cadenaIds = activa ? cadena(filas, activa.o.id).map((o) => o.id) : [];
  const resueltos = resolverModulos(cadenaIds, filasModulos);
  const limitados = ((activos?.results ?? []) as { activo_id: number }[]).map((a) => a.activo_id);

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
    activos: limitados.length ? limitados : null,
    soporte: activa?.soloSoporte ?? false,
    administra,
    organizaciones: accesibles.map(({ o }) => ({
      id: o.id,
      nombre: o.nombre,
      ruta: ruta(filas, o.id),
      estado: o.estado,
      entorno: o.entorno,
    })),
  };
}
