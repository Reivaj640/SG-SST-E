/* 📦1238 — El Excel descargado de la ARL se lee y actualiza la tabla del 3.2.3.
 *
 * Qué verifica:
 *   1. El bridge espera el final REAL de la descarga de Electron: el evento
 *      'done' con state 'completed' (no 'updated', que solo trae
 *      'progressing'/'interrupted'). Al terminar registra el archivo y avisa
 *      al renderer por 'arl:estado-cambio' con la ruta.
 *   2. El main lee la RUTA EXACTA que le pasa el renderer (el Excel recién
 *      descargado), aunque otro archivo de la carpeta tenga un mtime más
 *      nuevo. Si la ruta no existe, cae a la búsqueda por más reciente.
 *   3. El módulo 3.2.3, al recibir el aviso de descarga y al resolver
 *      exportarArl(), recarga con esa ruta exacta y repinta la tabla, el chip
 *      de la fuente y el aviso.
 *   4. Mordidas: si vuelve el 'updated' con 'completed', si se ignora la ruta
 *      exacta o si se quita el aviso, los checks muerden.
 *
 * Uso: node main/test-arl-colmena-recarga-excel-1238.js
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
const F_MODULO = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico', 'registro-estadistico.js');
const F_HTML = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico', 'registro-estadistico.html');
const F_LECTOR = path.join(ROOT, 'utils', 'registroEstadisticoExcel.js');

const checks = [];
function chk(name, cond, extra) {
  const ok = (typeof cond === 'function') ? !!cond() : !!cond;
  checks.push({ name: name, ok: ok, extra: extra || '' });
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
function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
async function ticks(n) {
  for (let i = 0; i < n; i++) await tick();
}

const bridge = leer(F_BRIDGE);
const mainJs = leer(F_MAIN);
const preload = leer(F_PRELOAD);
const modulo = leer(F_MODULO);
const html = leer(F_HTML);

const tmpDir = path.join(os.tmpdir(), 'ka-1238-arl-recarga');
try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) { /* no existia */ }
fs.mkdirSync(tmpDir, { recursive: true });

// ── A · Bridge: el final real de la descarga es 'done' ────────────────────

function correrBridgeDescarga(srcOverride) {
  return (async function () {
    const base = path.join(tmpDir, 'bridge-' + Math.random().toString(36).slice(2));
    fs.mkdirSync(base, { recursive: true });
    const handlers = {};
    const enviados = [];
    const ventanas = [];
    let willDownload = null;

    function FakeBrowserWindow() {
      const win = {
        webContents: {
          getURL: function () { return 'https://portalcliente.colmenaseguros.com/'; },
          executeJavaScript: function () { return Promise.resolve(null); },
          on: function () {},
          send: function (canal, payload) { enviados.push({ canal: canal, payload: payload }); }
        },
        on: function () {},
        loadURL: function () { return Promise.resolve(); },
        isDestroyed: function () { return false; },
        focus: function () {},
        close: function () {},
        show: function () {}
      };
      ventanas.push(win);
      return win;
    }
    FakeBrowserWindow.getAllWindows = function () { return ventanas; };

    const sesion = {
      on: function (canal, fn) { if (canal === 'will-download') willDownload = fn; },
      webRequest: {
        onBeforeRequest: function () {},
        onBeforeSendHeaders: function () {},
        onHeadersReceived: function () {}
      },
      cookies: { get: function () {} }
    };
    const electronFalso = {
      ipcMain: { handle: function () {} },
      BrowserWindow: FakeBrowserWindow,
      session: { fromPartition: function () { return sesion; } },
      app: { getPath: function () { return base; } }
    };
    const credFalsa = {
      hasCredentials: function () { return false; },
      loadCredentials: function () { return null; },
      saveCredentials: function () { return false; },
      clearCredentials: function () {}
    };
    const mod = { exports: {} };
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
      Buffer: Buffer,
      __filename: F_BRIDGE,
      __dirname: path.dirname(F_BRIDGE)
    };
    caja.globalThis = caja;
    vm.createContext(caja);
    vm.runInContext(srcOverride || bridge, caja, { filename: 'arl-colmena-bridge.js' });
    caja.module.exports.registerArlHandlers(
      { handle: function (canal, fn) { handlers[canal] = fn; } },
      { getConfigPath: function () { return path.join(base, 'config.json'); } }
    );
    const dirDescargas = path.join(base, 'ARL Colmena');
    await handlers['arl:preparar-descarga'](null, { carpeta: dirDescargas, etiqueta: 'excel-accidentes-arl' });
    await handlers['arl:abrir-portal'](null, {});
    return {
      handlers: handlers,
      enviados: enviados,
      dir: dirDescargas,
      willDownload: willDownload
    };
  })();
}

