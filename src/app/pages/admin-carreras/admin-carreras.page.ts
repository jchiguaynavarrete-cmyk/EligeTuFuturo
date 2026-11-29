import { Component, OnInit, inject } from '@angular/core';
import { BotonTemaComponent } from 'src/app/components/boton-tema/boton-tema.component';
import { CommonModule } from '@angular/common';
import { addIcons } from 'ionicons';
import { arrowBackOutline } from 'ionicons/icons';
import { FormsModule } from '@angular/forms';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonSearchbar,
  IonToolbar,
} from '@ionic/angular/standalone';
import { RouterModule } from '@angular/router';

import { CarrerasService, CarreraDoc } from '../../services/carreras.service';

@Component({
  selector: 'app-admin-carreras',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    IonContent,
    IonHeader,
    IonToolbar,
    IonButton,
    IonSearchbar,
    IonButtons,
    IonIcon,
    BotonTemaComponent,
  ],
  templateUrl: './admin-carreras.page.html',
  styleUrls: ['./admin-carreras.page.scss'],
})
export class AdminCarrerasPage implements OnInit {
  private carrerasService = inject(CarrerasService);

  constructor() {
    addIcons({ arrowBackOutline });
  }

  carreras: CarreraDoc[] = [];
  filtradas: CarreraDoc[] = [];

  searchTerm = '';
  vista: 'activas' | 'inactivas' | 'todas' = 'activas';

  /**
   * Acota por cuándo se subió la carrera.
   *
   * No es un capricho: con tres mil filas en el catálogo, encontrar las
   * diez que acabas de cargar a mano es imposible. 'todas' es el estado
   * normal y no toca nada.
   */
  subidas: 'todas' | 'hoy' | 'semana' | 'con-fecha' = 'todas';

  pageSize = 50;

  // ✅ TIPADO COMPATIBLE CON getDocs() / AngularFire
  cursor: number | null = null;

  cargando = false;

  ngOnInit() {
    void this.recargar();
  }

  async recargar(): Promise<void> {
    this.carreras = [];
    this.filtradas = [];
    this.cursor = null;
    await this.cargarMas(true);
  }

  async cargarMas(reset = false): Promise<void> {
    if (this.cargando) return;
    this.cargando = true;

    try {
      const res = await this.carrerasService.getCarrerasAdminPage({
        vista: this.vista,
        subidas: this.subidas,
        pageSize: this.pageSize,
        cursor: reset ? null : this.cursor,
      });

      this.carreras = [...this.carreras, ...res.items];
      this.cursor = res.cursor;

      this.aplicarFiltros();
    } catch (err: unknown) {
      console.error('Admin carreras cargarMas error:', err);
    } finally {
      this.cargando = false;
    }
  }

  onVistaChange(): void {
    void this.recargar();
  }

  /**
   * La fecha, dicha como la diría una persona.
   *
   * La base guarda en UTC; `toLocaleString` la pasa a la hora de aquí,
   * que es la que el administrador reconoce como "cuando lo subí".
   */
  cuandoSubida(iso?: string | null): string {
    if (!iso) return '';

    const f = new Date(iso);
    if (isNaN(f.getTime())) return '';

    const hora = f.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
    const hoy = new Date();
    const mismoDia = (a: Date, b: Date) => a.toDateString() === b.toDateString();

    if (mismoDia(f, hoy)) return `hoy ${hora}`;

    const ayer = new Date(hoy);
    ayer.setDate(hoy.getDate() - 1);
    if (mismoDia(f, ayer)) return `ayer ${hora}`;

    return `${f.toLocaleDateString('es-CL')} ${hora}`;
  }

  aplicarFiltros(): void {
    const term = (this.searchTerm || '').toLowerCase().trim();

    this.filtradas = this.carreras.filter((c) => {
      if (!term) return true;

      return (
        (c.carrera || '').toLowerCase().includes(term) ||
        (c.nombre_institucion || '').toLowerCase().includes(term) ||
        (c.sede || '').toLowerCase().includes(term) ||
        (c.region_sede || '').toLowerCase().includes(term) ||
        (c.area_cineunesco || '').toLowerCase().includes(term) ||
        (c.horario || '').toLowerCase().includes(term) ||
        (c.codigo_carrera || '').toLowerCase().includes(term)
      );
    });
  }

  trackById(_: number, c: CarreraDoc): string {
    return c.id;
  }

  async toggleActiva(c: CarreraDoc, ev: Event): Promise<void> {
    ev.stopPropagation();

    const accion = c.activa ? 'desactivar' : 'activar';
    const ok = confirm(`¿Seguro que deseas ${accion} "${c.carrera}"?`);
    if (!ok) return;

    await this.carrerasService.setCarreraActiva(c.id, !c.activa);

    // ✅ actualizar local sin recargar toda la lista
    const idx = this.carreras.findIndex((x) => x.id === c.id);
    if (idx >= 0) this.carreras[idx] = { ...this.carreras[idx], activa: !c.activa };

    this.aplicarFiltros();
  }

  get totalCargadas(): number {
    return this.carreras.length;
  }

  get puedeCargarMas(): boolean {
    return !!this.cursor && !this.cargando;
  }
}
