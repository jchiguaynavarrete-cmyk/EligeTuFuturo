import { Component, inject } from '@angular/core';
import { BotonTemaComponent } from 'src/app/components/boton-tema/boton-tema.component';
import { CommonModule } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { AlertController, ToastController } from '@ionic/angular';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonButtons,
} from '@ionic/angular/standalone';

import { FechasPaesService, FechaPaes } from 'src/app/services/fechas-paes.service';
import { UsuarioService } from 'src/app/services/usuario.service';
import { AuthService } from 'src/app/services/auth.service';

/** Una fecha, ya con todo lo que la pantalla necesita saber de ella. */
interface HitoPaes extends FechaPaes {
  cuando: Date;
  dias: number;
  estado: 'pasada' | 'hoy' | 'proxima' | 'futura';
}


@Component({
  selector: 'app-calendario',
  templateUrl: './calendario.page.html',
  styleUrls: ['./calendario.page.scss'],
  standalone: true,
  imports: [CommonModule, IonContent, IonHeader, IonToolbar, BotonTemaComponent, IonButtons],
})
export class CalendarioPage {
  private fechasService = inject(FechasPaesService);
  private usuarioService = inject(UsuarioService);
  private authService = inject(AuthService);
  private alertCtrl = inject(AlertController);
  private toastCtrl = inject(ToastController);

  hitos: HitoPaes[] = [];
  cargando = true;
  error = '';
  esAdmin = false;

  ionViewWillEnter() {
    this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando = true;
    this.error = '';

    try {
      const [fechas, rol] = await Promise.all([
        this.fechasService.listar(),
        this.rolActual(),
      ]);

      this.esAdmin = rol === 'admin';
      this.hitos = this.prepararHitos(fechas);
    } catch (err) {
      console.error('No se pudieron cargar las fechas:', err);
      this.error = 'No pudimos cargar las fechas del proceso.';
      this.hitos = [];
    } finally {
      this.cargando = false;
    }
  }

