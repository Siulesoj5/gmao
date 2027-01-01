import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync, gzipSync } from 'node:zlib';

/**
 * Copias de seguridad: hacer una con la base de datos entera, cifrarla, comprobarla y prepararla para restaurarla. Aquí
 * no se llama a Cloudflare: eso lo hace `cli.mjs`. Ver docs/ingenieria/adr/0025-copias-de-seguridad.md.
 */

const MARCA = Buffer.from('GMAOCOPIA1\n');
const IV = 12;
const SELLO = 16;
/** D1 no admite sentencias de más de 100 kB: lo que no cabe se escribe a trozos. */
export const SENTENCIA_MAXIMA = 90_000;
const TROZO = 20_000;

const id = (/** @type {string} */ n) => `"${n.replaceAll('"', '""')}"`;
const literal = (/** @type {string} */ t) => `'${t.replaceAll("'", "''")}'`;
/** @type {(db: DatabaseSync, sql: string) => any[]} */
const filas = (db, sql) => db.prepare(sql).all();

/** La clave de cifrado: 32 bytes en base64 (`openssl rand -base64 32`). */
export function leerClave(/** @type {string | undefined} */ texto) {
  const clave = Buffer.from(texto ?? '', 'base64');
  if (clave.length !== 32) throw new Error('CLAVE_COPIAS tiene que ser una clave de 32 bytes en base64');
  return clave;
}

/** Monta el volcado SQL en memoria, para mirarlo sin tocar ninguna base de datos. */
export function montar(/** @type {string} */ sql) {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(sql);
  return db;
}

const tablasDe = (/** @type {DatabaseSync} */ db) =>
  filas(
    db,
    `SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'
     AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' ORDER BY rowid`,
  );
const columnasDe = (/** @type {DatabaseSync} */ db, /** @type {string} */ tabla) =>
  filas(db, `PRAGMA table_info(${id(tabla)})`);

/** Cada tabla con sus filas y su huella, que no depende del orden en que estén guardadas. */
export function resumir(/** @type {DatabaseSync} */ db) {
  /** @type {Record<string, { filas: number, huella: string }>} */
  const tablas = {};
  for (const { name } of tablasDe(db)) {
    const fila = columnasDe(db, name)
      .map((c) => `quote(${id(c.name)})`)
      .join(" || ',' || ");
    const huellas = filas(db, `SELECT ${fila} AS f FROM ${id(name)}`)
      .map((r) => createHash('sha256').update(r.f).digest('hex'))
      .sort();
    tablas[name] = { filas: huellas.length, huella: createHash('sha256').update(huellas.join('\n')).digest('hex') };
  }
  return tablas;
}

/** Lo que está mal dentro de la base de datos: el archivo, las relaciones y las huellas de las fotos y documentos. */
export function revisar(/** @type {DatabaseSync} */ db) {
  const mal = [];
  for (const r of filas(db, 'PRAGMA integrity_check'))
    if (r.integrity_check !== 'ok') mal.push(`Base de datos dañada: ${r.integrity_check}`);
  for (const r of filas(db, 'PRAGMA foreign_key_check'))
    mal.push(`Una fila de ${r.table} apunta a otra de ${r.parent} que no está`);
  if (columnasDe(db, 'adjuntos').some((c) => c.name === 'huella'))
    for (const a of filas(db, 'SELECT id, datos, huella FROM adjuntos WHERE huella IS NOT NULL'))
      if (createHash('sha256').update(a.datos).digest('hex') !== a.huella)
        mal.push(`El archivo ${a.id} no coincide con el que se subió`);
  return mal;
}

/** En qué se diferencian dos resúmenes; vacío si son iguales. */
export function diferencias(
  /** @type {ReturnType<typeof resumir>} */ esperado,
  /** @type {ReturnType<typeof resumir>} */ hay,
) {
  const mal = [];
  for (const t of new Set([...Object.keys(esperado), ...Object.keys(hay)])) {
    const [e, h] = [esperado[t], hay[t]];
    if (!e || !h) mal.push(`${t}: ${e ? 'falta' : 'sobra'} la tabla`);
    else if (e.filas !== h.filas) mal.push(`${t}: hay ${h.filas} filas y tenía que haber ${e.filas}`);
    else if (e.huella !== h.huella) mal.push(`${t}: el contenido no es el mismo`);
  }
  return mal;
}

