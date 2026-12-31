# 0093. Un título o un carné no cuenta hasta que otra persona lo comprueba

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

De cada habilitación solo se guardaba el tipo y la caducidad. No se sabía quién la había dado, para qué valía ni si alguien había visto el papel,
y al renovarla se perdía la anterior.

## Decisión

- Cada título, carné o autorización guarda **quién lo da, su número, para qué vale, sus fechas y su foto o PDF**. Se distingue lo que es un
  título, lo que pide una norma y lo que autoriza la empresa.
- Lo apunta la propia persona o quien lleva a las personas. **No cuenta hasta que lo comprueba otra**, también si quien administra apunta lo suyo.
  Sin archivo hay que escribir qué se ha visto.
- Una vez comprobado **no se cambia ni se borra**: se suspende, se retira o se renueva, siempre con un motivo. Lo retirado no vuelve.
- **Renovar es apuntar otro.** El de antes vale hasta que caduque, así que nadie se queda parado mientras se comprueba el nuevo.
- Al suspender o retirar se enseñan las **órdenes que se quedan sin quien pueda hacerlas**. No se le quitan solas.
- Además de al asignar, se comprueba **al empezar la orden**, incluido lo obligatorio que hay que saber hacer (ADR 0087). No hay excepción.
- Se avisa a la persona y a quien lleva a las personas **90, 60, 30 y 7 días antes**, y al caducar.
- El archivo solo lo abren esa persona y quien lleva a las personas en su organización principal.

## Alternativas descartadas

- **Poner una caducidad por defecto a cada tipo.** No todo caduca, y el plazo depende de la norma y de la empresa.
- **Dejar que quien administra dé por bueno lo suyo.** Es justo lo que se quiere evitar. En una empresa de una sola persona hace falta dar de alta
  a otra que lo compruebe.

## Consecuencias

- Migración 0157: rehace `usuario_habilitaciones`. Lo que había sigue valiendo, sin decir quién lo comprobó.
- Se quita `PUT /api/usuarios/{id}/habilitaciones`, que daba por buena una lista sin comprobarla.
- Lo que autoriza una empresa vale en todas las organizaciones de la persona, como hasta ahora.
