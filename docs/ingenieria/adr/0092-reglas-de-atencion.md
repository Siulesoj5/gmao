# 0092. Los plazos de una avería cambian con la especialidad, la máquina y lo que se espera

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

El [ADR 0036](0036-prioridad-y-plazos.md) puso unos plazos por prioridad, iguales para todo. Una espera por falta de material contaba
como retraso del taller, la criticidad de la máquina no influía, y cualquiera que planificara podía quitar un peligro declarado.

## Decisión

- Cada **especialidad** puede tener sus plazos. En lo que no los tiene valen los generales.
- La organización puede decir la prioridad que **como poco** lleva una avería de una máquina de criticidad A. Solo la sube. No cambia
  la criticidad de la máquina.
- La organización elige qué **motivos de espera paran el plazo** de resolver. Al seguir, el plazo se corre lo que ha durado la espera,
  contada igual que el plazo. Se guarda también cuándo vencía sin las esperas.
- Con un **peligro declarado** el plazo corre siempre. Una espera que empieza ya fuera de plazo no lo arregla.
- Quitar un peligro o bajar su prioridad tiene **su propio permiso**, `ordenes.quitar_peligro`. Lo traen quien administra y quien es
  responsable de mantenimiento, y se puede quitar a cada persona. Hay que escribir qué se ha comprobado.

## Alternativas descartadas

- **Parar los plazos en todas las esperas.** Bastaría con poner una orden en espera para no llegar tarde nunca.
- **Restar las esperas al consultar.** Con el horario del taller no se puede hacer en SQL. Se recalcula al seguir, al deshacer y al
  cambiar la prioridad, y repetirlo no cambia nada.

## Consecuencias

- Migración 0156: rehace `politica_plazos` con la especialidad en la clave y añade cuatro columnas. Lo que había se conserva igual.
- Mientras nadie cambie los plazos, todo funciona como antes.
- Si a una avería ya avisada le cambia la especialidad, conserva sus plazos.