  private async rolActual(): Promise<string | null> {
    const uid = this.authService.getUid();
    if (!uid) return null;

    try {
      const perfil = await firstValueFrom(this.usuarioService.getUsuario(uid));
      return perfil?.rol ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Calcula días restantes y estado de cada hito.
   *
   * Las fechas vienen como 'aaaa-mm-dd'. Construirlas con `new Date(texto)`
   * las interpreta en UTC y en Chile eso corre el día hacia atrás, así que
   * se arman leyendo los números por separado.
   */
  private prepararHitos(fechas: FechaPaes[]): HitoPaes[] {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    const preparados: HitoPaes[] = fechas.map((f) => {
      const [a, m, d] = f.fecha.split('-').map(Number);
      const cuando = new Date(a, m - 1, d);

      const dias = Math.round((cuando.getTime() - hoy.getTime()) / 86400000);

      let estado: HitoPaes['estado'];
      if (dias < 0) estado = 'pasada';
      else if (dias === 0) estado = 'hoy';
      else estado = 'futura';

      return { ...f, cuando, dias, estado };
    });

    // La primera que todavía no ocurre es la que importa: se destaca.
    const siguiente = preparados.find((h) => h.dias > 0);
    if (siguiente) siguiente.estado = 'proxima';

    return preparados;
  }

  get hayPendientes(): boolean {
    return this.hitos.some((h) => h.dias >= 0);
  }

  /** La próxima, para el resumen de arriba. */
  get proxima(): HitoPaes | undefined {
    return this.hitos.find((h) => h.estado === 'proxima' || h.estado === 'hoy');
  }

  textoDias(h: HitoPaes): string {
    if (h.dias === 0) return 'Es hoy';
    if (h.dias === 1) return 'Falta 1 día';
    if (h.dias > 1) return `Faltan ${h.dias} días`;
    if (h.dias === -1) return 'Fue ayer';
    return `Hace ${Math.abs(h.dias)} días`;
  }

  /** Las que todavía no ocurren: las únicas que vale la pena agendar. */
  get pendientes(): HitoPaes[] {
    return this.hitos.filter((h) => h.dias >= 0);
  }

  /**
   * Descarga el hito como archivo de calendario (.ics).
   *
   * El archivo lo agrega al calendario del teléfono o del computador, y
   * es ese calendario el que avisa (una semana antes y el día anterior),
   * aunque la estudiante no vuelva a abrir la app. No necesita permisos
   * ni servidor.
   */
  async agendar(h: HitoPaes): Promise<void> {
    await this.descargarIcs([h], this.aNombreArchivo(h.titulo));
  }

  /** Todas las fechas pendientes en un solo archivo. */
  async agendarTodas(): Promise<void> {
    const pendientes = this.pendientes;
    if (!pendientes.length) return;
    await this.descargarIcs(pendientes, 'calendario-paes');
  }

  /**
   * Enlace para agregar el hito directo en Google Calendar.
   *
   * En Android el .ics suele quedar en Descargas sin abrir el calendario;
   * este enlace evita ese paso. Google no acepta recordatorios por enlace:
   * usa los avisos que la persona tenga configurados por defecto.
   */
  enlaceGoogle(h: HitoPaes): string {
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: h.titulo,
      dates: `${this.aIcsDia(h.cuando)}/${this.aIcsDia(this.diaSiguiente(h.cuando))}`,
      details: h.descripcion ?? '',
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  private async descargarIcs(hitos: HitoPaes[], nombre: string): Promise<void> {
    try {
      const ics = this.construirIcs(hitos);
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);

      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = `${nombre}.ics`;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();

      // Safari y Firefox cancelan la descarga si el enlace se revoca en el
      // mismo instante del clic.
      setTimeout(() => URL.revokeObjectURL(url), 10000);

      await this.avisar(
        hitos.length === 1
          ? 'Listo. Abre el archivo para agregarlo a tu calendario.'
          : `Listo. Abre el archivo para agregar las ${hitos.length} fechas a tu calendario.`
      );
    } catch (err) {
      console.error('No se pudo generar el archivo:', err);
      await this.avisar('No pudimos generar el archivo de calendario.');
    }
  }

  /**
   * Arma el archivo según el estándar iCalendar (RFC 5545).
   *
   * Detalles que los calendarios exigen y que antes faltaban: saltos de
   * línea CRLF, DTSTAMP en cada evento y comas, puntos y comas y saltos
   * escapados en los textos (si no, Outlook e iPhone cortan o rechazan
   * el evento).
   *
   * Recordatorios: un evento de día completo empieza a las 00:00, así que
   * "-P1D" sonaba a medianoche. Se restan horas para que suenen a las
   * 9:00: -P6DT15H es 7 días antes a las 9:00 y -PT15H, el día anterior.
   */
  private construirIcs(hitos: HitoPaes[]): string {
    const sello = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

    const eventos: string[] = [];
    for (const h of hitos) eventos.push(
      'BEGIN:VEVENT',
      `UID:paes-${h.id}-${h.fecha}@eligetufuturo`,
      `DTSTAMP:${sello}`,
      `DTSTART;VALUE=DATE:${this.aIcsDia(h.cuando)}`,
      `DTEND;VALUE=DATE:${this.aIcsDia(this.diaSiguiente(h.cuando))}`,
      `SUMMARY:${this.escaparIcs(h.titulo)}`,
      `DESCRIPTION:${this.escaparIcs(h.descripcion ?? '')}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'TRIGGER:-P6DT15H',
      'ACTION:DISPLAY',
      `DESCRIPTION:${this.escaparIcs(`En una semana: ${h.titulo}`)}`,
      'END:VALARM',
      'BEGIN:VALARM',
      'TRIGGER:-PT15H',
      'ACTION:DISPLAY',
      `DESCRIPTION:${this.escaparIcs(`Mañana: ${h.titulo}`)}`,
      'END:VALARM',
      'END:VEVENT',
    );

    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//EligeTuFuturo//Calendario PAES//ES',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      ...eventos,
      'END:VCALENDAR',
    ].join('\r\n') + '\r\n';
  }

  private escaparIcs(texto: string): string {
    return texto
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  private aIcsDia(d: Date): string {
    return (
      d.getFullYear().toString() +
      String(d.getMonth() + 1).padStart(2, '0') +
      String(d.getDate()).padStart(2, '0')
    );
  }

  /** Un evento de día completo termina al día siguiente, según el formato. */
  private diaSiguiente(d: Date): Date {
    const s = new Date(d);
    s.setDate(s.getDate() + 1);
    return s;
  }

  private aNombreArchivo(titulo: string): string {
    return titulo
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  // ===================== Edición, solo administración =====================

  async editar(h: HitoPaes): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Editar fecha',
      subHeader: h.titulo,
      inputs: [
        { name: 'titulo', type: 'text', value: h.titulo, placeholder: 'Nombre del hito' },
        { name: 'fecha', type: 'date', value: h.fecha },
        {
          name: 'descripcion',
          type: 'textarea',
          value: h.descripcion ?? '',
          placeholder: 'Una línea explicando de qué se trata',
        },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Guardar', role: 'guardar' },
      ],
    });

    await alert.present();

    // El trabajo va después del cierre: abrir un cartel encima de un
    // diálogo que aún se cierra deja la espera colgada para siempre.
    const { role, data } = await alert.onDidDismiss();
    if (role !== 'guardar') return;

    const titulo = (data?.values?.titulo ?? '').trim();
    const fecha = (data?.values?.fecha ?? '').slice(0, 10);

    if (!titulo || !fecha) {
      await this.avisar('El nombre y la fecha son obligatorios.');
      return;
    }

    try {
      await this.fechasService.actualizar(h.id, {
        titulo,
        fecha,
        descripcion: (data?.values?.descripcion ?? '').trim() || null,
      });

      await this.cargar();
      await this.avisar('Fecha actualizada.');
    } catch (err: any) {
      console.error(err);
      await this.avisar(err?.message || 'No se pudo guardar la fecha.');
    }
  }

  private async avisar(message: string): Promise<void> {
    const toast = await this.toastCtrl.create({ message, duration: 3000 });
    await toast.present();
  }
}
