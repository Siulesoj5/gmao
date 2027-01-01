import { beforeAll, describe, expect, it } from 'vitest';
import { listOperations, loadContract } from '../../../scripts/contracts.mjs';
import { createTestServer } from '../support/server.ts';

/**
 * Barrido de toda la API: cada operación que cambia algo, llamada directamente por quien solo puede consultar, se
 * deniega. Vale para una persona con el rol «Solo consulta» y para una cuenta técnica con ese rol que llama desde
 * fuera con su credencial y con la versión en la ruta. Al acabar, los datos están como estaban.
 *
 * Una operación nueva entra sola en el barrido. Si es de las que cualquiera hace sobre sí mismo, va en PROPIAS con su
 * motivo; si el permiso depende de lo que se manda y por eso valida antes, va en VALIDA_ANTES.
 */
const PROPIAS: Record<string, string> = {
  'POST /api/salir': 'Cerrar la propia sesión',
  'POST /api/notificaciones/leidas': 'Marcar como leídas las propias notificaciones',
  'PUT /api/notificaciones/preferencias': 'Elegir qué avisos salen en la propia campana',
  'PUT /api/yo/preferencias': 'Las propias preferencias de pantalla',
  'DELETE /api/ver-como': 'Dejar de ver como otra persona (si no se estaba, no cambia nada)',
  'PUT /api/indicadores/{codigo}/favorito': 'Marcar los propios indicadores favoritos',
  'PUT /api/mi-panel': 'Elegir el propio panel',
  'POST /api/mi-panel/vistas': 'Guardar un panel propio',
  'PUT /api/mi-panel/vistas/{id}': 'Cambiar un panel propio',
  'DELETE /api/mi-panel/vistas/{id}': 'Borrar un panel propio',
  'POST /api/planes/probar': 'Solo hace cuentas: no guarda nada, y pide ver los costes',
};
const VALIDA_ANTES: Record<string, string> = {
  'POST /api/adjuntos': 'El permiso es el de la ficha a la que se adjunta: hay que saber cuál es',
  'POST /api/masivas': 'Cada cambio se hace con su ruta y su permiso',
  'POST /api/yo/contrasena': 'La propia contraseña',
  'POST /api/yo/verificar': 'Confirmar la propia contraseña',
  'POST /api/yo/segundo-factor/preparar': 'El propio segundo factor',
  'POST /api/invitaciones/consultar': 'Pública: la usa quien todavía no tiene cuenta',
  'POST /api/invitaciones/aceptar': 'Pública: la usa quien todavía no tiene cuenta',
  'POST /api/delegaciones': 'Se delega lo que uno mismo puede, y solo eso',
  'POST /api/ordenes/{id}/deshacer': 'Solo se deshace lo que uno mismo acaba de hacer',
  'POST /api/entrar/segundo-factor': 'Entrar con el propio segundo factor',
  'DELETE /api/yo/segundo-factor': 'El propio segundo factor',
  'POST /api/yo/segundo-factor/confirmar': 'El propio segundo factor',
  'POST /api/yo/segundo-factor/codigos': 'El propio segundo factor',
};
/** Un cuerpo con sentido donde el permiso depende de lo que se pide: así se llega a comprobarlo. */
const CUERPOS: Record<string, Record<string, unknown>> = {
  'POST /api/ordenes/{id}/acciones': { accion: 'aprobar' },
  'POST /api/ordenes/{id}/mensajes': { texto: 'Hola' },
};
/** Valores con sentido para los parámetros de la ruta, para que no se rechace por un nombre que no existe. */
const PARAMETROS: Record<string, string> = {
  lista: 'especialidades',
  codigo: 'mecanica',
  idioma: 'en',
  sistema: 'erp',
  tabla: 'activos',
};
const DENEGADA = [401, 403, 404];

type Op = { method: string; path: string; key: string };
let ops: Op[];
beforeAll(async () => {
  ops = (listOperations(await loadContract()) as Op[]).filter((o) => o.method !== 'get' && o.path !== '/api/salir');
});

