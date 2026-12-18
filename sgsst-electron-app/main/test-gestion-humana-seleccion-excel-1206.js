// main/test-gestion-humana-seleccion-excel-1206.js
// 📦1206 · SELECCIÓN: el importador de la hoja mensual también lee Excel.
//
// -- Por que este test existe --
// El owner, probando la app con el archivo del cliente, dijo: "el archivo no
// solo es CSV, es xlxs". El importador era SOLO de texto CSV: el input
// aceptaba .csv y el puente parseaba el texto que llegaba.
//
// El arreglo NO cambia el importador: el Excel se convierte al MISMO texto CSV
// (en el proceso principal, con la librería xlsx que el repo ya traía) y ese
// texto se pone en el área de texto del modal, donde la persona lo revisa
// antes de importar. El importador sigue siendo el de siempre.
//
// El fixture de este test es una COPIA de la forma del archivo del cliente
// ("PROCESO DE SELECCION (7).xlsx"), sin sus datos:
//   · una hoja por mes (OCTUBRE, NOVIEMBRE, DICIEMBRE) y una hoja que NO es
//     la del seguimiento (una portada),
//   · el encabezado REAL: "FECHA INICIO TRAMITE" (y no "FECHA INICIO"),
//   · los formatos de celda reales: dd/mm/yyyy h:mm, d/m/yyyy, dd-mm-yyyy,
//     d-m y dd-mm,
//   · la columna ESTADO con un texto ("EN TRAMITE") en unos meses y con una
//     fecha en otros,
//   · una fila sin fecha de inicio y una fila sin cédula.
//
// Lo que este test comprueba:
//   · el input acepta .xlsx/.xls y el renderer manda los BYTES (Electron 37 ya
//     no da la ruta del archivo),
//   · el main convierte un xlsx REAL (generado aquí mismo, con la misma
//     librería que usa la app),
//   · se toman TODAS las hojas del seguimiento y solo ellas,
//   · las fechas salen en dd/mm/aaaa y la columna ESTADO en dd-mm (los dos
//     formatos que el importador ya acepta),
//   · un valor con ";" va entre comillas (el parser del importador las
//     respeta),
//   · el texto convertido entra al importador y detecta las filas,
//   · y el archivo que no es la hoja del seguimiento se avisa, no se importa
//     en silencio.
//
// Las MORDIDAS son mutaciones del código que tienen que hacer caer el test:
// si una mordida no muerde, el test no está probando lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-excel-1206.js

'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const initSqlJs = require('sql.js');
const XLSX = require('xlsx');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');
const MOD = 'modules/gestion-humana/seleccion/';
const RUTA_BRIDGE = path.join(__dirname, 'seleccion-seguimiento-bridge.js');

const ORIGINAL = {
  js: leer(MOD + 'index.js'),
  vista: leer(MOD + 'index.html'),
  shell: leer('index.html'),
  preload: leer('preload.js'),
  bridge: fs.readFileSync(RUTA_BRIDGE, 'utf8'),
  bridgePath: RUTA_BRIDGE
};

/* ── Mutar sin String.replace con $ (trampa del PROMPT.md) ─────────────── */
function mutar(texto, antes, despues, veces) {
  const esperado = veces === undefined ? 1 : veces;
  const plano = String(texto).split('\r\n').join('\n');
  const partes = plano.split(antes);
  if (partes.length - 1 !== esperado) {
    throw new Error('la mutacion no aplico (se esperaba ' + esperado + ' y hay ' +
      (partes.length - 1) + '): ' + String(antes).slice(0, 70));
  }
  return partes.join(despues);
}

