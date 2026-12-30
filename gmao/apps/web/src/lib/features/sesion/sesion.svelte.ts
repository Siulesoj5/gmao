// La sesión en la pantalla: quién ha entrado, entrar, salir, la primera cuenta y el cambio de contraseña obligado.

import { api, ApiError, type Esquema } from '#lib/api/client.ts';
import { restricciones } from '#lib/features/restricciones/mias.svelte.ts';
import { type Idioma, traducir } from '#lib/i18n/idiomas.ts';

export type Yo = Esquema<'Yo'>;
export type Permiso = Yo['permisos'][number];
export type EstadoSesion = 'cargando' | 'primera-cuenta' | 'fuera' | 'dentro' | 'sin-conexion';

export class Sesion {
  estado = $state<EstadoSesion>('cargando');
  yo = $state<Yo | null>(null);

  constructor(private readonly fetcher: typeof fetch = (...a) => fetch(...a)) {}

  /** El idioma de la interfaz que ha elegido la persona (español si no ha elegido otro). */
  get idioma(): Idioma {
    return this.yo?.preferencias.idioma ?? 'es';
  }

  /** Un texto de la interfaz en el idioma de la persona. */
  t(texto: string): string {
    return traducir(texto, this.idioma);
  }

  /** ¿Puede la persona que ha entrado hacer esto? La pantalla solo esconde; quien decide es el servidor. */
  puede(permiso: Permiso): boolean {
    return this.yo?.permisos.includes(permiso) ?? false;
  }

  /** Pregunta al servidor quién soy; si no hay sesión, si falta crear la primera cuenta. */
  async cargar(): Promise<void> {
    try {
      this.yo = await api('GET', '/api/yo', { fetcher: this.fetcher });
      this.estado = 'dentro';
    } catch (e) {
      this.yo = null;
      if (!(e instanceof ApiError) || e.status !== 401) {
        this.estado = 'sin-conexion';
        return;
      }
      const s = await api('GET', '/api/estado-inicial', { fetcher: this.fetcher }).catch(() => ({
        necesitaPrimeraCuenta: false,
      }));
      this.estado = s.necesitaPrimeraCuenta ? 'primera-cuenta' : 'fuera';
    }
  }

  async entrar(email: string, password: string): Promise<void> {
    await api('POST', '/api/entrar', { body: { email, password }, fetcher: this.fetcher });
    await this.cargar();
  }

  /** El código que falta después de la contraseña. */
  async segundoFactor(codigo: string): Promise<void> {
    await api('POST', '/api/entrar/segundo-factor', { body: { codigo }, fetcher: this.fetcher });
    await this.cargar();
  }

  /** Confirmar la identidad antes de una operación sensible. */
  async verificar(con: { codigo: string } | { password: string }): Promise<void> {
    await api('POST', '/api/yo/verificar', { body: con, fetcher: this.fetcher });
  }

  /** El servidor ha cerrado la sesión (por no usarla, o desde otro sitio): se vuelve a la pantalla de entrar. */
  perdida(): void {
    if (this.estado !== 'dentro') return;
    this.yo = null;
    this.estado = 'fuera';
  }

  /** `demo`: carga además los datos de demostración (un grupo con varias plantas). */
  async primeraCuenta(nombre: string, email: string, password: string, demo = false): Promise<void> {
    await api('POST', '/api/primera-cuenta', { body: { nombre, email, password, demo }, fetcher: this.fetcher });
    await this.cargar();
  }

  /** ¿Está activado este módulo en la organización en la que se trabaja? */
  tieneModulo(modulo: Yo['modulos'][number]): boolean {
    return this.yo?.modulos.includes(modulo) ?? false;
  }

  /** Pasa a trabajar en otra organización. Todo lo que se ve cambia, así que se vuelve a cargar la pantalla. */
  async cambiarOrganizacion(organizacion_id: number): Promise<void> {
    await api('PUT', '/api/organizacion-activa', { body: { organizacion_id }, fetcher: this.fetcher });
    await this.cargar();
    // Las restricciones por campo son de cada organización.
    restricciones.olvidar();
  }

  async cambiarContrasena(password: string, actual?: string): Promise<void> {
    await api('POST', '/api/yo/contrasena', { body: { password, actual }, fetcher: this.fetcher });
    await this.cargar();
  }

  /** Un administrador pasa a ver el programa como otra persona (solo lectura). */
  async verComo(usuario_id: number): Promise<void> {
    await api('POST', '/api/ver-como', { body: { usuario_id }, fetcher: this.fetcher });
    await this.cargar();
  }

  async dejarDeVerComo(): Promise<void> {
    await api('DELETE', '/api/ver-como', { fetcher: this.fetcher });
    await this.cargar();
  }

  async salir(): Promise<void> {
    await api('POST', '/api/salir', { fetcher: this.fetcher }).catch(() => undefined);
    this.yo = null;
    this.estado = 'fuera';
  }
}
