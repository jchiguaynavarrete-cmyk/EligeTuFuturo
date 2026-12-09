import { Component, OnInit, inject } from '@angular/core';
import { BotonTemaComponent } from 'src/app/components/boton-tema/boton-tema.component';
import { ComoFinanciarComponent } from 'src/app/components/como-financiar/como-financiar.component';
import { CommonModule } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonItem,
  IonLabel,
  IonAccordionGroup,
  IonAccordion,
  IonSelect,
  IonSelectOption,
  IonSearchbar,
  IonButton,
  IonButtons,
} from '@ionic/angular/standalone';

import { CarrerasService, CarreraDoc } from '../../services/carreras.service';
import { FavoritosService } from '../../services/favoritos.service';
import { nombreCarrera } from 'src/app/models/nombre-carrera.model';
import { esEstatal, TipoInstitucion } from 'src/app/models/tipo-institucion.model';
import { enlaceAdmision } from 'src/app/models/sitios-instituciones.model';
import { descripcionCarrera, DescripcionCarrera } from 'src/app/models/descripciones-carreras.model';
import { UsoService } from '../../services/uso.service';

@Component({
  selector: 'app-carreras',
  templateUrl: './carreras.page.html',
  styleUrls: ['./carreras.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonHeader,
    IonToolbar,
    IonItem,
    IonLabel,
    IonAccordionGroup,
    IonAccordion,
    IonSelect,
    IonSelectOption,
    IonSearchbar,
    IonButton,
    BotonTemaComponent,
    IonButtons,
    ComoFinanciarComponent,
  ],
})
export class CarrerasPage implements OnInit {
  /** Nombre a mostrar: a las técnicas que no lo dicen se les antepone "TECNICO EN". */
  readonly nombreCarrera = nombreCarrera;

  private carrerasService = inject(CarrerasService);
  private favoritosService = inject(FavoritosService);
  /** Público: la plantilla registra desde aquí el clic a admisión. */
  readonly uso = inject(UsoService);
  private router = inject(Router);

  carreras: CarreraDoc[] = [];
  filtradas: CarreraDoc[] = [];

  pagina = 1;
  porPagina = 20;

  filtroArea = 'TODAS';
  filtroRegion = 'TODAS';
  filtroInstitucion = 'TODAS';
  filtroHorario = 'TODOS';

  /** Botón "Ir al sitio de admisión" de cada carrera. */
  readonly enlaceAdmision = enlaceAdmision;
  searchTerm = '';

  /** Siglas que se dejan en mayúscula al mostrar nombres de instituciones. */
  private static readonly SIGLAS = new Set([
    'CFT', 'IP', 'UC', 'UCN', 'PUCV', 'DUOC', 'INACAP', 'AIEP', 'IACC', 'IPG', 'SEK',
    'UNIACC', 'ENAC', 'CEDUC', 'CENCO', 'EATRI', 'IPLACEX', 'TNS', 'DR.', 'G.',
  ]);
  private static readonly MINUSCULAS = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y', 'E', 'EN', 'EL']);

  /**
   * Texto de las opciones de los filtros. La base trae algunos valores en
   * MAYÚSCULAS ("TODAS", "UNIVERSIDAD DE CHILE") y otros no ("Valparaíso"),
   * y mezclados se veían disparejos. Solo cambia lo que se muestra.
   */
  etiqueta(valor: string): string {
    if (valor === 'TODAS') return 'Todas';
    if (valor === 'TODOS') return 'Todos';
    if (!valor || valor !== valor.toUpperCase()) return valor;

    return valor
      .split(' ')
      .map((palabra, i) => {
        if (CarrerasPage.SIGLAS.has(palabra)) return palabra;
        if (i > 0 && CarrerasPage.MINUSCULAS.has(palabra)) return palabra.toLowerCase();
        return palabra.charAt(0) + palabra.slice(1).toLowerCase();
      })
      .join(' ');
  }

  /** Estatales (Universidades del Estado y CFT regionales), privadas o todas. */
  filtroTipoInstitucion: TipoInstitucion = 'todas';

