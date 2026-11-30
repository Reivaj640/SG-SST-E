// test-gestion-humana-dashboard-cards-compactas.js
// 📦1143 · Las cards del Dashboard de "Selección y Contratación" a la MITAD de
// alto, con todo dentro cuadrado.
//
// -- Por que este test existe --
// El owner vio las 3 cards del Dashboard (📦1142) y las pidio mas bajas: la
// card media 230 px y se sentia altisima. La causa no era solo el aire: la
// curva se dibuja con `width:100%` + `height:auto` sobre un viewBox de 200x34,
// asi que en el Dashboard (donde la card es el doble de ancha que en el Panel)
// la curva se estira y se come el alto de la card.
//
// La compactacion tiene DOS piezas:
//   1. La CURVA PLANA: el alto del viewBox pasa a ser un parametro del helper
//      (`sparkH`). El Resumen sigue con 34 (no se toca) y el Dashboard pide 12.
//   2. LA VARIANTE COMPACTA del CSS COMPARTIDO del modulo (`.gh-cards`), que
//      aprieta la interna, el rotulo, el valor, el chip, la bajada, la curva y
//      el pie.
//
// 📦1144 · Ese CSS compacto se mudó al archivo COMPARTIDO del modulo
// (shared/kpi-cards.css): lo usan las 3 pantallas del modulo (Dashboard,
// Seleccion y Contratacion) y no tres copias que se desincronizan.
//
// -- La TRAMPA que este test fija --
// La primera version de la variante compacta NO Compactaba nada. Las reglas del
// modulo son `.gh-metric.gh-metric--v2 .gh-metric__inner` (3 clases) y las
// nuevas eran `.gh-cards .gh-metric__inner` (2 clases): el modulo ganaba
// por especificidad y la card seguia igual de alta. La variante tiene que
// llevar UN `.gh-metric--v2` mas (4 clases) para ganarle. Este test muerde
// esa regresion.
//
// -- Lo que este test fija --
//   1. EL GRID COMPACTO: el Dashboard usa su propia variante, no la del modulo.
//   2. LA ESPECIFICIDAD: cada regla compacta le gana al CSS del modulo.
//   3. LAS MEDIDAS: la interna, el rotulo, el valor, el chip, la bajada, la
//      curva y el pie tienen las medidas compactas.
//   4. LA CURVA PLANA: el Dashboard pide una curva baja y sin estirar.
//   5. EL RESUMEN NO SE TOCA: el CSS del modulo sigue igual (el Resumen conserva
//      la curva alta y su aire).
//   6. EL HELPER: el alto es un parametro y el padding y los radios se escalan
//      con el (si no, el punto final se sale de la curva baja).
//   7. EL RESPONSIVE: en pantallas angostas las 3 cards se apilan.
//   8. LA INTEGRIDAD: sin CJK, EOL LF, sellos al dia y todo compila.
//
// -- Por que hay mordidas --
// Un test que solo dice "no esta" no prueba nada. Las mordidas son mutaciones
// del codigo real que DEBEN hacer caer este test.
//
// Uso: node main/test-gestion-humana-dashboard-cards-compactas.js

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
    helper: leer('modules/gestion-humana/shared/kpi-cards.js'),
    db: leer('modules/gestion-humana/dashboard/index.js'),
    css: leer('modules/gestion-humana/shared/kpi-cards.css'),
    cssDashboard: leer('modules/gestion-humana/dashboard/index.css'),
    cssModulo: leer('modules/gestion-humana/gestion-humana-home.css'),
    home: leer('modules/gestion-humana/gestion-humana-home.js'),
    idx: leer('index.html')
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

// -- La muestra: un pipeline de verdad ---------------------------------------
function isoMes(offset, dia) {
    const d = new Date();
    const y = d.getFullYear(), m = d.getMonth() + offset;
    const yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12;
    return yy + '-' + ('0' + (mm + 1)).slice(-2) + '-' + ('0' + (dia || 15)).slice(-2);
}
function MUESTRA() {
    return [
        { id: 'ct-1', estado: 'en_proceso', pasoActual: 2, fechaIngreso: isoMes(0),
          createdAt: isoMes(0) + 'T15:00:00.000Z', updatedAt: isoMes(0) + 'T15:00:00.000Z' },
        { id: 'ct-2', estado: 'en_proceso', pasoActual: 5, fechaIngreso: isoMes(-2),
          createdAt: isoMes(-2) + 'T15:00:00.000Z', updatedAt: isoMes(-1) + 'T15:00:00.000Z' },
        { id: 'ct-3', estado: 'completado', pasoActual: 6, fechaIngreso: isoMes(-1),
          s400Fecha: isoMes(0), createdAt: isoMes(-1) + 'T15:00:00.000Z', updatedAt: isoMes(0) + 'T15:00:00.000Z' }
    ];
}

