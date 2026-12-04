/* ============================================================
 * K+AIR · Test propio — El extractor de remisiones del 3.1.6 (📦1164)
 * ============================================================
 * El owner pegó una captura del submódulo 3.1.6 (Nueva Remisión): al elegir el
 * PDF "DUQUE OROZCO HANS RAQUEL.pdf" (concepto médico ocupacional de Comfamiliar
 * Atlántico) la app respondía
 *   "Error en la extracción: Los datos extraídos no son válidos. Verifique el PDF."
 * y el proceso de remisión no podía continuar.
 *
 * LA CAUSA: ese PDF viene en una tabla de dos columnas, así que el rótulo y el
 * valor caen en renglones distintos — "FECHA DE ATENCIÓN" en un renglón y
 * "24/11/2026" dos renglones más abajo. Los extractores buscaban "rótulo: valor"
 * PEGADOS, de modo que la fecha de atención salía vacía y validateCriticalData()
 * rechazaba el PDF entero. No era un PDF ilegible: era un formato que el
 * extractor no sabía leer.
 *
 * Este test corre el CÓDIGO REAL (utils/remisionUtils.js) contra el texto real
 * del PDF que falló, y comprueba:
 *
 *   A. El PDF se detecta con su propio formato (no cae en el genérico).
 *   B. La validación crítica pasa (la cédula y la fecha de atención).
 *   C. Todos los campos salen bien: nombre, cargo, tipo de evaluación,
 *      concepto médico, SVE, estado civil, empleador, fecha de nacimiento...
 *   D. El extractor específico lee el PDF aunque se le llame directo.
 *   E. El genérico (el respaldo) también tolera el rótulo separado.
 *   F. El error de la app dice QUÉ campo falta, no solo "no son válidos".
 *   G. MORDIDAS: cada defecto tiene que poner el test en rojo. Las mutaciones
 *      se hacen EN MEMORIA (una copia): el archivo del repo no se toca.
 *
 * Correr con: node main/test-remisiones-extractor-1164.js
 * ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const F_UTIL = path.join(ROOT, 'utils', 'remisionUtils.js');
const F_MAIN = path.join(ROOT, 'main.js');

/* El texto REAL del PDF que falló (lo que devuelve el lector de PDF).
   Lo arma el generador %TEMP%\ka-gen-test-1164.js con el texto extraído. */
