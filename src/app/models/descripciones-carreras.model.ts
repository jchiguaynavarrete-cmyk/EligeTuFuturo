/**
 * En qué consiste cada carrera.
 *
 * El catálogo trae nombre, arancel y ponderaciones, pero nada que
 * responda la pregunta que de verdad tiene un postulante de cuarto
 * medio: "¿y qué hace esta persona todo el día?". Eso es lo que falta
 * para elegir, y no viene en ninguna base pública.
 *
 * CÓMO FUNCIONA
 *
 * Son 878 nombres distintos en el catálogo: escribir uno por uno es
 * inviable y envejecería mal. En vez de eso hay familias, cada una con
 * un patrón que reconoce las variantes de un mismo oficio —"Ingeniería
 * en Informática", "Analista Programador" y "Técnico en Computación"
 * son el mismo mundo—, y gana LA PRIMERA que calza.
 *
 * Por eso el orden no es decorativo: "Medicina Veterinaria" tiene que
 * ir antes que "Medicina", y "Técnico en Enfermería" antes que
 * "Enfermería". Si mueves una familia hacia arriba, puede empezar a
 * tragarse carreras que no le tocan.
 *
 * Lo que no calza con ninguna familia cae en la descripción de su área,
 * marcada con `general: true` para que la pantalla lo diga en vez de
 * aparentar una precisión que no tiene.
 *
 * Los textos son orientativos y están escritos para que los entienda
 * alguien de 17 años. El plan de estudios de cada institución manda.
 */

export interface DescripcionCarrera {
  /** Dos o tres líneas: de qué se trata. */
  resumen: string;
  /** Lo que se hace en el trabajo, en concreto. */
  tareas: string[];
  /** Dónde se ejerce. */
  lugares: string[];
  /** true cuando el texto describe el área y no la carrera puntual. */
  general?: boolean;
}

interface Familia {
  patron: RegExp;
  info: DescripcionCarrera;
}

/** Mayúsculas y sin tildes: el catálogo las guarda así, el usuario no. */
function normalizar(texto: string): string {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .trim();
}

