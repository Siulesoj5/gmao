import { derechoEfectivo } from '../../derechos/domain/reglas.ts';
import { leerDerechos } from '../../derechos/infra/repo.ts';
import { nowStamp } from '../../../shared/http.ts';
import { personaActiva } from '../../sesion/infra/d1-repo.ts';
import { cadena } from '../domain/arbol.ts';
import type { DatosParaActivar, DatosPuestaEnMarcha } from '../domain/puesta-en-marcha.ts';
import type { Fila } from './comun.ts';

/** Lo obligatorio para empezar a usar la organización, leído de la base de datos. */
export async function datosParaActivar(db: D1Database, filas: Fila[], org: Fila): Promise<DatosParaActivar> {
  const padre = filas.find((o) => o.id === org.padre_id) ?? null;
  const ids = cadena(filas, org.id).map((o) => o.id);
  return {
    responsable: org.responsable_id !== null && (await personaActiva(db, org.responsable_id)) !== null,
    estadoPadre: padre?.estado ?? null,
    derecho: derechoEfectivo(await leerDerechos(db), ids, nowStamp().slice(0, 10)).estado,
  };
}

/** Todo lo que se mira en la puesta en marcha: lo obligatorio y lo recomendado. */
export async function datosPuestaEnMarcha(db: D1Database, filas: Fila[], org: Fila): Promise<DatosPuestaEnMarcha> {
  const ids = cadena(filas, org.id).map((o) => o.id);
  const n = (r: D1Result) => Number((r.results[0] as { n?: number } | undefined)?.n ?? 0);
  const [versiones, plantillas, personas, invitaciones, ubicaciones] = await db.batch([
    db.prepare('SELECT COUNT(*) AS n FROM configuracion_versiones WHERE organizacion_id = ?').bind(org.id),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM plantillas_configuracion WHERE activa = 1
         AND organizacion_id IN (SELECT value FROM json_each(?))`,
      )
      .bind(JSON.stringify(ids)),
    db
      .prepare(
        `SELECT COUNT(DISTINCT r.usuario_id) AS n FROM relaciones r JOIN usuarios x ON x.id = r.usuario_id
         WHERE r.organizacion_id = ? AND r.estado = 'activa' AND x.tecnica = 0 AND x.estado_cuenta <> 'baja'`,
      )
      .bind(org.id),
    db
      .prepare("SELECT COUNT(*) AS n FROM invitaciones WHERE organizacion_id = ? AND estado = 'pendiente'")
      .bind(org.id),
    db.prepare('SELECT COUNT(*) AS n FROM ubicaciones WHERE organizacion_id = ? AND activo = 1').bind(org.id),
  ]);
  return {
    ...(await datosParaActivar(db, filas, org)),
    versionesConfiguracion: n(versiones!),
    plantillas: n(plantillas!),
    personas: n(personas!),
    invitaciones: n(invitaciones!),
    ubicaciones: n(ubicaciones!),
  };
}
