// =====================================================================
// 📦1229 — ARL Colmena: conectar, mantener la sesión y capturar el Excel.
//
// QUÉ ES ESTE BRIDGE
// La ARL Colmena no tiene API pública para empresas afiliadas: el portal es
// una SPA detrás de Imperva y el login es Azure AD B2C (OAuth 2.0 + PKCE,
// política b2c_1a_col_signintotp). Pero el portal HACE una API: la SPA llama a
// un backend JSON con la sesión del usuario. Esta ronda no adivina esos
// endpoints: los MIDE.
//
// - `conectar` abre el login real en un Chromium de verdad (partición
//   persistente) y rellena el formulario con lo que el owner escribió en el
//   modal. Si aparece un captcha o un segundo factor, NO se salta: la ventana
//   queda visible y el owner lo resuelve ahí.
// - La sesión (cookies) vive en la partición 'persist:arl-colmena': entre
//   arranques sigue viva, así que el MFA se pide una vez, no cada mes.
// - `preparar-descarga` + `will-download` guardan en la carpeta de la empresa
//   el .xlsx que exporta el portal, que es el MISMO archivo que hoy se elige a
//   mano (furat:pick-colmena-excel) y que el lector utils/colmenaExcel.js ya
//   sabe leer.
// - El explorador registra las peticiones XHR de la SPA: eso es lo que
//   convierte laExportación manual en automática en la ronda siguiente.
//
// Patrón: mismo estilo que furat-bridge.js — registerXHandlers(ipcMain, deps),
// respuesta { success, data, error } con error { code, message }.
// =====================================================================

const fs = require('fs');
const path = require('path');
const https = require('https');
const { ipcMain, BrowserWindow, session: electronSession, app } = require('electron');

// La partición persistente: las cookies de la ARL sobreviven al cierre de la
// app, así que el segundo factor (TOTP) solo se pide la primera vez.
const PARTICION = 'persist:arl-colmena';
const PORTAL_URL = 'https://portalcliente.colmenaseguros.com/';
const HOST_B2C = 'b2clogin.com';
const HOST_PORTAL = 'portalcliente.colmenaseguros.com';

// Tiempo del ingreso: puede tardar si hay que resolver un segundo factor a mano.
const TIMEOUT_LOGIN_MS = 240_000;

// Estado del módulo (una sola sesión de ARL a la vez).
let _ventana = null;
let _sesion = null;
let _estado = 'cerrado';        // cerrado |connecting |conectado |manual
let _ultimaUrl = '';
let _destinoPendiente = null;   // { carpeta, etiqueta, empresa }
let _descargas = [];             // lo que se ha capturado en esta sesión
let _apiReciente = [];          // las peticiones XHR que hace la SPA
let _tokenPortal = '';           // el Authorization medido de la sesion (1233)
let _cabecerasPortal = {};       // las cabeceras de la ultima peticion (1233)
let _configPathFn = null;
let _exploradorListo = false;
let _logFn = null;              // sendLog del main (la app lo pasa por deps)
let _exportEnCurso = false;     // 1240: hay un export corriendo (la ventana NO se cierra)
let _consultaEnCurso = false;   // 1252: hay una consulta de la ARL en curso

/**
 * Traza. NUNCA lleva la clave ni el usuario: solo dice que paso.
 * Sin deps.sendLog (tests) cae al console.
 */
function _log(mensaje, nivel) {
  var txt = '[ArlColmena] ' + mensaje;
  try {
    if (typeof _logFn === 'function') { _logFn(txt, nivel || 'INFO'); return; }
  } catch (e) { /* sin logger */ }
  if (nivel === 'ERROR') console.error(txt);
  else if (nivel === 'WARN') console.warn(txt);
  else console.log(txt);
}

// ─── Sesión y ventana ───────────────────────────────────────────────────────

function _obtenerSesion() {
  if (_sesion) return _sesion;
  _sesion = electronSession.fromPartition(PARTICION);
  return _sesion;
}

function _userData() {
  try {
    if (app && typeof app.getPath === 'function') return app.getPath('userData');
  } catch (e) { /* sin app (tests) */ }
  return null;
}

function _carpetaPorDefecto() {
  const base = _userData();
  return base ? path.join(base, 'arl-colmena') : null;
}

/** Avisa al renderer que el estado cambió (para que la UI se entere). */
function _notificarEstado(extra) {
  try {
    const w = BrowserWindow.getAllWindows();
    w.forEach(function (win) {
      if (!win.isDestroyed() && win.webContents) {
        win.webContents.send('arl:estado-cambio', Object.assign({ estado: _estado }, extra || {}));
      }
    });
  } catch (e) { /* sin ventanas */ }
}

// ─── 📦1248 · El avance REAL de la descarga (el botón del 3.2.3) ───────────
// La vista muestra 4 fases (Sesión, Consulta, Descarga, Validación) SOLO
// cuando la descarga es de la empresa que está mirando. Cada aviso lleva la
// empresa dueña (la misma de 📦1247), la fase, el porcentaje y lo que pasó.
// Los logs de main.log NO cambian: esto es un canal aparte (`arl:progreso`).
let _progresoEmpresa = null;
let _progresoCorrida = 0;
let _progresoFase = 1;

function _progresoBroadcast(payload) {
  try {
    const ventanas = BrowserWindow.getAllWindows() || [];
    ventanas.forEach(function (win) {
      if (!win) return;
      try {
        if (typeof win.isDestroyed === 'function' && win.isDestroyed()) return;
        if (win.webContents && typeof win.webContents.send === 'function') {
          win.webContents.send('arl:progreso', payload);
        }
      } catch (e) { /* una ventana que no escucha no corta el aviso */ }
    });
  } catch (e) { /* sin ventanas */ }
}

/** Arranca una descarga: la vista reinicia sus 4 fases si es de SU empresa. */
function _progresoIniciar(empresa, origen) {
  _progresoEmpresa = empresa || null;
  _progresoCorrida++;
  _progresoFase = 1;
  _progresoBroadcast({
    tipo: 'inicio',
    empresa: _progresoEmpresa,
    origen: origen || 'manual',
    corrida: _progresoCorrida,
    fecha: new Date().toISOString()
  });
}

/** Un hito de la descarga: fase 1..4, estado running|done|error, % y mensaje. */
function _progreso(fase, estado, pct, mensaje, nivel, extra) {
  const f = Number(fase) || _progresoFase || 1;
  if (estado === 'running' || estado === 'done' || estado === 'error') _progresoFase = f;
  const payload = {
    tipo: 'fase',
    empresa: _progresoEmpresa || (_destinoPendiente && _destinoPendiente.empresa) || null,
    corrida: _progresoCorrida,
    fase: f,
    estado: estado || 'running',
    pct: (typeof pct === 'number' && isFinite(pct)) ? Math.max(0, Math.min(100, Math.round(pct))) : null,
    mensaje: String(mensaje || ''),
    nivel: nivel || 'info',
    fecha: new Date().toISOString()
  };
  if (extra && typeof extra === 'object') {
    if (extra.ruta) payload.ruta = extra.ruta;
    if (extra.nombre) payload.nombre = extra.nombre;
    if (extra.bytes) payload.bytes = extra.bytes;
  }
  _progresoBroadcast(payload);
}

/** La descarga de esta empresa terminó (bien o mal): la vista lo sabe. */
function _progresoFin(ok, error) {
  _progresoBroadcast({
    tipo: 'fin',
    empresa: _progresoEmpresa || (_destinoPendiente && _destinoPendiente.empresa) || null,
    corrida: _progresoCorrida,
    ok: !!ok,
    error: error ? String(error) : '',
    fecha: new Date().toISOString()
  });
}

