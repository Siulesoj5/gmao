#!/usr/bin/env node
// Completa los apartados que se quedaban vacíos: gamas y checklists, partes de horas, puntos de medida y rondas,
// producción (OEE), presupuestos, inspecciones obligatorias, seguridad de las máquinas, habilitaciones, trabajos
// externos y aprobación de gastos, análisis de causa raíz, sugerencias, avisos, ventanas de parada y administración.
//
// Lee una base que ya tenga el taller (generar.mjs) y el almacén (almacen.mjs) y escribe lo que falta para ESA base,
// con sus identificadores. No cambia ningún dato que ya estuviera puesto, salvo lo que se dice en la documentación.
//
// Uso (desde gmao/):
//   node scripts/datos-sinteticos/apartados.mjs --base datos-sinteticos/gmao-sintetico-con-almacen.sqlite
//                                               [--hoy 2026-12-22] [--semilla 2026] [--salida datos-sinteticos]
//
// Qué sale: apartados.sql, quitar-apartados.sql (lo deshace), gmao-sintetico-completo.sqlite y resumen-apartados.json.
// Explicación, fuentes y supuestos: docs/datos-sinteticos.md, «Apartados que faltaban».

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { crearAzar } from './azar.mjs';
import { DIA, laborable, lectivo, local, masDias, masHoras, sello, ymd } from './calendario.mjs';
import {
  ACCIONES_SUELTAS,
  ANALISIS,
  CENTROS_COSTE,
  EQUIPOS_NUEVOS,
  EXTERNOS,
  FICHAS,
  GAMAS,
  HABILITACIONES,
  INSPECCIONES,
  PERSONAS,
  PROVEEDORES_SERVICIO,
  PUESTO_OPERADOR,
  PUNTOS,
  RONDAS,
  SUGERENCIAS,
} from './catalogo-apartados.mjs';

const redondear = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
/** «AAAA-MM-DD HH:MM», hora de España → sello UTC de la base de datos. */
const S = (texto) => {
  const [f, h = '00:00'] = texto.split(' ');
  return sello(local(...f.split('-').map(Number), ...h.split(':').map(Number)));
};
const F = (texto) => local(...texto.split('-').map(Number));

/** Texto en PDF de una página (Helvetica, sin dependencias): para los documentos de las máquinas. */
export function pdf(titulo, lineas) {
  const latin = (s) => s.replace(/[()\\]/g, '\\$&').replace(/[^\x20-\xff]/g, '-');
  const partidas = lineas.flatMap((l) => {
    const out = [''];
    for (const p of l.split(' ')) {
      if ((out.at(-1) + ' ' + p).length > 88) out.push('   ' + p);
      else out[out.length - 1] += (out.at(-1) ? ' ' : '') + p;
    }
    return out;
  });
  const texto = [
    'BT /F2 16 Tf 56 780 Td',
    `(${latin(titulo)}) Tj`,
    '/F1 11 Tf 0 -30 Td 17 TL',
    ...partidas.map((l) => `(${latin(l)}) Tj T*`),
    'ET',
  ].join('\n');
  const fuente = (n) => `<< /Type /Font /Subtype /Type1 /BaseFont /${n} /Encoding /WinAnsiEncoding >>`;
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 6 0 R /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> >>',
    fuente('Helvetica'),
    fuente('Helvetica-Bold'),
    `<< /Length ${Buffer.byteLength(texto, 'latin1')} >>\nstream\n${texto}\nendstream`,
  ];
  let doc = '%PDF-1.4\n';
  const sitios = objetos.map((o, i) => {
    const en = Buffer.byteLength(doc, 'latin1');
    doc += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return en;
  });
  const xref = Buffer.byteLength(doc, 'latin1');
  doc += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  doc += sitios.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('');
  doc += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(doc, 'latin1');
}

const literal = (v) =>
  v === null || v === undefined
    ? 'NULL'
    : typeof v === 'number'
      ? String(v)
      : Buffer.isBuffer(v)
        ? `X'${v.toString('hex')}'`
        : `'${String(v).replaceAll("'", "''")}'`;

/** Apunta lo que se inserta y lo que se cambia (con su valor anterior), y lo escribe como SQL de ida y de vuelta. */
function crearLibro(db) {
  const filas = new Map();
  const cambios = new Map();
  const siguiente = new Map();
  const conId = (t) => db.prepare(`SELECT 1 AS n FROM pragma_table_info('${t}') WHERE name = 'id'`).get();
  return {
    filas,
    cambios,
    /** Añade una fila y devuelve su id (si la tabla tiene). */
    poner(tabla, fila) {
      if (!filas.has(tabla)) filas.set(tabla, []);
      if (conId(tabla)) {
        if (!siguiente.has(tabla))
          siguiente.set(tabla, (db.prepare(`SELECT MAX(id) AS n FROM ${tabla}`).get().n ?? 0) + 1);
        const id = siguiente.get(tabla);
        siguiente.set(tabla, id + 1);
        filas.get(tabla).push({ id, ...fila });
        return id;
      }
      filas.get(tabla).push(fila);
      return null;
    },
    /** Cambia columnas de una fila que ya estaba en la base. */
    cambiar(tabla, id, valores) {
      const k = `${tabla}:${id}`;
      if (!cambios.has(k)) cambios.set(k, { tabla, id, valores: {} });
      Object.assign(cambios.get(k).valores, valores);
    },
  };
}

const ORDEN_TABLAS = [
  'organizaciones',
  'organizacion_ajustes',
  'organizacion_modulos',
  'usuarios',
  'centros_coste',
  'proveedores',
  'ubicaciones',
  'activos',
  'gamas',
  'gama_tareas',
  'gama_repuestos',
  'planes',
  'puntos_medida',
  'lecturas',
  'rondas',
  'ronda_puntos',
  'usos',
  'ordenes',
  'ordenes_historial',
  'orden_tareas',
  'orden_partes',
  'orden_ayudantes',
  'orden_reservas',
  'movimientos',
  'aprobaciones_gasto',
  'activo_riesgos',
  'usuario_habilitaciones',
  'activo_habilitaciones',
  'habilitaciones_maquina',
  'usuario_permisos',
  'usuario_activos',
  'administradores',
  'accesos_soporte',
  'produccion',
  'presupuestos',
  'analisis',
  'analisis_ordenes',
  'acciones',
  'sugerencias',
  'ventanas_parada',
  'adjuntos',
  'notificaciones',
];

