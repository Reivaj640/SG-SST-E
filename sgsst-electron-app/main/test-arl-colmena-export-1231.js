/* 📦1231 — La descarga del Excel de la ARL: sola, y sin que el owner la busque.
 *
 * Qué verifica:
 *   1. El archivo que exporta la ARL es un .xls (MEDIDO: el portal de Colmena
 *      baja "ReporteEventosEmpresaAT.xls"), y el buscador del 3.2.3 lo tiene que
 *      encontrar. Antes solo aceptaba .xlsx: el archivo caía en la carpeta
 *      correcta y la tabla no lo mostraba nunca.
 *   2. El handler devuelve la RUTA completa (el owner no encontraba el archivo:
 *      la UI solo mostraba el nombre).
 *   3. El bridge tiene la URL del reporte MEDIDA y la de los botones: primero
 *      mide la página, después hace clic. Nunca adivina un endpoint.
 *   4. La descarga se guarda en la carpeta del 3.2.3 con un nombre libre (no
 *      pisa el reporte anterior) y la ruta queda escrita en el log.
 *   5. La UI del 3.2.3 tiene el botón que descarga, el aviso emergente que dice
 *      DÓNDE quedó el archivo y el botón para abrir la carpeta.
 *
 * Se corre con: node main/test-arl-colmena-export-1231.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');
const F_MAIN = path.join(ROOT, 'main.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');
const F_LECTOR = path.join(ROOT, 'utils', 'registroEstadisticoExcel.js');
const DIR323 = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico');
const F_323_HTML = path.join(DIR323, 'registro-estadistico.html');
const F_323_JS = path.join(DIR323, 'registro-estadistico.js');
const F_323_CSS = path.join(DIR323, 'registro-estadistico.css');

const checks = [];
function chk(name, fn, ctx) {
  checks.push({ name: name, ok: !!fn(ctx) });
}
function correr() {
  let failed = 0;
  checks.forEach(function (c) {
    if (!c.ok) failed++;
    console.log((c.ok ? 'OK  ' : 'FAIL') + '  ' + c.name);
  });
  console.log('---');
  console.log((checks.length - failed) + '/' + checks.length + ' OK');
  process.exit(failed === 0 ? 0 : 1);
}
function leer(p) {
  try { return fs.readFileSync(p, 'utf8'); } catch (e) { return ''; }
}

const ctx = {
  main: leer(F_MAIN),
  bridge: leer(F_BRIDGE),
  preload: leer(F_PRELOAD),
  js: leer(F_323_JS),
  html: leer(F_323_HTML),
  css: leer(F_323_CSS)
};

// ── A · El archivo que baja de la ARL ───────────────────────────────────────

// A1: el buscador acepta el .xls que exporta el portal (medido el 18-dic-2026).
const A1 = function (c) { return c.main.indexOf('(xlsx|xls)') >= 0; };
chk('A1 el buscador acepta el .xls que exporta la ARL', A1, ctx);

// A2: el filtro viejo (que solo aceptaba .xlsx) no vuelve.
const A2 = function (c) {
  const i = c.main.indexOf('async function buscarExcelRegistroEstadistico');
  if (i < 0) return false;
  const j = c.main.indexOf('ipcMain.handle(', i);
  const bloque = c.main.slice(i, j);
  return bloque.indexOf("endsWith('.xlsx')") < 0 && bloque.indexOf('(xlsx|xls)') >= 0;
};
chk('A2 el filtro viejo (solo .xlsx) no quedo', A2, ctx);

// A3: el handler devuelve la ruta completa (no solo el nombre).
const A3 = function (c) { return c.main.indexOf('ruta: excel.ruta') >= 0; };
chk('A3 el handler devuelve la ruta completa del archivo', A3, ctx);

// A4: el lector lee un .xls DE VERDAD (el que baja el portal).
const tmpDir = path.join(os.tmpdir(), 'ka-1231-fixture');
try { fs.mkdirSync(tmpDir, { recursive: true }); } catch (e) { /* ya existe */ }
let leyoXls = null;
try {
  const XLSX = require('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Evento', 'Fecha de Ocurrencia AT', 'Identificación', 'Nombres', 'Apellidos', 'Ciudad', 'Días Totales IT'],
    ['AT', '2026-04-15', 'CC 72333434', 'Robinson', 'De hoyos Torres', 'Barranquilla', '3']
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'ReporteAccidentalidad');
  const fixture = path.join(tmpDir, 'ReporteEventosEmpresaAT.xls');
  XLSX.writeFile(wb, fixture, { bookType: 'biff8' });
  const lector = require(F_LECTOR);
  const r = lector.leerRegistroEstadistico(fixture);
  leyoXls = r && r.success ? r.registros[0] : null;
} catch (e) {
  leyoXls = null;
}
chk('A4 el lector lee un .xls de verdad (el formato del portal)', function () {
  return !!(leyoXls && String(leyoXls[0]) === '2026' && leyoXls[1] === '2026-04-15' &&
    leyoXls[4] === 'At' && leyoXls[6] === 'CC 72333434' && leyoXls[18] === '3');
}, ctx);

