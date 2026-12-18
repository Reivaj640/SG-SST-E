// main/test-gestion-humana-seleccion-archivo-1205.js
// 📦1205 · SELECCIÓN: el botón de "Seleccionar archivo" del modal de
// importación, que salía con el marco gris del sistema operativo.
//
// -- Por que este test existe --
// El owner, probando la app, abrió el modal "Importar CSV de la hoja mensual"
// y señaló el botón "Seleccionar archivo": salía gris, con borde negro y con la
// tipografía del sistema (Arial), rompiendo la coherencia con el resto del
// modal. Es la MISMA familia del 📦1203 (los "3 puntitos" y el segmentado
// Tabla/Tablero): un control que no declara su aspecto conserva el cromado del
// navegador.
//
// El input de archivo es NATIVO a propósito (es el que abre el diálogo de
// archivos del sistema), pero su botón se puede pintar con
// `::file-selector-button`: ahí va el patrón del botón fantasma del módulo
// (`.selg-btn--ghost`): blanco, borde de línea y hover azul.
//
// Uso: node main/test-gestion-humana-seleccion-archivo-1205.js

'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');
const MOD = 'modules/gestion-humana/seleccion/';

const ORIGINAL = {
  js: leer(MOD + 'index.js'),
  css: leer(MOD + 'index.css'),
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

/* ── reglas del css ───────────────────────────────────────────────────── */
function reglas(css) {
  const limpio = String(css).replace(/\/\*[\s\S]*?\*\//g, ' ');
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(limpio))) {
    const sel = m[1].replace(/\s+/g, ' ').trim();
    if (sel) out.push({ sel: sel, cuerpo: m[2] });
  }
  return out;
}
const limpio = c => c.replace(/\s+/g, ' ').trim();

/* ═══════════════ 1 · el markup ═════════════════════════════════════════ */
function revisarMarkup(A, ok) {
  const js = A.js;

  ok('markup: el input de archivo del modal de importacion toma la clase del modulo',
    js.indexOf('<input type="file" id="selg-imp-archivo" class="selg-file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" />') !== -1,
    '');

  ok('markup: el input de archivo sigue siendo NATIVO (es el que abre el dialogo del sistema)',
    js.indexOf('<input type="file" id="selg-imp-archivo" class="selg-file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" />') !== -1 &&
    js.indexOf('selg-imp-archivo" class="selg-file"') !== -1, '');

  ok('markup: el input de archivo NO se esconde (el usuario tiene que verlo)',
    js.indexOf('id="selg-imp-archivo" class="selg-file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" />') !== -1 &&
    js.indexOf('id="selg-imp-archivo" class="selg-file" accept=".csv,text/csv" hidden') === -1, '');

  ok('markup: el modal de importacion sigue siendo el que se llama por el boton del toolbar',
    js.indexOf('id="selg-importar"') !== -1 &&
    js.indexOf("importar.onclick = function () { self._modalImportar(); };") !== -1, '');
}

/* ═══════════════ 2 · el css ════════════════════════════════════════════ */
function revisarCss(A, ok) {
  const rs = reglas(A.css);
  const cuerpoDe = sel => {
    for (const r of rs) {
      if (r.sel.split(',').map(x => x.trim()).indexOf(sel) !== -1) return r.cuerpo;
    }
    return null;
  };

  const input = cuerpoDe('.selg-file');
  const boton = cuerpoDe('.selg-file::file-selector-button');
  const hover = cuerpoDe('.selg-file::file-selector-button:hover');

  ok('css: el input de archivo toma la tipografia de la app (no la del sistema)',
    !!input && /font-family:\s*inherit/.test(input) && /font-size:\s*13px/.test(input),
    input ? limpio(input).slice(0, 140) : 'no se encontro la regla');

  ok('css: el boton del input resetea el marco del sistema (appearance/background/border)',
    !!boton && /appearance:\s*none/.test(boton) &&
    /background:\s*var\(--kair-card\)/.test(boton) &&
    /border:\s*1px solid var\(--kair-line\)/.test(boton),
    boton ? limpio(boton).slice(0, 200) : 'no se encontro la regla');

  ok('css: el boton del input usa el texto y el radio del sistema',
    !!boton && /color:\s*var\(--kair-text-2\)/.test(boton) &&
    /border-radius:\s*var\(--kair-radius-control\)/.test(boton) &&
    /font-family:\s*inherit/.test(boton),
    boton ? limpio(boton).slice(0, 200) : 'no se encontro la regla');

  ok('css: el hover del boton del input es el azul del sistema',
    !!hover && /background:\s*var\(--kair-blue-soft\)/.test(hover) &&
    /border-color:\s*var\(--kair-blue\)/.test(hover) &&
    /color:\s*var\(--kair-blue-text\)/.test(hover),
    hover ? limpio(hover).slice(0, 160) : 'no se encontro la regla');

  /* la paridad con el boton fantasma del modulo */
  const fantasma = cuerpoDe('.selg-btn--ghost');
  ok('css: el boton del input es el MISMO patron que el boton fantasma del modulo',
    !!boton && !!fantasma &&
    /background:\s*var\(--kair-card\)/.test(boton) && /background:\s*var\(--kair-card\)/.test(fantasma) &&
    /border:\s*1px solid var\(--kair-line\)/.test(boton) && /border:\s*1px solid var\(--kair-line\)/.test(fantasma) &&
    /color:\s*var\(--kair-text-2\)/.test(boton) && /color:\s*var\(--kair-text-2\)/.test(fantasma),
    'boton=' + (boton ? limpio(boton).slice(0, 110) : 'no') +
    ' fantasma=' + (fantasma ? limpio(fantasma).slice(0, 110) : 'no'));

  /* nada de colores literales en las reglas nuevas */
  const hex = [];
  ['.selg-file', '.selg-file::file-selector-button', '.selg-file::file-selector-button:hover']
    .forEach(s => {
      const c = cuerpoDe(s);
      if (!c) return;
      const h = c.match(/#[0-9a-fA-F]{3,8}/g);
      if (h) hex.push(s + ':' + h.join(','));
    });
  ok('css: las reglas del input no usan colores literales (todo va por tokens)',
    hex.length === 0, hex.join(' | '));

  /* el css sigue bien armado */
  const limpioCss = String(A.css).replace(/\/\*[\s\S]*?\*\//g, ' ');
  let depth = 0;
  let min = 0;
  for (const c of limpioCss) {
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth < min) min = depth; }
  }
  ok('css: las llaves estan balanceadas (nada de llaves huerfanas)',
    depth === 0 && min === 0, 'profundidad final=' + depth + ' minima=' + min);
}

