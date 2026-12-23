/* 📦1255 — "Descargar ahora" (ARL Colmena): la corrida automatica de las 4
 * empresas fallaba con "Error en Consulta · 32% · No se pudo elegir el
 * contrato de Aseplus en el portal." y Temposum respondia 401.
 *
 * Qué se midio (log real del 22-dic-2026, 07:22-07:24):
 *   - Tempoactiva OK (cerro su ventana al terminar).
 *   - Temposum eligio contrato pero la API respondio 401: se mandaba
 *     `_tokenPortal` (el token viejo) en vez de la cookie "token" actual.
 *   - Aseplus reutilizo la ventana que dejo viva Temposum (en el reporte);
 *     `conectar()` no navego porque la URL no estaba vacia y el ingreso dio
 *     "sesion iniciada" sobre esa pagina vieja → SIN_CONTRATO.
 *   - Asel relleno el login sobre la ventana vieja y agoto 6 intentos (~12 s)
 *     antes de que B2C terminara de redirigir; luego `_clicModulo` hizo clic
 *     en el boton "Ingresar" del login.
 *
 * Qué verifica:
 *   A. ESTRUCTURA: la ventana anterior se cierra al reiniciar la sesion; la
 *      API usa `_autorizacionDeLaPortal()`; la lista de contratos se espera
 *      (SPA); la pantalla de contratos reintenta si la carga se aborta; el
 *      clic de modulo no confunde el login con los modulos; el ingreso da
 *      mas margen antes de rendirse.
 *   B. FUNCIONAL: CLIC_MODULO en el login NO hace clic en "Ingresar" (y en
 *      los modulos sigue eligiendo Oficina Digital); `_reiniciarSesionPortal`
 *      cierra la ventana vieja y limpia el almacenamiento; la espera de
 *      contrato polllea hasta que la SPA pinta la lista y corta si ya esta
 *      pintada; `_descargarPorApi` manda la cookie "token" como "Bearer " y
 *      no el `_tokenPortal` viejo.
 *   C. MORDIDAS: mutar el codigo real tiene que romper los checks.
 *
 * Uso: node main/test-arl-colmena-descargar-ahora-1255.js
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');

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

const bridge = leer(F_BRIDGE);

// ── Helpers para leer el bridge tal cual ───────────────────────────────────

function scriptDelBridge(nombre, src) {
  const b = src || bridge;
  const marca = 'const ' + nombre + ' = `';
  const i = b.indexOf(marca);
  if (i < 0) return null;
  const j = b.indexOf('`;', i + marca.length);
  if (j < 0) return null;
  return new Function('return `' + b.slice(i + marca.length, j) + '`;')();
}

/** El bloque de una funcion de nivel superior (desde su firma hasta el cierre). */
function bloqueFuncion(nombre, src) {
  const b = src || bridge;
  const marca = 'function ' + nombre + '(';
  const i = b.indexOf(marca);
  if (i < 0) return '';
  const previo = b.slice(Math.max(0, i - 6), i);
  const desde = previo.indexOf('async ') >= 0 ? i - 6 : i;
  const re = /\n(async )?function [A-Za-z_$]/g;
  re.lastIndex = i + marca.length;
  const m = re.exec(b);
  return b.slice(desde, m ? m.index : b.length);
}

const reinicio = bloqueFuncion('_reiniciarSesionPortal');
const flujo = bloqueFuncion('_exportarReporteFlujo');
const api = bloqueFuncion('_descargarPorApi');
const esperaContrato = bloqueFuncion('_esperarYSeleccionarContrato');
const abrirContratos = bloqueFuncion('_abrirPantallaDeContratos');
const ingreso = bloqueFuncion('_intentarIngreso');
const clicModulo = scriptDelBridge('CLIC_MODULO') || '';

// ── A · ESTRUCTURA ─────────────────────────────────────────────────────────

