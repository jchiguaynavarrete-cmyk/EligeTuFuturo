import { InteresGeneral, FilaInteres, ColegioInteres } from './interes-general.service';
import { nombreBonito } from '../models/nombre-bonito.model';

/**
 * El interés de los estudiantes a nivel de toda la plataforma, en Excel.
 *
 * Es el informe de la administración, y es a propósito distinto del que
 * baja un colegio:
 *
 *   * El del colegio habla solo de SUS alumnos y no puede compararse
 *     con nadie. Este abarca todas las cuentas registradas.
 *   * Este trae dos tablas que aquel no puede traer: la comparación
 *     entre colegios con plan, y la evolución mes a mes.
 *   * Aquel mira un período; este, por omisión, todo el tiempo.
 *
 * Lo que NO cambia es la regla de privacidad: solo cifras. Ningún
 * nombre de estudiante, ningún RUT, ningún correo, ni qué miró cada
 * uno. Los colegios aparecen con su nombre y sus conteos, que es dato
 * de la institución y no de una persona.
 */

const MARINO = 'FF1E3A5F';
const ACENTO = 'FF2A9D8F';
const TEXTO = 'FF1F2937';
const SUAVE = 'FF6B7280';
const CABECERA = 'FFEEF2F7';
const LINEA = 'FFE5E7EB';
const CEBRA = 'FFF9FAFB';
const BLANCO = 'FFFFFFFF';
const APAGADO = 'FFB45309';

const FUENTE = 'Calibri';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const COLUMNAS = ['B', 'C', 'D', 'E', 'F'];

/** Quienes firman el informe. Va en la portada. */
const ADMINISTRACION = 'Juan Carlos Chiguay  ·  Cecilia Chacón';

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

/** "2026-11" se lee mejor como "noviembre 2026". */
function mesLargo(clave: string): string {
  const [anio, mes] = (clave || '').split('-');
  const i = Number(mes) - 1;
  if (!anio || i < 0 || i > 11) return clave || '—';
  return `${MESES[i]} ${anio}`;
}