const TEXTO_PDF = [
  "",
  "COMFAMILIAR ATLANTICO",
  "",
  "ORDEN Nº",
  "",
  "1199475",
  "",
  "Nit: 890101994 Código De Habilitación: 080010134601",
  "",
  "FECHA DE ATENCIÓN",
  "",
  "Dirección: Calle 47 N 43-57 Teléfono: 6053855000-6053966590-Op 6",
  "",
  "24/11/2026",
  "",
  "Email: ips@comfamiliar.com.co",
  "CONCEPTO MÉDICO OCUPACIONAL",
  "",
  "TIPO DE EVALUACIÓN REALIZADA",
  "",
  "X Ingreso Periódica programada Cambio de ocupación Retorno laboral Post incapacidad Egreso Seguimiento",
  "",
  "Departamento de la evaluación: ATLÁNTICO Ciudad de la evaluación: BARRANQUILLA Cargo: MESERO",
  "",
  "1. DATOS DEL PACIENTE",
  "PACIENTE: DUQUE OROZCO HANS RAQUEL DOCUMENTO: CC 1002014656",
  "",
  "FECHA DE NAC: 22/05/1999 EDAD: 27 Años 6 Meses GENERO: Masculino",
  "",
  "ESTADO CIVIL: SOLTERO ETNIA: Mestizo DISCAPACITADO: No",
  "FOTO",
  "",
  "DIRECCIÓN: CARRERA 1C 2 76 BARRIO: LA ROSITA",
  "MUNICIPIO: PUERTO",
  "",
  "DEPARTAMENTO: ATLÁNTICO ",
  "MOVIL:",
  "COLOMBIA",
  "OCUPACIÓN: Meseros, taberneros y afines",
  "",
  "EPS: SANITAS AFP (pensiones): PORVENIR ARL: COLMENA",
  "",
  "2. DATOS DEL EMPLEADOR",
  "Empleador: ASEPLUS CARIBE S.A.S NIT: 900829731",
  "",
  "Actividad económica:",
  "Empresa usuaria (en misión): NIT:",
  "3. EXÁMENES REALIZADOS",
  "",
  "EXAMEN MEDICO OSTEOMUSCULAR DE INGRESO, VISIOMETRIA",
  "",
  "R.AUDIOMETRÍA: R.VISIOMETRÍA: ",
  "R.ESPIROMETRÍA: R.ELECTROCARDIOGRAFÍA:",
  "",
  "PATOLOGIA DE REFRACCION",
  "NO CORREGIDA",
  "",
  "4. RECOMENDACIONES LABORALES",
  "",
  "PROMOVER HÁBITOS DE VIDA SALUDABLES Y ACTIVIDADES DE PREVENCIÓN DE RIESGOS LABORALES., * GARANTIZAR EL",
  "CUMPLIMIENTO DE LAS NORMAS DE SEGURIDAD Y SALUD EN EL TRABAJO (SG-SST)., * SUMINISTRAR Y VERIFICAR EL USO",
  "ADECUADO DE LOS ELEMENTOS DE PROTECCIÓN PERSONAL, SEGÚN LOS RIESGOS DEL CARGO., * REALIZAR SEGUIMIENTO",
  "A LAS CONDICIONES DE SALUD DEL TRABAJADOR DE ACUERDO CON EL PROGRAMA DE VIGILANCIA EPIDEMIOLÓGICA",
  "APLICABLE.",
  "",
  "Comenta inmediatamente cualquier cambio con su estado de salud. Uso de elementos de protección personal durante la jornada laboral según el cargo ,",
  "funciones y de acuerdo a normatividad vigente y los requerimientos del trabajo. Pausas activas durante la jornada con cambio de posición. Manejo de",
  "mecánica corporal e higiene postural dentro y fuera del trabajo.",
  "",
  "MANEJO EPS/ARL: SEGUIMIENTO POR OPTOMETRIA POR SU",
  "",
  "INCLUIR SVE:",
  "EPS PARA CORRECCIÓN VISUAL PARA LABORAL",
  "6. CONCEPTO MÉDICO OCUPACIONAL",
  "Concepto Médico: Sin restricciones para el cargo",
  "",
  "VIRGINIA ANGELINA CAICEDO MELO Firma Paciente Huella Trabajador",
  "",
  "SALUD OCUPACIONAL DUQUE OROZCO HANS RAQUEL",
  "CC 22732728 | Registro: 19905 CC 1002014656",
  "Licencia SST: 2952 Recibí copia del concepto médico ocupacional",
  "",
  "Página 1 de 1",
  "",
  ""
].join('\n');

/* ── Utilidades ─────────────────────────────────────────────────────────── */

function contar(src, txt) { return src.split(txt).length - 1; }

// Cambia un texto que debe aparecer EXACTAMENTE una vez.
function mutar(texto, de, a) {
  const n = contar(texto, de);
  if (n !== 1) throw new Error('el ancla de la mordida aparece ' + n + ' veces: ' + JSON.stringify(de.slice(0, 70)));
  const salida = texto.split(de).join(a);
  if (salida === texto) throw new Error('la mordida no cambio nada: ' + JSON.stringify(de.slice(0, 70)));
  return salida;
}

// Carga el archivo REAL del extractor en una caja de arena: así las mutaciones
// se pueden correr sin tocar el archivo del repo.
function cargarClase(src) {
  const sandbox = {
    module: { exports: {} },
    exports: {},
    require: function (n) {
      if (n === 'path') return require('path');
      if (n === 'fs') return require('fs');
      if (n === 'xlsx') return {};          // solo se usa al escribir el control
      if (n === './pdfjs-shim') return {};  // solo se usa al leer el PDF
      return require(n);
    },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    __filename: 'remisionUtils.js',
    __dirname: path.dirname(F_UTIL)
  };
  sandbox.exports = sandbox.module.exports;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(src, ctx, { filename: 'remisionUtils.js' });
  return sandbox.module.exports;
}

