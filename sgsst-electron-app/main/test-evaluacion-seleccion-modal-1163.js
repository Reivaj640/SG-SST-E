/* ============================================================
 * K+AIR · Test propio — El modal "Nuevo Asociado" del 2.10.1 (📦1163)
 * ============================================================
 * El owner pegó una captura del submódulo 2.10.1 (Evaluación y Selección de
 * Proveedores y Contratistas) con el modal "Nuevo Asociado" roto: la tarjeta
 * salía ABAJO A LA IZQUIERDA, tapando el pie de la ventana, sin fondo oscuro y
 * sin centrar, y el formulario nuevo ya salía en rojo ("El nombre es
 * obligatorio"). Y no había forma de salir del modal.
 *
 * Eran TRES defectos, todos en el mismo modal:
 *
 *   1. Las capas (overlay y avisos) se mudaban al <body> y se les ponía
 *      'evs-scope' A SÍ MISMAS. El CSS del módulo es scopeado por
 *      descendiente (.evs-scope .evs-overlay), así que el overlay dejaba de
 *      aplicársela su propia regla: perdía position:fixed, el fondo oscuro y
 *      el centrado. Como bloque normal al final del <body> (después del
 *      contenedor de la app, que ocupa toda la ventana), se dibujaba fuera.
 *   2. closeOverlay() no normalizaba el prefijo 'evs-': los botones del
 *      markup usan data-close="modal-asoc" y el id real es 'evs-modal-asoc'.
 *      getElementById devolvía null → TypeError → el botón "Cancelar" no
 *      cerraba nada (y el cierre tras guardar tampoco).
 *   3. abrirModalAsoc() validaba ANTES de abrir: un formulario nuevo vacío
 *      salía marcado en rojo antes de que el usuario escribiera nada.
 *
 * Este test comprueba, sobre el código REAL:
 *
 *   A. La capa se queda dentro de .evs-scope (el scope es un ANCESTRO).
 *   B. El botón "Cancelar" cierra el modal (closeOverlay normaliza el id).
 *   C. Los errores solo se revelan cuando el usuario intenta guardar.
 *   D. Los sellos de cache-bust se movieron en los sitios de siempre.
 *   E. MORDIDAS: cada mutación tiene que poner el test en rojo. Las
 *      mutaciones se hacen EN MEMORIA (una copia): el archivo no se toca.
 *
 * Correr con: node main/test-evaluacion-seleccion-modal-1163.js
 * ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const DIR_MOD = path.join(ROOT, 'modules', 'gestion-integral', 'evaluacion-seleccion');
const F_JS = path.join(DIR_MOD, 'evaluacion-seleccion-v2.js');
const F_CSS = path.join(DIR_MOD, 'evaluacion-seleccion-v2.css');
const F_INDEX = path.join(ROOT, 'index.html');
const F_TEST_A = path.join(ROOT, 'main', 'test-evaluacion-seleccion-v2.js');
const F_TEST_B = path.join(ROOT, 'main', 'test-evaluacion-seleccion-cards-v2.js');

const TOKEN_VIEJO = 'EVS-20261128-v3-cards';
const TOKEN_NUEVO = 'EVS-20261204-v4-modal';

/* ── Utilidades ─────────────────────────────────────────────────────────── */

// Saca el texto de una función del código real (de "function nombre(" hasta
// la llave que la cierra).
function extraerFuncion(src, nombre) {
  const re = new RegExp('function\\s+' + nombre + '\\s*\\(');
  const m = re.exec(src);
  if (!m) throw new Error('no se encontro la funcion ' + nombre);
  const ini = src.indexOf('{', m.index);
  let prof = 0;
  for (let i = ini; i < src.length; i++) {
    if (src[i] === '{') prof++;
    else if (src[i] === '}') {
      prof--;
      if (prof === 0) return src.slice(m.index, i + 1);
    }
  }
  throw new Error('no se pudo cerrar la funcion ' + nombre);
}

function contar(src, txt) { return src.split(txt).length - 1; }

