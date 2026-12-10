// main/test-plan-colapsable-1180.js
// 📦1180 · El colapzable del Gantt del Plan de Trabajo: el chevron del titulo
// de la carpeta (y el de TODAS las carpetas) no ocultaba nada.
//
// -- Por qué este test existe --
// El owner hizo clic en el icono de "MEDICINA PREVENTIVA Y DE..." y no pasó
// nada; ni en ese ni en ningún otro. La causa NO era el clic: el manejador
// existía y el chevron rotaba. La causa era que **las filas de una carpeta son
// HERMANAS de la fila de carpeta** (cada fila es su propio grid, así que no se
// pueden anidar), y la única regla CSS de `is-closed` rotaba el chevron: no
// había NADA que escondiera las filas. El icono "funcionaba" a medias y el
// owner lo leía como "no funciona".
//
// Lo que este test fija:
//   1. El clic en el chevron OCULTA las filas de esa carpeta (y las vuelve a
//      mostrar al clic siguiente), en el sitio: la tabla no se rehace.
//   2. Las filas se crean SIEMPRE (aunque la carpeta arranque cerrada), y
//      arrancan ocultas si la carpeta está cerrada.
//   3. Cada fila sabe de qué carpeta es, y el CSS de `is-hidden` la esconde.
//   4. El control declara si la carpeta está abierta (`aria-expanded`).
//   5. Los sellos del iframe suben y los viejos se van.
//
// Uso: node main/test-plan-colapsable-1180.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');

const ORIGINAL = {
    vista: leer('modules/gestion-integral/plan-trabajo/plan-view.html'),
    logica: leer('modules/gestion-integral/plan-trabajo/plan-trabajo-logic.js'),
    idx: leer('index.html')
};

// Mutar sin usar String.replace con $ (trampa del PROMPT.md).
function mutar(texto, antes, despues) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' + String(antes).slice(0, 70));
    }
    return partes.join(despues);
}

// ── Extraer funciones del archivo ─────────────────────────────────────────
function extraerFns(src, nombres) {
    let out = '';
    nombres.forEach(function (n) {
        const i = src.indexOf('function ' + n + '(');
        if (i < 0) throw new Error('no se encontro la funcion ' + n);
        const j = src.indexOf('\n}\n', i);
        if (j < 0) throw new Error('no se pudo cerrar la funcion ' + n);
        out += src.slice(i, j + 3) + '\n';
    });
    return out;
}
function cuerpoDe(src, nombre) {
    const i = src.indexOf('function ' + nombre + '(');
    if (i < 0) return '';
    const j = src.indexOf('\n}\n', i);
    return j < 0 ? '' : src.slice(i, j + 3);
}

// ── El barrido de CJK / cirilico / hangul ─────────────────────────────────
function barrido(s) {
    const malas = [];
    for (const c of String(s || '')) {
        const q = c.codePointAt(0);
        const esCJK = (q >= 0x4e00 && q <= 0x9fff) || (q >= 0x3400 && q <= 0x4dbf) ||
                      (q >= 0xf900 && q <= 0xfaff) || (q >= 0x3000 && q <= 0x303f) ||
                      (q >= 0xff00 && q <= 0xffef);
        const esCirilico = (q >= 0x0400 && q <= 0x04ff) || (q >= 0x0500 && q <= 0x052f);
        const esHangul = (q >= 0xac00 && q <= 0xd7af) || (q >= 0x1100 && q <= 0x11ff) ||
                         (q >= 0x3130 && q <= 0x318f);
        if (esCJK || esCirilico || esHangul) malas.push('U+' + q.toString(16).toUpperCase());
    }
    return malas;
}
function eolDe(txt) {
    const s = String(txt || '');
    const crlf = (s.match(/\r\n/g) || []).length;
    const lf = (s.match(/(?<!\r)\n/g) || []).length;
    if (crlf === 0) return 'LF';
    if (lf === 0) return 'CRLF';
    return 'MIXTO';
}

