import { describe, expect, it } from 'vitest';
import {
  comprobarDelegacion,
  comprobarEstadoCuenta,
  comprobarExterno,
  comprobarPreferencias,
  delegables,
  leerPreferencias,
  motivoInvitacionNoValida,
  relacionPara,
} from '../../../apps/server/src/features/identidad/domain/reglas.ts';
import { evaluarPermisos } from '../../../apps/server/src/features/usuarios/domain/roles.ts';

const AHORA = '2026-06-15 10:00:00';

describe('estado de la cuenta', () => {
  it('suspender o bloquear pide motivo; la baja va aparte y es definitiva', () => {
    expect(() => comprobarEstadoCuenta('activa', 'suspendida', '')).toThrow('motivo');
    expect(() => comprobarEstadoCuenta('activa', 'bloqueada', 'Robo del móvil')).not.toThrow();
    expect(() => comprobarEstadoCuenta('suspendida', 'activa', '')).not.toThrow();
    expect(() => comprobarEstadoCuenta('activa', 'activa', '')).toThrow('ya está');
    expect(() => comprobarEstadoCuenta('activa', 'baja', 'x')).toThrow('Dar de baja');
    expect(() => comprobarEstadoCuenta('baja', 'activa', '')).toThrow('no se reactiva');
  });
});

describe('personal externo', () => {
  it('necesita una fecha de fin futura y un responsable; el resto de tipologías, no', () => {
    const externo = (vigente_hasta: string | null, responsable_id: number | null) => () =>
      comprobarExterno({ tipologia: 'externo', vigente_hasta, responsable_id }, AHORA);
    expect(externo(null, 3)).toThrow('fecha de fin');
    expect(externo('2026-06-15 09:59:59', 3)).toThrow('futura');
    expect(externo('2026-07-01 23:59:59', null)).toThrow('responsable');
    expect(externo('2026-07-01 23:59:59', 3)).not.toThrow();
    expect(() =>
      comprobarExterno({ tipologia: 'interno', vigente_hasta: null, responsable_id: null }, AHORA),
    ).not.toThrow();
  });
});

describe('la relación que cuenta en cada organización', () => {
  // Árbol: 1 (central) › 2 (empresa) › 3 (planta); 4 cuelga de 1.
  const padres: Record<number, number | null> = { 1: null, 2: 1, 3: 2, 4: 1 };
  const cadena = (id: number): number[] => (id ? [id, ...cadena(padres[id] ?? 0)] : []);
  const cubre = (id: number, de: number) => cadena(id).includes(de);
  const profundidad = (id: number) => cadena(id).length;
  const rel = (organizacion_id: number, rol: string, hasta: string | null = null) => ({ organizacion_id, rol, hasta });

  it('gana la de la organización más cercana por encima, y sin ninguna que la cubra no hay rol', () => {
    const relaciones = [rel(2, 'consulta'), rel(3, 'tecnico')];
    expect(relacionPara(relaciones, 3, AHORA, cubre, profundidad)?.rol).toBe('tecnico');
    expect(relacionPara(relaciones, 2, AHORA, cubre, profundidad)?.rol).toBe('consulta');
    expect(relacionPara(relaciones, 4, AHORA, cubre, profundidad)).toBeNull();
    expect(relacionPara(relaciones, 1, AHORA, cubre, profundidad)).toBeNull();
  });

  it('una relación caducada no cuenta: vale la de encima, si la hay', () => {
    const relaciones = [rel(2, 'consulta'), rel(3, 'tecnico', '2026-06-15 10:00:00')];
    expect(relacionPara(relaciones, 3, AHORA, cubre, profundidad)?.rol).toBe('consulta');
    expect(relacionPara([rel(3, 'tecnico', '2026-06-15 09:00:00')], 3, AHORA, cubre, profundidad)).toBeNull();
  });
});

