import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonButtons,
} from '@ionic/angular/standalone';

import { CarrerasService, CarreraDoc } from '../../services/carreras.service';
import { FavoritosService } from '../../services/favoritos.service';
import { nombreLegible } from 'src/app/models/nombres.model';
import { BotonTemaComponent } from 'src/app/components/boton-tema/boton-tema.component';
import { AvisoSinConvenioComponent } from 'src/app/components/aviso-sin-convenio/aviso-sin-convenio.component';
import { AuthService } from 'src/app/services/auth.service';
import { UsuarioService } from 'src/app/services/usuario.service';

/** Una carrera vista como producto del mercado, sumando sus sedes. */
interface CarreraMercado {
  nombre: string;
  area: string;
  /** En cuántas instituciones se imparte. */
  instituciones: number;
  /** Arancel anual promedio entre esas instituciones. */
  arancel: number;
  /** Alumnos que entraron a primer año en todo el país. */
  matriculados: number;
  /** Cupos que quedaron sin llenar. */
  vacios: number;
  /** Semestres que dura, promediados entre sus sedes. */
  semestres: number;
  /** Años, para la cuenta del costo total. */
  anios: number;
  /** Arancel por los años que dura: lo que cuesta titularse. */
  costoTotal: number;
  /** Si es de nivel técnico. */
  esTecnica: boolean;
}

/** Un área del catálogo con sus dos medidas. */
interface AreaResumen {
  nombre: string;
  /** Carreras del catálogo en esta área. */
  carreras: number;
  /** Qué parte del catálogo representa, en por ciento. */
  parteCatalogo: number;
  /** Favoritos del estudiante en esta área. */
  favoritos: number;
  /** Qué parte de sus favoritos representa, en por ciento. */
  parteFavoritos: number;

  /** Arancel anual promedio de las carreras del área, en pesos. */
  arancelMedio: number;
  /** Cupos ofrecidos en primer semestre. */
  vacantes: number;
  /** Matriculados efectivos en primer año. */
  matriculados: number;
  /** Qué porcentaje de los cupos se llenó. */
  ocupacion: number;
  /** Cuánto se aparta su arancel del promedio nacional, en pesos. */
  difArancel: number;
}

@Component({
  selector: 'app-areas',
  standalone: true,
  templateUrl: './areas.page.html',
  styleUrls: ['./areas.page.scss'],
  imports: [
    CommonModule,
    IonContent,
    IonHeader,
    IonToolbar,
    IonButtons,
    BotonTemaComponent,
    AvisoSinConvenioComponent,
  ],
})
export class AreasPage implements OnInit {
  private carrerasService = inject(CarrerasService);
  private favoritosService = inject(FavoritosService);
  private authService = inject(AuthService);
  private usuarioService = inject(UsuarioService);
  private router = inject(Router);

  tieneConvenio: boolean | null = null;

  cargando = true;
  error = '';

  areas: AreaResumen[] = [];
  totalCarreras = 0;
  totalFavoritos = 0;

  /** Cupos del sistema, para el titular de la sección de ocupación. */
  totalVacantes = 0;
  totalMatriculados = 0;

  /** Arancel promedio de todo el catálogo: el eje del gráfico de costo. */
  promedioNacional = 0;

  /** El área abierta en el detalle, si hay alguna. */
  areaAbierta: string | null = null;
  carrerasDelArea: CarreraDoc[] = [];

  private todas: CarreraDoc[] = [];
  /** Carreras agrupadas por título; la plantilla la consulta. */
  mercado: CarreraMercado[] = [];

  async ngOnInit(): Promise<void> {
    this.authService.user$.subscribe((user) => {
      if (!user?.id) {
        this.tieneConvenio = false;
        return;
      }

      this.usuarioService
        .tieneAccesoConConvenio(user.id)
        .subscribe((tiene) => {
          this.tieneConvenio = tiene;
          if (tiene) this.cargar();
        });
    });
  }

  private async cargar(): Promise<void> {
    this.cargando = true;
    this.error = '';

    try {
      const [carreras, favoritos] = await Promise.all([
        firstValueFrom(this.carrerasService.getCarreras()),
        firstValueFrom(this.favoritosService.getFavoritos()),
      ]);

      this.todas = carreras;
      this.totalCarreras = carreras.length;
      this.totalFavoritos = favoritos.length;
      this.areas = this.resumirPorArea(carreras, favoritos);
      this.mercado = this.resumirMercado(carreras);
    } catch (err) {
      console.error(err);
      this.error = 'No pudimos cargar las áreas. Intenta de nuevo más tarde.';
    } finally {
      this.cargando = false;
    }
  }

