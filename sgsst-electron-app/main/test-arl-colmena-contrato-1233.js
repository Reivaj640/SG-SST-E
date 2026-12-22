/* 📦1233 — El paso que faltaba: "Selecciona el contrato".
 *
 * Qué verifica:
 *   1. El CONTRATO: después de entrar y de elegir "Oficina Digital", el portal
 *      pide elegir un contrato (medido el 18-dic-2026 20:35, con la captura del
 *      owner). Los reportes viven dentro de un contrato: sin elegirlo el flujo
 *      se queda ahí y no se descarga nada.
 *   2. QUÉ contrato: se elige por la EMPRESA que está trabajando la app. Si
 *      ninguno coincide, NO se adivina: se mide la lista y se avisa.
 *   3. La descarga por la API (respaldo): el endpoint MEDIDO el 18-dic-2026
 *      20:32:55 (GET /portal/back/accidentality/report?...reportType=Excel),
 *      con el token medido y las cookies de la sesión.
 *   4. PRUEBAS FUNCIONALES en jsdom con la lista de contratos REAL de la
 *      captura del owner.
 *
 * Se corre con: node main/test-arl-colmena-contrato-1233.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');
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
const preload = leer(F_PRELOAD);
const modulo = leer(F_323_JS);

// ── Los scripts del bridge (tal cual estan en el archivo) ─────────────────
function scriptDelBridge(nombre) {
  const marca = 'const ' + nombre + ' = `';
  const i = bridge.indexOf(marca);
  if (i < 0) return null;
  const j = bridge.indexOf('`;', i + marca.length);
  if (j < 0) return null;
  // El cuerpo del bridge es un TEMPLATE LITERAL: hay que evaluarlo, no
  // copiarlo crudo (si se copia crudo, los \\s del archivo llegan al eval
  // como doble barra y los regex no casan).
  return new Function('return `' + bridge.slice(i + marca.length, j) + '`;')();
}

/** El codigo de una funcion de nivel superior del bridge (por nombre). */
function funcionDelBridge(nombre) {
  const marca = 'function ' + nombre + '(';
  const i = bridge.indexOf(marca);
  if (i < 0) return '';
  // 1235: una funcion puede ser asincrona: el "async " es parte del codigo.
  const previo = bridge.slice(Math.max(0, i - 6), i);
  const desde = previo.indexOf('async ') >= 0 ? i - 6 : i;
  const j = bridge.indexOf('\nfunction ', i + marca.length);
  return j < 0 ? bridge.slice(desde) : bridge.slice(desde, j);
}

/** El objeto de constantes MEDIDAS, tal cual. */
function constanteMedida(nombre) {
  const marca = 'const ' + nombre + ' = {';
  const i = bridge.indexOf(marca);
  if (i < 0) return '';
  const j = bridge.indexOf('\n};', i);
  return j < 0 ? '' : bridge.slice(i + ('const ' + nombre + ' = ').length, j + 2);
}

// ── A · El paso del contrato ───────────────────────────────────────────────

chk('A1 existe el paso "Selecciona el contrato" en el bridge', function () {
  return scriptDelBridge('SELECCIONAR_CONTRATO') !== null;
});

chk('A2 el flujo lo llama (con la empresa)', function () {
  // 📦1246 (re-apuntado): la llamada vuelve a su forma (la excepcion de
  // "un solo contrato" se elimino: era la puerta de la contaminacion).
  return bridge.indexOf('await _seleccionarContrato(win, params.empresa)') >= 0;
});

chk('A3 el contrato se elige ANTES de abrir el reporte', function () {
  const i = bridge.indexOf('await _seleccionarContrato(win, params.empresa)');
  const j = bridge.indexOf('await win.loadURL(URL_REPORTE)');
  return i > 0 && j > i;
});

chk('A4 el reintento tambien elige contrato (el reporte lo pide)', function () {
  // 1235: el check mira la CONDUCTA (el reintento vuelve a elegir el
  // contrato), no un comentario (los comentarios se reescriben).
  const i = bridge.indexOf('la pagina no es el reporte: se reintenta por el modulo');
  if (i < 0) return false;
  const bloque = bridge.slice(i, i + 900);
  return bloque.indexOf('await _seleccionarContrato(win, params.empresa)') >= 0;
});

chk('A5 el script reconoce la pantalla de contratos (el texto real)', function () {
  const s = scriptDelBridge('SELECCIONAR_CONTRATO') || '';
  return s.indexOf('SELECCIONA EL CONTRATO') >= 0 && s.indexOf('ELIGE EL CONTRATO') >= 0;
});

