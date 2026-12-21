# 0011. Planificación y planta sin servicios externos

- Estado: Aceptada
- Fecha: 2026-12-19

## Contexto

Pensando como jefe de planta faltaban: plan semanal y carga de trabajo, gamas con checklist, seguridad (consignación
y permisos), varias personas por orden, costes frente a presupuesto, avisos, fotos y documentos, inspecciones
obligatorias, rondas de medida, análisis de causa raíz, OEE, informe mensual y carga desde Excel. La aplicación la
instala cada taller en su cuenta de Cloudflare (ADR 0003) y no debe depender de más servicios ni bibliotecas.

## Decisión

- Fotos y PDF se guardan en D1, como BLOB, con un máximo de 1,5 MB por archivo. En el navegador las fotos se
  reducen a 1600 px en JPEG antes de subirlas. Se comprueba el tipo por los primeros bytes, no por el nombre.
- Avisos dentro del programa (tabla `notificaciones`, campana con aviso cada minuto) y, si la persona lo permite,
  notificación del navegador mientras la pestaña está abierta. No hay correo ni notificaciones push.
- El .xlsx se lee en el navegador sin bibliotecas: es un ZIP con XML (ISO/IEC 29500) y se descomprime con
  `DecompressionStream`. El servidor valida todas las filas y solo crea si están todas bien.
- Las periodicidades de las inspecciones obligatorias son orientativas (REBT, RD 842/2002, ITC-BT-05; RD 513/2017;
  RD 809/2021; RD 1215/1997) y el responsable las ajusta: dependen de la instalación y de su clasificación.
- Cartera de trabajo en semanas del equipo; lo habitual son 2 a 4 semanas (Palmer, _Maintenance Planning and
  Scheduling Handbook_, 4.ª ed., 2019). Las órdenes sin horas estimadas no cuentan.
- OEE = disponibilidad × rendimiento × calidad (ISO 22400-2:2014), sumando tiempos y piezas antes de dividir.
- Los costes de una orden cuentan en el mes en que se terminó: mano de obra (partes de horas × coste por hora de
  la persona), repuestos al precio medio, otros materiales y servicios externos.

## Alternativas

- Archivos en R2: más espacio, pero es otro servicio que configurar en cada instalación; se puede pasar a R2 si un
  taller necesita archivos grandes.
- Correo o push para los avisos: piden un servicio de correo o claves VAPID y un service worker; se deja para más
  adelante.
- Una biblioteca para leer Excel (SheetJS o similares): añade un peso grande y dependencias a la pantalla, que hoy
  no tiene ninguna en tiempo de ejecución.

## Consecuencias

La base de datos crece con los archivos; con 1,5 MB por archivo y el límite de D1 conviene vigilar el tamaño si se
suben muchas fotos. Los cálculos nuevos (carga, costes, OEE, NIF, contador de horas, informe) están en `domain/` o
en funciones puras de la pantalla y tienen pruebas con valores comprobados a mano.