/** Añade a `db` lo que falta. Devuelve { sql, quitar, resumen }. */
export function generarApartados(db, { semilla = 2026, hoy = '2026-12-22' } = {}) {
  const az = crearAzar(semilla * 1000 + 777);
  const libro = crearLibro(db);
  const { poner, cambiar } = libro;
  const todas = (sql, ...a) => db.prepare(sql).all(...a);
  const una = (sql, ...a) => db.prepare(sql).get(...a);
  const HOY = F(hoy);
  const dia = (n) => ymd(masDias(HOY, n));
  const haceUnAnio = `${Number(hoy.slice(0, 4)) - 1}${hoy.slice(4)}`;

  // ─── Quién es quién ───
  const CORREOS = {
    marta: 'marta.ibanez',
    andres: 'andres.lozano',
    rosa: 'rosa.beltran',
    vicente: 'vicente.ortega',
    javier: 'javier.cano',
    lucia: 'lucia.navarro',
    sergio: 'sergio.pastor',
    francisco: 'francisco.gomez',
    elena: 'elena.marti',
    daniel: 'daniel.ruiz',
    oscar: 'oscar.valero',
    laura: 'laura.giner',
    consuelo: 'consuelo.ferrando',
    tomas: 'tomas.alcaraz',
  };
  const per = { sat: una("SELECT id FROM usuarios WHERE email = 'sat.cnc@servicio.example'").id };
  for (const [k, v] of Object.entries(CORREOS))
    per[k] = una('SELECT id FROM usuarios WHERE email = ?', `${v}@taller.example`).id;
  const responsableEn = (f) =>
    f < una('SELECT creado FROM usuarios WHERE id = ?', per.rosa).creado ? per.andres : per.rosa;
  const planificadores = todas(
    "SELECT id FROM usuarios WHERE activo = 1 AND rol IN ('administrador', 'responsable') ORDER BY id",
  ).map((u) => u.id);

  // ─── Organización, ajustes y administración ───
  cambiar('organizaciones', 1, { responsable_id: per.marta });
  for (const [clave, valor] of [
    ['moneda', 'EUR'],
    ['dias_aviso_caducidad', '45'],
    ['umbral_aprobacion_gasto', '200'],
    ['umbral_doble_aprobacion', '1000'],
    ['sugerencias_anonimas', '1'],
  ])
    poner('organizacion_ajustes', { organizacion_id: 1, clave, valor, obligatorio: 0 });
  const soldadura = poner('organizaciones', {
    codigo: 'SOLDADURA',
    nombre: 'Taller de soldadura y calderería',
    nivel: 'AREA',
    padre_id: 1,
    estado: 'alta',
    estado_desde: S('2026-12-09 10:00'),
    responsable_id: per.rosa,
    notas: 'En preparación: sus máquinas se dan de alta en enero.',
    creado: S('2026-12-09 10:00'),
  });
  for (const modulo of ['produccion', 'rondas'])
    poner('organizacion_modulos', { organizacion_id: soldadura, modulo, activo: 0, obligatorio: 0 });
  poner('administradores', {
    usuario_id: per.rosa,
    organizacion_id: soldadura,
    permisos: 'organizaciones.gestionar,usuarios.gestionar,auditoria.ver',
  });
  // El soporte no puede entrar: su resumen de contraseña no corresponde a ninguna.
  const soporte = poner('usuarios', {
    email: 'soporte@gmao.example',
    nombre: 'Soporte del programa',
    password_hash: '0'.repeat(64),
    password_salt: '0'.repeat(32),
    rol: 'soporte',
    puesto: 'Soporte técnico del GMAO',
    creado: S('2026-10-01 09:00'),
  });
  poner('accesos_soporte', {
    organizacion_id: 1,
    usuario_id: soporte,
    motivo: 'Revisar por qué no salían los indicadores de octubre',
    horas: 4,
    estado: 'revocado',
    solicitado: S('2026-11-03 09:30'),
    resuelto_por: per.marta,
    resuelto: S('2026-11-03 10:05'),
    hasta: S('2026-11-03 14:05'),
  });
  poner('accesos_soporte', {
    organizacion_id: 1,
    usuario_id: soporte,
    motivo: 'Ayudar a dar de alta el taller de soldadura',
    horas: 8,
    estado: 'solicitado',
    solicitado: S(`${dia(-1)} 11:20`),
    resuelto_por: null,
    resuelto: null,
    hasta: null,
  });
  poner('usuario_permisos', {
    usuario_id: per.consuelo,
    organizacion_id: 1,
    permiso: 'compras.aprobar',
    concedido: 1,
    hasta: null,
    motivo: 'Dirección aprueba los gastos externos',
    concedido_por: per.marta,
  });
  poner('usuario_permisos', {
    usuario_id: per.vicente,
    organizacion_id: 1,
    permiso: 'ordenes.planificar',
    concedido: 1,
    hasta: S('2027-01-08 23:00'),
    motivo: 'Sustituye a la responsable en Navidad',
    concedido_por: per.marta,
  });

  // ─── Personas ───
  // El puesto y el teléfono se ven en la relación con la organización; en la cuenta quedan los de su alta.
  const relacion = (id) => una('SELECT id FROM relaciones WHERE usuario_id = ? AND organizacion_id = 1', id).id;
  for (const [clave, [puesto, coste, extension]] of Object.entries(PERSONAS)) {
    const telefono = extension ? `Ext. ${extension}` : '';
    cambiar('usuarios', per[clave], { puesto, coste_hora: coste, telefono });
    cambiar('relaciones', relacion(per[clave]), { puesto, telefono });
  }
  // El servicio externo no es capacidad propia: no cuenta en el plan semanal.
  cambiar('usuarios', per.sat, { horas_semana: 0 });
  const operadores = todas("SELECT id, activo FROM usuarios WHERE rol = 'operador' AND email LIKE '%@taller.example'");
  for (const u of operadores) {
    cambiar('usuarios', u.id, { puesto: PUESTO_OPERADOR });
    cambiar('relaciones', relacion(u.id), { puesto: PUESTO_OPERADOR });
  }
  for (const [p, tipo, caduca] of HABILITACIONES) poner('usuario_habilitaciones', { usuario_id: per[p], tipo, caduca });
  for (const u of operadores.filter((x) => x.activo))
    poner('usuario_habilitaciones', { usuario_id: u.id, tipo: 'MAQUINA', caduca: null });

  // ─── Proveedores, centros de coste y ubicaciones ───
  const prov = new Map(todas('SELECT id, codigo FROM proveedores').map((p) => [p.codigo, p.id]));
  for (const [codigo, nombre, tipo, hasta, alcance, plazo] of PROVEEDORES_SERVICIO) {
    const dominio = nombre
      .split(',')[0]
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const web = `${dominio.replace(/[^a-z0-9]+/g, '-')}.example`;
    const fila = {
      codigo,
      nombre,
      tipo,
      contacto: 'Oficina técnica',
      email: `avisos@${web}`,
      web: `https://www.${web}`,
      plazo_entrega_dias: plazo,
      homologado: 1,
      homologado_hasta: hasta,
      alcance_homologacion: alcance,
      notas: 'Empresa inventada para los datos de prueba.',
      creado: S('2020-09-01 09:00'),
    };
    prov.set(codigo, poner('proveedores', fila));
  }
  for (const [codigo, nombre] of CENTROS_COSTE) poner('centros_coste', { codigo, nombre, activo: 1 });

  const sitios = new Map(todas('SELECT id, nombre FROM ubicaciones').map((u) => [u.nombre, u.id]));
  const nuevoSitio = (nombre, descripcion, padre_id) =>
    sitios.set(nombre, poner('ubicaciones', { nombre, padre_id, descripcion, creado: S('2026-12-20 15:55') }));
  nuevoSitio('Edificio de talleres', 'Planta baja del edificio B.', null);
  const edificio = sitios.get('Edificio de talleres');
  nuevoSitio('Almacén y pañol', 'Repuestos, herramientas e instrumentos. Se entra con llave.', edificio);
  nuevoSitio('Cuadro general', 'Junto a la entrada de la nave de mecanizado.', edificio);
  for (const [nombre, descripcion] of [
    ['Aula de CNC', 'Torno CNC, centro de mecanizado y puestos de programación.'],
    ['Cuarto del compresor', 'Local ventilado, con acceso solo para mantenimiento.'],
    ['Nave de mecanizado · zona de fresadoras', 'Tres fresadoras universales y mesa de trazado.'],
    ['Nave de mecanizado · zona de tornos', 'Cinco tornos paralelos y afiladora.'],
  ])
    if (sitios.has(nombre)) cambiar('ubicaciones', sitios.get(nombre), { padre_id: edificio, descripcion });
  for (const a of todas("SELECT id, codigo FROM almacenes WHERE codigo IN ('GEN', 'ACE', 'PAN', 'CON')"))
    cambiar('almacenes', a.id, { ubicacion_id: sitios.get('Almacén y pañol') });

  // ─── Fichas de las máquinas ───
  const act = new Map(todas('SELECT id, codigo FROM activos').map((a) => [a.codigo, a.id]));
  const clase = new Map(todas('SELECT codigo, clase_id FROM activos').map((a) => [a.codigo, a.clase_id]));
  const ficha = (f) => ({
    consignacion: f.consignacion.join('\n'),
    epis: f.epis,
    centro_coste: f.centro,
    valor_reposicion: f.valor,
    fecha_puesta_servicio: f.puesta,
    garantia_hasta: f.garantia ?? null,
    proveedor_id: prov.get(f.proveedor),
    ciclo_ideal_s: f.ciclo ?? null,
    ...{ titularidad: 'propia', responsable_id: per.rosa },
  });
  for (const [codigo, f] of Object.entries(FICHAS)) cambiar('activos', act.get(codigo), ficha(f));
  for (const e of EQUIPOS_NUEVOS) {
    const fila = {
      codigo: e.codigo,
      nombre: e.nombre,
      anio: e.anio ?? null,
      criticidad: e.criticidad,
      estado: 'servicio',
      notas: e.notas,
      ubicacion_id: sitios.get(e.ubicacion),
      padre_id: e.padre ? act.get(e.padre) : null,
      ...ficha(e),
      creado: S(`${e.anio ? e.puesta : '2020-09-01'} 09:00`),
    };
    act.set(e.codigo, poner('activos', fila));
  }
  const conFicha = [...Object.entries(FICHAS), ...EQUIPOS_NUEVOS.map((e) => [e.codigo, e])];
  for (const [codigo, f] of conFicha)
    for (const riesgo of f.riesgos) poner('activo_riesgos', { activo_id: act.get(codigo), riesgo });
  for (const codigo of ['TOR-06', 'FRE-04']) {
    poner('activo_habilitaciones', { activo_id: act.get(codigo), tipo: 'MAQUINA' });
    for (const [p, caduca] of [
      ['rosa', null],
      ['vicente', '2028-09-30'],
      ['lucia', '2028-09-30'],
      ['sergio', '2027-01-25'],
      ['sat', null],
    ])
      poner('habilitaciones_maquina', { usuario_id: per[p], activo_id: act.get(codigo), caduca });
  }
  poner('activo_habilitaciones', { activo_id: act.get('INS-BT'), tipo: 'ELEC-CUA' });
  // La profesora de automatización solo trabaja en el aula de CNC.
  for (const codigo of ['TOR-06', 'FRE-04', 'EXT-01'])
    poner('usuario_activos', { usuario_id: per.laura, activo_id: act.get(codigo) });

  // ─── Elementos de la clasificación de averías ───
  const elementos = new Map(
    todas(`SELECT e.id, e.codigo, s.nombre AS sub, s.clase_id FROM tax_elementos e
           JOIN tax_subunidades s ON s.id = e.subunidad_id`).map((e) => [`${e.clase_id}/${e.sub}/${e.codigo}`, e.id]),
  );
  const elemento = (activo, sub, codigo) => {
    const id = elementos.get(`${clase.get(activo)}/${sub}/${codigo}`);
    if (!id) throw new Error(`Elemento desconocido: ${activo} ${sub} ${codigo}`);
    return id;
  };

  // ─── Uso de los días que faltan hasta hoy, con las costumbres de este curso ───
  // TOR-05 se queda parado el día 18 con el motor averiado.
  const paradaTor05 = S(`${dia(-4)} 09:20`);
  const horasUso = new Map(todas('SELECT codigo, horas_uso FROM activos').map((a) => [a.codigo, a.horas_uso]));
  const ultimoUso = una('SELECT MAX(fecha) AS f FROM usos').f;
  const desdeCurso = `${hoy.slice(5) >= '09-01' ? hoy.slice(0, 4) : Number(hoy.slice(0, 4)) - 1}-09-01`;
  const extraUso = [];
  for (let d = masDias(F(ultimoUso), 1); d < HOY; d = masDias(d, 1)) {
    if (!lectivo(d)) continue;
    for (const codigo of Object.keys(FICHAS)) {
      const cnc = codigo === 'TOR-06' || codigo === 'FRE-04';
      const antes = todas(
        `SELECT x.usuario_id, x.trabajo FROM usos x JOIN usuarios u ON u.id = x.usuario_id
         WHERE x.activo_id = ? AND x.fecha >= ? AND u.activo = 1`,
        act.get(codigo),
        desdeCurso,
      );
      const sesiones =
        codigo === 'NEU-01'
          ? [[20.6, redondear(az.entre(3, 6.5), 1)]]
          : [
              [az.entre(10.5, 14.3), az.si(cnc ? 0.72 : 0.85)],
              [az.entre(17.5, 20.8), az.si(cnc ? 0.6 : 0.3)],
            ]
              .filter(([, va]) => va)
              .map(([h]) => [h, az.entero(6, 16) / 4]);
      for (const [hora, horas] of sesiones) {
        const creado = sello(masHoras(d, hora));
        if (codigo === 'TOR-05' && creado > paradaTor05) continue;
        const { usuario_id, trabajo } = az.uno(antes);
        const fila = { activo_id: act.get(codigo), usuario_id, fecha: ymd(d), horas, trabajo, creado };
        extraUso.push({ codigo, ...fila });
        poner('usos', fila);
        horasUso.set(codigo, redondear(horasUso.get(codigo) + horas));
      }
    }
  }
  for (const [codigo, horas] of horasUso)
    if (extraUso.some((u) => u.codigo === codigo)) cambiar('activos', act.get(codigo), { horas_uso: horas });
  /** Contador de horas de la máquina en ese momento. */
  const horasEn = (codigo, cuando) =>
    redondear(
      horasUso.get(codigo) -
        extraUso.filter((u) => u.codigo === codigo && u.creado > cuando).reduce((s, u) => s + u.horas, 0) -
        (una(
          'SELECT COALESCE(SUM(horas), 0) AS h FROM usos WHERE activo_id = ? AND creado > ?',
          act.get(codigo),
          cuando,
        )?.h ?? 0),
    );

  // ─── Gamas ───
  const repuesto = new Map(todas('SELECT id, codigo, precio FROM repuestos').map((r) => [r.codigo, r]));
  const planes = todas('SELECT p.*, a.codigo AS maquina FROM planes p JOIN activos a ON a.id = p.activo_id');
  const especialidadDe = (titulo) => planes.find((p) => p.titulo === titulo)?.especialidad ?? 'mecanica';
  const gamas = new Map();
  for (const g of GAMAS) {
    const id = poner('gamas', {
      codigo: g.codigo,
      nombre: g.plan,
      descripcion: planes.find((p) => p.titulo === g.plan)?.instrucciones ?? '',
      horas_estimadas: g.horas,
      especialidad: especialidadDe(g.plan),
      creado: S('2025-12-18 10:00'),
    });
    gamas.set(g.plan, { ...g, id });
    const desde = libro.filas.get('gama_tareas')?.length ?? 0;
    for (const [i, t] of g.tareas.entries()) {
      const fila = { gama_id: id, posicion: i + 1, texto: t.texto, tipo: t.unidad ? 'medida' : 'check' };
      poner('gama_tareas', { ...fila, unidad: t.unidad ?? '', minimo: t.minimo ?? null, maximo: t.maximo ?? null });
    }
    if (libro.filas.get('gama_tareas').length - desde !== g.tareas.length) throw new Error('Tareas repetidas');
    for (const [codigo, cantidad] of Object.entries(g.repuestos))
      poner('gama_repuestos', { gama_id: id, repuesto_id: repuesto.get(codigo).id, cantidad });
  }
  for (const p of planes) if (gamas.has(p.titulo)) cambiar('planes', p.id, { gama_id: gamas.get(p.titulo).id });
  const filtros = gamas.get('Cambio de filtros del extractor de neblina');
  const plan = (codigo, f) => poner('planes', { activo_id: act.get(codigo), activo: 1, ultimas_horas: 0, ...f });
  const planFiltros = plan('EXT-01', {
    titulo: filtros.plan,
    instrucciones: 'Cambiar el prefiltro, revisar el filtro fino y vaciar el condensado.',
    especialidad: 'neumatica_hidraulica',
    frecuencia_tipo: 'meses',
    frecuencia_valor: 6,
    ultima_fecha: '2026-09-30',
    gama_id: filtros.id,
    tipo_inspeccion: null,
    proveedor_id: null,
    creado: S('2025-10-20 12:00'),
  });

  /** Checklist de una orden. `hecho`: fin (null: sin hacer). `falla`: lo que se encontró mal, si algo. */
  const checklist = (orden, gama, quien, hecho, falla = '') => {
    const palabras = ['taladrina', 'plato', 'fuga', 'seta', 'aceite'].filter((p) => falla.includes(p));
    const culpable = falla
      ? (gama.tareas.findIndex((t) => !t.unidad && palabras.some((p) => t.texto.toLowerCase().includes(p))) + 1 ||
          gama.tareas.length) - 1
      : -1;
    for (const [i, t] of gama.tareas.entries()) {
      let valor = null;
      if (hecho && t.unidad) {
        const bruto = t.media + t.desviacion * Math.max(-2, Math.min(2, az.normal()));
        valor = redondear(Math.max(t.minimo ?? 0, Math.min(t.maximo ?? Infinity, bruto)), t.decimales);
      }
      const mal = i === culpable;
      poner('orden_tareas', {
        orden_id: orden,
        posicion: i + 1,
        texto: t.texto,
        tipo: t.unidad ? 'medida' : 'check',
        unidad: t.unidad ?? '',
        minimo: t.minimo ?? null,
        maximo: t.maximo ?? null,
        resultado: hecho ? (mal ? 'mal' : 'ok') : '',
        valor,
        comentario: mal ? `${falla[0].toUpperCase()}${falla.slice(1)}` : '',
        usuario_id: hecho ? quien : null,
        hecho,
      });
    }
  };

  // ─── Checklists, seguridad y partes de las órdenes que ya había ───
  const gravadas = todas(
    `SELECT o.*, a.codigo AS maquina FROM ordenes o JOIN activos a ON a.id = o.activo_id
     WHERE o.estado != 'cancelada' AND (o.creada >= ? OR o.estado NOT IN ('cerrada')) ORDER BY o.id`,
    haceUnAnio,
  ).filter((o) => FICHAS[o.maquina]);
  const programables = [dia(-1), hoy, '2027-01-08', '2027-01-11', '2027-01-12'];
  let turno = 0;
  for (const o of gravadas) {
    const gama = o.tipo === 'preventiva' ? gamas.get(o.titulo) : null;
    if (gama) {
      const falla = /orden aparte: (.*?)\.?$/.exec(o.trabajo_realizado)?.[1] ?? '';
      checklist(o.id, gama, o.asignado_id, o.fin, falla);
      cambiar('ordenes', o.id, { gama_id: gama.id, horas_estimadas: gama.horas });
    }
    if (o.inicio) cambiar('ordenes', o.id, { seguridad_confirmada: o.inicio, seguridad_confirmada_por: o.asignado_id });
    if (['asignada', 'en_curso'].includes(o.estado) && !o.fecha_programada)
      cambiar('ordenes', o.id, {
        fecha_programada:
          o.maquina === 'TOR-05'
            ? programables.at(-1)
            : o.estado === 'en_curso'
              ? o.inicio.slice(0, 10)
              : programables[turno++ % programables.length],
      });
    // Los trabajos largos y las averías llevan parte de horas; los de más de 3 h, entre dos personas.
    if (o.fin && o.horas_trabajo && o.asignado_id !== per.sat && (o.tipo !== 'preventiva' || o.horas_trabajo >= 2)) {
      const fecha = o.fin.slice(0, 10);
      if (o.horas_trabajo < 3) {
        poner('orden_partes', {
          orden_id: o.id,
          usuario_id: o.asignado_id,
          fecha,
          horas: o.horas_trabajo,
          comentario: '',
          creado: o.fin,
        });
      } else {
        const ayuda = redondear(Math.round(o.horas_trabajo * 0.35 * 4) / 4);
        const otro = o.asignado_id === per.vicente ? per.sergio : per.vicente;
        poner('orden_ayudantes', { orden_id: o.id, usuario_id: otro });
        for (const [usuario_id, horas, comentario] of [
          [o.asignado_id, redondear(o.horas_trabajo - ayuda), ''],
          [otro, ayuda, 'Ayuda en el montaje'],
        ])
          poner('orden_partes', { orden_id: o.id, usuario_id, fecha, horas, comentario, creado: o.fin });
      }
    }
  }

  // ─── Trabajos hechos por un tercero: proveedor, motivo y su factura aparte de los materiales ───
  const hechas = todas(
    `SELECT o.id, o.trabajo_realizado AS t, o.tipo, o.horas_trabajo, o.asignado_id, o.coste_materiales,
       COALESCE((SELECT SUM(-m.cantidad * m.precio) FROM movimientos m WHERE m.orden_id = o.id), 0) AS almacen
     FROM ordenes o WHERE o.estado IN ('terminada', 'cerrada') AND o.proveedor_id IS NULL`,
  );
  for (const o of hechas) {
    const e = EXTERNOS.find(([inicio]) => o.t.startsWith(inicio));
    if (e)
      cambiar('ordenes', o.id, {
        ejecucion: 'mixta',
        proveedor_id: prov.get(e[1]),
        motivo_externalizacion: e[2],
        // Una factura de rebobinado no baja del mínimo del catálogo, aunque la orden apuntara menos.
        coste_externo: Math.max(e[3] ?? 0, redondear(o.coste_materiales - o.almacen)),
        coste_materiales: redondear(o.almacen),
      });
    else if (o.asignado_id === per.sat)
      // Supuesto: 90 € de desplazamiento y 72 € por hora.
      cambiar('ordenes', o.id, {
        ejecucion: 'externa',
        proveedor_id: prov.get('PRV-CNC'),
        motivo_externalizacion: 'ESPECIALISTA',
        coste_externo: redondear(90 + 72 * o.horas_trabajo),
      });
  }

  // ─── Órdenes nuevas ───
  /** `pasos`: [estado, quién, cuándo, comentario]. El último es el estado de la orden. */
  const orden = (maquina, f, pasos) => {
    const [, quien, creada] = pasos[0];
    const de = (e) => pasos.find((p) => p[0] === e);
    const id = poner('ordenes', {
      activo_id: act.get(maquina),
      plan_id: null,
      punto_id: null,
      prioridad: 3,
      estado: pasos.at(-1)[0],
      descripcion: '',
      especialidad: 'mecanica',
      solicitante_id: quien,
      asignado_id: null,
      creada,
      inicio: de('en_curso')?.[2] ?? null,
      fin: de('terminada')?.[2] ?? null,
      trabajo_realizado: '',
      horas_trabajo: null,
      horas_parada: null,
      coste_materiales: null,
      elemento_id: null,
      modo: null,
      mecanismo: null,
      causa: null,
      deteccion: null,
      horas_uso_fallo: f.tipo === 'correctiva' ? horasEn(maquina, creada) : null,
      modalidad: '',
      proveedor_id: null,
      coste_externo: null,
      maquina_parada: 0,
      fecha_programada: null,
      horas_estimadas: null,
      gama_id: null,
      permiso: '',
      permiso_autorizado_por: null,
      permiso_autorizado: null,
      seguridad_confirmada_por: de('en_curso')?.[1] ?? null,
      seguridad_confirmada: de('en_curso')?.[2] ?? null,
      resultado_inspeccion: '',
      ejecucion: 'interna',
      motivo_externalizacion: null,
      presupuesto_externo: null,
      gasto_aprobado_por: null,
      gasto_aprobado: null,
      presupuesto_por: null,
      gasto_rechazado: null,
      gasto_rechazado_por: null,
      gasto_rechazo_motivo: null,
      ...f,
    });
    pasos.forEach(([a, usuario_id, creado, comentario = ''], i) =>
      poner('ordenes_historial', { orden_id: id, usuario_id, de: i ? pasos[i - 1][0] : null, a, comentario, creado }),
    );
    return id;
  };
  const avisar = (para, tipo, texto, enlace, creada, clave = '', leida = null) => {
    for (const usuario_id of new Set(para))
      poner('notificaciones', { usuario_id, tipo, texto, enlace, clave, creada, leida });
  };
  const parte = (orden_id, usuario_id, cuando, horas, comentario = '') =>
    poner('orden_partes', { orden_id, usuario_id, fecha: cuando.slice(0, 10), horas, comentario, creado: cuando });

  // Inspecciones obligatorias, con su plan y su historia.
  for (const x of INSPECCIONES) {
    const id = plan(x.activo, {
      titulo: x.titulo,
      instrucciones: 'La hace el proveedor. Adjuntar el certificado a la orden.',
      especialidad: x.especialidad,
      frecuencia_tipo: 'meses',
      frecuencia_valor: x.meses,
      ultima_fecha: x.hechas.at(-1)[0],
      gama_id: null,
      tipo_inspeccion: x.tipo,
      proveedor_id: prov.get(x.proveedor),
      creado: S('2020-09-02 10:00'),
    });
    for (const [f, coste, trabajo] of x.hechas) {
      const r = responsableEn(S(`${f} 12:00`));
      const antes = (n) => ymd(masDias(F(f), -n));
      orden(
        x.activo,
        {
          tipo: 'preventiva',
          modalidad: 'sistematico',
          plan_id: id,
          titulo: x.titulo,
          prioridad: 2,
          solicitante_id: null,
          especialidad: x.especialidad,
          asignado_id: r,
          trabajo_realizado: trabajo,
          horas_trabajo: 0,
          horas_parada: 0,
          coste_materiales: 0,
          ejecucion: 'externa',
          proveedor_id: prov.get(x.proveedor),
          motivo_externalizacion: 'REGLAMENTO',
          coste_externo: coste,
          resultado_inspeccion: 'favorable',
          fecha_programada: f,
        },
        [
          ['pendiente', null, S(`${antes(12)} 01:00`), 'Generada por la inspección obligatoria'],
          ['asignada', r, S(`${antes(11)} 09:10`)],
          ['en_curso', r, S(`${f} 09:00`)],
          ['terminada', r, S(`${f} 11:30`)],
          ['cerrada', r, S(`${f} 13:00`), 'Certificado recibido'],
        ],
      );
    }
    const caduca = new Date(F(x.hechas.at(-1)[0]));
    caduca.setUTCMonth(caduca.getUTCMonth() + x.meses);
    if (caduca <= masDias(HOY, 30))
      avisar(
        planificadores,
        'inspeccion',
        `${x.activo}: «${x.titulo}» caduca el ${ymd(caduca)}`,
        '/preventivo?vista=reglamentario',
        S(`${ymd(new Date(Math.min(masDias(caduca, -30), HOY)))} 01:00`),
        `inspeccion:${id}:${ymd(caduca)}`,
      );
  }
  const ultimoFiltro = orden(
    'EXT-01',
    {
      tipo: 'preventiva',
      modalidad: 'sistematico',
      plan_id: planFiltros,
      titulo: filtros.plan,
      solicitante_id: null,
      especialidad: 'neumatica_hidraulica',
      asignado_id: per.sergio,
      gama_id: filtros.id,
      horas_estimadas: filtros.horas,
      trabajo_realizado: 'Hecho según las instrucciones del plan. Sin anomalías.',
      horas_trabajo: 0.5,
      horas_parada: 0,
      coste_materiales: 38.5,
    },
    [
      ['pendiente', null, S('2026-09-28 02:00'), 'Generada por el plan preventivo'],
      ['asignada', per.rosa, S('2026-09-28 09:05')],
      ['en_curso', per.sergio, S('2026-09-30 10:15')],
      ['terminada', per.sergio, S('2026-09-30 10:45')],
      ['cerrada', per.rosa, S('2026-09-30 12:10')],
    ],
  );
  checklist(ultimoFiltro, filtros, per.sergio, S('2026-09-30 10:45'));

  // ─── Puntos de medida y sus lecturas ───
  const puntos = [];
  for (const p of PUNTOS) {
    const id = poner('puntos_medida', {
      activo_id: act.get(p.activo),
      elemento_id: elemento(p.activo, p.sub, p.elemento),
      nombre: p.nombre,
      magnitud: p.magnitud,
      sentido: p.sentido ?? 'sube',
      valor_alerta: p.alerta,
      valor_alarma: p.alarma,
      frecuencia_dias: p.dias,
      antelacion_dias: p.antelacion,
      especialidad: p.especialidad,
      instrucciones: p.instrucciones,
      creado: S('2024-12-17 10:00'),
    });
    puntos.push({ ...p, id });
    const [mes0, inicial, pendiente, ruido] = p.serie;
    const [a0, m0] = mes0.split('-').map(Number);
    const mide = p.especialidad === 'electrica' ? per.lucia : p.activo === 'NEU-01' ? per.sergio : per.vicente;
    const decimales = p.decimales ?? 2;
    const lecturas = [];
    const cada = p.cada ?? (p.dias >= 90 ? 3 : 1);
    for (let n = 0; ; n += cada) {
      let f = local(a0, m0 + n, p.dia);
      if (f > HOY) break;
      while (!laborable(f) && f.getUTCMonth() !== 7) f = masDias(f, 1);
      if (f.getUTCMonth() === 7 || f > HOY) continue;
      const cuando = ymd(f);
      const salto = (p.saltos ?? []).findLast(([d]) => d <= cuando);
      const o = p.orden;
      let valor;
      if (salto) valor = salto[1] + (salto[2] * (f - F(salto[0]))) / (30.4 * DIA);
      else if (o?.fecha && cuando > o.fecha) valor = o.despues + (o.pendiente * (f - F(o.fecha))) / (30.4 * DIA);
      else valor = inicial + pendiente * n;
      valor = redondear(valor + ruido * Math.max(-1.5, Math.min(1.5, az.normal())), decimales);
      if (o?.fecha && cuando.slice(0, 7) === o.fecha.slice(0, 7)) valor = o.valor;
      lecturas.push({ fecha: cuando, valor });
      poner('lecturas', {
        punto_id: id,
        fecha: cuando,
        valor,
        usuario_id: mide,
        comentario: '',
        creado: sello(masHoras(f, az.entre(9, 13))),
      });
    }
    puntos.at(-1).lecturas = lecturas;
    if (!p.orden) continue;
    const { orden: o } = p;
    const hasta = o.abierta ? lecturas : lecturas.filter((l) => l.fecha <= o.fecha.slice(0, 7) + '-31');
    const ultima = hasta.at(-1);
    const unidad = una('SELECT unidad FROM magnitudes WHERE codigo = ?', p.magnitud).unidad;
    const recta = minimosCuadrados(hasta.slice(-20));
    const prevista = ymd(masDias(F(recta.origen), Math.ceil((p.alarma - recta.a) / recta.b)));
    const medida = `Última medida ${ultima.valor} ${unidad} el ${ultima.fecha} (alarma: ${p.alarma} ${unidad}).`;
    const condicional = o.modalidad === 'condicional';
    const titulo = condicional
      ? `${p.nombre}: medida en alarma`
      : `${p.nombre}: llegará a la alarma hacia el ${prevista}`;
    const nace = S(`${ultima.fecha} 13:30`);
    const alDia = ymd(siguiente(masDias(F(ultima.fecha), 1)));
    const base = {
      tipo: 'preventiva',
      modalidad: o.modalidad,
      punto_id: id,
      prioridad: condicional ? 2 : 3,
      titulo,
      descripcion: [
        condicional
          ? medida
          : `${medida.slice(0, -1)}. La tendencia (${redondear(recta.b, 4)} ${unidad} al día) llega a la alarma hacia el ${prevista}.`,
        p.instrucciones,
      ].join('\n\n'),
      especialidad: p.especialidad,
      solicitante_id: null,
      asignado_id: mide,
      horas_estimadas: o.horas,
      fecha_programada: o.abierta ? o.programada : alDia,
    };
    const primero = [
      'pendiente',
      null,
      nace,
      condicional ? 'Generada por una medida en alarma' : 'Generada por la previsión de la tendencia',
    ];
    const orden_id = o.abierta
      ? orden(p.activo, base, [primero, ['asignada', per.rosa, S(`${alDia} 09:20`), 'Se hace al volver de Navidad']])
      : orden(
          p.activo,
          { ...base, trabajo_realizado: o.trabajo, horas_trabajo: o.horas, horas_parada: 0, coste_materiales: 0 },
          [
            primero,
            ['asignada', per.rosa, S(`${alDia} 08:40`)],
            ['en_curso', mide, S(`${alDia} 09:30`)],
            ['terminada', mide, S(`${alDia} 12:00`)],
            ['cerrada', per.rosa, S(`${alDia} 13:10`)],
          ],
        );
    if (o.abierta) {
      avisar(planificadores, 'alarma', titulo, `/ordenes/${orden_id}`, nace);
      avisar(
        [mide],
        'asignada',
        `Te han asignado la orden ${orden_id} (${p.activo}): ${titulo}`,
        `/ordenes/${orden_id}`,
        S(`${alDia} 09:20`),
      );
    } else parte(orden_id, mide, S(`${alDia} 12:00`), o.horas);
  }
  for (const [nombre, descripcion, cuales] of RONDAS) {
    const ronda_id = poner('rondas', { nombre, descripcion, creado: S('2024-12-17 11:00') });
    puntos.filter(cuales).forEach((p, i) => poner('ronda_puntos', { ronda_id, punto_id: p.id, posicion: i + 1 }));
  }

  // ─── Lo que hay abierto hoy ───
  const existencias = una(
    `SELECT e.cantidad, e.almacen_id FROM existencias e JOIN almacenes a ON a.id = e.almacen_id
     WHERE e.repuesto_id = ? AND a.codigo = 'GEN'`,
    repuesto.get('TRA-006').id,
  );
  const pasador = orden(
    'TOR-01',
    {
      tipo: 'correctiva',
      modalidad: 'diferido',
      titulo: 'El carro no avanza en automático',
      asignado_id: per.vicente,
      trabajo_realizado:
        'Pasador de seguridad de la barra de cilindrar roto por sobrecarga. Cambiado por uno nuevo del mismo material y comprobado el avance.',
      horas_trabajo: 0.5,
      horas_parada: 2.5,
      coste_materiales: redondear(repuesto.get('TRA-006').precio),
      elemento_id: elemento('TOR-01', 'Ejes de avance', 'PAS'),
      modo: 'BRD',
      mecanismo: '2.5',
      causa: '3.2',
      deteccion: 'PI',
      descripcion: 'Al cilindrar se ha parado el carro. El husillo gira bien.',
    },
    [
      ['aviso', per.elena, S(`${dia(-5)} 11:10`)],
      ['pendiente', per.rosa, S(`${dia(-5)} 11:35`)],
      ['asignada', per.rosa, S(`${dia(-5)} 11:36`)],
      ['en_curso', per.vicente, S(`${dia(-5)} 13:05`)],
      ['terminada', per.vicente, S(`${dia(-5)} 13:40`)],
    ],
  );
  parte(pasador, per.vicente, S(`${dia(-5)} 13:40`), 0.5);
  poner('movimientos', {
    repuesto_id: repuesto.get('TRA-006').id,
    almacen_id: existencias.almacen_id,
    tipo: 'salida',
    cantidad: -1,
    precio: repuesto.get('TRA-006').precio,
    orden_id: pasador,
    usuario_id: per.vicente,
    comentario: '',
    creado: S(`${dia(-5)} 13:12`),
  });
  avisar(
    planificadores,
    'parte_por_validar',
    `Parte de la orden ${pasador} (TOR-01) por validar`,
    `/ordenes/${pasador}`,
    S(`${dia(-5)} 13:40`),
  );

  const motor = orden(
    'TOR-05',
    {
      tipo: 'correctiva',
      modalidad: 'inmediato',
      prioridad: 1,
      especialidad: 'electrica',
      maquina_parada: 1,
      titulo: 'El motor del cabezal zumba y salta el térmico',
      descripcion: 'Al dar marcha zumba, no llega a girar y salta el térmico. Se ha dejado cortado en el interruptor.',
      asignado_id: per.lucia,
      horas_estimadas: 4,
      fecha_programada: '2027-01-08',
      permiso: 'electrico',
      permiso_autorizado_por: per.rosa,
      permiso_autorizado: S(`${dia(-1)} 10:15`),
      ejecucion: 'mixta',
      proveedor_id: prov.get('PRV-BOB'),
      motivo_externalizacion: 'MEDIOS',
      presupuesto_externo: 385,
      presupuesto_por: per.rosa,
    },
    [
      ['aviso', per.daniel, paradaTor05],
      ['pendiente', per.rosa, S(`${dia(-4)} 09:45`)],
      ['asignada', per.rosa, S(`${dia(-4)} 09:50`)],
      ['asignada', per.rosa, S(`${dia(-1)} 10:10`), 'Ejecución mixta (MEDIOS)'],
    ],
  );
  cambiar('activos', act.get('TOR-05'), { estado: 'parada' });
  avisar(
    planificadores,
    'averia_urgente',
    'TOR-05 parada: El motor del cabezal zumba y salta el térmico',
    `/ordenes/${motor}`,
    paradaTor05,
  );
  avisar(
    [per.lucia],
    'asignada',
    `Te han asignado la orden ${motor} (TOR-05): El motor del cabezal zumba y salta el térmico`,
    `/ordenes/${motor}`,
    S(`${dia(-4)} 09:50`),
  );

  const espera = orden(
    'TOR-03',
    {
      tipo: 'correctiva',
      modalidad: 'diferido',
      titulo: 'Mucho juego en el husillo transversal',
      asignado_id: per.vicente,
      descripcion: 'Al cambiar de sentido, el tambor gira casi media vuelta antes de mover el carro.',
      horas_estimadas: 4,
      fecha_programada: '2027-01-11',
    },
    [
      ['aviso', per.francisco, S(`${dia(-14)} 12:40`)],
      ['pendiente', per.rosa, S(`${dia(-13)} 09:00`)],
      ['asignada', per.rosa, S(`${dia(-13)} 09:02`)],
      ['en_curso', per.vicente, S(`${dia(-13)} 10:30`)],
      ['en_espera', per.vicente, S(`${dia(-13)} 11:30`), 'Tuerca de bronce gastada. Esperando repuesto'],
    ],
  );
  parte(espera, per.vicente, S(`${dia(-13)} 11:30`), 1, 'Desmontaje y medida');
  poner('orden_reservas', {
    orden_id: espera,
    repuesto_id: repuesto.get('GUI-001').id,
    cantidad: 1,
    reservado_por: per.rosa,
  });

  const engrase = orden(
    'FRE-02',
    {
      tipo: 'correctiva',
      modalidad: 'diferido',
      titulo: 'La bomba de engrase no bombea',
      asignado_id: per.vicente,
      descripcion: 'La palanca va floja y no sube aceite.',
      horas_estimadas: 1,
      fecha_programada: hoy,
    },
    [
      ['aviso', per.oscar, S(`${dia(-1)} 13:25`)],
      ['pendiente', per.rosa, S(`${hoy} 08:15`)],
      ['asignada', per.rosa, S(`${hoy} 08:16`)],
      ['en_curso', per.vicente, S(`${hoy} 09:40`)],
    ],
  );
  avisar(
    [per.vicente],
    'asignada',
    `Te han asignado la orden ${engrase} (FRE-02): La bomba de engrase no bombea`,
    `/ordenes/${engrase}`,
    S(`${hoy} 08:16`),
  );

  const secador = orden(
    'NEU-01',
    {
      tipo: 'correctiva',
      modalidad: 'diferido',
      prioridad: 2,
      especialidad: 'neumatica_hidraulica',
      asignado_id: per.sergio,
      titulo: 'Sale agua por las bajantes y el secador no enfría',
      descripcion: 'El punto de rocío marca 14 °C, cuando lo normal son 3 °C. Parece falta de gas.',
      horas_estimadas: 1.5,
      fecha_programada: '2027-01-08',
      ejecucion: 'mixta',
      proveedor_id: prov.get('PRV-FRI'),
      motivo_externalizacion: 'HABILITACION',
      presupuesto_externo: 245,
      presupuesto_por: per.rosa,
      gasto_aprobado_por: per.consuelo,
      gasto_aprobado: S(`${dia(-6)} 12:20`),
    },
    [
      ['aviso', per.sergio, S(`${dia(-11)} 10:20`)],
      ['pendiente', per.rosa, S(`${dia(-11)} 11:00`)],
      ['asignada', per.rosa, S(`${dia(-11)} 11:02`)],
      ['asignada', per.rosa, S(`${dia(-7)} 09:30`), 'Ejecución mixta (HABILITACION)'],
      ['asignada', per.consuelo, S(`${dia(-6)} 12:20`), 'Gasto del proveedor aprobado'],
    ],
  );
  poner('aprobaciones_gasto', {
    orden_id: secador,
    usuario_id: per.consuelo,
    importe: 245,
    creado: S(`${dia(-6)} 12:20`),
  });

  const rechazo = 'La fresadora es de 1992 y el importe pasa del 7 % de una nueva. Pedid precio de una regla suelta.';
  orden(
    'FRE-03',
    {
      tipo: 'mejora',
      titulo: 'Cambiar el visualizador de cotas por uno nuevo',
      prioridad: 4,
      especialidad: 'electrica',
      descripcion: 'El visualizador pierde el cero al apagarlo.',
      horas_estimadas: 3,
      ejecucion: 'mixta',
      proveedor_id: prov.get('PRV-REC'),
      motivo_externalizacion: 'ESPECIALISTA',
      presupuesto_externo: 1340,
      presupuesto_por: per.rosa,
      gasto_rechazado: S(`${dia(-8)} 11:50`),
      gasto_rechazado_por: per.consuelo,
      gasto_rechazo_motivo: rechazo,
    },
    [
      ['pendiente', per.rosa, S(`${dia(-13)} 12:15`)],
      ['pendiente', per.rosa, S(`${dia(-12)} 09:40`), 'Ejecución mixta (ESPECIALISTA)'],
      ['pendiente', per.consuelo, S(`${dia(-8)} 11:50`), `Gasto del proveedor rechazado: ${rechazo}`],
    ],
  );
  const textoBandeja = SUGERENCIAS.find((s) => s[8] === '·orden');
  const bandeja = orden(
    'FRE-04',
    {
      tipo: 'mejora',
      titulo: 'Bandeja con rejilla para escurrir las piezas',
      descripcion: textoBandeja[3],
      asignado_id: per.sergio,
      horas_estimadas: 3,
      fecha_programada: '2027-01-12',
      permiso: 'caliente',
    },
    [
      ['pendiente', per.rosa, S(textoBandeja[7]), 'Sale de una sugerencia'],
      ['asignada', per.rosa, S(`${dia(-11)} 09:30`)],
    ],
  );
  for (const [maquina, quien, cuando, titulo, descripcion, especialidad, prioridad] of [
    [
      'FRE-01',
      'francisco',
      `${dia(-1)} 17:05`,
      'El visualizador pierde la cota del eje X',
      'Al mover la mesa deprisa, la cota salta unas décimas.',
      'electrica',
      3,
    ],
    [
      'TOR-02',
      'daniel',
      `${hoy} 08:50`,
      'Ruido al embragar el cabezal',
      'Rasca un poco al subir la palanca, sobre todo en frío.',
      'mecanica',
      3,
    ],
  ])
    orden(maquina, { tipo: 'correctiva', modalidad: 'diferido', titulo, descripcion, especialidad, prioridad }, [
      ['aviso', per[quien], S(cuando)],
    ]);

  // ─── Producción de las dos máquinas CNC, a partir de sus registros de uso ───
  // Tiempo planificado = horas de máquina en marcha + preparación. Los días que la máquina estuvo averiada, el turno
  // entero cuenta como parada, hasta sumar las horas de parada de la orden.
  const cursoAnterior = `${Number(desdeCurso.slice(0, 4)) - 1}-09-01`;
  for (const codigo of ['TOR-06', 'FRE-04']) {
    const activo_id = act.get(codigo);
    const ciclo = FICHAS[codigo].ciclo;
    const usos = [
      ...todas('SELECT * FROM usos WHERE activo_id = ? AND fecha >= ? ORDER BY creado', activo_id, cursoAnterior),
      ...extraUso.filter((u) => u.codigo === codigo),
    ];
    const vistos = new Set();
    for (const u of usos) {
      // Las 15:00 en España son las 13:00 o las 14:00 UTC; ninguna sesión acaba entre las 14:30 y las 16:30.
      const nombreTurno = u.creado.slice(11, 13) < '14' ? 'Mañana' : 'Tarde';
      if (vistos.has(`${u.fecha}${nombreTurno}`)) continue;
      vistos.add(`${u.fecha}${nombreTurno}`);
      vistos.add(u.fecha);
      const marcha = u.horas * 60;
      const preparar = Math.round((marcha * az.entre(0.12, 0.34)) / 5) * 5;
      const ritmo = /Reglaje|examen/.test(u.trabajo) ? az.entre(0.3, 0.45) : az.entre(0.6, 0.86);
      const piezas = Math.max(1, Math.floor((marcha * 60 * ritmo) / ciclo));
      let buenas = piezas;
      for (let i = 0; i < piezas; i++) if (az.si(0.055)) buenas--;
      poner('produccion', {
        activo_id,
        fecha: u.fecha,
        turno: nombreTurno,
        minutos_planificados: marcha + preparar,
        minutos_parada: preparar,
        piezas,
        piezas_buenas: buenas,
        usuario_id: u.usuario_id,
        creado: u.creado,
      });
    }
    const averias = todas(
      `SELECT creada, fin, horas_parada, solicitante_id FROM ordenes WHERE activo_id = ? AND tipo = 'correctiva'
       AND estado IN ('terminada', 'cerrada') AND horas_parada >= 4 AND creada >= ?`,
      activo_id,
      cursoAnterior,
    );
    for (const o of averias) {
      let quedan = Math.floor(o.horas_parada * 60);
      for (let d = F(o.creada.slice(0, 10)); ymd(d) <= o.fin.slice(0, 10) && quedan >= 60; d = masDias(d, 1)) {
        if (!lectivo(d) || vistos.has(ymd(d))) continue;
        const minutos = Math.min(240, quedan);
        quedan -= minutos;
        vistos.add(ymd(d));
        poner('produccion', {
          activo_id,
          fecha: ymd(d),
          turno: 'Mañana',
          minutos_planificados: minutos,
          minutos_parada: minutos,
          piezas: 0,
          piezas_buenas: 0,
          usuario_id: o.solicitante_id,
          creado: sello(masHoras(d, 14)),
        });
      }
    }
  }

  // ─── Causa raíz y acciones ───
  const accion = ([titulo, descripcion, quien, fecha_limite, estado, eficacia, hecha], analisis_id, creado) => {
    const id = poner('acciones', {
      analisis_id,
      titulo,
      descripcion,
      responsable_id: per[quien],
      fecha_limite,
      estado,
      eficacia,
      creado,
      hecha: hecha && S(hecha),
    });
    if (!['pendiente', 'en_curso'].includes(estado)) return;
    if (per[quien] !== per.rosa)
      avisar(
        [per[quien]],
        'accion',
        `Te han encargado una acción de mejora: «${titulo}» antes del ${fecha_limite}`,
        '/mejora',
        creado,
        '',
        masUnDia(creado),
      );
    if (fecha_limite < hoy)
      avisar(
        [per[quien]],
        'accion',
        `La acción «${titulo}» venció el ${fecha_limite}`,
        '/mejora',
        S(`${ymd(masDias(F(fecha_limite), 1))} 01:00`),
        `accion:${id}:${fecha_limite}`,
      );
  };
  for (const n of ANALISIS) {
    const elemento_id = elemento(n.activo, n.sub, n.elemento);
    const creado = S(n.creado);
    const id = poner('analisis', {
      titulo: n.titulo,
      activo_id: n.todosLosTornos ? null : act.get(n.activo),
      elemento_id,
      metodo: n.metodo,
      problema: n.problema,
      porques: n.porques.join('\n'),
      ishikawa: JSON.stringify(n.ishikawa ?? {}),
      causa_raiz: n.causa_raiz,
      estado: n.estado,
      responsable_id: per[n.responsable],
      creado_por: per.rosa,
      creado,
      cerrado: n.cerrado ? S(n.cerrado) : null,
    });
    const averias = todas(
      `SELECT id FROM ordenes WHERE tipo = 'correctiva' AND estado = 'cerrada' AND elemento_id = ? AND creada < ?
         AND (? OR activo_id = ?) ORDER BY creada DESC LIMIT 8`,
      elemento_id,
      creado,
      n.todosLosTornos ? 1 : 0,
      act.get(n.activo),
    );
    for (const o of averias) poner('analisis_ordenes', { analisis_id: id, orden_id: o.id });
    for (const x of n.acciones) accion(x, id, creado);
  }
  for (const x of ACCIONES_SUELTAS) accion(x, null, S(x[7]));

  // ─── Sugerencias ───
  for (const [autor, maquina, categoria, texto, enviada, estado, respuesta, respondida, de] of SUGERENCIAS) {
    const orden_id =
      de === '·orden'
        ? bandeja
        : de
          ? (una(
              "SELECT id FROM ordenes WHERE tipo = 'mejora' AND titulo = ? AND activo_id = ? AND creada > ?",
              de,
              act.get(maquina),
              S(enviada),
            )?.id ?? null)
          : null;
    const id = poner('sugerencias', {
      organizacion_id: 1,
      usuario_id: autor ? per[autor] : null,
      activo_id: maquina ? act.get(maquina) : null,
      categoria,
      texto,
      anonima: autor ? 0 : 1,
      estado,
      respuesta,
      respondida_por: respondida ? per.rosa : null,
      respondida: respondida ? S(respondida) : null,
      orden_id,
      creado: S(enviada),
    });
    const NOMBRES = {
      seguridad: 'seguridad',
      mejora: 'mejora',
      calidad: 'calidad',
      medio_ambiente: 'medio ambiente',
      otra: 'otra',
    };
    if (estado === 'nueva')
      avisar(
        planificadores,
        'accion',
        `Sugerencia nueva (${NOMBRES[categoria]}): ${texto.slice(0, 80)}`,
        '/sugerencias',
        S(enviada),
      );
    else if (autor)
      avisar(
        [per[autor]],
        'accion',
        `Tu sugerencia ${id} está ahora «${estado.replace('_', ' ')}»`,
        '/sugerencias',
        S(respondida),
        '',
        masUnDia(S(respondida)),
      );
  }

  // ─── Ventanas de parada ───
  for (const [codigo, desde, hasta, motivo] of [
    [null, '2026-12-23', '2027-01-07', 'Vacaciones de Navidad'],
    ['FRE-04', '2027-01-11', '2027-01-12', 'Cambio de los rodamientos del husillo'],
    [null, '2027-03-22', '2027-03-29', 'Semana Santa'],
    [null, '2027-06-21', '2027-07-30', 'Fin de curso: revisiones anuales'],
  ])
    poner('ventanas_parada', {
      activo_id: codigo && act.get(codigo),
      desde,
      hasta,
      motivo,
      creado: S('2026-12-01 10:00'),
    });

  // ─── Documentos: la ficha de consignación de las máquinas con más energías que bloquear ───
  for (const codigo of ['TOR-06', 'FRE-04', 'NEU-01', 'INS-BT']) {
    const f = FICHAS[codigo] ?? EQUIPOS_NUEVOS.find((e) => e.codigo === codigo);
    const datos = pdf(`Ficha de consignación · ${codigo}`, [
      'Documento de ejemplo de los datos de prueba. No sustituye al procedimiento del fabricante.',
      '',
      ...f.consignacion.flatMap((l) => [l, '']),
      `Equipos de protección: ${f.epis}`,
    ]);
    poner('adjuntos', {
      entidad: 'activo',
      entidad_id: act.get(codigo),
      nombre: `Ficha de consignación ${codigo}.pdf`,
      tipo: 'application/pdf',
      tamano: datos.length,
      datos,
      subido_por: per.rosa,
      creado: S('2026-10-06 11:00'),
    });
  }

  // ─── Se escribe y se prueba en la base ───
  const ahora = `${hoy} 23:59:59`;
  // Las tablas que la aplicación lee por orden de id tienen que quedar por fecha.
  renumerar(libro, 'notificaciones', 'creada');
  const cabecera =
    '-- Apartados que faltaban en los datos sintéticos. Generado por scripts/datos-sinteticos/apartados.mjs.\n';
  const volcar = () => {
    for (const t of libro.filas.keys()) if (!ORDEN_TABLAS.includes(t)) throw new Error(`Falta ${t} en ORDEN_TABLAS`);
    const inserta = ORDEN_TABLAS.flatMap((t) => inserciones(t, libro.filas.get(t) ?? []));
    const cambia = [...libro.cambios.values()]
      .map(({ tabla, id, donde = `id = ${id}`, valores }) => {
        const antes = una(`SELECT * FROM ${tabla} WHERE ${donde}`);
        const claves = Object.keys(valores).filter((k) => antes[k] !== valores[k]);
        const set = (v) => claves.map((k) => `${k} = ${literal(v[k])}`).join(', ');
        return claves.length
          ? {
              ida: `UPDATE ${tabla} SET ${set(valores)} WHERE ${donde};`,
              vuelta: `UPDATE ${tabla} SET ${set(antes)} WHERE ${donde};`,
            }
          : null;
      })
      .filter(Boolean);
    return { inserta, cambia };
  };
  cambiarExistencias();
  const primera = volcar();
  db.exec(['BEGIN;', ...primera.inserta, ...primera.cambia.map((x) => x.ida), 'COMMIT;'].join('\n'));

  // El presupuesto necesita el gasto real, que ya cuenta la mano de obra y los trabajos externos.
  const anio = Number(hoy.slice(0, 4));
  const extra = [];
  const gasto = (a) =>
    todas(
      `SELECT o.activo_id, SUM(COALESCE((SELECT SUM(p.horas * COALESCE(u.coste_hora, 0)) FROM orden_partes p
           JOIN usuarios u ON u.id = p.usuario_id WHERE p.orden_id = o.id),
           COALESCE(o.horas_trabajo, 0) * COALESCE((SELECT u.coste_hora FROM usuarios u WHERE u.id = o.asignado_id), 0))
         + COALESCE(o.coste_materiales, 0) + COALESCE(o.coste_externo, 0)) AS total
       FROM ordenes o WHERE o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 4) = ? GROUP BY o.activo_id`,
      String(a),
    );
  // Cada año se presupuesta con lo gastado el anterior y un 4 % más, redondeado a 50 €.
  for (const a of [anio - 1, anio, anio + 1]) {
    const previo = gasto(a - 1);
    const total = Math.round((previo.reduce((s, x) => s + x.total, 0) * 1.04) / 50) * 50;
    const filas = [
      [null, total, `Gasto de ${a - 1} más un 4 %`],
      ...[...act].flatMap(([codigo, id]) => {
        const g = previo.find((x) => x.activo_id === id)?.total ?? 0;
        return codigo in FICHAS ? [[id, Math.max(200, Math.round((g * 1.04) / 50) * 50), '']] : [];
      }),
    ];
    for (const [activo_id, importe, notas] of filas) extra.push({ anio: a, activo_id, importe, notas });
  }
  for (const f of extra) poner('presupuestos', f);
  const presupuestos = inserciones('presupuestos', libro.filas.get('presupuestos'));
  db.exec(presupuestos.join('\n'));

  const borrar = [...ORDEN_TABLAS].reverse().flatMap((t) => {
    const filas = libro.filas.get(t) ?? [];
    if (!filas.length) return [];
    if ('id' in filas[0]) {
      const entre = `BETWEEN ${filas[0].id} AND ${filas.at(-1).id}`;
      // Al dar de alta a una persona, la base crea sola su relación con la organización.
      return [
        ...(t === 'usuarios' ? [`DELETE FROM relaciones WHERE usuario_id ${entre};`] : []),
        `DELETE FROM ${t} WHERE id ${entre};`,
      ];
    }
    const columnas = Object.keys(filas[0]).slice(0, CLAVES[t] ?? 2);
    return trozos(filas, 100).map(
      (g) =>
        `DELETE FROM ${t} WHERE (${columnas.join(', ')}) IN (VALUES ${g.map((f) => `(${columnas.map((c) => literal(f[c])).join(', ')})`).join(', ')});`,
    );
  });
  const sql = [
    `${cabecera}-- Solo vale para la base con la que se generó: usa sus identificadores. Lo deshace quitar-apartados.sql.`,
    ...primera.inserta,
    ...presupuestos,
    ...primera.cambia.map((x) => x.ida),
  ].join('\n');
  const quitar = [
    `${cabecera}-- Deshace apartados.sql. Úsalo antes de apuntar datos nuevos encima de estos.`,
    ...primera.cambia.map((x) => x.vuelta),
    ...borrar,
  ].join('\n');
  const resumen = {
    hoy,
    filas: Object.fromEntries(ORDEN_TABLAS.map((t) => [t, libro.filas.get(t)?.length ?? 0]).filter(([, n]) => n)),
    filas_cambiadas: primera.cambia.length,
    gasto_por_anio: Object.fromEntries(
      [anio - 2, anio - 1, anio].map((a) => [a, redondear(gasto(a).reduce((s, x) => s + x.total, 0))]),
    ),
    ultimo_apunte: una('SELECT MAX(creada) AS f FROM ordenes WHERE creada <= ?', ahora).f,
  };
  return { sql: sql + '\n', quitar: quitar + '\n', resumen };

  /** Las existencias no tienen id: el cambio va por separado, con su clave. */
  function cambiarExistencias() {
    libro.cambios.set('existencias', {
      tabla: 'existencias',
      donde: `repuesto_id = ${repuesto.get('TRA-006').id} AND almacen_id = ${existencias.almacen_id}`,
      valores: { cantidad: existencias.cantidad - 1 },
    });
  }
}

