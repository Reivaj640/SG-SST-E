/* 📦1237 — ARL Colmena: recordar usuario y clave, solo llenar lo obligatorio
 * y traer el reporte desde el 1 de enero de 2016 hasta hoy.
 *
 * Lo que pidio el owner en esta ronda:
 *   1. El modal de conexion con la ARL debe recordar usuario Y clave cuando
 *      la casilla "Recordar en este equipo" queda marcada (cifradas, nunca
 *      en la base ni en el log). Al reabrirlo, los dos campos ya vienen.
 *   2. La ventana de la ARL NO debe llenar ni seleccionar campos opcionales
 *      (Sede, Departamento, Ciudad, Sucursal): solo los obligatorios.
 *   3. Los campos de fecha obligatorios SI se llenan y el rango del reporte
 *      es del 1 de enero de 2016 hasta hoy; el calendario de Material navega
 *      hasta enero de 2016 (vista de anios -> meses -> dia).
 *
 * Este test fija todo con pruebas funcionales en jsdom sobre los scripts
 * reales del bridge y del modulo 3.2.3, y con mordidas (mutaciones del codigo
 * que tienen que hacer caer los checks).
 *
 * Uso: node main/test-arl-colmena-requeridos-credenciales-1237.js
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

const bridge = leer(F_BRIDGE);
const html = leer(F_HTML);
const modulo = leer(F_JS);

function scriptDelBridge(nombre) {
  const marca = 'const ' + nombre + ' = `';
  const i = bridge.indexOf(marca);
  if (i < 0) return null;
  const j = bridge.indexOf('`;', i + marca.length);
  if (j < 0) return null;
  const cuerpo = bridge.slice(i + marca.length, j);
  return new Function('return `' + cuerpo + '`;')();
}

function fechasFiltro() {
  const i = bridge.indexOf('function _fechasFiltro() {');
  const j = bridge.indexOf('\n}', i);
  if (i < 0 || j < 0) return null;
  const fn = bridge.slice(i, j + 2);
  try {
    return new Function(fn + '; return _fechasFiltro();')();
  } catch (e) {
    return null;
  }
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago',
  'sep', 'oct', 'nov', 'dic'];

// ── 1 · El rango del reporte: 01/01/2016 hasta hoy ────────────────────────
const fechas = fechasFiltro();
const hoy = new Date();
const hoyDm = String(hoy.getDate()).padStart(2, '0') + '/' +
  String(hoy.getMonth() + 1).padStart(2, '0') + '/' + hoy.getFullYear();
const hoyIso = hoy.getFullYear() + '-' +
  String(hoy.getMonth() + 1).padStart(2, '0') + '-' +
  String(hoy.getDate()).padStart(2, '0');

chk('A1 el filtro arranca el 1 de enero de 2016', function () {
  return !!fechas && fechas.desdeDm === '01/01/2016' && fechas.desde === '2016-01-01';
}, JSON.stringify(fechas));
chk('A2 el filtro termina hoy (dd/mm/aaaa e ISO)', function () {
  return !!fechas && fechas.hastaDm === hoyDm && fechas.hasta === hoyIso;
}, JSON.stringify(fechas) + ' esperado=' + hoyDm + ' ' + hoyIso);
chk('A3 el script LLENAR_MATERIAL usa el rango recibido y fechas obligatorias', function () {
  const s = scriptDelBridge('LLENAR_MATERIAL') || '';
  return s.indexOf('iso.desdeDm') >= 0 && s.indexOf('iso.hastaDm') >= 0 &&
    s.indexOf('esRequerido(inp)') >= 0 && s.indexOf('esRequerido(el)') >= 0;
});
chk('A4 el script LLENAR_REPORTE tambien salta los campos opcionales', function () {
  const s = scriptDelBridge('LLENAR_REPORTE') || '';
  return s.indexOf('function esRequerido') >= 0 &&
    (s.match(/if \(!esRequerido\(/g) || []).length >= 2;
});

// ── 2 · Credenciales: se guardan cifradas y el bridge devuelve las dos ────
const tmpDir = path.join(os.tmpdir(), 'ka-1237-arl');
const encPath = path.join(tmpDir, 'arl-credentials.enc');
const safeStorageFalso = {
  isEncryptionAvailable: function () { return true; },
  encryptString: function (txt) { return Buffer.from(txt, 'utf8').toString('base64'); },
  decryptString: function (buf) { return Buffer.from(buf.toString('utf8'), 'base64').toString('utf8'); }
};
function limpiarCredenciales() {
  try { fs.unlinkSync(encPath); } catch (e) { /* no existia */ }
}
try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) { /* noop */ }
try { fs.mkdirSync(tmpDir, { recursive: true }); } catch (e) { /* ya existe */ }

