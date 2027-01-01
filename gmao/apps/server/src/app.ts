import { amfes } from './features/amfe/infra/http.ts';
import { autoevaluaciones } from './features/autoevaluacion/infra/http.ts';
import { sistemaCalidad } from './features/sistema-calidad/infra/http.ts';
import { Hono } from 'hono';
import type { AppEnv } from './env.ts';
import { adjuntos } from './features/adjuntos/infra/http.ts';
import { busqueda } from './features/busqueda/infra/http.ts';
import { guardadas } from './features/busqueda/infra/guardadas.ts';
import { costes } from './features/costes/infra/http.ts';
import { gamas } from './features/gamas/infra/http.ts';
import { importar } from './features/importar/infra/http.ts';
import { auditoriasCalidad } from './features/calidad/infra/auditorias.ts';
import { controles } from './features/calidad/infra/controles.ts';
import { estudios } from './features/calidad/infra/estudios.ts';
import { noConformidades } from './features/calidad/infra/http.ts';
import { tiposNoConformidad } from './features/calidad/infra/tipos.ts';
import { panelCalidad } from './features/calidad/infra/panel.ts';
import { instrumentos } from './features/instrumentos/infra/http.ts';
import { mejora } from './features/mejora/infra/http.ts';
import { proyectos } from './features/mejora/infra/proyectos.ts';
import { notificaciones } from './features/notificaciones/infra/http.ts';
import { plan } from './features/plan/infra/http.ts';
import { produccion } from './features/produccion/infra/http.ts';
import { diagnosticos } from './features/diagnosticos/infra/http.ts';
import { rondas } from './features/rondas/infra/http.ts';
import { metodoCriticidad } from './features/activos/infra/criticidad.ts';
import { activos } from './features/activos/infra/http.ts';
import { almacen } from './features/almacen/infra/http.ts';
import { correctivo } from './features/correctivo/infra/http.ts';
import { datos } from './features/datos/infra/http.ts';
import { gobiernoMaestros } from './features/maestros/infra/gobierno.ts';
import { maestros } from './features/maestros/infra/http.ts';
import { renombresMaestros } from './features/maestros/infra/renombres.ts';
import { crearMasivas } from './features/masivas/infra/http.ts';
import { crearIntegraciones } from './features/integraciones/infra/http.ts';
import { consola } from './features/consola/infra/http.ts';
import { componentes } from './features/componentes/infra/http.ts';
import { modelos } from './features/modelos/infra/http.ts';
import { puntos } from './features/preventivo/infra/puntos.ts';
import { coberturas } from './features/coberturas/infra/http.ts';
import { proveedores } from './features/proveedores/infra/http.ts';
import { alcance } from './features/proveedores/infra/alcance.ts';
import { papeles } from './features/proveedores/infra/papeles.ts';
import { externalizacion } from './features/proveedores/infra/externalizacion.ts';
import { valoraciones } from './features/proveedores/infra/valoraciones.ts';
import { posiciones } from './features/posiciones/infra/http.ts';
import { ubicaciones } from './features/ubicaciones/infra/http.ts';
import { acerca, ajustes } from './features/ajustes/infra/http.ts';
import { informes } from './features/informes/infra/http.ts';
import { indicadores } from './features/indicadores/infra/http.ts';
import { servicios } from './features/servicios/infra/http.ts';
import { externos } from './features/servicios/infra/pendientes.ts';
import { ordenes } from './features/ordenes/infra/http.ts';
import { planes } from './features/preventivo/infra/http.ts';
import { salud } from './features/salud/infra/http.ts';
import { sesion } from './features/sesion/infra/http.ts';
import { segundoFactor } from './features/sesion/infra/segundo-factor.ts';
import { requireSession } from './features/sesion/infra/sesion.ts';
import { taxonomia } from './features/taxonomia/infra/http.ts';
import { personas } from './features/usuarios/infra/http-personas.ts';
import { asignables } from './features/usuarios/infra/http-asignables.ts';
import { usuarios } from './features/usuarios/infra/http-usuarios.ts';
import { yo } from './features/usuarios/infra/http-yo.ts';
import { derechos } from './features/derechos/infra/http.ts';
import { roles } from './features/roles/infra/http.ts';
import { restricciones } from './features/restricciones/infra/http.ts';
import { configuracion } from './features/organizaciones/infra/configuracion.ts';
import { cierre } from './features/organizaciones/infra/cierre.ts';
import { urgencias } from './features/ordenes/infra/urgencias.ts';
import { miPanel, paneles } from './features/inicio/infra/http.ts';
import { pantalla, pantallas } from './features/inicio/infra/pantallas.ts';
import { interfaz } from './features/organizaciones/infra/interfaz.ts';
import { organizacionActiva, organizaciones } from './features/organizaciones/infra/http.ts';
import { documentos } from './features/documentos/infra/http.ts';
import { atencion } from './features/atencion/infra/http.ts';
import { entregas } from './features/entregas/infra/http.ts';
import { habilitaciones } from './features/habilitaciones/infra/http.ts';
import { normas } from './features/normas/infra/http.ts';
import { maletines } from './features/maletines/infra/http.ts';
import { competencias } from './features/competencias/infra/http.ts';
import { paradas } from './features/paradas/infra/http.ts';
import { turnos } from './features/turnos/infra/http.ts';
import { ausencias } from './features/ausencias/infra/http.ts';
import { calendario } from './features/calendario/infra/http.ts';
import { inventarios } from './features/inventarios/infra/http.ts';
import { plantillasTecnicas } from './features/activos/infra/tecnica.ts';
import { emergencia } from './features/emergencia/infra/http.ts';
import { tareas } from './features/tareas/infra/http.ts';
import { panel } from './features/panel/infra/http.ts';
import { soporte } from './features/soporte/infra/http.ts';
import { sugerencias } from './features/sugerencias/infra/http.ts';
import { handleError, notFound } from './shared/errors.ts';
import { auditarDenegacion, correlacion, maintenance, sameOrigin, securityHeaders } from './shared/security.ts';
import { sinRepetir } from './shared/repetidas.ts';
import { versionada } from './shared/version.ts';
import { identidad } from './features/identidad/infra/http.ts';
import { transferencias } from './features/organizaciones/infra/transferencias.ts';
import { retencion } from './features/organizaciones/infra/retencion.ts';
import { copias } from './features/copias/infra/http.ts';
import { continuidad } from './features/continuidad/infra/http.ts';
import { avisoRetirada, version } from './features/version/infra/http.ts';
import { expedientes } from './features/expedientes/infra/http.ts';
import { medir, observabilidad } from './features/observabilidad/infra/http.ts';
import { actualizaciones } from './features/version/infra/actualizaciones.ts';

