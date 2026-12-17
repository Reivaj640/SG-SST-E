// main/test-gestion-humana-seleccion-desplegable-1204.js
// 📦1204 · SELECCIÓN: el desplegable del modal que se salía del ANCHO DE LA
// PANTALLA.
//
// -- Por que este test existe --
// El owner, probando la app, abrio el modal "Dar de baja" y abrio el desplegable
// del motivo: salio como una caja blanca del ancho de la PANTALLA, tapando el
// modal y yendose de la pantalla.
//
// La causa: cuando el menu no cabe en su scroller (el cuerpo del modal, que
// tiene overflow-y:auto), el codigo lo SUELTA (position:fixed) para que el
// scroll no lo recorte. Pero el CSS del menu dice `min-width: 100%`: mientras
// es absolute, ese 100% es el del CAMPO; cuando pasa a fixed, el 100% pasa a
// ser el de la VENTANA, y como el min-width le gana al max-width, el menu
// queda del ancho de la pantalla.
//
// Este test monta el MODULO REAL en jsdom, simula la geometria del modal y
// llama a la logica REAL de posicionar el menu (no a una copia): comprueba que,
// cuando se suelta, conserva el ancho que ya tenia, que cuando cabe no cambia
// de camino y que al cerrar se limpian los estilos inline.
//
// Uso: node main/test-gestion-humana-seleccion-desplegable-1204.js

'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');
const MOD = 'modules/gestion-humana/seleccion/';

const ORIGINAL = {
  js: leer(MOD + 'index.js'),
  css: leer(MOD + 'index.css'),
  html: leer(MOD + 'index.html'),
  shell: leer('index.html'),
  helper: leer('modules/gestion-humana/shared/kpi-cards.js')
};

let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }

/* ── Mutar sin String.replace con $ (trampa del PROMPT.md) ─────────────── */
function mutar(texto, antes, despues, veces) {
  const esperado = veces === undefined ? 1 : veces;
  const plano = String(texto).split('\r\n').join('\n');
  const partes = plano.split(antes);
  if (partes.length - 1 !== esperado) {
    throw new Error('la mutacion no aplico (se esperaba ' + esperado + ' y hay ' +
      (partes.length - 1) + '): ' + String(antes).slice(0, 70));
  }
  return partes.join(despues);
}

/* ── Geometria simulada (jsdom no mide nada) ───────────────────────────── */
function fijarRect(el, r) {
  el.getBoundingClientRect = function () {
    return {
      left: r.left, right: r.right, top: r.top, bottom: r.bottom,
      width: r.right - r.left, height: r.bottom - r.top, x: r.left, y: r.top
    };
  };
}
function fijarTam(el, w, h) {
  Object.defineProperty(el, 'offsetWidth', { value: w, configurable: true });
  Object.defineProperty(el, 'offsetHeight', { value: h, configurable: true });
}

/* ── El modal de baja, con su desplegable de motivo ─────────────────────── */
const MOTIVOS = [
  'Selecciona un motivo',
  'Retiro voluntario del candidato',
  'No superó las pruebas',
  'No aprobó la entrevista',
  'No apto en el examen médico',
  'Error de digitación',
  'Registro duplicado',
  'Otro'
];

function armarModal(win) {
  const opciones = MOTIVOS.map(m => '<option value="' + m + '">' + m + '</option>').join('');
  win.document.body.innerHTML =
    '<div class="ct-modal"><div class="ct-modal__body" id="cuerpo">' +
      '<p class="selg-aviso selg-aviso--info">El aspirante sale del listado, pero su historial se conserva.</p>' +
      '<div class="selg-field">' +
        '<label class="selg-field__rot" for="selg-baja-motivo">Motivo de la baja</label>' +
        '<div class="selg-dd selg-dd--lista" data-selg-dd="selg-baja-motivo">' +
          '<button type="button" class="selg-dd__toggle" aria-haspopup="listbox" aria-expanded="false">' +
            '<span class="selg-dd__value">Selecciona un motivo</span>' +
          '</button>' +
          '<div class="selg-dd__menu" hidden></div>' +
        '</div>' +
        '<select id="selg-baja-motivo" class="selg-dd__native">' + opciones + '</select>' +
      '</div>' +
    '</div></div>';
  return {
    dd: win.document.querySelector('.selg-dd'),
    toggle: win.document.querySelector('.selg-dd__toggle'),
    menu: win.document.querySelector('.selg-dd__menu'),
    cuerpo: win.document.getElementById('cuerpo')
  };
}