function checkReinicio(src) {
  const f = bloqueFuncion('_reiniciarSesionPortal', src);
  const iCierre = f.indexOf('_cerrarVentanaPortal(0);');
  const iStorage = f.indexOf('clearStorageData');
  return iCierre >= 0 && iStorage >= 0 && iCierre < iStorage;
}
chk('A1 al reiniciar la sesion se CIERRA la ventana anterior (antes de limpiar el almacenamiento)',
  checkReinicio(bridge),
  'cierre=' + reinicio.indexOf('_cerrarVentanaPortal(0);') + ' storage=' + reinicio.indexOf('clearStorageData'));

chk('A2 "Descargar ahora" reinicia la sesion del portal en modo silencioso',
  flujo.indexOf('if (params.silencioso) await _reiniciarSesionPortal();') >= 0 &&
  flujo.indexOf('if (params.silencioso) await _reiniciarSesionPortal();') < flujo.indexOf('const ingreso = await conectar({'));

function checkAutorizacion(src) {
  const f = bloqueFuncion('_descargarPorApi', src);
  return f.indexOf('_autorizacionDeLaPortal()') >= 0 &&
    f.indexOf('Authorization: autorizacion') >= 0 &&
    f.indexOf('sesion.cookies.get') >= 0 &&
    f.indexOf('headers.Cookie = cookie') >= 0;
}
chk('A3 la API del Excel usa la autorizacion de la sesion actual (cookie "token" primero)',
  checkAutorizacion(bridge));

function checkEsperaContrato(src) {
  const f = bloqueFuncion('_esperarYSeleccionarContrato', src);
  return f.indexOf('_seleccionarContrato(win, empresa)') >= 0 &&
    f.indexOf('r.contratos && r.contratos.length') >= 0 &&
    f.indexOf('await _sleep(') >= 0;
}
chk('A4 la lista de contratos se espera (la SPA tarda en pintarla)',
  checkEsperaContrato(bridge));

chk('A5 el flujo usa la espera de contrato cuando la lista todavia no esta',
  flujo.indexOf('contrato.pantalla') >= 0 &&
  flujo.indexOf('_esperarYSeleccionarContrato(win, params.empresa)') >= 0 &&
  (flujo.split('_esperarYSeleccionarContrato(win, params.empresa)').length - 1) >= 2);

function checkAbrirContratos(src) {
  const f = bloqueFuncion('_abrirPantallaDeContratos', src);
  return f.indexOf('ERR_ABORTED|-3') >= 0 &&
    (f.split('PANTALLA_CONTRATOS').length - 1) >= 2 &&
    f.indexOf('_esperarPaginaQuieta') >= 0;
}
chk('A6 si la carga de la pantalla de contratos se aborta, se espera y se reintenta',
  checkAbrirContratos(bridge));

function checkClicModulo(src) {
  const s = scriptDelBridge('CLIC_MODULO', src) || '';
  const iGuard = s.indexOf('input[type="password"]');
  const iBoton = s.indexOf("t2 === 'ir' || t2 === 'ingresar'");
  return iGuard >= 0 && iBoton >= 0 && iGuard < iBoton &&
    s.indexOf('no los modulos') >= 0;
}
chk('A7 el clic de modulo NO confunde el login (campo de clave) con los modulos',
  checkClicModulo(bridge));

function checkIntentos(src) {
  const f = bloqueFuncion('_intentarIngreso', src);
  return f.indexOf('intentos < 10') >= 0 && f.indexOf('_sleep(2500)') >= 0;
}
chk('A8 el ingreso tiene mas margen antes de rendirse (B2C tarda en redirigir)',
  checkIntentos(bridge));

function checkLimpiaApi(src) {
  const f = bloqueFuncion('_reiniciarSesionPortal', src);
  return f.indexOf('_apiReciente = [];') >= 0 &&
    f.indexOf('_apiReciente = [];') > f.indexOf('clearStorageData');
}
chk('A9 al reiniciar la sesion se limpia la lista de peticiones de la empresa anterior',
  checkLimpiaApi(bridge));

