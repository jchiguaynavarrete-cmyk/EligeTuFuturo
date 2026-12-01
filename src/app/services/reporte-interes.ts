import { EventoUso, FilaUso, ResumenUso } from './uso.service';
import { nombreBonito } from '../models/nombre-bonito.model';

/**
 * Reporte en Excel del interés de los estudiantes, diario o mensual.
 *
 * Usa ExcelJS para que el archivo salga con colores, bordes y anchos de
 * columna (un CSV no guarda formato). La librería se carga solo al
 * apretar el botón, así no hace más lenta la app.
 *
 * Los datos salen de Supabase, no del navegador: el reporte trae la
 * actividad de todos los usuarios, que es lo que hace que sirva para
 * mostrárselo a una institución.
 *
 * Estilo: sobrio y fácil de leer. Azul marino para títulos y cifras,
 * un acento verde azulado, fondos pastel suaves y líneas finas en vez
 * de bloques de color fuerte.
 *
 * Hojas:
 *   1. Resumen: cifras del período, rankings y actividad por hora o por día.
 *   2. Detalle: cada registro, con filtros para ordenar y buscar.
 */

export type TipoReporte = 'diario' | 'mensual';

export interface PeriodoReporte {
  tipo: TipoReporte;
  desde: Date;
  /** Excluido: el día o el mes siguiente a las 00:00. */
  hasta: Date;
}

type TipoEvento = EventoUso['tipo'];

// ----------------------------- Paleta -----------------------------
const MARINO = 'FF1E3A5F';      // títulos, cifras, cabeceras
const ACENTO = 'FF2A9D8F';      // verde azulado: detalles y primer lugar
const TEXTO = 'FF1F2937';
const SUAVE = 'FF6B7280';       // textos secundarios
const CABECERA = 'FFEEF2F7';    // fondo de cabeceras de tabla
const LINEA = 'FFE5E7EB';       // líneas finas entre filas
const CEBRA = 'FFF9FAFB';
const BLANCO = 'FFFFFFFF';
const TINTE_1 = 'FFE8F5F2';     // actividad media
const TINTE_2 = 'FFCDEBE4';     // actividad alta

/** Un pastel por tipo de acción, para identificar cada cifra. */
const PASTEL: Record<TipoEvento | 'total', string> = {
  busqueda: 'FFDBEAFE',
  vista: 'FFE0E7FF',
  clic_admision: 'FFDCFCE7',
  total: 'FFEEF2F7',
};

const FUENTE = 'Calibri';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const NOMBRE_ACCION: Record<TipoEvento, string> = {
  busqueda: 'Búsqueda',
  vista: 'Abrió una carrera',
  clic_admision: 'Fue al sitio de admisión',
};

// ----------------------------- Períodos -----------------------------
/** "2026-11-30" → el día completo. */
export function periodoDiario(fechaISO: string): PeriodoReporte {
  const [a, m, d] = fechaISO.split('-').map(Number);
  return { tipo: 'diario', desde: new Date(a, m - 1, d), hasta: new Date(a, m - 1, d + 1) };
}

/** "2026-11" → el mes completo. */
export function periodoMensual(mesISO: string): PeriodoReporte {
  const [a, m] = mesISO.split('-').map(Number);
  return { tipo: 'mensual', desde: new Date(a, m - 1, 1), hasta: new Date(a, m, 1) };
}

export function textoPeriodo(p: PeriodoReporte): string {
  const f = p.desde;
  if (p.tipo === 'diario') {
    return `${DIAS[f.getDay()]} ${f.getDate()} de ${MESES[f.getMonth()]} de ${f.getFullYear()}`;
  }
  return `${MESES[f.getMonth()]} de ${f.getFullYear()}`;
}

function dosDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

function nombreArchivo(p: PeriodoReporte): string {
  const f = p.desde;
  const base = `${f.getFullYear()}-${dosDigitos(f.getMonth() + 1)}`;
  return p.tipo === 'diario'
    ? `reporte-interes-diario-${base}-${dosDigitos(f.getDate())}.xlsx`
    : `reporte-interes-mensual-${base}.xlsx`;
}

