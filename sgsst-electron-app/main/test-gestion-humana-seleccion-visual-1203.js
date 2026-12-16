// main/test-gestion-humana-seleccion-visual-1203.js
// 📦1203 · SELECCIÓN (Gestión Humana): los botones que salian con el marco
// gris del navegador.
//
// -- Por que este test existe --
// El owner miró la vista Selección y dijo la verdad: los "3 puntitos" (el menu
// de acciones de la fila) salian con sus items GRISES y con BORDE NEGRO, y los
// botones "Tabla" / "Tablero" salian RESALTADOS EN GRIS. Los dos rompian la
// coherencia visual con los filtros, que si son blancos con azul.
//
// La causa raiz NO era del modulo: `styles.css` NO tiene un reset global de
// `<button>`. Un boton que no declara `background` ni `border` conserva el
// cromado del navegador (el gris `buttonface` con su borde negro). Por eso cada
// modulo que usa `<button>` tiene que resetear los suyos, y por eso el arreglo
// es de CSS y no de JS.
//
// Este test mira el CSS REAL (parseandolo), el JS real del modulo y ademas
// incluye las MORDIDAS: se revierte cada arreglo y se comprueba que el test se
// CAE. Un test que no se cae no esta probando nada.
//
// Uso: node main/test-gestion-humana-seleccion-visual-1203.js

'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');
const MOD = 'modules/gestion-humana/seleccion/';

