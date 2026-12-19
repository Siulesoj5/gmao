#!/usr/bin/env node
// Generador de la base de datos sintética del GMAO: un taller de mecanizado de un centro de FP con varios cursos de
// historia. Simula, día a día, el uso de cada máquina, sus averías (con tasas y tiempos de reparación de fuentes
// reales), los planes preventivos y el ciclo completo de cada orden de trabajo, tal y como lo haría la aplicación.
//
// Uso (desde gmao/):
//   node scripts/datos-sinteticos/generar.mjs [--semilla 2026] [--desde 2020-09-01] [--hasta 2026-12-14]
//                                              [--salida datos-sinteticos] [--contrasena …]
// La contraseña de todas las cuentas también puede ir en la variable GMAO_DATOS_CONTRASENA. Si no se da, se inventa
// una y se escribe por pantalla. Nunca se guarda en el repositorio.
//
// Qué sale: un .sql para cargar sobre una base vacía (con las migraciones ya aplicadas), la base SQLite completa
// para mirarla con cualquier visor y un resumen por máquina. Explicación y fuentes: docs/datos-sinteticos.md.

import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { crearAzar, escalaWeibull } from './azar.mjs';
import {
  cursoDe,
  DIA,
  horasEnFranjas,
  inicioDia,
  laborable,
  lectivo,
  local,
  masDias,
  masHoras,
  sello,
  sumarHorasDeTrabajo,
  ymd,
} from './calendario.mjs';
import { FALSAS_ALARMAS, MAQUINAS, PERSONAS, PROFESORADO, QUIEN_REPARA } from './catalogo.mjs';

const MIGRACIONES = fileURLToPath(new URL('../../apps/server/migrations/', import.meta.url));

/** Base de datos SQLite en memoria con todas las migraciones de la aplicación. */
export function baseVacia() {
  const db = new DatabaseSync(':memory:');
  for (const f of readdirSync(MIGRACIONES)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    db.exec(readFileSync(MIGRACIONES + f, 'utf8'));
  }
  return db;
}

const redondear = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
const aCuarto = (x) => Math.max(0.25, Math.round(x * 4) / 4);
const fechaLocal = (s) => local(...s.split('-').map(Number));

/** Correo a partir del nombre: «Rosa Beltrán Castell» → rosa.beltran@taller.example. */
function correo(nombre) {
  const [n, a] = nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/\s+/);
  return `${n}.${a}@taller.example`;
}

/** Resumen y sal de la contraseña con el mismo método que la aplicación (PBKDF2-SHA256, 100 000 iteraciones). */
function resumenContrasena(contrasena) {
  const sal = randomBytes(16).toString('hex');
  const hash = pbkdf2Sync(contrasena, Buffer.from(sal, 'hex'), 100_000, 32, 'sha256').toString('hex');
  return { hash, sal };
}

/**
 * Genera todos los datos. Devuelve la base de datos en memoria (con las migraciones y los datos) y un resumen.
 * @param {{ semilla?: number, desde?: string, hasta?: string, contrasena?: string }} opciones
 */
