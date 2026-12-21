import type { Context } from 'hono';
import type { operations } from '@gmao/contracts';
import { readBody } from './http.ts';

export type OpId = keyof operations;

export type OpBody<Op extends OpId> = operations[Op] extends {
  requestBody?: { content: { 'application/json': infer T } };
}
  ? NonNullable<T>
  : operations[Op] extends { requestBody: { content: { 'application/json': infer T } } }
    ? T
    : never;

type JsonOf<R> = R extends { content: { 'application/json': infer T } } ? T : never;

export type OpResponse<Op extends OpId> = operations[Op] extends { responses: infer Rs }
  ? (200 extends keyof Rs ? JsonOf<Rs[200]> : never) | (201 extends keyof Rs ? JsonOf<Rs[201]> : never)
  : never;

/** Lee el cuerpo JSON tipado según el contrato de `Op`. */
export function readOpBody<Op extends OpId>(c: Context): Promise<Partial<OpBody<Op>>> {
  return readBody<OpBody<Op>>(c);
}

/** Responde JSON comprobando en compilación que el cuerpo coincide con la respuesta `200`/`201` del contrato. */
export function reply<Op extends OpId>(c: Context, data: OpResponse<Op>, status: 200 | 201 = 200): Response {
  return c.json(data, status);
}
