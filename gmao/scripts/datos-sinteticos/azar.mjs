// Números al azar reproducibles y las distribuciones que usa el generador de datos sintéticos.
// Fuentes de las fórmulas: docs/datos-sinteticos.md, apartado «Modelos estadísticos».

/** Generador mulberry32: con la misma semilla, la misma secuencia. Devuelve números en [0, 1). */
export function crearAzar(semilla) {
  let a = semilla >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const az = {
    u,
    /** Uniforme en [min, max). */
    entre: (min, max) => min + (max - min) * u(),
    /** Entero uniforme en [min, max]. */
    entero: (min, max) => min + Math.floor(u() * (max - min + 1)),
    /** true con probabilidad p. */
    si: (p) => u() < p,
    /** Un elemento de la lista, al azar. */
    uno: (lista) => lista[Math.floor(u() * lista.length)],
    /** Normal tipificada (Box-Muller). */
    normal: () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()),
    /** Lognormal dada su mediana y la desviación típica de ln(x). */
    lognormal: (mediana, sigma) => mediana * Math.exp(sigma * az.normal()),
    /** Weibull de dos parámetros (forma β, escala η), por inversión: η·(−ln(1−U))^(1/β). */
    weibull: (beta, eta) => weibullInversa(u(), beta, eta),
    /** Exponencial de media dada. */
    exponencial: (media) => -media * Math.log(1 - u()),
    /** Elige una clave según pesos: { a: 3, b: 1 } → «a» el 75 % de las veces. */
    ponderado: (pesos) => {
      const total = Object.values(pesos).reduce((s, p) => s + p, 0);
      let x = u() * total;
      for (const [k, p] of Object.entries(pesos)) {
        x -= p;
        if (x < 0) return k;
      }
      return Object.keys(pesos).at(-1);
    },
  };
  return az;
}

/** Cuantil de la Weibull: el tiempo t con F(t) = p, siendo F(t) = 1 − exp(−(t/η)^β). */
export function weibullInversa(p, beta, eta) {
  return eta * Math.pow(-Math.log(1 - p), 1 / beta);
}

/** Función gamma (aproximación de Lanczos, g = 7, 9 coeficientes; error relativo < 1e-13 para x > 0). */
export function gamma(x) {
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
  x -= 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a;
}

/** Media de una Weibull: η·Γ(1 + 1/β). */
export const mediaWeibull = (beta, eta) => eta * gamma(1 + 1 / beta);

/** Escala η de la Weibull que tiene la media pedida: η = media / Γ(1 + 1/β). */
export const escalaWeibull = (beta, media) => media / gamma(1 + 1 / beta);
