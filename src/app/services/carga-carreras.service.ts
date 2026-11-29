import { Injectable, inject } from '@angular/core';

import { SupabaseClientService } from '../core/supabase.client';

/**
 * Carga de carreras desde un archivo, para el panel de administración.
 *
 * El catálogo se cargó en su momento con un script y la clave de
 * servicio, desde el computador de quien lo tenía. Esto hace lo mismo
 * desde la aplicación, con la cuenta de administrador: la política
 * `carreras_crear` comprueba el rol en el servidor, así que no basta con
 * tocar el navegador.
 */

/** Las columnas que se aceptan del archivo. El resto se descarta. */
export const COLUMNAS_CARRERA = [
  'codigo_carrera', 'carrera', 'nombre_institucion', 'region_sede', 'sede',
  'area_cineunesco', 'horario', 'es_tecnico', 'duracion_formal',
  'vacantes_primer_semestre', 'valor_arancel',
  'notas_em', 'psu_lenguaje', 'psu_matematicas', 'psu_historia',
  'psu_ciencias', 'ranking',
  'costo_titulacion', 'total_femenino_matriculados', 'total_masculino_matriculados',
  'total_matriculados', 'matriculados_femeninos_primer_anyo',
  'matriculados_masculinos_primer_anyo', 'total_matriculados_primer_anyo',
  'municipal', 'particular_subvencionado', 'particular_pagado',
  'total_femenino', 'total_masculino', 'total_titulados', 'otros',
  'promedio_nem', 'promedio_psu_1er_anyo', 'cobertura_psu_1er_anyo', 'matematicas2',
] as const;

/**
 * Columnas que la base maneja sola.
 *
 * `id` la asigna ella; `arancel_num` y `duracion_num` son calculadas a
 * partir del texto. Si llegan en el archivo hay que quitarlas: la base
 * rechaza la carga entera si se intenta escribirlas.
 */
const CALCULADAS = ['id', 'arancel_num', 'duracion_num', 'creado_en'];

export interface FilaCarrera {
  [columna: string]: string | boolean | null;
}

/** Lo que trae el archivo, ya revisado y separado. */
export interface RevisionArchivo {
  /** Listas para subir. */
  nuevas: FilaCarrera[];
  /** Su código ya está en el catálogo. */
  repetidas: { codigo: string; carrera: string }[];
  /** Repetidas dentro del propio archivo. */
  duplicadasEnArchivo: { codigo: string; carrera: string }[];
  /** Sin código o sin nombre: no se pueden cargar. */
  invalidas: { fila: number; motivo: string }[];
  /** Columnas del archivo que la tabla no tiene. */
  columnasIgnoradas: string[];
  /** Total de registros leídos. */
  total: number;
}

export interface ResultadoCarga {
  subidas: number;
  fallidas: number;
  error: string;
}

/** Lo que se anota de cada carga, en este navegador. */
export interface CargaAnotada {
  archivo: string;
  fecha: string;
  codigos: string[];
}

export interface CarreraResumen {
  codigo_carrera: string;
  carrera: string;
  nombre_institucion: string;
  region_sede: string;
  activa: boolean;
}

/** Una carga con sus carreras ya leídas de la base. */
export interface CargaMostrable {
  archivo: string;
  fecha: string;
  items: CarreraResumen[];
  desaparecidas: number;
}

@Injectable({ providedIn: 'root' })
export class CargaCarrerasService {
  private supabase = inject(SupabaseClientService).cliente;

  /** De a cuántas se insertan. Un lote grande se corta por tiempo. */
  private readonly TAMANO_LOTE = 100;

  // ------------------------------------------------------------------
  // Leer el archivo
  // ------------------------------------------------------------------

  /** Reconoce JSON o CSV por el contenido, no por la extensión. */
  async leerArchivo(archivo: File): Promise<Record<string, unknown>[]> {
    const texto = (await archivo.text()).replace(/^﻿/, '').trim();

    if (!texto) throw new Error('El archivo está vacío.');

    if (texto.startsWith('[') || texto.startsWith('{')) {
      return this.leerJson(texto);
    }

    return this.leerCsv(texto);
  }

  private leerJson(texto: string): Record<string, unknown>[] {
    let datos: unknown;

    try {
      datos = JSON.parse(texto);
    } catch {
      throw new Error('El archivo parece JSON pero está mal escrito.');
    }

    if (Array.isArray(datos)) return datos as Record<string, unknown>[];

    // Un objeto con las fichas dentro, como el del scraping original.
    if (datos && typeof datos === 'object') {
      const valores = Object.values(datos as object);
      if (valores.every((v) => v && typeof v === 'object')) {
        return valores as Record<string, unknown>[];
      }
    }

    throw new Error('El JSON debe ser una lista de carreras.');
  }

