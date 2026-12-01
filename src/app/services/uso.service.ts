import { Injectable, inject } from '@angular/core';

import { SupabaseClientService } from '../core/supabase.client';
import { CarreraDoc } from './carreras.service';

/** Una fila de cualquiera de los tres rankings del panel. */
export interface FilaUso {
  nombre: string;
  institucion?: string | null;
  veces: number;
}

/** Una fila cruda de `eventos_uso`, como la devuelve la base. */
export interface EventoUso {
  tipo: 'vista' | 'busqueda' | 'clic_admision';
  carrera: string | null;
  institucion: string | null;
  region: string | null;
  termino: string | null;
  creado_en: string;
}

export interface ResumenUso {
  vistas: number;
  busquedas: number;
  clics_admision: number;
  personas: number;
  favoritos: number;
  mas_vistas: FilaUso[];
  mas_buscado: FilaUso[];
  mas_guardadas: FilaUso[];
  mas_admision: FilaUso[];
  mas_regiones: FilaUso[];
}

/**
 * Qué hace la gente dentro de la aplicación.
 *
 * Dos reglas gobiernan todo este archivo:
 *
 * 1. Registrar NUNCA puede romper nada. Si la base no responde, el
 *    alumno tiene que seguir navegando como si nada: por eso cada
 *    escritura va sin `await` y con el error tragado en consola. Una
 *    estadística no vale una pantalla en blanco.
 *
 * 2. No se guarda lo mismo dos veces seguidas. Abrir y cerrar la misma
 *    carrera tres veces es una visita, no tres, y el buscador dispara
 *    una consulta por cada letra que se escribe.
 */
@Injectable({ providedIn: 'root' })
export class UsoService {
  private supabase = inject(SupabaseClientService).cliente;

  /** Lo último registrado de cada tipo, para no repetirlo. */
  private ultimaVista = '';
  private ultimaBusqueda = '';

  /** El buscador escribe letra a letra: se espera a que la persona pare. */
  private reloj: ReturnType<typeof setTimeout> | null = null;
  private readonly ESPERA_BUSQUEDA = 1200;

  /** Más corto que esto no es una búsqueda, es tantear el teclado. */
  private readonly MINIMO_TERMINO = 3;

  /** Abrió el detalle de una carrera. */
  registrarVista(c: CarreraDoc): void {
    const clave = String(c?.id ?? c?.codigo_carrera ?? '');
    if (!clave || clave === this.ultimaVista) return;
    this.ultimaVista = clave;

    void this.guardar({
      tipo: 'vista',
      carrera_id: Number(c.id) || null,
      carrera: c.carrera ?? null,
      institucion: c.nombre_institucion ?? null,
      region: c.region_sede ?? null,
    });
  }

  /**
   * Tocó "Ir al sitio de admisión".
   *
   * Es el registro que más vale: mide intención de postular, no
   * curiosidad. Es lo que se le muestra a una institución cuando se le
   * ofrece el servicio —"te llegaron 40 visitas este mes"—, y por eso no
   * se descarta la repetición como en las vistas: dos clics en días
   * distintos son dos intenciones.
   */
  registrarClicAdmision(c: CarreraDoc): void {
    if (!c) return;

    void this.guardar({
      tipo: 'clic_admision',
      carrera_id: Number(c.id) || null,
      carrera: c.carrera ?? null,
      institucion: c.nombre_institucion ?? null,
      region: c.region_sede ?? null,
    });
  }

  /**
   * Escribió algo en el buscador del catálogo.
   *
   * Se espera a que deje de teclear y recién ahí se guarda: si no,
   * "enfermería" dejaría diez filas, una por letra, y el ranking diría
   * que lo más buscado es "e".
   */
  registrarBusqueda(texto: string): void {
    const termino = (texto || '').trim().toLowerCase();

    if (this.reloj) clearTimeout(this.reloj);
    if (termino.length < this.MINIMO_TERMINO) return;
    if (termino === this.ultimaBusqueda) return;

    this.reloj = setTimeout(() => {
      this.ultimaBusqueda = termino;
      void this.guardar({ tipo: 'busqueda', termino });
    }, this.ESPERA_BUSQUEDA);
  }

  /** Permite volver a contar la misma carrera en otra sesión de uso. */
  olvidarUltima(): void {
    this.ultimaVista = '';
  }

