/**
 * Nombre de la carrera tal como se muestra al estudiante.
 *
 * Muchas carreras técnicas vienen en la base sin decirlo en el nombre
 * ("ADMINISTRACION COMERCIAL", 5 semestres en un IP): parecían
 * profesionales. Si la base la marca como técnica (es_tecnico = '1') y
 * el nombre no lo dice, se antepone "TECNICO EN".
 *
 * Cuando el nombre ya es un oficio ("ANALISTA PROGRAMADOR", "PREPARADOR
 * FISICO") se antepone solo "TECNICO": "Técnico en Analista
 * Programador" no se entiende.
 *
 * Solo cambia lo que se muestra: el dato de la base y la búsqueda siguen
 * usando el nombre original.
 */

const OFICIOS = /^(ANALISTA|ASISTENTE|AUXILIAR|AYUDANTE|CONTADOR|DIBUJANTE|ENTRENADOR|GUIA|INSTRUCTOR|INTERPRETE|LABORATORISTA|MONITOR|OPERADOR|PERSONAL TRAINER|PREPARADOR|SECRETARI[AO])\b/;

export function nombreCarrera(c: { carrera?: string | null; es_tecnico?: string | null } | null | undefined): string {
  const nombre = String(c?.carrera ?? '').trim();
  if (!nombre || String(c?.es_tecnico) !== '1') return nombre;

  const sinTildes = nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase();

  // Ya lo dice: "TECNICO EN...", "TECNICO DE NIVEL SUPERIOR...", "TNS...".
  if (/TECNIC|\bTNS\b/.test(sinTildes)) return nombre;

  return OFICIOS.test(sinTildes) ? `TECNICO ${nombre}` : `TECNICO EN ${nombre}`;
}
