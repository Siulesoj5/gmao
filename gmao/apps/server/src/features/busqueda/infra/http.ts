import { limites } from '../../restricciones/infra/http.ts';
import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import { oneOf } from '../../../shared/http.ts';
import { sePuedeBuscar } from '../domain/texto.ts';
import { ordenarGrupos, TIPOS_RESULTADO, type TipoResultado } from '../domain/tipos.ts';
import { buscarEn, type Fila, filtroOrdenes, fuentesPara, listar, MAQUINA, ORDEN } from './consultas.ts';

/**
 * La búsqueda general (Ctrl+K): máquinas, órdenes, repuestos, personas… de la organización en la que se trabaja. Cada
 * persona encuentra solo lo que ya puede abrir en su pantalla. Se monta en /api/busqueda.
 */
export const busqueda = new Hono<AppEnv>();

/** Cuántos salen de cada tipo al buscar en todo, y cuántos al quedarse con uno. */
const POR_TIPO = 5;
const DE_UN_TIPO = 30;

type Resultado = OpResponse<'getBusqueda'>['grupos'][number]['resultados'][number];
const salida = (tipo: TipoResultado, f: Fila): Resultado => ({
  tipo,
  id: f.id,
  codigo: f.codigo,
  titulo: f.titulo,
  detalle: f.detalle,
  estado: f.estado,
  enlace: f.enlace,
});

busqueda.get('/', async (c) => {
  const u = c.get('user');
  const q = (c.req.query('q') ?? '').trim().slice(0, 100);
  const pedido = c.req.query('tipo');
  const solo = pedido ? oneOf(pedido, TIPOS_RESULTADO, 'Tipo') : null;
  const fuentes = fuentesPara(u);
  // Por un campo que no ve (ADR 0031) no se busca: encontrar la máquina ya diría lo que vale.
  if (fuentes.maquina && (await limites(c.env.DB, u, 'activos')).ocultos.includes('numero_serie'))
    fuentes.maquina = {
      ...fuentes.maquina,
      otros: (fuentes.maquina.otros ?? []).filter((x) => x !== 'a.numero_serie'),
    };
  const tipos = TIPOS_RESULTADO.filter((t) => fuentes[t]);
  const elegidos = tipos.filter((t) => solo === null || t === solo);
  if (!sePuedeBuscar(q) || elegidos.length === 0) return reply<'getBusqueda'>(c, { tipos, grupos: [] });
  const limite = solo ? DE_UN_TIPO : POR_TIPO;
  // Se pide uno más de los que se enseñan para saber si hay más.
  const filas = await c.env.DB.batch<Fila>(elegidos.map((t) => buscarEn(c.env.DB, fuentes[t]!, q, limite + 1)));
  const grupos = elegidos
    .map((tipo, i) => ({ tipo, filas: filas[i]!.results }))
    .filter((g) => g.filas.length > 0)
    .map((g) => ({
      mejor: g.filas[0]!.parecido,
      tipo: g.tipo,
      resultados: g.filas.slice(0, limite).map((f) => salida(g.tipo, f)),
      hay_mas: g.filas.length > limite,
    }));
  return reply<'getBusqueda'>(c, {
    tipos,
    grupos: ordenarGrupos(grupos).map(({ tipo, hay_mas, resultados }) => ({ tipo, hay_mas, resultados })),
  });
});

/** Lo que se recomienda antes de escribir: mis órdenes, las averías urgentes y las máquinas paradas. */
busqueda.get('/recomendaciones', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const yo = Math.trunc(Number(u.id)) || 0;
  const ordenes = filtroOrdenes(u);
  const consultas: { clave: 'mis_ordenes' | 'urgentes' | 'paradas'; tipo: TipoResultado; sql: D1PreparedStatement }[] =
    [];
  if (ordenes) {
    // Con IS, una orden sin asignar no es de nadie; con «=» daría NULL y su contrario tampoco la sacaría.
    const mias = `(o.asignado_id IS ${yo} OR (o.solicitante_id IS ${yo} AND o.asignado_id IS NULL))`;
    consultas.push({
      clave: 'mis_ordenes',
      tipo: 'orden',
      sql: listar(
        db,
        ORDEN,
        `${ordenes} AND ${mias} AND o.estado NOT IN ('terminada', 'cerrada', 'cancelada')`,
        "(o.estado = 'en_curso') DESC, o.prioridad, o.id DESC",
        4,
      ),
    });
    if (tiene(u, 'ordenes.ver_todas'))
      consultas.push({
        clave: 'urgentes',
        tipo: 'orden',
        sql: listar(
          db,
          ORDEN,
          `${ordenes} AND NOT ${mias} AND o.prioridad = 1 AND o.estado NOT IN ('terminada', 'cerrada', 'cancelada')`,
          'o.id DESC',
          3,
        ),
      });
  }
  if (tiene(u, 'activos.ver'))
    consultas.push({
      clave: 'paradas',
      tipo: 'maquina',
      sql: listar(db, MAQUINA, `a.estado = 'parada' AND ${filtroActivos(u)}`, 'a.criticidad, a.codigo', 3),
    });
  const filas = consultas.length ? await db.batch<Fila>(consultas.map((x) => x.sql)) : [];
  return reply<'getBusquedaRecomendaciones'>(
    c,
    consultas
      .map((x, i) => ({ clave: x.clave, resultados: filas[i]!.results.map((f) => salida(x.tipo, f)) }))
      .filter((g) => g.resultados.length > 0),
  );
});
