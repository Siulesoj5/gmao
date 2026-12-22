/** Nombres de los datos técnicos de rodamientos y husillos de bolas. Medidas en mm, cargas en kN. */

export const TIPOS_RODAMIENTO = {
  rigido_bolas: 'Rígido de bolas',
  contacto_angular: 'Bolas de contacto angular',
  rotula_bolas: 'Rótula de bolas',
  rodillos_cilindricos: 'Rodillos cilíndricos',
  rodillos_conicos: 'Rodillos cónicos',
  rotula_rodillos: 'Rótula de rodillos',
  agujas: 'Agujas',
  axial: 'Axial',
} as const;

export interface CampoTecnico<K extends string> {
  clave: K;
  nombre: string;
  unidad: string;
  obligatorio?: boolean;
  /** Se cuenta de uno en uno. */
  entero?: boolean;
}

export const CAMPOS_RODAMIENTO = [
  { clave: 'diametro_interior', nombre: 'Diámetro interior d', unidad: 'mm', obligatorio: true },
  { clave: 'diametro_exterior', nombre: 'Diámetro exterior D', unidad: 'mm', obligatorio: true },
  { clave: 'ancho', nombre: 'Ancho B', unidad: 'mm' },
  { clave: 'carga_dinamica', nombre: 'Carga dinámica C', unidad: 'kN' },
  { clave: 'carga_estatica', nombre: 'Carga estática C0', unidad: 'kN' },
  { clave: 'carga_fatiga', nombre: 'Límite de fatiga Cu', unidad: 'kN' },
  { clave: 'velocidad_limite', nombre: 'Velocidad límite', unidad: 'rpm' },
  { clave: 'elementos', nombre: 'Elementos rodantes Z', unidad: '', entero: true },
  { clave: 'diametro_elemento', nombre: 'Diámetro del elemento Dw', unidad: 'mm' },
  { clave: 'diametro_paso', nombre: 'Diámetro de paso Dpw', unidad: 'mm' },
  { clave: 'angulo_contacto', nombre: 'Ángulo de contacto', unidad: '°' },
] as const satisfies readonly CampoTecnico<string>[];

export const CAMPOS_HUSILLO = [
  { clave: 'diametro_nominal', nombre: 'Diámetro nominal d0', unidad: 'mm', obligatorio: true },
  { clave: 'paso', nombre: 'Paso Ph', unidad: 'mm', obligatorio: true },
  { clave: 'diametro_bola', nombre: 'Diámetro de las bolas', unidad: 'mm' },
  { clave: 'vueltas_cargadas', nombre: 'Vueltas cargadas', unidad: '' },
  { clave: 'longitud_roscada', nombre: 'Longitud roscada', unidad: 'mm' },
  { clave: 'clase_tolerancia', nombre: 'Clase de tolerancia', unidad: 'ISO 3408-3', entero: true },
  { clave: 'carga_dinamica', nombre: 'Carga dinámica Ca', unidad: 'kN' },
  { clave: 'carga_estatica', nombre: 'Carga estática C0a', unidad: 'kN' },
  { clave: 'velocidad_limite', nombre: 'Velocidad límite', unidad: 'rpm' },
] as const satisfies readonly CampoTecnico<string>[];

export const FRECUENCIAS = {
  pista_exterior: 'Pista exterior (BPFO)',
  pista_interior: 'Pista interior (BPFI)',
  elemento: 'Elemento rodante (BSF)',
  jaula: 'Jaula (FTF)',
} as const;
