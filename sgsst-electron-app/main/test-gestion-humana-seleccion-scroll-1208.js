// main/test-gestion-humana-seleccion-scroll-1208.js
// 📦1208 · SELECCIÓN: la tabla se desplaza (y el módulo entero también).
//
// -- Por que este test existe --
// El owner metio 76 registros en la tabla y dijo: "tengo muchos datos casi 76
// segun la card y no puedo verlos todos". El diagnostico (contra el codigo, no
// de memoria): la vista de Seleccion era el UNICO modulo de Gestion Humana sin
// wrapper de scroll propio. El shell (.gh-content) tiene overflow:hidden, asi
// que la tabla se cortaba contra el borde y la paginacion nunca aparecia.
//
// El arreglo (el patron de los modulos hermanos: Contratacion 📦756,
// Documentos 📦770, Carpetas):
//   · .selg-wrap ES el wrapper de scroll del modulo: height:100% + min-height:0
//     + overflow-y:auto (por eso el shell lo puede cortar sin perder filas),
//   · .selg-tablewrap scrollea por dentro con tope de altura, la cabecera queda
//     PEGADA (position:sticky) y el pie con el conteo y la paginacion vive
//     FUERA del scroll (se sigue viendo sin desplazar nada).
//
// Lo que este test comprueba:
//   · el shell sigue cortando (overflow:hidden) y es una caja flexible,
//   · el wrapper del modulo scrollea en vertical y NO en horizontal,
//   · la tabla scrollea por dentro, con tope y con el scrollbar estable,
//   · la cabecera queda pegada con fondo opaco (si fuera transparente se
//     transparentarian las filas por detras),
//   · el pie con la paginacion NO quedo dentro del scroll,
//   · los tres activos de la vista comparten el sello de la ronda.
//
// Las MORDIDAS son mutaciones del codigo que tienen que hacer caer el test:
// si una mordida no muerde, el test no esta probando lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-scroll-1208.js

'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');
const MOD = 'modules/gestion-humana/seleccion/';

const ORIGINAL = {
  css: leer(MOD + 'index.css'),
  js: leer(MOD + 'index.js'),
  vista: leer(MOD + 'index.html'),
  shell: leer('index.html'),
  homeCss: leer('modules/gestion-humana/gestion-humana-home.css'),
  tokens: leer('shared/kair-design-tokens.css')
};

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

/* ── el bloque de una regla del CSS ────────────────────────────────────── */
function regla(css, sel) {
  const i = css.indexOf(sel + ' {');
  if (i < 0) return '';
  const j = css.indexOf('}', i);
  return j < 0 ? '' : css.slice(i + sel.length + 1, j);
}

/* ── el pie (conteo y paginacion) vive FUERA del scroll de la tabla ───── */
function pieFueraDelScroll(html) {
  const i = html.indexOf('<div class="selg-tablewrap"');
  const j = html.indexOf('<div class="selg-foot"');
  if (i < 0 || j < 0 || j < i) return false;
  const seg = html.slice(i, j);
  const abiertos = (seg.match(/<div\b/g) || []).length;
  const cerrados = (seg.match(/<\/div>/g) || []).length;
  // El wrapper de la tabla tiene que estar cerrado ANTES del pie: si el pie
  // quedo adentro, el bloque de la tabla queda sin cerrar.
  return abiertos > 0 && abiertos === cerrados;
}