// A5: estos handlers no escriben en la base.
const A5 = function (c) {
  const i = c.main.indexOf("ipcMain.handle('registro-estadistico:cargar-datos'");
  const j = c.main.indexOf('ipcMain.handle(', i + 60);
  const bloque = c.main.slice(i, j < 0 ? i + 3000 : j);
  return bloque.indexOf('db.') < 0 && bloque.indexOf('INSERT') < 0 && bloque.indexOf('UPDATE') < 0;
};
chk('A5 el handler de carga NO escribe en la base', A5, ctx);

// A6: se sigue buscando primero en la subcarpeta "ARL Colmena" (re-apuntado).
const A6 = function (c) {
  const i = c.main.indexOf("const CARPETA_ARL = 'ARL Colmena'");
  const deArl = c.main.indexOf('deArl', i);
  const deRaiz = c.main.indexOf('deRaiz', i);
  return i >= 0 && deArl > 0 && deRaiz > deArl;
};
chk('A6 se sigue buscando primero en la subcarpeta "ARL Colmena"', A6, ctx);

// ── B · El bridge: la página del reporte y sus botones ──────────────────────

// B1: la URL del reporte es la MEDIDA (no adivinada).
const B1 = function (c) {
  return c.bridge.indexOf('https://portalcliente.colmenaseguros.com/reports/accidentalidad-enfermedad/eventos-por-empresa/') >= 0;
};
chk('B1 el bridge tiene la URL del reporte (medida)', B1, ctx);

// B2: la URL termina en el id que se vio en la sesion del owner.
const B2 = function (c) { return c.bridge.indexOf('eventos-por-empresa/1.1.6.4.4') >= 0; };
chk('B2 la URL lleva el id del reporte que se midio', B2, ctx);

// B3: primero mide la pagina, despues hace clic.
// B3 (re-apuntado en la 1236): el bridge mide la pagina antes de hacer clic.
// La medicion que hoy manda es la del REPORTE (los filtros): la de la pagina
// (_medirPagina) quedo sin uso cuando los botones se midieron dentro del clic.
const B3 = function (c) {
  const medir = c.bridge.indexOf('await _medirReporte(win)');
  const clic = c.bridge.indexOf("await _clicBoton(win, 'excel')");
  return c.bridge.indexOf('const MEDIR_PAGINA') >= 0 &&
    medir >= 0 && clic >= 0 && medir < clic;
};
chk('B3 el bridge MIDE la pagina antes de hacer clic', B3, ctx);

// B4: lo que midio queda escrito en el log (no se adivina: se mide).
const B4 = function (c) {
  return c.bridge.indexOf("_log('el reporte tiene '") >= 0 &&
    c.bridge.indexOf("_log('boton Buscar: '") >= 0 &&
    c.bridge.indexOf("_log('boton Excel: '") >= 0;
};
chk('B4 los botones medidos quedan en el log', B4, ctx);

// B5: el boton se busca por TEXTO y por CLASE (el portal usa bootstrap-icons).
const B5 = function (c) {
  return c.bridge.indexOf('bi-search') >= 0 &&
    c.bridge.indexOf("t.indexOf('excel')") >= 0 &&
    c.bridge.indexOf("t === 'buscar'") >= 0;
};
chk('B5 el boton se busca por texto y por clase', B5, ctx);