function simularDescarga(env, nombre, estado, escribirArchivo) {
  let guardada = null;
  const eventos = { done: null, updated: null };
  const item = {
    getFilename: function () { return nombre; },
    getURL: function () { return 'https://portalcliente.colmenaseguros.com/export'; },
    setSavePath: function (p) {
      guardada = p;
      if (escribirArchivo !== false) {
        try { fs.writeFileSync(p, 'xls'); } catch (e) { /* solo para que exista */ }
      }
    },
    getSavePath: function () { return guardada; },
    on: function (canal, fn) { eventos[canal] = fn; },
    once: function (canal, fn) { eventos[canal] = fn; }
  };
  env.willDownload({}, item);
  // Electron: 'updated' solo trae progressing/interrupted; 'done' el final.
  if (eventos.done) eventos.done({}, estado || 'completed');
  return { guardada: guardada, eventos: eventos };
}

const escenarioBridge = (async function () {
  const env = await correrBridgeDescarga();
  const r1 = simularDescarga(env, 'ReporteEventosEmpresaAT.xls', 'completed', true);
  const est1 = await env.handlers['arl:estado'](null, {});
  const avisos = env.enviados.filter(function (e) {
    return e.canal === 'arl:estado-cambio' && e.payload && e.payload.descarga;
  });
  const enviosAntesCancel = avisos.length;
  const r2 = simularDescarga(env, 'ReporteEventosEmpresaAT.xls', 'cancelled', false);
  const est2 = await env.handlers['arl:estado'](null, {});
  const avisosDespues = env.enviados.filter(function (e) {
    return e.canal === 'arl:estado-cambio' && e.payload && e.payload.descarga;
  }).length;
  return {
    env: env, r1: r1, r2: r2,
    descargas1: (est1 && est1.data && est1.data.descargas) || [],
    descargas2: (est2 && est2.data && est2.data.descargas) || [],
    avisos: avisos,
    enviosAntesCancel: enviosAntesCancel,
    avisosDespues: avisosDespues
  };
})();

// ── B · Main: la ruta exacta del Excel recién descargado ──────────────────

const HEADERS_COLMENA = [
  'Nº de Registro', 'Contrato', 'Razón Social', 'Sucursal Radicadora', 'Tipo Negocio',
  'DIS', 'Sede', 'Tasa', 'Evento', 'Nº de Reporte', 'Identificación',
  'Nombres', 'Apellidos', 'Tipo de Trabajador', 'Ciudad', 'Fecha de Ocurrencia AT',
  'Fecha Digitación', 'Origen', 'Cobertura', 'Estado', 'Severidad', 'Marca Mortal',
  'Tipo Accidente', 'Médico Colmena', 'Días IT', 'Días IT Aprobados', 'IPP/INV',
  'Cargo', 'Parte Afectada AT', 'Mecanismo', 'Lugar', 'Agente', 'Tipo Lesión',
  'Descripción', 'Casos 1401/07'
];

function filaColmena(id, nombre, apellido, fechaSerial) {
  const f = new Array(HEADERS_COLMENA.length).fill('');
  f[0] = 9000 + id;
  f[1] = 'CT-123';
  f[2] = 'EMPRESA DEMO';
  f[3] = 'Barranquilla';
  f[4] = 'Industrial';
  f[5] = 'DIS-1';
  f[6] = 'Sede Norte';
  f[7] = 0.5;
  f[8] = 'AT';
  f[9] = 'R-' + id;
  f[10] = '225100' + id;
  f[11] = nombre;
  f[12] = apellido;
  f[13] = 'Contrato de trabajo';
  f[14] = 'Barranquilla';
  f[15] = fechaSerial;
  f[16] = fechaSerial + 1;
  f[17] = 'Propio';
  f[18] = 'Completa';
  f[19] = 'Cerrado';
  f[20] = 'Leve';
  f[21] = 'NO';
  f[22] = 'Trabajo';
  f[23] = 'Dr. Perez';
  f[24] = 5;
  f[25] = 4;
  f[26] = 1000;
  f[27] = 'Supernumerario';
  f[28] = 'Cabeza';
  f[29] = 'Caida de objetos';
  f[30] = 'Almacenes';
  f[31] = 'Herramientas';
  f[32] = 'Golpe';
  f[33] = 'Descripcion ' + id;
  f[34] = '';
  return f;
}

