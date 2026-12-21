/* 📦1247 — La descarga automática de la ARL no muestra ni pisa la empresa
 * que está abierta en el 3.2.3.
 *
 * Qué pasó: la corrida automática baja el Excel de TODAS las empresas y cada
 * descarga avisaba por `arl:estado-cambio` sin decir de quién era. La vista
 * abierta (la de UNA empresa) escuchaba el aviso y releía el archivo ajeno:
 * la tabla de la empresa actual terminaba mostrando los registros de otra.
 *
 * Qué verifica:
 *   1. Bridge: la descarga lleva la empresa que preparó el destino; preparar
 *      otra carpeta con un export en curso se rechaza y no pisa la anterior.
 *   2. Programador y main.js: la empresa viaja desde la corrida hasta el
 *      bridge al preparar la descarga; el botón manual también la manda.
 *   3. Main: una ruta explícita fuera de la carpeta 3.2.3 de la empresa se
 *      ignora (se lee el Excel de la empresa actual).
 *   4. Módulo 3.2.3: el aviso de una descarga de OTRA empresa no recarga ni
 *      toca la tabla/aviso; el de la MISMA empresa sí recarga con la ruta
 *      exacta (sin importar mayúsculas ni espacios).
 *   5. Mordidas: si se quita el filtro, la empresa del aviso, el cerco de la
 *      ruta o el envío de la empresa, los checks correspondientes muerden.
 *
 * Uso: node main/test-arl-colmena-solo-empresa-actual-1247.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');
const F_PROG = path.join(ROOT, 'main', 'arl-programador.js');
const F_MAIN = path.join(ROOT, 'main.js');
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
const progSrc = leer(F_PROG);
const mainJs = leer(F_MAIN);
const modulo = leer(F_MODULO);
const html = leer(F_HTML);

const tmpDir = path.join(os.tmpdir(), 'ka-1247-solo-empresa');
try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) { /* no existia */ }
fs.mkdirSync(tmpDir, { recursive: true });

// ── A · Bridge: cada descarga dice de qué empresa es ───────────────────────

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
  if (eventos.done) eventos.done({}, estado || 'completed');
  return { guardada: guardada, eventos: eventos };
}

function avisosDescarga(env) {
  return env.enviados.filter(function (e) {
    return e.canal === 'arl:estado-cambio' && e.payload && e.payload.descarga;
  });
}

const escenarioBridge = (async function () {
  const env = await correrBridgeDescarga();
  await env.handlers['arl:preparar-descarga'](null, {
    carpeta: env.dir,
    etiqueta: 'excel-accidentes-arl',
    empresa: 'Tempoactiva'
  });
  const r = simularDescarga(env, 'ReporteTempoactiva.xls', 'completed', true);
  return { env: env, r: r, avisos: avisosDescarga(env) };
})();

const escenarioBridgeGuard = (async function () {
  const env = await correrBridgeDescarga();
  const dirA = env.dir;
  const dirB = path.join(path.dirname(dirA), 'OtraEmpresa', 'ARL Colmena');
  const preparado = await env.handlers['arl:preparar-descarga'](null, {
    carpeta: dirA,
    etiqueta: 'excel-accidentes-arl',
    empresa: 'Tempoactiva'
  });
  const exportP = env.handlers['arl:exportar'](null, { empresa: 'Tempoactiva' });
  // Mientras el export corre, el boton de otra empresa intenta preparar su
  // carpeta: NO puede pisar el destino del export en curso.
  const rechazo = await env.handlers['arl:preparar-descarga'](null, {
    carpeta: dirB,
    etiqueta: 'excel-accidentes-arl',
    empresa: 'Temposum'
  });
  await exportP;
  const r = simularDescarga(env, 'ReporteTempoactiva.xls', 'completed', true);
  return {
    preparado: preparado,
    rechazo: rechazo,
    r: r,
    avisos: avisosDescarga(env),
    dirA: dirA,
    dirB: dirB
  };
})();

