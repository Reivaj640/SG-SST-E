// test-gestion-humana-dashboard-sin-accesos.js
// 📦1146 · Los accesos rapidos del dashboard: el modulo de "Gestion del
// Personal" ya NO los tiene (sus 3 cards de arriba llevan, por el pie, a las
// vistas hermanas) y el de "Seleccion y Contratacion" los conserva.
//
// -- Por que este test existe --
// El owner quito la fila de accesos rapidos del Dashboard de personal: era un
// camino duplicado (las cards de arriba ya llevan a Base de Personal, Permisos
// y Vacaciones) y llenaba el final de la pantalla.
//
// -- Lo que este test fija --
//   1. El DASHBOARD DE PERSONAL no pinta accesos rapidos y oculta la seccion
//      entera (con su titulo, no solo las cards).
//   2. El DASHBOARD DE INGRESO conserva sus 3 accesos y NO oculta la seccion.
//   3. Los NUMEROS que vivian en los accesos no se pierden: ahora estan en las
//      cards de arriba (el total, los permisos activos y los de vacaciones).
//   4. La seccion sigue en el HTML del dashboard (la usa el modulo de ingreso).
//   5. LA INTEGRIDAD: sin CJK, EOL LF y todo compila.
//
// -- Por que hay mordidas --
// Un test que solo dice "no esta" no prueba nada. Las mordidas son mutaciones
// del codigo real que DEBEN hacer caer este test.
//
// Uso: node main/test-gestion-humana-dashboard-sin-accesos.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.join(__dirname, '..');

function leer(rel) {
    const p = path.join(APP, rel);
    if (!fs.existsSync(p)) return '';
    return fs.readFileSync(p, 'utf8');
}

const ORIGINAL = {
    db: leer('modules/gestion-humana/dashboard/index.js'),
    html: leer('modules/gestion-humana/dashboard/index.html'),
    helper: leer('modules/gestion-humana/shared/kpi-cards.js')
};

// Mutar sin usar String.replace con $ (trampa del PROMPT.md).
function mutar(texto, antes, despues, etiqueta) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico [' + etiqueta + ']: aparece ' + (partes.length - 1) + ' veces');
    }
    return partes.join(despues);
}

function eolDe(txt) {
    if (!txt) return 'nada';
    const crlf = (txt.match(/\r\n/g) || []).length;
    const lf = (txt.match(/\n/g) || []).length;
    if (crlf === 0) return 'lf';
    if (crlf === lf) return 'crlf';
    return 'mixto';
}

function compila(src) {
    try { new vm.Script(src); return true; } catch (e) { return false; }
}

// -- El contenedor minimo ------------------------------------------------------
// Los nodos que el dashboard busca: la barra de KPIs, la seccion de accesos
// rapidos (por clase) y su grid (por id).
function contenedorFalso() {
    const nodos = {};
    function nodo(id) {
        if (!nodos[id]) {
            nodos[id] = {
                id: id, innerHTML: '', textContent: '', style: {},
                querySelector: function () { return null; },
                querySelectorAll: function () { return []; },
                children: [],
                appendChild: function (hijo) { this.children.push(hijo); this.innerHTML += hijo.innerHTML; },
                setAttribute: function () { },
                getAttribute: function () { return null; }
            };
        }
        return nodos[id];
    }
    ['db-kpi-bar', 'db-quick-access', 'db-quick-access-grid'].forEach(nodo);
    return {
        nodos: nodos,
        querySelector: function (sel) {
            if (sel.charAt(0) === '#') return nodos[sel.slice(1)] || null;
            if (sel === '.db-quick-access') return nodos['db-quick-access'] || null;
            return null;
        },
        querySelectorAll: function () { return []; }
    };
}

