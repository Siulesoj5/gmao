import { expect, it } from 'vitest';
import type { Esquema } from '#lib/api/client.ts';
import { otraComo } from '#lib/features/activos/otra-igual.ts';

it('otra máquina igual no se lleva lo que es solo de la primera', () => {
  const a = {
    ...{ id: 7, codigo: 'TOR-01', nombre: 'Torno', fabricante: 'Pinacho', modelo: 'S90', anio: 2012, criticidad: 'A' },
    ...{ numero_serie: 'N-1', serie_motivo: 'x', fecha_compra: '2012-01-01', fecha_puesta_servicio: '2012-02-01' },
    ...{ garantia_hasta: '2014-01-01', coste_compra: 30000, responsable_id: 3, operativo_id: 4, horas_uso: 900 },
    ...{ titularidad: 'prestada', titularidad_hasta: '2027-06-01', titularidad_notas: 'x', notas: 'Ojo al eje X' },
  } as unknown as Esquema<'Activo'>;
  const copia = otraComo(a);
  expect(copia).toMatchObject({ nombre: 'Torno', fabricante: 'Pinacho', modelo: 'S90', anio: 2012, criticidad: 'A' });
  for (const k of ['id', 'codigo', 'numero_serie', 'serie_motivo', 'fecha_compra', 'fecha_puesta_servicio'])
    expect(copia).not.toHaveProperty(k);
  for (const k of ['garantia_hasta', 'coste_compra', 'responsable_id', 'operativo_id', 'horas_uso', 'notas'])
    expect(copia).not.toHaveProperty(k);
});