// Cambia un texto que debe aparecer EXACTAMENTE una vez.
function mutar(texto, de, a) {
  const n = contar(texto, de);
  if (n !== 1) throw new Error('el ancla de la mordida aparece ' + n + ' veces: ' + JSON.stringify(de.slice(0, 60)));
  const salida = texto.split(de).join(a);
  if (salida === texto) throw new Error('la mordida no cambio nada: ' + JSON.stringify(de.slice(0, 60)));
  return salida;
}

/* ── Un DOM mínimo para correr el código real ──────────────────────────── */

function crearNodo(id) {
  const n = {
    id: id || '',
    tagName: 'DIV',
    className: '',
    value: '',
    disabled: false,
    hidden: false,
    style: {},
    dataset: {},
    attrs: {},
    children: [],
    _html: '',
    _texto: '',
    _handlers: {},
    _parent: null,
    classList: {
      _s: new Set(),
      add: function () { for (let i = 0; i < arguments.length; i++) this._s.add(arguments[i]); },
      remove: function () { for (let i = 0; i < arguments.length; i++) this._s.delete(arguments[i]); },
      toggle: function (c, f) {
        if (f === undefined) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); }
        else if (f) this._s.add(c); else this._s.delete(c);
        return this._s.has(c);
      },
      contains: function (c) { return this._s.has(c); }
    }
  };
  Object.defineProperty(n, 'innerHTML', {
    get: function () { return n._html; },
    set: function (v) { n._html = String(v); }
  });
  Object.defineProperty(n, 'textContent', {
    get: function () { return n._texto; },
    set: function (v) { n._texto = String(v); }
  });
  n.appendChild = function (c) { c._parent = n; n.children.push(c); return c; };
  n.removeChild = function (c) { const i = n.children.indexOf(c); if (i >= 0) n.children.splice(i, 1); };
  n.remove = function () { if (n._parent) n._parent.removeChild(n); };
  n.setAttribute = function (k, v) { n.attrs[k] = String(v); };
  n.getAttribute = function (k) { return k in n.attrs ? n.attrs[k] : null; };
  n.hasAttribute = function (k) { return k in n.attrs; };
  n.addEventListener = function (t, fn) { (n._handlers[t] = n._handlers[t] || []).push(fn); };
  n.removeEventListener = function () {};
  n.dispatch = function (t, ev) { (n._handlers[t] || []).forEach(function (fn) { fn.call(n, ev || {}); }); };
  n.querySelector = function () { return null; };
  n.querySelectorAll = function () { return []; };
  n.closest = function () { return null; };
  n.focus = function () {};
  n.getBoundingClientRect = function () { return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; };
  n.scrollTo = function () {};
  n.scrollIntoView = function () {};
  return n;
}

// Corre una función del código real en un sandbox con un DOM falso.
function correrEnVm(codigo, id) {
  const nodos = {};
  function nodo(x) { return nodos[x] || (nodos[x] = crearNodo(x)); }
  const sandbox = {
    console: { log: function () {}, warn: function () {}, error: function () {} },
    document: {
      getElementById: function (x) { return nodo(x); },
      querySelector: function () { return null; },
      querySelectorAll: function () { return []; },
      createElement: function () { return crearNodo(''); },
      body: crearNodo('body'),
      documentElement: crearNodo('html'),
      addEventListener: function () {}
    },
    window: {},
    setTimeout: function () {}, clearTimeout: function () {}
  };
  // El $ del módulo (el del IIFE): '#id' -> document.getElementById.
  sandbox.$ = function (s) {
    if (s && s.charAt(0) === '#') return nodo(s.slice(1));
    return null;
  };
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  const fn = vm.runInContext('(' + codigo + ')', ctx, { filename: id || 'funcion' });
  return { fn: fn, nodos: nodos, nodo: nodo, ctx: ctx };
}

/* ── Los checks ─────────────────────────────────────────────────────────── */

