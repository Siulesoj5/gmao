import { fail } from '../../../shared/errors.ts';
import { cadena, dentroDe } from '../../organizaciones/domain/arbol.ts';
import {
  comprobarAlta,
  type Cuota,
  derechoEfectivo,
  esMetrica,
  type FilaDerecho,
  type Metrica,
  mbDe,
} from '../domain/reglas.ts';

/** Lo mínimo de una organización para saber qué cuenta en las cuotas. */
interface OrgCuota {
  id: number;
  padre_id: number | null;
  entorno: string;
}

const SELECT_DERECHOS = `SELECT d.id, d.organizacion_id, d.version, d.modalidad, COALESCE(m.ficticia, 0) AS ficticia,
    d.modulos, d.desde, d.hasta, d.dias_gracia, d.estado, d.efectivo_desde
  FROM derechos_uso d LEFT JOIN modalidades_uso m ON m.codigo = d.modalidad`;

/** La sentencia que lee todas las versiones de los derechos (para meterla en un lote con otras). */
export const sentenciaDerechos = (db: D1Database): D1PreparedStatement => db.prepare(SELECT_DERECHOS);

export async function leerDerechos(db: D1Database): Promise<FilaDerecho[]> {
  return (await db.prepare(SELECT_DERECHOS).all<FilaDerecho>()).results;
}

export async function leerCuotas(db: D1Database): Promise<Cuota[]> {
  const { results } = await db
    .prepare('SELECT organizacion_id, metrica, aviso, limite, duro FROM cuotas')
    .all<{ organizacion_id: number; metrica: string; aviso: number | null; limite: number | null; duro: number }>();
  return results
    .filter((c) => esMetrica(c.metrica))
    .map((c) => ({ ...c, metrica: c.metrica as Metrica, duro: Boolean(c.duro) }));
}

/**
 * Las organizaciones cuyo consumo cuenta en la cuota de `raiz`: ella y las de debajo, menos los entornos de prueba y
 * las de una modalidad ficticia (formación, demostración), que no son consumo real.
 */
export function cuentanEn(filas: readonly OrgCuota[], derechos: readonly FilaDerecho[], raiz: number, hoy: string) {
  return filas
    .filter((o) => dentroDe(filas, o.id, raiz) && o.entorno !== 'prueba')
    .filter(
      (o) =>
        !derechoEfectivo(
          derechos,
          cadena(filas, o.id).map((x) => x.id),
          hoy,
        ).ficticia,
    )
    .map((o) => o.id);
}

/**
 * La organización de cada archivo adjunto: la de su máquina (o la de la máquina de su orden) la de su documento o la de lo de calidad.
 * `x` es la tabla `adjuntos`.
 */
const ORG_ADJUNTO = `FROM adjuntos x
  LEFT JOIN ordenes o ON x.entidad = 'orden' AND o.id = x.entidad_id
  LEFT JOIN activos m ON m.id = CASE x.entidad WHEN 'activo' THEN x.entidad_id WHEN 'orden' THEN o.activo_id END
  LEFT JOIN documento_revisiones r ON x.entidad = 'revision' AND r.id = x.entidad_id
  LEFT JOIN documentos d ON d.id = r.documento_id
  LEFT JOIN controles k ON x.entidad = 'control' AND k.id = x.entidad_id
  LEFT JOIN no_conformidades nc ON x.entidad = 'no_conformidad' AND nc.id = x.entidad_id
  LEFT JOIN calidad_auditorias au ON x.entidad = 'auditoria' AND au.id = x.entidad_id
  LEFT JOIN instrumento_actuaciones ia ON x.entidad = 'calibracion' AND ia.id = x.entidad_id
  LEFT JOIN instrumentos ins ON ins.id = ia.instrumento_id
  LEFT JOIN proyectos_mejora pm ON x.entidad = 'proyecto' AND pm.id = x.entidad_id
  LEFT JOIN diagnosticos dg ON x.entidad = 'diagnostico' AND dg.id = x.entidad_id
  LEFT JOIN usuario_habilitaciones uh ON x.entidad = 'habilitacion' AND uh.id = x.entidad_id
  LEFT JOIN usuarios up ON up.id = uh.usuario_id`;

/** Bytes que ocupan los archivos adjuntos de unas organizaciones. */
export async function bytesAdjuntos(db: D1Database, orgs: readonly number[]): Promise<number> {
  if (!orgs.length) return 0;
  const lista = orgs.map((x) => Math.trunc(Number(x)) || 0).join(', ');
  const fila = await db
    .prepare(
      `SELECT COALESCE(SUM(x.tamano), 0) AS n ${ORG_ADJUNTO} WHERE COALESCE(m.organizacion_id, d.organizacion_id, k.organizacion_id,
         nc.organizacion_id, au.organizacion_id, ins.organizacion_id, pm.organizacion_id, dg.organizacion_id,
         up.organizacion_id) IN (${lista})`,
    )
    .first<{ n: number }>();
  return Number(fila?.n ?? 0);
}

