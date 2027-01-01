# 0164. Qué le falta a la ficha de una máquina

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un hueco en la ficha podía ser un dato que nadie ha mirado o uno que no hay manera de saber. No se distinguían, y cada persona volvía a buscar lo mismo. De una máquina alquilada o cedida se sabía que no era de la empresa, pero no hasta cuándo ni quién tiene que mantenerla. Las fotos salían todas juntas, sin una que la representara.

## Decisión

- La ficha dice qué datos le faltan. De cada uno se puede decir que no se sabe o que no hace falta, y deja de salir como pendiente. Si luego se rellena, vale lo relleno.
- Se puede dar por comprobada, y queda quién y cuándo.
- De lo que no es de la empresa se apunta hasta cuándo se tiene y qué se ha acordado de su mantenimiento. Un mes antes se avisa a quien la mantiene o, si no hay nadie, a quien puede cambiar máquinas.
- Una de sus fotos puede ser la principal y sale arriba en la ficha. Si se borra, la ficha vuelve al dibujo.
- Un dato restringido no sale en la lista a quien no lo puede ver, tampoco para decir si falta.

## Consecuencias

- Migración 0323: dos columnas vacías y una tabla vacía.
- Los datos técnicos de cada clase siguen con su propia lista de lo que falta.
