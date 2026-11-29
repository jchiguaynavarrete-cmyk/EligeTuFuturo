/**
 * Cruza los ingresos bajados de mifuturo con el catálogo de carreras.
 *
 * Vuelve a interpretar el texto del ingreso con el lector corregido
 * —el archivo guarda el texto original, así que no hay que consultar
 * de nuevo el servidor— y agrupa por nombre de carrera.
 *
 * Uso:
 *   node scripts/cruzar-empleabilidad.js          solo informa
 *   node scripts/cruzar-empleabilidad.js --cargar escribe en Supabase
 *
 * Sin --cargar no toca nada: imprime cuántas carreras calzaron y
 * muestra ejemplos, para revisar antes de escribir.
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
const CARGAR = process.argv.includes('--cargar');

// El mismo lector del script que bajó los datos.
const fuente = fs.readFileSync(path.join(__dirname, 'traer-empleabilidad.js'), 'utf8');
const interpretarIngreso = new Function(
  fuente.slice(
    fuente.indexOf('function interpretarIngreso'),
    fuente.indexOf('async function pedirInstitucion')
  ) + '; return interpretarIngreso;'
)();

const pesos = (n) => '$' + Math.round(n).toLocaleString('es-CL');

/** Para comparar nombres: sin tildes, sin signos, en minúscula. */
const normalizar = (t) =>
  String(t ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

async function traerCarreras() {
  let todas = [];
  let desde = 0;

  for (;;) {
    const { data, error } = await db
      .from('carreras')
      .select('id, carrera, area_cineunesco')
      .eq('activa', true)
      .range(desde, desde + 999);

    if (error) throw error;
    todas = todas.concat(data);
    if (data.length < 1000) break;
    desde += 1000;
  }

  return todas;
}

(async () => {
  const filas = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'empleabilidad.json'), 'utf8')
  );

  // Reinterpretar y agrupar por carrera.
  const porCarrera = new Map();

  for (const f of filas) {
    const ingreso = interpretarIngreso(f.ingreso_texto);
    if (!ingreso) continue;

    const clave = normalizar(f.carrera);
    if (!clave) continue;

    const acc = porCarrera.get(clave) ?? { nombre: f.carrera, ingresos: [] };
    acc.ingresos.push(ingreso);
    porCarrera.set(clave, acc);
  }

  const ingresos = new Map(
    [...porCarrera.entries()].map(([clave, v]) => [
      clave,
      {
        nombre: v.nombre,
        ingreso: Math.round(v.ingresos.reduce((s, x) => s + x, 0) / v.ingresos.length),
        fuentes: v.ingresos.length,
      },
    ])
  );

  console.log('carreras con ingreso en mifuturo:', ingresos.size);

  const carreras = await traerCarreras();
  console.log('carreras activas en el catálogo:', carreras.length);

  const calces = [];
  const huerfanas = [];

  for (const c of carreras) {
    const dato = ingresos.get(normalizar(c.carrera));
    if (dato) calces.push({ id: c.id, carrera: c.carrera, ingreso: dato.ingreso });
    else huerfanas.push(c.carrera);
  }

  const distintasCalzadas = new Set(calces.map((c) => normalizar(c.carrera)));
  const distintasHuerfanas = new Set(huerfanas.map(normalizar));

  console.log('\n──────────── RESULTADO DEL CRUCE ────────────');
  console.log('  fichas que calzaron    :', calces.length, 'de', carreras.length);
  console.log('  nombres distintos      :', distintasCalzadas.size, 'calzados ·', distintasHuerfanas.size, 'sin dato');

  console.log('\n=== EJEMPLOS QUE CALZARON ===');
  const vistos = new Set();
  for (const c of calces) {
    const k = normalizar(c.carrera);
    if (vistos.has(k) || vistos.size >= 12) continue;
    vistos.add(k);
    console.log('  ' + pesos(c.ingreso).padStart(12) + '   ' + c.carrera.slice(0, 48));
  }

  console.log('\n=== EJEMPLOS SIN DATO ===');
  [...distintasHuerfanas].slice(0, 8).forEach((n) => console.log('  ' + n.slice(0, 56)));

  if (!CARGAR) {
    console.log('\n(solo informe · para escribir en la base: --cargar)');
    return;
  }

  console.log('\nEscribiendo en Supabase…');
  const LOTE = 200;
  let escritas = 0;

  for (let i = 0; i < calces.length; i += LOTE) {
    const tramo = calces.slice(i, i + LOTE);

    await Promise.all(
      tramo.map((c) =>
        db.from('carreras').update({ ingreso_mensual: c.ingreso }).eq('id', c.id)
      )
    );

    escritas += tramo.length;
    console.log('  ' + escritas + ' / ' + calces.length);
  }

  console.log('\nlisto:', escritas, 'fichas con ingreso');
})();