const ORIGINAL = {
  css: leer(MOD + 'index.css'),
  js: leer(MOD + 'index.js'),
  html: leer(MOD + 'index.html'),
  styles: leer('styles.css'),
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

/* ═══════════════ 1 · el parser de CSS (comments y @media) ══════════════ */
/* Extrae las reglas con su profundidad. Los comentarios se borran antes
   (si no, su texto se pega al selector) y los bloques @media se bajan
   adentro: una regla puede vivir dentro de un @media y hay que verla. */
function reglas(css, base) {
  base = base || 0;
  const limpio = String(css).replace(/\/\*[\s\S]*?\*\//g, ' ');
  const out = [];
  let i = 0;
  let head = '';
  while (i < limpio.length) {
    const c = limpio[i];
    if (c === '{') {
      const sel = head.replace(/\s+/g, ' ').trim();
      let j = i + 1;
      let d = 0;
      while (j < limpio.length) {
        if (limpio[j] === '{') d++;
        else if (limpio[j] === '}') { if (d === 0) break; d--; }
        j++;
      }
      const cuerpo = limpio.slice(i + 1, j);
      if (sel.charAt(0) === '@') {
        out.push.apply(out, reglas(cuerpo, base + 1));
      } else if (sel) {
        out.push({ sel: sel, cuerpo: cuerpo, depth: base });
      }
      head = '';
      i = j + 1;
      continue;
    }
    if (c === '}') { i++; head = ''; continue; }
    head += c;
    i++;
  }
  return out;
}

/* La regla BASE de un selector: si aparece varias veces (la base y la de un
   @media), manda la de menor profundidad. */
function cuerpoDe(rs, sel) {
  let mejor = null;
  let prof = 99;
  for (const r of rs) {
    const sels = r.sel.split(',').map(x => x.trim());
    if (sels.indexOf(sel) === -1) continue;
    if (r.depth < prof) { prof = r.depth; mejor = r.cuerpo; }
  }
  return mejor;
}

/* El balance de llaves: el parser de reglas NO ve el desbalance. Con una
   llave de mas el navegador descarta la regla que viene despues (y todo lo
   que abria despues) sin que nada lo note. */
function balanceCss(css) {
  const limpio = String(css).replace(/\/\*[\s\S]*?\*\//g, ' ');
  let depth = 0;
  let min = 0;
  let i = 0;
  let head = '';
  const prof = {};
  while (i < limpio.length) {
    const c = limpio[i];
    if (c === '{') {
      const sel = head.replace(/\s+/g, ' ').trim();
      if (sel) prof[sel] = (sel in prof) ? Math.min(prof[sel], depth) : depth;
      depth++;
      head = '';
      i++;
      continue;
    }
    if (c === '}') {
      depth--;
      if (depth < min) min = depth;
      head = '';
      i++;
      continue;
    }
    head += c;
    i++;
  }
  return { final: depth, min: min, prof: prof };
}

const limpio = c => c.replace(/\s+/g, ' ').trim();

/* ═══════════════ 2 · los checks del CSS ════════════════════════════════ */
function revisarCss(A, ok) {
  const css = A.css;
  const rs = reglas(css);
  const c = sel => cuerpoDe(rs, sel);

  /* 1. El segmentado: el boton resetea el marco del navegador. */
  const segBtn = c('.selg-seg__btn');
  ok('css: el boton del segmentado resetea el marco del navegador (appearance/background/border)',
    !!segBtn && /appearance:\s*none/.test(segBtn) &&
    /background:\s*transparent/.test(segBtn) && /(^|[;{\s])border:\s*none/.test(segBtn),
    segBtn ? limpio(segBtn).slice(0, 150) : 'no se encontro la regla');

  /* 2. La pista del segmentado: blanca, con borde de linea. */
  const seg = c('.selg-seg');
  ok('css: la pista del segmentado es blanca con borde de linea (el patron del shell)',
    !!seg && /background:\s*var\(--kair-card\)/.test(seg) &&
    /border:\s*1px solid var\(--kair-line\)/.test(seg),
    seg ? limpio(seg).slice(0, 150) : 'no se encontro la regla');

  /* 3. El boton activo: azul suave con texto azul (no blanco con sombra). */
  const segOn = c('.selg-seg__btn.is-on');
  ok('css: el boton activo del segmentado es azul suave con texto azul',
    !!segOn && /background:\s*var\(--kair-blue-soft\)/.test(segOn) &&
    /color:\s*var\(--kair-blue-text\)/.test(segOn),
    segOn ? limpio(segOn).slice(0, 150) : 'no se encontro la regla');

  /* 4. Los items del menu de 3 puntos: sin marco del navegador. */
  const item = c('.selg-menu button');
  ok('css: los items del menu de 3 puntos resetean el boton (nada de gris ni borde negro)',
    !!item && /appearance:\s*none/.test(item) &&
    /background:\s*transparent/.test(item) && /(^|[;{\s])border:\s*none/.test(item),
    item ? limpio(item).slice(0, 170) : 'no se encontro la regla');

  /* 5. Los items usan el MISMO tipo de texto que los filtros del modulo. */
  const opcion = c('.selg-dd__option');
  ok('css: los items del menu usan el mismo texto que los filtros (13px/500/--kair-text)',
    !!item && !!opcion &&
    /font-size:\s*13px/.test(item) && /font-size:\s*13px/.test(opcion) &&
    /font-weight:\s*500/.test(item) && /font-weight:\s*500/.test(opcion) &&
    /color:\s*var\(--kair-text\)/.test(item) && /color:\s*var\(--kair-text\)/.test(opcion) &&
    /text-align:\s*left/.test(item),
    item ? 'item=' + limpio(item).slice(0, 90) + ' | filtro=' + limpio(opcion || '').slice(0, 90) : 'no se encontro');

  /* 6. El hover de los items: el azul suave del sistema. */
  const itemHover = c('.selg-menu button:hover');
  ok('css: el hover de los items del menu es el azul suave del sistema',
    !!itemHover && /background:\s*var\(--kair-blue-soft\)/.test(itemHover),
    itemHover ? limpio(itemHover).slice(0, 140) : 'no se encontro la regla');

  /* 7. La accion destructiva conserva su rojo. */
  const danger = c('.selg-menu button.is-danger');
  const dangerHover = c('.selg-menu button.is-danger:hover');
  ok('css: la accion destructiva conserva su rojo (y el hover, el rojo suave)',
    !!danger && /color:\s*var\(--kair-red-text\)/.test(danger) &&
    !!dangerHover && /background:\s*var\(--kair-red-soft\)/.test(dangerHover),
    'danger=' + (danger ? limpio(danger).slice(0, 80) : 'no') +
    ' hover=' + (dangerHover ? limpio(dangerHover).slice(0, 80) : 'no'));

  /* 8. El boton de 3 puntos de la fila. */
  const row = c('.selg-rowmenu');
  ok('css: el boton de 3 puntos de la fila resetea el marco (antes gris con borde negro)',
    !!row && /appearance:\s*none/.test(row) &&
    /background:\s*transparent/.test(row) && /(^|[;{\s])border:\s*none/.test(row),
    row ? limpio(row).slice(0, 150) : 'no se encontro la regla');
  const rowHover = c('.selg-rowmenu:hover');
  ok('css: el hover del boton de la fila es el azul suave del sistema',
    !!rowHover && /background:\s*var\(--kair-blue-soft\)/.test(rowHover),
    rowHover ? limpio(rowHover).slice(0, 140) : 'no se encontro la regla');

  /* 9. La X del buscador. */
  const x = c('.selg-search__x');
  ok('css: la X del buscador resetea el marco (antes era un boton gris con borde negro)',
    !!x && /appearance:\s*none/.test(x) &&
    /background:\s*transparent/.test(x) && /(^|[;{\s])border:\s*none/.test(x),
    x ? limpio(x).slice(0, 150) : 'no se encontro la regla');

  /* 10. La sombra del menu: en el :root, porque el menu se pinta en <body>
     (fuera de .selg-wrap) y no la hereda de .selg-dd. */
  const root = c(':root');
  const menu = c('.selg-menu');
  ok('css: la sombra del menu vive en el :root (el menu se pinta en <body>, fuera del wrap)',
    !!root && /--selg-pop:\s*0 16px 40px/.test(root) &&
    !!menu && /box-shadow:\s*var\(--selg-pop\)/.test(menu),
    'root=' + (root ? limpio(root).slice(0, 90) : 'no') +
    ' menu=' + (menu ? limpio(menu).slice(0, 90) : 'no'));

  /* 11. El menu: blanco, con borde de linea (igual que el de los filtros). */
  ok('css: el menu de 3 puntos es blanco con borde de linea (como el de los filtros)',
    !!menu && /background:\s*var\(--kair-card\)/.test(menu) &&
    /border:\s*1px solid var\(--kair-line\)/.test(menu),
    menu ? limpio(menu).slice(0, 160) : 'no se encontro la regla');

  /* 12. Nada de colores literales en las reglas corregidas: todo por tokens
     (asi el tema oscuro sale solo). */
  const corregidas = ['.selg-seg', '.selg-seg__btn', '.selg-seg__btn.is-on',
    '.selg-search__x', '.selg-rowmenu', '.selg-menu', '.selg-menu button'];
  const literales = [];
  corregidas.forEach(s => {
    const cuerpo = c(s);
    if (!cuerpo) return;
    const hex = cuerpo.match(/#[0-9a-fA-F]{3,8}/g);
    if (hex) literales.push(s + ':' + hex.join(','));
  });
  ok('css: las reglas corregidas no usan colores literales (todo va por tokens)',
    literales.length === 0, literales.join(' | '));

  /* 13. El CSS tiene que estar BIEN ARMADO. */
  const bal = balanceCss(css);
  ok('css: las llaves estan balanceadas (nada de llaves huerfanas)',
    bal.final === 0 && bal.min === 0,
    'profundidad final=' + bal.final + ' minima=' + bal.min);

  /* 14. Y las reglas clave en el nivel superior. */
  const claves = ['.selg-seg', '.selg-seg__btn', '.selg-menu', '.selg-menu button',
    '.selg-rowmenu', '.selg-search__x'];
  const anidadas = claves.filter(x => bal.prof[x] !== 0);
  ok('css: las reglas clave estan en el nivel superior (no dentro de un bloque roto)',
    anidadas.length === 0,
    'mal=' + anidadas.join(',') + ' prof=' +
    claves.map(x => x + ':' + bal.prof[x]).join(' '));

  /* 15. El reset es de los botones DEL MODULO, no de los de toda la app. */
  const conButton = [];
  rs.forEach(r => r.sel.split(',').forEach(s => {
    const t = s.trim();
    if (t.indexOf('button') !== -1 && t.indexOf('.selg-') === -1) conButton.push(t);
  }));
  ok('css: el modulo NO resetea <button> de toda la app (el reset es solo de los suyos)',
    conButton.length === 0, conButton.slice(0, 6).join(' | '));

  /* 16. LA CAUSA RAIZ: styles.css no tiene un reset global de <button>.
     Si algum dia lo anaden, este check avisa (y hay que volver a pensar el
     reset del modulo). */
  const rsStyles = reglas(A.styles);
  const resetGlobal = rsStyles.filter(r => r.sel.split(',').some(s =>
    /(^|[\s>+~])button(\s*[:,]|$)/.test(s.trim())));
  ok('causa raiz: styles.css NO tiene un reset global de <button> (por eso el modulo resetea los suyos)',
    resetGlobal.length === 0,
    'reset global=' + resetGlobal.map(r => r.sel).slice(0, 4).join(','));
}

/* ═══════════════ 3 · el modulo real (markup) ═══════════════════════════ */
function revisarModulo(A, ok) {
  const js = A.js;

  ok('modulo: el menu de 3 puntos se arma con <button> (no con <div> ni <li>)',
    js.indexOf('<button type="button" data-menu="ver">Ver expediente</button>') !== -1 &&
    js.indexOf("menu.className = 'selg-menu'") !== -1, '');

  ok('modulo: el menu de 3 puntos se pinta en <body> (fuera del wrap, como el de los filtros)',
    /document\.body\.appendChild\(menu\)/.test(js), '');

  ok('modulo: el segmentado marca el boton activo con la clase is-on y aria-selected',
    js.indexOf('class="selg-seg__btn is-on"') !== -1 &&
    js.indexOf('aria-selected="true"') !== -1, '');

  ok('modulo: el menu trae la accion destructiva marcada con is-danger',
    js.indexOf('data-menu="eliminar" class="is-danger"') !== -1, '');
}

/* ═══════════════ 4 · los SELLOS ═══════════════════════════════════════ */
function revisarSellos(A, ok) {
  const h = A.shell;
  const ronda = 'GH-20261216-sel1210';
  ok('sellos: el CSS del modulo lleva el sello de la ronda',
    h.indexOf('modules/gestion-humana/seleccion/index.css?v=' + ronda) !== -1 &&
    h.indexOf('seleccion/index.css?v=GH-20261209-sel1177') === -1, '');
  ok('sellos: el JS y el HTML de la vista comparten el sello de la ronda (la convencion de la vista)',
    h.indexOf('modules/gestion-humana/seleccion/index.js?v=' + ronda) !== -1 &&
    A.js.indexOf('modules/gestion-humana/seleccion/index.html?v=' + ronda) !== -1 &&
    h.indexOf('seleccion/index.js?v=GH-20261209-sel1177') === -1 &&
    A.js.indexOf('seleccion/index.html?v=GH-20261209-sel1177') === -1, '');
}

/* ═══════════════ 5 · evaluar ═══════════════════════════════════════════ */
async function evaluar(A) {
  const rojos = [];
  let total = 0;
  const ok = (msg, cond, detalle) => {
    total++;
    if (!cond) rojos.push(msg + (detalle ? '  [' + detalle + ']' : ''));
  };
  try {
    revisarCss(A, ok);
    revisarModulo(A, ok);
    revisarSellos(A, ok);
  } catch (e) {
    rojos.push('EXCEPCION: ' + (e && e.message ? e.message : String(e)));
  }
  return { total: total, rojos: rojos };
}

/* ═══════════════ 6 · las MORDIDAS ══════════════════════════════════════ */
function construirMordidas() {
  return [
    {
      nombre: 'el boton del segmentado vuelve a conservar el marco del navegador',
      muta: A => {
        A.css = mutar(A.css, `  appearance: none;
  background: transparent;
  border: none;
  border-radius: 8px;
  font-family: inherit;
  font-size: 12.5px;`, `  border-radius: 8px;
  font-family: inherit;
  font-size: 12.5px;`);
      }
    },
    {
      nombre: 'la pista del segmentado vuelve a no ser blanca',
      muta: A => {
        A.css = mutar(A.css, `.selg-seg {
  display: inline-flex;
  padding: 3px;
  gap: 2px;
  background: var(--kair-card);
  border: 1px solid var(--kair-line);`, `.selg-seg {
  display: inline-flex;
  padding: 3px;
  gap: 2px;
  border: 1px solid var(--kair-line);`);
      }
    },
    {
      nombre: 'el boton activo del segmentado vuelve a gris',
      muta: A => {
        A.css = mutar(A.css, `.selg-seg__btn.is-on {
  background: var(--kair-blue-soft);
  color: var(--kair-blue-text);
}`, `.selg-seg__btn.is-on {
  background: #e9eef5;
  color: var(--kair-text-2);
}`);
      }
    },
    {
      nombre: 'los items del menu vuelven a tener el marco del navegador',
      muta: A => {
        A.css = mutar(A.css, `.selg-menu button {
  display: block;
  width: 100%;
  padding: 7px 9px;
  appearance: none;
  background: transparent;
  border: none;`, `.selg-menu button {
  display: block;
  width: 100%;
  padding: 7px 9px;`);
      }
    },
    {
      nombre: 'los items del menu vuelven a grises, con borde negro',
      muta: A => {
        A.css = mutar(A.css, `  appearance: none;
  background: transparent;
  border: none;
  border-radius: 8px;
  text-align: left;`, `  background: #f0f0f0;
  border: 1px solid #000;
  border-radius: 8px;
  text-align: left;`);
      }
    },
    {
      nombre: 'el hover de los items vuelve a gris',
      muta: A => {
        A.css = mutar(A.css, '.selg-menu button:hover { background: var(--kair-blue-soft); }',
          '.selg-menu button:hover { background: #eee; }');
      }
    },
    {
      nombre: 'la accion destructiva pierde su rojo',
      muta: A => {
        A.css = mutar(A.css, '.selg-menu button.is-danger { color: var(--kair-red-text); }',
          '.selg-menu button.is-danger { color: var(--kair-text); }');
      }
    },
    {
      nombre: 'la accion destructiva pierde el rojo suave del hover',
      muta: A => {
        A.css = mutar(A.css, '.selg-menu button.is-danger:hover { background: var(--kair-red-soft); }',
          '.selg-menu button.is-danger:hover { background: var(--kair-blue-soft); }');
      }
    },
    {
      nombre: 'el boton de 3 puntos de la fila vuelve a tener marco',
      muta: A => {
        A.css = mutar(A.css, `.selg-rowmenu {
  width: 30px;
  height: 30px;
  appearance: none;
  background: transparent;
  border: none;`, `.selg-rowmenu {
  width: 30px;
  height: 30px;
  background: #f0f0f0;
  border: 1px solid #000;`);
      }
    },
    {
      nombre: 'la X del buscador vuelve a ser un boton gris con borde negro',
      muta: A => {
        A.css = mutar(A.css, `.selg-search__x {
  width: 20px;
  height: 20px;
  appearance: none;
  background: transparent;
  border: none;`, `.selg-search__x {
  width: 20px;
  height: 20px;
  background: #f0f0f0;
  border: 1px solid #000;`);
      }
    },
    {
      nombre: 'la sombra del menu vuelve a quedar fuera del :root',
      muta: A => {
        A.css = mutar(A.css, '  --selg-pop: 0 16px 40px rgba(20, 33, 61, .16);\n}', '}');
      }
    },
    {
      nombre: 'el menu vuelve a no ser blanco (color literal)',
      muta: A => {
        A.css = mutar(A.css, `.selg-menu {
  position: fixed;
  z-index: 9999;
  min-width: 170px;
  padding: 6px;
  background: var(--kair-card);`, `.selg-menu {
  position: fixed;
  z-index: 9999;
  min-width: 170px;
  padding: 6px;
  background: #ffffff;`);
      }
    },
    {
      nombre: 'el CSS vuelve a tener una llave huerfana (el navegador descarta las reglas siguientes)',
      muta: A => {
        A.css = mutar(A.css, `.selg-menu {
  position: fixed;`, `}
.selg-menu {
  position: fixed;`);
      }
    },
    {
      nombre: 'el modulo vuelve a resetear el <button> de toda la app',
      muta: A => {
        A.css = mutar(A.css, '\n.selg-foot {', '\nbutton { background: #fff; }\n.selg-foot {');
      }
    },
    {
      nombre: 'styles.css gana un reset global de <button> (la causa raiz cambia)',
      muta: A => {
        A.styles = mutar(A.styles, '\n.kair-auth-button {', '\nbutton { appearance: none; }\n.kair-auth-button {');
      }
    },
    {
      nombre: 'los sellos vuelven al de la ronda anterior',
      muta: A => {
        A.shell = mutar(A.shell, 'seleccion/index.css?v=GH-20261216-sel1210',
          'seleccion/index.css?v=GH-20261209-sel1177');
      }
    },
    {
      nombre: 'el JS de la vista se queda con el sello viejo (el navegador sirve el cache)',
      muta: A => {
        A.shell = mutar(A.shell, 'seleccion/index.js?v=GH-20261216-sel1210',
          'seleccion/index.js?v=GH-20261209-sel1177');
      }
    },
    {
      nombre: 'la vista se sigue pidiendo con el sello viejo',
      muta: A => {
        A.js = mutar(A.js, 'seleccion/index.html?v=GH-20261216-sel1210',
          'seleccion/index.html?v=GH-20261209-sel1177');
      }
    }
  ];
}

/* ═══════════════ 7 · correr ═════════════════════════════════════════════ */
(async function () {
  console.log('=== 📦1203 · Selección: los botones con el marco del navegador, probados ===\n');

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

  console.log('\n✅ Los botones de la vista Selección quedan probados:');
  console.log('   · el segmentado Tabla/Tablero es blanco con el activo en azul suave');
  console.log('   · los items del menu de 3 puntos son los mismos que los de los filtros');
  console.log('   · el boton de la fila y la X del buscador no conservan el marco del navegador');
  console.log('   · la accion destructiva conserva su rojo');
  console.log('   · nada de colores literales: todo sale por tokens (tema oscuro incluido)');
  console.log('   · y el reset es del modulo, no de los <button> de toda la app');
  process.exit(0);
})();