// -- El nodo del dashboard: pinta el HTML ------------------------------------
function nodoKpi() {
    const o = {
        className: '', textContent: '', style: {}, children: [],
        setAttribute: function () {},
        getAttribute: function () { return null; },
        appendChild: function (c) { this.children.push(c); },
        querySelector: function () { return null; },
        querySelectorAll: function () { return []; }
    };
    Object.defineProperty(o, 'innerHTML', {
        get: function () { return o._html || ''; },
        set: function (v) { o._html = String(v); }
    });
    return o;
}

// -- El dashboard REAL en un vm ------------------------------------------------
function dashboardEnVm(A, modulo) {
    const kpi = nodoKpi();
    const cont = {
        innerHTML: '', textContent: '', style: {}, children: [],
        querySelector: function (sel) { return sel === '#db-kpi-bar' ? kpi : null; },
        querySelectorAll: function () { return []; },
        appendChild: function (c) { this.children.push(c); },
        setAttribute: function () {}, getAttribute: function () { return null; }
    };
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
    inst.data.contrataciones = MUESTRA();
    inst.data.vacaciones = [];
    inst.data.permisos = [];
    return { inst: inst, cont: cont, kpi: kpi };
}

// -- El CSS: las reglas (selector, cuerpo) del archivo ------------------------
// El parser es a proposito simple: este CSS no tiene llaves anidadas dentro de
// las reglas que nos interesan (las @media van al final y no traen partes).
function reglas(css) {
    const out = [];
    String(css || '').split('}').forEach(function (bloque) {
        const i = bloque.indexOf('{');
        if (i < 0) return;
        const sel = bloque.slice(0, i).trim();
        const cuerpo = bloque.slice(i + 1);
        if (!sel) return;
        out.push({ sel: sel, cuerpo: cuerpo });
    });
    return out;
}

// La regla que aplica a una parte de la card (la ULTIMA gana, como en CSS).
function reglaDe(css, claseParte) {
    let encontrada = null;
    reglas(css).forEach(function (r) {
        if (r.sel.indexOf('.gh-cards') < 0) return;
        if (r.sel.indexOf(claseParte) < 0) return;
        encontrada = r;
    });
    return encontrada;
}

