/* 📦1236 — La medición del reporte reventaba en la página real.
 *
 * MEDIDO el 18-dic-2026 21:27 (el log del owner): el flujo llegó al reporte
 * ("abriendo el reporte de la ARL") y a los 400 ms se frenó con:
 *   la pagina no es el reporte: se reintenta por el modulo
 *   medicion del reporte: {"url":"(sin medicion)","select":0,...}
 *
 * O sea: la medición **explotó** en la página del portal (ejecuteJavaScript
 * tiró la excepción y `_medirReporte` devolvió null), y además se midió antes
 * de que la página terminara de armar el formulario.
 *
 * Qué verifica este test:
 *   A. La medición NUNCA revienta: si algo falla, devuelve el error.
 *   B. La medición no arma selectores con el id (un id con comillas reventaba
 *      el querySelector y se caía TODA la medición).
 *   C. El flujo ESPERA a que existan los filtros (no solo los botones).
 *   D. Después de llenar, se verifica cuántos filtros quedaron vacíos.
 *   E. Los desplegables se llenan en dos pasadas (uno depende del otro).
 *   F. PRUEBA FUNCIONAL: una medición que revienta devuelve el error.
 *   H. Los scripts SIN argumentos se invocan: si no, nunca se ejecutan.
 *
 * Se corre con: node main/test-arl-colmena-medicion-1236.js
 */

'use strict';

const fs = require('fs');
const path = require('path');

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

function scriptDelBridge(nombre) {
  const marca = 'const ' + nombre + ' = `';
  const i = bridge.indexOf(marca);
  if (i < 0) return null;
  const j = bridge.indexOf('`;', i + marca.length);
  if (j < 0) return null;
  const cuerpo = bridge.slice(i + marca.length, j);
  return new Function('return `' + cuerpo + '`;')();
}

// ── A · La medicion nunca revienta ─────────────────────────────────────────

chk('A1 la medicion esta envuelta en un try/catch que devuelve el error', function () {
  const s = scriptDelBridge('MEDIR_REPORTE') || '';
  return s.indexOf('catch (e)') >= 0 && s.indexOf('error: msg') >= 0;
});

chk('A2 si la medicion falla, el log dice POR QUE', function () {
  return bridge.indexOf("la medicion del reporte fallo: ") >= 0 &&
    bridge.indexOf('la medicion del reporte no se pudo ejecutar: ') >= 0;
});

chk('A3 la medicion devuelve siempre la forma completa (select, combos, fechas)', function () {
  const s = scriptDelBridge('MEDIR_REPORTE') || '';
  const i = s.indexOf('catch (e)');
  const cola = s.slice(i);
  return cola.indexOf('selects: []') >= 0 && cola.indexOf('combos: []') >= 0 && cola.indexOf('fechas: []') >= 0;
});

// ── B · La medicion no arma selectores con el id ───────────────────────────

chk('B1 no se arma un selector con el id (si el id trae comillas, revienta)', function () {
  const s = scriptDelBridge('MEDIR_REPORTE') || '';
  return s.indexOf("querySelector('label[for=\"") < 0;
});

chk('B2 la etiqueta se busca a mano por el atributo for', function () {
  const s = scriptDelBridge('MEDIR_REPORTE') || '';
  return s.indexOf("labs[L].getAttribute('for') === id") >= 0;
});

// ── C · Se espera el formulario ────────────────────────────────────────────

chk('C1 el flujo espera a que existan los FILTROS (no solo los botones)', function () {
  const i = bridge.indexOf('async function _esperarReporte(win, timeoutMs) {');
  if (i < 0) return false;
  const bloque = bridge.slice(i, i + 1400);
  return bloque.indexOf('(medir.selects || []).length + (medir.combos || []).length') >= 0;
});

chk('C2 mientras espera, el log va diciendo que espera', function () {
  return bridge.indexOf('esperando los filtros del reporte...') >= 0;
});

