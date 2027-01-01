import { sqlSinonimos } from '../../maestros/infra/fichas.ts';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { ApiException, fail } from '../../../shared/errors.ts';
import {
  caducidad,
  nombrePersona,
  nowStamp,
  optionalEmail,
  optionalNumber,
  optionalPhone,
  optionalText,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { comprobarCuotaAlta } from '../../derechos/infra/repo.ts';
import { comprobarExterno, TIPOLOGIA_TECNICA } from '../../identidad/domain/reglas.ts';
import { comprobarEscritura } from '../../restricciones/domain/reglas.ts';
import { limites } from '../../restricciones/infra/http.ts';
import { leerDia } from '../../turnos/domain/importar.ts';
import { llevaEspecialidad } from '../../usuarios/domain/cambios.ts';
import { checkEmail } from '../../usuarios/domain/credenciales.ts';
import type { Rol } from '../../usuarios/domain/roles.ts';
import { buscarOpcion, numeroCelda, type Opcion } from '../domain/filas.ts';
import { ROLES_DE_HOJA } from '../domain/roles.ts';
import { ErrorReferencia, filasDe, nombreArchivo, opcion, terminar, validarFilas } from './carga.ts';

const COLUMNAS = [
  'nombre',
  'email',
  'rol',
  'especialidad',
  'tipologia',
  'vigente_hasta',
  'responsable_id',
  'telefono',
  'puesto',
  'notas',
  'coste_hora',
  'horas_semana',
] as const;

/** La primera tarifa de una persona vale también para las horas de días anteriores. */
const SIEMPRE = '2000-01-01';
const palabras = (v: unknown) => (typeof v === 'number' ? String(v) : v);
const vacia = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim());

/**
 * Cargar personas: una fila por persona, con las reglas de su ficha. El rol, la especialidad, la tipología y quien
 * responde de ella tienen que existir ya, y un email que ya tiene cuenta es un duplicado. Entran sin contraseña: se
 * les puede dar trabajo, pero no pueden abrir el programa hasta que se les da una (ADR 0179).
 */
