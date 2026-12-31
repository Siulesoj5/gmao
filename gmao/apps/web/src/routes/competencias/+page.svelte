<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Formaciones from '#lib/features/competencias/Formaciones.svelte';
  import Lista from '#lib/features/competencias/Lista.svelte';
  import Matriz from '#lib/features/competencias/Matriz.svelte';
  import Perfiles from '#lib/features/competencias/Perfiles.svelte';
  import type { Todo } from '#lib/features/competencias/vista.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  /** Qué sabe hacer cada persona, qué se pide y la formación para llegar. */
  const VISTAS = {
    matriz: 'Quién sabe qué',
    lista: 'Lo que hay que saber',
    perfiles: 'Lo que se pide',
    formacion: 'Formación',
  } as const;
  let vista = $state<keyof typeof VISTAS>('matriz');
  let datos = $state.raw<Todo | null>(null);
  let propuesta = $state.raw<{ competencia: number; personas: number[] } | null>(null);
  const leer = async () => {
    datos = await api('GET', '/api/competencias');
  };
  const carga = leer();
  function ver(v: keyof typeof VISTAS) {
    propuesta = null;
    vista = v;
  }
</script>

<h1>Competencias y formación</h1>
<div class="pestanas" role="group" aria-label="Apartado">
  {#each Object.entries(VISTAS) as [v, n] (v)}
    <button type="button" aria-pressed={vista === v} onclick={() => ver(v as keyof typeof VISTAS)}>{n}</button>
  {/each}
</div>
<Cargando promesa={carga}>
  {#if datos}
    {#if vista === 'matriz'}
      <Matriz
        {datos}
        alCambiar={() => void leer()}
        alFormar={(competencia, personas) => {
          propuesta = { competencia, personas };
          vista = 'formacion';
        }}
      />
    {:else if vista === 'lista'}
      <Lista {datos} alCambiar={() => void leer()} />
    {:else if vista === 'perfiles'}
      <Perfiles {datos} alCambiar={() => void leer()} />
    {:else}
      <Formaciones {datos} {propuesta} alCambiar={() => void leer()} />
    {/if}
  {/if}
</Cargando>
