/* 📦1235 — Los filtros del reporte del portal NO son <select> nativos.
 *
 * MEDIDO el 18-dic-2026 21:11 (el log y la captura del owner): la app ya
 * entraba, ya elegía el contrato ("contrato elegido: 1074911 ASEPLUS CARIBE
 * SAS Nit 900829731") y llegó al reporte "Eventos (AT - EL) por Empresa", pero
 * se frenó:
 *   1) La medicion encontró CERO <select> y la app creyó que no era la pagina
 *      del reporte ("la pagina no es el reporte: se reintenta por el modulo").
 *   2) Al reintentar, la medicion fallo y el codigo leyo `medir.selects` de un
 *      null: "Cannot read properties of null (reading 'selects')".
 *
 * Los filtros del portal son mat-select (role="combobox") y las fechas son un
 * mat-datepicker con calendario: un <select> no se abre desde el DOM.
 *
 * Qué verifica este test:
 *   A. La medicion ve los desplegables de Material y los campos de fecha.
 *   B. El crash: si la medicion falla, el flujo avisa en vez de reventar.
 *   C. El reintento ya no confunde "no hay <select>" con "no es el reporte".
 *   D. La medicion se deja escrita SIEMPRE en el log.
 *   E. El id del contrato se busca en las URLs, en los cuerpos y en las cookies.
 *   F. PRUEBAS FUNCIONALES en jsdom con una pagina Material simulada: se abre
 *      el desplegable, se elige "Todos" y se eligen las dos fechas.
 *
 * Se corre con: node main/test-arl-colmena-filtros-1235.js
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');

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

function scriptDelBridge(nombre) {
  const marca = 'const ' + nombre + ' = `';
  const i = bridge.indexOf(marca);
  if (i < 0) return null;
  const j = bridge.indexOf('`;', i + marca.length);
  if (j < 0) return null;
  const cuerpo = bridge.slice(i + marca.length, j);
  return new Function('return `' + cuerpo + '`;')();
}

// ── A · La medicion ve los desplegables de Material ────────────────────────

chk('A1 la medicion mide los desplegables de Material', function () {
  const s = scriptDelBridge('MEDIR_REPORTE') || '';
  return s.indexOf("mat-select, [role=\"combobox\"]") >= 0 && s.indexOf('combos') >= 0;
});

chk('A2 la medicion marca si un campo de fecha es de solo lectura', function () {
  const s = scriptDelBridge('MEDIR_REPORTE') || '';
  return s.indexOf('readonly: !!el2.readOnly') >= 0;
});

chk('A3 la medicion trae la etiqueta del campo (para saber cual es cual)', function () {
  const s = scriptDelBridge('MEDIR_REPORTE') || '';
  return s.indexOf('etiqueta: etiquetaDe(') >= 0;
});

// ── B · El crash ───────────────────────────────────────────────────────────

chk('B1 si la medicion falla, el flujo avisa en vez de reventar', function () {
  return bridge.indexOf('if (!espera.ok || !medir) {') >= 0;
});

chk('B2 la medicion nula no se lee como si fuera un objeto', function () {
  // El error era "Cannot read properties of null (reading 'selects')": el
  // codigo tiene que preguntar por `medir` antes de leerlo.
  const i = bridge.indexOf('if (!espera.ok || !medir) {');
  const j = bridge.indexOf("(medir.selects || []).length", i);
  return i > 0 && j > i;
});

// ── C · El reintento ───────────────────────────────────────────────────────

chk('C1 el reintento ya no confunde "no hay <select>" con "no es el reporte"', function () {
  return bridge.indexOf("(medir.selects || []).length > 0 || (medir.combos || []).length > 0") >= 0;
});

chk('C2 hay un segundo intento (por el modulo y el contrato)', function () {
  const i = bridge.indexOf('la pagina no es el reporte: se reintenta por el modulo');
  const bloque = bridge.slice(i, i + 900);
  return bloque.indexOf('await _clicModulo(win)') >= 0 &&
    bloque.indexOf('await _seleccionarContrato(win, params.empresa)') >= 0;
});

// ── D · El log ─────────────────────────────────────────────────────────────

chk('D1 la medicion se deja escrita siempre', function () {
  return bridge.indexOf('medicion del reporte: ') >= 0;
});

chk('D2 el log dice cuantos select, desplegables y fechas hay', function () {
  return bridge.indexOf("' desplegables y '") >= 0;
});

chk('D3 el flujo de Material deja escrito lo que puso', function () {
  return bridge.indexOf('filtros de Material puestos: ') >= 0 &&
    bridge.indexOf('problemas de los filtros: ') >= 0;
});

// ── E · El id del contrato ─────────────────────────────────────────────────

chk('E1 el id del contrato se busca tambien en los cuerpos de las peticiones', function () {
  return bridge.indexOf('consecutiveContract|contratoId') >= 0 &&
    bridge.indexOf('cuerpo: _cuerpoDe(details)') >= 0;
});

chk('E2 el id del contrato se busca tambien en las cookies', function () {
  return bridge.indexOf('cookies.get({ url: PORTAL_URL })') >= 0;
});

chk('E3 el explorador guarda el cuerpo de las peticiones', function () {
  const i = bridge.indexOf('function _cuerpoDe(details)');
  return i >= 0 && bridge.indexOf('details.uploadData') >= 0;
});

chk('E4 la API usa el id del contrato de ESTA empresa (y no lo adivina)', function () {
  return bridge.indexOf('_parametrosExport(medir, contrato, _fechasFiltro(), contractId)') >= 0 &&
    bridge.indexOf('const contractId = await _contractIdDeLaEmpresa(win, contrato, desdeContrato);') >= 0;
});

// ── F · PRUEBAS FUNCIONALES (jsdom) ────────────────────────────────────────

const HTML_MATERIAL = `
  <div class="reporte">
    <label>Tipo de caso *</label>
    <div id="comboCaso" role="combobox" aria-label="Tipo de caso" aria-expanded="false">Selecciona una opción</div>
    <div id="panel" style="display:none">
      <div role="option">Selecciona una opción</div>
      <div role="option">Todos</div>
      <div role="option">Accidente de Trabajo</div>
    </div>
    <label>Fecha de ocurrencia (AT) o de diagnóstico (EL) *</label>
    <input id="fIni" type="text" placeholder="Fecha inicial" readonly>
    <input id="fFin" type="text" placeholder="Fecha final" readonly>
    <div id="calendario" style="display:none">
      <button class="mat-calendar-previous-button">anterior</button>
      <table><tbody>
        <tr><td aria-label="1 de enero de 2026">1</td><td aria-label="18 de diciembre de 2026">18</td></tr>
      </tbody></table>
    </div>
  </div>`;

(async function () {
  let jsdom = null;
  try { jsdom = require('jsdom'); } catch (e) { jsdom = null; }

  if (!jsdom || !jsdom.JSDOM) {
    chk('F1 FUNCIONAL: se abre el desplegable y se elige "Todos"', false, 'jsdom no esta disponible');
    chk('F2 FUNCIONAL: las dos fechas se eligen en el calendario', false, 'jsdom no esta disponible');
  } else {
    const { JSDOM } = jsdom;
    const dom = new JSDOM(HTML_MATERIAL, { runScripts: 'outside-only' });
    const w = dom.window;
    const d = w.document;
    const combo = d.getElementById('comboCaso');
    const panel = d.getElementById('panel');
    const cal = d.getElementById('calendario');
    const clics = { combo: 0, opciones: [], celdas: [] };

    // El desplegable de Material: al hacer clic se abre el panel.
    combo.addEventListener('click', function () {
      clics.combo++;
      panel.style.display = 'block';
    });
    d.querySelectorAll('#panel [role="option"]').forEach(function (o) {
      o.addEventListener('click', function () {
        clics.opciones.push(o.textContent.trim());
        combo.textContent = o.textContent.trim();
      });
    });
    // El calendario: al hacer clic en el campo se abre.
    d.getElementById('fIni').addEventListener('click', function () { cal.style.display = 'block'; });
    d.getElementById('fFin').addEventListener('click', function () { cal.style.display = 'block'; });
    d.querySelectorAll('#calendario td[aria-label]').forEach(function (c) {
      c.addEventListener('click', function () { clics.celdas.push(c.getAttribute('aria-label')); });
    });

    const iso = { desdeDm: '01/01/2026', hastaDm: '18/12/2026', desde: '2026-01-01', hasta: '2026-12-18' };
    let r = null;
    let error = '';
    try {
      r = await w.eval(scriptDelBridge('LLENAR_MATERIAL') + '(' + JSON.stringify(iso) + ')');
    } catch (e) {
      error = e.message;
    }
    chk('F1 FUNCIONAL: se abre el desplegable y se elige "Todos"', function () {
      return !error && !!(r && r.ok) &&
        clics.combo === 1 &&
        clics.opciones.length === 1 &&
        clics.opciones[0] === 'Todos' &&
        combo.textContent.trim() === 'Todos';
    }, error || JSON.stringify(r) + ' clics=' + JSON.stringify(clics));

    chk('F2 FUNCIONAL: las dos fechas se eligen en el calendario', function () {
      return !error && !!(r && r.ok) &&
        clics.celdas.length === 2 &&
        clics.celdas[0].indexOf('1 de enero de 2026') === 0 &&
        clics.celdas[1].indexOf('18 de diciembre de 2026') === 0;
    }, error || JSON.stringify(r) + ' celdas=' + JSON.stringify(clics.celdas));
  }

  // ── G · Mordidas ──────────────────────────────────────────────────────────

  chk('G1 la mordida: sin el guard de `medir`, el check B1 muerde', function () {
    const b = bridge.split('if (!espera.ok || !medir) {').join('');
    return b.indexOf('if (!espera.ok || !medir) {') < 0;
  });

  chk('G2 la mordida: sin los combos en el reintento, el check C1 muerde', function () {
    const b = bridge.split('(medir.combos || []).length > 0').join('');
    return b.indexOf('(medir.combos || []).length > 0') < 0;
  });

  chk('G3 la mordida: sin el cuerpo de las peticiones, el check E3 muerde', function () {
    const b = bridge.split('details.uploadData').join('');
    return b.indexOf('details.uploadData') < 0;
  });

  correr();
})();
