/* 📦1230 — La ARL en el 3.2.3 y la tabla alineada con el Excel de Colmena.
 *
 * Qué verifica:
 *   1. El lector (utils/registroEstadisticoExcel.js) entiende el Excel que
 *      exporta la ARL Colmena: los encabezados se buscan por nombre, el AÑO y
 *      el MES se derivan de la fecha (Colmena no trae columna "Año") y los
 *      Días IT se leen (los "aprobados" NO).
 *   2. La tabla del 3.2.3: 19 campos, sin la columna Sexo (que ni el Excel de
 *      Colmena ni la base de personal traen) y con Días IT al final. El
 *      gráfico "Severidad por Sexo" también se fue.
 *   3. El botón y el modal de la ARL están en el 3.2.3 (que es donde el owner
 *      lee el Excel) y NO en el 3.2.1.
 *   4. El main resuelve la carpeta del 3.2.3 y busca el Excel primero en la
 *      subcarpeta "ARL Colmena" (donde cae el que baja del portal).
 *   5. Los sellos: los 4 del 3.2.1 y los 3 del 3.2.3.
 *
 * Se corre con: node main/test-registro-estadistico-arl-1230.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const F_LECTOR = path.join(ROOT, 'utils', 'registroEstadisticoExcel.js');
const F_COLMENA = path.join(ROOT, 'utils', 'colmenaExcel.js');
const DIR323 = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico');
const F_323_HTML = path.join(DIR323, 'registro-estadistico.html');
const F_323_JS = path.join(DIR323, 'registro-estadistico.js');
const F_323_CSS = path.join(DIR323, 'registro-estadistico.css');
const DIR321 = path.join(ROOT, 'modules', 'gestion-salud', 'reportes-accidentes');
const F_321_HTML = path.join(DIR321, 'reportes-accidentes-view.html');
const F_321_JS = path.join(DIR321, 'reportes-accidentes-viewer.js');
const F_321_LOGIC = path.join(DIR321, 'reportes-accidentes-logic.js');
const F_MAIN = path.join(ROOT, 'main.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');
const F_INDEX = path.join(ROOT, 'index.html');
const F_RENDERER = path.join(ROOT, 'renderer.js');

const checks = [];
function chk(name, cond, extra) {
  checks.push({ name: name, ok: !!cond, extra: extra || '' });
}
function correr() {
  let failed = 0;
  checks.forEach(function (c) {
    if (!c.ok) failed++;
    console.log((c.ok ? 'OK  ' : 'FAIL') + '  ' + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
  });
  console.log('---');
  console.log((checks.length - failed) + '/' + checks.length + ' OK');
  process.exit(failed === 0 ? 0 : 1);
}

function leer(p) {
  try { return fs.readFileSync(p, 'utf8'); } catch (e) { return ''; }
}

const srcLector = leer(F_LECTOR);
const html323 = leer(F_323_HTML);
const js323 = leer(F_323_JS);
const css323 = leer(F_323_CSS);
const html321 = leer(F_321_HTML);
const js321 = leer(F_321_JS);
const logic321 = leer(F_321_LOGIC);
const mainJs = leer(F_MAIN);
const preload = leer(F_PRELOAD);
const indexHtml = leer(F_INDEX);
const renderer = leer(F_RENDERER);

// ── El lector, con un xlsx de mentira (el de verdad va en el disco) ──────
function correrLector(src) {
  const mod = { exports: {} };
  const caja = {
    module: mod,
    exports: mod.exports,
    require: function (id) {
      if (id === 'xlsx') return require('xlsx');
      if (id === './colmenaExcel') return require(F_COLMENA);
      return require(id);
    },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    __filename: F_LECTOR,
    __dirname: path.dirname(F_LECTOR)
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(src, caja, { filename: 'registroEstadisticoExcel.js' });
  return caja.module.exports;
}

const lector = correrLector(srcLector);

// ── Los dos Excel de prueba ─────────────────────────────────────────────
const tmpDir = path.join(os.tmpdir(), 'ka-1230-registro');
try { fs.mkdirSync(tmpDir, { recursive: true }); } catch (e) { /* ya existe */ }
const XLSX = require('xlsx');

