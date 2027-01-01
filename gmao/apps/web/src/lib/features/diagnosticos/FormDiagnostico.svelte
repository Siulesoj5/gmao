<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import { type Confianza, CONFIANZAS, type Resultado, RESULTADOS, type Tecnica, TECNICAS } from './vista.ts';

  /** Apuntar el informe de un especialista: qué ha visto, qué cree que pasa y qué espera. */
  let {
    activo = 0,
    alGuardar,
    alCancelar,
  }: { activo?: number; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  const sesion = leerSesion();
  const maquinas = api('GET', '/api/activos');
  const aparatos = api('GET', '/api/instrumentos').catch(() => []);
  const empresas = sesion.puede('proveedores.ver') ? api('GET', '/api/proveedores').catch(() => []) : [];
  const form = new EstadoForm();

  // svelte-ignore state_referenced_locally
  let activo_id = $state(activo);
  let tecnica = $state<Tecnica>('vibraciones');
  let fecha = $state(fechaLocal());
  let metodo = $state('');
  let carga = $state<number | null>(null);
  let velocidad = $state<number | null>(null);
  let condiciones = $state('');
  let aparato = $state(0);
  let empresa = $state(0);
  let especialista = $state('');
  let observacion = $state('');
  let diagnostico = $state('');
  let pronostico = $state('');
  let dias = $state<number | null>(null);
  let confianza = $state<Confianza | ''>('');
  let resultado = $state<Resultado>('bien');
  let recomendacion = $state('');
  /** Lo medido en los puntos de la máquina, por su id. */
  let enPuntos = $state<Record<number, number | null>>({});
  const vacia = () => ({
    nombre: '',
    valor: null as number | null,
    unidad: '',
    sentido: 'sube' as 'sube' | 'baja',
    alerta: null as number | null,
    alarma: null as number | null,
  });
  let otras = $state<ReturnType<typeof vacia>[]>([]);
  const puntos = $derived(
    activo_id ? api('GET', '/api/puntos', { query: { activo_id } }).then((l) => l.filter((p) => p.activo)) : [],
  );
  $effect(() => {
    void activo_id;
    enPuntos = {};
  });

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const medidas = [
        ...Object.entries(enPuntos).flatMap(([id, valor]) =>
          typeof valor === 'number' ? [{ punto_id: Number(id), valor }] : [],
        ),
        ...otras.map((m) => ({ ...m, valor: m.valor! })),
      ];
      const { id } = await api('POST', '/api/diagnosticos', {
        body: {
          ...{ activo_id, tecnica, fecha, metodo, condiciones, especialista, observacion, diagnostico, pronostico },
          ...{ carga_pct: carga, velocidad_rpm: velocidad, horizonte_dias: pronostico ? dias : null },
          ...{ instrumento_id: aparato || null, proveedor_id: empresa || null, confianza: confianza || null },
          ...{ resultado, recomendacion, medidas },
        },
      });
      alGuardar(id);
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  <label class="campo">
    <span>Máquina</span>
    <select required bind:value={activo_id}>
      <option value={0} disabled>Elige una</option>
      {#await maquinas then l}{#each l as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}{/await}
    </select>
  </label>
  <label class="campo">
    <span>Qué se ha mirado</span>
    <select bind:value={tecnica}>
      {#each Object.entries(TECNICAS) as [k, n] (k)}<option value={k}>{n}</option>{/each}
    </select>
  </label>
  <div class="campo"><span>Fecha</span><CampoFecha bind:value={fecha} required aria-label="Fecha" /></div>
  <label class="campo">
    <span>Quién lo ha hecho</span>
    <input maxlength="120" bind:value={especialista} />
  </label>
  {#await empresas then l}
    {#if l.length}
      <label class="campo">
        <span>De qué empresa</span>
        <select bind:value={empresa}>
          <option value={0}>De la casa</option>
          {#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
        </select>
      </label>
    {/if}
  {/await}
  {#await aparatos then l}
    {#if l.length}
      <label class="campo">
        <span>Con qué aparato</span>
        <select bind:value={aparato}>
          <option value={0}>No se sabe</option>
          {#each l as i (i.id)}<option value={i.id}>{i.codigo} · {i.nombre}</option>{/each}
        </select>
      </label>
    {/if}
  {/await}
  <label class="campo">
    <span>Método o norma</span>
    <input maxlength="200" bind:value={metodo} />
  </label>

  <h3>Cómo estaba la máquina</h3>
  <label class="campo">
    <span>Carga (%)</span>
    <input type="number" min="0" max="200" step="any" bind:value={carga} />
  </label>
  <label class="campo">
    <span>Velocidad (rpm)</span>
    <input type="number" min="0" max="1000000" step="any" bind:value={velocidad} />
  </label>
  <label class="campo">
    <span>Otras condiciones</span>
    <input maxlength="500" bind:value={condiciones} />
  </label>

  <h3>Qué se ha medido</h3>
  {#await puntos then l}
    {#each l as p (p.id)}
      <label class="campo">
        <span>{p.nombre} ({p.unidad})</span>
        <input type="number" step="any" placeholder="Sin medir" bind:value={enPuntos[p.id]} />
      </label>
    {/each}
  {/await}
  {#each otras as m, i (m)}
    <fieldset aria-label="Medida {i + 1}">
      <label>Qué<input required maxlength="120" bind:value={m.nombre} /></label>
      <label>Valor<input type="number" required step="any" bind:value={m.valor} /></label>
      <label>Unidad<input maxlength="20" bind:value={m.unidad} /></label>
      <label>
        Empeora cuando
        <select bind:value={m.sentido}><option value="sube">Sube</option><option value="baja">Baja</option></select>
      </label>
      <label>Alerta desde<input type="number" step="any" bind:value={m.alerta} /></label>
      <label>Alarma desde<input type="number" step="any" bind:value={m.alarma} /></label>
      <button class="btn sutil" type="button" onclick={() => (otras = otras.filter((x) => x !== m))}>Quitar</button>
    </fieldset>
  {/each}
  <p><button class="btn" type="button" onclick={() => otras.push(vacia())}>Añadir otra medida</button></p>

  <h3>Qué dice el informe</h3>
  <label class="campo">
    <span>Qué se ha visto</span>
    <textarea required maxlength="4000" bind:value={observacion}></textarea>
  </label>
  <label class="campo">
    <span>Qué se cree que pasa</span>
    <textarea maxlength="2000" bind:value={diagnostico}></textarea>
  </label>
  <label class="campo">
    <span>Qué se espera que pase</span>
    <textarea maxlength="2000" bind:value={pronostico}></textarea>
  </label>
  {#if pronostico.trim()}
    <label class="campo">
      <span>En cuántos días</span>
      <input type="number" min="1" max="3650" step="1" bind:value={dias} />
    </label>
  {/if}
  {#if diagnostico.trim() || pronostico.trim()}
    <label class="campo">
      <span>Qué confianza hay</span>
      <select bind:value={confianza}>
        <option value="">No se dice</option>
        {#each Object.entries(CONFIANZAS) as [k, n] (k)}<option value={k}>{n}</option>{/each}
      </select>
    </label>
  {/if}
  <label class="campo">
    <span>Resultado</span>
    <select bind:value={resultado}>
      {#each Object.entries(RESULTADOS) as [k, r] (k)}<option value={k}>{r.nombre}</option>{/each}
    </select>
  </label>
  <label class="campo">
    <span>Qué recomienda</span>
    <textarea maxlength="2000" bind:value={recomendacion}></textarea>
  </label>
  <p class="muted">Las fotos y el PDF del informe se añaden después de guardar.</p>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    grid-template-columns: minmax(0, 1fr);
  }
  fieldset {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: 8px;
    align-items: end;
    margin: 8px 0;
    padding: 10px 0;
    border: 0;
    border-bottom: 1px solid var(--border);
  }
  fieldset label {
    display: grid;
    gap: 4px;
    font-size: 13px;
  }
  fieldset input,
  fieldset select {
    width: 100%;
  }
  h3 {
    margin: 18px 0 4px;
  }
</style>
