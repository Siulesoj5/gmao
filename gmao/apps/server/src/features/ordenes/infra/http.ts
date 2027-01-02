import { permisosDeReserva, permisosDeSalida, vuelveALoProtegido } from '../../almacen/infra/protegido.ts';
import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requireModulo, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { anotarCorreccion, diaEnTexto, enTexto, RECIEN } from '../../../shared/correcciones.ts';
import { fail } from '../../../shared/errors.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { comprobarParaMedir } from '../../instrumentos/infra/consultas.ts';
import {
  flag,
  isoDate,
  nowStamp,
  oneOf,
  optionalDate,
  optionalId,
  optionalInteger,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { queToca } from '../../gamas/domain/pasos.ts';
import { comprobarEspecialidad } from '../../maestros/infra/http.ts';
import { buscarComponente, sentenciasSustituir } from '../../componentes/infra/d1-repo.ts';
import { contarDesdeAhora } from '../../preventivo/infra/contador.ts';
import { COLUMNAS_VENCIMIENTO, cuentaDesde, type PlanVencimiento } from '../../preventivo/domain/vencimiento.ts';
import { sentenciaAceptar, sentenciasNoAceptar, sentenciasVolverAProponer } from '../../preventivo/infra/propuestas.ts';
import { sentenciasCubiertos } from '../../preventivo/infra/cubre.ts';
import { tarifaEnSql } from '../../costes/infra/tarifas-persona.ts';
import { esUrgente } from '../../costes/domain/disponible.ts';
import { disponiblePara, huellaAprobados, mismosAprobados, paraSinPresupuesto } from '../../costes/infra/disponible.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import { coberturaDeOrden } from '../../coberturas/infra/orden.ts';
import { exigirNoExcluido } from '../../proveedores/infra/alcance.ts';
import { comprobarHomologado } from '../../proveedores/infra/http.ts';
import {
  aprobacionesNecesarias,
  comprobarAprobador,
  comprobarEjecucion,
  type DatosExternos,
  EJECUCIONES,
  faltaAprobarGasto,
} from '../domain/externos.ts';
import { loteQueSale, porQueEseLote } from '../../almacen/infra/lotes.ts';
import { estadoRepuesto, sentenciasMovimiento } from '../../almacen/infra/stock.ts';
import { avisoStockBajo } from '../../almacen/infra/avisos.ts';
import { buscarActivo } from '../../activos/infra/d1-repo.ts';
import { comprobarHabilitado } from '../../habilitaciones/infra/comprobar.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { leerCierre, modalidadPara, TIPOS, type Tipo } from '../domain/cierre.ts';
import {
  ACCIONES,
  accionesPosibles,
  comprobarDeshacer,
  comprobarTransicion,
  ESTADOS,
  type Estado,
} from '../domain/estados.ts';
import {
  ESTADOS_OBSERVADOS,
  MOTIVOS_ESPERA,
  PERMISOS_TRABAJO,
  RESULTADOS_INSPECCION,
  resultadoTarea,
} from '../domain/trabajo.ts';
import { leerFilas } from '../domain/tabla.ts';
import { prioridad as rutasPrioridad, quien, sentenciasPrioridad, topeDe } from './prioridad.ts';
import { pausan, politicaDe } from '../../atencion/infra/http.ts';
import { conTope } from '../../atencion/domain/politica.ts';
import { aplicarPausas } from '../../atencion/infra/plazos.ts';
import { expediente, sellar } from './expediente.ts';
import { fechas, leerMotivo, sentenciasCambioFecha } from './fechas.ts';
import { comprobarControlesDeOrden } from '../../calidad/infra/controles.ts';
import { borradores, sentenciaQuitarBorrador } from './borradores.ts';
import { sentenciasCasillas } from './casillas.ts';
import { firma } from './firma.ts';
import { exigirPasosHechos, pasosDe, sentenciaQuitarFirmas, sentenciasNoTocan } from './pasos.ts';
import { exigirDecidido, queda as loQueQueda } from './queda.ts';
import { etiquetas } from './etiquetas.ts';
import { importarAvisos } from './importar.ts';
import { leerAviso, queSeNota } from './que-se-nota.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { exigirAceptado } from '../../servicios/infra/visitas.ts';
import { respuesta, sentenciasRechazar, SIGUE_MAL } from './respuesta.ts';
import { equivalentesDeOrden } from './equivalentes.ts';
import { antecedentes } from './antecedentes.ts';
import { seguimiento, sentenciaFijarDocumentos } from './seguimiento.ts';
import { sentenciasExternalizar } from './externalizar.ts';
import { comprobarGama, crearOrden, sentenciaVolverAServicio } from './crear.ts';
import { exigirRevisada, finDeUrgencia } from './urgencias.ts';
import { sentenciasVinculos, vinculos } from './vinculos.ts';
import { puedeVer, trabajaEn } from './acceso.ts';
import { exigirValidacion, validacionDe } from './validacion.ts';
import { condiciones, condicionesDe, sentenciasCondiciones } from './condiciones.ts';
import { conversacion, quienesAvisaron } from './conversacion.ts';
import {
  apunteHistorial,
  buscarOrden,
  comprobarAsignable,
  comprobarCodigos,
  detalleOrden,
  historial,
  listarOrdenes,
  materiales,
  pideSeguridad,
  ultimoCambio,
} from './d1-repo.ts';

/** Órdenes de trabajo: avisos, planificación, ejecución y cierre. Se monta en /api/ordenes. */
export const ordenes = new Hono<AppEnv>();
ordenes.route('/', conversacion);
ordenes.route('/', respuesta);
ordenes.route('/', vinculos);
ordenes.route('/', loQueQueda);
ordenes.route('/', firma);
ordenes.route('/', condiciones);
ordenes.route('/', fechas);
ordenes.route('/', expediente);
ordenes.route('/', queSeNota);
ordenes.route('/', seguimiento);
ordenes.route('/', antecedentes);
ordenes.route('/', equivalentesDeOrden);
ordenes.route('/', rutasPrioridad);
ordenes.route('/borradores', borradores);
ordenes.route('/importar', importarAvisos);
ordenes.route('/', etiquetas);

const enlace = (id: number) => `/ordenes/${id}`;

ordenes.get('/', async (c) => {
  const u = c.get('user');
  // Denegar por defecto: sin ningún permiso de órdenes (por ejemplo, la administración de la plataforma) no se lista.
  if (!(['ordenes.ver_todas', 'ordenes.avisar', 'ordenes.ejecutar'] as const).some((p) => tiene(u, p)))
    fail(403, 'No tienes permiso para esto');
  const estado = c.req.query('estado');
  if (estado && estado !== 'abiertas' && !(ESTADOS as readonly string[]).includes(estado))
    fail(400, 'Estado no válido');
  const tipo = c.req.query('tipo');
  if (tipo && !(TIPOS as readonly string[]).includes(tipo)) fail(400, 'Tipo no válido');
  const soloMias = c.req.query('mias') === '1' || !tiene(u, 'ordenes.ver_todas');
  return reply<'getOrdenes'>(
    c,
    await listarOrdenes(
      c.env.DB,
      {
        estado,
        tipo,
        activoId: Number(c.req.query('activo_id')) || undefined,
        asignadoId: Number(c.req.query('asignado_id')) || undefined,
        etiqueta: c.req.query('etiqueta')?.slice(0, 40) || undefined,
        q: c.req.query('q')?.trim().slice(0, 100) || undefined,
        desde: optionalDate(c.req.query('desde'), 'desde') ?? undefined,
        hasta: optionalDate(c.req.query('hasta'), 'hasta') ?? undefined,
        de: soloMias ? u.id : undefined,
      },
      u,
    ),
  );
});

/**
 * Las averías abiertas de una máquina, para que quien va a avisar vea si ya lo ha hecho otra persona (y no se
 * dupliquen los avisos). Solo título, estado y fecha: no hay datos personales.
 */
ordenes.get('/en-maquina/:activo', async (c) => {
  requirePermiso(c, 'ordenes.avisar');
  const activo = await buscarActivo(c.env.DB, param(c, 'activo'), c.get('user'));
  const { results } = await c.env.DB.prepare(
    `SELECT id, titulo, estado, prioridad, creada, maquina_parada,
       (SELECT group_concat(DISTINCT sintoma) FROM orden_sintomas WHERE orden_id = ordenes.id) AS sintomas
     FROM ordenes
     WHERE (activo_id = ?1 OR id IN (SELECT orden_id FROM orden_maquinas WHERE activo_id = ?1))
       AND tipo = 'correctiva' AND estado NOT IN ('terminada', 'cerrada', 'cancelada')
     ORDER BY creada DESC`,
  )
    .bind(activo.id)
    .all<{
      id: number;
      titulo: string;
      estado: Estado;
      prioridad: number;
      creada: string;
      maquina_parada: 0 | 1;
      sintomas: string | null;
    }>();
  return reply<'getOrdenesEnMaquinaByActivo'>(
    c,
    results.map((o) => ({ ...o, sintomas: o.sintomas ? o.sintomas.split(',') : [] })),
  );
});

const CANALES = ['telefono', 'de_palabra', 'correo'] as const;

/**
 * Quien solo puede avisar crea un aviso de avería («aviso»). Quien planifica crea la orden ya aprobada, de cualquier
 * tipo, y puede asignarla, programarla y darle una gama en el mismo paso. Si la máquina está parada, la avería es
 * urgente, la máquina pasa a «parada» y se avisa a quien planifica.
 */
ordenes.post('/', async (c) => {
  requirePermiso(c, 'ordenes.avisar');
  const u = c.get('user');
  const db = c.env.DB;
  const b = await readOpBody<'postOrdenes'>(c);
  const activo = await buscarActivo(db, Number(b.activo_id) || fail(400, 'Elige la máquina'), c.get('user'));
  if (activo.estado === 'baja') fail(409, 'Esa máquina está de baja: vuelve a ponerla en uso antes de abrirle órdenes');
  const planifica = tiene(u, 'ordenes.planificar');
  const tipo: Tipo = planifica ? oneOf(b.tipo ?? 'correctiva', TIPOS, 'Tipo') : 'correctiva';
  const asignado = planifica ? optionalId(b.asignado_id, 'Persona asignada') : null;
  if (asignado) await comprobarAsignable(db, asignado, { org: orgDe(u), activoId: activo.id });
  const parada = tipo === 'correctiva' && Boolean(b.maquina_parada);
  const estado: Estado = !planifica ? 'aviso' : asignado ? 'asignada' : 'pendiente';
  const riesgo = tipo === 'correctiva' && Boolean(b.riesgo);
  const puesta =
    riesgo || (parada && !planifica) ? 1 : (optionalInteger(b.prioridad, 'Prioridad', 1, 4) ?? (parada ? 1 : 3));
  const tope =
    tipo === 'correctiva' ? await topeDe(db, activo.id, (await politicaDe(db, orgDe(u)))?.tope_a ?? null) : null;
  const prioridad = conTope(puesta, tope);
  const gamaId = planifica ? optionalId(b.gama_id, 'Gama') : null;
  const gama = await comprobarGama(db, gamaId);
  const observado = tipo === 'correctiva' ? oneOf(b.estado_observado ?? '', ESTADOS_OBSERVADOS, 'Cómo está') : '';
  const detectada = tipo === 'correctiva' ? optionalDate(b.detectada, 'Desde cuándo') : null;
  // La fecha es la de quien avisa, que puede ir un día por delante de la del servidor (UTC).
  if (detectada && Date.parse(detectada) > Date.now() + 86_400_000)
    fail(400, 'Desde cuándo: no puede ser más adelante');
  // Una avería que se cuenta por teléfono o de palabra la apunta quien planifica en nombre de quien avisó.
  const canal = planifica && tipo === 'correctiva' && b.canal ? oneOf(b.canal, CANALES, 'Cómo avisó') : null;
  const avisador = canal ? optionalId(b.avisado_por, 'Quién avisó') : null;
  await comprobarPersona(db, avisador, orgDe(u));
  const quien = canal && avisador === null ? text(b.quien, 'quién avisó', 120) : '';
  const borrador = optionalId(b.borrador_id, 'Borrador');
  const id = await crearOrden(db, {
    activo_id: activo.id,
    tipo,
    prioridad,
    estado,
    titulo: text(b.titulo, 'el título', 160),
    descripcion: optionalText(b.descripcion, 4000),
    especialidad: await comprobarEspecialidad(db, b.especialidad),
    // Si quien avisó no tiene cuenta, la orden queda a nombre de quien la apunta, que es a quien se le contesta.
    solicitante_id: avisador ?? u.id,
    ...(tipo === 'correctiva' ? { aviso: await leerAviso(c, activo.id, b) } : {}),
    ...(canal ? { apunta: { usuario: u.id, canal, quien } } : {}),
    asignado_id: asignado,
    horas_uso_fallo: tipo === 'correctiva' ? activo.horas_uso : null,
    modalidad: modalidadPara(tipo, planifica ? b.modalidad : undefined, prioridad),
    gama_id: gamaId,
    maquina_parada: parada,
    riesgo,
    estado_observado: observado,
    detectada,
    fecha_programada: planifica ? optionalDate(b.fecha_programada, 'Fecha programada') : null,
    horas_estimadas: planifica
      ? (optionalNumber(b.horas_estimadas, 'Horas estimadas', 0, 1000) ?? gama?.horas ?? null)
      : null,
    permiso: planifica && b.permiso ? oneOf(b.permiso, PERMISOS_TRABAJO, 'Permiso de trabajo') : '',
  });
  const avisos = [
    ...(borrador ? [sentenciaQuitarBorrador(db, u.id, borrador)] : []),
    ...(prioridad === 1 && tipo === 'correctiva'
      ? sentenciasNotificar(db, {
          para: 'ordenes.planificar',
          organizacion: orgDe(u),
          tipo: 'averia_urgente',
          texto: `${riesgo ? 'Peligro. ' : ''}${activo.codigo}${parada ? ' parada' : ''}: ${text(b.titulo, 'el título', 160)}`,
          enlace: enlace(id),
          salvo: u.id,
          clave: `averia:${id}`,
        })
      : []),
    // Quien la mantiene se entera de todas; quien responde de su uso, de las que la paran. Cada uno, una sola vez.
    ...(tipo === 'correctiva'
      ? sentenciasNotificar(db, {
          para: [...new Set([activo.responsable_id, parada ? activo.operativo_id : null])].filter(
            (x): x is number => x !== null && x !== asignado,
          ),
          organizacion: orgDe(u),
          tipo: prioridad === 1 ? 'averia_urgente' : 'accion',
          texto: `Avería en ${activo.codigo}${parada ? ', que está parada' : ''}: ${text(b.titulo, 'el título', 160)}`,
          enlace: enlace(id),
          salvo: u.id,
          clave: `averia:${id}`,
        })
      : []),
    ...(asignado
      ? sentenciasNotificar(db, {
          para: [asignado],
          organizacion: orgDe(u),
          tipo: 'asignada',
          texto: `Te han asignado la orden ${id} (${activo.codigo})`,
          enlace: enlace(id),
          salvo: u.id,
        })
      : []),
  ];
  if (avisos.length) await db.batch(avisos);
  return reply<'postOrdenes'>(c, { id }, 201);
});

ordenes.get('/:id', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), c.get('user'));
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  const acciones = accionesPosibles({ estado: o.estado as Estado, asignado_id: o.asignado_id }, u);
  return reply<'getOrdenesById'>(c, {
    ...o,
    historial: await historial(db, o.id),
    materiales: await materiales(db, o.id),
    ...(await detalleOrden(db, o)),
    pide_seguridad: await pideSeguridad(db, o.activo_id),
    cobertura: await coberturaDeOrden(db, o),
    acciones,
    validacion: acciones.includes('cerrar') ? await validacionDe(db, u, o) : 'libre',
    ...(await condicionesDe(db, u, o)),
  });
});