  /** Instituciones del selector, acotadas al tipo elegido. */
  get institucionesVisibles(): string[] {
    if (this.filtroTipoInstitucion === 'todas') return this.instituciones;
    const quiereEstatal = this.filtroTipoInstitucion === 'estatal';
    return this.instituciones.filter((i) => i === 'TODAS' || esEstatal(i) === quiereEstatal);
  }

  elegirTipoInstitucion(): void {
    // Si la institución elegida no es del tipo nuevo, la lista quedaría vacía.
    if (!this.institucionesVisibles.includes(this.filtroInstitucion)) {
      this.filtroInstitucion = 'TODAS';
    }
    this.aplicarFiltros();
  }

  /** Técnicas, profesionales o todas. Va siempre a la vista, fuera del panel. */
  filtroNivel: 'todas' | 'tecnica' | 'profesional' = 'todas';

  readonly niveles: { valor: 'todas' | 'tecnica' | 'profesional'; texto: string }[] = [
    { valor: 'todas', texto: 'Todas' },
    { valor: 'profesional', texto: 'Profesionales' },
    { valor: 'tecnica', texto: 'Técnicas' },
  ];

  /** Si el panel con el resto de los filtros está desplegado. */
  filtrosAbiertos = false;

  /**
   * Programas de continuidad (para quienes ya tienen un título técnico).
   * Ocultos por defecto: quien sale del colegio no puede postular a ellos.
   */
  mostrarContinuidad = false;

  orden: 'nombre' | 'arancel' | 'duracion' = 'nombre';

  areas: string[] = ['TODAS'];
  regiones: string[] = ['TODAS'];
  instituciones: string[] = ['TODAS'];
  horarios: string[] = ['TODOS'];

  favoritosIds: Set<string> = new Set<string>();

  /** Total de carreras que cumplen los filtros, según la base. */
  total = 0;
  cargando = false;

  ngOnInit() {
    this.cargarOpciones();
    this.aplicarFiltros();
    this.cargarFavoritos();
  }

  /**
   * Al volver a esta pestaña se vuelven a pedir los favoritos.
   *
   * Ionic mantiene las pestañas montadas, así que sin esto la pantalla se
   * quedaba con la lista del momento en que se abrió: quitar un favorito
   * desde la otra pestaña no despintaba el corazón aquí.
   */
  ionViewWillEnter() {
    this.cargarFavoritos();
  }

  private async cargarFavoritos(): Promise<void> {
    try {
      // `firstValueFrom` cierra la suscripción al primer valor. Suscribirse
      // sin cerrar dejaba una abierta por cada entrada a la pestaña.
      this.favoritosIds = await firstValueFrom(
        this.favoritosService.getFavoritosIds()
      );
    } catch (err) {
      console.error('Error cargando favoritos:', err);
    }
  }

  /**
   * Valores de los selectores de filtro.
   *
   * Se piden aparte, una sola vez: antes se deducían del catálogo
   * completo, que es justamente lo que dejamos de traer.
   */
  private async cargarOpciones(): Promise<void> {
    try {
      const [areas, regiones, instituciones, horarios] = await Promise.all([
        this.carrerasService.getOpcionesFiltro('area_cineunesco'),
        this.carrerasService.getOpcionesFiltro('region_sede'),
        this.carrerasService.getOpcionesFiltro('nombre_institucion'),
        this.carrerasService.getOpcionesFiltro('horario'),
      ]);

      this.areas = ['TODAS', ...areas];
      this.regiones = ['TODAS', ...regiones];
      this.instituciones = ['TODAS', ...instituciones];
      this.horarios = ['TODOS', ...horarios];

      this.totalCatalogo = await this.carrerasService.contarCarreras();
    } catch (err) {
      console.error('Error cargando filtros:', err);
    }
  }

  irAlSimulador() {
    this.router.navigateByUrl('/tabs/simulador');
  }

