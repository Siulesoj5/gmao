/**
 * Versiones (ADR 0064): la de la plataforma, la de la API, la del esquema de la base de datos y la de cada conector, con
 * las notas de cada publicación y lo que está en retirada. Reglas sin base de datos.
 *
 * La plataforma sigue el versionado semántico 2.0.0 (https://semver.org/lang/es/): MAYOR.MENOR.PARCHE, donde MAYOR
 * cambia cuando algo deja de ser compatible, MENOR cuando se añade algo compatible y PARCHE cuando se corrige.
 */

/** La de `package.json`. Lo comprueba una prueba. */
export const VERSION_PLATAFORMA = '0.1.0';

/** Qué clase de cambio trae una publicación. */
export const TIPOS_CAMBIO = ['correctiva', 'seguridad', 'evolutiva', 'adaptativa', 'perfectiva', 'emergencia'] as const;
export type TipoCambio = (typeof TIPOS_CAMBIO)[number];

export interface Publicacion {
  version: string;
  fecha: string;
  tipo: TipoCambio;
  resumen: string;
  cambios: readonly string[];
}

/** Las notas de cada publicación, de la más nueva a la más vieja. La primera es la versión instalada. */
export const PUBLICACIONES: readonly Publicacion[] = [
  {
    version: '0.1.0',
    fecha: '2026-12-30',
    tipo: 'evolutiva',
    resumen: 'Primera versión con la administración completa de la plataforma.',
    cambios: [
      'Organizaciones en árbol con configuración heredada, entornos de prueba y transferencias aprobadas.',
      'Identidades, roles propios, delegaciones, soporte con acceso temporal y auditoría de todo.',
      'Integraciones con cuentas técnicas, API versionada e importación con informe y conciliación.',
      'Retención por categoría, bloqueos por investigación y cierre de organizaciones.',
      'Copias cifradas con aviso si fallan, restauración de una organización en pruebas y plan de continuidad.',
    ],
  },
];

export interface Obsolescencia {
  /** Lo que se retira, en palabras. */
  que: string;
  tipo: 'api' | 'formato' | 'configuracion' | 'plantilla' | 'conector';
  /** Para la API: el método y la ruta (con `{id}` para los parámetros), sin `/api/v1`. */
  metodo?: string;
  ruta?: string;
  /** Desde cuándo está en retirada y cuándo deja de funcionar (AAAA-MM-DD, UTC). */
  desde: string;
  retirada: string;
  sustituto: string;
}

/** Lo que está en retirada. Mientras dura la transición sigue funcionando, avisando. */
export const OBSOLESCENCIAS: readonly Obsolescencia[] = [];

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

/** Compara dos versiones semánticas: negativo si `a` es anterior, 0 si son la misma, positivo si es posterior. */
export function compararVersiones(a: string, b: string): number {
  const [x, y] = [SEMVER.exec(a), SEMVER.exec(b)];
  if (!x || !y) throw new Error(`No es una versión semántica: ${x ? b : a}`);
  for (let i = 1; i <= 3; i++) {
    const d = Number(x[i]) - Number(y[i]);
    if (d) return d;
  }
  // Una versión previa (1.0.0-beta) va antes que la definitiva (1.0.0); entre previas, por sus partes.
  const [p, q] = [x[4], y[4]];
  if (!p || !q) return p ? -1 : q ? 1 : 0;
  const [pp, qq] = [p.split('.'), q.split('.')];
  for (let i = 0; i < Math.max(pp.length, qq.length); i++) {
    const [s, t] = [pp[i], qq[i]];
    if (s === undefined) return -1;
    if (t === undefined) return 1;
    const [ns, nt] = [/^\d+$/.test(s), /^\d+$/.test(t)];
    if (ns && nt && Number(s) !== Number(t)) return Number(s) - Number(t);
    if (ns !== nt) return ns ? -1 : 1;
    if (s !== t) return s < t ? -1 : 1;
  }
  return 0;
}

export type EstadoEsquema = 'al_dia' | 'faltan' | 'desconocidas' | 'sin_registro';

/**
 * Si la base de datos tiene las migraciones que espera el código. «faltan»: hay que aplicar migraciones (el programa
 * puede fallar). «desconocidas»: la base tiene migraciones que este código no conoce (es más nueva que el código).
 */
export function compatibilidad(
  esperadas: readonly string[],
  aplicadas: readonly string[] | null,
): { estado: EstadoEsquema; faltan: string[]; desconocidas: string[] } {
  if (aplicadas === null) return { estado: 'sin_registro', faltan: [], desconocidas: [] };
  const [e, a] = [new Set(esperadas), new Set(aplicadas)];
  const faltan = esperadas.filter((m) => !a.has(m));
  const desconocidas = aplicadas.filter((m) => !e.has(m));
  return { estado: faltan.length ? 'faltan' : desconocidas.length ? 'desconocidas' : 'al_dia', faltan, desconocidas };
}

const instante = (fecha: string) => Date.parse(`${fecha}T00:00:00Z`);

/**
 * Las cabeceras que avisan de que una ruta está en retirada: `Deprecation` con la fecha en segundos (RFC 9745),
 * `Sunset` con la fecha en que deja de funcionar (RFC 8594) y `Link` a lo que la sustituye.
 */
export function cabecerasRetirada(o: Obsolescencia): Record<string, string> {
  return {
    Deprecation: `@${Math.floor(instante(o.desde) / 1000)}`,
    Sunset: new Date(instante(o.retirada)).toUTCString(),
    ...(o.sustituto.startsWith('/') ? { Link: `<${o.sustituto}>; rel="successor-version"` } : {}),
  };
}

/** La obsolescencia de la API que corresponde a una petición, si la hay. */
export function retiradaDe(lista: readonly Obsolescencia[], metodo: string, ruta: string): Obsolescencia | undefined {
  return lista.find((o) => {
    if (o.tipo !== 'api' || !o.ruta || (o.metodo ?? '').toUpperCase() !== metodo.toUpperCase()) return false;
    const patron = new RegExp(`^${o.ruta.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[^}]+\}/g, '[^/]+')}$`);
    return patron.test(ruta);
  });
}
