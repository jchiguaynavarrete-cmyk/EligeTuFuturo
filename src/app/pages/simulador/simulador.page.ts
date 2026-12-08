import { Component, OnInit, inject } from '@angular/core';
import { BotonTemaComponent } from 'src/app/components/boton-tema/boton-tema.component';
import { CommonModule } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonItem,
  IonLabel,
  IonInput,
  IonButton,
  IonSelect,
  IonSelectOption,
  IonSearchbar,
  IonAccordion,
  IonAccordionGroup,
  IonButtons,
} from '@ionic/angular/standalone';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { CarrerasService, CarreraDoc } from '../../services/carreras.service';
import { AuthService } from 'src/app/services/auth.service';
import { UsuarioService } from 'src/app/services/usuario.service';
import { AvisoSinConvenioComponent } from 'src/app/components/aviso-sin-convenio/aviso-sin-convenio.component';
import { FavoritosService } from '../../services/favoritos.service';
import { nombreCarrera } from 'src/app/models/nombre-carrera.model';
import {
  notaAPuntajeNem,
  MODALIDADES_NEM,
  ModalidadNem,
  NOTA_MINIMA,
  NOTA_MAXIMA,
} from 'src/app/models/nem.model';

import { addIcons } from 'ionicons';
import { star, starOutline } from 'ionicons/icons';
addIcons({ star, starOutline });

interface PuntajesUsuario {
  lenguaje: number | null;
  matematicas: number | null;
  ciencias: number | null;
  historia: number | null;
  ranking: number | null;
  notasEm: number | null;
}

type PuntajeKey = keyof PuntajesUsuario;

interface DetalleCalculoLinea {
  texto: string;
}

interface CarreraSimulada {
  carrera: CarreraDoc;
  puntajePonderado: number;
  ponderacionesTexto: string;
  nivelTexto: 'Técnica' | 'Profesional';
  detalleCalculo: DetalleCalculoLinea[];
  /** Pruebas que la carrera pondera pero el estudiante dejó en blanco. */
  pruebasFaltantes: string[];

  /**
   * Promedio PAES de quienes se matricularon en primer año.
   *
   * OJO: no es el puntaje de corte. El corte es el del último que entró
   * y siempre es más bajo que el promedio, porque el promedio lo suben
   * los que entraron con puntajes altos. Por eso la pantalla dice
   * "promedio de quienes entraron" y nunca "puntaje para entrar".
   *
   * null cuando la base no trae el dato (lo marca como "s/i").
   */
  referencia: number | null;

  /**
   * La institución selecciona por puntaje.
   *
   * Sale de la cobertura PAES de primer año: si la base informa un rango
   * ("80% <= X <= 100%"), es porque sus matriculados rindieron la prueba.
   * Los IP y CFT que no la piden traen un guion.
   */
  exigePuntaje: boolean;
}

/**
 * Cuánto mueve la aguja cada prueba para una carrera concreta.
 *
 * Decirle a alguien "te faltan 43 puntos" sin más no le sirve de nada:
 * lo que necesita saber es dónde conviene poner el esfuerzo.
 */
interface AporteDePrueba {
  nombre: string;
  /** Peso ya normalizado a 100%, igual que en el cálculo del ponderado. */
  peso: number;
  puntajeActual: number | null;
  /** Cuánto sube el ponderado si mejora PASO_MEJORA puntos en esta prueba. */
  aporte: number;
  /** Si esa mejora cabe dentro del máximo de la PAES. */
  alcanzable: boolean;
}

@Component({
  selector: 'app-simulador',
  standalone: true,
  templateUrl: './simulador.page.html',
  styleUrls: ['./simulador.page.scss'],
  imports: [
    CommonModule,
    AvisoSinConvenioComponent,
    FormsModule,
    IonContent,
    IonHeader,
    IonToolbar,
    IonItem,
    IonLabel,
    IonInput,
    IonButton,
    IonSelect,
    IonSelectOption,
    IonSearchbar,
    IonAccordion,
    IonAccordionGroup,
    BotonTemaComponent,
    IonButtons,
  ],
})
export class SimuladorPage implements OnInit {
  /** Nombre a mostrar: a las técnicas que no lo dicen se les antepone "TECNICO EN". */
  readonly nombreCarrera = nombreCarrera;

  private authService = inject(AuthService);
  private usuarioService = inject(UsuarioService);
  private carrerasService = inject(CarrerasService);
  private favoritosService = inject(FavoritosService);
  private router = inject(Router);

  /**
   * El simulador requiere que el establecimiento tenga convenio activo.
   * Mientras se resuelve queda en null para no mostrar el aviso en falso.
   */
  tieneConvenio: boolean | null = null;


  readonly PAES_MIN = 100;
  readonly PAES_MAX = 1000;

  /**
   * Mejora de referencia para comparar pruebas entre sí.
   *
   * Cincuenta puntos es una meta que un estudiante puede plantearse en
   * un año de preparación. Con un número irreal la comparación seguiría
   * siendo válida, pero dejaría de leerse como algo alcanzable.
   */
  readonly PASO_MEJORA = 50;

