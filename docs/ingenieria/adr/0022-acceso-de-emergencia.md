# 0022. Acceso de emergencia para personas designadas antes

- Estado: Propuesta
- Fecha: 2026-12-28

## Contexto

Puede hacer falta algo que solo hace un administrador (aprobar un gasto, dar entrada a un repuesto, corregir un plan)
cuando no hay ninguno disponible. Sin una vía prevista se acaban compartiendo contraseñas.

## Decisión

**Solo personas designadas antes.** Quien administra una organización elige quién podrá activarlo en ella. Nadie se
designa a sí mismo, y desde ese momento la persona tiene que usar el segundo factor. No vale en las organizaciones que
cuelgan de ella.

**Lo activa la propia persona**, con un motivo y habiendo confirmado su identidad hace poco (ADR 0020). Dura lo que
pida, entre media hora y **4 horas**, y se acaba solo. También lo puede terminar ella o quien administre. Quitar la
designación o dar de baja a la persona lo termina al momento.

**Da el trabajo de la organización entero, y nada más**: ni cuentas ni permisos de otros, ni la configuración, ni la
auditoría, ni lo que es común a todas las organizaciones. Tampoco se puede delegar, y una prohibición expresa sigue
mandando. No cambia ninguna regla de seguridad del trabajo.

**No es silencioso.** Se avisa a todos los que administran la organización, se ve en la cabecera mientras dura, y cada
petición que cambia algo queda en la auditoría.

**Se revisa después**, y lo hace otra persona que administre: dice si estaba justificado y qué ha comprobado. Hasta
entonces la misma persona no puede activar otro; lo impide un índice único de la base de datos.

Quién puede activarlo y el máximo de 4 horas son decisiones que puede cambiar la dirección del proyecto.

## Consecuencias

- Si nadie ha designado a nadie, no hay acceso de emergencia.
- Se apunta la ruta de cada cambio, no las consultas, para no gastar una escritura por cada pantalla que se abre.
- Una persona con un acceso sin revisar no puede activar otro aunque haya otra emergencia: conviene designar a dos.

## Alternativas descartadas

- **Cualquier responsable de mantenimiento**: funciona sin preparar nada, pero una cuenta robada tendría más alcance.
- **Con la aprobación de otro administrador**: no sirve justo cuando no responde ninguno.