function _crearVentana(silencioso) {
  const sesion = _obtenerSesion();
  const win = new BrowserWindow({
    width: 560,
    height: 780,
    // 📦1246 — La corrida automatica no abre la ventana del portal a la vista:
    // se muestra SOLO si la ARL pide un captcha o un segundo factor (que hay
    // que resolver a mano).
    show: !silencioso,
    title: 'ARL Colmena — iniciar sesión',
    autoHideMenuBar: true,
    webPreferences: {
      session: sesion,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.on('closed', function () {
    if (_ventana === win) {
      _ventana = null;
      if (_estado !== 'cerrado') {
        _estado = 'cerrado';
        _notificarEstado({});
      }
    }
  });
  return win;
}

function _obtenerVentana(silencioso, mostrarVentana) {
  // 📦1248 — La ventana puede quedar a la vista aunque la corrida sea
  // automatica (opcion "Mostrar las ventanas durante la descarga"). El modo
  // silencioso sigue gobernando el resto (sesion, cierre, origen); solo la
  // visibilidad depende de las dos banderas.
  const visible = !silencioso || !!mostrarVentana;
  if (_ventana && !_ventana.isDestroyed()) {
    try {
      if (visible) _ventana.show();
      else if (typeof _ventana.hide === 'function') _ventana.hide();
    } catch (e) { /* noop */ }
    return _ventana;
  }
  _ventana = _crearVentana(!visible);
  return _ventana;
}

// ─── Login ─────────────────────────────────────────────────────────────────

// El formulario de Azure AD B2C lo arma el JavaScript de la página (por eso el
// HTML crudo no muestra los inputs con nombre fijo): se busca por varias
// pistas y se rellena por el setter nativo del input, que es lo que B2C
// escucha (un `el.value = x` a pelo no dispara lo que el framework espera).
const MEDIR_ENTRADA = `(function () {
  function visible(el) {
    if (!el) return false;
    // Sin layout (las pruebas con jsdom) no hay rectangulos: se toma visible.
    if (document.body && document.body.getClientRects && document.body.getClientRects().length === 0) return true;
    return el.getClientRects().length > 0;
  }
  function texto(el) {
    var t = (el.innerText || el.textContent || el.value || '');
    return String(t).replace(/\\s+/g, ' ').trim();
  }
  var inputs = document.querySelectorAll('input, textarea');
  var listaInputs = [];
  for (var i = 0; i < inputs.length; i++) {
    var el = inputs[i];
    listaInputs.push({
      tipo: (el.getAttribute('type') || 'text').toLowerCase(),
      name: el.getAttribute('name') || '',
      id: el.id || '',
      placeholder: el.getAttribute('placeholder') || '',
      autocomplete: el.getAttribute('autocomplete') || '',
      aria: el.getAttribute('aria-label') || '',
      visible: visible(el),
      valor: el.value || ''
    });
  }
  var botones = document.querySelectorAll('button, input[type="submit"], input[type="button"], a[role="button"]');
  var listaBotones = [];
  for (var j = 0; j < botones.length; j++) {
    var b = botones[j];
    if (!visible(b)) continue;
    listaBotones.push({
      texto: texto(b).slice(0, 40),
      tag: b.tagName,
      type: b.getAttribute('type') || '',
      id: b.id || '',
      clase: String(b.className || '').toLowerCase().slice(0, 80)
    });
  }
  var err = document.querySelector('#errorMessage, .error, .field-error, [role="alert"]');
  var errVisible = err ? (err.getClientRects().length > 0) : false;
  var textoErr = (err && errVisible) ? (err.textContent || '').trim() : '';
  var captcha = document.querySelector('.h-captcha, #h-captcha, iframe[src*="hcaptcha"], iframe[src*="recaptcha"], [class*="captcha"]');
  var mfa = document.querySelector('input[autocomplete="one-time-code"], input[name*="otp"], #otp');
  var user = document.querySelector('#username, input[name="username"], input[autocomplete="username"], input[type="email"]');
  if (!user) {
    var cand0 = document.querySelectorAll('input');
    for (var q0 = 0; q0 < cand0.length; q0++) {
      var p0 = ((cand0[q0].getAttribute('placeholder') || '') + ' ' +
        (cand0[q0].getAttribute('name') || '')).toLowerCase();
      if (p0.indexOf('usuario') >= 0 || p0.indexOf('correo') >= 0) { user = cand0[q0]; break; }
    }
  }
  return {
    url: location.href,
    enB2c: location.href.indexOf('${HOST_B2C}') >= 0,
    hayError: textoErr.length > 3,
    error: textoErr.slice(0, 200),
    hayCaptcha: !!captcha,
    hayMfa: !!mfa,
    tieneUsuario: !!user,
    tieneClave: !!document.querySelector('input[type="password"]'),
    inputs: listaInputs,
    botones: listaBotones
  };
})()`;

// La clave viaja dentro del script que se ejecuta en la página. NO se loguea
// en ningún lado: este bridge no imprime ni el script ni sus argumentos.
const RELLENAR_ENTRADA = `(function (usuario, clave) {
  function visible(el) {
    if (!el) return false;
    // Sin layout (las pruebas con jsdom) no hay rectangulos: se toma visible.
    if (document.body && document.body.getClientRects && document.body.getClientRects().length === 0) return true;
    return el.getClientRects().length > 0;
  }
  function setValor(el, v) {
    var proto = HTMLInputElement.prototype;
    if (el.tagName === 'TEXTAREA') proto = HTMLTextAreaElement.prototype;
    else if (el.tagName === 'SELECT') proto = HTMLSelectElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, v); else el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }
  function texto(el) {
    var t = (el.innerText || el.textContent || el.value || '');
    return String(t).replace(/\\s+/g, ' ').trim().toLowerCase();
  }
  var pass = document.querySelector('input[type="password"]');
  var user = null;
  var selectores = [
    '#username',
    'input[name="username"]',
    'input[autocomplete="username"]',
    'input[type="email"]'
  ];
  for (var i = 0; i < selectores.length && !user; i++) {
    var c = document.querySelector(selectores[i]);
    if (c && visible(c)) user = c;
  }
  if (!user) {
    // El caso real del portal: un input de Material con placeholder
    // "Usuario" (sin id, sin name y sin autocomplete). Se filtra en JS:
    // el flag "i" de los selectores de atributo no existe en todos los motores.
    var todos0 = document.querySelectorAll('input');
    for (var q = 0; q < todos0.length; q++) {
      var cand = todos0[q];
      if (!visible(cand)) continue;
      var pista = (
        (cand.getAttribute('placeholder') || '') + ' ' +
        (cand.getAttribute('name') || '') + ' ' +
        (cand.getAttribute('aria-label') || '') + ' ' +
        (cand.getAttribute('id') || '')
      ).toLowerCase();
      if (pista.indexOf('usuario') >= 0 || pista.indexOf('correo') >= 0 ||
          pista.indexOf('e-mail') >= 0 || pista.indexOf('email') >= 0) {
        user = cand;
        break;
      }
    }
  }
  if (!user) {
    var textos = document.querySelectorAll('input[type="text"], input:not([type])');
    for (var j = 0; j < textos.length; j++) {
      var t = textos[j];
      if (!visible(t)) continue;
      var ph = String(t.getAttribute('placeholder') || '').toLowerCase();
      if (ph.indexOf('buscar') >= 0 || ph.indexOf('search') >= 0) continue;
      user = t;
      break;
    }
  }
  if (!user && pass) {
    var todos = document.querySelectorAll('input');
    var anterior = null;
    for (var k = 0; k < todos.length; k++) {
      if (todos[k] === pass) break;
      if (visible(todos[k]) && String(todos[k].getAttribute('type') || 'text').toLowerCase() !== 'password') anterior = todos[k];
    }
    user = anterior;
  }
  if (!user) return { ok: false, motivo: 'no hay campo de usuario' };
  setValor(user, usuario);
  var llenado = ['usuario'];
  if (pass) { setValor(pass, clave); llenado.push('clave'); }
  var btn = null;
  var bs = document.querySelectorAll('input[type="submit"], button[type="submit"], #submitButton, #nextButton, button');
  for (var m = 0; m < bs.length && !btn; m++) {
    var b = bs[m];
    if (!visible(b)) continue;
    var tx = texto(b);
    if (tx === 'ingresar' || tx === 'iniciar sesion' || tx === 'iniciar sesión' ||
        tx === 'continuar' || tx === 'next' || tx === 'sign in') {
      btn = b; break;
    }
    if (b.getAttribute('type') === 'submit' || b.id === 'submitButton' || b.id === 'nextButton') btn = b;
  }
  if (!btn) return { ok: false, motivo: 'no hay boton de ingreso' };
  btn.click();
  return { ok: true, llenado: llenado.join('+') };
})`;

// 📦 1232 — La pantalla "Selecciona un modulo" y los filtros del reporte.
// 📦 1236 — ATENCION: este script se tiene que INVOCAR. Si se queda solo
// como una funcion entre parentesis, executeJavaScript devuelve la FUNCION
// (que no se puede serializar) y no el resultado: el clic nunca ocurre y el
// flujo se frena sin avisar nada.
const CLIC_MODULO = `(function () {
  function visible(el) {
    if (!el) return false;
    // Sin layout (las pruebas con jsdom) no hay rectangulos: se toma visible.
    if (document.body && document.body.getClientRects && document.body.getClientRects().length === 0) return true;
    return el.getClientRects().length > 0;
  }
  function texto(el) {
    var t = (el.innerText || el.textContent || el.value || '');
    return String(t).replace(/\\s+/g, ' ').trim().toLowerCase();
  }
  var todos = document.querySelectorAll('a, button, [role="button"], [class*="card"], mat-card');
  var mejor = null;
  var mejorPuntaje = 0;
  for (var i = 0; i < todos.length; i++) {
    var el = todos[i];
    if (!visible(el)) continue;
    var tx = texto(el);
    if (tx.indexOf('oficina digital') < 0) continue;
    var p = 100 - Math.min(60, tx.length);
    if (p > mejorPuntaje) { mejorPuntaje = p; mejor = el; }
  }
  if (!mejor) {
    // 📦1255 · En la pantalla de login de Azure B2C tambien hay un boton
    // "Ingresar": NO es la tarjeta de un modulo. Si la pagina tiene campo de
    // clave, no se toca (medido el 22-dic-2026: con la sesion a medio entrar
    // el flujo logueaba "modulo elegido: ingresar").
    if (document.querySelector('input[type="password"]')) {
      return { ok: false, motivo: 'la pagina es el login del portal, no los modulos' };
    }
    var botones = document.querySelectorAll('a, button, [role="button"]');
    for (var j = 0; j < botones.length; j++) {
      var b = botones[j];
      if (!visible(b)) continue;
      var t2 = texto(b);
      if (t2 === 'ir' || t2 === 'ingresar' || t2.indexOf('ir ') === 0) { mejor = b; break; }
    }
  }
  if (!mejor) return { ok: false, motivo: 'no se encontro la tarjeta del modulo' };
  var etiqueta = texto(mejor).slice(0, 40);
  try { mejor.click(); } catch (e) { return { ok: false, motivo: 'no se pudo hacer clic: ' + e.message }; }
  return { ok: true, etiqueta: etiqueta };
})()`;

// 📦 1236 — ATENCION: este script se tiene que INVOCAR (igual que
// CLIC_MODULO). Con la funcion sin llamar, la medicion devolvia undefined:
// el flujo creia que la pagina no era el reporte y se quedaba reintentando
// por el modulo, sin llenar ningun filtro.
const MEDIR_REPORTE = `(function () {
  function visible(el) {
    if (!el) return false;
    // Sin layout (las pruebas con jsdom) no hay rectangulos: se toma visible.
    if (document.body && document.body.getClientRects && document.body.getClientRects().length === 0) return true;
    return el.getClientRects().length > 0;
  }
  function texto(el) {
    var t = (el.innerText || el.textContent || el.value || '');
    return String(t).replace(/\\s+/g, ' ').trim();
  }
  function etiquetaDe(el) {
    // 1236: NUNCA se arma un selector con el id (si el id trae comillas, el
    // querySelector revienta y se cae toda la medicion). Se busca a mano.
    var partes = [];
    function add(s) {
      s = String(s || '').replace(/\\s+/g, ' ').trim();
      if (s && partes.join(' ').indexOf(s) < 0) partes.push(s);
    }
    var aria = el.getAttribute('aria-label') || '';
    if (aria) add(aria);
    var labelledby = el.getAttribute('aria-labelledby') || '';
    if (labelledby) {
      var ids = labelledby.split(/\\s+/);
      for (var q = 0; q < ids.length; q++) {
        var n = document.getElementById(ids[q]);
        if (n) add(texto(n));
      }
    }
    var id = el.id || '';
    if (id) {
      var labs = document.getElementsByTagName('label');
      for (var L = 0; L < labs.length; L++) {
        if (labs[L].getAttribute('for') === id) add(texto(labs[L]));
      }
    }
    // 📦1237c — Portal real: el rotulo va encima (Dropdown-module_title) y el
    // envoltorio repite el nombre en title; el placeholder "Selecciona una
    // opcion" NO es la etiqueta del campo.
    var p = el;
    for (var k = 0; k < 6 && p; k++) {
      var tit = p.getAttribute ? (p.getAttribute('title') || '') : '';
      if (tit) add(tit);
      if (p.querySelectorAll) {
        var ctrls = p.querySelectorAll('mat-select, [role="combobox"], input:not([type="hidden"]), select, textarea');
        if (ctrls.length > 1) break;
        var rotulos = p.querySelectorAll('[class*="Dropdown-module_title"], [class*="dropdown-module_title"], mat-label, label');
        for (var t = 0; t < rotulos.length; t++) {
          var tr = texto(rotulos[t]);
          if (tr && tr.length < 120) add(tr);
        }
      }
      p = p.parentElement;
    }
    var previo = el.previousElementSibling;
    for (var i = 0; i < 3 && previo; i++) {
      var tp = texto(previo);
      if (tp && tp.length < 60) add(tp);
      previo = previo.previousElementSibling;
    }
    var ph = el.getAttribute('placeholder') || '';
    if (ph) {
      var phl = ph.toLowerCase();
      if (phl.indexOf('selecciona') < 0 && phl.indexOf('elige') < 0) add(ph);
    }
    return partes.join(' ').replace(/\\s+/g, ' ').trim();
  }
  // 📦1237c — Marca si el campo es obligatorio en el portal real: el
  // envoltorio div[required] o el rotulo con * que va encima.
  function marcaObligatorio(el) {
    if (!el) return false;
    var p = el;
    for (var n = 0; n < 8 && p; n++) {
      if (p.hasAttribute && p.hasAttribute('required')) return true;
      if (p.getAttribute && p.getAttribute('aria-required') === 'true') return true;
      var cls = String(p.className || '').toLowerCase();
      if (/ng-(in)?valid-required|mat-(mdc-)?(select|input|form-field)-required/.test(cls)) return true;
      p = p.parentElement;
    }
    var t = etiquetaDe(el);
    if (t.indexOf('*') >= 0) return true;
    if (/obligatori|requerid|required/i.test(t)) return true;
    var a = el.parentElement;
    for (var k = 0; k < 7 && a; k++) {
      var ctrls = a.querySelectorAll ? a.querySelectorAll('input:not([type="hidden"]), select, textarea, mat-select, [role="combobox"]') : [];
      if (ctrls.length > 2) break;
      var tx = texto(a);
      if (tx.length <= 300 && tx.indexOf('*') >= 0) return true;
      a = a.parentElement;
    }
    return false;
  }
  function medir() {
    var selects = [];
    var lista = document.querySelectorAll('select');
    for (var i = 0; i < lista.length; i++) {
      var s = lista[i];
      var opciones = [];
      for (var j = 0; j < s.options.length; j++) {
        opciones.push({ texto: String(s.options[j].text || '').trim(), valor: s.options[j].value });
      }
      selects.push({
        name: s.getAttribute('name') || '',
        id: s.id || '',
        clase: String(s.className || '').toLowerCase().slice(0, 80),
        aria: s.getAttribute('aria-label') || '',
        etiqueta: etiquetaDe(s),
        valor: s.value || '',
        visible: visible(s),
        opciones: opciones.slice(0, 10)
      });
    }
    // 1235: los desplegables de MATERIAL (mat-select / role=combobox). El
    // portal los usa y NO son <select>.
    var combos = [];
    var cands = document.querySelectorAll('mat-select, [role="combobox"], .mat-mdc-select, .mat-select');
    for (var c = 0; c < cands.length; c++) {
      var el = cands[c];
      combos.push({
        tag: el.tagName,
        name: el.getAttribute('name') || '',
        id: el.id || '',
        clase: String(el.className || '').toLowerCase().slice(0, 80),
        aria: el.getAttribute('aria-label') || '',
        etiqueta: etiquetaDe(el),
        requerido: marcaObligatorio(el),
        texto: texto(el).slice(0, 60),
        expanded: el.getAttribute('aria-expanded') || '',
        deshabilitado: el.getAttribute('aria-disabled') === 'true' ||
          el.hasAttribute('disabled') ||
          el.disabled === true,
        visible: visible(el)
      });
    }
    var fechas = [];
    var inputs = document.querySelectorAll('input');
    for (var k = 0; k < inputs.length; k++) {
      var el2 = inputs[k];
      var ph = String(el2.getAttribute('placeholder') || '');
      var tipo = String(el2.getAttribute('type') || 'text').toLowerCase();
      var aria2 = String(el2.getAttribute('aria-label') || '');
      var esFecha = tipo === 'date' ||
        ph.toLowerCase().indexOf('fecha') >= 0 ||
        aria2.toLowerCase().indexOf('fecha') >= 0 ||
        (el2.hasAttribute && el2.hasAttribute('matdatepicker'));
      if (!esFecha) continue;
      fechas.push({
        tipo: tipo,
        placeholder: ph,
        name: el2.getAttribute('name') || '',
        id: el2.id || '',
        aria: aria2,
        etiqueta: etiquetaDe(el2),
        requerido: marcaObligatorio(el2),
        readonly: !!el2.readOnly,
        deshabilitado: el2.disabled === true || el2.getAttribute('aria-disabled') === 'true',
        valor: el2.value || '',
        visible: visible(el2)
      });
    }
    var etiquetas = [];
    var labs2 = document.querySelectorAll('label');
    for (var m = 0; m < labs2.length && etiquetas.length < 24; m++) {
      var l = labs2[m];
      if (!visible(l)) continue;
      etiquetas.push(texto(l).slice(0, 40));
    }
    return {
      url: location.href,
      selects: selects,
      combos: combos,
      fechas: fechas,
      etiquetas: etiquetas
    };
  }
  // 1236: la medicion NUNCA revienta: si algo falla, se devuelve el error
  // (antes, una excepcion en la pagina dejaba la medicion en null y el flujo se
  // caia sin decir nada).
  try {
    return medir();
  } catch (e) {
    var msg = '';
    try { msg = String(e && e.message ? e.message : e); } catch (e2) { msg = 'error desconocido'; }
    return { error: msg, url: '', selects: [], combos: [], fechas: [], etiquetas: [] };
  }
})()`;

// 📦 1235/1236 — Los desplegables de MATERIAL y las fechas del calendario.
// MEDIDO el 18-dic-2026 21:11 y 21:27: el reporte del portal NO tiene <select>
// nativos: sus filtros son mat-select (role="combobox") y sus fechas son un
// mat-datepicker con calendario. Un <select> no se puede abrir desde el DOM,
// asi que hay que hacer clic y elegir la opcion: por eso este script es async.
//
// 1236: los desplegables DEPENDEN unos de otros (el "Tipo de accidente" se
// habilita cuando se elige el "Tipo de caso"): se hacen dos pasadas, y entre
// una y otra se espera a que la pagina se re-renderice.
const LLENAR_MATERIAL = `(async function (iso) {
  function visible(el) {
    if (!el) return false;
    if (document.body && document.body.getClientRects && document.body.getClientRects().length === 0) return true;
    return el.getClientRects().length > 0;
  }
  function texto(el) {
    var t = (el.innerText || el.textContent || el.value || '');
    return String(t).replace(/\\s+/g, ' ').trim();
  }
  function dormir(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }
  function vacio(el) {
    var t = texto(el).toLowerCase();
    return !t || t.indexOf('selecciona') >= 0 || t.indexOf('elige') >= 0;
  }
  function deshabilitado(el) {
    if (!el) return true;
    if (el.disabled === true) return true;
    if (el.getAttribute && el.getAttribute('aria-disabled') === 'true') return true;
    if (el.hasAttribute && el.hasAttribute('disabled')) return true;
    // OJO: las clases de Tailwind traen "disabled:..." siempre; solo cuenta
    // una clase que sea disabled en si (mat-select-disabled, etc.).
    var partes = String(el.className || '').split(/\\s+/);
    for (var i = 0; i < partes.length; i++) {
      if (/(?:^|-)disabled$/.test(partes[i])) return true;
    }
    return false;
  }
  // 📦1237 — Solo se llenan los campos OBLIGATORIOS del reporte. Los
  // opcionales (Sede, Departamento, Ciudad, Sucursal) se dejan vacios.
  // 📦1237b — La etiqueta del portal puede estar FUERA del mat-form-field
  // (arriba del campo, como en la captura): se busca en el contenedor del
  // campo y, en el navegador real, tambien por posicion (arriba/izquierda).
  function pareceEtiqueta(el) {
    if (!el) return false;
    var tag = String(el.tagName || '').toLowerCase();
    var cls = String(el.className || '').toLowerCase();
    if (tag === 'label' || tag === 'mat-label' || tag === 'legend' || cls.indexOf('label') >= 0) return true;
    if (el.querySelector && el.querySelector('mat-select, input, select, textarea')) return false;
    var t = texto(el);
    return t.length > 0 && t.length <= 100 &&
      (t.indexOf('*') >= 0 || /obligatori|requerid|required/i.test(t));
  }
  function etiquetaDe(el) {
    var partes = [];
    function add(s) {
      s = String(s || '').replace(/\\s+/g, ' ').trim();
      if (s && partes.indexOf(s) < 0) partes.push(s);
    }
    var aria = el.getAttribute('aria-label') || '';
    if (aria) add(aria);
    var labelledby = el.getAttribute('aria-labelledby') || '';
    if (labelledby) {
      var ids = labelledby.split(/\\s+/);
      for (var q = 0; q < ids.length; q++) {
        var n = document.getElementById(ids[q]);
        if (n) add(texto(n));
      }
    }
    var id = el.id || '';
    if (id) {
      var labs = document.getElementsByTagName('label');
      for (var r0 = 0; r0 < labs.length; r0++) {
        if (labs[r0].getAttribute('for') === id) add(texto(labs[r0]));
      }
    }
    var actual = el;
    for (var k = 0; k < 8 && actual; k++) {
      var prev = actual.previousElementSibling;
      for (var s = 0; s < 3 && prev; s++) {
        if (pareceEtiqueta(prev)) add(texto(prev));
        prev = prev.previousElementSibling;
      }
      actual = actual.parentElement;
      if (!actual) break;
      var tag = String(actual.tagName || '').toLowerCase();
      var cls = String(actual.className || '').toLowerCase();
      if (tag === 'body' || tag === 'html' || tag === 'form' || tag === 'main') break;
      var ctrls = actual.querySelectorAll('mat-select, [role="combobox"], input:not([type="hidden"]), select, textarea');
      var permitidos = 1;
      if (tag === 'mat-form-field' || cls.indexOf('form-field') >= 0 ||
          cls.indexOf('datepicker') >= 0 || cls.indexOf('date-range') >= 0 ||
          cls.indexOf('calendar') >= 0) permitidos = 2;
      if (ctrls.length === 2 && permitidos === 1) {
        var todosFecha = true;
        for (var q2 = 0; q2 < ctrls.length; q2++) {
          var ctrl = ctrls[q2];
          var ct = String(ctrl.tagName || '').toLowerCase();
          var cph = String(ctrl.getAttribute('placeholder') || '').toLowerCase();
          var caria = String(ctrl.getAttribute('aria-label') || '').toLowerCase();
          if (ct !== 'input' || !(cph.indexOf('fecha') >= 0 || caria.indexOf('fecha') >= 0 ||
              (ctrl.hasAttribute && ctrl.hasAttribute('matdatepicker')))) { todosFecha = false; break; }
        }
        if (todosFecha) permitidos = 2;
      }
      if (ctrls.length > permitidos) break;
      var labs2 = actual.querySelectorAll('label, mat-label, legend, .mat-mdc-floating-label, .mat-form-field-label, .mat-label, [class*="label"], [class*="Label"]');
      for (var r = 0; r < labs2.length; r++) {
        var labEl = labs2[r];
        if (labEl === el || (labEl.contains && labEl.contains(el))) continue;
        var lt = texto(labEl);
        if (lt && lt.length <= 120) add(lt);
      }
      if (texto(actual).indexOf('*') >= 0 ||
          actual.querySelector('.mat-mdc-form-field-required-marker, .mat-form-field-required-marker, [class*="required-marker"], .required, [class*="required"]') ||
          cls.indexOf('required') >= 0) add('*');
    }
    return partes.join(' ').replace(/\\s+/g, ' ').trim();
  }
  function cercaDeRequerido(el) {
    try {
      var r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (!r || !r.width || !r.height) return false;
      var cands = document.querySelectorAll('label, mat-label, legend, span, div, p, [class*="label"]');
      var limite = Math.min(cands.length, 500);
      for (var i = 0; i < limite; i++) {
        var c = cands[i];
        if (!c || c === el || (c.contains && c.contains(el)) || (el.contains && el.contains(c))) continue;
        if (c.querySelector && c.querySelector('mat-select, input, select, textarea')) continue;
        if (!visible(c)) continue;
        var t = texto(c);
        if (!t || t.length > 100) continue;
        var tl = t.toLowerCase();
        if (t.indexOf('*') < 0 && tl.indexOf('obligatori') < 0 &&
            tl.indexOf('requerid') < 0 && tl.indexOf('required') < 0) continue;
        var rr = c.getBoundingClientRect ? c.getBoundingClientRect() : null;
        if (!rr || !rr.width || !rr.height) continue;
        var solapaX = Math.min(r.right, rr.right) - Math.max(r.left, rr.left);
        var arriba = (r.top - rr.bottom) >= -10 && (r.top - rr.bottom) <= 60;
        var izquierda = rr.right <= r.left + 6 && (r.left - rr.right) <= 40 && Math.abs(r.top - rr.top) <= 40;
        if ((arriba && solapaX > 4) || izquierda) return true;
      }
    } catch (e) { /* sin layout (jsdom): se usa el DOM */ }
    return false;
  }
  function esRequerido(el) {
    if (!el) return false;
    if (el.getAttribute('aria-required') === 'true') return true;
    // 📦1237c — El portal real marca el obligatorio en el envoltorio: el
    // <input role="combobox"> de adentro NO trae required, lo lleva el div
    // data-testid="auto-complete" que lo envuelve.
    var p = el;
    for (var n = 0; n < 8 && p; n++) {
      if (p.hasAttribute && p.hasAttribute('required')) return true;
      if (p.getAttribute && p.getAttribute('aria-required') === 'true') return true;
      p = p.parentElement;
    }
    var cls = String(el.className || '').toLowerCase();
    if (/ng-(in)?valid-required|mat-(mdc-)?(select|input)-required/.test(cls)) return true;
    var lab = etiquetaDe(el).toLowerCase();
    if (lab.indexOf('*') >= 0) return true;
    if (lab.indexOf('obligatori') >= 0 || lab.indexOf('requerid') >= 0 || lab.indexOf('required') >= 0) return true;
    return cercaDeRequerido(el);
  }
  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').trim();
  }
  function opciones() {
    var todas = document.querySelectorAll('[role="option"], mat-option, .mat-mdc-option, .mat-option');
    var listas = [];
    for (var i = 0; i < todas.length; i++) {
      if (visible(todas[i])) listas.push(todas[i]);
    }
    return listas;
  }
  function elegirOpcion() {
    var opts = opciones();
    if (!opts.length) return null;
    var primero = null;
    for (var i = 0; i < opts.length; i++) {
      var t = texto(opts[i]).toLowerCase();
      if (t === 'todos' || t === 'todas' || t === 'todo') return opts[i];
      if (!primero && t && t.indexOf('selecciona') < 0) primero = opts[i];
    }
    return primero;
  }
  var puestos = [];
  var problemas = [];

  // 1) Los desplegables: dos pasadas (el segundo depende del primero).
  for (var pasada = 0; pasada < 2; pasada++) {
    var combos = document.querySelectorAll('mat-select, [role="combobox"], .mat-mdc-select, .mat-select');
    for (var c = 0; c < combos.length; c++) {
      var el = combos[c];
      if (!visible(el)) continue;
      if (!esRequerido(el)) continue;             // 📦1237: opcional, no se toca
      if (!vacio(el)) continue;                    // ya tiene valor
      if (deshabilitado(el)) {
        if (pasada === 1) problemas.push('combo ' + c + ': sigue deshabilitado');
        continue;
      }
      try { el.click(); } catch (e) { problemas.push('combo ' + c + ': no se pudo abrir'); continue; }
      await dormir(450);
      if (!opciones().length) {
        // 📦1237c — Si el clic del DOM no abrio la lista (React escucha
        // mousedown/pointerdown), se repite la secuencia completa.
        try {
          el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
          el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
          el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        } catch (e1) { /* noop */ }
        await dormir(450);
      }
      var op = elegirOpcion();
      if (!op) {
        if (pasada === 1) problemas.push('combo ' + c + ': no se abrio la lista de opciones');
        else problemas.push('combo ' + c + ': todavia no se abrio la lista (se reintenta)');
        continue;
      }
      var textoOpcion = texto(op);
      try { op.click(); } catch (e2) { problemas.push('combo ' + c + ': no se pudo elegir la opcion'); continue; }
      await dormir(400);
      puestos.push('combo:' + (el.getAttribute('aria-label') || el.id || ('#' + c)) + '=' + textoOpcion);
    }
    if (pasada === 0) await dormir(900);   // que la pagina se re-renderice
  }

  // 2) Las fechas: del 1 de enero de 2016 hasta hoy (segun iso). Solo
  // obligatorias: un campo opcional de fecha se deja vacio.
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
               'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago',
                      'sep', 'oct', 'nov', 'dic'];
  function parsearIso(s) {
    var m = String(s || '').match(/^(\\d{4})-(\\d{1,2})-(\\d{1,2})/);
    if (!m) return null;
    return { anio: Number(m[1]), mes: Number(m[2]) - 1, dia: Number(m[3]) };
  }
  function parsearDm(s) {
    var m = String(s || '').match(/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})/);
    if (!m) return null;
    return { anio: Number(m[3]), mes: Number(m[2]) - 1, dia: Number(m[1]) };
  }
  var fDesde = parsearIso(iso.desde) || parsearDm(iso.desdeDm) ||
    { anio: 2016, mes: 0, dia: 1 };
  var fHasta = parsearIso(iso.hasta) || parsearDm(iso.hastaDm) ||
    (function () { var h = new Date(); return { anio: h.getFullYear(), mes: h.getMonth(), dia: h.getDate() }; })();
  function celdaDeFecha(dia, mes, anio) {
    var celdas = document.querySelectorAll('[aria-label], td, button');
    for (var i = 0; i < celdas.length; i++) {
      var a = String(celdas[i].getAttribute('aria-label') || '');
      if (!a) continue;
      var l = a.toLowerCase();
      if (l.indexOf(MESES[mes]) < 0) continue;
      if (l.indexOf(String(anio)) < 0) continue;
      var num = Number((l.match(/(\\d{1,2})/) || [])[1] || 0);
      if (num === dia) return celdas[i];
    }
    return null;
  }
  function celdaDeAnio(anio) {
    var y = String(anio);
    var els = document.querySelectorAll('.mat-calendar-body-cell, [role="gridcell"], td, button');
    for (var i = 0; i < els.length; i++) {
      if (!visible(els[i])) continue;
      var t = norm(texto(els[i]));
      var a = norm(els[i].getAttribute('aria-label') || '');
      if (t === y || a === y || a === 'ano ' + y || a === 'anio ' + y) return els[i];
    }
    return null;
  }
  function celdaDeMes(mes) {
    var full = norm(MESES[mes]);
    var corto = MESES_CORTOS[mes];
    var els = document.querySelectorAll('.mat-calendar-body-cell, [role="gridcell"], td, button');
    for (var i = 0; i < els.length; i++) {
      if (!visible(els[i])) continue;
      var t = norm(texto(els[i]));
      var a = norm(els[i].getAttribute('aria-label') || '');
      if (t === full || t === corto || (mes === 8 && t === 'sept')) return els[i];
      if (a === full || a === corto || (mes === 8 && a === 'sept')) return els[i];
      if (a && a.indexOf(full) >= 0 && a.indexOf(' de ') >= 0 && !/^[0-9]/.test(a)) return els[i];
    }
    return null;
  }
  function clicEn(el) {
    if (!el) return;
    try {
      var b = el.querySelector ? el.querySelector('button') : null;
      if (b) { b.click(); return; }
    } catch (e) { /* se intenta el elemento */ }
    try { el.click(); } catch (e2) { /* noop */ }
  }
  function botonPeriodo() {
    return document.querySelector('.mat-calendar-period-button, .mat-datepicker-period-button, button.mat-calendar-period-button');
  }
  function botonPrev() {
    return document.querySelector('.mat-calendar-previous-button, .mat-datepicker-previous-button, .mat-calendar-previous, button[aria-label*="anterior"]');
  }
  function botonNext() {
    return document.querySelector('.mat-calendar-next-button, .mat-datepicker-next-button, .mat-calendar-next, button[aria-label*="siguiente"]');
  }
  function esCeldaDeAnio(el) {
    var t = norm(texto(el));
    var a = norm(el.getAttribute && el.getAttribute('aria-label') || '');
    return /^(19|20|21)[0-9]{2}$/.test(t) || /^(19|20|21)[0-9]{2}$/.test(a);
  }
  function hayVistaAnios() {
    var els = document.querySelectorAll('.mat-calendar-body-cell, [role="gridcell"] button, button');
    for (var i = 0; i < els.length; i++) {
      if (visible(els[i]) && esCeldaDeAnio(els[i])) return true;
    }
    return false;
  }
  async function llevarCalendario(dia, mes, anio) {
    var celda = celdaDeFecha(dia, mes, anio);
    if (celda) return celda;
    // Vistas del calendario de Material: mes -> (periodo) anios -> (anio) meses -> (mes) dias.
    for (var t = 0; t < 3 && !hayVistaAnios(); t++) {
      var per0 = botonPeriodo();
      if (!per0) break;
      try { per0.click(); } catch (e0) { break; }
      await dormir(350);
    }
    if (hayVistaAnios()) {
      var ycell = celdaDeAnio(anio);
      for (var r = 0; r < 12 && !ycell; r++) {
        var atras = botonPrev();
        if (!atras) break;
        try { atras.click(); } catch (e2) { break; }
        await dormir(220);
        ycell = celdaDeAnio(anio);
      }
      if (ycell) {
        clicEn(ycell);
        await dormir(350);
        var mcell = celdaDeMes(mes);
        if (!mcell) { await dormir(350); mcell = celdaDeMes(mes); }
        if (mcell) {
          clicEn(mcell);
          await dormir(350);
          celda = celdaDeFecha(dia, mes, anio);
          if (celda) return celda;
        }
      }
    }
    // Respaldo: retroceder o avanzar mes a mes hasta encontrar el dia.
    for (var M = 0; M < 180; M++) {
      celda = celdaDeFecha(dia, mes, anio);
      if (celda) return celda;
      var yv = 0;
      var per = botonPeriodo();
      if (per) {
        var mp = String(texto(per)).match(/(\\d{4})/);
        if (mp) yv = Number(mp[1]);
      }
      var btn = (yv && yv < anio) ? botonNext() : botonPrev();
      if (!btn) break;
      try { btn.click(); } catch (e3) { break; }
      await dormir(60);
    }
    return celdaDeFecha(dia, mes, anio);
  }
  function hayCalendario() {
    var els = document.querySelectorAll('.mat-calendar, mat-calendar, .mat-datepicker-content, .mat-datepicker-popup, .cdk-overlay-pane, [role="dialog"]');
    for (var i = 0; i < els.length; i++) {
      if (visible(els[i])) return true;
    }
    // Una tabla de calendario abierta sin las clases de Material (maquetas).
    var celdas = document.querySelectorAll('td[aria-label], button.mat-calendar-body-cell, .mat-calendar-body-cell');
    for (var j = 0; j < celdas.length; j++) {
      if (visible(celdas[j])) return true;
    }
    return false;
  }
  // 📦1237c — Calendario React del portal real (auto-complete).
  // MEDIDO el 19-dic-2026 con probe9/probe10: se abre con foco + focusin
  // (el clic del mouse no lo abre); el encabezado dice "diciembre de 2026"
  // (vista dias) o "2026" (vista meses); prev-button resta un anio en la
  // vista de meses; los meses son botones "ene".."dic" y los dias botones
  // con el numero (los de otro mes traen la clase gray--200).
  function calReact() {
    var btns = document.querySelectorAll('[data-testid="prev-button"]');
    for (var i = 0; i < btns.length; i++) {
      var p = btns[i];
      for (var k = 0; k < 7 && p; k++) {
        if (String(p.className || '').indexOf('cm-z-50') >= 0) return p;
        p = p.parentElement;
      }
    }
    return null;
  }
  function encabezadoReact(root) {
    if (!root) return null;
    var bs = root.querySelectorAll('button');
    for (var i = 0; i < bs.length; i++) {
      if (bs[i].getAttribute('data-testid')) continue;
      var t = norm(texto(bs[i]));
      if (!t) continue;
      if (/^[a-z]+ de (19|20|21)[0-9]{2}$/.test(t) || /^(19|20|21)[0-9]{2}$/.test(t)) return bs[i];
    }
    return null;
  }
  async function abrirReact(campo) {
    if (calReact()) return true;
    try { campo.focus(); } catch (e) { /* noop */ }
    try { campo.dispatchEvent(new FocusEvent('focusin', { bubbles: true, cancelable: true })); } catch (e2) { /* noop */ }
    await dormir(450);
    if (!calReact()) {
      try { campo.dispatchEvent(new FocusEvent('focus', { bubbles: true, cancelable: true })); } catch (e3) { /* noop */ }
      await dormir(350);
    }
    return !!calReact();
  }
  async function navegarReact(campo, dia, mes, anio) {
    var root = calReact();
    if (!root) return false;
    // Si abre en vista de dias, el encabezado lleva "mes de anio": se pasa a meses.
    var head = encabezadoReact(root);
    if (head && texto(head).indexOf(' de ') >= 0) {
      try { head.click(); } catch (e0) { /* noop */ }
      await dormir(350);
    }
    // Se navega el anio en la vista de meses (prev/next restan/suman un anio).
    for (var y = 0; y < 150; y++) {
      root = calReact();
      if (!root) return false;
      head = encabezadoReact(root);
      var m = texto(head || root).match(/(19|20|21)[0-9]{2}/);
      if (!m) break;
      var anioVista = Number(m[0]);
      if (anioVista === anio) break;
      var pb = root.querySelector('[data-testid="prev-button"]');
      var nb = root.querySelector('[data-testid="next-button"]');
      var btn = anioVista > anio ? pb : nb;
      if (!btn || btn.disabled || btn.hasAttribute('disabled')) break;
      try { btn.click(); } catch (e1) { break; }
      await dormir(90);
    }
    // El mes (boton "ene".."dic" o "sept").
    root = calReact();
    if (!root) return false;
    var corto = MESES_CORTOS[mes];
    var largo = MESES[mes];
    var mbtn = null;
    var bm = root.querySelectorAll('button');
    for (var i = 0; i < bm.length; i++) {
      if (bm[i].getAttribute('data-testid')) continue;
      var tm = norm(texto(bm[i]));
      if (tm === corto || tm === largo || (mes === 8 && (tm === 'sept' || tm === 'set'))) { mbtn = bm[i]; break; }
    }
    if (!mbtn) return false;
    try { mbtn.click(); } catch (e2) { return false; }
    await dormir(350);
    // El dia: exacto y del mes actual (sin gray--200).
    root = calReact();
    if (!root) return false;
    var diaBtn = null;
    var bd = root.querySelectorAll('button');
    for (var j = 0; j < bd.length; j++) {
      if (bd[j].getAttribute('data-testid')) continue;
      if (texto(bd[j]) !== String(dia)) continue;
      if (String(bd[j].className || '').indexOf('gray--200') >= 0) continue;
      if (bd[j].disabled) continue;
      diaBtn = bd[j];
      break;
    }
    if (!diaBtn) return false;
    try { diaBtn.click(); } catch (e3) { return false; }
    await dormir(800);
    var esperado = ('0' + dia).slice(-2) + '/' + ('0' + (mes + 1)).slice(-2) + '/' + anio;
    return String(campo.value || '') === esperado;
  }
  var campos = [];
  var inputs = document.querySelectorAll('input');
  for (var m = 0; m < inputs.length; m++) {
    var inp = inputs[m];
    var ph = String(inp.getAttribute('placeholder') || '').toLowerCase();
    var tipo = String(inp.getAttribute('type') || 'text').toLowerCase();
    var aria = String(inp.getAttribute('aria-label') || '').toLowerCase();
    var lab = norm(etiquetaDe(inp));
    var esFecha = tipo === 'date' || ph.indexOf('fecha') >= 0 || aria.indexOf('fecha') >= 0 ||
      lab.indexOf('fecha') >= 0 || (inp.hasAttribute && inp.hasAttribute('matdatepicker'));
    if (!esFecha) continue;
    if (!visible(inp)) continue;
    if (!esRequerido(inp)) continue;             // 📦1237: fecha opcional intacta
    campos.push(inp);
  }
  if (campos.length > 0) {
    var primero = campos[0];
    var ultimo = campos.length > 1 ? campos[campos.length - 1] : campos[0];
    var objetivos = [fDesde, fHasta];
    var textos = [iso.desdeDm, iso.hastaDm];
    for (var f = 0; f < (ultimo === primero ? 1 : 2); f++) {
      var campo = f === 0 ? primero : ultimo;
      if (!campo.readOnly) {
        // Se puede escribir: se escribe la fecha.
        var proto = HTMLInputElement.prototype;
        var desc = Object.getOwnPropertyDescriptor(proto, 'value');
        if (desc && desc.set) desc.set.call(campo, textos[f]); else campo.value = textos[f];
        campo.dispatchEvent(new Event('input', { bubbles: true }));
        campo.dispatchEvent(new Event('change', { bubbles: true }));
        campo.dispatchEvent(new Event('blur', { bubbles: true }));
        puestos.push('fecha' + (f + 1) + '(escrita:' + textos[f] + ')');
        continue;
      }
      // 📦1237c — El calendario React del portal real se abre con el foco;
      // si no aparece, se intenta el clic y el calendario de Material.
      var obj = objetivos[f];
      var abrioReact = await abrirReact(campo);
      if (abrioReact) {
        var okReact = await navegarReact(campo, obj.dia, obj.mes, obj.anio);
        if (okReact) {
          puestos.push('fecha' + (f + 1) + '(calendario:' + obj.dia + ' de ' + MESES[obj.mes] + ' de ' + obj.anio + ')');
          await dormir(300);
          continue;
        }
      }
      // El calendario de Material: se abre con el clic y se navega al dia por su aria-label.
      try { campo.click(); } catch (e3) { /* noop */ }
      await dormir(700);
      if (calReact()) {
        var okReact2 = await navegarReact(campo, obj.dia, obj.mes, obj.anio);
        if (okReact2) {
          puestos.push('fecha' + (f + 1) + '(calendario:' + obj.dia + ' de ' + MESES[obj.mes] + ' de ' + obj.anio + ')');
          continue;
        }
        problemas.push('fecha' + (f + 1) + ': no se pudo elegir el dia ' + obj.dia + ' de ' + MESES[obj.mes] + ' de ' + obj.anio + ' en el calendario');
        continue;
      }
      if (!hayCalendario()) {
        // Puede que lo abra el lapiz o el boton del calendario de al lado
        // (mat-datepicker-toggle puede estar en un sufijo del form-field).
        var cont = campo.parentElement;
        var hermanos = [];
        for (var niv = 0; niv < 5 && cont; niv++) {
          var encontrados = cont.querySelectorAll('i, span, button, svg, mat-datepicker-toggle, .mat-datepicker-toggle');
          for (var z = 0; z < encontrados.length; z++) hermanos.push(encontrados[z]);
          cont = cont.parentElement;
        }
        for (var L = 0; L < hermanos.length; L++) {
          var cl = String(hermanos[L].className || '').toLowerCase();
          var to = String(hermanos[L].tagName || '').toLowerCase();
          if (to.indexOf('datepicker-toggle') >= 0 || cl.indexOf('datepicker') >= 0 ||
              cl.indexOf('calendar') >= 0 || cl.indexOf('pencil') >= 0 || cl.indexOf('edit') >= 0) {
            try { hermanos[L].click(); } catch (e4) { /* noop */ }
            await dormir(600);
            if (hayCalendario()) break;
          }
        }
      }
      var celda = await llevarCalendario(obj.dia, obj.mes, obj.anio);
      if (celda) {
        clicEn(celda);
        await dormir(500);
        puestos.push('fecha' + (f + 1) + '(calendario:' + obj.dia + ' de ' + MESES[obj.mes] + ' de ' + obj.anio + ')');
      } else {
        problemas.push('fecha' + (f + 1) + ': no se encontro el dia ' + obj.dia + ' de ' + MESES[obj.mes] + ' de ' + obj.anio);
      }
    }
  }
  return { ok: puestos.length > 0, puestos: puestos, problemas: problemas };
})`;

const LLENAR_REPORTE = `(function (iso) {
  function visible(el) {
    if (!el) return false;
    // Sin layout (las pruebas con jsdom) no hay rectangulos: se toma visible.
    if (document.body && document.body.getClientRects && document.body.getClientRects().length === 0) return true;
    return el.getClientRects().length > 0;
  }
  function setValor(el, v) {
    var proto = HTMLInputElement.prototype;
    if (el.tagName === 'TEXTAREA') proto = HTMLTextAreaElement.prototype;
    else if (el.tagName === 'SELECT') proto = HTMLSelectElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, v); else el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }
  function texto(el) {
    var t = (el && (el.innerText || el.textContent || el.value || '')) || '';
    return String(t).replace(/\\s+/g, ' ').trim();
  }
  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').trim();
  }
  // 📦1237 — Solo se llenan los campos OBLIGATORIOS del reporte. Los
  // opcionales (Sede, Departamento, Ciudad, Sucursal) se dejan vacios.
  function etiquetaDe(el) {
    var partes = [];
    var aria = el.getAttribute('aria-label') || '';
    if (aria) partes.push(aria);
    var labelledby = el.getAttribute('aria-labelledby') || '';
    if (labelledby) {
      var ids = labelledby.split(/\\s+/);
      for (var q = 0; q < ids.length; q++) {
        var n = document.getElementById(ids[q]);
        if (n) partes.push(texto(n));
      }
    }
    var id = el.id || '';
    if (id) {
      var labs = document.getElementsByTagName('label');
      for (var r = 0; r < labs.length; r++) {
        if (labs[r].getAttribute('for') === id) partes.push(texto(labs[r]));
      }
    }
    var p = el;
    for (var k = 0; k < 8 && p; k++) {
      p = p.parentElement;
      if (!p) break;
      // 📦1237c — El envoltorio real repite el nombre en title.
      if (p.getAttribute) {
        var tit = p.getAttribute('title') || '';
        if (tit && partes.join(' ').indexOf(tit) < 0) partes.push(tit);
      }
      var tag = String(p.tagName || '').toLowerCase();
      var cls = String(p.className || '').toLowerCase();
      if (tag === 'label') { partes.push(texto(p)); break; }
      if (tag === 'mat-form-field' || cls.indexOf('mat-mdc-form-field') >= 0 ||
          cls.indexOf('mat-form-field') >= 0) {
        var l2 = p.querySelector('mat-label, label, .mat-mdc-floating-label, .mat-form-field-label');
        if (l2) partes.push(texto(l2));
        if (p.querySelector('.mat-mdc-form-field-required-marker, .mat-form-field-required-marker, [class*="required-marker"]')) {
          partes.push('*');
        }
        break;
      }
    }
    var prev = el.previousElementSibling;
    for (var i = 0; i < 3 && prev; i++) {
      var pt = String(prev.tagName || '').toLowerCase();
      var pc = String(prev.className || '').toLowerCase();
      if (pt === 'label' || pt === 'mat-label' || pc.indexOf('label') >= 0) {
        partes.push(texto(prev));
        break;
      }
      prev = prev.previousElementSibling;
    }
    return partes.join(' ').replace(/\\s+/g, ' ').trim();
  }
  function esRequerido(el) {
    if (!el) return false;
    if (el.getAttribute('aria-required') === 'true') return true;
    // 📦1237c — El obligatorio puede estar en el envoltorio (portal real).
    var p = el;
    for (var n = 0; n < 8 && p; n++) {
      if (p.hasAttribute && p.hasAttribute('required')) return true;
      if (p.getAttribute && p.getAttribute('aria-required') === 'true') return true;
      p = p.parentElement;
    }
    var cls = String(el.className || '').toLowerCase();
    if (/ng-(in)?valid-required|mat-(mdc-)?(select|input)-required/.test(cls)) return true;
    var lab = norm(etiquetaDe(el));
    if (lab.indexOf('*') >= 0) return true;
    if (lab.indexOf('obligatorio') >= 0 || lab.indexOf('requerido') >= 0 || lab.indexOf('required') >= 0) return true;
    return false;
  }
  var puestos = [];
  var selectores = document.querySelectorAll('select');
  for (var i = 0; i < selectores.length; i++) {
    var s = selectores[i];
    if (!visible(s)) continue;
    if (!esRequerido(s)) continue;                 // 📦1237: opcional, no se toca
    var elegido = null;
    for (var j = 0; j < s.options.length; j++) {
      var tx = String(s.options[j].text || '').trim().toLowerCase();
      if (tx === 'todos' || tx === 'todas' || tx === 'todo') { elegido = s.options[j]; break; }
    }
    if (!elegido) {
      for (var k = 0; k < s.options.length; k++) {
        if (s.options[k].value !== '') { elegido = s.options[k]; break; }
      }
    }
    if (!elegido) continue;
    setValor(s, elegido.value);
    puestos.push('select:' + (s.name || s.id || 'sin-nombre') + '=' + String(elegido.text || '').trim());
  }
  var fechas = [];
  var inputs = document.querySelectorAll('input');
  for (var m = 0; m < inputs.length; m++) {
    var el = inputs[m];
    var ph = String(el.getAttribute('placeholder') || '').toLowerCase();
    var tipo = String(el.getAttribute('type') || 'text').toLowerCase();
    var aria = String(el.getAttribute('aria-label') || '').toLowerCase();
    var lab = norm(etiquetaDe(el));
    var esFecha = tipo === 'date' || ph.indexOf('fecha') >= 0 || aria.indexOf('fecha') >= 0 ||
      lab.indexOf('fecha') >= 0 || (el.hasAttribute && el.hasAttribute('matdatepicker'));
    if (!esFecha) continue;
    if (!visible(el)) continue;
    if (!esRequerido(el)) continue;                // 📦1237: fecha opcional intacta
    // 📦1237c — Las fechas de solo lectura (calendario) las llena
    // LLENAR_MATERIAL; aqui no se debe escribir el valor a la fuerza.
    if (el.readOnly) continue;
    fechas.push(el);
  }
  if (fechas.length > 0) {
    var primero = fechas[0];
    var ultimo = fechas.length > 1 ? fechas[fechas.length - 1] : fechas[0];
    var esDate = String(primero.getAttribute('type') || '').toLowerCase() === 'date';
    setValor(primero, esDate ? iso.desde : iso.desdeDm);
    puestos.push('fecha1(' + (primero.getAttribute('placeholder') || primero.getAttribute('name') || 'sin-nombre') + ')');
    if (ultimo !== primero) {
      setValor(ultimo, esDate ? iso.hasta : iso.hastaDm);
      puestos.push('fecha2(' + (ultimo.getAttribute('placeholder') || ultimo.getAttribute('name') || 'sin-nombre') + ')');
    }
  }
  return { ok: true, puestos: puestos };
})`;

// 📦 1233 — La pantalla "Selecciona el contrato".
//
// MEDIDO en la sesión real del owner (18-dic-2026 20:35): después de entrar y
// de elegir "Oficina Digital", el portal pide ELEGIR UN CONTRATO ("Selecciona
// el contrato" / "Elige el contrato que deseas administrar"), con una lista
// donde cada contrato trae un número, un nombre y su Nit. Los reportes solo
// existen dentro de un contrato: sin este paso el flujo se queda ahí.
//
// El contrato se elige por la EMPRESA que está trabajando la app (el nombre
// llega desde el módulo). Si no hay ninguno que coincida, no se adivina: se
// mide la lista, se avisa y el owner decide.
const SELECCIONAR_CONTRATO = `(function (empresa) {
  function visible(el) {
    if (!el) return false;
    // Sin layout (las pruebas con jsdom) no hay rectangulos: se toma visible.
    if (document.body && document.body.getClientRects && document.body.getClientRects().length === 0) return true;
    return el.getClientRects().length > 0;
  }
  function texto(el) {
    var t = (el.innerText || el.textContent || el.value || '');
    return String(t).replace(/\\s+/g, ' ').trim();
  }
  function normaliza(s) {
    var t = String(s || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '');
    return t.replace(/[^A-Za-z0-9]+/g, ' ').trim().toUpperCase();
  }
  function nitsEn(tx) {
    return (String(tx).match(/nit\\s*:?\\s*[0-9][0-9.\\-]*/gi) || []).length;
  }

  var cuerpo = texto(document.body);
  var normCuerpo = normaliza(cuerpo);
  var esPantalla = normCuerpo.indexOf('SELECCIONA EL CONTRATO') >= 0
    || normCuerpo.indexOf('ELIGE EL CONTRATO') >= 0
    || normCuerpo.indexOf('BUSCAR CONTRATO') >= 0;

  // Cada contrato: el nodo del "Nit" y, subiendo, su tarjeta (la que lleva el
  // numero y el nombre). Se sube mientras el padre tenga UN solo Nit: cuando
  // el padre tiene varios, ya es la lista y se detiene.
  var nodos = document.querySelectorAll('span, p, li, a, div, td, label');
  var items = [];
  var vistos = {};
  for (var i = 0; i < nodos.length; i++) {
    var el = nodos[i];
    if (!visible(el)) continue;
    var tx = texto(el);
    if (nitsEn(tx) !== 1) continue;
    var item = el;
    for (var nivel = 0; nivel < 5; nivel++) {
      var padre = item.parentElement;
      if (!padre) break;
      if (padre === document.body || padre === document.documentElement) break;
      var tPadre = texto(padre);
      if (nitsEn(tPadre) !== 1) break;
      // Si el padre ya trae el titulo de la pantalla, se subio de mas: la
      // tarjeta del contrato es mas chica que eso.
      var normPadre = normaliza(tPadre);
      if (normPadre.indexOf('SELECCIONA EL CONTRATO') >= 0) break;
      if (normPadre.indexOf('ELIGE EL CONTRATO') >= 0) break;
      if (tPadre.length > 140) break;
      item = padre;
    }
    var etiqueta = texto(item);
    if (!etiqueta || vistos[etiqueta]) continue;
    // El bloque de la pantalla completa (el que trae el titulo) NO es un
    // contrato: cuando hay uno solo, el climb llega hasta ahi.
    var normEtiqueta = normaliza(etiqueta);
    if (normEtiqueta.indexOf('SELECCIONA EL CONTRATO') >= 0) continue;
    if (normEtiqueta.indexOf('ELIGE EL CONTRATO') >= 0) continue;
    vistos[etiqueta] = true;
    var nit = (etiqueta.match(/nit\\s*:?\\s*([0-9][0-9.\\-]*)/i) || [])[1] || '';
    var numero = (etiqueta.match(/^\\s*([0-9]{4,})\\b/) || [])[1] || '';
    if (!numero) {
      // El numero puede no venir al principio: se busca el primer numero
      // largo que no sea el Nit.
      var sinNit = etiqueta.replace(/nit\\s*:?\\s*[0-9][0-9.\\-]*/ig, ' ');
      var otro = sinNit.match(/([0-9]{4,})\\b/);
      if (otro) numero = otro[1];
    }
    var nombre = etiqueta
      .replace(/nit\\s*:?\\s*[0-9][0-9.\\-]*/ig, ' ')
      .replace(/([0-9]{4,})\\b/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim();
    items.push({ el: item, etiqueta: etiqueta, nit: nit, numero: numero, nombre: nombre });
  }

  if (items.length === 0) {
    return { ok: false, motivo: 'no se ve la lista de contratos', pantalla: esPantalla, contratos: [] };
  }

  var clave = normaliza(empresa);
  var mejor = null;
  for (var j = 0; j < items.length; j++) {
    if (!clave) continue;
    if (normaliza(items[j].etiqueta).indexOf(clave) < 0) continue;
    if (!mejor) mejor = items[j];
  }
  // 📦1246 · NO hay excepcion de "un solo contrato": la app NUNCA toma un
  // contrato que no es de la empresa. Medido el 19-dic-2026: con la sesion
  // viva el portal muestra UN SOLO contrato (el de la empresa anterior) y la
  // app lo tomaba sin mirar el nombre: el archivo caia en la carpeta de
  // otra empresa. Sin la excepcion, el flujo se detiene y no se descarga.
  if (!mejor) {
    return {
      ok: false,
      motivo: 'ningun contrato coincide con la empresa ' + (empresa || '(sin empresa)'),
      pantalla: esPantalla,
      contratos: items.map(function (it) { return it.etiqueta; })
    };
  }

  // El elemento que se hace clic: el que lleva el numero o el nombre.
  var destino = mejor.el;
  var cands = mejor.el.querySelectorAll ? mejor.el.querySelectorAll('a, button, [role="button"], [onclick]') : [];
  for (var k = 0; k < cands.length; k++) {
    var t = texto(cands[k]);
    if (!t || t.length > 140) continue;
    if (mejor.numero && t.indexOf(mejor.numero) >= 0) { destino = cands[k]; break; }
    if (mejor.nombre && t.toUpperCase().indexOf(mejor.nombre.toUpperCase()) >= 0) { destino = cands[k]; break; }
  }
  try {
    destino.click();
  } catch (e) {
    return { ok: false, motivo: 'no se pudo hacer clic en el contrato: ' + e.message, pantalla: esPantalla };
  }
  return {
    ok: true,
    etiqueta: mejor.etiqueta,
    nit: mejor.nit,
    numero: mejor.numero,
    nombre: mejor.nombre,
    cuantos: items.length,
    pantalla: esPantalla
  };
})`;

// 📦 1233 — La descarga por la API del portal (endpoint MEDIDO).
//
// El 18-dic-2026 20:32:55, en la sesión real del owner, la SPA pidió el Excel
// a GET /portal/back/accidentality/report?...&reportType=Excel&contractId=69819
// (el explorador de la 1232 lo midió, con token y con las cookies de la
// sesión). Cuando el botón de Excel no se encuentra en la página, la app arma
// esa misma petición con los filtros que MIDÓ y guarda la respuesta.
//
// Lo que NO se hace: adivinar el endpoint. Está medido, con su URL y sus
// parámetros.
const API_EXPORTE = 'https://portalcliente.colmenaseguros.com/portal/back/accidentality/report';

// Los parámetros MEDIDOS de esa petición, con los valores de "Todos" (que es
// lo que la app pone en los filtros del reporte).
const PARAMETROS_EXPORT_MEDIDOS = {
  caseType: '0',
  accidentTypeId: '0',
  origin: 'T',
  coverage: 'T',
  quoteType: '0',
  workerType: 'Ambos',
  pricCases: '0',
  caseResolution1401: '0',
  permanentDisability: '0',
  headquarterCode: '0',
  cityCode: '0',
  branchCode: '0',
  disUser: '0',
  searchType: 'Ocurrencia',
  reportType: 'Excel'
};

function _sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

async function _detectarFormulario(win) {
  try {
    return await win.webContents.executeJavaScript(MEDIR_ENTRADA, true);
  } catch (e) {
    return null;   // la pagina esta en medio de una navegacion
  }
}

/**
 * 📦1229 — El ingreso a la ARL es un CICLO, no un solo intento.
 *
 * Azure AD B2C puede pedir el usuario y la clave en dos pasos distintos (y
 * pedir un captcha o un segundo factor entre medio). Rellenar los dos campos
 * de una sola vez fallaba en el primer paso: la página todavía no tenía el
 * campo de la clave. Por eso el motor vuelve a mirar la página, rellena lo
 * que falte y da "Continuar", hasta que la sesión queda o hasta que la ARL
 * rechaza el acceso.
 *
 * El captcha y el segundo factor NO se tocan: se avisa y la ventana queda a
 * la vista; el owner los resuelve ahí y el ciclo sigue solo.
 */
async function _intentarIngreso(win, usuario, clave, timeoutMs) {
  const limite = Date.now() + (timeoutMs || TIMEOUT_LOGIN_MS);
  let intentos = 0;
  let medido = false;
  // 📦1255 · 6 intentos de 2 s se agotaban en ~12 s: en el log del 22-dic-2026
  // Asel lleno el formulario 4 veces y se rindio antes de que B2C terminara
  // de redirigir (el limite real es TIMEOUT_LOGIN_MS). Se da mas margen sin
  // cambiar el techo de tiempo.
  while (Date.now() < limite && intentos < 10) {
    intentos++;
    if (win.isDestroyed()) return { ok: false, motivo: 'ventana-cerrada' };
    const info = await _detectarFormulario(win);
    if (!info) { await _sleep(800); continue; }
    if (info.hayError) {
      _log('la ARL rechazo el acceso', 'WARN');
      return { ok: false, motivo: 'credenciales-rechazadas', error: info.error };
    }
    if (info.enB2c === false) {
      _log('sesion iniciada en la ARL', 'INFO');
      return { ok: true, motivo: 'sesion-abierta', url: info.url };
    }
    if (info.hayCaptcha || info.hayMfa) {
      // NO se salta: se avisa y el owner lo resuelve en la ventana.
      _log('la ARL pidio una verificacion (captcha o segundo factor): resolvela en la ventana', 'WARN');
      _estado = 'manual';
      // 📦1246 — Aunque la corrida sea automatica, la ventana del portal se
      // muestra: un captcha o un segundo factor NO se puede resolver solo.
      try { win.show(); win.focus(); } catch (e) { /* noop */ }
      _notificarEstado({ requiereVerificacion: true });
    }
    if (!medido) {
      medido = true;
      // 📦 1232: lo que hay en la pagina del login, escrito en el log.
      const desc = (info.inputs || []).map(function (i) {
        return i.tipo + '[' + (i.placeholder || i.name || i.id || '?') + ']';
      }).join(' ');
      _log('el login tiene ' + (info.inputs || []).length + ' inputs: ' + desc, 'INFO');
    }
    let r = null;
    try {
      r = await win.webContents.executeJavaScript(
        RELLENAR_ENTRADA + '(' + JSON.stringify(usuario) + ',' + JSON.stringify(clave) + ')', true);
    } catch (e) {
      r = { ok: false, motivo: e.message };
    }
    if (r && r.ok) {
      _log('formulario llenado (' + (r.llenado || '') + '); esperando la respuesta de la ARL', 'INFO');
      await _sleep(2500);
      continue;
    }
    _log('no se pudo llenar el formulario: ' + (r && r.motivo ? r.motivo : 'sin motivo'), 'WARN');
    await _sleep(900);
  }
  return { ok: false, motivo: 'tiempo' };
}

/**
 * 📦1237 — Guardar (o borrar) las credenciales cifradas al conectar. Solo
 * actua cuando el renderer manda `recordar` explicito: la llamada interna de
 * `exportarReporte` que reusa las credenciales guardadas no trae `recordar` y
 * no debe borrarlas. Nunca se loguea el usuario ni la clave.
 */
function _aplicarRecordar(usuario, clave, recordar) {
  try {
    const mod = require('./arl-credentials');
    const cfg = _configPathFn ? _configPathFn() : null;
    if (!cfg) return;
    if (recordar === true) {
      const ok = mod.saveCredentials(cfg, { usuario: usuario, clave: clave });
      _log(ok ? 'credenciales de la ARL guardadas cifradas' : 'no se pudieron guardar las credenciales de la ARL',
        ok ? 'INFO' : 'WARN');
    } else if (recordar === false) {
      mod.clearCredentials(cfg);
      _log('credenciales de la ARL borradas (no se recordaran)', 'INFO');
    }
  } catch (e) {
    _log('no se pudieron actualizar las credenciales recordadas: ' + e.message, 'WARN');
  }
}

/**
 * Conecta con la ARL: abre el login, rellena el formulario con lo que escribió
 * el owner y espera a que la sesión quede.
 */
async function conectar(params) {
  params = params || {};
  const usuario = String(params.usuario || '').trim();
  const clave = String(params.clave || '');
  if (!usuario || !clave) {
    return {
      success: false,
      error: { code: 'FALTAN_CREDENCIALES', message: 'Escribí el usuario y la clave de la ARL.' }
    };
  }

  try {
    const sesion = _obtenerSesion();
    _configurarDescargas(sesion);
    _configurarExplorador(sesion);

    const win = _obtenerVentana(!!params.silencioso, !!params.mostrarVentana);
    _log('abriendo el portal de la ARL', 'INFO');
    _estado = 'connecting';
    _notificarEstado({});

    if (!win.webContents.getURL()) {
      await win.loadURL(PORTAL_URL);
    }


    const ingreso = await _intentarIngreso(win, usuario, clave);
    if (ingreso.motivo === 'credenciales-rechazadas') {
      if (params.recordar === false) _aplicarRecordar(usuario, clave, false);
      _estado = 'manual';
      return {
        success: false,
        error: { code: 'CREDENCIALES_RECHAZADAS', message: ingreso.error || 'La ARL rechazó las credenciales.' }
      };
    }
    if (ingreso.ok) {
      _estado = 'conectado';
      _aplicarRecordar(usuario, clave, params.recordar);
      _ultimaUrl = ingreso.url || _ultimaUrl;
      _notificarEstado({ url: _ultimaUrl });
      return {
        success: true,
        data: {
          estado: 'conectado',
          url: _ultimaUrl,
          mensaje: 'Conectado a la ARL.'
        }
      };
    }

    // No se pudo completar el ingreso: NO se falla. La ventana queda abierta
    // y el owner termina de entrar a mano (captcha, segundo factor o un
    // portal que cambió).
    _estado = 'manual';
    _aplicarRecordar(usuario, clave, params.recordar);
    _notificarEstado({ requiereVerificacion: true });
    return {
      success: true,
      data: {
        estado: 'manual',
        mensaje: 'La ventana quedó abierta: terminá de ingresar en la ARL y avisá.'
      }
    };
  } catch (e) {
    _log('error al conectar: ' + e.message, 'ERROR');
    _estado = 'cerrado';
    return {
      success: false,
      error: { code: 'ERROR_CONEXION', message: e.message }
    };
  }
}

/**
 * Una ruta que no exista todavia. Si el archivo ya esta (el portal exporta
 * siempre con el mismo nombre), se le pone un numero: NO se pisa nada y NO
 * se borra el reporte anterior.
 */
function _rutaLibre(carpeta, nombre) {
  const base = _nombreSeguro(nombre);
  const destino = path.join(carpeta, base);
  try { if (!fs.existsSync(destino)) return destino; } catch (e) { return destino; }
  const ext = path.extname(base);
  const sinExt = base.slice(0, base.length - ext.length);
  for (let i = 2; i < 200; i++) {
    const cand = path.join(carpeta, sinExt + ' (' + i + ')' + ext);
    try { if (!fs.existsSync(cand)) return cand; } catch (e) { return cand; }
  }
  return destino;
}

// ─── Captura de descargas (el Excel que exporta el portal) ──────────────────

function _nombreSeguro(nombre) {
  return String(nombre || 'descarga').replace(/[\\/:*?"<>|]/g, '_').slice(0, 180);
}

/**
 * Cuando el portal exporta el Excel, Electron lo descarga. Acá se guarda en la
 * carpeta que el renderer dejó preparada (la del submódulo de la empresa) en
 * vez de dejarlo en el Descargas de Windows.
 */
/**
 * 📦1239 — Cierra la ventana del portal cuando el Excel ya esta en disco.
 *
 * El portal deja pegado su modal de "¡Los registros en formato Excel se han
 * descargado exitosamente!" y el owner tiene que cerrarlo a mano: la app ya
 * tiene el archivo (en disco), asi que la ventana se va sola. La SESION
 * (las cookies) sigue viva en la particion persistente: el estado no se toca.
 */
function _cerrarVentanaPortal(despuesMs) {
  const win = _ventana;
  if (!win || win.isDestroyed()) return;
  const cerrar = function () {
    try {
      // Se suelta la ventana ANTES de cerrarla: su propio manejador "closed"
      // pondria el estado en "cerrado", pero la sesion sigue viva.
      if (_ventana === win) _ventana = null;
      win.close();
      _notificarEstado({});
      _log('ventana del portal cerrada', 'INFO');
    } catch (e) { /* noop */ }
  };
  try {
    if (despuesMs) setTimeout(cerrar, despuesMs);
    else cerrar();
  } catch (e) { cerrar(); }
}
/**
 * 📦1246 (fix 7) · El PORTAL baja el Excel SOLO al buscar: la captura
 * llega ~2 s despues del clic y el boton de Excel no existe en esa
 * pantalla (medido el 19-dic-2026, 4 de 4 empresas). Si el archivo ya esta
 * en disco, se USA ese y NO se pide de nuevo por la API: se descargaba
 * DOS veces (medido: 23 archivos en la carpeta de Tempoactiva).
 */
function _excelYaDescargado(cap, params) {
  if (!cap) return null;
  params = params || {};
  _log('el portal ya habia bajado el Excel: no se pide de nuevo (' + cap.ruta + ')', 'INFO');
  _progreso(2, 'done', 78, 'Consulta completada', 'ok');
  _progreso(3, 'running', 90, 'El portal ya bajó el Excel: guardando el archivo…');
  _progreso(3, 'done', 96, 'Excel descargado: ' + cap.nombre, 'ok', { ruta: cap.ruta, nombre: cap.nombre });
  _progreso(4, 'running', 98, 'Revisando el archivo y actualizando la tabla…');
  if (params.silencioso) _cerrarVentanaPortal(0);
  else _cerrarVentanaPortal(600);
  return {
    success: true,
    data: {
      nombre: cap.nombre,
      ruta: cap.ruta,
      carpeta: cap.ruta ? path.dirname(cap.ruta) : null,
      mensaje: 'Excel descargado.'
    }
  };
}
function _configurarDescargas(sesion) {
  if (!sesion || sesion.__kairArlDescargas) return;
  sesion.__kairArlDescargas = true;
  sesion.on('will-download', function (event, item) {
    try {
      const nombre = item.getFilename();
      const url = item.getURL();
      const carpeta = (_destinoPendiente && _destinoPendiente.carpeta) || _carpetaPorDefecto();
      let destino = null;
      if (carpeta) {
        try {
          fs.mkdirSync(carpeta, { recursive: true });
          destino = _rutaLibre(carpeta, nombre);
        } catch (e) {
          destino = null;
        }
      }
      if (destino) {
        item.setSavePath(destino);
      } else {
        // Sin carpeta preparada el archivo se iria al Descargas de Windows:
        // se avisa, porque ahi es donde nadie lo encuentra despues.
        _log('la descarga NO tiene carpeta preparada: va al Descargas de Windows', 'WARN');
      }

      // 📦1238: Electron avisa 'done' con completed | cancelled | interrupted.
      // El evento 'updated' solo trae 'progressing' | 'interrupted' (nunca
      // 'completed'): esperar completed ahi dejaba el Excel descargado sin
      // aviso, sin registro y el export terminaba en timeout.
      item.once('done', function (ev, state) {
        if (state !== 'completed') {
          _log('descarga ' + state + ': ' + nombre, 'WARN');
          return;
        }
        // La ruta final es la que quedo guardada (setSavePath o la que
        // confirme Electron al cerrar el archivo).
        const rutaFinal = (typeof item.getSavePath === 'function' && item.getSavePath()) || destino;
        if (rutaFinal) destino = rutaFinal;
        const registro = {
          nombre: nombre,
          ruta: destino,
          url: url,
          etiqueta: (_destinoPendiente && _destinoPendiente.etiqueta) || 'arl',
          // 📦1247: de que empresa es esta descarga. El renderer solo
          // recarga la tabla si coincide con la empresa que esta mirando:
          // una corrida automatica baja la de todas y la vista abierta no
          // puede mostrar el Excel de otra empresa.
          empresa: (_destinoPendiente && _destinoPendiente.empresa) || null,
          fecha: new Date().toISOString()
        };
        if (destino) {
          _log('descarga capturada: ' + registro.nombre + ' -> ' + destino, 'INFO');
        } else {
          _log('descarga SIN captura: ' + registro.nombre + ' (quedo donde el portal la dejo)', 'WARN');
        }
        _descargas.unshift(registro);
        if (_descargas.length > 50) _descargas.length = 50;
        _notificarEstado({ descarga: registro });
        if (_exportEnCurso) _progreso(3, 'running', 90, 'Descarga capturada: ' + registro.nombre, 'ok', { ruta: registro.ruta, nombre: registro.nombre });
        // 📦1239: el Excel ya esta en disco y la app lo lee sin la ventana:
        // la ventana del portal se cierra sola (su modal de "descargado" no
        // queda pegado esperando que el owner lo cierre).
        // 1240: si hay un export EN CURSO la ventana NO se cierra todavia:
        // el flujo todavia la usa (cerrarla antes de tiempo hacia fallar el
        // clic en "Excel" con "Object has been destroyed" y el archivo se
        // descargaba DOS veces). El cierre va al FINAL del export.
        if (!_exportEnCurso) _cerrarVentanaPortal(800);
      });
    } catch (e) {
      console.error('[ArlColmena] Error capturando la descarga:', e.message);
    }
  });
}

// ─── Explorador de la API que usa la SPA ───────────────────────────────────

// Esto es lo que va a permitir automatizar la exportación en la ronda que
// sigue: en vez de adivinar el endpoint, se registra el que la SPA usa.
/** El cuerpo de una peticion (para buscar el id del contrato). */
function _cuerpoDe(details) {
  try {
    if (!details.uploadData || !details.uploadData.length) return '';
    const partes = details.uploadData.map(function (b) {
      if (!b) return '';
      if (b.data) return b.data.toString('utf8');
      return typeof b === 'string' ? b : '';
    }).join('');
    return partes.slice(0, 2000);
  } catch (e) { return ''; }
}

function _configurarExplorador(sesion) {
  if (!sesion || _exploradorListo) return;
  _exploradorListo = true;
  try {
    sesion.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, function (details, callback) {
      try {
        const t = details.resourceType;
        if (t === 'xhr' || t === 'fetch') {
          _apiReciente.unshift({
            url: details.url,
            metodo: details.method,
            tipo: t,
            cuerpo: _cuerpoDe(details),
            fecha: new Date().toISOString()
          });
          if (_apiReciente.length > 120) _apiReciente.length = 120;
        }
      } catch (e) { /* noop */ }
      callback({});
    });
    // 📦 1232: las cabeceras de la peticion (el token de la sesion). Con esto
    // el endpoint del export se puede MEDIR y despues usar por API.
    sesion.webRequest.onBeforeSendHeaders({ urls: ['*://*/*'] }, function (details, callback) {
      try {
        const t = details.resourceType;
        if (t === 'xhr' || t === 'fetch') {
          const h = details.requestHeaders || {};
          const token = h['Authorization'] || h['authorization'] || '';
          // 1233: el token de la sesion, medido (sirve para pedir el Excel
          // por la API cuando el boton de Excel no aparece en la pagina).
          if (token) {
            _tokenPortal = token;
            _cabecerasPortal = h;
          }
          if (/export|excel|reporte|accidente|evento|prevencion/i.test(details.url)) {
            _log('API: ' + details.method + ' ' + details.url + (token ? ' (con token)' : ''), 'INFO');
          }
          _apiReciente.unshift({
            url: details.url,
            metodo: details.method,
            tipo: t,
            conToken: !!token,
            fecha: new Date().toISOString()
          });
          if (_apiReciente.length > 120) _apiReciente.length = 120;
        }
      } catch (e) { /* noop */ }
      callback({ requestHeaders: details.requestHeaders });
    });
  } catch (e) {
    console.error('[ArlColmena] No se pudo instalar el explorador de API:', e.message);
  }
}

// ─── El reporte y su exportación automática ─────────────────────────────────
//
// 📦 1231 — El owner venía haciendo esto A MANO en el portal (elegir el
// reporte, buscar y exportar el Excel). La app lo hace sola.
//
// Lo que NO se hace aquí: adivinar el endpoint de la API. El portal es una
// SPA detrás de Imperva y su API no se puede leer desde fuera (medido en la
// 📦1229). Lo que se hace es navegar a la PÁGINA del reporte — su URL está
// MEDIDA, es la que usó el owner — y operate sobre lo que hay en pantalla.
//
// Y lo que se automatiza, primero se mide: los botones se localizan por
// texto y por clase, y TODO lo que hay visible en la página queda escrito en
// el log. Si el portal cambia un botón, el log dice cuál es el texto nuevo
// (medido, no adivinado).

/** La URL del reporte, medida el 18-dic-2026 en la sesión del owner. */
const URL_REPORTE = 'https://portalcliente.colmenaseguros.com/reports/accidentalidad-enfermedad/eventos-por-empresa/1.1.6.4.4';
const CLAVE_REPORTE = 'eventos-por-empresa';
const TIMEOUT_REPORTE_MS = 90_000;

/**
 * Lo que hay en la página: la lista de botones visibles con su texto, su
 * clase y sus metadatos. Es lo que queda en el log (para poder ajustar sin
 * adivinar) y lo que devuelve el handler cuando el export necesita que el
 * owner lo haga a mano.
 */
const MEDIR_PAGINA = `(function () {
  function visible(el) {
    if (!el) return false;
    // Sin layout (las pruebas con jsdom) no hay rectangulos: se toma visible.
    if (document.body && document.body.getClientRects && document.body.getClientRects().length === 0) return true;
    return el.getClientRects().length > 0;
  }
  function texto(el) {
    var t = (el.innerText || el.textContent || el.value || '');
    return String(t).replace(/\\s+/g, ' ').trim();
  }
  function claseDe(el) {
    var c = el.className;
    if (c && typeof c === 'object' && c.baseVal !== undefined) c = c.baseVal;
    c = (c || '') + ' ';
    var hijos = el.querySelectorAll ? el.querySelectorAll('i, span') : [];
    for (var i = 0; i < hijos.length && i < 8; i++) {
      var hc = hijos[i].className;
      if (hc && typeof hc === 'object' && hc.baseVal !== undefined) hc = hc.baseVal;
      if (hc) c += hc + ' ';
    }
    return String(c).toLowerCase();
  }
  var todos = document.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]');
  var lista = [];
  for (var i = 0; i < todos.length; i++) {
    var el = todos[i];
    if (!visible(el)) continue;
    lista.push({
      texto: texto(el).slice(0, 60),
      tag: el.tagName,
      id: el.id || '',
      clase: claseDe(el).slice(0, 120),
      meta: ((el.getAttribute('title') || '') + ' ' + (el.getAttribute('aria-label') || '')).trim().slice(0, 80),
      descarga: el.getAttribute('download') !== null
    });
  }
  var h1 = document.querySelector('h1, h2, h3, h4');
  return {
    url: location.href,
    titulo: h1 ? String(h1.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 80) : '',
    total: lista.length,
    botones: lista.slice(0, 60)
  };
})()`;

/**
 * Hace clic en el mejor candidato para un boton. 'modo' = 'buscar' | 'excel'.
 * El candidato se elige por texto, por metadatos y por clase (el portal usa
 * bootstrap-icons: el boton de Excel trae la clase bi-file-earmark-excel).
 */
const CLIC_BOTON = `(function (modo) {
  function visible(el) {
    if (!el) return false;
    // Sin layout (las pruebas con jsdom) no hay rectangulos: se toma visible.
    if (document.body && document.body.getClientRects && document.body.getClientRects().length === 0) return true;
    return el.getClientRects().length > 0;
  }
  function texto(el) {
    var t = (el.innerText || el.textContent || el.value || '');
    return String(t).replace(/\\s+/g, ' ').trim().toLowerCase();
  }
  function claseDe(el) {
    var c = el.className;
    if (c && typeof c === 'object' && c.baseVal !== undefined) c = c.baseVal;
    c = (c || '') + ' ';
    var hijos = el.querySelectorAll ? el.querySelectorAll('i, span') : [];
    for (var i = 0; i < hijos.length && i < 8; i++) {
      var hc = hijos[i].className;
      if (hc && typeof hc === 'object' && hc.baseVal !== undefined) hc = hc.baseVal;
      if (hc) c += hc + ' ';
    }
    return String(c).toLowerCase();
  }
  function metaDe(el) {
    return ((el.getAttribute('title') || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('data-title') || '')).toLowerCase();
  }
  function puntuar(el, modo) {
    var t = texto(el);
    var c = claseDe(el);
    var m = metaDe(el);
    var p = 0;
    if (modo === 'buscar') {
      if (t === 'buscar') p = 100;
      else if (t.indexOf('buscar') === 0) p = 90;
      else if (t.indexOf('buscar') >= 0) p = 70;
      if (c.indexOf('bi-search') >= 0 || c.indexOf('fa-search') >= 0 || c.indexOf('icon-search') >= 0) p = Math.max(p, 85);
    } else {
      if (t.indexOf('excel') >= 0) p = 100;
      else if (m.indexOf('excel') >= 0) p = 95;
      else if (c.indexOf('excel') >= 0) p = 90;
      else if (el.getAttribute('download') !== null) p = 85;
      else if (t.indexOf('exportar') >= 0) p = 75;
      else if (t.indexOf('descargar') >= 0) p = 72;
      else if (m.indexOf('exportar') >= 0 || m.indexOf('descargar') >= 0) p = 65;
    }
    return p;
  }
  var todos = document.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]');
  var mejor = null;
  var mejorPuntaje = 0;
  var vistos = [];
  for (var i = 0; i < todos.length; i++) {
    var el = todos[i];
    if (!visible(el)) continue;
    var p = puntuar(el, modo);
    if (p > 0) vistos.push({ texto: texto(el).slice(0, 40), clase: claseDe(el).slice(0, 60), puntaje: p });
    if (p > mejorPuntaje) { mejorPuntaje = p; mejor = el; }
  }
  if (!mejor) return { ok: false, motivo: 'no se encontro el boton', vistos: vistos.slice(0, 25) };
  var etiqueta = texto(mejor).slice(0, 40) || (mejor.id || mejor.tagName);
  try {
    mejor.click();
  } catch (e) {
    return { ok: false, motivo: 'no se pudo hacer clic: ' + e.message, vistos: vistos.slice(0, 25) };
  }
  return { ok: true, etiqueta: etiqueta, puntaje: mejorPuntaje, vistos: vistos.slice(0, 25) };
})`;

async function _medirPagina(win) {
  try {
    return await win.webContents.executeJavaScript(MEDIR_PAGINA, true);
  } catch (e) {
    return null;   // la pagina esta en medio de una navegacion
  }
}

async function _clicBoton(win, modo) {
  try {
    return await win.webContents.executeJavaScript(CLIC_BOTON + '(' + JSON.stringify(modo) + ')', true);
  } catch (e) {
    return { ok: false, motivo: e.message, vistos: [] };
  }
}

/**
 * Espera a que la pagina del reporte este cargada. 1236: se espera a que
 * EXISTAN LOS FILTROS (no solo los botones): la pagina del portal se arma
 * despues de que carga, y medir antes de tiempo daba cero filtros y el
 * flujo creia que no era la pagina del reporte.
 */
async function _esperarReporte(win, timeoutMs) {
  const limite = Date.now() + (timeoutMs || TIMEOUT_REPORTE_MS);
  let intentos = 0;
  while (Date.now() < limite) {
    if (win.isDestroyed()) return { ok: false, motivo: 'ventana-cerrada' };
    intentos++;
    try {
      const url = win.webContents.getURL();
      if (url && url.indexOf(CLAVE_REPORTE) >= 0) {
        const medir = await _medirReporte(win);
        const filtros = medir ? ((medir.selects || []).length + (medir.combos || []).length) : 0;
        if (filtros > 0) return { ok: true, url: url, filtros: filtros };
        if (intentos % 5 === 0) _log('esperando los filtros del reporte... (intento ' + intentos + ')', 'INFO');
      }
    } catch (e) { /* la pagina esta navigating */ }
    await _sleep(900);
  }
  return { ok: false, motivo: 'timeout' };
}

/**
 * 📦 1231 — La app hace sola lo que el owner hacia a mano: abre el reporte,
 * busca y exporta el Excel. Si un boton no aparece, NO se adivina: se deja
 * la ventana a la vista y se avisa (el archivo se guarda igual, porque la
 * descarga ya esta capturada).
 */
// 📦 1232 — La pantalla "Selecciona un modulo" y los filtros del reporte.
async function _clicModulo(win) {
  try {
    return await win.webContents.executeJavaScript(CLIC_MODULO, true);
  } catch (e) {
    return { ok: false, motivo: e.message };
  }
}

async function _medirReporte(win) {
  try {
    const r = await win.webContents.executeJavaScript(MEDIR_REPORTE, true);
    // 1236: si la medicion fallo, el log dice POR QUE (antes se caia en
    // silencio y el flujo se detenia sin explicacion).
    if (r && r.error) _log('la medicion del reporte fallo: ' + r.error, 'WARN');
    return r;
  } catch (e) {
    _log('la medicion del reporte no se pudo ejecutar: ' + e.message, 'WARN');
    return null;
  }
}

async function _llenarReporte(win, iso) {
  try {
    return await win.webContents.executeJavaScript(LLENAR_REPORTE + '(' + JSON.stringify(iso) + ')', true);
  } catch (e) {
    return { ok: false, motivo: e.message, puestos: [] };
  }
}

/** 1235: los desplegables de Material y el calendario de las fechas. */
async function _llenarMaterial(win, iso) {
  try {
    return await win.webContents.executeJavaScript(LLENAR_MATERIAL + '(' + JSON.stringify(iso) + ')', true);
  } catch (e) {
    return { ok: false, motivo: e.message, puestos: [], problemas: [] };
  }
}

/**
 * Las fechas del filtro: del 1 de enero de 2016 hasta hoy. El owner pidió que
 * el reporte de la ARL traiga el histórico completo desde 2016, no solo el año
 * en curso.
 */
function _fechasFiltro() {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const dd = String(hoy.getDate()).padStart(2, '0');
  const mm = String(hoy.getMonth() + 1).padStart(2, '0');
  return {
    desdeDm: '01/01/2016',
    hastaDm: dd + '/' + mm + '/' + anio,
    desde: '2016-01-01',
    hasta: anio + '-' + mm + '-' + dd
  };
}
/**
 * 📦1246 · La pantalla de contratos del portal. URL MEDIDA el 19-dic-2026
 * (salio en el error del flujo: "ERR_ABORTED (-3) loading
 * https://portalcliente.colmenaseguros.com/portal-selection").
 */
const PANTALLA_CONTRATOS = 'https://portalcliente.colmenaseguros.com/portal-selection';

/**
 * 📦1246 · El portal es una SPA y sigue moviendose: antes de tocarlo se
 * espera a que la pagina termine de cargar (si no, una navegacion aborta a
 * la otra: ERR_ABORTED -3, medido el 19-dic-2026 con Temposum).
 */
async function _esperarPaginaQuieta(win, limiteMs) {
  const limite = Date.now() + (limiteMs || 12000);
  while (Date.now() < limite) {
    try {
      if (win.isDestroyed()) return false;
      if (!win.webContents.isLoading()) return true;
    } catch (e) { return false; }
    await _sleep(300);
  }
  return false;
}

/**
 * 📦1246 · Abrir la pantalla de contratos (URL medida) cuando la lista no
 * esta a la vista: sin ella no hay donde elegir el contrato de la empresa.
 */
async function _abrirPantallaDeContratos(win) {
  try {
    _log('se abre la pantalla de contratos del portal (URL medida)', 'INFO');
    try {
      await win.loadURL(PANTALLA_CONTRATOS);
    } catch (e) {
      if (!/ERR_ABORTED|-3/.test(String(e && e.message))) throw e;
      // 📦1255 · La SPA puede seguir navigating: se espera y se reintenta,
      // como la carga del reporte.
      _log('la carga de la pantalla de contratos se aborto (la pagina seguia moviendose): se espera y se reintenta', 'WARN');
      await _esperarPaginaQuieta(win, 12000);
      await win.loadURL(PANTALLA_CONTRATOS);
    }
    await _esperarPaginaQuieta(win, 12000);
    return true;
  } catch (e) {
    _log('no se pudo abrir la pantalla de contratos: ' + e.message, 'WARN');
    return false;
  }
}
/**
 * 📦1255 · La pantalla de contratos es una SPA: despues de cargar
 * `/portal-selection`, la lista tarda en pintarse (medido el 22-dic-2026: se
 * abrio la pantalla y ~1 s despues `_seleccionarContrato` corrio con la lista
 * todavia vacia → SIN_CONTRATO). Se reintenta la eleccion mientras la lista
 * no este; si la lista ya se pinto y el contrato de la empresa no esta, se
 * corta y se devuelve el motivo (no se adivina ni se espera de mas).
 */
async function _esperarYSeleccionarContrato(win, empresa) {
  const limite = Date.now() + 12000;
  let r = null;
  let intentos = 0;
  while (Date.now() < limite) {
    intentos++;
    r = await _seleccionarContrato(win, empresa);
    if (r && r.ok) return r;
    if (r && r.contratos && r.contratos.length) return r;
    if (intentos % 3 === 0) {
      _log('esperando la lista de contratos del portal... (intento ' + intentos + ')', 'INFO');
    }
    await _sleep(700);
  }
  return r || { ok: false, motivo: 'la lista de contratos no aparecio a tiempo' };
}
/**
 * 📦1233 — Elegir el contrato. Los reportes del portal viven dentro de un
 * contrato: sin elegirlo, la pagina no deja cargar el reporte y el flujo se
 * queda en "Selecciona el contrato".
 */
async function _seleccionarContrato(win, empresa) {
  try {
    const r = await win.webContents.executeJavaScript(
      SELECCIONAR_CONTRATO + '(' + JSON.stringify(empresa || '') + ')', true);
    if (r && r.ok) {
      _log('contrato elegido: ' + r.etiqueta + ' (nit ' + (r.nit || '?') + ')', 'INFO');
    } else if (r && r.pantalla) {
      _log('no se pudo elegir el contrato: ' + (r.motivo || 'sin motivo'), 'WARN');
      if (r.contratos && r.contratos.length) {
        _log('contratos que hay: ' + r.contratos.join(' | '), 'WARN');
      }
    }
    return r;
  } catch (e) {
    return { ok: false, motivo: e.message };
  }
}

/**
 * El id del contrato, MEDIDO. 1235: se busca en las URLs de la SPA, en los
 * cuerpos de las peticiones y en las cookies de la sesion.
 */
async function _contractIdMedido() {
  for (let i = 0; i < _apiReciente.length; i++) {
    const m = String((_apiReciente[i] || {}).url || '').match(/[?&](?:contractId|consecutiveContract|contratoId)=(\d+)/i);
    if (m) return m[1];
  }
  for (let i = 0; i < _apiReciente.length; i++) {
    const c = String((_apiReciente[i] || {}).cuerpo || '');
    const m = c.match(/"(?:contractId|consecutiveContract|contratoId)"\s*:\s*"?(\d+)/i);
    if (m) return m[1];
  }
  try {
    const cookies = await _obtenerSesion().cookies.get({ url: PORTAL_URL });
    for (const c of cookies || []) {
      const m = String(c.value || '').match(/(?:contract|contrato)[^0-9]{0,12}(\d{4,8})/i);
      if (m) return m[1];
    }
    for (const c of cookies || []) {
      if (/contract|contrato/i.test(String(c.name || ''))) {
        const m = String(c.value || '').match(/(\d{4,8})/);
        if (m) return m[1];
      }
    }
  } catch (e) { /* noop */ }
  return '';
}

/**
 * 📦1255 · El id del contrato de LA EMPRESA con la que se esta trabajando.
 *
 * Medido el 22-dic-2026 (corrida manual desde configuracion): `_contractIdMedido`
 * busca en TODA la lista de peticiones de la sesion, sin importar de que empresa
 * eran. Cuando el boton de Excel no aparecia y se pedia el archivo por la API,
 * Aseplus y Asel recibian el `contractId` de Temposum (el ultimo medido) y la
 * ARL respondia 401 ("El contrato no coincide").
 *
 * Ahora solo se miran las peticiones hechas DESPUES del marcador (`desdeApi`,
 * tomado antes de elegir el contrato): la primera es la de la propia empresa
 * ("company/by-identification?...contractNumber=<id>&...&identification=<NIT>"),
 * que es la exacta. Si no esta, el HTML de la pagina y, por ultimo, la cookie
 * de la sesion actual. Nunca se toma el id de otra empresa.
 */
async function _contractIdDeLaEmpresa(win, contrato, desdeApi) {
  const total = (typeof desdeApi === 'number')
    ? Math.max(0, _apiReciente.length - desdeApi)
    : _apiReciente.length;
  const nuevas = _apiReciente.slice(0, total);
  const nit = String((contrato && contrato.nit) || '').replace(/\D/g, '');
  // 1) La peticion de la EMPRESA elegida (trae su NIT y el id del contrato).
  if (nit) {
    for (let i = 0; i < nuevas.length; i++) {
      const url = String((nuevas[i] || {}).url || '');
      if (url.indexOf('identification=' + nit) < 0) continue;
      const m = url.match(/[?&](?:contractNumber|contractId|consecutiveContract)=(\d+)/i);
      if (m) {
        _log('contrato de la empresa (la peticion de ' + nit + '): ' + m[1], 'INFO');
        return m[1];
      }
    }
  }
  // 2) El HTML de la pagina del reporte ("authContractId<numero>").
  try {
    const crudo = await win.webContents.executeJavaScript(
      "(function(){var h='';try{h=document.documentElement.innerHTML;}catch(e){}" +
      "var m=/authContractId[^0-9]{0,12}(\\d{3,10})/.exec(h);" +
      "return m?m[1]:'';})()", true);
    const val = String(crudo || '').trim();
    if (val) {
      _log('contrato de la empresa (del HTML de la pagina): ' + val, 'INFO');
      return val;
    }
  } catch (e) { /* noop */ }
  // 3) Las peticiones de ESTA empresa (URLs y cuerpos), siempre despues del
  //    marcador: las anteriores pueden ser de la empresa anterior.
  for (let i = 0; i < nuevas.length; i++) {
    const url = String((nuevas[i] || {}).url || '');
    if (nit && url.indexOf('identification=') >= 0 && url.indexOf('identification=' + nit) < 0) continue;
    const m = url.match(/[?&](?:contractId|consecutiveContract|contratoId|contractNumber)=(\d+)/i);
    if (m) return m[1];
  }
  for (let i = 0; i < nuevas.length; i++) {
    const c = String((nuevas[i] || {}).cuerpo || '');
    const m = c.match(/"(?:contractId|consecutiveContract|contratoId|contractNumber)"\s*:\s*"?(\d+)/i);
    if (m) return m[1];
  }
  // 4) La cookie de ESTA sesion (se limpio al reiniciar: no es de otra empresa).
  try {
    const cookies = await _obtenerSesion().cookies.get({ url: PORTAL_URL });
    for (const c of cookies || []) {
      const m = String(c.value || '').match(/(?:contract|contrato)[^0-9]{0,12}(\d{4,8})/i);
      if (m) return m[1];
    }
    for (const c of cookies || []) {
      if (/contract|contrato/i.test(String(c.name || ''))) {
        const m = String(c.value || '').match(/(\d{4,8})/);
        if (m) return m[1];
      }
    }
  } catch (e) { /* noop */ }
  return '';
}

/**
 * La peticion de export, con los filtros MEDIDOS en la pagina. Lo que no se
 * puede medir (los filtros que no aparecen en la pagina) queda con el valor
 * medido de la sesion del owner ("Todos").
 */
function _parametrosExport(medir, contrato, fechas, contractId) {
  const params = Object.assign({}, PARAMETROS_EXPORT_MEDIDOS);
  const selects = (medir && medir.selects) || [];
  for (const s of selects) {
    const nombre = s.name || s.id || '';
    if (!nombre) continue;
    if (Object.prototype.hasOwnProperty.call(params, nombre)) params[nombre] = s.valor;
  }
  if (fechas) {
    params.startDate = fechas.desde;
    params.endDate = fechas.hasta;
  }
  if (contrato && contrato.numero) params.withNumWith = contrato.numero;
  if (contractId) params.contractId = contractId;
  return params;
}

/** La ruta donde se guarda el Excel (la carpeta que preparo el renderer). */
function _destinoApi() {
  const carpeta = (_destinoPendiente && _destinoPendiente.carpeta) || _carpetaPorDefecto();
  if (!carpeta) return '';
  try {
    fs.mkdirSync(carpeta, { recursive: true });
    return _rutaLibre(carpeta, 'ReporteEventosEmpresaAT.xls');
  } catch (e) {
    return '';
  }
}

/**
 * 1240 — La API de la ARL NO devuelve el .xls crudo: devuelve un JSON con el
 * archivo adentro. MEDIDO el 19-dic-2026: {"bytes": "<base64 del .xls>"}.
 */
function _esJsonBuffer(buf) {
  if (!buf || !buf.length) return false;
  const t = buf.slice(0, 64).toString('utf8').trim();
  return t.charAt(0) === '{' || t.charAt(0) === '[';
}

/** ¿Este buffer es un Excel de verdad? (OLE2 del .xls o ZIP del .xlsx) */
function _pareceExcelBin(buf) {
  if (!buf || buf.length < 4) return false;
  if (buf[0] === 0xD0 && buf[1] === 0xCF && buf[2] === 0x11 && buf[3] === 0xE0) return true;
  if (buf[0] === 0x50 && buf[1] === 0x4B) return true;
  return false;
}

/** Desempaqueta el JSON de la API y devuelve el Excel en crudo. */
function _desempaquetarExcelJson(buf) {
  let obj = null;
  try {
    obj = JSON.parse(buf.toString('utf8'));
  } catch (e) {
    return { ok: false, motivo: 'la API devolvio un JSON que no se pudo leer' };
  }
  if (!obj || typeof obj !== 'object') {
    return { ok: false, motivo: 'la API devolvio algo que no es el Excel' };
  }
  const claves = ['bytes', 'data', 'content', 'file'];
  let base64 = null;
  let usada = null;
  for (let i = 0; i < claves.length; i++) {
    if (typeof obj[claves[i]] === 'string' && obj[claves[i]].length) {
      base64 = obj[claves[i]];
      usada = claves[i];
      break;
    }
  }
  if (!base64) {
    return { ok: false, motivo: 'la API devolvio un JSON sin la clave "bytes" (el Excel no se pudo guardar)' };
  }
  const limpio = base64.indexOf('base64,') >= 0 ? base64.slice(base64.indexOf('base64,') + 7) : base64;
  const bin = Buffer.from(limpio, 'base64');
  if (!bin.length) {
    return { ok: false, motivo: 'la API devolvio el Excel vacio' };
  }
  if (!_pareceExcelBin(bin)) {
    return { ok: false, motivo: 'lo que devolvio la API no es un Excel (' + bin.length + ' bytes)' };
  }
  return { ok: true, buffer: bin, clave: usada };
}

/**
 * Descarga el Excel por la API del portal: el MISMO archivo, pedido con la
 * MISMA sesion, por el endpoint MEDIDO. Solo se usa cuando el boton de Excel
 * no aparece en la pagina.
 */
async function _descargarPorApi(destino, params) {
  // 📦1255 · La autorizacion es la MISMA del 3.2.1 (📦1253): primero la
  // cookie "token" de la sesion (la ARL la renueva al cambiar de contrato) y
  // solo si no esta, el ultimo Authorization medido. Medido el 22-dic-2026:
  // Temposum eligio su contrato pero la API respondio 401 con el token viejo.
  const autorizacion = await _autorizacionDeLaPortal();
  if (!autorizacion) return { ok: false, motivo: 'la sesion todavia no tiene token medido' };
  const qs = Object.keys(params).map(function (k) {
    return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
  }).join('&');
  const url = API_EXPORTE + '?' + qs;
  const sesion = _obtenerSesion();
  let cookie = '';
  try {
    const cookies = await sesion.cookies.get({ url: PORTAL_URL });
    if (cookies && cookies.length) {
      cookie = cookies.map(function (c) { return c.name + '=' + c.value; }).join('; ');
    }
  } catch (e) { cookie = ''; }
  const headers = { Authorization: autorizacion, Accept: '*/*' };
  if (cookie) headers.Cookie = cookie;
  _log('API: GET ' + url, 'INFO');
  return await new Promise(function (resolve) {
    const partes = [];
    let req;
    try {
      req = https.request(url, { method: 'GET', headers: headers }, function (res) {
        res.on('data', function (d) { partes.push(d); });
        res.on('end', function () {
          const buf = Buffer.concat(partes);
          if (res.statusCode !== 200) {
            resolve({ ok: false, motivo: 'la API respondio HTTP ' + res.statusCode + ' (' + buf.length + ' bytes)' });
            return;
          }
          // 1240: la API responde un JSON con el Excel adentro, no el .xls
          // crudo: si se guarda tal cual, el archivo en disco NO es un Excel
          // y el lector no lo entiende (la app avisa "no se pudo leer").
          let archivo = buf;
          let nota = '';
          if (_esJsonBuffer(buf)) {
            const desempaquetado = _desempaquetarExcelJson(buf);
            if (!desempaquetado.ok) {
              _log('la API devolvio algo que no es el Excel: ' + desempaquetado.motivo, 'WARN');
              resolve({ ok: false, motivo: desempaquetado.motivo });
              return;
            }
            archivo = desempaquetado.buffer;
            nota = ' (el JSON de la API se desempaquetó: clave "' + desempaquetado.clave + '")';
          }
          try {
            fs.writeFileSync(destino, archivo);
          } catch (e) {
            resolve({ ok: false, motivo: 'no se pudo guardar el archivo: ' + e.message });
            return;
          }
          resolve({ ok: true, ruta: destino, bytes: archivo.length, url: url, nota: nota });
        });
      });
    } catch (e) {
      resolve({ ok: false, motivo: 'no se pudo llamar la API: ' + e.message });
      return;
    }
    req.on('error', function (e) { resolve({ ok: false, motivo: 'error de red: ' + e.message }); });
    req.end();
  });
}

/**
 * 📦1246 · En una corrida AUTOMATICA cada empresa entra con su PROPIA
 * sesion.
 *
 * Medido el 19-dic-2026: el portal **recuerda el ultimo contrato elegido**.
 * Con la sesion viva, la segunda empresa caia en el reporte de la primera
 * (la SPA pidio `consecutiveContract=60307`, el de Tempoactiva) y no habia
 * lista de contratos donde elegir el suyo: la corrida se detenia y esa
 * empresa se quedaba sin descargar. Entrar de nuevo (con las credenciales
 * guardadas de este equipo) deja al portal en la PANTALLA DE CONTRATOS,
 * que es donde hay que estar.
 *
 * Solo se toca la sesion del portal de la ARL (su particion propia):
 * ni la base ni el resto de la app se enteran.
 */
async function _reiniciarSesionPortal() {
  _estado = 'cerrado';
  // 📦1255 · La ventana de la sesion anterior se CIERRA: si la empresa
  // anterior fallo, quedo viva en el reporte (o en la pantalla de contratos)
  // y al conectar de nuevo `conectar()` no navegaba al login porque la URL
  // no estaba vacia; `_intentarIngreso` veia `enB2c === false` y daba la
  // sesion por abierta sobre esa pagina vieja (medido el 22-dic-2026 con
  // Aseplus: "sesion iniciada" en 31 ms y SIN_CONTRATO; con Asel: login
  // repetido sobre la pagina vieja). Con la ventana cerrada, `conectar()`
  // abre una nueva en el login del portal.
  _cerrarVentanaPortal(0);
  await _sleep(250);
  _tokenPortal = '';
  _cabecerasPortal = {};
  try {
    const sesion = _obtenerSesion();
    // 📦1246 · La API que EXISTE: `cookies.clear()` no existe en Electron
    // (medido el 19-dic-2026: "sesion.cookies.clear is not a function" y la
    // sesion NO se reiniciaba, que es justo lo que hacia falta).
    if (typeof sesion.clearStorageData === 'function') {
      await sesion.clearStorageData();
    } else {
      const cookies = await sesion.cookies.get({ url: PORTAL_URL });
      for (const c of cookies || []) await sesion.cookies.remove(PORTAL_URL, c.name);
    }
    _log('sesion del portal reiniciada (cada empresa entra con la suya)', 'INFO');
  } catch (e) {
    _log('no se pudo reiniciar la sesion del portal: ' + e.message, 'WARN');
  }
  // 📦1255 · La lista de peticiones es de la sesion ANTERIOR: si queda, el id
  // del contrato de la empresa anterior se cuela en la siguiente (medido el
  // 22-dic-2026: Aseplus y Asel pidieron el Excel con el contrato de Temposum
  // y la ARL respondio 401 "El contrato no coincide").
  _apiReciente = [];
}

/**
 * 📦1246 — Preparar donde cae la proxima descarga. Lo usa el boton del 3.2.3
 * (por IPC) y la corrida automatica (por funcion): es la MISMA regla, asi que
 * el archivo automatico cae en la carpeta de la empresa igual que el manual.
 */
function prepararDescarga(params) {
  params = params || {};
  // 📦1247 — Mientras hay un export en curso la carpeta NO se cambia: la
  // descarga que esta por caer es de la empresa que ya lo preparo. Si se
  // mezclara, el Excel de una empresa terminaria en la carpeta de otra.
  if (_exportEnCurso) {
    return {
      success: false,
      error: { code: 'EXPORT_EN_CURSO', message: 'Ya hay una descarga de la ARL en curso.' }
    };
  }
  _destinoPendiente = {
    carpeta: params.carpeta || null,
    etiqueta: params.etiqueta || 'arl',
    empresa: params.empresa || null
  };
  return { success: true, data: { preparado: true } };
}

async function exportarReporte(params) {
  params = params || {};
  // 📦1246 — Una sola descarga a la vez: la ARL tiene una sola sesion y una
  // sola ventana. Si ya hay una en curso, esta no se encadena encima.
  if (_exportEnCurso) {
    return {
      success: false,
      error: { code: 'EXPORT_EN_CURSO', message: 'Ya hay una descarga de la ARL en curso.' }
    };
  }
  // 1240: mientras el export este corriendo, la ventana del portal NO se
  // cierra sola: el cierre va al FINAL del export (ver _exportarReporteFlujo).
  _exportEnCurso = true;
  let temporizador = null;
  try {
    // 📦1246 · El export tiene un RELOJ: si el portal se cuelga (o su
    // ventana se cierra a mitad de camino), el flujo NO puede quedarse
    // esperando para siempre. Medido el 19-dic-2026: la corrida se colgo en
    // la segunda empresa y el cerrojo de "ya hay una descarga en curso"
    // quedo puesto (ninguna corrida futura volvia a arrancar).
    const res = await Promise.race([
      _exportarReporteFlujo(params),
      new Promise(function (resolver) {
        temporizador = setTimeout(function () {
          _log('el export no termino a tiempo (se corta la corrida de esta empresa)', 'WARN');
          resolver({
            success: false,
            error: {
              code: 'TIMEOUT_EXPORT',
              message: 'El portal de la ARL no respondio a tiempo.'
            }
          });
        }, TIMEOUT_EXPORT_MS);
      })
    ]);
    // 📦1248: el aviso de fin (bien o mal) para el botón del 3.2.3.
    if (res && res.success) {
      _progresoFin(true, '');
    } else {
      const msg = (res && res.error && res.error.message) || 'No se pudo descargar el Excel de la ARL.';
      _progresoFin(false, msg);
    }
    return res;
  } finally {
    if (temporizador) clearTimeout(temporizador);
    _exportEnCurso = false;
  }
}

/**
 * 📦1246 · Un export NUNCA puede quedar esperando para siempre.
 *
 * Lo midio la corrida real del 19-dic-2026: la ventana del portal se
 * cerraba al terminar la empresa #1 y la empresa #2 ya la estaba
 * usando. Su `executeJavaScript` quedo esperando una ventana destruida y
 * la promesa NUNCA se resolvio: la corrida se colgo y el cerrojo de
 * "ya hay una descarga en curso" quedo puesto (ninguna corrida futura
 * volvia a arrancar).
 *
 * El export se racing contra un reloj (en `exportarReporte`): si se vence,
 * se devuelve un error entendible, el cerrojo se libera y la corrida sigue
 * con la siguiente empresa (una empresa colgada no puede tumbar a las
 * demas). El flujo NO cambia de forma: los tests de la familia ARL lo leen
 * por su nombre y por su secuencia.
 */
const TIMEOUT_EXPORT_MS = 6 * 60 * 1000;

async function _exportarReporteFlujo(params) {
  params = params || {};
  // 1234: el log dice si el flujo de descarga arranco. Antes, si el owner
  // presionaba "Conectar", no habia NI UNA linea de export en el log y no
  // se podia saber si el flujo habia arrancado.
  _log('arranca la descarga del Excel (empresa: ' + (params.empresa || 'sin empresa') + ')', 'INFO');
  // 📦1248: arranca el aviso de progreso para el botón del 3.2.3.
  _progresoIniciar(params.empresa || (_destinoPendiente && _destinoPendiente.empresa) || null, params.silencioso ? 'automatico' : 'manual');
  _progreso(1, 'running', 4, 'Abriendo el portal de la ARL Colmena…');
  try {
    const sesion = _obtenerSesion();
    _configurarDescargas(sesion);
    _configurarExplorador(sesion);

    // 📦1246 — En una corrida AUTOMATICA cada empresa entra con su propia
    // sesion: el portal recuerda el ULTIMO contrato elegido y, con la sesion
    // viva, la segunda empresa caia en el reporte de la primera (medido el
    // 19-dic-2026: Temposum, Aseplus y Asel se quedaron sin descargar).
    if (params.silencioso) _progreso(1, 'running', 8, 'Reiniciando la sesión del portal para ' + (params.empresa || 'la empresa') + '…');
    if (params.silencioso) await _reiniciarSesionPortal();

    // 1) La sesion tiene que estar viva. Si no, se usa lo que el owner dejo
    //    cifrado en este equipo (si guardo "Recordar en este equipo").
    if (_estado !== 'conectado') {
      let cred = null;
      try {
        const mod = require('./arl-credentials');
        const cfg = _configPathFn ? _configPathFn() : null;
        cred = mod.hasCredentials(cfg) ? mod.loadCredentials(cfg) : null;
      } catch (e) { cred = null; }
      if (!cred || !cred.usuario) {
        _progreso(1, 'error', null, 'Primero conectate con la ARL: no hay credenciales guardadas en este equipo.', 'err');
        return {
          success: false,
          error: { code: 'CONECTATE_PRIMERO', message: 'Primero conectate con la ARL.' }
        };
      }
      _progreso(1, 'running', 12, 'Ingresando con las credenciales guardadas de este equipo…');
      const ingreso = await conectar({
        usuario: cred.usuario,
        clave: cred.clave,
        silencioso: !!params.silencioso,
        mostrarVentana: !!params.mostrarVentana
      });
      if (!ingreso.success) {
        _progreso(1, 'error', null, (ingreso.error && ingreso.error.message) || 'No se pudo iniciar sesión en la ARL.', 'err');
        return ingreso;
      }
      if (ingreso.data && ingreso.data.estado === 'manual') {
        _progreso(1, 'running', 16, 'La ARL pide verificación: resolvela en la ventana del portal.', 'warn');
      } else {
        _progreso(1, 'running', 24, 'Credenciales aceptadas · sesión iniciada', 'ok');
      }
    } else {
      _progreso(1, 'running', 14, 'Reutilizando la sesión de la ARL');
    }
    _progreso(1, 'done', 25, 'Sesión de la ARL lista', 'ok');
    _progreso(2, 'running', 28, 'Entrando a Oficina Digital…');

    // 2) La ventana del portal, a la vista (el owner puede tomar el control).
    // 📦1246 — En una corrida AUTOMATICA la ventana no salta a la vista: solo
    // se muestra si la ARL pide una verificacion (ver _intentarIngreso).
    const win = _obtenerVentana(!!params.silencioso, !!params.mostrarVentana);
    if (!params.silencioso || params.mostrarVentana) {
      try { win.show(); win.focus(); } catch (e) { /* noop */ }
    }
    // 📦1246 — Una ventana NUEVA (la empresa anterior la dejo cerrada) llega
    // en BLANCO: hay que abrirle el portal. Sin esto, el flujo se queda
    // esperando una pagina que nunca llega (medido el 19-dic-2026: la
    // corrida de las 20:31 se colgo en la segunda empresa por esto). La
    // sesion vive en la particion: entra sin usuario y clave.
    try {
      if (!win.webContents.getURL()) {
        _log('ventana nueva: se abre el portal de la ARL', 'INFO');
        await win.loadURL(PORTAL_URL);
      }
    } catch (e) {
      _log('no se pudo abrir el portal en la ventana nueva: ' + e.message, 'WARN');
    }

    // 3) La pantalla "Selecciona un modulo": los reportes estan en OFICINA DIGITAL.
    const modulo = await _clicModulo(win);
    if (modulo && modulo.ok) {
      _log('modulo elegido: ' + modulo.etiqueta, 'INFO');
      _progreso(2, 'running', 34, 'Módulo elegido: ' + modulo.etiqueta, 'ok');
      await _sleep(2500);
    } else {
      _progreso(2, 'running', 32, 'Buscando la pantalla de contratos…', 'warn');
    }

    // 1233: la pantalla "Selecciona el contrato". Los reportes viven dentro
    // de un contrato: sin elegirlo, el portal no deja cargar el reporte.
    await _esperarPaginaQuieta(win, 12000);
    // 📦1255 · Marcador para el id del contrato: solo cuentan las peticiones
    // que haga ESTA empresa a partir de aqui (las del login pueden traer el
    // contrato de la empresa anterior: el portal lo recuerda).
    const desdeContrato = _apiReciente.length;
    let contrato = await _seleccionarContrato(win, params.empresa);
    if (!(contrato && contrato.ok) && contrato && contrato.pantalla) {
      // 📦1255 · Es la pantalla de contratos pero la lista todavia no esta:
      // se espera a que la SPA la pinte y se reintenta la eleccion.
      contrato = await _esperarYSeleccionarContrato(win, params.empresa);
    }
    if (!(contrato && contrato.ok)) {
      // 📦1246 · Si la lista de contratos no esta a la vista, se ABRE la
      // pantalla de contratos (URL medida) y se reintenta la eleccion.
      if (await _abrirPantallaDeContratos(win)) {
        contrato = await _esperarYSeleccionarContrato(win, params.empresa);
      }
    }
    if (contrato && contrato.ok) {
      _progreso(2, 'running', 46, 'Contrato de ' + (params.empresa || 'la empresa') + ' elegido' + (contrato.nit ? ' (Nit ' + contrato.nit + ')' : ''), 'ok');
      await _sleep(2500);
      // 1235: la URL despues de elegir el contrato puede llevar el id.
      try { _log('la URL despues de elegir el contrato: ' + (win.webContents.getURL() || '(vacia)'), 'INFO'); } catch (e) { /* noop */ }
    }
    // 📦1246 — En una corrida AUTOMATICA el freno es DURO: si el contrato de
    // ESTA empresa no quedo elegido y medido, la corrida se detiene. El
    // portal seguiria mostrando el contrato de la empresa anterior y el
    // archivo caeria en la carpeta de esta empresa CON LOS DATOS DE OTRA
    // (medido el 19-dic-2026: Temposum, Aseplus y Asel recibieron el
    // reporte de Tempoactiva). En el boton de a mano NO se detiene: la
    // ventana queda lista para que el owner haga clic en el Excel.
    // 📦1246 · El contrato de ESTA empresa es la PUERTA: sin el, el flujo
    // sigue adelante, el portal muestra el reporte de OTRA empresa y el
    // archivo cae en la carpeta de esta con los datos de otra (medido el
    // 19-dic-2026). Si no se pudo elegir, NO se toca el portal: en
    // automatico la corrida se detiene; a mano, la ventana queda lista
    // para que el owner elija el contrato.
    if (!(contrato && contrato.ok)) {
      _log('sin el contrato de ' + (params.empresa || 'la empresa') + ': no se toca el portal', 'WARN');
      _progreso(2, 'error', null, 'No se pudo elegir el contrato de ' + (params.empresa || 'la empresa') + ' en el portal.', 'err');
      return {
        success: false,
        error: {
          code: 'SIN_CONTRATO',
          message: params.silencioso
            ? 'No se pudo elegir el contrato de ' + (params.empresa || 'la empresa') +
              ' en el portal: la corrida se detiene (nadie puede hacer clic a mano).'
            : 'No se pudo elegir el contrato en el portal: revisá la ventana del portal.'
        }
      };
    }
    // 📦1246 · El NIT es la PRUEBA OBJETIVA de que el contrato es el de ESTA
    // empresa: el portal muestra el Nit del contrato y la app tiene el Nit
    // de la empresa (config.companyPaths). Si los dos se conocen y NO
    // coinciden, el archivo seria de otra empresa: no se descarga. Es la
    // garantia que pidio el owner ("que se asegure que esta descargando la
    // empresa con la que requiere").
    if (params.nit && contrato && contrato.ok && contrato.nit &&
        String(contrato.nit).replace(/\D/g, '') !== String(params.nit).replace(/\D/g, '')) {
      _log('el contrato medido es de otra empresa (nit ' + contrato.nit + ' y esta empresa es ' + params.nit + '): no se descarga', 'WARN');
      _progreso(2, 'error', null, 'El contrato del portal es de otra empresa (Nit ' + contrato.nit + ').', 'err');
      return {
        success: false,
        error: {
          code: 'NIT_DISTINTO',
          message: 'El contrato del portal es de otra empresa (Nit ' + contrato.nit +
            '); no se descarga para no dejar el archivo de otra empresa en esta carpeta.'
        }
      };
    }

    // 4) El reporte: la URL medida.
    const urlActual = win.webContents.getURL() || '';
    if (urlActual.indexOf(CLAVE_REPORTE) < 0) {
      _log('abriendo el reporte de la ARL', 'INFO');
      _progreso(2, 'running', 54, 'Abriendo el reporte de accidentes…');
      // 📦1246 · La SPA del portal sigue navigating despues de elegir el
      // contrato: se espera a que la pagina se quiete y, si la carga se
      // aborta, se reintenta (medido el 19-dic-2026: ERR_ABORTED -3 con
      // Temposum).
      await _esperarPaginaQuieta(win, 12000);
      try {
        await win.loadURL(URL_REPORTE);
      } catch (e) {
        if (!/ERR_ABORTED|-3/.test(String(e && e.message))) throw e;
        _log('la carga del reporte se aborto (la pagina seguia moviendose): se espera y se reintenta', 'WARN');
        await _esperarPaginaQuieta(win, 12000);
        await win.loadURL(URL_REPORTE);
      }
    }
    let espera = await _esperarReporte(win);
    let medir = espera.ok ? await _medirReporte(win) : null;
    // 1235: los filtros del portal NO son <select> nativos (son mat-select y
    // un mat-datepicker), asi que tambien cuentan los desplegables.
    let tieneFiltros = !!(medir && ((medir.selects || []).length > 0 || (medir.combos || []).length > 0));
    if (!espera.ok || !medir || !tieneFiltros) {
      // La pagina no es el reporte: se reintenta pasando por el modulo.
      _log('la pagina no es el reporte: se reintenta por el modulo', 'WARN');
      await _clicModulo(win);
      await _sleep(2000);
      await _seleccionarContrato(win, params.empresa);
      await _sleep(2000);
      await win.loadURL(URL_REPORTE);
      espera = await _esperarReporte(win);
      medir = espera.ok ? await _medirReporte(win) : null;
      tieneFiltros = !!(medir && ((medir.selects || []).length > 0 || (medir.combos || []).length > 0));
    }
    // 1235: la medicion se deja escrita SIEMPRE (asi se sabe si la pagina no
    // es la del reporte o si la medicion fallo).
    _log('medicion del reporte: ' + JSON.stringify({
      url: medir ? medir.url : '(sin medicion)',
      select: medir ? (medir.selects || []).length : 0,
      desplegables: medir ? (medir.combos || []).length : 0,
      fechas: medir ? (medir.fechas || []).length : 0
    }).slice(0, 400), 'INFO');
    if (!espera.ok || !medir) {
      _progreso(2, 'error', null, 'No se pudo abrir el reporte de la ARL.', 'err');
      return {
        success: false,
        error: {
          code: 'NO_HAY_REPORTE',
          message: 'No se pudo abrir el reporte de la ARL. Revisá la ventana del portal.'
        }
      };
    }
    _log('el reporte tiene ' + (medir.selects || []).length + ' select, ' + (medir.combos || []).length + ' desplegables y ' + (medir.fechas || []).length + ' campos de fecha', 'INFO');
    _log('filtros medidos: ' + JSON.stringify({
      select: (medir.selects || []).map(function (s) { return (s.name || s.id || '?') + '=' + s.valor; }),
      desplegables: (medir.combos || []).map(function (s) { return (s.etiqueta || s.aria || s.id || '?') + '=' + s.texto; }),
      fechas: (medir.fechas || []).map(function (f) { return (f.placeholder || f.aria || '?') + (f.readonly ? '(solo lectura)' : ''); })
    }).slice(0, 700), 'INFO');

    // 5) Los filtros del reporte: en una sesion nueva vienen vacios.
    _progreso(2, 'running', 58, 'Poniendo los filtros del reporte…');
    const lleno = await _llenarReporte(win, _fechasFiltro());
    if (lleno && lleno.ok) {
      _log('filtros puestos: ' + (lleno.puestos || []).join(' | '), 'INFO');
    } else {
      _log('no se pudieron llenar los filtros: ' + (lleno && lleno.motivo ? lleno.motivo : 'sin motivo'), 'WARN');
    }
    // 1235: los desplegables de Material y el calendario de las fechas.
    const material = await _llenarMaterial(win, _fechasFiltro());
    if (material && material.ok) {
      _log('filtros de Material puestos: ' + (material.puestos || []).join(' | '), 'INFO');
    } else {
      _log('no se pudieron llenar los filtros de Material', 'WARN');
    }
    if (material && material.problemas && material.problemas.length) {
      _log('problemas de los filtros: ' + material.problemas.join(' | '), 'WARN');
    }
    // 1236: se verifica cuantos filtros quedaron vacios (segun la pagina).
    const chequeo = await _medirReporte(win);
    if (chequeo && !chequeo.error) {
      const combos = chequeo.combos || [];
      const vacios = combos.filter(function (c) {
        const t = String(c.texto || '').toLowerCase();
        return !t || t.indexOf('selecciona') >= 0;
      });
      const reqs = combos.filter(function (c) { return c.requerido !== false; });
      const vaciosReq = vacios.filter(function (c) { return c.requerido !== false; });
      const vaciosOpt = vacios.filter(function (c) { return c.requerido === false; });
      _log('filtros que quedaron vacios: ' + vaciosReq.length + ' de ' + reqs.length +
        ' obligatorios (opcionales sin llenar: ' + vaciosOpt.length + ' de ' + combos.length + ')',
        vaciosReq.length ? 'WARN' : 'INFO');
      if (vacios.length) {
        _log('los que quedaron vacios: ' + vacios.map(function (c) {
          return (c.etiqueta || c.aria || c.id || '?') +
            (c.requerido === false ? '(opcional)' : '') +
            (c.deshabilitado ? '(deshabilitado)' : '');
        }).join(' | '), vaciosReq.length ? 'WARN' : 'INFO');
      }
      const fechasMed = chequeo.fechas || [];
      const fechasReq = fechasMed.filter(function (f) { return f.requerido !== false; });
      const fechasVacias = fechasReq.filter(function (f) { return !f.valor; });
      const fechasOptVacias = fechasMed.filter(function (f) {
        return f.requerido === false && !f.valor;
      });
      _log('fechas que quedaron vacias: ' + fechasVacias.length + ' de ' + fechasReq.length +
        ' obligatorias (opcionales sin llenar: ' + fechasOptVacias.length + ' de ' + fechasMed.length + ')',
        fechasVacias.length ? 'WARN' : 'INFO');
    }
    await _sleep(800);
    _progreso(2, 'running', 68, 'Filtros listos · buscando los eventos…', 'ok');

    // 6) Buscar. El boton de Excel solo aparece cuando hay resultados.
    // 📦1246 (fix 7) · La linea de base se toma ANTES del clic: el PORTAL
    // baja el Excel solo al buscar (medido el 19-dic-2026: la captura llega
    // ~2 s despues del clic y el boton de Excel NO existe en esa pantalla).
    const descargasAntesDeBuscar = _descargas.length;
    const busqueda = await _clicBoton(win, 'buscar');
    _log('boton Buscar: ' + JSON.stringify(busqueda), 'INFO');
    _progreso(2, 'running', 74, 'Consulta enviada · esperando el reporte…', 'ok');
    // Si el Excel llega, se USA ese: no se pide de nuevo por la API (se
    // descargaba DOS veces). Si no llega, el flujo sigue igual que antes.
    const limiteBuscar = Date.now() + 8000;
    while (_descargas.length <= descargasAntesDeBuscar && Date.now() < limiteBuscar) {
      await _sleep(400);
    }
    if (_descargas.length > descargasAntesDeBuscar) {
      return _excelYaDescargado(_descargas[0], params);
    }
    await _sleep(4000);
    _progreso(2, 'done', 78, 'Consulta completada', 'ok');

    // 7) Exportar a Excel.
    _progreso(3, 'running', 82, 'Generando el Excel del reporte…');
    const descargasAntes = _descargas.length;
    const excel = await _clicBoton(win, 'excel');
    _log('boton Excel: ' + JSON.stringify(excel), 'INFO');
    if (!excel.ok) {
      // 📦1246 (fix 7) · Si el Excel llego mientras se buscaba, se USA ese:
      // no se pide de nuevo por la API (se descargaba DOS veces).
      if (_descargas.length > descargasAntesDeBuscar) {
        return _excelYaDescargado(_descargas[0], params);
      }
      // 1233: el boton de Excel no aparecio en la pagina. Se pide el MISMO
      // archivo por la API que usa la SPA (endpoint MEDIDO el 18-dic-2026),
      // con los filtros que se midieron. Solo si el contrato esta MEDIDO: si
      // no, el archivo podria traer los datos de otra empresa.
      const destinoApi = _destinoApi();
      // 📦1255 · El id del contrato es el de ESTA empresa (no el ultimo que
      // la sesion haya medido: con el de otra empresa la ARL responde 401).
      const contractId = await _contractIdDeLaEmpresa(win, contrato, desdeContrato);
      if (destinoApi && contrato && contrato.ok && contrato.numero && contractId) {
        const parametros = _parametrosExport(medir, contrato, _fechasFiltro(), contractId);
        _log('el boton de Excel no salio: se pide el archivo por la API (medida)', 'WARN');
        _progreso(3, 'running', 86, 'Pidiendo el Excel por la API del portal…', 'warn');
        const porApi = await _descargarPorApi(destinoApi, parametros);
        if (porApi.ok) {
          _log('Excel descargado por la API: ' + porApi.ruta + ' (' + porApi.bytes + ' bytes)' + (porApi.nota || ''), 'INFO');
          _progreso(3, 'done', 96, 'Excel descargado: ' + path.basename(porApi.ruta), 'ok', { ruta: porApi.ruta, nombre: path.basename(porApi.ruta), bytes: porApi.bytes });
          _progreso(4, 'running', 98, 'Revisando el archivo y actualizando la tabla…');
          // 📦1239: el archivo ya esta en disco: la ventana del portal se cierra.
          // 📦1246 — En una corrida AUTOMATICA NO se cierra: la siguiente
          // empresa reutiliza esa MISMA ventana (y su sesion). Si se cerrara
          // aqui, el flujo de la siguiente empresa se quedaria esperando una
          // ventana destruida y la corrida entera se colgaria (medido el
          // 19-dic-2026: la corrida se colgo en la segunda empresa).
          // 📦1246 — En una corrida AUTOMATICA la ventana se cierra YA: la
          // siguiente empresa necesita una ventana NUEVA (si se reutiliza, el
          // portal sigue en el contrato de la empresa anterior y el archivo
          // cae en la carpeta equivocada con los datos de otra empresa —
          // medido el 19-dic-2026: Temposum, Aseplus y Asel recibieron el
          // reporte de Tempoactiva). Con el boton de a mano se deja 600 ms.
          if (params.silencioso) _cerrarVentanaPortal(0);
          else _cerrarVentanaPortal(600);
          const registro = {
            nombre: path.basename(porApi.ruta),
            ruta: porApi.ruta,
            url: porApi.url,
            etiqueta: (_destinoPendiente && _destinoPendiente.etiqueta) || 'arl',
            // 📦1247: la empresa dueña de esta descarga (mismo contrato que
            // el aviso de will-download).
            empresa: (_destinoPendiente && _destinoPendiente.empresa) || null,
            fecha: new Date().toISOString()
          };
          _descargas.unshift(registro);
          if (_descargas.length > 50) _descargas.length = 50;
          _notificarEstado({ descarga: registro });
          return {
            success: true,
            data: {
              nombre: registro.nombre,
              ruta: registro.ruta,
              carpeta: path.dirname(registro.ruta),
              mensaje: 'Excel descargado.'
            }
          };
        }
        _log('la API no sirvio el Excel: ' + porApi.motivo, 'WARN');
        _progreso(3, 'running', 86, 'La API no sirvió el Excel: ' + porApi.motivo, 'warn');
      } else if (!contrato || !contrato.ok || !contrato.numero) {
        _log('no se pide el archivo por API: el contrato no quedo medido', 'WARN');
      }
      const sinContrato = !(contrato && contrato.ok);
      _progreso(3, 'error', null, 'Dejé la ventana lista: hacé clic en el botón de Excel y el archivo se guarda solo.', 'err');
      return {
        success: false,
        error: {
          code: sinContrato ? 'SIN_CONTRATO' : 'EXPORT_MANUAL',
          message: sinContrato
            ? 'No se pudo elegir el contrato en el portal: revisá la ventana del portal.'
            : 'Dejé la ventana lista: hacé clic en el botón de Excel y el archivo se guarda solo.',
          contratos: (contrato && contrato.contratos) ? contrato.contratos : [],
          botones: (excel.vistos || []).map(function (b) { return b.texto; })
        }
      };
    }

    // 8) Esperar la descarga (un export grande puede tardar).
    _progreso(3, 'running', 88, 'Esperando que el portal baje el Excel…');
    const limite = Date.now() + 90_000;
    while (Date.now() < limite) {
      await _sleep(700);
      if (_descargas.length > descargasAntes) {
        const d = _descargas[0];
        _progreso(3, 'done', 96, 'Excel descargado: ' + d.nombre, 'ok', { ruta: d.ruta, nombre: d.nombre });
        _progreso(4, 'running', 98, 'Revisando el archivo y actualizando la tabla…');
        // 1240: el export ya termino y el Excel esta en disco: ahora si se
        // cierra la ventana del portal (no antes: el flujo la estaba usando).
        // 📦1246 — En una corrida automatica la ventana se queda viva (la
        // usa la siguiente empresa); al terminar la corrida se cierra.
        // 📦1246 — En una corrida automatica la ventana se cierra YA (la
        // siguiente empresa abre la suya); con el boton de a mano, 600 ms.
        if (params.silencioso) _cerrarVentanaPortal(0);
        else _cerrarVentanaPortal(600);
        return {
          success: true,
          data: {
            nombre: d.nombre,
            ruta: d.ruta,
            carpeta: d.ruta ? path.dirname(d.ruta) : null,
            mensaje: 'Excel descargado.'
          }
        };
      }
    }
    _progreso(3, 'error', null, 'El portal no descargó el Excel. Revisá la ventana.', 'err');
    return {
      success: false,
      error: { code: 'TIMEOUT_DESCARGA', message: 'El portal no descargó el Excel. Revisá la ventana.' }
    };
  } catch (e) {
    _log('error al exportar: ' + e.message, 'ERROR');
    _progreso(_progresoFase, 'error', null, e.message, 'err');
    return { success: false, error: { code: 'ERROR_EXPORTAR', message: e.message } };
  }
}

// ─── Handlers IPC ──────────────────────────────────────────────────────────


// ═══════════════════════════════════════════════════════════════
// 📦1252 — LA CONSULTA DE "ACCIDENTES SIN RADICAR" (3.2.1)
// ═══════════════════════════════════════════════════════════════
//
// QUE ES ESTO
// La ARL Colmena avisa en su portada que hay "Accidentes de Trabajo por
// legalizar". Desde el portal, "Empresa > Accidentes por Legalizar" deja
// buscar los casos que todavia NO estan legalizados: por "Radicacion del
// accidente", con la fecha inicial del 1 de enero del anio en curso y la
// fecha final de hoy, y con el tipo de trabajador en "Todos". La respuesta
// es la tabla "Accidentes no radicados".
//
// EL FLUJO ES EL MISMO DEL EXCEL (📦1229-1246)
// sesion -> la pagina -> la API -> la lista. Lo que cambia es el final: aqui
// NO se descarga un archivo, se devuelve la lista al 3.2.1, que la pinta.
// El renderer nunca habla con el portal: el main consulta y el 3.2.1 pinta.
//
// LO QUE NO SE ADIVINA
// - La URL de la pagina esta MEDIDA (la del owner, 21-dic-2026).
// - El endpoint de la API esta MEDIDO en los bundles de la pagina (modulo
//   78229 del portal).
// - El token es el MISMO que ya mide el 3.2.3 (`_tokenPortal`: el header
//   "Authorization" de la sesion) y, si todavia no se ha medido, la cookie
//   "token" del portal con el prefijo "Bearer ".
// - El contrato ("consecutiveContract") sale de la pagina: primero de la
//   peticion que la propia pagina hace, luego con el metodo del 3.2.3
//   (`_contractIdMedido`) y, por ultimo, de los datos de sesion del HTML.
//
// POR QUE NO SE AUTOMATIZA EL FORMULARIO (medido el 21-dic-2026)
// La pagina "Accidentes de Trabajo sin Legalizar" es una SPA de React
// (Next.js) y su formulario NO se puede automatizar con el DOM:
//  - el campo de fecha es un input de solo lectura y su calendario es el
//    PICKER NATIVO del navegador (no existe en el DOM: no se puede abrir ni
//    tocar desde el codigo);
//  - el boton "Buscar" arranca deshabilitado y solo se habilita con fecha
//    valida;
//  - por debajo de 768 px de ancho el portal muestra el layout MOVIL, donde el
//    menu lateral tapa el formulario.
// Por eso la consulta va por la MISMA API que usa la pagina.

/** La pagina de "accidentes de trabajo sin legalizar" (URL MEDIDA). */
const URL_SIN_LEGALIZAR = 'https://portalcliente.colmenaseguros.com/empresas/accidentes-de-trabajo-sin-legalizar/1.1.2.4';

/**
 * La API que usa esa pagina (MEDIDA en sus bundles, el modulo 78229 del
 * portal). Es la misma familia que la del Excel del 3.2.3, con su ruta.
 */
const API_SIN_LEGALIZAR = 'https://portalcliente.colmenaseguros.com/portal/back/accidentality/unlegalized/';
// El portal lee su token de la cookie "token" (asi lo hace su modulo 57601).
const COOKIE_TOKEN = 'token';
// "Todos" en el desplegable de tipo de trabajador: el portal lo traduce a
// "Ambos" para la consulta (su modulo 9964: "0" -> "Ambos").
const TIPO_TRABAJADOR_TODOS = 'Ambos';
// El codigo de la opcion "Todos" (el parametro quoteType es un entero).
const QUOTE_TYPE_TODOS = 0;
// El radio "Radicacion del accidente" (el portal lo manda asi, sin tilde).
const TIPO_BUSQUEDA_RADICACION = 'Radicacion';

/**
 * 📦1252 · La autorizacion de la API: el MISMO token que ya mide el 3.2.3
 * (`_tokenPortal`) y, si todavia no se ha medido, la cookie "token" del
 * portal con el prefijo "Bearer " (medido el 21-dic-2026: sin el prefijo la
 * API responde 401).
 */
async function _autorizacionDeLaPortal() {
  // 📦1253 · El token de la sesion: primero la COOKIE "token" del portal.
  // MEDIDO el 21-dic-2026: cuando se cambia de contrato, la ARL renueva esa
  // cookie con el token de la sesion nueva. El token medido en las
  // peticiones de la SPA (_tokenPortal) puede ser el de la sesion anterior:
  // con ese la ARL responde 401 "El contrato no coincide" (medido con
  // Aseplus el 21-dic-2026: 60307 = Tempoactiva, 69819 = Aseplus).
  try {
    const cookies = await _obtenerSesion().cookies.get({ url: PORTAL_URL });
    for (const c of cookies || []) {
      if (c.name === COOKIE_TOKEN && c.value) return 'Bearer ' + c.value;
    }
  } catch (e) { /* sin token */ }
  if (_tokenPortal) return _tokenPortal;
  return '';
}


/**
 * 📦1252 · El contrato con el que consulta la ARL ("consecutiveContract"). Se
 * busca, en este orden: en la peticion que la PROPIA pagina acaba de hacer
 * (lo mas fiel), luego con el metodo del 3.2.3 (`_contractIdMedido`) y, por
 * ultimo, en los datos de sesion del HTML de la pagina.
 */
async function _contratoDeLaConsulta(win, desdeApi, nit) {
  // 📦1253 · El id interno del contrato con el que consulta la ARL
  // ("consecutiveContract"). MEDIDO el 21-dic-2026: hay tres fuentes.
  //
  // 1) La peticion de la EMPRESA elegida: al cambiar de contrato la SPA
  //    pide "company/by-identification?contractNumber=<id>&...
  //    &identification=<NIT>". Es la rapida y la exacta (trae el NIT).
  // 2) La peticion de la pagina de accidentes: "accidentality/unlegalized?
  //    ...&consecutiveContract=<id>".
  //
  // Solo se miran las peticiones que se hicieron DESPUES del marcador
  // (`desdeApi`): las anteriores son de la empresa anterior.
  const nuevas = function () {
    if (typeof desdeApi !== 'number') return _apiReciente.length;
    return Math.max(0, _apiReciente.length - desdeApi);
  };
  const hasta = Date.now() + 25000;
  while (Date.now() < hasta) {
    const total = nuevas();
    for (let i = 0; i < total; i++) {
      const url = String((_apiReciente[i] || {}).url || '');
      if (nit && url.indexOf('identification=' + nit) >= 0) {
        const m = url.match(/[?&]contract(?:Number|Id)=(\d+)/i);
        if (m) {
          _log('contrato de la consulta (el de la empresa): ' + m[1], 'INFO');
          return m[1];
        }
      }
    }
    for (let i = 0; i < total; i++) {
      const url = String((_apiReciente[i] || {}).url || '');
      if (url.indexOf('accidentality/unlegalized') >= 0) {
        const m = url.match(/[?&]consecutiveContract=(\d+)/);
        if (m) {
          _log('contrato de la consulta (lo pidio la pagina): ' + m[1], 'INFO');
          return m[1];
        }
      }
    }
    await _sleep(500);
  }
  // 3) El HTML de la pagina (medido: "authContractId<numero>").
  try {
    const crudo = await win.webContents.executeJavaScript(
      "(function(){var h='';try{h=document.documentElement.innerHTML;}catch(e){}" +
      "var m=/authContractId[^0-9]{0,12}(\\d{3,10})/.exec(h);" +
      "return m?m[1]:'';})()", true);
    const val = String(crudo || '').trim();
    if (val) {
      _log('contrato de la consulta (del HTML de la pagina): ' + val, 'INFO');
      return val;
    }
  } catch (e) { /* noop */ }
  // 4) El metodo del 3.2.3 (la sesion).
  const medido = await _contractIdMedido();
  if (medido) return medido;
  return '';
}



/** La fecha de la ARL (2026-04-19T10:30:00) en el formato del portal: 19/04/2026. */
function _fechaCorta(valor) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(valor || ''));
  if (!m) return String(valor || '');
  return m[3] + '/' + m[2] + '/' + m[1];
}

/** Los accidentes sin radicar que devuelve la API, en el formato de la tabla. */
function _itemsDeSinLegalizar(datos) {
  const lista = (datos && Array.isArray(datos.unlegalizedAccident)) ? datos.unlegalizedAccident : [];
  return lista.map(function (a) {
    const id = String(a.identificationNumber || '');
    const tipo = String(a.typeIdentification || '');
    return {
      numero: String(a.accidentNumber || ''),
      fechaOcurrencia: _fechaCorta(a.accidentDate),
      identificacion: (id ? id : '') + (tipo ? ' ' + tipo : ''),
      tipoTrabajador: String(a.nameTypeQuoteor || '')
    };
  });
}

/**
 * 📦1252 · La consulta a la API del portal: el MISMO camino que la descarga
 * del Excel del 3.2.3 (token + cookie, pedido desde el main), pero aqui la
 * respuesta es un JSON con la lista de accidentes.
 */
function _consultarSinRadicarPorApi(url, autorizacion) {
  return new Promise(function (resolve) {
    const sesion = _obtenerSesion();
    let cookie = '';
    sesion.cookies.get({ url: PORTAL_URL }).then(function (cookies) {
      if (cookies && cookies.length) {
        cookie = cookies.map(function (c) { return c.name + '=' + c.value; }).join('; ');
      }
      const headers = { Authorization: autorizacion, Accept: 'application/json' };
      if (cookie) headers.Cookie = cookie;
      let req;
      try {
        req = https.request(url, { method: 'GET', headers: headers }, function (res) {
          const partes = [];
          res.on('data', function (d) { partes.push(d); });
          res.on('end', function () {
            const buf = Buffer.concat(partes);
            if (res.statusCode !== 200) {
              const cuerpo = buf.toString('utf8').slice(0, 300);
              _log('la API respondio HTTP ' + res.statusCode + ': ' + cuerpo, 'WARN');
              // 📦1256 · La ARL responde 404 con "No se encontraron accidentes sin
              // legalizar" cuando NO hay nada que radicar (medido el 22-dic-2026 con
              // Temposum): eso no es un fallo, es el resultado vacio. El 401/403 sigue
              // siendo sesion caducada.
              if (res.statusCode === 404 && /No se encontraron accidentes sin legalizar/i.test(cuerpo)) {
                resolve({ ok: true, datos: {}, sinResultados: true });
                return;
              }
              resolve({ ok: false, motivo: 'la API respondio HTTP ' + res.statusCode + ' (' + buf.length + ' bytes)' });
              return;
            }
            let datos = null;
            try { datos = JSON.parse(buf.toString('utf8')); } catch (e) {
              resolve({ ok: false, motivo: 'la API no devolvio un JSON legible' });
              return;
            }
            resolve({ ok: true, datos: datos });
          });
        });
      } catch (e) {
        resolve({ ok: false, motivo: 'no se pudo llamar la API: ' + e.message });
        return;
      }
      req.on('error', function (e) { resolve({ ok: false, motivo: 'error de red: ' + e.message }); });
      req.end();
    }).catch(function (e) { resolve({ ok: false, motivo: e.message }); });
  });
}

/**
 * 📦1252 · La consulta completa: la sesion, la pagina, el token, el contrato
 * y la API. Devuelve la lista de accidentes sin radicar para el 3.2.1.
 */
/**
 * 📦1253 · Elegir el contrato de la EMPRESA con la que se esta trabajando.
 *
 * POR QUE ESTE PASO (medido el 21-dic-2026): el portal RECUERDA el ultimo
 * contrato elegido (la misma trampa del 3.2.3, 📦1246). Sin elegirlo, la
 * consulta sale con los datos de la empresa anterior: la app mostro los
 * accidentes sin radicar de TEMPOACTIVA EST SAS mientras se estaba
 * trabajando con ASEPLUS.
 *
 * Es el MISMO camino del 3.2.3 (`_seleccionarContrato`), con la pantalla de
 * contratos de la URL MEDIDA (`PANTALLA_CONTRATOS`).
 */
async function _elegirContratoDeEmpresa(win, empresa) {
  const clave = String(empresa || '').trim();
  if (!clave) return { ok: true, motivo: 'sin empresa: se usa el contrato de la sesion' };

  // El contrato elegido, con su NIT (la prueba objetiva, como en el 3.2.3).
  const listo = function (r) {
    _log('contrato elegido para ' + clave + ': ' + (r.etiqueta || '') +
      ' (nit ' + (r.nit || '?') + ')', 'INFO');
    return { ok: true, nit: r.nit || '', numero: r.numero || '', nombre: r.nombre || '' };
  };

  // 📦1253 · 1) LA PANTALLA QUE YA ESTA A LA VISTA.
  //    MEDIDO el 21-dic-2026 en el log del 3.2.3: a los 8 ms del login la
  //    pantalla de contratos YA esta en la pagina (la del login, en
  //    /auth?code=...). Por eso el 3.2.3 elige el contrato SIN navegar:
  //    si se navega a otra pagina, esa pantalla se pierde.
  // 📦1253 · El marcador es PROPIO de esta funcion (no el de la consulta):
  // las peticiones del ingreso al portal tambien preguntan la empresa por
  // su NIT, y esas NO pueden contar como un cambio de contrato.
  const desdeApi = _apiReciente.length;
  let r = await _seleccionarContrato(win, clave);
  if (!(r && r.ok) && r && r.pantalla) {
    // 📦1257 · La pantalla de contratos ya esta a la vista pero la SPA
    // todavia no pinto la lista: se espera (mismo criterio que el 3.2.3).
    r = await _esperarYSeleccionarContrato(win, clave);
  }
  for (let intento = 0; intento < 3; intento++) {
    if (!(r && r.ok)) break;
    // MEDIDO el 21-dic-2026: a veces el clic no lo agarra la SPA todavia
    // (1 de 5 corridas: la sesion se quedó en la empresa anterior). Se
    // espera a que la ARL confirme el cambio y, si no llega, se hace clic
    // otra vez (la pantalla sigue a la vista si el clic no sirvio).
    if (await _esperarCambioDeContrato(r.nit, desdeApi)) {
      const out = listo(r);
      await _sleep(2000);
      return out;
    }
    _log('el clic en el contrato de ' + clave + ' no lo agarro la SPA: se reintenta', 'WARN');
    await _sleep(1500);
    r = await _seleccionarContrato(win, clave);
  }
  if (r && r.ok) {
    const out = listo(r);
    await _sleep(2000);
    return out;
  }

  // 2) El modulo 'Oficina Digital' (el mismo paso del 3.2.3): de ahi sale
  //    la lista de contratos.
  const modulo = await _clicModulo(win);
  if (modulo && modulo.ok) {
    _log('modulo elegido: ' + modulo.etiqueta, 'INFO');
    await _sleep(2500);
  } else {
    _log('no se pudo elegir el modulo del portal (se sigue: la lista de contratos puede estar a la vista)', 'WARN');
  }
  await _esperarPaginaQuieta(win, 12000);
  r = await _seleccionarContrato(win, clave);
  if (!(r && r.ok) && r && r.pantalla) {
    // 📦1257 · La pantalla esta pero la lista puede tardar en pintarse.
    r = await _esperarYSeleccionarContrato(win, clave);
  }
  if (r && r.ok) {
    const out = listo(r);
    await _sleep(2000);
    return out;
  }

  // 3) La pantalla de contratos (URL medida).
  if (await _abrirPantallaDeContratos(win)) {
    // 📦1257 · MEDIDO el 23-dic-2026 (log real del 3.2.1): apenas carga
    // `/portal-selection` la SPA tarda en pintar la lista. Elegir en el
    // mismo instante daba "no se ve la lista de contratos" y un SIN_CONTRATO
    // falso (Aseplus, 09:50:56). Se espera a que la lista aparezca, igual
    // que el flujo del 3.2.3.
    r = await _esperarYSeleccionarContrato(win, clave);
    if (r && r.ok) {
      const out = listo(r);
      await _sleep(2000);
      return out;
    }
  }

  return {
    ok: false,
    codigo: 'SIN_CONTRATO',
    mensaje: 'No se pudo elegir el contrato de ' + clave + ' en el portal de la ARL: ' +
      ((r && r.motivo)
        ? r.motivo + (/[.!?]$/.test(String(r.motivo)) ? '' : '.')
        : 'no se ve la lista de contratos.') +
      ' Revisa la ventana del portal y que ese usuario de la ARL tenga ese contrato.',
    contratos: (r && r.contratos) || []
  };
}

/**
 * 📦1253 · ¿La ARL confirmo el cambio de contrato?
 *
 * MEDIDO el 21-dic-2026: al elegir un contrato, la SPA le pide a la ARL
 * "new-login-with-new-contract" (con el effectiveContractId de ese
 * contrato) y despues consulta la empresa por su NIT
 * ("company/by-identification?...identification=<NIT>"). Si ninguna de las
 * dos cosas aparece, el clic no lo agarro la SPA y la sesion sigue en la
 * empresa anterior (medido: pidio Tempoactiva cuando se eligio Aseplus).
 */
async function _esperarCambioDeContrato(nit, desdeApi) {
  const limite = Date.now() + 12000;
  while (Date.now() < limite) {
    const total = Math.max(0, _apiReciente.length - desdeApi);
    for (let i = 0; i < total; i++) {
      const url = String((_apiReciente[i] || {}).url || '');
      if (url.indexOf('new-login-with-new-contract') >= 0) return true;
      if (nit && url.indexOf('identification=' + nit) >= 0) return true;
    }
    await _sleep(400);
  }
  return false;
}


/**
 * 📦1253 · El NIT de la empresa (config.companyPaths[clave].nit): es la
 * PRUEBA OBJETIVA de que los datos son de esta empresa (el mismo criterio
 * que usa el 3.2.3 con el Excel). Si la empresa no tiene NIT en la config,
 * se devuelve null y la comprobacion se salta (compara el nombre).
 */
async function _nitDeLaEmpresa(empresa) {
  try {
    const cfgPath = _configPathFn ? _configPathFn() : null;
    if (!cfgPath) return null;
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    const paths = (cfg && cfg.companyPaths) || {};
    const clave = String(empresa || '').trim().toLowerCase();
    const keys = Object.keys(paths);
    for (let i = 0; i < keys.length; i++) {
      if (String(keys[i]).trim().toLowerCase() === clave) {
        return (paths[keys[i]] && paths[keys[i]].nit) ? String(paths[keys[i]].nit) : null;
      }
    }
  } catch (e) { /* sin NIT */ }
  return null;
}

/** Los digitos de un valor (para comparar NITs sin guiones ni puntos). */
function _soloDigitos(valor) {
  return String(valor || '').replace(/\D/g, '');
}

/** Un nombre sin tildes, sin signos y en mayusculas (para comparar). */
function _normalizaNombre(valor) {
  return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, ' ').trim().toUpperCase();
}

/**
 * 📦1253 · ¿Los datos que devuelve la ARL son de la empresa que pedimos?
 *  1) El NIT, si los dos se conocen: es la prueba objetiva (como el 3.2.3).
 *  2) Si la empresa no tiene NIT en la config, el NOMBRE (el del portal
 *     contra el de la app). Si no hay con que comparar, no se inventa un
 *     fallo: se devuelve lo que la ARL dijo.
 */
function _laEmpresaEsLaPedida(empresa, nitApp, nitApi, razonApi) {
  if (nitApp && nitApi) return _soloDigitos(nitApp) === _soloDigitos(nitApi);
  const a = _normalizaNombre(razonApi);
  const b = _normalizaNombre(empresa);
  if (!a || !b) return true;
  return a.indexOf(b) >= 0 || b.indexOf(a) >= 0;
}

/**
 * 📦1252 · 📦1253 · La consulta completa: la sesion, el CONTRATO de la
 * empresa con la que se esta trabajando, la pagina, el token y la API.
 */
// ─── 📦1256 · El avance REAL de la consulta de los accidentes sin radicar ──
// El 3.2.1 muestra 4 fases (Sesión, Contrato, Consulta, Resultado) SOLO
// cuando la consulta es de la empresa que está mirando. Va por un canal
// PROPIO (`furat:progreso`) con la MISMA forma que el del 3.2.3: si fuera por
// `arl:progreso`, la vista del 3.2.3 pintaría la consulta del 3.2.1 como si
// fuera una descarga del Excel.
let _progresoFuratCorrida = 0;
let _progresoFuratFase = 1;
let _progresoFuratEmpresa = null;

function _progresoFuratBroadcast(payload) {
  try {
    const ventanas = BrowserWindow.getAllWindows() || [];
    ventanas.forEach(function (win) {
      if (!win) return;
      try {
        if (typeof win.isDestroyed === 'function' && win.isDestroyed()) return;
        if (win.webContents && typeof win.webContents.send === 'function') {
          win.webContents.send('furat:progreso', payload);
        }
      } catch (e) { /* una ventana que no escucha no corta el aviso */ }
    });
  } catch (e) { /* sin ventanas */ }
}

/** Arranca una consulta: la vista reinicia sus 4 fases si es de SU empresa. */
function _progresoFuratIniciar(empresa, origen) {
  _progresoFuratEmpresa = empresa || null;
  _progresoFuratCorrida++;
  _progresoFuratFase = 1;
  _progresoFuratBroadcast({
    tipo: 'inicio',
    empresa: _progresoFuratEmpresa,
    origen: origen || 'manual',
    corrida: _progresoFuratCorrida,
    fecha: new Date().toISOString()
  });
}

/** Un hito de la consulta: fase 1..4, estado running|done|error, % y mensaje. */
function _progresoFurat(fase, estado, pct, mensaje, nivel) {
  const f = Number(fase) || _progresoFuratFase || 1;
  if (estado === 'running' || estado === 'done' || estado === 'error') _progresoFuratFase = f;
  _progresoFuratBroadcast({
    tipo: 'fase',
    empresa: _progresoFuratEmpresa,
    corrida: _progresoFuratCorrida,
    fase: f,
    estado: estado || 'running',
    pct: (typeof pct === 'number' && isFinite(pct)) ? Math.max(0, Math.min(100, Math.round(pct))) : null,
    mensaje: String(mensaje || ''),
    nivel: nivel || 'info',
    fecha: new Date().toISOString()
  });
}

/** La consulta de esta empresa terminó (bien o mal): la vista lo sabe. */
function _progresoFuratFin(ok, error) {
  _progresoFuratBroadcast({
    tipo: 'fin',
    empresa: _progresoFuratEmpresa,
    corrida: _progresoFuratCorrida,
    ok: !!ok,
    error: error ? String(error) : '',
    fecha: new Date().toISOString()
  });
  _progresoFuratEmpresa = null;
}

async function _consultarAccidentesSinRadicarInterno(params) {
  params = params || {};
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const dd = String(hoy.getDate()).padStart(2, '0');
  const mm = String(hoy.getMonth() + 1).padStart(2, '0');
  // El rango que pidio el owner: del 1 de enero del anio en curso a hoy.
  const rango = {
    desde: anio + '-01-01',
    hasta: anio + '-' + mm + '-' + dd,
    texto: '01/01/' + anio + ' - ' + dd + '/' + mm + '/' + anio
  };
  const empresa = String(params.empresa || '').trim();

  if (_consultaEnCurso) {
    return {
      success: false,
      error: { code: 'CONSULTA_EN_CURSO', message: 'Ya hay una consulta de la ARL en curso.' }
    };
  }
  // 📦1253 · La ARL tiene UNA sola sesion y UNA sola ventana: la descarga del
  // Excel (3.2.3) y esta consulta no pueden pisarse.
  if (_exportEnCurso) {
    return {
      success: false,
      error: { code: 'ARL_OCUPADA', message: 'Hay una descarga de la ARL en curso: espera a que termine.' }
    };
  }
  _consultaEnCurso = true;
  try {
    // 📦1253 · MARCADOR: las peticiones que haga la SPA desde aqui en
    //    adelante son las de ESTA consulta (las anteriores son de la
    //    empresa anterior y no sirven).
    const desdeApi = _apiReciente.length;
    // 1) La sesion. Si no hay, se entra con lo que hay guardado en este
    //    equipo (o se avisa que se conecte). Es el MISMO camino del 3.2.3.
    let cred = null;
    try {
      const mod = require('./arl-credentials');
      const cfg = _configPathFn ? _configPathFn() : null;
      cred = mod.hasCredentials(cfg) ? mod.loadCredentials(cfg) : null;
    } catch (e) { cred = null; }
    if (_estado !== 'conectado') {
      if (!cred || !cred.usuario) {
        return {
          success: false,
          error: {
            code: 'CONECTATE_PRIMERO',
            message: 'Primero conectate con la ARL: no hay credenciales guardadas en este equipo.'
          }
        };
      }
      _log('no hay sesion: se entra con las credenciales guardadas de este equipo', 'INFO');
      _progresoFurat(1, 'running', 6, 'Ingresando con las credenciales guardadas de este equipo…');
      const ingreso = await conectar({
        usuario: cred.usuario,
        clave: cred.clave,
        silencioso: true,
        mostrarVentana: !!params.mostrarVentana
      });
      if (!ingreso.success) return ingreso;
      if (ingreso.data && ingreso.data.estado === 'manual') {
        return {
          success: false,
          error: {
            code: 'VERIFICACION_NECESARIA',
            message: 'La ARL pide verificacion: termina de ingresar en la ventana del portal y consulta de nuevo.'
          }
        };
      }
    }

    // 2) La ventana del portal (silenciosa: solo se ve si la ARL lo pide,
    //    o si el owner pidio ver las ventanas).
    _progresoFurat(1, 'done', 25, 'Sesión de la ARL lista', 'ok');
    let win = _obtenerVentana(!!params.silencioso, !!params.mostrarVentana);
    if (win.isDestroyed()) {
      return { success: false, error: { code: 'VENTANA_CERRADA', message: 'La ventana del portal no esta abierta.' } };
    }

    // 3) 📦1253 · EL CONTRATO DE LA EMPRESA. Sin esto, la consulta sale con
    //    los datos de la empresa que el portal tiene recuerda (medido el
    //    21-dic-2026: Tempoactiva en vez de Aseplus).
    let eleccion = { ok: true };
    let nitElegido = '';
    if (empresa) {
      _progresoFurat(2, 'running', 30, 'Eligiendo el contrato de ' + empresa + '…');
    } else {
      _progresoFurat(2, 'done', 50, 'Sin empresa: se usa el contrato de la sesión', 'warn');
    }
    if (empresa) {
      eleccion = await _elegirContratoDeEmpresa(win, empresa);
      if (!eleccion.ok) {
        // 📦1253 · Con la sesion viva el portal NO muestra la pantalla de
        // contratos (solo la muestra cuando se entra de cero): se reinicia
        // la sesion del portal y se entra de nuevo. Es EXACTAMENTE lo que
        // hace la corrida automatica del 3.2.3 ("cada empresa entra con la
        // suya"): asi el 3.2.3 elige el contrato de las 4 empresas.
        _log('con la sesion viva no se pudo elegir el contrato de ' + empresa +
          ': se reinicia la sesion del portal y se entra de nuevo', 'WARN');
        if (!cred || !cred.usuario) {
          return {
            success: false,
            error: {
              code: 'CONECTATE_PRIMERO',
              message: 'Primero conectate con la ARL: no hay credenciales guardadas en este equipo.'
            }
          };
        }
        await _reiniciarSesionPortal();
        _cerrarVentanaPortal(0);
        await _sleep(800);
        const ingreso = await conectar({
          usuario: cred.usuario,
          clave: cred.clave,
          silencioso: true,
          mostrarVentana: !!params.mostrarVentana
        });
        if (!ingreso.success) return ingreso;
        if (ingreso.data && ingreso.data.estado === 'manual') {
          return {
            success: false,
            error: {
              code: 'VERIFICACION_NECESARIA',
              message: 'La ARL pide verificacion: termina de ingresar en la ventana del portal y consulta de nuevo.'
            }
          };
        }
        win = _obtenerVentana(!!params.silencioso, !!params.mostrarVentana);
        if (win.isDestroyed()) {
          return { success: false, error: { code: 'VENTANA_CERRADA', message: 'La ventana del portal no esta abierta.' } };
        }
        eleccion = await _elegirContratoDeEmpresa(win, empresa);
      }
      if (!eleccion.ok) {
        return {
          success: false,
          error: { code: eleccion.codigo || 'SIN_CONTRATO', message: eleccion.mensaje }
        };
      }
      nitElegido = String(eleccion.nit || '');
    _progresoFurat(2, 'done', 50, 'Contrato de ' + empresa + ' elegido' +
      (nitElegido ? ' (NIT ' + nitElegido + ')' : ''), 'ok');
    }

    // 4) La pagina de "accidentes sin legalizar": de ahi salen el token y el
    //    contrato con el que consulta la ARL.
    _progresoFurat(3, 'running', 58, 'Abriendo la página de accidentes sin legalizar…');
    _log('abriendo la pagina de accidentes sin legalizar de la ARL', 'INFO');
    // 📦1253 · Las peticiones de la pagina que se acaba de abrir.
    const desdePagina = _apiReciente.length;
    try {
      await win.loadURL(URL_SIN_LEGALIZAR);
    } catch (e) {
      if (!/ERR_ABORTED|-3/.test(String(e && e.message))) throw e;
      await _esperarPaginaQuieta(win, 12000);
      await win.loadURL(URL_SIN_LEGALIZAR);
    }
    await _esperarPaginaQuieta(win, 12000);

    // 5) El token de la sesion y el contrato.
    const autorizacion = await _autorizacionDeLaPortal();
    if (!autorizacion) {
      return {
        success: false,
        error: {
          code: 'SIN_SESION',
          message: 'La sesion de la ARL no esta activa: conectate de nuevo con la ARL.'
        }
      };
    }
    const contrato = await _contratoDeLaConsulta(win, desdeApi, nitElegido);
    if (!contrato) {
      return {
        success: false,
        error: {
          code: 'SIN_CONTRATO',
          message: 'No se pudo leer el contrato de la ARL: volve a consultar.'
        }
      };
    }

    // 6) La consulta: "Radicacion del accidente", del 1 de enero a hoy y
    //    todos los tipos de trabajador (es lo que pidio el owner).
    const qs = 'quoteType=' + QUOTE_TYPE_TODOS +
      '&finalDate=' + rango.hasta +
      '&initialDate=' + rango.desde +
      '&typeWorkerSearchAccidentsUnreported=' + TIPO_TRABAJADOR_TODOS +
      '&typeSearchAccidentsUnfiled=' + TIPO_BUSQUEDA_RADICACION +
      '&consecutiveContract=' + contrato;
    const url = API_SIN_LEGALIZAR + '?' + qs;
    _progresoFurat(3, 'running', 74, 'Consultando la ARL…');
    _log('API: GET accidentes sin legalizar (contrato ' + contrato + ')', 'INFO');
    const res = await _consultarSinRadicarPorApi(url, autorizacion);
    if (!res.ok) {
      _log('la API de la ARL no respondio: ' + (res.motivo || 'sin motivo'), 'WARN');
      if (/HTTP 40[13]/.test(String(res.motivo || ''))) {
        return {
          success: false,
          error: {
            code: 'SIN_SESION',
            message: 'La sesion de la ARL caduco: conectate de nuevo con la ARL.'
          }
        };
      }
      return { success: false, error: { code: 'ERROR_CONSULTA', message: res.motivo } };
    }

    const datos = res.datos || {};
    const items = _itemsDeSinLegalizar(datos);
    _progresoFurat(3, 'done', 88,
  res.sinResultados ? 'La ARL no reporta accidentes sin radicar' : 'Consulta completada', 'ok');
if (res.sinResultados) {
  _log('la ARL no reporta accidentes sin legalizar para el contrato ' + contrato, 'INFO');
}
    // 📦1256 · Cuando la ARL responde "no hay nada", la respuesta NO trae el
// NIT ni la razon social: se usan los del contrato que se acaba de elegir
// (asi la comprobacion de empresa sigue siendo real).
const nitApi = String(datos.companyIdentificationNumber || '') || String(nitElegido || '');
    const razonApi = String(datos.businessName || '') || String((eleccion && eleccion.nombre) || '');
    _progresoFurat(4, 'running', 94,
      'Verificando que los datos sean de ' + (empresa || 'la empresa') + '…');

    // 7) 📦1253 · ¿Son los datos de la empresa con la que se esta
    //    trabajando? Si no, NO se muestran: seria mostrarle a una empresa
    //    los accidentes de otra.
    if (empresa) {
      const nitApp = await _nitDeLaEmpresa(empresa);
      if (!_laEmpresaEsLaPedida(empresa, nitApp, nitApi, razonApi)) {
        _log('la ARL devolvio los datos de otra empresa (' + (razonApi || 'sin nombre') +
          ', nit ' + (nitApi || '?') + '): no se muestran', 'WARN');
        return {
          success: false,
          error: {
            code: 'EMPRESA_DISTINTA',
            message: 'La ARL devolvió los datos de otra empresa (' + (razonApi || 'sin nombre') +
              (nitApi ? ', NIT ' + nitApi : '') + '): no se muestran los accidentes sin radicar de ' +
              empresa + '.'
          }
        };
      }
    }

    _log('accidentes sin radicar: ' + items.length, 'INFO');
    return {
      success: true,
      data: {
        empresa: {
          contrato: String(datos.contractNumber || '') || String((eleccion && eleccion.numero) || ''),
          razonSocial: razonApi,
          identificacion: nitApi
        },
        items: items,
        rango: rango.texto,
        sinResultados: items.length === 0
      }
    };
  } finally {
    _consultaEnCurso = false;
  }
}

/**
 * 📦1256 · La consulta completa, CON SU AVANCE: el 3.2.1 ve las 4 fases
 * (Sesión, Contrato, Consulta, Resultado) mientras corre, y se entera del
 * final (bien o mal) aunque la dispare el reloj y la vista esté cerrada.
 *
 * El trabajo de verdad vive en `_consultarAccidentesSinRadicarInterno`; acá
 * solo se avisa. Si la ARL ya está ocupada con otra consulta, NO se toca el
 * avance ajeno: el error lo devuelve la función interna.
 */
async function consultarAccidentesSinRadicar(params) {
  const p = params || {};
  const empresa = String(p.empresa || '').trim();
  if (_consultaEnCurso || _exportEnCurso) {
    return await _consultarAccidentesSinRadicarInterno(p);
  }
  _progresoFuratIniciar(empresa || null, p.origen || (p.silencioso ? 'automatico' : 'manual'));
  let res = null;
  try {
    res = await _consultarAccidentesSinRadicarInterno(p);
  } catch (e) {
    _progresoFurat(_progresoFuratFase, 'error', null, e.message, 'err');
    _progresoFuratFin(false, e.message);
    throw e;
  }
  if (res && res.success) {
    const items = (res.data && res.data.items) || [];
    const n = Array.isArray(items) ? items.length : 0;
    _progresoFurat(4, 'done', 100,
      n + (n === 1 ? ' accidente sin radicar' : ' accidentes sin radicar'), 'ok');
    _progresoFuratFin(true, '');
  } else {
    const err = (res && res.error) || {};
    _progresoFurat(_progresoFuratFase, 'error', null,
      err.message || 'No se pudo consultar la ARL.', 'err');
    _progresoFuratFin(false, err.message || '');
  }
  return res;
}

function registerArlHandlers(ipcMainArg, deps) {
  const ipc = ipcMainArg && typeof ipcMainArg.handle === 'function' ? ipcMainArg : ipcMain;
  if (deps && typeof deps.sendLog === 'function') _logFn = deps.sendLog;
  const getConfigPath = (deps && deps.getConfigPath) || function () {
    const base = _userData();
    return base ? path.join(base, 'config.json') : null;
  };

  _configPathFn = getConfigPath;

// ¿Hay credenciales guardadas? Devuelve usuario y clave (cifrada en disco) para
// que el modal pueda recordar los DOS campos; nunca se escribe en logs.
  ipc.handle('arl:credenciales-estado', async function () {
    try {
      const mod = require('./arl-credentials');
      const cfg = getConfigPath();
      const hay = mod.hasCredentials(cfg);
      const guardadas = hay ? mod.loadCredentials(cfg) : null;
      return {
        success: true,
        data: {
          guardadas: !!guardadas,
          usuario: guardadas ? guardadas.usuario : null,
          clave: guardadas ? guardadas.clave : '',
          cifradoDisponible: hay || mod.hasCredentials(cfg)
        }
      };
    } catch (e) {
      return { success: false, error: { code: 'ERROR_ESTADO', message: e.message } };
    }
  });

  // Guardar (o borrar) las credenciales cifradas.
  ipc.handle('arl:credenciales-guardar', async function (event, params) {
    try {
      params = params || {};
      const mod = require('./arl-credentials');
      const cfg = getConfigPath();
      if (!params.recordar) {
        mod.clearCredentials(cfg);
        return { success: true, data: { guardadas: false } };
      }
      if (!params.usuario) {
        return { success: false, error: { code: 'FALTA_USUARIO', message: 'Escribí el usuario de la ARL.' } };
      }
      const ok = mod.saveCredentials(cfg, { usuario: params.usuario, clave: params.clave || '' });
      return {
        success: true,
        data: { guardadas: ok, mensaje: ok ? '' : 'No se pudieron cifrar las credenciales en este equipo.' }
      };
    } catch (e) {
      return { success: false, error: { code: 'ERROR_GUARDAR', message: e.message } };
    }
  });

  // Borrar las credenciales guardadas.
  ipc.handle('arl:credenciales-borrar', async function () {
    try {
      const mod = require('./arl-credentials');
      mod.clearCredentials(getConfigPath());
      return { success: true, data: { guardadas: false } };
    } catch (e) {
      return { success: false, error: { code: 'ERROR_BORRAR', message: e.message } };
    }
  });

  // Conectar: abre el login y lo rellena con las credenciales del modal.
  ipc.handle('arl:conectar', async function (event, params) {
    return await conectar(params);
  });

  // Abrir el portal (el export manual sirve hasta que se automatice).
  ipc.handle('arl:abrir-portal', async function () {
    try {
      const sesion = _obtenerSesion();
      _configurarDescargas(sesion);
      _configurarExplorador(sesion);
      const win = _obtenerVentana();
      if (!win.webContents.getURL()) await win.loadURL(PORTAL_URL);
      else win.focus();
      return { success: true, data: { url: win.webContents.getURL() } };
    } catch (e) {
      return { success: false, error: { code: 'ERROR_ABRIR', message: e.message } };
    }
  });

  // Preparar dónde cae la próxima descarga (la carpeta del submódulo).
  ipc.handle('arl:preparar-descarga', async function (event, params) {
    try {
      return prepararDescarga(params);
    } catch (e) {
      return { success: false, error: { code: 'ERROR_PREPARAR', message: e.message } };
    }
  });

  // Estado de la conexión + lo capturado + las peticiones que hizo la SPA.
  ipc.handle('arl:estado', async function () {
    try {
      return {
        success: true,
        data: {
          estado: _estado,
          url: _ultimaUrl,
          ventanaAbierta: !!( _ventana && !_ventana.isDestroyed() ),
          descargas: _descargas,
          api: _apiReciente.slice(0, 40)
        }
      };
    } catch (e) {
      return { success: false, error: { code: 'ERROR_ESTADO', message: e.message } };
    }
  });

  // Exportar el Excel del reporte: la app navega, busca y exporta sola.
  ipc.handle('arl:exportar', async function (event, params) {
    return await exportarReporte(params || {});
  });
  // 📦1252 — La consulta de accidentes sin radicar (3.2.1): el main entra al
  // portal con la sesion y consulta la API de la ARL (el 3.2.1 solo pinta).
  ipc.handle('arl:accidentes-sin-legalizar', async function (event, params) {
    try {
      return await consultarAccidentesSinRadicar(params || {});
    } catch (e) {
      _log('error en la consulta de accidentes sin legalizar: ' + e.message, 'ERROR');
      return { success: false, error: { code: 'ERROR_CONSULTA', message: e.message } };
    }
  });
  // Cerrar la ventana de la ARL (la sesión queda en la partición).
  ipc.handle('arl:cerrar', async function () {
    try {
      if (_ventana && !_ventana.isDestroyed()) _ventana.close();
      _ventana = null;
      _estado = 'cerrado';
      _notificarEstado({});
      return { success: true, data: { estado: _estado } };
    } catch (e) {
      return { success: false, error: { code: 'ERROR_CERRAR', message: e.message } };
    }
  });
}

module.exports = {
  registerArlHandlers,
  // 📦1246 — La corrida automatica usa la MISMA descarga y la MISMA carpeta
  // que el boton del 3.2.3: no hay un segundo camino de export.
  exportarReporte,
  prepararDescarga,
  // 📦1253 — La consulta de accidentes sin radicar (la usa el reloj
  // automatico del 3.2.1 y la prueba en vivo contra el portal).
  consultarAccidentesSinRadicar,
  // 📦1246 — La corrida automatica cierra la ventana del portal al terminar
  // (durante la corrida la ventana la usan todas las empresas, una por una).
  cerrarPortal: function () { _cerrarVentanaPortal(0); },
  PARTICION,
  PORTAL_URL,
  URL_REPORTE
};
