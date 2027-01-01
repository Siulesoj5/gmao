# ADR 0139: qué es cada sitio y los números de una máquina en otros sitios

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Las ubicaciones se llamaban nave, zona o puesto según lo profundas que estuvieran, aunque fueran otra cosa. Y una máquina que tiene otro número en el programa de la empresa o en el inventario no se podía encontrar por él.

## Decisión

- Una ubicación puede decir qué es: centro, edificio, planta, zona, línea, célula, instalación o puesto. Cada organización añade las suyas.
- Cada clase tiene un nivel, de fuera adentro. Un sitio no va dentro de otro de más adentro; dos del mismo nivel, sí. Se mira hacia arriba y hacia abajo, saltando los que no dicen qué son.
- Decirlo no es obligatorio. Lo que había se queda sin clase y se sigue llamando como antes.
- Una clase que se deja de usar no desaparece de los sitios que la tienen.
- `activo_externos` guarda los números de una máquina en otros sitios, con de qué son y de dónde. El buscador los mira. El mismo número del mismo origen no vale para dos máquinas de la organización, salvo los del fabricante, que se repiten entre marcas.
- El código de la máquina y su QR no cambian.

## Consecuencias

- Las clases propias se copian al entorno de prueba. Los números de otros sitios no, porque allí no valen.
- Con esta migración empieza la numeración en 0300: la anterior se había acabado.
