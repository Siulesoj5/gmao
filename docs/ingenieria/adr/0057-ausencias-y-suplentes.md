# 0057. Mientras alguien no está, sus avisos llegan también a quien le sustituye

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Si a alguien se le asignaba una orden estando de vacaciones, nadie más se enteraba. Tampoco se veía al asignarla.

## Decisión

- Quien planifica apunta qué días no está una persona y, si quiere, quién la sustituye. **No se pide ni se guarda el
  motivo**: no hace falta para repartir el trabajo y puede ser un dato de salud.
- Esos días, los avisos de sus órdenes y de sus acciones llegan **a las dos personas**. El de la otra dice en lugar de quién.
- Las órdenes no cambian de manos solas. Al asignar se ve quién no está, y se puede asignar igual.
- Sustituir **no da permisos**. Para eso están las delegaciones ([0014](0014-identidad-relaciones-y-cuentas.md)).
- Quien solo ve algunas máquinas no puede sustituir a nadie, porque los avisos dicen la máquina y la avería.
- Quien sustituye no puede faltar esos mismos días. Así no hay cadenas.

## Alternativas descartadas

- **Pasar las órdenes solas a quien sustituye.** Puede no tener la habilitación que pide la máquina.
- **Mandar el aviso solo a quien sustituye.** Quien vuelve no sabría qué ha pasado.

## Consecuencias

- Los avisos que van a todo el que planifica no cambian: llegan a quien tiene ese permiso.
- La carga de trabajo todavía no descuenta los días que alguien no está.