// -- El dashboard REAL en un vm ------------------------------------------------
function dashboardEnVm(A, modulo) {
    const cont = contenedorFalso();
    const sandbox = {
        console: { log: function () { }, warn: function () { }, error: function () { } },
        setTimeout: function () { return 0; }, clearTimeout: function () { },
        document: {
            body: { style: {} },
            createElement: function () {
                return {
                    className: '', innerHTML: '', onclick: null, style: {},
                    setAttribute: function () { }, getAttribute: function () { return null; },
                    appendChild: function () { }
                };
            }
        },
        Promise: Promise, Math: Math, Date: Date, JSON: JSON, Number: Number, String: String,
        Array: Array, Object: Object, Boolean: Boolean, RegExp: RegExp, Error: Error,
        isNaN: isNaN, isFinite: isFinite, parseInt: parseInt, parseFloat: parseFloat,
        Map: Map, Set: Set, Intl: Intl,
        CustomEvent: function (t, o) { this.type = t; this.detail = o && o.detail; }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.dispatchEvent = function () { return true; };
    sandbox.GHKPIBar = { render: function () { } };

    vm.createContext(sandbox);
    vm.runInContext(A.helper, sandbox, { filename: 'shared/kpi-cards.js' });
    vm.runInContext(A.db, sandbox, { filename: 'dashboard/index.js' });
    const inst = new sandbox.window.DashboardComponent(cont, 'EMPRESA DEMO', modulo, 'Dashboard', function () { });
    inst.data.personales = [];
    inst.data.vacaciones = [];
    inst.data.permisos = [];
    inst.data.contrataciones = [];
    return { inst: inst, cont: cont };
}

// ══════════════════════════════════════════════════════════════════════════
function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    let personal = null, ingreso = null;
    try {
        personal = dashboardEnVm(A, 'Gestión del Personal');
        ingreso = dashboardEnVm(A, 'Selección y Contratación');
    } catch (e) {
        ok('1) los dos dashboards cargan', false, e.message);
        return { checks: checks, rojos: checks.filter(function (c) { return !c.c; }) };
    }

    personal.inst._renderQuickAccess();
    ingreso.inst._renderQuickAccess();

    const gridP = personal.cont.nodos['db-quick-access-grid'];
    const gridI = ingreso.cont.nodos['db-quick-access-grid'];
    const secP = personal.cont.nodos['db-quick-access'];
    const secI = ingreso.cont.nodos['db-quick-access'];

    /* ══ 1 · EL MODULO DE PERSONAL NO TIENE ACCESOS ══ */
    ok('1) el dashboard de personal NO pinta accesos rapidos',
        gridP.children.length === 0 && gridP.innerHTML.indexOf('Base de Personal') < 0,
        gridP.children.length + ' cards');
    ok('1) el dashboard de personal oculta la SECCION entera (con su titulo)',
        secP.style.display === 'none', String(secP.style.display));

    /* ══ 2 · EL MODULO DE INGRESO LOS CONSERVA ══ */
    ok('2) el dashboard de ingreso conserva sus 3 accesos rapidos',
        gridI.children.length === 3 &&
        gridI.innerHTML.indexOf('Selección') >= 0 && gridI.innerHTML.indexOf('Contratación') >= 0,
        gridI.children.length + ' cards');
    ok('2) el dashboard de ingreso NO oculta la seccion',
        !secI.style.display, String(secI.style.display));

    /* ══ 3 · LOS NUMEROS DE LOS ACCESOS NO SE PIERDEN ══ */
    // Lo que decia la fila de accesos: el total, los permisos activos y los de
    // vacaciones. Ahora estan en las cards de arriba.
    personal.inst.data.personales = [{ id: 'pe-1', estado: 'activo', fechaIngreso: '2026-01-10' }];
    personal.inst.data.permisos = [{ id: 'x-1', estado: 'activo' }];
    const k = personal.inst._computeKpis();
    const cards = personal.inst._cardsPersonal(k);
    ok('3) el total y los permisos activos siguen a la vista (en las cards de arriba)',
        cards[0].value === k.total && k.total === 1 &&
        /1 permisos activos/.test(cards[1].sub) && /en vacaciones/.test(cards[1].sub),
        cards[0].value + ' | ' + cards[1].sub);

    /* ══ 4 · LA SECCION SIGUE EN EL HTML ══ */
    ok('4) la seccion de accesos sigue en el HTML del dashboard (la usa el modulo de ingreso)',
        /class="db-quick-access"/.test(A.html) && /id="db-quick-access-grid"/.test(A.html));

    /* ══ 5 · LA INTEGRIDAD ══ */
    const cjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/;
    ok('5) sin CJK, cirilico ni hangul en lo que se toco',
        !cjk.test(A.db) && !cjk.test(A.html));
    ok('5) el EOL de lo que se toco es LF puro',
        eolDe(A.db) === 'lf' && eolDe(A.html) === 'lf',
        eolDe(A.db) + '/' + eolDe(A.html));
    ok('5) el dashboard compila', compila(A.db));

    return {
        checks: checks,
        rojos: checks.filter(function (c) { return !c.c; }).map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
    };
}