function evaluar(f) {
  const js = f.js, css = f.css, index = f.index, testA = f.testA, testB = f.testB;
  const c = [];

  /* ── A. La capa se queda dentro de .evs-scope ── */
  c.push({
    name: 'A1 las capas NO se mudan al <body>',
    ok: !/document\.body\.appendChild\(n\)/.test(js) &&
        !/n\.classList\.add\('evs-scope'\); document\.body/.test(js)
  });
  c.push({
    name: 'A2 el scope NO se le pone al propio nodo (sería su propio descendiente)',
    ok: !/n\.classList\.add\('evs-scope'\)/.test(js)
  });
  c.push({
    name: 'A3 el CSS scopea el overlay como DESCENDIENTE (por eso el scope tiene que ser ancestro)',
    ok: /\.evs-scope \.evs-overlay\{[^}]*position:fixed/.test(css)
  });
  c.push({
    name: 'A4 las capas se siguen registrando para retirarlas al navegar',
    ok: /marcadoRaiz\.querySelectorAll\('\.evs-overlay, \.evs-toasts'\)/.test(js) &&
        /_capas/.test(js) && /_limpiarCapas\(\)/.test(js)
  });

  /* ── B. El botón Cancelar cierra el modal ── */
  c.push({
    name: 'B1 closeOverlay normaliza el prefijo "evs-"',
    ok: /function closeOverlay\(id\)\{[\s\S]{0,600}id\.indexOf\('evs-'\) !== 0/.test(js)
  });
  c.push({
    name: 'B2 closeOverlay no revienta si el nodo no existe',
    ok: /function closeOverlay\(id\)\{[\s\S]{0,600}if \(el\) el\.classList\.add\('evs-is-hidden'\)/.test(js)
  });
  // Funcional: closeOverlay('modal-asoc') cierra el overlay real.
  let funcionalCancelar = { ok: false, extra: 'no se pudo correr' };
  try {
    const r = correrEnVm(extraerFuncion(js, 'closeOverlay'), 'closeOverlay');
    const ov = r.nodo('evs-modal-asoc');
    r.fn('modal-asoc');
    funcionalCancelar = {
      ok: ov.classList.contains('evs-is-hidden'),
      extra: ov.classList.contains('evs-is-hidden') ? '' : 'el overlay NO se cerr\u00f3'
    };
  } catch (e) {
    funcionalCancelar = { ok: false, extra: e.message };
  }
  c.push({
    name: 'B3 (funcional) closeOverlay("modal-asoc") cierra el overlay (sin TypeError)',
    ok: funcionalCancelar.ok, extra: funcionalCancelar.extra
  });
  // Funcional: con el id ya completo también cierra.
  let funcionalCancelarPrefijo = { ok: false, extra: 'no se pudo correr' };
  try {
    const r = correrEnVm(extraerFuncion(js, 'closeOverlay'), 'closeOverlay');
    const ov = r.nodo('evs-modal-asoc');
    r.fn('evs-modal-asoc');
    funcionalCancelarPrefijo = {
      ok: ov.classList.contains('evs-is-hidden'),
      extra: ov.classList.contains('evs-is-hidden') ? '' : 'el overlay NO se cerr\u00f3'
    };
  } catch (e) {
    funcionalCancelarPrefijo = { ok: false, extra: e.message };
  }
  c.push({
    name: 'B4 (funcional) closeOverlay("evs-modal-asoc") tambi\u00e9n cierra',
    ok: funcionalCancelarPrefijo.ok, extra: funcionalCancelarPrefijo.extra
  });

  /* ── C. Los errores solo se revelan al guardar ── */
  c.push({
    name: 'C1 abrir el modal NO revela los errores de entrada',
    ok: /_asocErroresVisibles = false;\s*\n\s*validarFormAsoc\(\);/.test(js)
  });
  c.push({
    name: 'C2 validarFormAsoc solo pinta cuando ya se revelaron',
    ok: /function validarFormAsoc\(revelar\)\{/.test(js) &&
        /if \(revelar === true\) _asocErroresVisibles = true;/.test(js) &&
        /var marcar = _asocErroresVisibles \? !okN : false;/.test(js)
  });
  c.push({
    name: 'C3 el bot\u00f3n Guardar no queda apagado (el que explica el error es el aviso)',
    ok: /\$\('#evs-btn-guardar-asoc'\)\.disabled = false;/.test(js)
  });
  c.push({
    name: 'C4 guardar sin datos explica qu\u00e9 falta (antes se cerraba en silencio)',
    ok: /if \(!nombre \|\| !nit\)\{[\s\S]{0,300}validarFormAsoc\(true\);[\s\S]{0,200}toast\(/.test(js)
  });
  c.push({
    name: 'C5 el toast de error usa el tipo que el m\u00f3dulo entiende ("err", no "error")',
    ok: /toast\('Completa el nombre \(o raz\u00f3n social\) y el NIT del asociado\.', 'err'\)/.test(js)
  });
  // Funcional: validarFormAsoc con los campos vac\u00edos no marca nada hasta que se revela.
  let funcionalValidar = { ok: false, extra: 'no se pudo correr' };
  try {
    const cod = extraerFuncion(js, 'validarFormAsoc');
    const r = correrEnVm(cod, 'validarFormAsoc');
    const campo = r.nodo('evs-f-asoc-nombre');
    const marco = r.nodo('evs-ff-asoc-nombre');
    r.ctx._asocErroresVisibles = false;
    r.fn();
    const silencioso = !marco.classList.contains('evs-is-bad') && !campo.classList.contains('evs-is-err');
    r.fn(true);
    const revelado = marco.classList.contains('evs-is-bad') && campo.classList.contains('evs-is-err');
    funcionalValidar = {
      ok: silencioso && revelado,
      extra: silencioso && revelado ? '' : ('silencioso=' + silencioso + ' revelado=' + revelado)
    };
  } catch (e) {
    funcionalValidar = { ok: false, extra: e.message };
  }
  c.push({
    name: 'C6 (funcional) validarFormAsoc: en silencio no marca; al revelar, marca',
    ok: funcionalValidar.ok, extra: funcionalValidar.extra
  });

  /* ── D. Los sellos ── */
  c.push({
    name: 'D1 index.html lleva el sello nuevo en el CSS y en el JS',
    ok: index.includes('evaluacion-seleccion-v2.css?v=' + TOKEN_NUEVO) &&
        index.includes('evaluacion-seleccion-v2.js?v=' + TOKEN_NUEVO)
  });
  c.push({
    name: 'D2 no queda el sello viejo en index.html',
    ok: !index.includes(TOKEN_VIEJO)
  });
  c.push({
    name: 'D3 el test del m\u00f3dulo espera el sello nuevo y el de las capas ya no pide mudarlas al body',
    ok: testB.includes(TOKEN_NUEVO) && !testB.includes(TOKEN_VIEJO) &&
        testA.indexOf('mueve overlays y avisos al') === -1 &&
        testA.indexOf('SE QUEDAN dentro de .evs-scope') !== -1
  });

  return c;
}

/* ── Arranque ───────────────────────────────────────────────────────────── */

(async function () {
  const base = {
    js: fs.readFileSync(F_JS, 'utf8'),
    css: fs.readFileSync(F_CSS, 'utf8'),
    index: fs.readFileSync(F_INDEX, 'utf8'),
    testA: fs.readFileSync(F_TEST_A, 'utf8'),
    testB: fs.readFileSync(F_TEST_B, 'utf8')
  };

  const checks = evaluar(base);

  /* ── E: las mordidas ──────────────────────────────────────────────────── */
  const MORDIDAS = [
    {
      n: 'las capas vuelven a mudarse al <body>',
      quieto: 'A1',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "    _capas = Array.prototype.slice.call(\n      marcadoRaiz.querySelectorAll('.evs-overlay, .evs-toasts')\n    );",
          "    _capas = Array.prototype.slice.call(\n      marcadoRaiz.querySelectorAll('.evs-overlay, .evs-toasts')\n    );\n    _capas.forEach(function (n) { n.classList.add('evs-scope'); document.body.appendChild(n); });");
      }
    },
    {
      n: 'el scope se le vuelve a poner al propio nodo',
      quieto: 'A2',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "    _capas = Array.prototype.slice.call(",
          "    _capas.forEach(function (n) { n.classList.add('evs-scope'); });\n    _capas = Array.prototype.slice.call(");
      }
    },
    {
      n: 'el CSS deja de scopear el overlay como descendiente',
      quieto: 'A3',
      aplicar: function (f) {
        f.css = mutar(f.css, '.evs-scope .evs-overlay{position:fixed', '.evs-overlay{position:fixed');
      }
    },
    {
      n: 'closeOverlay deja de normalizar el prefijo',
      quieto: 'B1',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "  if (id.indexOf('evs-') !== 0) id = 'evs-' + id;\n  var el = $('#' + id);",
          "  var el = $('#' + id);");
      }
    },
    {
      n: 'closeOverlay vuelve a reventar si el nodo no existe',
      quieto: 'B2',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "  var el = $('#' + id);\n  if (el) el.classList.add('evs-is-hidden');",
          "  $('#' + id).classList.add('evs-is-hidden');");
      }
    },
    {
      n: 'abrir el modal vuelve a validar en caliente',
      quieto: 'C1',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "  _asocErroresVisibles = false;\n  validarFormAsoc();",
          "  validarFormAsoc(true);");
      }
    },
    {
      n: 'validarFormAsoc vuelve a pintar siempre',
      quieto: 'C2',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "  var marcar = _asocErroresVisibles ? !okN : false;",
          "  var marcar = !okN;");
      }
    },
    {
      n: 'el bot\u00f3n Guardar vuelve a apagarse',
      quieto: 'C3',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "  $('#evs-btn-guardar-asoc').disabled = false;",
          "  $('#evs-btn-guardar-asoc').disabled = !(okN && okI);");
      }
    },
    {
      n: 'guardar vuelve a cerrarse en silencio',
      quieto: 'C4',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "    validarFormAsoc(true);\n    toast('Completa el nombre (o razón social) y el NIT del asociado.', 'err');\n    return;",
          "    return;");
      }
    },
    {
      n: 'el sello del index.html vuelve al viejo',
      quieto: 'D1',
      aplicar: function (f) {
        f.index = mutar(f.index, 'evaluacion-seleccion-v2.js?v=' + TOKEN_NUEVO, 'evaluacion-seleccion-v2.js?v=' + TOKEN_VIEJO);
      }
    },
    {
      n: 'un test del m\u00f3dulo vuelve al sello viejo',
      quieto: 'D3',
      aplicar: function (f) {
        f.testB = mutar(f.testB, 'evaluacion-seleccion-v2.js?v=' + TOKEN_NUEVO, 'evaluacion-seleccion-v2.js?v=' + TOKEN_VIEJO);
      }
    }
  ];

  let mordidasVacias = 0, mordidasMuertas = 0;
  for (const m of MORDIDAS) {
    const copia = Object.assign({}, base);
    try {
      m.aplicar(copia);
    } catch (e) {
      mordidasVacias++;
      console.log('FAIL MORDIDA VACÍA (' + m.n + '): ' + e.message);
      continue;
    }
    let ev;
    try {
      ev = evaluar(copia);
    } catch (e) {
      console.log('FAIL MORDIDA NO MUERDE (no se pudo evaluar: ' + m.n + '): ' + e.message);
      continue;
    }
    const fallen = ev.filter(c => !c.ok);
    const quietoOk = fallen.length > 0 &&
      fallen.some(c => m.quieto.split('/').some(q => c.name.indexOf(q) !== -1));
    if (quietoOk) mordidasMuertas++;
    else console.log('FAIL MORDIDA NO MUERDE: ' + m.n + ' (cayeron: ' + fallen.map(c => c.name).join(' | ') + ')');
  }
  checks.push({ name: 'E1 ninguna mordida quedó vacía', ok: mordidasVacias === 0, extra: 'vacías: ' + mordidasVacias });
  checks.push({ name: 'E2 las ' + MORDIDAS.length + ' mordidas ponen el test en rojo', ok: mordidasMuertas === MORDIDAS.length, extra: 'muertas: ' + mordidasMuertas + '/' + MORDIDAS.length });

  /* ── Salida ───────────────────────────────────────────────────────────── */
  let failed = 0;
  checks.forEach(function (c) {
    if (c.ok) console.log('[OK  ] ' + c.name);
    else { failed++; console.log('[FAIL] ' + c.name + (c.extra ? ' → ' + c.extra : '')); }
  });
  console.log('\n' + (checks.length - failed) + '/' + checks.length + ' checks OK');
  console.log('OK: ' + (checks.length - failed) + ' · FAIL: ' + failed);
  if (failed) { console.log('❌ ' + failed + ' checks FALLARON'); process.exit(1); }
  console.log('✅ El modal "Nuevo Asociado" del 2.10.1 se abre centrado y se puede cerrar');
})();
