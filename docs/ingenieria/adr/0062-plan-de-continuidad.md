# 0062. Plan de continuidad y simulaciones de recuperación

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

Las copias se hacen, se comprueban y avisan si fallan ([0025](0025-copias-de-seguridad.md),
[0061](0061-aviso-de-copias-y-entorno.md)), y el ensayo de restauración estaba en `despliegue.md`. Pero no había nada
que dijera qué hay que recuperar primero, cuánto se puede perder y tardar, quién responde ni a quién se avisa. Tampoco
quedaba constancia de los ensayos ni de si cumplían: el resultado se quedaba en un `registro.jsonl`.

## Decisión

- **Servicios críticos** (`servicios_criticos`): nombre, criticidad, prioridad de recuperación, punto de recuperación
  (lo más que se puede perder, en horas de datos), tiempo de recuperación (lo más que se puede tardar), un responsable
  que sea una persona activa, a quién se avisa y cómo se recupera. Se retiran, no se borran.
- **Simulaciones** (`simulaciones_recuperacion`), de dos tipos:
  - **Simulacro**: se registra después de hacerlo, con su inicio y fin, la secuencia de pasos (en orden y dentro del
    simulacro, con su resultado), cuánto se habría perdido y si los datos recuperados se podían usar.
  - **Ensayo de restauración**: lo medido no se escribe a mano. Sale de una restauración que informó el programa de
    copias: lo que tardó y lo vieja que era la copia (que ahora también informa). Los datos se pueden usar si la
    restauración salió bien, es decir, si al comparar lo restaurado con la copia tabla a tabla no hubo diferencias.
    Cada restauración solo vale para un ensayo.
- **Lo real frente a los objetivos.** Cumple si no se pierde más ni se tarda más de lo previsto y los datos se pueden
  usar; si no, dice qué no cumple. Se guardan los objetivos de entonces, para que cambiar el plan no cambie el pasado.
- Las simulaciones no se cambian ni se borran (lo impide la base de datos). Todo queda en la auditoría.
- Lo gestiona quien gestiona los ajustes, en Configuración.

## Alternativas descartadas

- **Objetivos por criticidad fijos en el código.** Cada empresa tiene los suyos; se ponen por servicio.
- **Medir el ensayo a mano.** Se podría escribir lo que se quisiera; el programa de copias lo mide al restaurar.

## Consecuencias

- El plan es de la instalación. Una organización suelta se restaura en pruebas ([0063](0063-restaurar-una-organizacion.md)).
- El tiempo de un ensayo es lo que tarda la restauración, no todo lo que hace falta para volver a dar servicio
  (desplegar, avisar). Para eso está el simulacro, con sus pasos.
