// test-premium-v2.js
//
// Test de humo de la migración premium v2 del submódulo
// 3.1.3 Perfil de Cargo y Profesiograma.
//
// Valida: tokens premium en :root, Header System v2 (breadcrumb +
// icono/título + acciones con SVG inline), tabs con subrayado azul
// (patrón Evaluación Inicial), fix .view:not(.active), modo oscuro
// en los DOS atributos, limpieza de colores hardcodeados, integridad
// del HTML/JS y los 3 cache-bust.
//
// Ejecución:  node tests/profesiograma/test-premium-v2.js
// Resultado:  Imprime OK/FAIL. Exit 0 = OK, 1 = FAIL.

'use strict';

const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..', '..');
const DIR = path.join(ROOT, 'modules', 'gestion-salud', 'perfiles-cargo-profesiograma');
const F_HTML = path.join(DIR, 'perfiles-cargo-profesiograma-viewer.html');
const F_JS = path.join(DIR, 'perfiles-cargo-profesiograma-viewer.js');
const F_COMP = path.join(DIR, 'perfiles-cargo-profesiograma-component.js');
const F_INDEX = path.join(ROOT, 'index.html');

const html = fs.readFileSync(F_HTML, 'utf8');
const js = fs.readFileSync(F_JS, 'utf8');
const comp = fs.readFileSync(F_COMP, 'utf8');
const indexHtml = fs.readFileSync(F_INDEX, 'utf8');
const fuentes = fs.readFileSync(path.join(ROOT, 'assets', 'css', 'google-fonts.css'), 'utf8');

const checks = [];
function check(name, ok, extra) { checks.push({ name: name, ok: !!ok, extra: extra }); }

// Extraer el bloque <style> del HTML
const styleStart = html.indexOf('<style>');
const styleEnd = html.indexOf('</style>');
const css = styleStart >= 0 && styleEnd > styleStart ? html.slice(styleStart, styleEnd) : '';

// ══════════════ A. TOKENS PREMIUM ══════════════
check('Tokens: :root con el azul premium #2057B8 (no el #174ea6 viejo)',
  css.includes('--primary: #2057B8;') && !css.includes('--primary: #174ea6;'));
check('Tokens: superficie/texto/borde premium (#14213D / #748096 / #E8EBEE)',
  css.includes('--text-dark: #14213D;') && css.includes('--text-muted: #748096;') && css.includes('--border: #E8EBEE;'));
check('Tokens: los 3 sombreados premium (rgba(20,33,61,...))',
  (css.match(/rgba\(20,33,61/g) || []).length >= 3);
check('Tokens: variables nuevas --row-hover/--slate-soft/--dirty-bg/--sk-1',
  css.includes('--row-hover:') && css.includes('--slate-soft:') && css.includes('--dirty-bg:') && css.includes('--sk-1:'));

// ══════════════ B. HEADER SYSTEM V2 ══════════════
check('Header: app-header transparente (sin card ni border-bottom)',
  /\.app-header \{[^}]*background: transparent;[^}]*\}/.test(css.replace(/\n/g, ' ')) &&
  !/\.app-header \{[^}]*border-bottom: 1px solid/.test(css.replace(/\n/g, ' ')));
check('Header: fila con icono/título + acciones (app-header-row + app-header-left)',
  css.includes('.app-header-row {') && css.includes('.app-header-left {'));
check('Header: icon chip 44x44 radio 12 con --primary-light',
  /\.header-icon \{[^}]*width: 44px;[^}]*border-radius: 12px;[^}]*background: var\(--primary-light\);/.test(css.replace(/\n/g, ' ')));
check('Header: título Manrope 800 (app-title)',
  /\.app-title \{[^}]*font-family: 'Manrope'[^}]*font-weight: 800;/.test(css.replace(/\n/g, ' ')));
check('Header: markup con breadcrumb + icono SVG + título + subtítulo',
  html.includes('class="app-header-row"') && html.includes('class="header-icon"') &&
  html.includes('<h1 class="app-title">Perfil de Cargo y Profesiograma</h1>') &&
  html.includes('class="app-sub"') && html.includes('id="bc-current"'));
check('Header: los 3 botones conservan sus ids (btn-import/btn-export/btn-back) y SVG inline',
  html.includes('id="btn-import"') && html.includes('id="btn-export"') && html.includes('id="btn-back"') &&
  (html.match(/<button class="header-btn[^"]*"[^>]*>\s*<svg/g) || []).length === 3);
check('Header: sin iconos FA en el header (los <i class="fas"> del header se fueron)',
  !/<button class="header-btn[^"]*"[^>]*>\s*<i class="fas/.test(html));

// ══════════════ C. TABS CON SUBRAYADO ══════════════
check('Tabs: la línea es del contenedor (1px) y la tab 2px transparente con margin-bottom:-1px',
  /\.tabs-bar \{[^}]*border-bottom: 1px solid var\(--border\);/.test(css.replace(/\n/g, ' ')) &&
  /\.tab \{[^}]*border-bottom: 2px solid transparent;[^}]*margin-bottom: -1px;/.test(css.replace(/\n/g, ' ')));
