/* 📦1248 — El botón "Automática" del 3.2.3 muestra el progreso REAL de la
 * descarga de la ARL (4 fases: Sesión, Consulta, Descarga y Validación).
 *
 * Qué verifica:
 *   A. Bridge: el canal `arl:progreso` avisa inicio, fase y fin con la
 *      empresa dueña y el origen (manual / automático). El flujo real emite
 *      fases 1-4, la descarga capturada y el fin (bien o mal).
 *   B. Cableado: preload expone `onArlProgreso`, el módulo declara el canal y
 *      el programador devuelve la próxima corrida (`proxima`).
 *   C. Módulo 3.2.3: el botón en reposo muestra la próxima corrida al pasar
 *      el mouse; mientras corre la empresa propia cambia a la barra de 4
 *      fases con % y tiempo; el detalle flotante y el panel de configuración
 *      no se abren juntos; la empresa ajena muestra el resumen corto sin
 *      tocar la tabla; el error pinta el motivo real; la fase 4 la cierra la
 *      lectura real del Excel (manual y automática); los ids de siempre se
 *      conservan; estilos claro/oscuro y cache-bust.
 *   D. MORDIDAS: mutar el código real tiene que romper los checks.
 *
 * Uso: node main/test-arl-progreso-boton-1248.js
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');
const F_PROG = path.join(ROOT, 'main', 'arl-programador.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');
const F_RENDERER = path.join(ROOT, 'renderer.js');
const DIR_MOD = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico');
const F_MODULO = path.join(DIR_MOD, 'registro-estadistico.js');
const F_HTML = path.join(DIR_MOD, 'registro-estadistico.html');
const F_CSS = path.join(DIR_MOD, 'registro-estadistico.css');
const F_INDEX = path.join(DIR_MOD, 'index.js');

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
const preload = leer(F_PRELOAD);
const renderer = leer(F_RENDERER);
const modulo = leer(F_MODULO);
const html = leer(F_HTML);
const css = leer(F_CSS);
const indexMod = leer(F_INDEX);

const tmpDir = path.join(os.tmpdir(), 'ka-1248-progreso-boton');
try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) { /* no existia */ }
fs.mkdirSync(tmpDir, { recursive: true });

// ── A · Bridge: avance REAL por `arl:progreso` ─────────────────────────────

function correrBridgeDescarga(srcOverride) {
  return (async function () {
    const base = path.join(tmpDir, 'bridge-' + Math.random().toString(36).slice(2));
    fs.mkdirSync(base, { recursive: true });
    const handlers = {};
    const enviados = [];
    const ventanas = [];
    const creadas = [];
    const visibilidad = [];
    let willDownload = null;

    function FakeBrowserWindow(opts) {
      opts = opts || {};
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
        show: function () { visibilidad.push('show'); },
        hide: function () { visibilidad.push('hide'); }
      };
      creadas.push({ show: opts.show, ventana: win });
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
    await handlers['arl:abrir-portal'](null, {});
    return {
      handlers: handlers, enviados: enviados, dir: path.join(base, 'ARL Colmena'),
      willDownload: willDownload, creadas: creadas, visibilidad: visibilidad, caja: caja
    };
  })();
}

function eventosProgreso(env) {
  return env.enviados.filter(function (e) {
    return e.canal === 'arl:progreso' && e.payload;
  }).map(function (e) { return e.payload; });
}

async function escenarioBridgeProgreso(params, srcOverride) {
  const env = await correrBridgeDescarga(srcOverride);
  const respuesta = await env.handlers['arl:exportar'](null, params || { empresa: 'Tempoactiva' });
  return { respuesta: respuesta, eventos: eventosProgreso(env), env: env };
}

// La ventana del portal se muestra si el owner prendió la opción, aunque la
// corrida siga siendo automática (silenciosa en todo lo demás).
async function escenarioBridgeVisibilidad(srcOverride) {
  // 1) Oculta: la ventana ya creada se esconde y no se muestra.
  const oculta = await correrBridgeDescarga(srcOverride);
  oculta.visibilidad.length = 0;
  oculta.caja._obtenerVentana(true, false);
  const trasOculta = oculta.visibilidad.slice();
  // 2) Visible: con mostrarVentana encendida la misma ventana se muestra.
  oculta.caja._obtenerVentana(true, true);
  const trasVisible = oculta.visibilidad.slice();
  // 3) Ventana nueva en oculto: nace con show=false.
  oculta.caja._cerrarVentanaPortal(0);
  oculta.caja._obtenerVentana(true, false);
  const creadaOculta = oculta.creadas[oculta.creadas.length - 1].show;
  // 4) La visible en automático también nace a la vista (show=true).
  oculta.caja._cerrarVentanaPortal(0);
  oculta.caja._obtenerVentana(true, true);
  const creadaVisible = oculta.creadas[oculta.creadas.length - 1].show;
  // 5) Manual (no silencioso) siempre visible.
  oculta.visibilidad.length = 0;
  oculta.caja._obtenerVentana(false, false);
  const trasManual = oculta.visibilidad.slice();
  return {
    trasOculta: trasOculta, trasVisible: trasVisible,
    creadaOculta: creadaOculta, creadaVisible: creadaVisible, trasManual: trasManual
  };
}