function correrCredenciales() {
  const src = leer(path.join(ROOT, 'main', 'arl-credentials.js'));
  const mod = { exports: {} };
  const caja = {
    module: mod,
    exports: mod.exports,
    require: function (id) {
      if (id === 'electron') return { safeStorage: safeStorageFalso };
      return require(id);
    },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    __filename: path.join(ROOT, 'main', 'arl-credentials.js'),
    __dirname: path.join(ROOT, 'main')
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(src, caja, { filename: 'arl-credentials.js' });
  return caja.module.exports;
}

const cred = correrCredenciales();

function correrBridge(opciones, srcOverride) {
  opciones = opciones || {};
  const src = srcOverride || bridge;
  const handlers = {};
  const mod = { exports: {} };
  const electronFalso = {
    ipcMain: { handle: function (canal, fn) { handlers[canal] = fn; } },
    BrowserWindow: function () {
      return {
        webContents: {
          getURL: function () { return 'https://portalcliente.colmenaseguros.com/'; },
          executeJavaScript: function () {
            if (opciones.formularioEncontrado) {
              return Promise.resolve(opciones.datosFormulario || { listo: true, url: 'x' });
            }
            return Promise.resolve(null);
          },
          on: function () {},
          send: function () {}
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
          webRequest: {
            onBeforeRequest: function () {},
            onBeforeSendHeaders: function () {},
            onHeadersReceived: function () {}
          },
          cookies: { get: function () {} }
        };
      }
    },
    app: { getPath: function () { return tmpDir; } },
    safeStorage: safeStorageFalso
  };
  const caja = {
    app: electronFalso.app,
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
    Buffer: Buffer,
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

function montarModulo323(codigo, credenciales) {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  const llamadas = { conectar: [], credEstado: 0 };
  w.electronAPI = {
    registroEstadisticoCargarDatos: function () { return Promise.resolve({ success: true, data: [], isEmpty: true }); },
    registroEstadisticoCarpeta: function () {
      return Promise.resolve({ success: true, data: { ruta: 'C:\\x', subcarpetaArl: 'C:\\x\\ARL Colmena' } });
    },
    arlEstado: function () { return Promise.resolve({ success: true, data: { estado: 'cerrado' } }); },
    arlCredencialesEstado: function () {
      llamadas.credEstado++;
      return Promise.resolve({ success: true, data: credenciales || { guardadas: false } });
    },
    arlConectar: function (params) {
      llamadas.conectar.push(params);
      return Promise.resolve({ success: true, data: { estado: 'conectado', mensaje: 'ok' } });
    },
    arlPrepararDescarga: function () { return Promise.resolve({ success: true, data: {} }); },
    onArlEstadoCambio: function () { return function () {}; },
    isMaximized: function () { return Promise.resolve(false); }
  };
  w.eval(codigo);
  return { dom: dom, w: w, d: w.document, llamadas: llamadas };
}
function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

// ── 3 · El formulario de Material simulado (jsdom) ────────────────────────
function montarFormularioMaterial() {
  const { JSDOM } = require('jsdom');
  const fixture = `
    <div id="reporte">
      <mat-form-field id="ffTipo">
        <mat-label>Tipo de caso</mat-label>
        <span class="mat-mdc-form-field-required-marker">*</span>
        <mat-select id="reqTipo" role="combobox" aria-required="true" aria-label="Tipo de caso">
          <span class="valor">Selecciona una opción</span>
        </mat-select>
      </mat-form-field>
      <mat-form-field id="ffEvento">
        <mat-label>Tipo de evento *</mat-label>
        <mat-select id="reqEvento" role="combobox" aria-label="Tipo de evento">
          <span class="valor">Selecciona una opción</span>
        </mat-select>
      </mat-form-field>
      <mat-form-field id="ffSede">
        <mat-label>Sede</mat-label>
        <mat-select id="optSede" role="combobox" aria-label="Sede">
          <span class="valor">Selecciona una opción</span>
        </mat-select>
      </mat-form-field>
      <mat-form-field id="ffDepto">
        <mat-label>Departamento</mat-label>
        <mat-select id="optDepto" role="combobox" aria-label="Departamento">
          <span class="valor">Selecciona una opción</span>
        </mat-select>
      </mat-form-field>
      <mat-form-field id="ffCiudad">
        <mat-label>Ciudad</mat-label>
        <mat-select id="optCiudad" role="combobox" aria-label="Ciudad">
          <span class="valor">Selecciona una opción</span>
        </mat-select>
      </mat-form-field>
      <mat-form-field id="ffSucursal">
        <mat-label>Sucursal</mat-label>
        <mat-select id="optSucursal" role="combobox" aria-label="Sucursal">
          <span class="valor">Selecciona una opción</span>
        </mat-select>
      </mat-form-field>
      <mat-form-field id="ffDesde">
        <mat-label>Fecha de ocurrencia (AT) o de diagnóstico (EL)</mat-label>
        <span class="mat-mdc-form-field-required-marker">*</span>
        <input id="reqDesde" type="text" matdatepicker readonly placeholder="Fecha inicial">
      </mat-form-field>
      <mat-form-field id="ffHasta">
        <mat-label>Fecha final</mat-label>
        <span class="mat-mdc-form-field-required-marker">*</span>
        <input id="reqHasta" type="text" matdatepicker readonly placeholder="Fecha final">
      </mat-form-field>
      <mat-form-field id="ffOpc">
        <mat-label>Fecha de reporte</mat-label>
        <input id="optFecha" type="text" matdatepicker readonly placeholder="Fecha de reporte">
      </mat-form-field>
      <div id="opts"></div>
      <div id="cal" class="mat-calendar" style="display:none"></div>
    </div>`;
  const dom = new JSDOM(fixture, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  const d = w.document;
  // Los dormir() de los scripts reales esperan; aqui se acortan a 0 para que
  // la prueba funcional corra rapido sin cambiar la logica evaluada.
  w.setTimeout = function (fn) { return setTimeout(fn, 0); };
  w.clearTimeout = function (id) { clearTimeout(id); };

  const clicks = {
    combos: {},
    opciones: [],
    fechaCampos: {},
    celdas: []
  };
  const selectedDates = {};
  const opcionesPorCombo = {
    reqTipo: ['Selecciona una opción', 'Accidente de Trabajo', 'Todos'],
    reqEvento: ['Selecciona una opción', 'Propios del trabajo', 'Terceros'],
    optSede: ['Selecciona una opción', 'Sede Principal', 'Sede Norte'],
    optDepto: ['Selecciona una opción', 'Atlántico', 'Bolívar'],
    optCiudad: ['Selecciona una opción', 'Barranquilla', 'Cartagena'],
    optSucursal: ['Selecciona una opción', 'Sucursal Uno', 'Sucursal Dos']
  };
  const optsBox = d.getElementById('opts');
  d.querySelectorAll('mat-select').forEach(function (combo) {
    const id = combo.id;
    clicks.combos[id] = 0;
    combo.addEventListener('click', function () {
      clicks.combos[id]++;
      optsBox.innerHTML = '';
      (opcionesPorCombo[id] || []).forEach(function (texto) {
        const op = d.createElement('div');
        op.setAttribute('role', 'option');
        op.textContent = texto;
        op.addEventListener('click', function () {
          clicks.opciones.push(id + '=' + texto);
          const valor = combo.querySelector('.valor');
          if (valor) valor.textContent = texto;
          optsBox.innerHTML = '';
        });
        optsBox.appendChild(op);
      });
    });
  });

  // Calendario Material simulado: vistas mes -> multi-anio -> anio -> dia.
  const cal = d.getElementById('cal');
  let currentField = null;
  let view = 'month';
  let activeYear = hoy.getFullYear();
  let activeMonth = hoy.getMonth();
  function renderCal() {
    let body = '';
    if (view === 'month') {
      body += '<button type="button" class="mat-calendar-previous-button">ant</button>';
      body += '<button type="button" class="mat-calendar-period-button">' +
        MESES_CORTOS[activeMonth].toUpperCase() + ' ' + activeYear + '</button>';
      const dias = new Date(activeYear, activeMonth + 1, 0).getDate();
      for (let dia = 1; dia <= dias; dia++) {
        body += '<button type="button" class="mat-calendar-body-cell" aria-label="' +
          dia + ' de ' + MESES[activeMonth] + ' de ' + activeYear + '">' + dia + '</button>';
      }
    } else if (view === 'multi-year') {
      const pageStart = activeYear - 6;
      body += '<button type="button" class="mat-calendar-previous-button">ant</button>';
      body += '<button type="button" class="mat-calendar-period-button">' +
        pageStart + ' - ' + (pageStart + 11) + '</button>';
      for (let y = pageStart; y < pageStart + 12; y++) {
        body += '<button type="button" class="mat-calendar-body-cell">' + y + '</button>';
      }
    } else {
      body += '<button type="button" class="mat-calendar-previous-button">ant</button>';
      body += '<button type="button" class="mat-calendar-period-button">' + activeYear + '</button>';
      for (let m = 0; m < 12; m++) {
        body += '<button type="button" class="mat-calendar-body-cell" data-mes="' + m +
          '" aria-label="' + MESES[m] + ' de ' + activeYear + '">' + MESES_CORTOS[m].toUpperCase() + '</button>';
      }
    }
    cal.innerHTML = body;
  }
  cal.addEventListener('click', function (ev) {
    const btn = ev.target && ev.target.closest ? ev.target.closest('button') : ev.target;
    if (!btn) return;
    if (btn.classList.contains('mat-calendar-period-button')) {
      view = (view === 'month') ? 'multi-year' : 'month';
      renderCal();
      return;
    }
    if (btn.classList.contains('mat-calendar-previous-button')) {
      if (view === 'month') {
        activeMonth--;
        if (activeMonth < 0) { activeMonth = 11; activeYear--; }
      } else if (view === 'year') {
        activeYear--;
      } else {
        activeYear -= 12;
      }
      renderCal();
      return;
    }
    if (view === 'multi-year') {
      activeYear = Number(btn.textContent.trim());
      view = 'year';
      renderCal();
      return;
    }
    if (view === 'year') {
      activeMonth = Number(btn.getAttribute('data-mes'));
      view = 'month';
      renderCal();
      return;
    }
    const etiqueta = btn.getAttribute('aria-label') || '';
    clicks.celdas.push(etiqueta);
    if (currentField) selectedDates[currentField] = etiqueta;
    cal.style.display = 'none';
  });
  ['reqDesde', 'reqHasta', 'optFecha'].forEach(function (id) {
    const inp = d.getElementById(id);
    clicks.fechaCampos[id] = 0;
    inp.addEventListener('click', function () {
      clicks.fechaCampos[id]++;
      currentField = id;
      view = 'month';
      activeYear = hoy.getFullYear();
      activeMonth = hoy.getMonth();
      cal.style.display = 'block';
      renderCal();
    });
  });

  return { dom: dom, w: w, clicks: clicks, selectedDates: selectedDates };
}

// ── 3b · El portal REAL (React/Tailwind): div[required] + calendario propio ──
//
// MEDIDO el 19-dic-2026 con probe9/probe10/probe11: el reporte real NO es
// Material. Los campos obligatorios traen required="" en el envoltorio
// (div[data-testid="auto-complete"] con title y un <input role="combobox"> que
// reusa el id), las etiquetas van encima con un * rojo y las fechas son
// input[readonly] que abren un calendario React con focusin (cabecera "mes de
// anio" -> clic -> vista de meses "ano" con botones ene..dic y prev-button que
// resta un anio; los dias de otro mes traen la clase gray--200).
function montarFormularioPortalReal() {
  const { JSDOM } = require('jsdom');
  const req = [
    ['caseType', 'Tipo de caso'],
    ['accidentType', 'Tipo de accidente'],
    ['origin', 'Origen'],
    ['coverage', 'Cobertura'],
    ['workerType', 'Tipo de trabajador'],
    ['PRICCase', 'Casos PRIC'],
    ['resolutionCase', 'Casos - Resolución 1401 de 2007'],
    ['inability', 'Incapacidad Permanente Parcial o Invalidez']
  ];
  const opt = [
    ['headquarter', 'Sede', false],
    ['occurrenceDepartment', 'Departamento de ocurrencia', false],
    ['occurrenceCity', 'Ciudad de ocurrencia (AT)', true],
    ['branch', 'Sucursal (EL)', true]
  ];
  function campoDrop(id, etiqueta, esReq, deshab) {
    return '<div class="w-full flex-initial">' +
      '<div class="Dropdown-module_container__E2iWQ">' +
      '<span class="Dropdown-module_title__2aWfi">' + etiqueta +
      (esReq ? ' <span class="cm-text-[#f44336]">*</span>' : '') + '</span></div>' +
      '<div ' + (esReq ? 'required="" ' : '') + 'id="' + id + '" title="' + etiqueta +
      '" data-testid="auto-complete">' +
      '<input id="' + id + '" role="combobox" placeholder="Selecciona una opción" autocomplete="off"' +
      (deshab ? ' disabled=""' : '') + '></div></div>';
  }
  let drops = '';
  req.forEach(function (c) { drops += campoDrop(c[0], c[1], true, c[0] === 'accidentType'); });
  opt.forEach(function (c) { drops += campoDrop(c[0], c[1], false, c[2]); });
  const fixture = `
    <div id="reporte">
      <div class="w-full flex flex-col gap-6 mb-10 md:mb-20">
        <div class="flex flex-col md:flex-row w-full justify-between gap-6">${drops}</div>
        <div class="mb-6">
          <span class="block font-bold text-sm mb-2"><span class="flex items-center">Fecha de ocurrencia (AT) o de diagnóstico (EL)<span class="cm-text-red-500 ml-[2px]">*</span></span></span>
          <div class="flex flex-col sm:flex-row gap-4 md:gap-6 w-full">
            <div class="cm-relative md:min-w-[195px] w-full"><div><div class="cm-flex"><div id="container-group" class="cm-w-full cm-relative cm-group">
              <input name="initialDate" placeholder="Fecha inicial" type="text" readonly="" classnamecalendar="md:left-[-27%]" autocomplete="off">
            </div></div></div></div>
            <div class="cm-relative md:min-w-[195px] w-full"><div><div class="cm-flex"><div id="container-group" class="cm-w-full cm-relative cm-group">
              <input name="finalDate" placeholder="Fecha final" type="text" readonly="" disabled="" classnamecalendar="md:left-[-27%]" autocomplete="off">
            </div></div></div></div>
          </div>
        </div>
        <div class="mb-6" id="bloqueFechaOpcional">
          <span class="block font-bold text-sm mb-2"><span class="flex items-center">Fecha de reporte (opcional)</span></span>
          <div class="flex flex-col sm:flex-row gap-4 md:gap-6 w-full">
            <div class="cm-relative md:min-w-[195px] w-full"><div><div class="cm-flex"><div id="container-group" class="cm-w-full cm-relative cm-group">
              <input id="optFechaReal" name="optionalDate" placeholder="Fecha de reporte" type="text" readonly="" autocomplete="off">
            </div></div></div></div>
          </div>
        </div>
      </div>
      <div id="opts"></div>
    </div>`;
  const dom = new JSDOM(fixture, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  const d = w.document;
  w.setTimeout = function (fn) { return setTimeout(fn, 0); };
  w.clearTimeout = function (id) { clearTimeout(id); };

  const clicks = {
    combos: {}, opciones: [], orden: [], aperturas: {}, fechas: {},
    grises: 0, cabeceras: [], habilitadoAccidentType: false
  };
  req.concat(opt).forEach(function (c) { clicks.combos[c[0]] = 0; });
  const optsBox = d.getElementById('opts');
  function abrirLista(inp) {
    optsBox.innerHTML = '';
    const lista = d.createElement('div');
    lista.setAttribute('role', 'listbox');
    ['Todos', 'Accidente de Trabajo', 'Enfermedad Laboral'].forEach(function (t) {
      const li = d.createElement('li');
      li.setAttribute('role', 'option');
      li.textContent = t;
      li.addEventListener('click', function () {
        inp.value = t;
        clicks.opciones.push(inp.id + '=' + t);
        clicks.orden.push(inp.id);
        if (inp.id === 'caseType') {
          const at = d.querySelector('input[id="accidentType"]');
          at.disabled = false;
          at.removeAttribute('disabled');
          clicks.habilitadoAccidentType = true;
        }
        optsBox.innerHTML = '';
      });
      lista.appendChild(li);
    });
    optsBox.appendChild(lista);
  }
  d.querySelectorAll('input[role="combobox"]').forEach(function (inp) {
    inp.addEventListener('click', function () {
      clicks.combos[inp.id]++;
      if (inp.disabled) return;
      abrirLista(inp);
    });
  });

  // Calendario React simulado (mismas clases/estructura del portal real).
  let calRoot = null;
  let calState = null;
  const MESES_PORTAL = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
  function cerrarCal() {
    if (calRoot && calRoot.parentElement) calRoot.parentElement.removeChild(calRoot);
    calRoot = null;
    calState = null;
  }
  function renderCal() {
    if (!calRoot || !calState) return;
    calRoot.innerHTML = '';
    const filaTop = d.createElement('div');
    const prev = d.createElement('button');
    prev.type = 'button';
    prev.setAttribute('data-testid', 'prev-button');
    prev.textContent = 'ant';
    filaTop.appendChild(prev);
    const head = d.createElement('button');
    head.type = 'button';
    head.className = 'cabecera';
    let contenidoHead;
    if (calState.view === 'day') {
      contenidoHead = MESES[calState.mes] + ' de ' + calState.anio;
    } else {
      contenidoHead = String(calState.anio);
    }
    head.textContent = contenidoHead;
    clicks.cabeceras.push(contenidoHead);
    filaTop.appendChild(head);
    const next = d.createElement('button');
    next.type = 'button';
    next.setAttribute('data-testid', 'next-button');
    next.textContent = 'sig';
    if (calState.view === 'day') next.setAttribute('disabled', '');
    filaTop.appendChild(next);
    calRoot.appendChild(filaTop);
    const cuerpo = d.createElement('div');
    if (calState.view === 'months') {
      for (let m = 0; m < 12; m++) {
        const b = d.createElement('button');
        b.type = 'button';
        b.setAttribute('data-mes', String(m));
        b.textContent = MESES_PORTAL[m];
        cuerpo.appendChild(b);
      }
    } else {
      const diasMes = new Date(calState.anio, calState.mes + 1, 0).getDate();
      function diaBtn(num, gris) {
        const b = d.createElement('button');
        b.type = 'button';
        b.className = 'cm-text-gray-100 cm-block cm-flex-1 cm-w-[36px] cm-h-[34px] cm-rounded-lg cm-gray-100 cm-border-0 cm-text-center' +
          (gris ? ' gray--200' : '');
        b.textContent = String(num);
        cuerpo.appendChild(b);
      }
      for (let g = 29; g <= 31; g++) diaBtn(g, true);
      for (let dia = 1; dia <= diasMes; dia++) diaBtn(dia, false);
      for (let g = 1; g <= 6; g++) diaBtn(g, true);
    }
    calRoot.appendChild(cuerpo);
  }
  function abrirCal(inp) {
    if (calRoot) cerrarCal();
    calState = { campo: inp, view: 'day', anio: 2026, mes: 11 };
    calRoot = d.createElement('div');
    calRoot.className = 'cm-absolute cm-z-50 cm-block cm-pt-2 cm-w-full cm-text-center cm-min-w-[300px] cm-top-full cm-mt-2 md:left-[-27%]';
    d.getElementById('reporte').appendChild(calRoot);
    calRoot.addEventListener('click', function (ev) {
      const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (!btn) return;
      const testid = btn.getAttribute('data-testid');
      if (testid === 'prev-button') {
        if (calState.view === 'day') {
          calState.mes--;
          if (calState.mes < 0) { calState.mes = 11; calState.anio--; }
        } else {
          calState.anio--;
        }
        renderCal();
        return;
      }
      if (testid === 'next-button') {
        if (calState.view === 'day') {
          calState.mes++;
          if (calState.mes > 11) { calState.mes = 0; calState.anio++; }
        } else {
          calState.anio++;
        }
        renderCal();
        return;
      }
      if (btn.classList.contains('cabecera')) {
        calState.view = calState.view === 'day' ? 'months' : 'day';
        renderCal();
        return;
      }
      if (calState.view === 'months') {
        if (btn.getAttribute('data-mes') !== null) {
          calState.mes = Number(btn.getAttribute('data-mes'));
          calState.view = 'day';
          renderCal();
        }
        return;
      }
      if (String(btn.className || '').indexOf('gray--200') >= 0) {
        clicks.grises++;
        return;
      }
      const dia = Number(btn.textContent.trim());
      if (!dia) return;
      const campo = calState.campo;
      const valor = String(dia).padStart(2, '0') + '/' +
        String(calState.mes + 1).padStart(2, '0') + '/' + calState.anio;
      campo.value = valor;
      clicks.fechas[campo.name] = valor;
      cerrarCal();
      if (campo.name === 'initialDate') {
        const fin = d.querySelector('input[name="finalDate"]');
        fin.disabled = false;
        fin.removeAttribute('disabled');
      }
    });
    renderCal();
  }
  ['initialDate', 'finalDate', 'optionalDate'].forEach(function (name) {
    const inp = d.querySelector('input[name="' + name + '"]');
    inp.addEventListener('focusin', function () {
      clicks.aperturas[name] = (clicks.aperturas[name] || 0) + 1;
      if (inp.disabled) return;
      abrirCal(inp);
    });
  });

  return { dom: dom, w: w, d: d, clicks: clicks };
}

async function correrMaterialPortalReal(srcScript) {
  const f = montarFormularioPortalReal();
  const iso = fechas || { desdeDm: '01/01/2016', hastaDm: hoyDm, desde: '2016-01-01', hasta: hoyIso };
  let r = null;
  let error = '';
  try {
    r = await f.w.eval(srcScript + '(' + JSON.stringify(iso) + ')');
  } catch (e) {
    error = e.message;
  }
  return { r: r, error: error, clicks: f.clicks, d: f.d, w: f.w };
}

async function correrMaterial(srcScript) {
  const f = montarFormularioMaterial();
  const iso = fechas || { desdeDm: '01/01/2016', hastaDm: hoyDm, desde: '2016-01-01', hasta: hoyIso };
  let r = null;
  let error = '';
  try {
    r = await f.w.eval(srcScript + '(' + JSON.stringify(iso) + ')');
  } catch (e) {
    error = e.message;
  }
  return { r: r, error: error, clicks: f.clicks, selectedDates: f.selectedDates };
}

(async function main() {
  // ── Credenciales: guardar, leer las dos, borrar y preservar ─────────────
  limpiarCredenciales();
  const opcionesExito = {
    formularioEncontrado: true,
    datosFormulario: { listo: false, enB2c: false, url: 'https://portalcliente.colmenaseguros.com/portal' }
  };
  const puente = correrBridge(opcionesExito);

  const r1 = await puente.handlers['arl:conectar'](null, { usuario: 'u-arl', clave: 'clave-arl', recordar: true });
  const st1 = await puente.handlers['arl:credenciales-estado']();
  chk('B1 conectar con recordar=true guarda usuario y clave', function () {
    return !!(r1 && r1.success) && !!st1 && st1.success === true &&
      st1.data && st1.data.guardadas === true &&
      st1.data.usuario === 'u-arl' && st1.data.clave === 'clave-arl';
  }, JSON.stringify(st1 && st1.data));
  const enDisco = leer(encPath);
  chk('B2 en disco quedan cifradas (sin usuario ni clave en texto plano)', function () {
    return enDisco.length > 0 && enDisco.indexOf('clave-arl') === -1 && enDisco.indexOf('u-arl') === -1;
  });

  // Otra instancia del bridge (como al cerrar y reabrir la app): sigue leyendo.
  const puente2 = correrBridge(opcionesExito);
  const st2 = await puente2.handlers['arl:credenciales-estado']();
  chk('B3 al reabrir, el estado devuelve usuario Y clave para recordar ambos', function () {
    return !!st2 && st2.success === true && st2.data && st2.data.guardadas === true &&
      st2.data.usuario === 'u-arl' && st2.data.clave === 'clave-arl';
  }, JSON.stringify(st2 && st2.data));

  const rSinRecordar = await puente.handlers['arl:conectar'](null, { usuario: 'u2', clave: 'c2', recordar: false });
  const st3 = await puente.handlers['arl:credenciales-estado']();
  chk('B4 conectar con recordar=false borra las credenciales guardadas', function () {
    return !!(rSinRecordar && rSinRecordar.success) && !!st3 && st3.success === true &&
      st3.data && st3.data.guardadas === false;
  }, JSON.stringify(st3 && st3.data));

  // Guardar de nuevo y conectar sin `recordar` (uso interno): no las borra.
  await puente.handlers['arl:conectar'](null, { usuario: 'u3', clave: 'c3', recordar: true });
  const rSinParam = await puente.handlers['arl:conectar'](null, { usuario: 'u3', clave: 'c3' });
  const st4 = await puente.handlers['arl:credenciales-estado']();
  chk('B5 conectar sin el parametro recordar NO borra lo guardado', function () {
    return !!(rSinParam && rSinParam.success) && !!st4 && st4.data &&
      st4.data.guardadas === true && st4.data.usuario === 'u3' && st4.data.clave === 'c3';
  }, JSON.stringify(st4 && st4.data));

  const puenteError = correrBridge({
    formularioEncontrado: true,
    datosFormulario: { listo: false, hayError: true, error: 'Usuario o clave incorrectos.', enB2c: true, url: 'x' }
  });
  const rError = await puenteError.handlers['arl:conectar'](null, { usuario: 'mal', clave: 'mal', recordar: false });
  const st5 = await puente.handlers['arl:credenciales-estado']();
  chk('B6 si la ARL rechaza y recordar=false, se borran las credenciales viejas', function () {
    return !!rError && rError.success === false && rError.error && rError.error.code === 'CREDENCIALES_RECHAZADAS' &&
      !!st5 && st5.data && st5.data.guardadas === false;
  }, JSON.stringify(rError && rError.error));

  // ── Modal: al abrir con credenciales guardadas, vienen usuario y clave ──
  const guardadas = { guardadas: true, usuario: 'u-arl', clave: 'clave-arl' };
  const m1 = montarModulo323(modulo, guardadas);
  m1.d.getElementById('arlConnectBtn').click();
  await tick();
  const usuarioM = m1.d.getElementById('arlUserInput');
  const claveM = m1.d.getElementById('arlPassInput');
  const recordarM = m1.d.getElementById('arlRememberInput');
  chk('C1 el modal recuerda el USUARIO guardado al abrir', function () {
    return usuarioM.value === 'u-arl';
  }, 'usuario=' + usuarioM.value);
  chk('C2 el modal recuerda la CLAVE guardada al abrir (sigue siendo password)', function () {
    return claveM.value === 'clave-arl' && claveM.type === 'password';
  }, 'clave=' + claveM.value + ' type=' + claveM.type);
  chk('C3 la casilla Recordar queda marcada con credenciales guardadas', function () {
    return recordarM.checked === true;
  });
  // Al enviar, el renderer manda recordar=true y las dos credenciales.
  m1.d.getElementById('arlModalSubmit').click();
  await tick(); await tick(); await tick();
  chk('C4 al conectar se envian usuario, clave y recordar=true', function () {
    const p = m1.llamadas.conectar[0];
    return m1.llamadas.conectar.length === 1 && !!p &&
      p.usuario === 'u-arl' && p.clave === 'clave-arl' && p.recordar === true;
  }, JSON.stringify(m1.llamadas.conectar[0]));

  // ── Formulario de Material: solo obligatorios y rango 2016..hoy ─────────
  const srcMaterial = scriptDelBridge('LLENAR_MATERIAL');
  const normal = await correrMaterial(srcMaterial);
  chk('D1 FUNCIONAL: los combos obligatorios se llenan (por aria-required y por *)', function () {
    const r = normal.r;
    return !normal.error && !!(r && r.ok) &&
      normal.clicks.combos.reqTipo === 1 && normal.clicks.combos.reqEvento === 1 &&
      normal.clicks.opciones.indexOf('reqTipo=Todos') >= 0 &&
      normal.clicks.opciones.indexOf('reqEvento=Propios del trabajo') >= 0;
  }, normal.error || JSON.stringify(normal.r) + ' clicks=' + JSON.stringify(normal.clicks));
  chk('D2 FUNCIONAL: los combos opcionales (Sede/Depto/Ciudad/Sucursal) NO se tocan', function () {
    return normal.clicks.combos.optSede === 0 && normal.clicks.combos.optDepto === 0 &&
      normal.clicks.combos.optCiudad === 0 && normal.clicks.combos.optSucursal === 0;
  }, JSON.stringify(normal.clicks.combos));
  chk('D3 FUNCIONAL: las fechas obligatorias se eligen (01/01/2016 y hoy)', function () {
    const sd = normal.selectedDates;
    const hoyEtiqueta = hoy.getDate() + ' de ' + MESES[hoy.getMonth()] + ' de ' + hoy.getFullYear();
    return normal.clicks.fechaCampos.reqDesde === 1 && normal.clicks.fechaCampos.reqHasta === 1 &&
      sd.reqDesde === '1 de enero de 2016' && sd.reqHasta === hoyEtiqueta;
  }, JSON.stringify(normal.selectedDates));
  chk('D4 FUNCIONAL: la fecha opcional NO se toca', function () {
    return normal.clicks.fechaCampos.optFecha === 0 && normal.selectedDates.optFecha === undefined;
  }, JSON.stringify(normal.clicks.fechaCampos) + ' fechas=' + JSON.stringify(normal.selectedDates));
  chk('D5 FUNCIONAL: el calendario navega por vistas hasta enero de 2016', function () {
    return normal.clicks.celdas[0] === '1 de enero de 2016' &&
      normal.clicks.celdas.length === 2;
  }, JSON.stringify(normal.clicks.celdas));

  // ── Portal REAL (React/Tailwind): required en el envoltorio y calendario propio ──
  const real = await correrMaterialPortalReal(srcMaterial);
  const reqIds = ['caseType', 'accidentType', 'origin', 'coverage', 'workerType',
    'PRICCase', 'resolutionCase', 'inability'];
  const optIds = ['headquarter', 'occurrenceDepartment', 'occurrenceCity', 'branch'];
  chk('E1 FUNCIONAL REAL: los 8 combos con required en el envoltorio se llenan con Todos', function () {
    const r = real.r;
    return !real.error && !!(r && r.ok) &&
      reqIds.every(function (id) {
        return real.clicks.combos[id] === 1 &&
          real.clicks.opciones.indexOf(id + '=Todos') >= 0;
      });
  }, real.error || JSON.stringify(real.r) + ' combos=' + JSON.stringify(real.clicks.combos));
  chk('E2 FUNCIONAL REAL: Tipo de accidente se habilita y se llena en la segunda pasada', function () {
    const orden = real.clicks.orden;
    return real.clicks.habilitadoAccidentType === true &&
      real.clicks.combos.accidentType === 1 &&
      orden.indexOf('caseType') >= 0 && orden.indexOf('accidentType') > orden.indexOf('caseType');
  }, JSON.stringify(real.clicks.orden));
  chk('E3 FUNCIONAL REAL: los 4 combos opcionales (sin required) NO se tocan', function () {
    return optIds.every(function (id) {
      return real.clicks.combos[id] === 0 &&
        real.d.querySelector('input[id="' + id + '"]').value === '';
    });
  }, JSON.stringify(optIds.map(function (id) {
    return id + ':' + real.clicks.combos[id];
  })));
  chk('E4 FUNCIONAL REAL: calendario React elige 01/01/2016 y hoy sin tocar dias grises', function () {
    const ini = real.d.querySelector('input[name="initialDate"]');
    const fin = real.d.querySelector('input[name="finalDate"]');
    return !real.error && !!real.r && real.r.ok &&
      ini.value === '01/01/2016' && fin.value === hoyDm &&
      fin.disabled === false && real.clicks.grises === 0 &&
      real.clicks.cabeceras.indexOf('enero de 2016') >= 0 &&
      real.clicks.fechas.initialDate === '01/01/2016' &&
      real.clicks.fechas.finalDate === hoyDm;
  }, JSON.stringify({ ini: real.d.querySelector('input[name="initialDate"]').value,
    fin: real.d.querySelector('input[name="finalDate"]').value,
    fechas: real.clicks.fechas, cabeceras: real.clicks.cabeceras.slice(0, 14),
    grises: real.clicks.grises }));
  chk('E5 FUNCIONAL REAL: la fecha opcional de reporte NO se abre ni se llena', function () {
    const opc = real.d.getElementById('optFechaReal');
    return opc.value === '' && !real.clicks.aperturas.optionalDate &&
      real.clicks.fechas.optionalDate === undefined;
  }, JSON.stringify({ valor: real.d.getElementById('optFechaReal').value,
    aperturas: real.clicks.aperturas }));

  // La medicion sobre el portal REAL: distingue los 8 obligatorios de los 4
  // opcionales y lee el rotulo de encima (no el "Selecciona una opcion").
  const fMedReal = montarFormularioPortalReal();
  const medReal = fMedReal.w.eval(scriptDelBridge('MEDIR_REPORTE'));
  chk('E6 FUNCIONAL REAL: la medicion marca 8 combos y 2 fechas obligatorias de 12 y 3', function () {
    const combos = (medReal && medReal.combos) || [];
    const fechasM = (medReal && medReal.fechas) || [];
    const reqC = combos.filter(function (c) { return c.requerido === true; });
    const optC = combos.filter(function (c) { return c.requerido === false; });
    const reqF = fechasM.filter(function (f) { return f.requerido === true; });
    const optF = fechasM.filter(function (f) { return f.requerido === false; });
    const tipo = combos.filter(function (c) { return c.id === 'caseType'; })[0] || {};
    return !medReal.error && combos.length === 12 && fechasM.length === 3 &&
      reqC.length === 8 && optC.length === 4 && reqF.length === 2 && optF.length === 1 &&
      String(tipo.etiqueta || '').indexOf('Tipo de caso') >= 0 &&
      String(tipo.etiqueta || '').toLowerCase().indexOf('selecciona') < 0;
  }, JSON.stringify({ combos: (medReal.combos || []).map(function (c) {
    return c.id + ':' + c.requerido;
  }), fechas: (medReal.fechas || []).map(function (f) {
    return (f.name || f.placeholder) + ':' + f.requerido;
  }), error: medReal.error }));

  // ── Mordidas: si se rompe la regla, el check correspondiente muerde ─────
  const mutSinGuardar = bridge.split('mod.saveCredentials(cfg, { usuario: usuario, clave: clave });')
    .join('/* sin guardar */');
  limpiarCredenciales();
  const puenteSinGuardar = correrBridge(opcionesExito, mutSinGuardar);
  await puenteSinGuardar.handlers['arl:conectar'](null, { usuario: 'um', clave: 'cm', recordar: true });
  const stMut1 = await puenteSinGuardar.handlers['arl:credenciales-estado']();
  chk('M1 la mordida: sin saveCredentials, el check B1 muerde', function () {
    return mutSinGuardar !== bridge && !(stMut1 && stMut1.data && stMut1.data.guardadas === true);
  }, JSON.stringify(stMut1 && stMut1.data));

  limpiarCredenciales();
  const credGuardar = correrBridge(opcionesExito);
  await credGuardar.handlers['arl:conectar'](null, { usuario: 'u4', clave: 'c4', recordar: true });
  const mutSinBorrar = bridge.split('mod.clearCredentials(cfg);').join('/* sin borrar */');
  const puenteSinBorrar = correrBridge(opcionesExito, mutSinBorrar);
  await puenteSinBorrar.handlers['arl:conectar'](null, { usuario: 'u4', clave: 'c4', recordar: false });
  const stMut2 = await puenteSinBorrar.handlers['arl:credenciales-estado']();
  chk('M2 la mordida: sin clearCredentials al no recordar, el check B4 muerde', function () {
    return mutSinBorrar !== bridge && !!(stMut2 && stMut2.data && stMut2.data.guardadas === true);
  }, JSON.stringify(stMut2 && stMut2.data));

  const mutModal = modulo.split('if (st.data.clave && passInput) passInput.value = st.data.clave;')
    .join('/* sin clave recordada */');
  const mMut = montarModulo323(mutModal, guardadas);
  mMut.d.getElementById('arlConnectBtn').click();
  await tick();
  chk('M3 la mordida: sin precargar la clave, el check C2 muerde', function () {
    return mutModal !== modulo && mMut.d.getElementById('arlPassInput').value === '';
  }, 'clave=' + mMut.d.getElementById('arlPassInput').value);

  const mutCombos = srcMaterial.split('if (!esRequerido(el)) continue;').join('/* todos */');
  const rMutCombos = await correrMaterial(mutCombos);
  chk('M4 la mordida: sin filtrar combos obligatorios, el check D2 muerde', function () {
    return mutCombos !== srcMaterial &&
      !(rMutCombos.clicks.combos.optSede === 0 && rMutCombos.clicks.combos.optDepto === 0 &&
        rMutCombos.clicks.combos.optCiudad === 0 && rMutCombos.clicks.combos.optSucursal === 0);
  }, JSON.stringify(rMutCombos.clicks.combos));

  const mutFechas = srcMaterial.split('if (!esRequerido(inp)) continue;').join('/* todas */');
  const rMutFechas = await correrMaterial(mutFechas);
  chk('M5 la mordida: sin filtrar fechas obligatorias, el check D4 muerde', function () {
    return mutFechas !== srcMaterial &&
      !(rMutFechas.clicks.fechaCampos.optFecha === 0 && rMutFechas.selectedDates.optFecha === undefined);
  }, JSON.stringify(rMutFechas.clicks.fechaCampos));

  let mutCal = srcMaterial
    .split('var per0 = botonPeriodo();').join('var per0 = null;')
    .split('var atras = botonPrev();').join('var atras = null;')
    .split('var btn = (yv && yv < anio) ? botonNext() : botonPrev();').join('var btn = null;');
  const rMutCal = await correrMaterial(mutCal);
  chk('M6 la mordida: sin navegacion de calendario, el check D3 muerde', function () {
    return mutCal !== srcMaterial && rMutCal.selectedDates.reqDesde !== '1 de enero de 2016';
  }, JSON.stringify(rMutCal.selectedDates));

  // M7: si el rango vuelve al anio en curso, el check A1 muerde.
  const fechasMut = bridge.split("desdeDm: '01/01/2016'").join("desdeDm: '01/01/' + anio")
    .split("desde: '2016-01-01'").join("desde: anio + '-01-01'");
  const fMut = (function () {
    const i = fechasMut.indexOf('function _fechasFiltro() {');
    const j = fechasMut.indexOf('\n}', i);
    if (i < 0 || j < 0) return null;
    try { return new Function(fechasMut.slice(i, j + 2) + '; return _fechasFiltro();')(); }
    catch (e) { return null; }
  })();
  chk('M7 la mordida: con el rango del anio en curso, el check A1 muerde', function () {
    return fechasMut !== bridge && !(!!fMut && fMut.desdeDm === '01/01/2016' && fMut.desde === '2016-01-01');
  }, JSON.stringify(fMut));

  const mutRealReq = srcMaterial
    .split("if (p.hasAttribute && p.hasAttribute('required')) return true;").join('/* sin required */')
    .split("if (lab.indexOf('*') >= 0) return true;").join('/* sin estrella */')
    .split("if (lab.indexOf('obligatori') >= 0 || lab.indexOf('requerid') >= 0 || lab.indexOf('required') >= 0) return true;").join('/* sin texto */')
    .split('return cercaDeRequerido(el);').join('return false;');
  const rMutRealReq = await correrMaterialPortalReal(mutRealReq);
  chk('M8 la mordida: sin leer required/estrella, el check E1 muerde', function () {
    const lleno = reqIds.every(function (id) {
      return rMutRealReq.clicks.combos[id] === 1 &&
        rMutRealReq.clicks.opciones.indexOf(id + '=Todos') >= 0;
    });
    return mutRealReq !== srcMaterial && !lleno;
  }, JSON.stringify(rMutRealReq.clicks.combos));

  const mutRealCal = srcMaterial.split('if (!mbtn) return false;').join('return false;');
  const rMutRealCal = await correrMaterialPortalReal(mutRealCal);
  chk('M9 la mordida: sin elegir el mes en el calendario React, el check E4 muerde', function () {
    const ini = rMutRealCal.d.querySelector('input[name="initialDate"]');
    const fin = rMutRealCal.d.querySelector('input[name="finalDate"]');
    return mutRealCal !== srcMaterial && !(ini.value === '01/01/2016' && fin.value === hoyDm);
  }, 'ini=' + rMutRealCal.d.querySelector('input[name="initialDate"]').value +
    ' fin=' + rMutRealCal.d.querySelector('input[name="finalDate"]').value);

  const srcMed = scriptDelBridge('MEDIR_REPORTE') || '';
  const mutMedReal = srcMed
    .split("if (p.hasAttribute && p.hasAttribute('required')) return true;").join('')
    .split("if (t.indexOf('*') >= 0) return true;").join('')
    .split("if (/obligatori|requerid|required/i.test(t)) return true;").join('')
    .split("if (tx.length <= 300 && tx.indexOf('*') >= 0) return true;").join('');
  const fMutMed = montarFormularioPortalReal();
  const medMut = fMutMed.w.eval(mutMedReal);
  chk('M10 la mordida: sin detectar el required real, el check E6 muerde', function () {
    const reqC = ((medMut && medMut.combos) || []).filter(function (c) { return c.requerido === true; });
    return mutMedReal !== srcMed && !(reqC.length === 8);
  }, 'reqC=' + ((medMut && medMut.combos) || []).filter(function (c) { return c.requerido === true; }).length);

  correr();
})();
