import type { Respuesta } from '#lib/api/client.ts';

export type Documento = Respuesta<'/api/documentos/{id}'>;
export type Revision = Documento['revisiones'][number];
export type EnLista = Respuesta<'/api/documentos'>[number];

export const TIPOS: Record<Documento['tipo'], string> = {
  manual: 'Manual',
  plano: 'Plano',
  esquema: 'Esquema',
  ficha: 'Ficha técnica',
  certificado: 'Certificado',
  instruccion: 'Instrucción',
  procedimiento: 'Procedimiento',
  protocolo: 'Protocolo',
  software: 'Programa o copia de seguridad',
  registro: 'Registro',
  normativa: 'Normativa',
  otro: 'Otro',
};

export const PROCEDENCIAS: Record<Documento['procedencia'], string> = {
  interno: 'Hecho aquí',
  fabricante: 'Del fabricante',
  proveedor: 'De un proveedor',
  autoridad: 'De la administración',
  externo: 'De otra fuente',
  desconocido: 'No se sabe',
};

export const IDIOMAS: Record<Documento['idioma'], string> = {
  es: 'Español',
  ca: 'Valenciano o catalán',
  en: 'Inglés',
  de: 'Alemán',
  fr: 'Francés',
  it: 'Italiano',
  pt: 'Portugués',
  otro: 'Otro',
};

export const SITUACIONES: Record<Documento['situacion'], { nombre: string; tono: string }> = {
  vigente: { nombre: 'Vale', tono: 'bien' },
  caducado: { nombre: 'Caducado', tono: 'alerta' },
  programado: { nombre: 'Aprobado, aún no vale', tono: '' },
  retirado: { nombre: 'Retirado', tono: 'alerta' },
  en_revision: { nombre: 'Por aprobar', tono: 'aviso' },
  borrador: { nombre: 'Borrador', tono: 'gris' },
};

export const EVENTOS: Record<Documento['eventos'][number]['tipo'], string> = {
  enviada: 'Enviada a aprobar',
  devuelta: 'Devuelta para corregir',
  publicada: 'Aprobada',
  retirado: 'Retirado',
  descartada: 'Descartada',
  visto: 'Visto bueno',
  sin_visto: 'Se sigue sin el visto bueno de',
};
