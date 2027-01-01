# 0168. Llevarse la semana

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

El plan de la semana solo se veía en el programa. En muchos talleres se cuelga en el tablón o cada uno lo quiere en su móvil.

## Decisión

- Una hoja con la semana, por persona y por día, que se imprime con una casilla para marcar lo hecho.
- La misma semana se baja en una hoja de cálculo, con los días que lleva abierta cada orden, de qué semana y persona es, si está acordada, la hora a la que se sacó y la zona horaria.
- Y en un archivo de calendario (RFC 5545). Cada orden ocupa el día entero, porque se programan por días, y lleva siempre el mismo identificador, para que al abrirlo otra vez sustituya a la anterior en los calendarios que lo respetan.
- El archivo se baja a mano. No hay una dirección pública a la que suscribirse, porque enseñaría el plan a quien la tuviera.

## Consecuencias

- No lleva migración ni cambia el servidor.
- Lo que se lleva es una foto: si el plan cambia, hay que sacarla otra vez.
