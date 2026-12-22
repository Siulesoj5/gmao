// Tipos globales de SvelteKit: https://svelte.dev/docs/kit/types#app.d.ts
declare global {
  namespace App {
    interface Error {
      message: string;
    }
    interface PageState {
      /** El formulario de alta que está abierto en lugar de la lista (lib/ui/pagina-alta.svelte.ts). */
      alta?: string;
    }
  }
}

export {};