// -- Las mordidas -------------------------------------------------------------
const MORDIDAS = [
    {
        nombre: 'el modulo de personal vuelve a pintar los accesos rapidos',
        muta: function (A) {
            A.db = mutar(A.db,
                "    if (this._perfil() !== 'ingreso') {\n" +
                "      var seccion = this.container.querySelector('.db-quick-access');",
                "    if (false) {\n" +
                "      var seccion = this.container.querySelector('.db-quick-access');",
                'mordida 1');
        }
    },
    {
        nombre: 'el modulo de ingreso tambien pierde los accesos rapidos',
        muta: function (A) {
            A.db = mutar(A.db,
                "    if (this._perfil() !== 'ingreso') {\n" +
                "      var seccion = this.container.querySelector('.db-quick-access');",
                "    if (true) {\n" +
                "      var seccion = this.container.querySelector('.db-quick-access');",
                'mordida 2');
        }
    },
    {
        nombre: 'el modulo de personal sigue PINTANDO las cards (solo ocultas)',
        muta: function (A) {
            A.db = mutar(A.db,
                "      if (seccion && seccion.style) seccion.style.display = 'none';\n      return;",
                "      if (seccion && seccion.style) seccion.style.display = 'none';",
                'mordida 3');
        }
    },
    {
        nombre: 'se oculta el grid pero no el titulo de la seccion',
        muta: function (A) {
            A.db = mutar(A.db,
                "      var seccion = this.container.querySelector('.db-quick-access');\n" +
                "      if (seccion && seccion.style) seccion.style.display = 'none';",
                "      var seccion = this.container.querySelector('.db-quick-access');",
                'mordida 4');
        }
    }
];

// -- La corrida ---------------------------------------------------------------
console.log('── 1 · el codigo real ─────────────────────────────────────────────');
const res = correr(ORIGINAL);
res.checks.forEach(function (c) {
    console.log((c.c ? 'OK  ' : 'FAIL') + '  ' + c.n + (c.e ? '  [' + c.e + ']' : ''));
});
if (res.rojos.length) {
    console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
    res.rojos.forEach(function (r) { console.log('   [FAIL] ' + r); });
    process.exit(1);
}
console.log('   ' + res.checks.length + '/' + res.checks.length + ' checks OK');

console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
let mudas = 0;
for (const m of MORDIDAS) {
    const A = Object.assign({}, ORIGINAL);
    let r = null, err = null;
    try {
        m.muta(A);
        r = correr(A);
    } catch (e) {
        err = e;
    }
    if (err) {
        if (String(err.message || '').indexOf('la mutacion no aplico') === 0) {
            console.log('   [MUDA] ' + m.nombre + '  ->  ' + err.message);
        } else {
            console.log('   [ERROR] ' + m.nombre + '  ->  ' + err.message);
        }
        mudas++;
        continue;
    }
    if (r.rojos.length) {
        console.log('   [OK  ] ' + m.nombre + '  ->  ' + r.rojos.length + ' checks rojos');
    } else {
        console.log('   [MUDA] ' + m.nombre + '  ->  el test NO se caego');
        mudas++;
    }
}
if (mudas) {
    console.log('\n❌ ' + mudas + ' mordidas NO muerden');
    process.exit(1);
}
console.log('   ' + MORDIDAS.length + '/' + MORDIDAS.length + ' mordidas muerden');

console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
console.log('✅ El Dashboard de "Gestion del Personal" ya no ofrece accesos rapidos:');
console.log('   · sus 3 cards de arriba llevan (por el pie) a las vistas hermanas');
console.log('   · el modulo de "Seleccion y Contratacion" conserva los suyos');
console.log('=======================================');
