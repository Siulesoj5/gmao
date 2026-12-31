<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Adjuntos from '#lib/features/adjuntos/Adjuntos.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import FormPapel from './FormPapel.svelte';
  import { CLASES, comoEsta, type Estado, type Papel } from './vista.ts';

  /**
   * Los títulos, carnés y autorizaciones de una persona, con su foto o PDF. Los apunta ella o quien lleva a las
   * personas, y los comprueba siempre otra.
   */
  let { persona, alCambiar }: { persona: number; alCambiar?: () => void } = $props();
  const sesion = leerSesion();
  const yo = sesion.yo?.id ?? 0;
  /** Quien solo consulta no apunta los suyos: se los apunta quien lleva a las personas. */
  const apunta = $derived(persona !== yo || sesion.puede('ordenes.avisar'));
  const hoy = fechaLocal();
  let lista = $state.raw<Papel[] | null>(null);
  let abierto = $state<number | null>(null);
  let poniendo = $state<{ papel?: Papel; renueva?: boolean } | null>(null);
  let decide = $state<Estado | null>(null);
  let nota = $state('');
  let ordenes = $state.raw<{ id: number; titulo: string }[]>([]);
  const form = new EstadoForm();

  async function cargar() {
    lista = await (persona === yo
      ? api('GET', '/api/habilitaciones/mias')
      : api('GET', '/api/habilitaciones/personas/{id}', { params: { id: persona } }));
  }
  $effect(() => {
    void persona;
    void cargar().catch(() => (lista = []));
  });
  function abrir(id: number | null) {
    [abierto, decide, nota, form.error] = [id, null, '', ''];
  }
  const hecho = async (dicho?: string) => {
    if (dicho) avisos.ok(dicho);
    await cargar();
    alCambiar?.();
  };
  function decidir(e: SubmitEvent, p: Papel) {
    e.preventDefault();
    void form.run(async () => {
      const r = await api('POST', '/api/habilitaciones/{id}/estado', {
        ...{ params: { id: p.id }, body: { estado: decide!, nota: nota.trim() } },
      });
      ordenes = r.ordenes;
      abrir(null);
      await hecho('Guardado');
    });
  }
  const borrar = (p: Papel) => {
    if (!confirm(`¿Borrar «${p.nombre}» y sus archivos?`)) return;
    void form.run(async () => {
      await api('DELETE', '/api/habilitaciones/{id}', { params: { id: p.id } });
      abrir(null);
      await hecho('Borrado');
    });
  };
  const PREGUNTA: Record<Estado, string> = {
    pendiente: '',
    valida: 'Qué has visto',
    suspendida: 'Por qué se suspende',
    retirada: 'Por qué se retira',
  };
</script>