  cargando = false;
  error?: string;

  todasLasCarreras: CarreraDoc[] = [];
  carrerasSimuladas: CarreraSimulada[] = [];
  filtradas: CarreraSimulada[] = [];

  // filtros
  filtroNivel: 'TODAS' | 'Profesional' | 'Técnica' = 'TODAS';
  filtroArea = 'TODAS';
  filtroRegion = 'TODAS';
  filtroInstitucion = 'TODAS';
  searchTerm = '';

  niveles = ['TODAS', 'Profesional', 'Técnica'];
  areas: string[] = ['TODAS'];
  regiones: string[] = ['TODAS'];
  instituciones: string[] = ['TODAS'];

  // favoritos
  favoritosIds = new Set<string>();
  private toggling = new Set<string>();

  puntajes: PuntajesUsuario = {
    lenguaje: null,
    matematicas: null,
    ciencias: null,
    historia: null,
    ranking: null,
    notasEm: null,
  };

  mensajesRango: Partial<Record<PuntajeKey, string>> = {};

  /**
   * Modalidad de enseñanza media, para convertir notas a puntaje NEM.
   *
   * El DEMRE publica una tabla distinta para cada una. Parte en diurna
   * porque es la de la mayoría; las diferencias entre tablas son de
   * dos o tres puntos, pero usar la que corresponde no cuesta nada.
   */
  modalidadNem: ModalidadNem = 'diurna';
  readonly modalidades = MODALIDADES_NEM;

  /**
   * Carrera que el estudiante dice querer estudiar.
   *
   * Se guarda el id y no el objeto: al volver a simular los resultados
   * se arman de nuevo, y por id la selección sobrevive con el puntaje
   * recalculado. Con el objeto quedaría apuntando a datos viejos.
   */
  objetivoId: string | null = null;
  busquedaObjetivo = '';

  /**
   * De dónde salen los datos de referencia.
   *
   * Se muestra en pantalla a propósito. El año de matrícula no viaja con
   * los datos —se queda en la página de origen—, así que se informa la
   * fecha de descarga, que sí es verificable, en vez de arriesgar un año
   * equivocado.
   */
  readonly FUENTE_REFERENCIA =
    'mifuturo.cl (Mineduc) · datos de matrícula descargados en diciembre de 2025';

  ngOnInit() {
    this.cargando = true;

    // Convenio del establecimiento: decide si el simulador se muestra.
    this.authService.user$.subscribe((user) => {
      if (!user?.id) {
        this.tieneConvenio = false;
        return;
      }

      this.usuarioService
        .tieneAccesoConConvenio(user.id)
        .subscribe((puede) => (this.tieneConvenio = puede));
    });

    this.carrerasService.getCarreras().subscribe((carreras) => {
      this.todasLasCarreras = carreras ?? [];
      this.armarOpcionesFiltros();
      this.cargando = false;
    });

    this.cargarFavoritos();
  }

  /** Al volver, puede haber favoritos marcados o quitados en otra pestaña. */
  ionViewWillEnter() {
    this.cargarFavoritos();
  }

  private async cargarFavoritos(): Promise<void> {
    try {
      this.favoritosIds = await firstValueFrom(
        this.favoritosService.getFavoritosIds()
      );
    } catch (err) {
      console.error('Error cargando favoritos:', err);
    }
  }

  // =========================
  // 🔑 HELPER PARA EL TEMPLATE
  // =========================
  getCampo(c: CarreraDoc, key: string): any {
    return (c as any)?.[key];
  }

  // =========================
  // ✅ PONDERACIÓN: DECIMAL -> %
  // =========================
  private pesoToPercent(raw: any): number {
    if (raw == null) return 0;

    if (typeof raw === 'number') {
      if (!isFinite(raw)) return 0;
      return raw <= 1 ? raw * 100 : raw; // 0.5 -> 50
    }

    const s = String(raw).trim();
    if (!s) return 0;

    const cleaned = s.replace(/[^\d.,-]/g, '').replace(',', '.');
    const n = Number(cleaned);
    if (!isFinite(n)) return 0;

    return n <= 1 ? n * 100 : n;
  }

  // =========================
  // INPUTS
  // =========================
  /**
   * Alguien escribió una nota donde va un puntaje.
   *
   * NEM y Ranking se ingresan en la escala de 100 a 1000, no como el
   * promedio de notas. Pero "NEM" se lee como "mis notas", así que
   * escribir 6,5 es el error natural. Antes eso se recortaba en silencio
   * al mínimo de 100 y hundía el resultado sin que nadie se enterara.
   *
   * Solo aplica a esos dos campos: en las pruebas PAES nadie escribe una
   * nota, y un 7 suelto ahí es simplemente un puntaje mal tecleado.
   */
  private pareceNota(key: PuntajeKey, v: number): boolean {
    // NEM queda fuera: su propio campo convierte la nota a puntaje.
    return key === 'ranking' && v >= 1 && v <= 7;
  }

