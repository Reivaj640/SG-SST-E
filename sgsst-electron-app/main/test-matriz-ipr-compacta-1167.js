/* ============================================================
 * K+AIR · Test propio — La Matriz de Exámenes (3.1.3) compacta (📦1167)
 * ============================================================
 * El owner miró la Matriz de Exámenes (3.1.3 Perfiles de Cargo y Profesograma)
 * y preguntó dos cosas: qué tamaño de fuente tiene la columna DESCRIPCIÓN y
 * cuánto espacio hay entre cada casilla de I, P y R. Pidió juntarlas y bajar un
 * punto la fuente de la descripción. Después pidió lo mismo para las columnas
 * GRUPO y CARGO.
 *
 * LA MEDICIÓN (esta es la parte importante del test):
 *   - La fuente de la columna Descripción era 0.8rem (12,8px con raíz de 16px).
 *   - El espacio entre las casillas I/P/R NO venía de `.ipr-group { gap: 4px }`:
 *     esa clase existe en el CSS pero NO se usa. En la matriz cada chip va en su
 *     propia <td>, así que el aire real era el padding de la celda (10px 12px):
 *     12px + 12px = 24px entre casillas.
 *   - Las columnas GRUPO y CARGO usaban la fuente general de la tabla: 0.85rem
 *     (13,6px).
 *
 * Lo que este test protege:
 *   A. La medición: el chip mide 28px, la celda general trae 12px de padding y
 *      la tabla usa 0.85rem.
 *   B. Lo que se cambió: padding compacto de 2px, chip centrado, descripción a
 *      0.75rem y GRUPO/CARGO a 0.8rem.
 *   C. MONTADO en un DOM real (jsdom) con el CSS y el marcado REALES: el espacio
 *      entre casillas es 4px (no 24), la columna mide 32px (no 52), la fuente de
 *      la descripción es 12px, GRUPO y CARGO son 12,8px, la letra I/P/R sigue
 *      alineada con su chip y la fila no pierde su alto (padding vertical 10px).
 *   D. Los sellos: los 3 sitios llevan el MISMO token, no queda ninguno viejo
 *      colgado y el sello no retrocede (📦1168 · se lee del visor, no es literal).
 *   E. MORDIDAS: cada defecto tiene que poner el test en rojo. Las mutaciones se
 *      hacen EN MEMORIA: el archivo del repo no se toca.
 *
 * Correr con: node main/test-matriz-ipr-compacta-1167.js
 * ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const { JSDOM } = require(path.join(ROOT, 'node_modules', 'jsdom'));
const MOD = path.join(ROOT, 'modules', 'gestion-salud', 'perfiles-cargo-profesiograma');
const F_HTML = path.join(MOD, 'perfiles-cargo-profesiograma-viewer.html');
const F_JS = path.join(MOD, 'perfiles-cargo-profesiograma-viewer.js');
const F_COMP = path.join(MOD, 'perfiles-cargo-profesiograma-component.js');
const F_INDEX = path.join(ROOT, 'index.html');
const F_TEST_1162 = path.join(ROOT, 'main', 'test-profesiograma-sin-inicio-1162.js');
const F_TEST_MOD = path.join(ROOT, 'tests', 'profesiograma', 'test-premium-v2.js');

/* ── 📦1168 · El sello de cache-bust, sin literales (PROMPT.md, trampa 28) ──
   Un check que fija el `?v=` literal se rompe en el proximo bumpeo y su
   mutacion queda vacia sin avisar. El sello se LEE del visor y lo que se
   comprueba es que los 3 sitios lleven el MISMO, que no quede ninguno viejo
   colgado, que no retroceda al minimo que dejo este paquete y que ningun test
   del 3.1.3 lo fije como literal (todos lo derivan). */
const SELLO_MIN = [20261207, 5];   // [AAAAMMDD, vN] · lo que dejo este paquete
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

/* ── Utilidades ─────────────────────────────────────────────────────────── */

function contar(src, txt) { return src.split(txt).length - 1; }

function mutar(texto, de, a) {
  const n = contar(texto, de);
  if (n !== 1) throw new Error('el ancla de la mordida aparece ' + n + ' veces: ' + JSON.stringify(de.slice(0, 70)));
  const salida = texto.split(de).join(a);
  if (salida === texto) throw new Error('la mordida no cambio nada: ' + JSON.stringify(de.slice(0, 70)));
  return salida;
}

/* El CSS real del visor (todos sus bloques <style>) */
function extraerCss(html) {
  const partes = [];
  const re = /<style[^>]*>([\s\S]*?)<\/style>/g;
  let m;
  while ((m = re.exec(html)) !== null) partes.push(m[1]);
  return partes.join('\n');
}

