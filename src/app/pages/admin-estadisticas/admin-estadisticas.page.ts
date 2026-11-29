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
    return (
      this.datos.mas_vistas.length > 0 ||
      this.datos.mas_buscado.length > 0 ||
      this.datos.mas_guardadas.length > 0
    );
  }

  trackPorNombre(_: number, f: FilaUso): string {
    return f.nombre;
  }
}
