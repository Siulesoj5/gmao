#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  abrir,
  comprobarDestino,
  extraerOrganizacion,
  diferencias,
  empaquetar,
  leerClave,
  montar,
  prepararRestauracion,
  resumir,
  sentencias,
} from './copia.mjs';

const AYUDA = `Copias de seguridad del GMAO. La clave de cifrado va en la variable CLAVE_COPIAS (openssl rand -base64 32).

  npm run copia -- crear [--base gmao] [--remote] [--carpeta copias]
  npm run copia -- comprobar <archivo>
  npm run copia -- restaurar <archivo> --destino <base vacía> [--remote --confirmar <base vacía>]
                  [--entorno-destino produccion|prueba] [--organizacion <id>]

Sin --remote se trabaja con la base local. --config elige otro wrangler.toml.
Una copia de una instalación de pruebas no se restaura sobre producción. El destino es de producción con --remote y
de pruebas sin él, salvo que --entorno-destino diga otra cosa.
Con --organizacion se restaura solo esa organización (con las que dependen de ella, lo que hereda de las de arriba y los
catálogos comunes), y solo en una base de pruebas. Las personas de fuera que aparecen en sus datos quedan sin datos
personales.
Cada operación queda apuntada en «registro.jsonl», al lado de la copia. Con GMAO_API (la dirección del programa) y
GMAO_CREDENCIAL (la de una cuenta técnica que gestione los ajustes), también se informa al programa, que avisa si una
falla o si hace demasiado que no se hace ninguna.`;

const raiz = fileURLToPath(new URL('../..', import.meta.url));
const { values: op, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    base: { type: 'string', default: 'gmao' },
    carpeta: { type: 'string', default: join(raiz, 'copias') },
    config: { type: 'string', default: join(raiz, 'apps/server/wrangler.toml') },
    destino: { type: 'string' },
    confirmar: { type: 'string' },
    remote: { type: 'boolean', default: false },
    'entorno-destino': { type: 'string' },
    organizacion: { type: 'string' },
  },
});
const [orden, archivo] = positionals;
const sitio = op.remote ? '--remote' : '--local';
const wrangler = join(dirname(createRequire(import.meta.url).resolve('wrangler/package.json')), 'bin/wrangler.js');
const d1 = (/** @type {string[]} */ ...args) =>
  execFileSync(process.execPath, [wrangler, 'd1', ...args, sitio, '-y', '-c', resolve(op.config)], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 64_000_000,
    env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
  });

/** Carpeta privada para lo que Wrangler necesita en claro; se borra siempre al acabar. */
const temporal = mkdtempSync(join(tmpdir(), 'gmao-copia-'));
const exportar = (/** @type {string} */ base) => {
  const salida = join(temporal, `${base}.sql`);
  d1('export', base, '--output', salida);
  return readFileSync(salida, 'utf8');
};
const segundos = (/** @type {number} */ desde) => Math.round((Date.now() - desde) / 100) / 10;
/** Lo que se informa al programa, si está configurado: la última operación, buena o mala. */
let informe = /** @type {Record<string, unknown> | null} */ (null);
const apuntar = (/** @type {string} */ carpeta, /** @type {Record<string, unknown>} */ dato) => {
  appendFileSync(join(carpeta, 'registro.jsonl'), `${JSON.stringify({ cuando: new Date().toISOString(), ...dato })}\n`);
  informe = { ...informe, ...dato };
};

