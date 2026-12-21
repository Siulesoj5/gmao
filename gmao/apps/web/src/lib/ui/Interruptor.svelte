<script lang="ts">
  /** Un interruptor (casilla con forma de palanca), con su texto o solo con una etiqueta para el lector de pantalla. */
  let {
    marcado = $bindable(false),
    texto = '',
    etiqueta,
    disabled = false,
    cambiar,
    borde = false,
  }: {
    marcado?: boolean;
    texto?: string;
    etiqueta?: string;
    disabled?: boolean;
    cambiar?: (v: boolean) => void;
    /** Con un borde alrededor, para la barra de herramientas. */
    borde?: boolean;
  } = $props();
</script>

<label class="interruptor" class:borde>
  <input
    type="checkbox"
    role="switch"
    bind:checked={marcado}
    {disabled}
    aria-label={texto ? undefined : etiqueta}
    onchange={(e) => cambiar?.(e.currentTarget.checked)}
  />
  <span class="palanca" aria-hidden="true"></span>
  {#if texto}<span>{texto}</span>{/if}
</label>

<style>
  .interruptor {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    cursor: pointer;
    position: relative;
  }
  .borde {
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 5px 10px;
    background: var(--hoja);
  }
  input {
    position: absolute;
    opacity: 0;
    width: 1px;
    height: 1px;
  }
  .palanca {
    width: 30px;
    height: 17px;
    border-radius: 9px;
    background: var(--border);
    position: relative;
    flex: none;
    transition: background 0.12s;
  }
  .palanca::after {
    content: '';
    position: absolute;
    left: 2px;
    top: 2px;
    width: 13px;
    height: 13px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.12s;
  }
  input:checked + .palanca {
    background: var(--accent);
  }
  input:checked + .palanca::after {
    transform: translateX(13px);
  }
  input:focus-visible + .palanca {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  input:disabled + .palanca {
    opacity: 0.5;
  }
</style>
