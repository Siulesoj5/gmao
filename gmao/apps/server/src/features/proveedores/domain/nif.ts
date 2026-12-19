/**
 * Comprobar el NIF de un proveedor, para no guardar números mal tecleados. El NIF lo regula el RD 1065/2007
 * (artículos 18 a 22) y el de las personas jurídicas, la Orden EHA/451/2008.
 * - DNI (8 cifras y letra) y NIE (X, Y o Z, 7 cifras y letra): la letra es la del resto de dividir el número entre 23
 *   en «TRWAGMYFPDXBNJZSQVHLCKE» (el algoritmo público del Ministerio del Interior); en el NIE, X, Y y Z valen 0, 1 y 2.
 * - NIF de personas jurídicas (letra, 7 cifras y control): se suman las cifras en posición par y el doble de las de
 *   posición impar (sumando las cifras de cada doble); el control es 10 menos la última cifra de la suma (0 si da 10),
 *   como cifra, o como letra en «JABCDEFGHI».
 * - Los NIF K, L y M (personas físicas sin DNI ni NIE) y los NIF-IVA de otros países de la UE (dos letras y de 2 a 13
 *   caracteres) solo se comprueba que tengan la forma correcta.
 */

const LETRAS_DNI = 'TRWAGMYFPDXBNJZSQVHLCKE';
const LETRAS_CONTROL = 'JABCDEFGHI';

/** Quita espacios, guiones y puntos, y pasa a mayúsculas. */
export const limpiarNif = (v: string): string => v.toUpperCase().replace(/[\s.-]/g, '');

function dni(numero: string, letra: string): boolean {
  return LETRAS_DNI[Number(numero) % 23] === letra;
}

function juridica(nif: string): boolean {
  const [letra, cifras, control] = [nif[0]!, nif.slice(1, 8), nif[8]!];
  let suma = 0;
  for (let i = 0; i < 7; i++) {
    const n = Number(cifras[i]);
    if (i % 2 === 0) {
      const doble = n * 2;
      suma += Math.floor(doble / 10) + (doble % 10);
    } else suma += n;
  }
  const digito = (10 - (suma % 10)) % 10;
  // Con letra de control: P, Q, R, S, N, W. Con cifra: A, B, E, H. El resto, cualquiera de las dos.
  if ('PQRSNW'.includes(letra)) return control === LETRAS_CONTROL[digito];
  if ('ABEH'.includes(letra)) return control === String(digito);
  return control === String(digito) || control === LETRAS_CONTROL[digito];
}

/** ¿Es válido? Vacío cuenta como válido (el NIF no es obligatorio). */
export function nifValido(v: string): boolean {
  let nif = limpiarNif(v);
  if (!nif) return true;
  if (nif.startsWith('ES')) nif = nif.slice(2);
  else if (/^[A-Z]{2}[A-Z0-9]{2,13}$/.test(nif)) return true;
  if (/^\d{8}[A-Z]$/.test(nif)) return dni(nif.slice(0, 8), nif[8]!);
  if (/^[XYZ]\d{7}[A-Z]$/.test(nif)) return dni(String('XYZ'.indexOf(nif[0]!)) + nif.slice(1, 8), nif[8]!);
  if (/^[KLM]\d{7}[A-Z]$/.test(nif)) return true;
  if (/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(nif)) return juridica(nif);
  return false;
}
