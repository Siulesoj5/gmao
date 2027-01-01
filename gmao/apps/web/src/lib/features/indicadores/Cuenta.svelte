<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';
  import { cifra } from './catalogo.ts';
  import type { Datos } from './propios.ts';

  /** Donde se escribe la cuenta: las cifras se ponen pulsándolas y abajo se ve lo que saldría con los datos de verdad. */
  let {
    cifras,
    formula = $bindable(),
    porcentaje = $bindable(),
    decimales,
  }: { cifras: Datos['cifras']; formula: string; porcentaje: boolean; decimales: number } = $props();
  const probar = (body: { formula: string; porcentaje: boolean; desde: string; hasta: string }) =>
    api('POST', '/api/indicadores/propios/probar', { body });
  type Prueba = Awaited<ReturnType<typeof probar>>;
  let caja = $state<HTMLTextAreaElement>();
  let prueba = $state.raw<Prueba | null>(null);
  let fallo = $state('');
  const hasta = fechaLocal();
  const desde = sumarDias(hasta, -365);

  $effect(() => {
    const body = { formula, porcentaje, desde, hasta };
    if (!formula.trim()) {
      prueba = null;
      fallo = '';
      return;
    }
    let vale = true;
    const espera = setTimeout(() => {
      probar(body).then(
        (r) => {
          if (vale) [prueba, fallo] = [r, ''];
        },
        (e: unknown) => {
          if (vale) [prueba, fallo] = [null, e instanceof Error ? e.message : 'No se puede calcular'];
        },
      );
    }, 400);
    return () => {
      vale = false;
      clearTimeout(espera);
    };
  });

  /** Mete un trozo donde está el cursor. */
  function poner(x: string) {
    const i = caja?.selectionStart ?? formula.length;
    const f = caja?.selectionEnd ?? i;
    const antes = formula.slice(0, i);
    const trozo = `${antes && !/[\s(]$/.test(antes) ? ' ' : ''}${x}`;
    formula = antes + trozo + formula.slice(f);
    requestAnimationFrame(() => {
      caja?.focus();
      caja?.setSelectionRange(i + trozo.length, i + trozo.length);
    });
  }
  const SIGNOS = [
    ...[
      { pone: '+', dice: '+' },
      { pone: '-', dice: '−' },
      { pone: '*', dice: '×' },
      { pone: '/', dice: '÷' },
    ],
    ...[
      { pone: '(', dice: '(' },
      { pone: ')', dice: ')' },
    ],
  ];
</script>

<div class="cuenta">
  <label>
    La cuenta
    <textarea
      rows="3"
      required
      maxlength="500"
      spellcheck="false"
      autocapitalize="off"
      placeholder="Pulsa las cifras de abajo o escribe"
      bind:value={formula}
      bind:this={caja}></textarea>
  </label>
  <div class="trozos">
    {#each SIGNOS as s (s.pone)}
      <button class="btn signo" type="button" onclick={() => poner(s.pone)}>{s.dice}</button>
    {/each}
    <label class="pct"><input type="checkbox" bind:checked={porcentaje} /> En tanto por ciento</label>
  </div>
  <div class="resultado" aria-live="polite">
    {#if fallo}<p class="error">{fallo}</p>
    {:else if prueba}
      <p>
        <strong>
          {prueba.valor === null ? 'No se puede calcular' : cifra(prueba.valor, { ...prueba, decimales })}
        </strong>
        en los últimos 12 meses. {prueba.legible}.
      </p>
      <p class="muted">
        {prueba.componentes.map((c) => `${c.nombre}: ${numero(c.valor, 2)}`).join(' · ')}{prueba.nota
          ? `. ${prueba.nota}.`
          : ''}
      </p>
    {:else}<p class="muted">Aquí sale lo que daría con tus datos de los últimos 12 meses.</p>{/if}
  </div>
  <div class="trozos">
    {#each cifras as c (c.clave)}
      <button class="btn cifra" type="button" title={c.clave} onclick={() => poner(c.clave)}>
        {c.nombre}{c.unidad ? ` (${c.unidad})` : ''}
      </button>
    {/each}
  </div>
  <details>
    <summary>Cosas que se pueden escribir</summary>
    <p>
      <code>si(averias &gt; 0; coste / averias; 0)</code> hace una cosa u otra. <code>min(a; b)</code> y
      <code>max(a; b)</code> se quedan con el menor o el mayor, y <code>abs(a)</code> quita el signo. Las partes se separan
      con punto y coma.
    </p>
  </details>
</div>

<style>
  .cuenta {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  label:not(.pct) {
    display: grid;
    gap: 4px;
  }
  textarea {
    width: 100%;
    font-family: ui-monospace, monospace;
  }
  .trozos {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .signo {
    min-width: 40px;
    justify-content: center;
  }
  .cifra {
    padding: 4px 10px;
    min-height: 0;
    font-size: 13px;
    font-weight: 400;
    text-align: left;
    white-space: normal;
  }
  .pct {
    margin-left: 8px;
  }
  .resultado p,
  details p {
    margin: 0 0 4px;
  }
  summary {
    cursor: pointer;
  }
</style>