/** Hace la copia cifrada de un volcado. Falla si el volcado ya está mal: una copia mala da una seguridad falsa. */
export function empaquetar(
  /** @type {string} */ sql,
  /** @type {{ nombre: string, remota: boolean }} */ origen,
  /** @type {Buffer} */ clave,
  creada = new Date(),
) {
  const db = montar(sql);
  const tablas = resumir(db);
  if (!Object.keys(tablas).length) throw new Error('La base de datos está vacía: no hay nada que copiar');
  const mal = revisar(db);
  const migracion = tablas.d1_migrations
    ? (filas(db, 'SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1')[0]?.name ?? null)
    : null;
  const entorno = entornoDe(db);
  db.close();
  const manifiesto = { formato: 1, creada: creada.toISOString(), origen, entorno, migracion, avisos: mal, tablas };
  const iv = randomBytes(IV);
  const cifra = createCipheriv('aes-256-gcm', clave, iv);
  cifra.setAAD(MARCA);
  const cuerpo = Buffer.concat([cifra.update(gzipSync(JSON.stringify({ manifiesto, sql }))), cifra.final()]);
  return { manifiesto, archivo: Buffer.concat([MARCA, iv, cifra.getAuthTag(), cuerpo]) };
}

/**
 * Si la instalación es de pruebas o de producción. Lo dice el ajuste «entorno» de la propia base de datos: con el valor
 * «prueba» es de pruebas; sin él, de producción, que es lo prudente.
 */
export function entornoDe(/** @type {DatabaseSync} */ db) {
  const hay = tablasDe(db).some((t) => t.name === 'ajustes');
  const fila = hay ? filas(db, "SELECT valor FROM ajustes WHERE clave = 'entorno'")[0] : undefined;
  return fila?.valor === 'prueba' ? 'prueba' : 'produccion';
}

/**
 * Una copia de pruebas nunca se restaura sobre producción: se comprueba antes de tocar el destino. Las copias de antes
 * de guardar el entorno se tienen por de producción. Una organización suelta (`suelta`) solo va a pruebas.
 */
export function comprobarDestino(
  /** @type {{ entorno?: string }} */ manifiesto,
  /** @type {'produccion' | 'prueba'} */ destino,
  suelta = false,
) {
  if (destino !== 'produccion' && destino !== 'prueba')
    throw new Error('El entorno de destino es «produccion» o «prueba»');
  // Una organización suelta es para mirarla o sacar datos a mano: nunca se pone en una base de producción.
  if (suelta && destino !== 'prueba')
    throw new Error('Una organización suelta solo se restaura en una base de pruebas (--entorno-destino prueba)');
  if ((manifiesto.entorno ?? 'produccion') === 'prueba' && destino === 'produccion')
    throw new Error('Esta copia es de una instalación de pruebas: no se restaura sobre producción');
}

/** Abre una copia y comprueba que es la que se hizo, tabla a tabla. */
export function abrir(/** @type {Buffer} */ archivo, /** @type {Buffer} */ clave) {
  if (!archivo.subarray(0, MARCA.length).equals(MARCA)) throw new Error('Ese archivo no es una copia del GMAO');
  const iv = archivo.subarray(MARCA.length, MARCA.length + IV);
  const sello = archivo.subarray(MARCA.length + IV, MARCA.length + IV + SELLO);
  let claro;
  try {
    const cifra = createDecipheriv('aes-256-gcm', clave, iv, { authTagLength: SELLO });
    cifra.setAAD(MARCA);
    cifra.setAuthTag(sello);
    claro = Buffer.concat([cifra.update(archivo.subarray(MARCA.length + IV + SELLO)), cifra.final()]);
  } catch {
    throw new Error('No se puede abrir la copia: la clave no es la suya o el archivo está dañado');
  }
  /** @type {{ manifiesto: ReturnType<typeof empaquetar>['manifiesto'], sql: string }} */
  const { manifiesto, sql } = JSON.parse(gunzipSync(claro).toString('utf8'));
  const db = montar(sql);
  const mal = [...diferencias(manifiesto.tablas, resumir(db)), ...revisar(db)];
  return { manifiesto, db, mal };
}

/**
 * Lo que una organización necesita de sus antecesoras para funcionar igual: la configuración que hereda, sus derechos y
 * quién la administra desde arriba. El resto de datos de las antecesoras no se lleva.
 */
