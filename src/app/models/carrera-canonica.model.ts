import { esEstatal } from './tipo-institucion.model';

/**
 * La misma carrera aparece en la base con varios nombres:
 *
 *   "TECNICO EN ENFERMERIA"                    48 sedes
 *   "TECNICO DE NIVEL SUPERIOR EN ENFERMERIA"  20 sedes
 *   "TECNICO EN ENFERMERIA DE NIVEL SUPERIOR"   3 sedes
 *
 * Todos los técnicos de CFT, IP y universidades son de nivel superior:
 * la frase no distingue nada. Contarlas por separado partía la carrera
 * en tres y escondía, por ejemplo, las universidades estatales que la
 * imparten.
 *
 * Reglas conservadoras: solo se quitan rellenos que no cambian la
 * carrera. Las menciones ("MENCION GERONTOLOGIA") y las especialidades
 * se mantienen separadas, porque sí son programas distintos.
 */
export function nombreCanonico(nombre: string | null | undefined): string {
  let s = String(nombre ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7E]/g, '') // "1° y 2°" llega a veces mal codificado
    .toUpperCase()
    .replace(/[,.;]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // "TECNICO DE NIVEL SUPERIOR EN X", "TECNICO NIVEL SUPERIOR X" → "TECNICO EN X"
  s = s.replace(/^TECNICO (DE )?NIVEL SUPERIOR (EN )?/, 'TECNICO EN ');
  s = s.replace(/^TECNICO SUPERIOR (EN )?/, 'TECNICO EN ');
  // "TECNICO EN X DE NIVEL SUPERIOR" → "TECNICO EN X"
  s = s.replace(/^(TECNICO EN .+?) DE NIVEL SUPERIOR$/, '$1');
  // "CON MENCION EN X" y "MENCION X" son lo mismo
  s = s.replace(/ CON MENCION (EN )?/, ' MENCION ');
  // "INGENIERIA DE EJECUCION MECANICA" = "INGENIERIA DE EJECUCION EN MECANICA"
  s = s.replace(/\bINGENIERIA (DE|EN) EJECUCION (EN )?/, 'INGENIERIA EN EJECUCION EN ');
  // Sinónimo exacto
  s = s.replace(/EDUCACION DE PARVULOS/g, 'EDUCACION PARVULARIA');

  return s.replace(/\s+/g, ' ').trim();
}

/** Qué clase de institución es, con su dependencia. */
export type ClaseInstitucion = 'u-estatal' | 'u-privada' | 'ip' | 'cft-estatal' | 'cft-privado';

export const NOMBRE_CLASE: Record<ClaseInstitucion, string> = {
  'u-estatal': 'U. estatales',
  'u-privada': 'U. privadas',
  ip: 'Institutos (IP)',
  'cft-estatal': 'CFT estatales',
  'cft-privado': 'CFT privados',
};

/** El orden en que se muestran: de lo público a lo privado, por tipo. */
export const ORDEN_CLASES: ClaseInstitucion[] = ['u-estatal', 'u-privada', 'ip', 'cft-estatal', 'cft-privado'];

/**
 * Universidad, IP o CFT, y si es del Estado.
 * Los IP son todos privados: no existen institutos profesionales estatales.
 */
export function claseInstitucion(nombre: string | null | undefined): ClaseInstitucion {
  const n = String(nombre ?? '').trim().toUpperCase();
  const estatal = esEstatal(n);
  if (n.startsWith('CFT ')) return estatal ? 'cft-estatal' : 'cft-privado';
  if (n.startsWith('IP ')) return 'ip';
  return estatal ? 'u-estatal' : 'u-privada';
}
