/* ============================================================
 * K+AIR · Test propio — 3.1.3 solo con Matriz y Perfiles de Cargo (📦1168)
 * ============================================================
 * El owner miró el submódulo 3.1.3 (Perfiles de Cargo y Profesioma) y dijo que
 * las secciones no agregan valor: el submódulo debería tener SOLO la Matriz de
 * Exámenes y Perfiles de Cargo. Se quitaron Descripción de Pruebas,
 * Recomendaciones, Vacunación y Trabajo en Alturas.
 *
 * Lo que este test protege:
 *   A. Quedan 2 pestañas (matriz + explorer) y NINGUNA de las 4 quitadas: ni
 *      pestaña, ni vista, ni una línea de código.
 *   B. Lo que se mudó: la tarjeta de Tipos de Examen (editar o borrar una
 *      columna de la matriz) ahora vive dentro de la Matriz, y la Matriz la
 *      carga sola.
 *   B2. El encabezado de la Matriz: los titulos de los 20 tipos se pegan a
 *      sus letras I/P/R, el nombre mas largo se recorta a 4 renglones (con el
 *      nombre COMPLETO en el title) y la cabecera puede partirse en dos
 *      renglones para que los botones no se salgan de la tarjeta.
 *   C. Lo que NO se tocó: el bridge con sus 10 tablas kp_ y sus 28 handlers
 *      (el Excel sigue entrando y saliendo igual), la cabecera con sus 3
 *      botones, el explorer y el JS del visor con sintaxis válida.
 *   D. Los sellos: los 3 sitios llevan el MISMO token, no queda ninguno viejo
 *      colgado y el sello no retrocede (📦1168 · se lee del visor, no es literal).
 *   E. MORDIDAS: cada defecto tiene que poner el test en rojo. Las mutaciones
 *      se hacen EN MEMORIA: el archivo del repo no se toca.
 *
 * Correr con: node main/test-profesiograma-solo-matriz-1168.js
 * ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MOD = path.join(ROOT, 'modules', 'gestion-salud', 'perfiles-cargo-profesiograma');
const F_HTML = path.join(MOD, 'perfiles-cargo-profesiograma-viewer.html');
const F_JS = path.join(MOD, 'perfiles-cargo-profesiograma-viewer.js');
const F_COMP = path.join(MOD, 'perfiles-cargo-profesiograma-component.js');
const F_INDEX = path.join(ROOT, 'index.html');
const F_BRIDGE = path.join(ROOT, 'main', 'profesiograma-bridge.js');
const F_TEST_1162 = path.join(ROOT, 'main', 'test-profesiograma-sin-inicio-1162.js');
const F_TEST_1167 = path.join(ROOT, 'main', 'test-matriz-ipr-compacta-1167.js');
const F_TEST_MOD = path.join(ROOT, 'tests', 'profesiograma', 'test-premium-v2.js');

/* ── 📦1168 · El sello de cache-bust, sin literales (PROMPT.md, trampa 28) ──
   Un check que fija el `?v=` literal se rompe en el proximo bumpeo y su
   mutacion queda vacia sin avisar. El sello se LEE del visor y lo que se
   comprueba es que los 3 sitios lleven el MISMO, que no quede ninguno viejo
   colgado, que no retroceda al minimo que dejo este paquete y que ningun test
   del 3.1.3 lo fije como literal (todos lo derivan). */
const SELLO_MIN = [20261207, 9];   // [AAAAMMDD, vN] · lo que dejo este paquete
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

/* Las secciones que la 1168 quitó del submódulo. */
const QUITADAS = ['pruebas', 'recomendaciones', 'vacunacion', 'alturas'];
/* Lo que no puede quedar en el JS del visor (las APIs de esas secciones). */
const APIs_QUITADAS = ['pruebasList', 'recomendacionesList', 'vacunacionList', 'alturasList',
  'pruebasSave', 'recomendacionesSave', 'vacunacionSave', 'alturasSave',
  'pruebasDelete', 'recomendacionesDelete', 'vacunacionDelete', 'alturasDelete'];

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

