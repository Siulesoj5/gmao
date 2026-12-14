import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateTypes, OUT } from '../../scripts/generate-api-types.mjs';

describe('tipos generados del contrato', () => {
  it('están al día con packages/contracts', async () => {
    expect(readFileSync(OUT, 'utf8')).toBe(await generateTypes());
  });
});
