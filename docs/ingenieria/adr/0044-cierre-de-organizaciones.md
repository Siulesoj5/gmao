# 0044. Cierre de una organización

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

Una organización pasaba de «en baja» a «archivada» y luego a «eliminada» con un motivo. Al eliminarla se borraban
los datos personales de su gente, pero nada obligaba a revocar antes sus accesos ni a parar sus integraciones, no se
podían exportar sus datos y no había un plazo de conservación: se podía eliminar al día siguiente de darla de baja.

## Decisión

- **Un cierre con pasos.** `POST /api/organizaciones/{id}/cierre` lo empieza con un motivo y los días que se
  conservan los datos (365 si no se dicen, como mucho diez años). La organización pasa a «en baja» si no lo estaba.
  `GET` dice cómo va: cada paso, si está hecho y lo que falta para eliminarla.
- **Revocar los accesos** da de baja sus relaciones, suspende las cuentas de su gente y cierra sus sesiones, y revoca
  las invitaciones pendientes, las delegaciones vigentes y los accesos del soporte. **Parar las integraciones**
  suspende sus cuentas técnicas y revoca sus llaves. Lo que cuenta como pendiente y lo que se revoca salen de las
  mismas condiciones, y el paso deja de estar hecho si después se vuelve a abrir algún acceso.
- **Exportar según autorización.** La autoriza, con motivo, quien administra la organización de arriba (arriba del
  todo, quien gestiona los derechos de uso), no la propia organización que se cierra. La exportación trae sus datos
  tabla a tabla, sin las columnas internas, y queda en la auditoría. No es obligatoria.
- **Eliminar cuando proceda.** Una organización archivada solo se elimina con los accesos revocados, las
  integraciones paradas y el plazo de conservación cumplido. Recién dada de alta (por error) se sigue eliminando sin
  cierre, porque no tiene nada que cerrar.
- **Sin tocar a otras organizaciones.** No se empieza el cierre si alguna organización de debajo sigue en uso, ni en
  la organización a la que pertenece quien lo pide. Cada paso solo cambia filas de la organización que se cierra:
  quien trabaja también en otra conserva allí su relación y su sesión.
- **Sin borrar evidencia protegida.** Eliminar borra los datos personales de su gente. La auditoría, los documentos,
  las máquinas y las órdenes se quedan.
- **Reactivar anula el cierre.** Si se reactiva a medio cerrar, el cierre se quita (queda en la auditoría). Los accesos
  revocados no vuelven solos.

## Alternativas

- **Borrar los datos al eliminar.** Perdería la auditoría y los documentos que hay que conservar. Se anonimiza en su
  lugar.
- **Que autorice la exportación quien cierra.** Quien cierra puede ser la propia organización. La autorización la da
  el nivel de arriba.

## Consecuencias

- Una tabla nueva con datos de una organización que deba salir en la exportación se añade a la lista de
  `organizaciones/infra/cierre.ts`.
- Un tipo nuevo de acceso o de integración se añade a las condiciones de lo pendiente y de lo que se revoca.
