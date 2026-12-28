# 0023. Las tareas automáticas quedan registradas, se reintentan y avisan si fallan

- Estado: Propuesta
- Fecha: 2026-12-28

## Contexto

Cada hora el programa genera las preventivas, revisa plazos y aplica cambios programados. Si algo fallaba, solo quedaba
en el registro de Cloudflare, que casi nadie mira: un taller podía estar semanas sin órdenes preventivas y sin saberlo.
Además, la tarea de cada hora y el botón «Generar ahora» podían crear la misma orden dos veces si coincidían.

## Decisión

**Cada ejecución se apunta** en `tareas_ejecuciones`, con la hora a la que tocaba como parte de la clave. Así una misma
hora se hace una sola vez aunque Cloudflare la lance dos, y no hay dos ejecuciones de la misma tarea a la vez. Una que
lleve 15 minutos sin acabar se da por interrumpida y deja paso a la siguiente.

**Si falla, se intenta otra vez** a los pocos segundos, salvo que se haya gastado el cupo diario de la base de datos.
Después, a la hora siguiente. A los tres fallos seguidos se avisa, una vez por racha, a quien administra la instalación.
Las horas perdidas no se recuperan una a una: cada tarea mira el estado de ese momento y se pone al día.

**Se ve en Configuración general**: estado, último resultado y un botón para ejecutarla ahora. Se guardan 30 días.

**Las órdenes automáticas comprueban dentro de la transacción** que no haya otra abierta del mismo plan o punto.

**Los hechos de negocio siguen en la misma transacción** que sus efectos (orden, almacén, avisos, auditoría). No se
añade una cola de eventos: hoy no hay nada que se procese aparte. Se añadirá con la primera integración que lo necesite.

## Consecuencias

- Unas 12 escrituras más por hora en la base de datos.
- El aviso sale dentro de la aplicación. Si falla la propia base de datos, no puede salir ni apuntarse.
- Si Cloudflare deja de lanzar las tareas nadie avisa: se ve como «Retrasada» al entrar en la pantalla.

## Alternativas descartadas

- **Cloudflare Queues o Workflows**: añaden un servicio, y para seis tareas que se pueden repetir no hacen falta.
- **Registrar solo los errores**: no se distinguiría «todo bien» de «no se está ejecutando».
