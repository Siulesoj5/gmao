# 0066. Expedientes de soporte e intervenciones técnicas de la plataforma

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

El soporte podía entrar en una organización con un acceso autorizado ([0013](0013-fundamentos-de-la-administracion.md)), pero no había
dónde pedirle ayuda ni dónde quedaba lo que se le pedía: qué pasó, en qué versión y entorno, quién lo atiende, cuánto
tarda, cómo se resolvió y si la solución sirve a otros. Tampoco había dónde apuntar el mantenimiento técnico de la
propia plataforma (renovar un certificado, revisar las copias, ajustar la base de datos), que no es una orden de trabajo
de una máquina.

## Decisión

- **Expedientes** (`expedientes`): incidencia, problema, solicitud, consulta, propuesta de mejora, seguridad, petición
  de cambio o mantenimiento técnico. Al abrirse guardan solos la versión instalada ([0064](0064-versiones-y-retirada.md))
  y el entorno de la organización; quien lo abre elige la prioridad y, si quiere, el módulo.
- **Quién ve qué.** Cada uno ve los que abrió; quien gestiona las personas de su organización ve todos los de ella;
  quien atiende (los roles de soporte y de administración de la plataforma) ve los de todas. Ver un expediente no da
  acceso a los datos de la organización: para eso sigue haciendo falta el acceso autorizado. Ni la consulta, ni las
  cuentas técnicas, ni una sesión de soporte dentro de una organización abren expedientes.
- **Plazos según la prioridad** (primera respuesta y resolución): urgente 1 h y 8 h, alta 4 h y 24 h, normal 8 h y 72 h,
  baja 24 h y 168 h. Son horas seguidas, no laborables. La primera respuesta es el primer mensaje de quien atiende (una
  nota interna no cuenta). Una tarea programada avisa una sola vez de cada plazo vencido, al asignado o, si no hay, a
  todos los que atienden.
- **Estados.** Abierto, en curso, esperando respuesta, resuelto y cerrado. Quien atiende lo lleva; quien lo abrió solo lo
  reactiva cuando se le espera, lo reabre si no está conforme con la solución o lo cierra. Para resolverlo hace falta
  la solución; en un problema, también la causa raíz. Puede apuntarse la corrección (una versión, un cambio, una orden).
  Un expediente cerrado no se mueve.
- **Seguimiento** (`expediente_entradas`): mensajes, evidencias, notas internas (solo las ve quien atiende), cambios de
  estado, asignaciones y escalados. No se cambia ni se borra (lo impiden disparadores en la base de datos).
- **Escalado por niveles** (1 a 3), con motivo y, si se sabe, el expediente de problema del que es parte. Se asigna solo
  a quien atiende. Abrir, cambiar de estado y escalar quedan en la auditoría.
- **Conocimiento.** Al resolver, quien atiende puede publicar la solución. Todos la ven en la lista de soluciones
  conocidas, sin la organización, sin quién la pidió y sin la descripción.
- **Mantenimiento técnico de la plataforma**: es un expediente de tipo mantenimiento, que solo apunta quien atiende,
  con la parte de la plataforma (infraestructura, base de datos, aplicación, seguridad, integraciones, almacenamiento,
  certificados o copias) y la clase (preventivo, correctivo, adaptativo, perfectivo, evolutivo o predictivo). Si quien
  atiende no está dentro de una organización, se apunta en la organización raíz.

## Consecuencias

- Lo que se pide al soporte y lo que hace queda en el programa, con sus plazos medidos, en lugar de en el correo.
- Los plazos son fijos por prioridad. Si un contrato pide otros, habrá que hacerlos configurables.
- No se cuentan las horas en espera de respuesta ni hay calendario laboral: un expediente en espera puede quedar fuera
  de plazo. Es deliberado para no esconder esperas largas; se puede revisar si molesta.
- Las soluciones publicadas no salen de la instalación: no se envían a la base global.