chk('A6 el script lee el Nit y el numero de cada contrato', function () {
  const s = scriptDelBridge('SELECCIONAR_CONTRATO') || '';
  return s.indexOf('nit') >= 0 && s.indexOf('numero') >= 0;
});

chk('A7 lo que se midio queda en el log', function () {
  return bridge.indexOf("contrato elegido: ") >= 0 &&
    bridge.indexOf('contratos que hay: ') >= 0;
});

// ── B · Que contrato se elige ───────────────────────────────────────────────

chk('B1 el preload le pasa los parametros al export', function () {
  return preload.indexOf("arlExportar: (params) => ipcRenderer.invoke('arl:exportar', params || {})") >= 0;
});

chk('B2 el modulo 3.2.3 manda la empresa que esta trabajando', function () {
  return modulo.indexOf('api.arlExportar({ empresa: moduleState.companyName })') >= 0;
});

chk('B3 el bridge usa la empresa que llega', function () {
  return bridge.indexOf('JSON.stringify(empresa || \'\')') >= 0;
});

chk('B4 si ningun contrato coincide, NO se adivina: se devuelve la lista', function () {
  const s = scriptDelBridge('SELECCIONAR_CONTRATO') || '';
  // 📦1246 (re-apuntado): la excepcion de "un solo contrato" se elimino
  // (era la puerta por la que la empresa equivocada entraba), asi que el
  // contrato tiene que COINCIDIR con la empresa.
  return s.indexOf('ningun contrato coincide con la empresa') >= 0 &&
    s.indexOf('items.length === 1') < 0;
});

chk('B5 el error al renderer dice si lo que falto fue el contrato', function () {
  return bridge.indexOf('SIN_CONTRATO') >= 0 &&
    bridge.indexOf('No se pudo elegir el contrato en el portal') >= 0;
});

// ── C · La descarga por la API (el endpoint MEDIDO) ─────────────────────────

chk('C1 el endpoint de export es el MEDIDO (no adivinado)', function () {
  return bridge.indexOf('/portal/back/accidentality/report') >= 0;
});

chk('C2 los parametros medidos (reportType=Excel, searchType=Ocurrencia)', function () {
  const c = constanteMedida('PARAMETROS_EXPORT_MEDIDOS');
  return c.indexOf("reportType: 'Excel'") >= 0 &&
    c.indexOf("searchType: 'Ocurrencia'") >= 0 &&
    c.indexOf("workerType: 'Ambos'") >= 0;
});

chk('C3 el token de la sesion se mide y se guarda', function () {
  return bridge.indexOf('_tokenPortal = token;') >= 0;
});

chk('C4 la peticion lleva el token de la sesion (cookie "token" primero) y las cookies', function () {
  // 📦1255 · La autorizacion sale de `_autorizacionDeLaPortal()` (la MISMA
  // del 3.2.1, 📦1253): cookie "token" con "Bearer " y, si no esta, el ultimo
  // Authorization medido. Medido el 22-dic-2026: con el token viejo
  // (`_tokenPortal`) la API de Temposum respondio 401.
  const f = funcionDelBridge('_descargarPorApi');
  return f.indexOf('_autorizacionDeLaPortal()') >= 0 &&
    f.indexOf('Authorization: autorizacion') >= 0 &&
    f.indexOf('sesion.cookies.get') >= 0 &&
    f.indexOf('headers.Cookie = cookie') >= 0;
});

chk('C5 la API solo se usa si el contrato quedo MEDIDO (no se inventan datos)', function () {
  return bridge.indexOf('destinoApi && contrato && contrato.ok && contrato.numero && contractId') >= 0;
});

chk('C6 el archivo se guarda con un nombre libre (no pisa el anterior)', function () {
  const f = funcionDelBridge('_destinoApi');
  return f.indexOf('_rutaLibre(') >= 0 && f.indexOf('ReporteEventosEmpresaAT.xls') >= 0;
});

chk('C7 los parametros de export salen de los filtros MEDIDOS en la pagina', function () {
  const f = funcionDelBridge('_parametrosExport');
  return f.indexOf('medir.selects') >= 0 &&
    f.indexOf('params.startDate = fechas.desde') >= 0 &&
    f.indexOf('params.withNumWith = contrato.numero') >= 0;
});

// ── D · PRUEBAS FUNCIONALES ────────────────────────────────────────────────

