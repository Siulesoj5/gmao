import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, tiene } from '../../../shared/acceso.ts';
import { reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { param } from '../../../shared/http.ts';
import type { Rol } from '../domain/roles.ts';

/**
 * La ficha breve de una persona: la que sale al pulsar su nombre en cualquier pantalla. La puede pedir cualquiera de
 * la organización, así que solo lleva lo que ya se sabe de un compañero; nada de costes, notas ni cuenta. Se monta en
 * /api/personas.
 */
export const personas = new Hono<AppEnv>();

interface Fila {
  id: number;
  nombre: string;
  rol: Rol;
  puesto: string;
  especialidad: string;
  funciones: string;
  organizacion: string;
  organizacion_id: number;
  tecnica: number;
  baja: number;
  email: string;
  telefono: string;
  ultima_conexion: string | null;
}

personas.get('/:id', async (c) => {
  const u = c.get('user');
  const org = orgDe(u);
  // También las personas de las organizaciones de arriba: sus permisos valen aquí y sus nombres salen en el historial.
  // Si alguien tiene varias relaciones, manda la activa y, de ellas, la más cercana.
  const p =
    (await c.env.DB.prepare(
      `WITH RECURSIVE arriba (id, padre_id, nivel) AS (
         SELECT id, padre_id, 0 FROM organizaciones WHERE id = ?
         UNION ALL
         SELECT o.id, o.padre_id, a.nivel + 1 FROM organizaciones o JOIN arriba a ON o.id = a.padre_id WHERE a.nivel < 20
       )
       SELECT p.id, p.nombre, r.rol, r.puesto, COALESCE(e.nombre, p.especialidad) AS especialidad, r.funciones,
         o.nombre AS organizacion, r.organizacion_id, p.tecnica,
         (r.estado = 'baja' OR p.estado_cuenta = 'baja') AS baja,
         COALESCE(NULLIF(r.email_contacto, ''), p.email) AS email, r.telefono, p.ultima_conexion
       FROM arriba a JOIN relaciones r ON r.organizacion_id = a.id JOIN usuarios p ON p.id = r.usuario_id
       JOIN organizaciones o ON o.id = r.organizacion_id LEFT JOIN especialidades e ON e.codigo = p.especialidad
       WHERE p.id = ? ORDER BY r.estado = 'baja', a.nivel LIMIT 1`,
    )
      .bind(org, param(c, 'id'))
      .first<Fila>()) ?? fail(404, 'Esa persona no es de esta organización');
  const { organizacion_id, ...resto } = p;
  const gestiona = tiene(u, 'usuarios.gestionar') && organizacion_id === org;
  const contacto = !p.baja && !p.tecnica;
  return reply<'getPersonasById'>(c, {
    ...resto,
    tecnica: Boolean(p.tecnica),
    baja: Boolean(p.baja),
    email: contacto ? p.email : null,
    telefono: contacto && (gestiona || tiene(u, 'ordenes.planificar')) ? p.telefono || null : null,
    ultima_conexion: gestiona ? p.ultima_conexion : null,
    gestionable: gestiona && !p.baja,
  });
});