  /**
   * Lee un número que viene como texto desde el catálogo.
   *
   * Los valores llegan tal cual del origen: "$ 3.580.000", "35", "s/i".
   * El punto es separador de miles en Chile, así que se quita antes de
   * convertir; dejarlo haría de 3.580.000 un 3,58.
   */
  /**
   * Arancel anual de una carrera, en pesos.
   *
   * Treinta y ocho fichas traen el valor en UF —Derecho en la UAI
   * aparece como 180—, porque esas universidades publican así y el
   * origen guardó el número sin la unidad. Convertirlos exigiría el
   * valor de la UF del día, que no tenemos, y dejarlos los pondría
   * encabezando cualquier ranking de "más baratas", que es justo al
   * revés. Se descartan.
   */
  private arancelDe(c: CarreraDoc): number | null {
    const n = this.aNumero((c as any).arancel_num ?? c.valor_arancel);
    const MINIMO_CREIBLE = 500000;
    return n !== null && n >= MINIMO_CREIBLE ? n : null;
  }

  private aNumero(v: unknown): number | null {
    const limpio = String(v ?? '')
      .replace(/[^\d.,-]/g, '')
      .replace(/\./g, '')
      .replace(',', '.');

    if (!limpio) return null;
    const n = Number(limpio);
    return isFinite(n) && n > 0 ? n : null;
  }

  /**
   * Agrupa el catálogo por área y cruza los favoritos del estudiante.
   *
   * Las dos medidas van en por ciento y no en cantidades: son escalas
   * muy distintas —mil carreras contra un puñado de favoritos— y
   * ponerlas juntas en valores absolutos haría ilegible la más chica.
   * En por ciento comparten eje y la comparación tiene sentido.
   */
  private resumirPorArea(
    carreras: CarreraDoc[],
    favoritos: CarreraDoc[]
  ): AreaResumen[] {
    const nombreArea = (c: CarreraDoc) =>
      String(c.area_cineunesco ?? '').trim() || 'Sin área definida';

    interface Acumulado {
      carreras: number;
      favoritos: number;
      aranceles: number[];
      vacantes: number;
      matriculados: number;
    }

    const vacio = (): Acumulado => ({
      carreras: 0,
      favoritos: 0,
      aranceles: [],
      vacantes: 0,
      matriculados: 0,
    });

    const porArea = new Map<string, Acumulado>();

    for (const c of carreras) {
      const a = nombreArea(c);
      const fila = porArea.get(a) ?? vacio();
      fila.carreras++;

      const arancel = this.arancelDe(c);
      if (arancel) fila.aranceles.push(arancel);

      const vac = this.aNumero(c.vacantes_primer_semestre);
      if (vac) fila.vacantes += vac;

      const mat = this.aNumero((c as any).total_matriculados_primer_anyo);
      if (mat) fila.matriculados += mat;

      porArea.set(a, fila);
    }

    for (const f of favoritos) {
      const a = nombreArea(f);
      const fila = porArea.get(a) ?? vacio();
      fila.favoritos++;
      porArea.set(a, fila);
    }

    const todosLosAranceles = carreras
      .map((c) => this.arancelDe(c))
      .filter((n): n is number => n !== null);

    this.promedioNacional = todosLosAranceles.length
      ? todosLosAranceles.reduce((s, x) => s + x, 0) / todosLosAranceles.length
      : 0;

    const totalC = carreras.length || 1;
    const totalF = favoritos.length || 1;

    this.totalVacantes = 0;
    this.totalMatriculados = 0;

    const resumen = [...porArea.entries()]
      .map(([nombre, v]) => {
        this.totalVacantes += v.vacantes;
        this.totalMatriculados += v.matriculados;

        const arancelMedio = v.aranceles.length
          ? v.aranceles.reduce((s, x) => s + x, 0) / v.aranceles.length
          : 0;

        return {
          nombre,
          carreras: v.carreras,
          favoritos: v.favoritos,
          parteCatalogo: (v.carreras / totalC) * 100,
          parteFavoritos: favoritos.length ? (v.favoritos / totalF) * 100 : 0,
          arancelMedio,
          vacantes: v.vacantes,
          matriculados: v.matriculados,
          ocupacion: v.vacantes ? (v.matriculados / v.vacantes) * 100 : 0,
          difArancel: arancelMedio ? arancelMedio - this.promedioNacional : 0,
        };
      })
      .sort((a, b) => b.carreras - a.carreras);

    return resumen;
  }

