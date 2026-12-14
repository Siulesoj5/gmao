import { mensajeDeError } from '#lib/api/client.ts';

/** Estado de un formulario que llama al servidor: ocupado mientras va y el mensaje de error si falla. */
export class EstadoForm {
  ocupado = $state(false);
  error = $state('');

  async run(accion: () => Promise<void>): Promise<void> {
    if (this.ocupado) return;
    this.ocupado = true;
    this.error = '';
    try {
      await accion();
    } catch (e) {
      this.error = mensajeDeError(e);
    } finally {
      this.ocupado = false;
    }
  }
}
