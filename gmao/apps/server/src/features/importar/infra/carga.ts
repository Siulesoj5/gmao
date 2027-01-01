import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import type { OpResponse } from '../../../shared/contract.ts';
import { ApiException } from '../../../shared/errors.ts';
import { nowStamp } from '../../../shared/http.ts';
import { aplicarCorrespondencia, CARGAS, type TipoCarga } from '../domain/correspondencia.ts';
import { buscarOpcion, leerFilas, type Opcion } from '../domain/filas.ts';
import { correspondenciaDe } from './correspondencias.ts';

/** Lo común a todas las cargas: validar fila a fila, el informe previo, crearlo todo de una vez y conciliar. */

export type Resultado = OpResponse<'postImportarActivos'>;
type ErrorFila = Resultado['errores'][number];

/** Una columna de desplegable con un valor que no existe: es un problema de referencia, no del dato en sí. */
export class ErrorReferencia extends ApiException {}

/** Qué clase de problema tiene una fila, para el informe previo: dato, duplicado o referencia. */
function clase(e: ApiException): ErrorFila['tipo'] {
  if (e instanceof ErrorReferencia) return 'referencia';
  return e.status === 409 ? 'duplicado' : 'dato';
}

/** Valida fila a fila; cada error lleva el número de fila de la hoja (la 1 es la de los títulos). */
export function validarFilas<T>(
  filas: Record<string, unknown>[],
  leer: (f: Record<string, unknown>) => T,
  clave: (x: T) => string,
  que = 'El código',
): { buenas: { fila: number; x: T }[]; errores: ErrorFila[] } {
  const buenas: { fila: number; x: T }[] = [];
  const errores: Resultado['errores'] = [];
  const vistos = new Map<string, number>();
  for (const [i, f] of filas.entries()) {
    const fila = i + 2;
    try {
      const x = leer(f);
      const k = clave(x).toUpperCase();
      const antes = vistos.get(k);
      if (antes !== undefined) {
        errores.push({ fila, tipo: 'duplicado', error: `${que} ${clave(x)} ya está en la fila ${antes}` });
        continue;
      }
      vistos.set(k, fila);
      buenas.push({ fila, x });
    } catch (e) {
      if (!(e instanceof ApiException)) throw e;
      errores.push({ fila, tipo: clase(e), error: e.message });
    }
  }
  return { buenas, errores };
}

export function opcion(valor: unknown, opciones: readonly Opcion[], que: string): number | string | null {
  const r = buscarOpcion(valor, opciones, que);
  if (r.error) throw new ErrorReferencia(400, r.error);
  return r.id;
}

interface Carga {
  tipo: TipoCarga;
  /** Busca lo creado, por los códigos en JSON: una fila con su `codigo` por cada uno que esté. */
  buscar: (codigos: string) => D1PreparedStatement;
  validar: boolean;
  archivo: string;
  total: number;
  buenas: { fila: number; codigo: string }[];
  /** Las filas de fichas que ya estaban, con lo que cambia en cada una; sin nada, se queda igual. */
  estaban?: { fila: number; codigo: string; campos: string[] }[];
  errores: ErrorFila[];
  correspondencia: Resultado['correspondencia'];
  sentencias: () => D1PreparedStatement[];
}

/**
 * Las filas de la carga, pasadas por la correspondencia si se pide una (ADR 0200): así un programa que migra puede
 * mandar sus filas tal como las exporta. Las columnas que no se usan se dicen en el informe.
 */
export async function filasDe(
  c: Context<AppEnv>,
  tipo: TipoCarga,
  b: { filas?: unknown; correspondencia_id?: unknown },
): Promise<{ filas: Record<string, unknown>[]; correspondencia: Resultado['correspondencia'] }> {
  const filas = leerFilas(b.filas);
  const k = await correspondenciaDe(c, tipo, b.correspondencia_id);
  if (!k) return { filas, correspondencia: null };
  const r = aplicarCorrespondencia(tipo, filas, k);
  return { filas: r.filas, correspondencia: { id: k.id, nombre: k.nombre, sin_usar: r.sin_usar } };
}

