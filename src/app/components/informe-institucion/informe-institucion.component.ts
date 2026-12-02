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

type Periodo = 'mensual' | 'anual';

/** Una conclusión escrita a partir de las cifras, no un número más. */
interface Hallazgo {
  tono: 'bueno' | 'dato' | 'ojo';
  titulo: string;
  detalle: string;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/**
 * El informe de orientación, dentro de la pestaña Áreas.
 *
 * Áreas es donde ya se mira el panorama del catálogo; para una
 * institución, la pregunta natural ahí es "¿y los míos?". Por eso el
 * informe va aquí y no en una pantalla aparte que nadie visitaría.
 *
 * No se comprueba el rol en el navegador: se pide el informe y, si la
 * base lo niega —porque quien pregunta no es una institución, o su plan
 * venció—, el componente no se dibuja. La única comprobación que vale
 * es la de la base.
 *
 * Las cifras solas no sirven a un orientador: "9 vistas" no se lleva a
 * un consejo de profesores. Por eso abajo hay hallazgos escritos en
 * castellano, con lo que conviene hacer.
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

  periodo: Periodo = 'mensual';

  /** "AAAA-MM" y "AAAA": lo que muestran los campos de mes y año. */
  mes = InformeInstitucionComponent.hoyISO().slice(0, 7);
  anio = InformeInstitucionComponent.hoyISO().slice(0, 4);

  readonly mesActual = InformeInstitucionComponent.hoyISO().slice(0, 7);

  private static hoyISO(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  }

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  // ------------------------------------------------------------------
  // Período
  // ------------------------------------------------------------------

  /** "diciembre de 2026" o "2026", según lo elegido. */
  get textoPeriodo(): string {
    if (this.periodo === 'anual') return this.anio;
    const [a, m] = this.mes.split('-').map(Number);
    return `${MESES[(m || 1) - 1]} de ${a}`;
  }

  private get desde(): Date {
    if (this.periodo === 'anual') return new Date(Number(this.anio), 0, 1);
    const [a, m] = this.mes.split('-').map(Number);
    return new Date(a, (m || 1) - 1, 1);
  }

  private get hasta(): Date {
    if (this.periodo === 'anual') return new Date(Number(this.anio) + 1, 0, 1);
    const [a, m] = this.mes.split('-').map(Number);
    return new Date(a, m || 1, 1);
  }

  async elegirPeriodo(periodo: Periodo): Promise<void> {
    if (periodo === this.periodo) return;
    this.periodo = periodo;
    await this.cargar();
  }

  async cambiarMes(valor: string): Promise<void> {
    if (!valor) return;
    this.mes = valor;
    await this.cargar();
  }

  async cambiarAnio(valor: string): Promise<void> {
    if (!/^\d{4}$/.test(valor)) return;
    this.anio = valor;
    await this.cargar();
  }

  private async cargar(): Promise<void> {
    this.cargando = true;

    try {
      this.datos = await this.servicio.informe(this.desde, this.hasta);
    } catch {
      // Lo normal para un estudiante: la base niega el informe y aquí
      // no se dibuja nada. No es un error que haya que mostrar.
      this.datos = null;
    } finally {
      this.cargando = false;
    }
  }

  // ------------------------------------------------------------------
  // Las cuatro cifras
  // ------------------------------------------------------------------

  /** Qué parte de los vinculados usó la aplicación en el período. */
  get participacion(): number {
    const d = this.datos;
    if (!d || !d.estudiantes) return 0;
    return Math.round((d.estudiantes_activos / d.estudiantes) * 100);
  }

  /** Carreras distintas que alguien abrió o guardó. */
  get carrerasExploradas(): number {
    const d = this.datos;
    if (!d) return 0;

    const vistas = new Set<string>();
    d.mas_vistas.forEach((f) => vistas.add((f.nombre || '').toUpperCase()));
    d.mas_guardadas.forEach((f) => vistas.add((f.nombre || '').toUpperCase()));
    vistas.delete('');
    return vistas.size;
  }

  get cifras(): { valor: string; titulo: string; detalle: string }[] {
    const d = this.datos;
    if (!d) return [];

    return [
      {
        valor: String(d.estudiantes),
        titulo: d.estudiantes === 1 ? 'estudiante vinculado' : 'estudiantes vinculados',
        detalle: 'Cuentas asociadas a tu institución',
      },
      {
        valor: this.participacion + '%',
        titulo: 'participación',
        detalle: 'Usaron la app en el período',
      },
      {
        valor: String(this.carrerasExploradas),
        titulo: this.carrerasExploradas === 1 ? 'carrera explorada' : 'carreras exploradas',
        detalle: 'Abiertas o guardadas como favoritas',
      },
      {
        valor: String(d.clics_admision),
        titulo: 'cerca de postular',
        detalle: 'Visitaron un sitio de admisión',
      },
    ];
  }

