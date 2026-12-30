import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const RAIZ = fileURLToPath(new URL('../../../apps/server/src/', import.meta.url));

/** Dónde acaba la llamada que se abre en `desde`, contando paréntesis. */
function finDe(s: string, desde: number): number {
  let abiertos = 0;
  for (let i = desde; i < s.length; i++) {
    if (s[i] === '(') abiertos++;
    else if (s[i] === ')' && --abiertos === 0) return i + 1;
  }
  return s.length;
}

it('un apunte del registro de actividad no se queda preparado sin guardar', () => {
  // «auditar» devuelve la sentencia: esperarla sin .run() no hace nada, y nadie se entera de que falta el apunte.
  const olvidados: string[] = [];
  for (const f of readdirSync(RAIZ, { recursive: true, encoding: 'utf8' }).filter((x) => x.endsWith('.ts'))) {
    const s = readFileSync(RAIZ + f, 'utf8');
    for (const m of s.matchAll(/await (?:auditar|sentenciaAuditoria\w*)\(/g)) {
      const fin = finDe(s, m.index + m[0].length - 1);
      if (!/^\s*\.run\(\)/.test(s.slice(fin))) olvidados.push(`${f}:${s.slice(0, m.index).split('\n').length}`);
    }
  }
  expect(olvidados).toEqual([]);
});