const rePreload = /onArlProgreso:\s*\(callback\)\s*=>\s*\{[\s\S]{0,220}ipcRenderer\.on\('arl:progreso', listener\);[\s\S]{0,80}ipcRenderer\.off\('arl:progreso', listener\)/;

// ── B · Programador: `estado()` y `guardarDesde()` devuelven `proxima` ────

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

async function escenarioProgramador(srcOverride) {
  const PROG = cargarProgramador(srcOverride);
  const fijo = new Date(2026, 11, 21, 10, 0, 0); // lunes 21-dic-2026 10:00 (ya pasó las 9)
  const exportadas = [];
  const prog = PROG.crearProgramador({
    archivo: path.join(tmpDir, 'programacion-' + Math.random().toString(36).slice(2) + '.json'),
    leerEmpresas: async function () { return ['Tempoactiva']; },
    resolverCarpetaArl: async function () { return 'C:\\prueba\\Tempoactiva\\3.2.3\\ARL Colmena'; },
    preparar: function () {},
    exportar: async function (params) {
      exportadas.push(params);
      return { success: true, data: {} };
    },
    notificar: function () {},
    cerrarPortal: function () {},
    ahora: function () { return fijo; },
    log: function () {}
  });
  const estado = await prog.estado();
  const guardadoApagado = await prog.guardarDesde({ activa: false, dias: [1, 5], hora: '09:00' });
  const guardadoPrendido = await prog.guardarDesde({ activa: true, dias: [1, 5], hora: '09:00' });
  // La opción de mostrar las ventanas se guarda y se respeta en la corrida.
  const guardadoVentana = await prog.guardarDesde({
    activa: true, dias: [1, 5], hora: '09:00', mostrarVentana: true
  });
  const estadoVentana = await prog.estado();
  const corridaVentana = await prog.correr('manual');
  return {
    estado: estado, guardadoApagado: guardadoApagado, guardadoPrendido: guardadoPrendido,
    guardadoVentana: guardadoVentana, estadoVentana: estadoVentana,
    corridaVentana: corridaVentana, exportadas: exportadas
  };
}

// ── C · Módulo 3.2.3 montado en jsdom ──────────────────────────────────────

const FILA_ACTUAL = [
  2020, '2020-01-10', 'enero', 'Bogota', 'At', 'Persona Actual', 'CC 1', 'Cargo',
  'Propios del trabajo', 'Muy leve', 'Cerrado', 'NO', 'Cabeza', 'Mecanismo',
  'Lugar', 'Agente', 'Tipo Lesion', 'Descripcion actual', '0'
];
const FILA_DOWNLOAD = [
  2022, '2022-05-12', 'mayo', 'Cartagena', 'At', 'Persona Descargada', 'CC 5', 'Cargo',
  'Propios del trabajo', 'Muy leve', 'Cerrado', 'NO', 'Brazos', 'Golpe',
  'Bodega', 'Caja', 'Contusion', 'Descripcion descargada', '1'
];
const FILA_EXPORT = [
  2025, '2025-03-09', 'marzo', 'Cali', 'At', 'Persona Export', 'CC 4', 'Cargo',
  'Propios del trabajo', 'Muy leve', 'Cerrado', 'NO', 'Brazos', 'Golpe',
  'Bodega', 'Caja', 'Contusion', 'Descripcion export', '2'
];
const FILA_AJENA = [
  2021, '2021-02-11', 'febrero', 'Medellin', 'At', 'Persona Ajena', 'CC 2', 'Cargo',
  'Propios del trabajo', 'Muy leve', 'Cerrado', 'NO', 'Pies', 'Mecanismo',
  'Lugar', 'Agente', 'Tipo Lesion', 'Descripcion ajena', '1'
];

const RUTA_ACTUAL = 'C:\\datos\\Tempoactiva\\3.2.3\\ARL Colmena\\Actual.xls';
const RUTA_DOWNLOAD = 'C:\\datos\\Tempoactiva\\3.2.3\\ARL Colmena\\Descargado.xls';
const RUTA_EXPORT = 'C:\\datos\\Tempoactiva\\3.2.3\\ARL Colmena\\Export.xls';
const RUTA_AJENA = 'C:\\datos\\Temposum\\3.2.3\\ARL Colmena\\EventosTemposum.xls';

// Viernes 25-dic-2026 09:00 hora local (la próxima corrida de lun/vie 09:00).
const PROXIMA_ISO = new Date(2026, 11, 25, 9, 0, 0).toISOString();
const PROXIMA_TEXTO = 'Próxima: vie 09:00';

function abrilRuta() { return RUTA_ACTUAL; }

function montarModulo(codigo, opciones) {
  const { JSDOM } = require('jsdom');
  opciones = opciones || {};
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  const llamadas = {
    cargar: [], exportar: 0, carpeta: 0, preparadas: [],
    guardadas: [], corridas: 0,
    estadoCb: null, progresoCb: null, programacionCb: null
  };
  w.currentCompany = 'Tempoactiva';
  const datosIniciales = opciones.datosIniciales || [FILA_ACTUAL];
  const porRuta = opciones.porRuta || {};
  const programacion = opciones.programacion || {
    activa: true,
    dias: [1, 5],
    hora: '09:00',
    mostrarVentana: false,
    empresas: ['Tempoactiva'],
    ultimaCorrida: null,
    proxima: PROXIMA_ISO
  };
  w.electronAPI = {
    registroEstadisticoCargarDatos: function (companyName, ruta) {
      llamadas.cargar.push([companyName, ruta]);
      const datos = (ruta && porRuta[ruta]) ? porRuta[ruta] : datosIniciales;
      return Promise.resolve({
        success: true,
        data: datos,
        isEmpty: datos.length === 0,
        file: ruta ? String(ruta).split(/[\\/]/).pop() : 'inicial.xls',
        ruta: ruta || RUTA_ACTUAL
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
    arlExportar: function (payload) {
      llamadas.exportar++;
      if (typeof opciones.alExportar === 'function') {
        return opciones.alExportar(payload, llamadas);
      }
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
    arlProgramacionEstado: function () {
      return Promise.resolve({ success: true, data: programacion });
    },
    arlProgramacionGuardar: function (cfg) {
      llamadas.guardadas.push(cfg);
      const base = Object.assign({}, programacion, cfg);
      base.proxima = base.activa ? PROXIMA_ISO : null;
      return Promise.resolve({ success: true, data: base });
    },
    arlProgramacionCorrer: function () {
      llamadas.corridas++;
      return Promise.resolve({ success: true, data: { ok: 1, empresas: 1 } });
    },
    onArlEstadoCambio: function (cb) {
      llamadas.estadoCb = cb;
      return function () {};
    },
    onArlProgreso: function (cb) {
      llamadas.progresoCb = cb;
      return function () {};
    },
    onArlProgramacion: function (cb) {
      llamadas.programacionCb = cb;
      return function () {};
    },
    openPath: function () { return Promise.resolve(); },
    isMaximized: function () { return Promise.resolve(false); }
  };
  w.eval(codigo);
  return { dom: dom, w: w, d: w.document, llamadas: llamadas };
}

function textoEl(d, id) {
  const el = d.getElementById(id);
  return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : '';
}

function snapshotUI(m) {
  const d = m.d;
  const wrap = d.getElementById('kAutoWrap');
  const panel = d.getElementById('kAutoPanel');
  const detalle = d.getElementById('kAutoDetalle');
  return {
    esProgreso: !!(wrap && wrap.classList.contains('is-progreso')),
    esAjena: !!(wrap && wrap.classList.contains('is-ajena')),
    esTerminado: !!(wrap && wrap.classList.contains('is-terminado')),
    esError: !!(wrap && wrap.classList.contains('is-error')),
    isOpen: !!(wrap && wrap.classList.contains('is-open')),
    fase: textoEl(d, 'kAutoProgFase'),
    pct: textoEl(d, 'kAutoProgPct'),
    tiempo: textoEl(d, 'kAutoProgTiempo'),
    msg: textoEl(d, 'kAutoProgMsg'),
    proxima: textoEl(d, 'kAutoProxima'),
    ajena: textoEl(d, 'kAutoAjena'),
    panelAbierto: !!(panel && panel.classList.contains('is-open')),
    panelAria: panel ? panel.getAttribute('aria-hidden') : null,
    detalleAbierto: !!(detalle && detalle.classList.contains('is-open')),
    detalleAria: detalle ? detalle.getAttribute('aria-hidden') : null,
    detalleTitulo: textoEl(d, 'kAutoDetalleTitulo'),
    detalleEmpresa: textoEl(d, 'kAutoDetalleEmpresa'),
    detalleFases: Array.prototype.slice.call(d.querySelectorAll('#kAutoDetalleFases > li')).map(function (li) {
      return {
        clase: li.className,
        estado: (li.querySelector('.kair-s323-auto-detalle-estado') || {}).textContent || '',
        logs: Array.prototype.slice.call(li.querySelectorAll('.kair-s323-auto-detalle-logs li')).map(function (x) {
          return x.textContent || '';
        })
      };
    }),
    nodos: Array.prototype.slice.call(d.querySelectorAll('.kair-s323-auto-prog-nodo')).map(function (n) {
      return n.className;
    }),
    tabla: textoEl(d, 'kTableBody'),
    avisoAbierto: !!(d.getElementById('arlAvisoPanel') && d.getElementById('arlAvisoPanel').classList.contains('is-open')),
    avisoDetalle: textoEl(d, 'arlAvisoDetalle'),
    gear: !!d.getElementById('kAutoGear'),
    gearDentroBoton: !!(d.getElementById('kAutoBtn') && d.getElementById('kAutoGear') &&
      d.getElementById('kAutoBtn').contains(d.getElementById('kAutoGear'))),
    panelDentroWrap: !!(wrap && panel && wrap.contains(panel)),
    filaActiva: !!(d.getElementById('kAutoFilaActiva') &&
      d.getElementById('kAutoFilaActiva').classList.contains('is-on')),
    ventanaExiste: !!d.getElementById('kAutoVentana'),
    ventanaChecked: !!(d.getElementById('kAutoVentana') && d.getElementById('kAutoVentana').checked),
    filaVentana: !!(d.getElementById('kAutoFilaVentana') &&
      d.getElementById('kAutoFilaVentana').classList.contains('is-on')),
    ventanaResumen: textoEl(d, 'kAutoVentanaResumen'),
    botonExterno: !!d.getElementById('arlExportBtn'),
    ahoraExiste: !!d.getElementById('kAutoAhora')
  };
}

function estructuraPopover(htmlSrc) {
  const { JSDOM } = require('jsdom');
  const doc = new JSDOM(htmlSrc).window.document;
  const btn = doc.getElementById('kAutoBtn');
  const gear = doc.getElementById('kAutoGear');
  const wrap = doc.getElementById('kAutoWrap');
  const panel = doc.getElementById('kAutoPanel');
  return {
    gearDentroBoton: !!(btn && gear && btn.contains(gear)),
    panelDentroWrap: !!(wrap && panel && wrap.contains(panel))
  };
}

function esPopoverCss(cssSrc) {
  const panel = /\.kair-s323-auto \{([\s\S]*?)\}/.exec(cssSrc);
  const cuerpo = /\.kair-s323-auto-cuerpo \{([\s\S]*?)\}/.exec(cssSrc);
  const opcion = /\.kair-s323-auto-fila\.is-on \{([\s\S]*?)\}/.exec(cssSrc);
  return !!(panel && /position:\s*absolute/.test(panel[1]) &&
    /top:\s*calc\(100% \+ 8px\)/.test(panel[1]) &&
    cuerpo && /border-radius:\s*14px/.test(cuerpo[1]) && /box-shadow:/.test(cuerpo[1]) &&
    opcion && /background:\s*var\(--k-primary-light\)/.test(opcion[1]));
}

function emitirProgreso(m, payload) {
  if (m.llamadas.progresoCb) m.llamadas.progresoCb(payload);
}

async function escenarioReposo(srcOverride) {
  const m = montarModulo(srcOverride || modulo, {
    programacion: {
      activa: true, dias: [1, 5], hora: '09:00', empresas: ['Tempoactiva'],
      ultimaCorrida: null, proxima: PROXIMA_ISO
    }
  });
  await ticks(8);
  const inicial = snapshotUI(m);
  m.d.getElementById('kAutoGear').click();
  const trasGear = snapshotUI(m);
  m.d.getElementById('kAutoGear').click();
  const trasGearCerrar = snapshotUI(m);
  m.d.getElementById('kAutoBtn').click();
  const trasBody = snapshotUI(m);
  m.d.getElementById('kAutoBtn').click();
  const trasBodyCerrar = snapshotUI(m);
  return {
    inicial: inicial, trasGear: trasGear, trasGearCerrar: trasGearCerrar,
    trasBody: trasBody, trasBodyCerrar: trasBodyCerrar
  };
}

async function escenarioProgresoPropio(srcOverride) {
  const m = montarModulo(srcOverride || modulo, {
    porRuta: (function () {
      const o = {};
      o[RUTA_DOWNLOAD] = [FILA_DOWNLOAD];
      return o;
    })()
  });
  await ticks(8);
  // Abre la configuración antes: al arrancar el progreso propio se cierra.
  m.d.getElementById('kAutoGear').click();
  const panelAntes = snapshotUI(m);

  emitirProgreso(m, { tipo: 'inicio', empresa: 'Tempoactiva', origen: 'manual', corrida: 1 });
  const trasInicio = snapshotUI(m);

  emitirProgreso(m, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 1, fase: 1, estado: 'running', pct: 4, mensaje: 'Abriendo el portal de la ARL Colmena…', nivel: 'info' });
  const trasFase1 = snapshotUI(m);

  emitirProgreso(m, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 1, fase: 1, estado: 'done', pct: 25, mensaje: 'Sesión de la ARL lista', nivel: 'ok' });
  emitirProgreso(m, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 1, fase: 2, estado: 'running', pct: 46, mensaje: 'Contrato de Tempoactiva elegido (Nit 900123)', nivel: 'ok' });
  const trasFase2 = snapshotUI(m);

  emitirProgreso(m, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 1, fase: 3, estado: 'running', pct: 82, mensaje: 'Generando el Excel del reporte…', nivel: 'info' });
  emitirProgreso(m, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 1, fase: 3, estado: 'done', pct: 96, mensaje: 'Excel descargado: Descargado.xls', nivel: 'ok' });
  const trasFase3 = snapshotUI(m);

  emitirProgreso(m, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 1, fase: 4, estado: 'running', pct: 98, mensaje: 'Revisando el archivo y actualizando la tabla…', nivel: 'info' });
  const trasFase4 = snapshotUI(m);

  m.d.getElementById('kAutoBtn').click();
  const detalleAbierto = snapshotUI(m);

  m.d.getElementById('kAutoGear').click();
  const trasGear = snapshotUI(m);
  m.d.getElementById('kAutoGear').click();
  const trasGearCerrar = snapshotUI(m);

  emitirProgreso(m, { tipo: 'fin', empresa: 'Tempoactiva', corrida: 1, ok: true, error: '' });
  const trasFinOk = snapshotUI(m);

  const ev = m.llamadas.estadoCb;
  if (ev) {
    ev({
      estado: 'conectado',
      descarga: { nombre: 'Descargado.xls', ruta: RUTA_DOWNLOAD, empresa: 'Tempoactiva' }
    });
  }
  await ticks(12);
  const trasValidacion = snapshotUI(m);

  return {
    panelAntes: panelAntes, trasInicio: trasInicio, trasFase1: trasFase1,
    trasFase2: trasFase2, trasFase3: trasFase3, trasFase4: trasFase4,
    detalleAbierto: detalleAbierto, trasGear: trasGear,
    trasGearCerrar: trasGearCerrar, trasFinOk: trasFinOk, trasValidacion: trasValidacion
  };
}