/** Si el parte se devuelve y se vuelve a cerrar, la pieza no se cambia dos veces. */
const yaSustituyo = async (db: D1Database, ordenId: number): Promise<boolean> =>
  Boolean(await db.prepare('SELECT 1 FROM componentes WHERE orden_desmontaje_id = ?').bind(ordenId).first());

/**
 * Cambia el estado de la orden. «asignar» necesita `asignado_id` (y «aprobar» lo admite, para aprobar y asignar de
 * una vez); «iniciar» pide confirmar la seguridad si la máquina tiene riesgos o consignación, y que el permiso de
 * trabajo, si lo hay, esté autorizado; «terminar» lleva los datos del cierre y el checklist completo.
 */
ordenes.post('/:id/acciones', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), c.get('user'));
  const b = await readOpBody<'postOrdenesByIdAcciones'>(c);
  const accion = oneOf(b.accion, ACCIONES, 'Acción');
  const de = o.estado as Estado;
  let a = comprobarTransicion({ estado: de, asignado_id: o.asignado_id }, accion, u);
  const ahora = nowStamp();
  const stmts: D1PreparedStatement[] = [exigir(db, '(SELECT estado FROM ordenes WHERE id = ?) = ?', o.id, de)];

  const asignarA = async (quien: number) => {
    await comprobarAsignable(db, quien, { org: orgDe(u), activoId: o.activo_id });
    stmts.push(db.prepare('UPDATE ordenes SET asignado_id = ? WHERE id = ?').bind(quien, o.id));
    stmts.push(
      ...sentenciasNotificar(db, {
        para: [quien],
        organizacion: orgDe(u),
        tipo: 'asignada',
        texto: `Te han asignado la orden ${o.id} (${o.activo_codigo}): ${o.titulo}`,
        enlace: enlace(o.id),
        salvo: u.id,
      }),
    );
  };

  if (accion === 'asignar') {
    await asignarA(optionalId(b.asignado_id, 'Persona asignada') ?? fail(400, 'Elige a quién asignarla'));
  }
  if (accion === 'aprobar' && b.asignado_id) {
    await asignarA(optionalId(b.asignado_id, 'Persona asignada')!);
    a = 'asignada';
  }
  // Una orden preventiva sin aprobar es una propuesta de su plan o de su punto de medida.
  const propuesta = o.tipo === 'preventiva' && de === 'aviso';
  if (accion === 'aprobar' && propuesta) stmts.push(sentenciaAceptar(db, u.id, [o.id]));
  if (accion === 'rechazar' && propuesta) stmts.push(...sentenciasNoAceptar(db, o, b, u.id));
  if (accion === 'rechazar' && !propuesta) {
    const motivo = optionalText(b.comentario, 1000) || fail(400, 'Explica en el comentario por qué se rechaza');
    stmts.push(...(await sentenciasRechazar(c, o, b)));
    if (o.solicitante_id !== null)
      stmts.push(
        ...sentenciasNotificar(db, {
          para: [o.solicitante_id],
          tipo: 'conversacion',
          texto: `Tu aviso ${o.id} (${o.activo_codigo}) no sigue adelante: ${motivo}`.slice(0, 300),
          enlace: enlace(o.id),
          salvo: u.id,
        }),
      );
  }
  if (accion === 'cancelar' && !optionalText(b.comentario, 1000))
    fail(400, 'Explica en el comentario por qué se cancela');
  if (accion === 'pausar') {
    const motivo = oneOf(b.motivo_espera, MOTIVOS_ESPERA, 'Por qué se para');
    const detalle = optionalText(b.comentario, 1000);
    if (motivo === 'otro' && !detalle) fail(400, 'Explica en el comentario por qué se para');
    // Con un peligro declarado el plazo corre siempre.
    const para = !o.riesgo && pausan((await politicaDe(db, orgDe(u)))?.pausan).includes(motivo);
    stmts.push(
      db
        .prepare(
          'INSERT INTO orden_esperas (orden_id, motivo, detalle, desde, usuario_id, pausa) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(o.id, motivo, detalle, ahora, u.id, para ? 1 : 0),
    );
  }
  if (de === 'en_espera')
    stmts.push(db.prepare('UPDATE orden_esperas SET hasta = ? WHERE orden_id = ? AND hasta IS NULL').bind(ahora, o.id));
  if (accion === 'cerrar') await exigirValidacion(db, u, o, optionalText(b.comentario, 1000));
  const queda =
    accion === 'cerrar' ? await sentenciasCondiciones(db, u, o, b.condiciones) : { sentencias: [], texto: '' };
  stmts.push(...queda.sentencias);
  if (accion === 'cerrar') await exigirAceptado(db, o.id);
  if (accion === 'cerrar') await exigirRevisada(db, o.id);
  if (accion === 'cerrar') await exigirDecidido(db, o.id);
  if (accion === 'cerrar' && !optionalText(b.comentario, 1000)) {
    const mal = await db
      .prepare(`SELECT ${SIGUE_MAL('?')} AS mal`)
      .bind(o.id)
      .first<{ mal: 0 | 1 }>();
    if (mal?.mal) fail(409, 'Quien avisó dice que sigue mal: devuélvela o explica en el comentario por qué se cierra');
  }
  if (accion === 'terminar' && o.tipo === 'correctiva') {
    stmts.push(db.prepare('UPDATE orden_comprobaciones SET vale = 0 WHERE orden_id = ?').bind(o.id));
    for (const x of await quienesAvisaron(db, o))
      stmts.push(
        ...sentenciasNotificar(db, {
          ...{ para: [x.usuario], tipo: 'conversacion', salvo: u.id, enlace: enlace(x.orden) },
          texto: `Han reparado lo que avisaste en ${o.activo_codigo}: ${o.titulo}. ¿Funciona?`,
        }),
      );
  }
  if (accion === 'cerrar' && o.tipo === 'correctiva') {
    for (const x of await quienesAvisaron(db, o))
      stmts.push(
        ...sentenciasNotificar(db, {
          para: [x.usuario],
          tipo: 'conversacion',
          texto: `Arreglado lo que avisaste en ${o.activo_codigo}: ${o.titulo}`,
          enlace: enlace(x.orden),
          salvo: u.id,
        }),
      );
  }
  if (accion === 'iniciar') {
    if (o.permiso && !o.permiso_autorizado) fail(409, 'Falta que el responsable autorice el permiso de trabajo');
    const inseguro = await db
      .prepare("SELECT detalle FROM orden_frenos WHERE orden_id = ? AND resuelto IS NULL AND que = 'seguridad' LIMIT 1")
      .bind(o.id)
      .first<string>('detalle');
    if (inseguro) fail(409, `No es seguro hacerla todavía: ${inseguro}`);
    if (o.ejecucion !== 'interna') {
      const umbral = Number((await ajustesDe(db, orgDe(u))).umbral_aprobacion_gasto) || 0;
      if (faltaAprobarGasto(o as DatosExternos, umbral))
        fail(
          409,
          o.gasto_rechazado
            ? 'El gasto del proveedor está rechazado: cambia el presupuesto o el proveedor'
            : 'Falta que aprueben el gasto del proveedor',
        );
      // Uno pequeño no necesita aprobación, salvo que ya no quede presupuesto.
      if (o.presupuesto_externo && !o.gasto_aprobado && (await paraSinPresupuesto(db, orgDe(u)))) {
        const { falta } = await disponiblePara(db, u, o);
        if (falta) fail(409, 'No queda presupuesto para este encargo: falta que aprueben el gasto');
      }
      if (o.proveedor_id) await comprobarHomologado(db, o.proveedor_id, ahora.slice(0, 10));
    }
    // Desde que se le asignó puede haberle caducado algo, o habérselo retirado.
    if (o.asignado_id !== null) await comprobarHabilitado(db, o.activo_id, o.asignado_id, ahora.slice(0, 10));
    if (await pideSeguridad(db, o.activo_id)) {
      if (b.seguridad !== true) fail(409, 'Confirma la consignación y los EPI antes de empezar');
      stmts.push(
        db
          .prepare('UPDATE ordenes SET seguridad_confirmada_por = ?, seguridad_confirmada = ? WHERE id = ?')
          .bind(u.id, ahora, o.id),
      );
    }
    stmts.push(
      db.prepare('UPDATE ordenes SET inicio = COALESCE(inicio, ?) WHERE id = ?').bind(ahora, o.id),
      sentenciaFijarDocumentos(db, o.id, o.activo_id, orgDe(u)),
    );
  }
  if (accion === 'terminar') {
    const pasos = await pasosDe(db, o.id);
    exigirPasosHechos(pasos);
    stmts.push(...sentenciasNoTocan(db, pasos, u.id));
    if (u.modulos.mejora) await comprobarControlesDeOrden(db, o.id);
    const partes = await db
      .prepare('SELECT COUNT(*) AS n, SUM(horas) AS horas FROM orden_partes WHERE orden_id = ?')
      .bind(o.id)
      .first<{ n: number; horas: number | null }>();
    const cierre = leerCierre(o.tipo as Tipo, b, partes?.n ? Math.round((partes.horas ?? 0) * 100) / 100 : null);
    await comprobarCodigos(db, o.activo_id, cierre);
    if (cierre.componente_id !== null && !(await yaSustituyo(db, o.id))) {
      const pieza = await buscarComponente(db, cierre.componente_id, u);
      if (pieza.activo_id !== o.activo_id) fail(400, 'Esa pieza no es de esta máquina');
      if (pieza.desmontado) fail(409, 'Esa pieza ya se quitó de la máquina');
      stmts.push(
        ...sentenciasSustituir(db, {
          id: pieza.id,
          ordenId: o.id,
          usuarioId: u.id,
          fecha: ahora.slice(0, 10),
          motivo: o.tipo === 'correctiva' ? 'fallo' : 'preventivo',
          nueva: cierre.componente_nuevo,
        }),
      );
    }
    const resultado = o.tipo_inspeccion
      ? oneOf(b.resultado_inspeccion, RESULTADOS_INSPECCION, 'Resultado de la inspección')
      : '';
    stmts.push(
      db
        .prepare(
          `UPDATE ordenes SET coste_hora = (SELECT u.coste_hora FROM usuarios u WHERE u.id = ordenes.asignado_id),
             fin = ?, trabajo_realizado = ?, horas_trabajo = ?, horas_parada = ?,
             coste_materiales = round(? + COALESCE((SELECT SUM(-m.cantidad * m.precio) FROM movimientos m
               WHERE m.orden_id = ordenes.id), 0), 2),
             elemento_id = ?, modo = ?, mecanismo = ?, causa = ?, deteccion = ?, tipo_reparacion = ?,
             proveedor_id = COALESCE(?, proveedor_id), coste_externo = ?, factura_pendiente = ?, resultado_inspeccion = ?,
             ejecucion = CASE WHEN ejecucion = 'interna' AND ? IS NOT NULL
               THEN CASE WHEN COALESCE(?, 0) > 0 THEN 'mixta' ELSE 'externa' END ELSE ejecucion END
           WHERE id = ?`,
        )
        .bind(
          // Una urgencia apuntada después acabó cuando acabó; si se devuelve y se vuelve a terminar, ahora.
          (o.fin === null ? await finDeUrgencia(db, o.id) : null) ?? ahora,
          cierre.trabajo_realizado,
          cierre.horas_trabajo,
          cierre.horas_parada,
          // Lo que se escribe a mano son los otros materiales (no sacados del almacén); se suman los repuestos.
          cierre.coste_materiales ?? 0,
          cierre.elemento_id,
          cierre.modo,
          cierre.mecanismo,
          cierre.causa,
          cierre.deteccion,
          cierre.tipo_reparacion,
          cierre.proveedor_id,
          cierre.coste_externo,
          cierre.proveedor_id !== null && flag(b.factura_pendiente, false) ? 1 : 0,
          resultado,
          cierre.proveedor_id,
          cierre.horas_trabajo,
          o.id,
        ),
      ...sentenciasNotificar(db, {
        para: 'ordenes.planificar',
        organizacion: orgDe(u),
        tipo: 'parte_por_validar',
        texto: `Parte de la orden ${o.id} (${o.activo_codigo}) por validar`,
        enlace: enlace(o.id),
        salvo: u.id,
      }),
    );
  }
  stmts.push(
    ...(await sentenciasVinculos(db, o, accion, optionalText(b.comentario, 1000), { id: u.id, org: orgDe(u) })),
  );
  if (a === 'terminada' || a === 'cancelada') stmts.push(sentenciaVolverAServicio(db, o.id, o.activo_id));
  // Al cerrar una preventiva, el plan cuenta desde que se hizo (o desde que tocaba, si es de fecha fija) y con las horas de
  // uso de la máquina.
  if (accion === 'cerrar' && o.plan_id) {
    const plan = await db
      .prepare(`SELECT ${COLUMNAS_VENCIMIENTO} FROM planes p WHERE p.id = ?`)
      .bind(o.plan_id)
      .first<PlanVencimiento>();
    const hecha = (o.fin ?? ahora).slice(0, 10);
    if (plan) stmts.push(...(await sentenciasCubiertos(db, u, { ...o, plan_id: o.plan_id }, plan, hecha)));
    stmts.push(
      db
        .prepare(
          `UPDATE planes SET ultima_fecha = ?, aplazado_a = NULL,
             ultimas_horas = (SELECT horas_uso FROM activos WHERE id = ?) WHERE id = ?`,
        )
        .bind(plan ? cuentaDesde(plan, hecha) : hecha, o.activo_id, o.plan_id),
      contarDesdeAhora(db, [o.plan_id]),
    );
  }
  stmts.push(db.prepare('UPDATE ordenes SET estado = ?1, espera_respuesta = NULL WHERE id = ?2').bind(a, o.id));
  const apunte = [optionalText(b.comentario, 1000), queda.texto].filter(Boolean).join('. ');
  stmts.push(apunteHistorial(db, o.id, u.id, de, a, apunte));
  await db.batch(stmts);
  if (de === 'en_espera') await aplicarPausas(db, o.id);
  if (accion === 'cerrar') await sellar(db, o.id, u.id);
  return reply<'postOrdenesByIdAcciones'>(c, { ok: true, estado: a });
});

