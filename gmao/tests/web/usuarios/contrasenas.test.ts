import { describe, expect, it } from 'vitest';
import { contrasenaAlAzar } from '../../../apps/web/src/lib/features/usuarios/contrasenas.ts';

describe('contraseña de un solo uso', () => {
  it('son cuatro grupos de cuatro, sin signos que se confundan, y no se repite', () => {
    const muchas = Array.from({ length: 200 }, () => contrasenaAlAzar());
    for (const c of muchas) expect(c).toMatch(/^[a-hjkmnp-y3-9z]{4}(-[a-hjkmnp-y3-9z]{4}){3}$/);
    expect(new Set(muchas).size).toBe(200);
  });

  it('descarta los bytes que harían salir más unos signos que otros', () => {
    // 256 - 256 % 30 = 240: del 240 en adelante no vale; 0 es la primera letra y 29 el último número.
    const azar = (n: number) => new Uint8Array(n).fill(255).map((b, i) => (i < 4 ? [0, 29, 240, 30][i]! : b));
    expect(contrasenaAlAzar(azar)).toBe('a9aa-9aa9-aa9a-a9aa');
  });
});