  // ------------------------------------------------------------------
  // Las dos tarjetas
  // ------------------------------------------------------------------

  /** Áreas con su porcentaje sobre el total, de mayor a menor. */
  get areas(): { nombre: string; veces: number; porcentaje: number }[] {
    const d = this.datos;
    if (!d) return [];

    const total = d.areas.reduce((s, a) => s + a.veces, 0) || 1;
    return d.areas.slice(0, 5).map((a) => ({
      nombre: a.nombre,
      veces: a.veces,
      porcentaje: Math.round((a.veces / total) * 100),
    }));
  }

  /** Las carreras que más interés despertaron: lo guardado pesa más. */
  get carreras(): FilaInforme[] {
    const d = this.datos;
    if (!d) return [];
    return (d.mas_guardadas.length ? d.mas_guardadas : d.mas_vistas).slice(0, 5);
  }

  // ------------------------------------------------------------------
  // Hallazgos
  // ------------------------------------------------------------------

  /**
   * Las conclusiones, escritas a partir de las cifras.
   *
   * Un orientador no lleva "9 vistas" a un consejo de profesores; lleva
   * "el interés se concentra en Salud, conviene invitar a esas
   * instituciones". Eso es lo que se arma aquí.
   */
  get hallazgos(): Hallazgo[] {
    const d = this.datos;
    if (!d) return [];

    const lista: Hallazgo[] = [];
    const alumnos = (n: number) => (n === 1 ? 'estudiante' : 'estudiantes');

    // 1. Participación
    if (!d.estudiantes) {
      lista.push({
        tono: 'ojo',
        titulo: 'Todavía no hay estudiantes vinculados',
        detalle:
          'Entrega el código de tu colegio, que está en Mi plan. Cada estudiante ' +
          'lo escribe una vez en Mi cuenta y desde ahí este informe se llena solo.',
      });
      return lista;
    }

    if (this.participacion >= 60) {
      lista.push({
        tono: 'bueno',
        titulo: `${this.participacion}% de tus estudiantes ya está explorando`,
        detalle:
          `De ${d.estudiantes} ${alumnos(d.estudiantes)} vinculados, ` +
          `${d.estudiantes_activos} usó la app en el período. Ya se puede trabajar ` +
          'la orientación con datos reales.',
      });
    } else if (d.estudiantes_activos === 0) {
      lista.push({
        tono: 'ojo',
        titulo: 'Nadie usó la aplicación en este período',
        detalle:
          `Tienes ${d.estudiantes} ${alumnos(d.estudiantes)} vinculados, pero ninguno ` +
          'entró. Prueba con un período más largo, o recuérdalo en clase.',
      });
    } else {
      lista.push({
        tono: 'ojo',
        titulo: `Solo ${this.participacion}% está usando la aplicación`,
        detalle:
          `${d.estudiantes_activos} de ${d.estudiantes} ${alumnos(d.estudiantes)}. ` +
          'Una sesión guiada en la sala de computación suele subir mucho esta cifra.',
      });
    }

    // 2. Área dominante
    const area = this.areas[0];
    if (area) {
      lista.push({
        tono: 'dato',
        titulo: `${this.bonito(area.nombre)} concentra el interés (${area.porcentaje}%)`,
        detalle:
          `${area.veces} ${area.veces === 1 ? 'carrera guardada' : 'carreras guardadas'} ` +
          'de esa área. Conviene invitar a instituciones que la impartan a una charla ' +
          'o visita.',
      });
    }

    // 3. Intención de postular
    if (d.clics_admision > 0) {
      lista.push({
        tono: 'bueno',
        titulo: `${d.clics_admision} ${d.clics_admision === 1 ? 'visita' : 'visitas'} a sitios de admisión`,
        detalle:
          'Están en etapa de decisión: conviene reforzar fechas de postulación, ' +
          'becas y gratuidad antes de que cierren los plazos.',
      });
    }

    // 4. Región
    const region = d.regiones[0];
    if (region) {
      const total = d.regiones.reduce((s, r) => s + r.veces, 0) || 1;
      const pct = Math.round((region.veces / total) * 100);
      lista.push({
        tono: 'dato',
        titulo: `La región más mirada es ${this.bonito(region.nombre)}`,
        detalle:
          `${pct}% del interés apunta a carreras de esa región. Si queda lejos, ` +
          'conviene hablar de costos de traslado y de residencia.',
      });
    }

    return lista;
  }

  get hayMovimiento(): boolean {
    return !!this.datos && this.datos.estudiantes_activos > 0;
  }

  trackPorNombre(_: number, f: { nombre: string }): string {
    return f.nombre;
  }

  async descargar(): Promise<void> {
    if (!this.datos) return;

    this.descargando = true;
    try {
      await descargarInformeExcel(this.datos);
    } catch (err) {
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
