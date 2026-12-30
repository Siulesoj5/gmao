import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { sha256 } from '../../../shared/crypto.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { type Despachar, pedirComo } from '../../../shared/subpeticion.ts';
import { permisosDe, type Rol } from '../../usuarios/domain/roles.ts';
import {
  type ClaveConector,
  comprobarCambioEstado,
  comprobarCampos,
  comprobarClave,
  comprobarEvento,
  CONECTORES,
  esConector,
  ESTADOS_INTEGRACION,
  type EstadoIntegracion,
  permisosQueFaltan,
  prioridadDeAlarma,
  type Valor,
} from '../domain/conectores.ts';

type C = Context<AppEnv>;

interface FilaIntegracion {
  id: number;
  organizacion_id: number;
  conector: ClaveConector;
  version: number;
  nombre: string;
  cuenta_id: number;
  configuracion: string;
  estado: EstadoIntegracion;
}

interface Efecto {
  estado: 'hecho' | 'sin_efecto' | 'error';
  resultado: string;
  error: string;
}

/**
 * Integraciones de la organización (ADR 0046): el catálogo de conectores, activarlos con una cuenta técnica, pausarlos
 * o revocarlos, y los eventos que mandan los sistemas de fuera. Un evento hace lo suyo con la ruta de siempre, como su
 * cuenta técnica: valen sus permisos y las reglas de la ruta. La misma clave es el mismo evento: si llega otra vez, se
 * cuenta el intento y se devuelve lo que pasó, sin repetirlo. Se monta en /api/integraciones.
 */