/* ═══════════════════════════════════════════════════════════════════════
   1 · EL SHELL (la causa: el contenedor de las vistas corta el desborde)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarShell(A, ok) {
  const ghc = regla(A.homeCss, '.gh-content');
  ok('shell: el contenido de Gestion Humana corta lo que sobra (overflow:hidden)',
    /\boverflow:\s*hidden/.test(ghc), ghc.replace(/\s+/g, ' ').slice(0, 110));
  ok('shell: el contenido es una caja flexible que se puede encoger (flex:1 1 0 + min-height:0)',
    /flex:\s*1 1 0/.test(ghc) && /min-height:\s*0/.test(ghc),
    ghc.replace(/\s+/g, ' ').slice(0, 110));
  ok('shell: el shell tambien es una columna de altura completa (height:100%)',
    /height:\s*100%/.test(regla(A.homeCss, '.gh-shell')),
    regla(A.homeCss, '.gh-shell').replace(/\s+/g, ' ').slice(0, 110));
}

/* ═══════════════════════════════════════════════════════════════════════
   2 · EL WRAPPER DEL MODULO (.selg-wrap)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarWrapper(A, ok) {
  const w = regla(A.css, '.selg-wrap');
  ok('modulo: el wrapper de scroll del modulo esta declarado',
    w !== '', 'no se encontro la regla .selg-wrap');
  ok('modulo: el wrapper scrollea en vertical (overflow-y:auto)',
    /overflow-y:\s*auto/.test(w), w.replace(/\s+/g, ' ').slice(0, 110));
  ok('modulo: el wrapper ocupa toda la altura disponible (height:100%)',
    /height:\s*100%/.test(w), w.replace(/\s+/g, ' ').slice(0, 110));
  ok('modulo: el wrapper puede encogerse (min-height:0, sin esto no hay scroll)',
    /min-height:\s*0/.test(w), w.replace(/\s+/g, ' ').slice(0, 110));
  ok('modulo: el wrapper NO hace scroll horizontal (el scroll X es solo de la tabla)',
    /overflow-x:\s*hidden/.test(w), w.replace(/\s+/g, ' ').slice(0, 110));
  // 📦1209 · El wrapper YA NO muestra barra propia (la unica barra es la de la
  // tabla). El check sigue protegiendo lo mismo (que el modulo no tenga barra),
  // re-apuntado al codigo nuevo (§7.3: los checks se re-apuntan, no se borran).
  ok('modulo: el wrapper NO muestra barra propia (la unica barra es la de la tabla)',
    /scrollbar-width:\s*none/.test(A.css) && /\.selg-wrap::-webkit-scrollbar/.test(A.css),
    'el wrapper todavia muestra su barra');
}

/* ═══════════════════════════════════════════════════════════════════════
   3 · LA TABLA (scrollea por dentro, con tope y con la cabecera pegada)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarTabla(A, ok) {
  const tw = regla(A.css, '.selg-tablewrap');
  ok('tabla: la tabla scrollea por dentro (overflow-y:auto)',
    /overflow-y:\s*auto/.test(tw), tw.replace(/\s+/g, ' ').slice(0, 110));
  // 📦1209 · El tope ahora son 8 FILAS EXACTAS: la cabecera + la fila x 8
  // (ya no un clamp de pantalla, que dependia del alto de la ventana).
  ok('tabla: la tabla tiene tope de altura (max-height con calc: la cabecera + las filas)',
    /max-height:\s*calc\(/.test(tw) && /var\(--selg-fila-h\)/.test(tw) &&
    /var\(--selg-cab-h\)/.test(tw) && /var\(--selg-filas\)/.test(tw),
    tw.replace(/\s+/g, ' ').slice(0, 110));
  ok('tabla: el scrollbar no encoge la tabla al aparecer (scrollbar-gutter:stable)',
    /scrollbar-gutter:\s*stable/.test(tw), tw.replace(/\s+/g, ' ').slice(0, 110));
  ok('tabla: la tabla conserva el scroll horizontal (overflow-x:auto)',
    /overflow-x:\s*auto/.test(tw), tw.replace(/\s+/g, ' ').slice(0, 110));
  ok('tabla: el ancho minimo de la tabla se mantiene (min-width:1040px)',
    /min-width:\s*1040px/.test(regla(A.css, '.selg-table')),
    regla(A.css, '.selg-table').replace(/\s+/g, ' ').slice(0, 110));

  const th = regla(A.css, '.selg-table th');
  ok('tabla: la cabecera queda pegada arriba al desplazar (position:sticky + top:0)',
    /position:\s*sticky/.test(th) && /top:\s*0/.test(th), th.replace(/\s+/g, ' ').slice(0, 110));
  ok('tabla: la cabecera pegada tiene fondo opaco (si no, se ven las filas por detras)',
    /background:\s*var\(--kair-canvas\)/.test(th), th.replace(/\s+/g, ' ').slice(0, 110));

  const canvas = A.tokens.split('\n').filter(l => /--kair-canvas:/.test(l));
  ok('tabla: el token del fondo de la cabecera es opaco en claro y en oscuro (sin alfa)',
    canvas.length >= 1 && canvas.every(l => /--kair-canvas:\s*#[0-9a-fA-F]{6}\s*;/.test(l)),
    canvas.join(' | ').replace(/\s+/g, ' ').slice(0, 110));
}

/* ═══════════════════════════════════════════════════════════════════════
   4 · EL MARKUP (la vista y el renderer montan lo mismo)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarMarkup(A, ok) {
  ok('vista: la vista de la tabla monta el wrapper de scroll del modulo',
    A.vista.indexOf('<div class="selg-wrap" id="selg-wrap">') !== -1 &&
    A.js.indexOf('<div class="selg-wrap" id="selg-wrap">') !== -1, '');
  ok('vista: el renderer monta el wrapper de scroll del modulo',
    A.js.indexOf('<div class="selg-tablewrap" tabindex="0">') !== -1, '');
  ok('vista: el pie (conteo y paginacion) vive FUERA del scroll de la tabla',
    pieFueraDelScroll(A.vista), 'en el HTML de la vista el pie quedo dentro de la tabla');
  ok('vista: el renderer tambien deja el pie fuera del scroll',
    pieFueraDelScroll(A.js), 'en el renderer el pie quedo dentro de la tabla');
  ok('vista: la tabla scrollea por dentro y no la pagina entera',
    A.css.indexOf('.selg-table {') !== -1 && /overflow-x:\s*auto/.test(regla(A.css, '.selg-tablewrap')),
    '');
}

/* ═══════════════════════════════════════════════════════════════════════
   5 · LOS SELLOS (los tres activos de la vista, el mismo sello)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarSellos(A, ok) {
  const sello = 'GH-20261218-sel1225';
  ok('sellos: los tres activos de la vista comparten el sello de la ronda',
    A.shell.indexOf('seleccion/index.css?v=' + sello) !== -1 &&
    A.shell.indexOf('seleccion/index.js?v=' + sello) !== -1 &&
    A.js.indexOf('seleccion/index.html?v=' + sello) !== -1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   6 · LA DOCUMENTACION (el codigo explica por que existe)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarDocumentacion(A, ok) {
  ok('modulo: el CSS explica por que existe el wrapper (📦1208)',
    /📦1208/.test(A.css) && /wrapper de scroll/i.test(A.css), '');
  ok('vista: el JS sabe que .selg-wrap ya es un scroller (📦1208)',
    A.js.indexOf('Desde el 📦1208 `.selg-wrap` ES un') !== -1, '');
  ok('vista: el JS del menu sigue buscando el scroller mas cercano (no se rompio)',
    A.js.indexOf("if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') return n;") !== -1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   EL CORREDOR
   ═══════════════════════════════════════════════════════════════════════ */
