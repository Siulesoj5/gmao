# 0054. Si se puede medir con un aparato se calcula de lo comprobado

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

El almacén guarda los instrumentos como artículos, con una fecha de próxima calibración puesta a mano. No se sabía qué aparato
concreto se usó en cada medida ni qué hacer si al calibrarlo salía que medía mal.

## Decisión

- Cada **aparato físico** tiene su ficha. Puede enlazarse con el artículo del almacén, que sigue contando existencias.
- **Calibración, comprobación y ajuste** se apuntan por separado. Una comprobación que sale bien no alarga el plazo; después de
  un ajuste hay que calibrar.
- **Si se puede usar no se pone a mano**: se calcula para cada día a partir de lo que consta. Lo mal apuntado se anula con su
  motivo y no se borra.
- La decisión se toma punto a punto con una de estas dos reglas, elegida en la ficha:
  - **simple**: vale si el error de indicación no pasa del máximo permitido (ILAC-G8:09/2019, 4.2.1);
  - **con banda de guarda** w = U: vale si el error más la incertidumbre expandida no pasa, no vale si el error menos la
    incertidumbre pasa, y en medio **no se puede decidir** (JCGM 106:2012, 8.3; ILAC-G8:09/2019, 4.2.2 y 4.2.3).
- Cada calibración guarda el límite y la regla con los que se decidió. Si cambian en la ficha, hay que volver a calibrar.
- Se guarda lo que marcaba **antes y después** de ajustarlo. Si llegó midiendo mal, las medidas tomadas con él desde la última
  vez que salió bien quedan **en duda** y se miran una a una. No se invalidan solas.
- Al apuntar una medida se puede decir con qué se tomó. No deja elegir un aparato que ese día no valía.

## Alternativas descartadas

- **Usar el artículo del almacén como aparato.** Un artículo puede ser cinco micrómetros iguales, cada uno con su error.
- **Obligar a decir el aparato.** Muchas medidas salen del propio sensor de la máquina.

## Consecuencias

- La fecha de calibración del artículo sigue ahí para quien no lleve fichas.
- El certificado se apunta con su número y su archivo se adjunta a la calibración.
- Las medidas hechas dentro de una orden también pueden llevar aparato desde la [0143](0143-con-que-se-ha-medido.md).
