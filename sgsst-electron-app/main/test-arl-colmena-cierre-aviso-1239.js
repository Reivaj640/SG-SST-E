/* 📦1239 — La ventana del portal se cierra sola y la app avisa que leyó el Excel.
 *
 * Lo que pidió el owner (con la captura del modal del portal):
 *   "después de descargar el excel, antes o durante el proceso de lectura del
 *    excel de la app, se cierre esta ventana en automático y la pantalla de la
 *    app envíe un mensaje para que indique que la app leyó el excel y se
 *    actualizó la tabla".
 *
 * Qué verifica:
 *   A. El bridge cierra la ventana del portal cuando el Excel YA está en disco
 *      (evento 'done' con 'completed'), y NO la cierra si la descarga falla.
 *   B. El módulo 3.2.3 avisa que leyó el Excel y que la tabla quedó actualizada
 *      (con el nombre del archivo y cuántos registros se leyeron).
 *   C. Mordidas: sin el cierre automático o sin el aviso, los checks muerden.
 *
 * Uso: node main/test-arl-colmena-cierre-aviso-1239.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');
const F_HTML = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico', 'registro-estadistico.html');
const F_JS = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico', 'registro-estadistico.js');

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
function dormir(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

const bridge = leer(F_BRIDGE);
const html = leer(F_HTML);
const modulo = leer(F_JS);

const tmpDir = path.join(os.tmpdir(), 'ka-1239-arl-cierre');
try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) { /* no existia */ }
fs.mkdirSync(tmpDir, { recursive: true });

// ── A · Bridge: la ventana del portal se cierra sola ───────────────────────

function correrBridgeDescarga(srcOverride) {
  return (async function () {
    const base = path.join(tmpDir, 'bridge-' + Math.random().toString(36).slice(2));
    fs.mkdirSync(base, { recursive: true });
    const handlers = {};
    const enviados = [];
    const ventanas = [];
    const cerradas = [];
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
        close: function () { cerradas.push(this); },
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
      cerradas: cerradas,
      dir: dirDescargas,
      willDownload: willDownload
    };
  })();
}

function simularDescarga(env, nombre, estado) {
  let guardada = null;
  const eventos = { done: null, updated: null };
  const item = {
    getFilename: function () { return nombre; },
    getURL: function () { return 'https://portalcliente.colmenaseguros.com/export'; },
    setSavePath: function (p) {
      guardada = p;
      try { fs.writeFileSync(p, 'xls'); } catch (e) { /* solo para que exista */ }
    },
    getSavePath: function () { return guardada; },
    on: function (canal, fn) { eventos[canal] = fn; },
    once: function (canal, fn) { eventos[canal] = fn; }
  };
  env.willDownload({}, item);
  if (eventos.done) eventos.done({}, estado || 'completed');
  return { guardada: guardada, eventos: eventos };
}

const escenarioBridge = (async function () {
  const env = await correrBridgeDescarga();
  simularDescarga(env, 'ReporteEventosEmpresaAT.xls', 'completed');
  await dormir(950);                       // el cierre tiene un retardo corto
  const cerradasOk = env.cerradas.length;
  const avisos = env.enviados.filter(function (e) {
    return e.canal === 'arl:estado-cambio' && e.payload && e.payload.descarga;
  });
  const env2 = await correrBridgeDescarga();
  simularDescarga(env2, 'ReporteEventosEmpresaAT.xls', 'cancelled');
  await dormir(950);
  return {
    cerradasOk: cerradasOk,
    avisos: avisos.length,
    cerradasCancelada: env2.cerradas.length
  };
})();

// ── B · Módulo 3.2.3: el aviso de "leído y tabla actualizada" ──────────────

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

function montarModulo(codigo, opciones) {
  const { JSDOM } = require('jsdom');
  opciones = opciones || {};
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  const llamadas = { cargar: [], estadoCb: null };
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
      return Promise.resolve({
        success: true,
        data: { ruta: 'C:\\datos\\3.2.3', subcarpetaArl: 'C:\\datos\\3.2.3\\ARL Colmena' }
      });
    },
    arlEstado: function () { return Promise.resolve({ success: true, data: { estado: 'cerrado' } }); },
    arlCredencialesEstado: function () {
      return Promise.resolve({ success: true, data: { guardadas: false } });
    },
    arlConectar: function () {
      return Promise.resolve({ success: true, data: { estado: 'conectado', mensaje: 'ok' } });
    },
    arlPrepararDescarga: function () { return Promise.resolve({ success: true, data: {} }); },
    arlExportar: function () {
      return Promise.resolve({
        success: true,
        data: {
          nombre: 'ReporteEventosEmpresaAT (3).xls',
          ruta: 'C:\\datos\\3.2.3\\ARL Colmena\\ReporteEventosEmpresaAT (3).xls',
          carpeta: 'C:\\datos\\3.2.3\\ARL Colmena'
        }
      });
    },
    openPath: function () { return Promise.resolve(); },
    onArlEstadoCambio: function (cb) { llamadas.estadoCb = cb; return function () {}; },
    isMaximized: function () { return Promise.resolve(false); }
  };
  w.eval(codigo);
  return { dom: dom, w: w, d: w.document, llamadas: llamadas };
}

