import { BotonTemaComponent } from 'src/app/components/boton-tema/boton-tema.component';
import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { IonContent, IonSpinner } from '@ionic/angular/standalone';

import { firstValueFrom } from 'rxjs';

import { PlanesService } from 'src/app/services/planes.service';
import { ContactoService } from 'src/app/services/contacto.service';
import { Plan } from 'src/app/models/planes.model';

type Campo =
  | 'nombre'
  | 'cargo'
  | 'institucion'
  | 'correo'
  | 'telefono'
  | 'cantidadAlumnos';

/**
 * Formulario corto de contacto para instituciones.
 *
 * Es público, así que no escribe en la base directamente: lo envía al
 * backend, que valida y guarda con el Admin SDK. Abrir escritura anónima
 * en la base dejaría la puerta para llenar la base de basura.
 */
@Component({
  selector: 'app-contacto-institucional',
  standalone: true,
  templateUrl: './contacto-institucional.page.html',
  styleUrls: ['./contacto-institucional.page.scss'],
  imports: [CommonModule, FormsModule, IonContent, IonSpinner, BotonTemaComponent],
})
export class ContactoInstitucionalPage {
  private planesService = inject(PlanesService);
  private contactoService = inject(ContactoService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  plan: Plan | null = null;
  cargandoPlan = true;

  nombre = '';
  cargo = '';
  institucion = '';
  correo = '';
  telefono = '';
  cantidadAlumnos: number | null = null;

  enviando = false;
  enviado = false;
  errorEnvio = '';

  salido: Record<Campo, boolean> = {
    nombre: false,
    cargo: false,
    institucion: false,
    correo: false,
    telefono: false,
    cantidadAlumnos: false,
  };

  constructor() {
    this.cargarPlan();
  }

  private async cargarPlan(): Promise<void> {
    const id = this.route.snapshot.queryParamMap.get('plan');

    if (!id) {
      this.cargandoPlan = false;
      return;
    }

    try {
      this.plan = await firstValueFrom(this.planesService.getPlan(id as any));
    } catch (err) {
      // Sin plan el formulario sigue sirviendo como contacto general.
      console.error(err);
    } finally {
      this.cargandoPlan = false;
    }
  }

  marcarSalida(campo: Campo): void {
    this.salido[campo] = true;

    // Se ordena al salir del campo, no mientras se escribe, igual que en el
    // registro: corregir letra a letra mueve el cursor y distrae.
    if (campo === 'nombre') this.nombre = this.mayusculaInicial(this.nombre, true);
    if (campo === 'institucion') this.institucion = this.mayusculaInicial(this.institucion, false);
    if (campo === 'cargo') this.cargo = this.primeraMayuscula(this.cargo);
    if (campo === 'telefono') {
      const nacional = this.telefonoNacional(this.telefono);
      if (nacional) this.telefono = this.formatearTelefono(nacional);
    }
  }

  /** Van en minúscula dentro de un nombre: "Juan de la Fuente", "Colegio San José de Maipo". */
  private readonly particulas = ['de', 'del', 'la', 'las', 'los', 'y', 'da', 'van', 'von'];

  /**
   * Mayúscula inicial en cada palabra, salvo las partículas que no van al
   * comienzo. En el nombre el resto pasa a minúscula ("MAURICIO" queda
   * "Mauricio"); en la institución se respeta tal cual, para no estropear
   * siglas como SLEP o DAEM.
   */
  private mayusculaInicial(valor: string, restoEnMinuscula: boolean): string {
    return (valor || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((p, i) => {
        const palabra = restoEnMinuscula ? p.toLocaleLowerCase('es') : p;
        const min = palabra.toLocaleLowerCase('es');
        if (i > 0 && this.particulas.includes(min)) return min;
        return palabra.charAt(0).toLocaleUpperCase('es') + palabra.slice(1);
      })
      .join(' ');
  }

  /** Solo la primera letra: "director de estudios" queda "Director de estudios". */
  private primeraMayuscula(valor: string): string {
    const v = (valor || '').trim().replace(/\s+/g, ' ');
    return v.charAt(0).toLocaleUpperCase('es') + v.slice(1);
  }

  alEscribir(campo: Campo): void {
    this.salido[campo] = false;
  }

  /**
   * Solo dígitos, espacios y un "+" al comienzo.
   *
   * La limpieza se escribe también en el campo: si solo se asigna a
   * `telefono`, Angular no repinta el input cuando el valor limpio coincide
   * con el que tenía antes de la tecla, y las letras quedaban a la vista
   * aunque no se guardaran.
   */
  onTelefonoInput(event: any): void {
    const escrito = (event?.target?.value ?? '') as string;
    const limpio = escrito
      .replace(/[^\d+ ]/g, '')
      .replace(/(?!^)\+/g, '')
      .slice(0, 16);

    if (event?.target && escrito !== limpio) event.target.value = limpio;

    this.telefono = limpio;
    this.alEscribir('telefono');
  }

  /**
   * Los 9 dígitos del número chileno, sin el 56 inicial, o null si no lo es.
   * Desde 2016 todos los teléfonos de Chile tienen 9 dígitos: los móviles
   * empiezan con 9 y los fijos con el código de área (2 en Santiago).
   */
  private telefonoNacional(valor: string): string | null {
    let d = (valor || '').replace(/\D/g, '');
    if (d.length === 11 && d.startsWith('56')) d = d.slice(2);
    return /^[2-9]\d{8}$/.test(d) ? d : null;
  }

  /** "+56 9 1234 5678", "+56 2 2123 4567" o "+56 32 212 3456". */
  private formatearTelefono(d: string): string {
    if (d[0] === '9' || d[0] === '2') {
      return `+56 ${d[0]} ${d.slice(1, 5)} ${d.slice(5)}`;
    }
    return `+56 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`;
  }

  private validar(campo: Campo): string {
    switch (campo) {
      case 'nombre': {
        const v = this.nombre.trim();
        if (!v) return 'Ingresa tu nombre.';
        if (v.split(/\s+/).filter(Boolean).length < 2) return 'Escribe nombre y apellido.';
        return '';
      }
      case 'cargo': {
        const v = this.cargo.trim();
        if (!v) return 'Indica tu cargo.';
        if (v.length < 3) return 'El cargo es demasiado corto.';
        return '';
      }
      case 'institucion': {
        const v = this.institucion.trim();
        if (!v) return 'Indica la institución o comuna.';
        if (v.length < 3) return 'El nombre es demasiado corto.';
        return '';
      }
      case 'correo': {
        const v = this.correo.trim();
        if (!v) return 'Ingresa un correo de contacto.';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'El correo no es válido.';
        return '';
      }
      case 'telefono': {
        if (!this.telefono.replace(/\D/g, '')) return '';
        if (!this.telefonoNacional(this.telefono)) {
          return 'Ingresa un teléfono chileno de 9 dígitos, por ejemplo +56 9 1234 5678.';
        }
        return '';
      }
      case 'cantidadAlumnos': {
        const v = this.cantidadAlumnos;
        if (v === null || `${v}` === '') return 'Indica el número aproximado de alumnos.';
        if (!Number.isInteger(Number(v)) || Number(v) <= 0) return 'Debe ser mayor que cero.';
        if (Number(v) > 500000) return 'La cantidad parece demasiado alta.';
        return '';
      }
    }
  }

  errorDe(campo: Campo): string {
    return this.salido[campo] ? this.validar(campo) : '';
  }

  get formularioValido(): boolean {
    return (Object.keys(this.salido) as Campo[]).every((c) => !this.validar(c));
  }

  async enviar(): Promise<void> {
    (Object.keys(this.salido) as Campo[]).forEach((c) => (this.salido[c] = true));

    if (!this.formularioValido || this.enviando) return;

    this.enviando = true;
    this.errorEnvio = '';

    // Ya validado: o es un número chileno o viene vacío (es opcional).
    const telefonoNacional = this.telefonoNacional(this.telefono);

    try {
      await this.contactoService.enviar({
        nombre: this.nombre.trim(),
        cargo: this.cargo.trim(),
        institucion: this.institucion.trim(),
        correo: this.correo.trim().toLowerCase(),
        telefono: telefonoNacional ? this.formatearTelefono(telefonoNacional) : '',
        cantidadAlumnos: Number(this.cantidadAlumnos),
        planId: this.plan?.id ?? null,
        planNombre: this.plan?.nombre ?? null,
      });

      this.enviado = true;
    } catch (err: any) {
      console.error(err);
      this.errorEnvio = this.contactoService.mensajeDeError(err?.message);
    } finally {
      this.enviando = false;
    }
  }

  volverALanding(): void {
    this.router.navigateByUrl('/institucional');
  }

  verDemo(): void {
    this.router.navigateByUrl('/demo');
  }
}