  // =========================
  // CÓMO ESTÁN LAS CARRERAS EN EL MERCADO
  // =========================

  /**
   * Agrupa por NOMBRE de carrera, no por ficha.
   *
   * Enfermería se imparte en 22 instituciones y cada una es una fila del
   * catálogo. Para saber cómo le va a la carrera en el mercado hay que
   * sumarlas: si no, un ranking devolvería veintidós veces la misma.
   */
  private resumirMercado(carreras: CarreraDoc[]): CarreraMercado[] {
    interface Acum {
      aranceles: number[];
      vacantes: number;
      matriculados: number;
      area: string;
      instituciones: Set<string>;
      semestres: number[];
      tecnicas: number;
      total: number;
    }

    const porNombre = new Map<string, Acum>();

    for (const c of carreras) {
      const nombre = String(c.carrera ?? '').trim();
      if (!nombre) continue;

      const clave = nombre.toUpperCase();
      const fila =
        porNombre.get(clave) ??
        {
          aranceles: [],
          vacantes: 0,
          matriculados: 0,
          area: String(c.area_cineunesco ?? '').trim(),
          instituciones: new Set<string>(),
          semestres: [],
          tecnicas: 0,
          total: 0,
        };

      fila.total++;
      if (String((c as any).es_tecnico) === '1') fila.tecnicas++;

      const dur = this.aNumero((c as any).duracion_num);
      if (dur) fila.semestres.push(dur);

      fila.instituciones.add(String(c.nombre_institucion ?? ''));

      const arancel = this.arancelDe(c);
      if (arancel) fila.aranceles.push(arancel);

      const vac = this.aNumero(c.vacantes_primer_semestre);
      if (vac) fila.vacantes += vac;

      const mat = this.aNumero((c as any).total_matriculados_primer_anyo);
      if (mat) fila.matriculados += mat;

      porNombre.set(clave, fila);
    }

    return [...porNombre.entries()].map(([nombre, v]) => {
      const arancel = v.aranceles.length
        ? v.aranceles.reduce((s, x) => s + x, 0) / v.aranceles.length
        : 0;

      const semestres = v.semestres.length
        ? v.semestres.reduce((s, x) => s + x, 0) / v.semestres.length
        : 0;

      const anios = semestres / 2;

      return {
        nombre,
        area: v.area,
        instituciones: v.instituciones.size,
        arancel,
        matriculados: v.matriculados,
        vacios: Math.max(0, v.vacantes - v.matriculados),
        semestres,
        anios,
        costoTotal: arancel * anios,
        // Se decide por mayoría: un título que en la mayoría de sus
        // sedes es técnico, es técnico.
        esTecnica: v.tecnicas > v.total / 2,
      };
    });
  }

  // =========================
  // LO QUE CUESTA TITULARSE
  // =========================

  /**
   * Títulos con los datos necesarios para calcular el costo completo.
   *
   * Hace falta arancel y duración, y un mínimo de matrícula para que el
   * título represente algo. Quedan 288 de los 874 del catálogo.
   */
  private get titulosConCosto(): CarreraMercado[] {
    return this.mercado.filter(
      (c) => c.arancel > 0 && c.anios > 0 && c.matriculados >= 50
    );
  }

  /**
   * El contraste entre los dos caminos.
   *
   * Es la comparación que ni los alumnos ni sus familias hacen: se mira
   * el arancel anual y se pasa por alto que una profesional dura casi
   * el doble. La cuenta completa cambia la conversación.
   */
  get costoPorNivel(): Array<{
    nivel: string;
    titulos: number;
    anios: number;
    arancel: number;
    total: number;
  }> {
    const armar = (nivel: string, lista: CarreraMercado[]) => {
      if (!lista.length) return null;
      const media = (f: (c: CarreraMercado) => number) =>
        lista.reduce((s, c) => s + f(c), 0) / lista.length;

      return {
        nivel,
        titulos: lista.length,
        anios: media((c) => c.anios),
        arancel: media((c) => c.arancel),
        total: media((c) => c.costoTotal),
      };
    };

    const todos = this.titulosConCosto;

    return [
      armar('Carrera técnica', todos.filter((c) => c.esTecnica)),
      armar('Carrera profesional', todos.filter((c) => !c.esTecnica)),
    ].filter((x): x is NonNullable<typeof x> => x !== null);
  }

