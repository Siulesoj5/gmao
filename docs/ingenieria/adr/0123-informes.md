# 0123. Informes a medida

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Había un informe mensual que se calcula al abrirlo. Si después se corregía una orden, el informe ya no decía lo que se entregó, y no constaba quién lo había dado por bueno.

## Decisión

- Una plantilla dice qué apartados lleva un informe, en qué orden, cada cuánto se hace, a quién se avisa y si se prepara solo. Cambiarla sube su versión y no toca los informes hechos.
- Al preparar un informe se calculan sus cifras y se guardan con él. No cambian aunque cambien los datos.
- Las cifras las pone el programa. Los comentarios y las conclusiones los escriben personas, y llevan su nombre y su fecha.
- Un informe pasa de borrador a «por aprobar» y a aprobado. Si la organización pide que valide otra persona, no lo aprueba quien lo preparó.
- Uno aprobado no se cambia. Si algo estaba mal se rectifica: se calcula otra revisión con su motivo, y el de antes sigue valiendo hasta que se aprueba la nueva.
- Los que se preparan solos quedan en borrador. Se hacen una vez por periodo, cuando ha acabado, y no los de antes de pedirlo.
- El aviso lleva a la página del informe, no lleva el informe. Cada apartado se enseña a quien puede ver eso mismo en su sitio, y se mira cada vez que se abre.

## Consecuencias

- Solo los ve quien ve todas las máquinas de la organización: las cifras son de todas.
- No se mandan por correo: el programa no tiene correo de salida.
- El almacén y las acciones de mejora salen como estaban al preparar el informe, no al acabar el periodo.
- Se guarda en PDF con la impresión del navegador y se descarga en una hoja de cálculo.