async function escenarioAjeno(srcOverride) {
  const m = montarModulo(srcOverride || modulo);
  await ticks(8);
  const inicial = snapshotUI(m);

  emitirProgreso(m, { tipo: 'inicio', empresa: 'Temposum', origen: 'automatico', corrida: 3 });
  const trasInicio = snapshotUI(m);
  emitirProgreso(m, { tipo: 'fase', empresa: 'Temposum', corrida: 3, fase: 2, estado: 'running', pct: 50, mensaje: 'Contrato de Temposum elegido', nivel: 'ok' });
  const trasFase = snapshotUI(m);
  emitirProgreso(m, { tipo: 'fin', empresa: 'Temposum', corrida: 3, ok: true, error: '' });
  const trasFin = snapshotUI(m);

  // La vista se abre con otra empresa ya en curso: un aviso de fase alcanza.
  const m2 = montarModulo(srcOverride || modulo);
  await ticks(8);
  emitirProgreso(m2, { tipo: 'fase', empresa: 'Temposum', corrida: 4, fase: 1, estado: 'running', pct: 10, mensaje: 'Abriendo el portal', nivel: 'info' });
  const abiertaEnCurso = snapshotUI(m2);

  return {
    inicial: inicial, trasInicio: trasInicio, trasFase: trasFase,
    trasFin: trasFin, abiertaEnCurso: abiertaEnCurso
  };
}