// ── La pantalla se MONTA en jsdom (§7.2b) ────────────────────────────────
let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function montar(src, abierto) {
    if (!JSDOM) return { ok: false, detalle: 'jsdom no esta disponible' };
    const codigo = extraerFns(src, ['mostrarFilasDeCarpeta', 'renderGantt']);
    let dom = null;
    try {
        dom = new JSDOM('<!DOCTYPE html><html><body><div id="gantt-scroll"><div id="gantt-table"></div></div></body></html>',
            { runScripts: 'outside-only', url: 'http://localhost/' });
    } catch (e) {
        return { ok: false, detalle: 'jsdom no pudo crear el DOM: ' + (e && e.message) };
    }
    const w = dom.window;
    const d = w.document;
    const ARBOL = [{
        nombre: 'MEDICINA PREVENTIVA Y DE...',
        abierto: abierto,
        _ref: { expanded: abierto },
        hijos: [
            { id: 1, nombre: 'Revision y actualizacion', est: { 2: 'C' }, _ref: {} },
            { id: 2, nombre: 'Actualizacion de formatos', est: { 3: 'C' }, _ref: {} }
        ],
        grupos: [{ nombre: 'SVE', hijos: [{ id: 3, nombre: 'Planear', est: {}, _ref: {} }] }]
    }];
    const sandbox = {
        document: d, window: w, console: console,
        MESES: MESES, ARBOL: ARBOL, actSel: null, log: function () {}
    };
    sandbox.$ = function (s, c) { return (c || d).querySelector(s); };
    sandbox.$all = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
    vm.createContext(sandbox);
    try {
        vm.runInContext(codigo, sandbox);
    } catch (e) {
        return { ok: false, detalle: 'el bloque tiro: ' + (e && e.message) };
    }
    if (typeof sandbox.renderGantt !== 'function') {
        return { ok: false, detalle: 'no quedo definida renderGantt' };
    }
    sandbox.renderGantt();
    return { ok: true, w: w, d: d, sandbox: sandbox };
}

// ── El mismo Gantt con DOS carpetas ───────────────────────────────────
function montarDos(src) {
    if (!JSDOM) return { ok: false, detalle: 'jsdom no esta disponible' };
    const codigo = extraerFns(src, ['mostrarFilasDeCarpeta', 'renderGantt']);
    let dom = null;
    try {
        dom = new JSDOM('<!DOCTYPE html><html><body><div id="gantt-scroll"><div id="gantt-table"></div></div></body></html>',
            { runScripts: 'outside-only', url: 'http://localhost/' });
    } catch (e) {
        return { ok: false, detalle: 'jsdom no pudo crear el DOM: ' + (e && e.message) };
    }
    const w = dom.window;
    const d = w.document;
    const ARBOL = [
        {
            nombre: 'MEDICINA PREVENTIVA Y DE...', abierto: true, _ref: { expanded: true },
            hijos: [
                { id: 1, nombre: 'Revision', est: {}, _ref: {} },
                { id: 2, nombre: 'Formatos', est: {}, _ref: {} }
            ],
            grupos: []
        },
        {
            nombre: 'GESTION HUMANA', abierto: true, _ref: { expanded: true },
            hijos: [{ id: 3, nombre: 'Ausentismo', est: {}, _ref: {} }],
            grupos: [{ nombre: 'SVE', hijos: [{ id: 4, nombre: 'Planear', est: {}, _ref: {} }] }]
        }
    ];
    const sandbox = {
        document: d, window: w, console: console,
        MESES: MESES, ARBOL: ARBOL, actSel: null, log: function () {}
    };
    sandbox.$ = function (s, c) { return (c || d).querySelector(s); };
    sandbox.$all = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
    vm.createContext(sandbox);
    try {
        vm.runInContext(codigo, sandbox);
    } catch (e) {
        return { ok: false, detalle: 'el bloque tiro: ' + (e && e.message) };
    }
    sandbox.renderGantt();
    return { ok: true, w: w, d: d, sandbox: sandbox };
}