/** Gana la primera que calza. Ver la nota sobre el orden más arriba. */
const FAMILIAS: Familia[] = [
  // ----------------------------- Salud -----------------------------
  {
    patron: /TECNIC\w*.*ENFERMERIA|ENFERMERIA.*INSTRUMENTACION/,
    info: {
      resumen:
        'Acompaña al equipo médico en el cuidado directo del paciente. Es quien más tiempo pasa junto a la cama y suele ser el primero en notar que algo cambió.',
      tareas: [
        'Tomar signos vitales y registrar cómo evoluciona cada paciente',
        'Administrar medicamentos y preparar material estéril',
        'Asistir en curaciones, exámenes y procedimientos',
        'Avisar al equipo clínico cuando algo se sale de lo esperado',
      ],
      lugares: [
        'Hospitales y clínicas, en turnos',
        'Consultorios y CESFAM',
        'Centros de diálisis y atención domiciliaria',
        'Pabellones y servicios de urgencia',
      ],
    },
  },
  {
    patron: /\bENFERMERIA\b/,
    info: {
      resumen:
        'Se hace cargo del cuidado del paciente y del equipo que lo atiende: planifica, decide y responde. No es ayudar al médico, es una profesión con criterio propio.',
      tareas: [
        'Evaluar al paciente y decidir el plan de cuidados',
        'Administrar tratamientos y controlar su efecto',
        'Coordinar al equipo técnico del servicio',
        'Educar al paciente y su familia para el alta',
      ],
      lugares: [
        'Hospitales y clínicas',
        'Atención primaria y programas de salud pública',
        'Empresas, colegios y mutuales',
        'Investigación y docencia',
      ],
    },
  },
  {
    patron: /MEDICINA VETERINARIA|VETERINARI/,
    info: {
      resumen:
        'Atiende la salud de los animales, desde una mascota hasta un plantel completo. También cuida que lo que llega a la mesa sea seguro.',
      tareas: [
        'Diagnosticar y tratar animales enfermos',
        'Operar y hacer controles preventivos',
        'Supervisar sanidad en planteles y lecherías',
        'Controlar la inocuidad de alimentos de origen animal',
      ],
      lugares: [
        'Clínicas veterinarias',
        'Planteles ganaderos, avícolas y salmoneras',
        'Servicio Agrícola y Ganadero y organismos públicos',
        'Zoológicos y centros de rescate',
      ],
    },
  },
  {
    patron: /\bMEDICINA\b|\bCIRUJANO\b/,
    info: {
      resumen:
        'Diagnostica y trata enfermedades. Es la carrera más larga del sistema: siete años, más la especialidad, que son tres o cuatro más.',
      tareas: [
        'Examinar pacientes y llegar a un diagnóstico',
        'Indicar tratamientos y hacer seguimiento',
        'Realizar procedimientos y, según la especialidad, operar',
        'Trabajar turnos de urgencia durante buena parte de la carrera',
      ],
      lugares: [
        'Hospitales públicos y clínicas',
        'Consultorios y CESFAM',
        'Consulta privada',
        'Universidades e investigación',
      ],
    },
  },
  {
    patron: /KINESIOLOG/,
    info: {
      resumen:
        'Recupera el movimiento después de una lesión, una operación o una enfermedad. Se trabaja con las manos y con ejercicio, sesión a sesión.',
      tareas: [
        'Evaluar fuerza, postura y rango de movimiento',
        'Diseñar y guiar planes de rehabilitación',
        'Aplicar terapia manual y ejercicio terapéutico',
        'Atender pacientes respiratorios en hospital',
      ],
      lugares: [
        'Centros de rehabilitación y clínicas',
        'Hospitales, incluida la UCI',
        'Clubes deportivos',
        'Consulta propia y atención a domicilio',
      ],
    },
  },
  {
    patron: /NUTRICION|DIETETICA/,
    info: {
      resumen:
        'Usa la alimentación como tratamiento. Menos dietas de revista y más ajustar lo que come alguien con diabetes, un deportista o un hospital entero.',
      tareas: [
        'Evaluar el estado nutricional de una persona',
        'Armar planes de alimentación según la enfermedad',
        'Planificar minutas para casinos y hospitales',
        'Educar sobre alimentación en colegios y empresas',
      ],
      lugares: [
        'Hospitales y clínicas',
        'Consultorios y programas públicos',
        'Empresas de alimentación colectiva',
        'Consulta particular y deporte',
      ],
    },
  },
  {
    patron: /FONOAUDIOLOG/,
    info: {
      resumen:
        'Trabaja la comunicación: hablar, oír, tragar. Desde un niño que no pronuncia hasta un adulto que perdió el habla tras un accidente vascular.',
      tareas: [
        'Evaluar lenguaje, voz, audición y deglución',
        'Hacer terapia de lenguaje con niños y adultos',
        'Adaptar audífonos y evaluar pérdidas auditivas',
        'Apoyar la rehabilitación tras un daño neurológico',
      ],
      lugares: [
        'Colegios y escuelas especiales',
        'Hospitales y centros de rehabilitación',
        'Consulta particular',
        'Empresas, en programas de cuidado de la voz',
      ],
    },
  },
  {
    patron: /PODOLOG/,
    info: {
      resumen:
        'Cuida los pies, y en Chile sobre todo los del paciente diabético, donde una herida mal tratada puede terminar en amputación.',
      tareas: [
        'Tratar uñas encarnadas, callos y hongos',
        'Atender el pie diabético y derivar a tiempo',
        'Confeccionar plantillas y órtesis',
        'Enseñar cuidado preventivo del pie',
      ],
      lugares: [
        'Consulta propia',
        'Centros de salud y clínicas',
        'Casas de reposo',
        'Atención a domicilio',
      ],
    },
  },
  {
    patron: /MASOTERAPIA|MASAJE/,
    info: {
      resumen:
        'Alivia dolor y tensión muscular con las manos. Se ejerce mucho por cuenta propia, lo que da libertad de horario y también incertidumbre de ingreso.',
      tareas: [
        'Evaluar zonas de dolor y tensión',
        'Aplicar masaje descontracturante y deportivo',
        'Trabajar con deportistas antes y después de competir',
        'Orientar sobre postura y descanso',
      ],
      lugares: [
        'Centros de masoterapia y spa',
        'Clubes deportivos y gimnasios',
        'Consulta propia',
        'Empresas, en programas de pausa activa',
      ],
    },
  },
  {
    patron: /COSMETOLOG|ESTETICA|COSMIATR/,
    info: {
      resumen:
        'Trata la piel y la apariencia con técnicas y aparatos. Mucho emprendimiento: buena parte termina con cabina propia.',
      tareas: [
        'Evaluar el tipo de piel y proponer tratamiento',
        'Hacer limpiezas faciales y tratamientos corporales',
        'Operar equipos de radiofrecuencia y depilación',
        'Asesorar sobre cuidado diario de la piel',
      ],
      lugares: [
        'Centros de estética y spa',
        'Clínicas de medicina estética',
        'Cabina propia',
        'Marcas de cosmética, como asesor',
      ],
    },
  },
  {
    patron: /FARMACIA|FARMACEUTIC/,
    info: {
      resumen:
        'Prepara y entrega medicamentos, y controla que lo que se despacha sea lo correcto. Un error aquí no se nota hasta que ya ocurrió.',
      tareas: [
        'Despachar recetas y revisar interacciones',
        'Preparar fórmulas magistrales',
        'Controlar stock, vencimientos y cadena de frío',
        'Orientar sobre el uso correcto de un remedio',
      ],
      lugares: [
        'Farmacias de cadena y de barrio',
        'Farmacia de hospital y clínica',
        'Laboratorios y droguerías',
        'Farmacias populares municipales',
      ],
    },
  },
  {
    patron: /ODONTOLOG|DENTAL|DENTIST/,
    info: {
      resumen:
        'Cuida la salud de la boca: prevenir, reparar y reemplazar piezas dentales. Trabajo fino, de precisión milimétrica.',
      tareas: [
        'Examinar y diagnosticar problemas bucales',
        'Hacer tapaduras, endodoncias y extracciones',
        'Confeccionar o instalar prótesis',
        'Enseñar higiene bucal al paciente',
      ],
      lugares: [
        'Consulta particular',
        'Clínicas dentales',
        'Consultorios y programas escolares',
        'Hospitales',
      ],
    },
  },
  {
    patron: /OBSTETRICIA|MATRON/,
    info: {
      resumen:
        'Acompaña el embarazo, el parto y la salud sexual y reproductiva. En Chile atiende partos con autonomía, no solo asiste.',
      tareas: [
        'Controlar embarazos y detectar riesgo',
        'Atender partos de evolución normal',
        'Cuidar al recién nacido en sus primeras horas',
        'Atender control de fertilidad y salud ginecológica',
      ],
      lugares: [
        'Maternidades de hospitales y clínicas',
        'Consultorios y CESFAM',
        'Neonatología',
        'Consulta particular',
      ],
    },
  },
  {
    patron: /TERAPIA OCUPACIONAL/,
    info: {
      resumen:
        'Ayuda a volver a hacer lo cotidiano: vestirse, cocinar, trabajar. Donde kinesiología recupera el movimiento, esto recupera la vida alrededor.',
      tareas: [
        'Evaluar qué actividades la persona ya no logra hacer',
        'Entrenar de nuevo esas actividades, paso a paso',
        'Adaptar la casa o el puesto de trabajo',
        'Trabajar en salud mental y reinserción',
      ],
      lugares: [
        'Centros de rehabilitación',
        'Hospitales y unidades de psiquiatría',
        'Colegios con integración',
        'Empresas, en reinserción laboral',
      ],
    },
  },
  {
    patron: /TECNOLOG\w*\s+MEDIC|IMAGENOLOG|RADIOLOG/,
    info: {
      resumen:
        'Está detrás de los exámenes: la radiografía, el examen de sangre, la resonancia. Sin ese resultado el médico no tiene de dónde partir.',
      tareas: [
        'Operar equipos de rayos, scanner y resonancia',
        'Procesar muestras de laboratorio',
        'Controlar la calidad del resultado',
        'Cuidar la protección radiológica del paciente',
      ],
      lugares: [
        'Servicios de imagenología',
        'Laboratorios clínicos',
        'Hospitales y clínicas',
        'Bancos de sangre',
      ],
    },
  },

  // ------------------ Educación y ciencias sociales ------------------
  {
    patron: /PSICOPEDAGOG/,
    info: {
      resumen:
        'Trabaja con el niño al que le cuesta aprender: encuentra dónde se traba y arma la estrategia para destrabarlo. No es hacer la tarea con él.',
      tareas: [
        'Evaluar dificultades de lectura, escritura y cálculo',
        'Diseñar apoyos para el aula',
        'Trabajar uno a uno o en grupos chicos',
        'Orientar a profesores y apoderados',
      ],
      lugares: [
        'Colegios, en los programas de integración',
        'Centros de apoyo al aprendizaje',
        'Consulta propia',
        'Fundaciones educativas',
      ],
    },
  },
  {
    patron: /PSICOLOG/,
    info: {
      resumen:
        'Estudia cómo piensan, sienten y actúan las personas. No todo es terapia: hay psicología de empresa, educacional y jurídica, y son mundos distintos.',
      tareas: [
        'Evaluar y atender en terapia individual o grupal',
        'Aplicar y analizar pruebas psicológicas',
        'Seleccionar y acompañar personas en empresas',
        'Diseñar programas de convivencia y prevención',
      ],
      lugares: [
        'Consulta clínica propia o en centros',
        'Colegios',
        'Empresas, en recursos humanos',
        'Tribunales, cárceles y programas sociales',
      ],
    },
  },
  {
    patron: /TRABAJO SOCIAL|SERVICIO SOCIAL|ASISTENTE SOCIAL/,
    info: {
      resumen:
        'Acompaña a personas y familias en problemas concretos: vivienda, violencia, cesantía, salud. Mucho terreno y mucha gestión con el Estado.',
      tareas: [
        'Hacer visitas y evaluar la situación de una familia',
        'Conectar a las personas con beneficios y redes',
        'Intervenir en casos de violencia o vulneración',
        'Elaborar informes sociales para tribunales u organismos',
      ],
      lugares: [
        'Municipalidades y programas públicos',
        'Hospitales y consultorios',
        'Fundaciones y ONG',
        'Empresas, en bienestar del personal',
      ],
    },
  },
  {
    patron: /PARVUL|EDUCACION INICIAL/,
    info: {
      resumen:
        'Acompaña a niños de cero a seis años, la etapa donde más se construye. Jugar es el método, no el recreo.',
      tareas: [
        'Planificar actividades de juego y aprendizaje',
        'Acompañar el desarrollo del lenguaje y la motricidad',
        'Cuidar alimentación, higiene y descanso',
        'Trabajar con las familias',
      ],
      lugares: [
        'Jardines infantiles y salas cuna',
        'JUNJI e Integra',
        'Primer ciclo de colegios',
        'Jardines particulares',
      ],
    },
  },
  {
    patron: /EDUCACION DIFERENCIAL|EDUCACION ESPECIAL|INCLUSION/,
    info: {
      resumen:
        'Enseña a estudiantes con discapacidad o necesidades educativas especiales. El objetivo no es separarlos, es que puedan estar en la sala con el resto.',
      tareas: [
        'Evaluar necesidades educativas de cada estudiante',
        'Adaptar materias y materiales',
        'Hacer clases de apoyo dentro y fuera del aula',
        'Coordinarse con profesores, familia y especialistas',
      ],
      lugares: [
        'Programas de integración escolar',
        'Escuelas especiales',
        'Centros de rehabilitación infantil',
        'Apoyo particular',
      ],
    },
  },
  {
    patron: /PEDAGOG|PROFESOR/,
    info: {
      resumen:
        'Hace clases. Detrás de cada hora frente al curso hay otra de preparación, corrección y reuniones que nadie ve.',
      tareas: [
        'Preparar y hacer clases',
        'Evaluar y retroalimentar a cada estudiante',
        'Atender apoderados',
        'Participar en consejos y proyectos del colegio',
      ],
      lugares: [
        'Colegios municipales, subvencionados y particulares',
        'Preuniversitarios y academias',
        'Educación de adultos',
        'Clases particulares',
      ],
    },
  },

  // ------------------- Derecho y administración -------------------
  {
    patron: /\bDERECHO\b|ABOGAC|CIENCIAS JURIDIC/,
    info: {
      resumen:
        'Representa y asesora frente a la ley. Son cinco años más dos semestres de práctica gratuita en la Corporación de Asistencia Judicial antes del título.',
      tareas: [
        'Estudiar casos y preparar escritos',
        'Representar clientes en tribunales',
        'Redactar contratos y asesorar empresas',
        'Negociar acuerdos para evitar el juicio',
      ],
      lugares: [
        'Estudios jurídicos',
        'Empresas, en fiscalía interna',
        'Poder Judicial, Fiscalía y Defensoría',
        'Ejercicio libre',
      ],
    },
  },
  {
    patron: /ADMINISTRACION PUBLICA|GOBIERNO|POLITICAS PUBLICAS/,
    info: {
      resumen:
        'Gestiona lo que es de todos: presupuestos, licitaciones, programas del Estado. Menos política de discurso y más que el dinero público llegue donde debe.',
      tareas: [
        'Preparar y controlar presupuestos públicos',
        'Llevar licitaciones y compras del Estado',
        'Coordinar programas sociales en terreno',
        'Elaborar informes de gestión y rendiciones',
      ],
      lugares: [
        'Municipalidades',
        'Ministerios y servicios públicos',
        'Gobiernos regionales',
        'Fundaciones y consultoras',
      ],
    },
  },
  {
    patron: /CONTABILIDAD|CONTADOR|AUDITORIA|AUDITOR/,
    info: {
      resumen:
        'Lleva las cuentas y revisa que cuadren. Es de las pocas carreras donde el trabajo independiente aparece temprano: varias empresas chicas por cuenta propia.',
      tareas: [
        'Registrar operaciones y cerrar balances',
        'Preparar declaraciones de impuestos',
        'Revisar que los estados financieros reflejen la realidad',
        'Detectar errores y posibles fraudes',
      ],
      lugares: [
        'Empresas de todo tamaño',
        'Estudios contables y auditoras',
        'Servicio de Impuestos Internos y sector público',
        'Ejercicio independiente',
      ],
    },
  },
  {
    patron: /INGENIERIA COMERCIAL|ECONOMIA|NEGOCIOS INTERNACIONALES/,
    info: {
      resumen:
        'Mira el negocio completo: qué conviene vender, a qué precio y si el número cierra. Más análisis y decisión que operación del día a día.',
      tareas: [
        'Analizar mercados y resultados',
        'Evaluar si un proyecto conviene o no',
        'Armar presupuestos y proyecciones',
        'Dirigir áreas comerciales o financieras',
      ],
      lugares: [
        'Empresas, en finanzas, comercial o estrategia',
        'Bancos y administradoras de fondos',
        'Consultoras',
        'Emprendimiento propio',
      ],
    },
  },
  {
    patron: /RECURSOS HUMANOS|GESTION DE PERSONAS|TALENTO/,
    info: {
      resumen:
        'Se ocupa de las personas que trabajan en una empresa: contratarlas, pagarles bien y a tiempo, capacitarlas y resolver conflictos.',
      tareas: [
        'Reclutar y seleccionar personal',
        'Calcular remuneraciones y llevar contratos',
        'Organizar capacitaciones',
        'Mediar en conflictos y aplicar el reglamento interno',
      ],
      lugares: [
        'Área de personas de cualquier empresa',
        'Consultoras de selección',
        'Empresas de servicios transitorios',
        'Sector público',
      ],
    },
  },
  {
    patron: /MARKETING|PUBLICIDAD/,
    info: {
      resumen:
        'Busca que la gente conozca un producto y lo prefiera. Hoy la mitad del trabajo es digital, y se mide: cada peso gastado debe mostrar resultado.',
      tareas: [
        'Estudiar qué quiere el cliente',
        'Planificar campañas y manejar redes',
        'Gestionar pauta digital y medir su rendimiento',
        'Crear contenido y material de marca',
      ],
      lugares: [
        'Agencias de publicidad y marketing digital',
        'Área comercial de empresas',
        'Medios de comunicación',
        'Trabajo independiente',
      ],
    },
  },
  {
    patron: /LOGISTIC|ABASTECIMIENTO|COMERCIO EXTERIOR|CADENA DE SUMINISTRO/,
    info: {
      resumen:
        'Mueve las cosas de donde se producen a donde se venden, a tiempo y sin que sobre ni falte. En un país de 4.300 kilómetros, eso pesa.',
      tareas: [
        'Planificar rutas y despachos',
        'Controlar inventario y bodega',
        'Gestionar importaciones y aduanas',
        'Negociar con proveedores y transportistas',
      ],
      lugares: [
        'Centros de distribución y bodegas',
        'Puertos y agencias de aduana',
        'Empresas de transporte',
        'Retail e industria',
      ],
    },
  },
  {
    patron: /PREVENCION DE RIESGOS|SEGURIDAD LABORAL|HIGIENE INDUSTRIAL/,
    info: {
      resumen:
        'Evita que la gente se accidente en el trabajo. Es una profesión incómoda por definición: a veces hay que parar una faena que va atrasada.',
      tareas: [
        'Inspeccionar faenas y detectar riesgos',
        'Investigar accidentes y proponer medidas',
        'Capacitar en uso de equipos de protección',
        'Llevar la documentación que exige la ley',
      ],
      lugares: [
        'Construcción y minería',
        'Industria y plantas productivas',
        'Mutuales de seguridad',
        'Consultoría independiente',
      ],
    },
  },

  // ---------------------------- Tecnología ----------------------------
  {
    patron: /CIBERSEGURIDAD|SEGURIDAD INFORMATICA/,
    info: {
      resumen:
        'Protege los sistemas de quien quiere entrar sin permiso. Un área joven y con poca gente formada, así que el trabajo sobra.',
      tareas: [
        'Monitorear y detectar intentos de ataque',
        'Buscar vulnerabilidades antes que otros',
        'Responder incidentes y recuperar sistemas',
        'Definir políticas de acceso y respaldo',
      ],
      lugares: [
        'Bancos y retail',
        'Empresas de tecnología',
        'Sector público y defensa',
        'Consultoría especializada',
      ],
    },
  },
  {
    patron: /ANALISIS DE DATOS|CIENCIA DE DATOS|BIG DATA|INTELIGENCIA DE NEGOCIOS/,
    info: {
      resumen:
        'Convierte montones de datos sueltos en algo que sirva para decidir. Mucho de ordenar y limpiar antes de poder concluir nada.',
      tareas: [
        'Extraer y limpiar datos de distintas fuentes',
        'Construir informes y tableros',
        'Buscar patrones y explicarlos',
        'Apoyar decisiones con evidencia, no con intuición',
      ],
      lugares: [
        'Retail, banca y telecomunicaciones',
        'Empresas de tecnología',
        'Consultoras',
        'Sector público',
      ],
    },
  },
  {
    patron: /REDES|TELECOMUNICACIONES|CONECTIVIDAD/,
    info: {
      resumen:
        'Mantiene de pie lo que conecta todo: la red de la empresa, la fibra, la antena. Trabajo invisible cuando funciona y urgentísimo cuando no.',
      tareas: [
        'Instalar y configurar redes',
        'Monitorear enlaces y resolver caídas',
        'Administrar servidores y respaldos',
        'Tender y certificar cableado y fibra',
      ],
      lugares: [
        'Empresas de telecomunicaciones',
        'Soporte interno de cualquier empresa',
        'Proveedores de internet',
        'Servicio técnico independiente',
      ],
    },
  },
  {
    patron: /INFORMATIC|COMPUTACION|PROGRAMADOR|SOFTWARE|DESARROLLO DE APLICACION/,
    info: {
      resumen:
        'Construye los programas que usa el resto. Se aprende haciendo: lo que de verdad pesa al buscar trabajo es lo que ya hayas construido.',
      tareas: [
        'Programar aplicaciones web y móviles',
        'Diseñar y consultar bases de datos',
        'Corregir errores y mejorar lo que ya existe',
        'Trabajar en equipo con control de versiones',
      ],
      lugares: [
        'Empresas de software',
        'Área de tecnología de bancos y retail',
        'Startups',
        'Trabajo remoto e independiente',
      ],
    },
  },
  {
    patron: /DIBUJO.*(ARQUITECTURA|OBRAS)|PROYECTIST/,
    info: {
      resumen:
        'Dibuja los planos con los que después se construye. Un error de dos centímetros en el plano son dos centímetros de hormigón mal puesto.',
      tareas: [
        'Dibujar planos en AutoCAD y Revit',
        'Modelar en tres dimensiones',
        'Calcular cubicaciones y detalles constructivos',
        'Corregir planos según cambios de obra',
      ],
      lugares: [
        'Oficinas de arquitectura e ingeniería',
        'Constructoras',
        'Empresas de montaje industrial',
        'Trabajo por proyecto',
      ],
    },
  },
  {
    patron: /ARQUITECTURA/,
    info: {
      resumen:
        'Diseña los espacios donde vive y trabaja la gente, entre lo que el cliente quiere, lo que la norma permite y lo que el presupuesto aguanta.',
      tareas: [
        'Diseñar proyectos y desarrollar planos',
        'Tramitar permisos municipales',
        'Coordinar con ingenieros y especialistas',
        'Visitar obra para que se construya lo proyectado',
      ],
      lugares: [
        'Oficinas de arquitectura',
        'Inmobiliarias y constructoras',
        'Municipalidades, en obras y urbanismo',
        'Oficina propia',
      ],
    },
  },
  {
    patron: /CONSTRUCCION|OBRAS CIVILES|EDIFICACION/,
    info: {
      resumen:
        'Lleva una obra desde el plano hasta la entrega: plazos, materiales, gente y el metro cuadrado que debe quedar a plomo. Se trabaja en terreno.',
      tareas: [
        'Programar el avance y controlar plazos',
        'Cubicar materiales y controlar costos',
        'Dirigir cuadrillas y subcontratos',
        'Controlar calidad y seguridad en faena',
      ],
      lugares: [
        'Obras de edificación y viviendas',
        'Obras viales y proyectos públicos',
        'Constructoras e inmobiliarias',
        'Contratista independiente',
      ],
    },
  },
  {
    patron: /MECANICA AUTOMOTRIZ|AUTOTRONICA|ELECTROMOVILIDAD/,
    info: {
      resumen:
        'Repara y mantiene vehículos, que hoy son más computador que fierro. La llegada del auto eléctrico está cambiando el oficio completo.',
      tareas: [
        'Diagnosticar fallas con escáner',
        'Reparar motor, frenos y suspensión',
        'Trabajar sistemas eléctricos y electrónicos',
        'Mantener vehículos eléctricos e híbridos',
      ],
      lugares: [
        'Talleres y concesionarias',
        'Flotas de transporte y minería',
        'Servicio técnico de marca',
        'Taller propio',
      ],
    },
  },
  {
    patron: /AUTOMATIZACION|ROBOTICA|CONTROL INDUSTRIAL|MECATRONIC/,
    info: {
      resumen:
        'Hace que las máquinas trabajen solas y bien. Donde antes había diez personas en una línea, hoy hay un sistema y alguien que lo programa.',
      tareas: [
        'Programar autómatas y sistemas de control',
        'Instalar sensores e instrumentación',
        'Poner en marcha líneas automatizadas',
        'Diagnosticar fallas de proceso',
      ],
      lugares: [
        'Plantas industriales y mineras',
        'Industria de alimentos y celulosa',
        'Empresas de integración y montaje',
        'Servicio técnico especializado',
      ],
    },
  },
  {
    patron: /MANTENIMIENTO INDUSTRIAL|MANTENCION/,
    info: {
      resumen:
        'Mantiene las máquinas andando. Cada hora que una planta está detenida cuesta mucho dinero, y de eso vive esta especialidad.',
      tareas: [
        'Programar mantenciones preventivas',
        'Diagnosticar y reparar fallas mecánicas',
        'Llevar historial y repuestos de cada equipo',
        'Coordinar detenciones con producción',
      ],
      lugares: [
        'Plantas industriales',
        'Minería',
        'Empresas de servicios de mantención',
        'Flotas y maquinaria pesada',
      ],
    },
  },
  {
    patron: /ELECTRICIDAD|ELECTRONIC|ELECTRICA/,
    info: {
      resumen:
        'Instala y mantiene lo que lleva corriente, desde el tablero de una casa hasta la sala eléctrica de una planta. Oficio con demanda estable y riesgo real.',
      tareas: [
        'Instalar tableros y canalizaciones',
        'Leer planos eléctricos y diagnosticar fallas',
        'Mantener motores y equipos',
        'Cumplir la normativa eléctrica y tramitar la declaración',
      ],
      lugares: [
        'Obras y montaje industrial',
        'Plantas y minería',
        'Empresas eléctricas',
        'Trabajo independiente',
      ],
    },
  },
  {
    patron: /ENERGIA|RENOVABLE|SOLAR|FOTOVOLTAIC/,
    info: {
      resumen:
        'Instala y opera sistemas de energía, sobre todo solar y eólica. Chile tiene el mejor desierto del mundo para esto, y se nota en los proyectos.',
      tareas: [
        'Dimensionar e instalar sistemas fotovoltaicos',
        'Operar y mantener plantas generadoras',
        'Medir consumos y proponer eficiencia energética',
        'Tramitar la conexión a la red',
      ],
      lugares: [
        'Plantas solares y parques eólicos',
        'Empresas instaladoras',
        'Industria, en eficiencia energética',
        'Proyectos residenciales',
      ],
    },
  },
  {
    patron: /\bMINAS\b|MINERIA|METALURG|GEOLOG/,
    info: {
      resumen:
        'Saca el mineral del cerro y lo convierte en algo vendible. Es la industria que sostiene buena parte de la economía chilena, y paga en consecuencia.',
      tareas: [
        'Planificar la extracción y el movimiento de material',
        'Controlar leyes del mineral y la producción',
        'Supervisar operaciones y seguridad en faena',
        'Optimizar procesos de planta',
      ],
      lugares: [
        'Faenas mineras del norte y centro del país',
        'Plantas de procesamiento',
        'Empresas contratistas',
        'Consultoría e ingeniería de proyectos',
      ],
    },
  },
  {
    patron: /INDUSTRIAL/,
    info: {
      resumen:
        'Mejora cómo funciona una organización: procesos, costos, tiempos. Es la ingeniería más general, y por eso la más fácil de llevar a cualquier rubro.',
      tareas: [
        'Analizar y rediseñar procesos',
        'Evaluar proyectos y controlar costos',
        'Planificar producción y abastecimiento',
        'Liderar equipos y proyectos de mejora',
      ],
      lugares: [
        'Industria y minería',
        'Retail, banca y servicios',
        'Consultoras',
        'Emprendimiento propio',
      ],
    },
  },

  // ---------------- Agro, gastronomía y otros servicios ----------------
  {
    patron: /AGRICOLA|AGRONOM|AGROPECUARI|FORESTAL|ACUICULTURA|VITIVINICOL/,
    info: {
      resumen:
        'Produce alimento y materia prima: fruta, vino, madera, salmón. Trabajo de temporada y de terreno, muy ligado al clima y a la exportación.',
      tareas: [
        'Planificar siembras, cosechas y riego',
        'Controlar plagas y sanidad del cultivo',
        'Supervisar cuadrillas de temporada',
        'Cumplir normas de exportación',
      ],
      lugares: [
        'Predios agrícolas y viñas',
        'Packings y plantas procesadoras',
        'Empresas exportadoras',
        'Servicios públicos del agro',
      ],
    },
  },
  {
    patron: /GASTRONOM|COCINA|CULINARI|PASTELERIA|REPOSTERIA/,
    info: {
      resumen:
        'Cocina en volumen y bajo presión de tiempo. Lo exigente no es la receta, es el ritmo: horarios de noche, fines de semana y festivos.',
      tareas: [
        'Preparar platos y controlar su punto',
        'Armar cartas y calcular costos',
        'Manejar compras, stock y mermas',
        'Cumplir normas sanitarias',
      ],
      lugares: [
        'Restaurantes y hoteles',
        'Casinos y alimentación colectiva',
        'Pastelerías y panaderías',
        'Negocio propio',
      ],
    },
  },
  {
    patron: /TURISMO|HOTELERIA|HOSPITALIDAD/,
    info: {
      resumen:
        'Organiza viajes y atiende a quien llega. Fuerte estacionalidad: en temporada alta no se para, y después baja mucho.',
      tareas: [
        'Armar y vender programas de viaje',
        'Atender recepción y reservas',
        'Guiar grupos y excursiones',
        'Coordinar proveedores y transporte',
      ],
      lugares: [
        'Hoteles y cabañas',
        'Agencias de viaje y tour operadores',
        'Parques nacionales y destinos turísticos',
        'Emprendimiento propio',
      ],
    },
  },
  {
    patron: /DISENO/,
    info: {
      resumen:
        'Resuelve problemas con forma: una marca, un envase, una silla, una pantalla. Se vive de un portafolio, más que del título.',
      tareas: [
        'Investigar al usuario y proponer ideas',
        'Diseñar piezas gráficas, productos o interfaces',
        'Preparar archivos para producción',
        'Presentar y defender la propuesta ante el cliente',
      ],
      lugares: [
        'Agencias y estudios de diseño',
        'Área de marca de empresas',
        'Industria y manufactura',
        'Trabajo independiente',
      ],
    },
  },
  {
    patron: /PERIODISMO|COMUNICACION|AUDIOVISUAL|\bCINE\b/,
    info: {
      resumen:
        'Cuenta historias y maneja lo que una organización dice de sí misma. El oficio cambió: hoy se produce para pantalla y redes, no solo para diario y TV.',
      tareas: [
        'Investigar, entrevistar y escribir',
        'Grabar y editar material audiovisual',
        'Manejar redes y comunicación de una institución',
        'Enfrentar situaciones de crisis comunicacional',
      ],
      lugares: [
        'Medios de comunicación',
        'Área de comunicaciones de empresas y servicios públicos',
        'Productoras',
        'Trabajo independiente',
      ],
    },
  },
  {
    patron: /ADMINISTRACION/,
    info: {
      resumen:
        'Hace que una empresa funcione por dentro: que las cuentas estén al día, que los proveedores cobren y que el equipo tenga con qué trabajar.',
      tareas: [
        'Llevar cuentas por pagar y cobrar',
        'Coordinar compras y proveedores',
        'Preparar informes para la jefatura',
        'Organizar al equipo y los turnos',
      ],
      lugares: [
        'Empresas de todo tamaño',
        'Instituciones públicas',
        'Pymes y negocio familiar',
        'Emprendimiento propio',
      ],
    },
  },
];