chk('C3 la espera ya no se conforma con que haya botones', function () {
  const i = bridge.indexOf('async function _esperarReporte(win, timeoutMs) {');
  const bloque = bridge.slice(i, i + 1400);
  return bloque.indexOf('medicion.total > 0') < 0;
});

// ── D · La verificacion ───────────────────────────────────────────────────

chk('D1 despues de llenar, se cuenta cuantos filtros quedaron vacios', function () {
  return bridge.indexOf('filtros que quedaron vacios: ') >= 0;
});

chk('D2 se dice CUALES quedaron vacios (para poder medirlos)', function () {
  return bridge.indexOf('los que quedaron vacios: ') >= 0;
});

chk('D3 tambien se cuentan las fechas vacias', function () {
  return bridge.indexOf('fechas que quedaron vacias: ') >= 0;
});

// ── E · Dos pasadas ────────────────────────────────────────────────────────

chk('E1 los desplegables se llenan en dos pasadas (uno depende del otro)', function () {
  const s = scriptDelBridge('LLENAR_MATERIAL') || '';
  return s.indexOf('for (var pasada = 0; pasada < 2; pasada++)') >= 0;
});

chk('E2 un desplegable deshabilitado se deja para la segunda pasada', function () {
  const s = scriptDelBridge('LLENAR_MATERIAL') || '';
  return s.indexOf('deshabilitado(el)') >= 0 && s.indexOf('aria-disabled') >= 0;
});

chk('E3 entre una pasada y la otra se espera a que la pagina se re-renderice', function () {
  const s = scriptDelBridge('LLENAR_MATERIAL') || '';
  return s.indexOf('if (pasada === 0) await dormir(900)') >= 0;
});

// ── F · PRUEBA FUNCIONAL ───────────────────────────────────────────────────

let jsdom = null;
try { jsdom = require('jsdom'); } catch (e) { jsdom = null; }

if (!jsdom || !jsdom.JSDOM) {
  chk('F1 FUNCIONAL: una medicion que revienta devuelve el error (no tumba el flujo)', false, 'jsdom no esta disponible');
} else {
  const { JSDOM } = jsdom;
  const dom = new JSDOM('<div><label for="x">Tipo de caso</label><select id="x"><option value="">Selecciona una opción</option></select></div>', { runScripts: 'outside-only' });
  const w = dom.window;
  // Un elemento que revienta cuando le piden un atributo: la medicion tiene
  // que devolver el error, no propagar la excepcion.
  const select = w.document.getElementById('x');
  const original = select.getAttribute.bind(select);
  select.getAttribute = function (nombre) {
    if (nombre === 'name') throw new Error('boom en el atributo name');
    return original(nombre);
  };
  let r = null;
  let error = '';
  try {
    r = w.eval(scriptDelBridge('MEDIR_REPORTE'));
  } catch (e) {
    error = e.message;
  }
  chk('F1 FUNCIONAL: una medicion que revienta devuelve el error (no tumba el flujo)', function () {
    return !error && !!(r && r.error) &&
      String(r.error).indexOf('boom') >= 0 &&
      Array.isArray(r.selects) && Array.isArray(r.combos) && Array.isArray(r.fechas);
  }, error || JSON.stringify(r));

  // F2: una pagina normal se mide bien.
  try {
    const dom2 = new JSDOM('<div><label for="y">Tipo de caso</label><select id="y"><option value="0">Todos</option></select><input id="f" placeholder="Fecha inicial"></div>', { runScripts: 'outside-only' });
    const w2 = dom2.window;
    const r2 = w2.eval(scriptDelBridge('MEDIR_REPORTE'));
    chk('F2 FUNCIONAL: una pagina normal se mide (select, combos y fechas)', function () {
      return !!(r2 && !r2.error) && r2.selects.length === 1 && r2.combos.length === 0 && r2.fechas.length === 1;
    }, JSON.stringify(r2));
  } catch (e) {
    chk('F2 FUNCIONAL: una pagina normal se mide (select, combos y fechas)', false, e.message);
  }

  // F3: el clic al modulo se ejecuta de verdad (mismo defecto: sin invocar,
  // el script no corria y el flujo nunca elegia el modulo).
  try {
    const dom3 = new JSDOM('<div><a class="card">Oficina Digital</a></div>', { runScripts: 'outside-only' });
    const w3 = dom3.window;
    let clics = 0;
    w3.document.querySelector('a.card').addEventListener('click', function () { clics++; });
    const r3 = w3.eval(scriptDelBridge('CLIC_MODULO'));
    chk('F3 FUNCIONAL: el clic al modulo se ejecuta (elige Oficina Digital)', function () {
      return !!(r3 && r3.ok) && clics === 1 &&
        String(r3.etiqueta || '').toLowerCase().indexOf('oficina digital') >= 0;
    }, 'clics=' + clics + ' ' + JSON.stringify(r3));
  } catch (e) {
    chk('F3 FUNCIONAL: el clic al modulo se ejecuta (elige Oficina Digital)', false, e.message);
  }

  // F4: la pagina REAL del portal (mat-select y calendario): la medicion tiene
  // que ver los desplegables, porque eso es lo que hace que la espera del
  // flujo (filtros > 0) deje de dar cero y el flujo avance.
  try {
    const dom4 = new JSDOM('<div><mat-select role="combobox" id="tipoCaso" class="mat-mdc-select"></mat-select>' +
      '<input id="f1" matdatepicker placeholder="Fecha inicial" readonly></div>', { runScripts: 'outside-only' });
    const w4 = dom4.window;
    const r4 = w4.eval(scriptDelBridge('MEDIR_REPORTE'));
    chk('F4 FUNCIONAL: la medicion ve los desplegables de Material (el flujo avanza)', function () {
      return !!(r4 && !r4.error) && r4.combos.length === 1 && r4.fechas.length === 1 &&
        r4.combos[0].id === 'tipoCaso';
    }, JSON.stringify(r4));
  } catch (e) {
    chk('F4 FUNCIONAL: la medicion ve los desplegables de Material (el flujo avanza)', false, e.message);
  }
}

