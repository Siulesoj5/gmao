# 0135. El objetivo de un indicador puede ser estar entre dos valores

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un objetivo solo podía ser llegar a un valor o no pasar de él. Hay indicadores que van mal por los dos lados: con dos a cuatro semanas de trabajo pendiente el taller va bien, con menos hay gente parada y con más se acumula.

## Decisión

- El objetivo puede ser **estar entre dos valores, los dos incluidos**, en cualquier indicador que admita objetivo.
- Con dos valores, el límite dice **cuánto se puede salir** antes de ir mal, igual por arriba que por abajo. Dentro de ese margen es un aviso.
- Un indicador propio que no mejora ni al subir ni al bajar admite objetivo, pero solo entre dos valores.
- Al cerrar el mes se guardan los dos valores, para que el resultado no cambie si después cambia el objetivo.

## Consecuencias

- Migración 0197: dos columnas nuevas. Los objetivos que había siguen igual.
- En las gráficas del panel no se dibuja la línea de un objetivo entre dos valores. Se ve en el catálogo.
