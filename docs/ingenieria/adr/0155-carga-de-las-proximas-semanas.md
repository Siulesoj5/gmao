# 0155. Carga de las próximas semanas

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

El plan enseña una semana. Que dentro de un mes coincidan tres revisiones grandes con las vacaciones de dos personas no se veía hasta llegar.

## Decisión

- `GET /api/plan/carga` compara trabajo y horas del equipo por días (14), semanas (10) o meses (6), y trae cada trabajo que cuenta en un periodo.
- El trabajo va en tres partes que no se mezclan: con día y persona, con día y sin persona, y las revisiones que tocarán según sus planes y que aún no tienen orden. Así se distingue lo seguro de lo previsto. Una revisión cuya orden ya está abierta solo cuenta como orden.
- Las horas del equipo salen de los turnos, con fiestas, descansos y ausencias, desde hoy. Son las mismas personas que salen en el plan.
- Lo atrasado cuenta en el primer periodo, porque sigue por hacer. Lo que no tiene día se dice aparte: no es de ninguno.
- Las órdenes sin horas estimadas no suman y se cuentan aparte. No se inventa una duración.
- Lo que hace entero un proveedor no cuenta, porque no gasta horas del equipo.
- Se avisa si el trabajo pasa de las horas, y también si se come el hueco para urgencias que haya puesto la organización ([ADR 0099](0099-planes-en-borrador.md)).

## Consecuencias

- Es una previsión: supone que cada revisión se hace el día que toca. Los planes por horas de uso de máquinas sin uso apuntado no salen.
- No mueve ni propone nada.
