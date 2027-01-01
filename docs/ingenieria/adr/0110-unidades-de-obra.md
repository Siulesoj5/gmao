# 0110. Las unidades de obra tienen versiones y su precio se fija al aprobarlas

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Muchos trabajos se repiten y se valoran por metro, por pieza o por vez. Sin un catálogo, cada presupuesto se calculaba desde cero y no se sabía de dónde salía cada precio.

## Decisión

- Una unidad de obra dice qué lleva cada unidad de trabajo: horas de una especialidad, materiales con lo que se pierde, servicios, equipos y otras unidades de obra. El precio es la suma, o uno puesto a mano que hay que explicar.
- Los repuestos, las especialidades y las unidades de medida son los de sus maestros. Solo se convierte entre unidades de la misma magnitud, con los factores de los maestros.
- Mientras es un borrador se calcula con los precios de ahora. **Al aprobarla se apuntan y ya no cambian.** Cambiarla hace otra versión, y la anterior se conserva.
- Si falta un precio no se puede aprobar, salvo con precio a mano. No vale cero.
- Una unidad no puede acabar dentro de sí misma, ni directamente ni a través de otras, contando los borradores.
- Lo que viene de una hoja entra como borrador, para repasarlo.

## Alternativas descartadas

- **Recalcular siempre con los precios de ahora.** Un presupuesto de enero cambiaría en marzo sin que nadie lo tocara.
- **Exigir que apruebe otra persona.** Muchos talleres tienen una sola persona que lleva los costes. Queda apuntado quién la escribió y quién la aprobó.

## Consecuencias

- La migración 0173 añade tres tablas vacías y la unidad «metro cuadrado», si no la hay.
- Para usar un precio nuevo hay que aprobar una versión nueva.
