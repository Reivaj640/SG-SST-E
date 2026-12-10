// main/test-plan-ciclo-mes-1181.js
// 📦1181 · Los TRES estados del mes (sin estado, cumplido, programado) y el
// texto que NO se esconde a mitad del cambio.
//
// -- Por qué este test existe --
// El owner vio que al tocar un mes que estaba en PROGRAMADO (ambar) para
// ponerlo en CUMPLIDO (verde) el boton pasaba PRIMERO por blanco y que,
// en ese paso, la letra se escondia a medias (un "pequeño bug" al pasar de
// blanco a verde). Y pidio que los TRES estados quedaran al alcance de un
// clic normal.
//
// Eran DOS cosas distintas:
//
//   1. El CICLO. El codigo era  ninguno → C → P → ninguno: de P a C habia
//      que darle DOS clics y el primero dejaba el mes SIN ESTADO (el boton
//      blanco). Ese "blanco" no era un efecto: era un estado del ciclo.
//
//   2. El GLITCH. La letra (`.kair-mesbtn small`) no tenia transicion
//      propia: al cambiar la clase, el color se ponia blanco DE GOLPE
//      mientras el fondo todavia estaba blanco (el fondo si se animaba).
//      Durante esa primera mitad, la letra era blanca sobre fondo blanco:
//      INVISIBLE. Ese es el bug.
//
// Y lo que se midio del bug (la simulacion del fade real del fondo):
//      el contraste del texto cae a 1,01:1 (INVISIBLE) entre los 60 y los
//      170 ms, y queda en 2,5:1 al final (por debajo del minimo legible).
//      La causa NO era el retardo: es que un texto que ACOMPAÑA al color de
//      su fondo siempre pasa por tonos que no contrastan con el fondo
//      intermedio. Por eso el texto NO cambia de color entre estados: es
//      siempre el mismo, y contrasta con TODOS los fondos del recorrido.
//
// Lo que este test fija:
//
//   1. Los TRES estados se recorren con un clic normal, en orden:
//      sin estado → C → P → sin estado. El estado vacio se ve como "-".
//   2. NO hay atajos secretos: el clic normal y el clic con Mayus hacen
//      lo mismo (no queda ningun "quitar" escondido).
//   3. El texto del boton NO cambia de color entre estados y NINGUN estado
//      tiene transicion de color: no hay ningun instante en que la letra se
//      pueda esconder.
//   4. El contraste del texto se MIDE en todo el recorrido del fondo: por
//      debajo de 4,5:1 el test se cae (este es el que detecta el bug). Se
//      miden los SEIS recorridos del ciclo (blanco<->verde, blanco<->ambar
//      y verde<->ambar): el peor frame medido es 6,04:1 (verde -> ambar).
//   5. El chip del Gantt se ve igual que el boton (el mismo dato, el mismo
//      aspecto) y tambien se anima.
//
// Uso: node main/test-plan-ciclo-mes-1181.js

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
function mutarTodas(texto, antes, despues) {
    const partes = String(texto).split(antes);
    if (partes.length < 2) {
        throw new Error('la mutacion no aplico (no estaba): ' + String(antes).slice(0, 70));
    }
    return partes.join(despues);
}
function mutar(texto, antes, despues) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' + String(antes).slice(0, 70));
    }
    return partes.join(despues);
}

// ── Extraer una funcion del archivo por su nombre ─────────────────────────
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

