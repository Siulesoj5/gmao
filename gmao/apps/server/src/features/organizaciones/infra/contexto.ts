import type { AmbitoEntorno } from '../domain/ambitos.ts';
import type { ContextoPersona, PersonaSesion } from '../../../shared/user.ts';
import { derechoEfectivo, type FilaDerecho, moduloPermitido, SIN_DERECHO } from '../../derechos/domain/reglas.ts';
import { sentenciaDerechos } from '../../derechos/infra/repo.ts';
import { delegables, relacionPara } from '../../identidad/domain/reglas.ts';
import {
  esPermiso,
  esRol,
  evaluarPermisos,
  ORGANIZACION_CENTRAL,
  type Permiso,
  type PermisoDelegado,
  type PermisoPropio,
  type Rol,
  type RolPropioAplicable,
} from '../../usuarios/domain/roles.ts';
import { cadena, dentroDe, ruta } from '../domain/arbol.ts';
import { acceso, type EstadoOrganizacion } from '../domain/estados.ts';
import {
  esClaveAjuste,
  esModulo,
  type ClaveAjuste,
  type Modulo,
  resolverAjustes,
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
  ambito_entorno: AmbitoEntorno;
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

interface Relacion {
  organizacion_id: number;
  rol: Rol;
  hasta: string | null;
  /** Su rol propio, si tiene uno activo con su rol como plantilla (ADR 0030). */
  rol_propio_id: number | null;
  rol_propio: string | null;
  /** Lo que el rol propio cambia: «+permiso» o «-permiso», separados por comas. */
  ajustes: string | null;
}

/** El rol propio de la relación, listo para evaluar los permisos. */
function rolPropioDe(r: Relacion | null): RolPropioAplicable | null {
  if (!r?.rol_propio_id) return null;
  const cambios = (r.ajustes ?? '').split(',').filter(Boolean);
  const de = (signo: string) =>
    cambios
      .filter((x) => x.startsWith(signo))
      .map((x) => x.slice(1))
      .filter(esPermiso);
  return { id: r.rol_propio_id, nombre: r.rol_propio ?? '', anadidos: de('+'), quitados: de('-') };
}

interface PropioEn extends PermisoPropio {
  organizacion_id: number;
}

interface DelegadoEn extends PermisoDelegado {
  organizacion_id: number;
}

interface Datos {
  filas: FilaOrganizacion[];
  relaciones: Relacion[];
  alcances: { organizacion_id: number; permisos: string }[];
  /** Las organizaciones con un acceso de soporte vigente y lo que en cada una le han autorizado a cambiar. */
  conSoporte: Map<number, Permiso[]>;
  propios: PropioEn[];
  /** Dónde está designada para una emergencia y, si lo tiene activado, hasta cuándo. */
  emergencias: { organizacion_id: number; hasta: string | null }[];
  /** Máquinas a las que está limitada, con la organización de cada una. */
  limitados: { activo_id: number; organizacion_id: number }[];
  modulos: ValorPuesto<Modulo, boolean>[];
  /** Delegaciones vigentes en las que es beneficiaria, ya comprobadas contra los permisos de quien las otorgó. */
  delegados: DelegadoEn[];
  /** Los ajustes que dicen cómo se entra. */
  ajustes: ValorPuesto<ClaveAjuste, string>[];
  /** Todas las versiones de los derechos de uso (son pocas filas). */
  derechos: FilaDerecho[];
}

interface FilaDelegacion {
  id: number;
  organizacion_id: number;
  otorgante_id: number;
  permisos: string;
  hasta: string;
}

/** Los accesos de soporte vigentes, por organización, con la escritura autorizada de todos ellos juntos. */
function escrituraDeSoporte(filas: readonly { organizacion_id: number; escritura: string | null }[]) {
  const m = new Map<number, Permiso[]>();
  for (const f of filas) {
    const antes = m.get(f.organizacion_id) ?? [];
    const nuevos = f.escritura ? (JSON.parse(f.escritura) as unknown[]).filter(esPermiso) : [];
    m.set(f.organizacion_id, [...new Set([...antes, ...nuevos])]);
  }
  return m;
}

/**
 * Todo lo que hace falta para calcular los permisos de una persona, en un solo viaje a la base de datos (dos si
 * alguien le ha delegado algo: entonces se comprueba que quien lo delegó aún lo tiene).
 */
async function leer(db: D1Database, p: PersonaSesion, ahora: string, conDelegaciones = true): Promise<Datos> {
  const [orgs, relaciones, alcances, soporte, propios, activos, modulos, delegaciones, derechos, ajustes, emergencias] =
    await db.batch([
      db.prepare(
        'SELECT id, codigo, nombre, padre_id, estado, entorno, ambito_entorno, origen_id FROM organizaciones ORDER BY nombre',
      ),
      db
        .prepare(
          `SELECT r.organizacion_id, r.rol, r.hasta, x.id AS rol_propio_id, x.nombre AS rol_propio,
             (SELECT group_concat(CASE a.concedido WHEN 1 THEN '+' ELSE '-' END || a.permiso)
                FROM rol_propio_permisos a WHERE a.rol_id = x.id) AS ajustes
           FROM relaciones r
           LEFT JOIN roles_propios x ON x.id = r.rol_propio_id AND x.activo = 1 AND x.plantilla = r.rol
           WHERE r.usuario_id = ? AND r.estado = 'activa'`,
        )
        .bind(p.id),
      db.prepare('SELECT organizacion_id, permisos FROM administradores WHERE usuario_id = ?').bind(p.id),
      db
        .prepare(
          "SELECT organizacion_id, escritura FROM accesos_soporte WHERE usuario_id = ? AND estado = 'autorizado' AND hasta > ?",
        )
        .bind(p.id, ahora),
      db
        .prepare('SELECT organizacion_id, permiso, concedido, hasta FROM usuario_permisos WHERE usuario_id = ?')
        .bind(p.id),
      db
        .prepare(
          'SELECT x.activo_id, a.organizacion_id FROM usuario_activos x JOIN activos a ON a.id = x.activo_id WHERE x.usuario_id = ?',
        )
        .bind(p.id),
      db.prepare('SELECT organizacion_id, modulo, activo, obligatorio FROM organizacion_modulos'),
      conDelegaciones
        ? db
            .prepare(
              `SELECT d.id, d.organizacion_id, d.otorgante_id, d.permisos, d.hasta FROM delegaciones d
             JOIN usuarios o ON o.id = d.otorgante_id
             WHERE d.beneficiario_id = ? AND d.revocada IS NULL AND d.desde <= ? AND d.hasta > ?
               AND o.activo = 1 AND (o.vigente_hasta IS NULL OR o.vigente_hasta > ?)`,
            )
            .bind(p.id, ahora, ahora, ahora)
        : db.prepare('SELECT 1 WHERE 0'),
      sentenciaDerechos(db),
      db.prepare(
        `SELECT organizacion_id, clave, valor, obligatorio FROM organizacion_ajustes
       WHERE clave IN ('segundo_factor_para_todos', 'minutos_inactividad')`,
      ),
      db
        .prepare(
          `SELECT p.organizacion_id, a.hasta FROM personas_emergencia p LEFT JOIN accesos_emergencia a
             ON a.usuario_id = p.usuario_id AND a.organizacion_id = p.organizacion_id
               AND a.revisado IS NULL AND a.terminado IS NULL AND a.hasta > ?
           WHERE p.usuario_id = ?`,
        )
        .bind(ahora, p.id),
    ]);
  const d: Datos = {
    filas: (orgs?.results ?? []) as FilaOrganizacion[],
    relaciones: ((relaciones?.results ?? []) as Relacion[]).filter((r) => esRol(r.rol)),
    alcances: (alcances?.results ?? []) as { organizacion_id: number; permisos: string }[],
    conSoporte: escrituraDeSoporte((soporte?.results ?? []) as { organizacion_id: number; escritura: string | null }[]),
    propios: (
      (propios?.results ?? []) as {
        organizacion_id: number;
        permiso: string;
        concedido: number;
        hasta: string | null;
      }[]
    )
      .filter((x) => esPermiso(x.permiso))
      .map((x) => ({
        organizacion_id: x.organizacion_id,
        permiso: x.permiso as Permiso,
        concedido: Boolean(x.concedido),
        hasta: x.hasta,
      })),
    limitados: (activos?.results ?? []) as { activo_id: number; organizacion_id: number }[],
    modulos: leerModulos(modulos?.results ?? []),
    delegados: [],
    derechos: (derechos?.results ?? []) as FilaDerecho[],
    ajustes: leerAjustes(ajustes?.results ?? []),
    emergencias: (emergencias?.results ?? []) as Datos['emergencias'],
  };
  const filasDelegacion = (delegaciones?.results ?? []) as FilaDelegacion[];
  if (filasDelegacion.length) d.delegados = await comprobarDelegaciones(db, filasDelegacion, ahora);
  return d;
}

/**
 * Revalida cada delegación en cada petición: solo vale lo que quien la otorgó sigue pudiendo delegar ahora en esa
 * organización (si le han quitado el rol, el permiso o la relación, la delegación deja de dar nada).
 */
async function comprobarDelegaciones(db: D1Database, filas: FilaDelegacion[], ahora: string): Promise<DelegadoEn[]> {
  const salida: DelegadoEn[] = [];
  const porOtorgante = new Map<number, FilaDelegacion[]>();
  for (const f of filas) porOtorgante.set(f.otorgante_id, [...(porOtorgante.get(f.otorgante_id) ?? []), f]);
  for (const [otorganteId, suyas] of porOtorgante) {
    const otorgante = await db
      .prepare('SELECT id, rol, organizacion_id FROM usuarios WHERE id = ? AND activo = 1')
      .bind(otorganteId)
      .first<Pick<PersonaSesion, 'id' | 'rol' | 'organizacion_id'>>();
    if (!otorgante) continue;
    const datos = await leer(db, otorgante as PersonaSesion, ahora, false);
    for (const f of suyas) {
      const o = datos.filas.find((x) => x.id === f.organizacion_id);
      if (!o) continue;
      const puede = delegables(evaluarEn(datos, otorgante as PersonaSesion, o, ahora).evaluacion);
      for (const permiso of leerPermisos(f.permisos))
        if (puede.includes(permiso))
          salida.push({ organizacion_id: f.organizacion_id, permiso, otorgante_id: otorganteId, hasta: f.hasta });
    }
  }
  return salida;
}

/** La relación que cuenta en la organización `o`: la suya o la de la organización más cercana por encima. */
function relacionEn(d: Datos, o: FilaOrganizacion, ahora: string): Relacion | null {
  return relacionPara(
    d.relaciones,
    o.id,
    ahora,
    (id, de) => dentroDe(d.filas, id, de),
    (id) => cadena(d.filas, id).length,
  );
}

/** Los permisos de la persona en una organización, con su origen, y si los tiene solo por un acceso de soporte. */
function evaluarEn(d: Datos, p: PersonaSesion, o: FilaOrganizacion, ahora: string) {
  const relacion = relacionEn(d, o, ahora);
  // Lo propio y lo delegado vale en la organización donde se puso y en las que cuelgan de ella.
  const aplica = (x: { organizacion_id: number }) => dentroDe(d.filas, o.id, x.organizacion_id);
  const base = {
    rol: relacion?.rol ?? p.rol,
    rolPropio: rolPropioDe(relacion),
    enSuRama: relacion !== null,
    rolCentral: relacion?.organizacion_id === ORGANIZACION_CENTRAL,
    alcances: d.alcances
      .filter(aplica)
      .map((a) => ({ organizacion_id: a.organizacion_id, permisos: leerPermisos(a.permisos) })),
    // Vale solo en la organización donde se designó, no en las que cuelgan de ella.
    emergencia: d.emergencias.find((x) => x.organizacion_id === o.id)?.hasta ?? null,
    propios: d.propios.filter(aplica),
    delegados: d.delegados.filter(aplica),
    entornoPrueba: o.entorno === 'prueba',
    ahora,
  };
  const sinSoporte = evaluarPermisos({ ...base, soporte: false });
  const evaluacion = evaluarPermisos({
    ...base,
    soporte: d.conSoporte.has(o.id),
    soporteEscritura: d.conSoporte.get(o.id) ?? [],
  });
  return {
    evaluacion,
    permisos: evaluacion.permisos,
    relacion,
    // El acceso de soporte le da algo que no tendría sin él: mientras dure, solo mira (salvo lo que le autoricen a
    // cambiar) y todo queda en la auditoría.
    soloSoporte: evaluacion.permisos.length > sinSoporte.permisos.length,
    soporteEscribe: (d.conSoporte.get(o.id) ?? []).length > 0,
  };
}

/**
 * Las máquinas a las que está limitada en la organización `o`. La limitación la pone quien administra la
 * organización de su relación y vale en toda esa rama: si en `o` no tiene ninguna de las suyas, no ve ninguna.
 * Sin limitaciones en esa rama, null (ve todas las de la organización).
 */
function limitadosEn(d: Datos, o: FilaOrganizacion, relacion: Relacion | null): number[] | null {
  const raiz = relacion?.organizacion_id ?? o.id;
  const suyas = d.limitados.filter((x) => dentroDe(d.filas, x.organizacion_id, raiz));
  if (!suyas.length) return null;
  return suyas.filter((x) => x.organizacion_id === o.id).map((x) => x.activo_id);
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
  const aqui = d.emergencias.find((x) => x.organizacion_id === activa?.o.id);
  const resueltos = resolverModulos(cadenaIds, d.modulos);
  const ajustes = resolverAjustes(cadenaIds, d.ajustes);
  const derecho = activa ? derechoEfectivo(d.derechos, cadenaIds, ahora.slice(0, 10)) : SIN_DERECHO;

  return {
    org: activa
      ? {
          id: activa.o.id,
          codigo: activa.o.codigo,
          nombre: activa.o.nombre,
          estado: activa.o.estado,
          entorno: activa.o.entorno,
          ambito: activa.o.ambito_entorno,
        }
      : null,
    rol_aqui: activa?.relacion?.rol ?? p.rol,
    permisos: activa?.permisos ?? [],
    // Un módulo se usa si está activado en la configuración y entra en el derecho de uso.
    modulos: Object.fromEntries(
      Object.entries(resueltos).map(([k, v]) => [k, v.valor && moduloPermitido(derecho, k as Modulo)]),
    ) as Record<Modulo, boolean>,
    derecho: {
      estado: derecho.estado,
      modalidad: derecho.modalidad,
      ficticia: derecho.ficticia,
      modulos: derecho.modulos,
      hasta: derecho.hasta,
      fin_gracia: derecho.fin_gracia,
    },
    seguridad: {
      segundo_factor_para_todos: ajustes.segundo_factor_para_todos.valor === '1',
      minutos_inactividad: Number(ajustes.minutos_inactividad.valor),
    },
    activos: activa ? limitadosEn(d, activa.o, activa.relacion) : null,
    soporte: activa?.soloSoporte ?? false,
    soporte_escritura: (activa?.soloSoporte ?? false) && (activa?.soporteEscribe ?? false),
    emergencia: {
      designada: aqui !== undefined && activa?.relacion != null,
      en_alguna: d.emergencias.length > 0,
      hasta: activa?.relacion ? (aqui?.hasta ?? null) : null,
    },
    administra,
    audita,
    organizaciones: accesibles.map(({ o }) => ({
      id: o.id,
      nombre: o.nombre,
      ruta: ruta(d.filas, o.id),
      estado: o.estado,
      entorno: o.entorno,
      ambito: o.ambito_entorno,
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
    activos: limitadosEn(d, o, r.relacion),
  };
}
