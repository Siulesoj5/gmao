import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

/**
 * Una base de datos D1 para las pruebas: SQLite en memoria (node:sqlite) con todas las migraciones de
 * apps/server/migrations aplicadas, detrás de la misma API que da Cloudflare (prepare, bind, first, all, run, batch,
 * exec). D1 es SQLite, así que las consultas se comportan igual; cada prueba crea la suya y empieza vacía.
 */

const MIGRATIONS = fileURLToPath(new URL('../../../apps/server/migrations/', import.meta.url));
const migrationSql = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(MIGRATIONS + f, 'utf8'));

type Value = string | number | boolean | null | ArrayBuffer | ArrayBufferView;

function toSql(v: Value | undefined): SQLInputValue {
  if (v === undefined) throw new TypeError('D1_TYPE_ERROR: undefined no se puede guardar en D1');
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  return v;
}

const plain = (row: object) => ({ ...row }) as Record<string, unknown>;

class TestStatement {
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly params: SQLInputValue[] = [],
  ) {}

  bind(...values: Value[]): TestStatement {
    return new TestStatement(this.db, this.sql, values.map(toSql));
  }

  /** Ejecuta y devuelve las filas y los datos que da D1 en `meta`. */
  execute() {
    const rows = this.db
      .prepare(this.sql)
      .all(...this.params)
      .map(plain);
    const info = this.db.prepare('SELECT changes() AS changes, last_insert_rowid() AS last_row_id').get() as {
      changes: number;
      last_row_id: number;
    };
    return { success: true, results: rows, meta: { changes: info.changes, last_row_id: info.last_row_id } };
  }

  async first<T>(column?: string): Promise<T | null> {
    const row = this.execute().results[0];
    if (!row) return null;
    return (column ? row[column] : row) as T;
  }

  async all<T>() {
    return this.execute() as unknown as D1Result<T>;
  }

  async run<T>() {
    return this.execute() as unknown as D1Result<T>;
  }

  async raw<T>(): Promise<T[]> {
    return this.execute().results.map((r) => Object.values(r)) as T[];
  }
}

export function createTestDb(): D1Database {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const sql of migrationSql) db.exec(sql);
  const d1 = {
    prepare: (sql: string) => new TestStatement(db, sql),
    /** Como en D1, todo o nada: si una falla, no se queda ninguna. */
    async batch(statements: TestStatement[]) {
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
