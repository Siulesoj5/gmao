<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Esquema } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, numero } from '#lib/ui/formato.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Articulo, DECISIONES } from './analisis.ts';
  import SelectorRepuesto from './SelectorRepuesto.svelte';

  /** Qué se hace con un repuesto que no se usa o del que hay de más. Solo lo apunta: no mueve existencias. */
  let { articulo, alGuardar, alCancelar }: { articulo: Articulo; alGuardar: () => void; alCancelar: () => void } =
    $props();
  const form = new EstadoForm();
  // El formulario se abre de nuevo para cada repuesto.
  const antes = untrack(() => articulo.decision);
  let decision = $state<keyof typeof DECISIONES>(antes?.decision ?? 'consumir');
  let causa = $state(antes?.causa ?? '');
  let revisar_el = $state(antes?.revisar_el ?? '');
  let alternativa = $state(0);
  let lista = $state.raw<Esquema<'Repuesto'>[]>([]);
  void api('GET', '/api/almacen/repuestos').then(
    (l) => (lista = l),
    () => undefined,
  );
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/almacen/repuestos/{id}/sobrante', {
        params: { id: articulo.id },
        body: { decision, causa, alternativa_id: alternativa || null, revisar_el: revisar_el || null },
      });
      avisos.ok('Decisión guardada');
      alGuardar();
    });
  }
</script>

<PaginaFormulario
  icono="repuestos"
  seccion="Gasto y sobrantes"
  titulo="Qué se hace con {articulo.descripcion}"
  accion="Guardar"
  ocupado={form.ocupado}
  error={form.error}
  onsubmit={guardar}
  {alCancelar}
>
  <p class="muted">
    Hay {numero(articulo.existencias)}
    {articulo.unidad}, que valen {euros(articulo.valor)}. Queda apuntado y no cambia las existencias.
  </p>
  <label class="campo">
    <span>Qué se hace</span>
    <select bind:value={decision}>
      {#each Object.entries(DECISIONES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
    </select>
  </label>
  <label class="campo">
    <span>Por qué</span>
    <textarea
      required
      rows="3"
      maxlength="500"
      placeholder="Por ejemplo, la máquina que lo usaba ya no está"
      bind:value={causa}></textarea>
  </label>
  <label class="campo">
    <span>Lo sustituye</span>
    <SelectorRepuesto bind:valor={alternativa} bind:lista quitar={[articulo.id]} vacio="Ninguno" />
  </label>
  <label class="campo">
    <span>Volver a mirarlo el</span>
    <input type="date" bind:value={revisar_el} />
  </label>
</PaginaFormulario>
