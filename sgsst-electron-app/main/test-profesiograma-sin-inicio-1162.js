/* ============================================================
 * K+AIR · Test propio — 3.1.3 Perfil de Cargo y Profesiograma SIN portada (📦1162)
 * ============================================================
 * El owner miró el submódulo 3.1.3 y dijo que la sección "Inicio" está de más:
 * no es funcional porque no concluye para la toma de decisiones. Era una portada
 * con un hero, una franja de 6 KPIs y 6 tarjetas que solo repetían las 6 pestañas
 * que ya están en la barra de pestañas de arriba.
 *
 * Este test comprueba, sobre el código REAL del módulo:
 *
 *   A. El HTML ya no tiene la portada: ni pestaña "Inicio", ni #view-home, ni
 *      #kpi-strip, ni #hero-cta-matriz, ni la rejilla de tarjetas. 📦1168 · Quedan
 *      2 pestañas (Matriz y Perfiles de Cargo) y la Matriz queda activa.
 *   B. El JS abre directo en la Matriz: state.view = 'matriz', el mapa de
 *      etiquetas ya no tiene la portada, no queda renderKpis() ni state.kpis,
 *      y loadKpis() solo llena el badge de cargos — que es donde sigue viendo
 *      ese número (📦1168: las otras pestañas y sus badges se fueron).
 *   C. Los sellos de cache-bust: los tres sitios (viewer.html, component.js,
 *      index.html) llevan el MISMO token y no queda ninguno viejo colgado.
 *      📦1168 · El token NO se fija como literal en ningun test: se lee del
 *      visor (PROMPT.md, trampa 28), asi el cache-bust puede subir en cada
 *      ronda sin romper estos tests.
 *   D. Lo que NO se rompió: el explorer (que se entra por su pestaña, no por una
 *      tarjeta), el iframe del componente y los 3 botones de la cabecera.
 *      📦1168 · Las secciones quitadas (pruebas, recomendaciones, vacunacion y
 *      alturas) NO deben quedar: ni su pestaña, ni su vista, ni su codigo.
 *   E. MORDIDAS: 17 mutaciones sobre el código real; cada una tiene que poner
 *      el test en rojo. Las mutaciones se hacen EN MEMORIA (una copia): el
 *      archivo del repo no se toca.
 *
 * Correr con: node main/test-profesiograma-sin-inicio-1162.js
 * ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'modules', 'gestion-salud', 'perfiles-cargo-profesiograma');
const F_HTML = path.join(DIR, 'perfiles-cargo-profesiograma-viewer.html');
const F_JS = path.join(DIR, 'perfiles-cargo-profesiograma-viewer.js');
const F_COMP = path.join(DIR, 'perfiles-cargo-profesiograma-component.js');
const F_INDEX = path.join(ROOT, 'index.html');
const F_TEST_MOD = path.join(ROOT, 'tests', 'profesiograma', 'test-premium-v2.js');
const F_TEST_1167 = path.join(ROOT, 'main', 'test-matriz-ipr-compacta-1167.js');
const F_TEST_1168 = path.join(ROOT, 'main', 'test-profesiograma-solo-matriz-1168.js');

/* ── 📦1168 · El sello de cache-bust, sin literales (PROMPT.md, trampa 28) ──
   Un check que fija el `?v=` literal se rompe en el proximo bumpeo y su
   mutacion queda vacia sin avisar. El sello se LEE del visor y lo que se
   comprueba es que los 3 sitios lleven el MISMO, que no quede ninguno viejo
   colgado, que no retroceda al minimo que dejo este paquete y que ningun test
   del 3.1.3 lo fije como literal (todos lo derivan). */
const SELLO_MIN = [20261204, 2];   // [AAAAMMDD, vN] · lo que dejo este paquete
const SELLO_MUERTO = 'PCP-20261207-v0-sello-muerto';  // no existe: ancla de la mordida

