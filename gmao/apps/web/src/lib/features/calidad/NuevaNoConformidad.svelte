<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import DatosPropios from './DatosPropios.svelte';
  import { camposDelTipo, type NoConformidad, ORIGENES, tiposDeHoy } from './vista.ts';

  /** Apuntar algo que no ha salido como debía. Lo demás se decide después, en su ficha. */
  let {
    orden = 0,
    maquina = 0,
    instrumento = 0,
    proveedor = 0,
    acordado = '',
    alGuardar,
    alCancelar,
  }: {
    orden?: number;
    maquina?: number;
    instrumento?: number;
    proveedor?: number;
    /** Lo que se había acordado, si viene de algo que no se ha cumplido. */
    acordado?: string;
    alGuardar: (id: number) => void;
    alCancelar: () => void;
  } = $props();
  const sesion = leerSesion();
  let titulo = $state('');
  let origen = $state<NoConformidad['origen']>(
    untrack(() => (instrumento ? 'medicion' : proveedor ? 'proveedor' : 'trabajo')),
  );
  let detectada = $state(fechaLocal());
  let descripcion = $state('');
  let requisito = $state(untrack(() => acordado));
  let evidencia = $state('');
  let contencion = $state('');
  let activo_id = $state(untrack(() => maquina));
  let proveedor_id = $state(untrack(() => proveedor));
  const maquinas = untrack(() => orden) ? null : api('GET', '/api/activos');
  let tipo_id = $state(0);
  const tipos = api('GET', '/api/tipos-no-conformidad').then(tiposDeHoy, () => []);
  const campos = api('GET', '/api/campos-calidad').catch(() => []);
  let valores = $state<Record<number, string>>({});
  let area_id = $state(0);
  const areas = api('GET', '/api/areas-calidad').then(
    (l) => l.filter((x) => x.vigente),
    () => [],
  );
  const form = new EstadoForm();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const suyos = camposDelTipo(await campos, tipo_id);
      const { id } = await api('POST', '/api/no-conformidades', {
        body: {
          ...{ titulo: titulo.trim(), origen, detectada, descripcion: descripcion.trim(), requisito: requisito.trim() },
          ...{ evidencia, contencion, orden_id: orden || null, activo_id: orden ? null : activo_id || null },
          proveedor_id: proveedor_id || null,
          instrumento_id: instrumento || null,
          tipo_id: tipo_id || null,
          datos: suyos.map((k) => ({ campo_id: k.id, valor: valores[k.id] ?? '' })),
          area_id: area_id || null,
        },
      });
      avisos.ok('Apuntada');
      alGuardar(id);
    });
  }
</script>

<PaginaFormulario
  icono="circle-alert"
  seccion="No conformidades"
  titulo="Nueva no conformidad"
  accion="Guardar"
  ocupado={form.ocupado}
  error={form.error}
  onsubmit={enviar}
  {alCancelar}
>
  {#snippet cabeza()}
    <input
      class="nombre-ficha"
      required
      maxlength="160"
      placeholder="Qué no ha salido bien, en una línea"
      aria-label="Título"
      bind:value={titulo}
    />
  {/snippet}
  <label class="campo">
    <span><Icono nombre="message-square" tamano={16} />Qué ha pasado</span>
    <textarea required maxlength="2000" placeholder="Lo que se ha visto, sin buscar culpables" bind:value={descripcion}
    ></textarea>
  </label>
  <label class="campo">
    <span><Icono nombre="list-checks" tamano={16} />Qué se incumple</span>
    <textarea
      required
      maxlength="1000"
      placeholder="La medida, el procedimiento o lo que pidió el cliente"
      bind:value={requisito}></textarea>
  </label>
  <label class="campo">
    <span><Icono nombre="search-check" tamano={16} />Cómo se sabe</span>
    <textarea maxlength="2000" placeholder="La medida que salió, una foto, el albarán" bind:value={evidencia}
    ></textarea>
  </label>
  <label class="campo">
    <span><Icono nombre="shield-check" tamano={16} />Qué se ha hecho ya</span>
    <textarea maxlength="2000" placeholder="Apartar las piezas, parar la máquina, avisar" bind:value={contencion}
    ></textarea>
  </label>
  {#await campos then l}<DatosPropios campos={camposDelTipo(l, tipo_id)} bind:valores nueva />{/await}
  {#snippet lado()}
    <div class="hoja-campos">
      {#await tipos then l}
        {#if l.length}
          {@const suyo = l.find((t) => t.id === tipo_id)}
          <label class="campo">
            <span><Icono nombre="tag" tamano={16} />Tipo</span>
            <select bind:value={tipo_id}>
              <option value={0}>Sin decir</option>
              {#each l as t (t.id)}<option value={t.id}>{t.nombre}</option>{/each}
            </select>
          </label>
          {#if suyo && (suyo.cuando || suyo.responsable)}
            <p class="muted">{suyo.cuando}{suyo.responsable ? ` La llevará ${suyo.responsable}.` : ''}</p>
          {/if}
        {/if}
      {/await}
      <label class="campo">
        <span><Icono nombre="blocks" tamano={16} />De dónde sale</span>
        <select bind:value={origen}>
          {#each Object.entries(ORIGENES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Cuándo se vio</span><CampoFecha required bind:value={detectada} />
      </label>
      {#if maquinas}
        <label class="campo">
          <span><Icono nombre="activos" tamano={16} />Máquina</span>
          <select bind:value={activo_id}>
            <option value={0}>Ninguna en concreto</option>
            {#await maquinas then l}
              {#each l as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
            {/await}
          </select>
        </label>
      {:else}
        <p class="muted">Queda unida a la orden {orden} y a su máquina.</p>
      {/if}
      {#await areas then l}
        {#if l.length}
          <label class="campo">
            <span><Icono nombre="map-pin" tamano={16} />Área</span>
            <select bind:value={area_id}>
              <option value={0}>{orden || activo_id ? 'La de la máquina' : 'Sin decir'}</option>
              {#each l as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
            </select>
          </label>
        {/if}
      {/await}
      {#if instrumento}<p class="muted">Queda unida al aparato de medida.</p>{/if}
      {#if sesion.puede('proveedores.ver')}
        <label class="campo">
          <span><Icono nombre="externos" tamano={16} />Proveedor</span><SelectorProveedor bind:valor={proveedor_id} />
        </label>
      {/if}
    </div>
  {/snippet}
</PaginaFormulario>