export async function cargarPersonas(c: Context<AppEnv>) {
  requirePermiso(c, 'usuarios.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postImportarPersonas'>(c);
  const { filas, correspondencia } = await filasDe(c, 'personas', b);
  const emails = JSON.stringify(filas.map((f) => (typeof f.email === 'string' ? f.email.trim().toLowerCase() : '')));
  const ahora = nowStamp();
  const [especialidades, tipologias, responsables, ocupados, l] = await Promise.all([
    db
      .prepare(
        `SELECT codigo AS id, codigo, nombre, ${sqlSinonimos('especialidades', 'especialidades.codigo')} AS otros FROM especialidades WHERE activo = 1`,
      )
      .all<Opcion>(),
    db
      .prepare('SELECT codigo AS id, codigo, nombre FROM tipologias_usuario WHERE activo = 1 AND codigo <> ?')
      .bind(TIPOLOGIA_TECNICA)
      .all<Opcion>(),
    db
      .prepare(
        `SELECT p.id, p.email AS codigo, p.nombre FROM relaciones r JOIN usuarios p ON p.id = r.usuario_id
          WHERE r.organizacion_id = ? AND r.estado = 'activa' AND p.activo = 1 AND p.tecnica = 0`,
      )
      .bind(org)
      .all<Opcion>(),
    db
      .prepare('SELECT lower(email) AS email FROM usuarios WHERE lower(email) IN (SELECT value FROM json_each(?))')
      .bind(emails)
      .all<{ email: string }>(),
    limites(db, u, 'personas'),
  ]);
  const ya = new Set(ocupados.results.map((p) => p.email));

  const leer = (f: Record<string, unknown>) => {
    const nombre = nombrePersona(f.nombre);
    const email = checkEmail(f.email);
    if (ya.has(email)) throw new ApiException(409, `Ya hay una persona con el email ${email}`);
    const r = buscarOpcion(f.rol, ROLES_DE_HOJA, 'rol');
    if (r.error) {
      const valen = 'administrador, responsable, técnico, operador o consulta';
      throw new ErrorReferencia(400, `Rol «${String(f.rol)}» no existe: vale ${valen}`);
    }
    const rol = (r.id ?? fail(400, 'Falta el rol')) as Rol;
    const especialidad = opcion(f.especialidad, especialidades.results, 'especialidad');
    const tipologia = String(opcion(f.tipologia, tipologias.results, 'tipología') ?? 'interno');
    const vigente_hasta = vacia(f.fin_acceso) ? null : caducidad(leerDia(f.fin_acceso), 'Fin de acceso');
    const responsable_id = opcion(f.responsable, responsables.results, 'persona responsable') as number | null;
    comprobarExterno({ tipologia, vigente_hasta, responsable_id }, ahora);
    return {
      nombre,
      email,
      rol,
      especialidad: llevaEspecialidad(rol) ? String(especialidad ?? 'general') : '',
      tipologia,
      vigente_hasta,
      responsable_id,
      telefono: optionalPhone(palabras(f.telefono)),
      puesto: optionalText(palabras(f.puesto), 120),
      notas: optionalText(palabras(f.notas), 2000),
      email_contacto: optionalEmail(f.email_contacto, 200, 'El email de contacto'),
      funciones: optionalText(palabras(f.funciones), 1000),
      // Un campo restringido (ADR 0031) solo llega vacío de quien no lo puede cambiar.
      ...comprobarEscritura(
        'personas',
        {
          coste_hora: optionalNumber(numeroCelda(f.coste_hora), 'Coste por hora', 0, 1000),
          horas_semana: optionalNumber(numeroCelda(f.horas_semana), 'Horas por semana', 0, 80) ?? 40,
        },
        null,
        l,
      ),
    };
  };
  const { buenas, errores } = validarFilas(filas, leer, (p) => p.email, 'El email');
  if (buenas.length) await comprobarCuotaAlta(db, org, 'personas', ahora.slice(0, 10), buenas.length);

  const lote = JSON.stringify(buenas.map(({ fila, x }) => ({ fila, ...x })));
  const ESTAS = `json_each(?) j JOIN usuarios p ON lower(p.email) = j.value ->> 'email'`;
  const r = await terminar(c, {
    tipo: 'personas',
    // En el historial queda la fila, no el email: si un día se borran los datos de alguien, aquí no sigue el suyo.
    buscar: () => db.prepare(`SELECT 'fila ' || (j.value ->> 'fila') AS codigo FROM ${ESTAS}`).bind(lote),
    validar: b.validar === true,
    archivo: nombreArchivo(b.archivo),
    total: filas.length,
    buenas: buenas.map(({ fila }) => ({ fila, codigo: `fila ${String(fila)}` })),
    errores,
    correspondencia,
    sentencias: () => [
      // Nadie ha dado de alta a una de estas personas mientras se revisaba la hoja.
      exigir(db, `NOT EXISTS (SELECT 1 FROM ${ESTAS})`, lote),
      // Sin resumen de contraseña no entra nadie: ninguna contraseña da un resumen vacío.
      db
        .prepare(
          `INSERT INTO usuarios (${COLUMNAS.join(', ')}, organizacion_id, password_hash, password_salt,
             debe_cambiar_contrasena)
           SELECT ${COLUMNAS.map((k) => `value ->> '${k}'`).join(', ')}, ?, '', '', 1 FROM json_each(?)`,
        )
        .bind(org, lote),
      db
        .prepare(
          `UPDATE relaciones SET email_contacto = x.email_contacto, funciones = x.funciones
             FROM (SELECT p.id, j.value ->> 'email_contacto' AS email_contacto, j.value ->> 'funciones' AS funciones
                     FROM ${ESTAS}) x
            WHERE relaciones.usuario_id = x.id AND relaciones.organizacion_id = ?`,
        )
        .bind(lote, org),
      db
        .prepare(
          `INSERT INTO tarifas_persona (usuario_id, desde, coste_hora, creado_por)
           SELECT p.id, '${SIEMPRE}', p.coste_hora, ? FROM ${ESTAS} WHERE p.coste_hora IS NOT NULL`,
        )
        .bind(u.id, lote),
    ],
  });
  if (r.importacion_id !== null) {
    const ids = await db
      .prepare(`SELECT MIN(p.id) AS desde, MAX(p.id) AS hasta FROM ${ESTAS}`)
      .bind(lote)
      .first<{ desde: number; hasta: number }>();
    await auditar(c, {
      accion: 'usuario.alta',
      objeto: `importacion:${String(r.importacion_id)}`,
      detalle: `${String(r.creadas)} desde una hoja, usuarios ${String(ids?.desde)} a ${String(ids?.hasta)}`,
    }).run();
  }
  return reply<'postImportarPersonas'>(c, r);
}
