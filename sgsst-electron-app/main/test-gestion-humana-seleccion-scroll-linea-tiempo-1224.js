// main/test-gestion-humana-seleccion-scroll-linea-tiempo-1224.js
// 📦1224 · SELECCIÓN: la línea de tiempo del expediente se desplaza.
//
// -- Por que este test existe --
// El owner abrio el expediente de una persona con muchas etapas y dijo:
// "debemos agregar una barra de desplazamiento para tener desplazamiento
// vertical en la linea de tiempo ya que al crecer los procesos se queda
// pequeno el modal en alto para la informacion que se va sumando".
//
// El diagnostico (contra el codigo, no de memoria):
//   · la tarjeta del expediente (.selg-exp__inner) era `display:block` SIN
//     tope de altura: crecia para siempre con cada etapa y el overlay
//     entero se comia el scroll (no la linea de tiempo),
//   · el cuerpo (.selg-det) no era una columna flexible, asi que no habia
//     nada que se encogiera: la linea de tiempo ocupaba lo que pidiera,
//   · y la linea de tiempo (.selg-tl) no declaraba ningun scroller.
//
// El arreglo (el patron que ya usa la tabla de la vista, 📦1208):
//   · la tarjeta es una COLUMNA con tope de altura (max-height con calc),
//   · el cuerpo es una columna flexible (flex:1 1 auto + min-height:0),
//   · lo que NO es la linea de tiempo no se encoge (.selg-det > * con
//     flex-shrink:0): la cabecera, el contacto, las acciones y la
//     observacion se ven COMPLETOS,
//   · y la linea de tiempo scrollea por dentro (overflow-y:auto + gutter
//     estable), que es lo que el owner pidio.
//
// Lo que este test comprueba:
//   · la tarjeta es una columna acotada en alto,
//   · el cuerpo se puede encoger y lo que no es la linea no se encoge,
//   · la linea de tiempo scrollea en vertical, no en horizontal, y puede
//     encogerse (sin min-height:0 NO hay scroll),
//   · en el drawer angosto la tarjeta ocupa toda la pantalla,
//   · la linea de tiempo se monta DENTRO del cuerpo del expediente,
//   · los tres activos de la vista comparten el sello de la ronda.
//
// Las MORDIDAS son mutaciones del codigo que tienen que hacer caer el test:
// si una mordida no muerde, el test no esta probando lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-scroll-linea-tiempo-1224.js

'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');
const MOD = 'modules/gestion-humana/seleccion/';

