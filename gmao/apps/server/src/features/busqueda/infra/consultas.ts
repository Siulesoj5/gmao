import { sqlNombresMarca } from '../../maestros/infra/marcas.ts';
import { sqlSinonimos } from '../../maestros/infra/fichas.ts';
import { filtroDocumentos } from '../../documentos/infra/acceso.ts';
import { noConformidadesVisibles } from '../../calidad/infra/http.ts';
import { filtroActivos, orgDe, tiene } from '../../../shared/acceso.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { numeroPedido, palabras, plano, sqlPlano } from '../domain/texto.ts';
import type { TipoResultado } from '../domain/tipos.ts';

/** Una fila encontrada. `codigo` y `estado` van vacíos en lo que no los tiene; `enlace`, a la pantalla que lo abre. */
export interface Fila {
  id: number;
  codigo: string;
  titulo: string;
  detalle: string;
  estado: string;
  enlace: string;
  parecido: number;
}

/** De dónde sale cada tipo de resultado. Todo son trozos de SQL fijos: lo que escribe la persona va en parámetros. */
interface Fuente {
  id: string;
  codigo?: string;
  titulo: string;
  detalle?: string;
  estado?: string;
  enlace: string;
  desde: string;
  /** Quién puede verlo: las mismas condiciones que la lista de la que sale. */
  donde: string;
  /** Otros datos en los que también se busca. */
  otros?: readonly string[];
  /** Se busca por su número: cómo se le llama («orden 128»). */
  numero?: readonly string[];
  /** Entre los que se parecen igual, cuáles antes. */
  orden: string;
}

/**
 * ¿Ve la persona las órdenes, y cuáles? Todas las de sus máquinas o, sin permiso para verlas todas, solo las que ha
 * pedido, tiene asignadas o en las que ayuda. null si no ve ninguna.
 */
export function filtroOrdenes(u: SessionUser): string | null {
  if (tiene(u, 'ordenes.ver_todas')) return filtroActivos(u);
  if (!tiene(u, 'ordenes.avisar') && !tiene(u, 'ordenes.ejecutar')) return null;
  const yo = Math.trunc(Number(u.id)) || 0;
  return `(${filtroActivos(u)} AND (o.solicitante_id = ${yo} OR o.asignado_id = ${yo} OR EXISTS (
    SELECT 1 FROM orden_ayudantes x WHERE x.orden_id = o.id AND x.usuario_id = ${yo})))`;
}

export const ORDEN: Omit<Fuente, 'donde'> = {
  id: 'o.id',
  codigo: 'CAST(o.id AS TEXT)',
  titulo: 'o.titulo',
  detalle: "a.codigo || ' · ' || a.nombre",
  estado: 'o.estado',
  enlace: "'/ordenes/' || o.id",
  desde: 'ordenes o JOIN activos a ON a.id = o.activo_id',
  otros: ['o.descripcion', 'o.trabajo_realizado'],
  numero: ['orden', 'ot', 'aviso'],
  orden: "(o.estado IN ('cerrada', 'cancelada')), o.id DESC",
};

/** Los números que tiene en otros sitios, para encontrarla por ellos. */
const NUMEROS = "COALESCE((SELECT group_concat(z.valor, ' ') FROM activo_externos z WHERE z.activo_id = a.id), '')";

export const MAQUINA: Omit<Fuente, 'donde'> = {
  id: 'a.id',
  codigo: 'a.codigo',
  titulo: 'a.nombre',
  detalle: "COALESCE(ub.nombre, '')",
  estado: 'a.estado',
  enlace: "'/activos/' || a.id",
  desde: `activos a LEFT JOIN ubicaciones ub ON ub.id = a.ubicacion_id LEFT JOIN ubicaciones up ON up.id = ub.padre_id
    LEFT JOIN tax_clases cl ON cl.id = a.clase_id`,
  otros: [
    "COALESCE(up.nombre, '')",
    "COALESCE(cl.nombre, '')",
    'a.fabricante',
    'a.modelo',
    'a.numero_serie',
    NUMEROS,
    sqlNombresMarca('a.fabricante'),
  ],
  orden: "(a.estado = 'baja'), a.codigo",
};

/**
 * Lo que puede encontrar la persona: un tipo sale solo si su módulo está activado y ella puede abrir la lista de la que
 * sale, con las mismas condiciones que esa lista.
 */
