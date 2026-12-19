/* 📦1244 — El 3.2.3 NO lleva datos dentro: la demo desaparece.
 *
 * Qué verifica:
 *   A. EL MÓDULO NO LLEVA DATOS: no hay bloque de datos, ni botón de muestra,
 *      ni chip "DATOS DE MUESTRA", ni reglas de CSS, ni API que los exponga.
 *      Y los datos de prueba del repo son INVENTADOS (no filas del cliente).
 *   B. SIN RESPALDO AUTOMÁTICO: si la lectura del Excel falla (o lanza
 *      excepción), la tabla queda VACÍA. Y sin la API de Electron (la maqueta
 *      del navegador) tampoco hay datos: tampoco hay una maqueta "llena".
 *   C. EL ESTADO VACÍO APUNTA A LA ARL: el 3.2.3 dice de dónde salen los
 *      datos (el Excel de la ARL), no de una muestra.
 *   D. MORDIDAS: dos mutaciones del código que este test tiene que DETECTAR.
 *
 * Se corre con: node main/test-registro-estadistico-sin-demo-1244.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico');
const F_HTML = path.join(DIR, 'registro-estadistico.html');
const F_JS = path.join(DIR, 'registro-estadistico.js');
const F_CSS = path.join(DIR, 'registro-estadistico.css');
const F_FIXTURE = path.join(ROOT, 'tests', 'registro-estadistico', 'fixtures', 'datos-demo-3-2-3.js');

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

const html = fs.readFileSync(F_HTML, 'utf8');
const js = fs.readFileSync(F_JS, 'utf8');
const css = fs.readFileSync(F_CSS, 'utf8');
const DATOS = require(F_FIXTURE);

/**
 * Corre el módulo del 3.2.3 de verdad (jsdom). `opciones` puede pedir que la
 * lectura del Excel falle (error), que lance, que devuelva datos o que NO
 * exista la API de Electron (la maqueta del navegador).
 */
function correrModulo(src, opciones) {
  opciones = opciones || {};
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;

  class ChartFalso {
    constructor(el, config) { this.el = el; this.config = config; }
    destroy() {}
  }
  ChartFalso.defaults = { color: '', borderColor: '', font: { family: '' } };
  w.Chart = ChartFalso;

  w.currentCompany = 'EMPRESA DEMO';
  if (!opciones.sinApi) {
    w.electronAPI = {
      registroEstadisticoCargarDatos: function () {
        if (opciones.excepcion) return Promise.reject(new Error(opciones.excepcion));
        if (opciones.error) {
          return Promise.resolve({ success: false, error: { code: 'NO_FILE', message: opciones.error } });
        }
        return Promise.resolve({
          success: true, data: opciones.datos || DATOS,
          file: 'demo.xlsx', ruta: '/tmp/demo.xlsx'
        });
      }
    };
  }

  w.eval(src);
  return { dom: dom, w: w };
}