/* ── la base de pruebas (la misma del test del seguimiento) ───────────── */
function wrapSqlJsAsBetterSqlite(sqlJsDb) {
  return {
    exec: function (sql) { return sqlJsDb.exec(sql); },
    prepare: function (sql) {
      return {
        get: function () {
          const args = Array.prototype.slice.call(arguments);
          const stmt = sqlJsDb.prepare(sql);
          try {
            if (args.length > 0) stmt.bind(args);
            if (stmt.step()) return stmt.getAsObject();
            return undefined;
          } finally { stmt.reset(); stmt.free(); }
        },
        all: function () {
          const args = Array.prototype.slice.call(arguments);
          const stmt = sqlJsDb.prepare(sql);
          try {
            if (args.length > 0) stmt.bind(args);
            const rows = [];
            while (stmt.step()) rows.push(stmt.getAsObject());
            return rows;
          } finally { stmt.reset(); stmt.free(); }
        },
        run: function () {
          const args = Array.prototype.slice.call(arguments);
          const stmt = sqlJsDb.prepare(sql);
          try {
            if (args.length > 0) stmt.bind(args);
            stmt.step();
          } finally { stmt.reset(); stmt.free(); }
        }
      };
    },
    close: function () { sqlJsDb.close(); }
  };
}

/* ═══════════════════════════════════════════════════════════════════════
   EL FIXTURE: la FORMA del archivo del cliente (sin sus datos)
   ═══════════════════════════════════════════════════════════════════════ */

// El encabezado real del cliente.
const ENCABEZADO = [
  'FECHA INICIO TRAMITE', 'NOMBRE ASPIRANTE', 'CEDULA', 'CELULAR', 'CORREO',
  'CARGO', 'PRUEBAS', 'ENTREVISTA', 'APTO', 'ESTADO', 'OBSERVACION'
];

// El serial de Excel: los DÍAS desde el 1899-12-30 (con el bug del 1900 que ya
// viene en el formato). Un .xlsx de Excel guarda la fecha como un número
// entero y el formato de celda aparte: eso es lo que se arma aquí.
function serialExcel(anio, mes, dia) {
  return Math.round((Date.UTC(anio, mes - 1, dia) - Date.UTC(1899, 11, 30)) / 86400000);
}

// Una hoja con su encabezado y sus filas (cada fila: valores + formatos).
function hoja(encabezado, filas) {
  const ws = XLSX.utils.aoa_to_sheet([encabezado].concat(filas.map(f => f.v)));
  filas.forEach((f, i) => {
    const r = i + 2; // la fila 1 es el encabezado
    Object.keys(f.z || {}).forEach(function (columna) {
      const cel = ws[columna + r];
      if (cel) cel.z = f.z[columna];
    });
  });
  return ws;
}

function construirExcel() {
  const wb = XLSX.utils.book_new();

  // La hoja que NO es: no tiene columnas del seguimiento y no se importa.
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['RESPONSABLE', 'TURNO'],
    ['ANA', 'MAÑANA']
  ]), 'Portada');

  // OCTUBRE · el formato de la fecha trae HORA y el ESTADO es un texto.
  XLSX.utils.book_append_sheet(wb, hoja(ENCABEZADO, [
    {
      v: [serialExcel(2026, 9, 10), 'NIEBLES RAMOS KEILYN DAYANA', '1129509702', '',
        'ramosnieblesdayana123@gmail.com', 'COLABORADOR  TURIPANA', 'REALIZADA', 'REALIZADA',
        'CONTRATADO', 'EN TRAMITE', ''],
      z: { A: 'dd/mm/yyyy h:mm' }
    },
    {
      v: [serialExcel(2026, 9, 10), 'JIMENEZ GACES CIRYA ESTHER', '1002047139', '3042171218',
        'jimenezcyria@gmail.com', 'COLABORADOR  TURIPANA', 'REALIZADA', 'REALIZADA',
        'CONTRATADO', 'EN TRAMITE', 'Pasa; pendiente'],
      z: { A: 'dd/mm/yyyy h:mm' }
    },
    {
      // una fila SIN fecha de inicio (así viene el archivo del cliente)
      v: ['', 'TAFUR FONSECA DANIEL FERMIN', '1001780862', '3019775383',
        'elfur343@gmail.com', 'COLABORADOR  TURIPANA', 'ENVIADA', '', '', 'EN TRAMITE', ''],
      z: {}
    }
  ]), 'OCTUBRE');

  // NOVIEMBRE · la fecha con formato d/m/yyyy y el ESTADO con dd-mm.
  XLSX.utils.book_append_sheet(wb, hoja(ENCABEZADO, [
    {
      v: [serialExcel(2026, 11, 3), 'ARIZA CHIQUILLO SARAY PAOLA', '1007893939', '3042171218',
        'sarayariza8@gmail.com', 'COLABORADOR CRU 48', '', 'REALIZADO', 'CONTRATADO', '', ''],
      z: { A: 'd/m/yyyy' }
    },
    {
      v: [serialExcel(2026, 11, 3), 'MERCADO LIÑAN LAURA VANESSA', '1002163587', '3004486977',
        'mercadolaura0221@gmail.com', 'COLABORADOR CRU 48', '', 'REALIZADO', 'CONTRATADO',
        serialExcel(2026, 11, 30), 'EXA-01-12'],
      z: { A: 'd/m/yyyy', J: 'dd-mm' }
    }
  ]), 'NOVIEMBRE');

  // DICIEMBRE · la fecha con dd-mm-yyyy y el ESTADO con d-m (y con año).
  XLSX.utils.book_append_sheet(wb, hoja(ENCABEZADO, [
    {
      v: [serialExcel(2026, 11, 23), 'MARRIAGA PALLARES MANUEL DAVID', '1001825304', '3216480746',
        'manuelmarriaga17@gmail.com', 'COLABORADOR CRU 48', 'REALIZADO', 'REALIZADO',
        'CONTRATADO', serialExcel(2026, 11, 30), 'EXA-01-12'],
      z: { A: 'd/m/yyyy', J: 'd-m' }
    },
    {
      v: [serialExcel(2026, 12, 1), 'TOVAR URIBE MELODY', '', '3226756358',
        'melodytovar136@gmail.com', 'COLABORADOR SEDE CARIBE', 'REALIZADO', 'REALIZADO',
        'CONTRATADO', serialExcel(2026, 12, 3), 'cont.03-12'],
      z: { A: 'dd-mm-yyyy', J: 'dd/mm/yyyy' }
    }
  ]), 'DICIEMBRE');

  return XLSX.write(wb, { bookType: 'xlsx', type: 'buffer', cellDates: true });
}

