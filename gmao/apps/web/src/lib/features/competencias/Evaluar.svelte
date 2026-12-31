<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Competencia, type Evaluacion, METODOS, NIVELES } from './vista.ts';

  /** El nivel de una persona en una competencia: ponerlo, retirarlo y ver los de antes. */
  let {
    persona,
    competencia,
    propia,
    soyYo,
    alGuardar,
    alCerrar,
  }: {
    persona: { id: number; nombre: string };
    competencia: Competencia;
    /** Cómo se ve la propia persona, si lo ha dicho. */
    propia: number | null;
    soyYo: boolean;
    alGuardar: () => void;
    alCerrar: () => void;
  } = $props();
  const hoy = fechaLocal();
  let nivel = $state<number | null>(null);
  let metodo = $state<keyof typeof METODOS>('observacion');
  let dia = $state(hoy);
  let revisar = $state('');
  let nota = $state('');
  let retirando = $state(false);
  let motivo = $state('');
  const form = new EstadoForm();
  // Quien usa esto lo monta de nuevo para cada persona y competencia.
  // svelte-ignore state_referenced_locally
  const [quien, que] = [persona.id, competencia.id];
  const antes = api('GET', '/api/competencias/personas/{id}', { params: { id: quien } }).then((l) =>
    l.filter((e) => e.competencia_id === que),
  );
  const valeAhora = (l: Evaluacion[]) => {
    const ultima = l.find((e) => e.metodo !== 'propia');
    return ultima?.retirada ? undefined : ultima;
  };

  const hacer = (accion: () => Promise<unknown>, dicho: string) =>
    form.run(async () => {
      await accion();
      avisos.ok(dicho);
      alGuardar();
    });
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void hacer(
      () =>
        api('POST', '/api/competencias/evaluaciones', {
          body: {
            ...{ usuario_id: quien, competencia_id: que, nivel: nivel!, metodo, fecha: dia },
            ...{ revisar: revisar || null, nota: nota.trim() },
          },
        }),
      'Guardado',
    );
  }
</script>

<section class="panel" aria-label="Nivel de {persona.nombre}">
  <h2>{persona.nombre}</h2>
  <p><strong>{competencia.nombre}</strong></p>
  {#if competencia.criterios}<p class="criterios">Cómo se comprueba: {competencia.criterios}</p>{/if}
  {#if propia !== null}
    <p class="muted">Dice que su nivel es: {NIVELES[propia]!.toLowerCase()}. No cuenta hasta que lo compruebes.</p>
  {/if}
  {#if soyYo}
    <p>Tu nivel lo tiene que poner otra persona. En «Mi cuenta» puedes decir cómo te ves.</p>
  {:else}
    <form class="formulario" onsubmit={guardar}>
      <label class="campo">
        Qué nivel tiene
        <select required bind:value={nivel}>
          <option value={null}>Elige…</option>
          {#each NIVELES as n, i (n)}<option value={i}>{i}. {n}</option>{/each}
        </select>
      </label>
      <label class="campo">
        Cómo lo sabes
        <select bind:value={metodo}>
          {#each Object.entries(METODOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
      <label class="campo">Qué día <CampoFecha required max={hoy} bind:value={dia} /></label>
      <label class="campo">Volver a mirarlo el (si hace falta) <CampoFecha min={hoy} bind:value={revisar} /></label>
      <label class="campo">Nota <input maxlength="500" bind:value={nota} /></label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn" type="button" onclick={alCerrar}>Cerrar</button>
      </div>
    </form>
  {/if}
  {#await antes then lista}
    {@const vale = valeAhora(lista)}
    {#if lista.length}
      <h3>Hasta ahora</h3>
      <ul>
        {#each lista as e (e.id)}
          <li>
            <strong>{NIVELES[e.nivel]}</strong>, el {fecha(e.fecha)}.
            {e.metodo === 'propia' ? 'Lo dijo la propia persona' : METODOS[e.metodo]}{e.metodo !== 'propia' &&
            e.evaluador
              ? `, ${e.evaluador}`
              : ''}.
            {#if e.revisar}Se vuelve a mirar el {fecha(e.revisar)}.{/if}
            {e.nota}
            {#if e.retirada}<div class="muted">Retirado: {e.retirada_motivo}</div>{/if}
          </li>
        {/each}
      </ul>
      {#if vale && !soyYo}
        {#if retirando}
          <form
            class="formulario"
            onsubmit={(ev) => {
              ev.preventDefault();
              void hacer(
                () =>
                  api('POST', '/api/competencias/evaluaciones/{id}/retirar', {
                    ...{ params: { id: vale.id }, body: { motivo: motivo.trim() } },
                  }),
                'Retirado',
              );
            }}
          >
            <label class="campo">
              Por qué se le retira
              <input required maxlength="300" placeholder="Lleva dos años sin hacerlo" bind:value={motivo} />
            </label>
            <p class="muted">Se queda sin evaluar hasta que se le vuelva a poner un nivel.</p>
            <div class="fila">
              <button class="btn" disabled={form.ocupado}>Retirar</button>
              <button class="btn sutil" type="button" onclick={() => (retirando = false)}>Cancelar</button>
            </div>
          </form>
        {:else}
          <button class="btn sutil" type="button" onclick={() => (retirando = true)}>Retirarle el nivel</button>
        {/if}
      {/if}
    {/if}
  {/await}
</section>

<style>
  section {
    margin: 16px 0;
    max-width: 640px;
  }
  .criterios {
    white-space: pre-line;
  }
  .fila {
    display: flex;
    gap: 10px;
  }
  ul {
    padding-left: 18px;
  }
</style>
