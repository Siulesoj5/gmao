# 0158. Áreas de calidad

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

En una fábrica, de la calidad de cada parte responde una persona distinta. Las no conformidades solo decían la máquina, así que había que acordarse de a quién le tocaba y no se podía ver qué parte da más problemas.

## Decisión

- Un área puede abarcar un sitio, un proceso o las dos cosas, y dice quién responde y desde cuándo hasta cuándo vale.
- Lo que se apunta en una máquina va al área del sitio en que está. Si ese sitio no tiene, a la del que lo contiene, y así hacia fuera. También se puede elegir a mano.
- La lleva quien diga el tipo de no conformidad. Si el tipo no dice nadie, quien responde del área.
- Un área fuera de sus fechas no se puede poner, pero lo que ya la tenía la conserva. No se borran.
- Mover una máquina o cambiar un área no toca lo apuntado antes.

## Consecuencias

- Migración 0317: una tabla vacía y una columna. Sin áreas todo sigue como antes.
- El panel de calidad enseña también en qué área se acumulan las no conformidades.
- Las áreas las cambia quien gestiona las tablas maestras.
