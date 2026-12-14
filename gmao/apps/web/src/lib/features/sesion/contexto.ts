import { getContext, setContext } from 'svelte';
import type { Sesion } from './sesion.svelte.ts';

const KEY = Symbol('sesion');

/** La sesión, para cualquier componente de debajo del layout. */
export const ponerSesion = (s: Sesion): Sesion => setContext(KEY, s);
export const leerSesion = (): Sesion => getContext<Sesion>(KEY);
