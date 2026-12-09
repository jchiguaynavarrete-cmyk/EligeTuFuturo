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
import {
  TipoReporte,
  PeriodoReporte,
  periodoDiario,
  periodoMensual,
  textoPeriodo,
  descargarReporteExcel,
} from 'src/app/services/reporte-interes';
import { InteresGeneralService } from 'src/app/services/interes-general.service';
import { descargarInteresGeneralExcel } from 'src/app/services/reporte-interes-general';

/**
 * Los tres reportes que se pueden bajar.
 *
 * 'diario' y 'mensual' son el registro de eventos de un día o de un
 * mes. 'general' es otra cosa: el interés acumulado de TODAS las
 * cuentas, con la comparación entre colegios y la evolución mes a mes,
 * que ningún colegio puede ver.
 *
 * Van en el mismo panel porque quien llega ahí busca lo mismo: el
 * Excel. Cuál de los tres, lo decide después.
 */
type ModoReporte = TipoReporte | 'general';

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

  // ---------------- Reporte en Excel (diario o mensual) ----------------
  reporteAbierto = false;
  tipoReporte: ModoReporte = 'diario';
  /** "AAAA-MM-DD" y "AAAA-MM": el formato de los campos de fecha y mes. */
  fechaReporte = AdminEstadisticasPage.hoyISO();
  mesReporte = AdminEstadisticasPage.hoyISO().slice(0, 7);
  generandoReporte = false;
  errorReporte = '';
  registrosDelPeriodo: number | null = null;

  private static hoyISO(): string {
    const d = new Date();
    const dd = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`;
  }

  /** Para no dejar elegir fechas futuras en los campos. */
  readonly hoy = AdminEstadisticasPage.hoyISO();
  readonly mesActual = AdminEstadisticasPage.hoyISO().slice(0, 7);

  // ---------------- Interés general (todas las cuentas) ----------------
  private interesGeneral = inject(InteresGeneralService);

  /** Días hacia atrás del informe general. 0 = todo el tiempo. */
  ventanaGeneral = 0;

  readonly ventanasGenerales: { dias: number; texto: string }[] = [
    { dias: 0, texto: 'Todo el tiempo' },
    { dias: 365, texto: 'Último año' },
    { dias: 90, texto: 'Últimos 90 días' },
    { dias: 30, texto: 'Últimos 30 días' },
  ];

  elegirVentanaGeneral(dias: number): void {
    this.ventanaGeneral = dias;
    this.errorReporte = '';
  }

  get periodoReporte(): PeriodoReporte | null {
    // El general no se arma con un día ni con un mes: lo resuelve la
    // base a partir de una ventana en días.
    if (this.tipoReporte === 'general') return null;

    if (this.tipoReporte === 'diario') {
      return /^\d{4}-\d{2}-\d{2}$/.test(this.fechaReporte) ? periodoDiario(this.fechaReporte) : null;
    }
    return /^\d{4}-\d{2}$/.test(this.mesReporte) ? periodoMensual(this.mesReporte) : null;
  }

  get textoPeriodoReporte(): string {
    const p = this.periodoReporte;
    return p ? textoPeriodo(p) : '';
  }

  /**
   * Cuántos registros entrarían, para avisar antes de descargar.
   *
   * Se pregunta a la base, así que es una consulta: se dispara al abrir
   * el panel y al cambiar la fecha, no en cada repintado.
   */
  async contarDelPeriodo(): Promise<void> {
    // El general no muestra "se incluirán N registros": no baja filas
    // sueltas, baja cifras ya sumadas.
    if (this.tipoReporte === 'general') {
      this.registrosDelPeriodo = null;
      return;
    }

    const p = this.periodoReporte;
    if (!p) {
      this.registrosDelPeriodo = null;
      return;
    }

    try {
      const filas = await this.uso.eventosEntre(p.desde, p.hasta);
      this.registrosDelPeriodo = filas.length;
    } catch (err) {
      console.error('No se pudo contar el período:', err);
      this.registrosDelPeriodo = null;
    }
  }

  async alternarReporte(): Promise<void> {
    this.reporteAbierto = !this.reporteAbierto;
    this.errorReporte = '';
    if (this.reporteAbierto) await this.contarDelPeriodo();
  }

  async elegirTipoReporte(tipo: ModoReporte): Promise<void> {
    this.tipoReporte = tipo;
    this.errorReporte = '';
    await this.contarDelPeriodo();
  }

  async cambiarFecha(valor: string, mes = false): Promise<void> {
    if (mes) this.mesReporte = valor;
    else this.fechaReporte = valor;
    this.errorReporte = '';
    await this.contarDelPeriodo();
  }

  /**
   * El informe general: todas las cuentas, no un día ni un colegio.
   *
   * Las cifras las suma la base, así que aquí no se baja ni una fila
   * de evento: llega el resumen hecho y se dibuja el Excel.
   */
  async descargarGeneral(): Promise<void> {
    this.errorReporte = '';
    this.generandoReporte = true;

    try {
      const datos = await this.interesGeneral.obtener(this.ventanaGeneral);

      if (!datos || datos.estudiantes === 0) {
        this.errorReporte = 'Todavía no hay cuentas de estudiante registradas.';
        return;
      }

      await descargarInteresGeneralExcel(datos);
    } catch (err) {
      console.error('No se pudo generar el informe general:', err);
      this.errorReporte = 'No pudimos generar el archivo. Intenta nuevamente.';
    } finally {
      this.generandoReporte = false;
    }
  }

  async descargarReporte(): Promise<void> {
    if (this.tipoReporte === 'general') {
      await this.descargarGeneral();
      return;
    }

    const p = this.periodoReporte;
    if (!p) {
      this.errorReporte = this.tipoReporte === 'diario' ? 'Elige un día.' : 'Elige un mes.';
      return;
    }

    this.errorReporte = '';
    this.generandoReporte = true;

    try {
      const eventos = await this.uso.eventosEntre(p.desde, p.hasta);
      this.registrosDelPeriodo = eventos.length;

      if (!eventos.length) {
        this.errorReporte = `No hay registros para ${textoPeriodo(p)}. Prueba con otra fecha.`;
        return;
      }

      await descargarReporteExcel(p, eventos, this.uso.resumenDe(eventos));
    } catch (err) {
      console.error('No se pudo generar el Excel:', err);
      this.errorReporte = 'No pudimos generar el archivo. Intenta nuevamente.';
    } finally {
      this.generandoReporte = false;
    }
  }

  trackPorNombre(_: number, f: FilaUso): string {
    return f.nombre;
  }
}
