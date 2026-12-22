import { describe, expect, it } from 'vitest';
import { leerCierre } from '../../../apps/server/src/features/ordenes/domain/cierre.ts';
import {
  accionesPosibles,
  comprobarTransicion,
  type Estado,
} from '../../../apps/server/src/features/ordenes/domain/estados.ts';
import { permisosDe } from '../../../apps/server/src/features/usuarios/domain/roles.ts';

const responsable = { id: 1, permisos: permisosDe('responsable') };
const tecnico = { id: 2, permisos: permisosDe('tecnico') };
const otroTecnico = { id: 3, permisos: permisosDe('tecnico') };
const operador = { id: 4, permisos: permisosDe('operador') };
const consulta = { id: 5, permisos: permisosDe('consulta') };
const orden = (estado: Estado, asignado_id: number | null = 2) => ({ estado, asignado_id });

const codigo = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { status: number }).status;
  }
  return 0;
};

describe('ciclo de vida de una orden', () => {
  it('recorrido completo de una avería', () => {
    let o = orden('aviso', null);
    o = { ...o, estado: comprobarTransicion(o, 'aprobar', responsable) };
    expect(o.estado).toBe('pendiente');
    o = { estado: comprobarTransicion(o, 'asignar', responsable), asignado_id: 2 };
    expect(o.estado).toBe('asignada');
    o = { ...o, estado: comprobarTransicion(o, 'iniciar', tecnico) };
    o = { ...o, estado: comprobarTransicion(o, 'pausar', tecnico) };
    expect(o.estado).toBe('en_espera');
    o = { ...o, estado: comprobarTransicion(o, 'reanudar', tecnico) };
    o = { ...o, estado: comprobarTransicion(o, 'terminar', tecnico) };
    expect(o.estado).toBe('terminada');
    expect(comprobarTransicion(o, 'cerrar', responsable)).toBe('cerrada');
  });

  it('el técnico no puede validar su propio cierre: eso lo hace el responsable', () => {
    expect(codigo(() => comprobarTransicion(orden('terminada'), 'cerrar', tecnico))).toBe(403);
  });

  it('solo ejecuta la persona asignada (el responsable sí puede por ella)', () => {
    expect(codigo(() => comprobarTransicion(orden('asignada'), 'iniciar', otroTecnico))).toBe(403);
    expect(comprobarTransicion(orden('asignada'), 'iniciar', responsable)).toBe('en_curso');
  });

  it('una acción desde un estado que no toca es un conflicto (409)', () => {
    expect(codigo(() => comprobarTransicion(orden('cerrada'), 'iniciar', tecnico))).toBe(409);
    expect(codigo(() => comprobarTransicion(orden('en_curso'), 'cancelar', responsable))).toBe(409);
  });

  it('el operador y la consulta no mueven órdenes', () => {
    expect(codigo(() => comprobarTransicion(orden('aviso'), 'aprobar', operador))).toBe(403);
    expect(codigo(() => comprobarTransicion(orden('asignada', 5), 'iniciar', consulta))).toBe(403);
  });

  it('los botones que se enseñan dependen del estado, del rol y de a quién está asignada', () => {
    expect(accionesPosibles(orden('aviso', null), responsable)).toEqual(['aprobar', 'rechazar']);
    expect(accionesPosibles(orden('asignada'), tecnico)).toEqual(['iniciar']);
    expect(accionesPosibles(orden('asignada'), otroTecnico)).toEqual([]);
    expect(accionesPosibles(orden('terminada'), responsable)).toEqual(['cerrar', 'reabrir']);
    expect(accionesPosibles(orden('en_curso'), operador)).toEqual([]);
  });
});

describe('cierre técnico', () => {
  const averia = {
    trabajo_realizado: 'Cambio de rodamientos del husillo',
    horas_trabajo: 3.5,
    horas_parada: 6,
    coste_materiales: 180,
    elemento_id: 7,
    modo: 'VIB',
    mecanismo: '2.6',
    causa: '4.2',
    deteccion: 'PM',
    tipo_reparacion: 'SUS',
  };

  it('una avería bien clasificada se acepta tal cual', () => {
    expect(leerCierre('correctiva', averia)).toEqual({
      ...averia,
      proveedor_id: null,
      coste_externo: null,
      componente_id: null,
      componente_nuevo: true,
    });
  });

  it('en una avería son obligatorias las horas de parada y la clasificación del fallo', () => {
    expect(() => leerCierre('correctiva', { ...averia, horas_parada: undefined })).toThrow('horas de parada');
    expect(() => leerCierre('correctiva', { ...averia, mecanismo: '', causa: ' ' })).toThrow('mecanismo, causa');
  });

  it('una avería pide el tipo de reparación, y solo al sustituir se quita una pieza montada', () => {
    expect(() => leerCierre('correctiva', { ...averia, tipo_reparacion: '' })).toThrow('tipo de reparación');
    expect(() => leerCierre('correctiva', { ...averia, tipo_reparacion: 'AJU', componente_id: 3 })).toThrow(
      'sustituirla',
    );
    expect(leerCierre('correctiva', { ...averia, componente_id: 3, componente_nuevo: false })).toMatchObject({
      componente_id: 3,
      componente_nuevo: false,
    });
  });

  it('en una preventiva basta con el trabajo y las horas', () => {
    expect(leerCierre('preventiva', { trabajo_realizado: 'Engrase', horas_trabajo: 0.5 })).toMatchObject({
      horas_parada: null,
      modo: null,
    });
  });

  it('siempre hacen falta el trabajo realizado y las horas de trabajo', () => {
    expect(() => leerCierre('mejora', { horas_trabajo: 1 })).toThrow('trabajo realizado');
    expect(() => leerCierre('mejora', { trabajo_realizado: 'x' })).toThrow('horas de trabajo');
  });
});
