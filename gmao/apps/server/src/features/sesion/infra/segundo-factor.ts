import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { cifrar, descifrar } from '../../../shared/cifrado.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { sha256, verifyPassword } from '../../../shared/crypto.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp } from '../../../shared/http.ts';
import type { SesionAbierta } from '../../../shared/user.ts';
import { datosContrasena } from '../../usuarios/infra/d1-repo.ts';
import { demasiadosFallos } from '../domain/limites.ts';
import { segundoFactorObligatorio } from '../domain/proteccion.ts';
import {
  CODIGOS_RECUPERACION,
  esCodigoRecuperacion,
  limpiarCodigo,
  nuevoCodigoRecuperacion,
  nuevoSecreto,
  pasoDelCodigo,
  uriAlta,
} from '../domain/totp.ts';
import { apuntarFallo, borrarFallos, contarFallos } from './d1-repo.ts';
import { estadoDe } from './sesion.ts';

/**
 * Segundo factor de la propia cuenta y confirmación de que se es quien se dice. Se monta en /api.
 * Ver docs/ingenieria/adr/0020-segundo-factor-y-verificacion-reciente.md.
 */
export const segundoFactor = new Hono<AppEnv>();

type C = Context<AppEnv>;
const EMISOR = 'GMAO';

interface Factor {
  secreto: string | null;
  secreto_nuevo: string | null;
  confirmado: string | null;
  ultimo_paso: number;
}

const leerFactor = (db: D1Database, id: number) =>
  db
    .prepare('SELECT secreto, secreto_nuevo, confirmado, ultimo_paso FROM segundo_factor WHERE usuario_id = ?')
    .bind(id)
    .first<Factor>();

/** Una integración no tiene sesión, así que tampoco segundo factor. */
const sesionDe = (c: C): SesionAbierta =>
  c.get('sesion') ?? fail(403, 'Esto solo lo puede hacer una persona, no una integración');

/**
 * Los códigos y contraseñas que no valen se cuentan igual que al entrar: con 5 en 15 minutos no se admite ninguno más,
 * aunque sea bueno. Va por persona, para que no se pueda probar desde varias conexiones.
 */
async function conLimite(c: C, comprobar: () => Promise<boolean>, mensaje: string): Promise<void> {
  const db = c.env.DB;
  const u = c.get('user');
  const persona = await sha256(`confirmar:${u.id}`);
  const conexion = await sha256(`ip:${c.req.header('cf-connecting-ip') ?? ''}`);
  if (demasiadosFallos(...(await contarFallos(db, persona, conexion)))) {
    await auditar(c, { accion: 'sesion.bloqueo', resultado: 'denegado', objeto: `usuario:${u.id}` }).run();
    fail(429, 'Demasiados intentos fallidos. Espera 15 minutos y vuelve a probar.');
  }
  if (!(await comprobar())) {
    await apuntarFallo(db, persona, conexion);
    await auditar(c, { accion: 'sesion.codigo_fallido', resultado: 'denegado', objeto: `usuario:${u.id}` }).run();
    fail(400, mensaje);
  }
  await borrarFallos(db, persona);
}

/**
 * ¿Vale este código de la aplicación o de recuperación? Si vale, queda gastado en la misma sentencia que lo comprueba:
 * dos peticiones a la vez con el mismo código no entran las dos.
 */
async function gastarCodigo(c: C, escrito: unknown): Promise<boolean> {
  const db = c.env.DB;
  const id = c.get('user').id;
  const codigo = limpiarCodigo(escrito);
  if (esCodigoRecuperacion(codigo)) {
    const r = await db
      .prepare('UPDATE codigos_recuperacion SET usado = ? WHERE codigo_hash = ? AND usuario_id = ? AND usado IS NULL')
      .bind(nowStamp(), await sha256(codigo), id)
      .run();
    if (!r.meta.changes) return false;
    await auditar(c, { accion: 'sesion.codigo_recuperacion', objeto: `usuario:${id}` }).run();
    return true;
  }
  const f = await leerFactor(db, id);
  if (!f?.secreto || !f.confirmado) return false;
  const paso = await pasoDelCodigo(await descifrar(c.env, f.secreto), codigo, Date.now(), f.ultimo_paso);
  if (paso === null) return false;
  const r = await db
    .prepare('UPDATE segundo_factor SET ultimo_paso = ? WHERE usuario_id = ? AND ultimo_paso < ?')
    .bind(paso, id, paso)
    .run();
  return r.meta.changes > 0;
}

