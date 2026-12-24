import { describe, expect, it } from 'vitest';
import {
  chapaOrigen,
  errorAjuste,
  mensajeCambio,
  textoPuesto,
  filasOrganizaciones,
  moduloApunte,
  porDia,
  porGrupoPermiso,
  resumenOrganizaciones,
  textoApunte,
  tituloDia,
  type OrgPlana,
} from '#lib/features/organizaciones/vista.ts';

const org = (
  id: number,
  nombre: string,
  padre_id: number | null,
  estado: OrgPlana['estado'] = 'activa',
  personas = 1,
) => ({ id, nombre, codigo: `C${id}`, padre_id, estado, personas }) satisfies OrgPlana;

const LISTA = [
  org(1, 'Grupo', null, 'activa', 3),
  org(3, 'Planta Vitoria', 2, 'prueba', 18),
  org(2, 'Mecanizados', 1, 'activa', 2),
  org(4, 'Planta Bilbao', 2, 'activa', 46),
  org(5, 'Talleres Ortiz', 1, 'archivada', 0),
  org(6, 'Calderería', 1, 'suspendida', 11),
];

describe('árbol de organizaciones', () => {
  it('cada una debajo de la suya, por nombre, sin las archivadas', () => {
    expect(filasOrganizaciones(LISTA).map((f) => [f.o.nombre, f.nivel, f.hijos])).toEqual([
      ['Grupo', 0, 2],
      ['Calderería', 1, 0],
      ['Mecanizados', 1, 2],
      ['Planta Bilbao', 2, 0],
      ['Planta Vitoria', 2, 0],
    ]);
  });

  it('plegada una, no salen las suyas; con «ver archivadas», sí salen', () => {
    expect(filasOrganizaciones(LISTA, { plegadas: [2] }).map((f) => f.o.id)).toEqual([1, 6, 2]);
    expect(filasOrganizaciones(LISTA, { archivadas: true }).map((f) => f.o.id)).toContain(5);
  });

  it('si la de arriba no se administra, sale arriba del todo', () => {
    expect(filasOrganizaciones([org(4, 'Planta Bilbao', 2)]).map((f) => f.nivel)).toEqual([0]);
  });

  it('al buscar, solo las que coinciden, sin sangrar', () => {
    expect(filasOrganizaciones(LISTA, { buscar: 'planta' }).map((f) => [f.o.id, f.nivel])).toEqual([
      [4, 0],
      [3, 0],
    ]);
  });

  it('el resumen cuenta las vivas: 5, de ellas 4 en uso, 1 suspendida y 80 personas', () => {
    expect(resumenOrganizaciones(LISTA)).toEqual({ total: 5, enUso: 4, alta: 0, suspendidas: 1, personas: 80 });
  });
});

describe('simular permisos', () => {
  it('agrupa por módulo en orden fijo y ordena por nombre', () => {
    const g = porGrupoPermiso([
      { permiso: 'almacen.ver', tiene: true, origenes: [] },
      { permiso: 'ordenes.planificar', tiene: true, origenes: [] },
      { permiso: 'ordenes.ver_todas', tiene: true, origenes: [] },
      { permiso: 'raro.x', tiene: false, origenes: [] },
    ]);
    expect(g.map((x) => [x.grupo, x.filas.map((f) => f.permiso)])).toEqual([
      ['Órdenes', ['ordenes.planificar', 'ordenes.ver_todas']],
      ['Repuestos', ['almacen.ver']],
      ['Otros', ['raro.x']],
    ]);
  });

  it('un permiso propio con fecha de fin es temporal', () => {
    expect(chapaOrigen({ tipo: 'propio', hasta: '2027-01-15' }).nombre).toBe('Propio temporal');
    expect(chapaOrigen({ tipo: 'propio', hasta: null }).nombre).toBe('Propio');
    expect(chapaOrigen({ tipo: 'rol', hasta: null }).nombre).toBe('Rol');
  });
});