  /** Cuántas veces más cara es la profesional, ya escrito: "3,4". */
  get vecesMasCara(): string {
    const [tec, pro] = this.costoPorNivel;
    if (!tec || !pro || !tec.total) return '';

    const veces = pro.total / tec.total;
    return (Math.round(veces * 10) / 10).toFixed(1).replace('.', ',');
  }

  anchoCosto(total: number): number {
    const mayor = Math.max(...this.costoPorNivel.map((n) => n.total), 1);
    return (total / mayor) * 100;
  }

  /**
   * Cuántos alumnos entran a carreras de cada rango de costo.
   *
   * Esto sí es un reparto: cada alumno de primer año cae en un tramo y
   * en uno solo, y los cinco suman el total. Por eso admite una rosca.
   *
   * Comparar los dos promedios —técnica y profesional— en cambio no lo
   * admite: son dos medias, no dos partes de un total, y dibujarlas
   * como porciones daría un número sin significado.
   */
  get tramosDeCosto(): Array<{
    nombre: string;
    alumnos: number;
    parte: number;
    indice: number;
    largo: number;
    desfase: number;
  }> {
    const NOMBRES = [
      'Hasta $5 millones',
      '$5 a $10 millones',
      '$10 a $20 millones',
      '$20 a $40 millones',
      'Más de $40 millones',
    ];

    const TRAMOS: Array<[string, number, number]> = NOMBRES.map((n, i) => [
      n,
      this.LIMITES[i][0],
      this.LIMITES[i][1],
    ]);

    const conCosto = this.mercado.filter((c) => c.costoTotal > 0 && c.matriculados > 0);
    const total = conCosto.reduce((s, c) => s + c.matriculados, 0);
    if (!total) return [];

    let acumulado = 0;

    return TRAMOS.map(([nombre, desde, hasta], indice) => {
      const alumnos = conCosto
        .filter((c) => c.costoTotal >= desde && c.costoTotal < hasta)
        .reduce((s, c) => s + c.matriculados, 0);

      const parte = (alumnos / total) * 100;

      // La rosca se dibuja con el trazo de un círculo: cada porción es
      // un tramo de guion, y el desfase la coloca donde corresponde.
      const largo = (parte / 100) * this.PERIMETRO;
      const desfase = -(acumulado / 100) * this.PERIMETRO;
      acumulado += parte;

      return { nombre, alumnos, parte, indice, largo, desfase };
    }).filter((t) => t.alumnos > 0);
  }

  /** Tramo encendido en la rosca, o null si no hay ninguno. */
  tramoActivo: number | null = null;

  /** Al tocar el mismo tramo se apaga; al tocar otro, cambia. */
  alternarTramo(indice: number): void {
    this.tramoActivo = this.tramoActivo === indice ? null : indice;
  }

  /**
   * Las carreras más elegidas del tramo encendido.
   *
   * Un porcentaje sin ejemplos no dice gran cosa: ver que en el tramo
   * de más de veinte millones están Medicina y Odontología es lo que
   * hace entender la cifra.
   */
  get carrerasDelTramo(): CarreraMercado[] {
    if (this.tramoActivo === null) return [];

    const t = this.tramosDeCosto.find((x) => x.indice === this.tramoActivo);
    if (!t) return [];

    const [desde, hasta] = this.LIMITES[this.tramoActivo];

    return this.mercado
      .filter(
        (c) =>
          c.costoTotal >= desde && c.costoTotal < hasta && c.matriculados > 0
      )
      .sort((a, b) => b.matriculados - a.matriculados)
      .slice(0, 6);
  }

  get nombreTramoActivo(): string {
    const t = this.tramosDeCosto.find((x) => x.indice === this.tramoActivo);
    return t ? t.nombre : '';
  }