/**
 * Lo que no calza con ninguna familia cae aquí.
 *
 * Son 878 nombres distintos: siempre va a haber alguno nuevo. Es mejor
 * decir algo cierto del área que no decir nada, siempre que la pantalla
 * avise que es general.
 */
const POR_AREA: Record<string, DescripcionCarrera> = {
  TECNOLOGIA: {
    resumen:
      'Área técnica: resolver problemas concretos con herramientas, máquinas o sistemas. Suele tener salida laboral rápida y mucho aprendizaje en el trabajo.',
    tareas: [
      'Operar y mantener equipos o sistemas',
      'Diagnosticar fallas y repararlas',
      'Seguir planos, normas y procedimientos',
      'Documentar lo que se hizo',
    ],
    lugares: [
      'Industria y minería',
      'Empresas de servicios técnicos',
      'Construcción y montaje',
      'Trabajo independiente',
    ],
    general: true,
  },
  'ADMINISTRACION Y COMERCIO': {
    resumen:
      'Área de gestión: que una organización funcione, cumpla y venda. Es la de salida más transversal, porque toda empresa necesita a alguien haciendo esto.',
    tareas: [
      'Llevar registros, cuentas y documentación',
      'Coordinar compras, ventas y proveedores',
      'Preparar informes para decidir',
      'Atender clientes y resolver problemas',
    ],
    lugares: [
      'Empresas de todo tamaño',
      'Instituciones públicas',
      'Bancos y servicios',
      'Emprendimiento propio',
    ],
    general: true,
  },
  SALUD: {
    resumen:
      'Área de atención a personas. Implica turnos, contacto directo con pacientes y una responsabilidad que no se deja en la puerta al salir.',
    tareas: [
      'Atender y acompañar pacientes',
      'Aplicar procedimientos según protocolo',
      'Registrar cada atención',
      'Trabajar coordinado con el equipo de salud',
    ],
    lugares: [
      'Hospitales y clínicas',
      'Consultorios y CESFAM',
      'Centros especializados',
      'Consulta particular',
    ],
    general: true,
  },
  EDUCACION: {
    resumen:
      'Área de enseñanza y acompañamiento. Se trabaja con personas que están aprendiendo, y el resultado casi nunca se ve el mismo año.',
    tareas: [
      'Planificar y realizar actividades formativas',
      'Evaluar el avance de cada estudiante',
      'Adaptar los apoyos a quien lo necesita',
      'Trabajar con familias y equipo docente',
    ],
    lugares: [
      'Colegios y jardines infantiles',
      'Centros de apoyo al aprendizaje',
      'Programas públicos y fundaciones',
      'Trabajo particular',
    ],
    general: true,
  },
  'CIENCIAS SOCIALES': {
    resumen:
      'Área que estudia e interviene en cómo viven y se organizan las personas. Mucho trabajo en terreno, con comunidades e instituciones.',
    tareas: [
      'Evaluar situaciones y necesidades',
      'Diseñar e implementar programas de intervención',
      'Elaborar informes y diagnósticos',
      'Coordinar redes de apoyo',
    ],
    lugares: [
      'Municipalidades y programas públicos',
      'Fundaciones y ONG',
      'Empresas, en el área de personas',
      'Investigación y docencia',
    ],
    general: true,
  },
  'ARTE Y ARQUITECTURA': {
    resumen:
      'Área creativa y de proyecto. Se vive del portafolio más que del título, y el trabajo por encargo es la norma, no la excepción.',
    tareas: [
      'Desarrollar proyectos y propuestas',
      'Manejar herramientas de dibujo, diseño o producción',
      'Presentar y defender ideas ante un cliente',
      'Supervisar la ejecución de lo proyectado',
    ],
    lugares: [
      'Estudios y oficinas de proyecto',
      'Empresas y productoras',
      'Instituciones culturales',
      'Trabajo independiente',
    ],
    general: true,
  },
  'CIENCIAS BASICAS': {
    resumen:
      'Área de laboratorio y análisis: entender por qué pasan las cosas. La salida natural es investigación, docencia y control de calidad.',
    tareas: [
      'Diseñar y ejecutar experimentos',
      'Analizar muestras y procesar resultados',
      'Controlar calidad de procesos y productos',
      'Publicar y enseñar lo que se descubre',
    ],
    lugares: [
      'Laboratorios de investigación y control',
      'Universidades y centros científicos',
      'Industria farmacéutica y alimentaria',
      'Servicios públicos técnicos',
    ],
    general: true,
  },
  AGROPECUARIA: {
    resumen:
      'Área de producción de alimentos y recursos naturales. Trabajo de terreno, ligado al clima, a la temporada y a la exportación.',
    tareas: [
      'Planificar y supervisar la producción',
      'Controlar sanidad de cultivos o animales',
      'Dirigir equipos de temporada',
      'Cumplir normas de calidad y exportación',
    ],
    lugares: [
      'Predios, viñas y planteles',
      'Plantas procesadoras y packings',
      'Empresas exportadoras',
      'Servicios públicos del agro',
    ],
    general: true,
  },
  DERECHO: {
    resumen:
      'Área normativa: aplicar y hacer cumplir las reglas. Mucho estudio de casos, redacción y trato con instituciones.',
    tareas: [
      'Estudiar normativa y casos',
      'Redactar documentos y escritos legales',
      'Asesorar a personas u organizaciones',
      'Tramitar ante tribunales y servicios',
    ],
    lugares: [
      'Estudios jurídicos',
      'Empresas e instituciones',
      'Poder Judicial y servicios públicos',
      'Ejercicio libre',
    ],
    general: true,
  },
  HUMANIDADES: {
    resumen:
      'Área de lenguaje, historia y pensamiento. Forma para investigar, enseñar y escribir, y se combina bien con comunicación y cultura.',
    tareas: [
      'Investigar fuentes y textos',
      'Escribir, editar y traducir',
      'Enseñar y divulgar',
      'Participar en proyectos culturales',
    ],
    lugares: [
      'Colegios y universidades',
      'Editoriales y medios',
      'Museos, archivos y bibliotecas',
      'Trabajo independiente',
    ],
    general: true,
  },
};

/**
 * La descripción de una carrera, o null si no hay nada que decir.
 *
 * Primero busca una familia que calce con el nombre; si ninguna lo hace,
 * cae en el texto del área. Devuelve null solo cuando tampoco hay área
 * reconocible, porque media verdad es peor que el silencio.
 */
export function descripcionCarrera(
  carrera?: string | null,
  area?: string | null
): DescripcionCarrera | null {
  const nombre = normalizar(carrera ?? '');

  if (nombre) {
    const familia = FAMILIAS.find((f) => f.patron.test(nombre));
    if (familia) return familia.info;
  }

  const clave = normalizar(area ?? '');
  return POR_AREA[clave] ?? null;
}
