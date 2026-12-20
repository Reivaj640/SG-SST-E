/* 📦1240 — Lo que el owner reporto en la app real (19-dic-2026, 11:04).
 *
 * Lo que pasa en la app real (log medido):
 *   11:04:10.316 descarga capturada: ReporteEventosEmpresaAT.xls -> (11).xls
 *   11:04:11.119 ventana del portal cerrada: el Excel ya esta en disco
 *   11:04:12.992 boton Excel: {"ok":false,"motivo":"Object has been destroyed"}
 *   11:04:13.115 el boton de Excel no salio: se pide el archivo por la API
 *   11:04:14.414 Excel descargado por la API: (12).xls (174692 bytes)
 * Y en la consola del renderer: "[3.2.3] IPC error, usando datos de muestra: Object"
 *
 * Son tres defectos (y el cuarto es el mensaje):
 *   A. La ventana se cerraba en el "done" de la descarga, MIENTRAS el export
 *      seguia usando esa ventana: el clic en "Excel" se caia con
 *      "Object has been destroyed" y el flujo caia al respaldo de la API
 *      (que descarga el archivo POR SEGUNDA vez).
 *   B. El respaldo por la API descarga un JSON ({"bytes": "<base64>"}), no el
 *      .xls: el archivo guardado no es un Excel y el lector no lo entiende.
 *   C. El lector no sabia leer ese JSON (el archivo (12) ya quedo en disco).
 *   D. El error del IPC salia como "[object Object]".
 *
 * Qué verifica:
 *   A. El cierre va al FINAL del export (no en el "done") y el export NO se cae.
 *   B. La API desempaqueta el JSON y guarda un Excel de verdad.
 *   C. El lector lee el Excel aunque venga dentro de un JSON.
 *   D. El error del IPC se muestra legible (con su mensaje, no [object Object]).
 *   E. Mordidas: sin cada correccion, el check correspondiente muerde.
 *
 * Uso: node main/test-arl-colmena-json-cierre-1240.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const vm = require('vm');
const http = require('http');

const ROOT = path.join(__dirname, '..');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');
const F_LECTOR = path.join(ROOT, 'utils', 'registroEstadisticoExcel.js');
const F_HTML = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico', 'registro-estadistico.html');
const F_JS = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico', 'registro-estadistico.js');

const checks = [];
function chk(name, cond, extra) {
  // Una funcion se EVALUA: si no, todo check daria verde siempre.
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
function dormir(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

const bridge = leer(F_BRIDGE);
const modulo = leer(F_JS);
const html = leer(F_HTML);

const tmpDir = path.join(os.tmpdir(), 'ka-1240-arl-json');
try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) { /* no existia */ }
fs.mkdirSync(tmpDir, { recursive: true });

/**
 * Los scripts del portal y las funciones internas del bridge se leen DESDE
 * el bridge (en su propio ambito): son template literals que usan variables
 * del modulo (por ejemplo ${HOST_B2C}) y no se pueden copiar sueltos.
 */
const EXPORTE_TEST = [
  '',
  'module.exports.__test = {',
  '  scripts: {',
  '    MEDIR_ENTRADA: MEDIR_ENTRADA, MEDIR_PAGINA: MEDIR_PAGINA,',
  '    CLIC_MODULO: CLIC_MODULO, MEDIR_REPORTE: MEDIR_REPORTE,',
  '    LLENAR_MATERIAL: LLENAR_MATERIAL, LLENAR_REPORTE: LLENAR_REPORTE,',
  '    SELECCIONAR_CONTRATO: SELECCIONAR_CONTRATO, CLIC_BOTON: CLIC_BOTON',
  '  },',
  '  funciones: {',
  '    _esJsonBuffer: _esJsonBuffer, _pareceExcelBin: _pareceExcelBin,',
  '    _desempaquetarExcelJson: _desempaquetarExcelJson',
  '  }',
  '};'
].join('\n');

/**
 * Solo se acortan las ESPERAS (el tiempo). La logica del flujo es la misma
 * del archivo: por eso el test corre en segundos y no en un minuto.
 */
function acortarEsperas(src) {
  return src
    .split('_sleep(2500)').join('_sleep(5)')
    .split('_sleep(2000)').join('_sleep(5)')
    .split('_sleep(4000)').join('_sleep(5)')
    .split('_sleep(900)').join('_sleep(5)')
    .split('_sleep(800)').join('_sleep(5)')
    .split('_sleep(700)').join('_sleep(30)');
}

// ── Un Excel de verdad (como el que exporta la ARL) ────────────────────────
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

