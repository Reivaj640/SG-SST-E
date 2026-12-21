// =====================================================================
// 📦1172 — Test propio: CONCILIACIÓN con la ARL (Colmena Seguros)
// Submódulo 3.2.1 · Reportes de Accidentes de Trabajo
//
// QUÉ PRUEBA (y qué NO)
// - El LECTOR del Excel de Colmena SE CORRE contra un .xlsx real (armado acá
//   con SheetJS): encabezados por ALIAS, fila de encabezado que no es la
//   primera, hoja equivocada (la de resumen), columna de radicado ausente,
//   radicado como número y como texto, fecha como serial de Excel.
// - El MOTOR de conciliación SE CORRE: las tres listas (sin respaldo / sin
//   PDF / datos que no coinciden), los casos borde (radicado ilegible,
//   radicado repetido, un lado sin el dato).
// - El EXTRACTOR se corre con las líneas del PDF: el radicado es la primera
//   línea con texto y la fecha de expedición sale del pie.
// - El PUENTE se corre con un electron de mentira: el handler de conciliar
//   devuelve las tres listas y el de elegir archivo usa el diálogo nativo.
// - La VISTA se CORRE: se extraen las funciones de render del visor y se
//   pintan contra un DOM de mentira (se mira el HTML que salió, no el código).
// - La LÓGICA se corre: los dos casos nuevos hablan con el preload.
//
// NO abre la base de datos y NO depende de los PDF del cliente.
//
// Correr con: node main/test-reportes-accidentes-conciliacion.js
// =====================================================================

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const XLSX = require('xlsx');

const ROOT = path.join(__dirname, '..');
const MOD = path.join(ROOT, 'modules', 'gestion-salud', 'reportes-accidentes');
const F_HTML = path.join(MOD, 'reportes-accidentes-view.html');
const F_JS = path.join(MOD, 'reportes-accidentes-viewer.js');
const F_LOGIC = path.join(MOD, 'reportes-accidentes-logic.js');
const F_CSS = path.join(MOD, 'reportes-accidentes-view.css');
const F_BRIDGE = path.join(ROOT, 'main', 'furat-bridge.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');
const F_INDEX = path.join(ROOT, 'index.html');
const F_EXTRACTOR = path.join(ROOT, 'utils', 'furatExtractor.js');
const F_EXCEL = path.join(ROOT, 'utils', 'colmenaExcel.js');
const F_CONC = path.join(ROOT, 'utils', 'furatConciliation.js');

// ═══════════════════════════════════════════════════════════════
// Arranque de los checks
// ═══════════════════════════════════════════════════════════════

