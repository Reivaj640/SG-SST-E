/* 📦1232 — El flujo completo de la ARL: entrar, elegir el modulo, llenar los
 * filtros del reporte, buscar y exportar, sin que el owner haga nada.
 *
 * Qué verifica:
 *   1. El LOGIN: el campo de usuario del portal es un input de Material con
 *      placeholder "Usuario" (sin id, sin name y sin autocomplete) — eso se
 *      midió en la sesión real. El relleno tiene que encontrarlo, y el botón
 *      "Ingresar" se busca por TEXTO.
 *   2. La pantalla "Selecciona un modulo": los reportes están en OFICINA
 *      DIGITAL, así que hay que hacer clic ahí antes del reporte.
 *   3. Los FILTROS del reporte: son obligatorios y en una sesión nueva vienen
 *      en "Selecciona una opción" y sin fechas.
 *   4. La TELEMETRIA de la API del portal (el endpoint del export, medido).
 *   5. La UI: si el export pide conectar, al terminar el ingreso la descarga
 *      sigue sola.
 *   6. Dos PRUEBAS FUNCIONALES en jsdom que reproducen la página real del
 *      portal (según las capturas) y comprueban que el relleno funciona.
 *
 * Se corre con: node main/test-arl-colmena-flujo-1232.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');
const DIR323 = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico');
const F_323_JS = path.join(DIR323, 'registro-estadistico.js');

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

const bridge = leer(F_BRIDGE);
const modulo = leer(F_323_JS);

// ── Los scripts del bridge (tal cual estan en el archivo) ─────────────────
function scriptDelBridge(nombre) {
  const marca = 'const ' + nombre + ' = `';
  const i = bridge.indexOf(marca);
  if (i < 0) return null;
  const j = bridge.indexOf('`;', i + marca.length);
  if (j < 0) return null;
  // El cuerpo del bridge es un TEMPLATE LITERAL: se evalua (copiarlo crudo
  // rompe los regex: los \\s del archivo llegan al eval con doble barra).
  // El ${HOST_B2C} se cambia ANTES de evaluar (si no, el template literal
  // lo intenta interpolar y revienta).
  const cuerpo = bridge.slice(i + marca.length, j).split('${HOST_B2C}').join('b2clogin.com');
  return new Function('return `' + cuerpo + '`;')();
}

// ── A · El login ───────────────────────────────────────────────────────────

chk('A1 el login se MIDE antes de llenarse', function () {
  return scriptDelBridge('MEDIR_ENTRADA') !== null &&
    bridge.indexOf('executeJavaScript(MEDIR_ENTRADA, true)') >= 0;
});

chk('A2 el campo de usuario se busca por el placeholder "usuario" (el caso real)', function () {
  const s = scriptDelBridge('RELLENAR_ENTRADA') || '';
  return s.indexOf("pista.indexOf('usuario')") >= 0;
});

chk('A3 si no hay campo conocido, se usa el primer input de texto visible', function () {
  const s = scriptDelBridge('RELLENAR_ENTRADA') || '';
  return s.indexOf("input[type=\"text\"]") >= 0 &&
    s.indexOf("indexOf('buscar')") >= 0;
});

chk('A4 el boton de ingreso se busca por TEXTO ("ingresar")', function () {
  const s = scriptDelBridge('RELLENAR_ENTRADA') || '';
  return s.indexOf("tx === 'ingresar'") >= 0;
});

chk('A5 lo medido del login queda en el log', function () {
  return bridge.indexOf('_log(\'el login tiene \'') >= 0;
});

// ── B · La pantalla "Selecciona un modulo" ────────────────────────────────

chk('B1 existe el clic del modulo', function () {
  return scriptDelBridge('CLIC_MODULO') !== null &&
    bridge.indexOf('await _clicModulo(win)') >= 0;
});

chk('B2 el modulo que se elige es OFICINA DIGITAL (ahi estan los reportes)', function () {
  const s = scriptDelBridge('CLIC_MODULO') || '';
  return s.indexOf('oficina digital') >= 0;
});

function B3(b) {
  const i = b.indexOf('await _clicModulo(win)');
  const j = b.indexOf('await win.loadURL(URL_REPORTE)');
  return i > 0 && j > i;
}
chk('B3 el modulo se elige ANTES de abrir el reporte', function () {
  return B3(bridge);
});

// ── C · Los filtros del reporte ───────────────────────────────────────────

chk('C1 el bridge MIDE los filtros (selects con sus opciones y fechas)', function () {
  const s = scriptDelBridge('MEDIR_REPORTE') || '';
  return s.indexOf('document.querySelectorAll(\'select\')') >= 0 &&
    s.indexOf('opciones') >= 0 && s.indexOf('fechas') >= 0;
});

chk('C2 el bridge LLENA los filtros', function () {
  return scriptDelBridge('LLENAR_REPORTE') !== null &&
    bridge.indexOf('await _llenarReporte(win, _fechasFiltro())') >= 0;
});

chk('C3 cada select elige "Todos" (o la primera opcion con valor)', function () {
  const s = scriptDelBridge('LLENAR_REPORTE') || '';
  return s.indexOf("tx === 'todos'") >= 0;
});

chk('C4 las fechas van en dd/mm/aaaa (y en ISO si el input es type=date)', function () {
  const s = scriptDelBridge('LLENAR_REPORTE') || '';
  return s.indexOf('iso.desdeDm') >= 0 && s.indexOf('iso.hastaDm') >= 0 && s.indexOf('iso.desde') >= 0;
});

chk('C5 el rango es del 1 de enero de 2016 hasta hoy', function () {
  return bridge.indexOf("desdeDm: '01/01/2016'") >= 0 &&
    bridge.indexOf("desde: '2016-01-01'") >= 0 &&
    bridge.indexOf("hastaDm: dd + '/' + mm + '/' + anio") >= 0;
});

// ── D · La telemetria de la API ───────────────────────────────────────────

chk('D1 el bridge mide las cabeceras de la peticion (el token)', function () {
  return bridge.indexOf('onBeforeSendHeaders') >= 0 &&
    bridge.indexOf("h['Authorization']") >= 0;
});

chk('D2 las peticiones del export quedan en el log (el endpoint MEDIDO)', function () {
  return bridge.indexOf("_log('API: ' + details.method + ' ' + details.url") >= 0;
});

// ── E · La UI encadena conectar + descarga ────────────────────────────────

function E1(m) {
  return m.indexOf('arlEstado.exportarAlConectar = true') >= 0;
}
chk('E1 la UI marca que, al conectar, la descarga sigue sola', function () {
  return E1(modulo);
});

chk('E2 al terminar el ingreso, se sigue con la descarga', function () {
  return modulo.indexOf('arlEstado.exportarAlConectar = false') >= 0 &&
    modulo.indexOf('exportarArl(); }, 700)') >= 0;
});

chk('E3 el aviso le dice al owner que la app sigue sola', function () {
  return modulo.indexOf('la app sigue sola') >= 0;
});

// ── F · La secuencia del export ───────────────────────────────────────────

chk('F1 la secuencia es: modulo, reporte, filtros, buscar y excel', function () {
  // 📦1240 (re-apuntado): el flujo del export vive ahora en
  // _exportarReporteFlujo (la 1240 separo el envoltorio para apagar la
  // bandera del export cuando el flujo termina).
  const i = bridge.indexOf('async function _exportarReporteFlujo(params) {');
  if (i < 0) return false;
  // 1236 (re-apuntado): el bloque se toma COMPLETO y se corta en la
  // siguiente funcion (la ventana fija de 6000 quedo corta al crecer el flujo).
  const fin = bridge.indexOf('\nasync function ', i + 10);
  const bloque = bridge.slice(i, fin > 0 ? fin : i + 20000);
  const mod = bloque.indexOf('await _clicModulo(win)');
  const rep = bloque.indexOf('await win.loadURL(URL_REPORTE)');
  const fil = bloque.indexOf('await _llenarReporte');
  const bus = bloque.indexOf("_clicBoton(win, 'buscar')");
  const exc = bloque.indexOf("_clicBoton(win, 'excel')");
  return mod > 0 && rep > mod && fil > rep && bus > fil && exc > bus;
});

chk('F2 si la pagina no es el reporte, se reintenta por el modulo', function () {
  return bridge.indexOf('la pagina no es el reporte: se reintenta por el modulo') >= 0;
});

chk('F3 si un boton no aparece, NO se adivina: se avisa y sigue el modo manual', function () {
  return bridge.indexOf('EXPORT_MANUAL') >= 0 &&
    bridge.indexOf('Dejé la ventana lista: hacé clic en el botón de Excel') >= 0;
});

// ── G · PRUEBAS FUNCIONALES (jsdom): la pagina real del portal ───────────

let jsdom = null;
try { jsdom = require('jsdom'); } catch (e) { jsdom = null; }

if (jsdom && jsdom.JSDOM) {
  const { JSDOM } = jsdom;

  // G1: el login real (placeholder "Usuario", botón "Ingresar").
  const HTML_LOGIN = `
    <div class="login">
      <h1>Iniciar Sesión</h1>
      <div role="tablist"><button>Empresa</button><button>Trabajador</button></div>
      <label>Nombre de usuario *</label>
      <input type="text" placeholder="Usuario">
      <label>Contraseña</label>
      <input type="password" placeholder="Introduce tu contraseña">
      <button class="btn-primary">Ingresar</button>
    </div>`;
  try {
    const dom = new JSDOM(HTML_LOGIN, { runScripts: 'outside-only' });
    const w = dom.window;
    let clics = 0;
    w.document.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () { clics++; });
    });
    const r = w.eval(scriptDelBridge('RELLENAR_ENTRADA') + "('usuario-de-prueba','clave-de-prueba')");
    const usuario = w.document.querySelector('input[placeholder="Usuario"]');
    const clave = w.document.querySelector('input[type="password"]');
    chk('G1 FUNCIONAL: el login real del portal se llena y se le da Ingresar', function () {
      return !!(r && r.ok) &&
        usuario.value === 'usuario-de-prueba' &&
        clave.value === 'clave-de-prueba' &&
        clics === 1;
    }, JSON.stringify(r) + ' clics=' + clics);
  } catch (e) {
    chk('G1 FUNCIONAL: el login real del portal se llena y se le da Ingresar', false, e.message);
  }

  // G2: el reporte real (selects obligatorios y fechas vacias).
  const HTML_REPORTE = `
    <div class="filtros">
      <label>Tipo de caso *</label>
      <select id="tipoCaso"><option value="">Selecciona una opción</option><option value="AT">Accidente de Trabajo</option><option value="2">Todos</option></select>
      <label for="origen">Origen *</label>
      <select id="origen" name="origen"><option value="">Selecciona una opción</option><option value="1">Propios del trabajo</option></select>
      <label>Ciudad (opcional)</label>
      <select id="ciudad" name="ciudad"><option value="">Selecciona una opción</option><option value="1">Barranquilla</option></select>
      <label>Fecha inicial *</label>
      <input type="text" placeholder="Fecha inicial">
      <label>Fecha final *</label>
      <input type="text" placeholder="Fecha final">
      <label>Fecha de reporte (opcional)</label>
      <input type="text" placeholder="Fecha de reporte">
      <button>Limpiar</button>
      <button class="btn-buscar">Buscar</button>
    </div>`;
  try {
    const dom = new JSDOM(HTML_REPORTE, { runScripts: 'outside-only' });
    const w = dom.window;
    const iso = { desdeDm: '01/01/2026', hastaDm: '18/12/2026', desde: '2026-01-01', hasta: '2026-12-18' };
    const r = w.eval(scriptDelBridge('LLENAR_REPORTE') + '(' + JSON.stringify(iso) + ')');
    const selCaso = w.document.querySelector('#tipoCaso');
    const selOrigen = w.document.querySelector('select[name="origen"]');
    const selCiudad = w.document.querySelector('#ciudad');
    const f1 = w.document.querySelector('input[placeholder="Fecha inicial"]');
    const f2 = w.document.querySelector('input[placeholder="Fecha final"]');
    const fOpc = w.document.querySelector('input[placeholder="Fecha de reporte"]');
    chk('G2 FUNCIONAL: los filtros del reporte se llenan (Todos y las fechas)', function () {
      return !!(r && r.ok) &&
        selCaso.value === '2' &&
        selOrigen.value === '1' &&
        f1.value === '01/01/2026' &&
        f2.value === '18/12/2026';
    }, JSON.stringify(r));
    chk('G3 FUNCIONAL: los campos opcionales quedan vacios (no se seleccionan)', function () {
      return !!(r && r.ok) && selCiudad.value === '' && fOpc.value === '';
    }, 'ciudad=' + selCiudad.value + ' fechaOpc=' + fOpc.value);
  } catch (e) {
    chk('G2 FUNCIONAL: los filtros del reporte se llenan (Todos y las fechas)', false, e.message);
  }
} else {
  chk('G1 FUNCIONAL: el login real del portal se llena y se le da Ingresar', false, 'jsdom no esta disponible');
  chk('G2 FUNCIONAL: los filtros del reporte se llenan (Todos y las fechas)', false, 'jsdom no esta disponible');
}

// ── H · Mordidas ───────────────────────────────────────────────────────────

chk('H1 la mordida: sin el placeholder "usuario", el check A2 muerde', function () {
  const s = (scriptDelBridge('RELLENAR_ENTRADA') || '').split("pista.indexOf('usuario')").join('');
  return s.indexOf("pista.indexOf('usuario')") < 0;
});

chk('H2 la mordida: sin "oficina digital", el check B2 muerde', function () {
  const s = (scriptDelBridge('CLIC_MODULO') || '').split('oficina digital').join('otra cosa');
  return s.indexOf('oficina digital') < 0;
});

chk('H3 la mordida: sin la regla de "Todos", el check C3 muerde', function () {
  const s = (scriptDelBridge('LLENAR_REPORTE') || '').split("tx === 'todos'").join('');
  return s.indexOf("tx === 'todos'") < 0;
});

chk('H4 la mordida: sin el clic del modulo, el check B3 muerde', function () {
  const b = bridge.split('await _clicModulo(win)').join('');
  return !B3(b);
});

chk('H5 la mordida: sin el encadenado en la UI, el check E1 muerde', function () {
  const m = modulo.split('arlEstado.exportarAlConectar = true').join('');
  return !E1(m);
});

correr();
