# 0080. Lo de calidad lleva sus fotos y certificados, y muchas medidas se apuntan con una hoja

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Las fotos y los PDF solo se podían guardar en las máquinas, las órdenes y los documentos. El certificado de una calibración o la foto de
una pieza mala acababan en otro sitio. Y un control de 50 piezas con 6 cotas eran 300 medidas escritas a mano.

## Decisión

- Se pueden guardar archivos en los **controles, las no conformidades, las auditorías y cada calibración**. Los ve quien ve la ficha. En una
  auditoría los añade también quien la hace.
- Cuando la ficha se cierra, se decide o se anula, sus archivos **ni se añaden ni se quitan**, tampoco los propios: son la prueba de lo que
  se decidió.
- Cuentan para el espacio de la organización y van en la copia de cada una, como los demás.
- Las medidas de un control se pueden traer de una **hoja (CSV o Excel)**. La hoja se baja ya con las piezas, lo que se mide y la unidad.
- La hoja se revisa entera antes de guardar. Si una fila está mal, se dice cuál y por qué, y no se guarda ninguna.
- La **unidad es obligatoria** y tiene que ser la del plan. No se convierte: 25 en pulgadas no son 25 mm mal escritos.
- Lo que no se rellena sigue pendiente. Nunca cuenta como cero.
- Desde la hoja no se corrige lo ya apuntado, porque corregir pide decir por qué.

## Alternativas descartadas

- **Guardar las filas buenas y dejar las malas.** Nadie sabría qué falta sin volver a mirar la hoja.
- **Otra tabla para los archivos de calidad.** La que hay ya sirve para cualquier ficha.

## Consecuencias

- No cambia nada en la base de datos.
- El servidor comprueba de nuevo cada medida: la hoja se lee en el navegador y no se guarda.
- Con más de 500 medidas se mandan en varias veces. Si se corta a medias, se sube la misma hoja otra vez y lo ya guardado se salta.
