import { fail } from '../../../shared/errors.ts';
import { faltaSaber } from '../../competencias/infra/consultas.ts';
import { LO_QUE_VALE } from './consultas.ts';
import { FALTA_EN_MAQUINA, faltanHabilitaciones } from '../domain/habilitaciones.ts';

/**
 * Lo que le falta a cada persona para trabajar en cada máquina (nombres para enseñar): habilitaciones y lo que es
 * obligatorio saber hacer (ADR 0087). Son las mismas consultas para una máquina que para cien.
 */
export async function lectorDeFaltas(
  db: D1Database,
  activos: readonly number[],
  personas: readonly number[],
  hoy: string,
): Promise<(activo: number, persona: number, dia?: string) => string[]> {
  if (!personas.length || !activos.length) return () => [];
  const maquinas = JSON.stringify(activos);
  const [requeridas, tiene, enMaquina] = await db.batch([
    db
      .prepare(
        `SELECT x.activo_id, t.codigo, t.nombre FROM activo_habilitaciones x JOIN tipos_habilitacion t ON t.codigo = x.tipo
         WHERE x.activo_id IN (SELECT value FROM json_each(?))`,
      )
      .bind(maquinas),
    db
      .prepare(
        `SELECT usuario_id, tipo, caduca FROM ${LO_QUE_VALE}
         WHERE usuario_id IN (SELECT value FROM json_each(?))`,
      )
      .bind(JSON.stringify(personas)),
    db
      .prepare(
        `SELECT activo_id, usuario_id, caduca FROM habilitaciones_maquina
         WHERE activo_id IN (SELECT value FROM json_each(?))`,
      )
      .bind(maquinas),
  ]);
  const req = (requeridas?.results ?? []) as { activo_id: number; codigo: string; nombre: string }[];
  const tienen = (tiene?.results ?? []) as { usuario_id: number; tipo: string; caduca: string | null }[];
  const lista = (enMaquina?.results ?? []) as { activo_id: number; usuario_id: number; caduca: string | null }[];
  const nombre = (codigo: string) =>
    codigo === FALTA_EN_MAQUINA
      ? 'habilitación para esta máquina'
      : (req.find((r) => r.codigo === codigo)?.nombre ?? codigo);
  const saber = await faltaSaber(db, activos, personas);
  return (activo, persona, dia = hoy) => [
    ...faltanHabilitaciones({
      requeridas: req.filter((r) => r.activo_id === activo).map((r) => r.codigo),
      tiene: tienen.filter((t) => t.usuario_id === persona),
      enMaquina: lista.filter((x) => x.activo_id === activo),
      usuarioId: persona,
      hoy: dia,
    }).map(nombre),
    ...saber(activo, persona),
  ];
}

/** Lo que le falta a cada persona para trabajar en una máquina, por id de persona. */
export async function faltasEnMaquina(
  db: D1Database,
  activoId: number,
  personas: readonly number[],
  hoy: string,
): Promise<Map<number, string[]>> {
  const falta = await lectorDeFaltas(db, [activoId], personas, hoy);
  return new Map(personas.map((id) => [id, falta(activoId, id)]));
}

/** Ni se asigna ni se empieza una orden si la persona no está habilitada para la máquina: 409 con lo que le falta. */
export async function comprobarHabilitado(db: D1Database, activoId: number, usuarioId: number, hoy: string) {
  const falta = (await faltasEnMaquina(db, activoId, [usuarioId], hoy)).get(usuarioId) ?? [];
  if (falta.length) fail(409, `Esa persona no está habilitada para esta máquina: le falta ${falta.join(', ')}`);
}
