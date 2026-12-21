// Lo mínimo de `$app/paths` de SvelteKit para probar componentes sueltos: rellena los [parámetros] de la ruta.

export function resolve(route: string, params: Record<string, string> = {}): string {
  return route.replace(/\[(?:\.\.\.)?(\w+)\]/g, (_, k: string) => params[k] ?? '');
}
