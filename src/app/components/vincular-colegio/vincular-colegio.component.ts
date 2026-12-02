import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AlertController, ToastController } from '@ionic/angular';

import { MiColegio, VinculoColegioService } from 'src/app/services/vinculo-colegio.service';

/**
 * "Mi colegio": donde el estudiante escribe el código que le dieron.
 *
 * Es voluntario y reversible, y la pantalla lo dice: el estudiante
 * entrega algo —que su colegio vea cifras de su curso— y tiene derecho
 * a saber exactamente qué, y a deshacerlo cuando quiera.
 */
@Component({
  selector: 'app-vincular-colegio',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './vincular-colegio.component.html',
  styleUrls: ['./vincular-colegio.component.scss'],
})
export class VincularColegioComponent implements OnInit {
  private vinculo = inject(VinculoColegioService);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  colegio: MiColegio = { vinculado: false };
  cargando = true;

  codigo = '';
  enviando = false;
  error = '';

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  private async cargar(): Promise<void> {
    this.cargando = true;
    try {
      this.colegio = await this.vinculo.miColegio();
    } catch (err) {
      console.warn('No se pudo leer el colegio:', err);
      this.colegio = { vinculado: false };
    } finally {
      this.cargando = false;
    }
  }

  /** El código se ve mejor en mayúsculas mientras se escribe. */
  onCodigo(valor: string): void {
    this.codigo = valor.toUpperCase();
    this.error = '';
  }

  async vincular(): Promise<void> {
    const escrito = this.codigo.trim();
    if (!escrito) {
      this.error = 'Escribe el código que te dio tu colegio.';
      return;
    }

    this.enviando = true;
    this.error = '';

    try {
      const nombre = await this.vinculo.vincular(escrito);
      this.codigo = '';
      await this.cargar();
      await this.avisar(`¡Listo! Quedaste vinculado a ${nombre}.`);
    } catch (err: any) {
      // El mensaje viene de la base y ya está escrito para leerse.
      this.error = err?.message || 'No pudimos vincularte. Revisa el código.';
    } finally {
      this.enviando = false;
    }
  }

  async desvincular(): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: '¿Salir del colegio?',
      message:
        'Tu colegio dejará de ver tu actividad dentro de sus cifras. Puedes ' +
        'volver a vincularte cuando quieras con el mismo código.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Salir', role: 'salir' },
      ],
    });

    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'salir') return;

    try {
      await this.vinculo.desvincular();
      await this.cargar();
      await this.avisar('Listo, ya no estás vinculado a ningún colegio.');
    } catch (err: any) {
      console.error(err);
      await this.avisar(err?.message || 'No pudimos desvincularte.');
    }
  }

  private async avisar(mensaje: string): Promise<void> {
    const toast = await this.toastCtrl.create({ message: mensaje, duration: 3000 });
    await toast.present();
  }
}