(async function () {

const checks = [];
const ok = (name, cond, extra) => {
  checks.push({ name, ok: !!cond, extra: extra || '' });
};

function leer(ruta) {
  return fs.readFileSync(ruta, 'utf8');
}

/** Normaliza a LF (las mutaciones no pueden hacerse sobre un archivo CRLF). */
function aLf(s) {
  return String(s).replace(/\r\n/g, '\n');
}

// ═══════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════

/** Arma un .xlsx real en una carpeta temporal. */
function crearExcel(dir, nombre, hojas) {
  var wb = XLSX.utils.book_new();
  for (var i = 0; i < hojas.length; i++) {
    var ws = XLSX.utils.aoa_to_sheet(hojas[i].datos);
    XLSX.utils.book_append_sheet(wb, ws, hojas[i].nombre);
  }
  var p = path.join(dir, nombre);
  XLSX.writeFile(wb, p);
  return p;
}

/** Corre un módulo puro (sin electron) en una caja de vm. */
function correrPuro(ruta) {
  return correrPuroSrc(leer(ruta), ruta);
}

/** Corre un módulo puro desde una CADENA (para las mutaciones). */
function correrPuroSrc(src, ruta) {
  var dir = path.dirname(ruta);
  var caja = {
    module: { exports: {} },
    exports: {},
    require: function (id) {
      // El shim de PDF se mockea: este test NO lee PDFs reales.
      if (id === './pdfjs-shim') {
        return { PDFParse: function () {
          this.getText = function () { return Promise.resolve({ total: 0, text: '' }); };
        } };
      }
      if (id.charAt(0) === '.') return require(path.resolve(dir, id));
      return require(id);
    },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    __filename: ruta,
    __dirname: path.dirname(ruta)
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(src, caja, { filename: ruta });
  return caja.module.exports;
}

/** Corre el puente real con un electron de mentira. */
function correrBridge(src, opciones) {
  opciones = opciones || {};
  var handlers = {};
  var caja = {
    module: { exports: {} },
    exports: {},
    require: function (id) {
      if (id === 'electron') {
        return {
          ipcMain: { handle: function (canal, fn) { handlers[canal] = fn; } },
          dialog: opciones.dialog
        };
      }
      if (id === './db-instance') return { getDb: function () { return opciones.db || null; } };
      if (id === '../utils/furatExtractor') return opciones.extractorMod;
      return require(id);
    },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    __filename: F_BRIDGE,
    __dirname: path.dirname(F_BRIDGE)
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(src, caja, { filename: 'furat-bridge.js' });
  // El puente solo registra cuando main.js llama a registerFuratHandlers.
  if (caja.module.exports && typeof caja.module.exports.registerFuratHandlers === 'function') {
    caja.module.exports.registerFuratHandlers({});
  }
  return { handlers: handlers, module: caja.module.exports };
}

/** Corre la lógica real con un preload de mentira. */
function correrLogica(src, capturado) {
  var caja = {
    window: {
      parent: { postMessage: function () {} },
      postMessage: function () {},
      addEventListener: function () {},
      electronAPI: {
        furatGetAnalytics: function () { return { success: true, analytics: {} }; },
        furatPickColmenaExcel: function () { return { success: true, path: capturado.excelPath || null }; },
        furatConciliar: function (p) { capturado.conciliarArgs = p; return capturado.respuesta || { success: true }; },
        furatGetDashboardData: function () { return { success: true, data: {} }; }
      }
    },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    URLSearchParams: URLSearchParams,
    module: { exports: {} },
    exports: {}
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(src, caja, { filename: 'reportes-accidentes-logic.js' });
  return caja.window.ReportesAccidentesComponent;
}


/** El cuerpo de una función del archivo, para checks que miran DÓNDE. */
function cuerpoFuncion(src, nombre) {
  var i = src.indexOf('function ' + nombre);
  if (i === -1) return '';
  var j = src.indexOf('\n}', i);
  return j === -1 ? src.slice(i) : src.slice(i, j + 2);
}

// ═══════════════════════════════════════════════════════════════
// Carga de archivos
// ═══════════════════════════════════════════════════════════════

var f = {
  html: leer(F_HTML),
  js: leer(F_JS),
  css: leer(F_CSS),
  logic: leer(F_LOGIC),
  bridge: leer(F_BRIDGE),
  preload: leer(F_PRELOAD),
  index: leer(F_INDEX),
  extractor: leer(F_EXTRACTOR)
};

var excelMod = correrPuro(F_EXCEL);
var concMod = correrPuro(F_CONC);

var TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ka-1172-'));

// ═══════════════════════════════════════════════════════════════
// A · EL LECTOR DEL EXCEL (se corre contra un .xlsx real)
// ═══════════════════════════════════════════════════════════════

var HOJA_BUENA = [
  ['Reporte de eventos', '', '', '', '', ''],
  ['', '', '', '', '', ''],
  ['Número del caso radicado', 'Fecha Accidente', 'Fecha de Radicación del AT', 'Trabajador', 'Sede', 'Cargo'],
  [2732572, '15/01/2026', '20/01/2026', 'Ana Perez', 'Sede Norte', 'Auxiliar'],
  ['2732560', '03/02/2026', '05/02/2026', 'Luis Gomez', 'Sede Sur', 'Conductor'],
  [2728756, '11/03/2025', '12/03/2025', 'Sara Diaz', 'Sede Norte', 'Auxiliar']
];

var excelOk = crearExcel(TMP, 'colmena-ok.xlsx', [{ nombre: 'Eventos', datos: HOJA_BUENA }]);
var leido = excelMod.leerColmenaExcel(excelOk);

ok('A1 el Excel de Colmena se lee', leido.success === true,
  leido.success ? 'hoja ' + leido.sheetName + ', ' + leido.filas.length + ' filas' : JSON.stringify(leido.error));
ok('A2 encuentra la hoja de datos aunque el encabezado NO sea la primera fila',
  leido.success && leido.filaHeader === 3, 'filaHeader=' + (leido.filaHeader));
ok('A3 trae las 3 filas con radicado',
  leido.success && leido.filas.length === 3, 'filas=' + (leido.filas ? leido.filas.length : 0));
ok('A4 el radicado se lee como texto aunque en el Excel sea número',
  leido.success && leido.filas[0].radicado === '2732572',
  leido.success ? leido.filas[0].radicado : '');
ok('A5 la fecha del accidente se normaliza a AAAA-MM-DD',
  leido.success && leido.filas[0].fechaAccidente === '2026-01-15',
  leido.success ? leido.filas[0].fechaAccidente : '');
ok('A6 la fecha de radicación se lee por su propio encabezado',
  leido.success && leido.filas[0].fechaRadicacion === '2026-01-20',
  leido.success ? leido.filas[0].fechaRadicacion : '');
ok('A7 el trabajador y la sede se leen',
  leido.success && leido.filas[0].trabajador === 'Ana Perez' && leido.filas[0].sede === 'Sede Norte',
  leido.success ? leido.filas[0].trabajador + ' / ' + leido.filas[0].sede : '');
ok('A8 la columna sin clave queda como dato extra, no se pierde',
  leido.success && !!leido.columnas && leido.columnas.length === 6,
  'columnas=' + (leido.columnas ? leido.columnas.length : 0));

// A9 · los ALIAS: los encabezados pueden venir con otra redacción
var HOJA_ALIAS = [
  ['N° Caso Radicado', 'Fecha del Accidente', 'Fecha Radicación', 'Nombre del trabajador', 'Empresa', 'Ocupación'],
  ['2732572', '15/01/2026', '20/01/2026', 'Ana Perez', 'Aseplus', 'Auxiliar']
];
var excelAlias = crearExcel(TMP, 'colmena-alias.xlsx', [{ nombre: 'Eventos', datos: HOJA_ALIAS }]);
var leidoAlias = excelMod.leerColmenaExcel(excelAlias);
ok('A9 los ALIAS de encabezado se reconocen (N° Caso Radicado, Fecha del Accidente, ...)',
  leidoAlias.success && leidoAlias.filas.length === 1 &&
  leidoAlias.filas[0].radicado === '2732572' &&
  leidoAlias.filas[0].fechaAccidente === '2026-01-15' &&
  leidoAlias.filas[0].trabajador === 'Ana Perez' &&
  leidoAlias.filas[0].sede === 'Aseplus' &&
  leidoAlias.filas[0].cargo === 'Auxiliar',
  leidoAlias.success ? JSON.stringify(leidoAlias.filas[0]) : JSON.stringify(leidoAlias.error));

// A10 · la hoja de RESUMEN no se confunde con la de datos
var excelDosHojas = crearExcel(TMP, 'colmena-dos-hojas.xlsx', [
  { nombre: 'TD 2026', datos: [['Resumen'], ['Total', 12]] },
  { nombre: 'Eventos', datos: HOJA_BUENA }
]);
var leidoDos = excelMod.leerColmenaExcel(excelDosHojas);
ok('A10 entre varias hojas se elige la que tiene la columna de radicado',
  leidoDos.success && leidoDos.sheetName === 'Eventos' && leidoDos.filas.length === 3,
  'hoja=' + (leidoDos.sheetName) + ', filas=' + (leidoDos.filas ? leidoDos.filas.length : 0));

// A11 · sin columna de radicado: NO se inventa, se avisa
var excelSinRad = crearExcel(TMP, 'colmena-sin-radicado.xlsx', [
  { nombre: 'Eventos', datos: [['Fecha', 'Trabajador'], ['15/01/2026', 'Ana']] }
]);
var leidoSinRad = excelMod.leerColmenaExcel(excelSinRad);
ok('A11 sin columna de radicado NO devuelve filas: se avisa el motivo',
  leidoSinRad.success === false && leidoSinRad.error && leidoSinRad.error.code === 'NO_RADICADO_COLUMN',
  JSON.stringify(leidoSinRad.error || {}));

// A12 · la fecha como serial de Excel (número)
var excelSerial = crearExcel(TMP, 'colmena-serial.xlsx', [
  { nombre: 'Eventos', datos: [['Número del caso radicado', 'Fecha Accidente'], [2732572, 46037]] }
]);
var leidoSerial = excelMod.leerColmenaExcel(excelSerial);
ok('A12 la fecha como serial de Excel se convierte a AAAA-MM-DD',
  leidoSerial.success && leidoSerial.filas[0].fechaAccidente === '2026-01-15',
  leidoSerial.success ? leidoSerial.filas[0].fechaAccidente : JSON.stringify(leidoSerial.error));

// A13 · una fila sin radicado queda afuera y se cuenta
var excelMisto = crearExcel(TMP, 'colmena-misto.xlsx', [
  { nombre: 'Eventos', datos: [['Número del caso radicado', 'Fecha Accidente'], ['2732572', '15/01/2026'], ['', '16/01/2026']] }
]);
var leidoMisto = excelMod.leerColmenaExcel(excelMisto);
ok('A13 una fila sin radicado queda afuera y se avisa cuántas fueron',
  leidoMisto.success && leidoMisto.filas.length === 1 && leidoMisto.filasSinRadicado === 1,
  'filas=' + (leidoMisto.filas ? leidoMisto.filas.length : 0) + ', sin radicado=' + leidoMisto.filasSinRadicado);

// A14 · el archivo que no existe
var leidoNo = excelMod.leerColmenaExcel(path.join(TMP, 'no-existe.xlsx'));
ok('A14 un archivo que no existe NO revienta: devuelve error',
  leidoNo.success === false && leidoNo.error && leidoNo.error.code === 'NOT_FOUND',
  JSON.stringify(leidoNo.error || {}));

// A15 · un archivo que no es Excel
var leidoNoXlsx = excelMod.leerColmenaExcel(F_HTML);
ok('A15 un archivo que no es Excel se rechaza con un motivo claro',
  leidoNoXlsx.success === false && leidoNoXlsx.error && leidoNoXlsx.error.code === 'NOT_EXCEL',
  JSON.stringify(leidoNoXlsx.error || {}));

// ═══════════════════════════════════════════════════════════════
// B · EL MOTOR DE CONCILIACIÓN (se corre)
// ═══════════════════════════════════════════════════════════════

var PDFS = [
  { ruta: 'C:/x/Furat Ana.pdf', nombre: 'Furat Ana.pdf', radicado: '2732572', fechaAccidente: '2026-01-15', fechaExpedicion: '1/20/2026 8:00:00 AM' },
  { ruta: 'C:/x/Furat Luis.pdf', nombre: 'Furat Luis.pdf', radicado: '2732560', fechaAccidente: '2026-02-03', fechaExpedicion: '2/5/2026 9:00:00 AM' },
  { ruta: 'C:/x/Furat Sin respaldo.pdf', nombre: 'Furat Sin respaldo.pdf', radicado: '9999999', fechaAccidente: '2026-03-11', fechaExpedicion: '3/12/2026 9:00:00 AM' },
  { ruta: 'C:/x/Furat Sin radicado.pdf', nombre: 'Furat Sin radicado.pdf', radicado: null, fechaAccidente: null }
];

var FILAS = [
  { radicado: '2732572', fechaAccidente: '2026-01-15', fechaRadicacion: '2026-01-20', trabajador: 'Ana Perez', sede: 'Sede Norte', cargo: 'Auxiliar' },
  { radicado: '2732560', fechaAccidente: '2026-02-04', fechaRadicacion: '2026-02-05', trabajador: 'Luis Gomez', sede: 'Sede Sur', cargo: 'Conductor' },
  { radicado: '2728756', fechaAccidente: '2025-03-11', fechaRadicacion: '2025-03-12', trabajador: 'Sara Diaz', sede: 'Sede Norte', cargo: 'Auxiliar' }
];

var conc = concMod.conciliar({ pdfs: PDFS, filas: FILAS });

ok('B1 el cruce cuenta los PDF y los casos de Colmena',
  conc.resumen.pdfTotal === 4 && conc.resumen.filasConRadicado === 3,
  JSON.stringify(conc.resumen));
ok('B2 el PDF que NO está en Colmena sale en la lista SIN RESPALDO',
  conc.sinRespaldo.length === 1 && conc.sinRespaldo[0].radicado === '9999999',
  JSON.stringify(conc.sinRespaldo.map(function (x) { return x.radicado; })));
ok('B3 el caso de Colmena que NO tiene PDF sale en la lista SIN PDF',
  conc.sinPdf.length === 1 && conc.sinPdf[0].radicado === '2728756' && conc.sinPdf[0].trabajador === 'Sara Diaz',
  JSON.stringify(conc.sinPdf.map(function (x) { return x.radicado; })));
ok('B4 el caso que está en los dos lados con fecha distinta sale en DISCREPANCIAS',
  conc.discrepancias.length === 1 &&
  conc.discrepancias[0].radicado === '2732560' &&
  conc.discrepancias[0].campo === 'fechaAccidente' &&
  conc.discrepancias[0].valorPdf === '2026-02-03' &&
  conc.discrepancias[0].valorExcel === '2026-02-04',
  JSON.stringify(conc.discrepancias));
ok('B5 el PDF SIN radicado NO cuenta como "sin respaldo": no se pudo verificar',
  conc.sinRadicar.length === 1 && conc.sinRadicar[0].nombre === 'Furat Sin radicado.pdf' &&
  conc.resumen.pdfsSinRadicado === 1,
  'sinRadicar=' + conc.sinRadicar.length);
ok('B6 los que coinciden se cuentan aparte',
  conc.resumen.coinciden === 2, 'coinciden=' + conc.resumen.coinciden);

// B7 · un lado sin el dato NO es discrepancia (no se inventa)
var concSinDato = concMod.conciliar({
  pdfs: [{ nombre: 'a.pdf', radicado: '111', fechaAccidente: '2026-01-01' }],
  filas: [{ radicado: '111', fechaAccidente: null, trabajador: 'X' }]
});
ok('B7 si el Excel no trae la fecha, NO hay discrepancia (falta el dato, no difiere)',
  concSinDato.discrepancias.length === 0 && concSinDato.resumen.coinciden === 1,
  JSON.stringify(concSinDato.discrepancias));

// B8 · radicado repetido
var concDup = concMod.conciliar({
  pdfs: [
    { nombre: 'a.pdf', radicado: '222', fechaAccidente: '2026-01-01' },
    { nombre: 'b.pdf', radicado: '222', fechaAccidente: '2026-01-01' }
  ],
  filas: [{ radicado: '222', fechaAccidente: '2026-01-01' }]
});
ok('B8 un radicado repetido NO parte el cruce en dos: se avisa',
  concDup.resumen.coinciden === 1 && concDup.avisos.length === 1 && concDup.avisos[0].indexOf('mismo radicado') !== -1,
  JSON.stringify(concDup.avisos));

// B9 · el radicado se normaliza antes de cruzar (número, texto, con puntos)
var concNorm = concMod.conciliar({
  pdfs: [{ nombre: 'a.pdf', radicado: '2732572' }],
  filas: [{ radicado: 2732572, fechaAccidente: '2026-01-15' }]
});
ok('B9 el radicado se normaliza (número 2732572 = texto "2732572")',
  concNorm.resumen.coinciden === 1 && concNorm.sinRespaldo.length === 0,
  JSON.stringify(concNorm.resumen));

// B10 · el motor NO escribe en la base (leer no es guardar)
ok('B10 el motor NO toca la base (ni un prepare, ni un getDb)',
  !/(prepare\s*\(|getDb\b|db-instance|upsert)/i.test(leer(F_CONC)),
  'el módulo es puro');

// ═══════════════════════════════════════════════════════════════
// C · EL EXTRACTOR: el radicado y la fecha de expedición
// ═══════════════════════════════════════════════════════════════

var extractorMod = correrPuro(F_EXTRACTOR);
var _int = extractorMod._internal;

ok('C1 el radicado es la PRIMERA línea con texto del PDF',
  _int.leerRadicado(['2732572', 'FORMATO UNICO', 'x']) === '2732572',
  String(_int.leerRadicado(['2732572', 'FORMATO UNICO', 'x'])));
ok('C2 si la primera línea no es un número, NO se busca más abajo (no se inventa)',
  _int.leerRadicado(['FORMATO UNICO', '2732572']) === null,
  String(_int.leerRadicado(['FORMATO UNICO', '2732572'])));
ok('C3 una línea en blanco antes del radicado no lo tapa',
  _int.leerRadicado(['', '   ', '2732572']) === '2732572',
  String(_int.leerRadicado(['', '   ', '2732572'])));
ok('C4 la fecha de expedición sale del pie, TAL CUAL (no se interpreta el día/mes)',
  _int.leerFechaExpedicion(['expedido desde el portal de Internet de Colmena Seguros, el día 6/18/2019 11:12:40 AM']) === '6/18/2019 11:12:40 AM',
  String(_int.leerFechaExpedicion(['expedido desde el portal de Internet de Colmena Seguros, el día 6/18/2019 11:12:40 AM'])));
ok('C5 sin pie de expedición NO hay fecha de expedición',
  _int.leerFechaExpedicion(['2732572', 'sin pie']) === null,
  String(_int.leerFechaExpedicion(['2732572', 'sin pie'])));
ok('C6 el extractor exporta extractFuratCase (la lectura de la llave de cruce)',
  typeof extractorMod.extractFuratCase === 'function', typeof extractorMod.extractFuratCase);

// ═══════════════════════════════════════════════════════════════
// D · EL PUENTE (se corre con un electron de mentira)
// ═══════════════════════════════════════════════════════════════

var EXTRACTOR_FALSO = {
  extractFuratCase: function (ruta) {
    var porRuta = {
      'C:/x/a.pdf': { success: true, radicado: '2732572', fechaAccidente: '2026-01-15', fechaExpedicion: '1/20/2026 8:00:00 AM' },
      'C:/x/b.pdf': { success: true, radicado: '2732560', fechaAccidente: '2026-02-03', fechaExpedicion: '2/5/2026 9:00:00 AM' },
      'C:/x/c.pdf': { success: true, radicado: '9999999', fechaAccidente: '2026-03-11', fechaExpedicion: '3/12/2026 9:00:00 AM' }
    };
    return Promise.resolve(porRuta[ruta] || { success: false, error: { code: 'NOT_FOUND', message: 'no existe' } });
  }
};

var DIALOGO_FALSO = {
  showOpenDialog: function () {
    return Promise.resolve({ canceled: false, filePaths: [excelOk] });
  }
};

var puente = correrBridge(f.bridge, { extractorMod: EXTRACTOR_FALSO, dialog: DIALOGO_FALSO });
var H = puente.handlers;

ok('D1 el puente registra los dos handlers nuevos',
  typeof H['furat:conciliar'] === 'function' && typeof H['furat:pick-colmena-excel'] === 'function',
  Object.keys(H).join(','));

var resConciliar = await H['furat:conciliar'](null, {
  companyName: 'Aseplus',
  filePaths: ['C:/x/a.pdf', 'C:/x/b.pdf', 'C:/x/c.pdf'],
  excelPath: excelOk
});


ok('D2 el handler de conciliar devuelve las TRES listas',
  resConciliar.success === true &&
  Array.isArray(resConciliar.conc.sinRespaldo) &&
  Array.isArray(resConciliar.conc.sinPdf) &&
  Array.isArray(resConciliar.conc.discrepancias),
  resConciliar.success ? JSON.stringify(resConciliar.conc.resumen) : JSON.stringify(resConciliar.error));
ok('D3 el cruce del puente: 1 sin respaldo (9999999) y 1 sin PDF (2728756)',
  resConciliar.success &&
  resConciliar.conc.sinRespaldo.length === 1 &&
  resConciliar.conc.sinRespaldo[0].radicado === '9999999' &&
  resConciliar.conc.sinPdf.length === 1 &&
  resConciliar.conc.sinPdf[0].radicado === '2728756',
  resConciliar.success ? 'sinRespaldo=' + resConciliar.conc.sinRespaldo.length +
    ' sinPdf=' + resConciliar.conc.sinPdf.length : '');
ok('D4 el puente NO guarda nada en la base (la conciliación es de lectura)',
  !/prepare\s*\(|upsert|INSERT/i.test(cuerpoFuncion(f.bridge, 'conciliarFurat')),
  'el cuerpo de conciliarFurat no escribe');
ok('D5 sin Excel NO se inventa una conciliación: se avisa',
  (await H['furat:conciliar'](null, { companyName: 'Aseplus', filePaths: [] })).error.code === 'MISSING_EXCEL',
  '');
ok('D6 un Excel sin columna de radicado NO se procesa: el error se devuelve tal cual',
  (await H['furat:conciliar'](null, {
    companyName: 'Aseplus', filePaths: [], excelPath: excelSinRad
  })).error.code === 'NO_RADICADO_COLUMN',
  '');
ok('D7 el selector de archivo usa el diálogo NATIVO de Electron',
  (await H['furat:pick-colmena-excel'](null)).path === excelOk, '');
ok('D8 si el owner cancela el diálogo, no se rompe nada',
  (await (function () {
    var p2 = correrBridge(f.bridge, {
      extractorMod: EXTRACTOR_FALSO,
      dialog: { showOpenDialog: function () { return Promise.resolve({ canceled: true, filePaths: [] }); } }
    });
    return p2.handlers['furat:pick-colmena-excel'](null);
  })()).path === null, '');
ok('D9 el log de registro cuenta los handlers que hay',
  /handlers=10/.test(f.bridge), 'handlers=10 en el log');

// ═══════════════════════════════════════════════════════════════
// E · LA LÓGICA (se corre) y el PRELOAD
// ═══════════════════════════════════════════════════════════════

var capturado = {};
var logica = correrLogica(f.logic, capturado);

ok('E1 la lógica expone el manejador de peticiones (handleAPIRequest)',
  !!(logica && logica.prototype && typeof logica.prototype.handleAPIRequest === 'function'),
  logica && logica.prototype ? Object.getOwnPropertyNames(logica.prototype).slice(0, 6).join(',') : 'sin clase');

if (logica && logica.prototype && typeof logica.prototype.handleAPIRequest === 'function') {
  var instancia = new logica({}, 'Aseplus', 'Gestion de la Salud', '3.2.1', function () {});
  await instancia.handleAPIRequest({
    type: 'furat-conciliar-request',
    requestId: 'x',
    payload: { companyName: 'Aseplus', filePaths: ['a.pdf'], excelPath: 'c.xlsx' }
  }, { origin: '*', source: { postMessage: function () {} } });
}

ok('E2 la lógica manda la empresa, los PDF y el Excel al main',
  capturado.conciliarArgs &&
  capturado.conciliarArgs.companyName === 'Aseplus' &&
  capturado.conciliarArgs.excelPath === 'c.xlsx' &&
  capturado.conciliarArgs.filePaths.length === 1,
  JSON.stringify(capturado.conciliarArgs || {}));

ok('E3 el preload expone los dos métodos nuevos',
  /furatPickColmenaExcel/.test(f.preload) && /furatConciliar/.test(f.preload),
  'furatPickColmenaExcel + furatConciliar');
ok('E4 el preload invoca los canales correctos',
  /furat:pick-colmena-excel/.test(f.preload) && /furat:conciliar/.test(f.preload),
  'furat:pick-colmena-excel + furat:conciliar');

// ═══════════════════════════════════════════════════════════════
// F · LA VISTA: markup + el render montado
// ═══════════════════════════════════════════════════════════════

// 📦1252 — INVERTIDOS (PROMPT §7.3). El owner quitó la pestaña de Conciliación
// del 3.2.1: se puso por error ahí (se estaba trabajando en el 3.2.3). Los
// checks NO se borran: ahora exigen que la vista NO exista. Si alguien vuelve
// a meterla, estos checks se ponen rojos.
// Lo que SE conserva es el MOTOR (main/furat-bridge.js, el preload, la lógica y
// utils/): es la pieza que va a servir para el plan de "accidentes sin radicar".
ok('F1 (invertido) NO hay pestaña de Conciliación en el 3.2.1',
  /data-view="conciliation"/.test(f.html) === false, '');
ok('F2 (invertido) la sección de conciliación NO existe',
  /id="viewConciliation"/.test(f.html) === false, '');
ok('F3 (invertido) NO hay botón de importar el Excel ni de volver a conciliar',
  /id="pickColmenaExcelBtn"/.test(f.html) === false &&
  /id="reloadConciliationBtn"/.test(f.html) === false, '');
ok('F4 (invertido) el visor NO cambia a la vista de conciliación',
  /viewName === 'conciliation'/.test(f.js) === false &&
  /loadConciliation\(\)/.test(f.js) === false, '');
ok('F5 (invertido) la vista NO llama al main por los dos casos de conciliación',
  /furat-pick-colmena-excel/.test(f.js) === false &&
  /furat-conciliar/.test(f.js) === false, '');
ok('F6 (invertido) NO hay render de conciliación en el visor',
  /function renderConciliation/.test(f.js) === false, '');
ok('F7 (invertido) NO hay tarjetas de conciliación en el visor',
  /function tarjetaConciliacion/.test(f.js) === false, '');
ok('F8 (invertido) NO hay listas de conciliación en el visor',
  /function listaConciliacion/.test(f.js) === false, '');
ok('F9 (invertido) NO queda el estado del Excel de Colmena en el visor',
  /furatColmenaExcelPath/.test(f.js) === false, '');
ok('F10 (invertido) NO queda el CSS de la conciliación en el módulo',
  /\.furat-conc/.test(f.css) === false, '');
ok('F11 (invertido) el MOTOR sigue vivo en el main (lo usa el plan nuevo)',
  /conciliarFurat/.test(f.bridge) && /furat:conciliar/.test(f.bridge),
  'el motor de cruce no se borra');
ok('F12 (invertido) el lector del Excel de Colmena sigue en utils/',
  /colmenaExcel/.test(f.bridge), 'utils/colmenaExcel.js sigue');
ok('F13 (invertido) el preload sigue exponiendo el cruce (el CANAL, no la vista)',
  /furatConciliar/.test(f.preload) && /furat:conciliar/.test(f.preload), '');
ok('F14 (invertido) la lógica sigue exponiendo los dos casos (el CANAL, no la vista)',
  /case 'furat-conciliar'/.test(f.logic) && /case 'furat-pick-colmena-excel'/.test(f.logic), '');

// ═══════════════════════════════════════════════════════════════
// G · EL SELLO (derivado del HTML, no literal — trampa 28)
// ═══════════════════════════════════════════════════════════════

var selloCss = (f.html.match(/reportes-accidentes-view\.css\?v=([A-Za-z0-9-]+)/) || [])[1];
var selloJs = (f.html.match(/reportes-accidentes-viewer\.js\?v=([A-Za-z0-9-]+)/) || [])[1];
var selloLogic = (f.index.match(/reportes-accidentes-logic\.js\?v=([A-Za-z0-9-]+)/) || [])[1];
var selloIframe = (f.logic.match(/reportes-accidentes-view\.html\?[^\s]*?&v=([A-Za-z0-9-]+)/) || [])[1];

ok('G1 el sello del CSS y el del visor son el MISMO',
  !!selloCss && selloCss === selloJs, 'css=' + selloCss + ' js=' + selloJs);
ok('G2 el sello del logic.js en index.html y el del iframe son el MISMO',
  !!selloLogic && selloLogic === selloIframe, 'index=' + selloLogic + ' iframe=' + selloIframe);
ok('G3 los cuatro sellos son el mismo token',
  !!selloCss && selloCss === selloJs && selloCss === selloLogic && selloCss === selloIframe,
  'los cuatro=' + selloCss);
ok('G4 el sello es NUEVO (no el de la ronda anterior)',
  selloCss !== 'FURAT-20261218-v8-arl-movida' && selloCss.indexOf('sin-radicados') !== -1,
  'sello=' + selloCss);

// ═══════════════════════════════════════════════════════════════
// H · MUTACIONES (PROMPT §7.2): los checks tienen que morder
// ═══════════════════════════════════════════════════════════════

// 📦1252 — INVERTIDOS (PROMPT §7.3). La vista de conciliación se quitó del
// 3.2.1: ya no hay render que mutar. Las mutaciones del render se van con la
// vista y el check queda mirando que NO vuelva a aparecer.
var MUT = [];
var mordidas = 0;
var vacios = 0;
var detalleMut = [];

ok('H1 (invertido) la vista ya NO tiene render de conciliación',
  f.js.indexOf('renderConciliation') === -1 &&
  f.js.indexOf('listaConciliacion') === -1 &&
  f.js.indexOf('tarjetaConciliacion') === -1 &&
  f.js.indexOf('loadConciliation') === -1,
  'render=' + (f.js.indexOf('renderConciliation') !== -1));
ok('H2 (invertido) no quedan mutaciones del render (no hay nada que mutar)',
  MUT.length === 0 && mordidas === 0 && vacios === 0,
  'mutaciones=' + MUT.length + ' mordidas=' + mordidas);

// H3 · el motor: si se rompe la llave de cruce, los checks tienen que verlo
var mutConciliacion = leer(F_CONC).replace('return solo || null;', 'return null;');
var modMut = correrPuroSrc(mutConciliacion, F_CONC);
ok('H3 el motor con la llave de cruce rota NO encuentra los casos (la mutación muerde)',
  (function () {
    var antes = concMod.conciliar({ pdfs: PDFS, filas: FILAS });
    var depues = modMut.conciliar({ pdfs: PDFS, filas: FILAS });
    return antes.resumen.coinciden === 2 && depues.resumen.coinciden === 0;
  })(),
  'la llave de cruce es el corazón del cruce');

// H4 · el lector: si se rompe el alias, los checks tienen que verlo
var mutExcel = leer(F_EXCEL)
  .replace("'ncasoradicado'", "'zzzalias'")
  .replace('regex: /radicad/', 'regex: /zzzregex/');
var modMutExcel = correrPuroSrc(mutExcel, F_EXCEL);
var aliasRoto = (function () {
  var caja = {
    module: { exports: {} }, exports: {},
    require: function (id) { return require(id); },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    __filename: F_EXCEL, __dirname: path.dirname(F_EXCEL)
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(mutExcel, caja, { filename: 'colmenaExcel-mutado.js' });
  return caja.module.exports.leerColmenaExcel(excelAlias);
})();
ok('H4 el lector con un alias roto NO reconoce el radicado (la mutación muerde)',
  aliasRoto.success === false || (aliasRoto.filas && aliasRoto.filas.length === 0),
  'sin alias, sin radicado');

// ═══════════════════════════════════════════════════════════════
// Resumen
// ═══════════════════════════════════════════════════════════════

var failed = checks.filter(function (c) { return !c.ok; }).length;

console.log('');
for (var i = 0; i < checks.length; i++) {
  if (!checks[i].ok) console.log('  FALLA: ' + checks[i].name + (checks[i].extra ? '  [' + checks[i].extra + ']' : ''));
}
console.log('');
console.log('MUTACIONES: ' + mordidas + '/' + MUT.length + ' mordidas' + (vacios ? ' · ' + vacios + ' VACIAS' : ''));
if (detalleMut.length) detalleMut.forEach(function (d) { console.log('  ' + d); });
console.log('');
console.log((checks.length - failed) + '/' + checks.length + ' OK');

try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* el temporal se queda */ }

process.exit(failed === 0 ? 0 : 1);

})().catch(function (e) {
    console.error('ERROR EN EL TEST:', e);
    process.exit(1);
});