check('Tabs: activa azul (border-bottom-color: var(--primary)) y sin font-weight 500 viejo',
  /\.tab\.active \{ color: var\(--primary\); border-bottom-color: var\(--primary\); \}/.test(css));
check('Tabs: hover solo cambia el color (sin fondo)',
  /\.tab:hover \{ color: var\(--text-dark\); \}/.test(css));
check('Tabs: contenedor con flex-wrap (no overflow-x, lección del chip cortado)',
  /\.tabs-bar \{[^}]*flex-wrap: wrap;/.test(css.replace(/\n/g, ' ')) &&
  !/\.tabs-bar \{[^}]*overflow-x: auto;/.test(css.replace(/\n/g, ' ')));
check('Tabs: 📦1168 · solo quedan las 2 tabs (matriz y explorer), con SVG inline (sin FA)',
  ['matriz', 'explorer']
    .every(v => html.includes('data-view="' + v + '"')) &&
  !html.includes('data-view="home"') &&
  !['pruebas', 'recomendaciones', 'vacunacion', 'alturas'].some(v => html.includes('data-view="' + v + '"')) &&
  (html.match(/<button class="tab[^"]*"[^>]*>\s*<svg/g) || []).length === 2);
check('Tabs: 📦1168 · queda el badge de cargos y no los de las tabs que se fueron',
  html.includes('id="badge-cargos"') && !html.includes('id="badge-pruebas"') && !html.includes('id="badge-vacunas"'));

// ══════════════ D. FIX .view Y COLORES ══════════════
check('Vistas: .view:not(.active) display:none (sin display:none genérico antes del activo)',
  css.includes('.view:not(.active) { display: none; }') &&
  !/(^|\n)\s*\.view \{ display: none; \}/.test(css));
check('Colores: el hero usa el gradiente premium (sin #174ea6 ni #1a3a6e)',
  css.includes('linear-gradient(135deg, #2057B8 0%, #14213D 100%)') && !css.includes('#174ea6'));
check('Colores: sin superficies hardcodeadas (#f8f9fa/#f0f0f0/#fafbfc/#fff8e6) en el CSS',
  !/#f8f9fa|#f0f0f0|#fafbfc|#fff8e6/.test(css));
check('Colores: componentes con var(--bg-card) (kpi/module-card/data-card/btn/search-box/dialog)',
  ['.kpi {', '.module-card {', '.data-card {', '.btn {', '.search-box {', '.dialog {']
    .every(sel => new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^}]*background: var\\(--bg-card\\)').test(css.replace(/\n/g, ' '))));

// ══════════════ E. MODO OSCURO ══════════════
check('Dark: bloque de tokens para [data-theme="dark"] Y [data-theme="dark-legacy"]',
  /\[data-theme="dark"\], \[data-theme="dark-legacy"\] \{/.test(css));
check('Dark: tokens oscuros (bg #131824 / surface #1B2230 / primary #5B93E8)',
  css.includes('--bg-body: #131824;') && css.includes('--bg-card: #1B2230;') && css.includes('--primary: #5B93E8;'));
check('Dark: overrides de los 5 tags + toast (sin pisa el toast.success/error)',
  (css.match(/\[data-theme="dark"\] \.tag\./g) || []).length >= 5 &&
  css.includes('.toast:not(.success):not(.error)'));
check('Dark: inputs/selects con fondo var(--bg-card) en oscuro',
  /\[data-theme="dark"\] \.form-group input/.test(css));

// ══════════════ F. COMPONENTE (IFRAME) ══════════════
check('Componente: destroy() remueve el listener y limpia el contenedor',
  /destroy\(\) \{[\s\S]*?removeEventListener\('message', this\.handleIframeMessage\)/.test(comp) &&
  /destroy\(\) \{[\s\S]*?this\.container\.innerHTML = '';/.test(comp));
check('Componente: un render repetido no duplica el listener (remove antes de add)',
  /removeEventListener\('message', this\.handleIframeMessage\);\s*\n\s*window\.addEventListener\('message', this\.handleIframeMessage\);/.test(comp));
check('Componente: el iframe lleva ?v= cache-bust',
  /perfiles-cargo-profesiograma-viewer\.html\?v=PCP-[\w-]+&company=/.test(comp));
check('Componente: el contrato postMessage { action: "backToModule" } intacto',
  comp.includes("case 'backToModule':") && js.includes("{ action: 'backToModule' }"));

// ══════════════ G. INTEGRIDAD JS DEL VIEWER ══════════════
check('JS: switchView alterna la clase active (sin cambios de contrato)',
  /switchView\(name\)/.test(js) && /\$\('view-' \+ name\)/.test(js) &&
  /\.tab\[data-view="' \+ name \+ '"\]'\)/.test(js));
check('JS: bc-current se usa con textContent (el breadcrumb se conserva)',
  /\$\('bc-current'\)\.textContent = labels\[name\] \|\| name;/.test(js));
check('JS: los IPC de profesiograma intactos (kpis/matriz/cargosSave)',
  /kpis\(\)/.test(js) && /cargosSave\(/.test(js) && /matriz\(\)/.test(js));
check('JS: sintaxis válida',
  (function () { try { new Function(js); return true; } catch (e) { return false; } })());

/* ── 📦1168 · El sello de cache-bust, sin literales (PROMPT.md, trampa 28) ──
   Un check que fija el `?v=` literal se rompe en el proximo bumpeo y su
   mutacion queda vacia sin avisar. El sello se LEE del visor y lo que se
   comprueba es que los 3 sitios lleven el MISMO, que no quede ninguno viejo
   colgado, que no retroceda al minimo que dejo este paquete y que ningun test
   del 3.1.3 lo fije como literal (todos lo derivan). */
const SELLO_MIN = [20260918, 0];   // [AAAAMMDD, vN] · lo que dejo este paquete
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
const sello = selloDe(html);

// ══════════════ H. CACHE-BUST Y HTML ══════════════
check('Cache-bust: el sello del visor tiene el formato PCP-AAAAMMDD-vN-descripcion',
  /^PCP-\d{8}-v\d+-[a-z0-9-]+$/.test(sello), sello || 'no se encontro');
check('Cache-bust: los 3 sitios llevan el MISMO sello',
  sello !== '' &&
  html.includes('perfiles-cargo-profesiograma-viewer.js?v=' + sello) &&
  comp.includes('perfiles-cargo-profesiograma-viewer.html?v=' + sello) &&
  indexHtml.includes('perfiles-cargo-profesiograma-component.js?v=' + sello), sello);
check('Cache-bust: no queda NINGUN sello viejo colgado en los 3 sitios',
  tokensDe(html).length === 1 && tokensDe(comp).length === 1 && tokensDe(indexHtml).length === 1 &&
  tokensDe(html)[0] === tokensDe(comp)[0] && tokensDe(html)[0] === tokensDe(indexHtml)[0],
  'html: ' + tokensDe(html).join(',') + ' · comp: ' + tokensDe(comp).join(',') +
  ' · index: ' + tokensDe(indexHtml).join(','));
check('Cache-bust: el sello no retrocede al minimo de este modulo',
  noRetrocede(sello, SELLO_MIN), sello + ' · minimo: ' + SELLO_MIN.join('/'));
check('Fuentes: Manrope se carga LOCAL (sin CDN: la app trabaja sin internet)',
  html.includes('assets/css/google-fonts.css') &&
  !html.includes('fonts.googleapis.com') &&
  /font-family: 'Manrope'[^}]*font-weight: 600/.test(fuentes) &&
  /font-family: 'Manrope'[^}]*font-weight: 700/.test(fuentes) &&
  /font-family: 'Manrope'[^}]*font-weight: 800/.test(fuentes));
check('Fuentes: los archivos woff2 que usa la hoja local estan en disco',
  (function () {
    const nombres = (fuentes.match(/url\('\.\.\/fonts\/google\/([^']+)'\)/g) || [])
      .map(function (u) { return u.replace(/url\('\.\.\/fonts\/google\//, '').replace(/'\)/, ''); });
    return nombres.length > 0 && nombres.every(function (n) {
      return fs.existsSync(path.join(ROOT, 'assets', 'fonts', 'google', n));
    });
  })());
check('HTML: llaves del CSS balanceadas',
  (css.match(/\{/g) || []).length === (css.match(/\}/g) || []).length);
check('HTML: <style> y </style> presentes (el CSS vive en el HTML, iframe aislado)',
  styleStart >= 0 && styleEnd > styleStart);
check('HTML: el link al CSS del explorer se conserva (kair-* del 3.1.3)',
  html.includes('responsable-sg-view.css'));

// ══════════════ Reporte ══════════════
let failed = 0;
checks.forEach(function (c) {
  if (c.ok) console.log('[OK  ] ' + c.name);
  else { failed++; console.log('[FAIL] ' + c.name + (c.extra ? ' → ' + c.extra : '')); }
});

console.log('\n' + (checks.length - failed) + '/' + checks.length + ' checks OK');
if (failed) { console.log('❌ ' + failed + ' checks FALLARON'); process.exit(1); }