async function preparar() {
  const s = createTestServer();
  const org = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const admin = await s.persona({ rol: 'administrador', organizacion_id: org, nombre: 'Admin' });
  const jefa = await s.persona({ rol: 'responsable', organizacion_id: org, nombre: 'Jefa' });
  const lector = await s.persona({ rol: 'consulta', organizacion_id: org, nombre: 'Lector' });
  await s.maquina({ codigo: 'T1', organizacion_id: org });
  await s.api('POST', '/api/ordenes', {
    as: jefa,
    body: { activo_id: 1, titulo: 'Ruido', tipo: 'correctiva', prioridad: 2 },
  });
  const cuenta = await s.api('POST', '/api/cuentas-tecnicas', {
    as: admin,
    body: { nombre: 'Lector externo', finalidad: 'Consultas', rol: 'consulta', responsable_id: jefa.id },
  });
  return { s, lector, credencial: `Bearer ${cuenta.data.credencial}` };
}

/**
 * Una huella de todas las tablas salvo las que apuntan quién ha pedido qué (sesiones, auditoría, repeticiones) y los
 * contadores de las peticiones.
 */
async function huella(s: Awaited<ReturnType<typeof preparar>>['s']) {
  const fuera = /^(sqlite_|_cf_|d1_|sesiones|auditoria|claves_peticion|intentos|limites|accesos|metricas_peticiones)/;
  const tablas = await s.db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all<{ name: string }>();
  const partes: string[] = [];
  for (const { name } of tablas.results.filter((t) => !fuera.test(t.name))) {
    const filas = await s.db.prepare(`SELECT * FROM "${name}"`).all();
    // La última conexión cambia con cada petición: es un apunte de uso, no un dato.
    partes.push(
      `${name}:${JSON.stringify(filas.results, (k, v: unknown) => (/^ultim[oa]_(conexion|uso)$/.test(k) ? null : v))}`,
    );
  }
  return partes.join('\n');
}

const ruta = (path: string) => path.replace(/\{([^}]+)\}/g, (_, p: string) => PARAMETROS[p] ?? '1');

describe('barrido de permisos de toda la API', () => {
  it('quien solo consulta no cambia nada aunque llame directamente a cada operación', async () => {
    const { s, lector } = await preparar();
    const antes = await huella(s);
    const mal: string[] = [];
    for (const o of ops) {
      const r = await s.request(o.method.toUpperCase(), ruta(o.path), { as: lector, body: CUERPOS[o.key] ?? {} });
      if (o.key in PROPIAS) continue;
      if (o.key in VALIDA_ANTES ? r.status < 400 : !DENEGADA.includes(r.status))
        mal.push(`${String(r.status)} ${o.key}`);
    }
    expect(mal).toEqual([]);
    expect(ops.length).toBeGreaterThan(200);
    const despues = await huella(s);
    // Solo cambian sus propias preferencias y notificaciones, que son lo que PROPIAS deja hacer.
    const cambiadas = antes
      .split('\n')
      .filter((l, i) => l !== despues.split('\n')[i])
      .map((l) => l.slice(0, l.indexOf(':')));
    expect(cambiadas.filter((t) => !['usuarios', 'notificaciones'].includes(t))).toEqual([]);
    // Llama a todas las operaciones de la API: con el equipo cargado tarda más de los 5 s de serie.
  }, 20_000);

  it('una cuenta técnica de solo consulta, desde fuera y con la versión en la ruta, tampoco', async () => {
    const { s, credencial } = await preparar();
    const antes = await huella(s);
    const mal: string[] = [];
    for (const o of ops) {
      if (o.key in PROPIAS || o.key in VALIDA_ANTES) continue;
      const r = await s.request(o.method.toUpperCase(), ruta(o.path).replace(/^\/api/, '/api/v1'), {
        headers: { authorization: credencial },
        body: CUERPOS[o.key] ?? {},
      });
      if (!DENEGADA.includes(r.status)) mal.push(`${String(r.status)} ${o.key}`);
    }
    expect(mal).toEqual([]);
    expect(await huella(s)).toBe(antes);
  }, 20_000);
});

describe('versión de la API', () => {
  it('con o sin número contesta lo mismo y dice la versión; una que no existe da 404', async () => {
    const { s, lector } = await preparar();
    const sin = await s.request('GET', '/api/activos', { as: lector });
    const con = await s.request('GET', '/api/v1/activos', { as: lector });
    expect(con.status).toBe(200);
    expect(await con.json()).toEqual(await sin.json());
    expect(sin.headers.get('API-Version')).toBe('1');
    expect(con.headers.get('API-Version')).toBe('1');
    const otra = await s.request('GET', '/api/v2/activos', { as: lector });
    expect(otra.status).toBe(404);
    expect(((await otra.json()) as { error: string }).error).toContain('la actual es la 1');
    // La versión no se salta la sesión.
    expect((await s.request('GET', '/api/v1/activos')).status).toBe(401);
  });
});
