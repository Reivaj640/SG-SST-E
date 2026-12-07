/* ============================================================
 * K+AIR · Test propio — Cards v2 del 3.2.1 FURAT (📦1169)
 * ============================================================
 * El owner miró el submódulo 3.2.1 (Reportes de Accidentes de Trabajo) y
 * pidió actualizar sus cards "como lo hemos venido actualizando": la tira
 * vieja (📦658, "KPI Strip oficial v1.0", 4 mini-KPI en una fila) se
 * reemplaza por 4 CARDS v2 — card dentro de card — con el mismo patrón del
 * 3.1.4 (evaluaciones-medicas) y de la Selección.
 *
 * Lo que este test protege:
 *   A. La tira vieja se fue y las 4 cards v2 están, con su anatomía completa
 *      (rótulo, valor + chip, bajada, curva y pie).
 *   B. El CSS: el patrón card-dentro-de-card, los 5 tonos del chip, la curva
 *      que se estira sin deformarse y la alineación con el header.
 *   C. El JS: los 4 valores son LOS DE SIEMPRE (no se inventan datos), el
 *      chip declara su universo ("N con datos"), la curva sin dato es la
 *      línea de puntos (no un 0 disfrazado) y los pies llevan al dato.
 *   D. Lo que NO se tocó: el bridge, la lógica, la base, las 2 pestañas y
 *      los 4 sitios del sello de cache-bust.
 *   E. MORDIDAS: cada defecto tiene que poner el test en rojo. Las mutaciones
 *      se hacen EN MEMORIA: el archivo del repo no se toca.
 *
 * Correr con: node main/test-reportes-accidentes-cards-v2.js
 * ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MOD = path.join(ROOT, 'modules', 'gestion-salud', 'reportes-accidentes');
const F_HTML = path.join(MOD, 'reportes-accidentes-view.html');
const F_CSS = path.join(MOD, 'reportes-accidentes-view.css');
const F_JS = path.join(MOD, 'reportes-accidentes-viewer.js');
const F_LOGIC = path.join(MOD, 'reportes-accidentes-logic.js');
const F_BRIDGE = path.join(ROOT, 'main', 'furat-bridge.js');
const F_INDEX = path.join(ROOT, 'index.html');
const F_TEST_MOD = path.join(ROOT, 'tests', 'reportes-accidentes', 'test-premium-v2.js');

/* ── 📦1169 · El sello de cache-bust, sin literales (PROMPT.md §5.3, trampa 28) ──
   Un check que fija el `?v=` literal se rompe en el proximo bumpeo y su
   mutacion queda vacia sin avisar. El sello se LEE del HTML y lo que se
   comprueba es que los 4 sitios lleven el MISMO, que no quede ninguno viejo
   colgado y que no retroceda al minimo que dejo este paquete. */
const SELLO_MIN = [20261207, 2];   // [AAAAMMDD, vN] · lo que dejo la 1169

