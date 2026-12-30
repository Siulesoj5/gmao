import { describe, expect, it } from 'vitest';
import { alertaCopias, type Apunte } from '../../../apps/server/src/features/copias/domain/estado.ts';

const ahora = new Date('2026-12-30T12:00:00Z');
const a = (operacion: Apunte['operacion'], resultado: Apunte['resultado'], creado: string, detalle = ''): Apunte => ({
  operacion,
  resultado,
  creado,
  detalle,
});

describe('estado de las copias', () => {
  it('sin nada informado no avisa; con una copia buena reciente, tampoco', () => {
    expect(alertaCopias([], ahora)).toBeNull();
    expect(alertaCopias([a('crear', 'bien', '2026-12-30 02:00:00')], ahora)).toBeNull();
  });

  it('cuenta las horas desde la última copia buena (26 por defecto)', () => {
    // De 2026-12-29 09:00 a 2026-12-30 12:00 van 27 horas.
    expect(alertaCopias([a('crear', 'bien', '2026-12-29 09:00:00')], ahora)).toBe(
      'No hay una copia buena desde hace 27 horas',
    );
    expect(alertaCopias([a('crear', 'bien', '2026-12-29 09:00:00')], ahora, 30)).toBeNull();
  });

  it('la última copia mala manda, aunque antes hubiera buenas; una buena después lo arregla', () => {
    const buena = a('crear', 'bien', '2026-12-30 01:00:00');
    const mala = a('crear', 'mal', '2026-12-30 02:00:00', 'Disco lleno');
    expect(alertaCopias([buena, mala], ahora)).toBe('La última copia falló: Disco lleno');
    expect(alertaCopias([buena, mala, a('crear', 'bien', '2026-12-30 03:00:00')], ahora)).toBeNull();
    expect(alertaCopias([a('comprobar', 'bien', '2026-12-30 03:00:00')], ahora)).toBe('No consta ninguna copia buena');
    expect(alertaCopias([buena, a('comprobar', 'mal', '2026-12-30 03:00:00')], ahora)).toBe(
      'La última comprobación falló',
    );
  });
});
