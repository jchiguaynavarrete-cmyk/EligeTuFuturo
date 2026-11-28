import { BotonTemaComponent } from 'src/app/components/boton-tema/boton-tema.component';
import { Component, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { IonContent, IonIcon, IonSpinner
} from '@ionic/angular/standalone';

import { addIcons } from 'ionicons';
import {
  analyticsOutline,
  compassOutline,
  documentTextOutline,
  peopleOutline,
  ribbonOutline,
  schoolOutline,
} from 'ionicons/icons';

import { Observable, of } from 'rxjs';
import { catchError, map, startWith } from 'rxjs/operators';

import { PlanesService } from 'src/app/services/planes.service';
import { Plan } from 'src/app/models/planes.model';

type EstadoPlanes = {
  cargando: boolean;
  error: string;
  planes: Plan[];
};

/**
 * Landing pública para instituciones.
 *
 * No exige sesión: quien evalúa contratar —un director, un DAEM, un SLEP—
 * necesita ver la propuesta antes de crear una cuenta. El orden es
 * deliberado: primero el valor, después lo que recibe, y los precios al
 * final, cuando ya sabe de qué se trata.
 */
@Component({
  selector: 'app-landing-institucional',
  standalone: true,
  templateUrl: './landing-institucional.page.html',
  styleUrls: ['./landing-institucional.page.scss'],
  imports: [CommonModule, IonContent, IonIcon, IonSpinner, BotonTemaComponent],
})
export class LandingInstitucionalPage {
  private planesService = inject(PlanesService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  /** El contenedor que desplaza la página; lo usa verPlanes(). */
  @ViewChild(IonContent) contenido?: IonContent;

  /**
   * Quien llega desde el botón «Ver planes» de la bienvenida entra con
   * ?ver=planes y la página baja sola hasta ahí.
   *
   * Quien llega normalmente ve la propuesta desde arriba, que es como
   * tiene que ser: los precios se entienden después de saber qué es.
   */
  ionViewDidEnter(): void {
    if (this.route.snapshot.queryParamMap.get('ver') !== 'planes') return;
    this.bajarAPlanesCuandoCargue();
  }

  /**
   * Las tarjetas de plan vienen de la base de datos. Si se desplaza
   * antes de que lleguen, la sección mide apenas el título y el salto
   * queda corto, con los planes abajo de la pantalla. Por eso espera a
   * que la sección tenga altura real.
   */
  private bajarAPlanesCuandoCargue(intento = 0): void {
    const seccion = document.getElementById('planes');

    if (seccion && seccion.offsetHeight > 240) {
      this.verPlanes();
      return;
    }

    // Unos tres segundos de margen. Si la base no responde en ese plazo,
    // baja igual: mejor mostrar el aviso de error que no moverse.
    if (intento >= 25) {
      if (seccion) this.verPlanes();
      return;
    }

    setTimeout(() => this.bajarAPlanesCuandoCargue(intento + 1), 120);
  }

  estado$: Observable<EstadoPlanes>;

  /** Lo que recibe la institución. Es la vista previa de beneficios. */
  readonly beneficios = [
    {
      icono: 'analytics-outline',
      titulo: 'Reportes por curso',
      texto:
        'Qué áreas concentran el interés de cada 4° medio, para preparar la orientación con datos y no con impresiones.',
    },
    {
      icono: 'compass-outline',
      titulo: 'Orientación con evidencia',
      texto:
        'Tus orientadores ven qué carreras exploran los estudiantes y dónde se concentran las dudas.',
    },
    {
      icono: 'people-outline',
      titulo: 'Cobertura para todo el nivel',
      texto:
        'Acceso para todos los estudiantes de 4° medio del establecimiento, sin costo para las familias.',
    },
    {
      icono: 'document-text-outline',
      titulo: 'Reporte directivo',
      texto:
        'Un consolidado para el equipo directivo con la evolución del proceso vocacional del nivel.',
    },
  ];

  readonly argumentos = [
    'Decisiones vocacionales informadas reducen el cambio de carrera y la deserción en primer año.',
    'El estudiante compara carreras, instituciones y puntajes reales antes de postular.',
    'El establecimiento acompaña el proceso con datos, no con suposiciones.',
  ];

  constructor() {
    addIcons({
      analyticsOutline,
      compassOutline,
      documentTextOutline,
      peopleOutline,
      ribbonOutline,
      schoolOutline,
    });

    this.estado$ = this.planesService.listarPlanesActivos().pipe(
      map((planes) => ({ cargando: false, error: '', planes })),
      catchError((err) => {
        console.error(err);
        return of({
          cargando: false,
          planes: [] as Plan[],
          error: 'No pudimos cargar los planes. Escríbenos y te enviamos la información.',
        });
      }),
      startWith({ cargando: true, error: '', planes: [] as Plan[] })
    );
  }

  verDemo(): void {
    this.router.navigateByUrl('/demo');
  }

  /**
   * Baja hasta la sección de planes, que está en esta misma página.
   *
   * No sirve el ancla `#planes` del navegador: la página vive dentro de
   * un `ion-content`, que desplaza su propio contenedor interno, así que
   * cambiar la dirección no movería nada.
   *
   * Se pide el desplazamiento al propio ion-content, que es quien sabe
   * dónde está su barra. El scrollIntoView de abajo queda como respaldo
   * por si la referencia todavía no está lista.
   */
  verPlanes(): void {
    const seccion = document.getElementById('planes');
    if (!seccion) return;

    if (this.contenido) {
      // Unos píxeles de aire arriba para que el título no quede pegado.
      this.contenido.scrollToPoint(0, Math.max(seccion.offsetTop - 16, 0), 450);
      return;
    }

    seccion.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /** Cada plan abre el formulario corto de contacto, no un pago. */
  solicitar(plan: Plan): void {
    this.router.navigate(['/institucional/contacto'], {
      queryParams: { plan: plan.id },
    });
  }

  contactoGeneral(): void {
    this.router.navigateByUrl('/institucional/contacto');
  }

  volver(): void {
    this.router.navigateByUrl('/bienvenida');
  }

  textoPrecio(plan: Plan): string {
    if (plan.requiereCotizacion) return 'Según convenio';
    if (!plan.requierePago) return 'Sin costo';
    if (plan.precio === null) return 'Por definir';

    return plan.precio.toLocaleString('es-CL', {
      style: 'currency',
      currency: 'CLP',
      maximumFractionDigits: 0,
    });
  }

  trackPorId(_: number, plan: Plan): string {
    return plan.id;
  }
}