function selloDe(texto) {
  const m = /reportes-accidentes-view\.css\?v=([^"'\s&]+)/.exec(texto);
  return m ? m[1] : '';
}
function ordenDeSello(s) {
  const m = /^FURAT-(\d{8})(?:-v(\d+))?/.exec(s || '');
  return m ? [parseInt(m[1], 10), m[2] ? parseInt(m[2], 10) : 0] : null;
}
function noRetrocede(actual, minimo) {
  const a = ordenDeSello(actual);
  if (!a) return false;
  return a[0] > minimo[0] || (a[0] === minimo[0] && a[1] >= minimo[1]);
}
function tokensDeSello(texto) {
  return [...new Set(texto.match(/FURAT-\d{8}-v\d+-[a-z0-9-]+/g) || [])];
}
function fijaVigente(texto, sello) {
  const num = ordenDeSello(sello);
  if (!num) return false;
  return tokensDeSello(texto).some(function (t) {
    const o = ordenDeSello(t);
    return o && (o[0] > num[0] || (o[0] === num[0] && o[1] >= num[1]));
  });
}
const SELLO_ACTUAL = selloDe(fs.readFileSync(F_HTML, 'utf8'));

/* Los 4 indicadores del Resumen (el orden es el del HTML). */
const KPIS = ['total', 'anio', 'mes', 'carpetas'];
/* Los ids de siempre: los 4 valores NO cambian de nombre. */
const IDS_VALOR = ['statTotal', 'statCurrentYear', 'statCurrentMonth', 'statFolders'];
/* Los ids nuevos: chip, bajada y curva de cada card. */
const IDS_NUEVOS = [
  'chipTotal', 'chipYear', 'chipMonth', 'chipFolders',
  'subTotal', 'subYear', 'subMonth', 'subFolders',
  'sparkTotal', 'sparkYear', 'sparkMonth', 'sparkFolders'
];
/* La anatomía de cada card (una vez por card = 4). El chip lleva ademas su
   clase de tono, asi que el conteo ignora los sufijos --blue/--green/... */
const ANATOMIA = ['furat-kair-kpi__inner', 'furat-kair-kpi__label', 'furat-kair-kpi__top',
  'furat-kair-kpi__value', 'furat-kair-kpi__chip', 'furat-kair-kpi__sub',
  'furat-kair-kpi__spark'];

/* ── Utilidades ─────────────────────────────────────────────────────────── */

function contar(src, txt) { return src.split(txt).length - 1; }

/* El texto del parche lleva ${...} de una plantilla del visor: se arma con
   la variable D para que este archivo no se interprete como una plantilla. */
const D = '$';

function mutar(texto, de, a) {
  const n = contar(texto, de);
  if (n !== 1) throw new Error('el ancla de la mordida aparece ' + n + ' veces: ' + JSON.stringify(de.slice(0, 70)));
  const salida = texto.split(de).join(a);
  if (salida === texto) throw new Error('la mordida no cambio nada: ' + JSON.stringify(de.slice(0, 70)));
  return salida;
}

/* Una mordida que cambia VARIAS apariciones: cuenta y exige el numero. */
function mutarTodas(texto, de, a, esperadas) {
  const n = contar(texto, de);
  if (n !== esperadas) throw new Error('el ancla de la mordida aparece ' + n + ' veces (se esperaban ' + esperadas + '): ' + JSON.stringify(de.slice(0, 70)));
  const salida = texto.split(de).join(a);
  if (salida === texto) throw new Error('la mordida no cambio nada: ' + JSON.stringify(de.slice(0, 70)));
  return salida;
}

/* ── Los checks ─────────────────────────────────────────────────────────── */

function evaluar(f) {
  const c = [];
  const ok = (n, cond, extra) => c.push({ name: n, ok: !!cond, extra: extra });

  const html = f.html, css = f.css, js = f.js, logic = f.logic, bridge = f.bridge, index = f.index;

  /* ── A. La tira vieja se fue y las 4 cards v2 están ── */
  ok('A1 la tira vieja .kpi-strip no existe ni en el HTML ni en el CSS',
     !html.includes('kpi-strip') && !css.includes('.kpi-strip'),
     'html: ' + (html.includes('kpi-strip') ? 'SI (mal)' : 'no') +
     ' · css: ' + (css.includes('.kpi-strip') ? 'SI (mal)' : 'no'));

  const nCards = (html.match(/class="furat-kair-kpi furat-kair-kpi--v2"/g) || []).length;
  ok('A2 hay 4 cards v2, una por indicador, y cada una con su data-kpi',
     nCards === 4 && KPIS.every(k => html.includes('data-kpi="' + k + '"')),
     'cards: ' + nCards);

  const anatomia = ANATOMIA.map(function (cl) {
    return [cl, (html.match(new RegExp('class="' + cl + '(?![-\\w])', 'g')) || []).length];
  });
  ok('A3 cada card tiene la anatomia completa: inner + rotulo + valor/chip + bajada + curva',
     anatomia.every(a => a[1] === 4),
     anatomia.map(a => a[0] + ':' + a[1]).join(' '));

  const nPies = (html.match(/class="furat-kair-kpi__foot" data-kpi-foot="/g) || []).length;
  ok('A4 cada card tiene su pie (el boton que lleva al dato)',
     nPies === 4 && KPIS.every(k => html.includes('data-kpi-foot="' + k + '"')),
     'pies: ' + nPies);

  ok('A5 los 4 ids de siempre siguen (los valores no cambian de nombre)',
     IDS_VALOR.every(id => html.includes('id="' + id + '"')),
     IDS_VALOR.filter(id => !html.includes('id="' + id + '"')).join(',') || 'los 4 estan');

  ok('A6 los ids nuevos del chip, la bajada y la curva estan los 12',
     IDS_NUEVOS.every(id => html.includes('id="' + id + '"')),
     IDS_NUEVOS.filter(id => !html.includes('id="' + id + '"')).join(',') || 'los 12 estan');

  ok('A7 los ids viejos (statYearLabel/statMonthLabel) desaparecieron del HTML y del JS',
     !html.includes('statYearLabel') && !html.includes('statMonthLabel') &&
     !js.includes('statYearLabel') && !js.includes('statMonthLabel'),
     'quedan: ' + (html.includes('statYearLabel') || js.includes('statYearLabel') ? 'SI (mal)' : 'no'));

  /* ── B. El CSS de las cards ── */
  ok('B1 la tira de cards es un grid de 4 que se parte en 2 y en 1',
     /\.furat-kpi-cards \{[^}]*display: grid;[^}]*grid-template-columns: repeat\(4, 1fr\);/.test(css) &&
     /@media \(max-width: 1100px\) \{ \.furat-kpi-cards \{ grid-template-columns: repeat\(2, 1fr\); \} \}/.test(css) &&
     /@media \(max-width: 620px\) \{ \.furat-kpi-cards \{ grid-template-columns: 1fr; \} \}/.test(css));

  ok('B2 es card DENTRO de card: la externa toma el fondo de la app y la interna el de la card',
     /\.furat-kair-kpi \{[^}]*background: var\(--furat-bg-app\);/.test(css) &&
     /\.furat-kair-kpi__inner \{[^}]*background: var\(--furat-bg-card\);/.test(css));

  ok('B3 el chip tiene los 5 tonos y la curva los 4',
     css.includes('.furat-kair-kpi__chip {') &&
     ['green', 'amber', 'red', 'slate'].every(t => css.includes('.furat-kair-kpi__chip--' + t + ' {')) &&
     ['green', 'amber', 'red', 'slate'].every(t => css.includes('.furat-kair-kpi__spark--' + t + ' {')));

  ok('B4 la curva llena el ancho sin deformarse y con el ALTO PLANO de la REFERENCIA (width 100% + height auto + viewBox fijo 200x12)',
     /\.furat-kair-kpi__spark__svg \{[^}]*width: 100%;[^}]*height: auto;/.test(css) &&
     js.includes('var H = alto || 12') &&
     js.includes('var W = 200;'));

  const iIni = css.indexOf('.furat-kpi-cards {');
  const iFin = css.indexOf('/* ─── Hero de bienvenida ─── */');
  const bloque = (iIni >= 0 && iFin > iIni) ? css.slice(iIni, iFin) : '';
  ok('B5 el bloque nuevo no tiene NINGUN hex: el modo oscuro se invierte solo (tokens)',
     bloque !== '' && !/#[0-9a-fA-F]{3,8}\b/.test(bloque),
     bloque === '' ? 'no se pudo aislar el bloque' : 'hex: ' + (bloque.match(/#[0-9a-fA-F]{3,8}\b/g) || []).join(','));

  ok('B6 el pie tiene su flecha y el destello de la seccion a la que llega',
     css.includes('.furat-kair-kpi__foot:hover .furat-kair-kpi__foot__arrow { transform: translateX(3px); }') &&
     css.includes('.furat-destacado {') && css.includes('@keyframes furat-destacado'));

  ok('B7 las cards quedan alineadas con el header (el mismo margen lateral)',
     /\.furat-kpi-cards \{[^}]*margin: 0 clamp\(16px, 1\.8vw, 28px\) 16px;[^}]*flex-shrink: 0;/.test(css) &&
     /\.furat-header-v2 \{[^}]*padding: 20px clamp\(16px, 1\.8vw, 28px\) 0;/.test(css));

  ok('B8 el alto de la card lo manda el CONTENIDO, como en la card compacta de la REFERENCIA (sin min-height)',
     !/\.furat-kair-kpi \{[^}]*min-height:/.test(css),
     'min-height: ' + ((css.match(/\.furat-kair-kpi \{[^}]*min-height:[^;]*;/) || [])[0] || 'no hay'));

  ok('B9 la card usa las PROPORCIONES de la REFERENCIA compacta (aire, valor, chip, bajada y pie)',
     /--furat-kpi-gap: 5px;/.test(css) &&
     /--furat-kpi-pad-x: 12px;/.test(css) &&
     /\.furat-kair-kpi__inner \{[^}]*padding: 7px var\(--furat-kpi-pad-x\) 5px;/.test(css) &&
     /\.furat-kair-kpi__label \{[^}]*font-size: 9\.5px;/.test(css) &&
     /\.furat-kair-kpi__value \{[^}]*font-size: 20px;/.test(css) &&
     /\.furat-kair-kpi__chip \{[^}]*font: 700 10px\/1\.1/.test(css) &&
     /\.furat-kair-kpi__sub \{[^}]*font-size: 10\.5px;/.test(css) &&
     /\.furat-kair-kpi__spark \{[^}]*padding-top: 3px;/.test(css) &&
     /\.furat-kair-kpi__foot \{[^}]*font: 700 11px\/1\.2/.test(css),
     'proporciones de la referencia: ' + ['--furat-kpi-gap: 5px', '--furat-kpi-pad-x: 12px', 'padding: 7px', 'font-size: 20px', 'font: 700 10px/1.1', 'font-size: 10.5px', 'padding-top: 3px', 'font: 700 11px/1.2'].filter(function (x) { return css.includes(x); }).join(' | '));

  /* ── C. El JS ── */
  ok('C1 el estado de las cards guarda los stats y la analytics',
     js.includes('var furatKpiState = { stats: null, analytics: null };'));

  ok('C2 los 4 valores salen de los stats de siempre (archivos y carpetas)',
     /s\.total \|\| '0'/.test(js) && /s\.currentYear \|\| '0'/.test(js) &&
     /s\.currentMonth \|\| '0'/.test(js) && /s\.folders \|\| '0'/.test(js));

  const fallbacks = js.match(/\|\| '(\d+)'/g) || [];
  ok('C3 ningun valor se inventa: el unico fallback es el 0',
     fallbacks.length > 0 && fallbacks.every(f => f === "|| '0'"),
     'fallbacks: ' + (fallbacks.join(' ') || 'ninguno'));

  ok('C4 el chip declara su universo: dice cuantos reportes tienen datos (ficha guardada o leido del PDF)',
     js.includes("' con datos'") &&
     /a\.withMetadata \|\| 0/.test(js) &&
     /a\.byYear && a\.byYear\[anio\]/.test(js));

  ok('C4b el chip del mes se calcula DESPUES de la serie (si no, serie.length revienta)',
     js.indexOf('var conDatosMes') > js.indexOf('var serie') &&
     js.indexOf('var conDatosMes') > 0,
     'conDatosMes: ' + js.indexOf('var conDatosMes') + ' · serie: ' + js.indexOf('var serie'));

  ok('C5 sin dato la curva es la linea de puntos (no un 0 disfrazado)',
     /if \(max <= 0\) \{[\s\S]{0,400}stroke-dasharray="3 4"/.test(js));

  ok('C6 la analytics se guarda y las cards se repintan cuando llega',
     /loadAnalytics[\s\S]{0,1200}furatKpiState\.analytics = analytics;[\s\S]{0,120}renderFuratCards\(\);/.test(js));

  ok('C7 al recargar, los chips y las curvas vuelven a su estado de espera',
     js.includes("['chipTotal', 'chipYear', 'chipMonth', 'chipFolders']") &&
     js.includes("['sparkTotal', 'sparkYear', 'sparkMonth', 'sparkFolders']"));

  ok('C8 el pintado de los stats delega en el pintado de las cards',
     /function renderDashboardStats\(stats\) \{[\s\S]{0,400}furatKpiState\.stats = stats \|\| \{\};[\s\S]{0,160}renderFuratCards\(\);/.test(js));

  const llamadasPie = (js.match(/^\s*setupFuratKpiFeet\(\);/gm) || []).length;
  ok('C9 los pies quedan enganchados al iniciar el visor',
     /function setupFuratKpiFeet\(\)/.test(js) && llamadasPie === 1,
     'llamadas: ' + llamadasPie);

  ok('C10 cada pie lleva al dato: 2 a la Biblioteca y 2 a su seccion del Resumen',
     js.includes("if (clave === 'total' || clave === 'carpetas') { switchView('library'); return; }") &&
     js.includes("if (clave === 'anio') { furatIrA('#yearBars'); return; }") &&
     js.includes("if (clave === 'mes') { furatIrA('#chartMonthlyTrend'); }"));

  ok('C11 el JS del visor tiene sintaxis valida',
     (function () { try { new Function(js); return true; } catch (e) { return false; } })());

  ok('C12 la curva usa el viewBox FIJO de la REFERENCIA (200x12) y escala sola con el CSS',
     js.includes('var W = 200;') &&
     js.includes('var H = alto || 12') &&
     js.includes('el.innerHTML = furatSpark(serie, clave, 12);') &&
     !js.includes('Math.max(120, Math.round(ancho || 200))'),
     'viewBox fijo de la referencia: ' + js.includes('var W = 200;'));

  ok('C13 NO hace falta repintar al redimensionar: la curva escala sola con el CSS (no hay listener de resize)',
     !js.includes("window.addEventListener('resize'") &&
     !js.includes('renderFuratCards(); }, 180);'),
     'listener de resize: ' + js.includes("window.addEventListener('resize'"));

  /* ── D. Lo que NO se tocó ── */
  ok('D1 el bridge sigue: la metadata y los handlers del modulo',
     bridge.includes('furat_metadata') &&
     ["ipcMain.handle('furat:get-analytics'", "ipcMain.handle('furat:upload-file'",
      "ipcMain.handle('furat:list-metadata'", "ipcMain.handle('furat:upsert-metadata'"]
       .every(h => bridge.includes(h)) &&
     bridge.includes('monthlyTrend') && bridge.includes('withMetadata'));

  ok('D2 la logica sigue devolviendo los mismos 4 stats (el dato no cambio)',
     /total: totalFiles(\n|,)/.test(logic) && /currentYear: currentYearFiles(\n|,)/.test(logic) &&
     /currentMonth: currentMonthFiles(\n|,)/.test(logic) && /folders: folders\.length(\n|,|\})/.test(logic));

  ok('D3 las 2 pestañas siguen y el visor puede cambiar de vista',
     html.includes('data-view="dashboard"') && html.includes('data-view="library"') &&
     /function switchView\(viewName\)/.test(js));

  const sello = selloDe(html);
  ok('D4 los 4 sitios del sello llevan el MISMO token (el del iframe tambien sube)',
     sello !== '' &&
     html.includes('reportes-accidentes-view.css?v=' + sello) &&
     html.includes('reportes-accidentes-viewer.js?v=' + sello) &&
     logic.includes('&v=' + sello) &&
     index.includes('reportes-accidentes-logic.js?v=' + sello), sello);

  ok('D5 no queda NINGUN sello viejo colgado',
     tokensDeSello(html).length === 1 && tokensDeSello(html)[0] === sello &&
     tokensDeSello(logic).length === 1 && tokensDeSello(logic)[0] === sello &&
     tokensDeSello(index).length === 1 && tokensDeSello(index)[0] === sello,
     'html: ' + tokensDeSello(html).join(',') + ' · logic: ' + tokensDeSello(logic).join(',') +
     ' · index: ' + tokensDeSello(index).join(','));

  ok('D6 el sello no retrocede al minimo que dejo la 1169',
     noRetrocede(sello, SELLO_MIN), sello + ' · minimo: ' + SELLO_MIN.join('/'));

  ok('D7 los tests del modulo NO fijan el sello como literal (lo derivan, para que no caduque)',
     !fijaVigente(fs.readFileSync(F_TEST_MOD, 'utf8'), sello) &&
     !fijaVigente(fs.readFileSync(__filename, 'utf8'), sello), sello);

  return c;
}

/* ── Arranque ───────────────────────────────────────────────────────────── */

(function () {
  const base = {
    html: fs.readFileSync(F_HTML, 'utf8').replace(/\r\n/g, '\n'),
    css: fs.readFileSync(F_CSS, 'utf8').replace(/\r\n/g, '\n'),
    js: fs.readFileSync(F_JS, 'utf8').replace(/\r\n/g, '\n'),
    logic: fs.readFileSync(F_LOGIC, 'utf8').replace(/\r\n/g, '\n'),
    bridge: fs.readFileSync(F_BRIDGE, 'utf8').replace(/\r\n/g, '\n'),
    index: fs.readFileSync(F_INDEX, 'utf8').replace(/\r\n/g, '\n')
  };

  const checks = evaluar(base);

  /* ── E: las mordidas ──────────────────────────────────────────────────── */
  const MORDIDAS = [
    {
      n: 'vuelve la tira vieja .kpi-strip',
      quieto: 'A1',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '<div class="furat-kpi-cards" role="list"',
          '<div class="kpi-strip" role="list"');
      }
    },
    {
      n: 'una card pierde su data-kpi',
      quieto: 'A2',
      aplicar: function (f) {
        f.html = mutar(f.html, 'data-kpi="carpetas"', 'data-kpi="carpetas-x"');
      }
    },
    {
      n: 'una card pierde la curva',
      quieto: 'A3',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '<div class="furat-kair-kpi__spark" id="sparkFolders"></div>',
          '<div class="furat-kair-kpi__spark--x" id="sparkFolders"></div>');
      }
    },
    {
      n: 'una card pierde el pie',
      quieto: 'A4',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '<button type="button" class="furat-kair-kpi__foot" data-kpi-foot="mes">',
          '<button type="button" class="furat-kair-kpi__foot--x" data-kpi-foot="mes">');
      }
    },
    {
      n: 'el id del valor del anio se renombra (el numero quedaria sin pintar)',
      quieto: 'A5',
      aplicar: function (f) {
        f.html = mutar(f.html, 'id="statCurrentYear"', 'id="statCurrentYearX"');
      }
    },
    {
      n: 'falta el id de la curva del anio',
      quieto: 'A6',
      aplicar: function (f) {
        f.html = mutar(f.html, 'id="sparkYear"', 'id="sparkYearX"');
      }
    },
    {
      n: 'vuelve el id viejo statYearLabel (el JS lo buscaria y no lo encuentra)',
      quieto: 'A7',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "    var subAnio = document.getElementById('subYear');",
          "    document.getElementById('statYearLabel').textContent = anio;\n    var subAnio = document.getElementById('subYear');");
      }
    },
    {
      n: 'la tira de cards deja de ser un grid de 4',
      quieto: 'B1',
      aplicar: function (f) {
        f.css = mutar(f.css,
          '.furat-kpi-cards {\n    display: grid;\n    grid-template-columns: repeat(4, 1fr);',
          '.furat-kpi-cards {\n    display: grid;\n    grid-template-columns: repeat(3, 1fr);');
      }
    },
    {
      n: 'la externa deja de tomar el fondo de la app (ya no es card dentro de card)',
      quieto: 'B2',
      aplicar: function (f) {
        f.css = mutar(f.css,
          '    background: var(--furat-bg-app);\n' +
          '    border: 1px solid var(--furat-border);\n' +
          '    border-radius: var(--furat-radius-md);\n' +
          '    overflow: hidden;',
          '    background: var(--furat-primary);\n' +
          '    border: 1px solid var(--furat-border);\n' +
          '    border-radius: var(--furat-radius-md);\n' +
          '    overflow: hidden;');
      }
    },
    {
      n: 'el chip pierde el tono verde',
      quieto: 'B3',
      aplicar: function (f) {
        f.css = mutar(f.css, '.furat-kair-kpi__chip--green {', '.furat-kair-kpi__chip--verde {');
      }
    },
    {
      n: 'la curva se deforma (height fijo en vez de auto)',
      quieto: 'B4',
      aplicar: function (f) {
        f.css = mutar(f.css,
          '.furat-kair-kpi__spark__svg { display: block; width: 100%; height: auto; overflow: visible; }',
          '.furat-kair-kpi__spark__svg { display: block; width: 100%; height: 34px; overflow: visible; }');
      }
    },
    {
      n: 'algun hex se cuela en el bloque nuevo (el tema oscuro se rompe)',
      quieto: 'B5',
      aplicar: function (f) {
        f.css = mutar(f.css,
          '    background: var(--furat-bg-app);\n' +
          '    border: 1px solid var(--furat-border);\n' +
          '    border-radius: var(--furat-radius-md);\n' +
          '    overflow: hidden;',
          '    background: #ffffff;\n' +
          '    border: 1px solid var(--furat-border);\n' +
          '    border-radius: var(--furat-radius-md);\n' +
          '    overflow: hidden;');
      }
    },
    {
      n: 'las cards quedan pegadas al borde (pierden la alineacion con el header)',
      quieto: 'B7',
      aplicar: function (f) {
        f.css = mutar(f.css,
          '    margin: 0 clamp(16px, 1.8vw, 28px) 16px;',
          '    margin: 0;');
      }
    },
    {
      n: 'la curva vuelve a ser ALTA (H=34): el alto de la card vuelve a crecer con el ancho',
      quieto: 'C12',
      aplicar: function (f) {
        f.js = mutar(f.js,
          'var H = alto || 12',
          'var H = alto || 34');
      }
    },
    {
      n: 'la card vuelve a imposing su propio min-height (deja de ser el de la referencia)',
      quieto: 'B8',
      aplicar: function (f) {
        f.css = mutar(f.css,
          '    --furat-kpi-pad-x: 12px;',
          '    --furat-kpi-pad-x: 12px;\n    min-height: clamp(196px, 16vw, 218px);');
      }
    },
    {
      n: 'las proporciones vuelven a las grandes (la card se pone alta otra vez)',
      quieto: 'B9',
      aplicar: function (f) {
        f.css = mutar(f.css,
          '.furat-kair-kpi__value {\n' +
          '    font-family: var(--furat-font-display);\n' +
          '    font-size: 20px;',
          '.furat-kair-kpi__value {\n' +
          '    font-family: var(--furat-font-display);\n' +
          '    font-size: 26px;');
      }
    },
    {
      n: 'vuelve el listener de resize (un repintado que no hace falta: la curva escala sola)',
      quieto: 'C13',
      aplicar: function (f) {
        f.js = mutar(f.js,
          '    // 📦1169 · No hay listener de resize: con el viewBox FIJO de la',
          "    window.addEventListener('resize', function () { renderFuratCards(); });\n" +
          '    // 📦1169 · No hay listener de resize: con el viewBox FIJO de la');
      }
    },
    {
      n: 'el chip deja de decir cuantos reportes tienen ficha',
      quieto: 'C4',
      aplicar: function (f) {
        f.js = mutarTodas(f.js, "' con datos'", "' en total'", 3);
      }
    },
    {
      n: 'el chip del mes se calcula antes de la serie (revienta en runtime)',
      quieto: 'C4b',
      aplicar: function (f) {
        f.js = mutar(f.js,
          '    var conDatosAnio = (a.byYear && a.byYear[anio]) || 0;\n' +
          '    var serie = (a.monthlyTrend || []).map(function (m) { return m.count || 0; });',
          '    var conDatosAnio = (a.byYear && a.byYear[anio]) || 0;\n' +
          '    var conDatosMes = serie.length ? (serie[serie.length - 1] || 0) : 0;\n' +
          '    var serie = (a.monthlyTrend || []).map(function (m) { return m.count || 0; });');
      }
    },
    {
      n: 'la curva sin dato se vuelve una linea solida (un 0 disfrazado)',
      quieto: 'C5',
      aplicar: function (f) {
        f.js = mutar(f.js, 'stroke-dasharray="3 4"', 'stroke-dasharray="0 0"');
      }
    },
    {
      n: 'la analytics ya no repinta las cards',
      quieto: 'C6',
      aplicar: function (f) {
        f.js = mutar(f.js,
          '        furatKpiState.analytics = analytics;\n        renderFuratCards();',
          '        furatKpiState.analytics = analytics;');
      }
    },
    {
      n: 'al recargar, el chip y la curva no vuelven a su estado de espera',
      quieto: 'C7',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "    ['sparkTotal', 'sparkYear', 'sparkMonth', 'sparkFolders'].forEach(function (id) {",
          "    ['sparkTotal'].forEach(function (id) {");
      }
    },
    {
      n: 'el pie del anio deja de llevar a la distribucion por anio',
      quieto: 'C10',
      aplicar: function (f) {
        f.js = mutar(f.js, "furatIrA('#yearBars')", "furatIrA('#otroGrafico')");
      }
    },
    {
      n: 'los pies dejan de estar enganchados',
      quieto: 'C9',
      aplicar: function (f) {
        f.js = mutar(f.js, '\n    setupFuratKpiFeet();', '\n    // setupFuratKpiFeet();');
      }
    },
    {
      n: 'el `?v=` del iframe se queda en el token viejo (se sirve el HTML anterior)',
      quieto: 'D4',
      aplicar: function (f) {
        f.logic = mutar(f.logic, '&v=' + SELLO_ACTUAL, '&v=FURAT-20260930-toast-realm-fix');
      }
    },
    {
      n: 'el `?v=` del index.html se queda en el token viejo',
      quieto: 'D4',
      aplicar: function (f) {
        f.index = mutar(f.index, 'reportes-accidentes-logic.js?v=' + SELLO_ACTUAL, 'reportes-accidentes-logic.js?v=FURAT-20260930-toast-realm-fix');
      }
    },
    {
      n: 'el bridge pierde el handler de la analytics (la curva se queda vacia)',
      quieto: 'D1',
      aplicar: function (f) {
        f.bridge = mutar(f.bridge, "ipcMain.handle('furat:get-analytics'", "ipcMain.handle('furat:get-analyticsX'");
      }
    },
    {
      n: 'la logica cambia el dato de las carpetas',
      quieto: 'D2',
      aplicar: function (f) {
        f.logic = mutar(f.logic, 'folders: folders.length', 'folders: folders.length + 1');
      }
    }
  ];

  let mordidasVacias = 0, mordidasMuertas = 0;
  MORDIDAS.forEach(function (m) {
    const copia = {
      html: base.html, css: base.css, js: base.js,
      logic: base.logic, bridge: base.bridge, index: base.index
    };
    try {
      m.aplicar(copia);
    } catch (e) {
      mordidasVacias++;
      console.log('FAIL MORDIDA VACÍA (' + m.n + '): ' + e.message);
      return;
    }
    let ev;
    try {
      ev = evaluar(copia);
    } catch (e) {
      console.log('FAIL MORDIDA NO MUERDE (no se pudo evaluar: ' + m.n + '): ' + e.message);
      return;
    }
    const fallen = ev.filter(function (x) { return !x.ok; });
    const quietoOk = fallen.length > 0 &&
      fallen.some(function (x) { return m.quieto.split('/').some(function (q) { return x.name.indexOf(q) !== -1; }); });
    if (quietoOk) mordidasMuertas++;
    else console.log('FAIL MORDIDA NO MUERDE: ' + m.n + ' (cayeron: ' + fallen.map(function (x) { return x.name; }).join(' | ') + ')');
  });
  checks.push({ name: 'E1 ninguna mordida quedó vacía', ok: mordidasVacias === 0, extra: 'vacías: ' + mordidasVacias });
  checks.push({ name: 'E2 las ' + MORDIDAS.length + ' mordidas ponen el test en rojo', ok: mordidasMuertas === MORDIDAS.length, extra: 'muertas: ' + mordidasMuertas + '/' + MORDIDAS.length });

  /* ── Salida ───────────────────────────────────────────────────────────── */
  let failed = 0;
  checks.forEach(function (x) {
    if (x.ok) console.log('[OK  ] ' + x.name);
    else { failed++; console.log('[FAIL] ' + x.name + (x.extra ? ' → ' + x.extra : '')); }
  });
  console.log('\n' + (checks.length - failed) + '/' + checks.length + ' checks OK');
  console.log('OK: ' + (checks.length - failed) + ' · FAIL: ' + failed);
  if (failed) { console.log('❌ ' + failed + ' checks FALLARON'); process.exit(1); }
  console.log('✅ El 3.2.1 muestra sus 4 cards v2, con el dato de siempre y sin inventar nada');
})();
