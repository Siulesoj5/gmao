# 0150. Buscar en el catálogo de indicadores y marcar favoritos

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

El catálogo solo dejaba buscar por nombre y por a quién va dirigido. Con los propios de cada organización son ya muchos, y cada persona mira siempre los mismos.

## Decisión

- Se busca por tema, para quién es, cómo está (lejos de su objetivo, cerca del límite, en él, sin objetivo o con datos que faltan) y quién lo lleva. Quién lo lleva solo consta en los propios: los del programa no son de nadie.
- Cada persona marca sus favoritos. Salen los primeros y una sola vez. Nadie ve los de otra persona.
- Son de la persona en cada organización, porque los propios de una no existen en otra.
- Marcar un favorito no cambia quién puede ver el indicador: si deja de poder verlo, no sale.
- No se apuntan en la auditoría: solo cambian el orden en que alguien ve su pantalla.

## Consecuencias

- Una tabla nueva, `indicador_favoritos`.
- Se filtra en la pantalla, porque el catálogo llega entero.