const HEREDADO = new Set([
  'organizacion_modulos',
  'organizacion_ajustes',
  'configuracion_versiones',
  'configuracion_cambios',
  'plantillas_configuracion',
  'derechos_uso',
  'cuotas',
  'politicas_retencion',
  'roles_propios',
  'restricciones_campo',
  'maestro_fichas',
  'criticidad_metodos',
  'calendarios',
  'politicas_atencion',
  'administradores',
]);
/** Lo propio de cada persona, que no se lleva de las que son de otra organización. */
const PERSONALES = [
  'notificaciones',
  'sesiones',
  'segundo_factor',
  'codigos_recuperacion',
  'usuario_habilitaciones',
  'usuario_activos',
  'intentos_fallidos',
];
/** Los archivos adjuntos apuntan a su ficha sin clave ajena: cada tipo con su tabla. */
export const ADJUNTOS = {
  orden: 'ordenes',
  activo: 'activos',
  revision: 'documento_revisiones',
  control: 'controles',
  no_conformidad: 'no_conformidades',
  auditoria: 'calidad_auditorias',
  calibracion: 'instrumento_actuaciones',
  proyecto: 'proyectos_mejora',
  diagnostico: 'diagnosticos',
  habilitacion: 'usuario_habilitaciones',
};

/**
 * Deja en la base de datos (una copia abierta en memoria) solo una organización con sus dependientes: sus datos, la
 * configuración que hereda de las de arriba y los catálogos comunes. Lo que apunta a otra organización se quita, o se
 * deja vacío si la referencia es opcional. Las personas de fuera que aparecen en lo que queda (quien hizo un trabajo o
 * lo aprobó) se dejan sin datos personales y de baja. Al final todas las relaciones tienen que cuadrar; si no, falla.
 */
export function extraerOrganizacion(/** @type {DatabaseSync} */ db, /** @type {number} */ organizacion) {
  const uno = (/** @type {string} */ sql, /** @type {any[]} */ ...p) => db.prepare(sql).all(...p);
  if (!uno('SELECT id FROM organizaciones WHERE id = ?', organizacion).length)
    throw new Error(`La copia no tiene la organización ${organizacion}`);
  const ids = (/** @type {string} */ sql) => uno(sql, organizacion).map((r) => Number(r.id));
  const rama =
    ids(`WITH RECURSIVE r(id) AS (SELECT ? UNION SELECT o.id FROM organizaciones o JOIN r ON o.padre_id = r.id)
    SELECT id FROM r`);
  const arriba = ids(`WITH RECURSIVE r(id) AS (SELECT padre_id FROM organizaciones WHERE id = ?
    UNION SELECT o.padre_id FROM organizaciones o JOIN r ON o.id = r.id) SELECT id FROM r WHERE id IS NOT NULL`);
  const conservadas = [...rama, ...arriba];
  const lista = (/** @type {number[]} */ v) => v.join(', ');
  // Los disparadores impiden borrar la auditoría y otros registros: se quitan mientras tanto y se vuelven a poner.
  const disparadores = uno("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND sql IS NOT NULL");
  for (const t of disparadores) db.exec(`DROP TRIGGER ${id(t.name)}`);
  let quitadas = 0;
  const hacer = (/** @type {string} */ sql) => {
    quitadas += Number(db.prepare(sql).run().changes);
  };
  const tablas = tablasDe(db).map((t) => String(t.name));
  for (const t of tablas) {
    if (t === 'usuarios' || t === 'organizaciones') continue;
    if (!columnasDe(db, t).some((c) => c.name === 'organizacion_id')) continue;
    const valen = HEREDADO.has(t) ? conservadas : rama;
    hacer(
      `DELETE FROM ${id(t)} WHERE organizacion_id NOT IN (${lista(valen)})${t === 'auditoria' ? ' OR organizacion_id IS NULL' : ''}`,
    );
  }
  db.exec(`UPDATE organizaciones SET origen_id = NULL WHERE origen_id NOT IN (${lista(conservadas)})`);
  hacer(`DELETE FROM organizaciones WHERE id NOT IN (${lista(conservadas)})`);
  const claves = tablas.flatMap((t) => {
    const obligatorias = new Set(
      columnasDe(db, t)
        .filter((c) => c.notnull)
        .map((c) => c.name),
    );
    return uno(`PRAGMA foreign_key_list(${id(t)})`).map((f) => ({
      tabla: t,
      columna: String(f.from),
      padre: String(f.table),
      destino: String(f.to ?? 'id'),
      obligatoria: obligatorias.has(f.from),
    }));
  });
  /** Quita (o deja vacío) lo que apunta a filas que ya no están, hasta que no quede nada. */
  const limpiar = (/** @type {boolean} */ conPersonas) => {
    for (let vuelta = 0; vuelta < 50; vuelta++) {
      const antes = quitadas;
      let vaciadas = 0;
      for (const k of claves) {
        if (!conPersonas && k.padre === 'usuarios') continue;
        const huerfana = `${id(k.columna)} IS NOT NULL AND ${id(k.columna)} NOT IN (SELECT ${id(k.destino)} FROM ${id(k.padre)})`;
        if (k.obligatoria) hacer(`DELETE FROM ${id(k.tabla)} WHERE ${huerfana}`);
        else
          vaciadas += Number(
            db.prepare(`UPDATE ${id(k.tabla)} SET ${id(k.columna)} = NULL WHERE ${huerfana}`).run().changes,
          );
      }
      for (const [entidad, tabla] of Object.entries(ADJUNTOS))
        if (tablas.includes('adjuntos') && tablas.includes(tabla))
          hacer(
            `DELETE FROM adjuntos WHERE entidad = '${entidad}' AND entidad_id NOT IN (SELECT id FROM ${id(tabla)})`,
          );
      if (quitadas === antes && !vaciadas) return;
    }
    throw new Error('No se ha podido separar la organización: las relaciones no terminan de cuadrar');
  };
  limpiar(false);
  // Personas: las de la organización, las que tienen relación con ella y las que aparecen en lo que queda.
  const deFuera = `organizacion_id NOT IN (${lista(rama)})
    AND id NOT IN (SELECT usuario_id FROM relaciones WHERE organizacion_id IN (${lista(rama)}))`;
  const citadas = claves
    .filter((k) => k.padre === 'usuarios' && k.tabla !== 'usuarios')
    .map((k) => `SELECT ${id(k.columna)} FROM ${id(k.tabla)} WHERE ${id(k.columna)} IS NOT NULL`);
  hacer(`DELETE FROM usuarios WHERE ${deFuera}${citadas.length ? ` AND id NOT IN (${citadas.join(' UNION ')})` : ''}`);
  // De las de fuera no se lleva nada suyo: ni avisos, ni segundo factor, ni habilitaciones.
  const fuera = uno(`SELECT id FROM usuarios WHERE ${deFuera}`).map((r) => Number(r.id));
  if (fuera.length)
    for (const t of PERSONALES)
      if (tablas.includes(t) && columnasDe(db, t).some((c) => c.name === 'usuario_id'))
        hacer(`DELETE FROM ${id(t)} WHERE usuario_id IN (${lista(fuera)})`);
  const ajenas = Number(
    db
      .prepare(
        `UPDATE usuarios SET nombre = 'Persona de otra organización', email = 'persona-' || id || '@otra-organizacion.invalid',
           telefono = '', puesto = '', notas = '', password_hash = '', password_salt = '', estado_cuenta = 'baja',
           activo = 0, organizacion_id = ${organizacion}, responsable_id = NULL WHERE ${deFuera}`,
      )
      .run().changes,
  );
  limpiar(true);
  for (const t of disparadores) db.exec(t.sql);
  const mal = revisar(db);
  if (mal.length) throw new Error(`La organización no queda completa: ${mal.slice(0, 5).join('; ')}`);
  return { organizaciones: conservadas, quitadas, ajenas };
}