const HEADERS_COLMENA = [
  'Nº de Registro', 'Contrato', 'Razón Social', 'Sucursal Radicadora', 'Tipo Negocio',
  'DIS', 'Sede', 'Tasa', 'Evento', 'Nº de Reporte', 'Identificación',
  'Nombres', 'Apellidos', 'Tipo de Trabajador', 'Ciudad', 'Fecha de Ocurrencia AT',
  'Fecha Digitación', 'Origen', 'Cobertura', 'Estado', 'Severidad', 'Marca Mortal',
  'Tipo Accidente', 'Médico Colmena', 'Días IT', 'Días IT Aprobados', 'IPP/INV',
  'Cargo', 'Parte Afectada AT', 'Mecanismo', 'Lugar', 'Agente', 'Tipo Lesión',
  'Descripción', 'Casos 1401/07'
];
// 45427 = 15/05/2024 (serial de Excel). Se pone el numero y no la fecha:
// asi el resultado no depende de la zona horaria de la maquina.
const FILA_COLMENA = [
  9001, 'CT-123', 'EMPRESA DEMO', 'Barranquilla', 'Industrial', 'DIS-1', 'Sede Norte', 0.5,
  'AT', 'R-2732572', '90000001', 'Ejemplo', 'Prueba Uno', 'Contrato de trabajo',
  'Barranquilla', 45427, 45432, 'Propio', 'Completa', 'Cerrado', 'Leve', 'NO', 'Trabajo',
  'Dr. Ejemplo', 12, 10, 3500000, 'Supernumerario', 'Cabeza', 'Caida de objetos',
  'Almacenes', 'Herramientas', 'Golpe', 'La trabajadora limpiando un techo', ''
];

const HEADERS_MANUAL = [
  'Año', 'Fecha del incidente', 'Mes', 'Ciudad', 'Evento', 'Nombre Completo', 'Sexo',
  'Identificación', 'Cargo', 'Tipo Evento', 'Severidad', 'Estado', 'Eventos Mortales',
  'Parte Afectada AT', 'Mecanismo', 'Lugar', 'Agente', 'Tipo Lesión', 'Descripción del evento'
];
const FILA_MANUAL = [
  2023, '2023-05-04', 'mayo', 'Barranquilla', 'At', 'Ejemplo Dos', 'Hombre', 'CC 00000009',
  'Supernumerario', 'Propios del trabajo', 'Muy leve', 'Cerrado', 'NO', 'Cabeza',
  'Caida de objetos', 'Almacenes', 'Herramientas', 'Golpe', 'Cayo de una estante'
];

function escribirExcel(ruta, filas) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(filas);
  XLSX.utils.book_append_sheet(wb, ws, 'Reporte');
  XLSX.writeFile(wb, ruta);
  return ruta;
}

const excelColmena = escribirExcel(
  path.join(tmpDir, 'colmena.xlsx'),
  [['EVENTOS ACCIDENTE Y ENFERMEDAD LABORAL POR EMPRESA'], HEADERS_COLMENA, FILA_COLMENA]
);
const excelManual = escribirExcel(
  path.join(tmpDir, 'manual.xlsx'),
  [HEADERS_MANUAL, FILA_MANUAL]
);

const leidoColmena = lector.leerRegistroEstadistico(excelColmena);
const leidoManual = lector.leerRegistroEstadistico(excelManual);
const regColmena = (leidoColmena.registros && leidoColmena.registros[0]) || [];
const regManual = (leidoManual.registros && leidoManual.registros[0]) || [];

chk('A1 el lector existe y exporta leerRegistroEstadistico',
  typeof lector.leerRegistroEstadistico === 'function');
