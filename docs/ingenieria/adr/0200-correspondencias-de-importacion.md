# 0200. Correspondencias para migrar desde otro programa

- Estado: Aceptada
- Fecha: 2026-12-31

## Contexto

La carga desde una hoja ([0048](0048-importaciones-con-informe-y-conciliacion.md)) pide nuestros títulos de columna y
nuestros valores. Quien viene de otro GMAO, de un ERP o de una base de datos tiene una exportación con sus propios
títulos («Nº Equipo», «Denominación») y sus propios valores («Alta» en vez de «A»). Rehacer esa exportación a mano en
cada carga es lento y da errores, y un programa que migre por la API tendría que traducir cada fila por su cuenta.

## Decisión

- **Correspondencia guardada por organización** (`correspondencias_importacion`), para máquinas o para repuestos:
  - `columnas`: qué columna de origen es qué campo de la carga. Dos columnas no pueden ir al mismo campo.
  - `valores`: por campo, qué valor de origen es qué valor de aquí. Se compara sin tildes, mayúsculas ni signos.
  - `fijos`: qué poner en un campo cuando la fila no lo trae, por ejemplo la ubicación. El código no puede ser fijo.
- **Se aplica en el servidor, antes de validar.** Las cargas de `/api/importar` aceptan `correspondencia_id`. La
  pantalla manda la hoja con sus títulos tal cual, y un programa que migre por la API manda sus filas como las
  exporta. Después todo sigue igual: simulación, informe previo, todas o ninguna, conciliación.
- **El informe dice qué columnas no se han usado**, para que no se pierda un dato sin querer.
- **Trazabilidad**: cada carga guarda con qué correspondencia se hizo. Crearla, cambiarla y retirarla queda en la
  auditoría.
- **Sin pisar cambios**: cambiar una correspondencia exige la versión que se leyó. Si otra persona la ha cambiado
  entretanto, se responde con un conflicto.
- **Retirar, no borrar.** Una correspondencia retirada deja de ofrecerse, pero se conserva para el historial.
- **Permisos**: las de máquinas, quien edita máquinas; las de repuestos, quien gestiona el almacén. Cada organización
  ve y usa solo las suyas.

## Consecuencias

- Una migración se prepara una vez: se sube una exportación de prueba, se ajusta la correspondencia hasta que la
  simulación sale limpia y se repite con los datos de verdad.
- No hay conectores que lean directamente de otro programa: el servidor no sale a la red. Se migra con su exportación
  (CSV o Excel) o llamando a la API con una cuenta técnica.
- Las transformaciones son de valor a valor y de valor fijo. No hay fórmulas ni código: lo que no encaje se corrige en
  la exportación.
