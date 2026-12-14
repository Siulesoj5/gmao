<script lang="ts">
  import { aplicarTema, leerTema, NOMBRES_TEMA, siguienteTema } from './tema.ts';

  let tema = $state(leerTema());

  function cambiar() {
    tema = siguienteTema(tema);
    aplicarTema(tema);
  }
</script>

<button class="btn sutil" type="button" onclick={cambiar}>{NOMBRES_TEMA[tema]}</button>