describe('auditoría por días', () => {
  it('títulos: hoy, ayer y el día de la semana (el 14 de diciembre de 2026 es lunes)', () => {
    expect(tituloDia('2026-12-20', '2026-12-20')).toBe('Hoy, 20 de diciembre');
    expect(tituloDia('2026-12-19', '2026-12-20')).toBe('Ayer, 19 de diciembre');
    expect(tituloDia('2026-12-14', '2026-12-20')).toBe('Lunes, 14 de diciembre');
  });

  it('agrupa sin cambiar el orden', () => {
    const a = [{ creado: '2026-12-20 18:42:00' }, { creado: '2026-12-20 09:12:00' }, { creado: '2026-12-19 23:00:00' }];
    expect(porDia(a).map((d) => [d.dia, d.apuntes.length])).toEqual([
      ['2026-12-20', 2],
      ['2026-12-19', 1],
    ]);
  });
});

describe('textos de la auditoría', () => {
  it('sin detalle, la acción dicha como frase; con detalle, el detalle', () => {
    expect(textoApunte({ accion: 'sesion.entrada', detalle: '' })).toBe('Entró en el programa');
    expect(textoApunte({ accion: 'sesion.entrada', detalle: 'Desde otro equipo' })).toBe('Desde otro equipo');
    expect(textoApunte({ accion: 'raro.cosa', detalle: '' })).toBe('raro.cosa');
  });

  it('el módulo con mayúscula y acentos', () => {
    expect(moduloApunte({ accion: 'sesion.entrada', modulo: 'sesion' })).toBe('Sesión');
    expect(moduloApunte({ accion: 'compras.x', modulo: '' })).toBe('Compras');
  });
});

describe('comprobar un ajuste antes de guardarlo', () => {
  const dias = { nombre: 'Días', tipo: 'entero', min: 0, max: 365, opciones: null } as const;
  const importe = { nombre: 'Umbral', tipo: 'importe', min: 0, max: 1e9, opciones: null } as const;
  const moneda = {
    nombre: 'Moneda',
    tipo: 'moneda',
    min: null,
    max: null,
    opciones: [{ valor: 'EUR', nombre: 'Euro' }],
  } as const;

  it('acepta lo que acepta el servidor', () => {
    expect(errorAjuste(dias, '30')).toBe('');
    expect(errorAjuste(importe, '1500,75')).toBe('');
    expect(errorAjuste(importe, '0')).toBe('');
    expect(errorAjuste(moneda, 'EUR')).toBe('');
  });

  it('dice qué falla en lo que no vale', () => {
    expect(errorAjuste(dias, '')).toBe('Pon un valor');
    expect(errorAjuste(dias, '7.5')).toMatch(/entero/);
    expect(errorAjuste(dias, '400')).toBe('Entre 0 y 365');
    expect(errorAjuste(importe, '-3')).toMatch(/sin signo/);
    expect(errorAjuste(importe, '12.345')).toMatch(/dos decimales/);
    expect(errorAjuste(importe, '2000000000')).toMatch(/Como mucho/);
    expect(errorAjuste(moneda, 'XYZ')).toMatch(/lista/);
  });
});

describe('versiones y cambios de la configuración en la pantalla', () => {
  it('cada valor puesto se dice con palabras, y lo que no está puesto se hereda', () => {
    expect(textoPuesto(null)).toBe('Heredado');
    expect(textoPuesto({ valor: false, obligatorio: false })).toBe('No');
    expect(textoPuesto({ valor: true, obligatorio: true })).toBe('Sí, obligatorio abajo');
    expect(textoPuesto({ valor: 'USD', obligatorio: false })).toBe('USD');
    expect(textoPuesto({ valor: '1', obligatorio: false }, 'si_no')).toBe('Sí');
    expect(textoPuesto({ valor: '0', obligatorio: false }, 'si_no')).toBe('No');
    expect(textoPuesto({ valor: '1', obligatorio: false }, 'entero')).toBe('1');
  });

  it('al guardar se dice si se aplicó, si espera aprobación o si va programado', () => {
    expect(mensajeCambio({ version: 4, pendiente: null }, null)).toBe('Guardado (versión 4)');
    expect(mensajeCambio({ version: null, pendiente: { estado: 'pendiente' } }, null)).toMatch(/otra persona/);
    expect(mensajeCambio({ version: null, pendiente: { estado: 'aprobado' } }, '02/01/2027')).toBe(
      'Programado: se aplicará el 02/01/2027',
    );
  });
});