/**
 * Deshace el último cambio de estado (el botón «Deshacer» del aviso que sale al hacerlo): la orden y su máquina quedan
 * como estaban y se retira la notificación de asignación que no se haya leído. No borra nada del historial: lo apunta.
 */
ordenes.post('/:id/deshacer', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), u);
  const estado = o.estado as Estado;
  const ultimo = await ultimoCambio(db, o.id);
  const vuelve = comprobarDeshacer(estado, ultimo, u.id);
  const stmts: D1PreparedStatement[] = [exigir(db, '(SELECT estado FROM ordenes WHERE id = ?) = ?', o.id, estado)];
  if (estado === 'asignada') {
    stmts.push(
      db.prepare('UPDATE ordenes SET asignado_id = NULL WHERE id = ?').bind(o.id),
      db
        .prepare(
          `DELETE FROM notificaciones WHERE usuario_id = ? AND tipo = 'asignada' AND enlace = ? AND leida IS NULL
             AND creada >= ?`,
        )
        .bind(o.asignado_id, enlace(o.id), ultimo!.creado),
    );
  }
  if (vuelve === 'aviso' && o.tipo === 'preventiva') stmts.push(...sentenciasVolverAProponer(db, o));
  if (vuelve === 'asignada' && estado === 'en_curso') {
    stmts.push(
      db.prepare('DELETE FROM orden_documentos WHERE orden_id = ?').bind(o.id),
      db
        .prepare(
          'UPDATE ordenes SET inicio = NULL, seguridad_confirmada = NULL, seguridad_confirmada_por = NULL WHERE id = ?',
        )
        .bind(o.id),
    );
  }
  // Una espera puesta por error no cuenta, y una que se cerró por error sigue abierta.
  const ultima = 'id = (SELECT MAX(id) FROM orden_esperas WHERE orden_id = ?)';
  if (estado === 'en_espera') stmts.push(db.prepare(`DELETE FROM orden_esperas WHERE ${ultima}`).bind(o.id));
  if (vuelve === 'en_espera')
    stmts.push(db.prepare(`UPDATE orden_esperas SET hasta = NULL WHERE ${ultima}`).bind(o.id));
  // Al cancelarla, la máquina había vuelto a «servicio».
  if (estado === 'cancelada' && o.maquina_parada) {
    stmts.push(
      db.prepare("UPDATE activos SET estado = 'parada' WHERE id = ? AND estado = 'servicio'").bind(o.activo_id),
    );
  }
  stmts.push(
    db.prepare('DELETE FROM orden_rechazos WHERE orden_id = ?').bind(o.id),
    db.prepare('UPDATE ordenes SET estado = ?, duplicada_de = NULL WHERE id = ?').bind(vuelve, o.id),
    apunteHistorial(db, o.id, u.id, estado, vuelve, 'Cambio deshecho'),
  );
  await db.batch(stmts);
  await aplicarPausas(db, o.id);
  return reply<'postOrdenesByIdDeshacer'>(c, { ok: true, estado: vuelve });
});