const XLSX = require('xlsx');
function escribirXls(ruta, filas) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['EVENTOS ACCIDENTE Y ENFERMEDAD LABORAL POR EMPRESA'],
    HEADERS_COLMENA
  ].concat(filas));
  XLSX.utils.book_append_sheet(wb, ws, 'Reporte');
  XLSX.writeFile(wb, ruta, { bookType: 'biff8' });
  return ruta;
}

const xlsReal = escribirXls(path.join(tmpDir, 'ReporteEventosEmpresaAT.xls'), [
  filaColmena(1, 'Persona', 'Demo', 45427)
]);
const base64Xls = fs.readFileSync(xlsReal).toString('base64');

// ── El puente: un portal falso que se parece al de la ARL ─────────────────

const MEDICION_REPORTE = {
  url: 'https://portalcliente.colmenaseguros.com/reports/accidentalidad-enfermedad/eventos-por-empresa/1.1.6.4.4',
  selects: [],
  combos: [
    { id: 'caseType', etiqueta: 'Tipo de caso *', texto: 'Todos', requerido: true },
    { id: 'accidentType', etiqueta: 'Tipo de accidente *', texto: 'Todos', requerido: true },
    { id: 'origin', etiqueta: 'Origen *', texto: 'Todos', requerido: true },
    { id: 'coverage', etiqueta: 'Cobertura *', texto: 'Todos', requerido: true },
    { id: 'workerType', etiqueta: 'Tipo de trabajador *', texto: 'Ambos', requerido: true },
    { id: 'PRICCase', etiqueta: 'PRIC *', texto: 'Todos', requerido: true },
    { id: 'resolutionCase', etiqueta: 'Resolución 1401 *', texto: 'Todos', requerido: true },
    { id: 'inability', etiqueta: 'Invalidez *', texto: 'Todos', requerido: true },
    { id: 'headquarter', etiqueta: 'Sede', texto: 'Todos', requerido: false },
    { id: 'occurrenceDepartment', etiqueta: 'Departamento', texto: 'Todos', requerido: false },
    { id: 'occurrenceCity', etiqueta: 'Ciudad', texto: 'Todos', requerido: false },
    { id: 'branch', etiqueta: 'Sede', texto: 'Todos', requerido: false }
  ],
  fechas: [
    { name: 'initialDate', placeholder: 'Fecha inicial', valor: '01/01/2016', requerido: true, readonly: true },
    { name: 'finalDate', placeholder: 'Fecha final', valor: '19/12/2026', requerido: true, readonly: true }
  ]
};

/** Que script del portal se esta ejecutando (se comparan los textos). */
function nombreDelScript(codigo, scripts) {
  const claves = Object.keys(scripts || {});
  for (let i = 0; i < claves.length; i++) {
    const t = scripts[claves[i]];
    if (t && codigo.indexOf(t) === 0) return claves[i];
  }
  return '(desconocido)';
}

/**
 * Monta el bridge con un portal falso.
 * - opciones.ejecutar(codigo, api, resolver): responde a cada script.
 * - api.descargar(): simula la descarga del navegador (el "done").
 */