  /**
   * Lee un CSV respetando las comillas.
   *
   * No sirve partir por comas: los nombres de sede traen comas dentro
   * ("CASA CENTRAL (SANTIAGO), SEDE 2"), y así una fila se desarmaba en
   * columnas de más sin que nada avisara.
   */
  private leerCsv(texto: string): Record<string, unknown>[] {
    const filas = this.partirCsv(texto);
    if (filas.length < 2) throw new Error('El CSV no tiene filas de datos.');

    const cabecera = filas[0].map((c) => c.trim());
    const registros: Record<string, unknown>[] = [];

    for (let i = 1; i < filas.length; i++) {
      const celdas = filas[i];
      // Una línea en blanco al final es normal, no un error.
      if (celdas.length === 1 && celdas[0].trim() === '') continue;

      const registro: Record<string, unknown> = {};
      cabecera.forEach((col, j) => (registro[col] = celdas[j] ?? ''));
      registros.push(registro);
    }

    return registros;
  }

  /** Divide el texto en filas y celdas, siguiendo las comillas dobles. */
  private partirCsv(texto: string): string[][] {
    const filas: string[][] = [];
    let fila: string[] = [];
    let celda = '';
    let entreComillas = false;

    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];

      if (entreComillas) {
        if (c === '"') {
          // Dos comillas seguidas son una comilla literal.
          if (texto[i + 1] === '"') {
            celda += '"';
            i++;
          } else {
            entreComillas = false;
          }
        } else {
          celda += c;
        }
        continue;
      }

