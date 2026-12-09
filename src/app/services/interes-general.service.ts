import { Injectable, inject } from '@angular/core';

import { SupabaseClientService } from '../core/supabase.client';

/** Una línea de cualquiera de los rankings. */
export interface FilaInteres {
  nombre: string;
  institucion?: string | null;
  veces: number;
}

/** Un colegio con plan, con sus cifras de uso. */
export interface ColegioInteres {
  nombre: string;
  plan: string | null;
  estado: string;
  vence: string | null;
  estudiantes: number;
  activos: number;
  guardadas: number;
}

/** Un mes de la evolución. */
export interface MesInteres {
  mes: string;
  vistas: number;
  busquedas: number;
  clics: number;
  favoritos: number;
}

/**
 * El interés de todas las cuentas registradas, para la administración.
 *
 * Distinto del informe que baja un colegio: aquel habla solo de sus
 * alumnos, este de la plataforma entera, y además compara los colegios
 * entre sí y muestra la evolución mes a mes.
 *
 * Igual que aquel, son solo cifras: ningún nombre de estudiante.
 */
export interface InteresGeneral {
  desde: string | null;
  hasta: string;
  dias: number;

  estudiantes: number;
  estudiantes_vinculados: number;
  estudiantes_activos: number;
  colegios_con_plan: number;

  vistas: number;
  busquedas: number;
  clics_admision: number;
  favoritos: number;

  mas_guardadas: FilaInteres[];
  areas: FilaInteres[];
  mas_vistas: FilaInteres[];
  mas_buscado: FilaInteres[];
  instituciones: FilaInteres[];
  regiones: FilaInteres[];

  colegios: ColegioInteres[];
  por_mes: MesInteres[];
}

@Injectable({ providedIn: 'root' })
export class InteresGeneralService {
  private supabase = inject(SupabaseClientService).cliente;

  /**
   * Pide el informe a la base.
   *
   * `dias` en 0 significa todo el tiempo, que es lo normal aquí: la
   * pregunta de este informe es el acumulado, no una ventana.
   */
  async obtener(dias = 0): Promise<InteresGeneral> {
    const { data, error } = await this.supabase.rpc('interes_general', { p_dias: dias });
    if (error) throw error;
    return data as InteresGeneral;
  }
}