function montarBridge(opciones) {
  const base = path.join(tmpDir, 'bridge-' + Math.random().toString(36).slice(2));
  fs.mkdirSync(base, { recursive: true });
  const handlers = {};
  const enviados = [];
  const cerradas = [];
  const logsBridge = [];
  const pendientes = [];
  let willDownload = null;
  let beforeSendHeaders = null;
  const estado = { destruida: false, descargas: 0, cerradoEn: 0 };

  const api = {
    scripts: {},
    funciones: {},
    descargar: function () {
      estado.descargas++;
      if (!willDownload) return;
      let guardada = null;
      const eventos = {};
      const item = {
        getFilename: function () { return 'ReporteEventosEmpresaAT.xls'; },
        getURL: function () { return 'https://portalcliente.colmenaseguros.com/export'; },
        setSavePath: function (p) {
          guardada = p;
          try { fs.writeFileSync(p, 'xls-falso'); } catch (e) { /* solo para que exista */ }
        },
        getSavePath: function () { return guardada; },
        on: function (canal, fn) { eventos[canal] = fn; },
        once: function (canal, fn) { eventos[canal] = fn; }
      };
      willDownload({}, item);
      if (eventos.done) eventos.done({}, 'completed');
    },
    tokenMedido: function () {
      if (!beforeSendHeaders) return;
      beforeSendHeaders({
        resourceType: 'xhr',
        method: 'GET',
        url: 'https://portalcliente.colmenaseguros.com/portal/back/accidentality/report?caseType=0&contractId=69819&reportType=Excel',
        requestHeaders: { Authorization: 'Bearer token-medido' }
      }, function () { /* el callback no hace falta */ });
    },
    estado: estado
  };

  function FakeBrowserWindow() {
    const win = {
      webContents: {
        getURL: function () {
          return 'https://portalcliente.colmenaseguros.com/reports/accidentalidad-enfermedad/eventos-por-empresa/1.1.6.4.4';
        },
        executeJavaScript: function (codigo) {
          // Electron: si la ventana se destruye, lo que estaba corriendo se cae.
          if (estado.destruida) return Promise.reject(new Error('Object has been destroyed'));
          return new Promise(function (resolve, reject) {
            const pendiente = { rechazar: reject };
            pendientes.push(pendiente);
            const quitar = function () {
              const i = pendientes.indexOf(pendiente);
              if (i >= 0) pendientes.splice(i, 1);
            };
            const r = opciones.ejecutar(codigo, api, function (valor) {
              quitar();
              resolve(valor);
            });
            if (r !== 'PENDIENTE') {
              quitar();
              resolve(r);
            }
          });
        },
        on: function () {},
        send: function (canal, payload) { enviados.push({ canal: canal, payload: payload }); }
      },
      on: function () {},
      loadURL: function () { return Promise.resolve(); },
      isDestroyed: function () { return estado.destruida; },
      focus: function () {},
      close: function () {
        estado.destruida = true;
        estado.cerradoEn = Date.now();
        cerradas.push(this);
        // Lo que estaba corriendo en la pagina se cae con la ventana.
        while (pendientes.length) {
          const p = pendientes.pop();
          try { p.rechazar(new Error('Object has been destroyed')); } catch (e) { /* noop */ }
        }
      },
      show: function () {}
    };
    return win;
  }
  FakeBrowserWindow.getAllWindows = function () { return []; };

  const sesion = {
    on: function (canal, fn) { if (canal === 'will-download') willDownload = fn; },
    webRequest: {
      onBeforeRequest: function () {},
      onBeforeSendHeaders: function (filtro, fn) { beforeSendHeaders = fn; },
      onHeadersReceived: function () {}
    },
    cookies: { get: function () { return Promise.resolve([{ name: 'c', value: 'v' }]); } }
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
    console: {
      log: function () { logsBridge.push(Array.prototype.map.call(arguments, function (a) { return String(a); }).join(' ')); },
      warn: function () { logsBridge.push('WARN ' + Array.prototype.map.call(arguments, function (a) { return String(a); }).join(' ')); },
      error: function () { logsBridge.push('ERR ' + Array.prototype.map.call(arguments, function (a) { return String(a); }).join(' ')); }
    },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    setInterval: setInterval,
    clearInterval: clearInterval,
    Buffer: Buffer,
    __filename: F_BRIDGE,
    __dirname: path.dirname(F_BRIDGE)
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(acortarEsperas(opciones.src || bridge) + EXPORTE_TEST, caja, { filename: 'arl-colmena-bridge.js' });
  caja.module.exports.registerArlHandlers(
    { handle: function (canal, fn) { handlers[canal] = fn; } },
    { getConfigPath: function () { return path.join(base, 'config.json'); } }
  );
  api.scripts = caja.module.exports.__test.scripts;
  api.funciones = caja.module.exports.__test.funciones;
  return {
    handlers: handlers,
    enviados: enviados,
    cerradas: cerradas,
    logs: logsBridge,
    api: api,
    estado: estado,
    base: base
  };
}

/** La respuesta a cada script del portal, segun lo que se midio. */
function responder(codigo, api, resolver, conToken) {
  const s = function (n) { return (api.scripts && api.scripts[n]) || ''; };
  if (codigo.indexOf(s('MEDIR_ENTRADA')) === 0) {
    return { enB2c: false, url: 'https://portalcliente.colmenaseguros.com/', inputs: [] };
  }
  if (codigo.indexOf(s('MEDIR_PAGINA')) === 0) {
    return { url: 'https://portalcliente.colmenaseguros.com/', botones: [] };
  }
  if (codigo.indexOf(s('CLIC_MODULO')) === 0) {
    return { ok: true, etiqueta: 'Oficina Digital' };
  }
  if (codigo.indexOf(s('SELECCIONAR_CONTRATO')) === 0) {
    return { ok: true, numero: '1074911', nit: '900829731', etiqueta: 'ASEPLUS CARIBE SAS' };
  }
  if (codigo.indexOf(s('MEDIR_REPORTE')) === 0) {
    return JSON.parse(JSON.stringify(MEDICION_REPORTE));
  }
  if (codigo.indexOf(s('LLENAR_REPORTE')) === 0) {
    return { ok: true, puestos: ['caseType=Todos', 'origin=Todos'] };
  }
  if (codigo.indexOf(s('LLENAR_MATERIAL')) === 0) {
    return { ok: true, puestos: ['fecha1=01/01/2016', 'fecha2=hoy'], problemas: [] };
  }
  if (codigo.indexOf(s('CLIC_BOTON')) === 0) {
    const m = /"(buscar|excel|ingresar)"/.exec(codigo);
    const modo = m ? m[1] : '';
    if (modo === 'buscar') {
      // La SPA pide su API: de ahi sale el token y el id del contrato.
      if (conToken) api.tokenMedido();
      return { ok: true, etiqueta: 'Buscar' };
    }
    if (modo === 'excel') {
      return { ok: true, etiqueta: 'Excel' };
    }
    return { ok: true, etiqueta: 'Ingresar' };
  }
  return null;
}

/**
 * El clic en "Excel" del portal TARDA (asi como en la app real: el clic tarda
 * mas que la descarga). La descarga arranca a los ~300 ms y el clic sigue
 * vivo: si la ventana se cierra en el "done", el clic se cae.
 */
function responderConDescargaLenta(codigo, api, resolver, conToken) {
  const s = function (n) { return (api.scripts && api.scripts[n]) || ''; };
  if (codigo.indexOf(s('CLIC_BOTON')) === 0) {
    const m = /"(buscar|excel|ingresar)"/.exec(codigo);
    const modo = m ? m[1] : '';
    if (modo === 'buscar') {
      if (conToken) api.tokenMedido();
      return { ok: true, etiqueta: 'Buscar' };
    }
    if (modo === 'excel') {
      setTimeout(function () { api.descargar(); }, 300);
      setTimeout(function () { resolver({ ok: true, etiqueta: 'Excel' }); }, 1200);
      return 'PENDIENTE';
    }
  }
  return responder(codigo, api, resolver, conToken);
}

// ── A · El cierre va al FINAL del export ──────────────────────────────────

async function escenarioExportConDescarga(src) {
  const env = montarBridge({
    src: src,
    ejecutar: function (c, a, r) { return responderConDescargaLenta(c, a, r, false); }
  });
  const dirDescargas = path.join(env.base, 'ARL Colmena');
  await env.handlers['arl:preparar-descarga'](null, { carpeta: dirDescargas, etiqueta: 'arl' });
  const ingreso = await env.handlers['arl:conectar'](null, { usuario: 'u', clave: 'c' });
  const exporting = env.handlers['arl:exportar'](null, { empresa: 'Aseplus' });
  // Cuando la descarga queda capturada, el "done" ya corrio: la ventana NO
  // puede estar cerrada todavia (el export sigue usando esa ventana).
  let capturas = 0;
  for (let i = 0; i < 300 && capturas === 0; i++) {
    await dormir(10);
    capturas = env.estado.descargas;
  }
  // 📦1246 · La mirada es POR EVENTO, no por reloj: el cierre que rompe el
  // export es el del "done" (800 ms despues de la descarga) y el cierre
  // PROPIO del export pasa 600 ms DESPUES de que el export termina.
  let cerradasDurante = 0;
  let termino = false;
  const vigilar = (async function () {
    while (!termino) {
      const n = env.cerradas.length;
      if (n > cerradasDurante) cerradasDurante = n;
      await dormir(20);
    }
  })();
  const res = await exporting;
  termino = true;
  await vigilar;
  const cerradasAlTerminar = env.cerradas.length;
  await dormir(300);                      // margen: el cierre del "done" puede caer aqui
  if (env.cerradas.length > cerradasDurante) cerradasDurante = env.cerradas.length;
  await dormir(600);                      // el cierre del final del export
  return {
    ingreso: ingreso,
    res: res,
    cerradasDurante: cerradasDurante,
    cerradasAlTerminar: cerradasAlTerminar,
    cerradasFinal: env.cerradas.length,
    descargas: env.estado.descargas,
    ruta: res && res.data ? res.data.ruta : null
  };
}

/** Una descarga MANUAL (sin export): la ventana si se cierra (1239). */
async function escenarioDescargaManual() {
  const env = montarBridge({
    ejecutar: function (c, a, r) { return responder(c, a, r, false); }
  });
  const dirDescargas = path.join(env.base, 'ARL Colmena');
  await env.handlers['arl:preparar-descarga'](null, { carpeta: dirDescargas, etiqueta: 'arl' });
  await env.handlers['arl:abrir-portal'](null, {});
  env.api.descargar();
  await dormir(1000);
  return { cerradas: env.cerradas.length };
}

// ── B · La API desempaqueta el JSON ───────────────────────────────────────

function arrancarServidor(payload) {
  return new Promise(function (resolve) {
    const srv = http.createServer(function (req, res) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(typeof payload === 'function' ? payload(req) : payload);
    });
    srv.listen(0, '127.0.0.1', function () {
      resolve({ srv: srv, puerto: srv.address().port });
    });
  });
}

