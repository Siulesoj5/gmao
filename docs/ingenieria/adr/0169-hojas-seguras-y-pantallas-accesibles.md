# 0169. Hojas de cálculo seguras y pantallas accesibles

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un texto que empieza por `=`, `+`, `-` o `@` lo toma Excel por una fórmula: quien escribe el título de un aviso podría decidir qué se ejecuta en el ordenador de quien se baja la lista (OWASP, «CSV Injection»).

Las pantallas no se habían medido contra las pautas de accesibilidad WCAG 2.2, nivel AA.

## Decisión

- Al bajar una hoja, esos textos llevan un apóstrofo delante. Los números y los teléfonos se quedan como están. Al importar, ese apóstrofo se quita, para que una hoja bajada se pueda volver a subir igual.
- Se han revisado las pantallas sin parámetros y las fichas principales con axe-core, en oscuro a 1280 píxeles y en claro a 390. Lo encontrado se corrige en su origen: el ámbar y el azul de la letra del tema claro, el tamaño de las flechas de las columnas (24 píxeles, criterio 2.5.8), la letra de lo dado de baja, que se apagaba demasiado, y los enlaces que solo se distinguían por el color.
- Una prueba calcula el contraste de las parejas de colores de la paleta en los dos temas y falla si alguna baja de 4,5 (criterio 1.4.3).

## Consecuencias

- Una revisión automática no ve todo: el orden de lectura, si los textos se entienden o el uso real con un lector de pantalla hay que mirarlos a mano.
- Las tablas que se desplazan de lado en el móvil y no tienen enlaces reciben el foco solas en Chrome y Firefox. En otros navegadores se mueven con el dedo o el ratón.
