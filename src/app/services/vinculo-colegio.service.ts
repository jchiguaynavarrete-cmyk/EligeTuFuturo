import { Injectable, inject } from '@angular/core';

import { SupabaseClientService } from '../core/supabase.client';

export interface CodigoColegio {
  codigo: string;
  institucion: string;
  estado_plan: string;
  vinculados: number;
}

export interface MiColegio {
  vinculado: boolean;
  institucion?: string;
  estado_plan?: string;
}

/**
 * El vínculo entre un estudiante y su colegio.
 *
 * El colegio ve un código corto en su panel y se lo dicta a sus
 * estudiantes; cada uno lo escribe una vez. Antes esto lo hacía el
 * administrador a mano, perfil por perfil, lo que con un colegio de
 * ochocientos alumnos no iba a ocurrir nunca.
 *
 * Todas las comprobaciones viven en la base, no aquí: que el plan esté
 * activo, que quien se vincula sea estudiante, que el código exista.
 * Un servicio del navegador no puede garantizar nada de eso.
 */
@Injectable({ providedIn: 'root' })
export class VinculoColegioService {
  private supabase = inject(SupabaseClientService).cliente;

  /** El código del colegio. Se crea solo la primera vez que se pide. */
  async miCodigo(): Promise<CodigoColegio> {
    const { data, error } = await this.supabase.rpc('mi_codigo_colegio');
    if (error) throw error;
    return data as CodigoColegio;
  }

  /** Genera uno nuevo. Los ya vinculados no se sueltan. */
  async renovarCodigo(): Promise<CodigoColegio> {
    const { data, error } = await this.supabase.rpc('renovar_codigo_colegio');
    if (error) throw error;
    return data as CodigoColegio;
  }

  /**
   * Vincula al estudiante con el colegio del código.
   *
   * Se manda tal como lo escribió: la base acepta minúsculas, con guion
   * o sin él. Corregirlo aquí además sería corregirlo en dos lugares.
   */
  async vincular(codigo: string): Promise<string> {
    const { data, error } = await this.supabase.rpc('vincular_colegio', {
      p_codigo: codigo,
    });

    if (error) throw error;
    return (data as { institucion: string })?.institucion ?? '';
  }

  async desvincular(): Promise<void> {
    const { error } = await this.supabase.rpc('desvincular_colegio');
    if (error) throw error;
  }

  /** A qué colegio está vinculado quien pregunta. */
  async miColegio(): Promise<MiColegio> {
    const { data, error } = await this.supabase.rpc('mi_colegio');
    if (error) throw error;
    return (data ?? { vinculado: false }) as MiColegio;
  }
}
