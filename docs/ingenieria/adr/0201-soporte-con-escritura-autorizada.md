# 0201. Soporte que cambia datos, solo con autorización expresa

- Estado: Aceptada
- Fecha: 2026-12-31

## Contexto

El soporte entra en una organización solo con un acceso que ella autoriza, temporal, revocable y auditado, y hasta
ahora solo podía mirar. A veces arreglar una incidencia exige cambiar algo, como reabrir una orden mal cerrada o
corregir una ficha. Entonces el soporte tenía que pedírselo a alguien de la organización, sin que quedara constancia
de qué se le había dejado hacer.

## Decisión

- **Por defecto, solo mirar.** Un acceso de soporte sigue siendo de solo lectura.
- **Se pide qué se necesita cambiar.** Al pedir el acceso, el soporte puede decir qué permisos de escritura necesita.
  El motivo dice por qué. Se avisa a quien administra la organización de que pide poder cambiar datos.
- **Se autoriza de forma expresa.** Quien administra la organización (nunca quien lo pide) marca qué deja cambiar, y
  solo puede marcar lo que se pidió. Si autoriza sin marcar nada, el acceso es de solo lectura. Se avisa a los demás
  administradores de que el soporte puede cambiar datos.
- **Un tope que no se puede autorizar.** El soporte nunca puede dar acceso a otros, cambiar la organización, tocar lo
  que es común a todas ni ver la auditoría. Es el mismo tope que un acceso de emergencia. El servidor lo vuelve a
  comprobar en cada petición, aunque la base de datos tuviera guardado otra cosa.
- **Cada operación sigue pidiendo su permiso.** Con la escritura autorizada, el servidor deja pasar las peticiones que
  cambian datos, pero cada una necesita el permiso que se autorizó. Una organización en solo lectura sigue en solo
  lectura.
- **Todo queda en la auditoría.** Cada petición del soporte se apunta: `soporte.consulta` si solo mira y
  `soporte.escritura` si cambia algo. La autorización apunta qué se dejó cambiar.
- **Se pierde igual que el acceso.** Al caducar o al revocarlo, se pierden también los cambios autorizados.

## Consecuencias

- La organización decide qué puede cambiar el soporte en cada incidencia, y queda constancia.
- El soporte sigue sin ver nada fuera de las organizaciones que le autorizan, y nunca administra.
