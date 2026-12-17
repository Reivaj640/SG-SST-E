// main/test-gestion-humana-seleccion-filas-1209.js
// 📦1209 · SELECCIÓN: sin barra de desplazamiento externa y 8 filas exactas.
//
// -- Por que este test existe --
// El owner, con la tabla llena, dijo: "la barra de dezplazamiento externa que
// emcpeza desde la card del indicador no la quiero, solo deja la barra de
// dezplazamiento que tenemos en la tabla" y "la tabla muestra 9 lineas o
// filas, haz que muestre 8 lineas con informacion para que se pueda
// visualziar siempre la fila con informacion de abajo".
//
// La medicion (maqueta con el CSS real de la app) encontro TRES cosas que
// empujaban el pie (conteo + paginacion) fuera de la pantalla:
//   1) el wrapper del modulo (.selg-wrap) tenia su propia barra de scroll,
//   2) los tres estados vacios (vacio, sin resultados y error) tenian
//      display:flex y el atributo hidden NO les ganaba: ocupaban 168 px de
//      pantalla aunque estuvieran "ocultos",
//   3) la celda del celular repetia la regla del expediente (flex-wrap y un
//      margin-top): se partia en tres lineas y la fila crecia a 103 px.
//
// El arreglo: el modulo es una COLUMNA FLEX (la tabla toma el espacio que
// sobra y el pie nunca se encoge), la tabla tiene tope de 8 FILAS EXACTAS
// (una fila = --selg-fila-h, la cabecera = --selg-cab-h) y el wrapper se
// desplaza con la rueda pero SIN barra.
//
// Las MORDIDAS son mutaciones del codigo que tienen que hacer caer el test:
// si una mordida no muerde, el test no esta probando lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-filas-1209.js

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

