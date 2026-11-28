import { Component, inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { RouterModule } from '@angular/router';

import { TemaService } from './services/tema.service';

@Component({
  selector: 'app-root',
  standalone: true,
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  imports: [IonApp, IonRouterOutlet, RouterModule],
})
export class AppComponent {
  private tema = inject(TemaService);

  constructor() {
    // Se aplica antes de pintar la primera pantalla, para que no se
    // alcance a ver el tema equivocado durante un parpadeo.
    this.tema.inicializar();
  }
}