/* ═══════════════ 3 · los SELLOS ════════════════════════════════════════ */
function revisarSellos(A, ok) {
  const sello = 'GH-20261218-sel1225';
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
    revisarMarkup(A, ok);
    revisarCss(A, ok);
    revisarSellos(A, ok);
  } catch (e) {
    rojos.push('EXCEPCION: ' + (e && e.message ? e.message : String(e)));
  }
  return { total: total, rojos: rojos };
}

/* ═══════════════ 5 · las MORDIDAS ══════════════════════════════════════ */
function construirMordidas() {
  return [
    {
      nombre: 'el input de archivo vuelve a no tener clase (vuelve el marco del sistema)',
      muta: A => {
        A.js = mutar(A.js,
          '<input type="file" id="selg-imp-archivo" class="selg-file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" />',
          '<input type="file" id="selg-imp-archivo" accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" />');
      }
    },
    {
      nombre: 'el boton del input vuelve a ser el del sistema (sin appearance/background)',
      muta: A => {
        A.css = mutar(A.css,
          `.selg-file::file-selector-button {
  appearance: none;
  margin: 0 10px 0 0;
  padding: 8px 12px;
  background: var(--kair-card);`,
          `.selg-file::file-selector-button {
  margin: 0 10px 0 0;
  padding: 8px 12px;`);
      }
    },
    {
      nombre: 'el boton del input pierde el hover azul',
      muta: A => {
        A.css = mutar(A.css,
          `.selg-file::file-selector-button:hover {
  background: var(--kair-blue-soft);
  border-color: var(--kair-blue);
  color: var(--kair-blue-text);
}`, `.selg-file::file-selector-button:hover { border-color: var(--kair-blue); }`);
      }
    },
    {
      nombre: 'el boton del input vuelve a un color literal (el tema oscuro se rompe)',
      muta: A => {
        A.css = mutar(A.css, '.selg-file::file-selector-button {\n  appearance: none;\n  margin: 0 10px 0 0;\n  padding: 8px 12px;\n  background: var(--kair-card);\n  border: 1px solid var(--kair-line);',
          '.selg-file::file-selector-button {\n  appearance: none;\n  margin: 0 10px 0 0;\n  padding: 8px 12px;\n  background: #ffffff;\n  border: 1px solid #e8ebee;');
      }
    },
    {
      nombre: 'el input del archivo vuelve a la tipografia del sistema',
      muta: A => {
        A.css = mutar(A.css, `.selg-file {
  display: block;
  width: 100%;
  font-family: inherit;`, `.selg-file {
  display: block;
  width: 100%;`);
      }
    },
    {
      nombre: 'el sello de la vista se queda viejo',
      muta: A => {
        A.shell = mutar(A.shell, 'seleccion/index.css?v=GH-20261218-sel1225',
          'seleccion/index.css?v=GH-20261216-sel1204');
      }
    }
  ];
}

/* ═══════════════ 6 · correr ═════════════════════════════════════════════ */
(async function () {
  console.log('=== 📦1205 · Selección: el botón de "Seleccionar archivo", probado ===\n');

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

  console.log('\n✅ El botón de "Seleccionar archivo" queda probado:');
  console.log('   · el input sigue siendo nativo (abre el diálogo del sistema)');
  console.log('   · su botón es el mismo patrón fantasma que el resto del módulo');
  console.log('   · con la tipografía de la app, el borde de línea y el hover azul');
  console.log('   · y todo por tokens, para que el tema oscuro salga solo');
  process.exit(0);
})();
