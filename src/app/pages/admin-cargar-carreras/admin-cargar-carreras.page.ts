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
import { AlertController, ToastController } from '@ionic/angular';

import {
  CargaCarrerasService,
  CargaMostrable,
  RevisionArchivo,
} from 'src/app/services/carga-carreras.service';

/**
 * Cargar carreras desde un archivo.
 *
 * Tiene tres momentos, y están separados a propósito: elegir el archivo,
 * ver qué trae, y recién entonces subirlo. Escribir en el catálogo sin
 * mostrar antes qué va a entrar es la forma segura de meter cuatro mil
 * filas repetidas sin que nadie se dé cuenta.
 */
@Component({
  selector: 'app-admin-cargar-carreras',
  standalone: true,
  templateUrl: './admin-cargar-carreras.page.html',
  styleUrls: ['./admin-cargar-carreras.page.scss'],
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
export class AdminCargarCarrerasPage implements OnInit {
  private carga = inject(CargaCarrerasService);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  /**
   * El total se pide al entrar y se vuelve a pedir al volver.
   *
   * Sirve de referencia: se mira antes de cargar y después, y la
   * diferencia dice si el lote llegó. Si falla, no se muestra un cero
   * —que se leería como "el catálogo está vacío"— sino nada.
   */
  async ngOnInit(): Promise<void> {
    await this.refrescarTotal();
  }

  ionViewWillEnter(): void {
    void this.refrescarTotal();
  }

  private async refrescarTotal(): Promise<void> {
    this.totalCatalogo = await this.carga.totalEnCatalogo().catch(() => null);
    await this.refrescarSubidas();
  }

  // ------------------------------------------------------------------
  // Lo que se ha subido desde aquí
  // ------------------------------------------------------------------

  /** Una entrada por carga, la más reciente primero. */
  cargas: CargaMostrable[] = [];

  /** Qué cargas están desplegadas. La primera se abre sola. */
  abiertas = new Set<number>();

  alternar(i: number): void {
    if (this.abiertas.has(i)) this.abiertas.delete(i);
    else this.abiertas.add(i);
  }

  get totalSubidas(): number {
    return this.cargas.reduce((n, c) => n + c.items.length, 0);
  }

  /** "hoy 20:45", "ayer 18:02" o la fecha, según cuándo fue. */
  cuando(iso: string): string {
    if (!iso) return 'carga anterior';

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

  private async refrescarSubidas(): Promise<void> {
    try {
      this.cargas = await this.carga.subidasDesdeAqui();
      // La última carga se muestra abierta: es la que se vino a mirar.
      if (this.cargas.length) this.abiertas.add(0);
    } catch (err) {
      console.error('No se pudo leer lo subido', err);
      this.cargas = [];
    }
  }

  /**
   * Vacía el listado, no el catálogo.
   *
   * Se pregunta igual, porque "limpiar" junto a una lista de carreras se
   * puede leer como borrarlas de la base.
   */
  async limpiarListado(): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Vaciar el listado',
      message:
        'Se borra solo esta lista, para empezar a contar de nuevo. Las ' +
        'carreras siguen en el catálogo.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Vaciar', role: 'vaciar' },
      ],
    });

    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'vaciar') return;

    this.carga.olvidarSubidas();
    this.cargas = [];
    this.abiertas.clear();
  }

  /** En qué paso va: elegir, revisar o terminado. */
  paso: 'elegir' | 'revision' | 'subiendo' | 'listo' = 'elegir';

  nombreArchivo = '';
  error = '';
  leyendo = false;

  revision: RevisionArchivo | null = null;

  /** Avance de la subida, para la barra. */
  hechas = 0;
  totalASubir = 0;

  resultado: { subidas: number; fallidas: number; error: string } | null = null;
  totalCatalogo: number | null = null;

  get porcentaje(): number {
    if (!this.totalASubir) return 0;
    return Math.round((this.hechas / this.totalASubir) * 100);
  }

  async onArchivo(evento: Event): Promise<void> {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) return;

    this.error = '';
    this.leyendo = true;
    this.nombreArchivo = archivo.name;

    try {
      const registros = await this.carga.leerArchivo(archivo);

      if (!registros.length) {
        this.error = 'El archivo no tiene ninguna carrera.';
        this.paso = 'elegir';
        return;
      }

      this.revision = await this.carga.revisar(registros);
      this.paso = 'revision';
    } catch (err: any) {
      console.error(err);
      this.error = err?.message || 'No pudimos leer el archivo.';
      this.paso = 'elegir';
    } finally {
      this.leyendo = false;
      // Se limpia el input para poder elegir el mismo archivo otra vez.
      input.value = '';
    }
  }

  volverAElegir(): void {
    this.paso = 'elegir';
    this.revision = null;
    this.resultado = null;
    this.nombreArchivo = '';
    this.error = '';
  }

  /**
   * Pide confirmación antes de escribir.
   *
   * Es la única pantalla del panel que agrega filas al catálogo que ven
   * todos los estudiantes, y lo que se sube no se puede deshacer desde
   * aquí: solo desactivar una por una.
   */
  async confirmarSubida(): Promise<void> {
    const cuantas = this.revision?.nuevas.length ?? 0;
    if (!cuantas) return;

    const alert = await this.alertCtrl.create({
      header: '¿Subir al catálogo?',
      message:
        `Se agregarán ${cuantas} carreras y quedarán visibles para los ` +
        `estudiantes. Para quitarlas después hay que desactivarlas una por una.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Subir', role: 'subir' },
      ],
    });

    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'subir') return;

    await this.subir();
  }

  private async subir(): Promise<void> {
    if (!this.revision) return;

    this.paso = 'subiendo';
    this.hechas = 0;
    this.totalASubir = this.revision.nuevas.length;

    try {
      this.resultado = await this.carga.subir(this.revision.nuevas, (hechas, total) => {
        this.hechas = hechas;
        this.totalASubir = total;
      });

      // Se anotan para poder mirarlas después: la tabla no guarda cuándo
      // se creó cada fila, así que la base no sabría cuáles son.
      if (this.resultado.subidas) {
        this.carga.anotarSubidas(
          this.revision.nuevas
            .map((f) => String(f['codigo_carrera'] ?? ''))
            .filter(Boolean),
          this.nombreArchivo
        );
      }

      this.totalCatalogo = await this.carga.totalEnCatalogo().catch(() => null);
      await this.refrescarSubidas();
      this.paso = 'listo';

      if (this.resultado.fallidas) {
        await this.aviso(
          `Subieron ${this.resultado.subidas}, fallaron ${this.resultado.fallidas}.`,
          5000
        );
      } else {
        await this.aviso(`Listo: ${this.resultado.subidas} carreras agregadas.`);
      }
    } catch (err: any) {
      console.error(err);
      this.resultado = { subidas: 0, fallidas: this.totalASubir, error: err?.message ?? '' };
      this.paso = 'listo';
      await this.aviso('No se pudo subir. Revisa el detalle.', 5000);
    }
  }

  private async aviso(mensaje: string, duracion = 2600): Promise<void> {
    const toast = await this.toastCtrl.create({ message: mensaje, duration: duracion });
    await toast.present();
  }
}
