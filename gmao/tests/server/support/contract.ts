import { bundle, createConfig } from '@redocly/openapi-core';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { CONTRACT, METHODS } from '../../../scripts/contracts.mjs';

interface ParamSpec {
  name: string;
  required?: boolean;
  schema?: object;
}

interface RouteValidator {
  method: string;
  regex: RegExp;
  requestValidator?: ValidateFunction;
  queryValidator?: ValidateFunction;
  validators: Map<string, ValidateFunction>;
}

const ERROR_CODES = ['400', '401', '403', '404', '409', '410', '415', '429', '503'] as const;
const FALLBACK_ERROR_SCHEMA = {
  type: 'object',
  required: ['error'],
  properties: { error: { type: 'string' } },
};

let compiledPromise: Promise<{ routes: RouteValidator[]; fallbackError: ValidateFunction }> | undefined;

async function loadValidators(): Promise<{ routes: RouteValidator[]; fallbackError: ValidateFunction }> {
  const config = await createConfig({});
  const { bundle: doc } = await bundle({ ref: CONTRACT, config, dereference: true });
  // OpenAPI 3.1 usa JSON Schema 2020-12. `strict: false` deja pasar las palabras propias de OpenAPI (example…).
  const options = { allErrors: true, strict: false, validateSchema: false } as const;
  const ajv = addFormats(new Ajv2020(options));
  const queryAjv = addFormats(new Ajv2020({ ...options, coerceTypes: true }));
  const fallbackError = ajv.compile(FALLBACK_ERROR_SCHEMA);
  const routes: RouteValidator[] = [];
  const paths = (doc.parsed as { paths?: Record<string, Record<string, unknown>> }).paths ?? {};

  for (const [pattern, item] of Object.entries(paths)) {
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{[^}]+\\\}/g, '[^/]+');
    const regex = new RegExp(`^${escaped}$`);
    const itemParams = (item.parameters as ParamSpec[] | undefined) ?? [];

    for (const method of METHODS) {
      const op = item[method] as
        | {
            parameters?: ParamSpec[];
            requestBody?: { content?: Record<string, { schema?: object }> };
            responses?: Record<string, { content?: Record<string, { schema?: object }> }>;
          }
        | undefined;
      if (!op?.responses) continue;
      const reqSchema = op.requestBody?.content?.['application/json']?.schema;
      const requestValidator = reqSchema ? ajv.compile(reqSchema) : undefined;

      const queryParams = [...itemParams, ...(op.parameters ?? [])].filter(
        (p) => (p as ParamSpec & { in?: string }).in === 'query' && p.schema,
      );
      let queryValidator: ValidateFunction | undefined;
      if (queryParams.length) {
        queryValidator = queryAjv.compile({
          type: 'object',
          properties: Object.fromEntries(queryParams.map((p) => [p.name, p.schema!])),
          required: queryParams.filter((p) => p.required).map((p) => p.name),
        });
      }

      const validators = new Map<string, ValidateFunction>();
      for (const code of ['200', '201', ...ERROR_CODES]) {
        const schema = op.responses[code]?.content?.['application/json']?.schema;
        if (schema) validators.set(code, ajv.compile(schema));
      }
      if (validators.size || requestValidator || queryValidator) {
        routes.push({ method: method.toUpperCase(), regex, requestValidator, queryValidator, validators });
      }
    }
  }
  return { routes, fallbackError };
}

function getCompiled() {
  compiledPromise ??= loadValidators();
  return compiledPromise;
}

function matchRoute(routes: RouteValidator[], method: string, path: string): RouteValidator | undefined {
  const pathname = path.split('?')[0]!;
  if (!pathname.startsWith('/api/')) return undefined;
  const upper = method.toUpperCase();
  return routes.find((r) => r.method === upper && r.regex.test(pathname));
}

/** Valida que los query params de una petición cumplen el esquema declarado en `openapi.yaml`. */
export async function assertContractQuery(method: string, path: string): Promise<void> {
  const idx = path.indexOf('?');
  if (idx === -1) return;
  const { routes } = await getCompiled();
  const match = matchRoute(routes, method, path);
  const validate = match?.queryValidator;
  if (!validate) return;
  const params = Object.fromEntries(new URLSearchParams(path.slice(idx + 1)));
  if (!validate(params)) {
    const details = (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? ''}`).join('; ');
    throw new Error(`Query fuera de contrato en ${method.toUpperCase()} ${path.split('?')[0]}: ${details}`);
  }
}

/** Valida que un cuerpo de petición JSON cumple su esquema en `openapi.yaml`. */
export async function assertContractRequest(method: string, path: string, body: unknown): Promise<void> {
  if (body === undefined) return;
  const { routes } = await getCompiled();
  const match = matchRoute(routes, method, path);
  const validate = match?.requestValidator;
  if (!validate) return;
  if (!validate(body)) {
    const details = (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? ''}`).join('; ');
    throw new Error(`Petición fuera de contrato en ${method.toUpperCase()} ${path.split('?')[0]}: ${details}`);
  }
}

/** Valida que una respuesta JSON (`200`/`201` o error `4xx`) de `createTestServer` cumple su esquema en `openapi.yaml`. */
export async function assertContractResponse(method: string, path: string, res: Response): Promise<void> {
  const pathname = path.split('?')[0]!;
  if (!pathname.startsWith('/api/')) return;
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) return;

  const isSuccess = res.status === 200 || res.status === 201;
  const isClientError = res.status >= 400 && res.status < 500;
  if (!isSuccess && !isClientError) return;

  const { routes, fallbackError } = await getCompiled();
  const match = matchRoute(routes, method, path);
  const validate = match?.validators.get(String(res.status)) ?? (isClientError ? fallbackError : undefined);
  if (!validate) return;

  const data: unknown = await res.clone().json();
  if (!validate(data)) {
    const details = (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? ''}`).join('; ');
    throw new Error(`Respuesta fuera de contrato en ${method.toUpperCase()} ${pathname} (${res.status}): ${details}`);
  }
}
