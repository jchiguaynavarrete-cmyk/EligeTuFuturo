import { Injectable, computed, signal } from '@angular/core';

/**
 * Opciones de accesibilidad de la pantalla: tamaño del texto y alto
 * contraste. Son las mismas que ofrecen ClaveÚnica y los sitios del
 * Estado, así que estudiantes y familias ya las conocen.
 *
 * Se guardan en este navegador y se aplican sobre <html>:
 *   - data-texto="1..3" y --a11y-zoom: agranda el contenido de cada
 *     página (la app usa tamaños en píxeles, así que se escala el
 *     contenido completo, como el zoom del navegador).
 *   - clase "contraste-alto": colores de máximo contraste.
 * Los estilos están en global.scss.
 */

const CLAVE = 'etf-accesibilidad';

/** Niveles de tamaño: 100 %, 115 %, 130 %, 150 %. */
export const NIVELES_TEXTO = [1, 1.15, 1.3, 1.5];

interface Preferencias {
  nivelTexto: number;
  contraste: boolean;
}

@Injectable({ providedIn: 'root' })
export class AccesibilidadService {
  readonly nivelTexto = signal(0);
  readonly contraste = signal(false);

  readonly porcentaje = computed(() => Math.round(NIVELES_TEXTO[this.nivelTexto()] * 100));
  readonly puedeAgrandar = computed(() => this.nivelTexto() < NIVELES_TEXTO.length - 1);
  readonly puedeAchicar = computed(() => this.nivelTexto() > 0);

  /** Se llama al iniciar la app, antes de pintar la primera pantalla. */
  inicializar(): void {
    try {
      const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Partial<Preferencias> | null;
      if (guardado) {
        const n = Number(guardado.nivelTexto);
        this.nivelTexto.set(Number.isInteger(n) && n >= 0 && n < NIVELES_TEXTO.length ? n : 0);
        this.contraste.set(!!guardado.contraste);
      }
    } catch {
      // Sin almacenamiento (modo privado, etc.): se usan los valores normales.
    }
    this.aplicar();
  }

  agrandar(): void {
    if (this.puedeAgrandar()) this.cambiar({ nivelTexto: this.nivelTexto() + 1 });
  }

  achicar(): void {
    if (this.puedeAchicar()) this.cambiar({ nivelTexto: this.nivelTexto() - 1 });
  }

  alternarContraste(): void {
    this.cambiar({ contraste: !this.contraste() });
  }

  restablecer(): void {
    this.cambiar({ nivelTexto: 0, contraste: false });
  }

  private cambiar(p: Partial<Preferencias>): void {
    if (p.nivelTexto !== undefined) this.nivelTexto.set(p.nivelTexto);
    if (p.contraste !== undefined) this.contraste.set(p.contraste);
    try {
      localStorage.setItem(
        CLAVE,
        JSON.stringify({ nivelTexto: this.nivelTexto(), contraste: this.contraste() })
      );
    } catch {
      // Si no se puede guardar, igual se aplica en esta visita.
    }
    this.aplicar();
  }

  private aplicar(): void {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    const nivel = this.nivelTexto();

    if (nivel > 0) {
      html.setAttribute('data-texto', String(nivel));
      html.style.setProperty('--a11y-zoom', String(NIVELES_TEXTO[nivel]));
    } else {
      html.removeAttribute('data-texto');
      html.style.removeProperty('--a11y-zoom');
    }

    html.classList.toggle('contraste-alto', this.contraste());
  }
}
