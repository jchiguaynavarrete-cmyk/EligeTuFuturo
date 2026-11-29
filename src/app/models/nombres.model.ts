/**
 * Deja legible un nombre de carrera del catálogo.
 *
 * El origen los guarda en mayúsculas y sin tildes:
 * "TECNICO DE NIVEL SUPERIOR EN CONSTRUCCION".
 *
 * El pipe `titlecase` de Angular deja "Tecnico De Nivel Superior En
 * Construccion", con los conectores en mayúscula, que en español se ve
 * mal. Acá se bajan esos conectores y se reponen las tildes de un
 * listado acotado de palabras.
 *
 * IMPORTANTE: esto es solo presentación. No toca la base de datos, y
 * las búsquedas siguen trabajando con el texto original.
 */

/** Palabras que van en minúscula salvo al principio del nombre. */
const CONECTORES = new Set([
  'a', 'al', 'ante', 'con', 'de', 'del', 'e', 'el', 'en', 'la', 'las',
  'los', 'o', 'para', 'por', 'sin', 'sobre', 'u', 'un', 'una', 'y',
]);

/**
 * Tildes que el origen perdió.
 *
 * Solo palabras donde la forma correcta no admite discusión. Ante la
 * duda no se toca: inventar una tilde es peor que no ponerla.
 */
const CON_TILDE: Record<string, string> = {
  ejecucion: 'ejecución', autotronica: 'autotrónica',
  basico: 'básico', cosmetologia: 'cosmetología',
  robotica: 'robótica', instrumentacion: 'instrumentación',
  titulacion: 'titulación', publico: 'público',
  quirurgica: 'quirúrgica', innovacion: 'innovación',
  domotica: 'domótica', telematica: 'telemática',
  biotecnologia: 'biotecnología', metrologia: 'metrología',
  hidrologia: 'hidrología', oceanografia: 'oceanografía',
  cartografia: 'cartografía', museologia: 'museología',
  bibliotecologia: 'bibliotecología', arqueologia: 'arqueología',
  antropologia: 'antropología', fisioterapia: 'fisioterapia',
  logopedia: 'logopedia', ortodoncia: 'ortodoncia',
  cinematografica: 'cinematográfica', escenica: 'escénica',
  escenicas: 'escénicas', linguistica: 'lingüística',
  mencion: 'mención', gestion: 'gestión', ingles: 'inglés',
  frances: 'francés', aleman: 'alemán', television: 'televisión',
  actuacion: 'actuación', fotografia: 'fotografía',
  animacion: 'animación', programacion: 'programación',
  automatizacion: 'automatización', refrigeracion: 'refrigeración',
  climatizacion: 'climatización', instalacion: 'instalación',
  operacion: 'operación', paramedico: 'paramédico',
  radiologia: 'radiología', imagenologia: 'imagenología',
  dietetica: 'dietética', matroneria: 'matronería',
  tecnologo: 'tecnólogo', medico: 'médico', juridico: 'jurídico',
  basica: 'básica', pedagogico: 'pedagógico', turistico: 'turístico',
  bilingue: 'bilingüe', estetica: 'estética', acustica: 'acústica',
  mecatronica: 'mecatrónica', electromecanica: 'electromecánica',
  industrial: 'industrial', tecnicas: 'técnicas',
  tecnologias: 'tecnologías', quimico: 'químico',
  mecanico: 'mecánico', electrico: 'eléctrico',
  academico: 'académico', administracion: 'administración',
  aeronautica: 'aeronáutica', agronomia: 'agronomía',
  alimentacion: 'alimentación', analisis: 'análisis',
  audiovisual: 'audiovisual', auditoria: 'auditoría',
  biologia: 'biología', biomedica: 'biomédica',
  cirujano: 'cirujano', civil: 'civil',
  clinica: 'clínica', comunicacion: 'comunicación',
  computacion: 'computación', construccion: 'construcción',
  contabilidad: 'contabilidad', criminalistica: 'criminalística',
  deportiva: 'deportiva', diseno: 'diseño',
  economia: 'economía', educacion: 'educación',
  electrica: 'eléctrica', electricidad: 'electricidad',
  electronica: 'electrónica', energias: 'energías',
  enfermeria: 'enfermería', estadistica: 'estadística',
  farmacia: 'farmacia', filosofia: 'filosofía',
  fisica: 'física', fonoaudiologia: 'fonoaudiología',
  gastronomia: 'gastronomía', gastronomica: 'gastronómica',
  geografia: 'geografía', geologia: 'geología',
  grafico: 'gráfico', grafica: 'gráfica',
  hidraulica: 'hidráulica', historia: 'historia',
  hoteleria: 'hotelería', informatica: 'informática',
  ingenieria: 'ingeniería', kinesiologia: 'kinesiología',
  logistica: 'logística', mantencion: 'mantención',
  matematica: 'matemática', mecanica: 'mecánica',
  medica: 'médica', metalurgica: 'metalúrgica',
  mineria: 'minería', musica: 'música',
  musicales: 'musicales', nutricion: 'nutrición',
  odontologia: 'odontología', optica: 'óptica',
  parvulos: 'párvulos', parvularia: 'parvularia',
  pedagogia: 'pedagogía', podologia: 'podología',
  practico: 'práctico', prevencion: 'prevención',
  produccion: 'producción', psicologia: 'psicología',
  psicopedagogia: 'psicopedagogía', publica: 'pública',
  publicidad: 'publicidad', quimica: 'química',
  sanitaria: 'sanitaria', sicologia: 'sicología',
  sociologia: 'sociología', tecnica: 'técnica',
  tecnico: 'técnico', tecnologia: 'tecnología',
  telecomunicaciones: 'telecomunicaciones', teologia: 'teología',
  terapia: 'terapia', topografia: 'topografía',
  traduccion: 'traducción', veterinaria: 'veterinaria',
};

export function nombreLegible(texto: string | null | undefined): string {
  const limpio = String(texto ?? '').trim();
  if (!limpio) return '';

  const palabras = limpio.toLowerCase().split(/\s+/);

  return palabras
    .map((palabra, i) => {
      // Lo que está entre paréntesis o con guiones se trata entero.
      const nucleo = palabra.replace(/[^a-záéíóúñü]/gi, '');
      const conTilde = CON_TILDE[nucleo];
      const base = conTilde ? palabra.replace(nucleo, conTilde) : palabra;

      // Los conectores van en minúscula, salvo si abren el nombre.
      if (i > 0 && CONECTORES.has(nucleo)) return base;

      return base.charAt(0).toUpperCase() + base.slice(1);
    })
    .join(' ');
}
