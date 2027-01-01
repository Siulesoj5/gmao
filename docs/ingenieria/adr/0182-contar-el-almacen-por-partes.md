# 0182. Contar el almacén por partes

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Se podía contar un almacén entero o por zonas, en un recuento suelto o en un inventario de varios días. Contarlo todo una vez al año encuentra tarde los errores, y cuenta igual un tornillo que el repuesto de una máquina crítica.

## Decisión

- Cada organización dice cada cuántos días se cuentan los repuestos críticos, los de cada clase ABC y los demás. Vacío: ese grupo no se cuenta por partes. Nace sin nada puesto.
- Un repuesto está en un solo grupo: el de los críticos, si se cuentan aparte, o el de su clase en la última clasificación guardada, con los cambios hechos a mano.
- Toca contarlo si nunca se ha contado en ese almacén o si han pasado esos días. Vale cualquier recuento cerrado, también el de un inventario. Solo entra lo que tiene existencias.
- «Contar lo que toca» abre un recuento normal con esos repuestos, primero lo crítico y lo que lleva más sin contar. Se cierra y se ajusta como los demás.
- La exactitud de cada grupo es cuántas veces coincidía lo contado en el último año. Una vez por semana se avisa a quien lleva el almacén de cuántos toca contar.

## Consecuencias

- Para los solapes cuenta como un recuento del almacén entero: mientras esté abierto no se abre otro allí, y al revés. Así nada se cuenta dos veces a la vez.
- No se guarda un calendario: lo que toca se calcula al mirar. Si se cambia la clasificación o los días, cambia en el momento.
