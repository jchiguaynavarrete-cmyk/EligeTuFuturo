import { Injectable, inject } from '@angular/core';
import { Observable, from } from 'rxjs';

import { SupabaseClientService } from '../core/supabase.client';
import { PATRONES_ESTATALES, TipoInstitucion } from '../models/tipo-institucion.model';

export interface Carrera {
  // ====== BÁSICOS (UI) ======
  codigo_carrera: string;
  carrera: string;
  nombre_institucion: string;
  region_sede: string;
  sede: string;
  area_cineunesco: string;
  horario: string;

  es_tecnico: string;
  duracion_formal: string;
  vacantes_primer_semestre: string;
  valor_arancel: string;

  // ====== PONDERACIONES ======
  notas_em: string;
  psu_lenguaje: string;
  psu_matematicas: string;
  psu_historia: string;
  psu_ciencias: string;
  ranking: string;

  // ====== CONTROL ======
  activa: boolean;

  /**
   * Cuándo entró la fila al catálogo.
   *
   * Va en blanco en las ~3.000 que ya estaban antes de que existiera la
   * columna: la base no puede inventar una fecha que nunca guardó.
   */
  creado_en?: string | null;

  // ====== COMPLEMENTARIOS ======
  costo_titulacion?: string;
  total_femenino_matriculados?: string;
  total_masculino_matriculados?: string;
  total_matriculados?: string;
  matriculados_femeninos_primer_anyo?: string;
  matriculados_masculinos_primer_anyo?: string;
  total_matriculados_primer_anyo?: string;
  municipal?: string;
  particular_subvencionado?: string;
  particular_pagado?: string;
  total_femenino?: string;
  total_masculino?: string;
  total_titulados?: string;
  otros?: string;
  promedio_nem?: string;
  promedio_psu_1er_anyo?: string;
  cobertura_psu_1er_anyo?: string;
  matematicas2?: string;
}

/** El id se expone como texto para no cambiar las páginas que ya lo usan así. */
export type CarreraDoc = Carrera & { id: string };

/** Un tramo de resultados, para la vista paginada del administrador. */
export interface PaginaCarreras {
  items: CarreraDoc[];
  total: number;
}

/** PostgREST no devuelve más de 1.000 filas por consulta. */
const TAMANO_TRAMO = 1000;

@Injectable({ providedIn: 'root' })
export class CarrerasService {
  private supabase = inject(SupabaseClientService).cliente;

  /**
   * Todas las carreras activas.
   *
   * Supabase corta en 1.000 filas por consulta, así que se piden por
   * tramos hasta completar. A diferencia de la base, aquí no se paga
   * por fila leída: el costo es una consulta, no miles de lecturas.
   */
  getCarreras(): Observable<CarreraDoc[]> {
    return from(this.traerTodas(true));
  }

  /** Activas e inactivas. Lo usa Favoritos para resolver carreras guardadas. */
  getCarrerasTodas(): Observable<CarreraDoc[]> {
    return from(this.traerTodas(null));
  }

  private async traerTodas(soloActivas: boolean | null): Promise<CarreraDoc[]> {
    const acumulado: CarreraDoc[] = [];
    let desde = 0;

    // Se corta cuando un tramo viene incompleto: ahí se acabaron los datos.
    for (;;) {
      let consulta = this.supabase
        .from('carreras')
        .select('*')
        .order('carrera', { ascending: true })
        .range(desde, desde + TAMANO_TRAMO - 1);

      if (soloActivas !== null) consulta = consulta.eq('activa', soloActivas);

      const { data, error } = await consulta;
      if (error) throw error;

      acumulado.push(...(data ?? []).map((c) => this.aDoc(c)));

      if (!data || data.length < TAMANO_TRAMO) break;
      desde += TAMANO_TRAMO;
    }

    return acumulado;
  }