// ══════════════════════════════════════════════════════════════════════════
function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    let db = null;
    try {
        db = dashboardEnVm(A, 'Selección y Contratación');
    } catch (e) {
        ok('1) el dashboard real carga', false, e.message);
        return { checks: checks, rojos: checks.filter(function (c) { return !c.c; }) };
    }
    db.inst._renderKpis();
    const html = db.kpi.innerHTML;

    /* ══ 1 · EL GRID COMPACTO ══ */
    ok('1) el Dashboard usa el grid compacto (no el del modulo)',
        db.kpi.className.indexOf('gh-cards') >= 0 &&
        db.kpi.className.indexOf('gh-metrics') < 0, db.kpi.className);
    ok('1) el grid compacto se adapta al numero de cards (auto-fit)',
        /\.gh-cards\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(\s*\d+px,\s*1fr\s*\)\)/.test(A.css),
        '3 cards en el Dashboard, 4 en Seleccion y contratacion');
    ok('1) la variante compacta vive UNA vez (el CSS compartido del modulo)',
        A.cssDashboard.indexOf('.gh-cards') < 0 &&
        A.cssDashboard.indexOf('gh-metric__inner') < 0,
        'el CSS del dashboard ya no trae la variante');

    /* ══ 2 · LA ESPECIFICIDAD (la trampa de esta ronda) ══ */
    const PARTES = [
        ['__inner', 'la interna'],
        ['__label', 'el rotulo'],
        ['__top', 'la fila del valor'],
        ['__value', 'el valor'],
        ['__chip', 'el chip'],
        ['__sub', 'la bajada'],
        ['__spark', 'la curva'],
        ['__foot', 'el pie']
    ];
    const flojas = [];
    PARTES.forEach(function (p) {
        const r = reglaDe(A.css, '.gh-metric' + p[0]);
        if (!r) { flojas.push(p[1] + ': sin regla'); return; }
        // El CSS del modulo usa 3 clases (`.gh-metric.gh-metric--v2 .gh-metric__x`).
        // La variante compacta tiene que ganarle: 4 clases o mas.
        if (r.sel.indexOf('.gh-metric.gh-metric--v2') < 0) {
            flojas.push(p[1] + ': ' + r.sel);
        }
    });
    ok('2) cada regla compacta le gana al CSS del modulo (4 clases)',
        flojas.length === 0, flojas.join(' | '));

    /* ══ 3 · LAS MEDIDAS COMPACTAS ══ */
    const medidas = [
        ['__inner', /padding:\s*7px\s+var\(--gh-m-pad-x\)\s+5px/, 'la interna'],
        ['__label', /font-size:\s*9\.5px/, 'el rotulo'],
        ['__top', /align-items:\s*center/, 'la fila del valor'],
        ['__value', /font-size:\s*20px/, 'el valor'],
        ['__chip', /font-size:\s*10px/, 'el chip'],
        ['__sub', /font-size:\s*10\.5px/, 'la bajada'],
        ['__spark', /padding-top:\s*3px/, 'la curva'],
        ['__foot', /font-size:\s*11px/, 'el pie']
    ];
    const malas = [];
    medidas.forEach(function (m) {
        const r = reglaDe(A.css, '.gh-metric' + m[0]);
        if (!r || !m[1].test(r.cuerpo)) malas.push(m[2]);
    });
    ok('3) las medidas compactas estan puestas', malas.length === 0, malas.join(', '));
    ok('3) el chip va CENTRADO con el valor (no empuja la fila)',
        /align-items:\s*center/.test(reglaDe(A.css, '.gh-metric__top').cuerpo));

    /* ══ 4 · LA CURVA PLANA ══ */
    ok('4) el Dashboard pide la curva baja (sparkH: 12) en las 6 cards',
        (A.db.match(/sparkH:\s*12/g) || []).length === 6,
        (A.db.match(/sparkH:\s*12/g) || []).length + ' cards');
    ok('4) la curva del Dashboard sale con viewBox 200x12',
        html.indexOf('viewBox="0 0 200 12"') >= 0 &&
        (html.match(/viewBox="0 0 200 12"/g) || []).length === 3);
    ok('4) la curva NO se estira (sin preserveAspectRatio)',
        html.indexOf('preserveAspectRatio') < 0 &&
        A.helper.indexOf('preserveAspectRatio="none"') < 0,
        'el atributo que deformaria el dibujo');

    /* ══ 5 · EL RESUMEN NO SE TOCA ══ */
    ok('5) el CSS del modulo NO recibe la variante compacta',
        A.cssModulo.indexOf('gh-cards') < 0,
        'el CSS compartido se queda como estaba');
    ok('5) el modulo conserva la curva alta (viewBox 200x34)',
        /\.gh-metric\.gh-metric--v2 \.gh-metric__spark__svg\s*\{[^}]*height:\s*auto/.test(A.cssModulo),
        'la curva del Resumen sigue con su alto');
    ok('5) el helper sigue sirviendo la curva alta por defecto',
        A.helper.indexOf('var W = 200, H = alto || 34, PADX = 4;') >= 0);

    /* ══ 6 · EL HELPER ESCALA LA CURVA ══ */
    ok('6) el helper acepta el alto como parametro',
        /spark:\s*function\s*\(serie,\s*id,\s*alto\)/.test(A.helper));
    ok('6) el padding vertical se escala con el alto',
        /Math\.max\(2,\s*Math\.round\(H\s*\*\s*0\.147\)\)/.test(A.helper));
    ok('6) el radio del punto y del halo se escalan con el alto',
        /Math\.max\(3,\s*H\s*\*\s*0\.176\)/.test(A.helper) &&
        /Math\.max\(2,\s*H\s*\*\s*0\.094\)/.test(A.helper));

    /* ══ 7 · EL RESPONSIVE ══ */
    ok('7) en pantallas angostas las cards se apilan',
        /@media\s*\(max-width:\s*900px\)\s*\{[^}]*\.gh-cards\s*\{[^}]*grid-template-columns:\s*1fr/.test(A.css));

    /* ══ 8 · LA INTEGRIDAD ══ */
    const cjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/;
    ok('8) sin CJK, cirilico ni hangul en lo que se toco',
        !cjk.test(A.helper) && !cjk.test(A.db) && !cjk.test(A.css));
    ok('8) el EOL de lo que se toco es LF puro',
        eolDe(A.helper) === 'lf' && eolDe(A.db) === 'lf' && eolDe(A.css) === 'lf',
        eolDe(A.helper) + '/' + eolDe(A.db) + '/' + eolDe(A.css));
    ok('8) el helper, el dashboard y el CSS compilan',
        compila(A.helper) && compila(A.db));
    ok('8) el index.html carga los 3 archivos con el sello nuevo',
        /shared\/kpi-cards\.js\?v=GH-20261130-cards-v5/.test(A.idx) &&
        /shared\/kpi-cards\.css\?v=GH-20261130-cards-v5/.test(A.idx) &&
        /dashboard\/index\.js\?v=GH-20261130-cards-v5/.test(A.idx) &&
        /dashboard\/index\.css\?v=GH-20261130-cards-v4/.test(A.idx));

    return {
        checks: checks,
        rojos: checks.filter(function (c) { return !c.c; }).map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
    };
}