/** Columnas que forman la clave de las tablas sin id. */
const CLAVES = { centros_coste: 1, usuario_permisos: 3 };

const masUnDia = (s) =>
  new Date(Date.parse(`${s.replace(' ', 'T')}Z`) + DIA).toISOString().replace('T', ' ').slice(0, 19);

function siguiente(t) {
  let d = t;
  while (!laborable(d)) d = masDias(d, 1);
  return d;
}

/** Recta por mínimos cuadrados, igual que `tendencia` en features/preventivo/domain/condicion.ts. */
export function minimosCuadrados(lecturas) {
  const origen = lecturas[0].fecha;
  const xs = lecturas.map((l) => Math.round((F(l.fecha) - F(origen)) / DIA));
  const xm = xs.reduce((s, x) => s + x, 0) / xs.length;
  const ym = lecturas.reduce((s, l) => s + l.valor, 0) / xs.length;
  const b =
    xs.reduce((s, x, i) => s + (x - xm) * (lecturas[i].valor - ym), 0) / xs.reduce((s, x) => s + (x - xm) ** 2, 0);
  return { origen, a: ym - b * xm, b };
}

function renumerar(libro, tabla, columna) {
  const filas = libro.filas.get(tabla);
  const primero = filas[0].id;
  filas.sort((a, b) => (a[columna] < b[columna] ? -1 : a[columna] > b[columna] ? 1 : a.id - b.id));
  filas.forEach((f, i) => (f.id = primero + i));
}