      if (c === '"') {
        entreComillas = true;
      } else if (c === ',') {
        fila.push(celda);
        celda = '';
      } else if (c === '\n') {
        fila.push(celda);
        filas.push(fila);
        fila = [];
        celda = '';
      } else if (c !== '\r') {
        celda += c;
      }
    }

    if (celda !== '' || fila.length) {
      fila.push(celda);
      filas.push(fila);
    }

    return filas;
  }

  // ------------------------------------------------------------------
  // Revisar antes de subir
  // ------------------------------------------------------------------

  /** Todo se guarda como texto, igual que el catálogo actual. */
  private aTexto(v: unknown): string | null {
    if (v === null || v === undefined) return null;
    if (typeof v === 'object') return JSON.stringify(v);
    const s = String(v).trim();
    return s === '' ? null : s;
  }

  /**
   * Revisa el archivo contra el catálogo y separa lo que se puede subir.
   *
   * Se hace antes de escribir nada: subir la mitad y fallar en la otra
   * mitad deja el catálogo a medias y sin forma de saber dónde quedó.
   */
  async revisar(registros: Record<string, unknown>[]): Promise<RevisionArchivo> {
    const aceptadas = new Set<string>(COLUMNAS_CARRERA);

    const columnasIgnoradas = registros.length
      ? Object.keys(registros[0]).filter(
          (c) => !aceptadas.has(c) && !CALCULADAS.includes(c) && c !== 'activa'
        )
      : [];

    const enBase = await this.codigosEnBase();

    const nuevas: FilaCarrera[] = [];
    const repetidas: { codigo: string; carrera: string }[] = [];
    const duplicadasEnArchivo: { codigo: string; carrera: string }[] = [];
    const invalidas: { fila: number; motivo: string }[] = [];
    const vistosAqui = new Set<string>();

    registros.forEach((registro, i) => {
      const codigo = this.aTexto(registro['codigo_carrera']);
      const nombre = this.aTexto(registro['carrera']);

      if (!codigo) {
        invalidas.push({ fila: i + 1, motivo: 'sin código de carrera' });
        return;
      }
      if (!nombre) {
        invalidas.push({ fila: i + 1, motivo: 'sin nombre de carrera' });
        return;
      }

      if (enBase.has(codigo)) {
        repetidas.push({ codigo, carrera: nombre });
        return;
      }
      if (vistosAqui.has(codigo)) {
        duplicadasEnArchivo.push({ codigo, carrera: nombre });
        return;
      }
      vistosAqui.add(codigo);

      const fila: FilaCarrera = {};
      for (const col of COLUMNAS_CARRERA) fila[col] = this.aTexto(registro[col]);

      // Si el archivo trae `activa`, se respeta; si no, nace visible.
      const activa = registro['activa'];
      fila['activa'] =
        activa === undefined || activa === null || activa === ''
          ? true
          : !['false', '0', 'no'].includes(String(activa).trim().toLowerCase());

      nuevas.push(fila);
    });

    return {
      nuevas,
      repetidas,
      duplicadasEnArchivo,
      invalidas,
      columnasIgnoradas,
      total: registros.length,
    };
  }

  /**
   * Los códigos que ya están en el catálogo.
   *
   * Se piden por tramos: la base devuelve como mucho mil filas por
   * consulta, y pedirlas de una sola vez daba por libres a las que
   * quedaban fuera de ese tope.
   */
  private async codigosEnBase(): Promise<Set<string>> {
    const codigos = new Set<string>();

    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await this.supabase
        .from('carreras')
        .select('codigo_carrera')
        .range(desde, desde + 999);

      if (error) throw error;
      if (!data?.length) break;

      data.forEach((c: { codigo_carrera: string | null }) => {
        if (c.codigo_carrera) codigos.add(String(c.codigo_carrera));
      });

      if (data.length < 1000) break;
    }

    return codigos;
  }

  // ------------------------------------------------------------------
  // Subir
  // ------------------------------------------------------------------

  /**
   * Inserta las filas por lotes e informa del avance.
   *
   * Si un lote falla, se sigue con los demás y se cuenta: una carrera
   * con un dato raro no debería impedir que entren las otras 299.
   */
  async subir(
    filas: FilaCarrera[],
    alAvanzar?: (hechas: number, total: number) => void
  ): Promise<ResultadoCarga> {
    let subidas = 0;
    let fallidas = 0;
    let error = '';

    for (let i = 0; i < filas.length; i += this.TAMANO_LOTE) {
      const lote = filas.slice(i, i + this.TAMANO_LOTE);

      const { error: errorLote } = await this.supabase.from('carreras').insert(lote);

      if (errorLote) {
        fallidas += lote.length;
        if (!error) error = errorLote.message;
      } else {
        subidas += lote.length;
      }

      alAvanzar?.(Math.min(i + lote.length, filas.length), filas.length);
    }

    return { subidas, fallidas, error };
  }

  // ------------------------------------------------------------------
  // Lo que se ha subido desde aquí
  // ------------------------------------------------------------------

  /*
   * La tabla `carreras` no guarda cuándo se creó cada fila, así que no
   * hay forma de preguntarle "cuáles son las últimas". Se anotan aquí
   * los códigos de cada carga, en este navegador.
   *
   * Lo guardado son solo códigos: los datos se vuelven a leer de la base
   * al mostrarlos, para que lo que se vea sea lo que hay de verdad y no
   * una copia que puede haber quedado vieja.
   */
  private readonly CLAVE_HISTORIAL = 'etf-carreras-subidas';

  private leerHistorial(): CargaAnotada[] {
    try {
      const bruto = localStorage.getItem(this.CLAVE_HISTORIAL);
      const datos = bruto ? JSON.parse(bruto) : [];
      if (!Array.isArray(datos)) return [];

      /*
       * La primera versión guardaba una lista plana de códigos, sin
       * separar una carga de otra. Si queda algo de eso, se recoge como
       * una sola carga sin nombre en vez de descartarlo.
       */
      if (datos.length && typeof datos[0] === 'string') {
        return [{ archivo: '', fecha: '', codigos: datos.filter((c) => typeof c === 'string') }];
      }

      return datos.filter((c) => c && Array.isArray(c.codigos));
    } catch {
      return [];
    }
  }

  /** Anota una carga entera, con el archivo del que vino. */
  anotarSubidas(codigos: string[], archivo = ''): void {
    try {
      const previas = this.leerHistorial();
      const nueva: CargaAnotada = {
        archivo,
        fecha: new Date().toISOString(),
        codigos,
      };

      // La más nueva primero, y un tope por si se carga muchas veces.
      localStorage.setItem(
        this.CLAVE_HISTORIAL,
        JSON.stringify([nueva, ...previas].slice(0, 60))
      );
    } catch {
      // Sin almacenamiento no se pierde nada importante: solo el listado.
    }
  }

  olvidarSubidas(): void {
    try {
      localStorage.removeItem(this.CLAVE_HISTORIAL);
    } catch {
      /* nada que hacer */
    }
  }

  /**
   * Las carreras subidas desde aquí, leídas de la base.
   *
   * Si alguna ya no está —porque se borró por fuera— simplemente no
   * aparece: se muestra lo que hay, no lo que se anotó.
   */
  async subidasDesdeAqui(): Promise<CargaMostrable[]> {
    const cargas = this.leerHistorial();
    if (!cargas.length) return [];

    // Todos los códigos de una vez: una consulta por carga sería lenta.
    // Sin `flatMap`, que el objetivo de compilación del proyecto no trae.
    const juntos: string[] = [];
    cargas.forEach((c) => juntos.push(...c.codigos));
    const todos = [...new Set(juntos)];
    const porCodigo = new Map<string, CarreraResumen>();

    // En tandas: una lista muy larga no cabe en la dirección de la consulta.
    for (let i = 0; i < todos.length; i += 200) {
      const { data, error } = await this.supabase
        .from('carreras')
        .select('codigo_carrera, carrera, nombre_institucion, region_sede, activa')
        .in('codigo_carrera', todos.slice(i, i + 200));

      if (error) throw error;
      (data ?? []).forEach((c: CarreraResumen) => porCodigo.set(c.codigo_carrera, c));
    }

    return cargas.map((carga) => {
      const items = carga.codigos
        .map((c) => porCodigo.get(c))
        .filter((c): c is CarreraResumen => !!c);

      return {
        archivo: carga.archivo,
        fecha: carga.fecha,
        items,
        // Las que se anotaron pero ya no están en el catálogo.
        desaparecidas: carga.codigos.length - items.length,
      };
    });
  }

  /** Cuántas carreras hay ahora en el catálogo. */
  async totalEnCatalogo(): Promise<number> {
    const { count, error } = await this.supabase
      .from('carreras')
      .select('*', { count: 'exact', head: true });

    if (error) throw error;
    return count ?? 0;
  }
}