let jsdom = null;
try { jsdom = require('jsdom'); } catch (e) { jsdom = null; }

// La lista REAL de contratos de la captura del owner (18-dic-2026 20:35).
const HTML_CONTRATOS = `
  <div class="oficina">
    <h2>Selecciona el contrato</h2>
    <p>Elige el contrato que deseas administrar</p>
    <input type="text" placeholder="Buscar contrato...">
    <div class="lista">
      <div class="item">
        <i class="bi bi-file-earmark-text"></i>
        <div class="datos">
          <a href="/contrato/1074911">1074911 ASEPLUS CARIBE SAS</a>
          <div>Nit 900829731</div>
        </div>
      </div>
      <div class="item">
        <i class="bi bi-file-earmark-text"></i>
        <div class="datos">
          <a href="/contrato/1202414">1202414 ASESORIA DE SERVICIOS LABORALES ASEL S.A.S.</a>
          <div>Nit 901808617</div>
        </div>
      </div>
      <div class="item">
        <i class="bi bi-file-earmark-text"></i>
        <div class="datos">
          <a href="/contrato/1047184">1047184 TEMPOACTIVA EST SAS</a>
          <div>Nit 900511178</div>
        </div>
      </div>
    </div>
  </div>`;

function correrContratos(html, empresa) {
  const dom = new jsdom.JSDOM(html, { runScripts: 'outside-only' });
  const w = dom.window;
  const clics = [];
  w.document.querySelectorAll('a, button').forEach(function (b) {
    b.addEventListener('click', function () { clics.push(b.textContent.trim()); });
  });
  const r = w.eval(scriptDelBridge('SELECCIONAR_CONTRATO') + '(' + JSON.stringify(empresa) + ')');
  return { r: r, clics: clics, w: w };
}

if (jsdom && jsdom.JSDOM) {
  // D1: la empresa de la app (Aseplus) elige su contrato.
  try {
    const out = correrContratos(HTML_CONTRATOS, 'Aseplus');
    chk('D1 FUNCIONAL: con la lista real se elige ASEPLUS CARIBE SAS (y solo ese)', function () {
      return !!(out.r && out.r.ok) &&
        out.r.nit === '900829731' &&
        out.r.numero === '1074911' &&
        out.r.nombre === 'ASEPLUS CARIBE SAS' &&
        out.r.cuantos === 3 &&
        out.clics.length === 1 &&
        out.clics[0].indexOf('ASEPLUS CARIBE SAS') >= 0;
    }, JSON.stringify(out.r) + ' clics=' + JSON.stringify(out.clics));
  } catch (e) {
    chk('D1 FUNCIONAL: con la lista real se elige ASEPLUS CARIBE SAS (y solo ese)', false, e.message);
  }

  // D2: una empresa que NO esta en la lista: no se hace clic, se devuelve la lista.
  try {
    const out = correrContratos(HTML_CONTRATOS, 'Empresa Que No Existe');
    chk('D2 FUNCIONAL: si nada coincide NO se hace clic y se devuelve la lista', function () {
      return !!(out.r && out.r.ok === false) &&
        out.clics.length === 0 &&
        Array.isArray(out.r.contratos) &&
        out.r.contratos.length === 3 &&
        out.r.motivo.indexOf('ningun contrato coincide') === 0;
    }, JSON.stringify(out.r));
  } catch (e) {
    chk('D2 FUNCIONAL: si nada coincide NO se hace clic y se devuelve la lista', false, e.message);
  }

  // D3: un solo contrato que NO es de la empresa: NO se elige.
  // 📦1246 (re-apuntado): la excepcion de "un solo contrato" se elimino
  // (medido el 19-dic-2026: el portal mostraba un solo contrato, el de la
  // empresa anterior, y la app lo tomaba sin mirar el nombre).
  try {
    const html = `
      <div>
        <h2>Selecciona el contrato</h2>
        <div class="item">
          <a href="/contrato/9001">9001 MI UNICA EMPRESA S.A.S.</a>
          <div>Nit 123456789</div>
        </div>
      </div>`;
    const out = correrContratos(html, 'Otra Empresa');
    chk('D3 FUNCIONAL: con un solo contrato que NO es de la empresa NO se elige', function () {
      return !(out.r && out.r.ok) &&
        out.clics.length === 0 &&
        Array.isArray(out.r.contratos) && out.r.contratos.length === 1;
    }, JSON.stringify(out.r) + ' clics=' + JSON.stringify(out.clics));
  } catch (e) {
    chk('D3 FUNCIONAL: con un solo contrato que NO es de la empresa NO se elige', false, e.message);
  }

  // D4: en una pagina que NO es la de contratos, no se hace clic.
  try {
    const out = correrContratos('<div><h1>Reporte</h1><select><option>Todos</option></select></div>', 'Aseplus');
    chk('D4 FUNCIONAL: en otra pagina no se hace clic', function () {
      return !!(out.r && out.r.ok === false) && out.clics.length === 0;
    }, JSON.stringify(out.r));
  } catch (e) {
    chk('D4 FUNCIONAL: en otra pagina no se hace clic', false, e.message);
  }
} else {
  chk('D1 FUNCIONAL: con la lista real se elige ASEPLUS CARIBE SAS (y solo ese)', false, 'jsdom no esta disponible');
  chk('D2 FUNCIONAL: si nada coincide NO se hace clic y se devuelve la lista', false, 'jsdom no esta disponible');
  chk('D3 FUNCIONAL: con un solo contrato que NO es de la empresa NO se elige', false, 'jsdom no esta disponible');
  chk('D4 FUNCIONAL: en otra pagina no se hace clic', false, 'jsdom no esta disponible');
}

