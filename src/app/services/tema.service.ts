import { Injectable, signal } from '@angular/core';

/**
 * Las tres opciones que puede elegir la persona.
 *
 * `sistema` no es un tema: es delegar la decisión en la configuración
 * del teléfono o del computador, y seguirla si cambia mientras la app
 * está abierta.
 */
export type Tema = 'claro' | 'oscuro' | 'sistema';

const CLAVE = 'etf-tema';
const CLASE_OSCURA = 'ion-palette-dark';

/**
 * Decide si la app se ve clara u oscura.
 *
 * El trabajo real es una sola cosa: poner o sacar la clase
 * `ion-palette-dark` de la etiqueta <html>. De ahí para abajo todo lo
 * resuelve el CSS, porque las páginas usan tokens (ver global.scss).
 *
 * La elección se guarda en el navegador, no en la base de datos: es
 * una preferencia de este dispositivo, no de la cuenta. Alguien puede
 * querer la app oscura en su teléfono y clara en el computador del
 * colegio, y además así funciona antes de iniciar sesión.
 */
@Injectable({ providedIn: 'root' })
export class TemaService {
  /** Lo que la persona eligió. */
  readonly preferencia = signal<Tema>('sistema');

  /** Lo que se está viendo ahora mismo. Útil para el ícono del botón. */
  readonly oscuroActivo = signal<boolean>(true);

  private consultaSistema: MediaQueryList | null = null;

  /**
   * Se llama una vez al arrancar la app.
   *
   * Si el navegador no deja leer el almacenamiento (ventana privada con
   * las cookies bloqueadas), no es un error que valga la pena mostrar:
   * se sigue con el tema del sistema y la app funciona igual.
   */
  inicializar(): void {
    let guardado: Tema | null = null;

    try {
      const valor = localStorage.getItem(CLAVE);
      if (valor === 'claro' || valor === 'oscuro' || valor === 'sistema') {
        guardado = valor;
      }
    } catch {
      guardado = null;
    }

    this.preferencia.set(guardado ?? 'sistema');

    if (typeof window !== 'undefined' && window.matchMedia) {
      this.consultaSistema = window.matchMedia('(prefers-color-scheme: dark)');

      // Si el sistema cambia de tema mientras la app está abierta, la
      // app lo sigue — pero solo si la persona no eligió un tema fijo.
      this.consultaSistema.addEventListener('change', () => {
        if (this.preferencia() === 'sistema') this.aplicar();
      });
    }

    this.aplicar();
  }

  /** Cambia el tema y lo recuerda para la próxima vez. */
  cambiar(tema: Tema): void {
    this.preferencia.set(tema);

    try {
      localStorage.setItem(CLAVE, tema);
    } catch {
      // Sin almacenamiento el cambio vale solo para esta visita.
    }

    this.aplicar();
  }

  /**
   * Alterna entre claro y oscuro.
   *
   * Pensado para un botón de un solo toque. Deja la preferencia fija en
   * lo contrario de lo que se ve ahora, aunque viniera de `sistema`:
   * si alguien aprieta el botón es porque quiere decidir él.
   */
  alternar(): void {
    this.cambiar(this.oscuroActivo() ? 'claro' : 'oscuro');
  }

  /** ¿Qué tiene configurado el sistema operativo? */
  private sistemaEnOscuro(): boolean {
    return this.consultaSistema?.matches ?? true;
  }

  private aplicar(): void {
    const oscuro =
      this.preferencia() === 'sistema'
        ? this.sistemaEnOscuro()
        : this.preferencia() === 'oscuro';

    this.oscuroActivo.set(oscuro);
    document.documentElement.classList.toggle(CLASE_OSCURA, oscuro);

    // Le dice al navegador de qué color pintar las barras de scroll y
    // los controles nativos. Sin esto quedan oscuros sobre fondo claro.
    document.documentElement.style.colorScheme = oscuro ? 'dark' : 'light';
  }
}