function escribirXls(ruta, fila) {
  const XLSX = require('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['EVENTOS ACCIDENTE Y ENFERMEDAD LABORAL POR EMPRESA'],
    HEADERS_COLMENA,
    fila
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Reporte');
  XLSX.writeFile(wb, ruta, { bookType: 'biff8' });
  return ruta;
}

const empresaRoot = path.join(tmpDir, 'empresa');
const dir323 = path.join(empresaRoot, '3. Gestión de la Salud', '3.2.3 Registro Estadístico');
const dirArl = path.join(dir323, 'ARL Colmena');
fs.mkdirSync(dirArl, { recursive: true });
const cfgPath = path.join(tmpDir, 'config.json');
fs.writeFileSync(cfgPath, JSON.stringify({
  companyPaths: { 'empresa demo': { root: empresaRoot } }
}));
const xlsDescargado = escribirXls(
  path.join(dirArl, 'ReporteEventosEmpresaAT.xls'),
  filaColmena(11, 'Descargado', 'Reciente', 45427)
);
const xlsOtro = escribirXls(
  path.join(dirArl, 'ReporteEventosEmpresaAT (2).xls'),
  filaColmena(22, 'Otro', 'MasNuevo', 45428)
);
const tViejo = new Date('2026-01-01T00:00:00Z');
const tNuevo = new Date('2026-12-01T00:00:00Z');
fs.utimesSync(xlsDescargado, tViejo, tViejo);
fs.utimesSync(xlsOtro, tNuevo, tNuevo);

const lector = require(F_LECTOR);
const esperadoDescargado = lector.leerRegistroEstadistico(xlsDescargado);
const esperadoOtro = lector.leerRegistroEstadistico(xlsOtro);

function cargarHandlersMain(srcOverride) {
  const src = srcOverride || mainJs;
  const i = src.indexOf('async function carpetaRegistroEstadistico');
  const j = src.indexOf("ipcMain.handle('get-pri-seguimiento-data'", i);
  if (i < 0 || j < 0) throw new Error('No se encontro el bloque del lector en main.js');
  const bloque = src.slice(i, j);
  const handlers = {};
  const caja = {
    fsp: fs.promises,
    path: path,
    configPath: cfgPath,
    ipcMain: { handle: function (canal, fn) { handlers[canal] = fn; } },
    leerRegistroEstadistico: lector.leerRegistroEstadistico,
    console: { log: function () {}, warn: function () {}, error: function () {} }
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(bloque, caja, { filename: 'main.js[1238]' });
  return handlers;
}

const escenarioMain = (async function () {
  const handlers = cargarHandlersMain();
  const conRuta = await handlers['registro-estadistico:cargar-datos'](null, {
    companyName: 'Empresa Demo',
    ruta: xlsDescargado
  });
  const sinRuta = await handlers['registro-estadistico:cargar-datos'](null, {
    companyName: 'Empresa Demo'
  });
  const rutaInexistente = await handlers['registro-estadistico:cargar-datos'](null, {
    companyName: 'Empresa Demo',
    ruta: path.join(dirArl, 'no-existe.xls')
  });
  return {
    handlers: handlers,
    conRuta: conRuta,
    sinRuta: sinRuta,
    rutaInexistente: rutaInexistente
  };
})();

// ── C · El módulo 3.2.3: recarga con la ruta exacta y repinta ─────────────

const FILA_VIEJA = [
  2020, '2020-01-10', 'enero', 'Bogota', 'At', 'Persona Vieja', 'CC 1', 'Cargo',
  'Propios del trabajo', 'Muy leve', 'Cerrado', 'NO', 'Cabeza', 'Mecanismo',
  'Lugar', 'Agente', 'Tipo Lesion', 'Descripcion vieja', '0'
];
const FILA_NUEVA = [
  2024, '2024-11-08', 'noviembre', 'Barranquilla', 'At', 'Persona Nueva', 'CC 2', 'Cargo',
  'Propios del trabajo', 'Muy leve', 'Cerrado', 'NO', 'Pies', 'Pisada',
  'Escaleras', 'Herramienta', 'Golpe', 'Descripcion nueva', '3'
];
const RUTA_DESCARGA = 'C:\\datos\\3.2.3\\ARL Colmena\\ReporteEventosEmpresaAT (2).xls';
const RUTA_EXPORT = 'C:\\datos\\3.2.3\\ARL Colmena\\ReporteEventosEmpresaAT (3).xls';

function montarModulo(codigo, opciones) {
  const { JSDOM } = require('jsdom');
  opciones = opciones || {};
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  const llamadas = { cargar: [], exportar: 0, carpeta: 0, estadoCb: null };
  w.currentCompany = 'Empresa Demo';
  const datosIniciales = opciones.datosIniciales || [FILA_VIEJA];
  const porRuta = opciones.porRuta || {};
  w.electronAPI = {
    registroEstadisticoCargarDatos: function (companyName, ruta) {
      llamadas.cargar.push([companyName, ruta]);
      const datos = (ruta && porRuta[ruta]) ? porRuta[ruta] : datosIniciales;
      return Promise.resolve({
        success: true,
        data: datos,
        isEmpty: datos.length === 0,
        file: ruta ? String(ruta).split(/[\\/]/).pop() : 'inicial.xls',
        ruta: ruta || 'C:\\datos\\3.2.3\\inicial.xls'
      });
    },
    registroEstadisticoCarpeta: function () {
      llamadas.carpeta++;
      return Promise.resolve({
        success: true,
        data: { ruta: 'C:\\datos\\3.2.3', subcarpetaArl: 'C:\\datos\\3.2.3\\ARL Colmena' }
      });
    },
    arlEstado: function () {
      return Promise.resolve({ success: true, data: { estado: 'cerrado' } });
    },
    arlCredencialesEstado: function () {
      return Promise.resolve({ success: true, data: { guardadas: false } });
    },
    arlConectar: function () {
      return Promise.resolve({ success: true, data: { estado: 'conectado', mensaje: 'ok' } });
    },
    arlPrepararDescarga: function () {
      return Promise.resolve({ success: true, data: {} });
    },
    arlExportar: function () {
      llamadas.exportar++;
      return Promise.resolve({
        success: true,
        data: {
          nombre: String(opciones.rutaExport || RUTA_EXPORT).split(/[\\/]/).pop(),
          ruta: opciones.rutaExport || RUTA_EXPORT,
          carpeta: 'C:\\datos\\3.2.3\\ARL Colmena'
        }
      });
    },
    openPath: function () { return Promise.resolve(); },
    onArlEstadoCambio: function (cb) {
      llamadas.estadoCb = cb;
      return function () {};
    },
    isMaximized: function () { return Promise.resolve(false); }
  };
  w.eval(codigo);
  return { dom: dom, w: w, d: w.document, llamadas: llamadas };
}

const escenarioEvento = (async function () {
  const m = montarModulo(modulo, {
    datosIniciales: [FILA_VIEJA],
    porRuta: (function () { const o = {}; o[RUTA_DESCARGA] = [FILA_NUEVA]; return o; })()
  });
  await ticks(4);
  const textoInicial = m.d.getElementById('kTableBody').textContent;
  const llamadasIniciales = m.llamadas.cargar.slice();
  if (m.llamadas.estadoCb) {
    m.llamadas.estadoCb({
      estado: 'conectado',
      descarga: {
        nombre: 'ReporteEventosEmpresaAT (2).xls',
        ruta: RUTA_DESCARGA
      }
    });
  }
  await ticks(5);
  const textoDespues = m.d.getElementById('kTableBody').textContent;
  const fuente = m.d.getElementById('kFuenteArchivo').textContent;
  const aviso = m.d.getElementById('arlAvisoPanel');
  const detalle = m.d.getElementById('arlAvisoDetalle').textContent;
  // "Actualizar" sigue pidiendo el más reciente (sin ruta fija).
  m.d.getElementById('kBtnRefresh').click();
  await ticks(4);
  const llamadasTrasRefresh = m.llamadas.cargar.slice();
  return {
    m: m,
    textoInicial: textoInicial,
    llamadasIniciales: llamadasIniciales,
    textoDespues: textoDespues,
    fuente: fuente,
    avisoAbierto: !!(aviso && aviso.classList.contains('is-open')),
    detalle: detalle,
    llamadasTrasRefresh: llamadasTrasRefresh
  };
})();

async function iniciarSesionYExportar(m) {
  // El botón suelto "Descargar Excel de la ARL" ya no está: el export manual
  // es el que sigue solo después de iniciar sesión con la ARL.
  const d = m.d;
  d.getElementById('arlConnectBtn').click();
  await ticks(4);
  const u = d.getElementById('arlUserInput');
  const p = d.getElementById('arlPassInput');
  u.value = 'usuario@prueba';
  p.value = 'clave-prueba';
  u.dispatchEvent(new m.w.Event('input', { bubbles: true }));
  p.dispatchEvent(new m.w.Event('input', { bubbles: true }));
  d.getElementById('arlModalSubmit').click();
  await new Promise(function (r) { setTimeout(r, 840); });
  await ticks(12);
}

const escenarioExport = (async function () {
  const m = montarModulo(modulo, {
    datosIniciales: [FILA_VIEJA],
    porRuta: (function () { const o = {}; o[RUTA_EXPORT] = [FILA_NUEVA]; return o; })(),
    rutaExport: RUTA_EXPORT
  });
  await ticks(4);
  await iniciarSesionYExportar(m);
  const texto = m.d.getElementById('kTableBody').textContent;
  const fuente = m.d.getElementById('kFuenteArchivo').textContent;
  const detalle = m.d.getElementById('arlAvisoDetalle').textContent;
  return {
    m: m,
    texto: texto,
    fuente: fuente,
    detalle: detalle,
    llamadas: m.llamadas.cargar.slice()
  };
})();

(async function main() {
  const A = await escenarioBridge;

  chk('A1 el bridge escucha el final en done (no updated con completed)', function () {
    return bridge.indexOf("item.once('done'") >= 0 &&
      bridge.indexOf("item.on('updated'") < 0;
  });
  chk('A2 FUNCIONAL: la descarga se guarda en la carpeta preparada con nombre libre', function () {
    return !!A.r1.guardada &&
      path.dirname(A.r1.guardada) === A.env.dir &&
      /ReporteEventosEmpresaAT\.xls$/.test(A.r1.guardada);
  }, JSON.stringify(A.r1.guardada));
  chk('A3 FUNCIONAL: done completed registra la descarga en el estado del bridge', function () {
    return A.descargas1.length === 1 &&
      A.descargas1[0].nombre === 'ReporteEventosEmpresaAT.xls' &&
      A.descargas1[0].ruta === A.r1.guardada;
  }, JSON.stringify(A.descargas1));
  chk('A4 FUNCIONAL: al completar avisa al renderer con la ruta del Excel', function () {
    return A.avisos.length === 1 &&
      A.avisos[0].payload.descarga &&
      A.avisos[0].payload.descarga.nombre === 'ReporteEventosEmpresaAT.xls' &&
      A.avisos[0].payload.descarga.ruta === A.r1.guardada;
  }, JSON.stringify(A.avisos.map(function (x) { return x.payload; })));
  chk('A5 FUNCIONAL: una descarga cancelada NO se registra ni avisa', function () {
    return A.descargas2.length === 1 &&
      A.avisosDespues === A.enviosAntesCancel &&
      A.r2.eventos.done !== null;
  }, 'descargas=' + A.descargas2.length + ' avisos=' + A.avisosDespues);

  const B = await escenarioMain;

  chk('B1 el main recibe y usa la ruta exacta (handler + preload + buscar)', function () {
    return mainJs.indexOf('buscarExcelRegistroEstadistico(submoduleDir, ruta)') >= 0 &&
      preload.indexOf('registroEstadisticoCargarDatos: (companyName, ruta)') >= 0 &&
      preload.indexOf('ruta: (typeof ruta === \'string\' && ruta) ? ruta : null') >= 0;
  });
  chk('B2 FUNCIONAL: con la ruta exacta lee ESE archivo, no el más reciente por mtime', function () {
    return !!B.conRuta && B.conRuta.success === true &&
      B.conRuta.ruta === xlsDescargado &&
      B.conRuta.file === path.basename(xlsDescargado) &&
      B.conRuta.origen === 'descarga';
  }, JSON.stringify(B.conRuta && { ruta: B.conRuta.ruta, origen: B.conRuta.origen }));
  chk('B3 FUNCIONAL: los datos son los del Excel recién descargado', function () {
    return !!B.conRuta && B.conRuta.success === true &&
      JSON.stringify(B.conRuta.data) === JSON.stringify(esperadoDescargado.registros);
  }, 'filas=' + (B.conRuta && B.conRuta.data ? B.conRuta.data.length : -1));
  chk('B4 FUNCIONAL: sin ruta exacta, "Actualizar" lee el más reciente de ARL Colmena', function () {
    return !!B.sinRuta && B.sinRuta.success === true &&
      B.sinRuta.ruta === xlsOtro &&
      B.sinRuta.origen === 'arl' &&
      JSON.stringify(B.sinRuta.data) === JSON.stringify(esperadoOtro.registros);
  }, JSON.stringify(B.sinRuta && { ruta: B.sinRuta.ruta, origen: B.sinRuta.origen }));
  chk('B5 FUNCIONAL: si la ruta exacta ya no existe, cae al más reciente', function () {
    return !!B.rutaInexistente && B.rutaInexistente.success === true &&
      B.rutaInexistente.ruta === xlsOtro &&
      B.rutaInexistente.origen === 'arl';
  }, JSON.stringify(B.rutaInexistente && { ruta: B.rutaInexistente.ruta }));

  const C = await escenarioEvento;

  chk('C1 FUNCIONAL: al abrir carga los datos iniciales (sin ruta exacta)', function () {
    return C.llamadasIniciales.length >= 1 &&
      C.llamadasIniciales[0][0] === 'Empresa Demo' &&
      C.llamadasIniciales[0][1] === null &&
      C.textoInicial.indexOf('Persona Vieja') >= 0;
  }, JSON.stringify(C.llamadasIniciales[0]) + ' texto=' + C.textoInicial.slice(0, 80));
  chk('C2 FUNCIONAL: el aviso de descarga recarga con la ruta EXACTA', function () {
    return C.m.llamadas.cargar.some(function (x) {
      return x[0] === 'Empresa Demo' && x[1] === RUTA_DESCARGA;
    });
  }, JSON.stringify(C.m.llamadas.cargar));
  chk('C3 FUNCIONAL: la tabla, el chip y el aviso muestran el Excel nuevo', function () {
    return C.textoDespues.indexOf('Persona Nueva') >= 0 &&
      C.textoDespues.indexOf('Persona Vieja') < 0 &&
      C.fuente.indexOf('ReporteEventosEmpresaAT (2).xls') >= 0 &&
      C.avisoAbierto === true &&
      C.detalle === RUTA_DESCARGA;
  }, 'fuente=' + C.fuente + ' detalle=' + C.detalle);
  chk('C4 FUNCIONAL: "Actualizar" sigue recargando sin ruta fija (el más reciente)', function () {
    const ultima = C.llamadasTrasRefresh[C.llamadasTrasRefresh.length - 1];
    return !!ultima && ultima[0] === 'Empresa Demo' && ultima[1] === null;
  }, JSON.stringify(C.llamadasTrasRefresh[C.llamadasTrasRefresh.length - 1]));

  const E = await escenarioExport;

  chk('C5 FUNCIONAL: el export manual (al iniciar sesión) recarga con la ruta del Excel bajado', function () {
    return E.m.llamadas.exportar === 1 &&
      E.llamadas.some(function (x) {
        return x[0] === 'Empresa Demo' && x[1] === RUTA_EXPORT;
      });
  }, JSON.stringify(E.llamadas));
  chk('C6 FUNCIONAL: tras exportar, la tabla y el chip ya muestran el archivo nuevo', function () {
    return E.texto.indexOf('Persona Nueva') >= 0 &&
      E.texto.indexOf('Persona Vieja') < 0 &&
      E.fuente.indexOf('ReporteEventosEmpresaAT (3).xls') >= 0 &&
      E.detalle === RUTA_EXPORT;
  }, 'fuente=' + E.fuente + ' detalle=' + E.detalle);

  // ── Mordidas: si se rompe la regla, el check correspondiente muerde ─────

  const mutBridge = bridge.split("item.once('done'").join("item.on('updated'");
  const A_mut = await (async function () {
    const env = await correrBridgeDescarga(mutBridge);
    const r = simularDescarga(env, 'ReporteEventosEmpresaAT.xls', 'completed', true);
    const est = await env.handlers['arl:estado'](null, {});
    return {
      guardada: r.guardada,
      descargas: (est && est.data && est.data.descargas) || [],
      avisos: env.enviados.filter(function (e) {
        return e.canal === 'arl:estado-cambio' && e.payload && e.payload.descarga;
      })
    };
  })();
  chk('M1 la mordida: con updated+completed vuelve a no enterarse de la descarga', function () {
    return A_mut.guardada && A_mut.descargas.length === 0 && A_mut.avisos.length === 0;
  }, 'descargas=' + A_mut.descargas.length);

  const mainSinRuta = mainJs
    .split('buscarExcelRegistroEstadistico(submoduleDir, ruta)')
    .join('buscarExcelRegistroEstadistico(submoduleDir)');
  const B_mut = await (async function () {
    const handlers = cargarHandlersMain(mainSinRuta);
    return await handlers['registro-estadistico:cargar-datos'](null, {
      companyName: 'Empresa Demo',
      ruta: xlsDescargado
    });
  })();
  chk('M2 la mordida: sin pasar la ruta exacta, el check B2 muerde (lee otro archivo)', function () {
    return !!B_mut && B_mut.ruta === xlsOtro;
  }, JSON.stringify(B_mut && B_mut.ruta));

  const moduloEventoMut = modulo
    .split('cargarDatosEmpresa(info.descarga.ruta || null);')
    .join('cargarDatosEmpresa();');
  const C_mut = await (async function () {
    const m = montarModulo(moduloEventoMut, {
      datosIniciales: [FILA_VIEJA],
      porRuta: (function () { const o = {}; o[RUTA_DESCARGA] = [FILA_NUEVA]; return o; })()
    });
    await ticks(4);
    if (m.llamadas.estadoCb) {
      m.llamadas.estadoCb({ estado: 'conectado', descarga: { nombre: 'x.xls', ruta: RUTA_DESCARGA } });
    }
    await ticks(5);
    return m;
  })();
  chk('M3 la mordida: sin la ruta en el aviso, el check C2 muerde', function () {
    return !C_mut.llamadas.cargar.some(function (x) { return x[1] === RUTA_DESCARGA; });
  });

  const moduloExportMut = modulo
    .split('await cargarDatosEmpresa(ruta);')
    .join('await cargarDatosEmpresa();');
  const E_mut = await (async function () {
    const m = montarModulo(moduloExportMut, {
      datosIniciales: [FILA_VIEJA],
      porRuta: (function () { const o = {}; o[RUTA_EXPORT] = [FILA_NUEVA]; return o; })(),
      rutaExport: RUTA_EXPORT
    });
    await ticks(4);
    await iniciarSesionYExportar(m);
    return m;
  })();
  chk('M4 la mordida: sin la ruta en exportarArl, el check C5 muerde', function () {
    return !E_mut.llamadas.cargar.some(function (x) { return x[1] === RUTA_EXPORT; });
  });

  const bridgeSinAviso = bridge.split('_notificarEstado({ descarga: registro });').join('');
  const A_mut2 = await (async function () {
    const env = await correrBridgeDescarga(bridgeSinAviso);
    simularDescarga(env, 'ReporteEventosEmpresaAT.xls', 'completed', true);
    return env.enviados.filter(function (e) {
      return e.canal === 'arl:estado-cambio' && e.payload && e.payload.descarga;
    });
  })();
  chk('M5 la mordida: sin el aviso de descarga, el check A4 muerde', function () {
    return A_mut2.length === 0;
  }, 'avisos=' + A_mut2.length);

  correr();
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