  /**
   * Página de carreras con filtros resueltos en la base.
   *
   * Pensado para no traer el catálogo entero cuando solo se van a mostrar
   * veinte filas. Es el camino correcto y el que conviene usar en la
   * pantalla del alumno cuando se la adapte.
   */
  async getCarrerasPagina(opts: {
    vista?: 'activas' | 'inactivas' | 'todas';
    busqueda?: string;
    area?: string;
    region?: string;
    institucion?: string;
    horario?: string;
    /** 'tecnica' o 'profesional'; sin valor (o 'todas') no filtra. */
    nivel?: 'todas' | 'tecnica' | 'profesional';
    /** true deja fuera los programas de continuidad (ver más abajo). */
    ocultarContinuidad?: boolean;
    /** 'estatal' o 'privada'; sin valor (o 'todas') no filtra. */
    tipoInstitucion?: TipoInstitucion;
    orden?: 'nombre' | 'arancel' | 'duracion';
    /** Acota a lo cargado hace poco. Ver más abajo. */
    subidas?: 'todas' | 'hoy' | 'semana' | 'con-fecha';
    pagina?: number;
    tamano?: number;
  }): Promise<PaginaCarreras> {
    const tamano = opts.tamano ?? 20;
    const pagina = opts.pagina ?? 0;
    const desde = pagina * tamano;

    // Las columnas numéricas las calcula la base a partir del texto:
    // ordenar por `valor_arancel` compararía "$9.000" con "$10.000.000"
    // carácter a carácter y daría un orden absurdo.
    const columnaOrden =
      opts.orden === 'arancel' ? 'arancel_num'
      : opts.orden === 'duracion' ? 'duracion_num'
      : 'carrera';

    // Al preguntar por lo subido, lo que importa es lo reciente, no el
    // abecedario: se ordena por fecha descendente.
    const porFecha = !!opts.subidas && opts.subidas !== 'todas';

    let consulta = this.supabase
      .from('carreras')
      .select('*', { count: 'exact' })
      .range(desde, desde + tamano - 1);

    consulta = porFecha
      ? consulta.order('creado_en', { ascending: false, nullsFirst: false })
      : consulta.order(columnaOrden, { ascending: true, nullsFirst: false });

    // Las de antes de la columna tienen `creado_en` vacío, así que basta
    // con pedir las que sí la tienen para dejarlas fuera.
    if (opts.subidas === 'con-fecha') {
      consulta = consulta.not('creado_en', 'is', null);
    } else if (opts.subidas === 'hoy') {
      const inicio = new Date();
      inicio.setHours(0, 0, 0, 0);
      consulta = consulta.gte('creado_en', inicio.toISOString());
    } else if (opts.subidas === 'semana') {
      const inicio = new Date();
      inicio.setDate(inicio.getDate() - 7);
      consulta = consulta.gte('creado_en', inicio.toISOString());
    }

    if (opts.vista === 'activas') consulta = consulta.eq('activa', true);
    if (opts.vista === 'inactivas') consulta = consulta.eq('activa', false);

    if (opts.area && opts.area !== 'TODAS') {
      consulta = consulta.eq('area_cineunesco', opts.area);
    }
    if (opts.region && opts.region !== 'TODAS') {
      consulta = consulta.eq('region_sede', opts.region);
    }
    if (opts.institucion && opts.institucion !== 'TODAS') {
      consulta = consulta.eq('nombre_institucion', opts.institucion);
    }
    if (opts.horario && opts.horario !== 'TODOS') {
      consulta = consulta.eq('horario', opts.horario);
    }

    // es_tecnico viene como texto: '1' técnica, '0' profesional.
    if (opts.nivel === 'tecnica') consulta = consulta.eq('es_tecnico', '1');
    if (opts.nivel === 'profesional') consulta = consulta.eq('es_tecnico', '0');

    /*
     * Programas de continuidad: carreras profesionales para quienes ya
     * tienen un título técnico (vespertinas o a distancia la mayoría). A
     * un estudiante que sale del colegio no le sirven, porque no puede
     * entrar, y confundían: "Ingeniería en Construcción, 2 semestres".
     *
     * Se reconocen de dos formas:
     * - Profesional de 5 semestres o menos. Se salvan los bachilleratos y
     *   los planes comunes, que sí reciben alumnos nuevos.
     * - El nombre lo dice (continuidad, advance, plan especial, etc.).
     *
     * Los datos no se tocan: solo se filtran en esta consulta.
     */
    if (opts.ocultarContinuidad) {
      consulta = consulta
        .or('es_tecnico.eq.1,duracion_num.gt.5,carrera.ilike.*BACHILLER*,carrera.ilike.*PLAN COMUN*')
        .not('carrera', 'ilike', '%CONTINUIDAD%')
        .not('carrera', 'ilike', '%ADVANCE%')
        .not('carrera', 'ilike', '%PROSECUCION%')
        .not('carrera', 'ilike', '%PLAN ESPECIAL%')
        .not('carrera', 'ilike', '%PLAN COMPLEMENTARIO%')
        .not('carrera', 'ilike', '%SEGUNDA TITULACION%')
        .not('carrera', 'ilike', '%PARA TECNICOS%')
        .not('carrera', 'ilike', '%LICENCIADOS%');
    }

    // Estatal o privada: la lista de estatales está en tipo-institucion.model.
    if (opts.tipoInstitucion === 'estatal') {
      consulta = consulta.or(
        PATRONES_ESTATALES.map((p) => `nombre_institucion.ilike.${p}`).join(',')
      );
    }
    if (opts.tipoInstitucion === 'privada') {
      for (const p of PATRONES_ESTATALES) {
        consulta = consulta.not('nombre_institucion', 'ilike', p);
      }
    }

    const termino = (opts.busqueda ?? '').trim();
    if (termino) {
      // El índice de trigramas hace eficiente esta búsqueda por fragmento.
      // El catálogo viene en mayúsculas y sin tildes ("ENFERMERIA"), pero
      // las regiones sí las llevan ("Biobío"). Cada letra con tilde pasa a
      // ser "_" (un carácter cualquiera en ilike): así "enfermería" encuentra
      // ENFERMERIA y "biobío" encuentra Biobío. Antes, con tilde, daba 0.
      const patron = `%${termino.replace(/[áéíóúüñÁÉÍÓÚÜÑ]/g, '_')}%`;
      consulta = consulta.or(
        `carrera.ilike.${patron},nombre_institucion.ilike.${patron},region_sede.ilike.${patron}`
      );
    }

    const { data, error, count } = await consulta;
    if (error) throw error;

    return {
      items: (data ?? []).map((c) => this.aDoc(c)),
      total: count ?? 0,
    };
  }