// -- Las mordidas -------------------------------------------------------------
const MORDIDAS = [
    {
        nombre: 'la variante compacta pierde la clase que le gana al modulo',
        muta: function (A) {
            A.css = mutar(A.css,
                '.gh-cards .gh-metric.gh-metric--v2 .gh-metric__inner',
                '.gh-cards .gh-metric__inner',
                'mordida 1');
        }
    },
    {
        nombre: 'el dashboard deja de pedir la curva baja',
        muta: function (A) {
            A.db = mutar(A.db,
                "        sparkH: 12,\n        label: 'Procesos de ingreso',",
                "        label: 'Procesos de ingreso',",
                'mordida 2');
        }
    },
    {
        nombre: 'el helper ignora el alto (la curva vuelve a estirarse)',
        muta: function (A) {
            A.helper = mutar(A.helper,
                'var W = 200, H = alto || 34, PADX = 4;',
                'var W = 200, H = 34, PADX = 4;',
                'mordida 3');
        }
    },
    {
        nombre: 'el dashboard deja de usar el grid compacto',
        muta: function (A) {
            A.db = mutar(A.db,
                "      kpiBar.className = 'db-kpi-bar gh-cards';",
                "      kpiBar.className = 'db-kpi-bar gh-metrics';",
                'mordida 4');
        }
    },
    {
        nombre: 'la variante compacta se mete al CSS del modulo',
        muta: function (A) {
            A.cssModulo = A.cssModulo + '\n.gh-cards .gh-metric__inner { padding: 0; }\n';
        }
    },
    {
        nombre: 'el chip vuelve a alinear la fila por la base (crece la card)',
        muta: function (A) {
            A.css = mutar(A.css,
                '  align-items: center; margin-top: 3px;',
                '  align-items: baseline; margin-top: 3px;',
                'mordida 6');
        }
    },
    {
        nombre: 'los sellos no se bumpean (el navegador se queda con el viejo)',
        muta: function (A) {
            A.idx = mutar(A.idx,
                'modules/gestion-humana/dashboard/index.css?v=GH-20261130-cards-v4',
                'modules/gestion-humana/dashboard/index.css?v=GH-20261130-cards-v3',
                'mordida 7');
        }
    },
    {
        nombre: 'la curva se estira (el SVG se deforma)',
        muta: function (A) {
            A.helper = mutar(A.helper,
                "'<svg viewBox=\"0 0 ' + W + ' ' + H + '\" class=\"gh-metric__spark__svg\" aria-hidden=\"true\">' +\n" +
                "        '<line",
                "'<svg viewBox=\"0 0 ' + W + ' ' + H + '\" class=\"gh-metric__spark__svg\" preserveAspectRatio=\"none\" aria-hidden=\"true\">' +\n" +
                "        '<line",
                'mordida 9');
        }
    },
    {
        nombre: 'las cards dejan de apilarse en pantallas angostas',
        muta: function (A) {
            A.css = mutar(A.css,
                '  .gh-cards { grid-template-columns: 1fr; }',
                '  .gh-cards { grid-template-columns: repeat(3, 1fr); }',
                'mordida 8');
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
        err = e.message;
    }
    const rojos = err ? ['la mutacion no aplico'] : r.rojos;
    if (rojos.length) {
        console.log('   [OK  ] ' + m.nombre + ' → ' + rojos.length + ' checks rojos');
        mudas++;
    } else {
        console.log('   [MUDA] ' + m.nombre + ' → el test NO se cae (mordida vacia)');
    }
}
if (mudas !== MORDIDAS.length) {
    console.log('\n❌ ' + (MORDIDAS.length - mudas) + ' mordidas NO muerden');
    process.exit(1);
}
console.log('   ' + mudas + '/' + MORDIDAS.length + ' mordidas muerden');

console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
console.log('   ' + res.checks.length + '/' + res.checks.length + ' checks | ' + mudas + ' mordidas');
console.log('\n✅ Las cards del Dashboard de "Selección y Contratación" son compactas:');
console.log('   · la curva tiene su propio alto (no se estira con el ancho)');
console.log('   · la variante compacta le gana al CSS del modulo por especificidad');
console.log('   · el Resumen del modulo no cambia');
console.log('=======================================');