/* ═══════════════ 1 · la LOGICA real (jsdom) ═══════════════════════════ */
async function revisarLogica(A, ok) {
  if (!JSDOM) { ok('logica: jsdom esta disponible', false, 'jsdom no se pudo cargar'); return; }

  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>',
    { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
  const win = dom.window;
  win.electronAPI = {};
  win.GestionHumanaToast = {
    success: function () {}, error: function () {}, warning: function () {}, info: function () {}
  };
  win.fetch = function () { return Promise.resolve({ ok: true, text: function () { return Promise.resolve(''); } }); };
  win.eval(A.helper);
  win.eval(A.js);

  const comp = new win.SeleccionComponent(win.document.body, 'Aseplus', 'Selección', 'Subtítulo', function () {});
  const m = armarModal(win);
  comp._initSelgPickers(m.cuerpo);

  /* ── caso 1: el menu NO cabe en su scroller ─────────────────────────── */
  /* El cuerpo del modal es el scroller (tiene overflow-y:auto): su borde
     inferior queda a 450 y el campo a 438, así que no cabe ni abajo ni
     arriba: el menu se suelta (position:fixed). */
  fijarRect(m.cuerpo, { left: 40, right: 460, top: 380, bottom: 450 });
  fijarRect(m.toggle, { left: 100, right: 462, top: 400, bottom: 438 });
  fijarTam(m.menu, 362, 260);

  comp._abrirSelg(m.dd);

  ok('logica: el menu que no cabe en su scroller se suelta (position:fixed)',
    m.menu.style.position === 'fixed', 'position=' + (m.menu.style.position || '(vacio)'));

  ok('logica: 📦1204 · el menu suelto conserva el ancho que ya tenia (no el de la ventana)',
    m.menu.style.width === '362px',
    'width=' + (m.menu.style.width || '(vacio)') + ' min-width=' + (m.menu.style.minWidth || '(vacio)') +
    ' max-width=' + (m.menu.style.maxWidth || '(vacio)'));

  ok('logica: 📦1204 · el min-width del CSS (100%) se anula cuando el menu se suelta',
    m.menu.style.minWidth === '0px', 'min-width=' + (m.menu.style.minWidth || '(vacio)'));

  ok('logica: 📦1204 · el max-width del CSS (280px) se anula cuando el menu se suelta',
    m.menu.style.maxWidth === 'none', 'max-width=' + (m.menu.style.maxWidth || '(vacio)'));

  ok('logica: el menu suelto queda pegado al campo (no se sale de la ventana)',
    /^\d+(\.\d+)?px$/.test(m.menu.style.left || ''), 'left=' + (m.menu.style.left || '(vacio)'));

  /* ── caso 2: el menu SI cabe (el camino normal no cambia) ───────────── */
  const m2 = armarModal(win);
  comp._initSelgPickers(m2.cuerpo);
  fijarRect(m2.cuerpo, { left: 40, right: 460, top: 380, bottom: 760 });
  fijarRect(m2.toggle, { left: 100, right: 462, top: 400, bottom: 438 });
  fijarTam(m2.menu, 362, 260);
  comp._abrirSelg(m2.dd);

  ok('logica: el menu que cabe NO se suelta (sigue absolute, dentro de su scroller)',
    m2.menu.style.position !== 'fixed', 'position=' + (m2.menu.style.position || '(vacio)'));

  ok('logica: el menu que cabe NO lleva ancho inline (manda el CSS)',
    !m2.menu.style.width && !m2.menu.style.minWidth,
    'width=' + (m2.menu.style.width || '(vacio)') + ' min-width=' + (m2.menu.style.minWidth || '(vacio)'));

  /* ── caso 3: al cerrar se limpian los estilos inline ─────────────────── */
  comp._cerrarSelg(m.dd);
  ok('logica: 📦1204 · al cerrar se limpian los estilos inline de ancho',
    !m.menu.style.width && !m.menu.style.minWidth && !m.menu.style.maxWidth,
    'width=' + (m.menu.style.width || '(vacio)') + ' min-width=' + (m.menu.style.minWidth || '(vacio)') +
    ' max-width=' + (m.menu.style.maxWidth || '(vacio)'));

  ok('logica: al cerrar el menu vuelve a esconderse',
    m.menu.hidden === true, 'hidden=' + m.menu.hidden);
}

/* ═══════════════ 2 · el CSS (la trampa) ════════════════════════════════ */
function revisarCss(A, ok) {
  const css = A.css;
  const limpio = css.replace(/\/\*[\s\S]*?\*\//g, ' ');
  const re = /([^{}]+)\{([^{}]*)\}/g;
  const reglas = [];
  let m;
  while ((m = re.exec(limpio))) {
    const sel = m[1].replace(/\s+/g, ' ').trim();
    if (sel) reglas.push({ sel: sel, cuerpo: m[2] });
  }
  const cuerpoDe = sel => {
    for (const r of reglas) {
      if (r.sel.split(',').map(x => x.trim()).indexOf(sel) !== -1) return r.cuerpo;
    }
    return null;
  };

  const menu = cuerpoDe('.selg-dd__menu');
  ok('css: el menu tiene min-width: 100% (el 100% del campo: la trampa del 📦1204)',
    !!menu && /min-width:\s*100%/.test(menu), menu ? menu.replace(/\s+/g, ' ').slice(0, 140) : 'no se encontro');

  const fecha = cuerpoDe('.selg-dd--fecha .selg-dd__menu');
  ok('css: el calendario tiene ancho propio (no se rompe al soltarse)',
    !!fecha && /width:\s*272px/.test(fecha) && /min-width:\s*272px/.test(fecha),
    fecha ? fecha.replace(/\s+/g, ' ').slice(0, 140) : 'no se encontro');

  ok('css: el menu es un bloque con hueco entre sus items (el patron del sistema)',
    !!menu && /display:\s*flex/.test(menu) && /flex-direction:\s*column/.test(menu) && /gap:\s*2px/.test(menu),
    menu ? menu.replace(/\s+/g, ' ').slice(0, 140) : 'no se encontro');
}

/* ═══════════════ 3 · el markup y los SELLOS ════════════════════════════ */
function revisarMarkup(A, ok) {
  const js = A.js;
  ok('markup: el modal de baja pide el motivo de la baja con su desplegable propio',
    js.indexOf("this._campoLista('selg-baja-motivo', 'Motivo de la baja', 'Selecciona un motivo'") !== -1 &&
    js.indexOf('class="selg-dd__native"') !== -1, '');

  ok('markup: el desplegable se ENGANCHA despues de pintarse (si no, el menu no abre)',
    js.indexOf('self._initSelgPickers(backdrop)') !== -1, '');

  const sello = 'GH-20261217-sel1212';
  ok('sellos: los tres activos de la vista comparten el sello de la ronda',
    A.shell.indexOf('seleccion/index.css?v=' + sello) !== -1 &&
    A.shell.indexOf('seleccion/index.js?v=' + sello) !== -1 &&
    A.js.indexOf('seleccion/index.html?v=' + sello) !== -1, '');
}

/* ═══════════════ 4 · evaluar ═══════════════════════════════════════════ */
async function evaluar(A) {
  const rojos = [];
  let total = 0;
  const ok = (msg, cond, detalle) => {
    total++;
    if (!cond) rojos.push(msg + (detalle ? '  [' + detalle + ']' : ''));
  };
  try {
    await revisarLogica(A, ok);
    revisarCss(A, ok);
    revisarMarkup(A, ok);
  } catch (e) {
    rojos.push('EXCEPCION: ' + (e && e.message ? e.message : String(e)));
  }
  return { total: total, rojos: rojos };
}

/* ═══════════════ 5 · las MORDIDAS ══════════════════════════════════════ */
function construirMordidas() {
  return [
    {
      nombre: 'el menu suelto vuelve a medirse contra la VENTANA (min-width: 100%)',
      muta: A => {
        A.js = mutar(A.js, `      menu.style.minWidth = '0px';
      menu.style.width = mAncho + 'px';
      menu.style.maxWidth = 'none';
`, '');
      }
    },
    {
      nombre: 'el menu suelto vuelve a tomar el ancho del campo, pero sin anular el min-width',
      muta: A => {
        A.js = mutar(A.js, `      menu.style.minWidth = '0px';
      menu.style.width = mAncho + 'px';`, `      menu.style.width = mAncho + 'px';`);
      }
    },
    {
      nombre: 'el max-width del CSS (280px) vuelve a pisar el ancho del menu suelto',
      muta: A => {
        A.js = mutar(A.js, `      menu.style.maxWidth = 'none';
`, '');
      }
    },
    {
      nombre: 'al cerrar quedan puestos los estilos inline de ancho',
      muta: A => {
        A.js = mutar(A.js, `    menu.style.width = '';
    menu.style.minWidth = '';
    menu.style.maxWidth = '';
`, '');
      }
    },
    {
      nombre: 'el CSS vuelve a poner min-width: 100% y el JS no lo compensa',
      muta: A => {
        A.css = mutar(A.css, '  min-width: 100%;\n  max-width: 280px;', '  max-width: 280px;');
      }
    },
    {
      nombre: 'el sello de la vista se queda viejo',
      muta: A => {
        A.shell = mutar(A.shell, 'seleccion/index.js?v=GH-20261217-sel1212',
          'seleccion/index.js?v=GH-20261216-sel1203');
      }
    }
  ];
}

/* ═══════════════ 6 · correr ═════════════════════════════════════════════ */
(async function () {
  console.log('=== 📦1204 · Selección: el desplegable del modal, probado ===\n');

  console.log('── 1 · los checks con el codigo real ────────────────────────────');
  const res = await evaluar(Object.assign({}, ORIGINAL));
  if (res.rojos.length) {
    console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
    res.rojos.forEach(r => console.log('   [FAIL] ' + r));
    process.exit(1);
  }
  console.log('   ' + res.total + '/' + res.total + ' checks OK');

  console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
  let mudas = 0;
  let vacias = 0;
  const mordidas = construirMordidas();
  for (const m of mordidas) {
    const A = Object.assign({}, ORIGINAL);
    let r;
    try {
      m.muta(A);
    } catch (e) {
      console.log('   [FALLA] ' + m.nombre + ' → la mutacion NO aplico: ' +
        (e && e.message ? e.message : e));
      vacias++;
      continue;
    }
    try {
      r = await evaluar(A);
    } catch (e) {
      console.log('   [OK  ] ' + m.nombre + ' → el test reventó (cuenta como mordida)');
      mudas++;
      continue;
    }
    if (r.rojos.length > 0) {
      console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
      mudas++;
    } else {
      console.log('   [FALLA] ' + m.nombre + ' → el test NO se cayo: la mordida no muerde');
      vacias++;
    }
  }

  console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
  console.log('   ' + res.total + '/' + res.total + ' checks | ' + mordidas.length +
    ' mordidas | ' + mudas + ' muerden | ' + vacias + ' vacias');
  if (vacias > 0) {
    console.log('\n❌ hay mordidas que no muerden');
    process.exit(1);
  }

  console.log('\n✅ El desplegable del modal queda probado:');
  console.log('   · cuando no cabe en su scroller se suelta, pero conserva su ancho');
  console.log('   · cuando cabe, el camino normal no cambia (manda el CSS)');
  console.log('   · al cerrar se limpian los estilos inline');
  console.log('   · y el menu del modal es el mismo patron de los filtros');
  process.exit(0);
})();
