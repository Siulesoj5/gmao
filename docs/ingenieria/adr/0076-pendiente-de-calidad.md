# 0076. Lo pendiente de calidad se ve junto, y lo que se retrasa llega a quien planifica

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

No conformidades, acciones, auditorías, controles, aparatos, proveedores y proyectos tienen cada uno su página. Para saber qué
estaba parado había que recorrerlas todas.

## Decisión

- Una página junta lo pendiente de todas. **Se calcula al abrirla**: no hay una copia que se pueda quedar vieja, y cada fila
  lleva a su sitio.
- Corre prisa lo que se ha pasado de fecha, una no conformidad crítica y un aparato que mide mal.
- El primer día de retraso se avisa a quien lo lleva, como hasta ahora. **Si pasan los días que diga la organización (7 si no
  dice nada), también a quien planifica.** Una vez por cada fecha.
- Una no conformidad crítica se avisa al momento a quien planifica.
- Las no conformidades se agrupan de más a menos (Pareto) por origen, gravedad, máquina o proveedor, con el mismo cálculo que
  las averías.
- Cada persona ve lo mismo que vería entrando en cada página: ni máquinas que no le tocan ni apartados sin permiso.

## Alternativas descartadas

- **Guardar una tabla de pendientes.** Habría que mantenerla al día desde siete sitios.
- **Avisar otra vez cada día.** Se acabarían ignorando los avisos.

## Consecuencias

- El Pareto cuenta no conformidades; no dice cuánto han costado, porque ese dato no se apunta.
- Salen como mucho 500 cosas de cada tipo.