/* ═══════════════════════════════════════════════════════════════════════
   1 · EL RENDERER (la vista)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarRenderer(A, ok) {
  const js = A.js;

  ok('renderer: el input de archivo acepta tambien Excel (.xlsx y .xls)',
    /accept="[^"]*\.xlsx[^"]*"/.test(js) && /accept="[^"]*\.xls[^"]*"/.test(js),
    (js.match(/accept="[^"]*"/) || ['sin accept'])[0]);

  ok('renderer: el input conserva la clase del modulo (el boton con el patron del 📦1205)',
    js.indexOf('id="selg-imp-archivo" class="selg-file"') !== -1, '');

  ok('renderer: el modal se llama "Importar la hoja mensual" (ya no solo CSV)',
    js.indexOf('Importar la hoja mensual</h2>') !== -1 &&
    js.indexOf('Importar CSV de la hoja mensual</h2>') === -1, '');

  ok('renderer: el modal dice que acepta Excel',
    js.indexOf('Archivo CSV o Excel (.xlsx), o pega el rango copiado') !== -1, '');

  ok('renderer: el boton del toolbar ya no dice "Importar CSV"',
    js.indexOf('id="selg-importar">Importar hoja</button>') !== -1 &&
    js.indexOf('id="selg-importar">Importar CSV</button>') === -1, '');

  ok('renderer: el archivo se separa por extension (el .xlsx va por otro camino)',
    js.indexOf("var esExcel = /\\.xlsx?$/.test(nombre);") !== -1, '');

  ok('renderer: el CSV sigue leyendose como texto (no se rompió lo que ya funcionaba)',
    js.indexOf("lector.readAsText(f);") !== -1 &&
    js.indexOf("lector.onload = function () { texto.value = String(lector.result || ''); };") !== -1, '');

  ok('renderer: el Excel viaja como BYTES (Electron 37 ya no da la ruta del archivo)',
    js.indexOf('lectorX.readAsArrayBuffer(f);') !== -1 &&
    js.indexOf('bytes: new Uint8Array(lectorX.result)') !== -1, '');

  ok('renderer: el Excel se pide al main por el canal nuevo',
    js.indexOf('window.electronAPI.selLeerExcelComoCsv({') !== -1, '');

  ok('renderer: si el main no sabe leer Excel se avisa (no se queda en silencio)',
    js.indexOf('!window.electronAPI.selLeerExcelComoCsv') !== -1 &&
    js.indexOf('todav\u00eda no lee Excel') !== -1, '');

  ok('renderer: el texto convertido se pone en el area de texto (la persona lo revisa)',
    js.indexOf('texto.value = String((r.data && r.data.csv) || \'\');') !== -1, '');

  ok('renderer: los mensajes ya no hablan solo de CSV',
    js.indexOf('Elige un archivo (CSV o Excel) o pega el contenido.') !== -1 &&
    js.indexOf('No se pudo leer el archivo.') !== -1 &&
    js.indexOf('No se pudo importar el archivo.') !== -1, '');

  ok('renderer: el boton del toolbar del HTML de la vista dice lo mismo',
    A.vista.indexOf('id="selg-importar">Importar hoja</button>') !== -1 &&
    A.vista.indexOf('id="selg-importar">Importar CSV</button>') === -1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   2 · EL PRELOAD
   ═══════════════════════════════════════════════════════════════════════ */