function correr(A) {
  const rojos = [];
  let total = 0;
  const ok = function (msg, cond, detalle) {
    total++;
    if (!cond) rojos.push(msg + (detalle ? '  [' + detalle + ']' : ''));
  };

  try {
    revisarShell(A, ok);
    revisarWrapper(A, ok);
    revisarTabla(A, ok);
    revisarMarkup(A, ok);
    revisarSellos(A, ok);
    revisarDocumentacion(A, ok);
  } catch (e) {
    rojos.push('EXCEPCION: ' + (e && e.message ? e.message : String(e)));
  }

  return { total: total, rojos: rojos };
}

/* ═══════════════════════════════════════════════════════════════════════
   LAS MORDIDAS
   ═══════════════════════════════════════════════════════════════════════ */
function construirMordidas() {
  return [
    {
      nombre: 'el wrapper del modulo deja de scrollear',
      muta: A => {
        A.css = mutar(A.css,
          '  flex-direction: column;\n  overflow-y: auto;\n  overflow-x: hidden;',
          '  flex-direction: column;\n  overflow-x: hidden;');
      }
    },
    {
      nombre: 'el wrapper del modulo pierde la altura (min-height:0 sin height:100%)',
      muta: A => {
        A.css = mutar(A.css,
          '  height: 100%;\n  min-height: 0;',
          '  min-height: 0;');
      }
    },
    {
      nombre: 'la tabla pierde el tope de altura (vuelve a crecer sin limite)',
      muta: A => {
        // 📦1209 · La mordida se re-apunta al tope nuevo (las 8 filas).
        A.css = mutar(A.css,
          '  max-height: calc(var(--selg-cab-h) + (var(--selg-fila-h) * var(--selg-filas)) + 2px);\n  overflow-y: auto;',
          '  overflow-y: auto;');
      }
    },
    {
      nombre: 'la tabla deja de scrollear por dentro',
      muta: A => {
        A.css = mutar(A.css,
          '  overflow-y: auto;\n  scrollbar-gutter: stable;',
          '  scrollbar-gutter: stable;');
      }
    },
    {
      nombre: 'la cabecera deja de quedar pegada',
      muta: A => {
        A.css = mutar(A.css,
          '  position: sticky;\n  top: 0;\n',
          '  top: 0;\n');
      }
    },
    {
      nombre: 'la cabecera pegada queda transparente (se ven las filas por detras)',
      muta: A => {
        A.css = mutar(A.css,
          '  text-transform: uppercase;\n  color: var(--kair-text-2);\n  background: var(--kair-canvas);',
          '  text-transform: uppercase;\n  color: var(--kair-text-2);\n  background: transparent;');
      }
    },
    {
      nombre: 'el shell deja de cortar (se pierde la razon del wrapper)',
      muta: A => {
        A.homeCss = mutar(A.homeCss,
          '.gh-content {\n  flex: 1 1 0;\n  min-height: 0;\n  overflow: hidden;',
          '.gh-content {\n  flex: 1 1 0;\n  min-height: 0;\n  overflow: auto;');
      }
    },
    {
      nombre: 'la paginacion se mete dentro del scroll de la tabla',
      muta: A => {
        A.vista = mutar(A.vista,
          '        <tbody id="selg-tbody"></tbody>\n      </table>\n    </div>\n    <div class="selg-foot">',
          '        <tbody id="selg-tbody"></tbody>\n      </table>\n    <div class="selg-foot">');
      }
    },
    {
      nombre: 'el renderer mete la paginacion dentro del scroll',
      muta: A => {
        A.js = mutar(A.js,
          '\'</tr></thead><tbody id="selg-tbody"></tbody></table></div>\' +\n        \'<div class="selg-foot">',
          '\'</tr></thead><tbody id="selg-tbody"></tbody></table>\' +\n        \'<div class="selg-foot">');
      }
    },
    {
      nombre: 'el sello de la vista se queda viejo',
      muta: A => {
        A.shell = mutar(A.shell, 'seleccion/index.css?v=GH-20261218-sel1225',
          'seleccion/index.css?v=GH-20261216-sel1207');
      }
    },
    {
      nombre: 'el CSS deja de explicar el wrapper (documentacion sin codigo)',
      muta: A => {
        A.css = mutar(A.css,
          '📦1208 · El WRAPPER DE SCROLL del modulo.',
          'nota del modulo.');
      }
    },
    {
      nombre: 'el JS deja de saber que .selg-wrap es un scroller',
      muta: A => {
        A.js = mutar(A.js,
          'Desde el 📦1208 `.selg-wrap` ES un',
          'Desde antes del arreglo `.selg-wrap` era un');
      }
    }
  ];
}

