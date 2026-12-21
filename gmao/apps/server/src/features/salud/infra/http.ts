import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { reply } from '../../../shared/contract.ts';

/** Comprobar que el servidor responde. Se monta en /api/salud. */
export const salud = new Hono<AppEnv>();

salud.get('/', (c) => reply<'getSalud'>(c, { ok: true }));