/**
 * Planificación de una orden abierta: cuándo se hace, cuánto trabajo lleva, quién, su prioridad y si pide permiso de
 * trabajo. Asignar una orden pendiente la pasa a «asignada». Es lo que mueve el plan semanal.
 */
ordenes.put('/:id/planificacion', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), c.get('user'));
  if (!['pendiente', 'asignada', 'en_curso', 'en_espera'].includes(o.estado))
    fail(409, 'Solo se planifican órdenes aprobadas y sin terminar');
  const b = await readOpBody<'putOrdenesByIdPlanificacion'>(c);
  const stmts: D1PreparedStatement[] = [];
  const set: string[] = [];
  const args: (string | number | null)[] = [];
  const poner = (col: string, v: string | number | null) => {
    set.push(`${col} = ?`);
    args.push(v);
  };
  // Quien arrastra una orden dice dónde la veía, por si otra persona la ha movido antes.
  if (b.vista && (b.vista.fecha_programada !== o.fecha_programada || b.vista.asignado_id !== o.asignado_id))
    fail(409, 'Otra persona ha movido esta orden mientras tanto. Vuelve a cargar la página');
  const fecha =
    b.fecha_programada === undefined
      ? o.fecha_programada
      : b.fecha_programada === null
        ? null
        : (isoDate(b.fecha_programada) ?? fail(400, 'Fecha no válida'));
  const persona = b.asignado_id === undefined ? o.asignado_id : optionalId(b.asignado_id, 'Persona asignada');
  if (fecha !== o.fecha_programada) poner('fecha_programada', fecha);
  if (b.horas_estimadas !== undefined)
    poner('horas_estimadas', optionalNumber(b.horas_estimadas, 'Horas estimadas', 0, 1000));
  if (b.prioridad !== undefined) {
    const nueva = optionalInteger(b.prioridad, 'Prioridad', 1, 4) ?? 3;
    if (nueva !== o.prioridad)
      stmts.push(...(await sentenciasPrioridad(db, o, quien(u), { prioridad: nueva, motivo: '' })));
  }
  if (b.permiso !== undefined) {
    const permiso = b.permiso ? oneOf(b.permiso, PERMISOS_TRABAJO, 'Permiso de trabajo') : '';
    if (permiso !== o.permiso) {
      poner('permiso', permiso);
      poner('permiso_autorizado', null);
      poner('permiso_autorizado_por', null);
    }
  }
  if (persona !== o.asignado_id) {
    const quien = persona;
    if (quien === null) {
      if (o.estado !== 'asignada') fail(409, 'Solo se quita la persona de una orden asignada sin empezar');
      poner('asignado_id', null);
      poner('estado', 'pendiente');
      stmts.push(apunteHistorial(db, o.id, u.id, 'asignada', 'pendiente', 'Sin asignar desde el plan'));
    } else {
      await comprobarAsignable(db, quien, { org: orgDe(u), activoId: o.activo_id });
      poner('asignado_id', quien);
      if (o.estado === 'pendiente') {
        poner('estado', 'asignada');
        stmts.push(apunteHistorial(db, o.id, u.id, 'pendiente', 'asignada', 'Asignada desde el plan'));
      }
      stmts.push(
        ...sentenciasNotificar(db, {
          para: [quien],
          organizacion: orgDe(u),
          tipo: 'asignada',
          texto: `Te han asignado la orden ${o.id} (${o.activo_codigo}): ${o.titulo}`,
          enlace: enlace(o.id),
          salvo: u.id,
        }),
      );
    }
  }
  if (set.length) stmts.unshift(db.prepare(`UPDATE ordenes SET ${set.join(', ')} WHERE id = ?`).bind(...args, o.id));
  stmts.unshift(...(await sentenciasCambioFecha(c, o, { fecha, persona, ...leerMotivo(b) })));
  if (stmts.length) await db.batch(stmts);
  await aplicarPausas(db, o.id);
  return reply<'putOrdenesByIdPlanificacion'>(c, { ok: true });
});