/** El texto literal de API_EXPORTE en el bridge (se deriva, no se escribe). */
function literalApiExporte(src) {
  const i = src.indexOf('const API_EXPORTE = ');
  if (i < 0) return '';
  const j = src.indexOf("'", i);
  const k = src.indexOf("'", j + 1);
  return (j < 0 || k < 0) ? '' : src.slice(j, k + 1);
}

async function escenarioApiJson(srcExtra) {
  const srv = await arrancarServidor(JSON.stringify({ bytes: base64Xls }));
  const origen = srcExtra || bridge;
  const apiLiteral = literalApiExporte(origen);
  if (!apiLiteral) throw new Error('no se encontro API_EXPORTE en el bridge');
  const src = origen
    .split("require('https')").join("require('http')")
    .split(apiLiteral)
    .join("'http://127.0.0.1:" + srv.puerto + "/portal/back/accidentality/report'");
  const env = montarBridge({
    src: src,
    ejecutar: function (codigo, api, resolver) {
      const s = function (n) { return (api.scripts && api.scripts[n]) || ''; };
      if (codigo.indexOf(s('CLIC_BOTON')) === 0) {
        const m = /"(buscar|excel|ingresar)"/.exec(codigo);
        const modo = m ? m[1] : '';
        if (modo === 'buscar') {
          api.tokenMedido();
          return { ok: true, etiqueta: 'Buscar' };
        }
        if (modo === 'excel') {
          // El boton de Excel NO sale en la pagina: se pide por la API.
          return { ok: false, motivo: 'no se encontro el boton', vistos: [] };
        }
      }
      return responder(codigo, api, resolver, true);
    }
  });
  const dirDescargas = path.join(env.base, 'ARL Colmena');
  await env.handlers['arl:preparar-descarga'](null, { carpeta: dirDescargas, etiqueta: 'arl' });
  await env.handlers['arl:conectar'](null, { usuario: 'u', clave: 'c' });
  const res = await env.handlers['arl:exportar'](null, { empresa: 'Aseplus' });
  await dormir(700);
  srv.srv.close();
  let magic = '';
  let tam = 0;
  const ruta = res && res.data ? res.data.ruta : null;
  if (ruta && fs.existsSync(ruta)) {
    const buf = fs.readFileSync(ruta);
    tam = buf.length;
    magic = buf.slice(0, 8).toString('hex');
  }
  return { res: res, ruta: ruta, magic: magic, tam: tam, cerradas: env.cerradas.length, logs: env.logs };
}