async function escenarioError(srcOverride) {
  const m = montarModulo(srcOverride || modulo);
  await ticks(8);

  emitirProgreso(m, { tipo: 'inicio', empresa: 'Tempoactiva', origen: 'manual', corrida: 10 });
  emitirProgreso(m, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 10, fase: 2, estado: 'running', pct: 32, mensaje: 'Buscando la pantalla de contratos…', nivel: 'warn' });
  emitirProgreso(m, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 10, fase: 2, estado: 'error', pct: null, mensaje: 'No se pudo elegir el contrato de Tempoactiva en el portal.', nivel: 'err' });
  const porFase = snapshotUI(m);
  emitirProgreso(m, { tipo: 'fin', empresa: 'Tempoactiva', corrida: 10, ok: false, error: 'No se pudo elegir el contrato de Tempoactiva en el portal.' });
  const trasFinError = snapshotUI(m);

  // Error que solo llega en el fin (el reloj cortó el export).
  emitirProgreso(m, { tipo: 'inicio', empresa: 'Tempoactiva', origen: 'manual', corrida: 11 });
  emitirProgreso(m, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 11, fase: 1, estado: 'running', pct: 4, mensaje: 'Abriendo el portal de la ARL Colmena…', nivel: 'info' });
  emitirProgreso(m, { tipo: 'fin', empresa: 'Tempoactiva', corrida: 11, ok: false, error: 'El portal de la ARL no respondio a tiempo.' });
  const porFin = snapshotUI(m);

  // La empresa ajena no toca un error propio.
  emitirProgreso(m, { tipo: 'inicio', empresa: 'Temposum', origen: 'automatico', corrida: 12 });
  const ajenoTrasError = snapshotUI(m);

  return { porFase: porFase, trasFinError: trasFinError, porFin: porFin, ajenoTrasError: ajenoTrasError };
}

async function escenarioManual(srcOverride) {
  const eventos = [
    { tipo: 'inicio', empresa: 'Tempoactiva', origen: 'manual', corrida: 20 },
    { tipo: 'fase', empresa: 'Tempoactiva', corrida: 20, fase: 1, estado: 'running', pct: 4, mensaje: 'Abriendo el portal de la ARL Colmena…', nivel: 'info' },
    { tipo: 'fase', empresa: 'Tempoactiva', corrida: 20, fase: 2, estado: 'running', pct: 46, mensaje: 'Contrato de Tempoactiva elegido', nivel: 'ok' },
    { tipo: 'fase', empresa: 'Tempoactiva', corrida: 20, fase: 3, estado: 'running', pct: 82, mensaje: 'Generando el Excel del reporte…', nivel: 'info' },
    { tipo: 'fase', empresa: 'Tempoactiva', corrida: 20, fase: 3, estado: 'done', pct: 96, mensaje: 'Excel descargado: Export.xls', nivel: 'ok' },
    { tipo: 'fase', empresa: 'Tempoactiva', corrida: 20, fase: 4, estado: 'running', pct: 98, mensaje: 'Revisando el archivo y actualizando la tabla…', nivel: 'info' },
    { tipo: 'fin', empresa: 'Tempoactiva', corrida: 20, ok: true, error: '' }
  ];
  const m = montarModulo(srcOverride || modulo, {
    porRuta: (function () {
      const o = {};
      o[RUTA_EXPORT] = [FILA_EXPORT];
      return o;
    })(),
    alExportar: function (payload, llamadas) {
      eventos.forEach(function (ev) { if (llamadas.progresoCb) llamadas.progresoCb(ev); });
      return Promise.resolve({
        success: true,
        data: {
          nombre: 'Export.xls',
          ruta: RUTA_EXPORT,
          carpeta: 'C:\\datos\\Tempoactiva\\3.2.3\\ARL Colmena'
        }
      });
    }
  });
  await ticks(8);
  const antes = snapshotUI(m);
  // No hay botón suelto en el header: la descarga manual sigue sola tras
  // iniciar sesión con la ARL (submitArl -> exportarArl).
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
  await ticks(16);
  const despues = snapshotUI(m);
  return { antes: antes, despues: despues, preparadas: m.llamadas.preparadas.slice() };
}

async function escenarioVentana(srcOverride) {
  const m = montarModulo(srcOverride || modulo, {
    programacion: {
      activa: true, dias: [1, 5], hora: '09:00', mostrarVentana: false,
      empresas: ['Tempoactiva'], ultimaCorrida: null, proxima: PROXIMA_ISO
    }
  });
  await ticks(8);
  const antes = snapshotUI(m);
  const chkVentana = m.d.getElementById('kAutoVentana');
  chkVentana.checked = true;
  chkVentana.dispatchEvent(new m.w.Event('change', { bubbles: true }));
  const trasPrender = snapshotUI(m);
  m.d.getElementById('kAutoGuardar').click();
  await ticks(6);
  const guardadas = m.llamadas.guardadas.slice();
  const trasGuardar = snapshotUI(m);
  // "Descargar ahora" también guarda lo que se ve en el panel antes de correr.
  chkVentana.checked = false;
  chkVentana.dispatchEvent(new m.w.Event('change', { bubbles: true }));
  m.d.getElementById('kAutoAhora').click();
  await ticks(8);
  return {
    antes: antes, trasPrender: trasPrender, trasGuardar: trasGuardar,
    guardadas: guardadas, corridas: m.llamadas.corridas,
    ultimaGuardada: m.llamadas.guardadas[m.llamadas.guardadas.length - 1],
    trasAhora: snapshotUI(m)
  };
}

async function escenarioApagada(srcOverride) {
  const m = montarModulo(srcOverride || modulo, {
    programacion: {
      activa: false, dias: [1, 5], hora: '09:00', empresas: ['Tempoactiva'],
      ultimaCorrida: null, proxima: null
    }
  });
  await ticks(8);
  return snapshotUI(m);
}

// ── Verificación ──────────────────────────────────────────────────────────

