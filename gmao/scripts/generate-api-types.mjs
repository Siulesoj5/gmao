#!/usr/bin/env node
// Genera packages/contracts/generated/api.d.ts a partir del contrato.
//   npm run contracts:types           lo escribe
//   npm run contracts:types -- --check falla si no está al día (lo usa el CI)
import openapiTS, { astToString } from 'openapi-typescript';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadContract } from './contracts.mjs';

export const OUT = fileURLToPath(new URL('../packages/contracts/generated/api.d.ts', import.meta.url));
const HEADER = '// Generado por scripts/generate-api-types.mjs a partir de packages/contracts. No se edita a mano.\n\n';

/** Devuelve el texto de los tipos de TypeScript del contrato. */
export async function generateTypes() {
  const ast = await openapiTS(await loadContract(), { alphabetize: true });
  return HEADER + astToString(ast);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = await generateTypes();
  if (process.argv.includes('--check')) {
    let current = '';
    try {
      current = readFileSync(OUT, 'utf8');
    } catch {
      /* no existe todavía */
    }
    if (current !== text) {
      console.error('packages/contracts/generated/api.d.ts no está al día. Ejecuta: npm run contracts:types');
      process.exit(1);
    }
    console.log('Los tipos del contrato están al día.');
  } else {
    mkdirSync(fileURLToPath(new URL('.', `file://${OUT}`)), { recursive: true });
    writeFileSync(OUT, text);
    console.log(`Escrito ${OUT}`);
  }
}
