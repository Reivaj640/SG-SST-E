// test-gestion-humana-dashboard-cards-v2.js
// 📦1142 · El DASHBOARD de "Selección y Contratación" pasa de la barra de 6
// números a 3 CARDS v2 (card dentro de card), las mismas del Resumen.
//
// -- Por que este test existe --
// El Panel de Control (📦1118) y el Resumen de este mismo módulo (📦1132) ya
// tienen el diseño "card dentro de card": la EXTERNA con el tono suave y el
// pie, la INTERNA (clara) con el rótulo, el valor + chip, la bajada y la curva
// de 12 meses. El Dashboard de este módulo se quedó atrás con la barra vieja
// (6 KPIs en una fila, sin curva y sin pie).
//
// Lo que este test fija:
//   1. LAS 3 CARDS: el módulo de ingreso pinta cards v2 (no la barra) y la
//      barra sigue siendo del módulo de personal.
//   2. LA ESTRUCTURA: card dentro de card, con el pie FUERA de la interna.
//   3. LA HISTORIA DEL PIPELINE: los 6 números de la barra vieja siguen TODOS
//      a la vista (el total, el desglose, los de esta semana, los cancelados y
//      el % de cierre).
//   4. LA CURVA ES REAL: la de "procesos iniciados por mes" y la de "cerrados
//      por mes". La de "en proceso" NO se inventa (es el estado de hoy: la base
//      no guarda el historico de estados), asi que dibuja la linea de puntos.
//   5. LA VENTANA: 12 meses, el indice 11 es el mes en curso, y lo que esta
//      fuera de la ventana NO entra en la curva (pero si en el numero).
//   6. EL PIE: navega por el bus del modulo a una vista DE SU PERFIL.
//   7. UNA SOLA IMPLEMENTACION: la ventana de 12 meses vive en el helper
//      compartido y el Resumen y el Dashboard delegan en el.
//
// -- Por que hay mordidas --
// Un test que solo dice "no está" no prueba nada. Las mordidas son mutaciones
// del codigo real que DEBEN hacer caer este test.
//
// Uso: node main/test-gestion-humana-dashboard-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.join(__dirname, '..');
const DIR = path.join(APP, 'modules', 'gestion-humana');

function leer(rel) {
    const p = path.join(APP, rel);
    if (!fs.existsSync(p)) return '';
    return fs.readFileSync(p, 'utf8');
}

