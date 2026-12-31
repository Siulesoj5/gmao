import { fail } from '../../../shared/errors.ts';
import { faltaSaber } from '../../competencias/infra/consultas.ts';
import { LO_QUE_VALE } from './consultas.ts';
import { FALTA_EN_MAQUINA, faltanHabilitaciones } from '../domain/habilitaciones.ts';

/**
 * Lo que le falta a cada persona para trabajar en una máquina (nombres para enseñar), por id de persona:
 * habilitaciones y lo que es obligatorio saber hacer (ADR 0087).
 */
export async function faltasEnMaquina(
  db: D1Database,
  activoId: number,
  personas: readonly number[],
  hoy: string,
): Promise<Map<number, string[]>> {
  const out = new Map<number, string[]>();
  if (!personas.length) return out;
  const [requeridas, tiene, enMaquina] = await db.batch([
    db
      .prepare(
        `SELECT t.codigo, t.nombre FROM activo_habilitaciones x JOIN tipos_habilitacion t ON t.codigo = x.tipo
         WHERE x.activo_id = ?`,
      )
      .bind(activoId),
    db
      .prepare(
        `SELECT usuario_id, tipo, caduca FROM ${LO_QUE_VALE}
         WHERE usuario_id IN (${personas.map(() => '?').join(', ')})`,
      )
      .bind(...personas),
    db.prepare('SELECT usuario_id, caduca FROM habilitaciones_maquina WHERE activo_id = ?').bind(activoId),
  ]);
  const req = (requeridas?.results ?? []) as { codigo: string; nombre: string }[];
  const tienen = (tiene?.results ?? []) as { usuario_id: number; tipo: string; caduca: string | null }[];
  const lista = (enMaquina?.results ?? []) as { usuario_id: number; caduca: string | null }[];
  const nombre = (codigo: string) =>
    codigo === FALTA_EN_MAQUINA
      ? 'habilitación para esta máquina'
      : (req.find((r) => r.codigo === codigo)?.nombre ?? codigo);
  const saber = await faltaSaber(db, activoId, personas);
  for (const id of personas) {
    const falta = faltanHabilitaciones({
      requeridas: req.map((r) => r.codigo),
      tiene: tienen.filter((t) => t.usuario_id === id),
      enMaquina: lista,
      usuarioId: id,
      hoy,
    });
    out.set(id, [...falta.map(nombre), ...(saber.get(id) ?? [])]);
  }
  return out;
}

/** Ni se asigna ni se empieza una orden si la persona no está habilitada para la máquina: 409 con lo que le falta. */
export async function comprobarHabilitado(db: D1Database, activoId: number, usuarioId: number, hoy: string) {
  const falta = (await faltasEnMaquina(db, activoId, [usuarioId], hoy)).get(usuarioId) ?? [];
  if (falta.length) fail(409, `Esa persona no está habilitada para esta máquina: le falta ${falta.join(', ')}`);
}
