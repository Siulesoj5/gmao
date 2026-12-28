# 0021. Una escritura repetida se hace una sola vez

- Estado: Propuesta
- Fecha: 2026-12-28

## Contexto

En el taller la cobertura falla. Si la conexión se corta después de guardar y antes de recibir la respuesta, la
persona ve un error, vuelve a pulsar y apunta dos veces la misma salida de almacén, las mismas horas o el mismo aviso.
Lo mismo pasa con una doble pulsación o con una integración que reintenta. Las comprobaciones de cambios simultáneos
no lo evitan: para ellas son dos operaciones válidas.

## Decisión

**La pantalla pone una clave a cada escritura** en la cabecera `Idempotency-Key` y repite la misma si no llegó a saber
el resultado (conexión cortada o error 5xx) y se vuelve a enviar lo mismo en los 10 minutos siguientes. Dos pulsaciones
seguidas son un solo envío. La clave se pierde al recargar: entonces la persona ya ve si se guardó.

**El servidor la apunta antes de hacer nada**, en `claves_peticion`, con la persona y un resumen de lo pedido:

- Si es nueva, se hace. Si sale bien, se guarda la respuesta; si se rechaza (4xx), se borra la clave y se puede
  corregir y reintentar.
- Si ya acabó, se devuelve la respuesta guardada sin repetir nada.
- Si no se sabe cómo acabó (sigue en marcha, o hubo un error interno), responde 409 y pide comprobarlo. No se repite por su cuenta.
- La misma clave con otra petición es un 422.

**No se guarda nada de sesión, cuentas ni credenciales**: sus respuestas pueden llevar secretos que se enseñan una vez.
Las claves duran un día y las borra la tarea programada. La cabecera es optativa: sin ella todo sigue como estaba.

## Consecuencias

- Tres escrituras más en la base de datos por cada petición que cambia algo (apuntar, completar y borrar).
- La clave se apunta aparte de la operación. Si el Worker se cae justo entre guardar y completar la clave, el reintento
  recibe el 409: se prefiere pedir una comprobación a duplicar un movimiento de almacén.
- Tras un error interno, repetir lo mismo pide recargar y comprobar, aunque no se hubiera guardado nada.
- Las respuestas guardadas repiten durante un día datos que ya están en la base de datos. No se enseñan en Maestros.

## Alternativas descartadas

- **Desactivar el botón al pulsar**: no cubre la conexión cortada ni las integraciones.
- **Reintentar solo**: la persona no sabría que algo ha ido mal, y con la primera en marcha acabaría en el mismo 409.
- **Clave en cada tabla de negocio**: sirve para los avisos y las preventivas, que ya la tienen, pero obligaría a
  repetirlo en cada operación.