export function fuentesPara(u: SessionUser): Partial<Record<TipoResultado, Fuente>> {
  const org = orgDe(u);
  const yo = Math.trunc(Number(u.id)) || 0;
  const activos = filtroActivos(u);
  const veActivos = tiene(u, 'activos.ver');
  const f: Partial<Record<TipoResultado, Fuente>> = {};
  if (veActivos) f.maquina = { ...MAQUINA, donde: activos };
  const suyas = filtroOrdenes(u);
  if (suyas) f.orden = { ...ORDEN, donde: suyas };
  if (u.modulos.almacen && tiene(u, 'almacen.ver')) {
    f.repuesto = {
      id: 'r.id',
      codigo: 'r.codigo',
      titulo: 'r.descripcion',
      detalle: "trim(r.fabricante || ' ' || r.referencia_fabricante)",
      estado: "CASE WHEN r.activo = 1 THEN '' ELSE 'baja' END",
      enlace: "'/almacen/' || r.id",
      desde: 'repuestos r LEFT JOIN familias_repuesto fa ON fa.codigo = r.familia',
      donde: '1 = 1',
      otros: [
        "COALESCE(fa.nombre, '')",
        'r.referencia_proveedor',
        "COALESCE((SELECT group_concat(k.codigo, ' ') FROM repuesto_codigos k WHERE k.repuesto_id = r.id), '')",
        sqlNombresMarca('r.fabricante'),
        `COALESCE(${sqlSinonimos('familias', 'r.familia')}, '')`,
      ],
      orden: 'r.activo DESC, r.codigo',
    };
    f.pedido = {
      id: 'x.id',
      codigo: 'CAST(x.id AS TEXT)',
      titulo: 'p.nombre',
      detalle: 'x.referencia',
      estado: 'x.estado',
      enlace: "'/almacen/pedidos/' || x.id",
      desde: 'pedidos x JOIN proveedores p ON p.id = x.proveedor_id',
      donde: `x.organizacion_id = ${org}`,
      numero: ['pedido'],
      orden: "(x.estado IN ('recibido', 'cancelado')), x.id DESC",
    };
  }
  if (u.modulos.proveedores && tiene(u, 'proveedores.ver'))
    f.proveedor = {
      id: 'p.id',
      codigo: 'p.codigo',
      titulo: 'p.nombre',
      detalle: 'p.contacto',
      estado: "CASE WHEN p.activo = 1 THEN '' ELSE 'baja' END",
      enlace: "'/proveedores/' || p.id",
      desde: 'proveedores p',
      donde: '1 = 1',
      otros: ['p.nif', 'p.email', "replace(p.telefono, ' ', '')", 'p.alcance_homologacion'],
      orden: 'p.activo DESC, p.nombre',
    };
  if (u.modulos.preventivo && tiene(u, 'preventivo.ver')) {
    f.plan = {
      id: 'p.id',
      titulo: 'p.titulo',
      detalle: "a.codigo || ' · ' || a.nombre",
      estado: "CASE WHEN p.activo = 1 THEN '' ELSE 'baja' END",
      enlace: "CASE WHEN p.tipo_inspeccion IS NULL THEN '/preventivo' ELSE '/preventivo?vista=reglamentario' END",
      desde: 'planes p JOIN activos a ON a.id = p.activo_id',
      donde: activos,
      otros: ['p.instrucciones'],
      orden: 'p.activo DESC, p.titulo, a.codigo',
    };
    f.gama = {
      id: 'g.id',
      codigo: 'g.codigo',
      titulo: 'g.nombre',
      estado: "CASE WHEN g.activo = 1 THEN '' ELSE 'baja' END",
      enlace: "'/procedimientos/' || g.id",
      desde: 'gamas g',
      donde: '1 = 1',
      otros: ['g.descripcion'],
      orden: 'g.activo DESC, g.codigo',
    };
    f.punto = {
      id: 'p.id',
      titulo: 'p.nombre',
      detalle: "a.codigo || ' · ' || a.nombre",
      estado: "CASE WHEN p.activo = 1 THEN '' ELSE 'baja' END",
      enlace: "'/preventivo/puntos/' || p.id",
      desde: 'puntos_medida p JOIN activos a ON a.id = p.activo_id JOIN magnitudes m ON m.codigo = p.magnitud',
      donde: activos,
      otros: ['m.nombre'],
      orden: 'p.activo DESC, p.nombre, a.codigo',
    };
  }
  if (u.modulos.rondas && tiene(u, 'preventivo.medir'))
    f.ronda = {
      id: 'r.id',
      titulo: 'r.nombre',
      detalle: 'r.descripcion',
      estado: "CASE WHEN r.activo = 1 THEN '' ELSE 'baja' END",
      enlace: "'/rondas/' || r.id",
      desde: 'rondas r',
      donde: `r.organizacion_id = ${org}`,
      orden: 'r.activo DESC, r.nombre',
    };
  if (tiene(u, 'usuarios.gestionar'))
    f.persona = {
      id: 'p.id',
      titulo: 'p.nombre',
      detalle: 'p.puesto',
      estado: "CASE WHEN p.activo = 1 THEN '' ELSE 'baja' END",
      enlace: "'/usuarios'",
      desde: 'usuarios p',
      donde: `p.organizacion_id = ${org}`,
      otros: ['p.email', "replace(p.telefono, ' ', '')"],
      orden: 'p.activo DESC, p.nombre',
    };
  if (u.modulos.mejora && tiene(u, 'ordenes.ver_todas')) {
    f.analisis = {
      id: 'n.id',
      titulo: 'n.titulo',
      detalle: 'n.causa_raiz',
      estado: 'n.estado',
      enlace: "'/mejora/' || n.id",
      desde: 'analisis n',
      donde: `n.organizacion_id = ${org}`,
      otros: ['n.problema'],
      orden: "(n.estado = 'cerrado'), n.id DESC",
    };
    f.no_conformidad = {
      id: 'x.id',
      codigo: 'x.referencia',
      titulo: 'x.titulo',
      detalle: "COALESCE(a.codigo, '')",
      estado: 'x.estado',
      enlace: "'/no-conformidades/' || x.id",
      desde: 'no_conformidades x LEFT JOIN activos a ON a.id = x.activo_id',
      donde: noConformidadesVisibles(u),
      otros: ['x.descripcion', '(SELECT o.lecciones FROM no_conformidad_ocho o WHERE o.no_conformidad_id = x.id)'],
      orden: "(x.estado <> 'abierta'), x.id DESC",
    };
    f.auditoria = {
      id: 'x.id',
      codigo: 'x.referencia',
      titulo: 'x.titulo',
      estado: 'x.estado',
      enlace: "'/auditorias/' || x.id",
      desde: 'calidad_auditorias x',
      donde: `x.organizacion_id = ${org}`,
      orden: "(x.estado IN ('cerrada', 'cancelada')), x.id DESC",
    };
    f.control = {
      id: 'k.id',
      codigo: 'k.referencia',
      titulo: 'cp.nombre',
      detalle: "COALESCE('Orden ' || k.orden_id, '')",
      estado: 'k.estado',
      enlace: "'/controles/' || k.id",
      desde: `controles k JOIN control_planes cp ON cp.id = k.plan_id LEFT JOIN ordenes o ON o.id = k.orden_id
        LEFT JOIN activos a ON a.id = o.activo_id`,
      donde: `k.organizacion_id = ${org}${u.activos ? ` AND (k.orden_id IS NULL OR (${activos}))` : ''}`,
      orden: "(k.estado IN ('decidido', 'anulado')), k.id DESC",
    };
  }
  if (u.modulos.sugerencias && (tiene(u, 'sugerencias.enviar') || tiene(u, 'sugerencias.gestionar')))
    f.sugerencia = {
      id: 's.id',
      titulo: 's.texto',
      detalle: 's.respuesta',
      estado: 's.estado',
      enlace: "'/sugerencias'",
      desde: 'sugerencias s',
      // Como en el buzón: quien no lo gestiona solo ve las suyas. Nunca se dice quién la envió.
      donde: `s.organizacion_id = ${org}${tiene(u, 'sugerencias.gestionar') ? '' : ` AND s.usuario_id = ${yo}`}`,
      orden: 's.id DESC',
    };
  if (tiene(u, 'documentos.ver'))
    f.documentacion = {
      id: 'd.id',
      codigo: 'd.codigo',
      titulo: 'd.titulo',
      detalle: "trim(d.fabricante || ' ' || d.referencia)",
      enlace: "'/documentos/' || d.id",
      desde: 'documentos d',
      donde: filtroDocumentos(u),
      otros: ['d.palabras', 'd.codigos_antes'],
      orden: 'd.titulo',
    };
  // Un archivo suelto se ve si se ve la máquina o la orden a la que está unido.
  const deMaquina = veActivos ? `(d.entidad = 'activo' AND ${activos})` : null;
  const deOrden = suyas ? `(d.entidad = 'orden' AND ${suyas})` : null;
  const visibles = [deMaquina, deOrden].filter(Boolean).join(' OR ');
  if (visibles)
    f.documento = {
      id: 'd.id',
      titulo: 'd.nombre',
      detalle:
        "CASE WHEN o.id IS NULL THEN a.codigo || ' · ' || a.nombre ELSE 'Orden ' || o.id || ' · ' || o.titulo END",
      enlace: "CASE WHEN o.id IS NULL THEN '/activos/' || a.id ELSE '/ordenes/' || o.id END",
      desde: `adjuntos d LEFT JOIN ordenes o ON d.entidad = 'orden' AND o.id = d.entidad_id
        JOIN activos a ON a.id = CASE WHEN d.entidad = 'activo' THEN d.entidad_id ELSE o.activo_id END`,
      donde: `(${visibles})`,
      orden: 'd.id DESC',
    };
  return f;
}

