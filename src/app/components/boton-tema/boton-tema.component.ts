import { Component, ElementRef, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';

import { TemaService } from 'src/app/services/tema.service';
import { AccesibilidadService } from 'src/app/services/accesibilidad.service';

/**
 * Controles de pantalla de la esquina: alto contraste, achicar y agrandar
 * el texto (como en ClaveÚnica), y el botón de claro/oscuro.
 *
 * Están en todas las pantallas que ya tenían el botón de tema, así que
 * cualquier persona —con o sin sesión— los encuentra en el mismo lugar.
 * En pantallas angostas las tres opciones se agrupan detrás de un botón
 * "Aa" para no tapar el título.
 *
 * El botón de tema muestra el ícono de lo que va a pasar si lo aprietas,
 * no de lo que estás viendo: si la app está oscura, muestra un sol.
 */
@Component({
  selector: 'app-boton-tema',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './boton-tema.component.html',
  styleUrls: ['./boton-tema.component.scss'],
})
export class BotonTemaComponent {
  private tema = inject(TemaService);
  private host = inject(ElementRef<HTMLElement>);
  readonly a11y = inject(AccesibilidadService);

  oscuro = this.tema.oscuroActivo;

  /** En el celular: si el grupo de opciones está desplegado. */
  abierto = false;

  /** Lo que lee el lector de pantalla tras cada cambio. */
  anuncio = '';

  alternar(): void {
    this.tema.alternar();
  }

  get etiqueta(): string {
    return this.oscuro() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  }

  agrandar(): void {
    this.a11y.agrandar();
    this.anunciar(`Texto al ${this.a11y.porcentaje()} %`);
  }

  achicar(): void {
    this.a11y.achicar();
    this.anunciar(`Texto al ${this.a11y.porcentaje()} %`);
  }

  contraste(): void {
    this.a11y.alternarContraste();
    this.anunciar(this.a11y.contraste() ? 'Alto contraste activado' : 'Alto contraste desactivado');
  }

  private anunciar(texto: string): void {
    // Se vacía primero para que el lector repita aunque el texto sea igual.
    this.anuncio = '';
    setTimeout(() => (this.anuncio = texto), 50);
  }

  /** Cierra el grupo al tocar fuera o con Escape. */
  @HostListener('document:click', ['$event'])
  alTocarFuera(e: Event): void {
    if (this.abierto && !this.host.nativeElement.contains(e.target as Node)) this.abierto = false;
  }

  @HostListener('document:keydown.escape')
  alEscape(): void {
    this.abierto = false;
  }
}
