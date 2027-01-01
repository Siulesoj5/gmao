# 0028. Las horas de una máquina se corrigen sin borrar y sobreviven a su cuentahoras

- Estado: aceptada
- Fecha: 2026-12-28

## Contexto

Las horas de uso marcan los planes por horas, el MTBF y lo que dura cada pieza. Un cero de más al teclear no se podía
arreglar, y al poner un cuentahoras nuevo ya no se podía apuntar por lectura, porque marcaba menos que antes.

## Decisión

- Una corrección es otro apunte del mismo día con la diferencia, que dice a cuál corrige y por qué. El original se conserva.
  Todo lo que suma horas (indicadores, piezas) sale bien sin saber que hubo una corrección.
- Las horas de la máquina son lo que marca su cuentahoras más un **desfase**. Al cambiarlo se dice lo que marcaba el viejo y
  lo que marca el nuevo, y se calcula el desfase: las horas de la máquina siguen.
- El cambio de cuentahoras sale en la vida de la máquina ([ADR 0026](0026-vida-de-las-maquinas.md)).
- Una corrección no puede dejar la máquina con menos horas que las de una pieza al montarla o quitarla.
- Si dos personas apuntan a la vez lo que marca, la segunda recibe un aviso en vez de sumar dos veces.

## Alternativas descartadas

- **Editar o borrar el apunte.** No quedaría rastro de lo que había.
- **Una lista de cuentahoras por máquina.** De momento cada máquina tiene uno. Los de ciclos o kilómetros llegaron con la [0145](0145-contadores.md).

## Consecuencias

- Al corregir se avisa de cuántos planes por horas tiene la máquina, porque cambia cuándo tocan. Las órdenes ya hechas y las
  horas que apuntaron no se tocan.