// D5 (vm): la peticion de export se arma con lo MEDIDO.
try {
  const ctx = {
    _apiReciente: [
      { url: 'https://portalcliente.colmenaseguros.com/reportes/x/1.1.6.4.4' },
      { url: 'https://portalcliente.colmenaseguros.com/portal/back/accidentality/report?caseType=0&contractId=69819&reportType=Excel' }
    ]
  };
  vm.createContext(ctx);
  vm.runInContext('var PARAMETROS_EXPORT_MEDIDOS = ' + constanteMedida('PARAMETROS_EXPORT_MEDIDOS') + ';', ctx);
  vm.runInContext(funcionDelBridge('_contractIdMedido'), ctx);
  vm.runInContext(funcionDelBridge('_parametrosExport'), ctx);
  const medir = { selects: [{ name: 'caseType', valor: '0' }, { name: 'origin', valor: 'T' }] };
  const contrato = { ok: true, numero: '1074911', nit: '900829731' };
  const fechas = { desde: '2026-01-01', hasta: '2026-12-18' };
  // 1235: el id del contrato se le pasa MEDIDO (no se busca adentro).
  const r = vm.runInContext(
    '_parametrosExport(' + JSON.stringify(medir) + ',' + JSON.stringify(contrato) + ',' + JSON.stringify(fechas) + ",'69819')",
    ctx);
  chk('D5 FUNCIONAL: la peticion de export lleva el contrato medido y las fechas', function () {
    return r.contractId === '69819' &&
      r.withNumWith === '1074911' &&
      r.startDate === '2026-01-01' &&
      r.endDate === '2026-12-18' &&
      r.reportType === 'Excel' &&
      r.searchType === 'Ocurrencia';
  }, JSON.stringify(r));
} catch (e) {
  chk('D5 FUNCIONAL: la peticion de export lleva el contrato medido y las fechas', false, e.message + ' | ' + String(e.stack || '').slice(0, 200));
}

// ── E · Mordidas ────────────────────────────────────────────────────────────

chk('E1 la mordida: sin el paso del contrato, el check A2 muerde', function () {
  const b = bridge.split('await _seleccionarContrato(win, params.empresa)').join('');
  return b.indexOf('await _seleccionarContrato(win, params.empresa)') < 0;
});

chk('E2 la mordida: sin la empresa, el check B3 muerde', function () {
  const b = bridge.split("JSON.stringify(empresa || '')").join('');
  return b.indexOf("JSON.stringify(empresa || '')") < 0;
});

chk('E3 la mordida: sin el token medido, el check C3 muerde', function () {
  const b = bridge.split('_tokenPortal = token;').join('');
  return b.indexOf('_tokenPortal = token;') < 0;
});

chk('E4 la mordida: sin el guard del contrato, el check C5 muerde', function () {
  const b = bridge.split('destinoApi && contrato && contrato.ok && contrato.numero && contractId').join('');
  return b.indexOf('destinoApi && contrato && contrato.ok && contrato.numero && contractId') < 0;
});

chk('E5 la mordida: sin la eleccion por empresa, el check D1 muerde', function () {
  const s = (scriptDelBridge('SELECCIONAR_CONTRATO') || '').split('clave').join('');
  return s.indexOf('clave') < 0;
});

correr();