export function crearIntegraciones(despachar: Despachar) {
  const integraciones = new Hono<AppEnv>();

  integraciones.get('/catalogo', (c) => {
    requirePermiso(c, 'usuarios.gestionar');
    return reply<'getIntegracionesCatalogo'>(
      c,
      Object.entries(CONECTORES).map(([clave, k]) => ({
        clave: clave as ClaveConector,
        nombre: k.nombre,
        descripcion: k.descripcion,
        canal: k.canal,
        version: k.version,
        permisos: [...k.permisos],
        configuracion: Object.entries(k.configuracion).map(([campo, x]) => ({ campo, ...x })),
        eventos: Object.entries(k.eventos).map(([tipo, e]) => ({
          tipo,
          nombre: e.nombre,
          datos: Object.entries(e.datos).map(([campo, x]) => ({ campo, ...x })),
        })),
      })),
    );
  });

  /** Las integraciones de la organización en la que se trabaja, con lo que han recibido en los últimos 7 días. */
  integraciones.get('/', async (c) => {
    requirePermiso(c, 'usuarios.gestionar');
    const { results } = await c.env.DB.prepare(
      `SELECT i.id, i.conector, i.version, i.nombre, i.cuenta_id, u.nombre AS cuenta, i.configuracion, i.estado,
         i.estado_desde, i.creada, p.nombre AS creada_por,
         (SELECT COUNT(*) FROM integracion_eventos e WHERE e.integracion_id = i.id
            AND e.recibido >= datetime('now', '-7 days')) AS eventos,
         (SELECT COUNT(*) FROM integracion_eventos e WHERE e.integracion_id = i.id AND e.estado = 'error'
            AND e.recibido >= datetime('now', '-7 days')) AS errores,
         (SELECT MAX(e.ultimo_intento) FROM integracion_eventos e WHERE e.integracion_id = i.id) AS ultimo_evento
       FROM integraciones i JOIN usuarios u ON u.id = i.cuenta_id LEFT JOIN usuarios p ON p.id = i.creada_por
       WHERE i.organizacion_id = ? ORDER BY i.estado = 'revocada', i.nombre`,
    )
      .bind(orgDe(c.get('user')))
      .all<FilaIntegracion & Record<string, unknown>>();
    return reply<'getIntegraciones'>(
      c,
      results.map(
        (r) =>
          ({
            ...r,
            configuracion: JSON.parse(r.configuracion) as Record<string, Valor>,
            nombre_conector: esConector(r.conector) ? CONECTORES[r.conector].nombre : r.conector,
          }) as never,
      ),
    );
  });

  /**
   * Activa un conector en la organización con una de sus cuentas técnicas. La cuenta tiene que tener los permisos que
   * pide el conector; si tiene más, se avisa (permisos mínimos).
   */
  integraciones.post('/', async (c) => {
    requirePermiso(c, 'usuarios.gestionar');
    const db = c.env.DB;
    const u = c.get('user');
    const org = orgDe(u);
    const b = await readOpBody<'postIntegraciones'>(c);
    const conector = esConector(b.conector) ? b.conector : fail(400, 'Ese conector no está en el catálogo');
    const k = CONECTORES[conector];
    const nombre = text(b.nombre, 'el nombre', 80);
    const cuentaId = optionalId(b.cuenta_id, 'Cuenta técnica') ?? fail(400, 'Elige la cuenta técnica');
    const configuracion = comprobarCampos(k.configuracion, b.configuracion, 'Configuración');
    const cuenta = await db
      .prepare(
        `SELECT id, rol FROM usuarios WHERE id = ? AND organizacion_id = ? AND tecnica = 1 AND estado_cuenta = 'activa'`,
      )
      .bind(cuentaId, org)
      .first<{ id: number; rol: Rol }>();
    if (!cuenta) fail(400, 'La cuenta técnica tiene que ser una activa de esta organización');
    const tiene = permisosDe(cuenta.rol);
    const faltan = permisosQueFaltan(conector, tiene);
    if (faltan.length) fail(400, `A la cuenta técnica le faltan permisos para este conector: ${faltan.join(', ')}`);
    const usada = await db
      .prepare("SELECT 1 FROM integraciones WHERE cuenta_id = ? AND estado <> 'revocada'")
      .bind(cuentaId)
      .first();
    if (usada) fail(409, 'Esa cuenta técnica ya sirve a otra integración: usa una para cada una');
    const [fila] = await db.batch([
      db
        .prepare(
          `INSERT INTO integraciones (organizacion_id, conector, version, nombre, cuenta_id, configuracion, creada_por)
           VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
        )
        .bind(org, conector, k.version, nombre, cuentaId, JSON.stringify(configuracion), u.id),
      auditar(c, {
        accion: 'integracion.alta',
        modulo: 'integraciones',
        objeto: `usuario:${cuentaId}`,
        detalle: `${k.nombre} (versión ${k.version}): «${nombre}»`,
      }),
    ]);
    const id = Number((fila?.results?.[0] as { id?: number } | undefined)?.id);
    const sobran = tiene.filter((p) => !(k.permisos as readonly string[]).includes(p));
    return reply<'postIntegraciones'>(c, { id, permisos_de_mas: sobran }, 201);
  });

  /**
   * Pausa, reanuda o revoca. Pausada, sus eventos se rechazan (y el sistema de fuera los puede volver a enviar);
   * revocada, además, su credencial deja de valer y su cuenta técnica se suspende: no puede hacer nada más.
   */
  integraciones.post('/:id/estado', async (c) => {
    requirePermiso(c, 'usuarios.gestionar');
    const db = c.env.DB;
    const i = await deLaOrganizacion(c);
    const b = await readOpBody<'postIntegracionesByIdEstado'>(c);
    const estado = oneOf(b.estado, ESTADOS_INTEGRACION, 'Estado');
    comprobarCambioEstado(i.estado, estado);
    const motivo = optionalText(b.motivo, 300);
    if (estado !== 'activa' && !motivo) fail(400, 'Di por qué se pausa o se revoca');
    const ahora = nowStamp();
    const stmts = [
      db.prepare('UPDATE integraciones SET estado = ?, estado_desde = ? WHERE id = ?').bind(estado, ahora, i.id),
      auditar(c, {
        accion: 'integracion.estado',
        modulo: 'integraciones',
        objeto: `usuario:${i.cuenta_id}`,
        detalle: `«${i.nombre}»: ${i.estado} → ${estado}`,
        motivo,
      }),
    ];
    if (estado === 'revocada')
      stmts.push(
        db
          .prepare('UPDATE credenciales_tecnicas SET revocada = ? WHERE usuario_id = ? AND revocada IS NULL')
          .bind(ahora, i.cuenta_id),
        db
          .prepare("UPDATE usuarios SET activo = 0, estado_cuenta = 'suspendida' WHERE id = ? AND tecnica = 1")
          .bind(i.cuenta_id),
        db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(i.cuenta_id),
      );
    await db.batch(stmts);
    return reply<'postIntegracionesByIdEstado'>(c, { ok: true, estado });
  });

  /** Los eventos recibidos, los últimos primero, para supervisar: qué llegó, cuántas veces y cómo acabó. */
  integraciones.get('/:id/eventos', async (c) => {
    requirePermiso(c, 'usuarios.gestionar');
    const i = await deLaOrganizacion(c);
    const estado = c.req.query('estado');
    const { results } = await c.env.DB.prepare(
      `SELECT id, clave, tipo, datos, estado, intentos, resultado, error, correlacion, recibido, ultimo_intento
       FROM integracion_eventos WHERE integracion_id = ?1 AND (?2 = '' OR estado = ?2)
       ORDER BY id DESC LIMIT 200`,
    )
      .bind(i.id, estado ?? '')
      .all<{ datos: string } & Record<string, unknown>>();
    return reply<'getIntegracionesByIdEventos'>(
      c,
      results.map((r) => ({ ...r, datos: JSON.parse(r.datos) as Record<string, Valor> }) as never),
    );
  });

  /**
   * Recibe un evento. Lo manda el sistema de fuera con la credencial de la cuenta técnica de su integración, que tiene
   * que estar activa. La clave identifica el evento: si ya se hizo, se devuelve lo que pasó sin repetirlo; si quedó
   * en error, se vuelve a intentar.
   */
  integraciones.post('/eventos', async (c) => {
    const db = c.env.DB;
    const u = c.get('user');
    if (!u.tecnica) fail(403, 'Los eventos los manda una integración con su cuenta técnica');
    const i = await db
      .prepare(
        `SELECT id, organizacion_id, conector, version, nombre, cuenta_id, configuracion, estado
         FROM integraciones WHERE cuenta_id = ? AND estado <> 'revocada'`,
      )
      .bind(u.id)
      .first<FilaIntegracion>();
    if (!i || !esConector(i.conector)) fail(403, 'Esta cuenta técnica no tiene ninguna integración activa');
    if (i.estado === 'pausada') fail(409, 'La integración está pausada: vuelve a enviarlo cuando se reanude');
    const b = await readOpBody<'postIntegracionesEventos'>(c);
    const clave = comprobarClave(b.clave);
    const ev = comprobarEvento(i.conector, b.tipo, b.datos);
    const faltan = permisosQueFaltan(i.conector, u.permisos);
    if (faltan.length) fail(403, `A la cuenta técnica le faltan permisos: ${faltan.join(', ')}`);
    const correlacion = c.get('correlacion') ?? '';
    // Apuntarlo o, si ya estaba, contar el intento. Lo hace una sola sentencia, así dos envíos a la vez no crean dos.
    const fila = await db
      .prepare(
        `INSERT INTO integracion_eventos (integracion_id, clave, tipo, datos, correlacion) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (integracion_id, clave) DO UPDATE SET intentos = intentos + 1, ultimo_intento = datetime('now')
         RETURNING id, tipo, datos, estado, intentos, resultado, error`,
      )
      .bind(i.id, clave, ev.tipo, JSON.stringify(ev.datos), correlacion)
      .first<{ id: number; tipo: string; datos: string; estado: string; intentos: number; resultado: string }>();
    if (!fila) fail(500, 'No se ha podido apuntar el evento');
    if (fila.intentos > 1 && (fila.tipo !== ev.tipo || fila.datos !== JSON.stringify(ev.datos)))
      fail(409, 'Esa clave ya se usó para otro evento distinto');
    if (fila.estado === 'hecho' || fila.estado === 'sin_efecto')
      return reply<'postIntegracionesEventos'>(c, {
        id: fila.id,
        estado: fila.estado,
        resultado: fila.resultado,
        intentos: fila.intentos,
        repetido: true,
      });
    const efecto = await hacerEvento(c, despachar, i, clave, ev);
    await db.batch([
      db
        .prepare('UPDATE integracion_eventos SET estado = ?, resultado = ?, error = ? WHERE id = ?')
        .bind(efecto.estado, efecto.resultado, efecto.error, fila.id),
      auditar(c, {
        organizacion_id: i.organizacion_id,
        accion: 'integracion.evento',
        modulo: 'integraciones',
        objeto: `usuario:${i.cuenta_id}`,
        // Quién lo inicia (el sistema de fuera), quién lo hace (la cuenta técnica) y con qué autorización (la
        // integración activa).
        detalle: `«${i.nombre}» (${i.conector}) ${ev.tipo} ${clave}, intento ${fila.intentos}: ${efecto.estado}`,
        resultado: efecto.estado === 'error' ? 'error' : 'ok',
      }),
    ]);
    const respuesta = {
      id: fila.id,
      estado: efecto.estado,
      resultado: efecto.resultado || efecto.error,
      intentos: fila.intentos,
      repetido: false,
    };
    // Si no se ha podido hacer, un 422 para que el sistema de fuera lo vuelva a enviar con la misma clave.
    if (efecto.estado === 'error') return c.json({ error: efecto.error, ...respuesta }, 422);
    return reply<'postIntegracionesEventos'>(c, respuesta, 201);
  });

  return integraciones;
}

async function deLaOrganizacion(c: C): Promise<FilaIntegracion> {
  const i = await c.env.DB.prepare(
    `SELECT id, organizacion_id, conector, version, nombre, cuenta_id, configuracion, estado
     FROM integraciones WHERE id = ? AND organizacion_id = ?`,
  )
    .bind(param(c), orgDe(c.get('user')))
    .first<FilaIntegracion>();
  return i ?? fail(404, 'Esa integración no existe');
}

/**
 * Lo que hace cada evento, con la ruta de siempre y como la cuenta técnica. La petición lleva una clave de
 * repetición sacada del evento: si el primer intento llegó a hacerse, el segundo recibe su respuesta y no lo repite.
 */
async function hacerEvento(
  c: C,
  despachar: Despachar,
  i: FilaIntegracion,
  clave: string,
  ev: { tipo: string; datos: Record<string, Valor> },
): Promise<Efecto> {
  const unaVez = { 'idempotency-key': `integracion-${i.id}-${(await sha256(clave)).slice(0, 32)}` };
  const config = JSON.parse(i.configuracion) as Record<string, Valor>;
  const mal = (r: { datos: Record<string, unknown>; status: number }): Efecto => ({
    estado: 'error',
    resultado: '',
    error: String(r.datos.error ?? `Error ${r.status}`).slice(0, 300),
  });
  if (ev.tipo === 'medida') {
    const r = await pedirComo(
      c,
      despachar,
      'POST',
      `/api/puntos/${ev.datos.punto}/lecturas`,
      { valor: ev.datos.valor, ...(ev.datos.fecha ? { fecha: ev.datos.fecha } : {}) },
      unaVez,
    );
    if (!r.ok) return mal(r);
    const orden = r.datos.orden_id ? `; su plan abrió la orden ${r.datos.orden_id}` : '';
    return { estado: 'hecho', resultado: `Medida apuntada (nivel ${String(r.datos.nivel)})${orden}`, error: '' };
  }
  // Alarma: como mucho un aviso de avería, que alguien revisa. Nunca se actúa sobre la máquina.
  if (config.avisos !== true)
    return { estado: 'sin_efecto', resultado: 'Alarma apuntada; esta integración no abre avisos', error: '' };
  const maquina = await c.env.DB.prepare(
    "SELECT id FROM activos WHERE organizacion_id = ? AND upper(codigo) = upper(?) AND estado <> 'baja'",
  )
    .bind(i.organizacion_id, ev.datos.maquina)
    .first<{ id: number }>();
  if (!maquina)
    return { estado: 'error', resultado: '', error: `No hay ninguna máquina en uso con el código ${ev.datos.maquina}` };
  const r = await pedirComo(
    c,
    despachar,
    'POST',
    '/api/ordenes',
    {
      activo_id: maquina.id,
      titulo: `${i.nombre}: ${ev.datos.mensaje}`.slice(0, 160),
      tipo: 'correctiva',
      prioridad: prioridadDeAlarma(ev.datos.gravedad as number | undefined),
    },
    unaVez,
  );
  if (!r.ok) return mal(r);
  return { estado: 'hecho', resultado: `Aviso ${String(r.datos.id)} abierto`, error: '' };
}