// B6: existe el canal que la UI llama para exportar.
const B6 = function (c) { return c.bridge.indexOf("ipc.handle('arl:exportar'") >= 0; };
chk('B6 existe el canal arl:exportar', B6, ctx);

// B7: si la sesion no esta viva, se usan las credenciales CIFRADAS del owner.
const B7 = function (c) {
  return c.bridge.indexOf('mod.loadCredentials(cfg)') >= 0 &&
    c.bridge.indexOf('CONECTATE_PRIMERO') >= 0;
};
chk('B7 el export usa las credenciales cifradas si la sesion no esta viva', B7, ctx);

// B8: NO adivina endpoints. 1233: el endpoint que usa ahora esta MEDIDO
// (lo pidio la SPA en la sesion real del owner el 18-dic-2026 20:32:55),
// y solo se usa si el contrato y el token tambien quedaron medidos.
const B8 = function (c) {
  const medido = c.bridge.indexOf("const API_EXPORTE = 'https://portalcliente.colmenaseguros.com/portal/back/accidentality/report'") >= 0;
  const conGuard = c.bridge.indexOf('destinoApi && contrato && contrato.ok && contrato.numero && contractId') >= 0;
  // 📦1255 · La autorizacion se pide con `_autorizacionDeLaPortal()` (cookie
  // "token" primero, no solo el token medido de la SPA).
  const conToken = c.bridge.indexOf('const autorizacion = await _autorizacionDeLaPortal();') >= 0 &&
    c.bridge.indexOf('if (!autorizacion) return { ok: false') >= 0;
  return medido && conGuard && conToken;
};
chk('B8 el endpoint que usa el bridge esta MEDIDO (y solo con contrato y token medidos)', B8, ctx);

// B9: la clave nunca se imprime.
const B9 = function (c) {
  return !/console\.(log|error|warn)\([^)]*clave/.test(c.bridge);
};
chk('B9 el bridge NO imprime la clave', B9, ctx);

// B10: no escribe en la base.
const B10 = function (c) {
  return c.bridge.indexOf('db.') < 0 && c.bridge.indexOf('INSERT') < 0;
};
chk('B10 el bridge NO escribe en la base', B10, ctx);

// B11: la ventana queda a la vista (el owner puede tomar el control).
const B11 = function (c) {
  return c.bridge.indexOf('win.show()') >= 0 && c.bridge.indexOf('win.focus()') >= 0;
};
chk('B11 la ventana del portal queda a la vista', B11, ctx);

// ── C · La descarga se guarda donde debe ────────────────────────────────────

// C1: la carpeta se prepara ANTES de exportar.
const C1 = function (c) {
  const a = c.js.indexOf('await prepararDestinoArl()');
  // 1233: el export ahora lleva la empresa (para elegir el contrato).
  const b = c.js.indexOf('api.arlExportar(');
  return a >= 0 && b > a;
};
chk('C1 la carpeta de destino se prepara antes de exportar', C1, ctx);

// C2: el archivo NO se pisa: se busca un nombre libre.
const C2 = function (c) {
  return c.bridge.indexOf('destino = _rutaLibre(carpeta, nombre)') >= 0 &&
    c.bridge.indexOf('function _rutaLibre(') >= 0 &&
    c.bridge.indexOf('fs.existsSync(cand)') >= 0;
};
chk('C2 la descarga usa un nombre libre (no pisa el reporte anterior)', C2, ctx);

// C3: la ruta final queda en el log.
const C3 = function (c) {
  return c.bridge.indexOf("'descarga capturada: ' + registro.nombre + ' -> ' + destino") >= 0;
};
chk('C3 la descarga avisa la ruta final en el log', C3, ctx);

// C4: si no hay carpeta preparada, avisa que va al Descargas de Windows.
const C4 = function (c) {
  return c.bridge.indexOf('la descarga NO tiene carpeta preparada') >= 0;
};
chk('C4 sin carpeta preparada avisa que va al Descargas', C4, ctx);

// ── D · La UI del 3.2.3 ─────────────────────────────────────────────────────

