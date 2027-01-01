import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { MAX_UNIDOS, recorridosRepetidos, selectUnidos } from './lecturas.ts';

/**
 * Una base de datos D1 para las pruebas: SQLite (node:sqlite) con todas las migraciones de
 * apps/server/migrations aplicadas, detrás de la misma API que da Cloudflare (prepare, bind, first, all, run, batch,
 * exec). D1 es SQLite, así que las consultas se comportan igual; cada prueba crea la suya y empieza vacía.
 *
 * Además vigila lo que con pocos datos no se nota: una consulta que recorrería una tabla grande una vez por cada fila
 * de otra hace fallar la prueba, igual que pasar los límites de D1, y `consultasHechas` cuenta los viajes a la base de datos (un lote es uno).
 */

const MIGRATIONS = fileURLToPath(new URL('../../../apps/server/migrations/', import.meta.url));
const migrationSql = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(MIGRATIONS + f, 'utf8'));

/**
 * Aplicar todas las migraciones lleva casi medio segundo, y cada prueba quiere su base. Se aplican una vez, se guardan
 * en un archivo temporal con el nombre de su contenido y cada prueba abre una copia, que es cuestión de milisegundos.
 */
const PLANTILLA = join(
  tmpdir(),
  `gmao-pruebas-${createHash('sha256').update(process.version).update(migrationSql.join('\0')).digest('hex').slice(0, 16)}.db`,
);
function abrirCopia(): DatabaseSync {
  const propia = `${PLANTILLA}.${randomUUID()}`;
  if (!existsSync(PLANTILLA)) {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    for (const sql of migrationSql) db.exec(sql);
    db.prepare('VACUUM INTO ?').run(propia);
    db.close();
    // De golpe, porque otras pruebas a la vez pueden estar mirando si ya está.
    renameSync(propia, PLANTILLA);
  }
  copyFileSync(PLANTILLA, propia);
  const db = new DatabaseSync(propia);
  db.exec('PRAGMA journal_mode = MEMORY; PRAGMA synchronous = OFF; PRAGMA foreign_keys = ON');
  // En Linux y Mac el archivo abierto sigue valiendo sin nombre; en Windows se queda hasta que se vacíe la carpeta temporal.
  try {
    rmSync(propia, { force: true });
  } catch {
    // Windows no deja borrar un archivo abierto.
  }
  return db;
}

type Value = string | number | boolean | null | ArrayBuffer | ArrayBufferView;

function toSql(v: Value | undefined): SQLInputValue {
  if (v === undefined) throw new TypeError('D1_TYPE_ERROR: undefined no se puede guardar en D1');
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  return v;
}

/** Las consultas ya miradas: su plan no cambia, porque todas las bases de las pruebas tienen las mismas tablas. */
const revisadas = new Set<string>();

function revisar(db: DatabaseSync, sql: string): void {
  if (revisadas.has(sql)) return;
  const malas = recorridosRepetidos(db, sql);
  if (malas.length)
    throw new Error(
      `Esta consulta lee ${malas.join(', ')} de principio a fin una vez por cada fila de otra tabla y agotaría el cupo ` +
        `de D1. Falta un índice (ver tests/server/support/lecturas.ts):\n${sql}`,
    );
  if (selectUnidos(sql) > MAX_UNIDOS)
    throw new Error(`Esta consulta une ${selectUnidos(sql)} SELECT y D1 solo deja ${MAX_UNIDOS}:\n${sql}`);
  revisadas.add(sql);
}

/** Los límites de D1 que SQLite no tiene: 100 columnas en un resultado y 100 valores en una consulta. */
const LIMITE_D1 = 100;

const viajes = new WeakMap<object, number>();
/** Cuántos viajes a la base de datos se han hecho desde que se creó. */
export const consultasHechas = (db: D1Database): number => viajes.get(db) ?? 0;

const plain = (row: object) => ({ ...row }) as Record<string, unknown>;

class TestStatement {
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly params: SQLInputValue[] = [],
    private readonly contar: () => void = () => {},
  ) {}

  bind(...values: Value[]): TestStatement {
    return new TestStatement(this.db, this.sql, values.map(toSql), this.contar);
  }

  /** Ejecuta y devuelve las filas y los datos que da D1 en `meta`. */
  execute() {
    revisar(this.db, this.sql);
    const consulta = this.db.prepare(this.sql);
    if (consulta.columns().length > LIMITE_D1)
      throw new Error('D1_ERROR: too many columns in result set: SQLITE_ERROR');
    if (this.params.length > LIMITE_D1) throw new Error('D1_ERROR: too many SQL variables: SQLITE_ERROR');
    const rows = consulta.all(...this.params).map(plain);
    const info = this.db.prepare('SELECT changes() AS changes, last_insert_rowid() AS last_row_id').get() as {
      changes: number;
      last_row_id: number;
    };
    return { success: true, results: rows, meta: { changes: info.changes, last_row_id: info.last_row_id } };
  }

  async first<T>(column?: string): Promise<T | null> {
    this.contar();
    const row = this.execute().results[0];
    if (!row) return null;
    return (column ? row[column] : row) as T;
  }

  async all<T>() {
    this.contar();
    return this.execute() as unknown as D1Result<T>;
  }

  async run<T>() {
    this.contar();
    return this.execute() as unknown as D1Result<T>;
  }

  async raw<T>(): Promise<T[]> {
    this.contar();
    return this.execute().results.map((r) => Object.values(r)) as T[];
  }
}

export function createTestDb(): D1Database {
  const db = abrirCopia();
  const contar = () => void viajes.set(d1, (viajes.get(d1) ?? 0) + 1);
  const d1 = {
    prepare: (sql: string) => new TestStatement(db, sql, [], contar),
    /** Como en D1, todo o nada: si una falla, no se queda ninguna. */
    async batch(statements: TestStatement[]) {
      contar();
      db.exec('BEGIN');
      try {
        const results = statements.map((s) => s.execute());
        db.exec('COMMIT');
        return results;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    async exec(sql: string) {
      db.exec(sql);
      return { count: 1, duration: 0 };
    },
    withSession: () => d1,
    dump: () => Promise.reject(new Error('No disponible en las pruebas')),
  };
  return d1 as unknown as D1Database;
}
