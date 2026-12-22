import { describe, expect, it } from 'vitest';
import {
  cadena,
  comprobarPadre,
  dentroDe,
  rama,
  ruta,
} from '../../../apps/server/src/features/organizaciones/domain/arbol.ts';
import {
  codigoEnPrueba,
  comprobarCopia,
  comprobarOrigen,
} from '../../../apps/server/src/features/organizaciones/domain/copia.ts';
import {
  acceso,
  comprobarPaso,
  ESTADOS_ORGANIZACION,
  PASOS,
  soloLectura,
} from '../../../apps/server/src/features/organizaciones/domain/estados.ts';
import {
  moduloDeRuta,
  resolverAjustes,
  resolverModulos,
  valorAjuste,
} from '../../../apps/server/src/features/organizaciones/domain/herencia.ts';
import { bloqueoEscritura } from '../../../apps/server/src/features/sesion/domain/reglas.ts';
import { permisosDe, permisosEfectivos } from '../../../apps/server/src/features/usuarios/domain/roles.ts';

// Grupo (1) › Empresa (2) › Planta (3); Grupo › Otra empresa (4).
const ARBOL = [
  { id: 1, padre_id: null, nombre: 'Grupo' },
  { id: 2, padre_id: 1, nombre: 'Empresa' },
  { id: 3, padre_id: 2, nombre: 'Planta' },
  { id: 4, padre_id: 1, nombre: 'Otra empresa' },
];

describe('árbol de organizaciones', () => {
  it('la cadena va de abajo arriba y la ruta de arriba abajo', () => {
    expect(cadena(ARBOL, 3).map((o) => o.id)).toEqual([3, 2, 1]);
    expect(ruta(ARBOL, 3)).toBe('Grupo › Empresa › Planta');
  });

  it('sabe qué cuelga de qué', () => {
    expect(dentroDe(ARBOL, 3, 1)).toBe(true);
    expect(dentroDe(ARBOL, 3, 4)).toBe(false);
    expect([...rama(ARBOL, 2)].sort()).toEqual([2, 3]);
  });

  it('no deja colgar una organización de sí misma ni de las suyas', () => {
    expect(() => comprobarPadre(ARBOL, 2, 3)).toThrow(/sí misma/);
    expect(() => comprobarPadre(ARBOL, 2, 2)).toThrow(/sí misma/);
    expect(() => comprobarPadre(ARBOL, 3, 4)).not.toThrow();
    expect(() => comprobarPadre(ARBOL, 3, 99)).toThrow(/no existe/);
  });

  it('un ciclo en los datos no deja la cadena colgada', () => {
    const malo = [
      { id: 1, padre_id: 2 },
      { id: 2, padre_id: 1 },
    ];
    expect(cadena(malo, 1).map((o) => o.id)).toEqual([1, 2]);
  });
});

describe('estados de una organización', () => {
  it('hay siete estados y de «eliminada» no se sale', () => {
    expect(ESTADOS_ORGANIZACION).toHaveLength(7);
    expect(PASOS.eliminada).toEqual([]);
  });

  it('solo deja los pasos previstos', () => {
    expect(() => comprobarPaso('alta', 'activa')).not.toThrow();
    expect(() => comprobarPaso('activa', 'eliminada')).toThrow(/no puede pasar/);
    expect(() => comprobarPaso('baja', 'archivada')).not.toThrow();
    expect(() => comprobarPaso('archivada', 'eliminada')).not.toThrow();
  });

  it('quién entra y qué se puede cambiar en cada estado', () => {
    expect(acceso('activa')).toBe('todos');
    expect(acceso('alta')).toBe('administracion');
    expect(acceso('archivada')).toBe('administracion');
    expect(acceso('eliminada')).toBe('nadie');
    expect(['suspendida', 'baja', 'archivada'].map((e) => soloLectura(e as never))).toEqual([true, true, true]);
    expect(soloLectura('activa')).toBe(false);
  });
});

