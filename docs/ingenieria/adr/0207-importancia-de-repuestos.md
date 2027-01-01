# 0207. Cuánto importa cada repuesto

- Estado: aceptada
- Fecha: 2027-01-02

## Contexto

Un repuesto se marcaba como crítico a mano, sin decir por qué ni en qué máquina. El mismo puede parar una y dar igual en otra.

## Decisión

- Se mira en cada máquina en la que va: qué pasa si falla, si puede hacer daño a alguien, si hay un apaño y cuánto tarda en llegar uno nuevo.
- La importancia sale de una regla propia. Con peligro es alta; si la máquina sigue igual, baja. En lo demás se cuentan tres agravantes (máquina A, sin apaño, tarda semanas o más): con dos o tres es alta si la máquina se para y media si va peor; con menos, media y baja.
- La del repuesto es la más alta de sus máquinas, también contando las que quien mira no ve, de las que solo se dice cuántas son.
- Un técnico la propone y quien lleva el almacén la da por buena. Cada vez que se mira se guarda entera y las de antes quedan.
- Hay que volver a mirarla a los 6 meses si es alta, a los 12 si es media y a los 24 si es baja. Se avisa una vez al mes.
- Con importancia alta se recomienda marcar el repuesto como crítico y tener siempre lo que lleva la máquina que más lleva de él. La ficha no cambia hasta que una persona lo decide.

## Consecuencias

- El stock crítico, los recuentos y los avisos siguen usando la marca y la cantidad de la ficha.
