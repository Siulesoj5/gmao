# 0020. Segundo factor, confirmación reciente y sesiones que caducan sin uso

- Estado: Propuesta
- Fecha: 2026-12-28

## Contexto

Para entrar bastaba la contraseña, y una sesión abierta valía 30 días para todo. Quien consiguiera la contraseña de un
administrador, o se encontrara su sesión abierta en un ordenador del taller, podía darse permisos, crear cuentas o
copiar los datos reales a un entorno de prueba. El programa no tiene correo saliente ni un proveedor de identidad, y
tiene que funcionar sin ninguno de los dos.

## Decisión

**Segundo factor con códigos de un solo uso** (TOTP, RFC 6238, sobre HOTP, RFC 4226): los de cualquier aplicación de
autenticación, sin servicios de fuera. Se escribe con la Web Crypto API de los Workers y se comprueba con los valores
de ejemplo de las dos RFC. Se admite un paso de 30 segundos antes y después, y ningún código vale dos veces: el paso
usado se guarda en la misma sentencia que lo comprueba.

**Quién lo usa.** Es obligatorio para quien administra: los roles de administración, plataforma y soporte, y cualquiera
que administre una organización o a sus personas, venga de donde venga el permiso. Cada organización lo puede pedir a
todas las personas (ajuste `segundo_factor_para_todos`), y cualquiera se lo puede poner. Quien lo necesita y no lo tiene
solo puede configurarlo o salir. Con la contraseña puesta y el código pendiente no se ve ni en qué organizaciones
trabaja la persona. Las integraciones no lo usan: entran con su credencial.

**Recuperación.** Al activarlo se dan diez códigos de recuperación de 80 bits, de un solo uso, de los que solo se guarda
el resumen. Quien pierde también los códigos lo pide a otra persona que administre, que lo restablece con un motivo:
se cierran sus sesiones, se avisa a los demás administradores y queda en la auditoría. Restablecerlo no da ningún
permiso. Si se queda fuera el único administrador, se hace en la base de datos (ver `despliegue.md`).

**Secretos.** El secreto de cada persona se cifra con AES-GCM y la clave `CLAVE_SECRETOS`, un secreto del Worker que no
está en la base de datos ni en el repositorio. Sin ella, el programa funciona y los guarda sin cifrar: vale para
desarrollar, no para trabajar.

**Confirmación reciente.** Lo que da o quita acceso, cambia la configuración o copia datos reales pide haber confirmado
la identidad en los últimos 10 minutos: con el código o, sin segundo factor, con la contraseña. La lista está en un solo
sitio (`sesion/domain/proteccion.ts`) y se comprueba antes de llegar a la ruta. El servidor responde 428; la pantalla
pregunta y repite la misma petición. Una integración no puede hacer estas operaciones.

**Inactividad.** Una sesión sin usar se cierra a las 8 horas, o a lo que diga la organización (`minutos_inactividad`, de
15 minutos a 7 días). Que la pantalla mire sola los avisos no cuenta como usarla. Siguen valiendo 30 días como mucho.
Cambiar la contraseña cierra las demás sesiones.

## Alternativas

- **Códigos por correo o SMS**: hacen falta servicios de fuera, y son más fáciles de interceptar.
- **Llaves de acceso (WebAuthn)**: resisten mejor el engaño, pero dependen del dispositivo y del dominio, y complican la
  recuperación. Se pueden añadir después como otro método.
- **Un proveedor de identidad externo**: una instalación pequeña no lo tiene. Queda para cuando se conecte uno.
- **Comprobar la confirmación en cada ruta**: es fácil olvidarla en una nueva.

## Consecuencias

- Al publicar esta versión, quien administra tendrá que configurar el segundo factor la próxima vez que use el programa.
  También las cuentas de administración de los datos de demostración.
- Antes de publicarla hay que crear `CLAVE_SECRETOS`. Si se pierde, los segundos factores dejan de poder leerse y hay
  que restablecerlos.
- Una operación nueva que dé acceso o cambie la seguridad se añade a la lista de operaciones sensibles.
