import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { reply } from '../../../shared/contract.ts';
import { verifyPassword } from '../../../shared/crypto.ts';
import { fail } from '../../../shared/errors.ts';
import { readBody } from '../../../shared/http.ts';
import { strongPassword } from '../domain/credenciales.ts';
import { ROL_NOMBRES } from '../domain/roles.ts';
import { soloLecturaPorDerecho } from '../../derechos/domain/reglas.ts';
import type { EstadoSegundoFactor } from '../../sesion/domain/proteccion.ts';
import { estadoDe } from '../../sesion/infra/sesion.ts';
import { comprobarPreferencias, leerPreferencias } from '../../identidad/domain/reglas.ts';
import { soloLectura } from '../../organizaciones/domain/estados.ts';
import { NOMBRES_MODULOS } from '../../organizaciones/domain/herencia.ts';
import { interfazPara } from '../../organizaciones/infra/interfaz.ts';
import { cambiarContrasena, datosContrasena } from './d1-repo.ts';

/** La propia cuenta: quién soy, qué puedo hacer y cambiar mi contraseña. Se monta en /api. */
export const yo = new Hono<AppEnv>();

yo.get('/yo', async (c) => {
  const u = c.get('user');
  const fila = await c.env.DB.prepare('SELECT preferencias FROM usuarios WHERE id = ?')
    .bind(u.id)
    .first<{ preferencias: string }>();
  // La personalización de la interfaz de su organización y de las de arriba, para su perfil (ADR 0202).
  const cadenaIds = u.org
    ? (
        await c.env.DB.prepare(
          `WITH RECURSIVE c (id, padre_id, n) AS (
             SELECT id, padre_id, 0 FROM organizaciones WHERE id = ?
             UNION ALL SELECT o.id, o.padre_id, c.n + 1 FROM organizaciones o JOIN c ON o.id = c.padre_id)
           SELECT id FROM c ORDER BY n`,
        )
          .bind(u.org.id)
          .all<{ id: number }>()
      ).results.map((x) => x.id)
    : [];
  const interfaz = await interfazPara(c.env.DB, cadenaIds, u.rol_aqui);
  return reply<'getYo'>(c, {
    id: u.id,
    nombre: u.nombre,
    email: u.email,
    rol: u.rol,
    rol_nombre: ROL_NOMBRES[u.rol],
    especialidad: u.especialidad,
    permisos: u.permisos,
    debe_cambiar_contrasena: u.debe_cambiar_contrasena,
    segundo_factor: segundoFactorDe(c),
    viendo_por: u.viendo_por ?? null,
    organizacion: u.org
      ? {
          ...u.org,
          solo_lectura:
            soloLectura(u.org.estado) || (u.soporte && !u.soporte_escritura) || soloLecturaPorDerecho(u.derecho),
        }
      : null,
    organizaciones: u.organizaciones,
    modulos: NOMBRES_MODULOS.filter((m) => u.modulos[m]),
    soporte: u.soporte,
    emergencia: { designada: u.emergencia.designada, hasta: u.emergencia.hasta },
    activos_limitados: u.activos !== null,
    rol_aqui: u.rol_aqui,
    preferencias: leerPreferencias(fila?.preferencias),
    interfaz,
    derecho: {
      estado: u.derecho.estado,
      modalidad: u.derecho.modalidad,
      ficticia: u.derecho.ficticia,
      hasta: u.derecho.hasta,
      fin_gracia: u.derecho.fin_gracia,
    },
  });
});

/** En la «vista de usuario» no se pide nada: la sesión es la de quien mira, que ya ha entrado del todo. */
function segundoFactorDe(c: Context<AppEnv>): EstadoSegundoFactor {
  const s = c.get('sesion');
  return s && !c.get('viewer') ? estadoDe(s, c.get('user')) : 'no_usa';
}

/** Preferencias de presentación (idioma, tema, densidad). Solo las permitidas: ninguna toca la seguridad. */
yo.put('/yo/preferencias', async (c) => {
  const u = c.get('user');
  const nuevas = comprobarPreferencias(await readBody(c));
  const fila = await c.env.DB.prepare('SELECT preferencias FROM usuarios WHERE id = ?')
    .bind(u.id)
    .first<{ preferencias: string }>();
  const todas = { ...leerPreferencias(fila?.preferencias), ...nuevas };
  await c.env.DB.prepare('UPDATE usuarios SET preferencias = ? WHERE id = ?').bind(JSON.stringify(todas), u.id).run();
  return reply<'putYoPreferencias'>(c, todas);
});

/** Con la contraseña temporal no se pide la actual; si no, sí. Las demás sesiones abiertas se cierran. */
yo.post('/yo/contrasena', async (c) => {
  const u = c.get('user');
  const b = await readBody<{ password: string; actual?: string }>(c);
  if (!u.debe_cambiar_contrasena) {
    const guardada = await datosContrasena(c.env.DB, u.id);
    const ok =
      guardada && (await verifyPassword(String(b.actual ?? ''), guardada.password_hash, guardada.password_salt));
    if (!ok) fail(400, 'La contraseña actual no es correcta');
  }
  await cambiarContrasena(c.env.DB, u.id, strongPassword(b.password, u), c.get('sesion')?.token_hash ?? '');
  return reply<'postYoContrasena'>(c, { ok: true });
});