/** La funcion interna del bridge, probada sola (la caja del bridge). */
function probarDesempaquetar(json) {
  const env = montarBridge({ ejecutar: function () { return null; } });
  return env.api.funciones._desempaquetarExcelJson(json);
}

// ── C · El lector tolera el JSON ──────────────────────────────────────────

function leerCon(src, ruta) {
  const mod = { exports: {} };
  const caja = {
    module: mod,
    exports: mod.exports,
    require: function (id) {
      if (id === 'xlsx') return require('xlsx');
      if (id === './colmenaExcel') return require(path.join(ROOT, 'utils', 'colmenaExcel.js'));
      return require(id);
    },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    Buffer: Buffer,
    __filename: F_LECTOR,
    __dirname: path.dirname(F_LECTOR)
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(src, caja, { filename: 'registroEstadisticoExcel.js' });
  return caja.module.exports.leerRegistroEstadistico(ruta);
}

// ── D · El error del IPC se ve legible ────────────────────────────────────

function montarModulo(codigo, opciones) {
  const { JSDOM } = require('jsdom');
  opciones = opciones || {};
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  const avisosConsola = [];
  w.currentCompany = 'Empresa Demo';
  w.console.warn = function () {
    avisosConsola.push(Array.prototype.map.call(arguments, function (a) { return String(a); }).join(' '));
  };
  w.console.error = function () { /* noop */ };
  w.electronAPI = {
    registroEstadisticoCargarDatos: function (companyName, ruta) {
      return Promise.resolve(opciones.respuesta(companyName, ruta));
    },
    registroEstadisticoCarpeta: function () {
      return Promise.resolve({
        success: true,
        data: { ruta: 'C:\\datos\\3.2.3', subcarpetaArl: 'C:\\datos\\3.2.3\\ARL Colmena' }
      });
    },
    arlEstado: function () { return Promise.resolve({ success: true, data: { estado: 'cerrado' } }); },
    arlCredencialesEstado: function () {
      return Promise.resolve({ success: true, data: { guardadas: false } });
    },
    arlConectar: function () { return Promise.resolve({ success: true, data: { estado: 'conectado' } }); },
    arlPrepararDescarga: function () { return Promise.resolve({ success: true, data: {} }); },
    arlExportar: function () {
      return Promise.resolve({ success: true, data: { nombre: 'x.xls', ruta: 'C:\\datos\\x.xls', carpeta: 'C:\\datos' } });
    },
    openPath: function () { return Promise.resolve(); },
    onArlEstadoCambio: function (cb) { opciones.estadoCb = cb; return function () {}; },
    isMaximized: function () { return Promise.resolve(false); }
  };
  w.eval(codigo);
  return { dom: dom, w: w, d: w.document, avisosConsola: avisosConsola, opciones: opciones };
}

const RUTA_DESCARGA = 'C:\\datos\\3.2.3\\ARL Colmena\\ReporteEventosEmpresaAT (12).xls';

async function escenarioErrorLegible(codigo) {
  const m = montarModulo(codigo, {
    respuesta: function (companyName, ruta) {
      if (!ruta) return { success: true, data: [], isEmpty: true, reason: 'FOLDER_NOT_FOUND' };
      return {
        success: false,
        error: { code: 'NO_RECONOCIDO', message: 'No encontré una fila de encabezados que entienda.' }
      };
    }
  });
  await ticks(4);
  if (m.opciones.estadoCb) {
    m.opciones.estadoCb({
      estado: 'conectado',
      descarga: { nombre: 'ReporteEventosEmpresaAT (12).xls', ruta: RUTA_DESCARGA }
    });
  }
  await ticks(8);
  return {
    titulo: m.d.getElementById('arlAvisoTitulo').textContent,
    detalle: m.d.getElementById('arlAvisoDetalle').textContent,
    abierto: m.d.getElementById('arlAvisoPanel').classList.contains('is-open'),
    consola: m.avisosConsola
  };
}

// ── Los checks ─────────────────────────────────────────────────────────────

(async function () {
  // A · El cierre va al final del export.
  const A = await escenarioExportConDescarga();

  chk('A1 FUNCIONAL: mientras el export corre, la ventana del portal NO se cierra', function () {
    return A.cerradasDurante === 0;
  }, 'cerradas=' + A.cerradasDurante);

  chk('A2 FUNCIONAL: el export NO se cae con "Object has been destroyed"', function () {
    return !!(A.res && A.res.success) && !JSON.stringify(A.res).match(/destroyed/);
  }, JSON.stringify(A.res && A.res.error ? A.res.error : A.res));

  chk('A3 FUNCIONAL: el Excel queda en disco y la ruta vuelve a la app', function () {
    return !!(A.res && A.res.success && A.res.data && A.res.data.ruta) &&
      fs.existsSync(A.res.data.ruta);
  }, JSON.stringify(A.ruta));

  chk('A4 FUNCIONAL: al TERMINAR el export, la ventana se cierra sola', function () {
    return A.cerradasFinal === 1 && A.cerradasAlTerminar === 0;
  }, 'al terminar=' + A.cerradasAlTerminar + ' final=' + A.cerradasFinal);

  chk('A5 FUNCIONAL: el archivo se descarga UNA sola vez (no dos)', function () {
    return A.descargas === 1;
  }, 'descargas=' + A.descargas);

  const manual = await escenarioDescargaManual();
  chk('A6 FUNCIONAL: una descarga MANUAL (sin export) si cierra la ventana', function () {
    return manual.cerradas === 1;
  }, 'cerradas=' + manual.cerradas);

  chk('A7 el "done" respeta la bandera del export en curso', function () {
    return bridge.indexOf('if (!_exportEnCurso) _cerrarVentanaPortal(800);') >= 0 &&
      bridge.indexOf('let _exportEnCurso = false;') >= 0;
  });

  chk('A8 el cierre del export queda al FINAL (no en el "done")', function () {
    const i = bridge.indexOf('if (_descargas.length > descargasAntes) {');
    const j = bridge.indexOf('_cerrarVentanaPortal(600);', i);
    return i >= 0 && j > i;
  });

  // B · La API desempaqueta el JSON.
  const B = await escenarioApiJson();

  chk('B1 FUNCIONAL: el respaldo por la API guarda un EXCEL, no el JSON', function () {
    return !!B.ruta && B.magic === 'd0cf11e0a1b11ae1';
  }, 'magic=' + B.magic + ' bytes=' + B.tam);

  chk('B2 FUNCIONAL: el export por la API devuelve la ruta del Excel', function () {
    return !!(B.res && B.res.success && B.res.data && B.res.data.ruta === B.ruta);
  }, JSON.stringify(B.res && B.res.error ? B.res.error : (B.res && B.res.data)) + ' | ' + JSON.stringify((B.logs || []).slice(-8)));

  chk('B3 FUNCIONAL: el lector lee ese archivo (el Excel desempaquetado)', function () {
    if (!B.ruta) return false;
    const leido = leerCon(leer(F_LECTOR), B.ruta);
    return !!(leido && leido.success && leido.registros.length === 1);
  });

  chk('B4 FUNCIONAL: el JSON medido se desempaqueta a un Excel real', function () {
    const r = probarDesempaquetar(Buffer.from(JSON.stringify({ bytes: base64Xls })));
    return !!(r && r.ok) && r.buffer && r.buffer.length > 1000 &&
      r.buffer[0] === 0xD0 && r.buffer[1] === 0xCF && r.clave === 'bytes';
  });

  chk('B5 FUNCIONAL: un JSON SIN la clave "bytes" avisa (no se cae)', function () {
    const r = probarDesempaquetar(Buffer.from(JSON.stringify({ otra: 1 })));
    return !!(r && r.ok === false) && typeof r.motivo === 'string' && r.motivo.length > 5;
  });

  chk('B6 FUNCIONAL: un JSON que NO es un Excel avisa (no se cae)', function () {
    const r = probarDesempaquetar(Buffer.from(JSON.stringify({ bytes: Buffer.from('hola').toString('base64') })));
    return !!(r && r.ok === false) && typeof r.motivo === 'string';
  });

  chk('B7 la API guarda el buffer desempaquetado (no el JSON crudo)', function () {
    return bridge.indexOf('archivo = desempaquetado.buffer;') >= 0 &&
      bridge.indexOf('fs.writeFileSync(destino, archivo);') >= 0;
  });

  // C · El lector tolera el JSON.
  const xlsNormal = escribirXls(path.join(tmpDir, 'normal.xls'), [filaColmena(1, 'Persona', 'Demo', 45427)]);
  const jsonExcel = path.join(tmpDir, 'ReporteEventosEmpresaAT (12).xls');
  fs.writeFileSync(jsonExcel, JSON.stringify({ bytes: base64Xls }));
  const jsonVacio = path.join(tmpDir, 'sin-bytes.xls');
  fs.writeFileSync(jsonVacio, JSON.stringify({ otra: 1 }));

  const leidoNormal = leerCon(leer(F_LECTOR), xlsNormal);
  const leidoJson = leerCon(leer(F_LECTOR), jsonExcel);
  const leidoJsonVacio = leerCon(leer(F_LECTOR), jsonVacio);

  chk('C1 FUNCIONAL: el lector lee el Excel normal (no se rompio)', function () {
    return !!(leidoNormal && leidoNormal.success && leidoNormal.registros.length === 1);
  });

  chk('C2 FUNCIONAL: el lector lee el Excel que viene DENTRO de un JSON', function () {
    return !!(leidoJson && leidoJson.success) &&
      leidoJson.registros.length === leidoNormal.registros.length &&
      JSON.stringify(leidoJson.registros) === JSON.stringify(leidoNormal.registros);
  }, JSON.stringify(leidoJson && leidoJson.error ? leidoJson.error : (leidoJson && leidoJson.registros && leidoJson.registros.length)));

  chk('C3 FUNCIONAL: un JSON sin el Excel avisa con un motivo claro', function () {
    return !!(leidoJsonVacio && leidoJsonVacio.success === false) &&
      !!(leidoJsonVacio.error && leidoJsonVacio.error.message) &&
      leidoJsonVacio.error.message.indexOf('JSON') >= 0;
  }, JSON.stringify(leidoJsonVacio && leidoJsonVacio.error));

  chk('C4 el lector desempaqueta el JSON antes de leer (no con readFile)', function () {
    const src = leer(F_LECTOR);
    return src.indexOf('var libro = _leerLibroExcel(filePath);') >= 0 &&
      src.indexOf('var wb = libro.wb;') >= 0;
  });

  // D · El error del IPC se ve legible.
  const D = await escenarioErrorLegible(modulo);

  chk('D1 FUNCIONAL: el aviso muestra el mensaje del error, NO "[object Object]"', function () {
    return D.abierto &&
      D.detalle.indexOf('[object Object]') < 0 &&
      D.detalle.indexOf('No encontré una fila de encabezados') >= 0;
  }, JSON.stringify(D.detalle));

  chk('D2 FUNCIONAL: la consola muestra el mensaje del error (no "Object")', function () {
    return D.consola.some(function (l) {
      return l.indexOf('No encontré una fila de encabezados') >= 0;
    });
  }, JSON.stringify(D.consola));

  chk('D3 el error del IPC se lee con su mensaje (helper _textoError)', function () {
    return modulo.indexOf('function _textoError(error)') >= 0 &&
      modulo.indexOf('const motivo = _textoError(result.error);') >= 0;
  });

  // ── Mordidas ─────────────────────────────────────────────────────────────


  // M1: sin la bandera del export, el "done" cierra la ventana y el export
  // se cae. La mirada es por evento (arriba): el cierre del "done" cae
  // dentro de la corrida.
  const M1 = await escenarioExportConDescarga(
    bridge.split('if (!_exportEnCurso) _cerrarVentanaPortal(800);').join('_cerrarVentanaPortal(800);')
  );
  // 📦1246 · La M1 se re-apunta: lo que la bandera protege es que la ventana
  // NO se cierre durante el export (eso sigue siendo cierto y A1 sigue
  // morderlo). La otra mitad (que el export se caiga) ya no se puede medir
  // en este escenario: con el fix 7 el export usa el archivo que el portal
  // YA habia bajado y no vuelve a tocar la ventana, asi que sobrevive
  // aunque la ventana muera. La mordida de A2 vive ahora en la M5.
  chk('M1 la mordida: sin la bandera del export, el check A1 muerde (la ventana se cierra durante el export)', function () {
    return M1.cerradasDurante >= 1;
  }, 'cerradas=' + M1.cerradasDurante + ' ok=' + !!(M1.res && M1.res.success));

  // M5: si la ventana del portal muere ANTES del clic en Excel (la unica
  // parte del export que todavia la necesita), el export se cae: asi se ve
  // que A2 no es un check vacio.
  const M5 = await escenarioExportConDescarga(
    bridge.split("const excel = await _clicBoton(win, 'excel');")
      .join("await _cerrarVentanaPortal(0); const excel = await _clicBoton(win, 'excel');")
  );
  chk('M5 la mordida: si la ventana del portal muere antes del clic en Excel, el export se cae (A2 muerde)', function () {
    return M5.cerradasDurante >= 1 && !(M5.res && M5.res.success);
  }, 'cerradas=' + M5.cerradasDurante + ' ok=' + !!(M5.res && M5.res.success));

  // M2: sin desempaquetar, la API guarda el JSON crudo.
  const M2 = await escenarioApiJson(
    bridge.split('fs.writeFileSync(destino, archivo);').join('fs.writeFileSync(destino, buf);')
  );
  chk('M2 la mordida: sin desempaquetar, el check B1 muerde (el archivo es el JSON)', function () {
    return !!M2.ruta && M2.magic !== 'd0cf11e0a1b11ae1';
  }, 'magic=' + M2.magic);

  // M3: sin la tolerancia del lector, el JSON no se lee.
  const M3 = leerCon(
    leer(F_LECTOR).split('var libro = _leerLibroExcel(filePath);').join('var libro = { wb: XLSX.readFile(filePath) };'),
    jsonExcel
  );
  chk('M3 la mordida: sin desempaquetar en el lector, el check C2 muerde', function () {
    return !(M3 && M3.success) || !M3.registros || M3.registros.length !== 1;
  }, JSON.stringify(M3 && M3.error ? M3.error : (M3 && M3.registros && M3.registros.length)));

  // M4: sin el helper, el error sale como "[object Object]".
  const M4 = await escenarioErrorLegible(
    modulo.split('const motivo = _textoError(result.error);').join('const motivo = String(result.error || \'error del IPC\');')
  );
  chk('M4 la mordida: sin el helper del error, el check D1 muerde', function () {
    return M4.detalle.indexOf('[object Object]') >= 0;
  }, JSON.stringify(M4.detalle));

  correr();
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