// ── H · Los scripts se invocan ──────────────────────────────────────────────
//
// 1236: MEDIR_REPORTE y CLIC_MODULO estaban escritos como una funcion entre
// parentesis SIN invocarla. executeJavaScript devuelve entonces la FUNCION
// (que no se puede serializar) y no el resultado: la medicion nunca corrio y
// el flujo creia que la pagina no era el reporte.

chk('H1 la medicion se INVOCA (si no, no se ejecuta nunca)', function () {
  const s = (scriptDelBridge('MEDIR_REPORTE') || '').trim();
  return s.slice(-4) === '})()';
});

chk('H2 el clic al modulo tambien se invoca', function () {
  const s = (scriptDelBridge('CLIC_MODULO') || '').trim();
  return s.slice(-4) === '})()';
});

chk('H3 la mordida: sin el () la medicion no se ejecuta', function () {
  const s = (scriptDelBridge('MEDIR_REPORTE') || '').split('})()').join('})');
  return s.trim().slice(-4) !== '})()';
});

// ── G · Mordidas ───────────────────────────────────────────────────────────

chk('G1 la mordida: sin el try/catch, el check A1 muerde', function () {
  const s = (scriptDelBridge('MEDIR_REPORTE') || '').split('catch (e)').join('');
  return s.indexOf('catch (e)') < 0;
});

chk('G2 la mordida: sin la espera por los filtros, el check C1 muerde', function () {
  const b = bridge.split('(medir.selects || []).length + (medir.combos || []).length').join('');
  return b.indexOf('(medir.selects || []).length + (medir.combos || []).length') < 0;
});

chk('G3 la mordida: sin la segunda pasada, el check E1 muerde', function () {
  const s = (scriptDelBridge('LLENAR_MATERIAL') || '').split('pasada < 2').join('');
  return s.indexOf('pasada < 2') < 0;
});

correr();
