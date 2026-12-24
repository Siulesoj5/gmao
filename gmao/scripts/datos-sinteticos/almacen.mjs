#!/usr/bin/env node
// Generador del almacén sintético: proveedores, almacenes, artículos, existencias, movimientos y pedidos que encajan
// con las órdenes de trabajo del taller sintético (generar.mjs). Cada salida va a una orden que de verdad gastó ese
// material, y cada orden que estuvo «en espera» tiene su pedido, que llega cuando la orden se reanuda.
//
// Uso (desde gmao/):
//   node scripts/datos-sinteticos/almacen.mjs [--semilla 2026] [--desde 2020-09-01] [--hasta 2026-12-14]
//                                             [--salida datos-sinteticos]
//
// Qué sale: almacen.sql (para cargarlo sobre una base que ya tenga los datos de generar.mjs, con la misma semilla y
// fechas, y el almacén vacío), quitar-almacen.sql (lo deshace), gmao-sintetico-con-almacen.sqlite (la base completa)
// y resumen-almacen.json. Explicación, fuentes y supuestos: docs/datos-sinteticos.md, «Almacén».

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crearAzar } from './azar.mjs';
import { desfaseMadrid, inicioDia, laborable, local, masDias, masHoras, sello, ymd } from './calendario.mjs';
import {
  ALMACENES,
  ARTICULOS,
  FINAL,
  INCIDENCIAS,
  INDICE_PRECIOS,
  PLANES,
  PROVEEDORES,
  TRABAJOS,
} from './catalogo-almacen.mjs';
import { generar } from './generar.mjs';

const redondear = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
const DETECTADO = / \(detectado en la revisión preventiva\)$/;

/** Fecha y hora guardada (UTC) → hora local, como la usa el calendario. */
function deSello(s) {
  const t = new Date(`${s.replace(' ', 'T')}Z`);
  return masHoras(t, desfaseMadrid(masHoras(t, 1)));
}

/** Precio medio ponderado tras una entrada (igual que features/almacen/domain/valoracion.ts). */
export function precioMedio(existencias, precioActual, cantidad, precio) {
  if (existencias <= 0) return redondear(precio, 4);
  return redondear((existencias * precioActual + cantidad * precio) / (existencias + cantidad), 4);
}

/** Lo que gasta una orden: { lineas: [[artículo, cantidad]], espera: artículo que se esperó o null, externo }. */
export function materialDe(orden, az) {
  if (orden.tipo === 'preventiva') {
    const plan = PLANES.find((p) => orden.titulo.startsWith(p.inicio));
    if (!plan) throw new Error(`Plan sin material definido: ${orden.titulo}`);
    const lineas = [];
    for (const [codigo, min, max, p] of plan.usa(orden.maquina)) {
      const entera = Number.isInteger(min) && Number.isInteger(max) && esEntero(codigo);
      const cantidad = entera ? az.entero(min, max) : redondear(az.entre(min, max), 1);
      if (az.si(p)) lineas.push([codigo, cantidad]);
    }
    return { lineas, espera: null, externo: false };
  }
  const texto = orden.trabajo_realizado.replace(DETECTADO, '');
  const t = TRABAJOS.find((x) => texto.startsWith(x.inicio));
  if (!t) throw new Error(`Trabajo sin material definido: ${texto}`);
  const usa = { ...t.usa(orden.maquina) };
  let espera = null;
  if (orden.llega) {
    if (t.espera) {
      [espera] = Object.keys(t.espera);
      Object.assign(usa, t.espera);
    } else if (!t.externo) [espera] = Object.keys(usa);
  }
  return { lineas: Object.entries(usa), espera, externo: Boolean(t.externo) };
}

const POR_CODIGO = new Map(ARTICULOS.map((x) => [x.codigo, x]));
const esEntero = (codigo) => POR_CODIGO.get(codigo).unidad === 'ud';

/**
 * Añade el almacén a la base de datos `db` (en memoria, con los datos de generar.mjs).
 * Devuelve lo necesario para escribir los .sql y un resumen.
 */
