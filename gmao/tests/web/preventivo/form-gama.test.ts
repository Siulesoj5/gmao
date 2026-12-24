import { render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FormGama from '#lib/features/preventivo/FormGama.svelte';
import { fakeApi } from '../fake-api.ts';

afterEach(() => vi.unstubAllGlobals());

describe('FormGama', () => {
  it('abre una gama nueva una sola vez y no borra lo que se escribe', async () => {
    const { fetcher } = fakeApi({
      'GET /api/almacen/repuestos': { body: [] },
      'GET /api/gamas': { body: [] },
    });
    vi.stubGlobal('fetch', fetcher);
    render(FormGama, { id: 'nueva', alGuardar: () => undefined, alCancelar: () => undefined });
    const nombre = (await screen.findByLabelText('Nombre de la gama')) as HTMLInputElement;
    nombre.value = 'Engrase mensual';
    nombre.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r));
    expect((screen.getByLabelText('Nombre de la gama') as HTMLInputElement).value).toBe('Engrase mensual');
  });
});