function revisarPreload(A, ok) {
  ok('preload: el canal nuevo existe y llama al puente',
    A.preload.indexOf("selLeerExcelComoCsv: (payload) => ipcRenderer.invoke('leerExcelComoCsv', payload)") !== -1, '');

  ok('preload: el importador de CSV sigue como estaba (no se toco su contrato)',
    A.preload.indexOf("selImportarCSV: (payload) => ipcRenderer.invoke('importarSeleccionCSV', payload)") !== -1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   3 · EL MAIN (el puente)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarBridge(A, ok) {
  const b = A.bridge;

  ok('main: el canal "leerExcelComoCsv" esta registrado',
    b.indexOf("['leerExcelComoCsv', _handlerLeerExcelComoCsv],") !== -1, '');

  ok('main: la libreria xlsx se carga de forma defensiva (una instalacion sin ella no rompe la app)',
    b.indexOf("try { xlsx = require('xlsx'); } catch (e) { xlsx = null; }") !== -1, '');

  ok('main: el conversor lee los formatos de celda (sin eso no sabe que es una fecha)',
    b.indexOf('cellStyles: true') !== -1 && b.indexOf('function _analizarFormatoFecha(z)') !== -1, '');

  ok('main: el conversor NO depende del huso horario de la maquina',
    b.indexOf('xlsx.SSF.parse_date_code(serial)') !== -1, '');

  ok('main: el conversor toma todas las hojas del seguimiento (el archivo trae una por mes)',
    b.indexOf('function _hojasDelSeguimiento(wb)') !== -1 &&
    b.indexOf('for (var i = 0; i < hojas.length; i++) {') !== -1, '');

  ok('main: el importador reconoce el encabezado real del cliente ("FECHA INICIO TRAMITE")',
    b.indexOf("'fechainiciotramite'") !== -1, '');

  ok('main: el header del puente sigue declarando los canales del modulo',
    b.indexOf("['importarSeleccionCSV', _handlerImportarSeleccionCSV],") !== -1 &&
    b.indexOf("['exportarSeleccionCSV', _handlerExportarSeleccionCSV],") !== -1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   4 · LA CONVERSION (con un xlsx REAL)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarConversion(A, ok, invoke) {
  const bytes = construirExcel();

  const r = invoke('leerExcelComoCsv', { bytes: new Uint8Array(bytes), nombre: 'PROCESO DE SELECCION (7).xlsx' });
  ok('conversion: el main responde ok con un Excel de verdad',
    !!(r && r.success), r && r.error ? JSON.stringify(r.error) : 'sin respuesta');

  if (!r || !r.success) return;

  const csv = String(r.data.csv || '');
  const lineas = csv.split('\r\n');

  ok('conversion: se toman las 3 hojas del seguimiento y NO la portada',
    JSON.stringify(r.data.hojas) === JSON.stringify(['OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE']),
    JSON.stringify(r.data.hojas));

  ok('conversion: la primera linea es el encabezado real del cliente (+ la columna PERIODO del 📦1207)',
    lineas[0] === ENCABEZADO.join(';') + ';PERIODO', lineas[0]);

  ok('conversion: salen las 7 filas de las 3 hojas (la que no tiene fecha tambien sale)',
    r.data.filas === 7 && lineas.length === 8, 'filas=' + r.data.filas + ' lineas=' + lineas.length);

  ok('conversion: la salida tiene las 11 columnas con nombre + la del PERIODO (📦1207)',
    lineas[0].split(';').length === 12 && lineas[1].split(';').length === 12,
    'columnas=' + lineas[0].split(';').length);

  ok('conversion: la fecha de inicio sale en dd/mm/aaaa (el formato que el importador lee)',
    lineas[1].indexOf('10/09/2026;') === 0, lineas[1].slice(0, 40));

  ok('conversion: una fecha en formato d/m/yyyy tambien sale en dd/mm/aaaa',
    lineas[4].indexOf('03/11/2026;') === 0, lineas[4].slice(0, 40));

  ok('conversion: una fecha en formato dd-mm-yyyy sale en dd/mm/aaaa',
    lineas[7].indexOf('01/12/2026;') === 0, lineas[7].slice(0, 40));

  ok('conversion: la columna ESTADO sale en dd-mm (el formato que el importador lee)',
    lineas[5].indexOf(';30-11;') !== -1 && lineas[6].indexOf(';30-11;') !== -1,
    lineas[5].slice(-24));

  ok('conversion: el ESTADO con formato dd/mm/yyyy tambien sale en dd-mm (la columna es la misma)',
    lineas[7].indexOf(';03-12;') !== -1, lineas[7].slice(-24));

  ok('conversion: un valor con ";" va entre comillas (el parser del importador las respeta)',
    lineas[2].indexOf('"Pasa; pendiente"') !== -1, lineas[2].slice(-40));

  ok('conversion: el texto que se ve en la celda es el que sale (como el CSV de Excel)',
    lineas[1].indexOf('NIEBLES RAMOS KEILYN DAYANA') !== -1 &&
    lineas[1].indexOf('ramosnieblesdayana123@gmail.com') !== -1, '');

  ok('conversion: la hoja que NO es del seguimiento no se importa',
    csv.indexOf('RESPONSABLE') === -1 && csv.indexOf('TURNO') === -1, '');

  /* ── el archivo que NO es la hoja del seguimiento ───────────────────── */
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['RESPONSABLE', 'TURNO'], ['ANA', 'MAÑANA']
  ]), 'Otra');
  const otro = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer', cellDates: true });
  const r2 = invoke('leerExcelComoCsv', { bytes: new Uint8Array(otro), nombre: 'otro.xlsx' });
  ok('conversion: un Excel que no es la hoja del seguimiento se AVISA (no se importa en silencio)',
    !!(r2 && !r2.success) && !!(r2.error && r2.error.message),
    r2 && r2.success ? 'respondio ok' : JSON.stringify(r2 && r2.error));

  /* ── un archivo que no es un Excel ──────────────────────────────────── */
  const r3 = invoke('leerExcelComoCsv', { bytes: new Uint8Array(Buffer.from('esto no es un excel')), nombre: 'x.xlsx' });
  ok('conversion: un archivo que no es Excel se AVISA con un mensaje claro',
    !!(r3 && !r3.success) && !!(r3.error && r3.error.message),
    r3 && r3.success ? 'respondio ok' : JSON.stringify(r3 && r3.error));

  /* ── sin bytes ──────────────────────────────────────────────────────── */
  const r4 = invoke('leerExcelComoCsv', {});
  ok('conversion: sin archivo no hay conversion (el canal no se cae)',
    !!(r4 && !r4.success), r4 && r4.success ? 'respondio ok' : '');

  return csv;
}

/* ═══════════════════════════════════════════════════════════════════════
   5 · DE PUNTA A PUNTA (el texto convertido entra al importador)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarPuntaAPunta(ok, invoke, csv, db) {
  const pre = invoke('importarSeleccionCSV', {
    empresaId: 'Aseplus', csv: csv, previsualizar: true
  });

  ok('punta a punta: el importador acepta el texto que salio del Excel',
    !!(pre && pre.success), pre && pre.error ? JSON.stringify(pre.error) : 'sin respuesta');
  if (!pre || !pre.success) return;

  const filas = pre.data.filas || [];
  ok('punta a punta: detecta las 6 filas importables (📦1207 · la que no tiene fecha tambien entra)',
    filas.length === 6, filas.length);

  ok('punta a punta: la fecha de inicio quedo en el formato de la base',
    filas.length === 6 && filas[0].fechaInicio === '2026-09-10',
    filas.length ? filas[0].fechaInicio : 'sin filas');

  ok('punta a punta: el estado (dd-mm) quedo como proximo contacto',
    filas.length === 6 && filas[4].proximoContacto === '2026-11-30',
    filas.length ? String(filas[4].proximoContacto) : 'sin filas');

  ok('punta a punta: la fila SIN fecha de inicio se avisa pero ENTRA (📦1207 · el mes lo da la pestana)',
    (pre.data.advertencias || []).filter(function (w) {
      return /no trae fecha de inicio/i.test(String(w.mensaje || ''));
    }).length === 1 &&
    filas.length === 6 &&
    !!filas[2] && !filas[2].fechaInicio && filas[2].periodo === '2026-10',
    JSON.stringify((pre.data.advertencias || []).map(w => w.mensaje)));

  ok('punta a punta: la fila SIN cedula se avisa y no se importa',
    (pre.data.advertencias || []).filter(function (w) {
      return /Cédula vacía/i.test(String(w.mensaje || ''));
    }).length === 1,
    JSON.stringify((pre.data.advertencias || []).map(w => w.mensaje)));

  ok('punta a punta: el ESTADO con texto ("EN TRAMITE") se avisa pero la fila se importa',
    (pre.data.advertencias || []).filter(function (w) {
      return /Fecha de estado/i.test(String(w.mensaje || ''));
    }).length === 3 &&
    filas.length === 6,
    JSON.stringify((pre.data.advertencias || []).map(w => w.mensaje)));

  ok('punta a punta: la previsualizacion NO escribe nada',
    pre.data.previsualizacion === true &&
    db.prepare('SELECT COUNT(*) AS n FROM sel_aspirantes').get().n === 0,
    db.prepare('SELECT COUNT(*) AS n FROM sel_aspirantes').get().n);

  // la importacion de verdad: el valor con ";" tiene que llegar entero
  const imp = invoke('importarSeleccionCSV', { empresaId: 'Aseplus', csv: csv });
  ok('punta a punta: la importacion real crea las 6 filas',
    !!(imp && imp.success) && imp.data.creados === 6,
    imp && imp.success ? imp.data.creados : JSON.stringify(imp && imp.error));

  const fila = db.prepare(
    'SELECT observacion FROM sel_aspirantes WHERE cedula = ? LIMIT 1'
  ).get('1002047139');
  ok('punta a punta: el valor con ";" llego entero a la observacion',
    !!fila && String(fila.observacion) === 'Pasa; pendiente',
    fila ? String(fila.observacion) : 'no esta la fila');

  // 📦1207 · el periodo sale de la PESTANA (2026-12) y la fecha de inicio
  // sigue siendo el dato de la persona (2026-11-23): son dos cosas distintas.
  const deDiciembre = db.prepare(
    'SELECT periodo, fecha_inicio FROM sel_aspirantes WHERE cedula = ? LIMIT 1'
  ).get('1001825304');
  ok('punta a punta: la fila de la pestana DICIEMBRE quedo en 2026-12 (la fecha no cambia)',
    !!deDiciembre && String(deDiciembre.periodo) === '2026-12' &&
    String(deDiciembre.fecha_inicio) === '2026-11-23',
    deDiciembre ? JSON.stringify(deDiciembre) : 'no esta la fila');
}

/* ═══════════════════════════════════════════════════════════════════════
   6 · LOS SELLOS
   ═══════════════════════════════════════════════════════════════════════ */
function revisarSellos(A, ok) {
  const sello = 'GH-20261218-sel1224';
  ok('sellos: los tres activos de la vista comparten el sello de la ronda',
    A.shell.indexOf('seleccion/index.css?v=' + sello) !== -1 &&
    A.shell.indexOf('seleccion/index.js?v=' + sello) !== -1 &&
    A.js.indexOf('seleccion/index.html?v=' + sello) !== -1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   EL CORREDOR
   ═══════════════════════════════════════════════════════════════════════ */
let SQL = null;

async function correr(A) {
  const rojos = [];
  let total = 0;
  const ok = function (msg, cond, detalle) {
    total++;
    if (!cond) rojos.push(msg + (detalle ? '  [' + detalle + ']' : ''));
  };

  // la base de pruebas
  const { SCHEMA_SQL, MIGRATIONS_SQL } = require('./gestion-humana-schema-sql');
  const rawDb = new SQL.Database();
  rawDb.exec(SCHEMA_SQL);
  MIGRATIONS_SQL.forEach(function (sql) {
    try { rawDb.exec(sql); } catch (e) { /* idempotente */ }
  });
  const db = wrapSqlJsAsBetterSqlite(rawDb);

  // el puente bajo prueba (puede estar mutado por una mordida)
  const mod = require(A.bridgePath || RUTA_BRIDGE);
  const handlers = {};
  const ipcMain = { handle: function (canal, fn) { handlers[canal] = fn; } };
  mod.registerSeleccionSeguimientoHandlers.init(ipcMain);
  mod.registerSeleccionSeguimientoHandlers(
    { getPath: function () { return os.tmpdir(); } },
    {
      getDb: function () { return db; },
      validateSession: function () { return { ok: true, user: { id: 7, full_name: 'Prueba', email: 'p@kair.local' } }; }
    }
  );
  const invoke = function (canal, payload) { return handlers[canal]({}, payload || {}); };

  try {
    revisarRenderer(A, ok);
    revisarPreload(A, ok);
    revisarBridge(A, ok);
    ok('main: el canal "leerExcelComoCsv" esta registrado en el puente',
      typeof handlers.leerExcelComoCsv === 'function', '');
    const csv = revisarConversion(A, ok, invoke);
    if (csv) revisarPuntaAPunta(ok, invoke, csv, db);
    revisarSellos(A, ok);
  } catch (e) {
    rojos.push('EXCEPCION: ' + (e && e.message ? e.message : String(e)));
  }

  return { total: total, rojos: rojos };
}

/* ═══════════════════════════════════════════════════════════════════════
   LAS MORDIDAS
   ═══════════════════════════════════════════════════════════════════════ */
function construirMordidas() {
  return [
    {
      nombre: 'el renderer vuelve a leer el Excel como texto (el archivo no entra)',
      muta: A => {
        A.js = mutar(A.js,
          '      var esExcel = /\\.xlsx?$/.test(nombre);\n      if (!esExcel) {',
          '      var esExcel = false;\n      if (!esExcel) {');
      }
    },
    {
      nombre: 'el input vuelve a aceptar solo CSV',
      muta: A => {
        A.js = mutar(A.js,
          'accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"',
          'accept=".csv,text/csv"');
      }
    },
    {
      nombre: 'el preload llama a un canal que no existe',
      muta: A => {
        A.preload = mutar(A.preload,
          "ipcRenderer.invoke('leerExcelComoCsv', payload)",
          "ipcRenderer.invoke('leerExcelComoCsvV2', payload)");
      }
    },
    {
      nombre: 'el puente no registra el canal nuevo',
      muta: A => {
        A.bridge = mutar(A.bridge,
          "    ['leerExcelComoCsv', _handlerLeerExcelComoCsv],\n", '');
      }
    },
    {
      nombre: 'el importador deja de reconocer "FECHA INICIO TRAMITE" (se omiten TODAS las filas)',
      muta: A => {
        A.bridge = mutar(A.bridge,
          "  fechaInicio: ['fechainicio', 'fechainiciotramite', 'fechainicioproceso'],",
          "  fechaInicio: ['fechainicio'],");
      }
    },
    {
      nombre: 'el conversor deja la fecha como el numero de Excel (el importador no la entiende)',
      muta: A => {
        A.bridge = mutar(A.bridge,
          "      return dd + '/' + mm + '/' + f.y;",
          "      return String(celda.v);");
      }
    },
    {
      nombre: 'el conversor deja de mirar el formato de celda (las fechas se pierden)',
      muta: A => {
        A.bridge = mutar(A.bridge,
          '  var formato = _analizarFormatoFecha(celda.z);',
          '  var formato = null;');
      }
    },
    {
      nombre: 'el conversor toma solo la primera hoja (se pierden los meses que vienen despues)',
      muta: A => {
        A.bridge = mutar(A.bridge,
          '  for (var i = 0; i < hojas.length; i++) {\n    var h = hojas[i];\n' +
          '    var hoja = wb.Sheets[h.hoja];\n    if ((h.rango.e.r',
          '  for (var i = 0; i < 1; i++) {\n    var h = hojas[i];\n' +
          '    var hoja = wb.Sheets[h.hoja];\n    if ((h.rango.e.r');
      }
    },
    {
      nombre: 'el conversor deja la columna ESTADO con el anio (el importador espera dd-mm)',
      muta: A => {
        A.bridge = mutar(A.bridge,
          "      if (esEstado) return dd + '-' + mm;\n", '');
      }
    },
    {
      nombre: 'el conversor deja de poner entre comillas el valor con ";"',
      muta: A => {
        A.bridge = mutar(A.bridge,
          '  if (/[;",\\n]/.test(s) || s !== s.trim()) {',
          '  if (false) {');
      }
    },
    {
      nombre: 'el sello de la vista se queda viejo',
      muta: A => {
        A.shell = mutar(A.shell, 'seleccion/index.js?v=GH-20261218-sel1224',
          'seleccion/index.js?v=GH-20261216-sel1205');
      }
    }
  ];
}

/* ═══════════════════════════════════════════════════════════════════════
   MAIN
   ═══════════════════════════════════════════════════════════════════════ */
(async function () {
  console.log('=== \ud83d\udce6 1206 · Selección: el importador también lee Excel ===\n');

  console.log('── 1 · los checks con el código real ────────────────────────────');
  SQL = await initSqlJs();
  const res = await correr(Object.assign({}, ORIGINAL));
  if (res.rojos.length) {
    console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el código real:');
    res.rojos.forEach(r => console.log('   [FAIL] ' + r));
    process.exit(1);
  }
  console.log('   ' + res.total + '/' + res.total + ' checks OK');

  console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
  let mudas = 0;
  let vacias = 0;
  const mordidas = construirMordidas();
  for (const m of mordidas) {
    const A = Object.assign({}, ORIGINAL);
    let r;
    try {
      m.muta(A);
      if (A.bridge !== ORIGINAL.bridge) {
        // El bridge mutado se carga desde un archivo propio (require cache).
        const tmp = path.join(os.tmpdir(), 'ka-1206-bridge-mut-' +
          Math.random().toString(36).slice(2) + '.js');
        fs.writeFileSync(tmp, A.bridge, 'utf8');
        A.bridgePath = tmp;
      }
    } catch (e) {
      console.log('   [FALLA] ' + m.nombre + ' → la mutacion NO aplico: ' +
        (e && e.message ? e.message : e));
      vacias++;
      continue;
    }
    try {
      r = await correr(A);
    } catch (e) {
      console.log('   [OK  ] ' + m.nombre + ' → el código revienta (' +
        String(e && e.message).slice(0, 60) + ')');
      mudas++;
      continue;
    }
    if (r.rojos.length > 0) {
      console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
      mudas++;
    } else {
      console.log('   [FALLA] ' + m.nombre + ' → el test NO se cayo: la mordida no muerde');
      vacias++;
    }
  }

  console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
  console.log('   ' + res.total + '/' + res.total + ' checks | ' + mordidas.length +
    ' mordidas | ' + mudas + ' muerden | ' + vacias + ' vacias');
  if (vacias > 0) {
    console.log('\n❌ hay mordidas que no muerden');
    process.exit(1);
  }

  console.log('\n✅ El importador de la hoja mensual quedó pidiendo Excel:');
  console.log('   · el input acepta .csv y .xlsx/.xls, y el Excel viaja como bytes');
  console.log('   · el main lo convierte al mismo texto CSV que ya sabía leer');
  console.log('   · se toman todas las hojas del seguimiento (una por mes)');
  console.log('   · las fechas salen en dd/mm/aaaa y el ESTADO en dd-mm');
  console.log('   · el encabezado real ("FECHA INICIO TRAMITE") se reconoce');
  console.log('   · y el texto queda en el área de texto para que lo revises');
  process.exit(0);
})();