function instancia(src) { return new (cargarClase(src))(); }

// Corre el extractor real sobre el texto del PDF.
function correr(src, texto) {
  const ru = instancia(src);
  const limpio = ru._preprocessText(texto);
  return {
    ru: ru,
    formato: ru._detectFormat(limpio),
    datos: ru.extractDataFromText(texto),
    especifico: ru._extractFormatoConceptoOcupacional(limpio),
    generico: ru._extractFormatoGenerico(limpio)
  };
}

/* ── Los checks ─────────────────────────────────────────────────────────── */

function evaluar(f) {
  const c = [];
  const ok = (n, cond, extra) => c.push({ name: n, ok: !!cond, extra: extra });

  let r = null, error = null;
  try {
    r = correr(f.util, TEXTO_PDF);
  } catch (e) {
    error = e;
  }
  ok('A0 el extractor real corre sobre el texto del PDF', !!r, error ? error.message : '');
  if (!r) return c;

  const d = r.datos;

  /* ── A. El PDF tiene su propio formato ── */
  ok('A1 el PDF se detecta con el formato de concepto ocupacional',
     r.formato === 'formato_concepto_ocupacional', 'detectado: ' + r.formato);
  ok('A2 el PDF NO cae en el respaldo genérico', r.formato !== 'formato_generico', 'detectado: ' + r.formato);

  /* ── B. La validación que rechazaba el PDF ── */
  ok('B1 la validación crítica pasa (cedula + fecha de atención)',
     r.ru.validateCriticalData(d) === true);
  ok('B2 no falta ningún campo crítico',
     r.ru.camposCriticosFaltantes(d).length === 0,
     'faltan: ' + r.ru.camposCriticosFaltantes(d).join(', '));
  ok('B3 la cédula se lee', d['No. Identificación'] === '1002014656', d['No. Identificación']);
  ok('B4 la fecha de atención se lee (venía en otro renglón)',
     d['Fecha de Atención'] === '2026/11/24', d['Fecha de Atención']);

  /* ── C. Los campos que antes salían mal ── */
  ok('C1 el nombre se lee', d['Nombre Completo'] === 'DUQUE OROZCO HANS RAQUEL', d['Nombre Completo']);
  ok('C2 el cargo se lee', d['Cargo'] === 'MESERO', d['Cargo']);
  ok('C3 el tipo de evaluación se lee de la casilla marcada',
     d['Evaluación Ocupacional'] === 'INGRESO', d['Evaluación Ocupacional']);
  ok('C4 el concepto médico se lee (el rótulo va con tilde)',
     d['Concepto Medico'] === 'SIN RESTRICCIONES PARA EL CARGO', d['Concepto Medico']);
  ok('C5 el SVE se lee (el valor venía en el renglón siguiente)',
     d['Incluir SVE'] === 'EPS PARA CORRECCIÓN VISUAL PARA LABORAL', d['Incluir SVE']);
  ok('C6 el estado civil no se come el resto del renglón',
     d['Estado civil'] === 'SOLTERO', d['Estado civil']);
  ok('C7 la afiliación es el empleador (no el encabezado del PDF)',
     d['Afiliación'] === 'ASEPLUS CARIBE S.A.S', d['Afiliación']);
  ok('C8 la fecha de nacimiento se lee', d['Fecha Nac'] === '1999/05/22', d['Fecha Nac']);
  ok('C9 la edad se lee', d['Edad'] === '27', d['Edad']);
  ok('C10 el sexo se lee', d['Sexo'] === 'MASCULINO', d['Sexo']);
  ok('C11 las recomendaciones laborales se leen',
     /^PROMOVER/.test(d['Recomendaciones Laborales'] || ''), (d['Recomendaciones Laborales'] || '').slice(0, 40));
  ok('C12 los exámenes realizados se leen',
     /OSTEOMUSCULAR/.test(d['Exámenes realizados'] || ''), (d['Exámenes realizados'] || '').slice(0, 40));
  ok('C13 lo que el PDF no dice queda como NINGUNO (no se inventa)',
     d['Restricciones Laborales'] === 'NINGUNO' &&
     d['Concepto Altura'] === 'NINGUNO' &&
     d['Concepto Manipulación Alimento'] === 'NINGUNO' &&
     d['Motivo de Restricción'] === 'NINGUNO',
     d['Restricciones Laborales'] + ' / ' + d['Concepto Altura']);
  ok('C14 no queda ningún campo crítico vacío', !!d['Fecha de Atención'] && !!d['No. Identificación']);

  /* ── D. El extractor específico, llamado directo ── */
  ok('D1 el extractor específico lee la fecha sin pegarse al rótulo',
     r.especifico['Fecha de Atención'] === '2026/11/24', r.especifico['Fecha de Atención']);
  ok('D2 el extractor específico lee el cargo', r.especifico['Cargo'] === 'MESERO', r.especifico['Cargo']);
  ok('D3 el extractor específico lee el concepto',
     r.especifico['Concepto Medico'] === 'SIN RESTRICCIONES PARA EL CARGO', r.especifico['Concepto Medico']);

  /* ── E. El respaldo genérico también tolera el rótulo separado ── */
  ok('E1 el genérico lee la fecha de atención', r.generico['Fecha de Atención'] === '2026/11/24', r.generico['Fecha de Atención']);
  ok('E2 el genérico lee el cargo', r.generico['Cargo'] === 'MESERO', r.generico['Cargo']);
  ok('E3 el genérico lee el concepto médico', r.generico['Concepto Medico'] === 'SIN RESTRICCIONES PARA EL CARGO', r.generico['Concepto Medico']);
  ok('E4 el genérico lee el tipo de evaluación', r.generico['Evaluación Ocupacional'] === 'INGRESO', r.generico['Evaluación Ocupacional']);

  /* ── F. El error dice qué falta ── */
  ok('F1 la app usa el listado de campos faltantes', /camposCriticosFaltantes\(extractedData\)/.test(f.main));
  ok('F2 el error nombra el campo que falta',
     /faltan\.length \? ': falta '/.test(f.main) && /faltan\.join\(' y '\)/.test(f.main));
  ok('F3 el mensaje sigue diciendo que revise el PDF',
     /Verifique el PDF/.test(f.main));

  return c;
}