// ── B · Programador y cableado: la empresa viaja al bridge ─────────────────

function cargarProgramador(srcOverride) {
  const mod = { exports: {} };
  const caja = {
    module: mod,
    exports: mod.exports,
    require: require,
    console: console,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    Buffer: Buffer,
    __filename: F_PROG,
    __dirname: path.dirname(F_PROG)
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(srcOverride || progSrc, caja, { filename: 'arl-programador.js' });
  return caja.module.exports;
}

async function correrProgramador(srcOverride, empresas) {
  const PROG = cargarProgramador(srcOverride);
  const preparadas = [];
  const exportadas = [];
  const prog = PROG.crearProgramador({
    archivo: path.join(tmpDir, 'programacion-' + Math.random().toString(36).slice(2) + '.json'),
    leerEmpresas: async function () { return empresas; },
    resolverCarpetaArl: async function (empresa) {
      return 'C:\\prueba\\' + empresa + '\\3.2.3\\ARL Colmena';
    },
    preparar: function (carpeta, etiqueta, empresa) {
      preparadas.push({ carpeta: carpeta, etiqueta: etiqueta, empresa: empresa });
    },
    exportar: async function (params) {
      exportadas.push(params);
      return { success: true, data: { nombre: 'x.xls', ruta: 'C:\\prueba\\x.xls' } };
    },
    notificar: function () {},
    cerrarPortal: function () {},
    timeoutEmpresa: 2000,
    log: function () {}
  });
  await prog.correr('programada');
  return { preparadas: preparadas, exportadas: exportadas };
}

const escenarioProgramador = (async function () {
  return await correrProgramador(null, ['Tempoactiva', 'Temposum']);
})();

const reForwardEmpresa = /preparar: function \(carpeta, etiqueta, empresa\) \{[\s\S]{0,240}empresa: empresa/;

// ── C · Main: una ruta explícita fuera de la empresa NO se lee ────────────

const HEADERS_COLMENA = [
  'Nº de Registro', 'Contrato', 'Razón Social', 'Sucursal Radicadora', 'Tipo Negocio',
  'DIS', 'Sede', 'Tasa', 'Evento', 'Nº de Reporte', 'Identificación',
  'Nombres', 'Apellidos', 'Tipo de Trabajador', 'Ciudad', 'Fecha de Ocurrencia AT',
  'Fecha Digitación', 'Origen', 'Cobertura', 'Estado', 'Severidad', 'Marca Mortal',
  'Tipo Accidente', 'Médico Colmena', 'Días IT', 'Días IT Aprobados', 'IPP/INV',
  'Cargo', 'Parte Afectada AT', 'Mecanismo', 'Lugar', 'Agente', 'Tipo Lesión',
  'Descripción', 'Casos 1401/07'
];

function filaColmena(id, nombre, apellido) {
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
  f[15] = 45427;
  f[16] = 45428;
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

const rootA = path.join(tmpDir, 'EmpresaDemo');
const dir323A = path.join(rootA, '3. Gestión de la Salud', '3.2.3 Registro Estadístico');
const dirArlA = path.join(dir323A, 'ARL Colmena');
const rootB = path.join(tmpDir, 'OtraEmpresa');
const dir323B = path.join(rootB, '3. Gestión de la Salud', '3.2.3 Registro Estadístico');
const dirArlB = path.join(dir323B, 'ARL Colmena');
fs.mkdirSync(dirArlA, { recursive: true });
fs.mkdirSync(dirArlB, { recursive: true });
const cfgPath = path.join(tmpDir, 'config-main.json');
fs.writeFileSync(cfgPath, JSON.stringify({
  companyPaths: {
    'empresa demo': { root: rootA },
    'otra empresa': { root: rootB }
  }
}));
const xlsA = escribirXls(path.join(dirArlA, 'ReporteEmpresaDemo.xls'), filaColmena(1, 'Persona de Demo', 'Uno'));
const xlsB = escribirXls(path.join(dirArlB, 'ReporteOtraEmpresa.xls'), filaColmena(2, 'Persona de Otra', 'Dos'));

const lector = require(F_LECTOR);
const esperadoA = lector.leerRegistroEstadistico(xlsA);
const esperadoB = lector.leerRegistroEstadistico(xlsB);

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
  vm.runInContext(bloque, caja, { filename: 'main.js[1247]' });
  return handlers;
}

const escenarioMain = (async function () {
  const handlers = cargarHandlersMain();
  const ajena = await handlers['registro-estadistico:cargar-datos'](null, {
    companyName: 'Otra Empresa',
    ruta: xlsA
  });
  const propia = await handlers['registro-estadistico:cargar-datos'](null, {
    companyName: 'Empresa Demo',
    ruta: xlsA
  });
  return { ajena: ajena, propia: propia };
})();

// ── D · Módulo 3.2.3: solo la descarga de SU empresa recarga la tabla ─────

const FILA_ACTUAL = [
  2020, '2020-01-10', 'enero', 'Bogota', 'At', 'Persona Actual', 'CC 1', 'Cargo',
  'Propios del trabajo', 'Muy leve', 'Cerrado', 'NO', 'Cabeza', 'Mecanismo',
  'Lugar', 'Agente', 'Tipo Lesion', 'Descripcion actual', '0'
];
const FILA_AJENA = [
  2021, '2021-02-11', 'febrero', 'Medellin', 'At', 'Persona Ajena', 'CC 2', 'Cargo',
  'Propios del trabajo', 'Muy leve', 'Cerrado', 'NO', 'Pies', 'Mecanismo',
  'Lugar', 'Agente', 'Tipo Lesion', 'Descripcion ajena', '1'
];
const FILA_ACTUAL_NUEVA = [
  2024, '2024-11-08', 'noviembre', 'Barranquilla', 'At', 'Persona Actual Nueva', 'CC 3', 'Cargo',
  'Propios del trabajo', 'Muy leve', 'Cerrado', 'NO', 'Pies', 'Pisada',
  'Escaleras', 'Herramienta', 'Golpe', 'Descripcion nueva', '3'
];
const FILA_EXPORT = [
  2025, '2025-03-09', 'marzo', 'Cali', 'At', 'Persona Export', 'CC 4', 'Cargo',
  'Propios del trabajo', 'Muy leve', 'Cerrado', 'NO', 'Brazos', 'Golpe',
  'Bodega', 'Caja', 'Contusion', 'Descripcion export', '2'
];

const RUTA_ACTUAL = 'C:\\datos\\Tempoactiva\\3.2.3\\ARL Colmena\\Actual.xls';
const RUTA_ACTUAL_NUEVA = 'C:\\datos\\Tempoactiva\\3.2.3\\ARL Colmena\\Actual (2).xls';
const RUTA_AJENA = 'C:\\datos\\Temposum\\3.2.3\\ARL Colmena\\EventosTemposum.xls';
const RUTA_EXPORT = 'C:\\datos\\Tempoactiva\\3.2.3\\ARL Colmena\\Export.xls';

function montarModulo(codigo, opciones) {
  const { JSDOM } = require('jsdom');
  opciones = opciones || {};
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  const llamadas = { cargar: [], exportar: 0, carpeta: 0, preparadas: [], estadoCb: null };
  w.currentCompany = 'Tempoactiva';
  const datosIniciales = opciones.datosIniciales || [FILA_ACTUAL];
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
        ruta: ruta || 'C:\\datos\\Tempoactiva\\3.2.3\\inicial.xls'
      });
    },
    registroEstadisticoCarpeta: function () {
      llamadas.carpeta++;
      return Promise.resolve({
        success: true,
        data: {
          ruta: 'C:\\datos\\Tempoactiva\\3.2.3',
          subcarpetaArl: 'C:\\datos\\Tempoactiva\\3.2.3\\ARL Colmena'
        }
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
    arlPrepararDescarga: function (payload) {
      llamadas.preparadas.push(payload);
      return Promise.resolve({ success: true, data: { preparado: true } });
    },
    arlExportar: function () {
      llamadas.exportar++;
      const ruta = opciones.rutaExport || RUTA_EXPORT;
      return Promise.resolve({
        success: true,
        data: {
          nombre: String(ruta).split(/[\\/]/).pop(),
          ruta: ruta,
          carpeta: 'C:\\datos\\Tempoactiva\\3.2.3\\ARL Colmena'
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

async function escenarioModulo(srcOverride) {
  const m = montarModulo(srcOverride || modulo, {
    datosIniciales: [FILA_ACTUAL],
    porRuta: (function () {
      const o = {};
      o[RUTA_AJENA] = [FILA_AJENA];
      o[RUTA_ACTUAL_NUEVA] = [FILA_ACTUAL_NUEVA];
      o[RUTA_EXPORT] = [FILA_EXPORT];
      return o;
    })(),
    rutaExport: RUTA_EXPORT
  });
  await ticks(4);
  const inicial = m.d.getElementById('kTableBody').textContent;
  const ev = m.llamadas.estadoCb;
  if (ev) {
    ev({
      estado: 'conectado',
      descarga: { nombre: 'EventosTemposum.xls', ruta: RUTA_AJENA, empresa: 'Temposum' }
    });
  }
  await ticks(5);
  const trasAjena = {
    texto: m.d.getElementById('kTableBody').textContent,
    fuente: m.d.getElementById('kFuenteArchivo').textContent,
    detalle: m.d.getElementById('arlAvisoDetalle').textContent,
    avisoAbierto: m.d.getElementById('arlAvisoPanel').classList.contains('is-open'),
    llamadas: m.llamadas.cargar.slice()
  };
  if (ev) {
    ev({
      estado: 'conectado',
      descarga: { nombre: 'Actual (2).xls', ruta: RUTA_ACTUAL_NUEVA, empresa: ' tempoactiva ' }
    });
  }
  await ticks(5);
  const trasPropia = {
    texto: m.d.getElementById('kTableBody').textContent,
    fuente: m.d.getElementById('kFuenteArchivo').textContent,
    detalle: m.d.getElementById('arlAvisoDetalle').textContent,
    llamadas: m.llamadas.cargar.slice()
  };
  // El botón suelto del header ya no está: la descarga manual es la que sigue
  // sola después de iniciar sesión con la ARL (submitArl -> exportarArl).
  m.d.getElementById('arlConnectBtn').click();
  await ticks(4);
  const u = m.d.getElementById('arlUserInput');
  const p = m.d.getElementById('arlPassInput');
  u.value = 'usuario@prueba';
  p.value = 'clave-prueba';
  u.dispatchEvent(new m.w.Event('input', { bubbles: true }));
  p.dispatchEvent(new m.w.Event('input', { bubbles: true }));
  m.d.getElementById('arlModalSubmit').click();
  await new Promise(function (r) { setTimeout(r, 840); });
  await ticks(10);
  const trasExport = {
    texto: m.d.getElementById('kTableBody').textContent,
    preparadas: m.llamadas.preparadas.slice()
  };
  return {
    inicial: inicial,
    trasAjena: trasAjena,
    trasPropia: trasPropia,
    trasExport: trasExport
  };
}

// ── Escenarios con mutaciones (mordidas) ──────────────────────────────────

async function mordidaModuloSinFiltro() {
  const mut = modulo.split('if (info.descarga.empresa && !_mismaEmpresa(info.descarga.empresa, empresaActual)) {')
    .join('if (false) {');
  return await escenarioModulo(mut);
}

async function mordidaModuloSinEmpresaEnPreparar() {
  const mut = modulo.split('empresa: moduleState.companyName || getCurrentCompany()')
    .join('empresa: null');
  return await escenarioModulo(mut);
}

// ── Verificación ──────────────────────────────────────────────────────────

(async function main() {
  const A = await escenarioBridge;

  chk('A1 FUNCIONAL: la descarga capturada lleva la empresa dueña', function () {
    return A.avisos.length === 1 &&
      A.avisos[0].payload.descarga.empresa === 'Tempoactiva' &&
      A.avisos[0].payload.descarga.ruta === A.r.guardada;
  }, JSON.stringify(A.avisos.map(function (x) { return x.payload.descarga; })));
  chk('A2 FUNCIONAL: el registro de descargas del bridge lleva la misma empresa', function () {
    return A.avisos.length === 1 &&
      A.r.guardada &&
      path.dirname(A.r.guardada) === A.env.dir;
  }, JSON.stringify(A.r.guardada));

  const G = await escenarioBridgeGuard;

  chk('A3 FUNCIONAL: preparar otra carpeta con un export en curso se rechaza', function () {
    return G.preparado && G.preparado.success === true &&
      G.rechazo && G.rechazo.success === false &&
      G.rechazo.error && G.rechazo.error.code === 'EXPORT_EN_CURSO';
  }, JSON.stringify(G.rechazo));
  chk('A4 FUNCIONAL: la descarga sigue cayendo en la carpeta de la empresa del export', function () {
    return !!G.r.guardada &&
      path.dirname(G.r.guardada) === G.dirA &&
      G.avisos.length === 1 &&
      G.avisos[0].payload.descarga.empresa === 'Tempoactiva';
  }, JSON.stringify({ ruta: G.r.guardada, empresa: G.avisos[0] && G.avisos[0].payload.descarga.empresa }));

  const B = await escenarioProgramador;

  chk('B1 FUNCIONAL: la corrida automática prepara cada empresa con SU nombre', function () {
    return B.preparadas.length === 2 &&
      B.preparadas[0].empresa === 'Tempoactiva' &&
      B.preparadas[1].empresa === 'Temposum' &&
      B.preparadas[0].carpeta.indexOf('Tempoactiva') >= 0 &&
      B.preparadas[1].carpeta.indexOf('Temposum') >= 0 &&
      B.preparadas.every(function (p) { return p.etiqueta === 'excel-accidentes-arl'; });
  }, JSON.stringify(B.preparadas));
  chk('B2 el main pasa la empresa a arlPrepararDescarga', function () {
    return reForwardEmpresa.test(mainJs);
  });
  chk('B3 el programador llama preparar(carpeta, etiqueta, empresa)', function () {
    return progSrc.indexOf("preparar(carpeta, 'excel-accidentes-arl', empresa)") >= 0;
  });

  const C = await escenarioMain;

  chk('C1 FUNCIONAL: una ruta de OTRA empresa se ignora y se lee el Excel de la empresa actual', function () {
    return !!C.ajena && C.ajena.success === true &&
      C.ajena.ruta === xlsB &&
      C.ajena.file === path.basename(xlsB) &&
      JSON.stringify(C.ajena.data) === JSON.stringify(esperadoB.registros) &&
      JSON.stringify(C.ajena.data) !== JSON.stringify(esperadoA.registros);
  }, JSON.stringify({ ruta: C.ajena && C.ajena.ruta, file: C.ajena && C.ajena.file }));
  chk('C2 FUNCIONAL: una ruta propia de la empresa SÍ se lee exacta', function () {
    return !!C.propia && C.propia.success === true &&
      C.propia.ruta === xlsA &&
      C.propia.origen === 'descarga' &&
      JSON.stringify(C.propia.data) === JSON.stringify(esperadoA.registros);
  }, JSON.stringify({ ruta: C.propia && C.propia.ruta, origen: C.propia && C.propia.origen }));

  const D = await escenarioModulo();

  chk('D1 FUNCIONAL: al abrir muestra los datos de la empresa actual', function () {
    return D.inicial.indexOf('Persona Actual') >= 0 &&
      D.inicial.indexOf('Persona Ajena') < 0;
  }, D.inicial.slice(0, 80));
  chk('D2 FUNCIONAL: la descarga de OTRA empresa no recarga ni toca la tabla ni el aviso', function () {
    return D.trasAjena.llamadas.every(function (x) { return x[1] !== RUTA_AJENA; }) &&
      D.trasAjena.texto.indexOf('Persona Actual') >= 0 &&
      D.trasAjena.texto.indexOf('Persona Ajena') < 0 &&
      D.trasAjena.fuente.indexOf('EventosTemposum') < 0 &&
      D.trasAjena.detalle.indexOf(RUTA_AJENA) < 0 &&
      D.trasAjena.avisoAbierto === false;
  }, JSON.stringify({ fuente: D.trasAjena.fuente, detalle: D.trasAjena.detalle, aviso: D.trasAjena.avisoAbierto }));
  chk('D3 FUNCIONAL: la descarga de la MISMA empresa recarga con la ruta exacta', function () {
    return D.trasPropia.llamadas.some(function (x) {
      return x[0] === 'Tempoactiva' && x[1] === RUTA_ACTUAL_NUEVA;
    }) &&
      D.trasPropia.texto.indexOf('Persona Actual Nueva') >= 0 &&
      D.trasPropia.texto.indexOf('Persona Ajena') < 0 &&
      D.trasPropia.fuente.indexOf('Actual (2).xls') >= 0 &&
      D.trasPropia.detalle === RUTA_ACTUAL_NUEVA;
  }, JSON.stringify({ fuente: D.trasPropia.fuente, detalle: D.trasPropia.detalle }));
  chk('D4 FUNCIONAL: al iniciar sesión, la descarga manual prepara con la empresa actual', function () {
    return D.trasExport.preparadas.length >= 1 &&
      D.trasExport.preparadas.every(function (p) {
        return p.empresa === 'Tempoactiva' &&
          p.etiqueta === 'excel-accidentes-arl' &&
          p.carpeta.indexOf('Tempoactiva') >= 0;
      }) &&
      D.trasExport.texto.indexOf('Persona Export') >= 0;
  }, JSON.stringify(D.trasExport.preparadas));

  // ── Mordidas ────────────────────────────────────────────────────────────

  const bridgeSinEmpresa = bridge
    .split('empresa: (_destinoPendiente && _destinoPendiente.empresa) || null,')
    .join('');
  const A_mut = await (async function () {
    const env = await correrBridgeDescarga(bridgeSinEmpresa);
    await env.handlers['arl:preparar-descarga'](null, {
      carpeta: env.dir,
      etiqueta: 'excel-accidentes-arl',
      empresa: 'Tempoactiva'
    });
    simularDescarga(env, 'ReporteTempoactiva.xls', 'completed', true);
    return avisosDescarga(env);
  })();
  chk('M1 la mordida: sin la empresa en el aviso del bridge, A1 muerde', function () {
    return A_mut.length === 1 && !A_mut[0].payload.descarga.empresa;
  }, JSON.stringify(A_mut[0] && A_mut[0].payload.descarga));

  const guardOriginal = "  if (_exportEnCurso) {\n    return {\n      success: false,\n      error: { code: 'EXPORT_EN_CURSO', message: 'Ya hay una descarga de la ARL en curso.' }\n    };\n  }\n  _destinoPendiente = {";
  const bridgeSinGuard = bridge.split(guardOriginal).join('  _destinoPendiente = {');
  const G_mut = await (async function () {
    const env = await correrBridgeDescarga(bridgeSinGuard);
    const dirA = env.dir;
    const dirB = path.join(path.dirname(dirA), 'OtraEmpresa', 'ARL Colmena');
    await env.handlers['arl:preparar-descarga'](null, {
      carpeta: dirA, etiqueta: 'excel-accidentes-arl', empresa: 'Tempoactiva'
    });
    const exportP = env.handlers['arl:exportar'](null, { empresa: 'Tempoactiva' });
    const rechazo = await env.handlers['arl:preparar-descarga'](null, {
      carpeta: dirB, etiqueta: 'excel-accidentes-arl', empresa: 'Temposum'
    });
    await exportP;
    const r = simularDescarga(env, 'ReporteTempoactiva.xls', 'completed', true);
    return { rechazo: rechazo, ruta: r.guardada, avisos: avisosDescarga(env), dirB: dirB };
  })();
  chk('M2 la mordida: sin el cerrojo, preparar en pleno export pisa el destino (A3 muerde)', function () {
    return G_mut.rechazo && G_mut.rechazo.success === true &&
      !!G_mut.ruta && path.dirname(G_mut.ruta) === G_mut.dirB &&
      G_mut.avisos.length === 1 &&
      G_mut.avisos[0].payload.descarga.empresa === 'Temposum';
  }, JSON.stringify({ rechazo: G_mut.rechazo, ruta: G_mut.ruta }));

  const progSinEmpresa = progSrc
    .split("preparar(carpeta, 'excel-accidentes-arl', empresa)")
    .join("preparar(carpeta, 'excel-accidentes-arl')");
  const B_mut = await correrProgramador(progSinEmpresa, ['Tempoactiva']);
  chk('M3 la mordida: sin pasar la empresa al preparar, B1 muerde', function () {
    return B_mut.preparadas.length === 1 && !B_mut.preparadas[0].empresa;
  }, JSON.stringify(B_mut.preparadas));

  const mainSinForward = mainJs.split(
    '    preparar: function (carpeta, etiqueta, empresa) {\n      arlPrepararDescarga({ carpeta: carpeta, etiqueta: etiqueta, empresa: empresa });\n    },'
  ).join(
    '    preparar: function (carpeta, etiqueta) {\n      arlPrepararDescarga({ carpeta: carpeta, etiqueta: etiqueta });\n    },'
  );
  chk('M4 la mordida: si el main no reenvía la empresa, B2 muerde', function () {
    return !reForwardEmpresa.test(mainSinForward);
  });

  const mainSinCerco = mainJs
    .split("if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {")
    .join('if (true) {');
  const C_mut = await (async function () {
    const handlers = cargarHandlersMain(mainSinCerco);
    return await handlers['registro-estadistico:cargar-datos'](null, {
      companyName: 'Otra Empresa',
      ruta: xlsA
    });
  })();
  chk('M5 la mordida: sin el cerco de la carpeta, main lee el Excel ajeno (C1 muerde)', function () {
    return !!C_mut && C_mut.success === true &&
      C_mut.ruta === xlsA &&
      JSON.stringify(C_mut.data) === JSON.stringify(esperadoA.registros);
  }, JSON.stringify({ ruta: C_mut && C_mut.ruta }));

  const D_mut = await mordidaModuloSinFiltro();
  chk('M6 la mordida: sin el filtro por empresa, el aviso ajeno pinta la tabla (D2 muerde)', function () {
    return D_mut.trasAjena.llamadas.some(function (x) { return x[1] === RUTA_AJENA; }) &&
      D_mut.trasAjena.texto.indexOf('Persona Ajena') >= 0 &&
      D_mut.trasAjena.texto.indexOf('Persona Actual') < 0;
  }, D_mut.trasAjena.texto.slice(0, 80));

  const D_mut2 = await mordidaModuloSinEmpresaEnPreparar();
  chk('M7 la mordida: sin la empresa en la preparación manual, D4 muerde', function () {
    return D_mut2.trasExport.preparadas.length >= 1 &&
      D_mut2.trasExport.preparadas.every(function (p) { return !p.empresa; });
  }, JSON.stringify(D_mut2.trasExport.preparadas));

  correr();
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
