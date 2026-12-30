# 0041. Operaciones en bloque con la misma API, simuladas antes de hacerlas

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

Suspender el acceso de veinte personas al acabar una campaña, o trasladar todas las máquinas de una nave, obligaba a
hacerlo ficha a ficha. Una operación en bloque tiene que decir antes qué va a pasar con cada ficha, no tocar nada que
no sea del ámbito de quien la pide y decir después qué ha pasado con cada una.

## Decisión

- **Unas pocas operaciones, en el código.** `OPERACIONES`: suspender el acceso de personas, volver a darlo, cambiar
  la criticidad de máquinas y trasladarlas a otra ubicación. Cada una con su permiso (`usuarios.gestionar` o
  `activos.editar`) y, si cambia algo delicado, con motivo obligatorio. Como mucho 200 fichas a la vez.
- **Primero se simula.** `POST /api/masivas` simula por defecto: no cambia nada y dice, ficha a ficha, si cambiaría
  (con lo de antes y lo de después), si ya estaba así, si no se puede (y por qué) o si está fuera del ámbito. Para
  hacerla hay que enviar `simular: false`; la pantalla solo lo ofrece después de simular y lo pide confirmar.
- **Cada ficha, con la ruta de siempre.** Al hacerla, cada ficha se cambia con la misma ruta que se usa para cambiarla
  sola (`PATCH /api/usuarios/{id}`, `PUT /api/activos/{id}`), como la persona que lo pide: valen las mismas reglas,
  permisos, versiones, restricciones por campo y apuntes con lo de antes y lo de después (ADR 0040). Si la ruta lo
  rechaza, esa ficha queda con su error y las demás siguen.
- **Fuera del ámbito, no se toca.** Lo que no se ve desde la organización en la que se trabaja sale como «fuera de tu
  ámbito», tanto al simular como al hacerla. La ubicación de destino tiene que ser de esa organización.
- **Una operación, un rastro.** Además del apunte de cada ficha, queda uno de la operación con su resumen y su motivo.
  Todos llevan el mismo identificador de operación.

## Alternativas

- **Una sentencia SQL para todas las fichas.** Más rápida, pero repetiría (y acabaría saltándose) las reglas de cada
  ruta: versiones, criticidad evaluada, restricciones por campo, avisos y auditoría.
- **Todo o nada.** Si una ficha falla, no se cambia ninguna. Es más simple de explicar, pero una sola ficha con un
  problema bloquearía las demás; el resultado ficha a ficha dice cuáles faltan.

## Consecuencias

- Hacer 200 fichas son 200 peticiones internas (y una lectura más por máquina): es más lento que una sentencia, pero se
  hace pocas veces y con un límite.
- Entre la simulación y la confirmación otra persona puede cambiar algo: el resultado de cada ficha dice lo que ha
  pasado de verdad.
