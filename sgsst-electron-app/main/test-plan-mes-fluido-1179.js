// main/test-plan-mes-fluido-1179.js
// 📦1179 · El panel de detalle del Plan de Trabajo (vista Cronograma): cambiar
// el estado de un mes tiene que ser FLUIDO, no un parpadeo.
//
// -- Por qué este test existe --
// El owner vio que al tocar un mes para ponerlo en verde (C) la pantalla
// "titilaba": el botón aparecía y un segundo después volvía a nacer, y el
// Gantt saltaba. La causa eran TRES rehechos, y uno de ellos ocurría DOS
// VECES:
//
//   1. La grilla se BORRABA y se volvía a crear en cada clic: un botón que se
//      destruye y vuelve a nacer NO puede animarse (el color salta de golpe).
//   2. Se rehacía la tabla ENTERA del Gantt en cada clic.
//   3. Se refrescaba el DASHBOARD (hero, 4 tarjetas, radar y 6 gráficas) que
//      en ese momento está OCULTO: el detalle vive en la vista Cronograma.
//   4. Al terminar el guardado en el Excel, la app re-leía el archivo y
//      reconstruía TODO otra vez (y el botón verde moría y volvía a nacer).
//
// Lo que este test fija:
//
//   1. La grilla se PINTA: los 12 botones se crean una vez y el clic cambia
//      el MISMO elemento (por eso el color se puede animar).
//   2. El clic solo repinta SU celda del Gantt (no la tabla entera).
//   3. El anillo del mes mirado es una clase (se anima) y no un estilo en línea.
//   4. El dashboard oculto NO se refresca en el clic; se refresca al volver.
//   5. Si el Excel volvió igual, no se reconstruye nada.
//   6. El ciclo de estados y el Gantt siguen funcionando (C -> P -> sin estado).
//
// Uso: node main/test-plan-mes-fluido-1179.js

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

// ── Extraer una función del archivo por su nombre ─────────────────────────
// El cierre es la llave en la columna 0: las funciones internas del archivo
// terminan con "});" (con sangría), así que no se confunden.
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