/**
 * La API entera. Cada funcionalidad vive en `features/<nombre>/` y se monta aquí.
 * Se exporta aparte de `index.ts` para que las pruebas la llamen sin arrancar Cloudflare.
 * El orden importa: cabeceras, mantenimiento, origen y sesión van antes que cualquier ruta.
 */
export function createApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  // Primero la versión: `/api/v1/...` es la misma petición que `/api/...`, y vuelve a pasar por todo lo de abajo.
  app.use(
    '/api/*',
    versionada((r, env, ctx) => Promise.resolve(app.fetch(r, env, ctx))),
  );
  app.use('*', securityHeaders);
  app.use('/api/*', correlacion, medir, maintenance, sameOrigin, requireSession, sinRepetir);
  app.use('/api/*', avisoRetirada());

  app.route('/api/salud', salud);
  app.route('/api/acerca', acerca);
  app.route('/api', sesion);
  app.route('/api', segundoFactor);
  app.route('/api', yo);
  app.route('/api/usuarios', usuarios);
  app.route('/api', identidad);
  app.route('/api/asignables', asignables);
  app.route('/api/ausencias', ausencias);
  app.route('/api/turnos', turnos);
  app.route('/api/competencias', competencias);
  app.route('/api/normas', normas);
  app.route('/api/habilitaciones', habilitaciones);
  app.route('/api/entregas', entregas);
  app.route('/api/maletines', maletines);
  app.route('/api/personas', personas);
  app.route('/api/ajustes', ajustes);
  app.route('/api/tareas-automaticas', tareas);
  app.route('/api/taxonomia', taxonomia);
  app.route('/api/activos', activos);
  app.route('/api/criticidad', metodoCriticidad);
  app.route('/api/plantillas-tecnicas', plantillasTecnicas);
  app.route('/api/inventarios', inventarios);
  app.route('/api/plazos-atencion', atencion);
  app.route('/api/calendario', calendario);
  app.route('/api/modelos', modelos);
  app.route('/api/componentes', componentes);
  app.route('/api/ordenes', ordenes);
  app.route('/api/urgencias', urgencias);
  app.route('/api/ordenes', servicios);
  app.route('/api/planes', planes);
  app.route('/api/puntos', puntos);
  app.route('/api/indicadores', indicadores);
  app.route('/api/informes', informes);
  app.route('/api/maestros', renombresMaestros);
  app.route('/api/maestros', gobiernoMaestros);
  app.route('/api/maestros', maestros);
  app.route('/api/datos', datos);
  app.route('/api/ubicaciones', ubicaciones);
  app.route('/api/posiciones', posiciones);
  app.route('/api/proveedores', proveedores);
  app.route('/api/externos', externos);
  app.route('/api/alcance', alcance);
  app.route('/api/papeles', papeles);
  app.route('/api/valoraciones', valoraciones);
  app.route('/api/externalizacion', externalizacion);
  app.route('/api/coberturas', coberturas);
  app.route('/api/almacen', almacen);
  app.route('/api', correctivo);
  app.route('/api/plan', plan);
  app.route('/api/paradas', paradas);
  app.route('/api/gamas', gamas);
  app.route('/api/costes', costes);
  app.route('/api/notificaciones', notificaciones);
  app.route('/api/adjuntos', adjuntos);
  app.route('/api/documentos', documentos);
  app.route('/api/rondas', rondas);
  app.route('/api/diagnosticos', diagnosticos);
  app.route('/api', mejora);
  app.route('/api/proyectos', proyectos);
  app.route('/api/calidad', panelCalidad);
  app.route('/api/amfes', amfes);
  app.route('/api/autoevaluaciones', autoevaluaciones);
  app.route('/api/sistema-calidad', sistemaCalidad);
  app.route('/api/tipos-no-conformidad', tiposNoConformidad);
  app.route('/api/no-conformidades', noConformidades);
  app.route('/api/auditorias-calidad', auditoriasCalidad);
  app.route('/api/controles', controles);
  app.route('/api/estudios', estudios);
  app.route('/api/instrumentos', instrumentos);
  app.route('/api', produccion);
  app.route('/api/importar', importar);
  app.route('/api/organizaciones', configuracion);
  app.route('/api/organizaciones', cierre);
  app.route('/api/organizaciones', interfaz);
  app.route('/api/organizaciones', transferencias);
  app.route('/api/organizaciones', retencion);
  app.route('/api/organizaciones', derechos);
  app.route('/api/roles', roles);
  app.route('/api/restricciones', restricciones);
  app.route('/api/organizaciones', organizaciones);
  app.route('/api/organizacion-activa', organizacionActiva);
  app.route('/api', emergencia);
  app.route('/api/soporte', soporte);
  app.route('/api/sugerencias', sugerencias);
  app.route('/api/panel', panel);
  app.route('/api/mi-panel', miPanel);
  app.route('/api/paneles', paneles);
  app.route('/api/pantallas', pantallas);
  app.route('/api/pantalla', pantalla);
  app.route('/api/busqueda', busqueda);
  app.route('/api/busquedas-guardadas', guardadas);
  app.route('/api/consola', consola);
  app.route('/api/copias', copias);
  app.route('/api/continuidad', continuidad);
  app.route('/api/version', version);
  app.route('/api/expedientes', expedientes);
  app.route('/api/observabilidad', observabilidad);
  app.route('/api/actualizaciones', actualizaciones);
  // Las operaciones en bloque cambian cada ficha con la misma API, como la persona que las pide.
  app.route(
    '/api/masivas',
    crearMasivas((r, env, ctx) => Promise.resolve(app.fetch(r, env, ctx))),
  );
  // Cada evento de una integración se hace con la ruta de siempre, como su cuenta técnica.
  app.route(
    '/api/integraciones',
    crearIntegraciones((r, env, ctx) => Promise.resolve(app.fetch(r, env, ctx))),
  );

  app.all('/api/*', notFound);
  app.onError((err, c) => {
    auditarDenegacion(err, c);
    return handleError(err, c);
  });
  return app;
}
