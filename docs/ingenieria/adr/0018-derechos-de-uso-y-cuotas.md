# 0018. Derechos de uso y cuotas por organización, independientes de los roles

- Estado: Aceptada
- Fecha: 2026-12-24

## Contexto

Una instalación puede dar servicio a varias organizaciones (ADR 0012), y cada una puede tener contratado o permitido
un conjunto distinto de módulos, durante un tiempo y con un tamaño. Hasta ahora lo único que decidía si un módulo se
usaba era la configuración de la propia organización (ADR 0017), que su administración puede cambiar. Faltaba algo que
no dependiera de los roles ni de esa configuración: qué tiene derecho a usar cada organización, hasta cuándo y cuánto
puede crecer. Y había que decidir qué pasa al caducar sin perder datos, y cómo se cuentan las organizaciones de
formación o de demostración, que no son uso real.

## Decisión

- **Derecho de uso por organización, con versiones.** `derechos_uso` guarda, por versión, la modalidad, los módulos
  (`*` = todos), la vigencia (desde, hasta, días de gracia), el estado (activo o suspendido), el origen (contrato,
  prueba, convenio, uso interno), el responsable, la fecha de efecto y el motivo. Las versiones no se cambian ni se
  borran (lo impiden unos disparadores). Vale la última versión cuya fecha de efecto ya ha llegado. Así un cambio se
  puede programar.
- **Herencia.** Una organización sin derecho propio hereda el de la más cercana por encima. Sin ningún derecho en la
  cadena no se restringe nada. Así funciona una instalación propia o de formación que no lleva licencias.
- **Independiente de los roles.** El derecho se comprueba en cada petición, en el mismo punto que los módulos
  activados (`comprobarOrganizacion` y `requireModulo`). Un módulo fuera del derecho responde 403 aunque se tenga el
  permiso, con el motivo «no entra en el derecho de uso». La configuración no deja activarlo (409), pero sí apagarlo.
- **Al caducar no se borra nada.** Pasado el fin empiezan los días de gracia: se trabaja con un aviso arriba. Pasada la
  gracia (y también con el derecho suspendido o por empezar), la organización queda en solo lectura: se consulta y se
  exporta, pero no se cambia. La administración (`/api/organizaciones`) sigue funcionando, porque es donde se arregla.
- **Solo la central lo cambia.** `derechos.gestionar` es un permiso central (ADR 0013): solo vale desde la
  organización central. La administración de una planta ve su derecho, pero no se lo amplía. Antes de guardar se
  puede simular el cambio: dice qué módulos se pierden, si están activados y a qué organizaciones de debajo afecta.
  Cada cambio queda en la auditoría con su motivo y se avisa a quien administra la organización.
- **Cuotas con aviso y límite.** `cuotas` pone, por organización y métrica (personas, máquinas, cuentas técnicas,
  almacenamiento), un
  aviso y un límite. El límite puede ser duro o solo informativo. Cuenta la organización y las de debajo, menos los
  entornos de prueba y las de una modalidad ficticia. Con un límite duro lleno, el alta de una persona, una
  invitación (al crearla y al aceptarla), una cuenta técnica, una máquina o una carga desde hoja de cálculo responde
  409, y no se borra nada. Valen las cuotas de la organización y las de todas las de arriba.
- **Almacenamiento en MB.** La cuota de almacenamiento cuenta lo que ocupan los archivos adjuntos (de órdenes,
  máquinas y revisiones de documentos), en MB de 1.048.576 bytes. Cada archivo cuenta en la organización de su máquina
  (la de la orden, si es de una orden) o de su documento. Para bloquear se compara con los bytes exactos, para que el
  redondeo no impida subir un archivo que cabe. El consumo se enseña y se guarda en MB enteros, redondeado hacia
  arriba, y el nivel (aviso, lleno) sale de lo exacto. Con un límite duro, un archivo que lo pasaría no se guarda (409).
- **Consumo medido y conciliado.** La tarea programada mide cada mes (`consumo_mediciones`) las organizaciones con
  cuota y avisa una vez por mes y nivel al llegar al aviso o al límite. Lo medido no se cambia. Las correcciones se
  añaden aparte (`consumo_ajustes`), con motivo, y no se cambian ni se borran. El total de cada mes es lo medido más
  las correcciones.
- **Modalidades ficticias.** La tabla maestra «Modalidades del derecho de uso» marca las de práctica (educativa,
  demostración). Una organización con una de ellas no cuenta en el consumo y no cambia los catálogos comunes, porque
  cambiaría también los datos reales.

## Alternativas

- **Usar los módulos activados como derecho.** Los cambia la propia administración de la organización, así que no
  sirve como límite.
- **Bloquear del todo al caducar.** Dejaría a la organización sin acceso a sus propios datos. La solo lectura los deja
  ver y exportar.
- **Cobrar o facturar desde aquí.** El derecho dice qué se puede usar, no cuánto cuesta. La facturación queda fuera.

## Consecuencias

- Lo que puede usar cada organización queda explicado, con su historia, y no depende de quién tenga qué rol.
- Reducir un derecho o llenar una cuota nunca borra datos. Lo que deja de poder usarse vuelve a verse si se amplía.
- El contexto de cada petición lee también los derechos: una consulta más en el mismo lote.
- Comprobar una cuota cuenta en la base de datos en el momento del alta. Con muchas organizaciones bajo una misma
  cuota es más lento, pero solo se hace al dar de alta y solo si hay una cuota con límite duro.