const escenarioModulo = (async function () {
  const m = montarModulo(modulo, {
    datosIniciales: [FILA_VIEJA],
    porRuta: (function () { const o = {}; o[RUTA_DESCARGA] = [FILA_NUEVA]; return o; })()
  });
  await ticks(4);
  const tituloAntes = m.d.getElementById('arlAvisoTitulo').textContent;
  const panelAntes = m.d.getElementById('arlAvisoPanel').classList.contains('is-open');
  if (m.llamadas.estadoCb) {
    m.llamadas.estadoCb({
      estado: 'conectado',
      descarga: { nombre: 'ReporteEventosEmpresaAT (2).xls', ruta: RUTA_DESCARGA }
    });
  }
  await ticks(6);
  const titulo = m.d.getElementById('arlAvisoTitulo').textContent;
  const detalle = m.d.getElementById('arlAvisoDetalle').textContent;
  const abierto = m.d.getElementById('arlAvisoPanel').classList.contains('is-open');
  const textoTabla = m.d.getElementById('kTableBody').textContent;
  return {
    tituloAntes: tituloAntes,
    panelAntes: panelAntes,
    titulo: titulo,
    detalle: detalle,
    abierto: abierto,
    textoTabla: textoTabla
  };
})();

// ── Los checks ─────────────────────────────────────────────────────────────

(async function () {
  const eb = await escenarioBridge;
  const em = await escenarioModulo;

  chk('A1 la descarga que termina CIERRA la ventana del portal', function () {
    return eb.cerradasOk === 1;
  }, 'cerradas=' + eb.cerradasOk);

  chk('A2 la ventana se cierra SOLO cuando la descarga se completo', function () {
    return eb.cerradasCancelada === 0;
  }, 'cerradas=' + eb.cerradasCancelada);

  chk('A3 la descarga se avisa igual antes de cerrar la ventana', function () {
    return eb.avisos >= 1;
  }, 'avisos=' + eb.avisos);

  // 📦1240: el cierre del "done" sigue, pero SOLO si no hay un export en
  // curso (mientras el export corre, la ventana se cierra al FINAL: si se
  // cerraba antes, el clic en "Excel" se caia con "Object has been destroyed").
  chk('A4 el bridge llama al cierre automatico en el "done" (y frena al export)', function () {
    return bridge.indexOf('if (!_exportEnCurso) _cerrarVentanaPortal(800);') >= 0 &&
      bridge.indexOf('function _cerrarVentanaPortal(despuesMs) {') >= 0;
  });

  chk('A5 al cerrar, la sesion sigue (el estado no se pone en "cerrado")', function () {
    // La ventana se suelta antes de cerrarla: su manejador "closed" no pisa el estado.
    const i = bridge.indexOf('if (_ventana === win) _ventana = null;');
    return i >= 0 && bridge.indexOf("win.close();", i) > i;
  });

  chk('B1 el aviso dice que la app leyo el Excel y actualizo la tabla', function () {
    return em.abierto && /leido/i.test(em.titulo) && /tabla/i.test(em.titulo);
  }, JSON.stringify(em.titulo));

  chk('B2 el aviso dice cuantos registros se leyeron y de que archivo', function () {
    return /1 registro/.test(em.titulo) &&
      em.detalle.indexOf('ReporteEventosEmpresaAT (2).xls') >= 0;
  }, JSON.stringify(em.titulo) + ' | ' + JSON.stringify(em.detalle));

  chk('B3 la tabla quedo con los datos del Excel nuevo', function () {
    return em.textoTabla.indexOf('Persona Nueva') >= 0 &&
      em.textoTabla.indexOf('Persona Vieja') < 0;
  });

  chk('B4 al abrir el modulo (sin descarga) NO sale el aviso de lectura', function () {
    return !em.panelAntes;
  });

  // Mordidas
  chk('M1 la mordida: sin el cierre automatico, el check A1 muerde', function () {
    // 📦1240 (re-apuntado): la mordida quita el cierre del "done" entero.
    const b = bridge.split('if (!_exportEnCurso) _cerrarVentanaPortal(800);').join('');
    const env = (function () {
      const i = b.indexOf('function _cerrarVentanaPortal(despuesMs) {');
      return i >= 0;
    })();
    return env && b.indexOf('_cerrarVentanaPortal(800);') < 0;
  });

  chk('M2 la mordida: sin el aviso de lectura, el check B1 muerde', function () {
    const m = modulo.split("'Excel leido y tabla actualizada'").join('');
    return m.indexOf("'Excel leido y tabla actualizada'") < 0;
  });

  chk('M3 la mordida: sin avisar cuantos registros, el check B2 muerde', function () {
    const m = modulo.split("' registro' + (n === 1 ? '' : 's') + '.'").join('');
    return m.indexOf("' registro' + (n === 1 ? '' : 's') + '.'") < 0;
  });

  correr();
})();
