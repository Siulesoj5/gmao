import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { handleError } from '../../../apps/server/src/shared/errors.ts';
import { createTestDb } from '../support/d1.ts';
import { recorridosRepetidos, selectUnidos, TABLAS_PEQUENAS } from '../support/lecturas.ts';

/** De lo que cuelgan muchas filas: se busca por ello a todas horas. */
const PADRES = ['ordenes', 'pedidos', 'repuestos', 'planes', 'puntos_medida', 'activos', 'proveedores', 'analisis'];

describe('lecturas de la base de datos', () => {
  it('cada relación con una tabla principal tiene su índice', async () => {
    const db = createTestDb();
    const todas = async <T>(sql: string) => (await db.prepare(sql).all<T>()).results;
    const sinIndice: string[] = [];
    for (const { name: t } of await todas<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")) {
      if (TABLAS_PEQUENAS.has(t)) continue;
      const primeras = new Set(
        (await todas<{ name: string; pk: number }>(`SELECT name, pk FROM pragma_table_info('${t}')`))
          .filter((c) => c.pk === 1)
          .map((c) => c.name),
      );
      for (const i of await todas<{ name: string }>(`SELECT name FROM pragma_index_list('${t}') WHERE partial = 0`))
        for (const c of await todas<{ name: string }>(
          `SELECT name FROM pragma_index_info('${i.name}') WHERE seqno = 0`,
        ))
          primeras.add(c.name);
      for (const f of await todas<{ de: string; a: string }>(
        `SELECT "from" AS de, "table" AS a FROM pragma_foreign_key_list('${t}')`,
      ))
        if (PADRES.includes(f.a) && !primeras.has(f.de)) sinIndice.push(`${t}.${f.de}`);
    }
    expect(sinIndice).toEqual([]);
  });

  it('se detecta una consulta que recorre una tabla grande por cada fila de otra', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE planes (id INTEGER PRIMARY KEY); CREATE TABLE ordenes (id INTEGER PRIMARY KEY, plan_id INT)');
    const sql = 'SELECT p.id, (SELECT COUNT(*) FROM ordenes o WHERE o.plan_id = p.id) AS n FROM planes p';
    expect(recorridosRepetidos(db, sql)).toEqual(['ordenes']);
    db.exec('CREATE INDEX i ON ordenes (plan_id)');
    expect(recorridosRepetidos(db, sql)).toEqual([]);
  });

  it('si se gasta el cupo de D1, la respuesta lo dice en vez de «Error interno»', () => {
    const c = { json: (cuerpo: { error: string }, status: number) => ({ cuerpo, status }) };
    const con = (m: string) =>
      handleError(new Error(m), c as never) as unknown as { cuerpo: { error: string }; status: number };
    const callar = console.error;
    console.error = () => {};
    try {
      const r = con("D1_ERROR: exceeded D1's free tier daily row read limit");
      expect(r.status).toBe(503);
      expect(r.cuerpo.error).toContain('cupo');
      expect(con('otra cosa')).toEqual({ status: 500, cuerpo: { error: 'Error interno' } });
    } finally {
      console.error = callar;
    }
  });
});

describe('selectUnidos', () => {
  it('cuenta cada paréntesis por separado y no mira los textos', () => {
    expect(selectUnidos('SELECT 1')).toBe(1);
    expect(selectUnidos('SELECT 1 UNION ALL SELECT 2 EXCEPT SELECT 3')).toBe(3);
    expect(selectUnidos("SELECT ' union ' UNION SELECT * FROM (SELECT 1 UNION SELECT 2 UNION SELECT 3)")).toBe(3);
  });
});
