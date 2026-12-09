import { FilaInforme, InformeInstitucion } from './informe-institucion.service';
import { nombreBonito } from '../models/nombre-bonito.model';

/**
 * El informe de orientación de una institución, en Excel.
 *
 * Es el documento que un orientador imprime y lleva a un consejo de
 * profesores, o que un sostenedor adjunta cuando justifica la
 * renovación del plan. Por eso cuatro hojas y no una: cada una responde
 * una pregunta distinta.
 *
 * Mismo estilo que el reporte de interés —azul marino, acento verde
 * azulado, líneas finas— para que los dos se reconozcan como de la
 * misma aplicación.
 *
 * Igual que la función que lo alimenta, aquí no hay ningún dato
 * personal: ni un nombre de estudiante, ni un correo.
 */

const MARINO = 'FF1E3A5F';
const ACENTO = 'FF2A9D8F';
const TEXTO = 'FF1F2937';
const SUAVE = 'FF6B7280';
const CABECERA = 'FFEEF2F7';
const LINEA = 'FFE5E7EB';
const CEBRA = 'FFF9FAFB';
const BLANCO = 'FFFFFFFF';

const FUENTE = 'Calibri';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const COLUMNAS = ['B', 'C', 'D', 'E', 'F'];

function dosDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

function fecha(iso: string | null): string {
  if (!iso) return '—';
  const f = new Date(iso);
  if (isNaN(f.getTime())) return '—';
  return `${f.getDate()} de ${MESES[f.getMonth()]} de ${f.getFullYear()}`;
}

function relleno(argb: string) {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function fuente(extra: Record<string, unknown> = {}) {
  return { name: FUENTE, size: 10.5, color: { argb: TEXTO }, ...extra };
}

const lineaFina = { style: 'thin', color: { argb: LINEA } };
const lineaMarino = { style: 'medium', color: { argb: MARINO } };

function nombreArchivo(d: InformeInstitucion): string {
  const limpio = (d.institucion || 'institucion')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

  const f = new Date(d.hasta || Date.now());
  return `informe-orientacion-${limpio}-${f.getFullYear()}-${dosDigitos(f.getMonth() + 1)}.xlsx`;
}

export async function descargarInformeExcel(d: InformeInstitucion): Promise<void> {
  // La librería se carga recién ahora: pesa, y quien solo mira el panel
  // no tiene por qué descargarla.
  const mod: any = await import('exceljs');
  const ExcelJS = mod.default ?? mod;

  const libro = new ExcelJS.Workbook();
  libro.creator = 'EligeTuFuturo';
  libro.created = new Date();

  hojaResumen(libro, d);
  hojaTabla(libro, 'Carreras', d.mas_guardadas, 'Carrera', 'Institución',
    'Las carreras que más guardaron tus estudiantes. Guardar pesa más que mirar: es lo más cercano a "esto quiero estudiar".');
  hojaTabla(libro, 'Áreas', d.areas, 'Área', '',
    'Hacia dónde se inclina tu generación, contando las carreras guardadas.');
  hojaTabla(libro, 'Búsquedas', d.mas_buscado, 'Texto buscado', '',
    'Lo que escriben en el buscador. Si algo se busca mucho y no aparece, conviene revisarlo.');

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

function hojaResumen(libro: any, d: InformeInstitucion): void {
  const hoja = libro.addWorksheet('Resumen', {
    views: [{ showGridLines: false }],
    pageSetup: {
      orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
  });

  hoja.columns = [
    { width: 2 }, { width: 9 }, { width: 44 }, { width: 34 }, { width: 12 }, { width: 13 },
  ];

  hoja.getRow(1).height = 10;

  hoja.mergeCells('B2:F2');
  const titulo = hoja.getCell('B2');
  titulo.value = 'Informe de orientación';
  titulo.font = fuente({ size: 20, bold: true, color: { argb: MARINO } });
  titulo.alignment = { vertical: 'middle' };
  hoja.getRow(2).height = 32;

  hoja.mergeCells('B3:F3');
  const sub = hoja.getCell('B3');
  sub.value = `${d.institucion}  ·  del ${fecha(d.desde)} al ${fecha(d.hasta)}`;
  sub.font = fuente({ size: 12, color: { argb: SUAVE } });
  sub.alignment = { vertical: 'middle' };
  hoja.getRow(3).height = 20;

  hoja.getRow(4).height = 5;
  COLUMNAS.forEach((c) => (hoja.getCell(`${c}4`).fill = relleno(ACENTO)));

  hoja.mergeCells('B5:F5');
  const nota = hoja.getCell('B5');
  nota.value =
    'Cifras del conjunto de tus estudiantes. El informe no contiene ningún ' +
    'dato personal: ni nombres, ni RUT, ni correos, ni qué miró cada uno.';
  nota.font = fuente({ size: 9, italic: true, color: { argb: SUAVE } });
  nota.alignment = { vertical: 'middle', wrapText: true };
  hoja.getRow(5).height = 26;

  let fila = 7;

  fila = tituloSeccion(hoja, fila, 'Tus estudiantes');
  const cifras: [string, number][] = [
    ['Estudiantes vinculados al colegio', d.estudiantes],
    ['De ellos, activos en el período', d.estudiantes_activos],
    ['Carreras abiertas', d.vistas],
    ['Carreras guardadas en favoritos', d.favoritos],
    ['Búsquedas', d.busquedas],
    ['Visitas a sitios de admisión', d.clics_admision],
  ];

  cifras.forEach(([texto, valor], i) => {
    const ultima = i === cifras.length - 1;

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

  fila += 2;
  fila = tabla(hoja, fila, 'Las áreas que más los atraen', 'Área', '', d.areas, 10);
  fila = tabla(hoja, fila, 'Las carreras que más guardaron', 'Carrera', 'Institución', d.mas_guardadas, 10);
  tabla(hoja, fila, 'Dónde quieren estudiar', 'Institución', '', d.instituciones, 10);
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
  datos: FilaInforme[], tope: number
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

  const filas = datos.slice(0, tope);
  const total = datos.reduce((s, x) => s + x.veces, 0) || 1;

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

/** Una hoja dedicada a un solo ranking, con todas sus filas. */
function hojaTabla(
  libro: any, nombre: string, datos: FilaInforme[],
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

  // 200: lo que ahora devuelve la base. Antes el tope de aquí no
  // importaba, porque la función nunca mandaba más de 15 filas.
  tabla(hoja, 4, nombre, colNombre, colDetalle, datos, 200);
}
