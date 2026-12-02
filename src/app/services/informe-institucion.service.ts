import { Injectable, inject } from '@angular/core';

import { SupabaseClientService } from '../core/supabase.client';

/** Una fila de cualquiera de los rankings del informe. */
export interface FilaInforme {
  nombre: string;
  institucion?: string | null;
  veces: number;
}

export interface InformeInstitucion {
  institucion: string;
  estado_plan: string;
  vigente_hasta: string | null;
  desde: string;
  hasta: string;

  estudiantes: number;
  estudiantes_activos: number;

  vistas: number;
  busquedas: number;
  clics_admision: number;
  favoritos: number;

  mas_vistas: FilaInforme[];
  mas_buscado: FilaInforme[];
  mas_guardadas: FilaInforme[];
  areas: FilaInforme[];
  regiones: FilaInforme[];
  instituciones: FilaInforme[];
}

/**
 * El informe de orientación que ve una institución.
 *
 * Todo lo calcula la base, en una sola función: agrupar aquí obligaría
 * a traerse los registros de ochocientos estudiantes al navegador, y
 * además la base es la única que puede comprobar quién pregunta.
 *
 * Son cifras agregadas. No hay forma de pedir el detalle de un alumno,
 * ni desde aquí ni desde la base: esa función no existe a propósito.
 */
@Injectable({ providedIn: 'root' })
export class InformeInstitucionService {
  private supabase = inject(SupabaseClientService).cliente;

  /**
   * El informe de un período.
   *
   * Sin fechas, la base toma los últimos 30 días.
   */
  async informe(desde?: Date, hasta?: Date): Promise<InformeInstitucion> {
    const { data, error } = await this.supabase.rpc('informe_institucion', {
      p_desde: desde ? desde.toISOString() : null,
      p_hasta: hasta ? hasta.toISOString() : null,
    });

    if (error) throw error;

    const r = (data ?? {}) as Partial<InformeInstitucion>;

    return {
      institucion: r.institucion ?? '',
      estado_plan: r.estado_plan ?? '',
      vigente_hasta: r.vigente_hasta ?? null,
      desde: r.desde ?? '',
      hasta: r.hasta ?? '',

      estudiantes: r.estudiantes ?? 0,
      estudiantes_activos: r.estudiantes_activos ?? 0,

      vistas: r.vistas ?? 0,
      busquedas: r.busquedas ?? 0,
      clics_admision: r.clics_admision ?? 0,
      favoritos: r.favoritos ?? 0,

      mas_vistas: r.mas_vistas ?? [],
      mas_buscado: r.mas_buscado ?? [],
      mas_guardadas: r.mas_guardadas ?? [],
      areas: r.areas ?? [],
      regiones: r.regiones ?? [],
      instituciones: r.instituciones ?? [],
    };
  }
}