  private revisarPuntaje(key: PuntajeKey): void {
    const v = this.puntajes[key];
    if (v == null) {
      this.mensajesRango[key] = '';
      return;
    }

    if (this.pareceNota(key, v)) {
      this.mensajesRango[key] =
        'Eso parece una nota. El Ranking va en puntos, entre 100 y 1000.';
      return;
    }

    if (v < this.PAES_MIN) this.mensajesRango[key] = `Mínimo ${this.PAES_MIN}`;
    else if (v > this.PAES_MAX) this.mensajesRango[key] = `Máximo ${this.PAES_MAX}`;
    else this.mensajesRango[key] = '';
  }

  onInputPuntaje(key: PuntajeKey) {
    this.revisarPuntaje(key);
  }

  normalizarPuntaje(key: PuntajeKey) {
    let v = this.puntajes[key];
    if (v == null) return;

    // Una nota se deja tal cual escrita, con el aviso puesto: recortarla
    // a 100 la daría por buena y el error pasaría desapercibido.
    if (this.pareceNota(key, v)) {
      this.revisarPuntaje(key);
      return;
    }

    if (v < this.PAES_MIN) v = this.PAES_MIN;
    if (v > this.PAES_MAX) v = this.PAES_MAX;

    this.puntajes[key] = Math.round(v);
    this.mensajesRango[key] = '';
  }

  /** Hay algún campo con un aviso sin resolver. */
  get hayAvisos(): boolean {
    return Object.values(this.mensajesRango).some((m) => !!m);
  }

  // =========================
  // NOTA -> PUNTAJE NEM
  // =========================

  /**
   * Lo que se ve escrito en el campo de NEM.
   *
   * Es texto y no número a propósito, por dos razones. En Chile el
   * promedio se escribe con coma —"6,1"— y un input numérico descarta
   * el decimal sin avisar: llegaba un 6 pelado y se convertía a 713
   * puntos en vez de 742. Y además acá conviven dos escalas, notas y
   * puntajes, que el campo tiene que poder distinguir.
   */
  nemTexto = '';

  /**
   * El promedio que se convirtió, si hubo conversión.
   *
   * Se guarda para poder rehacerla si después cambia la modalidad: sin
   * esto, al cambiarla habría que volver a escribir la nota.
   */
  notaOriginalNem: number | null = null;

  /** Interpreta "6,1", "6.1" o "742". Devuelve null si no es un número. */
  private interpretarNumero(texto: string): number | null {
    const limpio = texto.trim().replace(',', '.');
    if (!limpio) return null;

    const n = Number(limpio);
    if (!isFinite(n)) return null;

    // La tabla del DEMRE avanza de centésima en centésima.
    return Math.round(n * 100) / 100;
  }

  /**
   * Un valor entre 4,0 y 7,0 es un promedio convertible.
   *
   * Bajo 4,0 la tabla del DEMRE no asigna puntaje, porque con ese
   * promedio no se egresa de la enseñanza media.
   */
  private esPromedio(n: number): boolean {
    return n >= NOTA_MINIMA && n <= NOTA_MAXIMA;
  }

  /**
   * Dos escalas conviven en la misma casilla.
   *
   * Hasta 7,0 lo escrito es un promedio de notas; de 100 en adelante ya
   * es un puntaje. Nada cae en medio: entre 7,01 y 99 no existe ni una
   * nota ni un puntaje válido, y ahí se avisa en vez de adivinar.
   */
  private esPuntaje(n: number): boolean {
    return n >= this.PAES_MIN && n <= this.PAES_MAX;
  }

  onNemInput(): void {
    const n = this.interpretarNumero(this.nemTexto);

    if (n == null) {
      this.puntajes.notasEm = null;
      this.notaOriginalNem = null;
      this.mensajesRango['notasEm'] = this.nemTexto.trim() ? 'Escribe tu promedio, por ejemplo 6,1.' : '';
      return;
    }

    // Mientras se escribe "626" se pasa por "6", "62"... Por eso un valor
    // a medio camino no se marca como error todavía: el aviso llega al
    // salir del campo, cuando ya terminó de escribir.
    if (this.esPromedio(n)) {
      this.mensajesRango['notasEm'] = '';
      this.aplicarNota(n);
      return;
    }

    if (this.esPuntaje(n)) {
      this.mensajesRango['notasEm'] = '';
      this.aplicarPuntaje(n);
      return;
    }

    this.mensajesRango['notasEm'] = '';
  }

