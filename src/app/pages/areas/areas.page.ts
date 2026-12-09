import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { filter, take } from 'rxjs/operators';

import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonButtons,
} from '@ionic/angular/standalone';

import { CarrerasService, CarreraDoc } from '../../services/carreras.service';
import { FavoritosService } from '../../services/favoritos.service';
import { nombreLegible } from 'src/app/models/nombres.model';
import { HttpClient } from '@angular/common/http';
import { BotonTemaComponent } from 'src/app/components/boton-tema/boton-tema.component';
import { ComoFinanciarComponent } from 'src/app/components/como-financiar/como-financiar.component';
import { AuthService } from 'src/app/services/auth.service';
import { InformeInstitucionComponent } from 'src/app/components/informe-institucion/informe-institucion.component';
import {
  ClaseInstitucion,
  NOMBRE_CLASE,
  ORDEN_CLASES,
  claseInstitucion,
  nombreCanonico,
} from 'src/app/models/carrera-canonica.model';

/** Costo de la carrera completa, del más bajo al más alto, en una clase de institución. */
export interface RangoCosto {
  clase: ClaseInstitucion;
  /** "U. estatales", "Institutos (IP)", "CFT privados"... */
  etiqueta: string;
  min: number;
  max: number;
  /** En cuántas sedes. */
  sedes: number;
}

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
  /** Arancel por los años que dura, más la titulación: lo que cuesta titularse. */
  costoTotal: number;
  /** Costo de titulación promedio (pago único al final). */
  titulacion: number;
  /** El costo total más bajo y más alto entre sus instituciones. */
  costoMin: number;
  costoMax: number;
  /** Costo total y alumnos de primer año de cada sede, para repartir por tramo. */
  sedes: { costo: number; alumnos: number; arancel: number }[];
  /** Rango del costo completo por clase de institución (U. estatal, IP, CFT...). */
  rangos: RangoCosto[];
  /** Si es de nivel técnico. */
  esTecnica: boolean;
  /** Ingreso mensual promedio de los titulados, o null si no hay dato. */
  ingreso: number | null;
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
    InformeInstitucionComponent,
    ComoFinanciarComponent,
  ],
})
export class AreasPage implements OnInit {
  private carrerasService = inject(CarrerasService);
  private favoritosService = inject(FavoritosService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private http = inject(HttpClient);


  cargando = true;
  error = '';

  areas: AreaResumen[] = [];
  totalCarreras = 0;
  totalFavoritos = 0;

  /**
   * Ingreso mensual de los titulados, por nombre de carrera.
   *
   * Viene de la sección "Empleabilidad e ingresos" de mifuturo, que es
   * distinta del buscador de donde salió el catálogo. Se guarda como
   * archivo de la app y no en la base: son datos de referencia que no
   * cambian con el uso, y así no hay que tocar el esquema.
   *
   * La clave es el nombre normalizado —sin tildes ni signos— porque es
   * lo único que ambos orígenes comparten.
   */
  private ingresos = new Map<string, number>();

  /** Cupos del sistema, para el titular de la sección de ocupación. */
  totalVacantes = 0;
  totalMatriculados = 0;

  private todas: CarreraDoc[] = [];
  /** Carreras agrupadas por título; la plantilla la consulta. */
  mercado: CarreraMercado[] = [];

  /**
   * Se carga en cuanto hay sesión, sin preguntar por el convenio.
   *
   * El catálogo es público y los favoritos son de la propia persona: no
   * hay nada aquí que dependa del colegio. Quien llegue sin sesión no ve
   * esta pestaña, porque la protege el guardia de la ruta.
   */
  async ngOnInit(): Promise<void> {
    this.authService.user$
      .pipe(
        filter((user) => !!user?.id),
        // La sesión llega dos veces —la guardada y la confirmada— y sin
        // esto el catálogo de casi tres mil carreras se pedía dos veces.
        take(1)
      )
      .subscribe(() => this.cargar());
  }

  /**
   * Cada vez que se vuelve a esta pestaña, se revisan los favoritos.
   *
   * Ionic deja las páginas montadas al cambiar de pestaña, así que
   * ngOnInit corre una sola vez: quien guardaba una carrera en Carreras
   * y volvía acá seguía viendo el área de antes.
   *
   * Solo se vuelven a pedir los favoritos. El catálogo son casi tres
   * mil carreras y no cambia mientras la persona usa la app: pedirlo de
   * nuevo en cada visita sería caro y no aportaría nada.
   */
  async ionViewWillEnter(): Promise<void> {
    if (this.cargando || !this.todas.length) return;
    await this.revisarFavoritos();
  }

  private async revisarFavoritos(): Promise<void> {
    try {
      const favoritos = await firstValueFrom(this.favoritosService.getFavoritos());

      /*
       * Se recalcula siempre, sin comparar cantidades.
       *
       * Quitar una carrera y guardar otra deja el mismo total pero
       * puede cambiar el área de mayor interés, así que el atajo de
       * "si no cambió el número, no hagas nada" se equivocaría justo
       * en ese caso. Agrupar tres mil carreras en memoria toma
       * milisegundos: no vale la pena optimizarlo.
       */
      this.totalFavoritos = favoritos.length;
      this.areas = this.resumirPorArea(this.todas, favoritos);
    } catch (err) {
      // Un fallo acá no debe romper la pantalla: se queda con lo que
      // ya tenía, que es información válida aunque esté desfasada.
      console.error('No se pudieron revisar los favoritos:', err);
    }
  }

  /** Normaliza para comparar nombres entre dos orígenes distintos. */
  private clave(texto: string): string {
    return String(texto ?? '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private async cargarIngresos(): Promise<void> {
    try {
      const datos = await firstValueFrom(
        this.http.get<{ ingresos: Record<string, number> }>(
          '/assets/ingresos-por-carrera.json'
        )
      );

      this.ingresos = new Map(Object.entries(datos?.ingresos ?? {}));
    } catch {
      // Sin el archivo la pantalla sigue andando: las carreras
      // simplemente aparecen sin sueldo.
      this.ingresos = new Map();
    }
  }

  private async cargar(): Promise<void> {
    this.cargando = true;
    this.error = '';

    try {
      await this.cargarIngresos();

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
      /** Cada sede con arancel: su arancel, titulación, duración y alumnos. */
      fichas: { arancel: number; titulacion: number; semestres: number; alumnos: number; clase: ClaseInstitucion }[];
    }

    const porNombre = new Map<string, Acum>();

    for (const c of carreras) {
      const nombre = String(c.carrera ?? '').trim();
      if (!nombre) continue;

      // La misma carrera con distintos nombres ("TECNICO DE NIVEL SUPERIOR EN
      // ENFERMERIA" = "TECNICO EN ENFERMERIA") se cuenta como una sola.
      const clave = nombreCanonico(nombre);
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
          fichas: [],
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

      if (arancel && dur) {
        fila.fichas.push({
          arancel,
          titulacion: this.aNumero((c as any).costo_titulacion) ?? 0,
          semestres: dur,
          alumnos: mat ?? 0,
          clase: claseInstitucion(c.nombre_institucion),
        });
      }

      porNombre.set(clave, fila);
    }

    return [...porNombre.entries()].map(([nombre, v]) => {
      /*
       * Promedio PONDERADO por alumnos de primer año: una sede con 500
       * alumnos pesa más que una con ninguno. El promedio simple contaba
       * igual una sede vacía que la más grande del país. Si ninguna sede
       * informa alumnos, se usa el promedio simple.
       */
      const alumnosFichas = v.fichas.reduce((s, f) => s + f.alumnos, 0);
      const ponderado = (campo: 'arancel' | 'titulacion') =>
        alumnosFichas > 0
          ? v.fichas.reduce((s, f) => s + f[campo] * f.alumnos, 0) / alumnosFichas
          : v.fichas.length
            ? v.fichas.reduce((s, f) => s + f[campo], 0) / v.fichas.length
            : 0;

      const arancel = v.fichas.length
        ? ponderado('arancel')
        : v.aranceles.length
          ? v.aranceles.reduce((s, x) => s + x, 0) / v.aranceles.length
          : 0;
      const titulacion = ponderado('titulacion');

      // Costo completo de cada sede, con SU arancel y SU duración.
      const sedes = v.fichas.map((f) => ({
        costo: f.arancel * (f.semestres / 2) + f.titulacion,
        alumnos: f.alumnos,
        arancel: f.arancel,
      }));
      const costos = sedes.map((s) => s.costo);

      // Rangos por tipo de institución: el precio cambia mucho entre una
      // universidad estatal y una privada, y un solo número no lo muestra.
      const rangos: RangoCosto[] = [];
      for (const clase of ORDEN_CLASES) {
        const lista = v.fichas
          .filter((f) => f.clase === clase)
          .map((f) => f.arancel * (f.semestres / 2) + f.titulacion);
        if (lista.length) {
          rangos.push({
            clase,
            etiqueta: NOMBRE_CLASE[clase],
            min: Math.min(...lista),
            max: Math.max(...lista),
            sedes: lista.length,
          });
        }
      }

      // Duración más común entre las instituciones, no el promedio: una
      // misma carrera dura 4 semestres en unas sedes y 5 en otras, y el
      // promedio daba cifras que no existen (2,1 años). En empate gana la
      // más larga, para no subestimar el costo total.
      const semestres = this.duracionMasComun(v.semestres);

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
        costoTotal: anios > 0 && arancel > 0 ? arancel * anios + titulacion : 0,
        titulacion,
        costoMin: costos.length ? Math.min(...costos) : 0,
        costoMax: costos.length ? Math.max(...costos) : 0,
        sedes,
        rangos,
        // Se decide por mayoría: un título que en la mayoría de sus
        // sedes es técnico, es técnico.
        esTecnica: v.tecnicas > v.total / 2,
        ingreso: this.ingresos.get(this.clave(nombre)) ?? null,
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

    /*
     * Se reparte SEDE por SEDE: cada una cae en el tramo de su propio
     * costo, con sus propios alumnos. Antes la carrera entera caía en un
     * solo tramo según el promedio, y los alumnos de las sedes más
     * baratas (o más caras) quedaban en el tramo equivocado.
     */
    const sedes = this.sedesConCosto;
    const total = sedes.reduce((s, x) => s + x.alumnos, 0);
    if (!total) return [];

    let acumulado = 0;

    return TRAMOS.map(([nombre, desde, hasta], indice) => {
      const alumnos = sedes
        .filter((x) => x.costo >= desde && x.costo < hasta)
        .reduce((s, x) => s + x.alumnos, 0);

      const parte = (alumnos / total) * 100;

      // La rosca se dibuja con el trazo de un círculo: cada porción es
      // un tramo de guion, y el desfase la coloca donde corresponde.
      const largo = (parte / 100) * this.PERIMETRO;
      const desfase = -(acumulado / 100) * this.PERIMETRO;
      acumulado += parte;

      return { nombre, alumnos, parte, indice, largo, desfase };
    }).filter((t) => t.alumnos > 0);
  }

  /** Todas las sedes con costo calculado y alumnos de primer año. */
  private get sedesConCosto(): { nombre: string; costo: number; alumnos: number; anios: number; arancel: number }[] {
    const lista: { nombre: string; costo: number; alumnos: number; anios: number; arancel: number }[] = [];
    for (const c of this.mercado) {
      for (const s of c.sedes) {
        if (s.costo > 0 && s.alumnos > 0) {
          lista.push({ nombre: c.nombre, costo: s.costo, alumnos: s.alumnos, anios: c.anios, arancel: s.arancel });
        }
      }
    }
    return lista;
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
  get carrerasDelTramo(): {
    nombre: string;
    costoTotal: number;
    arancel: number;
    matriculados: number;
    anios: number;
    rangos: RangoCosto[];
  }[] {
    if (this.tramoActivo === null) return [];

    const t = this.tramosDeCosto.find((x) => x.indice === this.tramoActivo);
    if (!t) return [];

    const [desde, hasta] = this.LIMITES[this.tramoActivo];

    // Solo las sedes de este tramo: el costo mostrado cae dentro de él.
    const porCarrera = new Map<string, { nombre: string; suma: number; sumaArancel: number; matriculados: number; anios: number }>();
    for (const s of this.sedesConCosto) {
      if (s.costo < desde || s.costo >= hasta) continue;
      const fila = porCarrera.get(s.nombre) ?? { nombre: s.nombre, suma: 0, sumaArancel: 0, matriculados: 0, anios: s.anios };
      fila.suma += s.costo * s.alumnos;
      fila.sumaArancel += s.arancel * s.alumnos;
      fila.matriculados += s.alumnos;
      porCarrera.set(s.nombre, fila);
    }

    const porNombre = new Map(this.mercado.map((c) => [c.nombre, c]));

    return [...porCarrera.values()]
      .map((f) => ({
        nombre: f.nombre,
        costoTotal: f.suma / f.matriculados,
        arancel: f.sumaArancel / f.matriculados,
        matriculados: f.matriculados,
        anios: f.anios,
        rangos: porNombre.get(f.nombre)?.rangos ?? [],
      }))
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
    return this.sedesConCosto.reduce((s, x) => s + x.alumnos, 0);
  }

  /** Rango corto para las tarjetas: "$21 a $25 M" (o un solo valor si coinciden). */
  rangoCorto(r: RangoCosto): string {
    const m = (n: number) => '$' + (Math.round(n / 1e5) / 10).toFixed(1).replace('.', ',').replace(',0', '');
    const a = m(r.min);
    const b = m(r.max);
    return a === b ? `${a} M` : `${a} a ${b} M`;
  }

  /** "$64,7 millones" se lee mejor que "$64.731.904". */
  millones(n: number): string {
    return '$' + (n / 1e6).toFixed(1).replace('.', ',') + ' millones';
  }

  /** La duración (en semestres) que más se repite; 0 si no hay datos. */
  private duracionMasComun(semestres: number[]): number {
    const conteo = new Map<number, number>();
    for (const s of semestres) conteo.set(s, (conteo.get(s) ?? 0) + 1);

    let mejor = 0;
    let veces = 0;
    for (const [s, n] of conteo) {
      if (n > veces || (n === veces && s > mejor)) {
        mejor = s;
        veces = n;
      }
    }
    return mejor;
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
   * Títulos ordenados por sueldo, del que menos paga al que más.
   *
   * Solo aparecen los que tienen el dato: de 874 títulos del catálogo,
   * mifuturo informa el ingreso de poco más de doscientos. Rellenar los
   * demás con una estimación sería inventar un sueldo.
   */
  get titulosDelArea(): CarreraMercado[] {
    return this.mercado
      .filter(
        (c) =>
          c.ingreso !== null &&
          (this.areaElegida === 'TODAS' || c.area === this.areaElegida)
      )
      .sort((a, b) => (a.ingreso as number) - (b.ingreso as number));
  }

  /** Texto del buscador de carreras del panel de sueldos. */
  busquedaCarrera = '';

  /** Lo del área elegida que además calza con lo escrito en el buscador. */
  get titulosPorIngreso(): CarreraMercado[] {
    const buscado = this.normalizar(this.busquedaCarrera);
    if (!buscado) return this.titulosDelArea;
    return this.titulosDelArea.filter((c) =>
      this.normalizar(this.legible(c.nombre)).includes(buscado)
    );
  }

  /** Si la lista de sugerencias está desplegada. */
  mostrarSugerencias = false;

  /**
   * Las que se ofrecen mientras se escribe.
   *
   * Es una lista nuestra y no el `datalist` del navegador: ese menú lo
   * dibuja Chrome, siempre blanco, y ninguna regla de CSS lo alcanza.
   * Ordenadas por nombre, porque aquí se viene a encontrar una carrera
   * concreta, no a comparar sueldos.
   */
  get sugerencias(): CarreraMercado[] {
    const buscado = this.normalizar(this.busquedaCarrera);
    const base = buscado ? this.titulosPorIngreso : this.titulosDelArea;

    return [...base]
      .sort((a, b) =>
        this.legible(a.nombre).localeCompare(this.legible(b.nombre), 'es')
      )
      .slice(0, 8);
  }

  elegirSugerencia(c: CarreraMercado): void {
    this.busquedaCarrera = this.legible(c.nombre);
    this.mostrarSugerencias = false;
  }

  /** Minúsculas y sin tildes: "enfermeria" encuentra "Enfermería". */
  private normalizar(texto: string): string {
    return texto
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .trim();
  }

  /**
   * Ancho de barra, medido contra el sueldo más alto del ÁREA, no de lo
   * que dejó el buscador: si no, una carrera sola saldría siempre al 100%.
   */
  anchoIngreso(c: CarreraMercado): number {
    const mayor = Math.max(
      ...this.titulosDelArea.map((x) => x.ingreso as number),
      1
    );
    return ((c.ingreso as number) / mayor) * 100;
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
    if (this.vistaMercado === 'caras') return this.mensual(c.arancel);
    if (this.vistaMercado === 'vacias') return this.entero(c.vacios) + ' libres';
    return this.entero(c.matriculados) + ' alumnos';
  }

  get ayudaMercado(): string {
    if (this.vistaMercado === 'caras') {
      return 'Lo que cuesta estudiarlas cada mes, no lo que pagan después.';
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

  trackPorNombre(_: number, c: { nombre: string }): string {
    return c.nombre;
  }

  // =========================
  // COSTO Y OCUPACIÓN
  // =========================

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
   * Cuotas en que se reparte el arancel durante el año.
   *
   * Diez es lo habitual en Chile —de marzo a diciembre—, pero cada
   * institución define las suyas. El número va escrito en pantalla
   * junto al monto para que el supuesto quede a la vista y no
   * escondido dentro del cálculo.
   */
  readonly CUOTAS_AL_ANIO = 10;

  /** El arancel repartido en cuotas: lo que se paga cada mes. */
  mensual(anual: number): string {
    return this.pesos(anual / this.CUOTAS_AL_ANIO);
  }

  /** Pesos chilenos sin decimales: $3.047.742. */
  pesos(n: number): string {
    return '$' + Math.round(n).toLocaleString('es-CL');
  }

  entero(n: number): string {
    return Math.round(n).toLocaleString('es-CL');
  }

  /** El área donde el estudiante guardó más carreras. */
  get areaFavorita(): AreaResumen | null {
    if (!this.totalFavoritos) return null;

    return (
      [...this.areas].sort((a, b) => b.favoritos - a.favoritos)[0] ?? null
    );
  }

  /** Un decimal, y sin el cero de más: 38,0 % queda "38 %". */
  porcentaje(v: number): string {
    const redondeado = Math.round(v * 10) / 10;
    return (Number.isInteger(redondeado)
      ? String(redondeado)
      : redondeado.toFixed(1).replace('.', ',')) + ' %';
  }

  trackPorArea(_: number, a: AreaResumen): string {
    return a.nombre;
  }

}