(async function main() {
  // A · Bridge
  const bridgeManual = await escenarioBridgeProgreso({ empresa: 'Tempoactiva' });
  const bridgeAuto = await escenarioBridgeProgreso({ empresa: 'Tempoactiva', silencioso: true });
  const vis = await escenarioBridgeVisibilidad();

  chk('A1 el bridge emite el inicio del progreso con la empresa dueña y el origen manual', function () {
    const ini = bridgeManual.eventos.filter(function (p) { return p.tipo === 'inicio'; });
    return ini.length === 1 && ini[0].empresa === 'Tempoactiva' && ini[0].origen === 'manual' &&
      typeof ini[0].corrida === 'number' && ini[0].corrida > 0;
  }, JSON.stringify(bridgeManual.eventos[0]));

  chk('A2 el bridge emite fases reales (Sesión en curso y luego error por falta de credenciales)', function () {
    const fases = bridgeManual.eventos.filter(function (p) { return p.tipo === 'fase'; });
    const arranque = fases.filter(function (f) { return f.fase === 1 && f.estado === 'running' && f.pct === 4; });
    const error = fases.filter(function (f) { return f.fase === 1 && f.estado === 'error'; });
    return fases.length >= 2 && arranque.length === 1 &&
      arranque[0].empresa === 'Tempoactiva' &&
      arranque[0].mensaje.indexOf('portal') >= 0 &&
      error.length === 1 && error[0].nivel === 'err' &&
      error[0].mensaje.indexOf('credenciales') >= 0;
  }, JSON.stringify(bridgeManual.eventos.filter(function (p) { return p.tipo === 'fase'; })));

  chk('A3 el bridge emite el fin con el error real y la empresa correcta', function () {
    const fin = bridgeManual.eventos.filter(function (p) { return p.tipo === 'fin'; });
    return fin.length === 1 && fin[0].ok === false && fin[0].empresa === 'Tempoactiva' &&
      fin[0].error.indexOf('conectate con la ARL') >= 0 &&
      bridgeManual.respuesta && bridgeManual.respuesta.success === false;
  }, JSON.stringify(bridgeManual.eventos.filter(function (p) { return p.tipo === 'fin'; })));

  chk('A4 en automático el origen del inicio es automatico y el aviso no se pierde', function () {
    const ini = bridgeAuto.eventos.filter(function (p) { return p.tipo === 'inicio'; });
    const fin = bridgeAuto.eventos.filter(function (p) { return p.tipo === 'fin'; });
    return ini.length === 1 && ini[0].origen === 'automatico' && ini[0].empresa === 'Tempoactiva' &&
      fin.length === 1 && fin[0].ok === false;
  }, JSON.stringify(bridgeAuto.eventos));

  chk('A5 el flujo real tiene hitos de las 4 fases y el fin se emite al cerrar exportarReporte', function () {
    return bridge.indexOf("win.webContents.send('arl:progreso', payload);") >= 0 &&
      bridge.indexOf('_progresoIniciar(params.empresa') >= 0 &&
      bridge.indexOf("_progreso(1, 'running', 4,") >= 0 &&
      bridge.indexOf("_progreso(2, 'running', 28,") >= 0 &&
      bridge.indexOf("_progreso(3, 'running', 82,") >= 0 &&
      bridge.indexOf("_progreso(4, 'running', 98,") >= 0 &&
      bridge.indexOf('_progresoFin(true, \'\')') >= 0 &&
      bridge.indexOf('_progresoFin(false, msg)') >= 0;
  });

  chk('A6 la descarga capturada y el Excel que ya bajó también avisan el avance', function () {
    return bridge.indexOf("if (_exportEnCurso) _progreso(3, 'running', 90, 'Descarga capturada: '") >= 0 &&
      bridge.indexOf("_progreso(3, 'done', 96, 'Excel descargado: ' + cap.nombre") >= 0 &&
      bridge.indexOf("_progreso(3, 'running', 86, 'Pidiendo el Excel por la API del portal…'") >= 0;
  });

  chk('A7 la ventana respeta la opción "mostrar ventana" aunque la corrida sea automática', function () {
    return vis.trasOculta.length === 1 && vis.trasOculta[0] === 'hide' &&
      vis.trasVisible.length === 2 && vis.trasVisible[1] === 'show' &&
      vis.creadaOculta === false && vis.creadaVisible === true &&
      vis.trasManual.indexOf('show') >= 0;
  }, JSON.stringify(vis));

  chk('A8 conectar() también recibe la visibilidad para no ocultar una corrida visible', function () {
    return bridge.indexOf('silencioso: !!params.silencioso,\n        mostrarVentana: !!params.mostrarVentana') >= 0 &&
      bridge.indexOf('if (!params.silencioso || params.mostrarVentana) {') >= 0;
  });

  // B · Cableado y programador
  const P = await escenarioProgramador();
  const esperada = new Date(2026, 11, 25, 9, 0, 0).toISOString();

  chk('B1 estado() del programador devuelve la próxima corrida (lunes 10:00 -> viernes 09:00)', function () {
    return P.estado && P.estado.success === true && P.estado.data &&
      P.estado.data.proxima === esperada;
  }, JSON.stringify(P.estado && P.estado.data));

  chk('B2 guardarDesde() devuelve la próxima corrida y null cuando queda apagada', function () {
    return P.guardadoApagado && P.guardadoApagado.success === true &&
      P.guardadoApagado.data.proxima === null &&
      P.guardadoPrendido && P.guardadoPrendido.success === true &&
      P.guardadoPrendido.data.proxima === esperada;
  }, JSON.stringify({ apagado: P.guardadoApagado && P.guardadoApagado.data, prendido: P.guardadoPrendido && P.guardadoPrendido.data }));

  chk('B3 el preload expone onArlProgreso (canal arl:progreso, con baja)', function () {
    return rePreload.test(preload);
  }, 'onArlProgreso=' + (preload.indexOf('onArlProgreso:') >= 0));

  chk('B4 el módulo declara el canal arl:progreso', function () {
    return indexMod.indexOf("'arl:progreso'") >= 0 &&
      indexMod.indexOf('Progreso real') >= 0;
  });

  chk('B5 la opción de mostrar ventanas se guarda, se devuelve y se respeta en la corrida', function () {
    const ult = P.exportadas[P.exportadas.length - 1] || {};
    return P.estado && P.estado.success === true && P.estado.data.mostrarVentana === false &&
      P.guardadoVentana && P.guardadoVentana.success === true &&
      P.guardadoVentana.data.mostrarVentana === true &&
      P.estadoVentana && P.estadoVentana.data.mostrarVentana === true &&
      P.corridaVentana && P.corridaVentana.success === true &&
      P.exportadas.length === 1 && ult.empresa === 'Tempoactiva' &&
      ult.silencioso === true && ult.mostrarVentana === true;
  }, JSON.stringify({ estado: P.estado && P.estado.data, exportada: P.exportadas[P.exportadas.length - 1] }));

  // C · Módulo 3.2.3
  const R = await escenarioReposo();

  chk('C1 en reposo muestra "Automática" y guarda los ids de siempre', function () {
    const ids = ['kAutoBtn', 'kAutoPanel', 'kAutoActiva', 'kAutoDias', 'kAutoHora', 'kAutoEstado', 'kAutoGuardar', 'kAutoAhora'];
    return R.inicial.gear === true && R.inicial.proxima === PROXIMA_TEXTO &&
      R.inicial.esProgreso === false && R.inicial.esAjena === false &&
      ids.every(function (id) { return html.indexOf('id="' + id + '"') >= 0; });
  }, JSON.stringify({ proxima: R.inicial.proxima, gear: R.inicial.gear }));

  chk('C1b el botón suelto del header ya no está; la opción de ventana vive en el panel', function () {
    return R.inicial.botonExterno === false && R.inicial.ahoraExiste === true &&
      R.inicial.ventanaExiste === true && R.inicial.ventanaChecked === false &&
      R.inicial.filaVentana === false &&
      R.inicial.ventanaResumen.indexOf('sin abrir ventanas') >= 0;
  }, JSON.stringify({ boton: R.inicial.botonExterno, ventana: R.inicial.ventanaExiste }));

  chk('C2 el engranaje abre y cierra el panel de configuración; el cuerpo también', function () {
    return R.trasGear.panelAbierto === true && R.trasGear.panelAria === 'false' &&
      R.trasGear.isOpen === true &&
      R.trasGearCerrar.panelAbierto === false &&
      R.trasBody.panelAbierto === true &&
      R.trasBodyCerrar.panelAbierto === false;
  }, JSON.stringify({ gear: R.trasGear.panelAbierto, gearCerrar: R.trasGearCerrar.panelAbierto, body: R.trasBody.panelAbierto }));

  chk('C3 el hover muestra la próxima corrida y el engranaje (reglas CSS)', function () {
    return css.indexOf('.kair-s323-auto-wrap:hover .kair-s323-auto-btn-idle') >= 0 &&
      css.indexOf('.kair-s323-auto-wrap:hover .kair-s323-auto-btn-hover') >= 0 &&
      css.indexOf('.kair-s323-auto-wrap:hover .kair-s323-auto-gear') >= 0 &&
      css.indexOf('.kair-s323-auto-wrap:focus-within .kair-s323-auto-gear') >= 0;
  });

  chk('C3b el engranaje está DENTRO del botón Automática y el panel es un desplegable del wrap', function () {
    return R.inicial.gear === true && R.inicial.gearDentroBoton === true &&
      R.inicial.panelDentroWrap === true &&
      R.inicial.filaActiva === true;
  }, JSON.stringify({ dentro: R.inicial.gearDentroBoton, panel: R.inicial.panelDentroWrap, filaActiva: R.inicial.filaActiva }));

  chk('C3c la configuración tiene la arquitectura visual de un filtro desplegable', function () {
    return esPopoverCss(css) &&
      css.indexOf('.kair-s323-auto-fila:hover') >= 0 &&
      css.indexOf('.kair-s323-auto-campo:hover') >= 0 &&
      css.indexOf('.kair-s323-auto-wrap.is-open .kair-s323-btn--auto') >= 0;
  });

  const propio = await escenarioProgresoPropio();

  chk('C4 al arrancar la descarga propia se cierra la configuración y aparece la barra de 4 fases', function () {
    return propio.panelAntes.panelAbierto === true &&
      propio.trasInicio.esProgreso === true && propio.trasInicio.esAjena === false &&
      propio.trasInicio.panelAbierto === false &&
      propio.trasInicio.nodos.length === 4 &&
      propio.trasInicio.fase === 'Sesión';
  }, JSON.stringify({ panelAntes: propio.panelAntes.panelAbierto, inicio: propio.trasInicio.esProgreso }));

  chk('C5 los avisos reales mueven fase, porcentaje, nodos y mensaje', function () {
    return propio.trasFase1.fase === 'Sesión' && propio.trasFase1.pct === '4%' &&
      /is-running/.test(propio.trasFase1.nodos[0]) &&
      propio.trasFase2.fase === 'Consulta' && propio.trasFase2.pct === '46%' &&
      propio.trasFase2.msg.indexOf('Contrato de Tempoactiva elegido') >= 0 &&
      /is-done/.test(propio.trasFase2.nodos[0]) && /is-running/.test(propio.trasFase2.nodos[1]) &&
      propio.trasFase3.pct === '96%' && /is-done/.test(propio.trasFase3.nodos[2]) &&
      propio.trasFase4.fase === 'Validación' && propio.trasFase4.pct === '98%' &&
      /is-running/.test(propio.trasFase4.nodos[3]) && propio.trasFase4.esTerminado === false;
  }, JSON.stringify({ f1: propio.trasFase1.nodos, f2: propio.trasFase2.nodos, f4: propio.trasFase4.fase }));

  chk('C6 el clic en el botón durante la descarga abre el detalle flotante con las fases y sus avisos', function () {
    const d = propio.detalleAbierto;
    return d.detalleAbierto === true && d.detalleAria === 'false' &&
      d.panelAbierto === false &&
      d.detalleTitulo === 'Validando el Excel…' &&
      d.detalleEmpresa === 'Tempoactiva' &&
      d.detalleFases.length === 4 &&
      /is-done/.test(d.detalleFases[0].clase) &&
      /is-done/.test(d.detalleFases[1].clase) &&
      /is-done/.test(d.detalleFases[2].clase) &&
      /is-running/.test(d.detalleFases[3].clase) &&
      d.detalleFases[1].logs.some(function (l) { return l.indexOf('Contrato de Tempoactiva elegido') >= 0; });
  }, JSON.stringify(propio.detalleAbierto.detalleFases.map(function (f) { return f.clase; })));

  chk('C7 el detalle y el panel de configuración no se abren al mismo tiempo', function () {
    return propio.detalleAbierto.detalleAbierto === true &&
      propio.detalleAbierto.panelAbierto === false &&
      propio.trasGear.panelAbierto === true && propio.trasGear.detalleAbierto === false &&
      propio.trasGearCerrar.panelAbierto === false && propio.trasGearCerrar.detalleAbierto === false;
  }, JSON.stringify({ detalle: propio.trasGear.detalleAbierto, panel: propio.trasGear.panelAbierto }));

  chk('C8 el fin del export deja la validación en curso y la lectura real del Excel cierra la fase 4 en 100%', function () {
    return propio.trasFinOk.esTerminado === false && propio.trasFinOk.pct === '98%' &&
      propio.trasValidacion.esProgreso === true &&
      propio.trasValidacion.esTerminado === true && propio.trasValidacion.esError === false &&
      propio.trasValidacion.pct === '100%' &&
      propio.trasValidacion.fase === 'Proceso completado' &&
      propio.trasValidacion.msg === 'Tabla actualizada (1 registro)' &&
      /is-done/.test(propio.trasValidacion.nodos[3]) &&
      propio.trasValidacion.tabla.indexOf('Persona Descargada') >= 0 &&
      propio.trasValidacion.detalleTitulo === 'Descarga completada';
  }, JSON.stringify({ fin: propio.trasFinOk.pct, finEstado: propio.trasFinOk.esTerminado, val: propio.trasValidacion.pct, msg: propio.trasValidacion.msg }));

  const manual = await escenarioManual();

  chk('C9 la descarga manual (tras iniciar sesión) también muestra el progreso y cierra la fase 4 al leer el Excel', function () {
    return manual.preparadas.length >= 1 &&
      manual.preparadas.every(function (p) { return p.empresa === 'Tempoactiva'; }) &&
      manual.despues.esTerminado === true && manual.despues.pct === '100%' &&
      manual.despues.msg === 'Tabla actualizada (1 registro)' &&
      manual.despues.tabla.indexOf('Persona Export') >= 0 &&
      manual.despues.esError === false;
  }, JSON.stringify({ terminado: manual.despues.esTerminado, msg: manual.despues.msg }));

  const ajeno = await escenarioAjeno();

  chk('C10 una descarga de OTRA empresa muestra el resumen corto sin tocar la tabla ni el aviso', function () {
    return ajeno.trasInicio.esAjena === true && ajeno.trasInicio.esProgreso === false &&
      ajeno.trasInicio.ajena === 'Automatización en curso · Temposum' &&
      ajeno.trasInicio.detalleAbierto === false &&
      ajeno.trasInicio.tabla.indexOf('Persona Actual') >= 0 &&
      ajeno.trasInicio.tabla.indexOf('Persona Ajena') < 0 &&
      ajeno.trasInicio.avisoAbierto === false &&
      ajeno.trasFase.esAjena === true && ajeno.trasFase.tabla === ajeno.inicial.tabla &&
      ajeno.trasFin.esAjena === false && ajeno.trasFin.esProgreso === false;
  }, JSON.stringify({ inicio: ajeno.trasInicio.ajena, esAjena: ajeno.trasInicio.esAjena, tabla: ajeno.trasInicio.tabla.slice(0, 40) }));

  chk('C11 si la vista se abre con otra empresa ya en curso, muestra el resumen corto', function () {
    return ajeno.abiertaEnCurso.esAjena === true &&
      ajeno.abiertaEnCurso.ajena === 'Automatización en curso · Temposum';
  }, JSON.stringify({ esAjena: ajeno.abiertaEnCurso.esAjena, ajena: ajeno.abiertaEnCurso.ajena }));

  const err = await escenarioError();

  chk('C12 un error de fase pinta el estado rojo con el motivo real y su nodo en error', function () {
    return err.porFase.esProgreso === true && err.porFase.esError === true &&
      err.porFase.fase === 'Error en Consulta' &&
      err.porFase.msg === 'No se pudo elegir el contrato de Tempoactiva en el portal.' &&
      /is-error/.test(err.porFase.nodos[1]) &&
      err.trasFinError.esError === true && err.trasFinError.msg === err.porFase.msg;
  }, JSON.stringify({ fase: err.porFase.fase, msg: err.porFase.msg, nodos: err.porFase.nodos }));

  chk('C13 si el error solo llega en el fin (timeout), se ve el motivo real', function () {
    return err.porFin.esError === true && err.porFin.esTerminado === false &&
      err.porFin.msg === 'El portal de la ARL no respondio a tiempo.';
  }, JSON.stringify({ error: err.porFin.esError, msg: err.porFin.msg }));

  chk('C14 un error propio no se tapa con el aviso de una empresa ajena', function () {
    return err.ajenoTrasError.esError === true && err.ajenoTrasError.esAjena === false &&
      err.ajenoTrasError.msg === 'El portal de la ARL no respondio a tiempo.';
  }, JSON.stringify({ esAjena: err.ajenoTrasError.esAjena, esError: err.ajenoTrasError.esError }));

  const apagada = await escenarioApagada();

  chk('C15 apagada, el texto de hover dice "Apagada" y la opción activa no queda resaltada', function () {
    return apagada.proxima === 'Apagada' && apagada.esProgreso === false &&
      apagada.filaActiva === false;
  }, apagada.proxima);

  chk('C16 el progreso no simula registros: los textos salen de los eventos y la validación de la lectura real', function () {
    const i = modulo.indexOf('function _eventoProgresoArl(payload) {');
    const j = modulo.indexOf('function escucharProgresoArl()', i);
    const bloque = modulo.slice(i, j > 0 ? j : i + 5000);
    return modulo.indexOf('_progresoValidacionArl(result, motivo);') >= 0 &&
      modulo.indexOf("api.onArlProgreso(function (payload)") >= 0 &&
      bloque.indexOf('_mismaEmpresa(empresaEvento, actual)') >= 0 &&
      bloque.indexOf('_agregarLogProgreso') < 0 &&
      modulo.indexOf('setInterval') < 0;
  });

  chk('C17 el CSS cubre claro y oscuro (dark + dark-legacy) con los tokens del módulo', function () {
    const i = css.indexOf('.kair-s323-auto-wrap {');
    const bloque = css.slice(i);
    return i >= 0 &&
      bloque.indexOf('background: var(--k-bg-card)') >= 0 &&
      bloque.indexOf('border: 1px solid var(--k-border)') >= 0 &&
      bloque.indexOf('[data-theme^="dark"] .kair-s323 .kair-s323-auto-prog-pct') >= 0 &&
      bloque.indexOf('[data-theme^="dark"] .kair-s323 .kair-s323-auto-wrap.is-terminado') >= 0 &&
      bloque.indexOf('[data-theme^="dark"] .kair-s323 .kair-s323-auto-wrap.is-error') >= 0 &&
      css.indexOf('[data-theme="dark"]') < 0; // el prefijo cubre dark y dark-legacy
  });

  chk('C18 cache-bust: el token del módulo se bumpeó (📦1250 lo movió al desplegable de la hora)', function () {
    return renderer.indexOf("const TOKEN = 'RES-20261221-v13-desplegable-hora-1250';") >= 0 &&
      renderer.indexOf('RES-20261221-v12-reloj-hora-1249') < 0;
  });

  const ventana = await escenarioVentana();

  chk('C20 la opción de ventana se prende en el panel, resalta la fila, guarda y corre con ella', function () {
    return ventana.antes.ventanaChecked === false && ventana.antes.filaVentana === false &&
      ventana.trasPrender.ventanaChecked === true && ventana.trasPrender.filaVentana === true &&
      ventana.trasPrender.ventanaResumen.indexOf('se ven durante toda la descarga') >= 0 &&
      ventana.guardadas.length === 1 && ventana.guardadas[0].mostrarVentana === true &&
      ventana.trasGuardar.ventanaChecked === true &&
      ventana.ultimaGuardada && ventana.ultimaGuardada.mostrarVentana === false &&
      ventana.corridas === 1 && ventana.trasAhora.filaVentana === false;
  }, JSON.stringify({ guardadas: ventana.guardadas, ultima: ventana.ultimaGuardada, corridas: ventana.corridas }));

  chk('C21 el HTML y el CSS de la opción mantienen el estilo del panel y el modo oscuro', function () {
    return html.indexOf('id="kAutoFilaVentana"') >= 0 &&
      html.indexOf('id="kAutoVentanaResumen"') >= 0 &&
      css.indexOf('.kair-s323-auto-fila--ventana') >= 0 &&
      css.indexOf('[data-theme^="dark"] .kair-s323 .kair-s323-auto-fila.is-on') >= 0;
  });

  chk('C19 los archivos tocados no tienen CJK, cirílico ni hangul', function (codigo) {
    // (se evalúa abajo con la lista real)
    return true;
  });
  // Reemplaza C19 con el chequeo real de escrituras prohibidas.
  checks.pop();
  const prohibido = /[\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;
  chk('C19 los archivos tocados no tienen CJK, cirílico ni hangul', function () {
    const fuentes = [bridge, progSrc, preload, modulo, html, css, indexMod, leer(__filename)];
    return fuentes.every(function (s) { return !prohibido.test(s); });
  });

  // ── Mordidas ────────────────────────────────────────────────────────────

  // M1: sin el filtro por empresa, la descarga ajena se pinta como propia.
  const modSinFiltro = modulo.replace(
    'const propia = !empresaEvento || !actual || _mismaEmpresa(empresaEvento, actual);',
    'const propia = true;'
  );
  chk('M1 la mordida: sin el filtro por empresa, C10 muerde', modSinFiltro !== modulo, 'mutación aplicada');
  const ajenaMut = await escenarioAjeno(modSinFiltro);
  chk('M1b la mordida detectada: el aviso ajeno se pinta como propio', function () {
    return ajenaMut.trasInicio.esAjena === false &&
      (ajenaMut.trasInicio.esProgreso === true || ajenaMut.trasInicio.ajena !== 'Automatización en curso · Temposum');
  }, JSON.stringify({ esAjena: ajenaMut.trasInicio.esAjena, esProgreso: ajenaMut.trasInicio.esProgreso }));

  // M2: sin cerrar la fase 4 con la lectura real, el manual nunca llega a 100%.
  const modSinValidacion = modulo.replace('    _progresoValidacionArl(result, motivo);\n', '');
  chk('M2 la mordida: sin la validación real en _avisoLectura, C9 muerde', modSinValidacion !== modulo, 'mutación aplicada');
  const manualMut = await escenarioManual(modSinValidacion);
  chk('M2b la mordida detectada: el manual se queda en validación y no en 100%', function () {
    return manualMut.despues.esTerminado === false;
  }, JSON.stringify({ terminado: manualMut.despues.esTerminado, pct: manualMut.despues.pct }));

  // M3: sin la próxima corrida real, el hover no dice día y hora.
  const modSinProxima = modulo.replace(
    'if (prox) prox.textContent = _proximaTextoAuto();',
    "if (prox) prox.textContent = 'Próxima: —';"
  );
  chk('M3 la mordida: sin la próxima corrida real, C1 muerde', modSinProxima !== modulo, 'mutación aplicada');
  const reposoMut = await escenarioReposo(modSinProxima);
  chk('M3b la mordida detectada: el hover queda en "Próxima: —"', function () {
    return reposoMut.inicial.proxima === 'Próxima: —';
  }, reposoMut.inicial.proxima);

  // M4: sin cerrar el detalle al abrir la configuración, los dos quedan abiertos.
  const modSinExclusiva = modulo.replace(
    'if (autoEstado.abierto) arlProgreso.detalleAbierto = false;',
    'if (false) arlProgreso.detalleAbierto = false;'
  );
  chk('M4 la mordida: sin la exclusiva detalle/configuración, C7 muerde', modSinExclusiva !== modulo, 'mutación aplicada');
  const propioMut = await escenarioProgresoPropio(modSinExclusiva);
  chk('M4b la mordida detectada: detalle y panel abiertos a la vez', function () {
    return propioMut.trasGear.panelAbierto === true && propioMut.trasGear.detalleAbierto === true;
  }, JSON.stringify({ panel: propioMut.trasGear.panelAbierto, detalle: propioMut.trasGear.detalleAbierto }));

  // M5: sin el envío por arl:progreso, el bridge no avisa nada.
  const bridgeSinAviso = bridge.replace("win.webContents.send('arl:progreso', payload);", '/* sin aviso */');
  chk('M5 la mordida: sin el envío por arl:progreso, A1 muerde', bridgeSinAviso !== bridge, 'mutación aplicada');
  const bridgeMut = await escenarioBridgeProgreso({ empresa: 'Tempoactiva' }, bridgeSinAviso);
  chk('M5b la mordida detectada: no llega ningún aviso de progreso', function () {
    return bridgeMut.eventos.length === 0;
  }, 'eventos=' + bridgeMut.eventos.length);

  // M6: sin onArlProgreso en el preload, la vista no se entera.
  const preloadSin = preload.replace('onArlProgreso:', 'onArlProgresoX:');
  chk('M6 la mordida: sin onArlProgreso en el preload, B3 muerde', function () {
    return preloadSin !== preload && !rePreload.test(preloadSin);
  });

  // M7: sin el hito de la descarga capturada, A6 muerde.
  const bridgeSinCaptura = bridge.replace(
    "if (_exportEnCurso) _progreso(3, 'running', 90, 'Descarga capturada: ' + registro.nombre, 'ok', { ruta: registro.ruta, nombre: registro.nombre });",
    '/* sin hito de captura */'
  );
  chk('M7 la mordida: sin el hito de la descarga capturada, A6 muerde', function () {
    return bridgeSinCaptura !== bridge &&
      bridgeSinCaptura.indexOf("if (_exportEnCurso) _progreso(3, 'running', 90, 'Descarga capturada: '") < 0;
  });

  // M8: si el porcentaje no sale del aviso real, C5 muerde.
  const modSinPct = modulo.replace(
    'arlProgreso.pct = Math.max(Number(arlProgreso.pct) || 0, Math.max(0, Math.min(100, Math.round(ev.pct))));',
    'arlProgreso.pct = 0;'
  );
  chk('M8 la mordida: sin el % del aviso real, C5 muerde', modSinPct !== modulo, 'mutación aplicada');
  const propioPctMut = await escenarioProgresoPropio(modSinPct);
  chk('M8b la mordida detectada: el % queda en 0%', function () {
    return propioPctMut.trasFase2.pct === '0%' && propioPctMut.trasFase2.pct !== '46%';
  }, propioPctMut.trasFase2.pct);

  // M9: si el programador no devuelve proxima, B1/B2 muerden.
  const progSinProxima = progSrc.replace('proxima: proxima ? proxima.toISOString() : null', 'proxima: null');
  chk('M9 la mordida: sin proxima en estado(), B1 muerde', progSinProxima !== progSrc, 'mutación aplicada');
  const progMut = await escenarioProgramador(progSinProxima);
  chk('M9b la mordida detectada: estado() devuelve proxima null', function () {
    return progMut.estado && progMut.estado.data && progMut.estado.data.proxima === null;
  }, JSON.stringify(progMut.estado && progMut.estado.data));

  // M10: si el token viejo vuelve, C18 muerde.
  const rendererViejo = renderer.replace('RES-20261221-v13-desplegable-hora-1250', 'RES-20261221-v12-reloj-hora-1249');
  chk('M10 la mordida: con el token viejo, C18 muerde', function () {
    return rendererViejo !== renderer &&
      rendererViejo.indexOf('RES-20261221-v13-desplegable-hora-1250') < 0;
  });

  // M11: si el engranaje saca del botón, C3b muerde.
  const { JSDOM: JSDOM_Mut } = require('jsdom');
  const docMut = new JSDOM_Mut(html).window.document;
  const btnMut = docMut.getElementById('kAutoBtn');
  const gearMut = docMut.getElementById('kAutoGear');
  btnMut.parentNode.insertBefore(gearMut, btnMut.nextSibling);
  const htmlGearFuera = docMut.documentElement.outerHTML;
  const estrMut = estructuraPopover(htmlGearFuera);
  chk('M11 la mordida: con el engranaje fuera del botón, C3b muerde', function () {
    return htmlGearFuera !== html &&
      estructuraPopover(html).gearDentroBoton === true &&
      estrMut.gearDentroBoton === false;
  }, JSON.stringify(estrMut));

  // M12: si el panel deja de ser flotante (vuelve al flujo), C3c muerde.
  const cssFlujo = css.replace(
    '.kair-s323-auto {\n  position: absolute;',
    '.kair-s323-auto {\n  position: static;'
  );
  chk('M12 la mordida: con el panel en el flujo, C3c muerde', function () {
    return cssFlujo !== css && esPopoverCss(css) === true && esPopoverCss(cssFlujo) === false;
  });

  // M13: si el programador no pasa la visibilidad al export, B5 muerde.
  const progSinVentana = progSrc.replace(
    'mostrarVentana: !!cfg.mostrarVentana,',
    'mostrarVentana: false,'
  );
  chk('M13 la mordida: sin la visibilidad en la corrida, B5 muerde', function () {
    return progSinVentana !== progSrc && P.exportadas[0].mostrarVentana === true;
  });
  const progMutVentana = await escenarioProgramador(progSinVentana);
  chk('M13b la mordida detectada: el export sale oculto aunque la opción esté prendida', function () {
    const ult = progMutVentana.exportadas[progMutVentana.exportadas.length - 1] || {};
    return progMutVentana.guardadoVentana.data.mostrarVentana === true &&
      ult.mostrarVentana === false;
  }, JSON.stringify(progMutVentana.exportadas));

  // M14: si el bridge ignora mostrarVentana, A7 muerde.
  const bridgeSinVentana = bridge.replace(
    'const visible = !silencioso || !!mostrarVentana;',
    'const visible = !silencioso;'
  );
  chk('M14 la mordida: sin mostrarVentana en el bridge, A7 muerde', function () {
    return bridgeSinVentana !== bridge && bridgeSinVentana.indexOf('mostrarVentana;') < 0;
  });
  const visMut = await escenarioBridgeVisibilidad(bridgeSinVentana);
  chk('M14b la mordida detectada: la corrida automática visible queda oculta', function () {
    return vis.trasVisible.indexOf('show') >= 0 &&
      visMut.trasVisible.indexOf('show') < 0 &&
      visMut.creadaVisible === false;
  }, JSON.stringify(visMut));

  // M15: si el panel no envía la opción al guardar, C20 muerde.
  const modSinGuardarVentana = modulo.replace(
    'mostrarVentana: !!autoEstado.mostrarVentana',
    'mostrarVentana: false'
  );
  chk('M15 la mordida: sin enviar la opción al guardar, C20 muerde', function () {
    return modSinGuardarVentana !== modulo && ventana.guardadas[0].mostrarVentana === true;
  });
  const ventanaMut = await escenarioVentana(modSinGuardarVentana);
  chk('M15b la mordida detectada: el panel guarda oculto aunque la opción esté prendida', function () {
    return ventanaMut.trasPrender.ventanaChecked === true &&
      ventanaMut.guardadas[0].mostrarVentana === false;
  }, JSON.stringify(ventanaMut.guardadas));

  correr();
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
