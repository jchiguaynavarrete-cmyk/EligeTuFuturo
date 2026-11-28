import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';

import { TemaService } from 'src/app/services/tema.service';

/**
 * Botón de un solo toque para cambiar entre claro y oscuro.
 *
 * Existe para las pantallas públicas —bienvenida, ingreso, la zona
 * institucional—, donde no hay pestaña Cuenta y por lo tanto no se
 * llega al panel de Apariencia. Quien visita la app por primera vez
 * también tiene derecho a verla como quiera.
 *
 * Muestra el ícono de lo que va a pasar si lo aprietas, no de lo que
 * estás viendo: si la app está oscura, muestra un sol, porque apretarlo
 * la aclara. Es la convención que usa casi todo el mundo y evita la
 * duda de "¿este ícono me dice dónde estoy o adónde voy?".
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

  oscuro = this.tema.oscuroActivo;

  alternar(): void {
    this.tema.alternar();
  }

  get etiqueta(): string {
    return this.oscuro() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  }
}
