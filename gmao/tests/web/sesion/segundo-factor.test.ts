import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { alPerderSesion, api } from '#lib/api/client.ts';
import AltaSegundoFactor from '#lib/features/sesion/AltaSegundoFactor.svelte';
import CodigoSegundoFactor from '#lib/features/sesion/CodigoSegundoFactor.svelte';
import ConfirmarIdentidad from '#lib/features/sesion/ConfirmarIdentidad.svelte';
import { Sesion } from '#lib/features/sesion/sesion.svelte.ts';
import { fakeApi, YO } from '../fake-api.ts';

afterEach(() => vi.unstubAllGlobals());

// jsdom no sabe abrir ventanas modales.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
  this.dispatchEvent(new Event('close'));
};

const escribir = (etiqueta: string | RegExp, value: string) =>
  fireEvent.input(screen.getByLabelText(etiqueta), { target: { value } });

describe('<CodigoSegundoFactor>', () => {
  it('manda el código y vuelve a cargar la sesión; sin móvil, pide uno de recuperación', async () => {
    const f = fakeApi({
      'POST /api/entrar/segundo-factor': { body: { ok: true } },
      'GET /api/yo': { body: { ...YO, segundo_factor: 'activo' } },
    });
    const sesion = new Sesion(f.fetcher);
    render(CodigoSegundoFactor, { sesion });
    await fireEvent.click(screen.getByRole('button', { name: 'No tengo el móvil' }));
    await escribir('Código de recuperación', 'ABCD-EFGH-IJKL-MNOP');
    await fireEvent.submit(screen.getByRole('button', { name: 'Entrar' }).closest('form')!);
    await vi.waitFor(() => expect(sesion.estado).toBe('dentro'));
    expect(f.calls[0]).toEqual({ key: 'POST /api/entrar/segundo-factor', body: { codigo: 'ABCD-EFGH-IJKL-MNOP' } });
  });
});

describe('<AltaSegundoFactor>', () => {
  it('contraseña, QR, primer código y códigos de recuperación, que hay que decir que se han guardado', async () => {
    const f = fakeApi({
      'POST /api/yo/segundo-factor/preparar': { body: { secreto: 'ABCDEFGH', uri: 'otpauth://totp/GMAO:ana' } },
      'POST /api/yo/segundo-factor/confirmar': { body: { codigos: ['AAAA-BBBB-CCCC-DDDD'] } },
    });
    vi.stubGlobal('fetch', f.fetcher);
    const alTerminar = vi.fn();
    render(AltaSegundoFactor, { alTerminar });
    await escribir('Tu contraseña', 'Una-buena.2027');
    await fireEvent.submit(screen.getByRole('button', { name: 'Seguir' }).closest('form')!);
    expect(await screen.findByRole('img', { name: 'Código QR del alta' })).toBeTruthy();
    expect(screen.getByText('ABCD EFGH')).toBeTruthy();
    await escribir('Código que enseña la aplicación', '123456');
    await fireEvent.submit(screen.getByRole('button', { name: 'Activar' }).closest('form')!);
    expect(await screen.findByText('AAAA-BBBB-CCCC-DDDD')).toBeTruthy();
    const fin = screen.getByRole<HTMLButtonElement>('button', { name: 'Terminar' });
    expect(fin.disabled).toBe(true);
    await fireEvent.click(screen.getByLabelText('Los he guardado'));
    await fireEvent.click(fin);
    expect(alTerminar).toHaveBeenCalledOnce();
  });
});

describe('<ConfirmarIdentidad>', () => {
  function preparar() {
    let confirmada = false;
    const f = fakeApi({
      'POST /api/yo/verificar': () => {
        confirmada = true;
        return { body: { ok: true } };
      },
      'POST /api/delegaciones/1/revocar': () =>
        confirmada ? { body: { ok: true } } : { status: 428, body: { error: 'Confirma que eres tú para seguir' } },
    });
    vi.stubGlobal('fetch', f.fetcher);
    render(ConfirmarIdentidad, { sesion: new Sesion(f.fetcher) });
    return f;
  }
  const revocar = () => api('POST', '/api/delegaciones/{id}/revocar', { params: { id: 1 } });

  it('al confirmar, la operación pedida se repite y sale bien', async () => {
    const f = preparar();
    const hecho = revocar();
    await vi.waitFor(() => expect(document.querySelector('dialog')?.open).toBe(true));
    await escribir('Tu contraseña', 'Una-buena.2027');
    await fireEvent.submit(screen.getByRole('button', { name: 'Confirmar' }).closest('form')!);
    expect(await hecho).toEqual({ ok: true });
    expect(f.calls.map((c) => c.key)).toEqual([
      'POST /api/delegaciones/1/revocar',
      'POST /api/yo/verificar',
      'POST /api/delegaciones/1/revocar',
    ]);
  });

  it('al cancelar, no se hace', async () => {
    const f = preparar();
    const hecho = revocar();
    hecho.catch(() => undefined);
    await vi.waitFor(() => expect(document.querySelector('dialog')?.open).toBe(true));
    await fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await expect(hecho).rejects.toThrow('Confirma que eres tú para seguir');
    expect(f.calls).toHaveLength(1);
  });
});

describe('sesión cerrada por el servidor', () => {
  it('avisa para volver a la pantalla de entrar', async () => {
    vi.stubGlobal('fetch', fakeApi({ 'GET /api/delegaciones': { status: 401, body: { error: 'x' } } }).fetcher);
    const perdida = vi.fn();
    const dejar = alPerderSesion(perdida);
    await expect(api('GET', '/api/delegaciones')).rejects.toThrow();
    expect(perdida).toHaveBeenCalledOnce();
    dejar();
  });
});