describe('delegaciones', () => {
  const evaluacion = evaluarPermisos({
    rol: 'responsable',
    enSuRama: true,
    alcances: [{ organizacion_id: 2, permisos: ['usuarios.gestionar', 'compras.aprobar'] }],
    soporte: false,
    propios: [{ permiso: 'auditoria.ver', concedido: true }],
    delegados: [{ permiso: 'maestros.gestionar', otorgante_id: 9, hasta: '2026-07-01 00:00:00' }],
    ahora: AHORA,
  });

  it('se delega lo del rol y lo propio; no lo de un alcance, lo delegado ni la administración', () => {
    const puede = delegables(evaluacion);
    expect(puede).toContain('ordenes.planificar');
    expect(puede).not.toContain('compras.aprobar'); // viene de un alcance de administración
    expect(puede).not.toContain('usuarios.gestionar');
    expect(puede).not.toContain('auditoria.ver'); // propio, pero nunca se delega
    expect(evaluacion.permisos).toContain('maestros.gestionar');
    expect(puede).not.toContain('maestros.gestionar'); // se lo han delegado: no se encadena
  });

  it('comprueba cada permiso pedido', () => {
    const puede = delegables(evaluacion);
    expect(() => comprobarDelegacion([], puede)).toThrow('al menos');
    expect(() => comprobarDelegacion(['organizaciones.gestionar'], puede)).toThrow('no se puede delegar');
    expect(() => comprobarDelegacion(['compras.aprobar'], puede)).toThrow('No puedes delegar');
    expect(() => comprobarDelegacion(['ordenes.planificar', 'costes.ver'], puede)).not.toThrow();
  });

  it('lo delegado vale mientras dure, solo con relación con la organización, y una prohibición lo quita', () => {
    const base = {
      rol: 'operador' as const,
      enSuRama: true,
      alcances: [],
      soporte: false,
      propios: [],
      ahora: AHORA,
    };
    const delegado = { permiso: 'ordenes.planificar' as const, otorgante_id: 5, hasta: '2026-06-20 00:00:00' };
    const con = evaluarPermisos({ ...base, delegados: [delegado] });
    expect(con.permisos).toContain('ordenes.planificar');
    expect(con.origenes['ordenes.planificar']).toEqual([
      { tipo: 'delegacion', otorgante_id: 5, hasta: '2026-06-20 00:00:00' },
    ]);
    expect(evaluarPermisos({ ...base, delegados: [{ ...delegado, hasta: AHORA }] }).permisos).not.toContain(
      'ordenes.planificar',
    );
    expect(evaluarPermisos({ ...base, enSuRama: false, delegados: [delegado] }).permisos).toEqual([]);
    const prohibido = evaluarPermisos({
      ...base,
      delegados: [delegado],
      propios: [{ permiso: 'ordenes.planificar', concedido: false }],
    });
    expect(prohibido.permisos).not.toContain('ordenes.planificar');
  });
});

describe('preferencias', () => {
  it('solo las de presentación, con sus valores', () => {
    expect(comprobarPreferencias({ tema: 'oscuro', idioma: 'es' })).toEqual({ tema: 'oscuro', idioma: 'es' });
    expect(() => comprobarPreferencias({ tema: 'fucsia' })).toThrow('Valor no válido');
    expect(() => comprobarPreferencias({ rol: 'administrador' })).toThrow('no es una preferencia');
    expect(() => comprobarPreferencias([])).toThrow();
  });

  it('al leer, se descarta lo que ya no vale', () => {
    expect(leerPreferencias('{"tema":"claro","rol":"administrador","densidad":"enorme"}')).toEqual({ tema: 'claro' });
    expect(leerPreferencias('no es json')).toEqual({});
    expect(leerPreferencias(null)).toEqual({});
  });
});

describe('invitaciones', () => {
  it('dice por qué no se puede usar', () => {
    expect(motivoInvitacionNoValida(null, AHORA)).toMatch('no existe');
    expect(motivoInvitacionNoValida({ estado: 'aceptada', caduca: '2027-01-01 00:00:00' }, AHORA)).toMatch(
      'ya se ha usado',
    );
    expect(motivoInvitacionNoValida({ estado: 'revocada', caduca: '2027-01-01 00:00:00' }, AHORA)).toMatch('anulado');
    expect(motivoInvitacionNoValida({ estado: 'pendiente', caduca: AHORA }, AHORA)).toMatch('caducado');
    expect(motivoInvitacionNoValida({ estado: 'pendiente', caduca: '2026-06-15 10:00:01' }, AHORA)).toBeNull();
  });
});
