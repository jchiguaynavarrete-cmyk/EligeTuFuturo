import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AlertController, ToastController } from '@ionic/angular';

import { CodigoColegio, VinculoColegioService } from 'src/app/services/vinculo-colegio.service';

/**
 * El código que el colegio entrega a sus estudiantes.
 *
 * Vive en "Mi plan", que es donde el encargado mira su contrato: ahí
 * mismo encuentra lo que necesita dictarle a sus cursos.
 *
 * Solo se muestra si la base devuelve un código, y la base solo lo
 * devuelve a una cuenta de institución. Si falla, el componente
 * desaparece en vez de dejar un recuadro roto en una pantalla que no es
 * suya.
 */
@Component({
  selector: 'app-codigo-colegio',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './codigo-colegio.component.html',
  styleUrls: ['./codigo-colegio.component.scss'],
})
export class CodigoColegioComponent implements OnInit {
  private vinculo = inject(VinculoColegioService);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  datos: CodigoColegio | null = null;
  cargando = true;

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  private async cargar(): Promise<void> {
    this.cargando = true;
    try {
      this.datos = await this.vinculo.miCodigo();
    } catch (err) {
      // No es una cuenta de institución, o la base no respondió: la
      // pantalla sigue funcionando sin esta tarjeta.
      console.warn('No se pudo leer el código del colegio:', err);
      this.datos = null;
    } finally {
      this.cargando = false;
    }
  }

  async copiar(): Promise<void> {
    if (!this.datos) return;

    try {
      await navigator.clipboard.writeText(this.datos.codigo);
      await this.avisar('Código copiado.');
    } catch {
      // Sin permiso para el portapapeles: el código está a la vista y
      // se puede escribir a mano.
      await this.avisar('Copia el código a mano: ' + this.datos.codigo);
    }
  }

  /**
   * Cambiar el código.
   *
   * Se pregunta porque el anterior deja de servir: quien lo tenga
   * anotado y no se haya vinculado todavía se queda fuera.
   */
  async renovar(): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: '¿Cambiar el código?',
      message:
        'El código actual dejará de funcionar. Los estudiantes que ya se ' +
        'vincularon siguen igual; los que aún no, van a necesitar el nuevo.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Cambiar', role: 'cambiar' },
      ],
    });

    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'cambiar') return;

    try {
      this.datos = await this.vinculo.renovarCodigo();
      await this.avisar('Listo: este es el código nuevo.');
    } catch (err: any) {
      console.error(err);
      await this.avisar(err?.message || 'No pudimos cambiar el código.');
    }
  }

  async actualizar(): Promise<void> {
    await this.cargar();
  }

  private async avisar(mensaje: string): Promise<void> {
    const toast = await this.toastCtrl.create({ message: mensaje, duration: 2600 });
    await toast.present();
  }
}
