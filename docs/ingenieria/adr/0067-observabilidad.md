# 0067. Observabilidad: métricas, umbrales y alertas

- Estado: Aceptada
- Fecha: 2026-12-31

## Contexto

Había piezas sueltas para saber cómo va la instalación: el registro de las tareas automáticas
([0023](0023-registro-de-tareas-automaticas.md)), el aviso de las copias ([0061](0061-aviso-de-copias-y-entorno.md)),
los eventos de las integraciones ([0046](0046-integraciones.md)) y los registros de Cloudflare. Pero no se medían las
peticiones (cuántas, cuántas fallan, cuánto tardan), no había umbrales que se pudieran cambiar ni un historial de lo que
se avisó, y no había forma de comprobar que una alerta llega a quien tiene que llegar.

## Decisión

- **Métricas de las peticiones** (`metricas_peticiones`). Un intermediario cuenta cada petición de la API en su hora (UTC)
  y su grupo de rutas: peticiones, fallos del servidor (5xx), rechazadas (4xx), lentas (más de 1 s), tiempo total y la
  más lenta. El grupo sale de la ruta registrada que atendió la petición, no de la dirección pedida: una ruta que no existe
  cuenta como «sin ruta», y el número de grupos no crece con lo que pida nadie. No se guarda quién, ni de qué
  organización, ni qué datos. Se escribe después de responder y, si falla, la petición no falla. Se guardan 30 días.
- **Trazas**: cada respuesta lleva el identificador de la petición en la cabecera `x-correlacion`. Es el mismo que queda
  en la auditoría y en el registro de un fallo del servidor, así que con él se encuentra lo que pasó.
- **Métricas de la instalación**, calculadas al pedirlas:
  - disponibilidad: peticiones sin fallo del servidor en 24 h;
  - fallos del servidor, tiempo medio y peticiones lentas, en la hora en curso y la anterior;
  - tamaño de la base de datos, según la propia D1;
  - tareas automáticas con error en 24 h;
  - eventos de integraciones con error en 24 h;
  - horas desde la última copia buena de producción;
  - antigüedad de la credencial técnica vigente más antigua.
- **Umbrales** de aviso y crítico para cada métrica, con valores por defecto en el código. Se pueden cambiar, apagar y
  dar a un responsable (`umbrales_observabilidad`). Tienen que tener sentido: el crítico, más allá del aviso, y un
  porcentaje, no más de 100. En la disponibilidad se avisa al bajar del umbral; en las demás, al llegar a él. Los
  valores por defecto del tamaño de la base (8000 y 9500 MB) se calculan sobre los 10 GB que admite D1 por base en el
  plan de pago ([límites de D1](https://developers.cloudflare.com/d1/platform/limits/)). Con el plan gratuito
  (500 MB) hay que bajarlos.
- **Alertas.** La tarea programada `observabilidad` mide cada hora y avisa una vez por hora, métrica y nivel. Avisa al
  responsable o, si no hay, a quien gestiona los ajustes de la organización central. El texto solo lleva la métrica, el
  valor y el umbral: ni secretos, ni personas, ni organizaciones. Cada alerta queda en `alertas_observabilidad`, que no se
  cambia ni se borra. Ahí está el diagnóstico histórico.
- **Alerta de prueba**: quien administra la instalación la manda al responsable de una métrica. Responde a cuántas
  personas llegó y queda en el historial y en la auditoría.
- **Quién la ve**: la observabilidad es de la instalación entera. La ven quien atiende la plataforma (soporte y
  administración de la plataforma) y quien gestiona los ajustes de la organización central. Cambian los umbrales y
  mandan pruebas la administración de la plataforma y quien gestiona los ajustes de la central.

## Consecuencias

- Cada petición cuesta una escritura más en D1. Para el volumen de un GMAO cabe de sobra en lo que incluye el plan.
  Si llegara a pesar, se puede juntar en memoria y escribir cada minuto, a cambio de perder lo del último minuto.
- Se mide desde dentro: si la instalación entera cae, no puede avisar de ello. Para eso hace falta una comprobación
  externa de `/api/salud`, que no se incluye.
- Los certificados del dominio los renueva Cloudflare y no se ven desde el servidor. Se mide en su lugar lo que sí
  caduca por descuido: las credenciales técnicas sin cambiar.
- La «hora» de las métricas de una hora es la hora en curso y la anterior. Así una alerta no depende de cuántos minutos
  van de la hora.
