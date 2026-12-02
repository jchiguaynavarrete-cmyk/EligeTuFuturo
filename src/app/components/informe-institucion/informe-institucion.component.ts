import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastController } from '@ionic/angular';

import {
  FilaInforme,
  InformeInstitucion,
  InformeInstitucionService,
} from 'src/app/services/informe-institucion.service';
import { descargarInformeExcel } from 'src/app/services/reporte-institucion';
import { nombreBonito } from 'src/app/models/nombre-bonito.model';

/**
 * El informe de orientación, dentro de la pestaña Áreas.
 *
 * Áreas es la pantalla donde ya se mira el panorama del catálogo; para
 * una institución, la pregunta natural ahí es "¿y los míos?". Por eso
 * el informe va aquí y no en una pantalla aparte que nadie visitaría.
 *
 * No se comprueba el rol en el navegador: se pide el informe y, si la
 * base lo niega —porque quien pregunta no es una institución, o su plan
 * venció—, el componente no se dibuja. La única comprobación que vale
 * es la de la base.
 */
@Component({
  selector: 'app-informe-institucion',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './informe-institucion.component.html',
  styleUrls: ['./informe-institucion.component.scss'],
})
export class InformeInstitucionComponent implements OnInit {
  private servicio = inject(InformeInstitucionService);
  private toastCtrl = inject(ToastController);

  datos: InformeInstitucion | null = null;
  cargando = true;
  descargando = false;

  /** Nombres de la base en MAYÚSCULAS, mostrados como "Enfermería". */
  readonly bonito = nombreBonito;

  /** Cuántos días mira el informe. */
  dias = 30;

  readonly plazos = [
    { dias: 7, nombre: 'Última semana' },
    { dias: 30, nombre: 'Últimos 30 días' },
    { dias: 365, nombre: 'Este año' },
  ];

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  async cambiarPlazo(dias: number): Promise<void> {
    if (dias === this.dias) return;
    this.dias = dias;
    await this.cargar();
  }

  private async cargar(): Promise<void> {
    this.cargando = true;

    const desde = new Date();
    desde.setDate(desde.getDate() - this.dias);

    try {
      this.datos = await this.servicio.informe(desde, new Date());
    } catch (err) {
      // Lo normal para un estudiante: la base niega el informe y aquí
      // no se dibuja nada. No es un error que haya que mostrar.
      this.datos = null;
    } finally {
      this.cargando = false;
    }
  }

  /** Los tres rankings de la tarjeta. */
  get bloques(): { titulo: string; ayuda: string; datos: FilaInforme[]; vacio: string }[] {
    const d = this.datos;
    if (!d) return [];

    return [
      {
        titulo: 'Las áreas que más les interesan',
        ayuda: 'Según las carreras que guardaron en favoritos.',
        datos: d.areas,
        vacio: 'Aparecen cuando tus estudiantes guarden carreras.',
      },
      {
        titulo: 'Las carreras más guardadas',
        ayuda: 'Mirar una carrera es curiosidad; guardarla es interés.',
        datos: d.mas_guardadas,
        vacio: 'Todavía no han guardado ninguna.',
      },
      {
        titulo: 'Lo que más buscan',
        ayuda: 'Lo que escriben en el buscador del catálogo.',
        datos: d.mas_buscado,
        vacio: 'Aún no hay búsquedas en este período.',
      },
    ];
  }

  get hayMovimiento(): boolean {
    return !!this.datos && this.datos.estudiantes_activos > 0;
  }

  /** Ancho de la barrita, medido contra la primera fila. */
  ancho(fila: FilaInforme, lista: FilaInforme[]): number {
    const mayor = lista[0]?.veces ?? 0;
    if (!mayor) return 0;
    return Math.max(6, (fila.veces / mayor) * 100);
  }

  trackPorNombre(_: number, f: FilaInforme): string {
    return f.nombre;
  }

  async descargar(): Promise<void> {
    if (!this.datos) return;

    this.descargando = true;
    try {
      await descargarInformeExcel(this.datos);
    } catch (err: any) {
      console.error('No se pudo generar el informe:', err);
      const toast = await this.toastCtrl.create({
        message: 'No pudimos generar el archivo. Intenta nuevamente.',
        duration: 3000,
      });
      await toast.present();
    } finally {
      this.descargando = false;
    }
  }
}
