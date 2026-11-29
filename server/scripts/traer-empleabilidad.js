/**
 * Trae los ingresos por carrera desde mifuturo.cl.
 *
 * El buscador de carreras —de donde salió el catálogo— no publica
 * sueldos. Esos viven en otra sección del sitio, "Empleabilidad e
 * ingresos", que entrega sus datos institución por institución.
 *
 * Uso:
 *   node scripts/traer-empleabilidad.js [hasta]
 *
 * `hasta` es el último identificador de institución que se consulta.
 * Sin argumento llega hasta 300, que cubre de sobra las instituciones
 * de educación superior del país.
 *
 * Deja el resultado en scripts/empleabilidad.json. No toca la base de
 * datos: ese paso va aparte, una vez revisado lo que llegó.
 *
 * Va de a una consulta por vez, con una pausa entre cada una, para no
 * cargar el servidor del Mineduc.
 */

const fs = require('fs');
const path = require('path');

const ENDPOINT = 'https://www.mifuturo.cl/wp-admin/admin-ajax.php';
const HASTA = Number(process.argv[2]) || 300;
const PAUSA_MS = 350;
const SALIDA = path.join(__dirname, 'empleabilidad.json');

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Convierte el texto del ingreso en un número de pesos.
 *
 * El sitio lo entrega como rango escrito: "De $1 millón 900 mil a $2
 * millones". Se toma el punto medio del rango, y se guarda también el
 * texto original para poder revisarlo.
 */
function interpretarIngreso(texto) {
  const limpio = String(texto ?? '').toLowerCase();
  if (!limpio || limpio.includes('s/i') || limpio.includes('sin informaci')) return null;

  /*
   * Tres formas de escribir un monto, y el orden importa:
   *
   *   "$1 millón 900 mil"  millones, con miles opcionales
   *   "$800 mil"           solo miles
   *   "$1.850.000"         el número tal cual
   *
   * Si se prueba primero la forma suelta, "$800 mil" se lee como 800
   * pesos: el "mil" queda afuera del calce y el monto sale mil veces
   * más chico.
   */
  const re =
    /\$\s*([\d.]+)\s*(?:millones|mill[oó]n)(?:\s*([\d.]+)\s*mil)?|\$\s*([\d.]+)\s*mil|\$\s*([\d.]+)/g;

  const aEntero = (t) => Number(String(t).replace(/\./g, ''));
  const montos = [];

  let m;
  while ((m = re.exec(limpio)) !== null) {
    if (m[1] !== undefined) {
      let v = aEntero(m[1]) * 1e6;
      if (m[2] !== undefined) v += aEntero(m[2]) * 1000;
      montos.push(v);
    } else if (m[3] !== undefined) {
      montos.push(aEntero(m[3]) * 1000);
    } else if (m[4] !== undefined) {
      montos.push(aEntero(m[4]));
    }
  }

  if (!montos.length) return null;

  // "De X a Y" da el punto medio; "Sobre X" deja X.
  const suma = montos.reduce((s, x) => s + x, 0);
  return Math.round(suma / montos.length);
}

async function pedirInstitucion(id) {
  const cuerpo = new URLSearchParams({
    action: 'dcms_armado_tabla_empleabilidad',
    id: String(id),
  });

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'X-Requested-With': 'XMLHttpRequest',
      Referer: 'https://www.mifuturo.cl/empleabilidad-e-ingresos/',
      'User-Agent': 'Mozilla/5.0',
    },
    body: cuerpo,
  });

  if (!res.ok) return [];

  const texto = await res.text();
  try {
    const datos = JSON.parse(texto);
    return Array.isArray(datos) ? datos : [];
  } catch {
    return [];
  }
}

(async () => {
  console.log(`Consultando instituciones 1 a ${HASTA}…\n`);

  const filas = [];
  let conDatos = 0;

  for (let id = 1; id <= HASTA; id++) {
    let lote = [];

    try {
      lote = await pedirInstitucion(id);
    } catch (err) {
      console.log(`  id ${id}: falló (${err.message})`);
      await dormir(PAUSA_MS);
      continue;
    }

    if (lote.length) {
      conDatos++;
      const institucion = lote[0].nombre_institucion ?? '?';
      console.log(
        `  id ${String(id).padStart(3)}: ${String(lote.length).padStart(3)} carreras · ${institucion}`
      );

      for (const f of lote) {
        filas.push({
          institucion: f.nombre_institucion,
          carrera: f.carrera,
          acreditacion: f.acreditacion_ies,
          ingreso_texto: f.ingreso_promedio,
          ingreso: interpretarIngreso(f.ingreso_promedio),
          desercion: f.desercion,
          titulados: f.porcentaje_titulados,
          duracion_real_semestres: f.duracion_real_carrera_semestres,
        });
      }
    }

    await dormir(PAUSA_MS);
  }

  fs.writeFileSync(SALIDA, JSON.stringify(filas, null, 2), 'utf8');

  const conIngreso = filas.filter((f) => f.ingreso).length;
  const carreras = new Set(filas.map((f) => String(f.carrera).toUpperCase()));

  console.log('\n──────────────────────────────────────────');
  console.log(`  instituciones con datos : ${conDatos}`);
  console.log(`  filas obtenidas         : ${filas.length}`);
  console.log(`  con ingreso interpretado: ${conIngreso}`);
  console.log(`  carreras distintas      : ${carreras.size}`);
  console.log(`\n  guardado en: ${SALIDA}`);
})();