export function generar({ semilla = 2026, desde = '2020-09-01', hasta = '2026-12-14', contrasena } = {}) {
  const db = baseVacia();
  const inicio = fechaLocal(desde);
  // La foto se toma a las 20:00 del último día: lo que pasa después no ha ocurrido todavía.
  const ahora = masHoras(fechaLocal(hasta), 20);

  // ─── Taxonomía: id de cada elemento por «CLASE.SUB.EL» ───
  const elementos = new Map(
    db
      .prepare(
        `SELECT c.codigo || '.' || s.codigo || '.' || e.codigo AS k, e.id FROM tax_elementos e
         JOIN tax_subunidades s ON s.id = e.subunidad_id JOIN tax_clases c ON c.id = s.clase_id`,
      )
      .all()
      .map((r) => [r.k, r.id]),
  );
  const clases = new Map(
    db
      .prepare('SELECT codigo, id FROM tax_clases')
      .all()
      .map((r) => [r.codigo, r.id]),
  );

  // ─── Personas ───
  const personas = PERSONAS.map((p, i) => ({ ...p, id: i + 1, email: p.email ?? correo(p.nombre), actividad: null }));
  const porClave = new Map(personas.map((p) => [p.clave, p]));
  const activaEn = (p, t) => ymd(t) >= p.desde && (!p.hasta || ymd(t) <= p.hasta);
  const responsable = (t) => personas.find((p) => p.rol === 'responsable' && activaEn(p, t)) ?? porClave.get('resp2');
  const anotar = (p, t) => {
    if (p && t <= ahora && (!p.actividad || t > p.actividad)) p.actividad = t;
  };

  // ─── Lo que se va a escribir ───
  const ordenes = []; // cada una con su lista de eventos { t, quien, de, a, comentario }
  const usos = [];
  const planes = [];
  const activos = [];
  const resumen = {};

  MAQUINAS.forEach((m, im) => {
    const az = crearAzar(semilla * 1000 + im);
    const activo = { ...m, id: im + 1, horas: 0, abiertaConParada: false };
    activos.push(activo);
    const r = (resumen[m.codigo] = { usos: 0, preventivas: 0, correctivas: 0, falsas: 0, mejoras: 0 });

    const tecnicoPara = (esp, t) => {
      const candidatos = (QUIEN_REPARA[esp] ?? QUIEN_REPARA.general)
        .map((k) => porClave.get(k))
        .filter((p) => activaEn(p, t));
      return az.uno(candidatos.length ? candidatos : [porClave.get('tec_mec')]);
    };

    // Estado de cada modo de fallo: horas de uso (contador de la máquina) a las que fallará la próxima vez.
    // Antes de empezar a registrar, la máquina ya tenía `edad` horas: se simula ese pasado para no empezar con
    // todo nuevo (en los modos con beta > 1 la vida residual depende de la edad).
    const modos = m.fallos.map((f) => {
      const operador = (f.causa['3.2'] ?? 0) >= 0.5;
      const media = 1000 / (f.tasa * (operador ? 1 : m.factor));
      const eta = escalaWeibull(f.beta, media);
      let t = 0;
      while (t <= m.edad) t += az.weibull(f.beta, eta);
      return { f, media, eta, proximo: t - m.edad };
    });
    const renovar = (modo, h) => (modo.proximo = h + az.weibull(modo.f.beta, modo.eta));
    let proximaFalsa = az.exponencial(1000 / FALSAS_ALARMAS.tasa);
    let paradaHasta = new Date(0);
    let H = 0; // contador de horas de uso en el GMAO

    // ─── Órdenes ───
    const nuevaOrden = (o) => {
      const orden = { activo_id: activo.id, plan_id: null, solicitante_id: null, asignado_id: null, ...o };
      ordenes.push(orden);
      return orden;
    };
    const evento = (o, t, quien, de, a, comentario = '') => {
      o.eventos.push({ t, quien: quien?.id ?? null, de, a, comentario });
      anotar(quien, t);
    };

    /** Avería: aviso → aprobada → asignada → en curso (→ en espera de repuesto) → terminada → cerrada. */
    function averia(modo, tf, solicitante, { porInspeccion = false, inicioReparacion = null } = {}) {
      const f = modo.f;
      const prioridad = f.prioridad ?? (porInspeccion ? 3 : f.para ? (m.criticidad === 'A' ? 1 : 2) : 3);
      const creada = porInspeccion ? tf : new Date(tf.getTime() + az.entre(3, 25) * 60_000);
      const o = nuevaOrden({
        tipo: 'correctiva',
        prioridad,
        titulo: az.uno(f.titulos),
        descripcion: porInspeccion ? `Visto en la revisión preventiva. ${az.uno(f.desc)}` : az.uno(f.desc),
        especialidad: f.esp,
        solicitante_id: solicitante.id,
        creada,
        horas_uso_fallo: redondear(H, 2),
        eventos: [],
      });
      evento(o, creada, solicitante, null, 'aviso');
      const jefe = responsable(creada);
      const aprobada = sumarHorasDeTrabajo(creada, az.exponencial(prioridad <= 2 ? 0.4 : 1.5));
      evento(o, aprobada, jefe, 'aviso', 'pendiente');
      const tecnico = tecnicoPara(f.esp, aprobada);
      o.asignado_id = tecnico.id;
      const asignada = new Date(aprobada.getTime() + az.entre(1, 6) * 60_000);
      evento(o, asignada, jefe, 'pendiente', 'asignada');
      const espera = { 1: [0.5, 0.6], 2: [1.5, 0.7], 3: [6, 0.7], 4: [14, 0.6] }[prioridad];
      let demora = az.lognormal(espera[0], espera[1]);
      if (tecnico.clave === 'sat') demora += az.lognormal(16, 0.5); // el servicio técnico viene otro día
      const minimo = new Date(asignada.getTime() + az.entre(5, 30) * 60_000);
      const iniciada =
        inicioReparacion && inicioReparacion > minimo ? inicioReparacion : sumarHorasDeTrabajo(minimo, demora);
      evento(o, iniciada, tecnico, 'asignada', 'en_curso');
      const trabajo = Math.max(0.2, az.lognormal(f.horas, 0.5));
      let terminada;
      const [pRep, dMin, dMax] = f.repuesto ?? [0, 0, 0];
      const conRepuesto = az.si(pRep);
      if (conRepuesto) {
        const diagnostico = Math.min(trabajo * 0.3, 1);
        const pausa = sumarHorasDeTrabajo(iniciada, diagnostico);
        evento(o, pausa, tecnico, 'en_curso', 'en_espera', 'Esperando repuesto');
        const llega = sumarHorasDeTrabajo(inicioDia(masDias(pausa, az.entero(dMin, dMax))), az.entre(0, 3));
        evento(o, llega, tecnico, 'en_espera', 'en_curso', 'Ha llegado el repuesto');
        terminada = sumarHorasDeTrabajo(llega, trabajo - diagnostico);
      } else {
        terminada = sumarHorasDeTrabajo(iniciada, trabajo);
      }
      evento(o, terminada, tecnico, 'en_curso', 'terminada');
      const cerrada = sumarHorasDeTrabajo(terminada, az.entre(0.3, 18));
      evento(o, cerrada, responsable(terminada), 'terminada', 'cerrada');

      const parada = f.para ? horasEnFranjas(porInspeccion ? iniciada : tf, terminada, m.franjas) : 0;
      if (f.para) paradaHasta = new Date(Math.max(paradaHasta.getTime(), terminada.getTime()));
      const deteccion = porInspeccion
        ? 'PM'
        : az.ponderado(Object.fromEntries(Object.entries(f.det).filter(([k]) => k !== 'PM')));
      const [cMin, cMax] = f.coste;
      const coste = cMax === 0 ? 0 : cMin === 0 && !conRepuesto && az.si(0.4) ? 0 : redondear(az.entre(cMin, cMax), 2);
      Object.assign(o, {
        cierre: {
          trabajo_realizado: az.uno(f.trabajo),
          horas_trabajo: aCuarto(trabajo),
          horas_parada: redondear(parada, 2),
          coste_materiales: coste,
          elemento_id: elementos.get(`${m.clase}.${f.sub}.${f.el}`),
          modo: az.ponderado(f.modo),
          mecanismo: az.ponderado(f.mec),
          causa: az.ponderado(f.causa),
          deteccion,
        },
        fin: terminada,
        inicio: iniciada,
        paraMaquina: f.para,
      });
      if (!o.cierre.elemento_id) throw new Error(`Falta el elemento ${m.clase}.${f.sub}.${f.el} en la taxonomía`);
      r.correctivas++;
      return o;
    }

    /** Aviso que no es una avería: el responsable lo rechaza. */
    function falsaAlarma(tf, solicitante) {
      const [titulo, motivo] = az.uno(FALSAS_ALARMAS.casos[m.falsas]);
      const creada = new Date(tf.getTime() + az.entre(3, 25) * 60_000);
      const o = nuevaOrden({
        tipo: 'correctiva',
        prioridad: 3,
        titulo,
        descripcion: '',
        especialidad: '',
        solicitante_id: solicitante.id,
        creada,
        horas_uso_fallo: redondear(H, 2),
        eventos: [],
      });
      evento(o, creada, solicitante, null, 'aviso');
      evento(o, sumarHorasDeTrabajo(creada, az.entre(0.2, 5)), responsable(creada), 'aviso', 'cancelada', motivo);
      r.falsas++;
    }

    // ─── Planes preventivos ───
    m.planes.forEach((p) => {
      // Fase inicial: cada plan se hizo por última vez en algún momento del periodo anterior al inicio.
      const ultima =
        p.tipo === 'dias'
          ? p.valor >= 182
            ? local(inicio.getUTCFullYear(), 7, az.entero(1, 20))
            : masDias(inicio, -az.entero(0, p.valor - 1))
          : inicio;
      planes.push({
        ...p,
        id: planes.length + 1,
        activo_id: activo.id,
        ultima_fecha: ymd(ultima),
        ultimas_horas: 0,
        abierta: false,
        creado: masHoras(inicio, 9),
      });
    });
    const misPlanes = planes.filter((p) => p.activo_id === activo.id);
    const pendientes = []; // { t, hacer() }: cosas que pasan en un momento concreto (inspección, cierre de plan)

    function preventiva(p, creada) {
      p.abierta = true;
      const o = nuevaOrden({
        tipo: 'preventiva',
        plan_id: p.id,
        prioridad: 3,
        titulo: p.titulo,
        descripcion: p.instrucciones,
        especialidad: p.especialidad,
        creada,
        horas_uso_fallo: null,
        eventos: [],
      });
      evento(o, creada, null, null, 'pendiente', 'Generada por el plan preventivo');
      const asignada = sumarHorasDeTrabajo(creada, az.entre(0.2, 6));
      const tecnico = tecnicoPara(p.especialidad, asignada);
      o.asignado_id = tecnico.id;
      evento(o, asignada, responsable(asignada), 'pendiente', 'asignada');
      const margen = p.valor <= 7 ? 7 : p.valor <= 30 ? 30 : 35; // horas de trabajo hasta hacerla
      const iniciada = sumarHorasDeTrabajo(asignada, az.entre(0, margen));
      evento(o, iniciada, tecnico, 'asignada', 'en_curso');
      const trabajo = Math.max(0.15, az.lognormal(p.horas, 0.3));
      const terminada = sumarHorasDeTrabajo(iniciada, trabajo);
      evento(o, terminada, tecnico, 'en_curso', 'terminada');
      const cerrada = sumarHorasDeTrabajo(terminada, az.entre(0.3, 14));
      evento(o, cerrada, responsable(terminada), 'terminada', 'cerrada');
      const [cMin, cMax] = p.coste;
      Object.assign(o, {
        inicio: iniciada,
        fin: terminada,
        cierre: {
          trabajo_realizado: az.si(0.85)
            ? 'Hecho según las instrucciones del plan. Sin anomalías.'
            : 'Hecho. Todo correcto.',
          horas_trabajo: aCuarto(trabajo),
          horas_parada: lectivo(inicioDia(iniciada)) ? redondear(horasEnFranjas(iniciada, terminada, m.franjas), 2) : 0,
          coste_materiales: cMax === 0 ? 0 : redondear(az.entre(cMin, cMax), 2),
          elemento_id: null,
          modo: null,
          mecanismo: null,
          causa: null,
          deteccion: null,
        },
      });
      r.preventivas++;
      // En la revisión se puede ver venir un fallo por desgaste o una fuga.
      if (p.inspeccion) {
        pendientes.push({
          t: iniciada,
          hacer: () => {
            for (const modo of modos) {
              // Con desgaste (beta > 1) se puede ver venir en el último 5 % de la vida media; si el fallo es
              // aleatorio (beta = 1, fugas), solo si ya está a punto de aparecer (3 %). Cada revisión lo ve con
              // probabilidad 0,15: entre las varias revisiones de ese tramo se adelanta más o menos la mitad.
              const aviso = modo.f.beta > 1 ? 0.05 : 0.03;
              if (!modo.f.insp || modo.proximo - H > aviso * modo.media || !az.si(0.15)) continue;
              renovar(modo, H);
              const t = terminada;
              const ot = averia(modo, t, tecnico, {
                porInspeccion: true,
                inicioReparacion: sumarHorasDeTrabajo(t, az.entre(1, 30)),
              });
              ot.cierre.trabajo_realizado = `${ot.cierre.trabajo_realizado} (detectado en la revisión preventiva)`;
              o.cierre.trabajo_realizado = `Hecho según el plan. Se abre una orden aparte: ${ot.titulo.toLowerCase()}.`;
            }
          },
        });
      }
      pendientes.push({
        t: cerrada,
        hacer: () => {
          p.ultima_fecha = ymd(terminada);
          p.ultimas_horas = redondear(H, 2);
          p.abierta = false;
        },
      });
    }

    const atenderPendientes = (hastaT) => {
      pendientes.sort((a, b) => a.t - b.t);
      while (pendientes.length && pendientes[0].t <= hastaT && pendientes[0].t <= ahora) pendientes.shift().hacer();
    };

    const revisarPlanesPorHoras = (t) => {
      for (const p of misPlanes) {
        if (p.tipo === 'horas' && !p.abierta && H >= p.ultimas_horas + p.valor) {
          preventiva(p, new Date(t.getTime() + az.entre(1, 59) * 60_000));
        }
      }
    };

    // ─── Mejoras: alguna cada pocos cursos ───
    const mejorasHechas = new Set();
    function mejora(t) {
      const libres = m.mejoras.filter((x) => !mejorasHechas.has(x[0]));
      if (!libres.length) return;
      const [titulo, trabajoHecho, horas, esp, [cMin, cMax]] = az.uno(libres);
      mejorasHechas.add(titulo);
      const jefe = responsable(t);
      const tecnico = tecnicoPara(esp, t);
      const o = nuevaOrden({
        tipo: 'mejora',
        prioridad: 4,
        titulo,
        descripcion: '',
        especialidad: esp,
        solicitante_id: jefe.id,
        asignado_id: tecnico.id,
        creada: t,
        horas_uso_fallo: null,
        eventos: [],
      });
      evento(o, t, jefe, null, 'asignada');
      const iniciada = sumarHorasDeTrabajo(t, az.entre(2, 60));
      evento(o, iniciada, tecnico, 'asignada', 'en_curso');
      const trabajo = Math.max(0.5, az.lognormal(horas, 0.3));
      const terminada = sumarHorasDeTrabajo(iniciada, trabajo);
      evento(o, terminada, tecnico, 'en_curso', 'terminada');
      evento(o, sumarHorasDeTrabajo(terminada, az.entre(0.3, 14)), responsable(terminada), 'terminada', 'cerrada');
      Object.assign(o, {
        inicio: iniciada,
        fin: terminada,
        cierre: {
          trabajo_realizado: trabajoHecho,
          horas_trabajo: aCuarto(trabajo),
          horas_parada: 0,
          coste_materiales: cMax === 0 ? 0 : redondear(az.entre(cMin, cMax), 2),
          elemento_id: null,
          modo: null,
          mecanismo: null,
          causa: null,
          deteccion: null,
        },
      });
      r.mejoras++;
    }

    // ─── Día a día ───
    for (let d = inicio; d <= ahora; d = masDias(d, 1)) {
      // Tarea programada: cada hora genera las preventivas por calendario que tocan (aquí, a la 1:00).
      for (const p of misPlanes) {
        if (p.tipo === 'dias' && !p.abierta && ymd(d) >= ymd(masDias(fechaLocal(p.ultima_fecha), p.valor))) {
          atenderPendientes(masHoras(d, 1));
          if (!p.abierta) preventiva(p, masHoras(d, 1 + az.entre(0, 0.9)));
        }
      }
      if (laborable(d) && az.si(0.35 / 200)) mejora(masHoras(d, 9 + az.entre(0, 5)));

      // Sesiones de uso del día.
      const sesiones = [];
      if (lectivo(d)) {
        if (m.uso.diario) {
          sesiones.push({ ini: masHoras(d, 8), largo: 13.5, horas: redondear(az.entre(...m.uso.horas), 1) });
        } else {
          if (az.si(m.uso.manana)) sesiones.push({ ini: masHoras(d, 8.25 + az.entre(0, 0.75)), franja: 'manana' });
          if (az.si(m.uso.tarde)) sesiones.push({ ini: masHoras(d, 15.75 + az.entre(0, 0.5)), franja: 'tarde' });
          for (const s of sesiones) s.horas = s.largo = Math.round(az.entre(...m.uso.horas) * 2) / 2;
        }
      }
      for (const s of sesiones) {
        atenderPendientes(s.ini);
        if (s.ini >= ahora) break;
        if (paradaHasta > s.ini) continue; // la máquina está averiada: el grupo trabaja en otra
        const curso = cursoDe(d);
        const quien = m.uso.diario
          ? activaEn(porClave.get('tec_neu'), d)
            ? porClave.get('tec_neu')
            : responsable(d)
          : porClave.get(s.franja === 'tarde' ? PROFESORADO[curso].tarde : PROFESORADO[curso][m.grupo]);
        // Momento (en horas de reloj desde el inicio de la sesión) de una hora de uso de la sesión.
        const reloj = (h) => masHoras(s.ini, ((h - H) / s.horas) * s.largo);
        let horas = s.horas;
        for (;;) {
          const limite = H + horas;
          const modo = modos.reduce((a, b) => (b.proximo < a.proximo ? b : a));
          if (Math.min(modo.proximo, proximaFalsa) >= limite) break;
          if (proximaFalsa < modo.proximo) {
            const tf = reloj(proximaFalsa);
            proximaFalsa += az.exponencial(1000 / FALSAS_ALARMAS.tasa);
            if (tf < ahora) falsaAlarma(tf, quien);
            continue;
          }
          const hf = modo.proximo;
          const tf = reloj(hf);
          renovar(modo, hf);
          if (tf >= ahora) continue;
          averia(modo, tf, quien);
          if (modo.f.para) {
            horas = Math.max(0.1, hf - H); // la sesión acaba con la avería
            break;
          }
        }
        if (m.uso.diario) horas = redondear(horas, 1);
        else horas = Math.max(0.25, Math.round(horas * 4) / 4);
        const fin = masHoras(s.ini, (horas / s.horas) * s.largo);
        if (fin > ahora) break;
        usos.push({
          activo_id: activo.id,
          usuario_id: quien.id,
          fecha: ymd(d),
          horas,
          trabajo: az.uno(m.practicas),
          creado: m.uso.diario ? masHoras(d, 21.5) : new Date(fin.getTime() + az.entre(1, 10) * 60_000),
        });
        anotar(quien, fin);
        H += horas;
        r.usos++;
        revisarPlanesPorHoras(fin);
      }
      atenderPendientes(masDias(d, 1));
    }
    activo.horas = redondear(H, 2);
    activo.abiertaConParada = paradaHasta > ahora;
  });

  // ─── Lo que ya ha pasado a fecha de `ahora` ───
  ordenes.sort((a, b) => a.creada - b.creada);
  ordenes.forEach((o, i) => {
    o.id = i + 1;
    o.eventos = o.eventos.filter((e) => e.t <= ahora).sort((a, b) => a.t - b.t);
    o.estado = o.eventos.at(-1).a;
    if (!(o.inicio && o.inicio <= ahora)) o.inicio = null;
    if (!(o.fin && o.fin <= ahora)) {
      o.fin = null;
      o.cierre = null;
    }
  });

  // ─── Escribir en la base ───
  const contrasenaFinal = contrasena ?? randomBytes(9).toString('base64url');
  const insertar = (tabla, filas) => {
    if (!filas.length) return;
    const columnas = Object.keys(filas[0]);
    const st = db.prepare(
      `INSERT INTO ${tabla} (${columnas.join(', ')}) VALUES (${columnas.map(() => '?').join(', ')})`,
    );
    db.exec('BEGIN');
    for (const f of filas) st.run(...columnas.map((c) => f[c]));
    db.exec('COMMIT');
  };
  insertar(
    'usuarios',
    personas.map((p) => {
      const { hash, sal } = resumenContrasena(contrasenaFinal);
      const activo = !p.hasta || p.hasta >= hasta;
      const ultima =
        p.rol === 'consulta' || p.rol === 'administrador'
          ? masHoras(masDias(inicioDia(ahora), -Math.floor(((p.id * 7) % 9) + 1)), 10 + (p.id % 4))
          : p.actividad;
      return {
        id: p.id,
        email: p.email,
        nombre: p.nombre,
        password_hash: hash,
        password_salt: sal,
        rol: p.rol,
        especialidad: p.especialidad,
        activo: activo ? 1 : 0,
        debe_cambiar_contrasena: 0,
        ultima_conexion: ultima ? sello(ultima) : null,
        creado: sello(masHoras(fechaLocal(p.desde), 9)),
      };
    }),
  );
  // Ubicaciones como tabla maestra: «Nave de mecanizado · zona de tornos» → «Nave de mecanizado» › «Zona de tornos».
  const ubicaciones = new Map();
  const filasUbicacion = [];
  const ubicacionDe = (texto) => {
    let padre = null;
    let ruta = '';
    for (const parte of texto.split(' · ')) {
      const nombre = parte.charAt(0).toUpperCase() + parte.slice(1);
      ruta = ruta ? `${ruta} › ${nombre}` : nombre;
      if (!ubicaciones.has(ruta)) {
        ubicaciones.set(ruta, filasUbicacion.length + 1);
        filasUbicacion.push({ id: filasUbicacion.length + 1, nombre, padre_id: padre });
      }
      padre = ubicaciones.get(ruta);
    }
    return padre;
  };
  const ubicacionDeActivo = new Map(activos.map((a) => [a.id, a.ubicacion ? ubicacionDe(a.ubicacion) : null]));
  insertar('ubicaciones', filasUbicacion);
  insertar(
    'activos',
    activos.map((a) => ({
      id: a.id,
      codigo: a.codigo,
      nombre: a.nombre,
      clase_id: clases.get(a.clase),
      fabricante: a.fabricante,
      modelo: a.modelo,
      anio: a.anio,
      ubicacion_id: ubicacionDeActivo.get(a.id),
      criticidad: a.criticidad,
      estado: a.abiertaConParada ? 'parada' : 'servicio',
      horas_uso: a.horas,
      notas: a.notas,
      creado: sello(masHoras(inicio, 9)),
    })),
  );
  insertar(
    'planes',
    planes.map((p) => ({
      id: p.id,
      activo_id: p.activo_id,
      titulo: p.titulo,
      instrucciones: p.instrucciones,
      especialidad: p.especialidad,
      frecuencia_tipo: p.tipo,
      frecuencia_valor: p.valor,
      ultima_fecha: p.ultima_fecha,
      ultimas_horas: p.ultimas_horas,
      activo: 1,
      creado: sello(p.creado),
    })),
  );
  insertar(
    'ordenes',
    ordenes.map((o) => ({
      id: o.id,
      activo_id: o.activo_id,
      plan_id: o.plan_id,
      tipo: o.tipo,
      prioridad: o.prioridad,
      estado: o.estado,
      titulo: o.titulo,
      descripcion: o.descripcion,
      especialidad: o.especialidad,
      solicitante_id: o.solicitante_id,
      // Mientras es un aviso o está pendiente, aún no hay nadie asignado.
      asignado_id:
        ['aviso', 'pendiente'].includes(o.estado) || (o.estado === 'cancelada' && !o.inicio) ? null : o.asignado_id,
      creada: sello(o.creada),
      inicio: o.inicio ? sello(o.inicio) : null,
      fin: o.fin ? sello(o.fin) : null,
      trabajo_realizado: o.cierre?.trabajo_realizado ?? '',
      horas_trabajo: o.cierre?.horas_trabajo ?? null,
      horas_parada: o.cierre?.horas_parada ?? null,
      coste_materiales: o.cierre?.coste_materiales ?? null,
      elemento_id: o.cierre?.elemento_id ?? null,
      modo: o.cierre?.modo ?? null,
      mecanismo: o.cierre?.mecanismo ?? null,
      causa: o.cierre?.causa ?? null,
      deteccion: o.cierre?.deteccion ?? null,
      horas_uso_fallo: o.horas_uso_fallo,
      // Tipos de la UNE-EN 13306:2018: las averías urgentes o de prioridad alta se atienden al momento (inmediato).
      modalidad:
        o.tipo === 'preventiva'
          ? 'sistematico'
          : o.tipo === 'correctiva'
            ? o.prioridad <= 2
              ? 'inmediato'
              : 'diferido'
            : '',
    })),
  );
  insertar(
    'ordenes_historial',
    ordenes.flatMap((o) =>
      o.eventos.map((e) => ({
        orden_id: o.id,
        usuario_id: e.quien,
        de: e.de,
        a: e.a,
        comentario: e.comentario,
        creado: sello(e.t),
      })),
    ),
  );
  usos.sort((a, b) => a.creado - b.creado);
  insertar(
    'usos',
    usos.map((u) => ({ ...u, creado: sello(u.creado) })),
  );

  return { db, resumen: resumir(db, desde, hasta), contrasena: contrasenaFinal };
}

