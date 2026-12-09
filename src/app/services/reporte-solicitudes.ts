import { Solicitud, ESTADO_SOLICITUD_META, ESTADO_PAGO_META } from '../models/planes.model';

/**
 * Las solicitudes de planes, en Excel. Solo para administración.
 *
 * Responde la pregunta comercial del proyecto: qué planes interesan, a
 * cuántos estudiantes alcanzarían y cuánto dinero representan. Es el
 * archivo que se adjunta a una presentación o se abre en una reunión,
 * no una pantalla más.
 *
 * A diferencia del informe de orientación, este SÍ lleva datos de
 * contacto: nombre del encargado, correo y teléfono. Son los datos que
 * la propia institución entregó para que la contactaran, y quien
 * descarga el archivo es el administrador. Por eso la hoja de detalle
 * lo advierte: el archivo no debe circular fuera de la institución.
 *
 * Mismo estilo que los otros dos reportes —azul marino, acento verde
 * azulado, líneas finas— para que se reconozcan como de la misma app.
 */

const MARINO = 'FF1E3A5F';
const ACENTO = 'FF2A9D8F';
const TEXTO = 'FF1F2937';
const SUAVE = 'FF6B7280';
const CABECERA = 'FFEEF2F7';
const LINEA = 'FFE5E7EB';
const CEBRA = 'FFF9FAFB';
const BLANCO = 'FFFFFFFF';

const AMBAR = 'FFB45309';
const VERDE = 'FF15803D';
const ROJO = 'FFB91C1C';

const FUENTE = 'Calibri';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Columnas de la hoja Resumen: la A queda como margen. */
const COLUMNAS = ['B', 'C', 'D', 'E', 'F'];

function dosDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

function aFecha(valor: string | Date | null): Date | null {
  if (!valor) return null;
  const f = valor instanceof Date ? valor : new Date(valor);
  return isNaN(f.getTime()) ? null : f;
}

function fechaLarga(valor: string | Date | null): string {
  const f = aFecha(valor);
  if (!f) return '—';
  return `${f.getDate()} de ${MESES[f.getMonth()]} de ${f.getFullYear()}`;
}

function fechaCorta(valor: string | Date | null): string {
  const f = aFecha(valor);
  if (!f) return '—';
  return `${dosDigitos(f.getDate())}-${dosDigitos(f.getMonth() + 1)}-${f.getFullYear()}`;
}