function relleno(argb: string) {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function fuente(extra: Record<string, unknown> = {}) {
  return { name: FUENTE, size: 10.5, color: { argb: TEXTO }, ...extra };
}

const lineaFina = { style: 'thin', color: { argb: LINEA } };
const lineaMarino = { style: 'medium', color: { argb: MARINO } };

function textoPeriodo(d: InteresGeneral): string {
  if (!d.desde) return 'Todo el tiempo, desde que la aplicación está en uso';
  return `Del ${fechaLarga(d.desde)} al ${fechaLarga(d.hasta)}`;
}

function nombreArchivo(d: InteresGeneral): string {
  const f = new Date();
  const ventana = d.dias > 0 ? `${d.dias}dias` : 'general';
  return `interes-estudiantes-${ventana}-${f.getFullYear()}-${dosDigitos(f.getMonth() + 1)}-${dosDigitos(f.getDate())}.xlsx`;
}

export async function descargarInteresGeneralExcel(d: InteresGeneral): Promise<void> {
  // La librería se carga recién ahora: pesa cerca de un mega.
  const mod: any = await import('exceljs');
  const ExcelJS = mod.default ?? mod;

  const libro = new ExcelJS.Workbook();
  libro.creator = 'EligeTuFuturo';
  libro.created = new Date();

  hojaResumen(libro, d);
  hojaColegios(libro, d);
  hojaMeses(libro, d);
  hojaRanking(libro, 'Carreras', d.mas_guardadas, 'Carrera', 'Institución',
    'Las carreras que más guardaron los estudiantes de toda la plataforma. Guardar pesa más que mirar: es lo más cercano a "esto quiero estudiar".');
  hojaRanking(libro, 'Áreas', d.areas, 'Área', '',
    'Hacia dónde se inclina el conjunto de los estudiantes, contando las carreras que guardaron.');
  hojaRanking(libro, 'Instituciones', d.instituciones, 'Institución', '',
    'Qué instituciones de educación superior se llevan los favoritos. Es la cifra que sirve para conversar con ellas.');
  hojaRanking(libro, 'Búsquedas', d.mas_buscado, 'Texto buscado', '',
    'Lo que escriben en el buscador. Si algo se busca mucho y no aparece en el catálogo, conviene revisarlo.');

  const buffer = await libro.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo(d);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/* ======================== Hoja 1 · Resumen ======================== */

function hojaResumen(libro: any, d: InteresGeneral): void {
  const hoja = libro.addWorksheet('Resumen', {
    views: [{ showGridLines: false }],
    pageSetup: {
      orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
  });

  hoja.columns = [
    { width: 2 }, { width: 9 }, { width: 44 }, { width: 34 }, { width: 13 }, { width: 13 },
  ];

  hoja.getRow(1).height = 10;

  hoja.mergeCells('B2:F2');
  const titulo = hoja.getCell('B2');
  titulo.value = 'Interés de los estudiantes';
  titulo.font = fuente({ size: 20, bold: true, color: { argb: MARINO } });
  titulo.alignment = { vertical: 'middle' };
  hoja.getRow(2).height = 32;

  hoja.mergeCells('B3:F3');
  const sub = hoja.getCell('B3');
  sub.value = `Todas las cuentas registradas  ·  ${textoPeriodo(d)}`;
  sub.font = fuente({ size: 12, color: { argb: SUAVE } });
  sub.alignment = { vertical: 'middle' };
  hoja.getRow(3).height = 20;

  hoja.getRow(4).height = 5;
  COLUMNAS.forEach((c) => (hoja.getCell(`${c}4`).fill = relleno(ACENTO)));

  hoja.mergeCells('B5:F5');
  const firma = hoja.getCell('B5');
  firma.value = `Administración de EligeTuFuturo: ${ADMINISTRACION}`;
  firma.font = fuente({ size: 10, color: { argb: MARINO } });
  firma.alignment = { vertical: 'middle' };
  hoja.getRow(5).height = 18;

  hoja.mergeCells('B6:F6');
  const nota = hoja.getCell('B6');
  nota.value =
    'Cifras del conjunto. El informe no contiene ningún dato personal: ni nombres de ' +
    'estudiantes, ni RUT, ni correos, ni qué miró cada uno.';
  nota.font = fuente({ size: 9, italic: true, color: { argb: SUAVE } });
  nota.alignment = { vertical: 'middle', wrapText: true };
  hoja.getRow(6).height = 24;

  let fila = 8;

  // ---- Las cuentas ----
  fila = tituloSeccion(hoja, fila, 'Las cuentas');
  const sinColegio = Math.max(d.estudiantes - d.estudiantes_vinculados, 0);

  fila = cifras(hoja, fila, [
    ['Estudiantes registrados', d.estudiantes],
    ['De ellos, vinculados a un colegio', d.estudiantes_vinculados],
    ['Sin colegio vinculado', sinColegio],
    ['Activos en el período', d.estudiantes_activos],
    ['Colegios con plan activo', d.colegios_con_plan],
  ]);

  fila += 1;

  // ---- Lo que hicieron ----
  fila = tituloSeccion(hoja, fila, 'Lo que hicieron');
  fila = cifras(hoja, fila, [
    ['Carreras abiertas', d.vistas],
    ['Carreras guardadas en favoritos', d.favoritos],
    ['Búsquedas', d.busquedas],
    ['Visitas a sitios de admisión', d.clics_admision],
  ]);

  fila += 1;

  // De mirar a decidir: dos tasas que resumen el embudo. Se calculan
  // aquí y no en la base porque son división de cifras que ya vienen.
  fila = tituloSeccion(hoja, fila, 'De mirar a decidir');
  fila = proporciones(hoja, fila, [
    ['Guardan lo que abren', d.favoritos, d.vistas,
      'De cada cien carreras abiertas, cuántas terminan guardadas.'],
    ['Van al sitio de admisión', d.clics_admision, d.vistas,
      'De cada cien carreras abiertas, cuántas llevan a postular.'],
    ['Estudiantes que usan la app', d.estudiantes_activos, d.estudiantes,
      'De los registrados, cuántos hicieron algo en el período.'],
  ]);

  fila += 1;
  fila = tabla(hoja, fila, 'Las áreas que más los atraen', 'Área', '', d.areas, 10);
  fila = tabla(hoja, fila, 'Las carreras que más guardaron', 'Carrera', 'Institución', d.mas_guardadas, 10);
  tabla(hoja, fila, 'Dónde quieren estudiar', 'Institución', '', d.instituciones, 10);
}

function cifras(hoja: any, fila: number, datos: [string, number][]): number {
  datos.forEach(([texto, valor], i) => {
    const ultima = i === datos.length - 1;

    hoja.mergeCells(`B${fila}:D${fila}`);
    const etiqueta = hoja.getCell(`B${fila}`);
    etiqueta.value = texto;
    etiqueta.font = fuente({ size: 11.5 });
    etiqueta.alignment = { vertical: 'middle', indent: 1 };

    hoja.mergeCells(`E${fila}:F${fila}`);
    const cifra = hoja.getCell(`E${fila}`);
    cifra.value = valor;
    cifra.numFmt = '#,##0';
    cifra.font = fuente({ size: 13, bold: true, color: { argb: MARINO } });
    cifra.alignment = { horizontal: 'right', vertical: 'middle', indent: 1 };

    COLUMNAS.forEach((c) => {
      hoja.getCell(`${c}${fila}`).border = ultima ? { bottom: lineaMarino } : { bottom: lineaFina };
    });
    hoja.getRow(fila).height = 22;
    fila++;
  });

  return fila + 1;
}

/** Tres tasas con su explicación: el numerador no se entiende solo. */
function proporciones(
  hoja: any, fila: number, datos: [string, number, number, string][]
): number {
  datos.forEach(([texto, arriba, abajo, explicacion], i) => {
    const ultima = i === datos.length - 1;

    hoja.mergeCells(`B${fila}:C${fila}`);
    const etiqueta = hoja.getCell(`B${fila}`);
    etiqueta.value = texto;
    etiqueta.font = fuente({ size: 11.5, bold: true });
    etiqueta.alignment = { vertical: 'middle', indent: 1 };

    const detalle = hoja.getCell(`D${fila}`);
    detalle.value = explicacion;
    detalle.font = fuente({ size: 9.5, color: { argb: SUAVE } });
    detalle.alignment = { vertical: 'middle', wrapText: true };

    const tasa = hoja.getCell(`E${fila}`);
    // Sin denominador no hay tasa: se deja el guion en vez de un 0%,
    // que se leería como "nadie lo hace" y es otra cosa.
    if (abajo > 0) {
      tasa.value = arriba / abajo;
      tasa.numFmt = '0.0%';
    } else {
      tasa.value = '—';
    }
    tasa.font = fuente({ size: 13, bold: true, color: { argb: MARINO } });
    tasa.alignment = { horizontal: 'right', vertical: 'middle', indent: 1 };

    const crudo = hoja.getCell(`F${fila}`);
    crudo.value = abajo > 0 ? `${arriba} de ${abajo}` : 'sin datos';
    crudo.font = fuente({ size: 9.5, color: { argb: SUAVE } });
    crudo.alignment = { horizontal: 'right', vertical: 'middle', indent: 1 };

    COLUMNAS.forEach((c) => {
      hoja.getCell(`${c}${fila}`).border = ultima ? { bottom: lineaMarino } : { bottom: lineaFina };
    });
    hoja.getRow(fila).height = 26;
    fila++;
  });

  return fila + 1;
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

function tabla(
  hoja: any, fila: number, titulo: string, colNombre: string, colDetalle: string,
  datos: FilaInteres[], tope: number
): number {
  const unaColumna = !colDetalle;
  const alinear: ('left' | 'center' | 'right')[] = ['center', 'left', 'left', 'center', 'right'];

  fila = tituloSeccion(hoja, fila, titulo);

  ['#', colNombre, colDetalle, 'Veces', '% del total'].forEach((t, i) => {
    const c = hoja.getCell(`${COLUMNAS[i]}${fila}`);
    c.value = t;
    c.font = fuente({ size: 10, bold: true, color: { argb: MARINO } });
    c.fill = relleno(CABECERA);
    c.border = { bottom: lineaMarino };
    c.alignment = { vertical: 'middle', horizontal: alinear[i], indent: alinear[i] === 'left' ? 1 : 0 };
  });
  if (unaColumna) hoja.mergeCells(`C${fila}:D${fila}`);
  hoja.getRow(fila).height = 22;
  fila++;

  const filas = (datos ?? []).slice(0, tope);
  const total = (datos ?? []).reduce((s, x) => s + x.veces, 0) || 1;

  if (!filas.length) {
    hoja.mergeCells(`B${fila}:F${fila}`);
    const c = hoja.getCell(`B${fila}`);
    c.value = 'Sin registros en este período.';
    c.font = fuente({ italic: true, color: { argb: SUAVE } });
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    hoja.getRow(fila).height = 22;
    return fila + 3;
  }

  filas.forEach((d, i) => {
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
      c.alignment = {
        vertical: 'middle', wrapText: j === 1 || j === 2,
        horizontal: alinear[j], indent: alinear[j] === 'left' || j === 4 ? 1 : 0,
      };
      if (j === 4) c.numFmt = '0%';
    });

    if (unaColumna) hoja.mergeCells(`C${fila}:D${fila}`);
    hoja.getRow(fila).height = 20;
    fila++;
  });

  return fila + 2;
}

/* ===================== Hoja 2 · Colegios ===================== */

/**
 * La comparación entre colegios.
 *
 * Es la hoja que define este informe: ningún colegio puede verla, por
 * diseño. Responde quién usa lo que paga.
 */
function hojaColegios(libro: any, d: InteresGeneral): void {
  const hoja = libro.addWorksheet('Colegios', {
    views: [{ showGridLines: false, state: 'frozen', ySplit: 5 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const cols = [
    { titulo: '#', ancho: 5, alinear: 'center' as const },
    { titulo: 'Colegio', ancho: 38, alinear: 'left' as const },
    { titulo: 'Plan', ancho: 18, alinear: 'left' as const },
    { titulo: 'Estado', ancho: 11, alinear: 'center' as const },
    { titulo: 'Vence', ancho: 13, alinear: 'center' as const },
    { titulo: 'Estudiantes', ancho: 12, alinear: 'right' as const },
    { titulo: 'Activos', ancho: 10, alinear: 'right' as const },
    { titulo: '% activos', ancho: 11, alinear: 'right' as const },
    { titulo: 'Carreras guardadas', ancho: 17, alinear: 'right' as const },
  ];

  hoja.columns = [{ width: 2 }, ...cols.map((c) => ({ width: c.ancho }))];
  hoja.getRow(1).height = 10;

  hoja.mergeCells(2, 2, 2, cols.length + 1);
  const titulo = hoja.getCell(2, 2);
  titulo.value = 'Los colegios, uno al lado del otro';
  titulo.font = fuente({ size: 16, bold: true, color: { argb: MARINO } });
  titulo.alignment = { vertical: 'middle' };
  hoja.getRow(2).height = 26;

  hoja.mergeCells(3, 2, 3, cols.length + 1);
  const intro = hoja.getCell(3, 2);
  intro.value =
    'Cuántos estudiantes vinculó cada colegio y cuántos de ellos usan la aplicación. ' +
    'Un colegio con muchos estudiantes y pocos activos es el que conviene llamar antes de que toque renovar.';
  intro.font = fuente({ size: 9.5, italic: true, color: { argb: SUAVE } });
  intro.alignment = { vertical: 'middle', wrapText: true };
  hoja.getRow(3).height = 24;

  hoja.getRow(4).height = 8;

  const filaCabecera = 5;
  cols.forEach((col, i) => {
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

  const datos = d.colegios ?? [];

  if (!datos.length) {
    hoja.mergeCells(6, 2, 6, cols.length + 1);
    const c = hoja.getCell(6, 2);
    c.value = 'Todavía no hay colegios con plan.';
    c.font = fuente({ italic: true, color: { argb: SUAVE } });
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    hoja.getRow(6).height = 24;
    return;
  }

  datos.forEach((g: ColegioInteres, i: number) => {
    const fila = filaCabecera + 1 + i;
    const vence = aFecha(g.vence);

    const valores: (string | number)[] = [
      i + 1,
      g.nombre || '—',
      g.plan || '—',
      g.estado === 'activo' ? 'Activo' : g.estado === 'vencido' ? 'Vencido' : 'Inactivo',
      vence ? `${dosDigitos(vence.getDate())}-${dosDigitos(vence.getMonth() + 1)}-${vence.getFullYear()}` : '—',
      g.estudiantes,
      g.activos,
      g.estudiantes > 0 ? g.activos / g.estudiantes : '—',
      g.guardadas,
    ];

    cols.forEach((col, j) => {
      const c = hoja.getCell(fila, j + 2);
      c.value = valores[j];
      c.border = { bottom: lineaFina };
      c.fill = relleno(i % 2 ? CEBRA : BLANCO);

      c.font = fuente({
        bold: j === 1,
        color: { argb: j === 3 && g.estado !== 'activo' ? APAGADO : TEXTO },
      });
      c.alignment = {
        vertical: 'middle', wrapText: j === 1,
        horizontal: col.alinear, indent: col.alinear === 'center' ? 0 : 1,
      };

      if (j === 5 || j === 6 || j === 8) c.numFmt = '#,##0';
      if (j === 7 && g.estudiantes > 0) c.numFmt = '0%';
    });

    hoja.getRow(fila).height = 20;
  });

  hoja.autoFilter = {
    from: { row: filaCabecera, column: 2 },
    to: { row: filaCabecera + datos.length, column: cols.length + 1 },
  };
}

/* ===================== Hoja 3 · Mes a mes ===================== */

function hojaMeses(libro: any, d: InteresGeneral): void {
  const hoja = libro.addWorksheet('Mes a mes', {
    views: [{ showGridLines: false }],
    pageSetup: { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const cols = [
    { titulo: 'Mes', ancho: 20, alinear: 'left' as const },
    { titulo: 'Carreras abiertas', ancho: 16, alinear: 'right' as const },
    { titulo: 'Guardadas', ancho: 13, alinear: 'right' as const },
    { titulo: 'Búsquedas', ancho: 13, alinear: 'right' as const },
    { titulo: 'A admisión', ancho: 13, alinear: 'right' as const },
  ];

  hoja.columns = [{ width: 2 }, ...cols.map((c) => ({ width: c.ancho }))];
  hoja.getRow(1).height = 10;

  hoja.mergeCells(2, 2, 2, cols.length + 1);
  const titulo = hoja.getCell(2, 2);
  titulo.value = 'Cómo ha ido mes a mes';
  titulo.font = fuente({ size: 16, bold: true, color: { argb: MARINO } });
  titulo.alignment = { vertical: 'middle' };
  hoja.getRow(2).height = 26;

  hoja.mergeCells(3, 2, 3, cols.length + 1);
  const intro = hoja.getCell(3, 2);
  intro.value =
    'Un mes por fila, del más antiguo al más reciente. Los meses sin ninguna actividad no aparecen.';
  intro.font = fuente({ size: 9.5, italic: true, color: { argb: SUAVE } });
  intro.alignment = { vertical: 'middle', wrapText: true };
  hoja.getRow(3).height = 20;

  hoja.getRow(4).height = 8;

  const filaCabecera = 5;
  cols.forEach((col, i) => {
    const c = hoja.getCell(filaCabecera, i + 2);
    c.value = col.titulo;
    c.font = fuente({ size: 10, bold: true, color: { argb: MARINO } });
    c.fill = relleno(CABECERA);
    c.border = { bottom: lineaMarino };
    // En esta hoja no hay columnas centradas, así que todas llevan
    // sangría: el texto pegado al borde de la celda se lee mal.
    c.alignment = { vertical: 'middle', horizontal: col.alinear, wrapText: true, indent: 1 };
  });
  hoja.getRow(filaCabecera).height = 26;

  const datos = d.por_mes ?? [];

  if (!datos.length) {
    hoja.mergeCells(6, 2, 6, cols.length + 1);
    const c = hoja.getCell(6, 2);
    c.value = 'Todavía no hay actividad registrada.';
    c.font = fuente({ italic: true, color: { argb: SUAVE } });
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    hoja.getRow(6).height = 24;
    return;
  }

  datos.forEach((m, i) => {
    const fila = filaCabecera + 1 + i;
    const valores: (string | number)[] = [
      mesLargo(m.mes), m.vistas, m.favoritos, m.busquedas, m.clics,
    ];

    cols.forEach((col, j) => {
      const c = hoja.getCell(fila, j + 2);
      c.value = valores[j];
      c.border = { bottom: lineaFina };
      c.fill = relleno(i % 2 ? CEBRA : BLANCO);
      c.font = fuente({ bold: j === 0 });
      c.alignment = { vertical: 'middle', horizontal: col.alinear, indent: 1 };
      if (j > 0) c.numFmt = '#,##0';
    });

    hoja.getRow(fila).height = 20;
  });

  // La fila del total cierra la tabla, con línea gruesa.
  const filaTotal = filaCabecera + 1 + datos.length;
  const suma = (campo: keyof typeof datos[0]) =>
    datos.reduce((t, m) => t + (Number(m[campo]) || 0), 0);

  const totales: (string | number)[] = [
    'Total', suma('vistas'), suma('favoritos'), suma('busquedas'), suma('clics'),
  ];

  cols.forEach((col, j) => {
    const c = hoja.getCell(filaTotal, j + 2);
    c.value = totales[j];
    c.border = { top: lineaMarino };
    c.font = fuente({ size: 11.5, bold: true, color: { argb: MARINO } });
    c.alignment = { vertical: 'middle', horizontal: col.alinear, indent: 1 };
    if (j > 0) c.numFmt = '#,##0';
  });
  hoja.getRow(filaTotal).height = 24;
}

/* ================= Hojas 4+ · Un ranking cada una ================= */

function hojaRanking(
  libro: any, nombre: string, datos: FilaInteres[],
  colNombre: string, colDetalle: string, explicacion: string
): void {
  const hoja = libro.addWorksheet(nombre, {
    views: [{ showGridLines: false }],
    pageSetup: { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  hoja.columns = [
    { width: 2 }, { width: 9 }, { width: 46 }, { width: 36 }, { width: 12 }, { width: 13 },
  ];

  hoja.getRow(1).height = 10;
  hoja.mergeCells('B2:F2');
  const intro = hoja.getCell('B2');
  intro.value = explicacion;
  intro.font = fuente({ size: 10.5, color: { argb: SUAVE }, italic: true });
  intro.alignment = { vertical: 'middle', wrapText: true };
  hoja.getRow(2).height = 32;

  tabla(hoja, 4, nombre, colNombre, colDetalle, datos, 50);
}