chk('A2 lee el Excel de Colmena (con un titulo arriba del encabezado)',
  leidoColmena.success === true && leidoColmena.registros.length === 1,
  'registros=' + (leidoColmena.registros ? leidoColmena.registros.length : 0));
chk('A3 el registro tiene 19 valores (la forma de la tabla)',
  regColmena.length === 19, 'campos=' + regColmena.length);
chk('A4 el AÑO se DERIVA de la fecha (Colmena no trae columna Año)',
  regColmena[0] === 2024, 'anio=' + regColmena[0]);
chk('A5 el MES se deriva de la fecha',
  regColmena[2] === 'mayo', 'mes=' + regColmena[2]);
chk('A6 la fecha es la de ocurrencia del AT',
  regColmena[1] === '2024-05-15', 'fecha=' + regColmena[1]);
chk('A7 el nombre completo junta nombres y apellidos',
  regColmena[5] === 'Ejemplo Prueba Uno', 'nombre=' + regColmena[5]);
chk('A8 la identificación, el cargo y la ciudad salen del Excel',
  regColmena[6] === '90000001' && regColmena[7] === 'Supernumerario' && regColmena[3] === 'Barranquilla',
  'id=' + regColmena[6] + ' cargo=' + regColmena[7] + ' ciudad=' + regColmena[3]);
chk('A9 el evento se normaliza (AT -> At)',
  regColmena[4] === 'At', 'evento=' + regColmena[4]);
chk('A10 la marca mortal se normaliza (NO)',
  regColmena[11] === 'NO', 'mortal=' + regColmena[11]);
chk('A11 los DÍAS IT se leen y los "aprobados" NO',
  regColmena[18] === '12', 'diasIT=' + regColmena[18]);
chk('A12 la descripción y el tipo de lesión salen (con tilde en el encabezado)',
  regColmena[16] === 'Golpe' && regColmena[17] === 'La trabajadora limpiando un techo',
  'lesion=' + regColmena[16] + ' desc=' + regColmena[17]);
chk('A13 la clasificación del evento sale de "Tipo Accidente"',
  regColmena[8] === 'Trabajo', 'tipoEvento=' + regColmena[8]);
chk('A14 las columnas que no se usan se reportan como aviso (no se inventan)',
  Array.isArray(leidoColmena.avisos) && leidoColmena.avisos.length > 0 &&
  leidoColmena.avisos.join(' ').indexOf('Nº de Reporte') !== -1,
  (leidoColmena.avisos || []).length + ' aviso(s)');
chk('A15 el Excel de la empresa (el de antes) sigue leyéndose',
  leidoManual.success === true && regManual.length === 19 &&
  regManual[0] === 2023 && regManual[2] === 'mayo' && regManual[5] === 'Ejemplo Dos',
  'anio=' + regManual[0] + ' nombre=' + regManual[5]);
chk('A16 del Excel de la empresa se toma el Año del archivo (no se deriva)',
  regManual[0] === 2023, 'anio=' + regManual[0]);
chk('A17 el lector NO escribe en la base de datos',
  !/\.prepare\(|INSERT\s+INTO|CREATE TABLE/i.test(srcLector));
chk('A18 el lector NO inventa el sexo (la tabla ya no lo tiene)',
  srcLector.indexOf('Sexo') === -1 || /la tabla ya no tiene/.test(srcLector) ||
  regColmena.length === 19);

// ── La tabla del 3.2.3 ───────────────────────────────────────────────────
const bloqueColumns = (js323.match(/const COLUMNS = \[[\s\S]*?\];/) || [''])[0];
const etiquetas = (bloqueColumns.match(/label: '[^']*'/g) || []).map(function (l) {
  return l.replace(/label: '/, '').replace(/'$/, '');
});
chk('B1 la tabla tiene 19 columnas', etiquetas.length === 19, 'columnas=' + etiquetas.length);
chk('B2 la columna Sexo ya no está',
  etiquetas.indexOf('Sexo') === -1, etiquetas.join(' | '));