/* ═══════════════════════════════════════════════════════════════════════
   1 · EL WRAPPER (sin barra externa, pero se sigue desplazando)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarWrapper(A, ok) {
  const w = regla(A.css, '.selg-wrap');
  ok('wrapper: el modulo sigue pudiendo desplazarse (overflow-y:auto)',
    /overflow-y:\s*auto/.test(w), w.replace(/\s+/g, ' ').slice(0, 110));
  ok('wrapper: la barra EXTERNA no se ve (scrollbar-width:none)',
    /scrollbar-width:\s*none/.test(A.css), '');
  ok('wrapper: la barra EXTERNA tampoco se ve en Chromium (webkit, display:none)',
    /\.selg-wrap::-webkit-scrollbar\s*\{[^}]*display:\s*none/.test(A.css), '');
  ok('wrapper: el scroll horizontal sigue siendo de la tabla (overflow-x:hidden)',
    /overflow-x:\s*hidden/.test(w), w.replace(/\s+/g, ' ').slice(0, 110));
  ok('wrapper: el modulo es una COLUMNA FLEX (la tabla toma el espacio que sobra)',
    /display:\s*flex/.test(w) && /flex-direction:\s*column/.test(w),
    w.replace(/\s+/g, ' ').slice(0, 110));
  ok('wrapper: la columna flex puede encogerse (min-height:0)',
    /min-height:\s*0/.test(w), w.replace(/\s+/g, ' ').slice(0, 110));
}

/* ═══════════════════════════════════════════════════════════════════════
   2 · EL PANEL Y EL PIE (el pie nunca se encoge)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarPanel(A, ok) {
  const p = regla(A.css, '.selg-panel');
  ok('panel: el panel de la tabla es una columna flex',
    /display:\s*flex/.test(p) && /flex-direction:\s*column/.test(p),
    p.replace(/\s+/g, ' ').slice(0, 110));
  ok('panel: el panel toma el espacio que sobra y puede encogerse',
    /flex:\s*1 1 auto/.test(p) && /min-height:\s*0/.test(p),
    p.replace(/\s+/g, ' ').slice(0, 110));
  ok('panel: el atributo hidden le gana al display:flex (el tablero no se ve con la tabla)',
    /\.selg-panel\[hidden\]\s*\{\s*display:\s*none/.test(A.css), '');

  const f = regla(A.css, '.selg-foot');
  ok('pie: el pie (conteo + paginacion) nunca se encoge (flex:0 0 auto)',
    /flex:\s*0 0 auto/.test(f), f.replace(/\s+/g, ' ').slice(0, 110));
}

/* ═══════════════════════════════════════════════════════════════════════
   3 · LA TABLA (8 filas exactas)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarTabla(A, ok) {
  const t = regla(A.css, '.selg-tablewrap');
  ok('tabla: el tope son 8 filas exactas (--selg-filas:8)',
    /--selg-filas:\s*8/.test(t), t.replace(/\s+/g, ' ').slice(0, 110));
  ok('tabla: el alto se calcula con la cabecera y las filas (max-height con calc)',
    /max-height:\s*calc\(/.test(t) && /var\(--selg-fila-h\)/.test(t) &&
    /var\(--selg-cab-h\)/.test(t) && /var\(--selg-filas\)/.test(t),
    t.replace(/\s+/g, ' ').slice(0, 110));
  ok('tabla: la fila y la cabecera tienen su medida propia (--selg-fila-h y --selg-cab-h)',
    /--selg-fila-h:\s*\d+px/.test(t) && /--selg-cab-h:\s*\d+px/.test(t),
    t.replace(/\s+/g, ' ').slice(0, 110));
  ok('tabla: la tabla se achica si la ventana es baja (flex:1 1 auto + min-height:0)',
    /flex:\s*1 1 auto/.test(t) && /min-height:\s*0/.test(t),
    t.replace(/\s+/g, ' ').slice(0, 110));
  ok('tabla: la tabla scrollea por dentro (overflow-y:auto) y el scrollbar es estable',
    /overflow-y:\s*auto/.test(t) && /scrollbar-gutter:\s*stable/.test(t),
    t.replace(/\s+/g, ' ').slice(0, 110));
  ok('tabla: las filas miden todas lo mismo (height:var(--selg-fila-h))',
    /\.selg-table tbody td\s*\{[^}]*height:\s*var\(--selg-fila-h\)/.test(A.css), '');
}

/* ═══════════════════════════════════════════════════════════════════════
   4 · LA FILA (una linea por fila)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarFila(A, ok) {
  const n = regla(A.css, '.selg-asp__n');
  ok('fila: el nombre va en UNA linea (white-space:nowrap)',
    /white-space:\s*nowrap/.test(n), n.replace(/\s+/g, ' ').slice(0, 110));
  ok('fila: si el nombre no cabe sale con "…" (overflow hidden + text-overflow)',
    /overflow:\s*hidden/.test(n) && /text-overflow:\s*ellipsis/.test(n),
    n.replace(/\s+/g, ' ').slice(0, 110));
  ok('fila: la celda del celular de la TABLA no se parte en lineas',
    /\.selg-table \.selg-contact\s*\{[^}]*flex-wrap:\s*nowrap/.test(A.css), '');
  ok('fila: la celda del celular de la TABLA no arrastra el margin del expediente',
    /\.selg-table \.selg-contact\s*\{[^}]*margin-top:\s*0/.test(A.css), '');
  ok('fila: el aire vertical de la celda es de 8 px (la fila mide una linea)',
    /\.selg-table td\s*\{[^}]*padding:\s*var\(--selg-sp-2\)\s+var\(--selg-sp-4\)/.test(A.css), '');
}

/* ═══════════════════════════════════════════════════════════════════════
   5 · LOS ESTADOS VACIOS (hidden = no ocupa espacio)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarEstados(A, ok) {
  ok('estados: el atributo hidden le gana al display:flex de los estados vacios',
    /\.selg-estado\[hidden\]\s*\{\s*display:\s*none/.test(A.css), '');
  ok('estados: los tres estados de la vista usan la clase .selg-estado',
    (A.vista.match(/class="selg-estado/g) || []).length === 3,
    String((A.vista.match(/class="selg-estado/g) || []).length));
  ok('estados: los tres estados arrancan ocultos (hidden en el HTML)',
    (A.vista.match(/class="selg-estado[^"]*" id="selg-[a-z]+" hidden/g) || []).length === 3,
    String((A.vista.match(/id="selg-[a-z]+" hidden/g) || []).length));
}

/* ═══════════════════════════════════════════════════════════════════════
   6 · LOS SELLOS (los tres activos de la vista, el mismo sello)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarSellos(A, ok) {
  const sello = 'GH-20261217-sel1213';
  ok('sellos: los tres activos de la vista comparten el sello de la ronda',
    A.shell.indexOf('seleccion/index.css?v=' + sello) !== -1 &&
    A.shell.indexOf('seleccion/index.js?v=' + sello) !== -1 &&
    A.js.indexOf('seleccion/index.html?v=' + sello) !== -1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   7 · LA DOCUMENTACION (el codigo explica por que existe)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarDocumentacion(A, ok) {
  ok('modulo: el CSS explica las 8 filas y la barra que no se quiere (📦1209)',
    (A.css.match(/📦1209/g) || []).length >= 6,
    String((A.css.match(/📦1209/g) || []).length));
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
    revisarWrapper(A, ok);
    revisarPanel(A, ok);
    revisarTabla(A, ok);
    revisarFila(A, ok);
    revisarEstados(A, ok);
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
      nombre: 'la barra externa vuelve (scrollbar-width:thin)',
      muta: A => {
        A.css = mutar(A.css, '.selg-wrap { scrollbar-width: none; }',
          '.selg-wrap { scrollbar-width: thin; }');
      }
    },
    {
      nombre: 'la barra externa vuelve en Chromium (webkit)',
      muta: A => {
        A.css = mutar(A.css,
          '.selg-wrap::-webkit-scrollbar { width: 0; height: 0; display: none; }',
          '.selg-wrap::-webkit-scrollbar { width: 10px; }');
      }
    },
    {
      nombre: 'el modulo deja de ser una columna flex',
      muta: A => {
        A.css = mutar(A.css,
          '  display: flex;\n  flex-direction: column;\n  overflow-y: auto;',
          '  overflow-y: auto;');
      }
    },
    {
      nombre: 'el panelhidden vuelve a verse con la tabla',
      muta: A => {
        A.css = mutar(A.css, '.selg-panel[hidden] { display: none; }', '/* sin regla */');
      }
    },
    {
      nombre: 'el pie puede encogerse (se va de la pantalla)',
      muta: A => {
        A.css = mutar(A.css,
          '  flex: 0 0 auto;\n  margin-top: var(--selg-sp-4);',
          '  margin-top: var(--selg-sp-4);');
      }
    },
    {
      nombre: 'la tabla muestra 9 filas en vez de 8',
      muta: A => {
        A.css = mutar(A.css, '  --selg-filas: 8;', '  --selg-filas: 9;');
      }
    },
    {
      nombre: 'el alto de la tabla deja de calcularse con las filas',
      muta: A => {
        A.css = mutar(A.css,
          '  max-height: calc(var(--selg-cab-h) + (var(--selg-fila-h) * var(--selg-filas)) + 2px);',
          '  max-height: 451px;');
      }
    },
    {
      nombre: 'las filas dejan de medir lo mismo',
      muta: A => {
        A.css = mutar(A.css,
          '.selg-table tbody td { height: var(--selg-fila-h); }',
          '.selg-table tbody td { /* sin alto fijo */ }');
      }
    },
    {
      nombre: 'el nombre vuelve a partirse en dos lineas',
      muta: A => {
        A.css = mutar(A.css,
          '  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;',
          '  white-space: normal;');
      }
    },
    {
      nombre: 'la celda del celular vuelve a partirse en lineas',
      muta: A => {
        A.css = mutar(A.css,
          '.selg-table .selg-contact { flex-wrap: nowrap; margin-top: 0; }',
          '/* sin regla */');
      }
    },
    {
      nombre: 'los estados vacios vuelven a ocupar 168 px',
      muta: A => {
        A.css = mutar(A.css, '.selg-estado[hidden] { display: none; }', '/* sin regla */');
      }
    },
    {
      nombre: 'el sello de la vista se queda viejo',
      muta: A => {
        A.shell = mutar(A.shell, 'seleccion/index.css?v=GH-20261217-sel1213',
          'seleccion/index.css?v=GH-20261216-sel1208');
      }
    }
  ];
}

/* ═══════════════════════════════════════════════════════════════════════
   MAIN
   ═══════════════════════════════════════════════════════════════════════ */
(async function () {
  console.log('=== 📦 1209 · Selección: 8 filas exactas y sin barra externa ===\n');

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
  console.log('\n✅ La tabla muestra 8 filas y la barra de la tabla es la unica:');
  console.log('   · el wrapper se desplaza con la rueda pero SIN barra');
  console.log('   · el modulo es una columna flex: la tabla toma lo que sobra');
  console.log('   · el tope son 8 filas exactas (fila y cabecera con su medida)');
  console.log('   · el pie con el conteo y la paginacion queda SIEMPRE a la vista');
})();
