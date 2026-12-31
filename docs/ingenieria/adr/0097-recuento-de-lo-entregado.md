# 0097. Cada persona cuenta lo suyo, y lo que no cuadra lo decide quien lleva el almacén

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

Se podía pedir a todos que miraran si seguían teniendo lo que se les dio, pero no quedaba un recuento con su fecha, sus diferencias y su cierre.

## Decisión

- Un **recuento** guarda lo que consta al empezar. Se elige qué se cuenta (todo, herramientas, equipos de protección o aparatos) y de quién (todos,
  una persona o quien hace un trabajo). Sirve para el anual y para uno suelto.
- Cada persona dice en «Mi cuenta» cuántos tiene. También lo puede contar quien lleva el almacén.
- Si se devuelve algo mientras el recuento está abierto, no hay que contarlo. Al contar se compara con lo que consta **en ese momento**.
- Lo que no cuadra lo decide **quien lleva el almacén**, con su explicación: se perdió, se tiró o la cuenta estaba mal. Lo perdido o tirado deja de
  constar con un suceso de los de siempre. Las existencias del almacén no se tocan: esas cosas ya habían salido.
- No se cierra con algo sin cuadrar. Si queda algo sin contar, hay que decir por qué. Lo no contado no se da por perdido.

## Alternativas descartadas

- **Dar por perdido lo que nadie cuenta.** Quien está de baja o de vacaciones saldría perdiendo cosas que tiene.
- **Usar el recuento del almacén.** Cuenta estanterías y ajusta existencias; aquí no hay estantería.
- **Descontarlo del sueldo.** El programa solo apunta qué pasó.

## Consecuencias

- Migración 0161: dos tablas nuevas. Los datos que ya hay no cambian.
