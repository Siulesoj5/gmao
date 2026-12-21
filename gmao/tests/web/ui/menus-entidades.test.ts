import { describe, expect, it, vi } from 'vitest';
import { menuMaquina } from '#lib/features/activos/menu-maquina.ts';
import { accionesPosibles, menuOrden, type OrdenMenu } from '#lib/features/ordenes/menu-orden.ts';
import type { Permiso } from '#lib/features/sesion/sesion.svelte.ts';
import { limpiar, subopciones, type OpcionMenu } from '#lib/ui/menu.svelte.ts';

const textos = (e: ReturnType<typeof limpiar>) =>
  e.map((x) => (x === 'raya' ? '—' : 'titulo' in x ? `#${x.titulo}` : x.texto));
const quien = (permisos: Permiso[], yo = 1) => ({ yo, puede: (p: Permiso) => permisos.includes(p) });
const acciones = () => ({
  abrir: vi.fn(),
  abrirAparte: vi.fn(),
  copiar: vi.fn(),
  accion: vi.fn(),
  prioridad: vi.fn(),
  duplicar: vi.fn(),
});
const orden = (o: Partial<OrdenMenu>): OrdenMenu => ({
  id: 7,
  titulo: 'Fuga de aceite',
  estado: 'asignada',
  prioridad: 3,
  asignado_id: 2,
  activo_id: 1,
  descripcion: '',
  tipo: 'correctiva',
  especialidad: '',
  ...o,
});
const opcion = (e: ReturnType<typeof limpiar>, texto: string) =>
  e.find((x): x is OpcionMenu => x !== 'raya' && 'texto' in x && x.texto === texto);

describe('clic derecho de una orden', () => {
  it('las acciones posibles siguen las reglas del servidor', () => {
    const responsable = quien(['ordenes.planificar', 'ordenes.ejecutar']);
    expect(accionesPosibles({ estado: 'aviso', asignado_id: null }, responsable)).toEqual(['aprobar', 'rechazar']);
    expect(accionesPosibles({ estado: 'asignada', asignado_id: 2 }, responsable)).toEqual([
      'asignar',
      'iniciar',
      'cancelar',
    ]);
    // Un técnico solo empieza las suyas.
    const tecnico = quien(['ordenes.ejecutar'], 3);
    expect(accionesPosibles({ estado: 'asignada', asignado_id: 2 }, tecnico)).toEqual([]);
    expect(accionesPosibles({ estado: 'asignada', asignado_id: 3 }, tecnico)).toEqual(['iniciar']);
  });

  it('cancelar abre la orden en vez de hacerlo desde el menú', () => {
    const a = acciones();
    const e = limpiar(menuOrden(orden({}), quien(['ordenes.planificar', 'ordenes.ejecutar']), [], a));
    const estado = subopciones(opcion(e, 'Cambiar el estado')!);
    expect(textos(estado)).toEqual(['Empezar', 'Cancelar la orden…']);
    (estado[1] as OpcionMenu).hacer!();
    expect(a.abrir).toHaveBeenCalledWith(7);
    expect(a.accion).not.toHaveBeenCalled();
  });

  it('la prioridad marca la actual y quien solo avisa no la ve', () => {
    const e = limpiar(menuOrden(orden({}), quien(['ordenes.planificar']), [], acciones()));
    const p = subopciones(opcion(e, 'Prioridad')!) as OpcionMenu[];
    expect(p.find((x) => x.marcada)?.texto).toBe('Normal');
    const operario = textos(limpiar(menuOrden(orden({}), quien(['ordenes.avisar']), [], acciones())));
    expect(operario).not.toContain('Prioridad');
    expect(operario).toContain('Duplicar');
  });
});

describe('clic derecho de una máquina', () => {
  it('ofrece crear una orden a quien planifica y avisar a quien solo avisa', () => {
    const a = {
      ficha: vi.fn(),
      fichaAparte: vi.fn(),
      nuevaOrden: vi.fn(),
      ordenes: vi.fn(),
      copiar: vi.fn(),
      imprimirQr: vi.fn(),
      enlaceQr: (c: string) => `http://x/m/${c}`,
    };
    const m = { id: 4, codigo: 'TOR-05', nombre: 'Torno' };
    const planifica = textos(limpiar(menuMaquina(m, { planifica: true, avisa: true, veOrdenes: true }, a)));
    expect(planifica).toContain('Nueva orden en esta máquina');
    const avisa = limpiar(menuMaquina(m, { planifica: false, avisa: true, veOrdenes: false }, a));
    expect(textos(avisa)).toContain('Avisar de una avería');
    expect(textos(avisa)).not.toContain('Ver sus órdenes');
    opcion(avisa, 'Copiar el enlace de la etiqueta QR')!.hacer!();
    expect(a.copiar).toHaveBeenCalledWith('http://x/m/TOR-05', 'Enlace copiado');
  });
});