async function contrasenaBuena(c: C, escrita: unknown): Promise<boolean> {
  const g = await datosContrasena(c.env.DB, c.get('user').id);
  return Boolean(g && (await verifyPassword(String(escrita ?? ''), g.password_hash, g.password_salt)));
}

/** Las sentencias que cambian los códigos de recuperación por otros nuevos, y los códigos para enseñarlos una vez. */
async function codigosNuevos(
  db: D1Database,
  id: number,
): Promise<{ codigos: string[]; sentencias: D1PreparedStatement[] }> {
  const codigos = Array.from({ length: CODIGOS_RECUPERACION }, nuevoCodigoRecuperacion);
  const resumenes = await Promise.all(codigos.map((x) => sha256(limpiarCodigo(x))));
  return {
    codigos,
    sentencias: [
      db.prepare('DELETE FROM codigos_recuperacion WHERE usuario_id = ?').bind(id),
      ...resumenes.map((h) =>
        db.prepare('INSERT INTO codigos_recuperacion (codigo_hash, usuario_id) VALUES (?, ?)').bind(h, id),
      ),
    ],
  };
}

/** Segundo paso al entrar: el código de la aplicación o uno de recuperación. */
segundoFactor.post('/entrar/segundo-factor', async (c) => {
  const s = sesionDe(c);
  const b = await readOpBody<'postEntrarSegundoFactor'>(c);
  if (estadoDe(s, c.get('user')) !== 'pendiente') fail(409, 'Esta sesión no está esperando ningún código');
  await conLimite(c, () => gastarCodigo(c, b.codigo), 'Ese código no vale o ya se ha usado');
  const ahora = nowStamp();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE sesiones SET segundo_factor = ?, verificada = ? WHERE token_hash = ?').bind(
      ahora,
      ahora,
      s.token_hash,
    ),
    auditar(c, { accion: 'sesion.segundo_factor', objeto: `usuario:${c.get('user').id}` }),
  ]);
  return reply<'postEntrarSegundoFactor'>(c, { ok: true });
});

/** Volver a confirmar la identidad para una operación sensible: con el código si tiene segundo factor; si no, con la contraseña. */
segundoFactor.post('/yo/verificar', async (c) => {
  const s = sesionDe(c);
  const b = await readOpBody<'postYoVerificar'>(c);
  if (s.factor_configurado) await conLimite(c, () => gastarCodigo(c, b.codigo), 'Ese código no vale o ya se ha usado');
  else await conLimite(c, () => contrasenaBuena(c, b.password), 'La contraseña no es correcta');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE sesiones SET verificada = ? WHERE token_hash = ?').bind(nowStamp(), s.token_hash),
    auditar(c, { accion: 'sesion.verificada', objeto: `usuario:${c.get('user').id}` }),
  ]);
  return reply<'postYoVerificar'>(c, { ok: true });
});

segundoFactor.get('/yo/segundo-factor', async (c) => {
  const s = sesionDe(c);
  const u = c.get('user');
  const db = c.env.DB;
  const [factor, quedan] = await db.batch([
    db.prepare('SELECT confirmado FROM segundo_factor WHERE usuario_id = ?').bind(u.id),
    db.prepare('SELECT COUNT(*) AS n FROM codigos_recuperacion WHERE usuario_id = ? AND usado IS NULL').bind(u.id),
  ]);
  return reply<'getYoSegundoFactor'>(c, {
    estado: estadoDe(s, u),
    obligatorio: segundoFactorObligatorio(u, u),
    desde: (factor?.results[0] as { confirmado: string | null } | undefined)?.confirmado ?? null,
    codigos_recuperacion: (quedan?.results[0] as { n: number } | undefined)?.n ?? 0,
  });
});

/**
 * Prepara un secreto nuevo, para el alta o para cambiar de móvil. El que hubiera sigue valiendo hasta confirmar el
 * nuevo. Pide la contraseña y, si ya hay segundo factor, también un código: una sesión abierta no basta.
 */
