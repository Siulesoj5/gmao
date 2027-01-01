# ADR 0147: límites que se recuerdan y medidas traídas de una hoja

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Al cambiar la alarma de un punto de medida, todo lo medido antes se juzgaba con la nueva. Y las medidas de un aparato o de otro programa había que apuntarlas una a una.

## Decisión

- Al cambiar los límites de un punto con medidas se guardan los que había, hasta qué día valieron y por qué se cambian. **Cada medida se juzga con los de su día.** Las órdenes y la tendencia usan los de ahora.
- Un punto con medidas no cambia de magnitud: se crea otro. Mezclar unidades estropearía la tendencia.
- Las medidas se traen de una hoja con la máquina, el punto, el día y el valor. Primero se mira y, si hay una fila mal, no entra ninguna.
- Si la medida trae identificador, ese punto no la admite dos veces. Sin él, se da por repetida la que tiene el mismo valor el mismo día.
- Al entrar se revisa si hace falta alguna orden, igual que al apuntarlas a mano.

## Alternativas descartadas

- **Leer directamente de un autómata o un SCADA.** El servidor no sale a la red. Un programa puede mandar las medidas por la misma ruta con una cuenta técnica.

## Consecuencias

- De los cambios de límites hechos antes de esta versión no queda rastro: sus medidas se juzgan con los de ahora.
- Una medida traída que luego se quita vuelve a entrar si se trae otra vez la misma hoja. Si solo se corrige, no.
