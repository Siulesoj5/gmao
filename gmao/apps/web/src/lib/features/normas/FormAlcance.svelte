<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import VariosMaestro from '#lib/features/maestros/VariosMaestro.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Norma } from './vista.ts';

  /** A qué afecta: máquinas, clases, documentos, habilitaciones e inspecciones. */
  let { norma, alGuardar, alCerrar }: { norma: Norma; alGuardar: () => void; alCerrar: () => void } = $props();
  // Quien usa esto lo monta de nuevo cada vez.
  // svelte-ignore state_referenced_locally
  const [id, x] = [norma.id, norma.alcance];
  let activos = $state(x.activos);
  let clases = $state(x.clases);
  let documentos = $state(x.documentos);
  let habilitaciones = $state(x.habilitaciones);
  let inspecciones = $state(x.inspecciones);
  type Opcion = { id: number; nombre: string };
  let maquinas = $state.raw<Opcion[]>([]);
  let todasClases = $state.raw<Opcion[]>([]);
  let docs = $state.raw<Opcion[]>([]);
  const nada = () => undefined;
  void api('GET', '/api/activos').then(
    (l) => (maquinas = l.map((a) => ({ id: a.id, nombre: `${a.codigo} · ${a.nombre}` }))),
    nada,
  );
  void api('GET', '/api/taxonomia').then((t) => (todasClases = t.clases), nada);
  void api('GET', '/api/documentos').then(
    (l) => (docs = l.map((d) => ({ id: d.id, nombre: `${d.codigo} · ${d.titulo}` }))),
    nada,
  );
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      // Lo que no se ve no se manda: el servidor lo deja como estaba.
      const que = (ids: number[], opciones: Opcion[]) => ids.filter((v) => opciones.some((o) => o.id === v));
      await api('PUT', '/api/normas/{id}/alcance', {
        params: { id },
        body: {
          ...{ activos: que(activos, maquinas), clases: que(clases, todasClases), documentos: que(documentos, docs) },
          ...{ habilitaciones: $state.snapshot(habilitaciones), inspecciones: $state.snapshot(inspecciones) },
        },
      });
      avisos.ok('Guardado');
      alGuardar();
    });
  }
</script>

{#snippet elegir(que: string, anadir: string, puestos: number[], opciones: Opcion[], poner: (l: number[]) => void)}
  <div class="campo">
    <span>{que}</span>
    <div>
      {#each opciones.filter((o) => puestos.includes(o.id)) as o (o.id)}
        <button
          class="btn sutil"
          type="button"
          aria-label="Quitar {o.nombre}"
          onclick={() => poner(puestos.filter((v) => v !== o.id))}
        >
          {o.nombre} ✕
        </button>
      {/each}
      <select
        aria-label={anadir}
        value=""
        onchange={(e) => {
          const v = Number(e.currentTarget.value);
          e.currentTarget.value = '';
          if (v) poner([...puestos, v]);
        }}
      >
        <option value="">{anadir}…</option>
        {#each opciones.filter((o) => !puestos.includes(o.id)) as o (o.id)}<option value={o.id}>
            {o.nombre}
          </option>{/each}
      </select>
    </div>
  </div>
{/snippet}

<form class="formulario" onsubmit={guardar}>
  {@render elegir('Máquinas', 'Añadir una máquina', activos, maquinas, (l) => (activos = l))}
  {@render elegir('Tipos de máquina', 'Añadir un tipo', clases, todasClases, (l) => (clases = l))}
  {@render elegir('Documentos', 'Añadir un documento', documentos, docs, (l) => (documentos = l))}
  <div class="campo">
    <span>Carnés y autorizaciones</span>
    <VariosMaestro lista="habilitaciones" anadir="Añadir uno…" bind:valores={habilitaciones} />
  </div>
  <div class="campo">
    <span>Inspecciones obligatorias</span>
    <VariosMaestro lista="inspecciones" anadir="Añadir una…" bind:valores={inspecciones} />
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn" type="button" onclick={alCerrar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    max-width: 640px;
  }
  .fila {
    display: flex;
    gap: 10px;
  }
</style>