function relleno(argb: string) {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function fuente(extra: Record<string, unknown> = {}) {
  return { name: FUENTE, size: 10.5, color: { argb: TEXTO }, ...extra };
}

const lineaFina = { style: 'thin', color: { argb: LINEA } };
const lineaMarino = { style: 'medium', color: { argb: MARINO } };

/** Color del texto según el estado, igual que los chips de la pantalla. */
function colorEstado(estado: Solicitud['estado']): string {
  if (estado === 'aprobada') return VERDE;
  if (estado === 'rechazada') return ROJO;
  return AMBAR;
}

function colorPago(estado: Solicitud['estadoPago']): string {
  if (estado === 'pagado') return VERDE;
  if (estado === 'fallido') return ROJO;
  if (estado === 'pendiente') return AMBAR;
  return SUAVE;
}

function nombreArchivo(): string {
  const f = new Date();
  return `solicitudes-planes-${f.getFullYear()}-${dosDigitos(f.getMonth() + 1)}-${dosDigitos(f.getDate())}.xlsx`;
}

/** Una línea de la tabla "Interés por plan". */
interface FilaPlan {
  plan: string;
  solicitudes: number;
  estudiantes: number;
  aprobadas: number;
  montoAprobado: number;
}

/**
 * Agrupa por plan y ordena por cuántas solicitudes recibió.
 *
 * Se agrupa por `planNombre` y no por `planId` porque el nombre es lo
 * que leyó la institución al postular. Si un plan se renombra, las
 * solicitudes viejas conservan el nombre con que se pidieron, y eso es
 * precisamente lo que hay que mostrar.
 */
function interesPorPlan(solicitudes: Solicitud[]): FilaPlan[] {
  const mapa = new Map<string, FilaPlan>();

  for (const s of solicitudes) {
    const clave = s.planNombre || s.planId || 'Sin plan';
    const fila = mapa.get(clave) ?? {
      plan: clave,
      solicitudes: 0,
      estudiantes: 0,
      aprobadas: 0,
      montoAprobado: 0,
    };

    fila.solicitudes++;
    fila.estudiantes += s.cantidadEstudiantes || 0;
    if (s.estado === 'aprobada') {
      fila.aprobadas++;
      fila.montoAprobado += s.monto || 0;
    }

    mapa.set(clave, fila);
  }

  return [...mapa.values()].sort(
    (a, b) => b.solicitudes - a.solicitudes || b.estudiantes - a.estudiantes
  );
}

export async function descargarSolicitudesExcel(solicitudes: Solicitud[]): Promise<void> {
  // La librería se carga recién ahora: pesa cerca de un mega, y quien
  // solo revisa solicitudes en pantalla no tiene por qué bajarla.
  const mod: any = await import('exceljs');
  const ExcelJS = mod.default ?? mod;

  const libro = new ExcelJS.Workbook();
  libro.creator = 'EligeTuFuturo';
  libro.created = new Date();

  // De la más nueva a la más antigua, igual que en pantalla.
  const ordenadas = [...solicitudes].sort((a, b) => {
    const fa = aFecha(a.fechaSolicitud)?.getTime() ?? 0;
    const fb = aFecha(b.fechaSolicitud)?.getTime() ?? 0;
    return fb - fa;
  });

  hojaResumen(libro, ordenadas);
  hojaDetalle(libro, ordenadas);

  const buffer = await libro.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo();
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/* ======================== Hoja 1 · Resumen ======================== */

function hojaResumen(libro: any, solicitudes: Solicitud[]): void {
  const hoja = libro.addWorksheet('Resumen', {
    views: [{ showGridLines: false }],
    pageSetup: {
      orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
  });

  hoja.columns = [
    { width: 2 }, { width: 9 }, { width: 44 }, { width: 34 }, { width: 14 }, { width: 15 },
  ];

  hoja.getRow(1).height = 10;

  hoja.mergeCells('B2:F2');
  const titulo = hoja.getCell('B2');
  titulo.value = 'Solicitudes de planes';
  titulo.font = fuente({ size: 20, bold: true, color: { argb: MARINO } });
  titulo.alignment = { vertical: 'middle' };
  hoja.getRow(2).height = 32;

  const primera = solicitudes.length
    ? aFecha(solicitudes[solicitudes.length - 1].fechaSolicitud)
    : null;

  hoja.mergeCells('B3:F3');
  const sub = hoja.getCell('B3');
  sub.value = primera
    ? `Todas las registradas desde el ${fechaLarga(primera)}  ·  generado el ${fechaLarga(new Date())}`
    : `Generado el ${fechaLarga(new Date())}`;
  sub.font = fuente({ size: 12, color: { argb: SUAVE } });
  sub.alignment = { vertical: 'middle' };
  hoja.getRow(3).height = 20;

  hoja.getRow(4).height = 5;
  COLUMNAS.forEach((c) => (hoja.getCell(`${c}4`).fill = relleno(ACENTO)));

  let fila = 6;

  // ---- Las cifras de arriba ----
  const pendientes = solicitudes.filter((s) => s.estado === 'pendiente');
  const aprobadas = solicitudes.filter((s) => s.estado === 'aprobada');
  const rechazadas = solicitudes.filter((s) => s.estado === 'rechazada');
  const pagadas = solicitudes.filter((s) => s.estadoPago === 'pagado');
  const porCobrar = aprobadas.filter((s) => s.estadoPago === 'pendiente');

  const suma = (lista: Solicitud[]) => lista.reduce((t, s) => t + (s.monto || 0), 0);
  const alumnos = (lista: Solicitud[]) =>
    lista.reduce((t, s) => t + (s.cantidadEstudiantes || 0), 0);

  fila = tituloSeccion(hoja, fila, 'En total');

  const cifras: [string, number, string][] = [
    ['Solicitudes recibidas', solicitudes.length, '#,##0'],
    ['Pendientes de revisar', pendientes.length, '#,##0'],
    ['Aprobadas', aprobadas.length, '#,##0'],
    ['Rechazadas', rechazadas.length, '#,##0'],
    ['Estudiantes que alcanzarían todas juntas', alumnos(solicitudes), '#,##0'],
    ['Estudiantes de las aprobadas', alumnos(aprobadas), '#,##0'],
    ['Monto aprobado', suma(aprobadas), '"$"#,##0'],
    ['Ya pagado', suma(pagadas), '"$"#,##0'],
    ['Aprobado y aún por cobrar', suma(porCobrar), '"$"#,##0'],
  ];

  cifras.forEach(([texto, valor, formato], i) => {
    const ultima = i === cifras.length - 1;

    hoja.mergeCells(`B${fila}:D${fila}`);
    const etiqueta = hoja.getCell(`B${fila}`);
    etiqueta.value = texto;
    etiqueta.font = fuente({ size: 11.5 });
    etiqueta.alignment = { vertical: 'middle', indent: 1 };

    hoja.mergeCells(`E${fila}:F${fila}`);
    const cifra = hoja.getCell(`E${fila}`);
    cifra.value = valor;
    cifra.numFmt = formato;
    cifra.font = fuente({ size: 13, bold: true, color: { argb: MARINO } });
    cifra.alignment = { horizontal: 'right', vertical: 'middle', indent: 1 };

    COLUMNAS.forEach((c) => {
      hoja.getCell(`${c}${fila}`).border = ultima ? { bottom: lineaMarino } : { bottom: lineaFina };
    });
    hoja.getRow(fila).height = 22;
    fila++;
  });

  fila += 2;
  fila = tablaPlanes(hoja, fila, solicitudes);
  fila = tablaOrigen(hoja, fila, solicitudes);

  hoja.mergeCells(`B${fila}:F${fila}`);
  const nota = hoja.getCell(`B${fila}`);
  nota.value =
    'Los montos son los que fijó la administración al aprobar cada solicitud, sin IVA. ' +
    'Una solicitud pendiente todavía no tiene monto, así que no suma.';
  nota.font = fuente({ size: 9, italic: true, color: { argb: SUAVE } });
  nota.alignment = { vertical: 'middle', wrapText: true };
  hoja.getRow(fila).height = 26;
}

function tituloSeccion(hoja: any, fila: number, texto: string): number {
  hoja.mergeCells(`B${fila}:F${fila}`);
  const c = hoja.getCell(`B${fila}`);
  c.value = texto;
  c.font = fuente({ size: 13.5, bold: true, color: { argb: MARINO } });
  c.alignment = { vertical: 'bottom' };
  COLUMNAS.forEach((col) => {
    hoja.getCell(`${col}${fila}`).border = { bottom: { style: 'thin', color: { argb: ACENTO } } };
  });
  hoja.getRow(fila).height = 24;
  return fila + 2;
}

/** Qué plan interesa más. Es la tabla que da nombre al archivo. */
function tablaPlanes(hoja: any, fila: number, solicitudes: Solicitud[]): number {
  const datos = interesPorPlan(solicitudes);
  const total = solicitudes.length || 1;

  fila = tituloSeccion(hoja, fila, 'Interés por plan');

  const alinear: ('left' | 'center' | 'right')[] = ['left', 'center', 'center', 'right', 'right'];
  ['Plan', 'Solicitudes', '% del total', 'Estudiantes', 'Monto aprobado'].forEach((t, i) => {
    const c = hoja.getCell(`${COLUMNAS[i]}${fila}`);
    c.value = t;
    c.font = fuente({ size: 10, bold: true, color: { argb: MARINO } });
    c.fill = relleno(CABECERA);
    c.border = { bottom: lineaMarino };
    c.alignment = { vertical: 'middle', horizontal: alinear[i], indent: alinear[i] === 'center' ? 0 : 1 };
  });
  hoja.getRow(fila).height = 22;
  fila++;

  if (!datos.length) return filaVacia(hoja, fila, 'Todavía no hay solicitudes.');

  datos.forEach((d, i) => {
    const valores = [d.plan, d.solicitudes, d.solicitudes / total, d.estudiantes, d.montoAprobado];

    COLUMNAS.forEach((col, j) => {
      const c = hoja.getCell(`${col}${fila}`);
      c.value = valores[j];
      c.border = { bottom: lineaFina };
      c.fill = relleno(i % 2 ? CEBRA : BLANCO);

      const primero = i === 0;
      c.font = fuente({
        bold: j === 0 || primero,
        color: { argb: primero && j <= 1 ? ACENTO : TEXTO },
      });
      c.alignment = {
        vertical: 'middle', wrapText: j === 0,
        horizontal: alinear[j], indent: alinear[j] === 'center' ? 0 : 1,
      };
      if (j === 2) c.numFmt = '0%';
      if (j === 3) c.numFmt = '#,##0';
      if (j === 4) c.numFmt = '"$"#,##0';
    });

    hoja.getRow(fila).height = 20;
    fila++;
  });

  return fila + 2;
}

/** De dónde llegaron: con sesión en la app, o por la landing pública. */
function tablaOrigen(hoja: any, fila: number, solicitudes: Solicitud[]): number {
  const total = solicitudes.length || 1;
  const app = solicitudes.filter((s) => s.origen === 'app').length;
  const publico = solicitudes.length - app;

  fila = tituloSeccion(hoja, fila, 'Por dónde llegaron');

  const filas: [string, number, string][] = [
    ['Desde la app, con sesión iniciada', app, 'La institución ya tenía cuenta al postular.'],
    ['Desde la página pública', publico, 'Llegaron por el formulario de la landing, sin cuenta.'],
  ];

  filas.forEach(([texto, valor, explicacion], i) => {
    hoja.mergeCells(`B${fila}:C${fila}`);
    const etiqueta = hoja.getCell(`B${fila}`);
    etiqueta.value = texto;
    etiqueta.font = fuente({ size: 11, bold: true });
    etiqueta.alignment = { vertical: 'middle', indent: 1 };

    const detalle = hoja.getCell(`D${fila}`);
    detalle.value = explicacion;
    detalle.font = fuente({ size: 9.5, color: { argb: SUAVE } });
    detalle.alignment = { vertical: 'middle', wrapText: true };

    const cifra = hoja.getCell(`E${fila}`);
    cifra.value = valor;
    cifra.numFmt = '#,##0';
    cifra.font = fuente({ size: 12, bold: true, color: { argb: MARINO } });
    cifra.alignment = { horizontal: 'right', vertical: 'middle', indent: 1 };

    const parte = hoja.getCell(`F${fila}`);
    parte.value = valor / total;
    parte.numFmt = '0%';
    parte.font = fuente({ size: 11, color: { argb: SUAVE } });
    parte.alignment = { horizontal: 'right', vertical: 'middle', indent: 1 };

    COLUMNAS.forEach((c) => {
      hoja.getCell(`${c}${fila}`).fill = relleno(i % 2 ? CEBRA : BLANCO);
      hoja.getCell(`${c}${fila}`).border = { bottom: lineaFina };
    });
    hoja.getRow(fila).height = 24;
    fila++;
  });

  return fila + 2;
}

function filaVacia(hoja: any, fila: number, texto: string): number {
  hoja.mergeCells(`B${fila}:F${fila}`);
  const c = hoja.getCell(`B${fila}`);
  c.value = texto;
  c.font = fuente({ italic: true, color: { argb: SUAVE } });
  c.alignment = { horizontal: 'center', vertical: 'middle' };
  hoja.getRow(fila).height = 22;
  return fila + 3;
}

/* ======================= Hoja 2 · Solicitudes ======================= */

/** Ancho de cada columna del detalle, en el mismo orden que las cabeceras. */
const DETALLE = [
  { titulo: '#', ancho: 5, alinear: 'center' },
  { titulo: 'Fecha', ancho: 12, alinear: 'center' },
  { titulo: 'Institución', ancho: 34, alinear: 'left' },
  { titulo: 'RBD', ancho: 10, alinear: 'center' },
  { titulo: 'Plan', ancho: 20, alinear: 'left' },
  { titulo: 'Estudiantes', ancho: 12, alinear: 'right' },
  { titulo: 'Encargado', ancho: 26, alinear: 'left' },
  { titulo: 'Cargo', ancho: 20, alinear: 'left' },
  { titulo: 'Correo', ancho: 32, alinear: 'left' },
  { titulo: 'Teléfono', ancho: 15, alinear: 'left' },
  { titulo: 'Llegó por', ancho: 12, alinear: 'center' },
  { titulo: 'Estado', ancho: 13, alinear: 'center' },
  { titulo: 'Monto', ancho: 14, alinear: 'right' },
  { titulo: 'Pago', ancho: 15, alinear: 'center' },
  { titulo: 'Resuelta el', ancho: 12, alinear: 'center' },
  { titulo: 'Motivo del rechazo', ancho: 36, alinear: 'left' },
] as const;

function hojaDetalle(libro: any, solicitudes: Solicitud[]): void {
  const hoja = libro.addWorksheet('Solicitudes', {
    views: [
      // La cabecera queda fija: con muchas filas, saber qué columna se
      // está mirando importa más que ver dos líneas extra.
      { showGridLines: false, state: 'frozen', xSplit: 3, ySplit: 5 },
    ],
    pageSetup: {
      orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
    },
  });

  hoja.columns = [{ width: 2 }, ...DETALLE.map((c) => ({ width: c.ancho }))];

  hoja.getRow(1).height = 10;

  hoja.mergeCells(2, 2, 2, DETALLE.length + 1);
  const titulo = hoja.getCell(2, 2);
  titulo.value = `Detalle de las ${solicitudes.length} solicitudes`;
  titulo.font = fuente({ size: 16, bold: true, color: { argb: MARINO } });
  titulo.alignment = { vertical: 'middle' };
  hoja.getRow(2).height = 26;

  hoja.mergeCells(3, 2, 3, DETALLE.length + 1);
  const aviso = hoja.getCell(3, 2);
  aviso.value =
    'Contiene datos de contacto que las instituciones entregaron para ser contactadas: ' +
    'nombre del encargado, correo y teléfono. No compartas este archivo fuera de la administración.';
  aviso.font = fuente({ size: 9.5, italic: true, color: { argb: ROJO } });
  aviso.alignment = { vertical: 'middle', wrapText: true };
  hoja.getRow(3).height = 24;

  hoja.getRow(4).height = 8;

  // ---- Cabecera ----
  const filaCabecera = 5;
  DETALLE.forEach((col, i) => {
    const c = hoja.getCell(filaCabecera, i + 2);
    c.value = col.titulo;
    c.font = fuente({ size: 10, bold: true, color: { argb: MARINO } });
    c.fill = relleno(CABECERA);
    c.border = { bottom: lineaMarino };
    c.alignment = {
      vertical: 'middle', horizontal: col.alinear, wrapText: true,
      indent: col.alinear === 'center' ? 0 : 1,
    };
  });
  hoja.getRow(filaCabecera).height = 26;

  if (!solicitudes.length) {
    hoja.mergeCells(6, 2, 6, DETALLE.length + 1);
    const c = hoja.getCell(6, 2);
    c.value = 'Todavía no hay solicitudes registradas.';
    c.font = fuente({ italic: true, color: { argb: SUAVE } });
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    hoja.getRow(6).height = 24;
    return;
  }

  // ---- Filas ----
  solicitudes.forEach((s, i) => {
    const fila = filaCabecera + 1 + i;

    const valores: (string | number)[] = [
      i + 1,
      fechaCorta(s.fechaSolicitud),
      s.nombreInstitucion || '—',
      s.rbd || '—',
      s.planNombre || s.planId || '—',
      s.cantidadEstudiantes || 0,
      s.encargado || '—',
      s.cargo || '—',
      s.correo || '—',
      s.telefono || '—',
      s.origen === 'app' ? 'App' : 'Pública',
      ESTADO_SOLICITUD_META[s.estado]?.texto ?? s.estado,
      s.monto ?? '',
      ESTADO_PAGO_META[s.estadoPago]?.texto ?? s.estadoPago,
      fechaCorta(s.fechaResolucion),
      s.motivoRechazo || '',
    ];

    DETALLE.forEach((col, j) => {
      const c = hoja.getCell(fila, j + 2);
      c.value = valores[j];
      c.border = { bottom: lineaFina };
      c.fill = relleno(i % 2 ? CEBRA : BLANCO);

      // El estado y el pago llevan su color; el resto, tinta normal.
      let color = TEXTO;
      if (j === 11) color = colorEstado(s.estado);
      if (j === 13) color = colorPago(s.estadoPago);
      if (j === 15) color = SUAVE;

      c.font = fuente({ bold: j === 2 || j === 11, color: { argb: color } });
      c.alignment = {
        vertical: 'middle', wrapText: j === 2 || j === 15,
        horizontal: col.alinear, indent: col.alinear === 'center' ? 0 : 1,
      };

      if (j === 5) c.numFmt = '#,##0';
      if (j === 12) c.numFmt = '"$"#,##0';
    });

    hoja.getRow(fila).height = 20;
  });

  // Los filtros de Excel sobre la cabecera: con decenas de filas, es lo
  // primero que busca quien abre el archivo.
  hoja.autoFilter = {
    from: { row: filaCabecera, column: 2 },
    to: { row: filaCabecera + solicitudes.length, column: DETALLE.length + 1 },
  };
}