function checkContratoDeLaEmpresa(src) {
  const f = bloqueFuncion('_exportarReporteFlujo', src);
  const h = bloqueFuncion('_contractIdDeLaEmpresa', src);
  const iMarcador = f.indexOf('const desdeContrato = _apiReciente.length;');
  const iElegir = f.indexOf('let contrato = await _seleccionarContrato(win, params.empresa);');
  const iUso = f.indexOf('const contractId = await _contractIdDeLaEmpresa(win, contrato, desdeContrato);');
  return iMarcador >= 0 && iElegir >= 0 && iUso >= 0 &&
    iMarcador < iElegir && iElegir < iUso &&
    f.indexOf('_contractIdMedido()') < 0 &&
    h.length > 0 && h.indexOf('_contractIdMedido()') < 0;
}
chk('A10 la API del Excel pide el contrato de ESTA empresa (con marcador desde antes de elegir el contrato)',
  checkContratoDeLaEmpresa(bridge));

// ── B · FUNCIONAL ──────────────────────────────────────────────────────────

let jsdom = null;
try { jsdom = require('jsdom'); } catch (e) { jsdom = null; }

function correrClicModulo(script, html) {
  const dom = new jsdom.JSDOM(html, { runScripts: 'outside-only' });
  const w = dom.window;
  const clics = [];
  w.document.querySelectorAll('a, button, [role="button"]').forEach(function (b) {
    b.addEventListener('click', function () { clics.push((b.textContent || '').trim()); });
  });
  const r = w.eval(script);
  return { r: r, clics: clics };
}

if (jsdom && jsdom.JSDOM) {
  const HTML_LOGIN = '<div><input type="email" placeholder="Usuario">' +
    '<input type="password" placeholder="Clave">' +
    '<button>Ingresar</button></div>';
  const HTML_MODULOS = '<div><a role="button">Oficina Digital</a>' +
    '<a role="button">Ingresar</a></div>';

  let login = null;
  let loginErr = '';
  try { login = correrClicModulo(clicModulo, HTML_LOGIN); } catch (e) { loginErr = e.message; }
  chk('B1 FUNCIONAL: en el login, el clic de modulo se niega y NO hace clic en "Ingresar"',
    function () {
      return !loginErr && !!login && login.r && login.r.ok === false &&
        String(login.r.motivo || '').indexOf('login') >= 0 &&
        login.clics.length === 0;
    },
    loginErr || JSON.stringify(login && { r: login.r, clics: login.clics }));

  let modulos = null;
  let modulosErr = '';
  try { modulos = correrClicModulo(clicModulo, HTML_MODULOS); } catch (e) { modulosErr = e.message; }
  chk('B2 FUNCIONAL: en los modulos sigue eligiendo Oficina Digital (sin regresion)',
    function () {
      return !modulosErr && !!modulos && modulos.r && modulos.r.ok === true &&
        String(modulos.r.etiqueta || '').toLowerCase().indexOf('oficina digital') >= 0 &&
        modulos.clics.length === 1 && modulos.clics[0] === 'Oficina Digital';
    },
    modulosErr || JSON.stringify(modulos && { r: modulos.r, clics: modulos.clics }));
} else {
  chk('B1 FUNCIONAL: jsdom no disponible (se valida la forma texto)', checkClicModulo(bridge));
  chk('B2 FUNCIONAL: jsdom no disponible (se valida la forma texto)', clicModulo.indexOf('oficina digital') >= 0);
}

const tmpDir = path.join(os.tmpdir(), 'ka-1255-descargar-ahora');
try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) { /* no existia */ }
fs.mkdirSync(tmpDir, { recursive: true });

