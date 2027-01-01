# ADR 0143: con qué aparato se ha medido en las órdenes

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Las medidas de los puntos de medida y de los controles de calidad ya decían con qué aparato se tomaron; las del checklist de una orden, no. Y cuando se veía que un aparato medía mal, solo quedaban en duda las de los puntos de medida.

## Decisión

- Una medida del checklist puede llevar su aparato. Se ofrecen los que miden en esa unidad, porque el paso de la gama dice la unidad y no la magnitud. No deja elegir uno que ese día no valía.
- La gama puede exigirlo en los pasos que lo merezcan. Por defecto no se pide: muchas medidas salen del sensor de la propia máquina. Si la organización no usa los aparatos de medida, no se exige.
- Cuando un aparato resulta que medía mal, queda en duda todo lo que se midió con él desde la última vez que salió bien: puntos de medida, órdenes y controles de calidad. Se miran una a una, como antes.
- Si el paso se vuelve a medir, la duda se cierra sola y se conserva que la hubo.

## Consecuencias

- En el expediente de la orden sale el aparato. La huella de las órdenes cerradas antes de este cambio sigue siendo la misma: el dato nuevo solo entra si se ha rellenado.
- De una medida de un control solo cuenta la que vale, no las que ya se corrigieron.
