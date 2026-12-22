# 0014. Identidad: persona, relación con cada organización y cuenta

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

Hasta ahora una persona era una fila de `usuarios` con una sola organización, un rol y una ficha (teléfono, puesto,
notas). Eso dejaba fuera casos normales en una instalación con varias organizaciones (ADR 0012):

- Alguien que trabaja en dos organizaciones (una auditora de la empresa que visita dos plantas, un técnico compartido)
  necesitaba dos cuentas, o se movía de una a otra perdiendo la primera.
- La ficha profesional era una sola: cambiarla en una organización la cambiaba en todas.
- Los permisos propios y las limitaciones por máquina valían en cualquier organización en la que la persona entrara,
  aunque los hubiera puesto quien administra otra.
- Solo se daba de alta a alguien poniéndole una contraseña temporal. No había invitaciones, ni personal externo que
  caducara solo, ni cuentas para integraciones, ni forma de ceder un permiso por unas vacaciones.
- Desactivar a alguien no revocaba sus permisos, alcances ni lo que tenía a su cargo.

## Decisión

**Persona y cuenta.** La fila de `usuarios` es la persona (su `id` no cambia nunca; todo el historial apunta a él) y
su cuenta: el email para entrar (se puede cambiar), las credenciales y el estado. `organizacion_id` y `rol` son los
de su **relación principal**.

**Relaciones** (tabla `relaciones`, una por persona y organización). Cada una lleva su rol, su vigencia (`hasta`), su
responsable y su ficha profesional (puesto, teléfono, email de contacto, funciones y notas). La relación principal la
mantiene la base de datos (disparadores al dar de alta, al cambiar el rol y al cambiar de organización principal). Las
demás se crean al aceptar una invitación. El rol de una persona en una organización es el de su relación con ella o
con la más cercana por encima; sin ninguna, no tiene rol allí. Terminar una relación le quita su rol, sus permisos
propios, sus limitaciones, sus alcances y sus delegaciones en esa organización, sin borrar a la persona ni tocar sus
otras relaciones. Desde una organización que no es la principal solo se cambia lo de esa relación; lo de la cuenta,
solo desde la principal.

**Permisos propios y limitaciones por organización.** `usuario_permisos` lleva la organización donde se pusieron (se
rehace la tabla para meterla en la clave; los que había quedan en la organización principal). Valen allí y en lo que
cuelga de ella. Las limitaciones por máquina valen en la rama de la relación de esas máquinas.

**Tipologías** (tabla maestra común `tipologias_usuario`: interno, externo, administración, formación, técnica y las
que se añadan). Clasifican; no dan ningún permiso.

**Estado de la cuenta**: activa, suspendida, bloqueada o de baja. Solo una cuenta activa y sin caducar entra; el
cambio se nota en la siguiente petición y cierra las sesiones. Fuera de «activa» hace falta motivo.

**Personal externo.** La tipología «externo» necesita una fecha de fin de acceso (`vigente_hasta`) y un responsable.
Al llegar la fecha la cuenta deja de entrar sin que nadie haga nada, porque la sesión se comprueba en cada petición.
Una relación también puede caducar.

**Invitaciones.** Quien gestiona las personas invita un email a su organización con un rol que no le dé más de lo que
él tiene. Solo se guarda el resumen SHA-256 del código; el enlace lleva el código detrás de `#`, que no llega al
servidor ni a los registros. Caduca (7 días por defecto, como mucho 30), se puede anular y solo se usa una vez. Sin
cuenta, se crea; con cuenta, la persona pone su contraseña de siempre y se añade la relación. Los intentos fallidos
cuentan como los de entrar.

**Cuentas técnicas.** Para integraciones: `tecnica = 1`, con finalidad, responsable y un rol que no dé más que lo que
tiene quien la crea. No entran con contraseña ni tienen sesiones: mandan su credencial en `Authorization: Bearer`.
Solo se guarda su resumen; rotarla revoca la anterior de esa cuenta y no toca ninguna otra. Lo que hacen queda en la
auditoría con iniciador `tecnica`.

**Delegaciones temporales.** Cualquiera puede ceder a otra persona de su organización, con motivo y hasta como mucho
90 días, permisos que tiene allí por su rol o por sus permisos propios. Nunca los de administración
(`organizaciones.gestionar`, `usuarios.gestionar`, `ajustes.gestionar`, `auditoria.ver`, `catalogos.gestionar`), ni
los que le vienen de un alcance, del soporte o de otra delegación (no se encadenan). En cada petición se vuelve a
comprobar que quien delegó sigue teniendo cada permiso: si lo pierde, la delegación deja de darlo. Una prohibición
prevalece también sobre lo delegado. La simulación de permisos explica de quién viene.

**Baja controlada.** La baja es definitiva: cierra las sesiones, revoca credenciales, relaciones, permisos propios,
alcances, limitaciones, delegaciones (dadas y recibidas) y accesos de soporte, y pasa a otra persona sus órdenes
abiertas en la organización, las organizaciones y las cuentas de las que es responsable. La persona no se borra: el
historial la sigue nombrando.

**Preferencias** (idioma, tema, densidad), guardadas en la cuenta. Solo se aceptan esas claves y esos valores; nada de
ahí toca la seguridad.

**Vista de usuario.** Quien administra solo puede «ver como» a una persona que tenga relación con una organización que
administra, y solo dentro de esas organizaciones.

## Alternativas

- Una tabla `personas` aparte de `usuarios` (la cuenta): más limpio, pero obligaba a cambiar todas las referencias del
  historial (órdenes, mediciones, auditoría…) a la vez. Con el `id` de `usuarios` como identidad y las relaciones
  aparte se consigue lo mismo sin tocar el historial.
- Guardar el rol solo en `relaciones` y quitarlo de `usuarios`: varias reglas (vista de usuario, soporte, plataforma)
  miran el rol de la cuenta; los disparadores mantienen los dos iguales para la relación principal.
- Delegaciones que copian los permisos en el momento de darlas: más simple, pero seguirían valiendo aunque quien
  delegó perdiera el permiso.
- Credenciales técnicas con caducidad fija: se deja para cuando haya integraciones reales; ahora se rotan a mano.

## Consecuencias

- El coste por hora y las horas por semana siguen siendo de la persona, no de cada relación.
- Las habilitaciones (carnés) son de la persona: se cambian desde su organización principal.
- Siguen pendientes, porque dependen de decisiones de toda la instalación: segundo factor, proveedor de identidad
  externo, recuperación de la cuenta por correo y envío de las invitaciones por correo (hoy se copia el enlace).
- Las personas de una organización que se elimina se anonimizan como antes, y sus relaciones allí se terminan.