function montar(src) {
    if (!JSDOM) return { ok: false, detalle: 'jsdom no esta disponible' };
    const codigo = 'var mesBtns = [];\nvar dashboardPendiente = false;\n' + extraerFns(src, [
        'renderMesGrid', 'pintarMesGrid', 'cambiarEstadoMes', 'pintarCeldaGantt',
        'marcarDashboardPendiente', 'firmaMeses', 'mismosPeriodos'
    ]);
    let dom = null;
    try {
        const celdas = new Array(13).join('<div class="kair-gcell"></div>');
        dom = new JSDOM(
            '<!DOCTYPE html><html><body>' +
            '<section id="view-dash" hidden></section>' +
            '<section id="view-cron"></section>' +
            '<div id="d-periodo">Ene</div>' +
            '<div class="kair-mesgrid" id="d-mesgrid"></div>' +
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
    const refrescos = [];
    const reHaces = [];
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
        refreshDashboard: function () { refrescos.push(1); },
        renderGantt: function () { reHaces.push('gantt'); },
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
    return {
        ok: true, w: w, d: d, sandbox: sandbox,
        guardadas: guardadas, refrescos: refrescos, reHaces: reHaces
    };
}

function clic(M, idx) {
    const b = M.d.querySelectorAll('.kair-mesbtn')[idx];
    b.dispatchEvent(new M.w.MouseEvent('click', { bubbles: true }));
    return b;
}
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

        // --- El clic en Marzo ---
        const antes = M.d.querySelectorAll('.kair-mesbtn')[2];
        clic(M, 2);
        const despues = M.d.querySelectorAll('.kair-mesbtn')[2];

        ok('3) el clic NO rehace la grilla (es el MISMO boton)',
            despues === antes,
            despues === antes ? '' : 'el boton se creo de nuevo');
        ok('4) el mes queda en verde (is-c) con la letra C',
            despues.className.indexOf('is-c') >= 0 &&
            despues.querySelector('small').textContent === 'C',
            despues.className + ' | ' + despues.querySelector('small').textContent);

        const chip = celdaDe(M, 3).querySelector('.kair-gchip');
        ok('5) el Gantt se actualiza en SU celda (chip C verde)',
            !!chip && chip.className.indexOf('kair-gchip--c') >= 0 && chip.textContent === 'C',
            chip ? chip.className : 'no hay chip');

        ok('6) el periodo visible se mueve al mes tocado',
            M.d.getElementById('d-periodo').textContent === 'Mar',
            M.d.getElementById('d-periodo').textContent);

        ok('7) el dashboard NO se refresca (esta oculto)',
            M.refrescos.length === 0,
            String(M.refrescos.length));
        ok('8) el dashboard queda PENDIENTE para cuando se vea',
            M.sandbox.dashboardPendiente === true,
            String(M.sandbox.dashboardPendiente));
        ok('9) el clic NO rehace la tabla del Gantt',
            M.reHaces.length === 0,
            M.reHaces.join(','));

        // --- El anillo del mes que se mira ---
        const sep = M.d.querySelectorAll('.kair-mesbtn')[8];
        ok('10) el anillo se MUEVE al mes que se acaba de tocar',
            despues.className.indexOf('is-visto') >= 0 &&
            sep.className.indexOf('is-visto') < 0,
            'marzo=' + despues.className + ' | septiembre=' + sep.className);

        // --- 📦1181 · El ciclo: C -> P -> sin estado (los tres, en un clic) ---
        clic(M, 2);
        ok('11) el segundo clic pasa a planificado (is-p)',
            despues.className.indexOf('is-p') >= 0 &&
            despues.querySelector('small').textContent === 'P',
            despues.className);
        clic(M, 2);
        ok('12) el tercer clic deja el mes sin estado (se ve el "-")',
            despues.className.indexOf('is-c') < 0 &&
            despues.className.indexOf('is-p') < 0 &&
            despues.querySelector('small').textContent === '-',
            despues.className + ' | ' + despues.querySelector('small').textContent);
        ok('13) el chip del Gantt desaparece cuando el mes queda vacio',
            !celdaDe(M, 3).querySelector('.kair-gchip'),
            'quedo un chip');
        ok('14) el cambio se guardo una vez por clic',
            M.guardadas.length === 3,
            String(M.guardadas.length));

        // --- El dashboard visible SI se refresca ---
        const M2 = montar(F.vista);
        if (M2.ok) {
            M2.sandbox.viewDash.hidden = false;
            M2.sandbox.marcarDashboardPendiente();
            ok('15) con el dashboard a la vista, el cambio SI lo refresca',
                M2.refrescos.length === 1,
                String(M2.refrescos.length));
            ok('16) y deja de estar pendiente',
                M2.sandbox.dashboardPendiente === false,
                String(M2.sandbox.dashboardPendiente));
        }

        // --- mismosPeriodos: el Excel que vuelve igual ---
        const S = M.sandbox;
        const a = [{ id: 1, name: 'X', months: ['C', '', 'P'] }];
        const b = [{ id: 1, name: 'X', months: ['C', '', 'P'] }];
        const c = [{ id: 1, name: 'X', months: ['C', '', ''] }];
        const d2 = [{ id: 1, name: 'Y', months: ['C', '', 'P'] }];
        const e2 = [{ id: 2, name: 'X', months: ['C', '', 'P'] }];
        ok('17) dos planes iguales se reconocen como iguales',
            S.mismosPeriodos(a, b) === true);
        ok('18) si cambia un mes, ya NO son iguales',
            S.mismosPeriodos(a, c) === false);
        ok('19) si cambia un nombre, ya NO son iguales',
            S.mismosPeriodos(a, d2) === false);
        ok('20) si cambia un id, ya NO son iguales',
            S.mismosPeriodos(a, e2) === false);
    }

    /* ══ 2 · EL CODIGO: lo que no se ve en el DOM ══ */
    const cod = F.vista;
    const cuerpoCambio = cuerpoDe(cod, 'cambiarEstadoMes');
    ok('21) el clic no rehace la grilla ni el Gantt por su cuenta',
        cuerpoCambio.indexOf('renderGantt()') < 0 &&
        cuerpoCambio.indexOf('renderMesGrid()') < 0 &&
        cuerpoCambio.indexOf('refreshDashboard()') < 0,
        cuerpoCambio);
    ok('22) el anillo del mes es una clase, no un estilo en linea',
        /\.kair-mesbtn\.is-visto\{[^}]*box-shadow/.test(cod) &&
        cuerpoDe(cod, 'renderMesGrid').indexOf('style.boxShadow') < 0);
    ok('23) el post-guardado solo reconstruye si el dato es DISTINTO',
        cod.indexOf('if (mismosPeriodos(oldData, freshItems)){') >= 0);
    ok('24) el dashboard se refresca al volver a esa pestana',
        cod.indexOf('if (isDash && dashboardPendiente){') >= 0);

    /* ══ 3 · SELLOS, EOL Y CARACTERES ══ */
    // 📦1180 · El sello se ancla a la FECHA MINIMA del paquete, no al literal:
    // si no, el proximo bumpeo del sello rompe este test (trampa 28 del PROMPT).
    const selloIframe = (F.logica.match(/plan-view\.html\?v=([^&'"]+)/) || [])[1] || '';
    const selloLogica = (F.idx.match(/plan-trabajo-logic\.js\?v=([^&'"]+)/) || [])[1] || '';
    ok('25) el iframe del plan lleva un sello que no retrocede',
        /^PLAN-\d{8}-/.test(selloIframe) && Number(selloIframe.slice(5, 13)) >= 20261210,
        selloIframe);
    ok('26) el index lleva un sello que no retrocede',
        /^PLAN-\d{8}-/.test(selloLogica) && Number(selloLogica.slice(5, 13)) >= 20261210,
        selloLogica);
    ok('27) plan-view.html sigue en LF puro y la logica en CRLF puro',
        eolDe(F.vista) === 'LF' && eolDe(F.logica) === 'CRLF',
        eolDe(F.vista) + ' | ' + eolDe(F.logica));
    ok('28) sin CJK, cirilico ni hangul en lo que se toco',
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
            // El comportamiento VIEJO: el clic rehacia la grilla entera.
            // Con el codigo nuevo hay que tocar DOS puntos: que el clic
            // vuelva a pasar por renderMesGrid() y que este los rehaga.
            nombre: 'la grilla vuelve a rehacerse en cada clic',
            muta: function (A) {
                A.vista = mutar(A.vista, '  if (!mesBtns.length){', '  if (true){');
                A.vista = mutar(A.vista, '  pintarMesGrid();\n  pintarCeldaGantt',
                    '  renderMesGrid();\n  pintarCeldaGantt');
            }
        },
        {
            nombre: 'el clic vuelve a rehacer la tabla del Gantt',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    '  pintarCeldaGantt(actSel.id, n, next);',
                    '  renderGantt();\n  pintarCeldaGantt(actSel.id, n, next);');
            }
        },
        {
            nombre: 'la celda del Gantt deja de pintarse',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    "  var row = document.querySelector('#gantt-table [data-act=\"' + actId + '\"]');",
                    '  var row = null;');
            }
        },
        {
            nombre: 'el anillo vuelve al estilo en linea (y no se anima)',
            muta: function (A) {
                A.vista = mutar(A.vista, '.kair-mesbtn.is-visto{box-shadow:0 0 0 2px rgba(32,87,184,.35)}', '');
            }
        },
        {
            nombre: 'mismosPeriodos siempre dice que son iguales',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    'function mismosPeriodos(oldData, freshItems){\n  if (!oldData || !freshItems) return false;',
                    'function mismosPeriodos(oldData, freshItems){\n  return true;\n  if (!oldData || !freshItems) return false;');
            }
        },
        {
            nombre: 'el post-guardado vuelve a reconstruir siempre',
            muta: function (A) {
                A.vista = mutar(A.vista, 'if (mismosPeriodos(oldData, freshItems)){', 'if (false){');
            }
        },
        {
            nombre: 'el dashboard se refresca en cada clic',
            muta: function (A) {
                A.vista = mutar(A.vista, '  if (viewDash && !viewDash.hidden){', '  if (true){');
            }
        },
        {
            nombre: 'el sello del iframe vuelve al viejo',
            muta: function (A) {
                A.logica = A.logica.replace(/plan-view\.html\?v=PLAN-[^&'"]+/,
                    'plan-view.html?v=PLAN-20260916-v3-fullwidth');
            }
        }
    ];
}

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════
(function () {
    console.log('═══ 📦1179 · el cambio de estado de un mes tiene que ser fluido ═══\n');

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
    console.log('\n✅ El cambio de un mes es un cambio, no un parpadeo:');
    console.log('   · el boton se pinta en el sitio (el color se anima)');
    console.log('   · solo se repinta su celda del Gantt');
    console.log('   · el dashboard oculto espera a que se vea');
    console.log('   · si el Excel vuelve igual, no se reconstruye nada');
    process.exit(0);
})();
