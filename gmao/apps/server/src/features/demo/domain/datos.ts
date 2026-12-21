/**
 * Datos de demostración: un grupo industrial inventado con dos plantas en marcha, una en alta y un entorno de pruebas.
 * Sirven para enseñar el programa sin cargar datos reales. Todos los nombres, correos y empresas son ficticios
 * (dominio .example, reservado para ejemplos por la RFC 2606).
 */

/** Días desde hoy (negativos, hacia atrás) en formato AAAA-MM-DD. */
export const enDias = (hoy: string, dias: number): string =>
  new Date(Date.parse(`${hoy}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);

export const ORGANIZACIONES_DEMO = [
  { clave: 'norte', codigo: 'PLANTA-NORTE', nombre: 'Planta Norte', nivel: 'PLANTA', estado: 'activa' },
  { clave: 'sur', codigo: 'PLANTA-SUR', nombre: 'Planta Sur', nivel: 'PLANTA', estado: 'activa' },
  { clave: 'este', codigo: 'PLANTA-ESTE', nombre: 'Planta Este (en montaje)', nivel: 'PLANTA', estado: 'alta' },
] as const;
export type ClaveOrg = (typeof ORGANIZACIONES_DEMO)[number]['clave'] | 'grupo';

export const PERSONAS_DEMO = [
  { clave: 'lucia', org: 'norte', nombre: 'Lucía Ferrer', rol: 'responsable', especialidad: 'mecanica', coste: 38 },
  { clave: 'andres', org: 'norte', nombre: 'Andrés Molina', rol: 'tecnico', especialidad: 'electrica', coste: 30 },
  { clave: 'sara', org: 'norte', nombre: 'Sara Vidal', rol: 'tecnico', especialidad: 'mecanica', coste: 30 },
  { clave: 'pablo', org: 'norte', nombre: 'Pablo Ortega', rol: 'operador', especialidad: '', coste: 24 },
  { clave: 'elena', org: 'grupo', nombre: 'Elena Ruiz', rol: 'consulta', especialidad: '', coste: null },
  { clave: 'javier', org: 'sur', nombre: 'Javier Navarro', rol: 'responsable', especialidad: 'mecanica', coste: 38 },
  {
    clave: 'nuria',
    org: 'sur',
    nombre: 'Nuria Campos',
    rol: 'tecnico',
    especialidad: 'neumatica_hidraulica',
    coste: 30,
  },
  { clave: 'soporte', org: 'grupo', nombre: 'Soporte técnico', rol: 'soporte', especialidad: '', coste: null },
] as const;
export type ClavePersona = (typeof PERSONAS_DEMO)[number]['clave'];

/** Correo ficticio a partir de la clave: lucia@demo.example. */
export const correoDemo = (clave: string): string => `${clave}@demo.example`;

export const PROVEEDORES_DEMO = [
  {
    clave: 'electrica',
    codigo: 'DEMO-ELEC',
    nombre: 'Instalaciones Eléctricas Demo',
    tipo: 'servicio_tecnico',
    hasta: 365,
    alcance: 'Alta tensión e inspecciones reglamentarias',
  },
  {
    clave: 'hidraulica',
    codigo: 'DEMO-HIDR',
    nombre: 'Hidráulica Demo',
    tipo: 'servicio_tecnico',
    hasta: 10,
    alcance: 'Reparación de cilindros y grupos hidráulicos',
  },
  {
    clave: 'gruas',
    codigo: 'DEMO-GRUA',
    nombre: 'Elevación Demo',
    tipo: 'subcontrata',
    hasta: -20,
    alcance: 'Carretillas y puentes grúa',
  },
  {
    clave: 'rodamientos',
    codigo: 'DEMO-ROD',
    nombre: 'Rodamientos Demo',
    tipo: 'repuestos',
    hasta: null,
    alcance: 'Suministro en consigna',
  },
] as const;

export const ARTICULOS_DEMO = [
  {
    clave: 'rod',
    codigo: 'DEMO-6205',
    descripcion: 'Rodamiento rígido de bolas 6205-2RS',
    familia: 'ROD',
    clase: 'repuesto',
    precio: 6.4,
    minimo: 4,
    critico: 2,
    punto: 6,
  },
  {
    clave: 'correa',
    codigo: 'DEMO-SPZ1250',
    descripcion: 'Correa trapecial SPZ 1250',
    familia: 'TRA',
    clase: 'repuesto',
    precio: 11.2,
    minimo: 3,
    critico: 2,
    punto: 4,
  },
  {
    clave: 'aceite',
    codigo: 'DEMO-HLP46',
    descripcion: 'Aceite hidráulico HLP 46 (litros)',
    familia: null,
    clase: 'consumible',
    precio: 3.1,
    minimo: 40,
    critico: 0,
    punto: 60,
  },
  {
    clave: 'llave',
    codigo: 'DEMO-LLDIN',
    descripcion: 'Llave dinamométrica 20-100 N·m',
    familia: null,
    clase: 'herramienta',
    precio: 145,
    minimo: 0,
    critico: 0,
    punto: null,
  },
  {
    clave: 'micro',
    codigo: 'DEMO-MIC25',
    descripcion: 'Micrómetro de exteriores 0-25 mm',
    familia: null,
    clase: 'instrumento',
    precio: 89,
    minimo: 0,
    critico: 0,
    punto: null,
    calibracion: 12,
  },
  {
    clave: 'multi',
    codigo: 'DEMO-MULTI',
    descripcion: 'Multímetro CAT III',
    familia: null,
    clase: 'instrumento',
    precio: 120,
    minimo: 0,
    critico: 0,
    punto: null,
    calibracion: -5,
  },
] as const;