/** Informa al programa de cómo ha ido. Si no puede, lo dice, pero no cambia el resultado de la copia. */
async function informar(/** @type {Record<string, unknown>} */ dato) {
  const api = process.env.GMAO_API;
  const credencial = process.env.GMAO_CREDENCIAL;
  if (!api || !credencial) return;
  const cuerpo = {
    operacion: dato.operacion,
    resultado: dato.resultado ?? 'bien',
    copia: String(dato.copia ?? ''),
    origen: op.base,
    entorno: dato.entorno === 'prueba' ? 'prueba' : 'produccion',
    ...(typeof dato.bytes === 'number' ? { bytes: dato.bytes } : {}),
    ...(typeof dato.segundos === 'number' ? { segundos: dato.segundos } : {}),
    ...(typeof dato.horasDesdeLaCopia === 'number' ? { horas_copia: dato.horasDesdeLaCopia } : {}),
    detalle: String(dato.detalle ?? '').slice(0, 500),
  };
  try {
    const r = await fetch(new URL('/api/v1/copias/registro', api), {
      method: 'POST',
      headers: { authorization: `Bearer ${credencial}`, 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
    if (!r.ok) console.warn(`No se ha podido informar al programa (${r.status})`);
  } catch {
    console.warn('No se ha podido informar al programa: no responde');
  }
}

/** Abre la copia y falla si algo no cuadra con lo que se copió. */
function abrirBuena(/** @type {string} */ ruta, /** @type {Buffer} */ clave) {
  const copia = abrir(readFileSync(ruta), clave);
  // Lo que ya estaba mal al hacer la copia no es un fallo de la copia: se enseña, pero no impide restaurarla.
  const nuevo = copia.mal.filter((m) => !copia.manifiesto.avisos.includes(m));
  if (nuevo.length) throw new Error(`La copia no está bien:\n- ${nuevo.join('\n- ')}`);
  for (const a of copia.manifiesto.avisos) console.warn(`Aviso, ya estaba así al copiar: ${a}`);
  const { manifiesto: m } = copia;
  const total = Object.values(m.tablas).reduce((n, t) => n + t.filas, 0);
  console.log(`Copia de «${m.origen.nombre}» del ${m.creada}: ${Object.keys(m.tablas).length} tablas, ${total} filas.`);
  return copia;
}

function crear() {
  const clave = leerClave(process.env.CLAVE_COPIAS);
  const { manifiesto, archivo: datos } = empaquetar(exportar(op.base), { nombre: op.base, remota: op.remote }, clave);
  mkdirSync(op.carpeta, { recursive: true });
  const ruta = join(op.carpeta, `${op.base}-${manifiesto.creada.replace(/[:.]/g, '-')}.gmaocopia`);
  writeFileSync(ruta, datos, { mode: 0o600, flag: 'wx' });
  abrirBuena(ruta, clave);
  apuntar(op.carpeta, {
    operacion: 'crear',
    copia: basename(ruta),
    bytes: datos.length,
    entorno: manifiesto.entorno,
    avisos: manifiesto.avisos,
    resultado: 'bien',
  });
  console.log(`Guardada en ${ruta}. Llévala fuera de la cuenta de Cloudflare.`);
}

function comprobar(/** @type {string} */ ruta) {
  const t = Date.now();
  abrirBuena(ruta, leerClave(process.env.CLAVE_COPIAS));
  apuntar(dirname(ruta), { operacion: 'comprobar', copia: basename(ruta), segundos: segundos(t), resultado: 'bien' });
  console.log('Está completa y las huellas coinciden.');
}

function restaurar(/** @type {string} */ ruta) {
  const { destino } = op;
  if (!destino) throw new Error('Falta --destino: el nombre de una base de datos vacía');
  if (op.remote && op.confirmar !== destino)
    throw new Error(`Para restaurar en Cloudflare añade --confirmar ${destino}`);
  const t = Date.now();
  const { manifiesto, db } = abrirBuena(ruta, leerClave(process.env.CLAVE_COPIAS));
  informe = { operacion: 'restaurar', copia: basename(ruta), entorno: manifiesto.entorno };
  // Antes de tocar el destino: una copia de pruebas no va a producción.
  const destinoEntorno = op['entorno-destino'] ?? (op.remote ? 'produccion' : 'prueba');
  const organizacion = op.organizacion === undefined ? null : Number(op.organizacion);
  if (organizacion !== null && !(Number.isInteger(organizacion) && organizacion > 0))
    throw new Error('--organizacion es el número de la organización');
  comprobarDestino(manifiesto, /** @type {'produccion' | 'prueba'} */ (destinoEntorno), organizacion !== null);
  // Nunca encima de otra: ni se mezclan datos de dos instalaciones ni se pierde lo que hubiera.
  const consulta =
    "SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' AND substr(name, 1, 4) <> '_cf_'";
  const n = JSON.parse(d1('execute', destino, '--json', '--command', consulta))[0]?.results?.[0]?.n;
  if (n !== 0) throw new Error(`«${destino}» no está vacía: restaura en una base de datos nueva`);
  // Antes de cargar nada: si la organización no queda completa, falla aquí.
  const suelta = organizacion === null ? null : extraerOrganizacion(db, organizacion);
  prepararRestauracion(db, manifiesto.creada);
  if (suelta)
    db.prepare(
      "INSERT INTO auditoria (organizacion_id, accion, detalle) VALUES (?, 'copia.restaurada_organizacion', ?)",
    ).run(
      organizacion,
      `Solo la organización ${organizacion} y sus dependientes (${suelta.organizaciones.length} organizaciones, ${suelta.ajenas} personas de fuera sin datos personales)`,
    );
  // Lo que se restaura en pruebas queda marcado como de pruebas, para que sus copias tampoco vayan a producción.
  if (destinoEntorno === 'prueba')
    db.exec(
      "INSERT INTO ajustes (clave, valor) VALUES ('entorno', 'prueba') ON CONFLICT (clave) DO UPDATE SET valor = 'prueba'",
    );
  const sql = join(temporal, 'restaurar.sql');
  writeFileSync(sql, [...sentencias(db)].join('\n'), { mode: 0o600 });
  d1('execute', destino, '--file', sql);
  const mal = diferencias(resumir(db), resumir(montar(exportar(destino))));
  const dato = {
    operacion: 'restaurar',
    copia: basename(ruta),
    destino,
    remota: op.remote,
    segundos: segundos(t),
    horasDesdeLaCopia: Math.round((t - Date.parse(manifiesto.creada)) / 36_000) / 100,
    entorno: manifiesto.entorno,
    resultado: mal.length ? 'mal' : 'bien',
    detalle: mal.length
      ? `Lo restaurado no es igual: ${mal.length} diferencias`
      : suelta
        ? `Solo la organización ${organizacion}`
        : '',
  };
  apuntar(dirname(ruta), dato);
  if (mal.length) throw new Error(`Lo restaurado no es igual que la copia; no lo uses:\n- ${mal.join('\n- ')}`);
  console.log(
    `Restaurada y comprobada en «${destino}» en ${dato.segundos} s${suelta ? `, solo la organización ${organizacion}` : ''}. Las sesiones y las integraciones están cerradas.`,
  );
}

try {
  if (orden === 'crear') crear();
  else if (orden === 'comprobar' && archivo) comprobar(resolve(archivo));
  else if (orden === 'restaurar' && archivo) restaurar(resolve(archivo));
  else console.log(AYUDA);
} catch (e) {
  const texto = e instanceof Error ? e.message : String(e);
  console.error(texto);
  process.exitCode = 1;
  if (['crear', 'comprobar', 'restaurar'].includes(orden ?? ''))
    informe = { operacion: orden, ...informe, resultado: 'mal', detalle: texto };
} finally {
  rmSync(temporal, { recursive: true, force: true });
}
if (informe) await informar(informe);
