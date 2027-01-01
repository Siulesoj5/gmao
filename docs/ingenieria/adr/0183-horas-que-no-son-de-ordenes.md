# 0183. Horas que no son de ninguna orden

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Una reunión, ordenar el taller o hacer papeleo no son de ninguna máquina. O no se apuntaban, y el plan contaba con horas que no había, o se cargaban a una orden inventada y ensuciaban el historial y el coste de una máquina.

## Decisión

- Se apuntan aparte, con un tipo de una lista que se puede ampliar, el día, las horas y quién. Nunca llevan máquina ni orden, así que no entran en ningún coste ni indicador de las máquinas.
- Se pueden apuntar a varias personas a la vez y repetir varias semanas. Lo que se apunta junto se quita junto: un día o desde ese día.
- Quien planifica las apunta a cualquiera. Quien solo trabaja en las órdenes apunta y ve las suyas.
- El plan, la carga de las próximas semanas y el reparto propuesto descuentan esas horas de las que tiene cada persona. También descuentan los cursos que ya estaban apuntados en «Competencias y formación», que siguen apuntándose allí.
- Un curso de varios días reparte sus horas por igual entre los días de lunes a viernes. Sin horas puestas no descuenta nada.

## Consecuencias

- Una semana con cursos apuntados tiene desde ahora menos horas libres que antes.
- No hay aprobación: no son horas que se paguen ni se facturen desde aquí.
