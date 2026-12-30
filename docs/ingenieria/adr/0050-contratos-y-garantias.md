# 0050. Un contrato o una garantía dice qué máquinas cubre, y la orden dice si se usa

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

De una máquina solo se guardaba la fecha en que acababa su garantía, y nadie la veía al llegar una avería. Los contratos de
mantenimiento no se apuntaban en ningún sitio, así que se renovaban solos o se pagaba aparte algo que ya estaba incluido.

## Decisión

- Contratos y garantías se guardan **juntos**, porque responden a la misma pregunta: si pasa algo en esta máquina, ¿le toca a
  otro? Cada uno dice quién responde, de qué máquinas, qué cubre, qué no y hasta cuándo.
- Cómo está (en vigor, a punto de acabar, caducado, sin intervenciones) **se calcula** con las fechas y las órdenes. Solo se
  guarda lo que decide una persona: borrador, en vigor, suspendido o terminado.
- Uno que se renueva solo empieza otro periodo al día siguiente de acabar el anterior, y las intervenciones vuelven a contar.
  El programa avisa con el preaviso más 30 días, para llegar a tiempo de decir que no.
- La orden enseña lo que cubría la máquina **el día del aviso**. Quien planifica dice si lo cubre entero, en parte o si no se
  usa, y en los dos últimos casos por qué. No se obliga a decidir para poder trabajar: parar una reparación urgente por un
  papel sería peor.
- Los cambia quien lleva los costes. Los demás ven qué cubren, pero no lo que cuestan.

## Alternativas descartadas

- **Dos tablas, una para contratos y otra para garantías.** Repetirían casi todo, y la orden tendría que mirar en dos sitios.
- **Guardar el estado calculado y cambiarlo cada noche.** Estaría mal hasta que pasara la tarea.

## Consecuencias

- La fecha de garantía de la ficha de la máquina sigue valiendo, y la orden también la enseña.
- Las cuotas se ven en la lista de contratos, pero todavía no entran en los costes de mantenimiento.
- El contrato firmado se guarda, de momento, en Documentos.
