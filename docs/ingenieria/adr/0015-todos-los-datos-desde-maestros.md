# 0015. Todos los datos del programa se ven desde Maestros

- Estado: Aceptada
- Fecha: 2026-12-22

## Contexto

Maestros enseñaba quince tablas de códigos. El resto de la base de datos (máquinas, órdenes, personas, almacén…) solo
se veía en la pantalla de cada cosa, y no había un sitio donde ver todo lo que el programa guarda. Quien lo usa pide
que toda la base de datos esté en Maestros, sin que nadie vea más de lo que permiten sus permisos.

## Decisión

- Maestros enseña **todas** las tablas. Las listas de códigos, las ubicaciones y los almacenes se cambian allí mismo;
  las demás se consultan, se buscan y se exportan, y cada fila abre su ficha. Es el mismo registro, no una copia: lo
  que se cambia en la ficha se ve en Maestros y al revés.
- Cada tabla se describe en `apps/server/src/features/datos/domain/definiciones.ts`: con qué permiso y qué módulo se
  ve, qué filas, qué columnas y dónde se cambia. De la petición solo llegan el nombre de la tabla, la búsqueda y la
  página; el SQL está escrito en el código.
- Hay columnas con su propio permiso (los costes de una orden piden `costes.ver`) y solo se busca en las que la persona
  ve. De una sugerencia anónima no se dice quién la envió. De los avisos, solo los propios.
- Tres tablas no se enseñan a nadie: las sesiones, los intentos fallidos de entrar y las credenciales de las cuentas
  técnicas. Tampoco las contraseñas ni los códigos de las invitaciones.
- Una prueba compara el esquema de la base de datos con estas definiciones, tabla a tabla y columna a columna: si se
  añade algo y no se pone en Maestros (o en la lista de lo que no se enseña, con su motivo), falla.

## Alternativas

- Cambiar cualquier celda desde Maestros: se saltaría las reglas de cada cosa (por ejemplo, los pasos de una orden o
  las existencias, que son la suma de sus movimientos) o habría que escribirlas dos veces.
- Leer el esquema y enseñar todo automáticamente: una columna secreta nueva saldría sin que nadie lo decidiera.

## Consecuencias

- Una tabla o columna nueva obliga a decidir quién la ve.
- La página de Maestros sigue siendo de quien tiene `maestros.gestionar` o `catalogos.gestionar`. La API contesta a
  cada persona según sus permisos.