function selloDe(texto) {
  const m = /perfiles-cargo-profesiograma-[a-z-]+\.(?:js|html)\?v=([^"'&\s]+)/.exec(texto);
  return m ? m[1] : '';
}
function tokensDe(texto) {
  return [...new Set(texto.match(/PCP-[A-Za-z0-9-]+/g) || [])];
}
function ordenDeSello(s) {
  const m = /^PCP-(\d{8})(?:-v(\d+))?/.exec(s || '');
  return m ? [parseInt(m[1], 10), m[2] ? parseInt(m[2], 10) : 0] : null;
}
function noRetrocede(actual, minimo) {
  const a = ordenDeSello(actual);
  if (!a) return false;
  return a[0] > minimo[0] || (a[0] === minimo[0] && a[1] >= minimo[1]);
}
function fijaVigente(texto, sello) {
  const num = ordenDeSello(sello);
  if (!num) return false;
  return tokensDe(texto).some(function (t) {
    const o = ordenDeSello(t);
    return o && (o[0] > num[0] || (o[0] === num[0] && o[1] >= num[1]));
  });
}
const SELLO_ACTUAL = selloDe(fs.readFileSync(F_HTML, 'utf8'));

// 📦1168 · Las 2 pestañas que quedan: la Matriz de Exámenes y Perfiles de Cargo.
const TABS = ['matriz', 'explorer'];
// Las secciones que la 📦1168 quitó del submódulo.
const VISTAS_QUITADAS = ['pruebas', 'recomendaciones', 'vacunacion', 'alturas'];

/* ── Utilidades ─────────────────────────────────────────────────────────── */

// Cuenta cuántas veces aparece un texto (ancla de mordida: debe ser 1).
function contar(src, txt) {
  return src.split(txt).length - 1;
}

// Cambia un texto que debe aparecer EXACTAMENTE una vez.
function mutar(texto, de, a) {
  const n = contar(texto, de);
  if (n !== 1) throw new Error('el ancla de la mordida aparece ' + n + ' veces: ' + JSON.stringify(de.slice(0, 60)));
  const salida = texto.split(de).join(a);
  if (salida === texto) throw new Error('la mordida no cambio nada: ' + JSON.stringify(de.slice(0, 60)));
  return salida;
}

/* ── Los checks ─────────────────────────────────────────────────────────── */

function evaluar(f) {
  const html = f.html, js = f.js, comp = f.comp, index = f.index, testMod = f.testMod;
  const c = [];

  /* ── A. El HTML ya no tiene la portada ── */
  const nTabs = (html.match(/<button class="tab/g) || []).length;
  c.push({
    name: 'A1 no queda la pestaña "Inicio" (ni su data-view ni su botón)',
    ok: !html.includes('data-view="home"') &&
        !/>\s*Inicio\s*<\/button>/.test(html) && nTabs === 2,
    extra: 'tabs: ' + nTabs
  });
  c.push({
    name: 'A2 la pestaña "Matriz de Exámenes" queda activa',
    ok: html.includes('<button class="tab active" data-view="matriz">')
  });
  c.push({
    name: 'A3 no queda la vista #view-home',
    ok: !html.includes('id="view-home"')
  });
  c.push({
    name: 'A4 la vista #view-matriz queda activa',
    ok: html.includes('<div class="view active" id="view-matriz">')
  });
  c.push({
    name: 'A5 no queda la franja de KPIs (#kpi-strip)',
    ok: !html.includes('id="kpi-strip"')
  });
  c.push({
    name: 'A6 no queda el boton del hero ni la rejilla de tarjetas',
    ok: !html.includes('id="hero-cta-matriz"') &&
        !html.includes('class="module-grid"') &&
        !html.includes('class="module-card"')
  });
  c.push({
    name: 'A7 el breadcrumb inicial dice "Matriz de Exámenes"',
    ok: html.includes('<span class="current" id="bc-current">Matriz de Exámenes</span>')
  });
  c.push({
    name: 'A8 quedan las 2 pestañas del submódulo (matriz y explorer)',
    ok: TABS.every(v => html.includes('data-view="' + v + '"'))
  });
  c.push({
    name: 'A9 queda el badge de cargos y NO quedan los badges de las pestañas que se fueron',
    ok: html.includes('id="badge-cargos"') &&
        !html.includes('id="badge-pruebas"') &&
        !html.includes('id="badge-vacunas"')
  });

  /* ── B. El JS abre en la Matriz y no pinta la portada ── */
  c.push({
    name: 'B1 la vista inicial del estado es "matriz"',
    ok: /view:\s*'matriz'/.test(js) && !/view:\s*'home'/.test(js)
  });
  c.push({
    name: 'B2 no queda la funcion renderKpis()',
    ok: !js.includes('renderKpis')
  });
  c.push({
    name: 'B3 no queda el estado kpis (ni la propiedad ni el acceso)',
    ok: !js.includes('state.kpis') && !/kpis:\s*(null|\{|\[)/.test(js)
  });
  c.push({
    name: 'B4 loadKpis() llena el badge de cargos y no toca los que se fueron',
    ok: js.includes("$('badge-cargos').textContent = fmtNumber(res.data.totalCargos);") &&
        !js.includes('badge-pruebas') &&
        !js.includes('badge-vacunas')
  });
  c.push({
    name: 'B5 el mapa de etiquetas ya no tiene la portada',
    ok: !/home:\s*'Inicio'/.test(js) &&
        TABS.every(v => js.indexOf(v + ": '") !== -1 || js.indexOf("'" + v + "'") !== -1)
  });
  c.push({
    name: 'B6 wireEvents() no engancha la portada (.module-card / hero-cta-matriz)',
    ok: !js.includes('.module-card') && !js.includes('hero-cta-matriz')
  });
  c.push({
    name: 'B7 tras importar se vuelve a la Matriz',
    ok: js.includes("if (state.view !== 'matriz') switchView('matriz');") &&
        !js.includes("switchView('home')")
  });
  c.push({
    name: 'B8 al abrir el modulo se entra en la Matriz',
    ok: js.includes('loadKpis();\n        // 📦1162 · Sin la portada, el modulo abre directo en la Matriz.\n        switchView(\'matriz\');')
  });
  c.push({
    name: 'B9 el JS del visor tiene sintaxis valida',
    ok: (function () { try { new Function(js); return true; } catch (e) { return false; } })()
  });

  /* ── C. Sellos de cache-bust ── */
  const sello = selloDe(html);
  c.push({
    name: 'C0 el sello del visor tiene el formato PCP-AAAAMMDD-vN-descripcion',
    ok: /^PCP-\d{8}-v\d+-[a-z0-9-]+$/.test(sello),
    extra: sello || 'no se encontro'
  });
  c.push({
    name: 'C1 los 3 sitios llevan el MISMO sello (el token se mueve con cada cambio)',
    ok: sello !== '' &&
        html.includes('viewer.js?v=' + sello) &&
        comp.includes('viewer.html?v=' + sello) &&
        index.includes('component.js?v=' + sello),
    extra: sello
  });
  c.push({
    name: 'C2 no queda NINGUN sello viejo colgado en los 3 sitios',
    ok: tokensDe(html).length === 1 && tokensDe(comp).length === 1 && tokensDe(index).length === 1 &&
        tokensDe(html)[0] === tokensDe(comp)[0] && tokensDe(html)[0] === tokensDe(index)[0],
    extra: 'html: ' + tokensDe(html).join(',') + ' · comp: ' + tokensDe(comp).join(',') +
            ' · index: ' + tokensDe(index).join(',')
  });
  c.push({
    name: 'C3 el sello no retrocede al minimo que dejo la 1162',
    ok: noRetrocede(sello, SELLO_MIN),
    extra: sello + ' · minimo: ' + SELLO_MIN.join('/')
  });
  c.push({
    name: 'C4 los tests del 3.1.3 NO fijan el sello como literal (lo derivan, para que no caduque)',
    ok: !fijaVigente(testMod, sello) &&
        !fijaVigente(fs.readFileSync(F_TEST_1167, 'utf8'), sello) &&
        !fijaVigente(fs.readFileSync(F_TEST_1168, 'utf8'), sello) &&
        !fijaVigente(fs.readFileSync(__filename, 'utf8'), sello),
    extra: sello
  });

  /* ── D. Lo que no se rompio ── */
  c.push({
    name: 'D1 la vista del explorer sigue, y las secciones quitadas NO',
    ok: html.includes('id="view-explorer"') &&
        VISTAS_QUITADAS.every(v => !html.includes('id="view-' + v + '"'))
  });
  c.push({
    name: 'D2 el explorer se sigue entrando por su pestaña',
    ok: html.includes('data-view="explorer"') &&
        js.includes("$$('.tab').forEach(t => t.onclick = () => switchView(t.dataset.view));") &&
        js.includes("name === 'explorer' && !state.explorerLoaded")
  });
  c.push({
    name: 'D3 el componente sigue montando el iframe con cache-bust',
    ok: comp.includes('viewer.html?v=') && comp.includes('iframe.src = viewerUrl;')
  });
  c.push({
    name: 'D4 la cabecera conserva sus 3 botones',
    ok: html.includes('id="btn-import"') && html.includes('id="btn-export"') && html.includes('id="btn-back"')
  });
  c.push({
    name: 'D5 los IPC de profesioograma siguen intactos',
    ok: /kpis\(\)/.test(js) && /cargosSave\(/.test(js) && /matriz\(\)/.test(js)
  });

  return c;
}

/* ── Arranque ───────────────────────────────────────────────────────────── */

(async function () {
  const base = {
    html: fs.readFileSync(F_HTML, 'utf8'),
    js: fs.readFileSync(F_JS, 'utf8'),
    comp: fs.readFileSync(F_COMP, 'utf8'),
    index: fs.readFileSync(F_INDEX, 'utf8'),
    testMod: fs.readFileSync(F_TEST_MOD, 'utf8')
  };

  const checks = evaluar(base);

  /* ── E: las mordidas ──────────────────────────────────────────────────── */
  const MORDIDAS = [
    {
      n: 'vuelve la pestaña "Inicio"',
      quieto: 'A1',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '        <button class="tab active" data-view="matriz">',
          '        <button class="tab" data-view="home">\n            Inicio\n        </button>\n        <button class="tab active" data-view="matriz">');
      }
    },
    {
      n: 'la Matriz deja de ser la pestaña activa',
      quieto: 'A2',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '<button class="tab active" data-view="matriz">',
          '<button class="tab" data-view="matriz">');
      }
    },
    {
      n: 'vuelve el bloque #view-home',
      quieto: 'A3',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '        <div class="view active" id="view-matriz">',
          '        <div class="view" id="view-home"></div>\n\n        <div class="view active" id="view-matriz">');
      }
    },
    {
      n: 'vuelve la franja de KPIs',
      quieto: 'A5',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '        <!-- MATRIZ -->',
          '        <div class="kpi-strip" id="kpi-strip"></div>\n\n        <!-- MATRIZ -->');
      }
    },
    {
      n: 'vuelve el boton del hero y la rejilla de tarjetas',
      quieto: 'A6',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '        <!-- MATRIZ -->',
          '        <button class="hero-cta" id="hero-cta-matriz"></button>\n        <div class="module-grid"><div class="module-card"></div></div>\n\n        <!-- MATRIZ -->');
      }
    },
    {
      n: 'el breadcrumb vuelve a decir "Inicio"',
      quieto: 'A7',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '<span class="current" id="bc-current">Matriz de Exámenes</span>',
          '<span class="current" id="bc-current">Inicio</span>');
      }
    },
    {
      n: 'el estado vuelve a abrir en "home"',
      quieto: 'B1',
      aplicar: function (f) {
        f.js = mutar(f.js, "        view: 'matriz',", "        view: 'home',");
      }
    },
    {
      n: 'vuelve la funcion renderKpis()',
      quieto: 'B2',
      aplicar: function (f) {
        f.js = mutar(f.js,
          '    // ━━━ KPIs (badges de las pestañas) ━━━',
          '    function renderKpis() {}\n\n    // ━━━ KPIs (badges de las pestañas) ━━━');
      }
    },
    {
      n: 'vuelve el estado kpis',
      quieto: 'B3',
      aplicar: function (f) {
        f.js = mutar(f.js, "        view: 'matriz',", "        view: 'matriz',\n        kpis: null,");
      }
    },
    {
      n: 'loadKpis deja de llenar los badges',
      quieto: 'B4',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "                $('badge-cargos').textContent = fmtNumber(res.data.totalCargos);\n",
          '');
      }
    },
    {
      n: 'vuelve la etiqueta "Inicio" en el mapa de las pestañas',
      quieto: 'B5',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "        const labels = {\n            matriz: 'Matriz de Exámenes',\n",
          "        const labels = {\n            home: 'Inicio', matriz: 'Matriz de Exámenes',\n");
      }
    },
    {
      n: 'vuelve el wiring de las tarjetas de la portada',
      quieto: 'B6',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "        $$('.tab').forEach(t => t.onclick = () => switchView(t.dataset.view));",
          "        $$('.tab').forEach(t => t.onclick = () => switchView(t.dataset.view));\n        $$('.module-card').forEach(c => { c.onclick = () => switchView(c.dataset.viewLink); });");
      }
    },
    {
      n: 'tras importar se vuelve a la portada',
      quieto: 'B7',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "                if (state.view !== 'matriz') switchView('matriz');",
          "                if (state.view !== 'home') switchView('home');");
      }
    },
    {
      n: 'al abrir el modulo ya no se entra en la Matriz',
      quieto: 'B8',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "        loadKpis();\n        // 📦1162 · Sin la portada, el modulo abre directo en la Matriz.\n        switchView('matriz');",
          '        loadKpis();');
      }
    },
    {
      n: 'el sello del viewer.html vuelve al viejo',
      quieto: 'C1',
      aplicar: function (f) {
        f.html = mutar(f.html, 'viewer.js?v=' + SELLO_ACTUAL, 'viewer.js?v=' + SELLO_MUERTO);
      }
    },
    {
      n: 'el sello del componente vuelve al viejo',
      quieto: 'C1',
      aplicar: function (f) {
        f.comp = mutar(f.comp, 'viewer.html?v=' + SELLO_ACTUAL, 'viewer.html?v=' + SELLO_MUERTO);
      }
    },
    {
      n: 'el sello del index.html vuelve al viejo',
      quieto: 'C1',
      aplicar: function (f) {
        f.index = mutar(f.index, 'component.js?v=' + SELLO_ACTUAL, 'component.js?v=' + SELLO_MUERTO);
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
  console.log('✅ El submódulo 3.1.3 abre directo en la Matriz de Exámenes, sin la portada "Inicio"');
})();