function correrBridge(opciones) {
  opciones = opciones || {};
  const mod = { exports: {} };
  const handlers = {};
  const creadas = [];
  const llamadas = { close: 0, clearStorageData: 0, loadURL: [] };
  const cookiesToken = opciones.cookiesToken || [];

  function FakeBrowserWindow() {
    const win = {
      destruida: false,
      webContents: {
        getURL: function () { return ''; },
        executeJavaScript: function () { return Promise.resolve(null); },
        send: function () {},
        on: function () {}
      },
      on: function () {},
      loadURL: function (u) { llamadas.loadURL.push(u); return Promise.resolve(); },
      isDestroyed: function () { return win.destruida; },
      close: function () { llamadas.close++; win.destruida = true; },
      show: function () {},
      hide: function () {},
      focus: function () {}
    };
    creadas.push(win);
    return win;
  }
  FakeBrowserWindow.getAllWindows = function () { return []; };

  const sesionFalsa = {
    on: function () {},
    webRequest: {
      onBeforeRequest: function () {},
      onBeforeSendHeaders: function () {}
    },
    cookies: {
      get: function () { return Promise.resolve(cookiesToken); },
      remove: function () { return Promise.resolve(); }
    },
    clearStorageData: function () {
      llamadas.clearStorageData++;
      return Promise.resolve();
    }
  };

  const electronFalso = {
    ipcMain: { handle: function (canal, fn) { handlers[canal] = fn; } },
    BrowserWindow: FakeBrowserWindow,
    session: { fromPartition: function () { return sesionFalsa; } },
    app: { getPath: function () { return tmpDir; } }
  };

  const caja = {
    module: mod,
    exports: mod.exports,
    require: function (id) {
      if (id === 'electron') return electronFalso;
      if (id === './arl-credentials') {
        return {
          hasCredentials: function () { return false; },
          loadCredentials: function () { return null; },
          saveCredentials: function () { return false; },
          clearCredentials: function () {}
        };
      }
      if (id === 'https' && opciones.https) return opciones.https;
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
  vm.runInContext(opciones.src || bridge, caja, { filename: 'arl-colmena-bridge.js' });
  if (typeof caja.module.exports.registerArlHandlers === 'function') {
    caja.module.exports.registerArlHandlers({ handle: function (canal, fn) { handlers[canal] = fn; } });
  }
  return { caja: caja, creadas: creadas, llamadas: llamadas, sesion: sesionFalsa };
}

(async function main() {
  // B3: `_reiniciarSesionPortal` cierra la ventana vieja y suelta el estado.
  try {
    const env = correrBridge();
    const win1 = env.caja._obtenerVentana(false);
    await env.caja._reiniciarSesionPortal();
    const soltada = win1.destruida === true;
    const win2 = env.caja._obtenerVentana(false);
    chk('B3 FUNCIONAL: reiniciar la sesion cierra la ventana vieja y la siguiente empresa abre una nueva',
      soltada && env.llamadas.close === 1 && env.creadas.length === 2 && win2 !== win1 &&
      env.llamadas.clearStorageData === 1,
      'cerrada=' + soltada + ' close=' + env.llamadas.close + ' creadas=' + env.creadas.length +
      ' storage=' + env.llamadas.clearStorageData);
  } catch (e) {
    chk('B3 FUNCIONAL: reiniciar la sesion cierra la ventana vieja y la siguiente empresa abre una nueva', false, e.message);
  }

  // B4: `_esperarYSeleccionarContrato` polllea hasta que la SPA pinta la lista.
  try {
    const respuestas = [
      { ok: false, motivo: 'no se ve la lista de contratos', pantalla: true, contratos: [] },
      { ok: false, motivo: 'no se ve la lista de contratos', pantalla: true, contratos: [] },
      { ok: true, etiqueta: 'ASEPLUS CARIBE SAS', nit: '900829731', numero: '1074911' }
    ];
    let n = 0;
    const env = correrBridge();
    env.caja._sleep = function () { return Promise.resolve(); };
    const win = {
      isDestroyed: function () { return false; },
      webContents: {
        executeJavaScript: function () {
          const r = respuestas[Math.min(n, respuestas.length - 1)];
          n++;
          return Promise.resolve(r);
        }
      }
    };
    const r = await env.caja._esperarYSeleccionarContrato(win, 'Aseplus');
    chk('B4 FUNCIONAL: la eleccion del contrato espera a que la SPA pinte la lista',
      !!(r && r.ok) && r.nit === '900829731' && n === 3,
      JSON.stringify(r) + ' intentos=' + n);
  } catch (e) {
    chk('B4 FUNCIONAL: la eleccion del contrato espera a que la SPA pinte la lista', false, e.message);
  }

  // B5: si la lista YA esta pintada y el contrato de la empresa no esta, corta
  // (no se pone a esperar 12 s).
  try {
    let n = 0;
    const env = correrBridge();
    env.caja._sleep = function () { return Promise.resolve(); };
    const win = {
      isDestroyed: function () { return false; },
      webContents: {
        executeJavaScript: function () {
          n++;
          return Promise.resolve({ ok: false, motivo: 'la empresa no esta en la lista', pantalla: true, contratos: ['OTRA SAS'] });
        }
      }
    };
    const r = await env.caja._esperarYSeleccionarContrato(win, 'Aseplus');
    chk('B5 FUNCIONAL: con la lista pintada y la empresa ausente se corta de una (no espera de mas)',
      !!(r && r.ok === false) && n === 1,
      JSON.stringify(r) + ' intentos=' + n);
  } catch (e) {
    chk('B5 FUNCIONAL: con la lista pintada y la empresa ausente se corta de una (no espera de mas)', false, e.message);
  }

  // B6: `_descargarPorApi` manda la cookie "token" como "Bearer " aunque
  // `_tokenPortal` tenga el token viejo (el 401 de Temposum del 22-dic-2026).
  try {
    const capturado = { headers: null, url: '' };
    const xls = Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0x00, 0x01]);
    const httpsFalso = {
      request: function (url, opts, cb) {
        capturado.url = url;
        capturado.headers = opts && opts.headers;
        const res = {
          statusCode: 200,
          _data: null,
          _end: null,
          on: function (ev, fn) {
            if (ev === 'data') res._data = fn;
            else if (ev === 'end') res._end = fn;
            if (res._data && res._end) {
              setTimeout(function () {
                res._data(xls);
                res._end();
              }, 0);
            }
            return res;
          }
        };
        const req = {
          on: function () { return req; },
          end: function () {
            setTimeout(function () { cb(res); }, 0);
            return req;
          }
        };
        return req;
      }
    };
    const env = correrBridge({
      https: httpsFalso,
      cookiesToken: [{ name: 'token', value: 'nuevo-de-aseplus' }]
    });
    // El token viejo queda medido por el explorador (como en Temposum).
    let sendHeaders = null;
    env.sesion.webRequest.onBeforeSendHeaders = function (opts, cb) { sendHeaders = cb; };
    env.caja._configurarExplorador(env.sesion);
    if (sendHeaders) {
      sendHeaders({
        resourceType: 'xhr',
        method: 'GET',
        url: 'https://portalcliente.colmenaseguros.com/portal/back/accidentality/report',
        requestHeaders: { Authorization: 'Bearer VIEJO' }
      }, function () {});
    }
    const destino = path.join(tmpDir, 'reporte-aseplus.xls');
    const r = await env.caja._descargarPorApi(destino, { reportType: 'Excel', withNumWith: '1074911' });
    chk('B6 FUNCIONAL: la API manda la cookie "token" con "Bearer " y NO el token viejo (sin 401)',
      !!(r && r.ok) && r.bytes === xls.length &&
      capturado.headers && capturado.headers.Authorization === 'Bearer nuevo-de-aseplus' &&
      String(capturado.headers.Cookie || '').indexOf('token=nuevo-de-aseplus') >= 0 &&
      fs.existsSync(destino),
      JSON.stringify({ ok: r && r.ok, motivo: r && r.motivo, auth: capturado.headers && capturado.headers.Authorization }));
  } catch (e) {
    chk('B6 FUNCIONAL: la API manda la cookie "token" con "Bearer " y NO el token viejo (sin 401)', false, e.message);
  }

  // B7: `_elegirContratoDeEmpresa` espera a que la SPA pinte la lista despues
  // de abrir la pantalla de contratos (el SIN_CONTRATO falso del 23-dic-2026).
  async function probarElegirConListaTardia(src) {
    const env = correrBridge(src ? { src: src } : {});
    env.caja._sleep = function () { return Promise.resolve(); };
    let selecciones = 0;
    let modulo = 0;
    let pantalla = 0;
    const win = {
      isDestroyed: function () { return false; },
      loadURL: function () { return Promise.resolve(); },
      webContents: {
        getURL: function () { return ''; },
        executeJavaScript: function () {
          selecciones++;
          if (selecciones <= 2) {
            return Promise.resolve({ ok: false, motivo: 'no se ve la lista de contratos', pantalla: false, contratos: [] });
          }
          if (selecciones <= 4) {
            return Promise.resolve({ ok: false, motivo: 'no se ve la lista de contratos', pantalla: true, contratos: [] });
          }
          return Promise.resolve({
            ok: true, etiqueta: '1074911 ASEPLUS CARIBE SAS Nit 900829731',
            nit: '900829731', numero: '1074911', nombre: 'ASEPLUS CARIBE SAS'
          });
        }
      }
    };
    env.caja._clicModulo = async function () { modulo++; return { ok: false, motivo: 'no es la pantalla de modulos' }; };
    env.caja._abrirPantallaDeContratos = async function () { pantalla++; return true; };
    env.caja._esperarCambioDeContrato = async function () { return true; };
    env.caja._esperarPaginaQuieta = async function () { return true; };
    const r = await env.caja._elegirContratoDeEmpresa(win, 'Aseplus');
    return { r: r, selecciones: selecciones, modulo: modulo, pantalla: pantalla };
  }

  try {
    const out = await probarElegirConListaTardia(bridge);
    chk('B7 FUNCIONAL: al abrir la pantalla de contratos se ESPERA a que la SPA pinte la lista (sin SIN_CONTRATO falso)',
      !!(out.r && out.r.ok) && out.r.nit === '900829731' &&
      out.selecciones === 5 && out.pantalla === 1 && out.modulo === 1,
      JSON.stringify(out));
  } catch (e) {
    chk('B7 FUNCIONAL: al abrir la pantalla de contratos se ESPERA a que la SPA pinte la lista (sin SIN_CONTRATO falso)', false, e.message);
  }

  // ── D · EL ID DEL CONTRATO DE ESTA EMPRESA (el 401 de Aseplus y Asel) ────

  function correrContractId(opciones, recientes, desdeApi, contrato) {
    const env = correrBridge(opciones || {});
    vm.runInContext('_apiReciente = ' + JSON.stringify(recientes) + ';', env.caja);
    const win = {
      webContents: {
        executeJavaScript: function (codigo) {
          if (opciones && typeof opciones.html === 'function') return Promise.resolve(opciones.html(codigo));
          return Promise.resolve((opciones && opciones.html) || '');
        }
      }
    };
    return env.caja._contractIdDeLaEmpresa(win, contrato, desdeApi)
      .then(function (r) { return { id: r, env: env }; });
  }

  // D1: la peticion de la empresa (por su NIT) da el id exacto.
  try {
    const recientes = [
      { url: 'https://portalcliente.colmenaseguros.com/portal/back/accidentality/company/by-identification?contractNumber=81234&identification=900829731' },
      { url: 'https://portalcliente.colmenaseguros.com/portal/back/accidentality/report?withNumWith=97540&contractId=59521' }
    ];
    // Marcador tomado cuando ya existia la peticion vieja (indice 1): la nueva
    // (indice 0) es la unica contada.
    const out = await correrContractId({}, recientes, 1, { nit: '900829731', numero: '1074911' });
    chk('D1 FUNCIONAL: el id del contrato sale de la peticion de ESTA empresa (por su NIT)',
      out.id === '81234',
      'id=' + out.id);
  } catch (e) {
    chk('D1 FUNCIONAL: el id del contrato sale de la peticion de ESTA empresa (por su NIT)', false, e.message);
  }

  // D2: sin peticion nueva, NO se cuela el id de la empresa anterior.
  try {
    const recientes = [
      { url: 'https://portalcliente.colmenaseguros.com/portal/back/accidentality/report?withNumWith=97540&contractId=59521' }
    ];
    const out = await correrContractId({}, recientes, 1, { nit: '900829731', numero: '1074911' });
    chk('D2 FUNCIONAL: el contrato de la empresa anterior (Temposum) NO se reutiliza para Aseplus',
      out.id === '',
      'id=' + out.id);
  } catch (e) {
    chk('D2 FUNCIONAL: el contrato de la empresa anterior (Temposum) NO se reutiliza para Aseplus', false, e.message);
  }

  // D3: una peticion nueva de OTRA empresa (el portal recuerda la anterior al
  // iniciar sesion) tampoco se toma.
  try {
    const recientes = [
      { url: 'https://portalcliente.colmenaseguros.com/portal/back/accidentality/company/by-identification?contractNumber=59521&identification=900482839' }
    ];
    const out = await correrContractId({}, recientes, 0, { nit: '900829731', numero: '1074911' });
    chk('D3 FUNCIONAL: una peticion de otra empresa (otro NIT) no da el contrato de esta',
      out.id === '',
      'id=' + out.id);
  } catch (e) {
    chk('D3 FUNCIONAL: una peticion de otra empresa (otro NIT) no da el contrato de esta', false, e.message);
  }

  // D4: si no hay peticion de la empresa, el HTML de la pagina (authContractId).
  try {
    const out = await correrContractId({ html: '77777' }, [], 0, { nit: '900829731', numero: '1074911' });
    chk('D4 FUNCIONAL: el id del contrato sale del HTML de la pagina (authContractId) si no hay peticion',
      out.id === '77777',
      'id=' + out.id);
  } catch (e) {
    chk('D4 FUNCIONAL: el id del contrato sale del HTML de la pagina (authContractId) si no hay peticion', false, e.message);
  }

  // D5: y por ultimo, la cookie de la sesion actual.
  try {
    const out = await correrContractId(
      { cookiesToken: [{ name: 'contractId', value: '45678' }] }, [], 0, { nit: '900829731', numero: '1074911' });
    chk('D5 FUNCIONAL: si no hay peticion ni HTML, el id sale de la cookie de la sesion actual',
      out.id === '45678',
      'id=' + out.id);
  } catch (e) {
    chk('D5 FUNCIONAL: si no hay peticion ni HTML, el id sale de la cookie de la sesion actual', false, e.message);
  }

  // ── C · MORDIDAS ─────────────────────────────────────────────────────────

  chk('C1 la mordida: sin cerrar la ventana vieja, el check A1 muerde',
    (function () {
      const m = bridge.replace('  _cerrarVentanaPortal(0);\n  await _sleep(250);\n', '');
      return m !== bridge && !checkReinicio(m);
    })());

  chk('C2 la mordida: volver al token medido en la API, el check A3 muerde',
    (function () {
      const m = bridge.replace('const autorizacion = await _autorizacionDeLaPortal();',
        'const autorizacion = _tokenPortal;');
      return m !== bridge && !checkAutorizacion(m);
    })());

  chk('C3 la mordida: sin la espera de la SPA, el check A4 muerde',
    (function () {
      const m = bridge.replace('    await _sleep(700);\n', '');
      return m !== bridge && !checkEsperaContrato(m);
    })());

  chk('C4 la mordida: sin el reintento de la pantalla de contratos, el check A6 muerde',
    (function () {
      const m = bridge.replace('ERR_ABORTED|-3', 'ERR_ABORTED-SIN-REINTENTO');
      return m !== bridge && !checkAbrirContratos(m);
    })());

  chk('C5 la mordida: sin el guard del login, el check A7 muerde',
    (function () {
      const m = bridge.replace('if (document.querySelector(\'input[type="password"]\')) {',
        'if (false) {');
      return m !== bridge && !checkClicModulo(m);
    })());

  chk('C6 la mordida: volver a 6 intentos, el check A8 muerde',
    (function () {
      const m = bridge.replace('intentos < 10', 'intentos < 6');
      return m !== bridge && !checkIntentos(m);
    })());

  if (jsdom && jsdom.JSDOM) {
    chk('C7 la mordida: sin el guard del login, el check B1 muerde (hace clic en Ingresar)',
      (function () {
        const mutado = clicModulo.replace(
          /if \(document\.querySelector\('input\[type="password"\]'\)\) \{[\s\S]*?\n    \}/,
          '');
        if (mutado === clicModulo) return false;
        let r = null;
        try {
          r = correrClicModulo(mutado,
            '<div><input type="email" placeholder="Usuario">' +
            '<input type="password" placeholder="Clave">' +
            '<button>Ingresar</button></div>');
        } catch (e) { return false; }
        return !!(r && r.r && r.r.ok === true && r.clics.indexOf('Ingresar') >= 0);
      })());
  } else {
    chk('C7 la mordida: jsdom no disponible (se valida el guard en texto)', checkClicModulo(bridge));
  }

  const mordidaC8 = await (async function () {
    const m = bridge.replace('const nuevas = _apiReciente.slice(0, total);',
      'const nuevas = _apiReciente.slice(0);');
    if (m === bridge) return false;
    const out = await correrContractId({ src: m }, [
      { url: 'https://portalcliente.colmenaseguros.com/portal/back/accidentality/report?withNumWith=97540&contractId=59521' }
    ], 1, { nit: '900829731', numero: '1074911' });
    return out.id === '59521';
  })();
  chk('C8 la mordida: sin el marcador (mirando toda la lista), el check D2 muerde (se cuela Temposum)', mordidaC8);

  const mordidaC9 = await (async function () {
    const m = bridge.replace(
      "if (nit && url.indexOf('identification=') >= 0 && url.indexOf('identification=' + nit) < 0) continue;",
      '');
    if (m === bridge) return false;
    const out = await correrContractId({ src: m }, [
      { url: 'https://portalcliente.colmenaseguros.com/portal/back/accidentality/company/by-identification?contractNumber=59521&identification=900482839' }
    ], 0, { nit: '900829731', numero: '1074911' });
    return out.id === '59521';
  })();
  chk('C9 la mordida: sin el filtro de NIT, el check D3 muerde (toma el contrato de otra empresa)', mordidaC9);

  chk('C10 la mordida: sin limpiar la lista al reiniciar, el check A9 muerde',
    (function () {
      const m = bridge.replace('  _apiReciente = [];\n', '');
      return m !== bridge && !checkLimpiaApi(m);
    })());

  chk('C11 la mordida: volver al id medido sin empresa, el check A10 muerde',
    (function () {
      const m = bridge.replace('const contractId = await _contractIdDeLaEmpresa(win, contrato, desdeContrato);',
        'const contractId = await _contractIdMedido();');
      return m !== bridge && !checkContratoDeLaEmpresa(m);
    })());

  const mordidaC12 = await (async function () {
    // Quitar la espera tras abrir la pantalla de contratos (volver a elegir
    // en el mismo instante en que carga /portal-selection).
    const marca = '    r = await _esperarYSeleccionarContrato(win, clave);\n    if (r && r.ok) {';
    const m = bridge.replace(marca,
      '    r = await _seleccionarContrato(win, clave);\n    if (r && r.ok) {');
    if (m === bridge) return false;
    const out = await probarElegirConListaTardia(m);
    return !(out.r && out.r.ok);
  })();
  chk('C12 la mordida: sin la espera despues de abrir la pantalla de contratos, el check B7 muerde (SIN_CONTRATO falso)', mordidaC12);

  correr();
})();