  /**
   * Al salir del campo, el promedio se convierte y queda el puntaje.
   *
   * La casilla pide la nota porque es lo que el estudiante sabe de
   * memoria, pero lo que después se pondera en cada carrera es el
   * puntaje. Dejarlo en 6,0 hacía creer que ese 6,0 era lo que entraba
   * al cálculo.
   */
  normalizarNem(): void {
    const n = this.interpretarNumero(this.nemTexto);

    if (n == null) {
      this.nemTexto = '';
      this.puntajes.notasEm = null;
      this.notaOriginalNem = null;
      this.mensajesRango['notasEm'] = '';
      return;
    }

    if (this.esPromedio(n)) {
      this.aplicarNota(n);
      this.nemTexto = String(this.puntajes.notasEm ?? '');
      this.mensajesRango['notasEm'] = '';
      return;
    }

    // Ya venía en puntos: se deja tal cual, solo redondeado.
    if (this.esPuntaje(n)) {
      this.aplicarPuntaje(n);
      this.nemTexto = String(this.puntajes.notasEm ?? '');
      this.mensajesRango['notasEm'] = '';
      return;
    }

    // Una nota sobre 7,0 se acota; el resto no es ni nota ni puntaje.
    if (n > NOTA_MAXIMA && n < this.PAES_MIN) {
      this.puntajes.notasEm = null;
      this.notaOriginalNem = null;
      this.mensajesRango['notasEm'] =
        `Escribe tu promedio (${this.notaComoTexto(NOTA_MINIMA)} a ` +
        `${this.notaComoTexto(NOTA_MAXIMA)}) o tu puntaje (${this.PAES_MIN} a ${this.PAES_MAX}).`;
      return;
    }

    if (n > this.PAES_MAX) {
      this.aplicarPuntaje(this.PAES_MAX);
      this.nemTexto = String(this.PAES_MAX);
      this.mensajesRango['notasEm'] = '';
      return;
    }

    // Bajo 4,0 la tabla del DEMRE no asigna puntaje: con ese promedio no
    // se egresa de la enseñanza media.
    this.puntajes.notasEm = null;
    this.notaOriginalNem = null;
    this.mensajesRango['notasEm'] =
      `Con menos de ${this.notaComoTexto(NOTA_MINIMA)} no hay puntaje NEM.`;
  }

  /** Guarda un puntaje escrito directamente, sin conversión de por medio. */
  private aplicarPuntaje(puntaje: number): void {
    this.notaOriginalNem = null;
    this.puntajes.notasEm = Math.round(puntaje);
  }

  /** Guarda el promedio y su puntaje equivalente. */
  private aplicarNota(nota: number): void {
    this.notaOriginalNem = nota;
    this.puntajes.notasEm = notaAPuntajeNem(nota, this.modalidadNem);
  }

  /**
   * Escribe el promedio como se usa en Chile: con coma, y sin el cero
   * de más.
   *
   * El redondeo antes de comparar no es adorno: 4.1 * 100 da
   * 410.00000000000006 en coma flotante, así que la comprobación
   * directa fallaba y un 4,1 se mostraba como "4,10".
   */
  notaComoTexto(n: number): string {
    const centesimas = Math.round(n * 100);
    return n.toFixed(centesimas % 10 === 0 ? 1 : 2).replace('.', ',');
  }

  // =========================
  // CÁLCULO DE NEM CON LAS NOTAS
  // =========================

  /**
   * Calculadora de NEM para 3° y 4° medio.
   *
   * La idea es que el estudiante no tenga que entrar al DEMRE a buscar
   * su puntaje: con las notas que ya conoce, la app se lo resuelve.
   *
   * Con los cuatro años escritos entrega el NEM tal cual. Con tres, que
   * es el caso de quien va en 3°, muestra en qué puede terminar según
   * cómo le vaya el último año: tres cuartos de su NEM ya están jugados
   * y conviene que lo sepa cuando todavía puede hacer algo.
   */
  mostrarProyeccion = false;

  notasMedia: Record<'primero' | 'segundo' | 'tercero' | 'cuarto', string> = {
    primero: '',
    segundo: '',
    tercero: '',
    cuarto: '',
  };

  alternarProyeccion(): void {
    this.mostrarProyeccion = !this.mostrarProyeccion;
  }

  /**
   * Deja la nota del año con un decimal, redondeando hacia arriba desde
   * el medio: 5,65 queda 5,7.
   *
   * Las notas anuales en Chile se informan con un decimal, así que dos
   * decimales ahí no significan nada.
   *
   * El redondeo va en dos pasos a propósito. En coma flotante
   * 5.65 * 10 da 56.499999999999993, y Math.round lo dejaría en 5,6.
   * Pasando primero por centésimas enteras —565— la mitad exacta queda
   * bien representada y sube como corresponde.
   */
  normalizarNotaAno(clave: 'primero' | 'segundo' | 'tercero' | 'cuarto'): void {
    const n = this.interpretarNumero(this.notasMedia[clave]);

    if (n == null) {
      this.notasMedia[clave] = '';
      return;
    }

    const centesimas = Math.round(n * 100);
    const decimas = Math.round(centesimas / 10);
    const valor = Math.min(NOTA_MAXIMA, decimas / 10);

    this.notasMedia[clave] = valor.toFixed(1).replace('.', ',');
  }