  /** Los cortes de cada tramo, en pesos. */
  private readonly LIMITES: Array<[number, number]> = [
    [0, 5e6],
    [5e6, 10e6],
    [10e6, 20e6],
    [20e6, 40e6],
    [40e6, Infinity],
  ];

  /** Radio y perímetro de la rosca; el trazo se calcula con ellos. */
  readonly RADIO = 70;
  readonly PERIMETRO = 2 * Math.PI * 70;

  get alumnosConCosto(): number {
    return this.mercado
      .filter((c) => c.costoTotal > 0 && c.matriculados > 0)
      .reduce((s, c) => s + c.matriculados, 0);
  }

  /** Los cinco extremos de cada lado, para dar escala real. */
  get masCarasDeTerminar(): CarreraMercado[] {
    return [...this.titulosConCosto]
      .sort((a, b) => b.costoTotal - a.costoTotal)
      .slice(0, 5);
  }

  get masBaratasDeTerminar(): CarreraMercado[] {
    return [...this.titulosConCosto]
      .sort((a, b) => a.costoTotal - b.costoTotal)
      .slice(0, 5);
  }

  /** "$64,7 millones" se lee mejor que "$64.731.904". */
  millones(n: number): string {
    return '$' + (n / 1e6).toFixed(1).replace('.', ',') + ' millones';
  }

  anios(n: number): string {
    const r = Math.round(n * 10) / 10;
    const texto = Number.isInteger(r) ? String(r) : r.toFixed(1).replace('.', ',');
    return texto + (r === 1 ? ' año' : ' años');
  }

  // =========================
  // ARANCEL POR TÍTULO
  // =========================

  /** Área por la que se filtra el listado de títulos. */
  areaElegida = 'TODAS';

  get areasParaFiltrar(): string[] {
    return ['TODAS', ...this.areas.map((a) => a.nombre)];
  }

  /**
   * Títulos ordenados por arancel, del más barato al más caro.
   *
   * Va por título y no por ficha: Enfermería se imparte en veintidós
   * instituciones y aquí es una sola fila, con el promedio entre ellas.
   *
   * Se exige un mínimo de matrícula porque el catálogo tiene títulos de
   * una sola institución con un puñado de alumnos; ordenados por precio
   * coparían los extremos sin representar nada.
   */
  get titulosPorArancel(): CarreraMercado[] {
    const MINIMO_ALUMNOS = 50;

    return this.mercado
      .filter(
        (c) =>
          c.arancel > 0 &&
          c.matriculados >= MINIMO_ALUMNOS &&
          (this.areaElegida === 'TODAS' || c.area === this.areaElegida)
      )
      .sort((a, b) => a.arancel - b.arancel);
  }

  /** Ancho de barra, medido contra el título más caro de la selección. */
  anchoTitulo(c: CarreraMercado): number {
    const mayor = Math.max(...this.titulosPorArancel.map((x) => x.arancel), 1);
    return (c.arancel / mayor) * 100;
  }

  /** Qué ranking se está mirando. */
  vistaMercado: 'elegidas' | 'caras' | 'vacias' = 'elegidas';

  readonly vistasMercado = [
    { id: 'elegidas' as const, nombre: 'Más elegidas' },
    { id: 'caras' as const, nombre: 'Más caras' },
    { id: 'vacias' as const, nombre: 'Con cupos libres' },
  ];

  get rankingMercado(): CarreraMercado[] {
    const TOPE = 10;

    if (this.vistaMercado === 'caras') {
      // Se exige un mínimo de matrícula: sin eso el ranking lo copan
      // carreras de una sola institución con diez alumnos, que son
      // caras pero no representan al mercado.
      return [...this.mercado]
        .filter((c) => c.arancel > 0 && c.matriculados >= 100)
        .sort((a, b) => b.arancel - a.arancel)
        .slice(0, TOPE);
    }

    if (this.vistaMercado === 'vacias') {
      return [...this.mercado]
        .sort((a, b) => b.vacios - a.vacios)
        .slice(0, TOPE);
    }

    return [...this.mercado]
      .sort((a, b) => b.matriculados - a.matriculados)
      .slice(0, TOPE);
  }

  /** El valor que se muestra en cada fila, según el ranking activo. */
  valorMercado(c: CarreraMercado): string {
    if (this.vistaMercado === 'caras') return this.pesos(c.arancel);
    if (this.vistaMercado === 'vacias') return this.entero(c.vacios) + ' libres';
    return this.entero(c.matriculados) + ' alumnos';
  }

