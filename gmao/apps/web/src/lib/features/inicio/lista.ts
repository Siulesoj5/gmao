import { resolve } from '$app/paths';
import { api } from '#lib/api/client.ts';
import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
import type { Bloque } from './panel.ts';
import { diasAtraso, pedidosQueFaltan, urgentesYAtrasadas } from './taller.ts';

export type BloqueLista = Exclude<
  Bloque,
  'cifras' | 'por_hacer' | 'mis_avisos' | 'preventivo' | 'indicadores' | 'accesos'
>;
type Tono = '' | 'rojo' | 'ambar';
/** Lo que pinta una pieza de lista: unas cuentas, unas filas y a dónde se va a verlo todo. */
export interface Contenido {
  cuentas: { n: string; texto: string; tono: Tono }[];
  filas: { clave: string; texto: string; ruta: string | null; detalle: string; tono: Tono }[];
  /** Lo que se dice si no hay filas. */
  vacio: string;
  todo: { ruta: string; texto: string };
}

const FILAS = 6;
const cuenta = (n: number, texto: string, tono: Tono = '') => ({ n: String(n), texto, tono: n ? tono : ('' as const) });
const dias = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
const orden = (id: number) => resolve('/ordenes/[id]', { id: String(id) });

/** Lo que tarda es el panel del taller, y varias piezas salen de él: se pide una vez para las que salen a la vez. */
let pedido: { cuando: number; datos: ReturnType<typeof pedirTaller> } | null = null;
const pedirTaller = () => api('GET', '/api/panel');
function taller() {
  if (!pedido || Date.now() - pedido.cuando > 5000) pedido = { cuando: Date.now(), datos: pedirTaller() };
  return pedido.datos;
}