/** La hora en que ocurrió el evento, como objeto de fecha. */
function cuando(e: EventoUso): number {
  return new Date(e.creado_en).getTime();
}

// ----------------------------- Ayudas de estilo -----------------------------
function relleno(argb: string) {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function fuente(extra: Record<string, unknown> = {}) {
  return { name: FUENTE, size: 10.5, color: { argb: TEXTO }, ...extra };
}

const lineaFina = { style: 'thin', color: { argb: LINEA } };
const lineaMarino = { style: 'medium', color: { argb: MARINO } };

const COLUMNAS = ['B', 'C', 'D', 'E', 'F'];

// ----------------------------- Excel -----------------------------
export async function descargarReporteExcel(
  periodo: PeriodoReporte,
  eventos: EventoUso[],
  resumen: ResumenUso
): Promise<void> {
  const mod: any = await import('exceljs');
  const ExcelJS = mod.default ?? mod;

  const libro = new ExcelJS.Workbook();
  libro.creator = 'EligeTuFuturo';
  libro.created = new Date();

  hojaResumen(libro, periodo, eventos, resumen);
  hojaDetalle(libro, eventos);

  const buffer = await libro.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  // Mismo método que la descarga del calendario: enlace temporal y clic.
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo(periodo);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function hojaResumen(libro: any, periodo: PeriodoReporte, eventos: EventoUso[], r: ResumenUso): void {
  const hoja = libro.addWorksheet('Resumen', {
    views: [{ showGridLines: false }],
    pageSetup: {
      orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
  });

  hoja.columns = [
    { width: 2 },   // A: margen
    { width: 9 },   // B: puesto, hora o día
    { width: 42 },  // C: nombre
    { width: 36 },  // D: detalle
    { width: 12 },  // E: veces
    { width: 13 },  // F: porcentaje
  ];

  // --- Encabezado ---
  hoja.getRow(1).height = 10;

  hoja.mergeCells('B2:F2');
  const titulo = hoja.getCell('B2');
  titulo.value = 'Reporte de interés de los estudiantes';
  titulo.font = fuente({ size: 20, bold: true, color: { argb: MARINO } });
  titulo.alignment = { vertical: 'middle' };
  hoja.getRow(2).height = 32;

  hoja.mergeCells('B3:F3');
  const sub = hoja.getCell('B3');
  sub.value = `EligeTuFuturo  ·  Reporte ${periodo.tipo}  ·  ${capitalizar(textoPeriodo(periodo))}`;
  sub.font = fuente({ size: 12, color: { argb: SUAVE } });
  sub.alignment = { vertical: 'middle' };
  hoja.getRow(3).height = 20;

  // Franja delgada de acento bajo el título.
  hoja.getRow(4).height = 5;
  COLUMNAS.forEach((c) => (hoja.getCell(`${c}4`).fill = relleno(ACENTO)));

  hoja.mergeCells('B5:F5');
  const ahora = new Date();
  const nota = hoja.getCell('B5');
  nota.value =
    `Generado el ${dosDigitos(ahora.getDate())}-${dosDigitos(ahora.getMonth() + 1)}-${ahora.getFullYear()} ` +
    `a las ${dosDigitos(ahora.getHours())}:${dosDigitos(ahora.getMinutes())}.  ` +
    'Sin datos personales: solo se cuentan las veces.';
  nota.font = fuente({ size: 9, italic: true, color: { argb: SUAVE } });
  nota.alignment = { vertical: 'middle', wrapText: true };
  hoja.getRow(5).height = 26;

  let fila = 7;

  // --- Cifras principales ---
  fila = tituloSeccion(hoja, fila, 'Resumen del período');
  const cifras: [string, number, TipoEvento | 'total'][] = [
    ['Búsquedas', r.busquedas, 'busqueda'],
    ['Carreras abiertas', r.vistas, 'vista'],
    ['Visitas a sitios de admisión', r.clics_admision, 'clic_admision'],
    ['Total de acciones', eventos.length, 'total'],
  ];
  cifras.forEach(([texto, valor, tipo]) => {
    const total = tipo === 'total';

    // Marca de color a la izquierda: identifica cada cifra.
    const marca = hoja.getCell(`B${fila}`);
    marca.fill = relleno(PASTEL[tipo]);

    hoja.mergeCells(`C${fila}:D${fila}`);
    const etiqueta = hoja.getCell(`C${fila}`);
    etiqueta.value = texto;
    etiqueta.font = fuente({ size: 11.5, bold: total, color: { argb: total ? MARINO : TEXTO } });
    etiqueta.alignment = { vertical: 'middle', indent: 1 };

    hoja.mergeCells(`E${fila}:F${fila}`);
    const cifra = hoja.getCell(`E${fila}`);
    cifra.value = valor;
    cifra.numFmt = '#,##0';
    cifra.font = fuente({ size: total ? 15 : 13, bold: true, color: { argb: MARINO } });
    cifra.alignment = { horizontal: 'right', vertical: 'middle', indent: 1 };

    COLUMNAS.forEach((c) => {
      const celda = hoja.getCell(`${c}${fila}`);
      celda.border = total ? { top: lineaMarino } : { bottom: lineaFina };
      if (total && c !== 'B') celda.fill = relleno(CABECERA);
    });
    hoja.getRow(fila).height = total ? 26 : 22;
    fila++;
  });
  fila += 2;

  // --- Rankings ---
  fila = tablaRanking(hoja, fila, 'Carreras más vistas', 'Carrera', 'Institución', r.mas_vistas, r.vistas || 1);
  fila = tablaRanking(hoja, fila, 'Lo más buscado', 'Texto buscado', '', r.mas_buscado, r.busquedas || 1);
  fila = tablaRanking(hoja, fila, 'Visitas a sitios de admisión', 'Institución', '', r.mas_admision, r.clics_admision || 1);
  const totalRegiones = r.mas_regiones.reduce((s, x) => s + x.veces, 0) || 1;
  fila = tablaRanking(hoja, fila, 'Regiones con más interés', 'Región', '', r.mas_regiones, totalRegiones);

  // --- Actividad en el tiempo ---
  tablaActividad(hoja, fila, periodo, eventos);
}

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Título de sección: texto marino con una línea de acento debajo. */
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

/** Cabecera de tabla: fondo gris azulado suave, texto marino y línea marina debajo. */
function cabeceraTabla(hoja: any, fila: number, columnas: string[], alineacion: ('left' | 'center' | 'right')[]): void {
  columnas.forEach((t, i) => {
    const c = hoja.getCell(`${COLUMNAS[i]}${fila}`);
    c.value = t;
    c.font = fuente({ size: 10, bold: true, color: { argb: MARINO } });
    c.fill = relleno(CABECERA);
    c.border = { bottom: lineaMarino };
    c.alignment = { vertical: 'middle', horizontal: alineacion[i], indent: alineacion[i] === 'left' ? 1 : 0 };
  });
  hoja.getRow(fila).height = 22;
}

function tablaRanking(
  hoja: any, fila: number, titulo: string, colNombre: string, colDetalle: string,
  datos: FilaUso[], total: number
): number {
  // Sin segunda columna (búsquedas, instituciones, regiones), el nombre
  // ocupa las dos para que no quede una columna vacía al medio.
  const unaColumna = !colDetalle;
  const alinear: ('left' | 'center' | 'right')[] = ['center', 'left', 'left', 'center', 'right'];

  fila = tituloSeccion(hoja, fila, titulo);
  cabeceraTabla(hoja, fila, ['#', colNombre, colDetalle, 'Veces', '% del total'], alinear);
  if (unaColumna) hoja.mergeCells(`C${fila}:D${fila}`);
  fila++;

  if (datos.length === 0) {
    hoja.mergeCells(`B${fila}:F${fila}`);
    const c = hoja.getCell(`B${fila}`);
    c.value = 'Sin registros en este período.';
    c.font = fuente({ italic: true, color: { argb: SUAVE } });
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    hoja.getRow(fila).height = 22;
    return fila + 3;
  }

  datos.forEach((d, i) => {
    const valores = [
      i + 1,
      nombreBonito(d.nombre),
      d.institucion ? nombreBonito(d.institucion) : '',
      d.veces,
      d.veces / total,
    ];
    COLUMNAS.forEach((col, j) => {
      const c = hoja.getCell(`${col}${fila}`);
      c.value = valores[j];
      c.border = { bottom: lineaFina };
      c.fill = relleno(i % 2 ? CEBRA : BLANCO);

      const primero = i === 0 && j === 0;
      c.font = fuente({
        bold: j === 1 || primero,
        color: { argb: primero ? ACENTO : j === 2 ? SUAVE : TEXTO },
      });
      c.alignment = { vertical: 'middle', wrapText: j === 1 || j === 2, horizontal: alinear[j], indent: alinear[j] === 'left' || j === 4 ? 1 : 0 };
      if (j === 4) c.numFmt = '0%';
    });
    if (unaColumna) hoja.mergeCells(`C${fila}:D${fila}`);
    hoja.getRow(fila).height = 20;
    fila++;
  });

  return fila + 2;
}

/** Diario: actividad por hora. Mensual: actividad por día. */
function tablaActividad(hoja: any, fila: number, periodo: PeriodoReporte, eventos: EventoUso[]): number {
  const diario = periodo.tipo === 'diario';
  fila = tituloSeccion(hoja, fila, diario ? 'Actividad por hora' : 'Actividad por día');

  cabeceraTabla(
    hoja, fila,
    [diario ? 'Hora' : 'Día', 'Búsquedas', 'Carreras abiertas', 'Admisión', 'Total'],
    ['center', 'center', 'center', 'center', 'center']
  );
  fila++;

  const tramos: { etiqueta: string; desde: number; hasta: number }[] = [];
  if (diario) {
    for (let h = 0; h < 24; h++) {
      const d = new Date(periodo.desde);
      d.setHours(h);
      const e = new Date(d);
      e.setHours(h + 1);
      tramos.push({ etiqueta: `${dosDigitos(h)}:00`, desde: d.getTime(), hasta: e.getTime() });
    }
  } else {
    const d = new Date(periodo.desde);
    while (d < periodo.hasta) {
      const sig = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      tramos.push({ etiqueta: `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`, desde: d.getTime(), hasta: sig.getTime() });
      d.setDate(d.getDate() + 1);
    }
  }

  const delTramo = (t: { desde: number; hasta: number }) =>
    eventos.filter((e) => cuando(e) >= t.desde && cuando(e) < t.hasta);
  const maximo = Math.max(1, ...tramos.map((t) => delTramo(t).length));
  const tipos: TipoEvento[] = ['busqueda', 'vista', 'clic_admision'];
  const columnas = ['C', 'D', 'E', 'F'];

  tramos.forEach((t, i) => {
    const del = delTramo(t);
    const total = del.length;
    // Las horas o días con más actividad se tiñen un poco más.
    const fondo = total === 0 ? (i % 2 ? CEBRA : BLANCO) : total / maximo > 0.66 ? TINTE_2 : TINTE_1;

    const etiqueta = hoja.getCell(`B${fila}`);
    etiqueta.value = t.etiqueta;
    etiqueta.font = fuente({ bold: total > 0, color: { argb: total ? MARINO : SUAVE } });

    tipos.forEach((tipo, j) => {
      const n = del.filter((e) => e.tipo === tipo).length;
      const c = hoja.getCell(`${columnas[j]}${fila}`);
      c.value = n || (total ? 0 : '–');
      c.font = fuente({ bold: n > 0, color: { argb: n ? TEXTO : SUAVE } });
    });

    const celdaTotal = hoja.getCell(`F${fila}`);
    celdaTotal.value = total || '–';
    celdaTotal.font = fuente({ bold: total > 0, color: { argb: total ? MARINO : SUAVE } });

    COLUMNAS.forEach((col) => {
      const c = hoja.getCell(`${col}${fila}`);
      c.border = { bottom: lineaFina };
      c.fill = relleno(fondo);
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    });
    hoja.getRow(fila).height = 17;
    fila++;
  });

  // Fila de totales del período.
  hoja.getCell(`B${fila}`).value = 'Total';
  tipos.forEach((tipo, j) => {
    hoja.getCell(`${columnas[j]}${fila}`).value = eventos.filter((e) => e.tipo === tipo).length;
  });
  hoja.getCell(`F${fila}`).value = eventos.length;
  COLUMNAS.forEach((col) => {
    const c = hoja.getCell(`${col}${fila}`);
    c.border = { top: lineaMarino };
    c.fill = relleno(CABECERA);
    c.font = fuente({ size: 11, bold: true, color: { argb: MARINO } });
    c.alignment = { horizontal: 'center', vertical: 'middle' };
  });
  hoja.getRow(fila).height = 22;

  return fila + 2;
}

function hojaDetalle(libro: any, eventos: EventoUso[]): void {
  const hoja = libro.addWorksheet('Detalle', {
    views: [{ state: 'frozen', ySplit: 1, showGridLines: false }],
    // Siete columnas: al imprimir va horizontal y ajustada al ancho.
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  hoja.pageSetup.printTitlesRow = '1:1';

  hoja.columns = [
    { header: 'Fecha', key: 'fecha', width: 12 },
    { header: 'Hora', key: 'hora', width: 8 },
    { header: 'Acción', key: 'accion', width: 26 },
    { header: 'Carrera', key: 'carrera', width: 44 },
    { header: 'Institución', key: 'institucion', width: 40 },
    { header: 'Región', key: 'region', width: 22 },
    { header: 'Texto buscado', key: 'termino', width: 24 },
  ];

  const cabecera = hoja.getRow(1);
  cabecera.height = 24;
  cabecera.eachCell((c: any) => {
    c.font = fuente({ bold: true, color: { argb: MARINO } });
    c.fill = relleno(CABECERA);
    c.border = { bottom: lineaMarino };
    c.alignment = { vertical: 'middle', indent: 1 };
  });

  [...eventos]
    .sort((a, b) => cuando(a) - cuando(b))
    .forEach((e, i) => {
      const f = new Date(e.creado_en);
      const row = hoja.addRow({
        fecha: `${dosDigitos(f.getDate())}-${dosDigitos(f.getMonth() + 1)}-${f.getFullYear()}`,
        hora: `${dosDigitos(f.getHours())}:${dosDigitos(f.getMinutes())}`,
        accion: NOMBRE_ACCION[e.tipo] ?? e.tipo,
        carrera: e.carrera ? nombreBonito(e.carrera) : '',
        institucion: e.institucion ? nombreBonito(e.institucion) : '',
        region: e.region ? nombreBonito(e.region) : '',
        termino: e.termino ? nombreBonito(e.termino) : '',
      });
      row.height = 19;
      row.eachCell({ includeEmpty: true }, (c: any, n: number) => {
        c.border = { bottom: lineaFina };
        c.fill = relleno(i % 2 ? CEBRA : BLANCO);
        c.font = fuente({ color: { argb: n <= 2 ? SUAVE : TEXTO }, bold: n === 4 });
        c.alignment = { vertical: 'middle', wrapText: true, indent: 1 };
      });
      // Una marca de color por tipo de acción, igual que en el resumen.
      row.getCell(3).fill = relleno(PASTEL[e.tipo]);
    });

  // Filtros en la cabecera para ordenar y buscar dentro de Excel.
  hoja.autoFilter = { from: 'A1', to: `G${Math.max(1, eventos.length + 1)}` };
}