segundoFactor.post('/yo/segundo-factor/preparar', async (c) => {
  const s = sesionDe(c);
  const u = c.get('user');
  const b = await readOpBody<'postYoSegundoFactorPreparar'>(c);
  await conLimite(c, () => contrasenaBuena(c, b.password), 'La contraseña no es correcta');
  if (s.factor_configurado) await conLimite(c, () => gastarCodigo(c, b.codigo), 'Ese código no vale o ya se ha usado');
  const secreto = nuevoSecreto();
  await c.env.DB.prepare(
    `INSERT INTO segundo_factor (usuario_id, secreto_nuevo) VALUES (?, ?)
     ON CONFLICT (usuario_id) DO UPDATE SET secreto_nuevo = excluded.secreto_nuevo`,
  )
    .bind(u.id, await cifrar(c.env, secreto))
    .run();
  return reply<'postYoSegundoFactorPreparar'>(c, { secreto, uri: uriAlta(secreto, u.email, EMISOR) });
});

/** El primer código bueno activa el segundo factor, da los códigos de recuperación y cierra las demás sesiones. */
segundoFactor.post('/yo/segundo-factor/confirmar', async (c) => {
  const s = sesionDe(c);
  const u = c.get('user');
  const db = c.env.DB;
  const b = await readOpBody<'postYoSegundoFactorConfirmar'>(c);
  const f = await leerFactor(db, u.id);
  if (!f?.secreto_nuevo) fail(409, 'Primero hay que preparar el segundo factor');
  const claro = await descifrar(c.env, f.secreto_nuevo);
  let paso = 0;
  await conLimite(
    c,
    async () => {
      paso = (await pasoDelCodigo(claro, limpiarCodigo(b.codigo), Date.now(), 0)) ?? 0;
      return paso > 0;
    },
    'Ese código no vale: comprueba que la hora del móvil es la correcta',
  );
  const { codigos, sentencias } = await codigosNuevos(db, u.id);
  const ahora = nowStamp();
  await db.batch([
    db
      .prepare(
        `UPDATE segundo_factor SET secreto = secreto_nuevo, secreto_nuevo = NULL, confirmado = ?, ultimo_paso = ?
         WHERE usuario_id = ?`,
      )
      .bind(ahora, paso, u.id),
    ...sentencias,
    db.prepare('DELETE FROM sesiones WHERE usuario_id = ? AND token_hash <> ?').bind(u.id, s.token_hash),
    db
      .prepare('UPDATE sesiones SET segundo_factor = ?, verificada = ? WHERE token_hash = ?')
      .bind(ahora, ahora, s.token_hash),
    auditar(c, {
      accion: f.confirmado ? 'segundo_factor.cambio' : 'segundo_factor.alta',
      modulo: 'sesion',
      objeto: `usuario:${u.id}`,
    }),
  ]);
  return reply<'postYoSegundoFactorConfirmar'>(c, { codigos });
});

/** Códigos de recuperación nuevos: los de antes dejan de valer. */
segundoFactor.post('/yo/segundo-factor/codigos', async (c) => {
  const s = sesionDe(c);
  const u = c.get('user');
  if (!s.factor_configurado) fail(409, 'No tienes segundo factor');
  const { codigos, sentencias } = await codigosNuevos(c.env.DB, u.id);
  await c.env.DB.batch([
    ...sentencias,
    auditar(c, { accion: 'segundo_factor.codigos', modulo: 'sesion', objeto: `usuario:${u.id}` }),
  ]);
  return reply<'postYoSegundoFactorCodigos'>(c, { codigos });
});

/** Dejar de usarlo, si no es obligatorio. */
segundoFactor.delete('/yo/segundo-factor', async (c) => {
  const s = sesionDe(c);
  const u = c.get('user');
  if (segundoFactorObligatorio(u, u)) fail(403, 'Tu cuenta tiene que usar segundo factor: no se puede quitar');
  if (!s.factor_configurado) fail(409, 'No tienes segundo factor');
  await c.env.DB.batch([
    ...quitarSegundoFactor(c.env.DB, u.id),
    auditar(c, { accion: 'segundo_factor.baja', modulo: 'sesion', objeto: `usuario:${u.id}` }),
  ]);
  return reply<'deleteYoSegundoFactor'>(c, { ok: true });
});

/** Las sentencias que quitan el segundo factor de una persona y sus códigos de recuperación. */
export const quitarSegundoFactor = (db: D1Database, id: number): D1PreparedStatement[] => [
  db.prepare('DELETE FROM segundo_factor WHERE usuario_id = ?').bind(id),
  db.prepare('DELETE FROM codigos_recuperacion WHERE usuario_id = ?').bind(id),
];