const COLUMNAS = (f: Omit<Fuente, 'donde'>) => `${f.id} AS id, ${f.codigo ?? "''"} AS codigo,
  substr(${f.titulo}, 1, 160) AS titulo, substr(${f.detalle ?? "''"}, 1, 160) AS detalle,
  ${f.estado ?? "''"} AS estado, ${f.enlace} AS enlace`;

/** La consulta de un tipo: como mucho `limite` filas, las más parecidas a lo escrito primero. */
export function buscarEn(db: D1Database, f: Fuente, q: string, limite: number): D1PreparedStatement {
  const lista = palabras(q);
  const numero = f.numero ? numeroPedido(q, f.numero) : null;
  // Una orden se busca por su número entero: que «12» sacara la 112 y la 1203 solo estorbaría.
  const codigo = f.codigo && !f.numero ? sqlPlano(f.codigo) : null;
  const titulo = sqlPlano(f.titulo);
  const todo = sqlPlano(
    [...(codigo ? [f.codigo!] : []), f.titulo, ...(f.detalle ? [f.detalle] : []), ...(f.otros ?? [])].join(
      " || ' ' || ",
    ),
  );
  // ?1, todo lo escrito; ?2, el número pedido (o null); de ?3 en adelante, cada palabra.
  const estan = lista.map((_, i) => `instr(${todo}, ?${i + 3}) > 0`).join(' AND ');
  const casos = [
    `WHEN ${f.numero ? `${f.id} = ?2` : 'FALSE'} THEN 0`,
    ...(codigo
      ? [
          `WHEN replace(${codigo}, ' ', '') = replace(?1, ' ', '') THEN 0`,
          `WHEN instr(replace(${codigo}, ' ', ''), replace(?1, ' ', '')) = 1 THEN 1`,
        ]
      : []),
    `WHEN instr(${titulo}, ?1) = 1 THEN 2`,
    `WHEN instr(${titulo}, ?1) > 0 THEN 3`,
  ];
  // «tor 04» también tiene que valer cuando se escribe junto o el código lleva un espacio.
  const junto = codigo ? ` OR instr(replace(${codigo}, ' ', ''), replace(?1, ' ', '')) = 1` : '';
  return db
    .prepare(
      `SELECT ${COLUMNAS(f)}, CASE ${casos.join(' ')} ELSE 4 END AS parecido FROM ${f.desde}
       WHERE (${f.donde}) AND ((?2 IS NOT NULL AND ${f.numero ? `${f.id} = ?2` : 'FALSE'}) OR (${estan})${junto})
       ORDER BY parecido, ${f.orden} LIMIT ${Math.trunc(limite)}`,
    )
    .bind(plano(q).trim().replace(/\s+/g, ' '), numero, ...lista);
}

/** Las filas de un tipo que cumplen una condición fija, sin buscar texto (para las recomendaciones). */
export const listar = (db: D1Database, f: Omit<Fuente, 'donde'>, donde: string, orden: string, limite: number) =>
  db.prepare(`SELECT ${COLUMNAS(f)}, 0 AS parecido FROM ${f.desde} WHERE ${donde} ORDER BY ${orden} LIMIT ${limite}`);