/* El marcado REAL que arma el JS (con los ${} del template ya resueltos).
   La clase NO se exige: si una mordida la quita, el marcado tiene que seguir
   armándose (para que caiga la medicion del padding, que es lo que importa). */
function markupChipTd(js) {
  const m = js.match(/<td[^>]*><span class="\$\{Iclass\.trim\(\)\}"[\s\S]*?<\/td>/);
  return m ? m[0].replace(/\$\{[^}]*\}/g, 'ipr-cell on') : null;
}
function markupThLetra(js) {
  const m = js.match(/<th[^>]*>I<\/th>/);
  return m ? m[0] : null;
}
function markupTdDesc(js) {
  const m = js.match(/<td style="max-width:240px[^"]*">/);
  return m ? m[0] : null;
}
function markupTdGrupo(js) {
  const m = js.match(/<td[^>]*>\$\{escapeHTML\(\(c\.grupoOcupacional[\s\S]*?<\/td>/);
  return m ? m[0].replace(/\$\{[^}]*\}/g, 'OPERATIVO') : null;
}
function markupTdCargo(js) {
  const m = js.match(/<td[^>]*><strong>\$\{escapeHTML\(c\.nombre\)\}<\/strong><\/td>/);
  return m ? m[0].replace(/\$\{[^}]*\}/g, 'AUXILIAR DE COCINA') : null;
}
/* La cabecera del tipo de examen (la que sale partida en dos renglones).
   📦1168 · El nombre del tipo va dentro de un <span> (lo recorta el CSS a 4
   renglones) y el nombre COMPLETO queda en el title: el marcado puede traer
   el span o no, asi que se toma hasta el primer </th>. */
function markupThTipo(js) {
  const m = js.match(/<th[^>]*colspan="3"[^>]*>[\s\S]*?<\/th>/);
  return m ? m[0].replace(/\$\{[^}]*\}/g, 'EXAMEN FISICO') : null;
}

/* ── Los checks ─────────────────────────────────────────────────────────── */