/* ═══════════════════════════════════════════════════════════════════════
   MAIN
   ═══════════════════════════════════════════════════════════════════════ */
(async function () {
  console.log('=== 📦 1208 · Selección: la tabla se desplaza ===\n');

  console.log('── 1 · los checks con el codigo real ────────────────────────────');
  const res = correr(Object.assign({}, ORIGINAL));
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
    try {
      m.muta(A);
    } catch (e) {
      console.log('   [FALLA] ' + m.nombre + ' → la mutacion NO aplico: ' +
        (e && e.message ? e.message : e));
      vacias++;
      continue;
    }
    let r;
    try {
      r = correr(A);
    } catch (e) {
      r = { rojos: ['EXCEPCION: ' + (e && e.message ? e.message : e)] };
    }
    if (r.rojos.length) {
      mudas++;
      console.log('   [morde] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
    } else {
      console.log('   [NO MUERDE] ' + m.nombre + ' → el test NO se cayo');
    }
  }

  console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
  console.log('   ' + res.total + '/' + res.total + ' checks | ' + mordidas.length +
    ' mordidas | ' + mudas + ' muerden' + (vacias ? ' | ' + vacias + ' MUDAS' : ''));

  if (vacias || mudas < mordidas.length) {
    console.log('\n❌ hay mordidas que no muerden (o no aplicaron): el test no es de fiar.');
    process.exit(1);
  }
  console.log('\n✅ La tabla se desplaza:');
  console.log('   · el modulo tiene su propio wrapper de scroll (como los modulos hermanos)');
  console.log('   · la tabla scrollea por dentro, con tope de altura');
  console.log('   · la cabecera queda pegada arriba y con fondo opaco');
  console.log('   · el pie con el conteo y la paginacion se sigue viendo');
})();
