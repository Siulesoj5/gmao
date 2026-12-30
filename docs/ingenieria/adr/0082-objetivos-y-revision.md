# 0082. Los objetivos se miden solos y la dirección repasa con las cifras delante

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

La **ISO 9001:2015** pide objetivos de calidad que se puedan medir, con quién, cómo y para cuándo (6.2), y que la dirección revise el
sistema cada cierto tiempo con unos datos de entrada y deje por escrito lo que decide (9.3). El [ADR 0081](0081-sistema-de-calidad.md)
lo dejó pendiente.

## Decisión

- **Cada objetivo va unido a un indicador** de los que ya hay. Nadie escribe cómo va: se mide con los últimos 3 o 12 meses.
- Al terminarlo, si se ha llegado o no lo dice el indicador, y ese valor se guarda. Sin datos no se puede terminar, solo retirar. Si no se
  llegó o se retira hay que decir por qué. Cambiar la meta o el plazo queda en el registro de actividad.
- **La revisión** trae las cifras del periodo ya puestas: no conformidades, auditorías, controles, acciones, riesgos, proveedores y
  objetivos, y lo que se decidió la vez anterior. La persona apunta los cambios, los clientes, los recursos, las mejoras y las decisiones.
- Mientras se prepara, las cifras son las del momento. **Al cerrarla se guardan**, y ya no cambian. Para cerrarla hay que decir quién ha
  estado y qué se ha decidido. Volver a abrirla pide un motivo, queda en el registro y borra las cifras guardadas.
- Los encargos son acciones de las de siempre, unidas a la revisión.
- Los objetivos de costes no enseñan su cifra a quien no puede ver los costes, tampoco dentro de una revisión cerrada.
- Se avisa del objetivo con el plazo pasado y de la revisión sin cerrar. En lo pendiente sale también cuándo toca la siguiente.

## Alternativas descartadas

- **Usar las metas de Indicadores.** Una meta es el límite normal de cada mes; un objetivo tiene plazo, responsable y final.
- **Escribir el valor a mano.** Sería fácil de olvidar y de discutir.

## Consecuencias

- Solo hay objetivos de lo que mide algún indicador.
- Migración 0096: dos tablas nuevas y una columna en las acciones, sin tocar los datos que ya hay.