/** La organización a la que irá un archivo que se adjunta a una orden, una máquina o una revisión de documento. */
export async function organizacionDeAdjunto(db: D1Database, entidad: string, id: number): Promise<number | null> {
  const sql: Record<string, string> = {
    orden: 'SELECT a.organizacion_id AS org FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ?',
    activo: 'SELECT organizacion_id AS org FROM activos WHERE id = ?',
    revision:
      'SELECT d.organizacion_id AS org FROM documento_revisiones r JOIN documentos d ON d.id = r.documento_id WHERE r.id = ?',
    control: 'SELECT organizacion_id AS org FROM controles WHERE id = ?',
    no_conformidad: 'SELECT organizacion_id AS org FROM no_conformidades WHERE id = ?',
    auditoria: 'SELECT organizacion_id AS org FROM calidad_auditorias WHERE id = ?',
    proyecto: 'SELECT organizacion_id AS org FROM proyectos_mejora WHERE id = ?',
    diagnostico: 'SELECT organizacion_id AS org FROM diagnosticos WHERE id = ?',
    habilitacion:
      'SELECT u.organizacion_id AS org FROM usuario_habilitaciones x JOIN usuarios u ON u.id = x.usuario_id WHERE x.id = ?',
    calibracion:
      'SELECT i.organizacion_id AS org FROM instrumento_actuaciones x JOIN instrumentos i ON i.id = x.instrumento_id WHERE x.id = ?',
  };
  if (!sql[entidad]) return null;
  return (await db.prepare(sql[entidad]).bind(id).first<{ org: number }>())?.org ?? null;
}

/**
 * Lo que se consume ahora de una métrica en unas organizaciones, contado en los datos (se puede reproducir). El
 * almacenamiento va en MB enteros redondeados hacia arriba (para guardarlo y enseñarlo); con `exacto`, en MB con
 * decimales (para comparar con el límite sin que el redondeo bloquee de más).
 */
export async function medir(
  db: D1Database,
  metrica: Metrica,
  orgs: readonly number[],
  exacto = false,
): Promise<number> {
  if (!orgs.length) return 0;
  if (metrica === 'almacenamiento') {
    const mb = mbDe(await bytesAdjuntos(db, orgs));
    return exacto ? mb : Math.ceil(mb);
  }
  const lista = orgs.map((x) => Math.trunc(Number(x)) || 0).join(', ');
  const sql: Record<Exclude<Metrica, 'almacenamiento'>, string> = {
    personas: `SELECT COUNT(DISTINCT r.usuario_id) AS n FROM relaciones r JOIN usuarios u ON u.id = r.usuario_id
      WHERE r.estado = 'activa' AND u.activo = 1 AND u.tecnica = 0 AND u.estado_cuenta <> 'baja'
        AND r.organizacion_id IN (${lista})`,
    maquinas: `SELECT COUNT(*) AS n FROM activos WHERE organizacion_id IN (${lista}) AND estado <> 'baja'`,
    cuentas_tecnicas: `SELECT COUNT(DISTINCT r.usuario_id) AS n FROM relaciones r JOIN usuarios u ON u.id = r.usuario_id
      WHERE r.estado = 'activa' AND u.activo = 1 AND u.tecnica = 1 AND r.organizacion_id IN (${lista})`,
  };
  return Number((await db.prepare(sql[metrica]).first<{ n: number }>())?.n ?? 0);
}

/**
 * Antes de dar de alta algo que cuenta en una cuota en la organización `orgId`: mira las cuotas de ella y de todas las
 * de arriba, y si alguna con límite duro ya está llena, no se deja (409). Si la organización es de prueba o ficticia,
 * no cuenta y no se comprueba. Para el almacenamiento, `nuevos` son los MB del archivo (con decimales).
 */
export async function comprobarCuotaAlta(
  db: D1Database,
  orgId: number,
  metrica: Metrica,
  hoy: string,
  nuevos = 1,
): Promise<void> {
  const cuotas = (await leerCuotas(db)).filter((c) => c.metrica === metrica && c.duro && c.limite !== null);
  if (!cuotas.length) return;
  const [{ results: filas }, derechos] = await Promise.all([
    db.prepare('SELECT id, padre_id, entorno FROM organizaciones').all<OrgCuota>(),
    leerDerechos(db),
  ]);
  if (!filas.some((o) => o.id === orgId)) fail(404, 'Esa organización no existe');
  const arriba = cadena(filas, orgId).map((o) => o.id);
  // Si donde se da de alta no cuenta (prueba o ficticia), no hay nada que comprobar.
  if (!cuentanEn(filas, derechos, orgId, hoy).includes(orgId)) return;
  for (const c of cuotas.filter((x) => arriba.includes(x.organizacion_id))) {
    const consumo = await medir(db, metrica, cuentanEn(filas, derechos, c.organizacion_id, hoy), true);
    comprobarAlta(metrica, consumo, [c], nuevos);
  }
}