/** Las migraciones que faltan por aplicar, en orden. */
export function pendientes(/** @type {readonly string[]} */ archivos, /** @type {readonly string[]} */ aplicadas) {
  const hechas = new Set(aplicadas);
  return [...archivos].sort().filter((m) => !hechas.has(m));
}

/** Las migraciones aplicadas en una copia abierta (la tabla de Wrangler), o ninguna si no la tiene. */
export function migracionesDe(/** @type {DatabaseSync} */ db) {
  if (!tablasDe(db).some((t) => t.name === 'd1_migrations')) return [];
  return filas(db, 'SELECT name FROM d1_migrations ORDER BY id').map((r) => String(r.name));
}

/**
 * Ensaya las migraciones sobre una copia en memoria, antes de tocar la base de datos real: cada una en su propio punto
 * de guardado, para que una que falle no deje nada a medias, y al final todo tiene que quedar sano y con las relaciones
 * bien. Falla diciendo cuál y por qué.
 */
export function ensayarMigraciones(
  /** @type {DatabaseSync} */ db,
  /** @type {readonly { nombre: string, sql: string }[]} */ migraciones,
) {
  for (const m of migraciones) {
    db.exec('SAVEPOINT ensayo');
    try {
      db.exec(m.sql);
      db.exec('RELEASE ensayo');
    } catch (e) {
      db.exec('ROLLBACK TO ensayo');
      db.exec('RELEASE ensayo');
      throw new Error(`La migración ${m.nombre} falla en el ensayo: ${e instanceof Error ? e.message : e}`, {
        cause: e,
      });
    }
  }
  const mal = revisar(db);
  if (mal.length) throw new Error(`Después de las migraciones la base no queda bien: ${mal.slice(0, 5).join('; ')}`);
  return resumir(db);
}