  /** Los promedios escritos que son válidos, en orden de curso. */
  private get notasValidas(): number[] {
    return [
      this.notasMedia.primero,
      this.notasMedia.segundo,
      this.notasMedia.tercero,
      this.notasMedia.cuarto,
    ]
      .map((t) => this.interpretarNumero(t))
      .filter((n): n is number => n != null && this.esPromedio(n));
  }

  /** Hay algo escrito que no es un promedio entre 4,0 y 7,0. */
  get hayNotaInvalida(): boolean {
    return Object.values(this.notasMedia).some((t) => {
      const n = this.interpretarNumero(t);
      return t.trim() !== '' && (n == null || !this.esPromedio(n));
    });
  }

  get anosEscritos(): number {
    return this.notasValidas.length;
  }

  /**
   * El NEM, cuando están los cuatro años.
   *
   * El promedio se aproxima al segundo decimal, como indica la regla
   * del Mineduc.
   */
  get nemDefinitivo(): { nem: number; puntaje: number | null } | null {
    const notas = this.notasValidas;
    if (notas.length < 4) return null;

    const nem = this.promediar(notas);
    return { nem, puntaje: notaAPuntajeNem(nem, this.modalidadNem) };
  }

  /** Promedio de los años ya cursados, al segundo decimal. */
  get promedioCursado(): number | null {
    const notas = this.notasValidas;
    if (notas.length !== 3) return null;
    return this.promediar(notas);
  }

  private promediar(notas: number[]): number {
    const suma = notas.reduce((a, b) => a + b, 0);
    return Math.round((suma / notas.length) * 100) / 100;
  }

  /**
   * Qué NEM le queda a quien va en 3°, según cómo le vaya en 4° medio.
   *
   * Tres escenarios, no uno: con un solo número no se entiende cuánto
   * puede mover la aguja el año que le queda, que es justo el punto.
   */
  get escenariosNem(): Array<{
    titulo: string;
    notaCuarto: number;
    nem: number;
    puntaje: number | null;
  }> {
    const base = this.promedioCursado;
    if (base == null) return [];

    const notas = this.notasValidas;
    const acotar = (n: number) => Math.min(NOTA_MAXIMA, Math.max(NOTA_MINIMA, n));

    const casos: Array<{ titulo: string; nota: number }> = [
      { titulo: 'Si te va igual que hasta ahora', nota: base },
      { titulo: 'Si subes medio punto', nota: acotar(base + 0.5) },
      { titulo: 'Si bajas medio punto', nota: acotar(base - 0.5) },
    ];

    return casos.map((c) => {
      const nota = Math.round(c.nota * 100) / 100;
      const nem = this.promediar([...notas, nota]);

      return {
        titulo: c.titulo,
        notaCuarto: nota,
        nem,
        puntaje: notaAPuntajeNem(nem, this.modalidadNem),
      };
    });
  }

  /** Lleva el NEM calculado al campo de arriba. */
  usarProyeccion(nem: number): void {
    this.nemTexto = this.notaComoTexto(nem);
    this.normalizarNem();
    this.mostrarProyeccion = false;
  }

  /** Si cambia la modalidad, el puntaje equivalente se recalcula. */
  /**
   * Cada modalidad tiene su propia tabla, así que el mismo promedio da
   * un puntaje distinto. Se rehace la conversión con la nota guardada y
   * se actualiza también lo que se ve en la casilla: si no, quedaba el
   * puntaje de la modalidad anterior escrito en pantalla.
   */
  onCambioModalidadNem(): void {
    if (this.notaOriginalNem == null) return;

    this.aplicarNota(this.notaOriginalNem);
    this.nemTexto = String(this.puntajes.notasEm ?? '');
  }


  // =========================
  // SIMULACIÓN
  // =========================
  simular() {
    this.error = undefined;

    if (this.puntajes.lenguaje == null || this.puntajes.matematicas == null) {
      this.error = 'Debes ingresar Lenguaje y Matemáticas.';
      return;
    }

    // Con un campo mal escrito el cálculo igual daría un número, y ese
    // número sería creíble y falso. Mejor no entregar nada.
    if (this.hayAvisos) {
      this.error = 'Revisa los campos marcados antes de calcular.';
      return;
    }

    const resultados: CarreraSimulada[] = [];

    for (const c of this.todasLasCarreras) {
      const puntaje = this.calcularPonderado(c);
      if (!puntaje) continue;

      resultados.push({
        carrera: c,
        puntajePonderado: Math.round(puntaje),
        nivelTexto: String((c as any).es_tecnico) === '1' ? 'Técnica' : 'Profesional',
        ponderacionesTexto: this.ponderacionesTexto(c),
        detalleCalculo: [],
        pruebasFaltantes: this.pruebasFaltantes(c),
        referencia: this.referenciaDe(c),
        exigePuntaje: this.exigePuntaje(c),
      });
    }

    this.carrerasSimuladas = resultados.sort((a, b) => b.puntajePonderado - a.puntajePonderado);
    this.aplicarFiltrosResultados();

    // Si ya había una carrera objetivo elegida, se recalcula sola porque
    // `objetivo` la busca por id dentro de los resultados nuevos.
  }