{#if ordenes.length}
  <div class="panel" role="status">
    <p>Esa persona ya no puede hacer estas órdenes. Encárgaselas a otra:</p>
    <ul>
      {#each ordenes as o (o.id)}
        <li><a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.id}. {o.titulo}</a></li>
      {/each}
    </ul>
  </div>
{/if}
{#if lista}
  <ul class="papeles">
    {#each lista as p (p.id)}
      {@const e = comoEsta(p, hoy)}
      <li>
        <button
          class="cabeza"
          type="button"
          aria-expanded={abierto === p.id}
          onclick={() => abrir(abierto === p.id ? null : p.id)}
        >
          <span class="nombre">{p.nombre}</span>
          <span class="chapa {e.tono}">{e.nombre}</span>
          <span class="muted">
            {p.caduca ? `${p.caduca < hoy ? 'Caducó' : 'Caduca'} el ${fecha(p.caduca)}` : 'No caduca'}
          </span>
        </button>
        {#if abierto === p.id && !poniendo}
          <dl>
            {#if p.clase}<div>
                <dt>De qué clase es</dt>
                <dd>{CLASES[p.clase]}</dd>
              </div>{/if}
            {#if p.norma}<div>
                <dt>Norma</dt>
                <dd>{p.norma}</dd>
              </div>{/if}
            {#if p.emisor}<div>
                <dt>Quién lo da</dt>
                <dd>{p.emisor}</dd>
              </div>{/if}
            {#if p.numero}<div>
                <dt>Número</dt>
                <dd>{p.numero}</dd>
              </div>{/if}
            {#if p.alcance}<div>
                <dt>Para qué vale</dt>
                <dd>{p.alcance}</dd>
              </div>{/if}
            {#if p.emitida}<div>
                <dt>Fecha del papel</dt>
                <dd>{fecha(p.emitida)}</dd>
              </div>{/if}
            {#if p.desde && p.desde !== p.emitida}<div>
                <dt>Vale desde</dt>
                <dd>{fecha(p.desde)}</dd>
              </div>{/if}
            {#if p.decidida}
              <div>
                <dt>Última decisión</dt>
                <dd>{fecha(p.decidida.slice(0, 10))}{p.decidida_por ? `, ${p.decidida_por}` : ''}. {p.nota}</dd>
              </div>
            {/if}
          </dl>
          {#if p.estado === 'pendiente' || p.archivos}
            <!-- Una vez comprobado, nadie quita sus archivos: tampoco quien los subió. -->
            <Adjuntos
              entidad="habilitacion"
              id={p.id}
              yo={p.estado === 'pendiente' ? yo : 0}
              puedeSubir={p.estado === 'pendiente'}
              puedeBorrarTodo={p.estado === 'pendiente' && persona !== yo}
            />
          {/if}
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          {#if decide}
            <form class="formulario" onsubmit={(ev) => decidir(ev, p)}>
              <label class="campo">
                {PREGUNTA[decide]}
                <input
                  required={decide !== 'valida' || p.estado !== 'pendiente'}
                  maxlength="300"
                  placeholder={decide === 'valida' ? 'El carné original, a su nombre' : ''}
                  bind:value={nota}
                />
              </label>
              {#if decide === 'retirada'}<p class="muted">
                  No se puede deshacer. Si lo vuelve a tener, se apunta otro.
                </p>{/if}
              <div class="fila">
                <button class="btn primario" disabled={form.ocupado}>Guardar</button>
                <button class="btn" type="button" onclick={() => (decide = null)}>Cancelar</button>
              </div>
            </form>
          {:else}
            <div class="fila">
              {#if persona !== yo && (p.estado === 'pendiente' || p.estado === 'suspendida')}
                <button class="btn primario" type="button" onclick={() => (decide = 'valida')}>
                  {p.estado === 'pendiente' ? 'Lo he comprobado' : 'Vuelve a valer'}
                </button>
              {/if}
              {#if p.estado === 'pendiente'}
                <button class="btn" type="button" onclick={() => (poniendo = { papel: p })}>Corregir</button>
                <button class="btn" type="button" onclick={() => borrar(p)}>Borrar</button>
              {:else if p.estado === 'valida' && apunta}
                <button class="btn" type="button" onclick={() => (poniendo = { papel: p, renueva: true })}>
                  Renovar
                </button>
              {/if}
              {#if persona !== yo && p.estado === 'valida'}
                <button class="btn" type="button" onclick={() => (decide = 'suspendida')}>Suspender</button>
              {/if}
              {#if persona !== yo && (p.estado === 'valida' || p.estado === 'suspendida')}
                <button class="btn" type="button" onclick={() => (decide = 'retirada')}>Retirar</button>
              {/if}
            </div>
            {#if persona === yo && p.estado === 'pendiente'}
              <p class="muted">No cuenta hasta que lo compruebe otra persona.</p>
            {/if}
          {/if}
        {/if}
      </li>
    {:else}
      <li class="muted">Ninguno apuntado.</li>
    {/each}
  </ul>
  {#if poniendo}
    <FormPapel
      {persona}
      {...poniendo}
      alGuardar={(id) => {
        poniendo = null;
        abrir(id);
        void hecho();
      }}
      alCerrar={() => (poniendo = null)}
    />
  {:else if apunta}
    <button class="btn otro" type="button" onclick={() => (poniendo = {})}>Apuntar uno</button>
  {/if}
{/if}

<style>
  .otro {
    justify-self: start;
  }
  .papeles {
    list-style: none;
    padding: 0;
    margin: 0 0 12px;
  }
  .papeles > li {
    border-bottom: 1px solid var(--border);
    padding: 4px 0;
  }
  .cabeza {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    width: 100%;
    min-height: 44px;
    padding: 6px 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .nombre {
    flex: 1 1 200px;
    font-weight: 600;
  }
  dl {
    display: grid;
    gap: 6px;
    margin: 4px 0 12px;
  }
  dl > div {
    display: flex;
    flex-wrap: wrap;
    gap: 0 10px;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin: 10px 0;
  }
</style>
