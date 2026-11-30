/**
 * Instituciones estatales (de propiedad del Estado de Chile).
 *
 * La tabla `carreras` no trae una columna con el tipo de institución,
 * así que la lista va aquí. Son las 18 universidades del Estado y los
 * 15 CFT estatales regionales. No existen institutos profesionales
 * estatales. Todo lo demás es privado, incluidas las universidades
 * privadas del CRUCH (PUC, U. de Concepción, etc.).
 *
 * Se escriben como patrones ILIKE: `%` reemplaza cualquier texto. Así
 * "O'Higgins" calza aunque el apóstrofo venga mal codificado en la base.
 * Si el Estado crea una institución nueva, basta con agregarla aquí.
 */
export const PATRONES_ESTATALES: string[] = [
  // Los 15 CFT estatales, uno por región: "CFT DE LA REGION DE ..."
  'CFT DE LA REGION%',

  // Las 18 universidades del Estado
  'UNIVERSIDAD DE CHILE',
  'UNIVERSIDAD DE SANTIAGO DE CHILE',
  'UNIVERSIDAD DE VALPARAISO',
  'UNIVERSIDAD DE PLAYA ANCHA DE CIENCIAS DE LA EDUCACION',
  'UNIVERSIDAD METROPOLITANA DE CIENCIAS DE LA EDUCACION',
  'UNIVERSIDAD TECNOLOGICA METROPOLITANA',
  'UNIVERSIDAD DE ANTOFAGASTA',
  'UNIVERSIDAD DE ATACAMA',
  'UNIVERSIDAD DE AYSEN',
  'UNIVERSIDAD DE LA FRONTERA',
  'UNIVERSIDAD DE LA SERENA',
  'UNIVERSIDAD DE LOS LAGOS',
  'UNIVERSIDAD DE MAGALLANES',
  'UNIVERSIDAD DE O%HIGGINS',
  'UNIVERSIDAD DE TALCA',
  'UNIVERSIDAD DE TARAPACA',
  'UNIVERSIDAD ARTURO PRAT',
  'UNIVERSIDAD DEL BIO-BIO',
];

export type TipoInstitucion = 'todas' | 'estatal' | 'privada';

/** Convierte los patrones ILIKE en expresiones para revisar un nombre en pantalla. */
const REGEX_ESTATALES = PATRONES_ESTATALES.map(
  (p) => new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&').replace(/%/g, '.*') + '$')
);

function normalizar(texto: string): string {
  return (texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

/** true si la institución es del Estado. Mismo criterio que el filtro de la consulta. */
export function esEstatal(nombreInstitucion: string): boolean {
  const n = normalizar(nombreInstitucion);
  return REGEX_ESTATALES.some((r) => r.test(n));
}