// Las filas de UNA carpeta que se ven (las que no llevan `is-hidden`).
function visiblesDe(d, clave) {
    const filas = d.querySelectorAll('[data-carpeta-hijo="' + clave + '"]');
    let v = 0;
    for (let i = 0; i < filas.length; i++) if (!filas[i].classList.contains('is-hidden')) v++;
    return { visibles: v, total: filas.length };
}

// Las filas que se VEN: las que no llevan la clase `is-hidden`.
function visibles(d) {
    const todas = d.querySelectorAll('.kair-grow--act, .kair-grow--sub');
    let v = 0;
    for (let i = 0; i < todas.length; i++) if (!todas[i].classList.contains('is-hidden')) v++;
    return { visibles: v, total: todas.length };
}

// ── LOS CHECKS ─────────────────────────────────────────────────────────────
function evaluar(F) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · LA CONDUCTA REAL (el Gantt montado) ══ */
    const M = montar(F.vista, true);
    ok('1) el Gantt se monta', M.ok, M.detalle || '');
    if (M.ok) {
        let v = visibles(M.d);
        ok('2) abierta: sus 4 filas (2 actividades, 1 subgrupo y 1 actividad del grupo) se ven',
            v.visibles === 4 && v.total === 4, JSON.stringify(v));
        ok('3) abierta: el chevron no esta rotado',
            M.d.querySelector('.kair-grow--folder').className.indexOf('is-closed') < 0);
        ok('4) el control declara si la carpeta esta abierta',
            M.d.querySelector('.kair-grow--folder .kair-glabel').getAttribute('aria-expanded') === 'true');

        // --- El clic en el chevron ---
        const chev = M.d.querySelector('.kair-grow--folder .chev');
        chev.dispatchEvent(new M.w.MouseEvent('click', { bubbles: true }));
        v = visibles(M.d);
        ok('5) al hacer clic, las filas de la carpeta se OCULTAN',
            v.visibles === 0 && v.total === 4, JSON.stringify(v));
        ok('6) el chevron rota (la carpeta queda cerrada)',
            M.d.querySelector('.kair-grow--folder').className.indexOf('is-closed') >= 0);
        ok('7) el control declara que ahora esta cerrada',
            M.d.querySelector('.kair-grow--folder .kair-glabel').getAttribute('aria-expanded') === 'false');
        ok('8) las filas SIGUEN en el DOM: la tabla no se rehizo',
            M.d.querySelectorAll('.kair-grow--act').length === 3);

        // --- El clic otra vez ---
        chev.dispatchEvent(new M.w.MouseEvent('click', { bubbles: true }));
        v = visibles(M.d);
        ok('9) al hacer clic otra vez, las filas VOLVEN',
            v.visibles === 4, JSON.stringify(v));
        ok('10) el chevron vuelve a su posicion',
            M.d.querySelector('.kair-grow--folder').className.indexOf('is-closed') < 0);
    }

    // --- Una carpeta que arranca CERRADA ---
    const M2 = montar(F.vista, false);
    if (M2.ok) {
        let v = visibles(M2.d);
        ok('11) cerrada desde el principio: las filas nacen ocultas',
            v.visibles === 0 && v.total === 4, JSON.stringify(v));
        ok('12) y el chevron nace rotado',
            M2.d.querySelector('.kair-grow--folder').className.indexOf('is-closed') >= 0);
        M2.d.querySelector('.kair-grow--folder .chev').dispatchEvent(new M2.w.MouseEvent('click', { bubbles: true }));
        v = visibles(M2.d);
        ok('13) al abrirla, las filas aparecen',
            v.visibles === 4, JSON.stringify(v));
    }

    // --- DOS CARPETAS: cada chevron colapsa solo la suya ---
    const MD = montarDos(F.vista);
    ok('22) el Gantt se monta con dos carpetas', MD.ok, MD.detalle || '');
    if (MD.ok) {
        const chevs = MD.d.querySelectorAll('.kair-grow--folder .chev');
        chevs[0].dispatchEvent(new MD.w.MouseEvent('click', { bubbles: true }));
        const a1 = visiblesDe(MD.d, 'c0');
        const b1 = visiblesDe(MD.d, 'c1');
        ok('23) cerrar la primera carpeta esconde SOLO sus filas',
            a1.visibles === 0 && a1.total === 2, JSON.stringify(a1));
        ok('24) la segunda carpeta no se toca',
            b1.visibles === 3 && b1.total === 3, JSON.stringify(b1));
        chevs[1].dispatchEvent(new MD.w.MouseEvent('click', { bubbles: true }));
        ok('25) cerrando la segunda tambien, cada una con lo suyo',
            visiblesDe(MD.d, 'c0').visibles === 0 && visiblesDe(MD.d, 'c1').visibles === 0);
        chevs[0].dispatchEvent(new MD.w.MouseEvent('click', { bubbles: true }));
        ok('26) al reabrir la primera, la segunda sigue cerrada',
            visiblesDe(MD.d, 'c0').visibles === 2 && visiblesDe(MD.d, 'c1').visibles === 0);
    }

    /* ══ 2 · EL CODIGO: lo que no se ve en el DOM ══ */
    const cod = F.vista;
    ok('14) el CSS esconde las filas ocultas',
        /\.kair-grow--act\.is-hidden,\.kair-grow--sub\.is-hidden\{display:none\}/.test(cod));
    ok('15) las filas se crean SIEMPRE (no solo con la carpeta abierta)',
        cod.indexOf('if (folder.abierto){') < 0);
    ok('16) cada fila sabe de que carpeta es',
        /data-carpeta-hijo/.test(cod) && /data-carpeta'/.test(cod));
    ok('17) el toggle llama al que muestra u oculta las filas',
        /mostrarFilasDeCarpeta\(clave, !folder\.abierto\)/.test(cod));

    /* ══ 3 · SELLOS, EOL Y CARACTERES ══ */
    /* 📦1181 · El sello se ancla a la FECHA y a la VERSION MINIMA (no al
       literal): si no, el proximo bumpeo del sello rompe este test (trampa 28). */
    const selloIframe = (F.logica.match(/plan-view\.html\?v=([^&'"]+)/) || [])[1] || '';
    const selloLogica = (F.idx.match(/plan-trabajo-logic\.js\?v=([^&'"]+)/) || [])[1] || '';
    const verDe = s => { const m = String(s).match(/-v(\d+)-/); return m ? Number(m[1]) : 0; };
    ok('18) el iframe del plan lleva un sello que no retrocede',
        /^PLAN-20261210-v\d+-/.test(selloIframe) && verDe(selloIframe) >= 7,
        selloIframe);
    ok('19) el index lleva un sello que no retrocede',
        /^PLAN-20261210-v\d+-/.test(selloLogica) && verDe(selloLogica) >= 6,
        selloLogica);
    ok('20) plan-view.html sigue en LF puro y la logica en CRLF puro',
        eolDe(F.vista) === 'LF' && eolDe(F.logica) === 'CRLF',
        eolDe(F.vista) + ' | ' + eolDe(F.logica));
    ok('21) sin CJK, cirilico ni hangul en lo que se toco',
        barrido(F.vista).length === 0 && barrido(F.logica).length === 0 && barrido(F.idx).length === 0,
        barrido(F.vista).concat(barrido(F.logica)).join(','));

    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(c => !c.c).map(c => c.n + (c.e ? '  [' + c.e + ']' : ''))
    };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════
function construirMordidas(F) {
    return [
        {
            nombre: 'las filas solo se crean con la carpeta abierta',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    '    (folder.hijos || []).forEach(function(a){ table.appendChild(actRow(a)); });\n',
                    '    if (folder.abierto){\n      (folder.hijos || []).forEach(function(a){ table.appendChild(actRow(a)); });\n    }\n');
            }
        },
        {
            nombre: 'el toggle deja de ocultar las filas',
            muta: function (A) {
                A.vista = mutar(A.vista, '      mostrarFilasDeCarpeta(clave, !folder.abierto);\n', '');
            }
        },
        {
            nombre: 'el helper confunde la carpeta con sus filas',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    "  var filas = document.querySelectorAll('#gantt-table [data-carpeta-hijo=\"' + clave + '\"]');",
                    "  var filas = document.querySelectorAll('#gantt-table [data-carpeta=\"' + clave + '\"]');");
            }
        },
        {
            nombre: 'la clase is-hidden deja de esconder',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    '.kair-grow--act.is-hidden,.kair-grow--sub.is-hidden{display:none}',
                    '.kair-grow--act.is-hidden,.kair-grow--sub.is-hidden{opacity:.4}');
            }
        },
        {
            nombre: 'el control deja de declarar si esta abierta',
            muta: function (A) {
                /* El ancla es la linea + el comienzo de la siguiente, asi que
                   el svg de la linea de abajo NO se toca. */
                var linea = "    lbl.setAttribute('aria-expanded', folder.abierto ? 'true' : 'false');\n";
                A.vista = mutar(A.vista, linea + "    lbl.innerHTML = ", "    lbl.innerHTML = ");
            }
        },
        {
            nombre: 'las dos carpetas comparten la misma clave (cerrar una cierra las dos)',
            muta: function (A) {
                A.vista = mutar(A.vista, "    var clave = 'c' + fi;", "    var clave = 'c';");
            }
        },
        {
            nombre: 'el sello del iframe vuelve al viejo',
            muta: function (A) {
                A.logica = A.logica.replace(/plan-view\.html\?v=PLAN-[^&'"]+/,
                    'plan-view.html?v=PLAN-20261210-v6-mes-fluido');
            }
        }
    ];
}

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════
(function () {
    console.log('═══ 📦1180 · el colapzable del Gantt tiene que colapsar ═══\n');

    console.log('── 1 · el codigo real ─────────────────────────────────────────────');
    const res = evaluar(ORIGINAL);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(r => console.log('   [FAIL] ' + r));
        process.exit(1);
    }
    console.log('   ' + res.total + '/' + res.total + ' checks OK');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0, vacios = 0;
    const mordidas = construirMordidas(ORIGINAL);
    for (const m of mordidas) {
        const A = Object.assign({}, ORIGINAL);
        let r;
        try {
            m.muta(A);
            r = evaluar(A);
        } catch (e) {
            vacios++;
            console.log('   [FALLA] ' + m.nombre + ' → mutante VACIO (' + String(e.message).slice(0, 70) + ')');
            continue;
        }
        if (r.rojos.length > 0) {
            console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
            mudas++;
        } else {
            console.log('   [FALLA] ' + m.nombre + ' → el test NO se cayo: la mordida no muerde');
        }
    }

    console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
    console.log('   ' + res.total + '/' + res.total + ' checks | ' + mordidas.length +
        ' mordidas | ' + mudas + ' muerden | ' + vacios + ' vacias');
    if (mudas < mordidas.length) {
        console.log('\n❌ hay mordidas que no muerden');
        process.exit(1);
    }
    console.log('\n✅ El chevron de la carpeta colapsa lo que dice:');
    console.log('   · las filas se ocultan y vuelven EN EL SITIO');
    console.log('   · la tabla no se rehace (el scroll no se pierde)');
    console.log('   · el control declara si la carpeta esta abierta');
    process.exit(0);
})();