export function generarAlmacen(db, { semilla = 2026, desde = '2020-09-01', hasta = '2026-12-14' } = {}) {
  const az = crearAzar(semilla * 1000 + 900);
  const fecha = (s) => local(...s.split('-').map(Number));
  const inicio = masHoras(fecha(desde), 10);
  const ahora = masHoras(fecha(hasta), 20);

  const usuarios = db.prepare('SELECT id, email, rol, creado, activo FROM usuarios').all();
  const responsables = usuarios.filter((u) => u.rol === 'responsable').sort((x, y) => (x.creado < y.creado ? -1 : 1));
  // El último responsable que ya había entrado en esa fecha: el segundo sustituye al primero.
  const responsable = (t) => responsables.filter((u) => u.creado <= sello(t)).at(-1) ?? responsables[0];

  const articulos = ARTICULOS.map((x, i) => ({
    ...x,
    id: i + 1,
    stock: 0,
    pmp: 0,
    enCamino: 0,
    avisado: 0,
    demandas: [],
  }));
  const art = new Map(articulos.map((x) => [x.codigo, x]));
  const proveedores = PROVEEDORES.map((p, i) => ({ ...p, id: i + 1 }));
  const prov = new Map(proveedores.map((p) => [p.codigo, p]));

  // Precio de compra: el de 2026 corregido por año, con la pequeña variación de cada tarifa anual.
  const tarifas = new Map();
  const precioCompra = (x, t) => {
    const clave = `${x.codigo}:${t.getUTCFullYear()}`;
    if (!tarifas.has(clave))
      tarifas.set(clave, redondear(x.precio * INDICE_PRECIOS[t.getUTCFullYear()] * az.entre(0.97, 1.03)));
    return tarifas.get(clave);
  };

  // ─── Qué gastó cada orden y cuándo ───
  const ordenes = db
    .prepare(
      `SELECT o.id, o.tipo, o.titulo, o.trabajo_realizado, o.inicio, o.fin, o.asignado_id, o.coste_materiales,
         a.codigo AS maquina,
         (SELECT MIN(h.creado) FROM ordenes_historial h WHERE h.orden_id = o.id AND h.a = 'en_espera') AS espera,
         (SELECT MIN(h.creado) FROM ordenes_historial h WHERE h.orden_id = o.id AND h.de = 'en_espera') AS llega
       FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.estado IN ('terminada', 'cerrada') ORDER BY o.id`,
    )
    .all();
  const externas = [];
  const salidas = [];
  for (const o of ordenes) {
    const { lineas, espera, externo } = materialDe(o, az);
    if (externo) externas.push(o.id);
    const ini = deSello(o.inicio);
    const fin = deSello(o.fin);
    const llega = o.llega ? deSello(o.llega) : null;
    const pide = o.espera ? deSello(o.espera) : null;
    const base = llega ?? ini;
    for (const [codigo, cantidad] of lineas) {
      const t = new Date(base.getTime() + Math.min((fin - base) * 0.5, az.entre(5, 25) * 60_000));
      const s = { t, orden: o, x: art.get(codigo), cantidad, esperada: codigo === espera, pide, llega };
      salidas.push(s);
      s.x.demandas.push(s);
    }
  }
  salidas.sort((p, q) => p.t - q.t);
  for (const x of articulos) x.demandas.sort((p, q) => p.t - q.t);

  // ─── Agenda de sucesos ───
  const agenda = [];
  let turno = 0;
  const apuntar = (t, hacer) => t <= ahora && agenda.push({ t, n: turno++, hacer });

  const movimientos = [];
  const mover = (x, t, tipo, cantidad, precio, o = {}) => {
    if (tipo === 'entrada' || (tipo === 'ajuste' && o.inicial)) x.pmp = precioMedio(x.stock, x.pmp, cantidad, precio);
    x.stock = redondear(x.stock + cantidad, 4);
    if (x.stock < 0) throw new Error(`${x.codigo} se queda en negativo el ${ymd(t)}`);
    movimientos.push({
      x,
      t,
      tipo,
      cantidad,
      precio,
      orden: null,
      pedido: null,
      usuario: responsable(t).id,
      comentario: '',
      ...o,
    });
  };

  /**
   * Lo que se gastará desde ahora hasta la próxima vez que el artículo falte (una orden que lo esperó). No se puede
   * tener más que eso, o no habría hecho falta esperar. null: no vuelve a faltar.
   */
  const hastaQueFalte = (x, t) => {
    const i = x.demandas.findIndex((d) => d.esperada && d.pide > t);
    if (i < 0) return null;
    return redondear(
      x.demandas
        .slice(0, i)
        .filter((d) => d.t > t)
        .reduce((s, d) => s + d.cantidad, 0),
      4,
    );
  };

  // ─── Pedidos ───
  const pedidos = [];
  const numeroEnAnio = new Map();
  /** Hace un pedido. `llega`: cuándo llega si ya se sabe (una orden lo estaba esperando). */
  function pedir(proveedor, lineas, t, { llega = null, estado = 'pedido', entrega = null } = {}) {
    const anio = t.getUTCFullYear();
    const n = (numeroEnAnio.get(anio) ?? 0) + 1;
    numeroEnAnio.set(anio, n);
    const p = {
      id: pedidos.length + 1,
      proveedor,
      estado,
      referencia: `PC-${anio}-${String(n).padStart(3, '0')}`,
      creado: t,
      fecha_pedido: estado === 'borrador' ? null : ymd(t),
      fecha_prevista: estado === 'borrador' ? null : ymd(siguienteLaborable(masDias(t, proveedor.plazo))),
      fecha_recepcion: null,
      incidencia: '',
      notas: '',
      usuario: responsable(t).id,
      lineas: lineas.map(({ x, cantidad }) => ({ x, cantidad, precio: precioCompra(x, t), recibida: 0 })),
    };
    pedidos.push(p);
    if (estado === 'borrador') return p;
    if (!llega && !entrega && az.si(0.02)) {
      // El proveedor no puede servirlo: se anula y la revisión siguiente lo vuelve a pedir.
      p.estado = 'cancelado';
      p.notas = 'Anulado: el proveedor no tenía existencias.';
      return p;
    }
    for (const l of p.lineas) l.x.enCamino = redondear(l.x.enCamino + l.cantidad, 4);
    const recibir = (cuales) => (tr) => {
      for (const l of cuales) {
        l.x.enCamino = redondear(l.x.enCamino - l.cantidad, 4);
        l.recibida = l.cantidad;
        mover(l.x, tr, 'entrada', l.cantidad, l.precio, { pedido: p, comentario: `Pedido ${p.referencia}` });
      }
      p.fecha_recepcion = ymd(tr);
      p.estado = p.lineas.every((l) => l.recibida >= l.cantidad) ? 'recibido' : 'parcial';
    };
    if (az.si(0.05)) p.incidenciaPendiente = az.uno(INCIDENCIAS);
    const conIncidencia = (f) => (tr) => {
      f(tr);
      p.incidencia = p.incidenciaPendiente ?? '';
    };
    if (entrega) {
      // Solo ha llegado (o no) una parte: lo demás sigue en camino cuando se acaba la simulación.
      if (entrega.t) apuntar(entrega.t, recibir(p.lineas.filter((l) => entrega.articulos.includes(l.x.codigo))));
      return p;
    }
    if (llega) {
      apuntar(new Date(llega.getTime() - az.entre(5, 40) * 60_000), conIncidencia(recibir(p.lineas)));
      return p;
    }
    const dias = Math.max(1, Math.round(proveedor.plazo * az.lognormal(0.8, 0.3)));
    const dia = siguienteLaborable(masDias(inicioDia(t), dias));
    const cuando = masHoras(dia, az.entre(8.5, 13.5));
    if (p.lineas.length > 1 && az.si(0.1)) {
      // Entrega en dos veces: la última línea llega más tarde.
      const resto = masHoras(siguienteLaborable(masDias(dia, az.entero(4, 12))), az.entre(8.5, 13.5));
      apuntar(cuando, conIncidencia(recibir(p.lineas.slice(0, -1))));
      apuntar(resto, recibir(p.lineas.slice(-1)));
    } else apuntar(cuando, conIncidencia(recibir(p.lineas)));
    return p;
  }

  /** Revisión semanal: lo que ha llegado a su punto de pedido se pide, agrupado por proveedor. */
  function revisar(t, ultima) {
    for (const proveedor of proveedores) {
      const lineas = [];
      for (const x of articulos) {
        if (x.proveedor !== proveedor.codigo || x.punto <= 0) continue;
        const posicion = x.stock + x.enCamino;
        const campana = t.getUTCDate() <= 7 ? (x.campana?.[t.getUTCMonth() + 1] ?? 0) : 0;
        if (posicion > x.punto && posicion + x.lote > campana) {
          x.avisado = 0;
          continue;
        }
        let cantidad = Math.max(x.lote, Math.floor((x.maximo - posicion) / x.lote) * x.lote);
        const tope = hastaQueFalte(x, t);
        if (tope !== null) cantidad = Math.min(cantidad, Math.ceil(tope - posicion - 1e-9));
        if (cantidad <= 0) continue;
        x.avisado++;
        lineas.push({ x, cantidad });
      }
      if (!lineas.length) continue;
      const importe = lineas.reduce((s, l) => s + l.cantidad * l.x.precio, 0);
      // Un pedido pequeño espera una o dos semanas por si se junta con algo más, salvo que ya se gaste el colchón.
      const urge = lineas.some((l) => l.x.stock + l.x.enCamino < l.x.minimo || l.x.avisado > 2);
      if (ultima) pedir(proveedor, lineas, t, { estado: 'borrador' });
      else if (urge || importe >= 60) {
        for (const l of lineas) l.x.avisado = 0;
        pedir(proveedor, lineas, t);
      }
    }
  }

  // ─── Inventario inicial ───
  for (const x of articulos) {
    if (x.alta) {
      const t = masHoras(fecha(x.alta), 10.5);
      apuntar(t, () => pedir(prov.get(x.proveedor), [{ x, cantidad: Math.max(1, x.maximo) }], t));
      continue;
    }
    const tope = hastaQueFalte(x, inicio);
    const normal =
      x.punto > 0 ? az.entero(Math.min(x.punto + 1, x.maximo), x.maximo) : x.clase === 'repuesto' ? 0 : x.maximo;
    // Se redondea hacia arriba solo si cabe: con piezas enteras el tope también es entero.
    const cantidad = tope === null ? normal : Math.min(normal, tope);
    if (cantidad > 0) {
      const t = new Date(inicio.getTime() + x.id * 40_000);
      apuntar(t, () =>
        mover(x, t, 'ajuste', cantidad, precioCompra(x, t), { inicial: true, comentario: 'Inventario inicial' }),
      );
    }
  }

  // ─── Pedidos de lo que una orden estuvo esperando ───
  for (const s of salidas.filter((d) => d.esperada)) {
    apuntar(s.pide, () => {
      const x = s.x;
      if (x.stock > 0 || x.enCamino > 0)
        throw new Error(`La orden ${s.orden.id} espera ${x.codigo}, pero hay ${x.stock}`);
      const resto = hastaQueFalte(x, s.pide); // incluye lo que gasta esta misma orden
      const deseado = Math.max(s.cantidad, x.punto > 0 ? x.maximo : s.cantidad);
      pedir(prov.get(x.proveedor), [{ x, cantidad: resto === null ? deseado : Math.min(deseado, resto) }], s.pide, {
        llega: s.llega,
      });
    });
  }

  // ─── Salidas a las órdenes ───
  for (const s of salidas) {
    apuntar(s.t, () => {
      const x = s.x;
      if (x.stock < s.cantidad) {
        // No hay bastante y la orden no esperó: se compra en el mostrador del proveedor, algo más caro.
        const envase = x.unidad === 'l' || x.unidad === 'kg' ? 5 : 1;
        const falta = Math.ceil((s.cantidad - x.stock) / envase) * envase;
        const t = new Date(s.t.getTime() - 60_000);
        mover(x, t, 'entrada', falta, redondear(precioCompra(x, t) * 1.08), {
          comentario: `Compra en mostrador para la orden ${s.orden.id}`,
          mostrador: true,
        });
      }
      const o = { orden: s.orden.id, usuario: s.orden.asignado_id };
      mover(x, s.t, 'salida', -s.cantidad, x.pmp, o);
      if (x.clase === 'consumible' && x.unidad === 'ud' && s.cantidad > 1 && az.si(0.2)) {
        const t = new Date(s.t.getTime() + az.entre(3, 10) * 60_000);
        mover(x, t, 'devolucion', 1, x.pmp, { ...o, comentario: 'Sobró del trabajo' });
      }
    });
  }

  // ─── Revisión de los lunes e inventario de julio ───
  for (let d = inicioDia(inicio); d <= ahora; d = masDias(d, 1)) {
    if (d.getUTCDay() === 1 && laborable(d)) {
      const t = masHoras(d, 10 + az.entre(0, 1.5));
      const ultima = masDias(d, 7) > ahora;
      apuntar(t, () => revisar(t, ultima));
    }
    if (d.getUTCMonth() === 6 && d.getUTCDate() === 4) {
      const t = masHoras(siguienteLaborable(d), 11);
      apuntar(t, () => {
        for (const x of articulos) {
          if (x.clase !== 'consumible' || x.stock < 3 || !az.si(0.25)) continue;
          // En el recuento falta algo que se gastó sin apuntar y, de vez en cuando, sobra.
          const paso = x.unidad === 'ud' ? 1 : 0.5;
          const n = Math.max(1, Math.round((x.stock * az.entre(0.02, 0.08)) / paso));
          const dif = Math.min(x.stock, n * paso) * (az.si(0.8) ? -1 : 1);
          mover(x, new Date(t.getTime() + x.id * 45_000), 'ajuste', dif, x.pmp, {
            comentario: `Inventario anual de ${t.getUTCFullYear()}`,
          });
        }
      });
    }
  }

  // ─── Lo que queda a medias el último día ───
  const diaFinal = (dias, hora) => masHoras(siguienteLaborable(masDias(inicioDia(ahora), -dias)), hora);
  for (const f of FINAL.pedidos) {
    const t = diaFinal(f.dias, 12);
    const entrega = f.llega ? { t: diaFinal(f.llega.dias, 9.5), articulos: f.llega.articulos } : {};
    const lineas = Object.entries(f.lineas).map(([codigo, cantidad]) => ({ x: art.get(codigo), cantidad }));
    apuntar(t, () => pedir(prov.get(f.proveedor), lineas, t, f.borrador ? { estado: 'borrador' } : { entrega }));
  }
  for (const [i, { articulo, quedan, motivo }] of FINAL.recuento.entries()) {
    const t = new Date(diaFinal(0, 13).getTime() + i * 90_000);
    apuntar(t, () => {
      const x = art.get(articulo);
      if (x.stock > quedan) mover(x, t, 'ajuste', redondear(quedan - x.stock, 4), x.pmp, { comentario: motivo });
    });
  }

  while (agenda.length) {
    let i = 0;
    for (let j = 1; j < agenda.length; j++)
      if (agenda[j].t < agenda[i].t || (+agenda[j].t === +agenda[i].t && agenda[j].n < agenda[i].n)) i = j;
    const s = agenda[i];
    agenda[i] = agenda.at(-1);
    agenda.pop();
    s.hacer(s.t);
  }
  movimientos.sort((p, q) => p.t - q.t);

  // ─── Lo que reservan las preventivas ya asignadas ───
  const abiertas = db
    .prepare(
      `SELECT o.id, o.titulo, a.codigo AS maquina FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.tipo = 'preventiva' AND o.estado = 'asignada' ORDER BY o.id`,
    )
    .all();
  const reservas = abiertas.flatMap((o) =>
    PLANES.find((p) => o.titulo.startsWith(p.inicio))
      .usa(o.maquina)
      .filter(([, , , p]) => p === 1)
      .map(([codigo, , max]) => ({ orden_id: o.id, repuesto_id: art.get(codigo).id, cantidad: max })),
  );

  const datos = escribir(db, {
    articulos,
    proveedores,
    prov,
    pedidos,
    movimientos,
    reservas,
    ordenes,
    externas,
    inicio,
  });
  return { ...datos, resumen: resumir(db, movimientos) };
}

