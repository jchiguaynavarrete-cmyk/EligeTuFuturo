/**
 * Convierte nombres que vienen en MAYÚSCULAS sin tildes ("ENFERMERIA",
 * "UNIVERSIDAD DE LAS AMERICAS") en texto legible: "Enfermería",
 * "Universidad de las Américas". Solo cambia lo que se muestra.
 *
 * Las tildes se ponen con reglas del castellano que no fallan en los
 * nombres de carreras (todas las palabras en -ción, -logía, -grafía,
 * y las esdrújulas en -ica/-ico como "química" o "técnico"), más una
 * lista corta de palabras sueltas. Si una palabra ya trae tilde, no se toca.
 */

const SIGLAS = new Set([
  'CFT', 'IP', 'UC', 'UCN', 'PUCV', 'DUOC', 'INACAP', 'AIEP', 'IACC', 'IPG', 'SEK',
  'UNIACC', 'ENAC', 'CEDUC', 'CENCO', 'EATRI', 'IPLACEX', 'TNS', 'TI', 'RRHH', 'II', 'III',
]);

const MINUSCULAS = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y', 'E', 'EN', 'EL', 'A', 'CON', 'PARA', 'O', 'U']);

/** Palabras que no siguen una regla general. */
const PALABRAS: Record<string, string> = {
  INGENIERIA: 'ingeniería', ENFERMERIA: 'enfermería', PELUQUERIA: 'peluquería',
  PASTELERIA: 'pastelería', PANADERIA: 'panadería', HOTELERIA: 'hotelería',
  MINERIA: 'minería', CARPINTERIA: 'carpintería', MATRONERIA: 'matronería',
  AUDITORIA: 'auditoría', CONSERJERIA: 'conserjería', ECONOMIA: 'economía',
  AGRONOMIA: 'agronomía', GASTRONOMIA: 'gastronomía', ASTRONOMIA: 'astronomía',
  FILOSOFIA: 'filosofía', PEDAGOGIA: 'pedagogía', PSICOPEDAGOGIA: 'psicopedagogía',
  QUIMICO: 'químico', INGLES: 'inglés', FRANCES: 'francés', ALEMAN: 'alemán',
  TECNOLOGO: 'tecnólogo', ODONTOLOGO: 'odontólogo', PSICOLOGO: 'psicólogo',
  MARITIMO: 'marítimo', MARITIMA: 'marítima', PRACTICO: 'práctico',
  VALPARAISO: 'valparaíso', AYSEN: 'aysén', BIOBIO: 'biobío', TARAPACA: 'tarapacá',
  CONCEPCION: 'concepción', MAGALLANES: 'magallanes', ANDRES: 'andrés',
  ATACAMA: 'atacama', AMERICAS: 'américas', AMERICA: 'américa', IBANEZ: 'ibáñez',
  TOMAS: 'tomás', SEBASTIAN: 'sebastián', HENRIQUEZ: 'henríquez', RAUL: 'raúl',
  MARIA: 'maría', TECNICA: 'técnica', PUBLICA: 'pública', NUNOA: 'ñuñoa',
  AGUSTIN: 'agustín', JOAQUIN: 'joaquín', MARTIN: 'martín', BELEN: 'belén',
  REGION: 'región', LIMITROFE: 'limítrofe',
  JOSE: 'josé', ANGEL: 'ángel', PEREZ: 'pérez', GOMEZ: 'gómez', RIOS: 'ríos',
  ARAUCANIA: 'araucanía', NUBLE: 'ñuble',
};

const ACENTO: Record<string, string> = { A: 'á', E: 'é', I: 'í', O: 'ó', U: 'ú' };
const FUERTES = 'AEO';

/** Pone tilde a una palabra en MAYÚSCULAS sin tildes y la devuelve en minúsculas. */
function conTilde(p: string): string {
  if (PALABRAS[p]) return PALABRAS[p];
  const min = p.toLowerCase();

  // Agudas que terminan en -ción / -sión (singular): siempre llevan tilde.
  if (/[CS]ION$/.test(p)) return min.slice(0, -3) + 'ión';

  // -logía, -grafía, -nomía, -metría, -iatría, -sofía
  const sufijos: [RegExp, string][] = [
    [/LOGIA(S?)$/, 'logía'], [/GRAFIA(S?)$/, 'grafía'], [/NOMIA(S?)$/, 'nomía'],
    [/METRIA(S?)$/, 'metría'], [/IATRIA(S?)$/, 'iatría'], [/SOFIA(S?)$/, 'sofía'],
  ];
  for (const [re, fin] of sufijos) {
    const m = p.match(re);
    if (m) return min.slice(0, p.length - m[0].length) + fin + (m[1] ? 's' : '');
  }

  // Esdrújulas en -ica/-ico (química, técnico, mecánica, pública...):
  // la tilde va en la última vocal antes de las consonantes que preceden a "ica".
  const m = p.match(/^(.*?)([AEIOU]+)([^AEIOU]+)IC([AO]S?)$/);
  if (m && m[1].length + m[2].length > 0) {
    const [, antes, vocales, consonantes, fin] = m;
    // En un diptongo la tilde va en la vocal fuerte: aeronáutica, farmacéutica.
    let i = vocales.length - 1;
    if (vocales.length > 1 && !FUERTES.includes(vocales[i]) && FUERTES.includes(vocales[i - 1])) i--;
    const v = vocales.slice(0, i) + ACENTO[vocales[i]] + vocales.slice(i + 1);
    return (antes + v + consonantes + 'IC' + fin).toLowerCase().replace(/[ÁÉÍÓÚ]/g, (c) => c.toLowerCase());
  }

  return min;
}

/** "ENFERMERIA" → "Enfermería"; "UNIVERSIDAD DE LAS AMERICAS" → "Universidad de las Américas". */
export function nombreBonito(texto: string): string {
  if (!texto) return '';

  return texto
    .trim()
    .split(/\s+/)
    .map((original, i) => {
      // Se separa la puntuación pegada a la palabra: "(SLEP)", "G.", "TI,".
      const partes = original.match(/^([^A-Za-zÀ-ÿ0-9]*)(.*?)([^A-Za-zÀ-ÿ0-9]*)$/);
      const [, pre, cuerpo, post] = partes ?? ['', '', original, ''];
      const P = cuerpo.toUpperCase();

      let salida: string;
      if (!P) salida = cuerpo;
      else if (SIGLAS.has(P)) salida = P;
      else if (i > 0 && MINUSCULAS.has(P)) salida = P.toLowerCase();
      else {
        // Solo se acentúa lo que viene TODO en mayúsculas y sin tildes, que
        // es lo que guarda el catálogo. Una palabra ya escrita como
        // corresponde —"Arica", "Biobío"— se respeta: si no, la regla de
        // las esdrújulas la convertía en "Árica".
        const esMayusculas = /^[A-ZÑÜ]+$/.test(cuerpo);
        const base = esMayusculas ? conTilde(P) : cuerpo.toLowerCase();
        salida = base.charAt(0).toUpperCase() + base.slice(1);
      }
      return pre + salida + post;
    })
    .join(' ')
    // O'Higgins / O´Higgins: mayúscula también después del apóstrofo.
    .replace(/(['´’])([a-zà-ÿ])/g, (_, a, l) => a + l.toUpperCase())
    // Y después del guion: "Lota-Arauco", no "Lota-arauco".
    .replace(/(-)([a-zà-ÿ])/g, (_, a, l) => a + l.toUpperCase());
}