  // =========================
  // CARRERA OBJETIVO
  // =========================

  /** Promedio PAES de primer año que trae la base, o null si dice "s/i". */
  private referenciaDe(c: CarreraDoc): number | null {
    const n = parseFloat(String((c as any).promedio_psu_1er_anyo ?? '').trim());
    if (!isFinite(n) || n < this.PAES_MIN || n > this.PAES_MAX) return null;
    return Math.round(n);
  }

  private exigePuntaje(c: CarreraDoc): boolean {
    return String((c as any).cobertura_psu_1er_anyo ?? '').includes('%');
  }

  /**
   * Las carreras donde la comparación tiene sentido: seleccionan por
   * puntaje y la base trae con qué comparar. En el catálogo actual son
   * 263, todas de universidades.
   */
  get carrerasComparables(): CarreraSimulada[] {
    return this.carrerasSimuladas.filter((cs) => cs.referencia != null && cs.exigePuntaje);
  }

  /**
   * Promedio de las pruebas rendidas. No incluye NEM ni Ranking.
   *
   * Ciencias e Historia cuentan UNA vez, con la mejor de las dos, igual
   * que en el cálculo de cada carrera: la electiva de la PAES es una
   * sola y el postulante usa la que le fue mejor.
   *
   * Antes se promediaban las cuatro, y entonces este número contradecía
   * a las tarjetas de abajo: quien rindió las dos electivas con
   * distinto resultado veía aquí un promedio hundido por una prueba que
   * ninguna carrera le cuenta.
   */
  get promedioPaes(): number | null {
    const p = this.puntajes;

    const rendidas = [p.lenguaje, p.matematicas].filter(
      (v): v is number => v != null
    );

    const electivas = [p.ciencias, p.historia].filter((v): v is number => v != null);
    if (electivas.length) rendidas.push(Math.max(...electivas));

    if (!rendidas.length) return null;
    return Math.round(rendidas.reduce((a, b) => a + b, 0) / rendidas.length);
  }

  /** Cuántas de las comparables quedan en o sobre su promedio de ingreso. */
  get cuantasAlcanza(): number {
    return this.carrerasComparables.filter(
      (cs) => cs.puntajePonderado >= (cs.referencia as number)
    ).length;
  }

  get objetivo(): CarreraSimulada | null {
    if (!this.objetivoId) return null;
    return this.carrerasComparables.find((cs) => cs.carrera.id === this.objetivoId) ?? null;
  }

  /** Sugerencias del buscador de carrera objetivo. */
  get sugerenciasObjetivo(): CarreraSimulada[] {
    const termino = this.normalizar(this.busquedaObjetivo);
    if (termino.length < 2) return [];

    return this.carrerasComparables
      .filter((cs) =>
        this.normalizar(
          `${cs.carrera.carrera} ${cs.carrera.nombre_institucion} ${cs.carrera.sede ?? ''}`
        ).includes(termino)
      )
      .slice(0, 8);
  }

  elegirObjetivo(cs: CarreraSimulada): void {
    this.objetivoId = cs.carrera.id;
    this.busquedaObjetivo = '';
  }

  quitarObjetivo(): void {
    this.objetivoId = null;
    this.busquedaObjetivo = '';
  }

  /** Positivo: le faltan puntos. Negativo o cero: le sobran. */
  get diferenciaObjetivo(): number | null {
    const o = this.objetivo;
    if (!o || o.referencia == null) return null;
    return o.referencia - o.puntajePonderado;
  }

  /** Para la barra de avance. Se corta en 100 para que no se desborde. */
  get avanceObjetivo(): number {
    const o = this.objetivo;
    if (!o || !o.referencia) return 0;
    return Math.min(100, Math.round((o.puntajePonderado / o.referencia) * 100));
  }

