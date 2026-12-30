import { createHash, randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  abrir,
  comprobarDestino,
  diferencias,
  empaquetar,
  leerClave,
  montar,
  prepararRestauracion,
  resumir,
  SENTENCIA_MAXIMA,
  sentencias,
} from '../../scripts/copias/copia.mjs';

const MIGRACIONES = fileURLToPath(new URL('../../apps/server/migrations/', import.meta.url));
const clave = randomBytes(32);
const foto = randomBytes(300_000).fill(0, 1000, 2000);
const largo = "ñ'😀\n;--".repeat(20_000);
const volcar = (db: DatabaseSync) => [...sentencias(db)].join('\n');
let sql = '';

beforeAll(() => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  for (const f of readdirSync(MIGRACIONES).sort()) db.exec(readFileSync(MIGRACIONES + f, 'utf8'));
  db.exec(`INSERT INTO usuarios (id, email, nombre, password_hash, password_salt, rol)
    VALUES (7, 'ana@prueba.test', 'Ana', 'x', 'y', 'administrador')`);
  db.exec("INSERT INTO sesiones (token_hash, usuario_id, caduca) VALUES ('t', 7, '2099-01-01')");
  db.exec("INSERT INTO credenciales_tecnicas (usuario_id, token_hash) VALUES (7, 'k')");
  db.prepare("INSERT INTO ajustes (clave, valor) VALUES ('largo', ?)").run(largo);
  db.exec("INSERT INTO activos (id, codigo, nombre) VALUES (1, 'TOR-1', 'Torno')");
  db.prepare(
    `INSERT INTO adjuntos (entidad, entidad_id, nombre, tipo, tamano, datos, huella)
     VALUES ('activo', 1, 'foto.png', 'image/png', ?, ?, ?)`,
  ).run(foto.length, foto, createHash('sha256').update(foto).digest('hex'));
  sql = volcar(db);
});

const copiar = () => empaquetar(sql, { nombre: 'gmao', remota: false }, clave, new Date('2026-12-28T10:00:00Z'));

describe('copias de seguridad', () => {
  it('lo restaurado es igual que lo copiado, con archivos y textos que no caben en una sentencia', () => {
    const { archivo, manifiesto } = copiar();
    expect(manifiesto.avisos).toEqual([]);
    const { db, mal } = abrir(archivo, clave);
    expect(mal).toEqual([]);
    const partes = [...sentencias(db)];
    expect(Math.max(...partes.map((s) => Buffer.byteLength(s)))).toBeLessThanOrEqual(SENTENCIA_MAXIMA);
    const otra = montar(partes.join('\n'));
    expect(diferencias(manifiesto.tablas, resumir(otra))).toEqual([]);
    expect(otra.prepare("SELECT valor FROM ajustes WHERE clave = 'largo'").get()).toEqual({ valor: largo });
    // Los disparadores siguen puestos y no han duplicado nada al cargar.
    expect(otra.prepare('SELECT count(*) AS n FROM relaciones WHERE usuario_id = 7').get()).toEqual({ n: 1 });
    const objetos = (d: DatabaseSync) =>
      d.prepare("SELECT type, name FROM sqlite_master WHERE name NOT LIKE 'sqlite%' ORDER BY type, name").all();
    expect(objetos(otra)).toEqual(objetos(db));
  });

  it('no deja leer la copia sin su clave ni si se ha tocado', () => {
    const { archivo } = copiar();
    expect(archivo.includes('ana@prueba.test')).toBe(false);
    expect(() => abrir(archivo, randomBytes(32))).toThrow('la clave no es la suya');
    const tocado = Buffer.from(archivo);
    tocado[tocado.length - 1]! ^= 1;
    expect(() => abrir(tocado, clave)).toThrow('dañado');
    expect(() => abrir(Buffer.from('otra cosa cualquiera'), clave)).toThrow('no es una copia');
    expect(() => leerClave('corta')).toThrow('32 bytes');
    expect(() => leerClave(undefined)).toThrow('32 bytes');
  });

  it('avisa de un archivo cambiado y de una relación rota', () => {
    const db = montar(sql);
    db.exec("UPDATE adjuntos SET datos = x'00'; DELETE FROM activos; DELETE FROM usuarios");
    const { manifiesto } = empaquetar(volcar(db), { nombre: 'gmao', remota: false }, clave);
    expect(manifiesto.avisos).toContain('El archivo 1 no coincide con el que se subió');
    expect(manifiesto.avisos).toContain('Una fila de sesiones apunta a otra de usuarios que no está');
  });

  it('dice en qué se diferencia lo restaurado', () => {
    const base = resumir(montar(sql));
    const db = montar(sql);
    db.exec("DELETE FROM sesiones; UPDATE activos SET nombre = 'Otro'; DROP TABLE claves_peticion");
    expect(diferencias(base, resumir(db)).sort()).toEqual([
      'activos: el contenido no es el mismo',
      'claves_peticion: falta la tabla',
      'sesiones: hay 0 filas y tenía que haber 1',
    ]);
  });

  it('al restaurar cierra las sesiones, para las integraciones y lo deja apuntado', () => {
    const { db, manifiesto } = abrir(copiar().archivo, clave);
    prepararRestauracion(db, manifiesto.creada, new Date('2026-12-28T12:00:00Z'));
    expect(db.prepare('SELECT count(*) AS n FROM sesiones').get()).toEqual({ n: 0 });
    expect(db.prepare('SELECT revocada FROM credenciales_tecnicas').get()).toEqual({ revocada: '2026-12-28 12:00:00' });
    expect(db.prepare("SELECT detalle FROM auditoria WHERE accion = 'copia.restaurada'").get()).toEqual({
      detalle: 'Copia del 2026-12-28T10:00:00.000Z',
    });
  });

  it('una copia de una instalación de pruebas no se restaura sobre producción', () => {
    const { manifiesto } = copiar();
    expect(manifiesto.entorno).toBe('produccion');
    expect(() => comprobarDestino(manifiesto, 'produccion')).not.toThrow();
    const prueba = montar(sql);
    prueba.exec("INSERT INTO ajustes (clave, valor) VALUES ('entorno', 'prueba')");
    const deprueba = empaquetar(volcar(prueba), { nombre: 'pruebas', remota: false }, clave).manifiesto;
    expect(deprueba.entorno).toBe('prueba');
    expect(() => comprobarDestino(deprueba, 'produccion')).toThrow('no se restaura sobre producción');
    expect(() => comprobarDestino(deprueba, 'prueba')).not.toThrow();
    // Las copias de antes de guardar el entorno son de producción.
    expect(() => comprobarDestino({}, 'prueba')).not.toThrow();
    expect(() => comprobarDestino(deprueba, 'otro' as 'prueba')).toThrow('El entorno de destino');
  });

  it('no hace copias de una base de datos vacía', () => {
    expect(() => empaquetar('', { nombre: 'gmao', remota: false }, clave)).toThrow('vacía');
  });
});
