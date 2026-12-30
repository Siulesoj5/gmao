import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const CARPETA = fileURLToPath(new URL('../../../apps/server/migrations/', import.meta.url));

/** La última migración de la versión que se publicó el 21-12-2026. */
const PUBLICADA = '0014_rechazo_gasto.sql';

it('las migraciones nuevas se aplican sobre una base de datos que ya tiene filas', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  const archivos = readdirSync(CARPETA)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const f of archivos) {
    db.exec(readFileSync(CARPETA + f, 'utf8'));
    // SQLite admite en una tabla vacía cambios que rechaza cuando tiene filas.
    if (f === PUBLICADA)
      db.exec(`
        INSERT INTO usuarios (nombre, email, password_hash, password_salt, rol) VALUES ('Ana', 'ana@ejemplo.org', 'x', 'x', 'tecnico');
        INSERT INTO activos (codigo, nombre) VALUES ('TOR-01', 'Torno');
        INSERT INTO repuestos (codigo, descripcion) VALUES ('ROD-1', 'Rodamiento');
        INSERT INTO ordenes (activo_id, titulo, tipo, estado) VALUES (1, 'Ruido', 'correctiva', 'pendiente');`);
  }
  expect(db.prepare('SELECT tipologia, estado_cuenta FROM usuarios').get()).toMatchObject({
    tipologia: 'interno',
    estado_cuenta: 'activa',
  });
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
});

it('ninguna sentencia une más SELECT de los que admite D1', () => {
  // D1 limita los SELECT unidos (UNION) en una sentencia; la base de las pruebas no, así que se mira en el texto.
  // Con 6 falló al aplicarlas en local con wrangler.
  const LIMITE = 4;
  const largas = readdirSync(CARPETA)
    .filter((f) => f.endsWith('.sql'))
    .flatMap((f) =>
      readFileSync(CARPETA + f, 'utf8')
        .replace(/--.*$/gm, '')
        .split(';')
        .filter((s) => (s.match(/\bUNION\b/gi) ?? []).length > LIMITE)
        .map(() => f),
    );
  expect(largas).toEqual([]);
});