// D1: el preload expone la API del export.
const D1 = function (c) { return c.preload.indexOf('arlExportar:') >= 0; };
chk('D1 el preload expone arlExportar', D1, ctx);

// D2: el botón de descarga quedó DENTRO del panel automático; el botón
// suelto del header ("Descargar Excel de la ARL") ya no está.
const D2 = function (c) {
  return c.html.indexOf('id="kAutoAhora"') >= 0 &&
    c.html.indexOf('id="arlExportBtn"') < 0;
};
chk('D2 el 3.2.3 tiene la descarga dentro del panel automático (sin botón suelto en el header)', D2, ctx);

// D3: el aviso emergente.
const D3 = function (c) { return c.html.indexOf('id="arlAvisoPanel"') >= 0; };
chk('D3 el 3.2.3 tiene el aviso de la descarga', D3, ctx);

// D4: el boton de abrir la carpeta del chip.
const D4 = function (c) { return c.html.indexOf('id="kFuenteAbrirBtn"') >= 0; };
chk('D4 el chip tiene el boton de abrir la carpeta', D4, ctx);

// D5: el aviso dice la RUTA, no solo el nombre.
const D5 = function (c) {
  return c.js.indexOf('info.descarga.ruta || info.descarga.nombre') >= 0 &&
    c.js.indexOf("d.textContent = detalle || ''") >= 0;
};
chk('D5 el aviso dice DONDE quedo el archivo (la ruta)', D5, ctx);

// D6: el aviso es emergente (no una seccion fija).
const D6 = function (c) {
  return c.js.indexOf("panel.classList.add('is-open')") >= 0 &&
    c.css.indexOf('.kair-s323-arl-aviso.is-open') >= 0 &&
    c.css.indexOf('max-height: 0;') >= 0;
};
chk('D6 el aviso es emergente (aparece solo cuando hay algo que avisar)', D6, ctx);

// D7: el modulo guarda la ruta del archivo.
const D7 = function (c) {
  return c.js.indexOf("moduleState.rutaArchivo = result.ruta || ''") >= 0 &&
    c.js.indexOf('rutaArchivo:') >= 0;
};
chk('D7 el modulo guarda la ruta del archivo que se lee', D7, ctx);

// D8: el boton de abrir la carpeta usa la API que ya existe (openPath).
const D8 = function (c) {
  return c.js.indexOf('api.openPath(carpeta)') >= 0 &&
    c.preload.indexOf('openPath:') >= 0;
};
chk('D8 el aviso abre la carpeta con la API que ya existe', D8, ctx);

// D9: los estilos del aviso y del boton existen.
const D9 = function (c) {
  return c.css.indexOf('.kair-s323-arl-aviso {') >= 0 &&
    c.css.indexOf('.kair-s323-fuente-abrir {') >= 0;
};
chk('D9 el CSS tiene los estilos del aviso y del boton', D9, ctx);

// ── Mordidas: cada check tiene que MUERDIR cuando se rompe el codigo ───────

chk('M1 la mordida: sin el filtro .xls, el check A1 muerde', function () {
  const m = ctx.main.split('(xlsx|xls)').join('xlsx');
  return !A1({ main: m });
}, ctx);

chk('M2 la mordida: sin la URL del reporte, el check B1 muerde', function () {
  const b = ctx.bridge.split('https://portalcliente.colmenaseguros.com/reports/').join('');
  return !B1({ bridge: b });
}, ctx);

chk('M3 la mordida: sin medir la pagina, el check B3 muerde', function () {
  const b = ctx.bridge.split('MEDIR_PAGINA').join('SIN_MEDIR');
  return !B3({ bridge: b });
}, ctx);

chk('M4 la mordida: sin la ruta en la respuesta, el check A3 muerde', function () {
  const m = ctx.main.split('ruta: excel.ruta').join('archivo: excel.ruta');
  return !A3({ main: m });
}, ctx);

chk('M5 la mordida: sin el nombre libre, el check C2 muerde', function () {
  const b = ctx.bridge.split('_rutaLibre(carpeta, nombre)').join('path.join(carpeta, nombre)');
  return !C2({ bridge: b });
}, ctx);

