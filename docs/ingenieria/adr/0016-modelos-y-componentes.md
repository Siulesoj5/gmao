# 0016. Modelos de máquina y componentes montados

- Estado: Aceptada
- Fecha: 2026-12-22

## Contexto

El modelo de una máquina era un texto suelto, así que dos máquinas iguales se rellenaban dos veces. Y no se sabía qué
pieza llevaba cada máquina ni desde cuándo: solo se contaban averías por elemento, y una vida empezaba de cero aunque
la reparación hubiera sido un ajuste.

## Decisión

- **Modelos** (`modelos_maquina`): catálogo común a la instalación con clase, datos técnicos, repuestos y planes. Una
  máquina nueva los copia. Después son suyos: cambiar los planes del modelo no cambia los de las máquinas, que pueden
  estar ya ajustados. Un botón de su ficha trae lo que le falte. El fabricante y el nombre sí se cambian en todas.
- **Componentes** (`componentes`): cada pieza montada con su fecha y lo que marcaba el contador de la máquina, y al
  quitarla, cuándo y por qué. Horas de la pieza = horas de la máquina al quitarla (o ahora) − al montarla + las que ya
  traía. Solo si se quitó por fallo la vida es completa; en los demás casos es un dato censurado (IEC 61649:2008).
- **Tipo de reparación**: obligatorio al cerrar una avería. Si es «Sustituir» se puede decir qué pieza se quitó, y el
  programa la da por quitada y monta otra igual. El código `SUS` no se puede borrar ni dar de baja.
- **Datos técnicos** de rodamientos (ISO 281:2007) y husillos de bolas (ISO 3408), en tablas aparte de los repuestos,
  con las magnitudes del catálogo del fabricante. Las frecuencias de defecto se calculan al leerlos (Randall y Antoni,
  «Rolling element bearing diagnostics — A tutorial», MSSP 25, 2011) y no se guardan.
- El número de serie de una pieza no sale del programa.

## Alternativas

- Que las máquinas lean los planes del modelo sin copiarlos: un cambio en el modelo movería fechas y trabajos de todas
  las máquinas sin que nadie lo revisara en cada una.
- Deducir las piezas montadas de las salidas de almacén: una salida no dice en qué posición se montó ni qué se quitó.
- Datos técnicos como campos libres del repuesto: no se podrían validar ni usar en un cálculo.

## Consecuencias

- Todavía **no se calcula la vida** en horas (L10) ni un ajuste de Weibull: faltan las cargas de trabajo y un número de
  fallos suficiente. Quedan guardados los datos para hacerlo.
- Las averías cerradas antes de este cambio no tienen tipo de reparación.
- Las tablas nuevas también se ven en Maestros (ver 0015).