function siguienteLaborable(t) {
  let d = inicioDia(t);
  while (!laborable(d)) d = masDias(d, 1);
  return d;
}

/** Las filas de cada tabla, listas para insertar, y la base `db` con ellas puestas. */
function escribir(db, { articulos, proveedores, prov, pedidos, movimientos, reservas, ordenes, externas, inicio }) {
  const huecos = new Map();
  /** Hueco de la estantería: letra (pasillo) por familia, balda y posición, por orden. */
  const hueco = (x) => {
    const pasillo =
      x.alm === 'GEN'
        ? String.fromCharCode(
            65 + [...new Set(articulos.map((y) => y.codigo.slice(0, 3)))].indexOf(x.codigo.slice(0, 3)),
          )
        : { ACE: 'Q', PAN: 'P', CON: 'X' }[x.alm];
    const n = huecos.get(pasillo) ?? 0;
    huecos.set(pasillo, n + 1);
    return `${pasillo}-${String(Math.floor(n / 6) + 1).padStart(2, '0')}-${(n % 6) + 1}`;
  };
  const dominio = (p) =>
    `${p.nombre
      .split(',')[0]
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}.example`;
  const activos = new Map(
    db
      .prepare('SELECT codigo, id FROM activos')
      .all()
      .map((r) => [r.codigo, r.id]),
  );
  const correos = new Map(
    db
      .prepare('SELECT id, email FROM usuarios')
      .all()
      .map((r) => [r.id, r.email]),
  );
  // Las personas, las máquinas y los almacenes se buscan por su correo o su código: en otra base pueden tener otro id.
  const usuario = (id) => ({ sql: `(SELECT id FROM usuarios WHERE email = '${correos.get(id)}')` });
  const almacen = (codigo) => ({ sql: `(SELECT id FROM almacenes WHERE codigo = '${codigo}')` });
  const activo = (codigo) => ({ sql: `(SELECT id FROM activos WHERE codigo = '${codigo}')` });
  const creado = sello(inicio);

  const tablas = [
    [
      'proveedores',
      proveedores.map((p) => ({
        id: p.id,
        codigo: `PRV-${p.codigo}`,
        nombre: p.nombre,
        tipo: p.tipo,
        contacto: 'Departamento comercial',
        email: `pedidos@${dominio(p)}`,
        web: `https://www.${dominio(p)}`,
        plazo_entrega_dias: p.plazo,
        homologado: 1,
        homologado_hasta: p.hasta,
        alcance_homologacion: p.alcance,
        notas: 'Empresa inventada para los datos de prueba.',
        creado,
      })),
    ],
    [
      'almacenes',
      ALMACENES.filter((x) => x.codigo !== 'GEN').map((x) => ({
        codigo: x.codigo,
        nombre: x.nombre,
        tipo: x.tipo,
        propietario_id: x.propietario ? prov.get(x.propietario).id : null,
      })),
    ],
    [
      'repuestos',
      articulos.map((x) => ({
        id: x.id,
        codigo: x.codigo,
        descripcion: x.descripcion,
        familia: x.codigo.slice(0, 3),
        unidad: x.unidad,
        fabricante: x.fabricante,
        referencia_fabricante: x.referencia,
        proveedor_id: prov.get(x.proveedor).id,
        precio: x.pmp || x.precio,
        stock_minimo: x.minimo,
        stock_maximo: x.maximo,
        punto_pedido: x.punto || null,
        critico: x.critico > 0 ? 1 : 0,
        notas: x.notas,
        clase: x.clase,
        stock_critico: x.critico,
        proxima_calibracion: x.calibracion ?? null,
        creado: x.alta ? sello(masHoras(local(...x.alta.split('-').map(Number)), 10)) : creado,
      })),
    ],
    [
      'repuestos_activos',
      articulos.flatMap((x) =>
        x.maquinas
          .filter((m) => activos.has(m))
          .map((m) => ({ repuesto_id: x.id, activo_id: activo(m), cantidad: x.porMaquina })),
      ),
    ],
    [
      'pedidos',
      pedidos.map((p) => ({
        id: p.id,
        proveedor_id: p.proveedor.id,
        estado: p.estado,
        referencia: p.referencia,
        fecha_pedido: p.fecha_pedido,
        fecha_prevista: p.fecha_prevista,
        fecha_recepcion: p.fecha_recepcion,
        incidencia: p.incidencia,
        notas: p.notas,
        creado_por: usuario(p.usuario),
        creado: sello(p.creado),
      })),
    ],
    [
      'pedido_lineas',
      pedidos.flatMap((p) =>
        p.lineas.map((l) => ({
          pedido_id: p.id,
          repuesto_id: l.x.id,
          cantidad: l.cantidad,
          precio: l.precio,
          recibida: l.recibida,
        })),
      ),
    ],
    [
      'movimientos',
      movimientos.map((m) => ({
        repuesto_id: m.x.id,
        almacen_id: almacen(m.x.alm),
        tipo: m.tipo,
        cantidad: m.cantidad,
        precio: m.precio,
        orden_id: m.orden,
        pedido_id: m.pedido?.id ?? null,
        usuario_id: usuario(m.usuario),
        comentario: m.comentario,
        creado: sello(m.t),
      })),
    ],
    [
      'existencias',
      articulos.map((x) => ({ repuesto_id: x.id, almacen_id: almacen(x.alm), cantidad: x.stock, hueco: hueco(x) })),
    ],
    ['orden_reservas', reservas],
  ];

  // El coste de materiales de cada orden pasa a ser el de lo que salió del almacén, como hace la aplicación al
  // terminarla. En los trabajos de un tercero se conserva lo que costó y se suma lo del almacén.
  const ultima = ordenes.at(-1).id;
  const salido = `COALESCE((SELECT SUM(-m.cantidad * m.precio) FROM movimientos m WHERE m.orden_id = ordenes.id), 0)`;
  const cerradas = `id <= ${ultima} AND estado IN ('terminada', 'cerrada')`;
  const deTerceros = externas.length ? externas.join(', ') : 'NULL';
  const costes = [
    `UPDATE ordenes SET coste_materiales = round(${salido}, 2) WHERE ${cerradas} AND id NOT IN (${deTerceros});`,
    `UPDATE ordenes SET coste_materiales = round(COALESCE(coste_materiales, 0) + ${salido}, 2) WHERE id IN (${deTerceros});`,
  ].slice(0, externas.length ? 2 : 1);
  if (!externas.length) costes[0] = costes[0].replace(' AND id NOT IN (NULL)', '');

  const cabecera = '-- Almacén sintético del GMAO. Generado por scripts/datos-sinteticos/almacen.mjs.\n';
  const sql = [
    cabecera +
      '-- Se carga sobre una base con los datos de generar.mjs y el almacén VACÍO. Lo deshace quitar-almacen.sql.',
    ...tablas.flatMap(([t, filas]) => inserciones(t, filas)),
    ...costes,
  ].join('\n');
  db.exec('BEGIN');
  db.exec(sql);
  db.exec('COMMIT');

  const maxPedido = pedidos.length;
  const lista = (n) => `BETWEEN 1 AND ${n}`;
  const quitar = [
    cabecera + '-- Quita lo que puso almacen.sql y devuelve a las órdenes el coste de materiales que tenían.',
    `DELETE FROM orden_reservas WHERE repuesto_id ${lista(articulos.length)};`,
    `DELETE FROM movimientos WHERE repuesto_id ${lista(articulos.length)};`,
    `DELETE FROM existencias WHERE repuesto_id ${lista(articulos.length)};`,
    `DELETE FROM pedido_lineas WHERE pedido_id ${lista(maxPedido)};`,
    `DELETE FROM pedidos WHERE id ${lista(maxPedido)};`,
    `DELETE FROM repuestos_activos WHERE repuesto_id ${lista(articulos.length)};`,
    `DELETE FROM repuestos WHERE id ${lista(articulos.length)};`,
    `DELETE FROM almacenes WHERE codigo IN ('ACE', 'PAN', 'CON');`,
    `DELETE FROM proveedores WHERE id ${lista(proveedores.length)};`,
    ...trozos(ordenes, 200).map(
      (t) =>
        `WITH antes (id, coste) AS (VALUES ${t.map((o) => `(${o.id}, ${literal(o.coste_materiales)})`).join(', ')})\n` +
        'UPDATE ordenes SET coste_materiales = (SELECT coste FROM antes WHERE antes.id = ordenes.id) WHERE id IN (SELECT id FROM antes);',
    ),
  ].join('\n');
  return { sql: sql + '\n', quitar: quitar + '\n' };
}