/** Quien planifica autoriza el permiso de trabajo (trabajo en caliente, en altura, espacio confinado, eléctrico). */
ordenes.post('/:id/permiso', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const o = await buscarOrden(c.env.DB, param(c), c.get('user'));
  if (!o.permiso) fail(409, 'Esta orden no pide permiso de trabajo');
  if (!['pendiente', 'asignada', 'en_espera'].includes(o.estado)) fail(409, 'El permiso se autoriza antes de empezar');
  await c.env.DB.prepare('UPDATE ordenes SET permiso_autorizado_por = ?, permiso_autorizado = ? WHERE id = ?')
    .bind(c.get('user').id, nowStamp(), o.id)
    .run();
  return reply<'postOrdenesByIdPermiso'>(c, { ok: true });
});

/** Quién ayuda en la orden además de la persona asignada. */
ordenes.put('/:id/ayudantes', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), c.get('user'));
  const b = await readOpBody<'putOrdenesByIdAyudantes'>(c);
  const ids = [...new Set((Array.isArray(b.usuarios) ? b.usuarios : []).map(Number))].filter(
    (id) => Number.isInteger(id) && id > 0 && id !== o.asignado_id,
  );
  for (const id of ids) await comprobarAsignable(db, id, { org: orgDe(c.get('user')), activoId: o.activo_id });
  await db.batch([
    db.prepare('DELETE FROM orden_ayudantes WHERE orden_id = ?').bind(o.id),
    ...ids.map((id) => db.prepare('INSERT INTO orden_ayudantes (orden_id, usuario_id) VALUES (?, ?)').bind(o.id, id)),
  ]);
  return reply<'putOrdenesByIdAyudantes'>(c, { ok: true });
});

const EN_TRABAJO: readonly Estado[] = ['asignada', 'en_curso', 'en_espera'];

/**
 * Parte de horas: cada persona que trabaja en la orden apunta sus horas. Quien planifica puede apuntarlas por otra
 * persona (por ejemplo, de un ayudante sin móvil).
 */
ordenes.post('/:id/partes', async (c) => {
  requirePermiso(c, 'ordenes.ejecutar');
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), c.get('user'));
  if (![...EN_TRABAJO, 'terminada'].includes(o.estado as Estado)) fail(409, 'Esta orden no está en marcha');
  if (!(await trabajaEn(c, o))) fail(403, 'No trabajas en esta orden');
  const b = await readOpBody<'postOrdenesByIdPartes'>(c);
  let quien = u.id;
  if (b.usuario_id !== undefined && b.usuario_id !== u.id) {
    if (!tiene(u, 'ordenes.planificar')) fail(403, 'Solo apuntas tus horas');
    quien = optionalId(b.usuario_id, 'Persona') ?? u.id;
    await comprobarAsignable(db, quien, { org: orgDe(u), activoId: o.activo_id });
  }
  const fecha = optionalDate(b.fecha, 'Fecha') ?? nowStamp().slice(0, 10);
  const horas = optionalNumber(b.horas, 'Horas', 0.05, 24) ?? fail(400, 'Faltan las horas');
  const claseId = optionalId(b.clase_hora_id, 'Qué horas son');
  const clase =
    claseId === null
      ? null
      : ((await db
          .prepare('SELECT id, recargo_pct FROM clases_hora WHERE id = ? AND organizacion_id = ? AND retirada = 0')
          .bind(claseId, orgDe(u))
          .first<{ id: number; recargo_pct: number }>()) ?? fail(400, 'Ese tipo de horas no existe'));
  const fila = await db
    .prepare(
      `INSERT INTO orden_partes (orden_id, usuario_id, fecha, horas, comentario, coste_hora, clase_hora_id, recargo_pct)
       VALUES (?1, ?2, ?3, ?4, ?5, COALESCE(${tarifaEnSql('?2', '?3')}, (SELECT coste_hora FROM usuarios WHERE id = ?2)),
         ?6, ?7) RETURNING id`,
    )
    .bind(o.id, quien, fecha, horas, optionalText(b.comentario, 300), clase?.id ?? null, clase?.recargo_pct ?? 0)
    .first<{ id: number }>();
  await sumarPartes(db, o.id).run();
  return reply<'postOrdenesByIdPartes'>(c, { id: fila!.id }, 201);
});

