<script lang="ts">
  import { resolve } from '$app/paths';

  /**
   * Matriz de criticidad: filas por criticidad de la máquina (A, B, C) y columnas por cuántas averías ha tenido en el
   * periodo. Cada máquina va en su casilla; el tono de la casilla dice el riesgo (y lo dice también por escrito).
   */
  let {
    maquinas,
  }: {
    maquinas: { id: number; codigo: string; criticidad: 'A' | 'B' | 'C'; averias: number }[];
  } = $props();

  const FILAS = ['A', 'B', 'C'] as const;
  const COLUMNAS = [
    { nombre: 'Ninguna o 1', de: 0, a: 1 },
    { nombre: '2 a 3', de: 2, a: 3 },
    { nombre: '4 a 6', de: 4, a: 6 },
    { nombre: '7 o más', de: 7, a: Infinity },
  ];
  /** Riesgo de cada casilla: criticidad (A = 3, B = 2, C = 1) por columna (1 a 4); de 1 a 12. */
  const riesgo = (fila: number, col: number) => {
    const r = (3 - fila) * (col + 1);
    return r >= 8 ? 'alto' : r >= 4 ? 'medio' : 'bajo';
  };
  const NOMBRE_RIESGO = { alto: 'Riesgo alto', medio: 'Riesgo medio', bajo: 'Riesgo bajo' };
</script>

<figure>
  <figcaption>Matriz de criticidad</figcaption>
  <div class="matriz" role="table" aria-label="Máquinas por criticidad y número de averías">
    <div role="row" class="cabecera">
      <span role="columnheader" class="esquina">Criticidad \ averías</span>
      {#each COLUMNAS as c (c.nombre)}<span role="columnheader">{c.nombre}</span>{/each}
    </div>
    {#each FILAS as f, i (f)}
      <div role="row">
        <span role="rowheader" class="fila-nombre">{f}</span>
        {#each COLUMNAS as c, j (c.nombre)}
          {@const r = riesgo(i, j)}
          <span role="cell" class="casilla {r}" title={NOMBRE_RIESGO[r]}>
            {#each maquinas.filter((m) => m.criticidad === f && m.averias >= c.de && m.averias <= c.a) as m (m.id)}
              <a href={resolve('/activos/[id]', { id: String(m.id) })}>{m.codigo}</a>
            {/each}
          </span>
        {/each}
      </div>
    {/each}
  </div>
  <p class="muted nota">
    <span class="muestra alto"></span> Riesgo alto <span class="muestra medio"></span> Riesgo medio
    <span class="muestra bajo"></span> Riesgo bajo · criticidad A, B o C de la ficha de cada máquina.
  </p>
</figure>

<style>
  figure {
    margin: 0;
  }
  figcaption {
    font-weight: 600;
    margin-bottom: 10px;
  }
  .matriz {
    display: grid;
    gap: 3px;
  }
  [role='row'] {
    display: grid;
    grid-template-columns: 48px repeat(4, minmax(0, 1fr));
    gap: 3px;
  }
  .cabecera span {
    font-size: 12px;
    color: var(--muted);
    text-align: center;
    padding-bottom: 4px;
  }
  .esquina {
    font-size: 10px !important;
    text-align: left !important;
  }
  .fila-nombre {
    display: grid;
    place-items: center;
    font-weight: 700;
  }
  .casilla {
    min-height: 56px;
    padding: 8px;
    border-radius: 6px;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-content: flex-start;
    font-size: 13px;
  }
  .casilla a {
    color: var(--text);
    font-weight: 600;
    text-decoration: none;
  }
  .casilla a:hover {
    text-decoration: underline;
  }
  .alto,
  .muestra.alto {
    background: color-mix(in srgb, var(--danger) 30%, transparent);
  }
  .medio,
  .muestra.medio {
    background: color-mix(in srgb, var(--warn) 24%, transparent);
  }
  .bajo,
  .muestra.bajo {
    background: color-mix(in srgb, var(--ok) 14%, transparent);
  }
  .muestra {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 2px;
    margin: 0 4px 0 10px;
    vertical-align: -1px;
  }
  .nota {
    font-size: 12px;
    margin-top: 8px;
  }
</style>