  get ayudaMercado(): string {
    if (this.vistaMercado === 'caras') {
      return 'Arancel anual promedio, entre las carreras con matrícula relevante.';
    }
    if (this.vistaMercado === 'vacias') {
      return 'Cupos que quedaron sin llenar: dónde hay espacio aunque parezca saturado.';
    }
    return 'Alumnos que entraron a primer año en todo el país.';
  }

  /**
   * Nombre de carrera presentable.
   *
   * El catálogo los guarda en mayúsculas y sin tildes. Esto es solo
   * presentación: el dato no se toca y las búsquedas siguen usando el
   * texto original.
   */
  legible(nombre: string): string {
    return nombreLegible(nombre);
  }

  trackPorNombre(_: number, c: CarreraMercado): string {
    return c.nombre;
  }

  // =========================
  // COSTO Y OCUPACIÓN
  // =========================

  /**
   * Áreas ordenadas por cuánto se apartan del promedio: las más caras
   * arriba, las más baratas abajo.
   */
  get porArancel(): AreaResumen[] {
    return [...this.areas]
      .filter((a) => a.arancelMedio > 0)
      .sort((a, b) => b.difArancel - a.difArancel);
  }

  /** Áreas ordenadas por cuántos de sus cupos quedaron sin llenar. */
  get porOcupacion(): AreaResumen[] {
    return [...this.areas]
      .filter((a) => a.vacantes > 0)
      .sort((a, b) => a.ocupacion - b.ocupacion);
  }

  get cuposSinLlenar(): number {
    return Math.max(0, this.totalVacantes - this.totalMatriculados);
  }

  get parteSinLlenar(): number {
    return this.totalVacantes
      ? (this.cuposSinLlenar / this.totalVacantes) * 100
      : 0;
  }

  /**
   * Ancho de la barra de costo, medido desde el promedio.
   *
   * Antes se medía desde cero y el gráfico quedaba plano: los aranceles
   * van de 2,8 a 4,6 millones, así que todas las barras caían entre el
   * 61 % y el 100 % del ancho y ninguna diferencia se notaba. Medido
   * desde el promedio, la misma información se lee de un vistazo.
   */
  anchoDiferencia(a: AreaResumen): number {
    const mayor = Math.max(
      ...this.areas.map((x) => Math.abs(x.difArancel)),
      1
    );
    return (Math.abs(a.difArancel) / mayor) * 100;
  }

  /**
   * Nombre corto para la etiqueta bajo cada columna.
   *
   * "Administración y Comercio" no cabe bajo una columna de 54 píxeles,
   * y partirlo en tres líneas desalinea todo el pie del gráfico. El
   * nombre completo sigue en la leyenda del valor.
   */
  private readonly ABREVIATURAS: Record<string, string> = {
    'Administración y Comercio': 'Admin.',
    'Arte y Arquitectura': 'Arte',
    'Ciencias Básicas': 'C. Básicas',
    'Ciencias Sociales': 'C. Sociales',
    Agropecuaria: 'Agro',
    Educación: 'Educación',
    Humanidades: 'Human.',
    Tecnología: 'Tecnología',
  };

  abreviar(nombre: string): string {
    return this.ABREVIATURAS[nombre] ?? nombre;
  }

  /**
   * Reparto de altura entre la mitad de arriba y la de abajo.
   *
   * Las dos mitades comparten escala: un peso mide lo mismo arriba que
   * abajo. Como lo que sobresale hacia arriba es mucho mayor que lo que
   * baja —1,4 millones contra 393 mil—, la línea del promedio no va al
   * medio sino donde corresponde, o las barras de abajo se verían
   * infladas.
   */
  get altoSobrePromedio(): number {
    const arriba = Math.max(...this.porArancel.map((a) => Math.max(0, a.difArancel)), 0);
    const abajo = Math.max(...this.porArancel.map((a) => Math.max(0, -a.difArancel)), 0);
    const total = arriba + abajo;

    return total ? (arriba / total) * 100 : 50;
  }

  get altoBajoPromedio(): number {
    return 100 - this.altoSobrePromedio;
  }

