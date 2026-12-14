import { Validator } from '@seriousme/openapi-schema-validator';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { listOperations, loadContract, type ContractOperation } from '../../scripts/contracts.mjs';

const pathsDir = fileURLToPath(new URL('../../packages/contracts/paths/', import.meta.url));
const featureFiles = readdirSync(pathsDir).map((f) => f.replace(/\.yaml$/, ''));

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- documento OpenAPI sin tipar
let doc: Record<string, any>;
let ops: ContractOperation[];

beforeAll(async () => {
  doc = await loadContract();
  ops = listOperations(doc);
});

describe('contrato OpenAPI', () => {
  it('es un documento OpenAPI 3.1 válido', async () => {
    const result = await new Validator().validate(doc);
    expect(result.errors ?? []).toEqual([]);
    expect(doc.openapi).toBe('3.1.0');
  });

  it('cada operación tiene un operationId único', () => {
    const ids = ops.map((o) => o.operation.operationId);
    expect(ids.every((id) => typeof id === 'string' && /^[a-z][A-Za-z0-9]*$/.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('cada operación tiene una sola etiqueta, y es una funcionalidad de paths/', () => {
    const bad = ops.filter((o) => o.operation.tags?.length !== 1 || !featureFiles.includes(o.operation.tags[0]));
    expect(bad.map((o) => o.key)).toEqual([]);
  });

  it('cada funcionalidad de paths/ está declarada en las etiquetas del índice', () => {
    const tags = (doc.tags as { name: string }[]).map((t) => t.name).sort();
    expect(tags).toEqual([...featureFiles].sort());
  });

  it('cada operación responde con el error común cuando falla', () => {
    const bad = ops.filter((o) => !o.operation.responses?.default);
    expect(bad.map((o) => o.key)).toEqual([]);
  });

  it('cada parámetro de la ruta está declarado', () => {
    const bad = ops.filter((o) => {
      const inPath = [...o.path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      const declared = (o.operation.parameters ?? [])
        .filter((p: { in: string }) => p.in === 'path')
        .map((p: { name: string }) => p.name)
        .sort();
      return JSON.stringify(inPath) !== JSON.stringify(declared);
    });
    expect(bad.map((o) => o.key)).toEqual([]);
  });

  it('todas las operaciones están descritas: resumen, respuesta y nada pendiente', () => {
    const undescribed = ops.filter((o) => {
      const r = o.operation.responses ?? {};
      const described = Object.entries(r).some(
        ([code, res]) =>
          code !== 'default' &&
          (code === '101' || code === '204' || /^3/.test(code) || (res as { content?: unknown }).content),
      );
      const summary = String(o.operation.summary ?? '');
      return !described || !summary || /pendiente/i.test(summary) || o.operation['x-pending'];
    });
    expect(undescribed.map((o) => o.key)).toEqual([]);
  });
});
