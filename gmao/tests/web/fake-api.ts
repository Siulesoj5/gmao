type Handler = (body: unknown) => { status?: number; body: unknown };

/** Un servidor de mentira para las pruebas de la pantalla: «MÉTODO /ruta» → respuesta. Apunta cada llamada. */
export function fakeApi(routes: Record<string, Handler | { status?: number; body: unknown }>) {
  const calls: { key: string; body: unknown }[] = [];
  const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
    const path = String(input).split('?')[0];
    const key = `${init?.method ?? 'GET'} ${path}`;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ key, body });
    const r = routes[key];
    const out = typeof r === 'function' ? r(body) : (r ?? { status: 404, body: { error: 'No existe' } });
    return new Response(JSON.stringify(out.body), { status: out.status ?? 200 });
  }) as typeof fetch;
  return { fetcher, calls };
}

/** Una persona de prueba: operadora de mecánica. */
export const YO = {
  id: 1,
  nombre: 'Ana Pérez',
  email: 'ana@ejemplo.org',
  rol: 'operador',
  rol_nombre: 'Operador de máquina',
  especialidad: 'mecanica',
  permisos: ['activos.ver', 'uso.registrar', 'ordenes.avisar', 'taxonomia.ver'],
  debe_cambiar_contrasena: 0,
  viendo_por: null,
} as const;
