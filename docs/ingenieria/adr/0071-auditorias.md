# 0071. Una auditoría no acaba con el informe, sino cuando se resuelve lo que salió

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Había no conformidades y acciones, pero no dónde planificar una auditoría, hacerla y ver en qué quedó lo que se encontró.

## Decisión

- La auditoría es un registro propio con sus pasos: prevista, haciéndose, informe por aprobar, resolviendo lo que salió y
  cerrada. Sigue la **ISO 9001:2015, apartado 9.2**, y la guía **ISO 19011:2018**.
- Puede ser interna, a un proveedor o hecha por alguien de fuera. De estas últimas se apunta la referencia de su informe.
- Las preguntas salen de **listas que se guardan aparte**. Al empezar se copian con el número de versión, así que cambiar una
  lista no toca lo que ya se está haciendo.
- Si audita quien lleva lo que se revisa, o alguien sin la formación que se pide, **se avisa y se pide el motivo**, que queda
  escrito. No se impide.
- Una no conformidad encontrada tiene que abrirse antes de mandar el informe. Una observación o una mejora puede pasar a acción.
  Son las no conformidades y acciones **que ya había**, enlazadas.
- El informe lo aprueba alguien que planifique y no haya auditado. No se cierra con algo sin resolver.
- Si se repite, la siguiente queda prevista al aprobar el informe, contando los meses desde la fecha prevista de esta.
- Con quién se habló va en unas notas que **solo lee el equipo que audita**. No salen en el explorador de datos ni en sus
  exportaciones.

## Alternativas descartadas

- **Impedir empezar si hay conflicto.** En un taller pequeño a veces no hay otra persona, y se acabaría apuntando a quien no es.
- **Crear la siguiente al cerrar.** Un hallazgo que tarda en resolverse retrasaría todo el programa.
- **Una tabla `auditorias`.** Ya existe `auditoria`, que es el registro de lo que hace cada uno en el programa. Las tablas nuevas
  empiezan por `calidad_`.

## Consecuencias

- Quien trabaja solo no puede aprobar su propio informe: necesita a otra persona que planifique.
- Las notas reservadas sí van en las copias de seguridad, como todo lo demás.
