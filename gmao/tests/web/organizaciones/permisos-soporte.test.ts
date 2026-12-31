import { describe, expect, it } from 'vitest';
import { PERMISOS_SOPORTE_ESCRITURA } from '#lib/features/organizaciones/etiquetas.ts';
import { PERMISOS } from '#lib/features/organizaciones/vista.ts';
import { PERMISOS_SOPORTE_ESCRITURA as DEL_SERVIDOR } from '../../../apps/server/src/features/usuarios/domain/roles.ts';

describe('lo que el soporte puede pedir cambiar', () => {
  it('la pantalla ofrece lo mismo que el servidor acepta, y cada permiso tiene su nombre', () => {
    expect([...PERMISOS_SOPORTE_ESCRITURA]).toEqual([...DEL_SERVIDOR]);
    for (const p of PERMISOS_SOPORTE_ESCRITURA) expect(PERMISOS[p]?.nombre).toBeTruthy();
  });
});
