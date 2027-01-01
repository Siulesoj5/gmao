# ADR 0144: corregir lo apuntado sin borrarlo

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Las horas de trabajo, las medidas y la producción de un turno se podían borrar o volver a apuntar sin que quedara nada de lo anterior. De ahí salen los costes, los avisos de alarma y los indicadores.

## Decisión

- Durante los primeros quince minutos se puede deshacer lo que se acaba de apuntar, sin más. Después se corrige o se quita diciendo por qué, y queda escrito qué ponía, qué pone, quién lo cambió y cuándo.
- Lo corregido se guarda aparte. Las tablas de horas, medidas y producción siguen teniendo solo lo que vale, así que ninguna suma tiene que descartar filas.
- Quien planifica puede dar por buenas las horas de los demás, nunca las suyas. Desde entonces solo las cambia quien planifica, y al cambiarlas hay que volver a darlas por buenas. No es obligatorio para cerrar.
- Corregir una medida vuelve a mirar si hace falta una orden. Las que ya salieron de ella no se tocan: se dice cuál está abierta para que la mire una persona.
- Si la orden ya estaba terminada, sus horas de trabajo siguen a los partes. Cerrada, no se cambia nada: se añade una aclaración.

## Consecuencias

- La producción no pide motivo, porque volver a apuntar un turno es la forma normal de corregirlo. Queda escrito igual.
- En el expediente sale quién dio por buenas las horas. La huella de las órdenes ya cerradas no cambia.