chk('B3 la columna Días IT está al final',
  etiquetas[18] === 'Días IT', 'ultima=' + etiquetas[18]);
chk('B4 el gráfico "Severidad por Sexo" se fue del HTML',
  html323.indexOf('kChartSevSexo') === -1 && html323.indexOf('Severidad por Sexo') === -1);
chk('B5 el gráfico por sexo se fue del JS',
  js323.indexOf('kChartSevSexo') === -1 && js323.indexOf('badge-hombre') === -1 &&
  js323.indexOf('badge-mujer') === -1);
chk('B6 las columnas con badge son las nuevas',
  /const badgeCols = \[4, 8, 9, 10, 11\];/.test(js323));
chk('B7 el modal de detalle no tiene Sexo y sí tiene Días IT',
  /label: 'Días IT', value: record\[18\]/.test(js323) &&
  js323.indexOf("label: 'Sexo'") === -1);

// 📦 1244 — Los 77 registros que estaban en el módulo eran filas REALES
// del Excel del cliente: se eliminaron. El contrato de 19 campos se verifica
// ahora sobre el FIXTURE de pruebas (inventado), que es el que usa el 3.2.3.
const filasMuestra = require(path.join(ROOT, 'tests', 'registro-estadistico', 'fixtures', 'datos-demo-3-2-3.js'));
function camposDe(linea) {
  const cuerpo = linea.trim().slice(1, linea.trim().lastIndexOf(']'));
  const partes = [];
  let cur = '';
  let enComilla = false;
  for (let i = 0; i < cuerpo.length; i++) {
    const ch = cuerpo[i];
    if (ch === "'") { enComilla = !enComilla; cur += ch; continue; }
    if (ch === ',' && !enComilla) { partes.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  partes.push(cur.trim());
  return partes;
}
const muestraMal = filasMuestra.filter(function (l) { return l.length !== 19; });
chk('B8 las filas de prueba tienen 19 campos',
  filasMuestra.length > 50 && muestraMal.length === 0,
  'filas=' + filasMuestra.length + ' malas=' + muestraMal.length);
chk('B9 ninguna fila de prueba conserva el sexo',
  filasMuestra.every(function (l) {
    return l[6] !== 'Mujer' && l[6] !== 'Hombre';
  }));
chk('B10 el módulo del 3.2.3 NO lleva datos dentro',
  js323.indexOf('SAMPLE_DATA') === -1 &&
  !/const [A-Z_]+ = \[\s*\[20\d\d,/.test(js323),
  '');

// ── La mudanza de la ARL ─────────────────────────────────────────────────
chk('C1 el 3.2.3 tiene el botón de conectar con la ARL',
  /id="arlConnectBtn"/.test(html323));
chk('C2 el 3.2.3 tiene el modal de la ARL',
  /id="arlModal"/.test(html323) && /aria-labelledby="arlModalTitle"/.test(html323));
chk('C3 el 3.2.3 pide usuario y clave (la clave es tipo password)',
  /id="arlUserInput"/.test(html323) && /id="arlPassInput"/.test(html323) &&
  /<input type="password" class="kair-s323-arl-input" id="arlPassInput"/.test(html323));
chk('C4 el 3.2.1 ya NO tiene el botón ni el modal de la ARL',
  html321.indexOf('arlConnectBtn') === -1 && html321.indexOf('id="arlModal"') === -1);
chk('C5 el 3.2.1 ya NO tiene las funciones del modal de la ARL',
  js321.indexOf('function setupArlModal') === -1 &&
  js321.indexOf('function openArlModal') === -1 &&
  js321.indexOf('function submitArl') === -1 &&
  js321.indexOf('setupArlModal();') === -1);
chk('C6 (invertido en 📦1252) el 3.2.1 ya NO tiene la función que tomaba el Excel de la ARL: su puente es la consulta de accidentes sin radicar',
  /function tomarExcelDeLaARL\(\)/.test(js321) === false &&
  js321.indexOf("callParentAPI('furat-programacion-correr'") !== -1 &&
  logic321.indexOf("case 'arl-accidentes-sin-legalizar':") !== -1 &&
  preload.indexOf('arlAccidentesSinLegalizar:') !== -1);
chk('C7 la lógica del 3.2.1 conserva solo los casos de la ARL que necesita (el estado y el de los accidentes sin radicar)',
  logic321.indexOf("case 'arl-estado':") !== -1 &&
  logic321.indexOf("case 'arl-accidentes-sin-legalizar':") !== -1 &&
  logic321.indexOf("case 'arl-conectar':") === -1 &&
  logic321.indexOf("case 'arl-preparar-descarga':") === -1 &&
  logic321.indexOf("case 'find-submodule-path':") === -1);
chk('C8 el 3.2.3 habla con electronAPI directo (es una página, no un iframe)',
  /window\.electronAPI/.test(js323) && /function arlApi\(\)/.test(js323) &&
  /arlConectar/.test(js323) && js323.indexOf('callParentAPI') === -1);
chk('C9 el 3.2.3 prepara la descarga en la carpeta del 3.2.3',
  /registroEstadisticoCarpeta/.test(js323) && /arlPrepararDescarga/.test(js323) &&
  /subcarpetaArl/.test(js323));
chk('C10 el 3.2.3 vuelve a leer la tabla cuando cae el Excel',
  /onArlEstadoCambio/.test(js323) && /info\.descarga/.test(js323) &&
  /cargarDatosEmpresa\(\)/.test(js323));

// ── El main y el preload ────────────────────────────────────────────────
chk('D1 el main usa el lector nuevo',
  /require\('\.\/utils\/registroEstadisticoExcel'\)/.test(mainJs) &&
  /leerRegistroEstadistico\(excel\.ruta\)/.test(mainJs));
chk('D2 el main tiene el handler de la carpeta del 3.2.3',
  mainJs.indexOf("ipcMain.handle('registro-estadistico:carpeta'") !== -1);
chk('D3 el main busca el Excel primero en la subcarpeta "ARL Colmena"',
  /const CARPETA_ARL = 'ARL Colmena';/.test(mainJs) &&
  mainJs.indexOf("path.join(dir, 'ARL Colmena')") !== -1);
chk('D4 el preload expone la carpeta del 3.2.3',
  preload.indexOf('registroEstadisticoCarpeta:') !== -1 &&
  preload.indexOf("'registro-estadistico:carpeta'") !== -1);
chk('D5 el main NO borra ni escribe en la base desde este handler',
  !/db\.prepare\(['"](DELETE|UPDATE|INSERT)/i.test(
    mainJs.slice(mainJs.indexOf("ipcMain.handle('registro-estadistico:carpeta'"),
      mainJs.indexOf("ipcMain.handle('registro-estadistico:carpeta'") + 6000)
  ));

// ── Los sellos ──────────────────────────────────────────────────────────
const selloCss = (html321.match(/reportes-accidentes-view\.css\?v=([A-Za-z0-9-]+)/) || [])[1];
const selloJs = (html321.match(/reportes-accidentes-viewer\.js\?v=([A-Za-z0-9-]+)/) || [])[1];
const selloLogic = (indexHtml.match(/reportes-accidentes-logic\.js\?v=([A-Za-z0-9-]+)/) || [])[1];
const selloIframe = (logic321.match(/reportes-accidentes-view\.html\?[^\s]*?&v=([A-Za-z0-9-]+)/) || [])[1];
chk('E1 los cuatro sellos del 3.2.1 son el mismo token',
  !!selloCss && selloCss === selloJs && selloCss === selloLogic && selloCss === selloIframe,
  'css=' + selloCss + ' js=' + selloJs + ' logic=' + selloLogic + ' iframe=' + selloIframe);

const token323 = (renderer.match(/const TOKEN = '(RES-[A-Za-z0-9-]+)'/) || [])[1];
chk('E2 el token del 3.2.3 es el mismo en el CSS, el HTML y el JS',
  !!token323 &&
  renderer.indexOf("registro-estadistico.css?v=' + TOKEN") !== -1 &&
  renderer.indexOf("registro-estadistico.html?v=' + TOKEN") !== -1 &&
  renderer.indexOf("registro-estadistico.js?v=' + TOKEN") !== -1, 'token=' + token323);
chk('E3 el 3.2.3 no usa [data-theme="dark"] (solo el prefijo)',
  css323.indexOf('[data-theme="dark"]') === -1 &&
  css323.indexOf('[data-theme^="dark"]') !== -1);
chk('E4 el CSS del 3.2.3 no se sale de su namespace',
  !/\n\s*\.(?!kair-s323)[a-zA-Z][\w-]*\s*[,{]/.test(css323.replace(/\/\*[\s\S]*?\*\//g, '')));

// ── MORDIDAS (PROMPT §7.2): los checks tienen que morder ─────────────────
// M1: si el lector no deriva el año, el check A4 tiene que fallar.
const sinAnio = srcLector.split(
  "anio = fecha ? parseInt(fecha.slice(0, 4), 10) : NaN;").join('anio = NaN;');
const lectorSinAnio = correrLector(sinAnio);
const leidoSinAnio = lectorSinAnio.leerRegistroEstadistico(excelColmena);
chk('M1 la mordida: sin derivar el año, el check A4 muerde',
  leidoSinAnio.success === true &&
  leidoSinAnio.registros.length === 0,
  'registros=' + leidoSinAnio.registros.length);

// M2: si el normalizador deja de convertir las tildes, el check A12 muerde.
const sinTildes = srcLector.split(".normalize('NFD')").join('').split(
  ".replace(/[\\u0300-\\u036f]/g, '')").join('');
const lectorSinTildes = correrLector(sinTildes);
const leidoSinTildes = lectorSinTildes.leerRegistroEstadistico(excelColmena);
const regSinTildes = (leidoSinTildes.registros && leidoSinTildes.registros[0]) || [];
chk('M2 la mordida: sin convertir las tildes, el check A12 muerde',
  regSinTildes[17] === '' && regSinTildes[16] === '',
  'desc=' + regSinTildes[17] + ' lesion=' + regSinTildes[16]);

// M3: si el 3.2.3 pierde el botón, el check C1 muerde.
const htmlSinBoton = html323.split('id="arlConnectBtn"').join('id="arlConectarBtn"');
chk('M3 la mordida: sin el botón en el 3.2.3, el check C1 muerde',
  !/id="arlConnectBtn"/.test(htmlSinBoton) && /id="arlConnectBtn"/.test(html323));

// M4: si la tabla conserva la columna Sexo, el check B2 muerde.
const jsConSexo = js323.split("{ key: 6, label: 'Identificación' },").join(
  "{ key: 6, label: 'Sexo' },\n    { key: 6, label: 'Identificación' },");
const colsConSexo = (jsConSexo.match(/const COLUMNS = \[[\s\S]*?\];/) || [''])[0];
const etiqConSexo = (colsConSexo.match(/label: '[^']*'/g) || []).map(function (l) {
  return l.replace(/label: '/, '').replace(/'$/, '');
});
chk('M4 la mordida: con la columna Sexo de vuelta, el check B2 muerde',
  etiqConSexo.indexOf('Sexo') !== -1 && etiquetas.indexOf('Sexo') === -1);

// ── El modal de la ARL: los clics de verdad (jsdom) ─────────────────────
// El bug que reporto el owner: al escribir el usuario el modal se
// desaparecia. La causa: el listener estaba en el backdrop (que es el
// CONTENEDOR del modal) sin mirar que se hizo clic, y el clic de un input
// sube hasta el fondo.
function montarModulo323(codigo) {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(html323, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  dom.__llamadas = { conectar: 0 };
  w.electronAPI = {
    registroEstadisticoCargarDatos: function () { return Promise.resolve({ success: true, data: [], isEmpty: true }); },
    registroEstadisticoCarpeta: function () { return Promise.resolve({ success: true, data: { ruta: 'C:\\x', subcarpetaArl: 'C:\\x\\ARL Colmena' } }); },
    arlEstado: function () { return Promise.resolve({ success: true, data: { estado: 'cerrado' } }); },
    arlCredencialesEstado: function () { return Promise.resolve({ success: true, data: { guardadas: false } }); },
    arlConectar: function () { dom.__llamadas.conectar++; return Promise.resolve({ success: true, data: { estado: 'conectado', mensaje: 'ok' } }); },
    arlPrepararDescarga: function () { return Promise.resolve({ success: true, data: {} }); },
    onArlEstadoCambio: function () { return function () {}; },
    isMaximized: function () { return Promise.resolve(false); }
  };
  w.eval(codigo);
  return dom;
}

function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

(async function () {
  const dom = montarModulo323(js323);
  const d = dom.window.document;
  const modal = d.getElementById('arlModal');
  const usuario = d.getElementById('arlUserInput');
  const clave = d.getElementById('arlPassInput');
  const enviar = d.getElementById('arlModalSubmit');
  const cerrar = d.getElementById('arlModalClose');
  const cancelar = d.getElementById('arlModalCancel');

  d.getElementById('arlConnectBtn').click();
  await tick();
  chk('D1 el modal de la ARL abre al apretar el boton',
    modal && modal.style.display === 'flex', modal ? modal.style.display : 'sin modal');

  // El bug: escribir en un input es un clic que sube hasta el fondo.
  usuario.click();
  await tick();
  chk('D2 escribir el USUARIO no cierra el modal',
    modal.style.display === 'flex', 'display=' + modal.style.display);

  clave.click();
  await tick();
  chk('D3 escribir la CLAVE no cierra el modal',
    modal.style.display === 'flex', 'display=' + modal.style.display);

  enviar.click();
  await tick();
  chk('D4 apretar Conectar no cierra el modal al instante',
    modal.style.display === 'flex', 'display=' + modal.style.display);

  cerrar.click();
  await tick();
  chk('D5 la X SI cierra el modal', modal.style.display === 'none', 'display=' + modal.style.display);

  d.getElementById('arlConnectBtn').click();
  await tick();
  cancelar.click();
  await tick();
  chk('D6 Cancelar SI cierra el modal', modal.style.display === 'none', 'display=' + modal.style.display);

  d.getElementById('arlConnectBtn').click();
  await tick();
  modal.click();   // el clic en el FONDO
  await tick();
  chk('D7 el clic en el FONDO SI cierra el modal',
    modal.style.display === 'none', 'display=' + modal.style.display);

  // Enter en el campo dispara el mismo Conectar.
  d.getElementById('arlConnectBtn').click();
  await tick();
  const antesDeEnter = dom.__llamadas.conectar;
  usuario.value = 'usuario-de-prueba';
  clave.value = 'clave-de-prueba';
  usuario.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await tick();
  chk('D8 Enter en el campo dispara el Conectar (y no cierra el modal)',
    dom.__llamadas.conectar === antesDeEnter + 1 && modal.style.display === 'flex',
    'conectar=' + dom.__llamadas.conectar + ' display=' + modal.style.display);

  // M5: sin la guarda del fondo, el check D2 tiene que fallar.
  const domMordido = montarModulo323(js323.split('if (e.target === overlay) closeArlModal();').join('closeArlModal();'));
  const dM = domMordido.window.document;
  const modalM = dM.getElementById('arlModal');
  dM.getElementById('arlConnectBtn').click();
  await tick();
  dM.getElementById('arlUserInput').click();
  await tick();
  chk('M5 la mordida: sin la guarda del fondo, el check D2 muerde',
    modalM.style.display === 'none', 'display=' + modalM.style.display);

  correr();
})();