  /**
   * Dónde conviene esforzarse.
   *
   * Muestra cuánto sube el ponderado al mejorar una cantidad fija y
   * realista en cada prueba. Antes calculaba lo contrario —cuánto subir
   * para cerrar la brecha completa con una sola prueba— y daba cifras
   * como "+214 puntos en Lectora": cierto, pero nadie mejora así, y
   * leerlo desanima en vez de orientar.
   *
   * Con un paso fijo las pruebas quedan comparables entre sí, que es la
   * pregunta real: en cuál rinde más el esfuerzo.
   */
  get aportesObjetivo(): AporteDePrueba[] {
    const o = this.objetivo;
    const falta = this.diferenciaObjetivo;
    if (!o || falta == null || falta <= 0) return [];

    const w = this.pesos(o.carrera);
    if (w.suma <= 0) return [];

    const f = 100 / w.suma;
    const p = this.puntajes;

    const electivaRendida = [p.ciencias, p.historia].filter((v): v is number => v != null);

    const candidatos: Array<{ nombre: string; peso: number; actual: number | null }> = [
      { nombre: 'Competencia Lectora', peso: w.leng * f, actual: p.lenguaje },
      { nombre: 'Competencia Matemática M1', peso: w.mat * f, actual: p.matematicas },
      { nombre: 'Ranking de notas', peso: w.rank * f, actual: p.ranking ?? p.notasEm },
      { nombre: 'Notas de enseñanza media', peso: w.nem * f, actual: p.notasEm },
    ];

    if (w.electivaLibre) {
      candidatos.push({
        nombre: 'Prueba electiva (Ciencias o Historia)',
        peso: w.electiva * f,
        actual: electivaRendida.length ? Math.max(...electivaRendida) : null,
      });
    } else {
      candidatos.push({ nombre: 'Ciencias', peso: w.cie * f, actual: p.ciencias });
      candidatos.push({ nombre: 'Historia', peso: w.his * f, actual: p.historia });
    }

    return candidatos
      .filter((c) => c.peso > 0)
      .map((c) => ({
        nombre: c.nombre,
        peso: Math.round(c.peso),
        puntajeActual: c.actual,
        aporte: Math.round(this.PASO_MEJORA * (c.peso / 100)),
        alcanzable: (c.actual ?? this.PAES_MIN) + this.PASO_MEJORA <= this.PAES_MAX,
      }))
      .sort((a, b) => b.aporte - a.aporte);
  }

  /** La prueba que más rinde, para la frase de cierre. */
  get mejorPrueba(): AporteDePrueba | null {
    return this.aportesObjetivo.find((a) => a.alcanzable) ?? null;
  }

  limpiar() {
    this.puntajes = {
      lenguaje: null,
      matematicas: null,
      ciencias: null,
      historia: null,
      ranking: null,
      notasEm: null,
    };
    this.carrerasSimuladas = [];
    this.filtradas = [];
    this.objetivoId = null;
    this.busquedaObjetivo = '';
    this.nemTexto = '';
    this.notaOriginalNem = null;
    this.mensajesRango = {};
    this.notasMedia = { primero: '', segundo: '', tercero: '', cuarto: '' };
    this.mostrarProyeccion = false;
  }

  volverACarreras() {
    this.router.navigate(['/tabs/carreras']);
  }

  // =========================
  // FILTROS
  // =========================
  onCambioFiltro() {
    this.aplicarFiltrosResultados();
  }

  onBuscar(termino: string | null | undefined) {
    this.searchTerm = termino ?? '';
    this.aplicarFiltrosResultados();
  }

  /**
   * Las opciones salen de las carreras que el simulador puede calcular (las
   * que traen ponderaciones). Con el catálogo completo habría opciones que
   * siempre dejan la lista vacía.
   */
  private armarOpcionesFiltros(): void {
    const calculables = this.todasLasCarreras.filter((c) => this.pesos(c).suma > 0);

    const opciones = (leer: (c: CarreraDoc) => unknown): string[] => [
      'TODAS',
      ...Array.from(
        new Set(calculables.map((c) => String(leer(c) ?? '').trim()).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b, 'es')),
    ];

    this.areas = opciones((c) => c.area_cineunesco);
    this.regiones = opciones((c) => c.region_sede);
    this.instituciones = opciones((c) => c.nombre_institucion);
  }

