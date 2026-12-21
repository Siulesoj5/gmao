import { describe, expect, it } from 'vitest';
import { trazadoQr } from '#lib/features/activos/qr.ts';

describe('etiqueta QR de una máquina', () => {
  it('un texto corto cabe en la versión 1 (21 módulos) más 4 de margen por lado: 29 (ISO/IEC 18004)', () => {
    const { lado, d } = trazadoQr('TOR-01');
    expect(lado).toBe(29);
    // La esquina del patrón de posición de arriba a la izquierda es negra; el margen, no.
    expect(d).toContain('M4 4h1v1h-1z');
    expect(d).not.toContain('M3 3h1v1h-1z');
  });
  it('una dirección completa necesita una versión mayor, y el lado crece de 4 en 4 módulos', () => {
    const { lado } = trazadoQr('https://gmao.example/m/CENTRO-MECANIZADO-VERTICAL-04');
    expect(lado).toBeGreaterThan(29);
    expect((lado - 8 - 21) % 4).toBe(0);
  });
});
