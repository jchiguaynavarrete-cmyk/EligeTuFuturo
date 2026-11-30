import { Component, OnInit, inject } from '@angular/core';
import { BotonTemaComponent } from 'src/app/components/boton-tema/boton-tema.component';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonToolbar,
} from '@ionic/angular/standalone';

import { FilaUso, ResumenUso, UsoService } from 'src/app/services/uso.service';
import { nombreBonito } from 'src/app/models/nombre-bonito.model';

/**
 * Estadísticas de uso.
 *
 * Tres rankings y cuatro cifras. Nada de gráficos de torta: con diez
 * filas y un número al lado se entiende igual y se lee más rápido.
 *
 * Los datos empiezan desde cero el día que esto se publica: antes la
 * aplicación no guardaba ningún rastro. El único ranking que nace con
 * historia es el de favoritas, porque esos sí estaban guardados.
 */
@Component({
  selector: 'app-admin-estadisticas',
  standalone: true,
  templateUrl: './admin-estadisticas.page.html',
  styleUrls: ['./admin-estadisticas.page.scss'],
  imports: [
    CommonModule,
    RouterLink,
    IonContent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    BotonTemaComponent,
  ],
})
export class AdminEstadisticasPage implements OnInit {
  private uso = inject(UsoService);

  datos: ResumenUso | null = null;
  cargando = true;
  error = '';

  /** Cuántos días mira el resumen. 0 es "desde siempre". */
  dias = 30;

  readonly plazos = [
    { dias: 7, nombre: 'Última semana' },
    { dias: 30, nombre: 'Últimos 30 días' },
    { dias: 0, nombre: 'Desde el inicio' },
  ];

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  ionViewWillEnter(): void {
    void this.cargar();
  }

  async cambiarPlazo(dias: number): Promise<void> {
    if (dias === this.dias) return;
    this.dias = dias;
    await this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando = true;
    this.error = '';

    try {
      this.datos = await this.uso.resumen(this.dias);
    } catch (err: any) {
      console.error('Estadísticas:', err);
      this.error = err?.message || 'No pudimos leer las estadísticas.';
      this.datos = null;
    } finally {
      this.cargando = false;
    }
  }

  /** Nombres de la base en MAYÚSCULAS, mostrados como "Enfermería". */
  readonly bonito = nombreBonito;

  /** Trazos SVG (viewBox 24) de los íconos de la sección. */
  private static readonly ICONOS = {
    lupa: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5',
    ojo: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    corazon: 'M12 20s-7-4.3-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.7-7 9-7 9z',
    salida: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
    mapa: 'M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12zM12 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    gente: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.6 3.1-5.5 7-5.5s7 1.9 7 5.5',
  };

  /** Las cifras de arriba: el resumen de un vistazo. */
  get cifras(): { valor: number; texto: string; icono: string }[] {
    const d = this.datos;
    const I = AdminEstadisticasPage.ICONOS;
    if (!d) return [];

    return [
      { valor: d.busquedas, texto: d.busquedas === 1 ? 'búsqueda' : 'búsquedas', icono: I.lupa },
      { valor: d.vistas, texto: d.vistas === 1 ? 'carrera abierta' : 'carreras abiertas', icono: I.ojo },
      { valor: d.favoritos, texto: d.favoritos === 1 ? 'guardada en favoritos' : 'guardadas en favoritos', icono: I.corazon },
      { valor: d.clics_admision, texto: d.clics_admision === 1 ? 'visita a admisión' : 'visitas a admisión', icono: I.salida },
      { valor: d.personas, texto: d.personas === 1 ? 'persona distinta' : 'personas distintas', icono: I.gente },
    ];
  }

  get bloques(): { titulo: string; ayuda: string; icono: string; datos: FilaUso[]; vacio: string; ancho?: boolean }[] {
    const d = this.datos;
    const I = AdminEstadisticasPage.ICONOS;
    if (!d) return [];

    return [
      {
        titulo: 'Las carreras más abiertas', icono: I.ojo, datos: d.mas_vistas, ancho: true,
        ayuda: 'Cuántas veces alguien desplegó el detalle para ver ponderaciones, arancel y vacantes.',
        vacio: 'Aparecen cuando alguien abre el detalle de una carrera.',
      },
      {
        titulo: 'Lo que más se busca', icono: I.lupa, datos: d.mas_buscado,
        ayuda: 'Si algo se busca mucho y no aparece, falta en el catálogo.',
        vacio: 'Aparece lo que se escribe en el buscador de Carreras.',
      },
      {
        titulo: 'Las más guardadas en favoritos', icono: I.corazon, datos: d.mas_guardadas,
        ayuda: 'Mirar una carrera es curiosidad; guardarla es interés.',
        vacio: 'Aparecen cuando alguien marca una carrera con el corazón.',
      },
      {
        titulo: 'Visitas a admisión por institución', icono: I.salida, datos: d.mas_admision,
        ayuda: 'Gente que salió hacia el sitio de la institución. Es lo que se le muestra al ofrecerle el servicio.',
        vacio: 'Aparecen al tocar “Ir al sitio de admisión” en una carrera.',
      },
      {
        titulo: 'Regiones con más interés', icono: I.mapa, datos: d.mas_regiones,
        ayuda: 'Se calcula con la región de la sede de las carreras abiertas.',
        vacio: 'Se llena a medida que se abren carreras.',
      },
    ];
  }

  /**
   * Ancho de la barrita de cada fila, medido contra la primera.
   *
   * La lista viene ordenada de mayor a menor, así que la de arriba es
   * siempre el 100% y el resto se lee de un vistazo contra ella.
   */
  ancho(fila: FilaUso, lista: FilaUso[]): number {
    const mayor = lista[0]?.veces ?? 0;
    if (!mayor) return 0;
    return Math.max(6, (fila.veces / mayor) * 100);
  }

  get hayAlgo(): boolean {
    if (!this.datos) return false;
    return this.bloques.some((b) => b.datos.length > 0);
  }

  trackPorNombre(_: number, f: FilaUso): string {
    return f.nombre;
  }
}
