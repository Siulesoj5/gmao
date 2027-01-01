# 0175. Cambiar máquinas desde una hoja y dar de alta otra igual

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Cargar una hoja solo servía para crear máquinas. Completar cien fichas con el fabricante o el número de serie obligaba a abrirlas una a una, y dar de alta cuatro tornos iguales, a escribir lo mismo cuatro veces.

## Decisión

- Con «Cambiar también las que ya están», la fila de una máquina que existe cambia lo que trae escrito. Se busca por su código, nunca por el nombre. Una celda vacía no borra nada: para borrar un dato se va a su ficha.
- Valen las reglas de la ficha: campos restringidos, número de serie repetido, criticidad evaluada y datos que salen del modelo. Primero se simula y se dice qué cambia en cada una; entran todas o ninguna.
- Cada máquina guarda en su historial lo de antes, lo de después y de qué archivo viene. Como mucho cambian 200 con cada hoja.
- «Otra como esta» abre el alta con los datos comunes. Lo que es solo suyo (código, número de serie, fechas, garantía, quién responde) se queda en blanco.

## Consecuencias

- Sin activarlo, un código repetido sigue siendo un error, como antes.
- Las horas, las medidas y el historial no se copian ni se cambian desde una hoja.
