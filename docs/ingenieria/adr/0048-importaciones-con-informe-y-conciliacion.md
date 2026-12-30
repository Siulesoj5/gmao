# 0048. Importaciones con informe previo y conciliación

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

La carga desde una hoja de cálculo ya comprobaba cada fila con las reglas del formulario y creaba todas o ninguna.
Pero el informe mezclaba los problemas, no quedaba constancia de qué se había cargado ni de dónde salía cada ficha, y
nadie comprobaba después que lo creado estaba.

## Decisión

- **Simulación con informe previo.** Comprobar (`validar: true`) no crea nada ni guarda la carga. Cada problema dice
  su clase: **dato** (un valor no válido), **duplicado** (el código se repite en la hoja o ya existe) o **referencia**
  (una ubicación, clase, familia o proveedor que no existe). El informe trae el recuento de cada clase.
- **Consolidar** solo se puede sin ningún problema y en un solo lote: las fichas, la importación y de qué fila salió
  cada código entran juntas o no entra nada. Queda en la auditoría.
- **Conciliación posterior.** Después de consolidar se vuelve a buscar cada código creado. La respuesta y el historial
  dicen cuántas se esperaban, cuántas se encuentran y cuáles faltan.
- **Historial** de las cargas de la organización, con archivo, filas, creadas, conciliación y quién la hizo.

## Consecuencias

- Una carga no se deshace sola: las fichas creadas se corrigen o se dan de baja como cualquier otra, y la importación
  dice de dónde salió cada una.
- El mismo esquema servirá para cargas de otros datos y para la migración desde otros programas.
