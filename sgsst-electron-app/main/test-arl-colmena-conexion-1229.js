/* 📦1229 — Conectar con la ARL Colmena: credenciales cifradas, sesión y descarga.
 *
 * Qué verifica:
 *   1. Las credenciales de la ARL se CIFRAN con safeStorage (el mismo mecanismo
 *      que auth-credentials.js) y NUNCA quedan en texto plano en el disco.
 *   2. Sin safeStorage NO se guardan (no hay una segunda copia en claro).
 *   3. El bridge registra los 8 canales y valida las credenciales antes de
 *      tocar la red.
 *   4. Si el formulario de la ARL no aparece, NO se falla: la ventana queda
 *      abierta para que el owner entre a mano (nunca se salta una verificación).
 *   5. La UI: botón, modal, campos (la clave es type=password), los 6 casos de
 *      la lógica, las 8 APIs del preload y el registro en main.js.
 *   6. Los 4 sitios del sello llevan el MISMO token.
 *
 * Se corre con: node main/test-arl-colmena-conexion-1229.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const REPO = path.join(ROOT, '..');
const F_CRED = path.join(ROOT, 'main', 'arl-credentials.js');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');
const F_MAIN = path.join(ROOT, 'main.js');
// 📝 1230 — La ARL se mudó al 3.2.3 (es donde el owner lee el Excel):
// los checks de UI miran los archivos del 3.2.3. Los del 3.2.1 se siguen
// leyendo aparte para verificar que la conciliación no se rompió.
const F_HTML = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico', 'registro-estadistico.html');
const F_JS = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico', 'registro-estadistico.js');
const F_HTML_321 = path.join(ROOT, 'modules', 'gestion-salud', 'reportes-accidentes', 'reportes-accidentes-view.html');
const F_JS_321 = path.join(ROOT, 'modules', 'gestion-salud', 'reportes-accidentes', 'reportes-accidentes-viewer.js');
const F_LOGIC = path.join(ROOT, 'modules', 'gestion-salud', 'reportes-accidentes', 'reportes-accidentes-logic.js');
const F_INDEX = path.join(ROOT, 'index.html');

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

// ── El módulo de credenciales, con un electron de mentira ──────────────────

function correrCredenciales(conSafeStorage) {
  const src = leer(F_CRED);
  const mod = { exports: {} };
  const caja = {
    module: mod,
    exports: mod.exports,
    require: function (id) {
      if (id === 'electron') return { safeStorage: conSafeStorage };
      return require(id);
    },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    __filename: F_CRED,
    __dirname: path.dirname(F_CRED)
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(src, caja, { filename: 'arl-credentials.js' });
  return caja.module.exports;
}

// Un safeStorage de mentira: "cifra" marcando el texto, pero lo que importa es
// que el texto plano NO aparece en el archivo.
const safeStorageFalso = {
  isEncryptionAvailable: function () { return true; },
  encryptString: function (txt) { return Buffer.from(txt, 'utf8').toString('base64'); },
  decryptString: function (buf) { return Buffer.from(buf.toString('utf8'), 'base64').toString('utf8'); }
};

const tmpDir = path.join(os.tmpdir(), 'ka-1229-credenciales');
try { fs.mkdirSync(tmpDir, { recursive: true }); } catch (e) { /* ya existe */ }
const cfgPath = path.join(tmpDir, 'config.json');
const claveDePrueba = 'p4ssw0rd-de-prueba-2026';

// ── El bridge, con un electron de mentira ──────────────────────────────────