const trozos = (filas, n) =>
  Array.from({ length: Math.ceil(filas.length / n) }, (_, i) => filas.slice(i * n, i * n + n));

function inserciones(tabla, filas) {
  // Las filas de una tabla pueden traer columnas distintas: van juntas las que traen las mismas y seguidas.
  const grupos = [];
  for (const f of filas) {
    const columnas = Object.keys(f).join(', ');
    if (grupos.at(-1)?.columnas !== columnas) grupos.push({ columnas, filas: [] });
    grupos.at(-1).filas.push(f);
  }
  return grupos.flatMap((g) =>
    trozos(g.filas, 60).map(
      (t) =>
        `INSERT INTO ${tabla} (${g.columnas}) VALUES\n${t.map((f) => `(${Object.values(f).map(literal).join(', ')})`).join(',\n')};`,
    ),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 2) a[argv[i].replace(/^--/, '')] = argv[i + 1];
  if (!a.base) throw new Error('Falta --base: la base SQLite con el taller y el almacén');
  const salida = a.salida ?? 'datos-sinteticos';
  mkdirSync(salida, { recursive: true });
  const final = `${salida}/gmao-sintetico-completo.sqlite`;
  rmSync(final, { force: true });
  const origen = new DatabaseSync(a.base, { readOnly: true });
  origen.exec(`VACUUM INTO '${final}'`);
  origen.close();
  const db = new DatabaseSync(final);
  const { sql, quitar, resumen } = generarApartados(db, {
    hoy: a.hoy,
    semilla: a.semilla ? Number(a.semilla) : undefined,
  });
  writeFileSync(`${salida}/apartados.sql`, sql);
  writeFileSync(`${salida}/quitar-apartados.sql`, quitar);
  writeFileSync(`${salida}/resumen-apartados.json`, JSON.stringify(resumen, null, 2) + '\n');
  console.log(JSON.stringify(resumen, null, 2));
}