/** Recuento e indicadores por máquina, con las mismas definiciones que la pantalla de Indicadores. */
export function resumir(db, desde, hasta) {
  return db
    .prepare(
      `SELECT a.codigo, a.nombre, a.horas_uso,
         (SELECT COUNT(*) FROM usos u WHERE u.activo_id = a.id) AS usos,
         (SELECT COUNT(*) FROM ordenes o WHERE o.activo_id = a.id) AS ordenes,
         (SELECT COUNT(*) FROM ordenes o WHERE o.activo_id = a.id AND o.tipo = 'preventiva') AS preventivas,
         (SELECT COUNT(*) FROM ordenes o WHERE o.activo_id = a.id AND o.tipo = 'mejora') AS mejoras,
         (SELECT COUNT(*) FROM ordenes o WHERE o.activo_id = a.id AND o.tipo = 'correctiva' AND o.estado = 'cancelada') AS rechazadas,
         (SELECT COUNT(*) FROM ordenes o WHERE o.activo_id = a.id AND o.tipo = 'correctiva'
            AND o.estado IN ('terminada', 'cerrada')) AS fallos,
         (SELECT COALESCE(SUM(o.horas_parada), 0) FROM ordenes o WHERE o.activo_id = a.id AND o.tipo = 'correctiva'
            AND o.estado IN ('terminada', 'cerrada')) AS parada
       FROM activos a ORDER BY a.codigo`,
    )
    .all()
    .map((x) => {
      const fallos = x.fallos;
      return {
        codigo: x.codigo,
        nombre: x.nombre,
        registros: x.usos + x.ordenes,
        usos: x.usos,
        ordenes: x.ordenes,
        preventivas: x.preventivas,
        averias: fallos,
        avisos_rechazados: x.rechazadas,
        mejoras: x.mejoras,
        horas_uso: redondear(x.horas_uso, 1),
        horas_uso_por_curso: redondear(x.horas_uso / cursos(desde, hasta), 0),
        averias_por_curso: redondear(fallos / cursos(desde, hasta), 1),
        mtbf: fallos ? redondear(x.horas_uso / fallos, 0) : null,
        mttr: fallos ? redondear(x.parada / fallos, 2) : null,
        disponibilidad: redondear((100 * x.horas_uso) / (x.horas_uso + x.parada), 2),
      };
    });
}