const CARGAR: Record<BloqueLista, () => Promise<Contenido>> = {
  async urgentes() {
    const hoy = fechaLocal();
    const l = urgentesYAtrasadas(await api('GET', '/api/ordenes', { query: { estado: 'abiertas' } }), hoy);
    return {
      cuentas: [],
      filas: l.slice(0, FILAS).map((o) => {
        const atraso = diasAtraso(o.fecha_programada, hoy);
        return {
          clave: String(o.id),
          texto: `${o.activo_codigo} · ${o.titulo}`,
          ruta: orden(o.id),
          detalle: o.maquina_parada ? 'máquina parada' : atraso ? `atrasada ${dias(atraso)}` : 'urgente',
          tono: o.maquina_parada || !atraso ? 'rojo' : 'ambar',
        };
      }),
      vacio: 'No hay nada urgente ni atrasado.',
      todo: { ruta: resolve('/ordenes'), texto: l.length > FILAS ? `Ver las ${l.length}` : 'Ver órdenes' },
    };
  },
  async maquinas() {
    const l = (await api('GET', '/api/activos')).filter((a) => a.estado !== 'baja');
    const paradas = l
      .filter((a) => a.estado === 'parada')
      .sort((a, b) => a.criticidad.localeCompare(b.criticidad) || a.codigo.localeCompare(b.codigo));
    return {
      cuentas: [
        cuenta(l.length - paradas.length, 'en servicio'),
        cuenta(paradas.length, paradas.length === 1 ? 'parada' : 'paradas', 'rojo'),
      ],
      filas: paradas.slice(0, FILAS).map((a) => ({
        clave: String(a.id),
        texto: `${a.codigo} · ${a.nombre}`,
        ruta: resolve('/activos/[id]', { id: String(a.id) }),
        detalle: a.criticidad === 'A' ? 'crítica' : '',
        tono: 'rojo',
      })),
      vacio: 'No hay ninguna parada.',
      todo: { ruta: resolve('/activos'), texto: 'Ver máquinas' },
    };
  },
  async documentos() {
    const l = await api('GET', '/api/documentos');
    const suyos = l.filter((d) => d.por_leer || d.por_mirar);
    const aprobar = l.filter((d) => d.abierta?.estado === 'en_revision').length;
    return {
      cuentas: aprobar ? [cuenta(aprobar, 'por aprobar', 'ambar')] : [],
      filas: suyos.slice(0, FILAS).map((d) => ({
        clave: String(d.id),
        texto: d.titulo,
        ruta: resolve('/documentos/[id]', { id: String(d.id) }),
        detalle: d.por_mirar ? 'tu visto bueno' : 'por leer',
        tono: 'ambar',
      })),
      vacio: 'No tienes nada que leer.',
      todo: { ruta: resolve('/documentos'), texto: 'Ver documentos' },
    };
  },
  async calidad() {
    const l = (await api('GET', '/api/calidad')).pendientes;
    const prisa = l.filter((x) => x.prisa);
    return {
      cuentas: [cuenta(l.length, 'pendientes'), cuenta(prisa.length, 'con prisa', 'rojo')],
      filas: [...prisa, ...l.filter((x) => !x.prisa)].slice(0, FILAS).map((x) => ({
        clave: `${x.tipo}-${x.id}-${x.que}`,
        texto: x.titulo,
        ruta: null,
        detalle: x.fecha ? fecha(x.fecha) : (x.responsable ?? 'sin responsable'),
        tono: x.prisa ? 'rojo' : '',
      })),
      vacio: 'No hay nada pendiente.',
      todo: { ruta: resolve('/calidad'), texto: 'Ver calidad' },
    };
  },
  async almacen() {
    const s = (await taller()).stock;
    return {
      cuentas: s
        ? [
            cuenta(s.critico, 'en estado crítico', 'rojo'),
            cuenta(s.seguridad, 'por debajo del mínimo', 'ambar'),
            cuenta(s.a_pedir, 'a pedir'),
          ]
        : [],
      filas: (s?.articulos ?? []).slice(0, FILAS).map((a) => ({
        clave: String(a.id),
        texto: `${a.codigo} · ${a.descripcion}`,
        ruta: resolve('/almacen/[id]', { id: String(a.id) }),
        detalle: `quedan ${numero(a.disponible)}`,
        tono: a.nivel === 'critico' ? 'rojo' : 'ambar',
      })),
      vacio: 'No falta nada.',
      todo: { ruta: resolve('/almacen'), texto: 'Ver almacén' },
    };
  },
  async pedidos() {
    const hoy = fechaLocal();
    const l = pedidosQueFaltan(await api('GET', '/api/almacen/pedidos'));
    const tarde = l.filter((p) => p.fecha_prevista && p.fecha_prevista < hoy).length;
    return {
      cuentas: [cuenta(l.length, 'por llegar'), cuenta(tarde, 'con retraso', 'rojo')],
      filas: l.slice(0, FILAS).map((p) => ({
        clave: String(p.id),
        texto: `${p.proveedor}${p.referencia ? ` · ${p.referencia}` : ''}`,
        ruta: resolve('/almacen/pedidos/[id]', { id: String(p.id) }),
        detalle: p.fecha_prevista ? fecha(p.fecha_prevista) : 'sin fecha',
        tono: p.fecha_prevista && p.fecha_prevista < hoy ? 'rojo' : '',
      })),
      vacio: 'No se espera ninguno.',
      todo: {
        ruta: `${resolve('/almacen')}?pestana=pedidos`,
        texto: l.length > FILAS ? `Ver los ${l.length}` : 'Ver pedidos',
      },
    };
  },
  async caducidades() {
    const l = (await taller()).caducidades;
    return {
      cuentas: [],
      filas: l.slice(0, FILAS).map((x, i) => ({
        clave: `${x.tipo}-${x.id}-${i}`,
        texto: x.nombre,
        ruta: null,
        detalle: x.estado === 'caducada' ? 'caducada' : fecha(x.fecha),
        tono: x.estado === 'caducada' ? 'rojo' : 'ambar',
      })),
      vacio: 'No caduca nada pronto.',
      todo: { ruta: resolve('/panel'), texto: l.length > FILAS ? `Ver las ${l.length}` : 'Ver el taller' },
    };
  },
  async costes() {
    const p = await taller();
    const importe = (n: number) =>
      `${n.toLocaleString('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' })} ${p.moneda.simbolo}`;
    return {
      cuentas: p.coste_mes
        ? [
            { n: importe(p.coste_mes.total), texto: 'en total', tono: '' },
            { n: importe(p.coste_mes.externo), texto: 'de proveedores', tono: '' },
          ]
        : [],
      filas: [],
      vacio: '',
      todo: { ruta: resolve('/costes'), texto: 'Ver costes' },
    };
  },
};

export const cargar = (b: BloqueLista): Promise<Contenido> => CARGAR[b]();