/* ── Arranque ───────────────────────────────────────────────────────────── */

(async function () {
  const base = {
    util: fs.readFileSync(F_UTIL, 'utf8').replace(/\r\n/g, '\n'),
    main: fs.readFileSync(F_MAIN, 'utf8')
  };

  const checks = evaluar(base);

  /* ── G: las mordidas ──────────────────────────────────────────────────── */
  const MORDIDAS = [
    {
      n: 'el PDF deja de detectarse con su propio formato',
      quieto: 'A1',
      aplicar: function (f) {
        f.util = mutar(f.util,
          "    if (/CONCEPTO\\s+M[EÉ]DICO\\s+OCUPACIONAL/i.test(text) && /ORDEN\\s*N[º°]/i.test(text)) {",
          "    if (false) {");
      }
    },
    {
      n: 'la fecha de atención se vuelve a leer pegada al rótulo',
      quieto: 'B4',
      aplicar: function (f) {
        f.util = mutar(f.util,
          '    if (resto.length > 400) resto = resto.slice(0, 400);',
          "    resto = resto.split('\\n')[0];");
      }
    },
    {
      n: 'el concepto médico se vuelve a buscar sin tilde',
      quieto: 'C4',
      aplicar: function (f) {
        f.util = mutar(f.util,
          'const concepto = this._valorTrasRotulo(text, /Concepto\\s+M[eé]dico\\s*:/i, {',
          'const concepto = this._valorTrasRotulo(text, /Concepto\\s+Medico\\s*:/i, {');
      }
    },
    {
      n: 'la afiliación vuelve a tomar el encabezado del PDF',
      quieto: 'C7',
      aplicar: function (f) {
        f.util = mutar(f.util,
          'const mEmp = text.match(/Empleador\\s*:\\s*([^\\n]+?)(?=\\s+NIT\\s*:|$)/im);',
          'const mEmp = text.match(/Empleador\\s*:?\\s*(.+?)(?=\\s+NIT\\s*:|\\n|$)/i);');
      }
    },
    {
      n: 'el tipo de evaluación deja de leerse de las casillas',
      quieto: 'C3',
      aplicar: function (f) {
        f.util = mutar(f.util,
          '    const ventana = text.slice(m.index + m[0].length, m.index + m[0].length + 400);',
          "    const ventana = '';");
      }
    },
    {
      n: 'el cargo vuelve a buscar el fin de renglón sin la "m"',
      quieto: 'C2',
      aplicar: function (f) {
        f.util = mutar(f.util,
          'const mCargo = text.match(/Cargo\\s*:?\\s*([^\\n]*?)(?=\\s+[A-ZÁÉÍÓÚÑ]{3,}\\s*:|$)/im);',
          'const mCargo = text.match(/Cargo[:\\s]*([^:\\n]+?)(?=\\s*Fecha\\s*de|$)/i);');
      }
    },
    {
      n: 'el estado civil vuelve a comerse el renglón',
      quieto: 'C6',
      aplicar: function (f) {
        f.util = mutar(f.util,
          'const mEc = text.match(/ESTADO\\s*CIVIL\\s*:?\\s*(.*?)(?=\\s+[A-ZÁÉÍÓÚÑ]{3,}\\s*:|\\n|$)/i);',
          'const mEc = text.match(/ESTADO\\s*CIVIL\\s*:?\\s*(.*?)(?:\\n|$)/i);');
      }
    },
    {
      n: 'la app vuelve al error que no dice qué falta',
      quieto: 'F1',
      aplicar: function (f) {
        f.main = mutar(f.main,
          "      const faltan = remisionUtils.camposCriticosFaltantes(extractedData);",
          "      const faltan = [];");
      }
    }
  ];

  let mordidasVacias = 0, mordidasMuertas = 0;
  for (const m of MORDIDAS) {
    const copia = { util: base.util, main: base.main };
    try {
      m.aplicar(copia);
    } catch (e) {
      mordidasVacias++;
      console.log('FAIL MORDIDA VACÍA (' + m.n + '): ' + e.message);
      continue;
    }
    let ev;
    try {
      ev = evaluar(copia);
    } catch (e) {
      console.log('FAIL MORDIDA NO MUERDE (no se pudo evaluar: ' + m.n + '): ' + e.message);
      continue;
    }
    const fallen = ev.filter(x => !x.ok);
    const quietoOk = fallen.length > 0 &&
      fallen.some(x => m.quieto.split('/').some(q => x.name.indexOf(q) !== -1));
    if (quietoOk) mordidasMuertas++;
    else console.log('FAIL MORDIDA NO MUERDE: ' + m.n + ' (cayeron: ' + fallen.map(x => x.name).join(' | ') + ')');
  }
  checks.push({ name: 'G1 ninguna mordida quedó vacía', ok: mordidasVacias === 0, extra: 'vacías: ' + mordidasVacias });
  checks.push({ name: 'G2 las ' + MORDIDAS.length + ' mordidas ponen el test en rojo', ok: mordidasMuertas === MORDIDAS.length, extra: 'muertas: ' + mordidasMuertas + '/' + MORDIDAS.length });

  /* ── Salida ───────────────────────────────────────────────────────────── */
  let failed = 0;
  checks.forEach(function (x) {
    if (x.ok) console.log('[OK  ] ' + x.name);
    else { failed++; console.log('[FAIL] ' + x.name + (x.extra ? ' → ' + x.extra : '')); }
  });
  console.log('\n' + (checks.length - failed) + '/' + checks.length + ' checks OK');
  console.log('OK: ' + (checks.length - failed) + ' · FAIL: ' + failed);
  if (failed) { console.log('❌ ' + failed + ' checks FALLARON'); process.exit(1); }
  console.log('✅ El extractor del 3.1.6 lee el PDF de concepto médico ocupacional');
})();