  /** Valores únicos para poblar los selectores de filtro. */
  /**
   * Cuántas carreras activas hay en total.
   *
   * `head: true` pide solo el conteo: no viaja ninguna fila.
   */
  async contarCarreras(): Promise<number> {
    const { count, error } = await this.supabase
      .from('carreras')
      .select('*', { count: 'exact', head: true })
      .eq('activa', true);

    if (error) throw error;
    return count ?? 0;
  }

  async getOpcionesFiltro(
    columna: 'area_cineunesco' | 'region_sede' | 'nombre_institucion' | 'horario'
  ): Promise<string[]> {
    // Se piden por tramos: PostgREST corta en 1.000 filas y faltarían
    // opciones de las carreras que quedan fuera de ese primer tramo.
    const filas: any[] = [];
    let desde = 0;

    for (;;) {
      const { data, error } = await this.supabase
        .from('carreras')
        .select(columna)
        .eq('activa', true)
        .range(desde, desde + TAMANO_TRAMO - 1);

      if (error) throw error;

      filas.push(...(data ?? []));
      if (!data || data.length < TAMANO_TRAMO) break;
      desde += TAMANO_TRAMO;
    }

    const data = filas;

    const valores = new Set<string>();
    (data ?? []).forEach((f: any) => {
      const v = (f[columna] ?? '').trim();
      if (v) valores.add(v);
    });

    return [...valores].sort((a, b) => a.localeCompare(b, 'es'));
  }

  /** Solo el administrador; lo exige la política de la tabla. */
  async setCarreraActiva(carreraId: string, activa: boolean): Promise<void> {
    const { error } = await this.supabase
      .from('carreras')
      .update({ activa })
      .eq('id', Number(carreraId));

    if (error) throw error;
  }

  /**
   * Compatibilidad con la pantalla de administración, que fue escrita
   * para el paginado por cursor de la base.
   */
  async getCarrerasAdminPage(opts: {
    vista: 'activas' | 'inactivas' | 'todas';
    subidas?: 'todas' | 'hoy' | 'semana' | 'con-fecha';
    pageSize: number;
    cursor?: number | null;
  }): Promise<{ items: CarreraDoc[]; cursor: number | null }> {
    const pagina = opts.cursor ?? 0;

    const { items } = await this.getCarrerasPagina({
      vista: opts.vista,
      subidas: opts.subidas,
      pagina,
      tamano: opts.pageSize,
    });

    return {
      items,
      // Si el tramo vino completo puede haber más; si no, se acabó.
      cursor: items.length === opts.pageSize ? pagina + 1 : null,
    };
  }

  private aDoc(fila: any): CarreraDoc {
    return { ...fila, id: String(fila.id) } as CarreraDoc;
  }
}
