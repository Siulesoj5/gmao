// Lee el contrato de packages/contracts (OpenAPI 3.1 partido en varios archivos) y lo junta en un solo documento.
import { bundle, createConfig } from '@redocly/openapi-core';
import { fileURLToPath } from 'node:url';

export const CONTRACT = fileURLToPath(new URL('../packages/contracts/openapi.yaml', import.meta.url));
export const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

/** Devuelve el contrato entero en un objeto, con las referencias entre archivos resueltas. */
export async function loadContract(ref = CONTRACT) {
  const config = await createConfig({});
  const { bundle: doc, problems } = await bundle({ ref, config, dereference: false });
  const errors = problems.filter((p) => p.severity === 'error');
  if (errors.length) throw new Error(errors.map((p) => p.message).join('\n'));
  return doc.parsed;
}

/** Lista plana de operaciones: `{ method, path, key, operation }`, con `key` como «GET /api/ordenes». */
export function listOperations(doc) {
  const out = [];
  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    for (const method of METHODS) {
      if (item[method]) out.push({ method, path, key: `${method.toUpperCase()} ${path}`, operation: item[method] });
    }
  }
  return out;
}
