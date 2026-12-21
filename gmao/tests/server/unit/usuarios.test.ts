import { describe, expect, it } from 'vitest';
import { comprobarCambio, llevaEspecialidad } from '../../../apps/server/src/features/usuarios/domain/cambios.ts';
import {
  checkEmail,
  checkPassword,
  strongPassword,
} from '../../../apps/server/src/features/usuarios/domain/credenciales.ts';
import { PERMISOS, permisosDe, puede, ROLES } from '../../../apps/server/src/features/usuarios/domain/roles.ts';

describe('roles y permisos', () => {
  it('el administrador lo puede todo', () => {
    expect(permisosDe('administrador')).toEqual([...PERMISOS]);
  });

  it('solo el administrador gestiona personas; los ajustes generales, también la plataforma', () => {
    for (const rol of ROLES) {
      expect(puede(rol, 'usuarios.gestionar')).toBe(rol === 'administrador');
      expect(puede(rol, 'ajustes.gestionar')).toBe(rol === 'administrador' || rol === 'plataforma');
    }
  });

  it('el operador avisa y registra uso, pero no ve todas las órdenes ni los indicadores', () => {
    expect(puede('operador', 'ordenes.avisar')).toBe(true);
    expect(puede('operador', 'uso.registrar')).toBe(true);
    expect(puede('operador', 'ordenes.ver_todas')).toBe(false);
    expect(puede('operador', 'indicadores.ver')).toBe(false);
  });

  it('la consulta lo ve todo y no cambia nada', () => {
    const cambian = ['activos.editar', 'uso.registrar', 'ordenes.avisar', 'ordenes.planificar', 'ordenes.ejecutar'];
    for (const p of cambian) expect(puede('consulta', p as (typeof PERMISOS)[number])).toBe(false);
    expect(puede('consulta', 'indicadores.ver')).toBe(true);
  });

  it('el técnico ejecuta pero no planifica', () => {
    expect(puede('tecnico', 'ordenes.ejecutar')).toBe(true);
    expect(puede('tecnico', 'ordenes.planificar')).toBe(false);
  });
});

describe('cambios de una persona', () => {
  it('nadie se quita el rol de administrador ni se desactiva a sí mismo', () => {
    expect(() => comprobarCambio({ rol: 'tecnico' }, { propio: true })).toThrow('administrador');
    expect(() => comprobarCambio({ activo: false }, { propio: true })).toThrow('desactivarte');
    expect(() => comprobarCambio({ rol: 'tecnico', activo: false }, { propio: false })).not.toThrow();
  });

  it('solo técnicos y operadores llevan especialidad', () => {
    expect(ROLES.filter(llevaEspecialidad)).toEqual(['tecnico', 'operador']);
  });
});

describe('credenciales', () => {
  it('el email se guarda en minúsculas y tiene que tener forma de email', () => {
    expect(checkEmail(' Ana@Taller.ES ')).toBe('ana@taller.es');
    expect(() => checkEmail('ana@taller')).toThrow('Email no válido');
  });

  it('cualquier contraseña tiene al menos 10 caracteres', () => {
    expect(() => checkPassword('corta')).toThrow('10 caracteres');
    expect(checkPassword('0123456789')).toBe('0123456789');
  });

  it('la contraseña propia lleva mayúsculas, minúsculas, número y símbolo, y no el nombre', () => {
    const ana = { nombre: 'Ana Pérez', email: 'apz@taller.es' };
    expect(() => strongPassword('todominusculas1!', ana)).toThrow('mayúsculas');
    expect(() => strongPassword('SinNumeros!!', ana)).toThrow('número');
    expect(() => strongPassword('SinSimbolo123', ana)).toThrow('símbolo');
    expect(() => strongPassword('Soy-Ana-2027!', ana)).toThrow('nombre');
    expect(strongPassword('Torno-Paralelo-2027', ana)).toBe('Torno-Paralelo-2027');
  });
});