  /**
   * Si la carrera selecciona por PAES.
   *
   * No hay una columna que lo diga: se deduce de las ponderaciones. Si
   * ninguna pesa, no hay nada que ponderar, y esas 2.356 carreras
   * —casi todas de CFT e IP— son de admisión directa.
   */
  pidePaes(c: any): boolean {
    const n = (v: any) => parseFloat(String(v ?? '').trim()) || 0;
    return (
      n(c?.psu_lenguaje) > 0 ||
      n(c?.psu_matematicas) > 0 ||
      n(c?.psu_historia) > 0 ||
      n(c?.psu_ciencias) > 0 ||
      n(c?.ranking) > 0 ||
      n(c?.notas_em) > 0
    );
  }

  /** Descripciones ya calculadas, por nombre y área: la plantilla las pide en cada repintado. */
  private cacheDescripciones = new Map<string, DescripcionCarrera | null>();

  /** En qué consiste la carrera, qué se hace y dónde se trabaja. */
  infoCarrera(c: any): DescripcionCarrera | null {
    const clave = `${c?.carrera ?? ''}|${c?.area_cineunesco ?? ''}`;
    if (!this.cacheDescripciones.has(clave)) {
      this.cacheDescripciones.set(clave, descripcionCarrera(c?.carrera, c?.area_cineunesco));
    }
    return this.cacheDescripciones.get(clave) ?? null;
  }

  /**
   * Promedio PAES de quienes se matricularon en primer año, o null.
   *
   * NO es el puntaje de corte (el del último que entró, siempre más bajo):
   * por eso la pantalla dice "promedio de quienes entraron".
   */
  promedioIngreso(c: any): number | null {
    const n = parseFloat(String(c?.promedio_psu_1er_anyo ?? '').trim());
    if (!isFinite(n) || n < 100 || n > 1000) return null;
    return Math.round(n);
  }

  /**
   * Pide a la base la página actual ya filtrada y ordenada.
   *
   * Antes se traía el catálogo completo y se filtraba en el navegador.
   * Ahora viajan 20 filas por consulta en vez de 3.000, y el filtro y el
   * orden los resuelve PostgreSQL con sus índices.
   */
  async aplicarFiltros(reiniciarPagina = true): Promise<void> {
    if (reiniciarPagina) this.pagina = 1;

    this.cargando = true;

    try {
      const { items, total } = await this.carrerasService.getCarrerasPagina({
        vista: 'activas',
        busqueda: this.searchTerm,
        area: this.filtroArea,
        region: this.filtroRegion,
        institucion: this.filtroInstitucion,
        horario: this.filtroHorario,
        nivel: this.filtroNivel,
        ocultarContinuidad: !this.mostrarContinuidad,
        tipoInstitucion: this.filtroTipoInstitucion,
        orden: this.orden,
        pagina: this.pagina - 1,
        tamano: this.porPagina,
      });

      this.carreras = items;
      this.filtradas = items;
      this.total = total;

      // Se anota lo buscado, no lo filtrado: saber que alguien escribio
      // "enfermeria" dice algo; saber que eligio la region Maule, no.
      this.uso.registrarBusqueda(this.searchTerm);
    } catch (err) {
      console.error('Error cargando carreras:', err);
      this.carreras = [];
      this.filtradas = [];
      this.total = 0;
    } finally {
      this.cargando = false;
    }
  }

  ordenar() {
    this.aplicarFiltros();
  }

  /**
   * Alguien desplego una carrera para verle el detalle.
   *
   * El acordeon avisa con el codigo de la que quedo abierta, o con vacio
   * al cerrarse; solo interesa lo primero.
   */
  onCarreraAbierta(evento: CustomEvent): void {
    const codigo = (evento.detail as { value?: string } | null)?.value;
    if (!codigo) return;

    const carrera = this.carreras.find((c) => c.codigo_carrera === codigo);
    if (carrera) this.uso.registrarVista(carrera);
  }

  limpiarFiltros() {
    this.filtroArea = 'TODAS';
    this.filtroRegion = 'TODAS';
    this.filtroInstitucion = 'TODAS';
    this.filtroHorario = 'TODOS';
    this.filtroTipoInstitucion = 'todas';
    this.filtroNivel = 'todas';
    this.mostrarContinuidad = false;
    this.searchTerm = '';
    this.orden = 'nombre';
    this.aplicarFiltros();
  }