  /** Minúsculas y sin tildes: "ingenieria" encuentra "INGENIERÍA". */
  private normalizar(texto: unknown): string {
    return String(texto ?? '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .trim();
  }

  aplicarFiltrosResultados() {
    const termino = this.normalizar(this.searchTerm);

    this.filtradas = this.carrerasSimuladas
      .filter((cs) => {
        const c = cs.carrera;
        const calzaTexto =
          !termino ||
          this.normalizar(
            `${c.carrera} ${c.nombre_institucion} ${c.sede ?? ''} ${c.region_sede ?? ''}`
          ).includes(termino);

        return (
          calzaTexto &&
          (this.filtroNivel === 'TODAS' || cs.nivelTexto === this.filtroNivel) &&
          (this.filtroArea === 'TODAS' || c.area_cineunesco === this.filtroArea) &&
          (this.filtroRegion === 'TODAS' || c.region_sede === this.filtroRegion) &&
          (this.filtroInstitucion === 'TODAS' || c.nombre_institucion === this.filtroInstitucion)
        );
      })
      .slice(0, 200);
  }

  trackById(_: number, cs: CarreraSimulada) {
    return cs.carrera.id;
  }

  esFavorito(c: CarreraDoc) {
    return this.favoritosIds.has(c.id);
  }

  estaToggling(c: CarreraDoc) {
    return this.toggling.has(c.id);
  }

  async toggleFavorito(c: CarreraDoc, ev: Event) {
    ev.stopPropagation();

    const id = String(c.id);
    if (this.toggling.has(id)) return;

    /*
     * `toggling` ya existía y la plantilla lo consultaba, pero nunca se
     * llenaba: el botón jamás se bloqueaba y dos clics seguidos podían
     * marcar y desmarcar en desorden.
     */
    this.toggling.add(id);

    try {
      const esFavorita = await this.favoritosService.toggleFavorito(c);

      // El corazón se pinta con lo que devuelve la base, no antes.
      if (esFavorita) {
        this.favoritosIds.add(id);
      } else {
        this.favoritosIds.delete(id);
      }
    } catch (err) {
      console.error('No se pudo cambiar el favorito:', err);
    } finally {
      this.toggling.delete(id);
    }
  }

  // =========================
  // PRUEBAS PONDERADAS SIN PUNTAJE
  // =========================
  /**
   * Una prueba en blanco aporta cero al ponderado. Si la carrera la
   * pondera, el resultado queda más bajo de lo real: se avisa en la
   * tarjeta para que el estudiante no lo tome como su puntaje definitivo.
   *
   * Sigue las mismas reglas que calcularPonderado: si la carrera acepta
   * Ciencias o Historia, basta con una de las dos; y el Ranking en blanco
   * se completa con el NEM, así que solo falta si tampoco hay NEM.
   */
  private pruebasFaltantes(c: CarreraDoc): string[] {
    const w = this.pesos(c);
    const p = this.puntajes;
    const faltan: string[] = [];

    if (w.electivaLibre) {
      if (p.ciencias == null && p.historia == null) faltan.push('Ciencias o Historia');
    } else {
      if (w.cie > 0 && p.ciencias == null) faltan.push('Ciencias');
      if (w.his > 0 && p.historia == null) faltan.push('Historia');
    }
    if (w.rank > 0 && p.ranking == null && p.notasEm == null) faltan.push('Ranking');
    if (w.nem > 0 && p.notasEm == null) faltan.push('NEM');

    return faltan;
  }

  // =========================
  // CÁLCULO (normaliza ponderaciones a 100%)
  // =========================

  /**
   * Ciencias e Historia son la prueba electiva de la PAES: el postulante usa
   * la mejor de las dos. Las carreras que aceptan cualquiera traen el mismo
   * peso en ambas columnas (las 432 del catálogo que traen las dos lo
   * cumplen, y contándolo una vez suman 100%), así que ese peso va una sola
   * vez. Contarlo doble inflaba la suma y castigaba a quien rindió solo una.
   */
  private pesos(c: CarreraDoc) {
    const leng = this.pesoToPercent((c as any).psu_lenguaje);
    const mat  = this.pesoToPercent((c as any).psu_matematicas);
    const cie  = this.pesoToPercent((c as any).psu_ciencias);
    const his  = this.pesoToPercent((c as any).psu_historia);
    const rank = this.pesoToPercent((c as any).ranking);
    const nem  = this.pesoToPercent((c as any).notas_em);

    const electivaLibre = cie > 0 && his > 0;
    const electiva = electivaLibre ? Math.max(cie, his) : 0;
    const suma = leng + mat + (electivaLibre ? electiva : cie + his) + rank + nem;

    return { leng, mat, cie, his, rank, nem, electivaLibre, electiva, suma };
  }

  private calcularPonderado(c: CarreraDoc): number {
    const w = this.pesos(c);
    if (w.suma <= 0) return 0;

    const f = 100 / w.suma;
    const p = this.puntajes;
    let total = 0;

    const sumar = (puntaje: number | null, peso: number) => {
      if (puntaje != null && peso > 0) total += puntaje * ((peso * f) / 100);
    };

    sumar(p.lenguaje, w.leng);
    sumar(p.matematicas, w.mat);

    if (w.electivaLibre) {
      const rendidas = [p.ciencias, p.historia].filter((v): v is number => v != null);
      sumar(rendidas.length ? Math.max(...rendidas) : null, w.electiva);
    } else {
      sumar(p.ciencias, w.cie);
      sumar(p.historia, w.his);
    }

    // Sin Ranking se usa el NEM: el Ranking nunca es menor que el NEM, así
    // que es la estimación prudente. Contarlo como 0 hundía a las carreras
    // que lo ponderan (entre 20% y 40%).
    sumar(p.ranking ?? p.notasEm, w.rank);
    sumar(p.notasEm, w.nem);

    return total;
  }

  // =========================
  // TEXTO DE PONDERACIONES (bonito)
  // =========================
  private ponderacionesTexto(c: CarreraDoc): string {
    const w = this.pesos(c);
    if (w.suma <= 0) return 'Sin ponderación disponible';

    const f = 100 / w.suma;
    const parts: string[] = [];
    const poner = (etiqueta: string, peso: number) => {
      if (peso > 0) parts.push(`${etiqueta} ${Math.round(peso * f)}%`);
    };

    // Los nombres completos, no las iniciales: "Rk 37%" no se entiende a
    // los diecisiete años, y es el dato que decide dónde postular.
    poner('Lenguaje', w.leng);
    poner('Matemáticas', w.mat);
    if (w.electivaLibre) {
      poner('Ciencias o Historia', w.electiva);
    } else {
      poner('Ciencias', w.cie);
      poner('Historia', w.his);
    }
    poner('Ranking', w.rank);
    poner('NEM', w.nem);

    return parts.join(' · ');
  }
}
