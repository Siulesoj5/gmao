# 0047. API versionada y barrido de permisos

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

La API ya estaba documentada en el contrato OpenAPI y cada ruta comprobaba su permiso, pero no tenía versión: un
programa externo no podía fijar a qué contestaciones se atenía. Tampoco había nada que comprobara la API entera: una
ruta nueva sin su comprobación de permiso pasaría desapercibida, y así pasaba con la conversación de las órdenes, en la
que quien solo consultaba podía escribir.

## Decisión

- **Versión en la ruta.** La versión actual es la 1. `/api/v1/...` es la misma petición que `/api/...`: vuelve a pasar
  por la sesión, el origen, los permisos y la auditoría. Cada respuesta lleva `API-Version`, y una versión que no
  existe responde 404 en vez de contestar con otra. El contrato lo explica y declara la credencial de las cuentas
  técnicas como forma de entrar.
- **Barrido de permisos.** Una prueba recorre todas las operaciones del contrato que cambian algo y las llama
  directamente como una persona de solo consulta y como una cuenta técnica de solo consulta, con la versión en la
  ruta. Todas se deniegan (401, 403 o 404) y los datos quedan como estaban. Las pocas que cualquiera hace sobre sí
  mismo (sus preferencias, su contraseña, su segundo factor, salir) están en una lista con su motivo. Una ruta nueva
  entra sola en el barrido.
- **Escribir en la conversación de una orden** pide participar en ella: haberla avisado, trabajar en ella o tener
  permiso para avisar, ejecutar o planificar. Verla no basta.

## Consecuencias

- Para cambiar una contestación de forma incompatible habrá que abrir la versión 2 y mantener la 1 un tiempo.
- Si una ruta nueva valida los datos antes de comprobar el permiso, el barrido falla hasta que se ordene o se explique
  en su lista.