function esperar(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

function filasDe(doc) {
  return doc.querySelectorAll('#kTableBody tr').length;
}
function visibleDe(doc, id) {
  const el = doc.getElementById(id);
  return !!el && el.style.display !== 'none';
}
function badgeDe(doc) {
  const el = doc.getElementById('kTabBadgeDatos');
  return el ? el.textContent.trim() : '';
}

/* La fila que se mete en el código mutado (para ver que la tabla se llenó). */
const FILA = '[2024, \'2024-01-10\', \'enero\', \'Bogota\', \'At\', \'Ejemplo\', \'CC 1\', \'Auxiliar\', ' +
  '\'Propios del trabajo\', \'Muy leve\', \'Cerrado\', \'NO\', \'Pies\', \'Caida de objetos\', \'Oficinas\', ' +
  '\'Suelo\', \'Golpe\', \'Golpe en el pie\', 10]';

(async function main() {
  /* ═══════════ A. EL MÓDULO NO LLEVA DATOS ═══════════ */
  chk('A1.1 el JS no tiene ningun bloque de datos',
    js.indexOf('SAMPLE_DATA') === -1 &&
    !/const [A-Z_]{4,} = \[\s*\[20\d\d,/.test(js),
    'SAMPLE_DATA=' + (js.indexOf('SAMPLE_DATA') !== -1));
  chk('A1.2 el JS no tiene filas de datos sueltas',
    !/^\s*\[20\d\d,\s*'20\d\d-\d\d-\d\d'/m.test(js));
  chk('A1.3 el JS no expone la API de "estoy usando la muestra"',
    js.indexOf('isUsingSampleData') === -1 &&
    js.indexOf('usingSampleData') === -1);
  chk('A1.4 el HTML no tiene el boton de muestra',
    html.indexOf('kBtnLoadSample') === -1 && html.indexOf('k-btn-sample') === -1);
  chk('A1.5 el HTML no tiene el chip "DATOS DE MUESTRA"',
    html.indexOf('kSampleChip') === -1 &&
    html.indexOf('kair-s323-sample-chip') === -1 &&
    html.indexOf('DATOS DE MUESTRA') === -1);
  chk('A1.6 el CSS no tiene las reglas del chip ni del boton',
    css.indexOf('sample-chip') === -1 && css.indexOf('k-btn-sample') === -1);
  chk('A1.7 el JS no menciona la muestra en ningun sentido',
    js.indexOf('MUESTRA') === -1 &&
    js.indexOf('datos de muestra') === -1 &&
    js.indexOf('MarcaMuestra') === -1);
  chk('A1.8 los datos de prueba del repo son INVENTADOS',
    DATOS.length > 50 &&
    DATOS.every(function (f) {
      return /^Trabajador Ejemplo \d\d$/.test(f[5]) && /^CC 000000\d\d$/.test(f[6]);
    }),
    'filas=' + DATOS.length);

  /* ═══════════ B. SIN RESPALDO AUTOMATICO ═══════════ */
  const conError = correrModulo(js, { error: 'no se encontro el archivo' });
  await esperar(150);
  let doc = conError.w.document;
  chk('B1.1 si la lectura del Excel falla la tabla queda VACIA',
    filasDe(doc) === 0 && visibleDe(doc, 'kEmptyState'),
    'filas: ' + filasDe(doc) + ' vacio: ' + visibleDe(doc, 'kEmptyState'));
  chk('B1.2 con la lectura fallida el badge queda en 0',
    badgeDe(doc) === '0', badgeDe(doc));

  const conExcepcion = correrModulo(js, { excepcion: 'se rompio el puente' });
  await esperar(150);
  doc = conExcepcion.w.document;
  chk('B1.3 si la lectura lanza excepcion la tabla tambien queda VACIA',
    filasDe(doc) === 0 && visibleDe(doc, 'kEmptyState'),
    'filas: ' + filasDe(doc));

  const sinApi = correrModulo(js, { sinApi: true });
  await esperar(150);
  doc = sinApi.w.document;
  chk('B1.4 sin la API de Electron (la maqueta) tampoco hay datos',
    filasDe(doc) === 0 && visibleDe(doc, 'kEmptyState') && badgeDe(doc) === '0',
    'filas: ' + filasDe(doc) + ' badge: ' + badgeDe(doc));

  const conDatos = correrModulo(js, { datos: DATOS.slice(0, 2) });
  await esperar(150);
  doc = conDatos.w.document;
  chk('B1.5 con el Excel leido la tabla SI tiene los registros',
    filasDe(doc) === 2 && visibleDe(doc, 'kDataContent'),
    'filas: ' + filasDe(doc));
  chk('B1.6 la fuente de la tabla dice el archivo que se esta leyendo',
    (doc.getElementById('kFuenteArchivo') || {}).textContent &&
    doc.getElementById('kFuenteArchivo').textContent.indexOf('demo.xlsx') !== -1,
    (doc.getElementById('kFuenteArchivo') || {}).textContent || '');
  chk('B1.7 el aviso de error dice que la tabla queda vacia',
    js.indexOf('la tabla queda vac\u00eda. Archivo: ') !== -1 &&
    js.indexOf('se muestran datos de muestra') === -1);

  /* ═══════════ C. EL ESTADO VACIO APUNTA A LA ARL ═══════════ */
  const descJs = (js.match(/No se encontr\u00f3 el archivo Excel[^']*/) || [''])[0];
  chk('C1.1 el estado vacio del JS dice de donde vienen los datos',
    descJs.indexOf('ARL') !== -1 && descJs.indexOf('muestra') === -1,
    descJs);
  const descHtml = (html.match(/id="kEmptyDesc">([^<]*)</) || ['', ''])[1];
  chk('C1.2 el estado vacio del HTML dice de donde vienen los datos',
    descHtml.indexOf('ARL') !== -1 && descHtml.indexOf('muestra') === -1,
    descHtml);
  chk('C1.3 el estado vacio NO ofrece cargar datos de muestra',
    html.indexOf('Cargar datos de muestra') === -1);

  /* ═══════════ D. MORDIDAS ═══════════ */
  async function mordida(nombre, srcMutado, opciones, que) {
    const c = correrModulo(srcMutado, opciones || {});
    await esperar(150);
    const detectada = que(c.w.document);
    chk('MORDIDA · ' + nombre, detectada, detectada ? 'la mutacion se detecto' : 'la mutacion NO se detecto');
  }

  await mordida('M1 el camino sin API vuelve a llenarse',
    js.split('      DATA = [];\n      moduleState.isEmpty = true;\n      _finalizarCarga();\n      return;')
      .join('      DATA = [' + FILA + '];\n      moduleState.isEmpty = false;\n      _finalizarCarga();\n      return;'),
    { sinApi: true },
    function (d) {
      return badgeDe(d) !== '0';
    });

  await mordida('M2 el camino de error vuelve a llenarse',
    js.split('        DATA = [];\n        moduleState.isEmpty = true;\n      }\n    } catch (err) {')
      .join('        DATA = [' + FILA + '];\n        moduleState.isEmpty = false;\n      }\n    } catch (err) {'),
    { error: 'no se encontro el archivo' },
    function (d) {
      return badgeDe(d) !== '0';
    });

  /* ═══════════ FIN ═══════════ */
  correr();
})().catch(function (e) {
  console.error('ERROR EN EL TEST:', e && e.stack ? e.stack : e);
  process.exit(1);
});