const ORIGINAL = {
    helper: leer('modules/gestion-humana/shared/kpi-cards.js'),
    db: leer('modules/gestion-humana/dashboard/index.js'),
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
// Las fechas son RELATIVAS a hoy (la ventana son los ultimos 12 meses).
function isoMes(offset, dia) {
    const d = new Date();
    const y = d.getFullYear(), m = d.getMonth() + offset;
    const yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12;
    return yy + '-' + ('0' + (mm + 1)).slice(-2) + '-' + ('0' + (dia || 15)).slice(-2);
}
function MUESTRA() {
    return [
        // Creado ESTE mes, en proceso, paso 2 (seleccion).
        { id: 'ct-1', estado: 'en_proceso', pasoActual: 2, fechaIngreso: isoMes(0),
          createdAt: isoMes(0) + 'T15:00:00.000Z', updatedAt: isoMes(0) + 'T15:00:00.000Z' },
        // Creado hace 2 meses, en proceso, paso 5 (contratacion).
        { id: 'ct-2', estado: 'en_proceso', pasoActual: 5, fechaIngreso: isoMes(-2),
          createdAt: isoMes(-2) + 'T15:00:00.000Z', updatedAt: isoMes(-1) + 'T15:00:00.000Z' },
        // Completado este mes (el paso 6 es el S400: ahi se cierra).
        { id: 'ct-3', estado: 'completado', pasoActual: 6, fechaIngreso: isoMes(-1),
          s400Fecha: isoMes(0), createdAt: isoMes(-1) + 'T15:00:00.000Z', updatedAt: isoMes(0) + 'T15:00:00.000Z' },
        // Completado hace 3 meses.
        { id: 'ct-4', estado: 'completado', pasoActual: 6, fechaIngreso: isoMes(-4),
          s400Fecha: isoMes(-3), createdAt: isoMes(-4) + 'T15:00:00.000Z', updatedAt: isoMes(-3) + 'T15:00:00.000Z' },
        // Cancelado (no cuenta como proceso de ingreso).
        { id: 'ct-5', estado: 'cancelado', pasoActual: 2, fechaIngreso: isoMes(-1),
          createdAt: isoMes(-1) + 'T15:00:00.000Z', updatedAt: isoMes(0) + 'T15:00:00.000Z' },
        // MUY viejo (hace 14 meses): esta FUERA de la ventana de la curva,
        // pero su numero SI cuenta (es un proceso en proceso de hoy).
        { id: 'ct-6', estado: 'en_proceso', pasoActual: 1, fechaIngreso: isoMes(-14),
          createdAt: isoMes(-14) + 'T15:00:00.000Z', updatedAt: isoMes(-14) + 'T15:00:00.000Z' }
    ];
}
const PERSONALES = [
    { id: 'bp-1', nombres: 'Ana', apellidos: 'Restrepo', estado: 'activo' },
    { id: 'bp-2', nombres: 'Luis', apellidos: 'Castro', estado: 'activo' }
];

// -- El nodo del dashboard: pinta el HTML y expone los pies (para clickearlos)
function nodoKpi() {
    const o = {
        className: '', textContent: '', style: {}, children: [],
        _pies: [], _html: '',
        setAttribute: function () {},
        getAttribute: function () { return null; },
        appendChild: function (c) { this.children.push(c); },
        querySelector: function () { return null; },
        querySelectorAll: function (sel) { return sel === '.gh-metric__foot' ? this._pies : []; }
    };
    Object.defineProperty(o, 'innerHTML', {
        get: function () { return o._html; },
        set: function (v) {
            o._html = String(v);
            o._pies = [];
            const re = /<button type="button" class="gh-metric__foot" data-gh-foot="([^"]+)">/g;
            let m;
            while ((m = re.exec(o._html)) !== null) {
                const clave = m[1];
                const listeners = [];
                o._pies.push({
                    clave: clave,
                    getAttribute: function (n) { return n === 'data-gh-foot' ? clave : null; },
                    addEventListener: function (t, fn) { if (t === 'click') listeners.push(fn); },
                    click: function () { listeners.forEach(function (fn) { fn(); }); }
                });
            }
        }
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
    // Las vistas que salen por el bus (las manda el pie de cada card).
    const captura = { vistas: [], kpisBarra: null };
    sandbox.dispatchEvent = function (e) {
        if (e && e.detail && e.detail.view) captura.vistas.push(e.detail.view);
        return true;
    };
    // La barra vieja (la usa el modulo de personal).
    sandbox.GHKPIBar = {
        render: function (bar, kpis) { captura.kpisBarra = kpis; }
    };

    vm.createContext(sandbox);
    vm.runInContext(A.helper, sandbox, { filename: 'shared/kpi-cards.js' });
    vm.runInContext(A.db, sandbox, { filename: 'dashboard/index.js' });
    const inst = new sandbox.window.DashboardComponent(cont, 'EMPRESA DEMO', modulo, 'Dashboard', function () { });
    inst.data.personales = PERSONALES.map(function (p) { return Object.assign({}, p); });
    inst.data.contrataciones = MUESTRA();
    inst.data.vacaciones = [];
    inst.data.permisos = [];
    return { inst: inst, cont: cont, kpi: kpi, captura: captura };
}

// -- Las vistas que el home le da al modulo 1 (los destinos validos) ---------
function vistasDe(home, modulo) {
    const esc = String(modulo).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp("'" + esc + "':\\s*\\{\\s*\\n?\\s*vistas:\\s*\\[([^\\]]*)\\]");
    const m = re.exec(String(home || ''));
    if (!m) return [];
    return m[1].split(',').map(function (s) {
        return s.trim().replace(/^['"]|['"]$/g, '');
    }).filter(Boolean);
}

// ══════════════════════════════════════════════════════════════════════════
function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    let db1 = null, db2 = null;
    try {
        db1 = dashboardEnVm(A, 'Selección y Contratación');
        db2 = dashboardEnVm(A, 'Gestión del Personal');
    } catch (e) {
        ok('1) el dashboard real carga', false, e.message);
        return { checks: checks, rojos: checks.filter(function (c) { return !c.c; }) };
    }

    db1.inst._renderKpis();
    db2.inst._renderKpis();
    const html = db1.kpi.innerHTML;

    /* ══ 1 · LAS 3 CARDS DEL MÓDULO DE INGRESO ══ */
    const cards = html.split('<article class="gh-metric gh-metric--v2');
    ok('1) el modulo de ingreso pinta 3 CARDS v2 (no la barra)',
        cards.length === 4 && db1.captura.kpisBarra === null,
        (cards.length - 1) + ' cards');
    ok('1) el grid de las cards es el COMPACTO del modulo (3 columnas)',
        db1.kpi.className.indexOf('gh-cards') >= 0 &&
        db1.kpi.className.indexOf('gh-metrics') < 0, db1.kpi.className);

    /* ══ 2 · LA ESTRUCTURA (card dentro de card) ══ */
    ok('2) cada card trae la interna con rotulo, valor, chip, bajada y curva',
        (html.match(/class="gh-metric__inner"/g) || []).length === 3 &&
        (html.match(/class="gh-metric__label"/g) || []).length === 3 &&
        (html.match(/class="gh-metric__value"/g) || []).length === 3 &&
        (html.match(/class="gh-metric__chip /g) || []).length === 3 &&
        (html.match(/class="gh-metric__sub"/g) || []).length === 3 &&
        (html.match(/class="gh-metric__spark"/g) || []).length === 3,
        'inner/label/value/chip/sub/spark');
    ok('2) el pie es un BOTON y esta FUERA de la interna',
        (html.match(/<button type="button" class="gh-metric__foot"/g) || []).length === 3 &&
        /<\/div><button type="button" class="gh-metric__foot"/.test(html),
        'la interna se cierra antes del pie');
    ok('2) la tarjeta NO es un boton (el pie si lo es)',
        (html.match(/<article class="gh-metric/g) || []).length === 3 &&
        html.indexOf('<button class="gh-metric') < 0);

    /* ══ 3 · LA HISTORIA DEL PIPELINE ══ */
    const rotulos = (html.match(/gh-metric__label">([^<]*)/g) || []).map(function (s) {
        return s.split('">')[1];
    });
    ok('3) las 3 cards cuentan el pipeline (ingreso, en proceso, completados)',
        rotulos.length === 3 && rotulos[0] === 'Procesos de ingreso' &&
        rotulos[1] === 'En proceso' && rotulos[2] === 'Completados',
        rotulos.join(' | '));
    ok('3) el desglose sigue a la vista (N en seleccion, N en contratacion)',
        html.indexOf('en seleccion') >= 0 && html.indexOf('en contratacion') >= 0,
        'el chip de la card "En proceso"');
    ok('3) los de mas tambien: esta semana, cancelados y % de cierre',
        html.indexOf('esta semana') >= 0 && html.indexOf('cancelados') >= 0 &&
        html.indexOf('% de cierre') >= 0,
        'las bajadas y el chip de cierre');
    ok('3) el modulo de ingreso NO habla de personal',
        html.indexOf('Total Personal') < 0 && html.indexOf('Permisos Activos') < 0);

    /* ══ 4 · LA CURVA ES REAL ══ */
    const curvas = html.split('<div class="gh-metric__spark">');
    ok('4) las 3 cards traen su curva',
        curvas.length === 4, (curvas.length - 1) + ' curvas');
    // La 1 y la 3 tienen dato: la curva es una linea con tramos.
    const conTramos = (trozo) => ((trozo.match(/ Q /g) || []).length >= 1) &&
        (trozo.indexOf('gh-metric__spark__line') >= 0);
    ok('4) la curva de "procesos iniciados" es REAL (tiene tramos)',
        conTramos(curvas[1]), 'sin dato seria la linea de puntos');
    ok('4) la curva de "cerrados por mes" es REAL (tiene tramos)',
        conTramos(curvas[3]), 'sin dato seria la linea de puntos');
    ok('4) la de "en proceso" NO se inventa (linea de puntos)',
        curvas[2].indexOf('stroke-dasharray="3 4"') >= 0 &&
        curvas[2].indexOf('gh-metric__spark__line') < 0,
        'el estado de hoy no tiene historico guardado');
    ok('4) la curva NO estira el dibujo (viewBox propio, sin preserveAspectRatio)',
        html.indexOf('preserveAspectRatio') < 0 &&
        html.indexOf('viewBox="0 0 200 12"') >= 0,
        'la curva compacta del dashboard');

    /* ══ 5 · LA VENTANA DE 12 MESES ══ */
    // El indice 11 es el mes en curso: el proceso creado este mes esta en el
    // ultimo punto de la serie de iniciados.
    const serieIniciados = db1.inst._cardsIngreso(db1.inst._computeKpis())[0].serie;
    ok('5) la ventana es de 12 meses', serieIniciados.length === 12,
        serieIniciados.length + ' meses');
    ok('5) el indice 11 es el mes en curso (el proceso de hoy cuenta)',
        serieIniciados[11] === 1, JSON.stringify(serieIniciados));
    // El proceso de hace 14 meses esta FUERA de la ventana de la curva, pero
    // su numero SI cuenta (es un proceso en proceso de HOY). Se comprueba con
    // una muestra que tiene SOLO ese proceso.
    const viejo = dashboardEnVm(A, 'Selección y Contratación');
    viejo.inst.data.contrataciones = [MUESTRA()[5]];
    viejo.inst._renderKpis();
    const serieViejo = viejo.inst._cardsIngreso(viejo.inst._computeKpis())[0].serie;
    ok('5) lo que esta fuera de la ventana NO entra en la curva',
        serieViejo.every(function (n) { return n === 0; }),
        'la curva del proceso de hace 14 meses: ' + JSON.stringify(serieViejo));
    ok('5) pero su numero SI cuenta (es un proceso en proceso de hoy)',
        viejo.inst._computeKpis().totalProcesos === 1,
        String(viejo.inst._computeKpis().totalProcesos));
    const serieCerrados = db1.inst._cardsIngreso(db1.inst._computeKpis())[2].serie;
    ok('5) la serie de cerrados cuenta el mes en que se cerro (S400)',
        serieCerrados[11] === 1 && serieCerrados[8] === 1,
        JSON.stringify(serieCerrados));

    /* ══ 6 · EL PIE NAVEGA DENTRO DEL MÓDULO ══ */
    const vistasValidas = vistasDe(A.home, 'Selección y Contratación');
    const pies = db1.kpi.querySelectorAll('.gh-metric__foot');
    ok('6) hay 3 pies', pies.length === 3, String(pies.length));
    db1.captura.vistas = [];
    pies.forEach(function (p) { p.click(); });
    ok('6) cada pie manda su vista al bus del modulo',
        db1.captura.vistas.length === 3 &&
        db1.captura.vistas.every(function (v) { return vistasValidas.indexOf(v) >= 0; }),
        db1.captura.vistas.join(',') + ' | validas: ' + vistasValidas.join(','));
    ok('6) el pie de "en proceso" abre Seleccion',
        db1.captura.vistas.indexOf('seleccion') >= 0, db1.captura.vistas.join(','));
    ok('6) el pie de "ingreso" abre contratacion',
        db1.captura.vistas.indexOf('contratacion') >= 0, db1.captura.vistas.join(','));

    /* ══ 7 · EL MÓDULO DE PERSONAL (📦1145 · de la BARRA a las 3 CARDS) ══ */
    const html2 = db2.kpi.innerHTML;
    const barra2 = db2.captura.kpisBarra || [];
    const etiquetas2 = (html2.match(/gh-metric__label">([^<]*)/g) || []).map(function (s) { return s.split('">')[1]; });
    ok('7) el modulo de personal ahora pinta 3 CARDS (no la barra)',
        (html2.match(/<article class="gh-metric/g) || []).length === 3 &&
        html2.indexOf('gh-kpi-bar') < 0 && barra2.length === 0,
        (html2.match(/<article class="gh-metric/g) || []).length + ' cards');
    ok('7) las 3 cards del personal cuentan la historia',
        etiquetas2.length === 3 && etiquetas2[0] === 'Total personal' &&
        etiquetas2[1] === 'Ausencias de hoy' && etiquetas2[2] === 'Vacaciones registradas',
        etiquetas2.join(' | '));
    ok('7) el modulo de personal no se mete en la historia del ingreso',
        etiquetas2.indexOf('En proceso') < 0 && etiquetas2.indexOf('Procesos de ingreso') < 0,
        etiquetas2.join(' | '));

    /* ══ 8 · UNA SOLA IMPLEMENTACIÓN ══ */
    const ventanas = (A.helper.match(/for \(var i = 11; i >= 0; i--\)/g) || []).length +
        (A.home.match(/for \(var i = 11; i >= 0; i--\)/g) || []).length +
        (A.db.match(/for \(var i = 11; i >= 0; i--\)/g) || []).length;
    ok('8) la ventana de 12 meses vive UNA sola vez (en el helper)',
        ventanas === 1, ventanas + ' ventanas');
    ok('8) el Resumen delega en el helper',
        A.home.indexOf('window.GHKpiCards.serie12Meses') >= 0 &&
        A.home.indexOf('window.GHKpiCards.spark') >= 0 &&
        A.home.indexOf('window.GHKpiCards.htmlCard') >= 0);
    ok('8) el Dashboard usa el helper (no su propia copia)',
        A.db.indexOf('window.GHKpiCards.render') >= 0 &&
        A.db.indexOf('window.GHKpiCards.serie12Meses') >= 0);
    ok('8) el helper se carga en el index antes del home',
        A.idx.indexOf('shared/kpi-cards.js') >= 0 &&
        A.idx.indexOf('shared/kpi-cards.js') < A.idx.indexOf('gestion-humana-home.js'));

    /* ══ 9 · LA INTEGRIDAD ══ */
    const cjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/;
    ok('9) sin CJK, cirilico ni hangul en lo que se toco',
        !cjk.test(A.helper) && !cjk.test(A.db) && !cjk.test(A.home));
    ok('9) el EOL de lo que se toco es LF puro',
        eolDe(A.helper) === 'lf' && eolDe(A.db) === 'lf' && eolDe(A.home) === 'lf',
        eolDe(A.helper) + '/' + eolDe(A.db) + '/' + eolDe(A.home));
    ok('9) el helper y el dashboard compilan',
        compila(A.helper) && compila(A.db));
    ok('9) el index.html carga el helper y el dashboard con el sello nuevo',
        /shared\/kpi-cards\.js\?v=GH-20261130-cards-v5/.test(A.idx) &&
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
        nombre: 'el modulo de ingreso vuelve a la barra de KPIs',
        muta: function (A) {
            A.db = mutar(A.db,
                "    if (this._perfil() === 'ingreso') {\n" +
                "      kpiBar.className = 'db-kpi-bar gh-cards';",
                "    if (this._perfil() === 'ingreso') {\n" +
                "      kpiBar.className = 'db-kpi-bar';",
                'mordida 1');
        }
    },
    {
        nombre: 'la card de "en proceso" se inventa una serie',
        muta: function (A) {
            A.db = mutar(A.db,
                "        // Sin serie: el estado de hoy no tiene historico guardado.\n" +
                "        serie: [],",
                "        // Sin serie: el estado de hoy no tiene historico guardado.\n" +
                "        serie: [1, 2, 3],",
                'mordida 2');
        }
    },
    {
        nombre: 'la ventana de la curva deja de ser de 12 meses',
        muta: function (A) {
            A.helper = mutar(A.helper,
                "    for (var i = 11; i >= 0; i--) {",
                "    for (var i = 23; i >= 0; i--) {",
                'mordida 3');
        }
    },
    {
        nombre: 'el pie deja de navegar',
        muta: function (A) {
            A.db = mutar(A.db,
                "        window.dispatchEvent(new CustomEvent('gh-shell-navigate', { detail: { view: vista } }));",
                "        // el pie ya no navega",
                'mordida 4');
        }
    },
    {
        nombre: 'el pie lleva a una vista de otro modulo',
        muta: function (A) {
            A.db = mutar(A.db,
                "        pieTexto: 'Ver Contratacion',\n        vista: 'contratacion'\n      },\n      {\n        clave: 'proceso',",
                "        pieTexto: 'Ver Contratacion',\n        vista: 'vacaciones'\n      },\n      {\n        clave: 'proceso',",
                'mordida 5');
        }
    },
    {
        nombre: 'la ventana de 12 meses se duplica (el home recupera la suya)',
        muta: function (A) {
            A.home = mutar(A.home,
                "    return window.GHKpiCards.serie12Meses(lista, fechaDe);",
                "    for (var i = 11; i >= 0; i--) { }\n" +
                "    return window.GHKpiCards.serie12Meses(lista, fechaDe);",
                'mordida 6');
        }
    },
    {
        nombre: 'el modulo de personal vuelve a la BARRA',
        muta: function (A) {
            A.db = mutar(A.db,
                "    kpiBar.className = 'db-kpi-bar gh-cards';\n" +
                "    window.GHKpiCards.render(kpiBar, this._cardsPersonal(k), function (vista) {",
                "    kpiBar.className = 'db-kpi-bar';\n" +
                "    window.GHKPIBar.render(kpiBar, []);\n" +
                "    if (false) window.GHKpiCards.render(kpiBar, this._cardsPersonal(k), function (vista) {",
                'mordida 7');
        }
    },
    {
        nombre: 'la curva se estira (el SVG se deforma)',
        muta: function (A) {
            // El texto del SVG aparece DOS veces en el helper (la curva con
            // dato y la linea de puntos): se ancla al de la linea de puntos,
            // que es unico.
            A.helper = mutar(A.helper,
                "'<svg viewBox=\"0 0 ' + W + ' ' + H + '\" class=\"gh-metric__spark__svg\" aria-hidden=\"true\">' +\n" +
                "        '<line",
                "'<svg viewBox=\"0 0 ' + W + ' ' + H + '\" class=\"gh-metric__spark__svg\" preserveAspectRatio=\"none\" aria-hidden=\"true\">' +\n" +
                "        '<line",
                'mordida 8');
        }
    },
    {
        nombre: 'la card pierde el pie (la curva se queda sola)',
        muta: function (A) {
            A.helper = mutar(A.helper,
                "      '<button type=\"button\" class=\"gh-metric__foot\" data-gh-foot=\"' + this.esc(m.clave) + '\">' +",
                "      '' +",
                'mordida 9');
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
            console.log('   [FALLA] la mordida NO MUERDE (ni siquiera muto): ' + m.nombre);
            mudas++;
        } else {
            console.log('   [OK  ] ' + m.nombre + ' → el test se cae con excepcion (' + err.message + ')');
        }
        continue;
    }
    if (!r || r.rojos.length === 0) {
        console.log('   [FALLA] la mordida NO MUERDE: ' + m.nombre);
        mudas++;
    } else {
        console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
    }
}

console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
console.log('   ' + res.checks.length + '/' + res.checks.length + ' checks | ' + MORDIDAS.length + ' mordidas');
if (mudas > 0) {
    console.log('\n❌ ' + mudas + ' mordidas no muerden: el test no esta probando lo que dice');
    process.exit(1);
}
console.log('\n✅ El Dashboard de "Selección y Contratación" muestra la historia del ingreso:');
console.log('   · 3 cards (card dentro de card) en vez de 6 numeros en una fila');
console.log('   · cada curva cuenta un dato REAL de los ultimos 12 meses');
console.log('   · el pie lleva a una vista del propio modulo');
console.log('=======================================');