// ── EL CONTRASTE (WCAG) ───────────────────────────────────────────────────
// El texto del boton NO puede quedar ilegible en ningun frame de la
// transicion del fondo. Esto es lo que detecta el bug si vuelve.
function hex2rgb(h) {
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
function lum(rgb) {
    const c = rgb.map(function (v) {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contraste(a, b) {
    const la = lum(a), lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function mezcla(a, b, p) { return a.map(function (v, i) { return v + (b[i] - v) * p; }); }
// el easing de --kair-t: cubic-bezier(.4,0,.2,1)
function bezier(p1x, p1y, p2x, p2y) {
    const A = (a, b) => 1 - 3 * b + 3 * a, B = (a, b) => 3 * b - 6 * a, C = a => 3 * a;
    const calc = (t, a, b) => ((A(a, b) * t + B(a, b)) * t + C(a)) * t;
    const slope = (t, a, b) => 3 * A(a, b) * t * t + 2 * B(a, b) * t + C(a);
    const tForX = function (x) {
        let t = x;
        for (let i = 0; i < 8; i++) { const d = slope(t, p1x, p2x); if (!d) break; t = t - (calc(t, p1x, p2x) - x) / d; }
        return t;
    };
    return function (x) { return x <= 0 ? 0 : x >= 1 ? 1 : calc(tForX(x), p1y, p2y); };
}

// ── leer el CSS REAL ──────────────────────────────────────────────────────
function tokenDe(css, nombre) {
    const m = css.match(new RegExp('--' + nombre + ':\\s*(#[0-9A-Fa-f]{6})'));
    return m ? m[1] : null;
}
function colorDeRegla(css, selector) {
    const i = css.indexOf(selector + '{');
    if (i < 0) return null;
    const j = css.indexOf('}', i);
    const bloque = css.slice(i, j);
    // el color REAL: el ultimo "color:" que NO es "border-color:" ni "background-color:"
    const matches = bloque.match(/([^-])color:([^;}]+)/g);
    if (!matches || !matches.length) return null;
    const ultimo = matches[matches.length - 1];
    const valor = ultimo.split('color:')[1].trim();
    const v = valor.match(/^var\(--([a-z0-9-]+)\)$/i);
    if (v) return tokenDe(css, v[1]);
    if (/^#[0-9A-Fa-f]{6}$/i.test(valor)) return valor.toUpperCase();
    return valor;
}
function transicionesDe(css) {
    const out = [];
    const re = /\.kair-mesbtn[^{]*\{[^}]*transition:([^}]*)\}/g;
    let m;
    while ((m = re.exec(css))) out.push(m[1]);
    return out;
}
// el contraste MINIMO del texto contra el fondo en todo el recorrido
function contrasteMinimo(css, textoHex, fondoIniHex, fondoFinHex, durMs) {
    const t = hex2rgb(textoHex), a = hex2rgb(fondoIniHex), b = hex2rgb(fondoFinHex);
    const ease = bezier(0.4, 0, 0.2, 1);
    let peor = 99;
    for (let ms = 0; ms <= durMs; ms += 5) {
        const c = contraste(t, mezcla(a, b, ease(ms / durMs)));
        if (c < peor) peor = c;
    }
    return peor;
}

// ── La pantalla se MONTA en jsdom (§7.2b) ────────────────────────────────
let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function montar(src) {
    if (!JSDOM) return { ok: false, detalle: 'jsdom no esta disponible' };
    const codigo = 'var mesBtns = [];\nvar dashboardPendiente = false;\n' + extraerFns(src, [
        'renderMesGrid', 'pintarMesGrid', 'cambiarEstadoMes', 'pintarCeldaGantt',
        'marcarDashboardPendiente'
    ]);
    let dom = null;
    try {
        const celdas = new Array(13).join('<div class="kair-gcell"></div>');
        dom = new JSDOM(
            '<!DOCTYPE html><html><body>' +
            '<section id="view-dash" hidden></section>' +
            '<div id="d-periodo">Ene</div>' +
            '<div class="kair-mesgrid" id="d-mesgrid">' +
            '<small class="kair-mesgrid__hint">Clic: sin estado → cumplido → programado</small>' +
            '</div>' +
            '<div id="gantt-table">' +
            '<div class="kair-grow kair-grow--act" data-act="7">' +
            '<div class="kair-glabel">Analisis</div>' + celdas +
            '</div></div>' +
            '</body></html>',
            { runScripts: 'outside-only', url: 'http://localhost/' });
    } catch (e) {
        return { ok: false, detalle: 'jsdom no pudo crear el DOM: ' + (e && e.message) };
    }
    const w = dom.window;
    const d = w.document;
    const guardadas = [];
    const sandbox = {
        document: d,
        window: w,
        console: console,
        MESES: MESES,
        actSel: { id: 7, nombre: 'Analisis', est: {}, _ref: {} },
        mesVisualizado: 9,
        viewDash: d.getElementById('view-dash'),
        persistEstadoMes: function (act, n, next) { guardadas.push({ n: n, next: next }); },
        log: function () {},
        refreshDashboard: function () {},
        renderGantt: function () {},
        renderMesGrid: null,   // lo define el codigo extraido
        setTimeout: setTimeout
    };
    sandbox.$ = function (s, c) { return (c || d).querySelector(s); };
    sandbox.$all = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
    vm.createContext(sandbox);
    try {
        vm.runInContext(codigo, sandbox);
    } catch (e) {
        return { ok: false, detalle: 'el bloque tiro: ' + (e && e.message) };
    }
    if (typeof sandbox.renderMesGrid !== 'function') {
        return { ok: false, detalle: 'no quedo definida renderMesGrid' };
    }
    sandbox.renderMesGrid();
    return { ok: true, w: w, d: d, sandbox: sandbox, guardadas: guardadas };
}

function clic(M, idx, shift) {
    const b = M.d.querySelectorAll('.kair-mesbtn')[idx];
    b.dispatchEvent(new M.w.MouseEvent('click', { bubbles: true, shiftKey: !!shift }));
    return b;
}
function letraDe(b) { return b.querySelector('small').textContent; }
function celdaDe(M, m) {
    const fila = M.d.querySelector('#gantt-table [data-act="7"]');
    const celdas = fila.querySelectorAll('.kair-gcell');
    return celdas[m - 1];
}

// ── LOS CHECKS ─────────────────────────────────────────────────────────────
function evaluar(F) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · LA CONDUCTA REAL (la pantalla montada) ══ */
    const M = montar(F.vista);
    ok('1) la pantalla se monta con la grilla de meses', M.ok, M.detalle || '');
    if (M.ok) {
        ok('2) la grilla tiene los 12 meses',
            M.d.querySelectorAll('.kair-mesbtn').length === 12,
            String(M.d.querySelectorAll('.kair-mesbtn').length));

        // --- El ciclo: sin estado → C → P → sin estado ---
        const b = M.d.querySelectorAll('.kair-mesbtn')[2];
        clic(M, 2);
        ok('3) el primer clic pone el mes en verde (C) de una',
            b.className.indexOf('is-c') >= 0 && letraDe(b) === 'C',
            b.className + ' | ' + letraDe(b));

        clic(M, 2);
        ok('4) el segundo clic lo pasa a planificado (P)',
            b.className.indexOf('is-p') >= 0 && letraDe(b) === 'P',
            b.className + ' | ' + letraDe(b));

        clic(M, 2);
        ok('5) el tercer clic deja el mes SIN estado (se ve el "-")',
            b.className.indexOf('is-c') < 0 &&
            b.className.indexOf('is-p') < 0 &&
            letraDe(b) === '-',
            b.className + ' | ' + letraDe(b));

        ok('6) el estado sin estado se guarda como vacío',
            M.guardadas.length === 3 && M.guardadas[2].next === null,
            M.guardadas.length + ' guardados, el ultimo = ' + String(M.guardadas[2] && M.guardadas[2].next));

        ok('7) el chip del Gantt desaparece cuando el mes queda sin estado',
            !celdaDe(M, 3).querySelector('.kair-gchip'),
            'quedo un chip');

        clic(M, 2);
        ok('8) el cuarto clic vuelve a ponerlo en verde (el ciclo se repite)',
            b.className.indexOf('is-c') >= 0 && letraDe(b) === 'C',
            b.className + ' | ' + letraDe(b));

        // --- NO hay atajos secretos: el Mayus hace lo mismo que el clic ---
        clic(M, 2, true);
        ok('9) con Mayús el clic hace lo MISMO (no salta el estado en blanco)',
            b.className.indexOf('is-p') >= 0 && letraDe(b) === 'P',
            b.className + ' | ' + letraDe(b));

        // --- La pantalla le explica el ciclo al owner ---
        ok('10) el botón del mes explica el ciclo de los tres estados',
            /sin estado/.test(b.getAttribute('title') || '') &&
            /cumplido/.test(b.getAttribute('title') || '') &&
            /programado/.test(b.getAttribute('title') || ''),
            b.getAttribute('title') || '(sin title)');
    }

    /* ══ 2 · EL CODIGO: lo que no se ve en el DOM ══ */
    const cod = F.vista;

    // --- El glitch: el texto NO cambia de color entre estados ---
    const textoVacio = colorDeRegla(cod, '.kair-mesbtn');
    const textoC = colorDeRegla(cod, '.kair-mesbtn.is-c');
    const textoP = colorDeRegla(cod, '.kair-mesbtn.is-p');
    const textoLetra = colorDeRegla(cod, '.kair-mesbtn small');
    const textoLetraC = colorDeRegla(cod, '.kair-mesbtn.is-c small');
    const textoLetraP = colorDeRegla(cod, '.kair-mesbtn.is-p small');
    const textoChip = colorDeRegla(cod, '.kair-gchip');
    ok('11) el texto del botón es el MISMO color en los tres estados',
        !!textoVacio && textoVacio === textoC && textoVacio === textoP &&
        textoVacio === textoLetra && textoVacio === textoLetraC && textoVacio === textoLetraP,
        [textoVacio, textoC, textoP, textoLetra, textoLetraC, textoLetraP].join(' | '));

    const transiciones = transicionesDe(cod);
    const conColor = transiciones.filter(function (t) { return /(^|,)\s*color\b/.test(t); });
    ok('12) NINGUN estado del botón tiene transición de color (no hay fundido que esconda la letra)',
        transiciones.length > 0 && conColor.length === 0,
        conColor.join(' | ') || transiciones.join(' | '));

    // --- EL CONTRASTE MEDIDO en todo el recorrido del fondo ---
    const blanco = tokenDe(cod, 'kair-surface');
    const verde = tokenDe(cod, 'kair-green');
    const ambar = tokenDe(cod, 'kair-amber');
    const minVerde = textoVacio && verde ? contrasteMinimo(cod, textoVacio, blanco, verde, 180) : 0;
    const minAmbar = textoVacio && ambar ? contrasteMinimo(cod, textoVacio, blanco, ambar, 180) : 0;
    ok('13) el texto NUNCA queda ilegible al pasar a verde (minimo 4,5:1 en todo el recorrido)',
        minVerde >= 4.5,
        'minimo ' + minVerde.toFixed(2) + ':1');
    ok('14) el texto NUNCA queda ilegible al pasar a ambar (minimo 4,5:1 en todo el recorrido)',
        minAmbar >= 4.5,
        'minimo ' + minAmbar.toFixed(2) + ':1');
    ok('15) el texto del mes sin estado se lee sobre el blanco (minimo 4,5:1)',
        !!textoVacio && !!blanco && contraste(hex2rgb(textoVacio), hex2rgb(blanco)) >= 4.5,
        textoVacio + ' sobre ' + blanco);
    ok('16) el chip del Gantt se ve igual que el botón (el mismo dato, el mismo texto)',
        !!textoChip && textoChip === textoVacio,
        textoChip + ' | ' + textoVacio);
    ok('17) el chip del Gantt tambien se anima',
        /\.kair-gchip\{[^}]*transition:background/.test(cod));

    // --- El ciclo en el codigo ---
    const cuerpo = cuerpoDe(cod, 'cambiarEstadoMes');
    ok('18) el ciclo recorre los tres estados en orden',
        cuerpo.indexOf("var next = !st ? 'C' : (st === 'C' ? 'P' : null);") >= 0);
    ok('19) el estado sin estado es un estado del ciclo, no un atajo',
        /cambiarEstadoMes\(i \+ 1\)/.test(cod) &&
        /cambiarEstadoMes\(i \+ 1, e\.shiftKey\)/.test(cod) === false);
    ok('20) la pista bajo la grilla explica el ciclo',
        /<small class="kair-mesgrid__hint">[^<]*Clic[^<]*<\/small>/.test(cod) &&
        /\.kair-mesgrid__hint\{[^}]*display:block/.test(cod));

    /* ══ 3 · SELLOS, EOL Y CARACTERES ══ */
    const selloIframe = (F.logica.match(/plan-view\.html\?v=([^&'"]+)/) || [])[1] || '';
    const selloLogica = (F.idx.match(/plan-trabajo-logic\.js\?v=([^&'"]+)/) || [])[1] || '';
    const verDe = s => { const m = String(s).match(/-v(\d+)-/); return m ? Number(m[1]) : 0; };
    ok('21) el iframe del plan lleva un sello que no retrocede',
        /^PLAN-20261210-v\d+-/.test(selloIframe) && verDe(selloIframe) >= 10,
        selloIframe);
    ok('22) el index lleva un sello que no retrocede',
        /^PLAN-20261210-v\d+-/.test(selloLogica) && verDe(selloLogica) >= 9,
        selloLogica);
    ok('23) plan-view.html sigue en LF puro y la logica en CRLF puro',
        eolDe(F.vista) === 'LF' && eolDe(F.logica) === 'CRLF',
        eolDe(F.vista) + ' | ' + eolDe(F.logica));
    ok('24) sin CJK, cirilico ni hangul en lo que se toco',
        barrido(F.vista).length === 0 && barrido(F.logica).length === 0 && barrido(F.idx).length === 0,
        barrido(F.vista).concat(barrido(F.logica)).join(','));

    /* ══ 4 · EL CICLO COMPLETO: el peor frame de los seis recorridos ══ */
    // El ciclo real pasa tambien por verde -> ambar (C -> P) y por sus
    // inversos: el texto tiene que seguir legible en TODOS ellos.
    const paresCiclo = [[blanco, verde], [verde, blanco], [blanco, ambar],
                        [ambar, blanco], [verde, ambar], [ambar, verde]];
    const peorCiclo = paresCiclo.reduce(function (peor, par) {
        const m = (textoVacio && par[0] && par[1])
            ? contrasteMinimo(cod, textoVacio, par[0], par[1], 180) : 0;
        return m < peor ? m : peor;
    }, 99);
    ok('25) el peor frame del CICLO COMPLETO (los seis recorridos) sigue legible (minimo 4,5:1)',
        peorCiclo >= 4.5,
        'peor frame ' + peorCiclo.toFixed(2) + ':1');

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
            // EL ESTADO EN BLANCO SE SALTA: el ciclo deja de tener los tres
            // estados (y entonces no se puede dejar un mes en blanco).
            nombre: 'el ciclo se salta el estado en blanco',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    "  var next = !st ? 'C' : (st === 'C' ? 'P' : null);",
                    "  var next = !st ? 'C' : (st === 'C' ? 'P' : 'C');");
            }
        },
        {
            nombre: 'el estado sin estado vuelve a ser un punto',
            muta: function (A) {
                A.vista = mutar(A.vista, "var letra = st || '-';", "var letra = st || '·';");
            }
        },
        {
            // EL BUG ORIGINAL: el texto claro que se esconde (1,01:1).
            nombre: 'vuelve el texto claro que se esconde a mitad del cambio',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    '.kair-mesbtn.is-c{background:var(--kair-green);border-color:var(--kair-green);color:var(--kair-text);',
                    '.kair-mesbtn.is-c{background:var(--kair-green);border-color:var(--kair-green);color:#fff;');
                A.vista = mutar(A.vista,
                    '.kair-mesbtn.is-c small{color:var(--kair-text)}',
                    '.kair-mesbtn.is-c small{color:rgba(255,255,255,.75)}');
            }
        },
        {
            // EL TEXTO BASE VUELVE A SER CLARO: el que se MIDE en el fade
            // (los checks 13, 14, 15 y el 25 del ciclo completo) tiene que
            // ponerse rojo, no solo el 11. Sin esta mordida, la medicion
            // del contraste no estaba probada.
            nombre: 'el texto del boton vuelve a ser claro',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    'font-size:10.5px;font-weight:700;color:var(--kair-text);',
                    'font-size:10.5px;font-weight:700;color:#9AA3B2;');
            }
        },
        {
            // EL FUNDIDO DE COLOR: el texto vuelve a moverse con el fondo.
            nombre: 'vuelve el fundido de color del texto',
            muta: function (A) {
                A.vista = mutarTodas(A.vista,
                    'transition:border-color var(--kair-t),background var(--kair-t),box-shadow var(--kair-t)}',
                    'transition:border-color var(--kair-t),background var(--kair-t),color 90ms cubic-bezier(.4,0,.2,1) 140ms,box-shadow var(--kair-t)}');
            }
        },
        {
            nombre: 'el chip del Gantt vuelve a saltar',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    '  transition:background var(--kair-t);\n}',
                    '}');
            }
        },
        {
            nombre: 'la pista del ciclo desaparece',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    '<small class="kair-mesgrid__hint">Clic: sin estado → cumplido → programado</small>\n',
                    '');
            }
        },
        {
            nombre: 'el boton pierde el title que explica el ciclo',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    "      b.title = 'Clic: sin estado → cumplido → programado → sin estado';\n",
                    '');
            }
        },
        {
            nombre: 'vuelve el atajo Mayús+clic',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    "      b.addEventListener('click', function(){ cambiarEstadoMes(i + 1); });",
                    "      b.addEventListener('click', function(e){ cambiarEstadoMes(i + 1, e.shiftKey); });");
            }
        },
        {
            nombre: 'el sello del iframe vuelve al viejo',
            muta: function (A) {
                A.logica = A.logica.replace(/plan-view\.html\?v=PLAN-[^&'"]+/,
                    'plan-view.html?v=PLAN-20261210-v7-colapsable');
            }
        }
    ];
}

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════
(function () {
    console.log('═══ 📦1181 · los tres estados del mes y el texto que no se esconde ═══\n');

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
    console.log('\n✅ Los tres estados del mes se recorren con un clic, y se ven bien:');
    console.log('   · sin estado → cumplido → programado → sin estado');
    console.log('   · el estado sin estado se ve como "-" (no es un efecto)');
    console.log('   · el texto NO cambia de color: nunca queda ilegible');
    console.log('   · el chip del Gantt se ve igual y se anima');
    process.exit(0);
})();