/** Las horas de la orden siguen a los partes si cambian después de terminarla. */
const sumarPartes = (db: D1Database, orden: number) =>
  db
    .prepare(
      `UPDATE ordenes SET horas_trabajo = (SELECT ROUND(SUM(horas), 2) FROM orden_partes WHERE orden_id = ?1)
       WHERE id = ?1 AND estado = 'terminada' AND EXISTS (SELECT 1 FROM orden_partes WHERE orden_id = ?1)`,
    )
    .bind(orden);

interface Parte {
  id: number;
  usuario_id: number;
  fecha: string;
  horas: number;
  comentario: string;
  aprobado: string | null;
  recien: 0 | 1;
}
async function buscarParte(c: Context<AppEnv>) {
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), u);
  if (['cerrada', 'cancelada'].includes(o.estado)) fail(409, 'La orden ya está cerrada');
  const p =
    (await db
      .prepare(
        `SELECT id, usuario_id, fecha, horas, comentario, aprobado, ${RECIEN} AS recien FROM orden_partes
         WHERE id = ? AND orden_id = ?`,
      )
      .bind(param(c, 'parte'), o.id)
      .first<Parte>()) ?? fail(404, 'Ese parte no existe');
  const planifica = tiene(u, 'ordenes.planificar');
  if (p.usuario_id !== u.id && !planifica) fail(403, 'Solo cambias tus horas');
  if (p.aprobado && !planifica)
    fail(409, 'Estas horas ya están dadas por buenas: pide a quien planifica que las cambie');
  return { o, p };
}

/** Quien planifica da por buenas las horas de los demás. Las suyas, no: las aprueba otra persona. */
ordenes.post('/:id/partes/aprobar', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const o = await buscarOrden(c.env.DB, param(c), u);
  if (['cerrada', 'cancelada'].includes(o.estado)) fail(409, 'La orden ya está cerrada');
  const r = await c.env.DB.prepare(
    `UPDATE orden_partes SET aprobado_por = ?1, aprobado = ?2
     WHERE orden_id = ?3 AND aprobado IS NULL AND usuario_id <> ?1`,
  )
    .bind(u.id, nowStamp(), o.id)
    .run();
  if (!r.meta.changes) fail(409, 'No hay horas de otras personas por aprobar');
  return reply<'postOrdenesByIdPartesAprobar'>(c, { aprobadas: r.meta.changes });
});

/** Corregir unas horas: queda lo que ponía y por qué se cambia, y hay que volver a darlas por buenas. */
ordenes.put('/:id/partes/:parte', async (c) => {
  requirePermiso(c, 'ordenes.ejecutar');
  const u = c.get('user');
  const db = c.env.DB;
  const { o, p } = await buscarParte(c);
  const b = await readOpBody<'putOrdenesByIdPartesByParte'>(c);
  const motivo = text(b.motivo, 'por qué se corrige', 300);
  const quitar = b.quitar === true;
  const horas = optionalNumber(b.horas, 'Horas', 0.05, 24) ?? p.horas;
  const fecha = optionalDate(b.fecha, 'Fecha') ?? p.fecha;
  const comentario = b.comentario === undefined ? p.comentario : optionalText(b.comentario, 300);
  const dice = (x: Pick<Parte, 'horas' | 'fecha' | 'comentario'>) =>
    `${enTexto(x.horas)} h el ${diaEnTexto(x.fecha)}${x.comentario ? `: ${x.comentario}` : ''}`;
  const [antes, despues] = [dice(p), quitar ? null : dice({ horas, fecha, comentario })];
  if (antes === despues) fail(400, 'No has cambiado nada');
  await db.batch([
    exigir(
      db,
      'EXISTS (SELECT 1 FROM orden_partes WHERE id = ? AND horas = ? AND fecha = ? AND comentario = ?)',
      ...[p.id, p.horas, p.fecha, p.comentario],
    ),
    anotarCorreccion(db, {
      ...{ tipo: 'horas', activo_id: o.activo_id, orden_id: o.id, persona_id: p.usuario_id },
      ...{ antes, despues, motivo, usuario_id: u.id },
    }),
    quitar
      ? db.prepare('DELETE FROM orden_partes WHERE id = ?').bind(p.id)
      : db
          .prepare(
            `UPDATE orden_partes SET horas = ?, fecha = ?, comentario = ?, aprobado = NULL, aprobado_por = NULL
             WHERE id = ?`,
          )
          .bind(horas, fecha, comentario, p.id),
    sumarPartes(db, o.id),
  ]);
  return reply<'putOrdenesByIdPartesByParte'>(c, { ok: true });
});

/** Deshacer lo que se acaba de apuntar. Pasado un rato se corrige, con su motivo. */
ordenes.delete('/:id/partes/:parte', async (c) => {
  requirePermiso(c, 'ordenes.ejecutar');
  const db = c.env.DB;
  const { o, p } = await buscarParte(c);
  if (!p.recien || p.aprobado) fail(409, 'Ya no se puede deshacer sin más: corrígelo y di por qué');
  await db.batch([db.prepare('DELETE FROM orden_partes WHERE id = ?').bind(p.id), sumarPartes(db, o.id)]);
  return reply<'deleteOrdenesByIdPartesByParte'>(c, { ok: true });
});

/**
 * Marcar una tarea del checklist: bien, mal o no aplica; en las de medida, el valor (y si está fuera de sus límites,
 * queda como «mal»). Se hace con la orden en curso.
 */
ordenes.put('/:id/tareas/:tarea', async (c) => {
  requirePermiso(c, 'ordenes.ejecutar');
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), c.get('user'));
  if (o.estado !== 'en_curso') fail(409, 'El checklist se rellena con la orden en curso');
  if (!(await trabajaEn(c, o))) fail(403, 'No trabajas en esta orden');
  const pasos = await pasosDe(db, o.id);
  const t = pasos.find((x) => x.id === param(c, 'tarea'));
  if (!t) fail(404, 'Esa tarea no existe');
  const b = await readOpBody<'putOrdenesByIdTareasByTarea'>(c);
  const valor = optionalNumber(b.valor, 'Valor', -1e9, 1e9);
  const rellena = t.tabla && b.resultado !== 'na' ? leerFilas(t.tabla, b.filas) : null;
  const { resultado, respuesta: escrito } = rellena
    ? { resultado: rellena.resultado, respuesta: '' }
    : resultadoTarea(t, b.resultado, valor, b.respuesta);
  if ((resultado || rellena?.casillas.length) && !queToca(pasos).tocan.includes(t))
    fail(409, 'Con lo que se ha contestado antes, esa tarea no hay que hacerla');
  if (t.tipo === 'archivo' && resultado === 'ok' && !t.archivos) fail(409, 'Falta el archivo');
  const medido = t.tipo === 'medida' && valor !== null;
  const instrumento_id = medido ? optionalId(b.instrumento_id, 'Con qué se ha medido') : null;
  if (medido && t.exige_aparato && instrumento_id === null && u.modulos.mejora)
    fail(400, 'Di con qué aparato se ha medido');
  await comprobarParaMedir(db, instrumento_id, orgDe(u), { unidad: t.unidad }, nowStamp().slice(0, 10));
  await db.batch([
    db
      .prepare(
        `UPDATE orden_tareas SET resultado = ?, valor = ?, comentario = ?, usuario_id = ?, hecho = ?, instrumento_id = ?,
           respuesta = ?, queda = CASE WHEN ? = 'mal' OR queda = 'orden' THEN queda ELSE '' END WHERE id = ?`,
      )
      .bind(
        ...[resultado, valor, optionalText(b.comentario, 500), resultado ? u.id : null, resultado ? nowStamp() : null],
        ...[instrumento_id, escrito, resultado, t.id],
      ),
    ...(t.tabla ? sentenciasCasillas(db, t.id, rellena?.casillas ?? []) : []),
    sentenciaQuitarFirmas(db, o.id, t.posicion),
    // Si la de antes estaba en duda, la duda no pasa a la nueva.
    db
      .prepare('UPDATE instrumento_impactos SET repetida = ? WHERE tarea_id = ? AND repetida IS NULL')
      .bind(nowStamp(), t.id),
  ]);
  return reply<'putOrdenesByIdTareasByTarea'>(c, { ok: true, resultado });
});