  /** Alto de la columna dentro de su mitad, en por ciento. */
  altoColumna(a: AreaResumen): number {
    const lado = a.difArancel >= 0 ? 1 : -1;
    const extremo = Math.max(
      ...this.porArancel
        .map((x) => x.difArancel * lado)
        .filter((v) => v > 0),
      1
    );

    // Se deja un 18 % de aire arriba: con la columna mayor al 100 %, su
    // valor no tenía dónde escribirse y desaparecía del gráfico.
    const TECHO = 82;
    return (Math.abs(a.difArancel) / extremo) * TECHO;
  }

  /** Con signo: "+$1.413.731" o "-$392.806". */
  pesosConSigno(n: number): string {
    return (n >= 0 ? '+' : '-') + '$' + Math.abs(Math.round(n)).toLocaleString('es-CL');
  }

  /** Pesos chilenos sin decimales: $3.047.742. */
  pesos(n: number): string {
    return '$' + Math.round(n).toLocaleString('es-CL');
  }

  entero(n: number): string {
    return Math.round(n).toLocaleString('es-CL');
  }

  /**
   * Cómo se reparte el catálogo completo, en pocos bloques.
   *
   * Cinco áreas y el resto agrupado. No son diez porque esta figura se
   * lee de un vistazo: pasadas seis partes, los bloques chicos quedan
   * en astillas de dos píxeles donde no cabe ni el número, y nadie
   * distingue una de otra. El detalle de las diez está en el gráfico de
   * barras y en la tabla.
   */
  get reparto(): Array<{
    nombre: string;
    carreras: number;
    parte: number;
    indice: number;
  }> {
    if (!this.areas.length) return [];

    const PRINCIPALES = 5;
    const cabeza = this.areas.slice(0, PRINCIPALES);
    const cola = this.areas.slice(PRINCIPALES);

    const bloques = cabeza.map((a, i) => ({
      nombre: a.nombre,
      carreras: a.carreras,
      parte: a.parteCatalogo,
      indice: i,
    }));

    if (cola.length) {
      const carreras = cola.reduce((s, a) => s + a.carreras, 0);
      bloques.push({
        nombre: `Otras ${cola.length} áreas`,
        carreras,
        parte: (carreras / (this.totalCarreras || 1)) * 100,
        indice: PRINCIPALES,
      });
    }

    return bloques;
  }

  /** El área donde el estudiante guardó más carreras. */
  get areaFavorita(): AreaResumen | null {
    if (!this.totalFavoritos) return null;

    return (
      [...this.areas].sort((a, b) => b.favoritos - a.favoritos)[0] ?? null
    );
  }

  /**
   * Ancho de barra en por ciento de la pista.
   *
   * Se escala contra el área más grande, no contra 100: con la mayor en
   * 38% todas las barras quedarían en el primer tercio y las chicas
   * serían invisibles.
   */
  anchoCatalogo(a: AreaResumen): number {
    const mayor = Math.max(...this.areas.map((x) => x.parteCatalogo), 1);
    return (a.parteCatalogo / mayor) * 100;
  }

  anchoFavoritos(a: AreaResumen): number {
    const mayor = Math.max(...this.areas.map((x) => x.parteFavoritos), 1);
    return mayor ? (a.parteFavoritos / mayor) * 100 : 0;
  }

  /** Un decimal, y sin el cero de más: 38,0 % queda "38 %". */
  porcentaje(v: number): string {
    const redondeado = Math.round(v * 10) / 10;
    return (Number.isInteger(redondeado)
      ? String(redondeado)
      : redondeado.toFixed(1).replace('.', ',')) + ' %';
  }

  abrirArea(a: AreaResumen): void {
    if (this.areaAbierta === a.nombre) {
      this.cerrarArea();
      return;
    }

    this.areaAbierta = a.nombre;
    this.carrerasDelArea = this.todas
      .filter(
        (c) => (String(c.area_cineunesco ?? '').trim() || 'Sin área definida') === a.nombre
      )
      .sort((x, y) => String(x.carrera).localeCompare(String(y.carrera), 'es'));
  }

  cerrarArea(): void {
    this.areaAbierta = null;
    this.carrerasDelArea = [];
  }

  irACarreras(): void {
    this.router.navigate(['/tabs/carreras']);
  }

  trackPorArea(_: number, a: AreaResumen): string {
    return a.nombre;
  }

  trackPorCarrera(_: number, c: CarreraDoc): string {
    return c.id;
  }
}