/**
 * Termina una carga. Siempre devuelve el informe previo: cuántas filas están bien y qué problema tiene cada una, por
 * clase. Si se pide consolidar y no hay ningún problema, crea todas las fichas y la importación en un solo lote (D1
 * ejecuta cada lote en una transacción: o entran todas o ninguna). Después concilia: vuelve a buscar cada código
 * creado y dice si falta alguno.
 */
export async function terminar(c: Context<AppEnv>, k: Carga): Promise<Resultado> {
  const db = c.env.DB;
  const u = c.get('user');
  const resumen = {
    datos: k.errores.filter((e) => e.tipo === 'dato').length,
    duplicados: k.errores.filter((e) => e.tipo === 'duplicado').length,
    referencias: k.errores.filter((e) => e.tipo === 'referencia').length,
  };
  const estaban = k.estaban ?? [];
  const cambios = estaban.filter((x) => x.campos.length);
  const base = {
    total: k.total,
    validas: k.buenas.length + estaban.length,
    nuevas: k.buenas.length,
    cambios,
    errores: k.errores,
    resumen,
    correspondencia: k.correspondencia,
  };
  if (k.validar || k.errores.length > 0)
    return { ...base, creadas: 0, cambiadas: 0, importacion_id: null, conciliacion: null };
  if (!k.buenas.length && !cambios.length) throw new ApiException(409, 'La hoja no cambia nada: todo está ya así');
  const org = orgDe(u);
  const altas = JSON.stringify(k.buenas.map((b) => [b.fila, b.codigo]));
  // Dentro del lote, la importación recién creada es la última: el lote no deja entrar a otra petición en medio.
  const ultima = '(SELECT MAX(id) FROM importaciones)';
  const res = await db.batch([
    ...k.sentencias(),
    db
      .prepare(
        `INSERT INTO importaciones (organizacion_id, tipo, archivo, filas, creadas, cambiadas, creada, creada_por,
           correspondencia_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        org,
        k.tipo,
        k.archivo,
        k.total,
        k.buenas.length,
        cambios.length,
        nowStamp(),
        u.id,
        k.correspondencia?.id ?? null,
      ),
    db
      .prepare(
        `INSERT INTO importacion_altas (importacion_id, fila, codigo)
         SELECT ${ultima}, json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?)`,
      )
      .bind(altas),
    db.prepare(`SELECT ${ultima} AS id`),
  ]);
  const id = (res.at(-1)!.results[0] as { id: number }).id;
  // Conciliación posterior: lo que se ha creado tiene que estar, con el código de su fila.
  const codigos = JSON.stringify(k.buenas.map((b) => b.codigo));
  const { results } = await k.buscar(codigos).all<{ codigo: string }>();
  const hay = new Set(results.map((x) => x.codigo.toUpperCase()));
  const faltan = k.buenas.filter((b) => !hay.has(b.codigo.toUpperCase())).map((b) => b.codigo);
  await db
    .prepare('UPDATE importaciones SET encontradas = ? WHERE id = ?')
    .bind(k.buenas.length - faltan.length, id)
    .run();
  await auditar(c, {
    accion: 'importacion.consolidar',
    modulo: CARGAS[k.tipo].modulo,
    objeto: `importacion:${String(id)}`,
    detalle: `${String(k.buenas.length)} ${k.tipo}${cambios.length ? ` y ${String(cambios.length)} cambiadas` : ''} desde ${k.archivo || 'una hoja'}${k.correspondencia ? ` con «${k.correspondencia.nombre}»` : ''}${faltan.length ? `; faltan ${String(faltan.length)}` : ''}`,
  }).run();
  return {
    ...base,
    creadas: k.buenas.length,
    cambiadas: cambios.length,
    importacion_id: id,
    conciliacion: { esperadas: k.buenas.length, encontradas: k.buenas.length - faltan.length, faltan },
  };
}

/** El nombre del archivo, si viene: solo para reconocer la carga en el historial. */
export function nombreArchivo(v: unknown): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > 200) throw new ApiException(400, 'Nombre de archivo no válido');
  return v.trim();
}
