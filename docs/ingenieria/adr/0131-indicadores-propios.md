# 0131. Indicadores propios

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

El catálogo de indicadores es el del programa ([ADR 0055](0055-indicadores.md)). Cada organización tiene además los suyos: horas de trabajo por avería, coste por orden, una disponibilidad que cuente otra cosa. Hasta ahora se hacían fuera, en una hoja.

## Decisión

- Una organización hace sus indicadores con **cifras que ya saca el programa** (horas de uso, averías, coste…), números, las cuatro operaciones, paréntesis y `si`, `min`, `max` y `abs`. Los del programa no se cambian: se puede partir de su cuenta para hacer otro.
- La cuenta se lee a un árbol y se calcula recorriéndolo. No se ejecuta como código ni llega a la base de datos. Tiene un largo y una profundidad máximos.
- **Se comprueban las medidas**: no se puede sumar horas con euros, y la unidad del resultado sale sola. En tanto por ciento solo puede ir lo que no tiene unidad.
- **Se hacen con cifras, no con otros indicadores.** Así no se promedian porcentajes ni puede haber una cuenta que dependa de sí misma.
- Dividir entre cero o no tener el dato no es cero: no se puede calcular. Si falta parte, se calcula y se dice qué falta.
- Se puede probar con los datos reales antes de guardar. Al publicar queda con número de versión, quién y por qué. Una cuenta publicada no se cambia: se publica otra. Solo las publicadas salen en el catálogo, en los informes y en los meses cerrados, que guardan con cuál se calcularon.
- Si el indicador tiene a alguien que lo revisa, solo esa persona publica.
- Para verlo hacen falta los permisos y los módulos de todas las cifras que usa o ha usado.
- Se descargan y se traen en un archivo con número de esquema. Al traerlos se ve antes qué hay y cuál no se entiende, y entran como borradores, sin personas ni permisos.
- Como mucho 30 por organización, porque se calculan todos a la vez.

## Consecuencias

- Una cifra nueva hay que añadirla en `indicadores/domain/cifras.ts` y darle valor en `infra/medir.ts`.
- El cierre de mes guarda todos los indicadores en una sola sentencia.
- Los objetivos de calidad siguen midiéndose solo con los del programa.