  elegirNivel(nivel: 'todas' | 'tecnica' | 'profesional'): void {
    if (this.filtroNivel === nivel) return;
    this.filtroNivel = nivel;
    this.aplicarFiltros();
  }

  /**
   * Cuántos filtros del panel están puestos. Se muestra en el botón para
   * que, con el panel cerrado, se note que la lista está filtrada.
   */
  get filtrosActivos(): number {
    return [
      this.filtroArea !== 'TODAS',
      this.filtroRegion !== 'TODAS',
      this.filtroTipoInstitucion !== 'todas',
      this.filtroInstitucion !== 'TODAS',
      this.filtroHorario !== 'TODOS',
      this.orden !== 'nombre',
      this.mostrarContinuidad,
    ].filter(Boolean).length;
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.total / this.porPagina));
  }

  /** Lo que llega de la base ya es la página; no hay que recortar nada. */
  get paginaActualCarreras(): CarreraDoc[] {
    return this.carreras;
  }

  paginaAnterior() {
    if (this.pagina > 1) {
      this.pagina--;
      this.aplicarFiltros(false);
    }
  }

  paginaSiguiente() {
    if (this.pagina < this.totalPaginas) {
      this.pagina++;
      this.aplicarFiltros(false);
    }
  }

  esFavorito(carrera: CarreraDoc): boolean {
    return this.favoritosIds.has(carrera.id);
  }

  async toggleFavorito(carrera: CarreraDoc, ev: Event) {
    ev.stopPropagation();

    /*
     * El corazón se pinta con lo que devuelve la base, no antes.
     *
     * Pintar primero y corregir después se vería más rápido, pero si la
     * operación falla el corazón se devolvería solo y nadie entendería
     * por qué. Son décimas de segundo: no vale el engaño.
     */
    try {
      const esFavorita = await this.favoritosService.toggleFavorito(carrera);
      const id = String(carrera.id);

      if (esFavorita) {
        this.favoritosIds.add(id);
      } else {
        this.favoritosIds.delete(id);
      }
    } catch (err) {
      console.error('No se pudo cambiar el favorito:', err);
    }
  }

  /** Carreras del catálogo completo. Se cuenta una vez, sin traer filas. */
  totalCatalogo = 0;

  get totalCarreras(): number {
    return this.totalCatalogo;
  }

  /** Cuántas cumplen los filtros actuales, no cuántas se están mostrando. */
  get totalFiltradas(): number {
    return this.total;
  }

  private parseArancel(valor: string): number {
    if (!valor) return 0;
    return Number(String(valor).replace(/[^0-9]/g, '')) || 0;
  }

  private parseIntSafe(valor: string): number {
    return parseInt(String(valor || '0'), 10) || 0;
  }

  private buildOptions(values: (string | undefined | null)[], first: string): string[] {
    const clean = values
      .map((v) => (v ?? '').trim())
      .filter((v) => v.length > 0);

    const uniq = Array.from(new Set(clean)).sort((a, b) => a.localeCompare(b));
    return [first, ...uniq];
  }

  /** 0.100 => 10% | 0,100 => 10% | "10" => 10% */
  pct(valor: any): string {
    if (valor === null || valor === undefined) return '-';

    const raw = String(valor).trim();

    // normaliza: coma decimal, elimina %
    const normalized = raw.replace('%', '').replace(',', '.');

    // extrae el primer número posible
    const n = parseFloat(normalized);
    if (!isFinite(n)) return '-';

    const percent = (n >= 0 && n <= 1) ? n * 100 : n;

    // 1 decimal, pero sin .0
    const out = percent.toFixed(1).replace('.0', '');
    return `${out}%`;
  }
  pctNum(valor: any): number {
  if (valor === null || valor === undefined) return 0;

  const raw = String(valor).trim();
  const normalized = raw.replace('%', '').replace(',', '.');
  const n = parseFloat(normalized);

  if (!isFinite(n)) return 0;

  const percent = (n >= 0 && n <= 1) ? n * 100 : n;
  return Math.max(0, Math.min(100, percent));
}
}