const cursos = (desde, hasta) => (fechaLocal(hasta) - fechaLocal(desde)) / (365.25 * DIA);

/** Valor SQL literal. */
const literal = (v) =>
  v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`;

/** Los datos (sin las tablas de la taxonomía, que ya ponen las migraciones) como sentencias INSERT. */
export function volcarSql(db) {
  const tablas = ['usuarios', 'ubicaciones', 'activos', 'planes', 'ordenes', 'ordenes_historial', 'usos'];
  const lineas = [
    '-- Datos sintéticos del GMAO: taller de mecanizado de un centro de FP. Generados por',
    '-- scripts/datos-sinteticos/generar.mjs. Se cargan sobre una base VACÍA con todas las migraciones aplicadas.',
    '-- Fuentes y supuestos: docs/datos-sinteticos.md.',
    '',
  ];
  for (const t of tablas) {
    const filas = db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all();
    if (!filas.length) continue;
    const columnas = Object.keys(filas[0]);
    for (let i = 0; i < filas.length; i += 100) {
      const trozo = filas.slice(i, i + 100);
      lineas.push(`INSERT INTO ${t} (${columnas.join(', ')}) VALUES`);
      lineas.push(trozo.map((f) => `(${columnas.map((c) => literal(f[c])).join(', ')})`).join(',\n') + ';');
    }
  }
  return lineas.join('\n') + '\n';
}

function leerArgumentos(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i += 2) o[argv[i].replace(/^--/, '')] = argv[i + 1];
  return o;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = leerArgumentos(process.argv.slice(2));
  const salida = a.salida ?? 'datos-sinteticos';
  const { db, resumen, contrasena } = generar({
    semilla: a.semilla ? Number(a.semilla) : undefined,
    desde: a.desde,
    hasta: a.hasta,
    contrasena: a.contrasena ?? process.env.GMAO_DATOS_CONTRASENA,
  });
  mkdirSync(salida, { recursive: true });
  writeFileSync(`${salida}/datos-sinteticos.sql`, volcarSql(db));
  rmSync(`${salida}/gmao-sintetico.sqlite`, { force: true });
  db.exec(`VACUUM INTO '${salida}/gmao-sintetico.sqlite'`);
  writeFileSync(`${salida}/resumen.json`, JSON.stringify(resumen, null, 2) + '\n');
  console.table(
    resumen,
    Object.keys(resumen[0]).filter((k) => k !== 'nombre'),
  );
  if (!a.contrasena && !process.env.GMAO_DATOS_CONTRASENA) {
    console.log(`Contraseña de todas las cuentas: ${contrasena}`);
  }
}