/**
 * Sacar repuestos del almacén para la orden (o devolver los que sobran). Lo hace quien trabaja en ella mientras está
 * abierta; salen al precio medio del repuesto y su coste se suma a los materiales de la orden al terminarla.
 */
ordenes.post('/:id/materiales', async (c) => {
  requireModulo(c, 'almacen');
  requirePermiso(c, 'almacen.consumir');
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), c.get('user'));
  if (!EN_TRABAJO.includes(o.estado as Estado)) fail(409, 'Solo se sacan repuestos para órdenes asignadas o en curso');
  if (!(await trabajaEn(c, o))) fail(403, 'Esta orden está asignada a otra persona');
  const b = await readOpBody<'postOrdenesByIdMateriales'>(c);
  const almacenId = Number(b.almacen_id);
  const r = await estadoRepuesto(db, Number(b.repuesto_id), almacenId, orgDe(u));
  const cantidad = optionalNumber(b.cantidad, 'Cantidad', 0.001, 100_000) ?? fail(400, 'Falta la cantidad');
  // Lo devuelto vuelve al precio al que salió, para que el coste de la orden quede bien.
  let precio = r.precio;
  let lote_id = optionalId(b.lote_id, 'Lote');
  let salta = '';
  let uso: Pick<Parameters<typeof sentenciasMovimiento>[1], 'permiso_id' | 'autorizacion_id' | 'protegida'> = {};
  let comprobar: D1PreparedStatement[] = [];
  if (b.devolver) {
    const usada = (await materiales(db, o.id)).find(
      (m) => m.repuesto_id === r.id && m.almacen_id === almacenId && m.lote_id === lote_id,
    );
    if (!usada || usada.cantidad < cantidad) fail(400, 'No se puede devolver más de lo que se sacó para esta orden');
    precio = Math.round((usada.coste / usada.cantidad) * 10_000) / 10_000;
    uso = await vuelveALoProtegido(db, o.id, r.id, cantidad);
  } else if (r.enAlmacen < cantidad) {
    fail(409, `No hay bastantes existencias en ese almacén (quedan ${r.enAlmacen})`);
  } else {
    lote_id = await loteQueSale(db, orgDe(u), r, almacenId, b.lote_id, cantidad, true);
    salta = await porQueEseLote(db, lote_id, almacenId, b.motivo_lote);
    const s = await permisosDeSalida(db, orgDe(u), {
      ...{ almacen: almacenId, repuesto: r.id, cantidad, persona: u.id, orden: o },
    });
    [uso, comprobar] = [s.movimiento, s.comprobar];
  }
  await db.batch([
    ...comprobar,
    // Que no se saque (ni se devuelva) dos veces lo mismo si llegan dos peticiones a la vez.
    b.devolver
      ? exigir(
          db,
          `(SELECT round(SUM(-cantidad), 4) FROM movimientos
            WHERE orden_id = ? AND repuesto_id = ? AND almacen_id = ? AND lote_id IS ?) >= ?`,
          o.id,
          r.id,
          almacenId,
          lote_id,
          cantidad,
        )
      : exigir(
          db,
          '(SELECT cantidad FROM existencias WHERE repuesto_id = ? AND almacen_id = ?) >= ?',
          r.id,
          almacenId,
          cantidad,
        ),
    ...sentenciasMovimiento(db, {
      repuesto_id: r.id,
      almacen_id: almacenId,
      tipo: b.devolver ? 'devolucion' : 'salida',
      cantidad: b.devolver ? cantidad : -cantidad,
      precio,
      lote_id,
      ...uso,
      orden_id: o.id,
      usuario_id: u.id,
      comentario: [optionalText(b.comentario, 300), salta].filter(Boolean).join('. '),
    }),
  ]);
  if (!b.devolver) await avisoStockBajo(db, r.id, orgDe(u));
  return reply<'postOrdenesByIdMateriales'>(c, { ok: true }, 201);
});

const ABIERTA: readonly Estado[] = ['aviso', 'pendiente', 'asignada', 'en_curso', 'en_espera'];

/**
 * Quién hace la orden: personal propio (interna), un proveedor (externa) o los dos (mixta). Una externa o mixta pide
 * un proveedor homologado y el motivo; el presupuesto del proveedor, si lo hay, lo tiene que aprobar alguien con el
 * permiso económico antes de empezar. Cambiar el presupuesto anula la aprobación.
 */
ordenes.put('/:id/externalizacion', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), u);
  if (!ABIERTA.includes(o.estado as Estado)) fail(409, 'Solo se cambia en una orden sin terminar');
  const b = await readOpBody<'putOrdenesByIdExternalizacion'>(c);
  const ejecucion = oneOf(b.ejecucion, EJECUCIONES, 'Ejecución');
  if (ejecucion !== 'interna') requireModulo(c, 'externos');
  const interna = ejecucion === 'interna';
  const proveedor = interna ? null : optionalId(b.proveedor_id, 'Proveedor');
  const motivo = interna ? null : optionalText(b.motivo_externalizacion, 20) || null;
  comprobarEjecucion(ejecucion, proveedor, motivo);
  if (proveedor !== null) {
    await comprobarHomologado(db, proveedor, nowStamp().slice(0, 10));
    await exigirNoExcluido(db, o.id, [proveedor]);
  }
  if (
    motivo &&
    !(await db.prepare('SELECT 1 FROM motivos_externalizacion WHERE codigo = ? AND activo = 1').bind(motivo).first())
  )
    fail(400, 'Ese motivo de externalización no existe');
  const presupuesto = interna ? null : optionalNumber(b.presupuesto_externo, 'Presupuesto', 0, 10_000_000);
  await db.batch([
    ...sentenciasExternalizar(db, o, { ejecucion, proveedor, motivo, presupuesto }, u.id),
    apunteHistorial(
      db,
      o.id,
      u.id,
      o.estado as Estado,
      o.estado as Estado,
      `Ejecución ${ejecucion}${motivo ? ` (${motivo})` : ''}`,
    ),
  ]);
  return reply<'putOrdenesByIdExternalizacion'>(c, { ok: true });
});

/**
 * Con qué contrato o garantía se hace la orden: entera, en parte o ninguno. Si cubre solo una parte, o si hay uno que la
 * cubría y no se usa, queda escrito por qué.
 */
ordenes.put('/:id/cobertura', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  requireModulo(c, 'externos');
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  if (['cerrada', 'cancelada'].includes(o.estado)) fail(409, 'La orden ya está cerrada');
  const b = await readOpBody<'putOrdenesByIdCobertura'>(c);
  const alcance = oneOf(b.alcance, ['total', 'parcial', 'no'] as const, 'Qué cubre');
  const { posibles, garantia_ficha } = await coberturaDeOrden(db, o);
  const cual =
    alcance === 'no' ? null : posibles.find((x) => x.id === optionalId(b.cobertura_id, 'Contrato o garantía'));
  if (alcance === 'no' && !posibles.length && !garantia_ficha) fail(409, 'Esta máquina no tenía contrato ni garantía');
  if (cual === undefined) fail(409, 'Ese contrato o garantía no cubría la máquina el día del aviso');
  const motivo =
    alcance === 'total' ? '' : text(b.motivo, alcance === 'no' ? 'por qué no se usa' : 'qué no entra', 300);
  await db.batch([
    db
      .prepare('UPDATE ordenes SET cobertura_id = ?, cobertura_alcance = ?, cobertura_motivo = ? WHERE id = ?')
      .bind(cual?.id ?? null, alcance, motivo, o.id),
    apunteHistorial(
      db,
      o.id,
      u.id,
      o.estado as Estado,
      o.estado as Estado,
      cual
        ? `${cual.clase === 'garantia' ? 'En garantía' : 'Con contrato'}: ${cual.titulo}${motivo ? `. No entra: ${motivo}` : ''}`
        : `Sin usar el contrato o la garantía: ${motivo}`,
    ),
  ]);
  return reply<'putOrdenesByIdCobertura'>(c, { ok: true });
});

/** Si el encargo cabe en lo que queda del presupuesto, para verlo antes de aprobarlo. */
ordenes.get('/:id/presupuesto', async (c) => {
  const u = c.get('user');
  if (!tiene(u, 'compras.aprobar')) requirePermiso(c, 'costes.ver');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), u);
  return reply<'getOrdenesByIdPresupuesto'>(c, {
    ...(await disponiblePara(db, u, o)),
    ...{ urgente: esUrgente(o), para: await paraSinPresupuesto(db, orgDe(u)) },
  });
});

