import { normalizar } from '../../maestros/domain/normalizar.ts';
import { ROL_NOMBRES, type Rol } from '../../usuarios/domain/roles.ts';
import type { Opcion } from './filas.ts';

/**
 * Los roles que se pueden dar desde una hoja, con su nombre largo («Técnico de mantenimiento») o corto («Técnico»).
 * El de soporte y el de la plataforma no: son de quien lleva el programa y se dan de uno en uno.
 */
const CORTOS = {
  administrador: 'Administrador',
  responsable: 'Responsable',
  tecnico: 'Técnico',
  operador: 'Operador',
  consulta: 'Consulta',
} as const satisfies Partial<Record<Rol, string>>;

export const ROLES_DE_HOJA: readonly Opcion[] = (Object.keys(CORTOS) as (keyof typeof CORTOS)[]).flatMap((id) => [
  { id, codigo: id, nombre: ROL_NOMBRES[id] },
  ...(normalizar(CORTOS[id]) === normalizar(ROL_NOMBRES[id]) ? [] : [{ id, nombre: CORTOS[id] }]),
]);