describe('herencia de la configuración', () => {
  it('toma el valor de la organización más cercana que lo tenga y, si no, el de por defecto', () => {
    const r = resolverAjustes(
      [3, 2, 1],
      [
        { organizacion_id: 1, clave: 'moneda', valor: 'USD' },
        { organizacion_id: 2, clave: 'moneda', valor: 'GBP' },
        { organizacion_id: 3, clave: 'umbral_aprobacion_gasto', valor: '500' },
      ],
    );
    const libre = { obligatorio: false, impuesto_por: null };
    expect(r.moneda).toEqual({ valor: 'GBP', origen_id: 2, propio: false, ...libre });
    expect(r.umbral_aprobacion_gasto).toEqual({ valor: '500', origen_id: 3, propio: true, ...libre });
    expect(r.dias_aviso_caducidad).toEqual({ valor: '30', origen_id: null, propio: false, ...libre });
  });

  it('un módulo apagado arriba se apaga en todo lo que cuelga, salvo que se encienda abajo', () => {
    const valores = [
      { organizacion_id: 1, clave: 'rondas' as const, valor: false },
      { organizacion_id: 3, clave: 'rondas' as const, valor: true },
    ];
    expect(resolverModulos([2, 1], valores).rondas.valor).toBe(false);
    expect(resolverModulos([3, 2, 1], valores).rondas.valor).toBe(true);
    expect(resolverModulos([4, 1], []).almacen.valor).toBe(true);
  });

  it('sabe de qué módulo es cada ruta; lo básico no es de ninguno', () => {
    expect(moduloDeRuta('/api/almacen/repuestos/3')).toBe('almacen');
    expect(moduloDeRuta('/api/rondas')).toBe('rondas');
    expect(moduloDeRuta('/api/ordenes/3')).toBeNull();
    expect(moduloDeRuta('/api/planesx')).toBeNull();
  });

  it('comprueba los valores de los ajustes', () => {
    expect(valorAjuste('moneda', 'USD')).toBe('USD');
    expect(() => valorAjuste('moneda', 'dólar')).toThrow(/ISO 4217/);
    expect(() => valorAjuste('sugerencias_anonimas', '2')).toThrow();
    expect(valorAjuste('umbral_aprobacion_gasto', 250)).toBe('250');
  });

  it('cada tipo de ajuste tiene sus reglas y el valor se guarda normalizado', () => {
    // Entero con límites (0 a 365 días).
    expect(valorAjuste('dias_aviso_caducidad', '0')).toBe('0');
    expect(valorAjuste('dias_aviso_caducidad', '365')).toBe('365');
    expect(valorAjuste('dias_aviso_caducidad', '030')).toBe('30');
    for (const malo of ['366', '-1', '7.5', '1e2', 'treinta', ' '])
      expect(() => valorAjuste('dias_aviso_caducidad', malo), malo).toThrow();
    // Importe: sin signo, dos decimales como mucho, coma o punto, hasta mil millones.
    expect(valorAjuste('umbral_aprobacion_gasto', '1500,75')).toBe('1500.75');
    expect(valorAjuste('umbral_doble_aprobacion', '1000000000')).toBe('1000000000');
    for (const malo of ['-1', '1,234', '1.2.3', '0x10', '1e5', 'Infinity', '1000000000.01'])
      expect(() => valorAjuste('umbral_aprobacion_gasto', malo), malo).toThrow();
    // Moneda: tres letras, en mayúsculas.
    expect(valorAjuste('moneda', 'gbp')).toBe('GBP');
    expect(() => valorAjuste('moneda', 'EU')).toThrow();
    // Sí o no.
    expect(valorAjuste('sugerencias_anonimas', true)).toBe('1');
    expect(valorAjuste('sugerencias_anonimas', '0')).toBe('0');
    expect(() => valorAjuste('sugerencias_anonimas', 'sí')).toThrow();
    expect(() => valorAjuste('sugerencias_anonimas', 1.5)).toThrow();
  });
});

describe('entornos de prueba', () => {
  const real = { id: 3, entorno: 'produccion', origen_id: null };
  const prueba = { id: 9, entorno: 'prueba', origen_id: 3 };

  it('los datos van de la real a su entorno de prueba, nunca al revés', () => {
    expect(() => comprobarCopia(real, prueba)).not.toThrow();
    expect(() => comprobarCopia(prueba, real)).toThrow(/nunca a uno real/);
    expect(() => comprobarCopia(real, { ...prueba, origen_id: 4 })).toThrow(/no es de esta/);
    expect(() => comprobarOrigen(prueba)).toThrow();
  });

  it('los códigos copiados llevan el sufijo del entorno y caben en el máximo', () => {
    expect(codigoEnPrueba('TOR-01', 9)).toBe('TOR-01-P9');
    expect(codigoEnPrueba('ABCDEFGHIJKLMNOPQRST', 12, 20)).toBe('ABCDEFGHIJKLMNOP-P12');
  });
});

describe('permisos efectivos', () => {
  it('fuera de su rama, el rol no da nada; un alcance de administración, sí', () => {
    const fuera = permisosEfectivos({ rol: 'responsable', enSuRama: false, alcances: [], soporte: false, propios: [] });
    expect(fuera).toEqual([]);
    const conAlcance = permisosEfectivos({
      rol: 'tecnico',
      enSuRama: false,
      alcances: [['organizaciones.gestionar', 'usuarios.gestionar']],
      soporte: false,
      propios: [],
    });
    expect(conAlcance).toEqual(['usuarios.gestionar', 'organizaciones.gestionar']);
  });

  it('los permisos propios añaden o quitan sobre el rol (por ejemplo, el económico sin más permisos técnicos)', () => {
    const p = permisosEfectivos({
      rol: 'consulta',
      enSuRama: true,
      alcances: [],
      soporte: false,
      propios: [
        { permiso: 'compras.aprobar', concedido: true },
        { permiso: 'costes.ver', concedido: false },
      ],
    });
    expect(p).toContain('compras.aprobar');
    expect(p).not.toContain('costes.ver');
    expect(p).not.toContain('ordenes.planificar');
  });

  it('el soporte solo consulta, y el rol soporte no da nada por sí mismo', () => {
    expect(permisosDe('soporte')).toEqual([]);
    const p = permisosEfectivos({ rol: 'soporte', enSuRama: true, alcances: [], soporte: true, propios: [] });
    expect(p).toEqual(permisosDe('consulta'));
  });
});

describe('bloqueo de escritura', () => {
  it('en solo lectura se mira pero no se cambia, salvo la administración de la organización', () => {
    const ro = { soloLectura: true, soporte: false };
    expect(bloqueoEscritura('GET', '/api/ordenes', ro)).toBeNull();
    expect(bloqueoEscritura('POST', '/api/ordenes', ro)).toMatch(/solo lectura/);
    expect(bloqueoEscritura('POST', '/api/organizaciones/3/estado', ro)).toBeNull();
    expect(bloqueoEscritura('POST', '/api/salir', ro)).toBeNull();
  });

  it('con acceso de soporte nada se cambia, ni siquiera la administración', () => {
    const sop = { soloLectura: false, soporte: true };
    expect(bloqueoEscritura('PUT', '/api/organizaciones/3/configuracion', sop)).toMatch(/soporte/);
    expect(bloqueoEscritura('PUT', '/api/organizacion-activa', sop)).toBeNull();
  });
});