/**
 * Aprobar el gasto del proveedor (permiso económico, distinto del de planificar). Quien puso el presupuesto no lo
 * aprueba, y por encima del umbral de doble aprobación hacen falta dos personas distintas. Cada aprobación queda en la
 * auditoría y el gasto no cuenta como aprobado hasta que están todas.
 */
ordenes.post('/:id/aprobar-gasto', async (c) => {
  requirePermiso(c, 'compras.aprobar');
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), u);
  if (o.ejecucion === 'interna' || o.presupuesto_externo === null)
    fail(409, 'Esta orden no tiene presupuesto de un proveedor');
  if (o.gasto_aprobado) fail(409, 'El gasto ya está aprobado');
  if (o.gasto_rechazado) fail(409, 'El gasto está rechazado: hace falta que cambien el presupuesto o el proveedor');
  const importe = o.presupuesto_externo;
  const [fila, previas] = await db.batch([
    db.prepare('SELECT presupuesto_por FROM ordenes WHERE id = ?').bind(o.id),
    db.prepare('SELECT usuario_id FROM aprobaciones_gasto WHERE orden_id = ? AND importe = ?').bind(o.id, importe),
  ]);
  const presupuestoPor = ((fila?.results[0] ?? {}) as { presupuesto_por?: number | null }).presupuesto_por ?? null;
  const ya = ((previas?.results ?? []) as { usuario_id: number }[]).map((x) => x.usuario_id);
  comprobarAprobador(u.id, presupuestoPor, ya);
  const necesarias = aprobacionesNecesarias(
    importe,
    Number((await ajustesDe(db, orgDe(u))).umbral_doble_aprobacion) || 0,
  );
  const faltan = Math.max(0, necesarias - ya.length - 1);
  const org = orgDe(u);
  const huella = await huellaAprobados(db, org);
  const { anio, falta } = await disponiblePara(db, u, o);
  // El cuerpo solo hace falta si no llega el presupuesto.
  const cuerpo = await readOpBody<'postOrdenesByIdAprobarGasto'>(c).catch(() => null);
  const motivo = falta ? optionalText(cuerpo?.motivo, 300) : '';
  const urgente = esUrgente(o);
  if (falta && (await paraSinPresupuesto(db, org))) {
    if (!urgente && !tiene(u, 'costes.gestionar'))
      fail(403, 'No queda presupuesto para este encargo: lo tiene que aprobar alguien que lleve el presupuesto');
    if (!motivo) fail(400, 'No queda presupuesto para este encargo: di por qué se aprueba');
  }
  await db.batch([
    mismosAprobados(db, org, huella),
    db
      .prepare('INSERT INTO aprobaciones_gasto (orden_id, usuario_id, importe) VALUES (?, ?, ?)')
      .bind(o.id, u.id, importe),
    ...(faltan === 0
      ? [
          db
            .prepare('UPDATE ordenes SET gasto_aprobado = ?, gasto_aprobado_por = ? WHERE id = ?')
            .bind(nowStamp(), u.id, o.id),
        ]
      : []),
    ...(faltan === 0 && falta
      ? [
          db
            .prepare(
              `INSERT INTO gasto_excesos (organizacion_id, orden_id, anio, importe, falta, urgente, motivo, creado_por)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(org, o.id, anio, importe, falta, urgente ? 1 : 0, motivo, u.id),
        ]
      : []),
    apunteHistorial(
      db,
      o.id,
      u.id,
      o.estado as Estado,
      o.estado as Estado,
      faltan ? `Primera aprobación del gasto: ${importe} (falta otra persona)` : `Gasto aprobado: ${importe}`,
    ),
    auditar(c, {
      accion: 'ordenes.aprobar_gasto',
      modulo: 'ordenes',
      objeto: `orden:${o.id}`,
      detalle: `${importe}: aprobación ${ya.length + 1} de ${necesarias}${falta ? `, faltan ${falta} en el presupuesto` : ''}`,
      motivo,
    }),
  ]);
  return reply<'postOrdenesByIdAprobarGasto'>(c, { ok: true, aprobado: faltan === 0, faltan });
});

/**
 * Rechazar el gasto del proveedor (el mismo permiso económico que aprobarlo), con un motivo. Se borran las aprobaciones
 * que hubiera y la orden no se puede empezar hasta que quien planifica cambie el presupuesto, el proveedor o la haga
 * interna (eso quita el rechazo). Queda en el historial de la orden y en la auditoría.
 */
ordenes.post('/:id/rechazar-gasto', async (c) => {
  requirePermiso(c, 'compras.aprobar');
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), u);
  if (o.ejecucion === 'interna' || o.presupuesto_externo === null)
    fail(409, 'Esta orden no tiene presupuesto de un proveedor');
  if (!ABIERTA.includes(o.estado as Estado)) fail(409, 'Solo se rechaza el gasto de una orden sin terminar');
  if (o.gasto_aprobado) fail(409, 'El gasto ya está aprobado');
  if (o.gasto_rechazado) fail(409, 'El gasto ya está rechazado');
  const b = await readOpBody<'postOrdenesByIdRechazarGasto'>(c);
  const motivo = text(b.motivo, 'el motivo del rechazo', 300);
  if (motivo.length < 3) fail(400, 'Explica en unas palabras por qué se rechaza');
  const importe = o.presupuesto_externo;
  await db.batch([
    db
      .prepare('UPDATE ordenes SET gasto_rechazado = ?, gasto_rechazado_por = ?, gasto_rechazo_motivo = ? WHERE id = ?')
      .bind(nowStamp(), u.id, motivo, o.id),
    db.prepare('DELETE FROM aprobaciones_gasto WHERE orden_id = ?').bind(o.id),
    apunteHistorial(db, o.id, u.id, o.estado as Estado, o.estado as Estado, `Gasto rechazado: ${importe} (${motivo})`),
    auditar(c, {
      accion: 'ordenes.rechazar_gasto',
      modulo: 'ordenes',
      objeto: `orden:${o.id}`,
      detalle: `${importe}: rechazado`,
      motivo,
    }),
  ]);
  return reply<'postOrdenesByIdRechazarGasto'>(c, { ok: true });
});

/**
 * Reservar repuestos para la orden (además de los que trae su gama). Lo reservado deja de estar disponible para
 * otras órdenes y para el cálculo de lo que hay que pedir. Poner otra cantidad cambia la reserva.
 */
ordenes.post('/:id/reservas', async (c) => {
  requireModulo(c, 'almacen');
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), u);
  if (!ABIERTA.includes(o.estado as Estado)) fail(409, 'Solo se reserva para órdenes sin terminar');
  const b = await readOpBody<'postOrdenesByIdReservas'>(c);
  const repuesto = optionalId(b.repuesto_id, 'Repuesto') ?? fail(400, 'Falta el repuesto');
  const cantidad = optionalNumber(b.cantidad, 'Cantidad', 0.001, 100_000) ?? fail(400, 'Falta la cantidad');
  const comprobar = await permisosDeReserva(db, orgDe(u), { repuesto, cantidad, persona: u.id, orden: o });
  await db.batch([
    ...comprobar,
    db
      .prepare(
        `INSERT INTO orden_reservas (orden_id, repuesto_id, cantidad, reservado_por) VALUES (?, ?, ?, ?)
       ON CONFLICT (orden_id, repuesto_id) DO UPDATE SET cantidad = excluded.cantidad,
         reservado_por = excluded.reservado_por`,
      )
      .bind(o.id, repuesto, cantidad, u.id),
  ]);
  return reply<'postOrdenesByIdReservas'>(c, { ok: true }, 201);
});

ordenes.delete('/:id/reservas/:repuesto', async (c) => {
  requireModulo(c, 'almacen');
  requirePermiso(c, 'ordenes.planificar');
  const o = await buscarOrden(c.env.DB, param(c), c.get('user'));
  const r = await c.env.DB.prepare('DELETE FROM orden_reservas WHERE orden_id = ? AND repuesto_id = ?')
    .bind(o.id, param(c, 'repuesto'))
    .run();
  if (!r.meta.changes) fail(404, 'Esa reserva no existe');
  return reply<'deleteOrdenesByIdReservasByRepuesto'>(c, { ok: true });
});