chk('M6 la mordida: sin el boton de descarga en el panel, el check D2 muerde', function () {
  const h = ctx.html.split('id="kAutoAhora"').join('id="kAutoAhoraX"');
  return !D2({ html: h }) && ctx.html.indexOf('id="arlExportBtn"') < 0;
}, ctx);

// ── E · Checks FUNCIONALES: el bridge de verdad, con un electron de mentira ─
// (no se mira el texto del codigo: se dispara el evento de descarga y se
//  comprueba que el archivo NO se pisa y que el export pide conexion cuando
//  no hay sesion viva).

function electronDeMentira(captura) {
  return {
    ipcMain: { handle: function () {} },
    BrowserWindow: function () {
      return {
        webContents: {
          getURL: function () { return ''; },
          executeJavaScript: function () { return Promise.resolve(null); },
          on: function () {}
        },
        on: function () {},
        loadURL: function () { return Promise.resolve(); },
        isDestroyed: function () { return false; },
        focus: function () {},
        close: function () {},
        show: function () {}
      };
    },
    session: {
      fromPartition: function () {
        return {
          on: function (canal, fn) { if (canal === 'will-download') captura.willDownload = fn; },
          webRequest: { onBeforeRequest: function () {} }
        };
      }
    },
    app: { getPath: function () { return tmpDir; } }
  };
}

async function correrBridgeReal(captura, conCredenciales) {
  const mod = { exports: {} };
  const handlers = {};
  const credFalsa = {
    hasCredentials: function () { return !!conCredenciales; },
    loadCredentials: function () { return conCredenciales ? { usuario: 'u', clave: 'c' } : null; },
    saveCredentials: function () { return true; },
    clearCredentials: function () {}
  };
  const electronFalso = electronDeMentira(captura);
  const caja = {
    module: mod,
    exports: mod.exports,
    require: function (id) {
      if (id === 'electron') return electronFalso;
      if (id === './arl-credentials') return credFalsa;
      return require(id);
    },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    __filename: F_BRIDGE,
    __dirname: path.dirname(F_BRIDGE)
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(ctx.bridge, caja, { filename: 'arl-colmena-bridge.js' });
  caja.module.exports.registerArlHandlers({ handle: function (canal, fn) { handlers[canal] = fn; } });
  return handlers;
}

(async function () {
  // E1: sin sesion viva y sin credenciales, el export pide conectar primero
  // (no sale a la red, no abre nada).
  const cap1 = {};
  const h1 = await correrBridgeReal(cap1, false);
  const r1 = await h1['arl:exportar']({}, {});
  chk('E1 sin sesion ni credenciales, el export pide conectar primero', function () {
    return !!(r1 && r1.success === false && r1.error && r1.error.code === 'CONECTATE_PRIMERO');
  }, ctx);

  // E2: la descarga NO pisa el reporte anterior (usa un nombre libre).
  const dirDescargas = path.join(tmpDir, 'descargas');
  try { fs.mkdirSync(dirDescargas, { recursive: true }); } catch (e) { /* ya existe */ }
  fs.writeFileSync(path.join(dirDescargas, 'ReporteEventosEmpresaAT.xls'), 'x');
  const cap2 = {};
  const h2 = await correrBridgeReal(cap2, false);
  await h2['arl:abrir-portal']({}, {});
  await h2['arl:preparar-descarga']({}, { carpeta: dirDescargas, etiqueta: 'excel-accidentes-arl' });
  let guardada = null;
  const item = {
    getFilename: function () { return 'ReporteEventosEmpresaAT.xls'; },
    getURL: function () { return 'https://portalcliente.colmenaseguros.com/export'; },
    setSavePath: function (p) { guardada = p; },
    getSavePath: function () { return guardada; },
    on: function (canal, fn) { if (canal === 'updated') fn({}, 'progressing'); },
    once: function (canal, fn) { if (canal === 'done') fn({}, 'completed'); }
  };
  cap2.willDownload({}, item);
  chk('E2 la descarga usa un nombre libre (no pisa el reporte anterior)', function () {
    return !!guardada && /ReporteEventosEmpresaAT \(2\)\.xls$/.test(guardada);
  }, ctx);

  correr();
})();

