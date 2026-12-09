import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * "¿Cómo pagar tu carrera?": las ayudas del Estado para estudiar.
 *
 * La idea es que ningún estudiante descarte una carrera porque su familia
 * no puede pagarla: existen la Gratuidad, las becas y los créditos, y casi
 * todo se pide en un solo formulario (FUAS).
 *
 * Dos formas:
 *  - completo: tarjetas + pasos para postular (Áreas, bajo los costos).
 *  - compacto: un desplegable dentro del detalle de cada carrera.
 *
 * La información es general: la base no dice qué instituciones están en
 * Gratuidad ni cuáles están acreditadas, así que se enlaza a las fuentes
 * oficiales para confirmarlo. Revisada en diciembre de 2026.
 */
interface Ayuda {
  clave: 'gratuidad' | 'becas' | 'cae' | 'fscu';
  titulo: string;
  etiqueta: string;
  resumen: string;
  detalle: string[];
}

@Component({
  selector: 'app-como-financiar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './como-financiar.component.html',
  styleUrls: ['./como-financiar.component.scss'],
})
export class ComoFinanciarComponent {
  /** 'completo' en Áreas; 'compacto' en la ficha de cada carrera. */
  @Input() modo: 'completo' | 'compacto' = 'completo';

  readonly ayudas: Ayuda[] = [
    {
      clave: 'gratuidad',
      titulo: 'Gratuidad',
      etiqueta: 'No se devuelve',
      resumen: 'No pagas arancel ni matrícula durante la duración formal de la carrera.',
      detalle: [
        'Para estudiantes de hogares del 60% con menores ingresos del país.',
        'La institución tiene que estar adscrita a la Gratuidad y la carrera debe ser de pregrado presencial.',
        'Sirve en universidades, institutos profesionales y CFT.',
      ],
    },
    {
      clave: 'becas',
      titulo: 'Becas de arancel',
      etiqueta: 'No se devuelven',
      resumen: 'Pagan todo o parte del arancel si no tienes Gratuidad.',
      detalle: [
        'Por ejemplo: Bicentenario, Juan Gómez Millas, Nuevo Milenio (técnicas), Excelencia Académica y Vocación de Profesor.',
        'Se asignan según tu situación socioeconómica y, en varias, según tus notas o tu puntaje PAES.',
        'También existe la beca de alimentación (BAES) para quienes reciben estos beneficios.',
      ],
    },
    {
      clave: 'cae',
      titulo: 'Crédito con Aval del Estado (CAE)',
      etiqueta: 'Se devuelve al trabajar',
      resumen: 'Un préstamo para el arancel: el aval es el Estado, no tus papás.',
      detalle: [
        'No necesitas que tu familia sea aval ni que tenga dinero ahorrado.',
        'Empiezas a pagar después de egresar, con cuotas que no superan el 10% de tu sueldo.',
        'La institución tiene que estar acreditada. Hay un proyecto de ley (FES) para reemplazarlo: revisa en qué está antes de postular.',
      ],
    },
    {
      clave: 'fscu',
      titulo: 'Fondo Solidario',
      etiqueta: 'Se devuelve al trabajar',
      resumen: 'Crédito para universidades del Consejo de Rectores (CRUCH).',
      detalle: [
        'Se paga después de egresar, con una cuota de alrededor del 5% de tus ingresos.',
        'Solo sirve en las universidades que forman parte del Consejo de Rectores.',
      ],
    },
  ];

  readonly pasos = [
    {
      titulo: 'Completa el FUAS',
      texto: 'Es un solo formulario para postular a la Gratuidad, las becas y los créditos. Suele abrirse en octubre y a veces hay un segundo período a comienzos de año.',
      enlace: 'https://fuas.cl',
      textoEnlace: 'fuas.cl',
    },
    {
      titulo: 'Ten al día tu Registro Social de Hogares',
      texto: 'Con él se acredita la situación socioeconómica de tu familia.',
      enlace: 'https://www.registrosocial.gob.cl',
      textoEnlace: 'registrosocial.gob.cl',
    },
    {
      titulo: 'Revisa tus resultados',
      texto: 'Ahí ves qué beneficios te asignaron y en qué instituciones puedes usarlos.',
      enlace: 'https://portal.beneficiosestudiantiles.cl',
      textoEnlace: 'beneficiosestudiantiles.cl',
    },
    {
      titulo: 'Matricúlate',
      texto: 'Elige una institución donde puedas usar tu beneficio (adscrita a Gratuidad o acreditada, según el caso).',
      enlace: '',
      textoEnlace: '',
    },
  ];

  trackPorClave(_: number, a: Ayuda): string {
    return a.clave;
  }
}
