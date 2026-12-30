# 0032. Los datos técnicos se piden por clase y las piezas se apuntan por máquina

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

De un compresor interesa la presión y de un torno la velocidad del husillo. La ficha era igual para todas y lo demás iba a
las notas, donde no se puede comparar. De los repuestos se sabía en qué máquinas van, pero no en qué sitio ni para qué.

## Decisión

- Cada organización decide qué datos se piden a cada clase. Cada cambio es una **versión** nueva, con su motivo. Sin
  ninguna valen seis datos comunes, que están en el código (versión 0).
- Un dato se reconoce por su clave, su tipo y su unidad. Pasar de kW a CV es otro dato: no se convierte nada solo. El valor
  anterior se conserva y se enseña como dato que ya no se pide. Antes de guardar se dice a cuántas máquinas afecta.
- «No se sabe» y «no tiene» son respuestas distintas de no haber puesto nada. Que falte un dato no impide trabajar.
- Si la máquina no tiene el suyo, se enseña el de su modelo y se dice que sale de ahí.
- La lista de piezas es la relación que ya había entre repuesto y máquina, con su posición, su función y sus notas. El árbol
  son las máquinas que forman parte de otra, con las suyas. Es lo que **debería** llevar; lo montado de verdad son los
  componentes. Cambiarla no mueve existencias.

## Alternativas descartadas

- **Una columna por dato.** Cada clase nueva pediría un cambio de la base de datos.
- **Otra tabla para las piezas.** Habría dos listas de repuestos por máquina que no coincidirían.

## Consecuencias

- Un repuesto sale una sola vez por máquina, con la cantidad total. Si va en dos sitios, se dicen los dos en la posición.