/**
 * Deja la base de datos lista para abrirla en otro sitio: nadie sigue dentro con una sesión de antes y las integraciones
 * no vuelven a funcionar solas. Queda apuntado en el registro de actividad.
 */
export function prepararRestauracion(/** @type {DatabaseSync} */ db, /** @type {string} */ creada, ahora = new Date()) {
  const sello = ahora.toISOString().slice(0, 19).replace('T', ' ');
  const hay = new Set(tablasDe(db).map((t) => t.name));
  for (const t of ['sesiones', 'claves_peticion']) if (hay.has(t)) db.exec(`DELETE FROM ${t}`);
  if (hay.has('credenciales_tecnicas'))
    db.prepare('UPDATE credenciales_tecnicas SET revocada = ? WHERE revocada IS NULL').run(sello);
  if (hay.has('auditoria'))
    db.prepare("INSERT INTO auditoria (accion, detalle, creado) VALUES ('copia.restaurada', ?, ?)").run(
      `Copia del ${creada}`,
      sello,
    );
}

const partir = (/** @type {string} */ t) => {
  const trozos = [];
  for (let i = 0; i < t.length;) {
    let fin = Math.min(i + TROZO, t.length);
    // No se corta entre las dos mitades de un carácter.
    if (fin < t.length && /[\uD800-\uDBFF]/.test(t[fin - 1] ?? '')) fin--;
    trozos.push(literal(t.slice(i, fin)));
    i = fin;
  }
  return trozos;
};

/** La base de datos en sentencias SQL que D1 admite. Los índices y los disparadores van al final. */
export function* sentencias(/** @type {DatabaseSync} */ db) {
  yield 'PRAGMA defer_foreign_keys = TRUE;';
  const tablas = tablasDe(db);
  for (const t of tablas) yield `${t.sql};`;
  for (const { name } of tablas) {
    const columnas = columnasDe(db, name);
    const nombres = columnas.map((c) => id(c.name)).join(', ');
    const clave = columnas.filter((c) => c.pk);
    const citada = columnas.map((c, i) => `quote(${id(c.name)}) AS q${i}, typeof(${id(c.name)}) AS t${i}`);
    for (const r of filas(db, `SELECT ${citada.join(', ')} FROM ${id(name)}`)) {
      const valores = columnas.map((_, i) => /** @type {string} */ (r[`q${i}`]));
      const despues = [];
      if (Buffer.byteLength(valores.join()) > SENTENCIA_MAXIMA - nombres.length - 200) {
        if (!clave.length) throw new Error(`${name} tiene una fila demasiado grande y no tiene clave`);
        const donde = clave.map((c) => `${id(c.name)} = ${valores[columnas.indexOf(c)]}`).join(' AND ');
        for (const [i, c] of columnas.entries()) {
          const v = valores[i] ?? 'NULL';
          if (v.length <= TROZO || c.pk) continue;
          const bytes = r[`t${i}`] === 'blob';
          const trozos = bytes
            ? (v.slice(2, -1).match(new RegExp(`.{1,${TROZO * 4}}`, 'g')) ?? []).map((h) => `X'${h}'`)
            : partir(v.slice(1, -1).replaceAll("''", "'"));
          valores[i] = bytes ? "X''" : "''";
          for (const t of trozos)
            despues.push(
              `UPDATE ${id(name)} SET ${id(c.name)} = ${bytes ? `CAST(${id(c.name)} || ${t} AS BLOB)` : `${id(c.name)} || ${t}`} WHERE ${donde};`,
            );
        }
      }
      yield `INSERT INTO ${id(name)} (${nombres}) VALUES (${valores.join(', ')});`;
      yield* despues;
    }
  }
  if (filas(db, "SELECT 1 FROM sqlite_master WHERE name = 'sqlite_sequence'").length) {
    yield 'DELETE FROM sqlite_sequence;';
    for (const s of filas(db, 'SELECT name, seq FROM sqlite_sequence'))
      yield `INSERT INTO sqlite_sequence (name, seq) VALUES (${literal(s.name)}, ${s.seq});`;
  }
  for (const o of filas(
    db,
    "SELECT sql FROM sqlite_master WHERE type IN ('index', 'view', 'trigger') AND sql IS NOT NULL ORDER BY type = 'trigger', rowid",
  ))
    yield `${o.sql};`;
}