/* ── Los checks ─────────────────────────────────────────────────────────── */

function evaluar(f) {
  const c = [];
  const ok = (n, cond, extra) => c.push({ name: n, ok: !!cond, extra: extra });

  const html = f.html, js = f.js, comp = f.comp, index = f.index, bridge = f.bridge;

  /* ── A. Quedan 2 pestañas y ninguna de las quitadas ── */
  const tabs = (html.match(/<button class="tab/g) || []).length;
  ok('A1 el submódulo tiene 2 pestañas (Matriz de Exámenes y Perfiles de Cargo)',
     tabs === 2 && html.includes('data-view="matriz"') && html.includes('data-view="explorer"'),
     'tabs: ' + tabs);
  ok('A2 no queda ninguna pestaña de las secciones quitadas',
     QUITADAS.every(v => !html.includes('data-view="' + v + '"')));
  ok('A3 la vista del explorer sigue en el HTML',
     html.includes('id="view-explorer"') && html.includes('explorer-host'));
  ok('A4 no queda ninguna vista de las secciones quitadas',
     QUITADAS.every(v => !html.includes('id="view-' + v + '"')));
  ok('A5 no queda ninguna línea de código de las secciones quitadas',
     !js.includes('loadPruebas') && !js.includes('renderPruebas') &&
     !js.includes('loadVacunacion') && !js.includes('loadAlturas') &&
     !js.includes('loadRecomendaciones') && !js.includes('state.pruebas') &&
     !js.includes('state.vacunas') && !js.includes('state.alturas') &&
     !js.includes('state.recomendaciones') &&
     APIs_QUITADAS.every(a => !js.includes(a)));

  /* ── B. La gestión de los tipos de examen se mudó a la Matriz ── */
  const iMatriz = html.indexOf('id="matriz-body"');
  const iTipos = html.indexOf('id="tipos-examen-body"');
  const iExplorer = html.indexOf('id="view-explorer"');
  ok('B1 la tarjeta de Tipos de Examen está dentro de la vista de la Matriz',
     iTipos > iMatriz && iTipos > 0 && iTipos < iExplorer,
     'matriz: ' + iMatriz + ' · tipos: ' + iTipos + ' · explorer: ' + iExplorer);
  ok('B2 el botón "Nuevo Tipo de Examen" sigue (para agregar columnas)',
     html.includes('id="btn-new-tipo-examen"'));
  ok('B3 el botón de nuevo tipo de examen NO está duplicado: vive solo en el panel',
     !/id="btn-new-tipo-examen-matriz"/.test(html) && /id="btn-new-tipo-examen"/.test(html),
     'en la cabecera: ' + html.includes('btn-new-tipo-examen-matriz') +
     ' · en el panel: ' + html.includes('id="btn-new-tipo-examen"'));
  ok('B4 la Matriz carga los tipos de examen al abrirse',
     /renderMatriz\(\);\s*\n\s*\/\/ [^\n]*\n\s*\/\/ [^\n]*\n\s*loadTiposExamen\(\);/.test(js));
  ok('B5 la Matriz NO corta los tipos de examen: muestra los mismos que la lista',
     /const cols = tiposExamen \|\| \[\];/.test(js) && !js.includes('slice(0, 12)'),
     'corte a 12: ' + (js.includes('slice(0, 12)') ? 'SI (mal)' : 'no'));
  ok('B6 el puente importa los tipos siempre activos: la lista y la Matriz ven el mismo conjunto',
     /INSERT INTO kp_tipo_examen \(id, nombre, categoria, orden, activo, created_at, updated_at\)\s*\n\s*VALUES \(\?, \?, \?, \?, 1, \?, \?\)/.test(bridge),
     'el import mete activo = 1');
  ok('B7 el formulario de tipo de examen no manda "activo": todo tipo guardado queda activo',
     !/name:\s*'activo'/.test(js) && !/data\.activo\s*=/.test(js));

  /* ── B8. El panel de Tipos de Examen: inline y CERRADO por defecto ── */
  const panelHtml = (/<div[^>]*id="tipos-examen-panel"[^>]*>/.exec(html) || [''])[0];
  ok('B8 el panel de Tipos de Examen arranca CERRADO (la Matriz es la pantalla de trabajo)',
     panelHtml !== '' && !/is-open/.test(panelHtml), panelHtml || 'no se encontro el panel');
  ok('B9 el botón que abre el panel existe, apunta al panel y lleva el contador',
     html.includes('id="btn-toggle-tipos-examen"') &&
     html.includes('aria-controls="tipos-examen-panel"') &&
     html.includes('id="badge-tipos-examen"') &&
     js.includes('badge-tipos-examen'),
     'boton: ' + html.includes('btn-toggle-tipos-examen') +
     ' · contador: ' + html.includes('badge-tipos-examen'));
  ok('B10 el panel se abre y se cierra con la clase is-open (slide-down)',
     js.includes("panel.classList.toggle('is-open'") &&
     /\.pcp-inline-panel\.is-open/.test(html) &&
     /max-height: 0;/.test(html),
     'css: ' + /\.pcp-inline-panel\.is-open/.test(html));
  ok('B11 la columna DESCRIPCIÓN de la lista solo se dibuja si algún tipo la tiene',
     js.includes('conDescripcion') &&
     /data\.some\(t => t\.descripcion/.test(js) &&
     /colDesc = conDescripcion \?/.test(js));

  /* ── B9. El encabezado de la Matriz (📦1168) ── */
  ok('B12 el titulo de cada tipo de examen lleva el nombre COMPLETO en el title',
     /col-examen-nombre" title="\$\{escapeHTML\(t\.nombre\)\}"/.test(js),
     'span con title: ' + js.includes('col-examen-nombre'));
  ok('B13 el nombre del tipo se recorta a 4 renglones (el titulo mas largo estiraba la fila a 165 px)',
     /\.data-table th\.col-examen \.col-examen-nombre \{[^}]*-webkit-line-clamp:\s*4;/.test(html),
     'clamp: ' + /-webkit-line-clamp:\s*4;/.test(html));
  ok('B14 los titulos van pegados a sus letras I/P/R (abajo, no al techo de la fila)',
     /\.data-table th\.col-examen \{[^}]*vertical-align:\s*bottom;/.test(html),
     'vertical-align: ' + /vertical-align:\s*bottom;/.test(html));
  ok('B15 la cabecera de la tarjeta puede partirse en dos renglones: los botones no se salen',
     /\.data-card-header \{[^}]*flex-wrap:\s*wrap;/.test(html) &&
     /\.data-card-title \{[^}]*min-width:\s*0;/.test(html) &&
     /\.data-card-actions \{[^}]*justify-content:\s*flex-end;/.test(html) &&
     /\.search-box \{[^}]*min-width:\s*180px;/.test(html),
     'header: ' + /\.data-card-header \{[^}]*flex-wrap:\s*wrap;/.test(html));
  /* ── C. Lo que NO se tocó ── */
  ok('C1 el bridge sigue: sus 10 tablas kp_ y sus handlers de lectura',
     ['kp_cargo', 'kp_cargo_examen', 'kp_tipo_examen', 'kp_descripcion_prueba',
      'kp_recomendacion', 'kp_altura_requisito', 'kp_vacuna', 'kp_vacunacion_cargo',
      'kp_grupo_ocupacional', 'kp_profesiograma'].every(t => bridge.includes(t)) &&
     ['profesiograma:pruebas:list', 'profesiograma:vacunacion:list',
      'profesiograma:alturas:list', 'profesiograma:recomendaciones:list',
      'profesiograma:import-excel', 'profesiograma:export-excel']
      .every(h => bridge.includes(h)));
  ok('C2 la cabecera conserva sus 3 botones (Importar / Exportar / Volver)',
     html.includes('id="btn-import"') && html.includes('id="btn-export"') && html.includes('id="btn-back"'));
  ok('C3 el explorer conserva su markup y su carga perezosa',
     html.includes('id="explorerRoot"') && html.includes('id="exp-breadcrumb"') &&
     js.includes("name === 'explorer' && !state.explorerLoaded"));
  ok('C4 la Matriz sigue abriendo por defecto',
     js.includes("switchView('matriz');") && js.includes("view: 'matriz'"));
  ok('C5 el JS del visor tiene sintaxis valida',
     (function () { try { new Function(js); return true; } catch (e) { return false; } })());
  ok('C6 el mapa de etiquetas del breadcrumb solo tiene las 2 vistas',
     js.includes("matriz: 'Matriz de Exámenes'") && js.includes("explorer: 'Perfiles de Cargo'") &&
     QUITADAS.every(v => !new RegExp("(^|[\\s{,])" + v + ": '").test(js)));

  /* ── D. Los sellos ── */
  const sello = selloDe(html);
  ok('D0 el sello del visor tiene el formato PCP-AAAAMMDD-vN-descripcion',
     /^PCP-\d{8}-v\d+-[a-z0-9-]+$/.test(sello), sello || 'no se encontro');
  ok('D1 los 3 sitios llevan el MISMO sello (el token se mueve con cada cambio)',
     sello !== '' &&
     html.includes('viewer.js?v=' + sello) &&
     comp.includes('viewer.html?v=' + sello) &&
     index.includes('component.js?v=' + sello), sello);
  ok('D2 no queda NINGUN sello viejo colgado en los 3 sitios',
     tokensDe(html).length === 1 && tokensDe(comp).length === 1 && tokensDe(index).length === 1 &&
     tokensDe(html)[0] === tokensDe(comp)[0] && tokensDe(html)[0] === tokensDe(index)[0],
     'html: ' + tokensDe(html).join(',') + ' · comp: ' + tokensDe(comp).join(',') +
     ' · index: ' + tokensDe(index).join(','));
  ok('D3 el sello no retrocede al minimo que dejo la 1168',
     noRetrocede(sello, SELLO_MIN), sello + ' · minimo: ' + SELLO_MIN.join('/'));
  ok('D4 los tests del 3.1.3 NO fijan el sello como literal (lo derivan, para que no caduque)',
     !fijaVigente(fs.readFileSync(F_TEST_1162, 'utf8'), sello) &&
     !fijaVigente(fs.readFileSync(F_TEST_1167, 'utf8'), sello) &&
     !fijaVigente(fs.readFileSync(F_TEST_MOD, 'utf8'), sello) &&
     !fijaVigente(fs.readFileSync(__filename, 'utf8'), sello), sello);

  return c;
}

/* ── Arranque ───────────────────────────────────────────────────────────── */

(function () {
  const base = {
    html: fs.readFileSync(F_HTML, 'utf8').replace(/\r\n/g, '\n'),
    js: fs.readFileSync(F_JS, 'utf8').replace(/\r\n/g, '\n'),
    comp: fs.readFileSync(F_COMP, 'utf8').replace(/\r\n/g, '\n'),
    index: fs.readFileSync(F_INDEX, 'utf8').replace(/\r\n/g, '\n'),
    bridge: fs.readFileSync(F_BRIDGE, 'utf8').replace(/\r\n/g, '\n')
  };

  const checks = evaluar(base);

  /* ── E: las mordidas ──────────────────────────────────────────────────── */
  const MORDIDAS = [
    {
      n: 'vuelve la pestaña "Descripción de Pruebas"',
      quieto: 'A1/A2',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '        <button class="tab" data-view="explorer">',
          '        <button class="tab" data-view="pruebas">Pruebas</button>\n        <button class="tab" data-view="explorer">');
      }
    },
    {
      n: 'vuelve la vista #view-pruebas',
      quieto: 'A4',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '    <div class="view explorer-host" id="view-explorer">',
          '    <div class="view" id="view-pruebas"></div>\n    <div class="view explorer-host" id="view-explorer">');
      }
    },
    {
      n: 'vuelve el codigo de las secciones quitadas',
      quieto: 'A5',
      aplicar: function (f) {
        f.js = mutar(f.js,
          '    // ━━━ TIPOS DE EXAMEN (columnas de la matriz) ━━━',
          '    async function loadPruebas() {}\n\n    // ━━━ TIPOS DE EXAMEN (columnas de la matriz) ━━━');
      }
    },
    {
      n: 'la tarjeta de Tipos de Examen se va de la Matriz',
      quieto: 'B1',
      aplicar: function (f) {
        f.html = mutar(f.html, 'id="tipos-examen-body"', 'id="tipos-examen-body-x"');
      }
    },
    {
      n: 'el botón "Nuevo Tipo de Examen" desaparece',
      quieto: 'B2',
      aplicar: function (f) {
        f.html = mutar(f.html, 'id="btn-new-tipo-examen"', 'id="btn-new-tipo-examen-x"');
      }
    },
    {
      n: 'la Matriz deja de cargar los tipos de examen',
      quieto: 'B4',
      aplicar: function (f) {
        f.js = mutar(f.js,
          '                renderMatriz();\n' +
          '                // 📦1168 · Los tipos de examen (las columnas) se administran en la\n' +
          '                // tarjeta que ahora vive dentro de la Matriz.\n' +
          '                loadTiposExamen();\n',
          '                renderMatriz();\n');
      }
    },
    {
      n: 'el explorer se va del submódulo',
      quieto: 'A3',
      aplicar: function (f) {
        f.html = mutar(f.html, 'id="view-explorer"', 'id="view-explorer-x"');
      }
    },
    {
      n: 'el bridge pierde los handlers de las secciones (los datos dejan de entrar)',
      quieto: 'C1',
      aplicar: function (f) {
        f.bridge = mutar(f.bridge, "ipcMain.handle('profesiograma:pruebas:list'", "ipcMain.handle('profesiograma:pruebasXlist'");
      }
    },
    {
      n: 'vuelve el corte de 12 columnas en la Matriz',
      quieto: 'B5',
      aplicar: function (f) {
        f.js = mutar(f.js,
          '        const cols = tiposExamen || [];',
          '        const cols = (tiposExamen || []).slice(0, 12);');
      }
    },    {
      n: 'el panel de tipos de examen arranca abierto',
      quieto: 'B8',
      aplicar: function (f) {
        f.html = mutar(f.html,
          'class="pcp-inline-panel" id="tipos-examen-panel"',
          'class="pcp-inline-panel is-open" id="tipos-examen-panel"');
      }
    },    {
      n: 'el sello del visor vuelve al viejo',
      quieto: 'D1',
      aplicar: function (f) {
        f.html = mutar(f.html, 'viewer.js?v=' + SELLO_ACTUAL, 'viewer.js?v=' + SELLO_MUERTO);
      }
    },    {
      n: 'el recorte de 4 renglones se cae (el titulo mas largo vuelve a estirar la fila)',
      quieto: 'B13',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '            -webkit-line-clamp: 4;',
          '            -webkit-line-clamp: 12;');
      }
    },    {
      n: 'los titulos de los tipos vuelven al techo de la fila',
      quieto: 'B14',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '            vertical-align: bottom;',
          '            vertical-align: top;');
      }
    },    {
      n: 'la cabecera no se parte y los botones se salen de la tarjeta',
      quieto: 'B15',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '            flex-wrap: wrap;\n            border-bottom: 1px solid var(--border);',
          '            border-bottom: 1px solid var(--border);');
      }
    },    {
      n: 'el titulo de cada tipo pierde el nombre completo (queda solo el recorte)',
      quieto: 'B12',
      aplicar: function (f) {
        f.js = mutar(f.js,
          '<span class="col-examen-nombre" title="' + D + '{escapeHTML(t.nombre)}">',
          '<span class="col-examen-nombre">');
      }
    }
  ];

  let mordidasVacias = 0, mordidasMuertas = 0;
  MORDIDAS.forEach(function (m) {
    const copia = { html: base.html, js: base.js, comp: base.comp, index: base.index, bridge: base.bridge };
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
  console.log('✅ El 3.1.3 se queda con la Matriz de Exámenes y Perfiles de Cargo, sin romper lo demás');
})();
