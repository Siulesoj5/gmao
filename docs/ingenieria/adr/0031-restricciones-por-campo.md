# 0031. Restricciones por campo: ver o cambiar un dato concreto pide un permiso

- Estado: Aceptada
- Fecha: 2026-12-28

## Contexto

Los permisos dicen qué pantallas y operaciones se pueden usar, no qué datos de una ficha. Quien cambia las máquinas
cambia también su número de serie y su valor de reposición, y quien gestiona las personas ve su coste por hora. Hay
organizaciones que quieren que esos datos solo los vea o los cambie quien tenga otro permiso, sin quitar lo demás.

## Decisión

- **Unos pocos campos, en el código.** `CAMPOS_RESTRINGIBLES` dice qué campos se pueden restringir (por ahora: número
  de serie y valor de reposición de las máquinas, coste por hora de las personas) y lo que vale cada uno vacío.
- **Por organización.** `restricciones_campo` guarda, para cada organización y campo, el permiso para verlo (`ver`) y
  el permiso para cambiarlo (`cambiar`), con su motivo. Vale en la organización y en las de debajo; una de debajo
  puede poner la suya y vale la más cercana. Los permisos centrales no se usan aquí. Ponerla y quitarla queda en la
  auditoría con lo de antes y lo de después.
- **Sin verlo, no sale.** Quien no tiene el permiso para verlo recibe el campo vacío en las fichas, las listas, la
  etiqueta QR, las tablas de datos (de donde se exporta) y la búsqueda no lo usa. Para cambiarlo hay que poder verlo.
- **Sin cambiarlo, se queda como estaba.** Si llega igual a lo que se le enseñó (su valor, o vacío si no lo ve), se
  guarda lo que había; si llega otra cosa, 403, también si es el valor de verdad sin poder verlo (si no, se podría
  adivinar probando). En un alta o en una carga desde hoja solo puede llegar vacío.
- **La pantalla lo dice.** `/api/restricciones/mias` dice qué no ve y qué no cambia la persona; los formularios
  ponen «Restringido» y no dejan escribir.

## Alternativas

- **Cualquier campo de cualquier tabla.** Haría falta filtrar en cada respuesta, informe y exportación del programa;
  con una lista cerrada cada campo tiene sus pruebas y no se escapa por un sitio olvidado.
- **Quitar el campo de la respuesta.** Rompe el contrato de la API; se deja vacío, como si no estuviera rellenado.

## Consecuencias

- Cada campo nuevo que se quiera restringir se añade a la lista y a las rutas que lo enseñan o lo cambian, con su
  prueba.
- Los cálculos que usan el dato (el coste de una orden con el coste por hora) siguen saliendo: lo restringido es el
  dato, no lo que se calcula con él.