const ORIGINAL = {
  css: leer(MOD + 'index.css'),
  js: leer(MOD + 'index.js'),
  shell: leer('index.html')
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

/* ── el bloque de la regla que esta DENTRO de un media query ──────────── */
function reglaEnMedia(css, media, sel) {
  const i = css.indexOf(media);
  if (i < 0) return '';
  return regla(css.slice(i), sel);
}

/* ── la linea de tiempo esta DENTRO del cuerpo del expediente ─────────── */
function tlDentroDelCuerpo(js) {
  const iDet = js.indexOf('<div class="selg-det">');
  const iTl = js.indexOf('<div class="selg-tl">');
  if (iDet < 0 || iTl < 0 || iTl < iDet) return false;
  const seg = js.slice(iDet, iTl);
  const abiertos = (seg.match(/<div\b/g) || []).length;
  const cerrados = (seg.match(/<\/div>/g) || []).length;
  // Si los cerrados igualan a los abiertos, el cuerpo ya se cerro antes de la
  // linea de tiempo: entonces la linea quedo FUERA del cuerpo (no scrollea).
  return abiertos > cerrados;
}

/* ═══════════════════════════════════════════════════════════════════════
   1 · LA TARJETA (una columna con tope de alto: el expediente no crece)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarTarjeta(A, ok) {
  const t = regla(A.css, '.selg-exp__inner');
  ok('tarjeta: la tarjeta del expediente es una COLUMNA (display:flex + flex-direction:column)',
    /display:\s*flex/.test(t) && /flex-direction:\s*column/.test(t),
    t.replace(/\s+/g, ' ').slice(0, 110));
  ok('tarjeta: la tarjeta tiene tope de altura (max-height con calc del padding del overlay)',
    /max-height:\s*calc\(100vh - \(2 \* var\(--selg-sp-5\)\)\)/.test(t),
    t.replace(/\s+/g, ' ').slice(0, 110));
  ok('tarjeta: la tarjeta conserva el alto minimo (min-height:520px, no se aplana)',
    /min-height:\s*520px/.test(t), t.replace(/\s+/g, ' ').slice(0, 110));
  ok('tarjeta: la tarjeta sigue siendo la del expediente (max-width:760px)',
    /max-width:\s*760px/.test(t), t.replace(/\s+/g, ' ').slice(0, 110));
}

/* ═══════════════════════════════════════════════════════════════════════
   2 · EL CUERPO (columna flexible: lo que no es la linea no se encoge)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarCuerpo(A, ok) {
  const d = regla(A.css, '.selg-det');
  ok('cuerpo: el cuerpo del expediente es una columna (display:flex + flex-direction:column)',
    /display:\s*flex/.test(d) && /flex-direction:\s*column/.test(d),
    d.replace(/\s+/g, ' ').slice(0, 110));
  ok('cuerpo: el cuerpo se puede encoger (flex:1 1 auto + min-height:0, sin esto no hay scroll)',
    /flex:\s*1 1 auto/.test(d) && /min-height:\s*0/.test(d),
    d.replace(/\s+/g, ' ').slice(0, 110));
  const hijos = regla(A.css, '.selg-det > *');
  ok('cuerpo: lo que NO es la linea de tiempo no se encoge (.selg-det > * con flex-shrink:0)',
    /flex-shrink:\s*0/.test(hijos), hijos.replace(/\s+/g, ' ').slice(0, 110));
}

/* ═══════════════════════════════════════════════════════════════════════
   3 · LA LINEA DE TIEMPO (la caja que scrollea: lo que el owner pidio)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarLineaTiempo(A, ok) {
  const l = regla(A.css, '.selg-det > .selg-tl');
  ok('linea: la linea de tiempo scrollea en vertical (overflow-y:auto)',
    /overflow-y:\s*auto/.test(l), l.replace(/\s+/g, ' ').slice(0, 110));
  ok('linea: la linea NO hace scroll horizontal (overflow-x:hidden)',
    /overflow-x:\s*hidden/.test(l), l.replace(/\s+/g, ' ').slice(0, 110));
  ok('linea: la linea puede encogerse (min-height:0, sin esto NO hay scroll)',
    /min-height:\s*0/.test(l), l.replace(/\s+/g, ' ').slice(0, 110));
  ok('linea: la linea toma el espacio que sobra y se encoja (flex:1 1 auto)',
    /flex:\s*1 1 auto/.test(l), l.replace(/\s+/g, ' ').slice(0, 110));
  ok('linea: la barra no mueve el contenido al aparecer (scrollbar-gutter:stable)',
    /scrollbar-gutter:\s*stable/.test(l), l.replace(/\s+/g, ' ').slice(0, 110));
}

/* ═══════════════════════════════════════════════════════════════════════
   4 · EL DRAWER ANGOSTO (la tarjeta ocupa toda la pantalla)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarDrawer(A, ok) {
  const d = reglaEnMedia(A.css, '@media (max-width: 1023px)', '.selg-exp__inner');
  ok('drawer: en pantalla angosta la tarjeta ocupa toda la pantalla (max-height:100vh)',
    /max-height:\s*100vh/.test(d), d.replace(/\s+/g, ' ').slice(0, 110));
  ok('drawer: en pantalla angosta la linea de tiempo scrollea igual (la regla no se apaga)',
    /overflow-y:\s*auto/.test(regla(A.css, '.selg-det > .selg-tl')), '');
}

/* ═══════════════════════════════════════════════════════════════════════
   5 · EL MARKUP (la linea de tiempo va DENTRO del cuerpo del expediente)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarMarkup(A, ok) {
  ok('vista: la linea de tiempo se monta DENTRO del cuerpo del expediente',
    tlDentroDelCuerpo(A.js), 'la linea de tiempo quedo fuera de .selg-det');
  ok('vista: el cuerpo del expediente es el contenedor de la linea de tiempo',
    A.js.indexOf('<div class="selg-det">') !== -1 &&
    A.js.indexOf('<div class="selg-tl">') !== -1, '');
  ok('vista: la linea de tiempo se monta una sola vez (no hay dos cajas de scroll)',
    (A.js.match(/<div class="selg-tl">/g) || []).length === 1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   6 · LOS SELLOS (los tres activos de la vista, el mismo sello)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarSellos(A, ok) {
  const sello = 'GH-20261218-sel1225';
  ok('sellos: los tres activos de la vista comparten el sello de la ronda',
    A.shell.indexOf('seleccion/index.css?v=' + sello) !== -1 &&
    A.shell.indexOf('seleccion/index.js?v=' + sello) !== -1 &&
    A.js.indexOf('seleccion/index.html?v=' + sello) !== -1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   7 · LA DOCUMENTACION (el codigo explica por que existe)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarDocumentacion(A, ok) {
  ok('css: el CSS explica que la linea scrollea por dentro (📦1224)',
    /📦1224/.test(A.css) && /La linea de tiempo scrollea POR DENTRO/.test(A.css), '');
  ok('css: el CSS avisa que sin min-height:0 no hay scroll',
    /sin esto NO hay scroll/i.test(A.css), '');
  ok('css: el CSS dice que lo que no es la linea no se encoge',
    /no se encoge \(la cabecera/.test(A.css), '');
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
    revisarTarjeta(A, ok);
    revisarCuerpo(A, ok);
    revisarLineaTiempo(A, ok);
    revisarDrawer(A, ok);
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
      nombre: 'la tarjeta vuelve a ser un bloque (vuelve a crecer sin limite)',
      muta: A => {
        A.css = mutar(A.css,
          '  display: flex;\n  flex-direction: column;\n  width: 100%;\n  max-width: 760px;',
          '  display: block;\n  width: 100%;\n  max-width: 760px;');
      }
    },
    {
      nombre: 'la tarjeta pierde el tope de altura',
      muta: A => {
        A.css = mutar(A.css,
          '  max-height: calc(100vh - (2 * var(--selg-sp-5)));\n', '');
      }
    },
    {
      nombre: 'el cuerpo pierde el min-height:0 (ya no puede encogerse)',
      muta: A => {
        A.css = mutar(A.css,
          '  flex: 1 1 auto;\n  min-height: 0;\n  padding: var(--selg-sp-5);\n',
          '  flex: 1 1 auto;\n  padding: var(--selg-sp-5);\n');
      }
    },
    {
      nombre: 'el cuerpo deja de ser una columna',
      muta: A => {
        A.css = mutar(A.css,
          '  display: flex;\n  flex-direction: column;\n  flex: 1 1 auto;\n  min-height: 0;\n  padding: var(--selg-sp-5);',
          '  display: flex;\n  flex: 1 1 auto;\n  min-height: 0;\n  padding: var(--selg-sp-5);');
      }
    },
    {
      nombre: 'lo que no es la linea de tiempo tambien se encoge (se ve cortado)',
      muta: A => {
        A.css = mutar(A.css,
          '.selg-det > * { flex-shrink: 0; }',
          '.selg-det > * { flex-shrink: 1; }');
      }
    },
    {
      nombre: 'la linea de tiempo deja de scrollear',
      muta: A => {
        A.css = mutar(A.css,
          '  min-height: 0;\n  overflow-y: auto;\n  overflow-x: hidden;\n  scrollbar-gutter: stable;',
          '  min-height: 0;\n  overflow-x: hidden;\n  scrollbar-gutter: stable;');
      }
    },
    {
      nombre: 'la linea de tiempo pierde el min-height:0 (no hay scroll aunque lo pida)',
      muta: A => {
        A.css = mutar(A.css,
          '  flex: 1 1 auto;\n  min-height: 0;\n  overflow-y: auto;',
          '  flex: 1 1 auto;\n  overflow-y: auto;');
      }
    },
    {
      nombre: 'la linea de tiempo deja de tomar el espacio que sobra',
      muta: A => {
        A.css = mutar(A.css,
          '.selg-det > .selg-tl {\n  flex: 1 1 auto;\n',
          '.selg-det > .selg-tl {\n');
      }
    },
    {
      nombre: 'la barra mueve el contenido al aparecer (se pierde el gutter estable)',
      muta: A => {
        A.css = mutar(A.css,
          '  overflow-x: hidden;\n  scrollbar-gutter: stable;',
          '  overflow-x: hidden;');
      }
    },
    {
      nombre: 'la linea de tiempo gana scroll horizontal',
      muta: A => {
        A.css = mutar(A.css,
          '.selg-det > .selg-tl {\n  flex: 1 1 auto;\n  min-height: 0;\n  overflow-y: auto;\n  overflow-x: hidden;',
          '.selg-det > .selg-tl {\n  flex: 1 1 auto;\n  min-height: 0;\n  overflow-y: auto;\n  overflow-x: auto;');
      }
    },
    {
      nombre: 'en el drawer angosto la tarjeta no ocupa toda la pantalla',
      muta: A => {
        A.css = mutar(A.css, '    max-height: 100vh;\n', '');
      }
    },
    {
      nombre: 'la linea de tiempo se monta FUERA del cuerpo del expediente',
      muta: A => {
        A.js = mutar(A.js,
          "'<div class=\"selg-tl\">' + this._timeline(a, eventos) + '</div>' +",
          "'</div>' + '<div class=\"selg-tl\">' + this._timeline(a, eventos) + '</div>' +");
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
      nombre: 'el CSS deja de explicar por que existe la barra',
      muta: A => {
        A.css = mutar(A.css,
          'La linea de tiempo scrollea POR DENTRO',
          'nota del modulo.');
      }
    },
    {
      nombre: 'el CSS deja de avisar que sin min-height:0 no hay scroll',
      muta: A => {
        A.css = mutar(A.css,
          'sin esto NO hay scroll',
          'sin esto da igual');
      }
    },
    {
      nombre: 'el CSS deja de decir que lo demas no se encoge',
      muta: A => {
        A.css = mutar(A.css,
          'no se encoge (la cabecera',
          'se encoge (la cabecera');
      }
    }
  ];
}

/* ═══════════════════════════════════════════════════════════════════════
   MAIN
   ═══════════════════════════════════════════════════════════════════════ */
(async function () {
  console.log('=== 📦 1224 · Selección: la línea de tiempo del expediente se desplaza ===\n');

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
  console.log('\n✅ La línea de tiempo del expediente se desplaza:');
  console.log('   · el expediente tiene tope de alto: no crece con cada etapa');
  console.log('   · la cabecera, el contacto, las acciones y la observación se ven completos');
  console.log('   · la línea de tiempo scrollea por dentro, con la barra siempre en su sitio');
})();
