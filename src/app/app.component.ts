import { Component, inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { RouterModule } from '@angular/router';

import { TemaService } from './services/tema.service';
import { AccesibilidadService } from './services/accesibilidad.service';

@Component({
  selector: 'app-root',
  standalone: true,
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  imports: [IonApp, IonRouterOutlet, RouterModule],
})
export class AppComponent {
  private tema = inject(TemaService);
  private accesibilidad = inject(AccesibilidadService);

  constructor() {
    // Se aplica antes de pintar la primera pantalla, para que no se
    // alcance a ver el tema equivocado durante un parpadeo.
    this.tema.inicializar();

    // Lo mismo con el tamaño del texto y el alto contraste.
    this.accesibilidad.inicializar();
  }
}
