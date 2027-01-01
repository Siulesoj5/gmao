import { createHash, randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { ENTIDADES } from '../../apps/server/src/features/adjuntos/domain/archivo.ts';
import {
  abrir,
  ADJUNTOS,
  comprobarDestino,
  diferencias,
  empaquetar,
  ensayarMigraciones,
  migracionesDe,
  pendientes,
  extraerOrganizacion,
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
    // Una organización suelta solo va a pruebas, aunque la copia sea de producción.
    expect(() => comprobarDestino(manifiesto, 'produccion', true)).toThrow('solo se restaura en una base de pruebas');
    expect(() => comprobarDestino(manifiesto, 'prueba', true)).not.toThrow();
  });

  it('saca una organización sola, con lo que hereda y sin nada de las demás', () => {
    const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
    for (const f of readdirSync(MIGRACIONES).sort()) db.exec(readFileSync(MIGRACIONES + f, 'utf8'));
    // Central (1) con Norte (2), que tiene un taller (4), y Sur (3).
    db.exec(`INSERT INTO organizaciones (id, codigo, nombre, padre_id) VALUES
      (2, 'NORTE', 'Norte', 1), (3, 'SUR', 'Sur', 1), (4, 'TALLER', 'Taller norte', 2)`);
    db.exec(`INSERT INTO usuarios (id, email, nombre, password_hash, password_salt, rol, organizacion_id, telefono) VALUES
      (10, 'ana@norte.test', 'Ana', 'h', 's', 'tecnico', 2, '600'),
      (11, 'luis@sur.test', 'Luis', 'h', 's', 'tecnico', 3, '611'),
      (12, 'eva@central.test', 'Eva', 'h', 's', 'administrador', 1, '622')`);
    db.exec(`INSERT INTO activos (id, codigo, nombre, organizacion_id) VALUES
      (1, 'N-1', 'Torno', 2), (2, 'S-1', 'Fresa', 3), (3, 'T-1', 'Prensa', 4)`);
    // Una orden de Norte que aprobó Eva (central), otra de Sur.
    db.exec(`INSERT INTO ordenes (id, activo_id, tipo, estado, titulo, asignado_id, gasto_aprobado_por) VALUES
      (1, 1, 'correctiva', 'pendiente', 'Ruido', 10, 12), (2, 2, 'correctiva', 'pendiente', 'Fuga', 11, NULL)`);
    db.exec(
      `INSERT INTO orden_partes (orden_id, usuario_id, fecha, horas) VALUES (1, 10, '2026-12-01', 2), (2, 11, '2026-12-01', 3)`,
    );
    db.exec(
      `INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'moneda', 'EUR'), (3, 'moneda', 'USD')`,
    );
    db.exec(
      `INSERT INTO notificaciones (usuario_id, tipo, texto) VALUES (12, 'aviso', 'Algo de Sur'), (10, 'aviso', 'De Norte')`,
    );
    db.exec(
      `INSERT INTO auditoria (organizacion_id, accion) VALUES (2, 'norte.algo'), (3, 'sur.algo'), (NULL, 'acceso')`,
    );
    db.exec(`INSERT INTO adjuntos (entidad, entidad_id, nombre, tipo, tamano, datos) VALUES
      ('activo', 1, 'n.png', 'image/png', 1, x'00'), ('activo', 2, 's.png', 'image/png', 1, x'00'),
      ('control', 99, 'c.png', 'image/png', 1, x'00'), ('calibracion', 99, 'k.pdf', 'application/pdf', 1, x'00')`);
    // Cada sitio donde se pueda guardar un archivo tiene que estar aquí: si falta, se colarían los de otra organización.
    expect(Object.keys(ADJUNTOS).sort()).toEqual([...ENTIDADES].sort());

    const r = extraerOrganizacion(db, 2);
    expect(r.organizaciones.sort()).toEqual([1, 2, 4]);
    const col = (sql: string) =>
      db
        .prepare(sql)
        .all()
        .map((f) => Object.values(f)[0]);
    expect(col('SELECT id FROM organizaciones ORDER BY id')).toEqual([1, 2, 4]);
    expect(col('SELECT codigo FROM activos ORDER BY id')).toEqual(['N-1', 'T-1']);
    expect(col('SELECT titulo FROM ordenes')).toEqual(['Ruido']);
    expect(col('SELECT horas FROM orden_partes')).toEqual([2]);
    // Lo heredado de la central sí; lo de Sur, no.
    expect(col("SELECT valor FROM organizacion_ajustes WHERE clave = 'moneda'")).toEqual(['EUR']);
    // Lo de Norte, sí; lo de Sur y lo que no es de ninguna organización, no.
    expect(col("SELECT accion FROM auditoria WHERE accion IN ('norte.algo', 'sur.algo', 'acceso')")).toEqual([
      'norte.algo',
    ]);
    expect(col('SELECT nombre FROM adjuntos')).toEqual(['n.png']);
    // Eva aprobó una orden de Norte: se queda, sin sus datos y de baja. Luis, de Sur, no está.
    expect(
      db.prepare('SELECT nombre, telefono, estado_cuenta, password_hash FROM usuarios WHERE id = 12').get(),
    ).toEqual({
      nombre: 'Persona de otra organización',
      telefono: '',
      estado_cuenta: 'baja',
      password_hash: '',
    });
    expect(col('SELECT id FROM usuarios WHERE id = 11')).toEqual([]);
    expect(col('SELECT texto FROM notificaciones')).toEqual(['De Norte']);
    expect(r.ajenas).toBe(1);
    // Todas las relaciones cuadran y la auditoría vuelve a ser imposible de borrar.
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(() => db.exec('DELETE FROM auditoria')).toThrow();
    expect(() => extraerOrganizacion(db, 3)).toThrow('no tiene la organización 3');
  });

  it('dice qué migraciones faltan y las ensaya en la copia antes de aplicarlas', () => {
    expect(pendientes(['0002_b.sql', '0001_a.sql', '0003_c.sql'], ['0001_a.sql'])).toEqual([
      '0002_b.sql',
      '0003_c.sql',
    ]);
    const db = montar(sql);
    expect(migracionesDe(db)).toEqual([]);
    db.exec(
      "CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT); INSERT INTO d1_migrations (name) VALUES ('0001_a.sql')",
    );
    expect(migracionesDe(db)).toEqual(['0001_a.sql']);
    const tablas = ensayarMigraciones(db, [
      { nombre: '0002_b.sql', sql: 'CREATE TABLE nueva (id INTEGER PRIMARY KEY); INSERT INTO nueva VALUES (1);' },
    ]);
    expect(tablas.nueva?.filas).toBe(1);
  });

  it('una migración que falla en el ensayo no deja nada a medias y dice cuál es', () => {
    const db = montar(sql);
    const antes = resumir(db);
    expect(() =>
      ensayarMigraciones(db, [
        { nombre: '0002_bien.sql', sql: 'CREATE TABLE primera (id INTEGER PRIMARY KEY);' },
        // La primera sentencia sale bien y la segunda falla: ninguna de las dos se queda.
        { nombre: '0003_mal.sql', sql: 'CREATE TABLE segunda (id INTEGER); INSERT INTO no_existe VALUES (1);' },
      ]),
    ).toThrow('La migración 0003_mal.sql falla en el ensayo: no such table: no_existe');
    const despues = resumir(db);
    expect(despues.segunda).toBeUndefined();
    expect(despues.primera).toBeDefined();
    expect(Object.keys(despues).filter((t) => t !== 'primera')).toEqual(Object.keys(antes));
    // Y una que rompe una relación, aunque se aplique, no pasa.
    expect(() =>
      ensayarMigraciones(montar(sql), [
        {
          nombre: '0004_rota.sql',
          sql: "INSERT INTO orden_partes (orden_id, usuario_id, fecha, horas) VALUES (999, 7, '2026-12-01', 1);",
        },
      ]),
    ).toThrow('no queda bien');
  });

  it('no hace copias de una base de datos vacía', () => {
    expect(() => empaquetar('', { nombre: 'gmao', remota: false }, clave)).toThrow('vacía');
  });
});
