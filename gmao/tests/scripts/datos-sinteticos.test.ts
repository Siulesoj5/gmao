import { beforeAll, describe, expect, it } from 'vitest';
import { TRANSICIONES } from '../../apps/server/src/features/ordenes/domain/estados.ts';
import { escalaWeibull, gamma, mediaWeibull, weibullInversa } from '../../scripts/datos-sinteticos/azar.mjs';
import {
  desfaseMadrid,
  lectivo,
  local,
  masDias,
  pascua,
  sello,
  sumarHorasDeTrabajo,
  ymd,
} from '../../scripts/datos-sinteticos/calendario.mjs';
import { generar } from '../../scripts/datos-sinteticos/generar.mjs';

describe('distribuciones', () => {
  it('gamma: valores conocidos (Γ(5) = 4! = 24, Γ(1/2) = √π, Γ(3/2) = √π/2)', () => {
    expect(gamma(5)).toBeCloseTo(24, 10);
    expect(gamma(0.5)).toBeCloseTo(1.7724538509, 9);
    expect(gamma(1.5)).toBeCloseTo(0.8862269255, 9);
  });

  it('Weibull: con β = 1 la media es η; con β = 2, η = media / Γ(3/2)', () => {
    expect(mediaWeibull(1, 1000)).toBeCloseTo(1000, 6);
    // 886,2269 / 0,8862269 = 1000
    expect(escalaWeibull(2, 886.2269255)).toBeCloseTo(1000, 4);
  });

  it('Weibull: el cuantil del 63,2 % (1 − e⁻¹) es η, sea cual sea β', () => {
    const p = 1 - Math.exp(-1);
    expect(weibullInversa(p, 0.8, 500)).toBeCloseTo(500, 8);
    expect(weibullInversa(p, 3, 500)).toBeCloseTo(500, 8);
  });
});

describe('calendario', () => {
  it('domingo de Pascua', () => {
    expect(ymd(pascua(2024))).toBe('2024-03-31');
    expect(ymd(pascua(2025))).toBe('2025-04-20');
    expect(ymd(pascua(2026))).toBe('2026-04-05');
  });

  it('cambio de hora: último domingo de marzo a las 2:00 y último de octubre a las 3:00', () => {
    expect(desfaseMadrid(local(2026, 3, 29, 1, 59))).toBe(1);
    expect(desfaseMadrid(local(2026, 3, 29, 3, 0))).toBe(2);
    expect(desfaseMadrid(local(2026, 10, 25, 2, 30))).toBe(2);
    expect(desfaseMadrid(local(2026, 10, 25, 3, 0))).toBe(1);
    expect(sello(local(2026, 7, 1, 10))).toBe('2026-07-01 08:00:00');
    expect(sello(local(2026, 12, 1, 10))).toBe('2026-12-01 09:00:00');
  });

  it('un curso tiene al menos los 175 días lectivos de la LOE', () => {
    for (const a of [2021, 2024, 2025]) {
      let n = 0;
      for (let d = local(a, 9, 1); d < local(a + 1, 8, 31); d = masDias(d, 1)) if (lectivo(d)) n++;
      expect(n).toBeGreaterThanOrEqual(175);
      expect(n).toBeLessThanOrEqual(185);
    }
  });

  it('las horas de trabajo saltan el fin de semana: viernes 14:00 + 2 h = lunes 9:00', () => {
    expect(sumarHorasDeTrabajo(local(2026, 3, 6, 14), 2)).toEqual(local(2026, 3, 9, 9));
  });
});

describe('datos generados', () => {
  let db: ReturnType<typeof generar>['db'];
  let resumen: ReturnType<typeof generar>['resumen'];

  beforeAll(() => {
    ({ db, resumen } = generar({ contrasena: 'Prueba.Local-2026' }));
  }, 60_000);

  const filas = <T>(sql: string) => db.prepare(sql).all() as T[];

  it('cada máquina tiene al menos 1000 registros (uso y órdenes de trabajo)', () => {
    expect(resumen).toHaveLength(11);
    for (const m of resumen) expect(m.registros, m.codigo).toBeGreaterThanOrEqual(1000);
  });

  it('la frecuencia de averías queda en el orden de los estudios de campo: entre 1 y 6 por máquina y curso', () => {
    for (const m of resumen) {
      expect(m.averias_por_curso, m.codigo).toBeGreaterThanOrEqual(1);
      expect(m.averias_por_curso, m.codigo).toBeLessThanOrEqual(6);
    }
  });

  it('toda avería cerrada está clasificada con un elemento de la clase de su máquina', () => {
    const malas = filas(
      `SELECT o.id FROM ordenes o JOIN activos a ON a.id = o.activo_id
       LEFT JOIN tax_elementos e ON e.id = o.elemento_id LEFT JOIN tax_subunidades s ON s.id = e.subunidad_id
       WHERE o.tipo = 'correctiva' AND o.estado IN ('terminada', 'cerrada')
         AND (s.clase_id IS NOT a.clase_id OR o.modo IS NULL OR o.mecanismo IS NULL OR o.causa IS NULL
              OR o.deteccion IS NULL OR o.horas_parada IS NULL OR o.horas_trabajo IS NULL)`,
    );
    expect(malas).toEqual([]);
  });

  it('las fechas van en orden: creada ≤ inicio ≤ fin', () => {
    const malas = filas(
      `SELECT id FROM ordenes WHERE (inicio IS NOT NULL AND inicio < creada) OR (fin IS NOT NULL AND fin < inicio)
         OR (fin IS NOT NULL AND inicio IS NULL)`,
    );
    expect(malas).toEqual([]);
  });

  it('el historial de cada orden sigue el ciclo de vida de la aplicación y acaba en su estado', () => {
    const permitidas = new Set(Object.values(TRANSICIONES).flatMap((t) => t.desde.map((d) => `${d}>${t.a}`)));
    const historial = filas<{ orden_id: number; de: string | null; a: string }>(
      'SELECT orden_id, de, a FROM ordenes_historial ORDER BY orden_id, creado, id',
    );
    const estados = new Map(
      filas<{ id: number; estado: string }>('SELECT id, estado FROM ordenes').map((o) => [o.id, o.estado]),
    );
    const ultimo = new Map<number, string>();
    for (const h of historial) {
      const anterior = ultimo.get(h.orden_id) ?? null;
      expect(h.de, `orden ${h.orden_id}`).toBe(anterior);
      if (h.de !== null) expect(permitidas.has(`${h.de}>${h.a}`), `${h.de} → ${h.a}`).toBe(true);
      ultimo.set(h.orden_id, h.a);
    }
    for (const [id, estado] of estados) expect(ultimo.get(id), `orden ${id}`).toBe(estado);
  });

  it('las horas de uso de cada máquina son la suma de sus registros de uso, de 0,1 a 24 h cada uno', () => {
    const malas = filas(
      `SELECT a.codigo FROM activos a WHERE abs(a.horas_uso - (SELECT SUM(horas) FROM usos u WHERE u.activo_id = a.id)) > 0.01`,
    );
    expect(malas).toEqual([]);
    expect(filas('SELECT id FROM usos WHERE horas < 0.1 OR horas > 24')).toEqual([]);
  });

  it('sin datos personales reales: todos los correos son de dominios reservados (.example)', () => {
    expect(filas("SELECT email FROM usuarios WHERE email NOT LIKE '%.example'")).toEqual([]);
  });

  it('con la misma semilla sale lo mismo', () => {
    expect(generar({ contrasena: 'Prueba.Local-2026' }).resumen).toEqual(resumen);
  }, 60_000);
});
