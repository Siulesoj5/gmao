# 0100. Los avisos traídos de una hoja entran sin aprobar, todos o ninguno

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

Quien empieza a usar el programa suele tener sus averías abiertas en una hoja, y meterlas una a una lleva mucho rato.

## Decisión

- Las trae quien planifica. Primero se enseña la hoja con lo que falla en cada fila y no se guarda nada. Después entran todas las filas o ninguna.
- Hacen falta la máquina (código o nombre) y qué pasa. Lo demás es opcional.
- Entran como **avisos sin aprobar**, con sus plazos, igual que los de un operario: alguien los revisa.
- No se repite un aviso que ya está abierto con las mismas palabras en la misma máquina, así que cargar la hoja dos veces no duplica nada.
- Solo se buscan máquinas de la organización en la que se está y que la persona puede ver.
- Como mucho 100 de una vez. Quien planifica recibe un solo aviso, no uno por fila.

## Alternativas descartadas

- **Usar la carga de máquinas y repuestos ([ADR 0048](0048-importaciones-con-informe-y-conciliacion.md)).** Concilia por código, y un aviso no tiene
  código hasta que entra.
- **Traer también averías ya cerradas.** Sin sus partes, piezas y horas falsearían los indicadores.

## Consecuencias

- No cambia la base de datos.
