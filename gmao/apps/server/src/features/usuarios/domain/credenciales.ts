import { fail } from '../../../shared/errors.ts';
import { text } from '../../../shared/http.ts';

/** Email en minúsculas y con forma de email. */
export function checkEmail(value: unknown): string {
  const email = text(value, 'el email', 200).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(400, 'Email no válido');
  return email;
}

/** Contraseña de entre 10 y 200 caracteres. Es lo mínimo para cualquier contraseña, también la inicial. */
export function checkPassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < 10) fail(400, 'La contraseña debe tener al menos 10 caracteres');
  if (value.length > 200) fail(400, 'La contraseña es demasiado larga');
  return value;
}

/**
 * La contraseña que pone cada persona para sí: además de `checkPassword`, mayúscula, minúscula, número y símbolo,
 * y sin su nombre ni la parte de su email antes de la @.
 */
export function strongPassword(value: unknown, owner: { nombre: string; email: string }): string {
  const s = checkPassword(value);
  if (!/[a-zà-ÿñ]/.test(s) || !/[A-ZÀ-ÝÑ]/.test(s)) fail(400, 'La contraseña tiene que tener mayúsculas y minúsculas');
  if (!/\d/.test(s)) fail(400, 'La contraseña tiene que tener algún número');
  if (!/[^\p{L}\p{N}]/u.test(s)) fail(400, 'La contraseña tiene que tener algún símbolo (por ejemplo . , - _ ! ?)');
  const low = s.toLowerCase();
  const words = [...owner.nombre.toLowerCase().split(/\s+/), owner.email.toLowerCase().split('@')[0] ?? ''];
  if (words.some((w) => w.length >= 3 && low.includes(w))) {
    fail(400, 'La contraseña no puede llevar tu nombre ni tu email');
  }
  return s;
}