  private async guardar(fila: Record<string, unknown>): Promise<void> {
    try {
      const { data } = await this.supabase.auth.getUser();
      const usuario = data?.user?.id;

      // Sin sesión no se guarda: la política de la base exige que la
      // fila lleve el dueño, y tampoco interesa el tráfico anónimo.
      if (!usuario) return;

      const { error } = await this.supabase
        .from('eventos_uso')
        .insert({ ...fila, usuario_id: usuario });

      if (error) console.warn('No se pudo registrar el uso:', error.message);
    } catch (err) {
      console.warn('No se pudo registrar el uso:', err);
    }
  }

  /**
   * Los registros de un período, para el reporte en Excel.
   *
   * Solo el administrador puede leerlos: lo impone la política de la
   * tabla, no esta función. Se piden por tramos porque PostgREST corta
   * en mil filas y un mes movido las pasa.
   */
  async eventosEntre(desde: Date, hasta: Date): Promise<EventoUso[]> {
    const acumulado: EventoUso[] = [];
    const TRAMO = 1000;

    for (let inicio = 0; ; inicio += TRAMO) {
      const { data, error } = await this.supabase
        .from('eventos_uso')
        .select('tipo, carrera, institucion, region, termino, creado_en')
        .gte('creado_en', desde.toISOString())
        .lt('creado_en', hasta.toISOString())
        .order('creado_en', { ascending: true })
        .range(inicio, inicio + TRAMO - 1);

      if (error) throw error;

      const tramo = (data ?? []) as EventoUso[];
      acumulado.push(...tramo);
      if (tramo.length < TRAMO) break;
    }

    return acumulado;
  }

  /**
   * Los rankings de una lista ya traída, sin volver a consultar.
   *
   * El resumen de la pantalla lo calcula la base, pero el del reporte se
   * arma aquí: es de un día o un mes exactos, no de "los últimos N días".
   */
  resumenDe(eventos: EventoUso[]): ResumenUso {
    const de = (tipo: EventoUso['tipo']) => eventos.filter((e) => e.tipo === tipo);

    const contar = (
      filas: { nombre?: string | null; institucion?: string | null }[]
    ): FilaUso[] => {
      const mapa = new Map<string, FilaUso>();

      for (const f of filas) {
        const nombre = (f.nombre ?? '').trim();
        if (!nombre) continue;

        const institucion = (f.institucion ?? '').trim() || null;
        const clave = (nombre + '|' + (institucion ?? '')).toUpperCase();
        const actual = mapa.get(clave);

        if (actual) actual.veces++;
        else mapa.set(clave, { nombre, institucion, veces: 1 });
      }

      return [...mapa.values()].sort((a, b) => b.veces - a.veces);
    };

    const comoCarrera = (e: EventoUso) => ({ nombre: e.carrera, institucion: e.institucion });

    return {
      vistas: de('vista').length,
      busquedas: de('busqueda').length,
      clics_admision: de('clic_admision').length,
      personas: 0,
      favoritos: 0,
      mas_vistas: contar(de('vista').map(comoCarrera)).slice(0, 20),
      mas_buscado: contar(de('busqueda').map((e) => ({ nombre: e.termino }))).slice(0, 20),
      mas_guardadas: [],
      mas_admision: contar(de('clic_admision').map((e) => ({ nombre: e.institucion }))).slice(0, 20),
      mas_regiones: contar(eventos.map((e) => ({ nombre: e.region }))).slice(0, 20),
    };
  }

  /** El resumen que dibuja el panel. Lo calcula la base. */
  async resumen(dias: number): Promise<ResumenUso> {
    const { data, error } = await this.supabase.rpc('estadisticas_uso', {
      p_dias: dias,
    });

    if (error) throw error;

    const r = (data ?? {}) as Partial<ResumenUso>;

    return {
      vistas: r.vistas ?? 0,
      busquedas: r.busquedas ?? 0,
      clics_admision: r.clics_admision ?? 0,
      personas: r.personas ?? 0,
      favoritos: r.favoritos ?? 0,
      mas_vistas: r.mas_vistas ?? [],
      mas_buscado: r.mas_buscado ?? [],
      mas_guardadas: r.mas_guardadas ?? [],
      mas_admision: r.mas_admision ?? [],
      mas_regiones: r.mas_regiones ?? [],
    };
  }
}