function correrBridge(opciones) {
  opciones = opciones || {};
  const src = leer(F_BRIDGE);
  const handlers = {};
  const mod = { exports: {} };
  const electronFalso = {
    ipcMain: { handle: function (canal, fn) { handlers[canal] = fn; } },
    BrowserWindow: function () {
      return {
        webContents: {
          getURL: function () { return ''; },
          executeJavaScript: function () {
            if (opciones.formularioEncontrado) {
              return Promise.resolve(opciones.datosFormulario || { listo: true, url: 'x' });
            }
            return Promise.resolve(null);
          },
          on: function () {}
        },
        on: function () {},
        loadURL: function () { return Promise.resolve(); },
        isDestroyed: function () { return false; },
        focus: function () {},
        close: function () {}
      };
    },
    session: {
      fromPartition: function (part) {
        return {
          __particion: part,
          on: function () {},
          webRequest: { onBeforeRequest: function () {} }
        };
      }
    },
    app: { getPath: function () { return opciones.userData || tmpDir; } }
  };
  const caja = {
    module: mod,
    exports: mod.exports,
    require: function (id) {
      if (id === 'electron') return electronFalso;
      if (id === './arl-credentials') return cred;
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
  vm.runInContext(src, caja, { filename: 'arl-colmena-bridge.js' });
  if (caja.module.exports && typeof caja.module.exports.registerArlHandlers === 'function') {
    caja.module.exports.registerArlHandlers({ handle: function (canal, fn) { handlers[canal] = fn; } });
  }
  return { handlers: handlers, module: caja.module.exports };
}

// ── La UI ──────────────────────────────────────────────────────────────────
const html = leer(F_HTML);      // el 3.2.3
const js = leer(F_JS);          // el 3.2.3
const html321 = leer(F_HTML_321);
const js321 = leer(F_JS_321);
const logic = leer(F_LOGIC);
const preload = leer(F_PRELOAD);
const mainJs = leer(F_MAIN);
const srcCred = leer(F_CRED);
const srcBridge = leer(F_BRIDGE);

// 📝 1230 — El 3.2.1 solo necesita el estado (lo usa la conciliación para
// tomar el Excel que bajó del portal). El resto de la ARL vive en el 3.2.3.
const CASOS = ['arl-estado'];
const APIS_323 = ['arlEstado', 'arlCredencialesEstado', 'arlConectar', 'arlPrepararDescarga'];
const APIS = ['arlCredencialesEstado', 'arlCredencialesGuardar', 'arlCredencialesBorrar',
  'arlConectar', 'arlAbrirPortal', 'arlPrepararDescarga', 'arlEstado', 'arlCerrar'];

(async function main() {
  // ── 1 · LAS CREDENCIALES ─────────────────────────────────────────────────
  const cred = correrCredenciales(safeStorageFalso);
  const guardo = cred.saveCredentials(cfgPath, { usuario: 'usuario-de-prueba', clave: claveDePrueba });
  const leido = cred.loadCredentials(cfgPath);
  const enDisco = leer(path.join(tmpDir, 'arl-credentials.enc'));

  chk('A1 las credenciales se guardan (safeStorage disponible)', guardo === true);
  chk('A2 se leen de vuelta tal cual',
    !!leido && leido.usuario === 'usuario-de-prueba' && leido.clave === claveDePrueba);
  chk('A3 el archivo NO tiene la clave en texto plano',
    enDisco.length > 0 && enDisco.indexOf(claveDePrueba) === -1, 'bytes=' + enDisco.length);
  chk('A4 el archivo NO tiene el usuario en texto plano',
    enDisco.indexOf('usuario-de-prueba') === -1);
  chk('A5 el archivo se llama arl-credentials.enc',
    cred.ENC_FILENAME === 'arl-credentials.enc' && fs.existsSync(path.join(tmpDir, 'arl-credentials.enc')));
  chk('A6 hasCredentials ve el archivo', cred.hasCredentials(cfgPath) === true);
  chk('A7 clearCredentials borra el archivo',
    cred.clearCredentials(cfgPath) === true && cred.hasCredentials(cfgPath) === false);

  const credSin = correrCredenciales(null);
  const cfgSin = path.join(tmpDir, 'config-sin.json');
  chk('A8 sin safeStorage NO se guardan las credenciales',
    credSin.saveCredentials(cfgSin, { usuario: 'u', clave: 'c' }) === false &&
    credSin.hasCredentials(cfgSin) === false);
  const credNoCifra = correrCredenciales({ isEncryptionAvailable: function () { return false; } });
  chk('A9 safeStorage no disponible (o sin cifrado) NO se guarda',
    credNoCifra.saveCredentials(cfgSin, { usuario: 'u', clave: 'c' }) === false);

  chk('A10 el módulo de credenciales NO escribe en la base de datos',
    !/\.prepare\(|INSERT\s+INTO|CREATE TABLE/i.test(srcCred));
  chk('A11 el módulo de credenciales NO imprime la clave',
    !/console\.(log|info|warn|error)\([^)]*clave/i.test(srcCred));

  // ── 2 · EL BRIDGE ────────────────────────────────────────────────────────
  const puente = correrBridge();
  const CANALES = [
    'arl:credenciales-estado', 'arl:credenciales-guardar', 'arl:credenciales-borrar',
    'arl:conectar', 'arl:abrir-portal', 'arl:preparar-descarga', 'arl:estado', 'arl:cerrar'
  ];
  chk('B1 el bridge registra los 8 canales de la ARL',
    CANALES.every(function (c) { return typeof puente.handlers[c] === 'function'; }),
    CANALES.filter(function (c) { return !puente.handlers[c]; }).join(', '));

  const sinCred = await puente.handlers['arl:conectar'](null, { usuario: '', clave: '' });
  chk('B2 conectar SIN credenciales NO toca la red y avisa',
    !!sinCred && sinCred.success === false && !!sinCred.error && sinCred.error.code === 'FALTAN_CREDENCIALES');

  // La página ya NO es la de ingreso: la sesión de la ARL ya está viva.
  const puenteDentro = correrBridge({
    formularioEncontrado: true,
    datosFormulario: { listo: false, enB2c: false, url: 'https://portalcliente.colmenaseguros.com/portal' }
  });
  const resDentro = await puenteDentro.handlers['arl:conectar'](null, { usuario: 'u', clave: 'c' });
  chk('B3 si la sesión YA estaba abierta no espera un formulario que no aparece',
    !!resDentro && resDentro.success === true && !!resDentro.data && resDentro.data.estado === 'conectado',
    JSON.stringify(resDentro && resDentro.data));

  // La ARL rechaza las credenciales: avisa el motivo, sin colgarse.
  const puenteError = correrBridge({
    formularioEncontrado: true,
    datosFormulario: { listo: false, hayError: true, error: 'Usuario o clave incorrectos.', enB2c: true, url: 'x' }
  });
  const resError = await puenteError.handlers['arl:conectar'](null, { usuario: 'u', clave: 'c' });
  chk('B4 si la ARL rechaza las credenciales avisa el motivo (no se cuelga)',
    !!resError && resError.success === false && !!resError.error && resError.error.code === 'CREDENCIALES_RECHAZADAS',
    JSON.stringify(resError && resError.error));

  chk('B5 el puente tiene la rama manual (captcha o segundo factor: lo resuelve el owner)',
    /estado: 'manual'/.test(srcBridge) && /requiereVerificacion/.test(srcBridge));

  chk('B6 la sesión de la ARL es PERSISTENTE (sobrevive al cierre de la app)',
    puente.module.PARTICION === 'persist:arl-colmena', puente.module.PARTICION);
  chk('B7 el portal es el de clientes de Colmena',
    puente.module.PORTAL_URL === 'https://portalcliente.colmenaseguros.com/', puente.module.PORTAL_URL);

  chk('B8 el bridge captura la descarga del portal (will-download)',
    /will-download/.test(srcBridge) && /setSavePath/.test(srcBridge));
  chk('B9 el bridge registra las peticiones de la SPA (el explorador de la API)',
    /webRequest/.test(srcBridge) && /onBeforeRequest/.test(srcBridge));
  chk('B10 el bridge avisa que NO se salta ninguna verificación',
    /no se salta|NO se salta|no lo salta/i.test(srcBridge));
  chk('B11 el bridge NO imprime la clave',
    !/console\.(log|info|warn|error)\([^)]*clave/i.test(srcBridge));
  chk('B12 el bridge no escribe en la base de datos',
    !/\.prepare\(|INSERT\s+INTO/i.test(srcBridge));

  // ── 3 · LA UI ────────────────────────────────────────────────────────────
  chk('C1 el botón de conectar con la ARL está en el 3.2.3 (donde se lee el Excel)',
    /id="arlConnectBtn"/.test(html) && html321.indexOf('arlConnectBtn') === -1);
  chk('C2 el modal de la ARL existe',
    /id="arlModal"/.test(html) && /aria-labelledby="arlModalTitle"/.test(html));
  chk('C3 el modal pide usuario y clave',
    /id="arlUserInput"/.test(html) && /id="arlPassInput"/.test(html));
  var tagPass = (html.match(/<input[^>]*id="arlPassInput"[^>]*>/) || [])[0] || '';
  chk('C4 la clave se escribe en un campo de PASSWORD (no en uno de texto)',
    /type="password"/.test(tagPass) && !/type="text"/.test(tagPass), tagPass.slice(0, 90));
  chk('C5 el modal ofrece recordar (cifrado)',
    /id="arlRememberInput"/.test(html) && /Recordar en este equipo/i.test(html));
  chk('C6 el modal avisa que las credenciales NO van a la base',
    /cifradas en este equipo/i.test(html));
  chk('C7 la lógica del 3.2.1 conserva el estado y el 3.2.3 usa las APIs de la ARL',
    CASOS.every(function (c) { return logic.indexOf("'" + c + "'") >= 0; }) &&
    APIS_323.every(function (a) { return js.indexOf(a) >= 0; }),
    'falta: ' + CASOS.filter(function (c) { return logic.indexOf("'" + c + "'") < 0; })
      .concat(APIS_323.filter(function (a) { return js.indexOf(a) < 0; })).join(', '));
  chk('C8 el módulo tiene el setup del modal de la ARL',
    /function setupArlModal\(\)/.test(js) && /setupArlModal\(\);/.test(js));
  chk('C9 el módulo tiene las funciones de conectar y de estado',
    /function openArlModal\(/.test(js) && /function submitArl\(/.test(js) &&
    /function refrescarEstadoArl\(/.test(js));
  chk('C13 el 3.2.1 ya no tiene el botón ni el modal de la ARL (se mudaron)',
    html321.indexOf('id="arlModal"') === -1 && html321.indexOf('arlConnectBtn') === -1 &&
    js321.indexOf('function setupArlModal') === -1);
  chk('C14 (invertido en 📦1252) el 3.2.1 ya NO tiene la función que tomaba el Excel de la ARL: su puente es la consulta de accidentes sin radicar',
    /function tomarExcelDeLaARL\(\)/.test(js321) === false &&
    js321.indexOf("callParentAPI('furat-programacion-correr'") !== -1 &&
    logic.indexOf("case 'arl-accidentes-sin-legalizar':") !== -1 &&
    preload.indexOf('arlAccidentesSinLegalizar:') !== -1);
  chk('C10 el watcher del bridge está registrado en main.js',
    /registerArlHandlers/.test(mainJs) && /arl-colmena-bridge/.test(mainJs));
  chk('C11 el preload expone las 8 APIs de la ARL',
    APIS.every(function (a) { return preload.indexOf(a + ':') >= 0; }),
    APIS.filter(function (a) { return preload.indexOf(a + ':') < 0; }).join(', '));
  chk('C12 el preload expone el aviso de cambio de estado',
    /onArlEstadoCambio/.test(preload));

  // ── 4 · EL SELLO (los 4 sitios, el mismo token) ──────────────────────────
  // 📝 1230 — Los sellos del 3.2.1 viven en su HTML (html321), no en el del 3.2.3.
  const selloCss = (html321.match(/reportes-accidentes-view\.css\?v=([A-Za-z0-9-]+)/) || [])[1];
  const selloJs = (html321.match(/reportes-accidentes-viewer\.js\?v=([A-Za-z0-9-]+)/) || [])[1];
  const selloLogic = (leer(F_INDEX).match(/reportes-accidentes-logic\.js\?v=([A-Za-z0-9-]+)/) || [])[1];
  const selloIframe = (logic.match(/reportes-accidentes-view\.html\?[^\s]*?&v=([A-Za-z0-9-]+)/) || [])[1];
  chk('D1 los cuatro sellos son el mismo token',
    !!selloCss && selloCss === selloJs && selloCss === selloLogic && selloCss === selloIframe,
    'css=' + selloCss + ' js=' + selloJs + ' logic=' + selloLogic + ' iframe=' + selloIframe);

  // ── 5 · MORDIDAS (PROMPT §7.2): los checks tienen que morder ─────────────
  // M1: si el módulo no cifra, el check A3 tiene que fallar.
  const credPlano = correrCredenciales({
    isEncryptionAvailable: function () { return true; },
    encryptString: function (txt) { return Buffer.from(txt, 'utf8'); },
    decryptString: function (buf) { return Buffer.from(buf).toString('utf8'); }
  });
  const cfgPlano = path.join(tmpDir, 'config-plano.json');
  credPlano.saveCredentials(cfgPlano, { usuario: 'usuario-de-prueba', clave: claveDePrueba });
  const enDiscoPlano = leer(path.join(tmpDir, 'arl-credentials.enc'));
  chk('E1 la mordida: sin cifrar, el texto plano SÍ aparece (A3 muerde)',
    enDiscoPlano.indexOf(claveDePrueba) !== -1);

  // M2: si el bridge pierde la captura de la descarga, el check B6 tiene que fallar.
  const bridgeMutado = srcBridge.split('will-download').join('descarga-del-navegador');
  chk('E2 la mordida: sin will-download, el check B8 muerde',
    !(/will-download/.test(bridgeMutado) && /setSavePath/.test(bridgeMutado)));

  // M3: si la lógica pierde un caso, el check C7 tiene que fallar.
  // OJO: 'arlConectarX' SIGUE conteniendo 'arlConectar': la mutacion tiene que
  // cambiar el nombre de verdad.
  const jsMutado = js.split('arlConectar').join('arlConectado');
  chk('E3 la mordida: sin la API arlConectar, el check C7 muerde',
    !APIS_323.every(function (a) { return jsMutado.indexOf(a) >= 0; }));

  // M4: si la clave se escribiera en un input de texto, el check C4 tiene que fallar.
  var htmlMutado = html.replace(/<input[^>]*id="arlPassInput"[^>]*>/, function (m) {
    return m.split('type="password"').join('type="text"');
  });
  var tagMutado = (htmlMutado.match(/<input[^>]*id="arlPassInput"[^>]*>/) || [])[0] || '';
  chk('E4 la mordida: con type="text" en la clave, el check C4 muerde',
    !(/type="password"/.test(tagMutado) && !/type="text"/.test(tagMutado)));

  correr();
})();