function evaluar(f) {
  const c = [];
  const ok = (n, cond, extra) => c.push({ name: n, ok: !!cond, extra: extra });

  const html = f.html, js = f.js, comp = f.comp, index = f.index;
  const css = extraerCss(html);

  /* ── A. La medición de partida ── */
  ok('A1 el chip mide 28px de ancho',
     /\.ipr-cell \{[^}]*width:\s*28px;/.test(css));
  ok('A2 la celda general de la tabla trae 12px de padding a cada lado',
     /\.data-table td \{[^}]*padding:\s*10px 12px;/.test(css));

  /* ── B. Lo que se cambió ── */
  ok('B1 las celdas de los chips llevan padding compacto de 2px',
     /\.data-table td\.ipr-td,\s*\.data-table th\.ipr-th \{ padding-left:\s*2px;\s*padding-right:\s*2px; \}/.test(css));
  ok('B2 el chip queda centrado en su celda (margin auto)',
     /\.ipr-cell \{[^}]*margin:\s*0 auto;/.test(css));
  ok('B3 el JS marca las 3 celdas del chip y las 3 letras del encabezado',
     contar(js, '<td class="ipr-td">') === 3 && contar(js, '<th class="ipr-th"') === 3,
     'td: ' + contar(js, '<td class="ipr-td">') + ' · th: ' + contar(js, '<th class="ipr-th"'));
  ok('B4 la columna Descripción baja a 0.75rem',
     /max-width:240px; color:var\(--text-muted\); font-size:0\.75rem/.test(js) &&
     !/max-width:240px; color:var\(--text-muted\); font-size:0\.8rem/.test(js));
  ok('B5 la matriz no usa .ipr-group (su gap de 4px es código muerto)',
     js.indexOf('ipr-group') === -1);
  ok('B6 el JS marca las celdas de GRUPO y de CARGO',
     contar(js, '<td class="col-grupo">') === 1 && contar(js, '<td class="col-cargo">') === 1,
     'grupo: ' + contar(js, '<td class="col-grupo">') + ' · cargo: ' + contar(js, '<td class="col-cargo">'));
  ok('B7 las columnas GRUPO y CARGO bajan a 0.8rem',
     /\.data-table td\.col-grupo,\s*\.data-table td\.col-cargo \{ font-size:\s*0\.8rem; \}/.test(css));
  ok('B8 el JS marca las cabeceras de los tipos de examen',
     contar(js, '<th class="col-examen" colspan="3"') === 1,
     'cabeceras: ' + contar(js, '<th class="col-examen" colspan="3"'));
  ok('B9 los titulos de los tipos de examen bajan a 0.72rem',
     // 📦1168 · La regla se partio en varias lineas (llevo el tope de ancho),
     // asi que el check no la busca en una sola linea: mira el bloque entero.
     /\.data-table th\.col-examen \{[^}]*font-size:\s*0\.72rem;/.test(css));

  /* ── C. El DOM real: lo que quedó armado ── */
  const tdGrupo = markupTdGrupo(js);
  const tdCargo = markupTdCargo(js);
  const tdChip = markupChipTd(js);
  const thLetra = markupThLetra(js);
  const thTipo = markupThTipo(js);
  const tdDesc = markupTdDesc(js);

  if (!tdGrupo || !tdCargo || !tdChip || !thLetra || !thTipo || !tdDesc) {
    ok('C0 el JS arma el marcado de la matriz (grupo, cargo, celda del chip, letra, titulo y descripción)', false,
       'grupo: ' + !!tdGrupo + ' · cargo: ' + !!tdCargo + ' · chip: ' + !!tdChip +
       ' · letra: ' + !!thLetra + ' · titulo: ' + !!thTipo + ' · desc: ' + !!tdDesc);
    return c;
  }

  let dom;
  try {
    dom = new JSDOM('<!doctype html><html><head><style>' + css + '</style></head><body>' +
      '<table class="data-table"><thead><tr>' + thTipo + thLetra + '<th>GRUPO</th></tr></thead><tbody><tr>' +
      tdGrupo + tdCargo + tdChip + tdChip + tdDesc + '<td>ADMINISTRATIVO</td>' +
      '</tr></tbody></table></body></html>');
  } catch (e) {
    ok('C0 el CSS real se monta en un DOM real', false, e.message);
    return c;
  }

  const w = dom.window;
  const d = w.document;
  /* Los elementos se toman por POSICION (no por la clase que se mide): asi una
     mordida que quita la clase se ve en la medicion, y no en un error. */
  const celdas = d.querySelectorAll('tbody td');
  const csGrupo = w.getComputedStyle(celdas[0]);  /* columna GRUPO */
  const csCargo = w.getComputedStyle(celdas[1]);  /* columna CARGO */
  const csTd = w.getComputedStyle(celdas[2]);     /* celda del chip */
  const ths = d.querySelectorAll('thead th');
  const csTipo = w.getComputedStyle(ths[0]);   /* titulo del tipo de examen */
  const csTh = w.getComputedStyle(ths[1]);     /* letra I/P/R */
  const csOtro = w.getComputedStyle(ths[2]);   /* una cabecera normal (GRUPO) */
  const csChip = w.getComputedStyle(d.querySelector('tbody span'));   /* el chip */
  const csDesc = w.getComputedStyle(celdas[4]);    /* celda de Descripcion */
  const csTabla = w.getComputedStyle(celdas[5]);   /* celda normal de la tabla */

  const padL = parseFloat(csTd.paddingLeft);
  const padR = parseFloat(csTd.paddingRight);
  const aire = padL + padR;                       /* el espacio entre dos casillas */
  const anchoCol = parseFloat(csChip.width) + padL + padR;

  ok('C1 entre dos casillas hay 4px (no los 24px de antes)',
     aire === 4, 'aire: ' + aire + 'px (' + csTd.paddingLeft + ' + ' + csTd.paddingRight + ')');
  ok('C2 la columna del chip mide 32px (antes 52px: se recuperaron 20px por celda)',
     anchoCol === 32, 'ancho: ' + anchoCol + 'px');
  ok('C3 la fuente de la Descripción es 12px y es mas chica que la de la tabla (13,6px)',
     csDesc.fontSize === '12px' && csTabla.fontSize === '13.6px' && csDesc.fontSize !== csTabla.fontSize,
     'desc: ' + csDesc.fontSize + ' · tabla: ' + csTabla.fontSize);
  ok('C4 la letra I/P/R y su chip tienen el mismo padding (siguen alineados)',
     csTh.paddingLeft === csTd.paddingLeft && csTh.paddingRight === csTd.paddingRight,
     'th: ' + csTh.paddingLeft + '/' + csTh.paddingRight + ' · td: ' + csTd.paddingLeft + '/' + csTd.paddingRight);
  ok('C5 el chip queda centrado en su celda (margin auto)',
     csChip.marginLeft === 'auto' && csChip.marginRight === 'auto',
     'margin: ' + csChip.marginLeft + ' ' + csChip.marginRight);
  ok('C6 la fila no pierde su alto (padding vertical de 10px)',
     csTd.paddingTop === '10px' && csTd.paddingBottom === '10px',
     'vertical: ' + csTd.paddingTop + '/' + csTd.paddingBottom);
  ok('C7 las columnas GRUPO y CARGO quedaron en 12,8px (0.8rem), mas chicas que la tabla',
     csGrupo.fontSize === '12.8px' && csCargo.fontSize === '12.8px' &&
     csGrupo.fontSize !== csTabla.fontSize && csCargo.fontSize !== csTabla.fontSize,
     'grupo: ' + csGrupo.fontSize + ' · cargo: ' + csCargo.fontSize + ' · tabla: ' + csTabla.fontSize);
  ok('C8 el titulo del tipo de examen quedo en 11,52px (0.72rem): mas chico que las otras cabeceras (12,48px) y mas grande que sus letras I/P/R (10,4px)',
     csTipo.fontSize === '11.52px' && csOtro.fontSize === '12.48px' && csTh.fontSize === '10.4px' &&
     parseFloat(csTipo.fontSize) < parseFloat(csOtro.fontSize) &&
     parseFloat(csTipo.fontSize) > parseFloat(csTh.fontSize),
     'titulo: ' + csTipo.fontSize + ' · otras cabeceras: ' + csOtro.fontSize + ' · letras I/P/R: ' + csTh.fontSize);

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
  ok('D3 el sello no retrocede al minimo que dejo la 1167',
     noRetrocede(sello, SELLO_MIN), sello + ' · minimo: ' + SELLO_MIN.join('/'));
  ok('D4 los tests del 3.1.3 NO fijan el sello como literal (lo derivan, para que no caduque)',
     !fijaVigente(fs.readFileSync(F_TEST_1162, 'utf8'), sello) &&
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
    index: fs.readFileSync(F_INDEX, 'utf8').replace(/\r\n/g, '\n')
  };

  const checks = evaluar(base);

  /* ── E: las mordidas ──────────────────────────────────────────────────── */
  const MORDIDAS = [
    {
      n: 'el padding de las celdas del chip vuelve a 12px',
      quieto: 'C1',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '.data-table td.ipr-td,\n        .data-table th.ipr-th { padding-left: 2px; padding-right: 2px; }',
          '.data-table td.ipr-td,\n        .data-table th.ipr-th { padding-left: 12px; padding-right: 12px; }');
      }
    },
    {
      n: 'la regla compacta de las celdas desaparece',
      quieto: 'C1',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '.data-table td.ipr-td,\n        .data-table th.ipr-th { padding-left: 2px; padding-right: 2px; }',
          '/* regla compacta borrada */');
      }
    },
    {
      n: 'la fuente de la Descripcion vuelve a 0.8rem',
      quieto: 'C3',
      aplicar: function (f) {
        f.js = mutar(f.js,
          'max-width:240px; color:var(--text-muted); font-size:0.75rem',
          'max-width:240px; color:var(--text-muted); font-size:0.8rem');
      }
    },
    {
      n: 'la celda del chip deja de llevar la clase ipr-td',
      quieto: 'C1',
      aplicar: function (f) {
        f.js = mutar(f.js, '<td class="ipr-td"><span class="${Iclass.trim()}"', '<td><span class="${Iclass.trim()}"');
      }
    },
    {
      n: 'la letra I/P/R deja de llevar la clase ipr-th (se descentra de su chip)',
      quieto: 'C4',
      aplicar: function (f) {
        f.js = mutar(f.js, '<th class="ipr-th" style="text-align:center; font-size:0.65rem">I</th>',
                               '<th style="text-align:center; font-size:0.65rem">I</th>');
      }
    },
    {
      n: 'el chip deja de estar centrado (se quita el margin auto)',
      quieto: 'C5',
      aplicar: function (f) {
        f.html = mutar(f.html, 'margin: 0 auto; /* 📦1167 · el chip queda centrado bajo su letra I/P/R */\n', '');
      }
    },
    {
      n: 'las columnas GRUPO y CARGO vuelven a la fuente de la tabla',
      quieto: 'C7',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '.data-table td.col-grupo,\n        .data-table td.col-cargo { font-size: 0.8rem; }',
          '/* las columnas vuelven a la fuente general */');
      }
    },
    {
      n: 'los titulos de los tipos de examen vuelven a la fuente compartida',
      quieto: 'C8',
      aplicar: function (f) {
        f.html = mutar(f.html,
          '.data-table th.col-examen {\n            font-size: 0.72rem;',
          '.data-table th.col-examen {\n            /* los titulos vuelven a la fuente compartida */');
      }
    },
    {
      n: 'el sello del visor vuelve al viejo',
      quieto: 'D1',
      aplicar: function (f) {
        f.html = mutar(f.html, 'viewer.js?v=' + SELLO_ACTUAL, 'viewer.js?v=' + SELLO_MUERTO);
      }
    }
  ];

  let mordidasVacias = 0, mordidasMuertas = 0;
  MORDIDAS.forEach(function (m) {
    const copia = { html: base.html, js: base.js, comp: base.comp, index: base.index };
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
  console.log('✅ La Matriz de Exámenes (3.1.3) junta las casillas I/P/R y achica las tres columnas de texto');
})();