const trozos = (filas, n) =>
  Array.from({ length: Math.ceil(filas.length / n) }, (_, i) => filas.slice(i * n, i * n + n));

const literal = (v) =>
  v === null || v === undefined
    ? 'NULL'
    : typeof v === 'number'
      ? String(v)
      : typeof v === 'object'
        ? v.sql
        : `'${v.replaceAll("'", "''")}'`;

function inserciones(tabla, filas) {
  if (!filas.length) return [];
  const columnas = Object.keys(filas[0]);
  return trozos(filas, 100).map(
    (t) =>
      `INSERT INTO ${tabla} (${columnas.join(', ')}) VALUES\n` +
      t.map((f) => `(${columnas.map((c) => literal(f[c])).join(', ')})`).join(',\n') +
      ';',
  );
}

function resumir(db, movimientos) {
  const uno = (sql) => Object.values(db.prepare(sql).get())[0];
  const porAnio = db
    .prepare(
      `SELECT substr(creado, 1, 4) AS anio,
         round(SUM(CASE WHEN tipo = 'entrada' THEN cantidad * precio ELSE 0 END), 2) AS compras,
         round(SUM(CASE WHEN tipo IN ('salida', 'devolucion') THEN -cantidad * precio ELSE 0 END), 2) AS consumo
       FROM movimientos GROUP BY anio ORDER BY anio`,
    )
    .all();
  return {
    articulos: uno('SELECT COUNT(*) FROM repuestos'),
    proveedores: uno('SELECT COUNT(*) FROM proveedores'),
    pedidos: uno('SELECT COUNT(*) FROM pedidos'),
    pedidos_por_estado: Object.fromEntries(
      db
        .prepare('SELECT estado, COUNT(*) AS n FROM pedidos GROUP BY estado')
        .all()
        .map((r) => [r.estado, r.n]),
    ),
    movimientos: uno('SELECT COUNT(*) FROM movimientos'),
    movimientos_por_tipo: Object.fromEntries(
      db
        .prepare('SELECT tipo, COUNT(*) AS n FROM movimientos GROUP BY tipo')
        .all()
        .map((r) => [r.tipo, r.n]),
    ),
    compras_en_mostrador: movimientos.filter((m) => m.mostrador).length,
    ordenes_con_material: uno('SELECT COUNT(DISTINCT orden_id) FROM movimientos'),
    valor_existencias_propias: uno(
      `SELECT round(SUM(e.cantidad * r.precio), 2) FROM existencias e JOIN repuestos r ON r.id = e.repuesto_id
       JOIN almacenes a ON a.id = e.almacen_id WHERE a.tipo = 'propio'`,
    ),
    por_anio: porAnio.map((r) => ({ ...r })),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 2) a[argv[i].replace(/^--/, '')] = argv[i + 1];
  const opciones = { semilla: a.semilla ? Number(a.semilla) : undefined, desde: a.desde, hasta: a.hasta };
  const salida = a.salida ?? 'datos-sinteticos';
  const { db } = generar({ ...opciones, contrasena: process.env.GMAO_DATOS_CONTRASENA });
  const { sql, quitar, resumen } = generarAlmacen(db, opciones);
  mkdirSync(salida, { recursive: true });
  writeFileSync(`${salida}/almacen.sql`, sql);
  writeFileSync(`${salida}/quitar-almacen.sql`, quitar);
  writeFileSync(`${salida}/resumen-almacen.json`, JSON.stringify(resumen, null, 2) + '\n');
  rmSync(`${salida}/gmao-sintetico-con-almacen.sqlite`, { force: true });
  db.exec(`VACUUM INTO '${salida}/gmao-sintetico-con-almacen.sqlite'`);
  console.log(JSON.stringify(resumen, null, 2));
}
