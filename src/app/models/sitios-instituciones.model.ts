/**
 * Sitio web de cada institución, para el botón "Ir al sitio de admisión".
 *
 * La tabla `carreras` no trae la página de la institución, así que la
 * lista va aquí. Cada dominio se comprobó (responde y es de esa
 * institución). Las que no tienen un sitio confirmado no se inventan:
 * el botón abre una búsqueda "Admisión <institución>" en Google.
 *
 * La clave es el nombre tal como viene en la base, sin tildes ni
 * símbolos (ver `clave()`), para que "O´Higgins" o "IBAÑEZ" calcen igual.
 */
const SITIOS: Record<string, string> = {
  // Universidades del Estado
  'UNIVERSIDAD DE CHILE': 'www.uchile.cl',
  'UNIVERSIDAD DE SANTIAGO DE CHILE': 'www.usach.cl',
  'UNIVERSIDAD DE VALPARAISO': 'www.uv.cl',
  'UNIVERSIDAD DE PLAYA ANCHA DE CIENCIAS DE LA EDUCACION': 'www.upla.cl',
  'UNIVERSIDAD METROPOLITANA DE CIENCIAS DE LA EDUCACION': 'www.umce.cl',
  'UNIVERSIDAD TECNOLOGICA METROPOLITANA': 'www.utem.cl',
  'UNIVERSIDAD DE ANTOFAGASTA': 'www.uantof.cl',
  'UNIVERSIDAD DE ATACAMA': 'www.uda.cl',
  'UNIVERSIDAD DE AYSEN': 'uaysen.cl',
  'UNIVERSIDAD DE LA FRONTERA': 'www.ufro.cl',
  'UNIVERSIDAD DE LA SERENA': 'www.userena.cl',
  'UNIVERSIDAD DE LOS LAGOS': 'www.ulagos.cl',
  'UNIVERSIDAD DE MAGALLANES': 'umag.cl',
  'UNIVERSIDAD DE OHIGGINS': 'www.uoh.cl',
  'UNIVERSIDAD DE TALCA': 'www.utalca.cl',
  'UNIVERSIDAD DE TARAPACA': 'www.uta.cl',
  'UNIVERSIDAD ARTURO PRAT': 'www.unap.cl',
  'UNIVERSIDAD DEL BIOBIO': 'www.ubiobio.cl',

  // Universidades privadas tradicionales (CRUCH)
  'PONTIFICIA UNIVERSIDAD CATOLICA DE CHILE': 'www.uc.cl',
  'PONTIFICIA UNIVERSIDAD CATOLICA DE VALPARAISO': 'www.pucv.cl',
  'UNIVERSIDAD DE CONCEPCION': 'www.udec.cl',
  'UNIVERSIDAD AUSTRAL DE CHILE': 'www.uach.cl',
  'UNIVERSIDAD TECNICA FEDERICO SANTA MARIA': 'usm.cl',
  'UNIVERSIDAD CATOLICA DEL NORTE': 'www.ucn.cl',
  'UNIVERSIDAD CATOLICA DE LA SANTISIMA CONCEPCION': 'ucsc.cl',
  'UNIVERSIDAD CATOLICA DE TEMUCO': 'www.uct.cl',
  'UNIVERSIDAD CATOLICA DEL MAULE': 'www.ucm.cl',

  // Otras universidades privadas
  'UNIVERSIDAD CATOLICA CARDENAL RAUL SILVA HENRIQUEZ': 'www.ucsh.cl',
  'UNIVERSIDAD ALBERTO HURTADO': 'www.uahurtado.cl',
  'UNIVERSIDAD ACADEMIA DE HUMANISMO CRISTIANO': 'www.academia.cl',
  'UNIVERSIDAD ADOLFO IBANEZ': 'www.uai.cl',
  'UNIVERSIDAD ADVENTISTA DE CHILE': 'www.unach.cl',
  'UNIVERSIDAD ANDRES BELLO': 'www.unab.cl',
  'UNIVERSIDAD AUTONOMA DE CHILE': 'www.uautonoma.cl',
  'UNIVERSIDAD BERNARDO OHIGGINS': 'www.ubo.cl',
  'UNIVERSIDAD CENTRAL DE CHILE': 'www.ucentral.cl',
  'UNIVERSIDAD DE ACONCAGUA': 'uac.cl',
  'UNIVERSIDAD DE ARTES CIENCIAS Y COMUNICACION  UNIACC': 'www.uniacc.cl',
  'UNIVERSIDAD DE LAS AMERICAS': 'udla.cl',
  'UNIVERSIDAD DE LOS ANDES': 'www.uandes.cl',
  'UNIVERSIDAD DE VINA DEL MAR': 'www.uvm.cl',
  'UNIVERSIDAD DEL ALBA': 'udalba.cl',
  'UNIVERSIDAD DEL DESARROLLO': 'www.udd.cl',
  'UNIVERSIDAD DIEGO PORTALES': 'www.udp.cl',
  'UNIVERSIDAD FINIS TERRAE': 'finis.cl',
  'UNIVERSIDAD GABRIELA MISTRAL': 'www.ugm.cl',
  'UNIVERSIDAD MAYOR': 'www.umayor.cl',
  'UNIVERSIDAD MIGUEL DE CERVANTES': 'umcervantes.cl',
  'UNIVERSIDAD SAN SEBASTIAN': 'www.uss.cl',
  'UNIVERSIDAD SANTO TOMAS': 'www.santotomas.cl',
  'UNIVERSIDAD SEK': 'usek.cl',

  // Institutos profesionales
  'IP AIEP': 'www.aiep.cl',
  'IP DUOC UC': 'www.duoc.cl',
  'IP INACAP': 'www.inacap.cl',
  'IP SANTO TOMAS': 'www.santotomas.cl',
  'IP IACC': 'www.iacc.cl',
  'IP DR VIRGINIO GOMEZ G': 'www.virginiogomez.cl',
  'IP DE CHILE': 'www.ipchile.cl',
  'IP SAN SEBASTIAN': 'ipss.cl',
  'IP LATINOAMERICANO DE COMERCIO EXTERIOR  IPLACEX': 'www.iplacex.cl',
  'IP PROJAZZ': 'projazz.cl',

  // Centros de formación técnica
  'CFT INACAP': 'www.inacap.cl',
  'CFT SANTO TOMAS': 'www.santotomas.cl',
  'CFT CEDUC  UCN': 'www.ceduc.cl',
  'CFT DE ENAC': 'enac.cl',
  'CFT PUCV': 'cftpucv.cl',
  'CFT SAN AGUSTIN': 'www.cftsanagustin.cl',
  'CFT JUAN BOHON': 'juanbohon.cl',
};

/** Nombre sin tildes ni símbolos, en mayúsculas: la forma de las claves. */
function clave(nombre: string): string {
  return (nombre || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .trim();
}

export interface EnlaceAdmision {
  url: string;
  /** true si va al sitio de la institución; false si es una búsqueda en Google. */
  directo: boolean;
}

/**
 * Enlace para el botón de cada carrera. Lleva un código de origen (utm)
 * para que la institución vea en su Google Analytics cuántas visitas le
 * llegaron desde EligeTuFuturo: es la prueba que se le muestra al vender.
 */
export function enlaceAdmision(nombreInstitucion: string): EnlaceAdmision {
  const dominio = SITIOS[clave(nombreInstitucion)];

  if (dominio) {
    const origen = 'utm_source=eligetufuturo&utm_medium=app&utm_campaign=carreras';
    return { url: `https://${dominio}/?${origen}`, directo: true };
  }

  const busqueda = encodeURIComponent(`Admisión ${nombreInstitucion}`);
  return { url: `https://www.google.com/search?q=${busqueda}`, directo: false };
}
