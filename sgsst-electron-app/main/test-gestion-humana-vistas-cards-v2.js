// test-gestion-humana-vistas-cards-v2.js
// 📦1144 · Las vistas "Selección" y "Contratación" pasan de la BARRA de KPIs a
// las CARDS v2 (las mismas del Dashboard): 4 cards, cada una con su curva REAL
// de 12 meses y su pie que lleva a la sección de la misma pantalla.
//
// 📦1152 · ST-09 · LA VISTA "SELECCIÓN" YA NO USA LAS CARDS v2: ahora trae su
// propio KPI strip (el del cap. 6.2 de ST-09) sobre el dataset del
// seguimiento (`sel_aspirantes`), y sus números los calcula el MAIN. Este test
// sigue cubriendo las CARDS v2 de la vista "Contratación" (que no cambió) y
// verifica que la vista "Selección" NO vuelva a las cards: que trae su strip
// propio, con los 4 rótulos del cap. 6.2, y que el MAIN es quien los calcula.
//
// -- Lo que este test fija --
//   1. LA VISTA DE SELECCIÓN NO USA LAS CARDS v2 (tiene su KPI strip propio)
//      y la de Contratación sigue con el grid compartido del módulo.
//   2. Los 4 rótulos del KPI strip de la vista de Selección son los del
//      cap. 6.2 de ST-09 y sus números los calcula el MAIN (no la vista).
//   3. LAS CURVAS SON REALES: cada curva cuenta SU fecha (la del paso), no la
//      de creación. Una curva sin dato dibuja la línea de puntos, nunca un 0.
//   4. "EN PROCESO" DE LA CONTRATACIÓN cuenta las etapas 4 a 6 (lo que esa
//      pantalla muestra), no todo el módulo.
//   5. EL PIE LLEVA A LA SECCIÓN DE LA MISMA PANTALLA (baja y la marca).
//   6. EL CSS COMPACTO VIVE UNA VEZ (el archivo compartido del módulo).
//   7. LA INTEGRIDAD: sin CJK, EOL LF, sellos al día y todo compila.
//
// -- Por que hay mordidas --
// Un test que solo dice "no esta" no prueba nada. Las mordidas son mutaciones
// del codigo real que DEBEN hacer caer este test.
//
// Uso: node main/test-gestion-humana-vistas-cards-v2.js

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
    css: leer('modules/gestion-humana/shared/kpi-cards.css'),
    cssDashboard: leer('modules/gestion-humana/dashboard/index.css'),
    ct: leer('modules/gestion-humana/contratacion/index.js'),
    sel: leer('modules/gestion-humana/seleccion/index.js'),
    htmlCt: leer('modules/gestion-humana/contratacion/index.html'),
    htmlSel: leer('modules/gestion-humana/seleccion/index.html'),
    cssModulo: leer('modules/gestion-humana/gestion-humana-home.css'),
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
function creado(offset) { return isoMes(offset) + 'T15:00:00.000Z'; }

// OJO: el createdAt y la fecha del paso van en meses DISTINTOS a proposito:
// asi el test ve que cada curva cuenta SU fecha y no la de creacion.
function MUESTRA() {
    return [
        // Seleccion (etapas 1 a 3), en proceso.
        { id: 'ct-1', estado: 'en_proceso', pasoActual: 1, fechaIngreso: isoMes(1),
          createdAt: creado(0), memoFecha: '', contactoFecha: '', examenesFecha: '' },
        { id: 'ct-2', estado: 'en_proceso', pasoActual: 1, fechaIngreso: isoMes(2),
          createdAt: creado(0), memoFecha: '', contactoFecha: '', examenesFecha: '' },
        // Tiene memo HACE 2 MESES, pero se creo este mes: la curva de memos
        // tiene que estar en el mes del memo, no en el de creacion.
        { id: 'ct-3', estado: 'en_proceso', pasoActual: 2, fechaIngreso: isoMes(0),
          createdAt: creado(0), memoFecha: isoMes(-2), contactoFecha: '', examenesFecha: '' },
        { id: 'ct-4', estado: 'en_proceso', pasoActual: 3, fechaIngreso: isoMes(0),
          createdAt: creado(-1), memoFecha: isoMes(-1), contactoFecha: isoMes(-1), examenesFecha: '' },
        // Contratacion (etapas 4 a 6), en proceso.
        { id: 'ct-5', estado: 'en_proceso', pasoActual: 4, fechaIngreso: isoMes(0),
          createdAt: creado(-3), memoFecha: isoMes(-3), contactoFecha: isoMes(-3), examenesFecha: isoMes(-3),
          documentosFecha: '', afiliacionesFecha: '', s400Fecha: '' },
        { id: 'ct-6', estado: 'en_proceso', pasoActual: 5, fechaIngreso: isoMes(0),
          createdAt: creado(-4), memoFecha: isoMes(-4), contactoFecha: isoMes(-4), examenesFecha: isoMes(-4),
          documentosFecha: isoMes(-1), afiliacionesFecha: '', s400Fecha: '' },
        // Completado hace 1 mes.
        { id: 'ct-7', estado: 'completado', pasoActual: 6, fechaIngreso: isoMes(-1),
          createdAt: creado(-5), memoFecha: isoMes(-5), contactoFecha: isoMes(-5), examenesFecha: isoMes(-5),
          documentosFecha: isoMes(-4), afiliacionesFecha: isoMes(-3), s400Fecha: isoMes(-1), updatedAt: creado(-1) },
        // Cancelado: no cuenta en ningun lado.
        { id: 'ct-8', estado: 'cancelado', pasoActual: 2, fechaIngreso: isoMes(-1),
          createdAt: creado(-3), memoFecha: isoMes(-2), contactoFecha: '', examenesFecha: '' }
    ];
}

// -- El nodo del kpi (pinta el HTML y expone los pies) ------------------------
function nodoKpi() {
    const o = {
        className: '', textContent: '', style: {}, children: [], _pies: [],
        setAttribute: function () {},
        getAttribute: function () { return null; },
        appendChild: function (c) { this.children.push(c); },
        querySelector: function () { return null; },
        querySelectorAll: function (sel) { return sel === '.gh-metric__foot' ? this._pies : []; }
    };
    Object.defineProperty(o, 'innerHTML', {
        get: function () { return o._html || ''; },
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

// -- El contenedor de la vista (con un destino para el pie) --------------------
// 📦1152 · Cada vista pide SU nodo: la de Contratación pide '#ct-kpi-bar' y la
// de Selección '#selg-kpis'. Lo que no es de ninguno es un "destino" (el pie
// baja y marca).
function contenedor(nodos) {
    const destinos = {};
    const mapa = nodos || {};
    return {
        _destinos: destinos,
        innerHTML: '', textContent: '', style: {}, children: [],
        querySelector: function (sel) {
            if (Object.prototype.hasOwnProperty.call(mapa, sel)) return mapa[sel];
            if (!destinos[sel]) {
                destinos[sel] = {
                    sel: sel,
                    scrolls: 0,
                    clases: [],
                    classList: {
                        add: function (c) { this._c = c; },
                        remove: function (c) { if (this._c === c) this._c = ''; }
                    },
                    scrollIntoView: function () { this.scrolls++; }
                };
                destinos[sel].classList._c = '';
            }
            return destinos[sel];
        },
        querySelectorAll: function (sel) { return sel === '.gh-metric__foot' ? this._pies : []; },
        appendChild: function (c) { this.children.push(c); },
        setAttribute: function () {}, getAttribute: function () { return null; }
    };
}

// -- Las dos vistas en un vm ---------------------------------------------------
function vistasEnVm(A) {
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
    vm.runInContext(A.ct, sandbox, { filename: 'contratacion/index.js' });
    vm.runInContext(A.sel, sandbox, { filename: 'seleccion/index.js' });

    // 📦1152 · La vista de Selección ya NO pinta cards: pinta su KPI strip
    // propio (el del cap. 6.2 de ST-09). Se le da su nodo y se pinta.
    const kpiSel = nodoKpi();
    const contSel = contenedor({ '#selg-kpis': kpiSel });
    const instSel = new sandbox.window.SeleccionComponent(contSel, 'EMPRESA DEMO', 'Selección y Contratación', 'Selección', function () { });
    instSel._renderKpis();

    const kpiCt = nodoKpi();
    const contCt = contenedor({ '#ct-kpi-bar': kpiCt });
    const instCt = new sandbox.window.ContratacionComponent(contCt, 'EMPRESA DEMO', 'Selección y Contratación', 'Contratación', function () { });
    instCt.contrataciones = MUESTRA().filter(function (c) { return instCt._scopeFilter(c); });
    instCt._renderCards();

    return {
        instSel: instSel, contSel: contSel, kpiSel: kpiSel,
        instCt: instCt, contCt: contCt, kpiCt: kpiCt,
        cardsCt: instCt._cardsContratacion()
    };
}

// El nombre del ancla sin la puntuacion del selector CSS (para compararlo con
// el HTML, que lo tiene como atributo).
function sinPuntuacion(ancla) {
    return String(ancla).split('[').join('').split(']').join('').split('#').join('').split('.').join('');
}

// -- Los rotulos de las cards pintadas ----------------------------------------
function rotulos(html) {
    return (html.match(/gh-metric__label">([^<]*)/g) || []).map(function (s) { return s.split('">')[1]; });
}
// 📦1152 · Los rotulos del KPI strip de la vista de Selección (ST-09, cap. 6.2).
function rotulosSel(html) {
    return (html.match(/selg-kpi__l">([^<]*)/g) || []).map(function (s) { return s.split('">')[1]; });
}
function chips(html) {
    return (html.match(/gh-metric__chip gh-metric__chip--[a-z]+">([^<]*)/g) || []).map(function (s) { return s.split('">')[1]; });
}

// ══════════════════════════════════════════════════════════════════════════
function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    let v = null;
    try {
        v = vistasEnVm(A);
    } catch (e) {
        ok('1) las dos vistas cargan', false, e.message);
        return { checks: checks, rojos: checks.filter(function (c) { return !c.c; }) };
    }
    const htmlSel = v.kpiSel.innerHTML;
    const htmlCt = v.kpiCt.innerHTML;

    /* ══ 1 · LA SELECCIÓN NO USA LAS CARDS v2 ══ */
    ok('1) la vista de seleccion ya NO usa las CARDS v2 (tiene su strip del cap. 6.2)',
        (htmlSel.match(/<article class="gh-metric/g) || []).length === 0 &&
        htmlSel.indexOf('gh-kpi-bar') < 0 && A.sel.indexOf('GHKpiCards') < 0 &&
        A.htmlSel.indexOf('id="selg-kpis"') >= 0,
        (htmlSel.match(/<article class="gh-metric/g) || []).length + ' cards');
    ok('1) la vista de contratacion pinta 4 CARDS (no la barra vieja)',
        (htmlCt.match(/<article class="gh-metric/g) || []).length === 4 &&
        htmlCt.indexOf('gh-kpi-bar') < 0,
        (htmlCt.match(/<article class="gh-metric/g) || []).length + ' cards');
    ok('1) cada vista declara su propio strip (el grid compartido es el de contratacion)',
        /id="ct-kpi-bar" class="ct-kpi-bar gh-cards"/.test(A.htmlCt) &&
        /id="selg-kpis"/.test(A.htmlSel) &&
        A.htmlCt.indexOf('gh-metrics') < 0 && A.htmlSel.indexOf('gh-metrics') < 0,
        'la clase vive en el HTML de cada vista');
    ok('1) la vista de contratacion usa la curva plana (viewBox 200x12)',
        (htmlCt.match(/viewBox="0 0 200 12"/g) || []).length === 4,
        (htmlCt.match(/viewBox="0 0 200 12"/g) || []).length + ' curvas');

    /* ══ 2 · LOS 4 KPI DE LA SELECCIÓN (cap. 6.2 de ST-09) ══ */
    const rSel = rotulosSel(htmlSel);
    ok('2) la vista de seleccion pinta los 4 KPI del cap. 6.2 (ST-09)',
        rSel.length === 4 && rSel[0] === 'Aspirantes del mes' &&
        rSel[1] === 'Pruebas pendientes' && rSel[2] === 'Exámenes por coordinar' &&
        rSel[3] === 'Contratados', rSel.join(' | '));
    ok('2) los KPI de la seleccion los calcula el MAIN (no la vista)',
        A.sel.indexOf('this.kpis = d.kpis') >= 0 && A.sel.indexOf('selGetSeguimiento') >= 0,
        'la vista solo pinta lo que le llega');
    const rCt = rotulos(htmlCt);
    ok('2) la contratacion cuenta su pipeline',
        rCt.length === 4 && rCt[0] === 'Total procesos' && rCt[1] === 'En proceso' &&
        rCt[2] === 'Completados' && rCt[3] === 'Ingresan esta semana', rCt.join(' | '));
    const vCt = v.cardsCt.map(function (c) { return c.value; });
    ok('2) los numeros de la barra vieja siguen a la vista (contratacion)',
        vCt[0] === 3 && vCt[1] === 2 && vCt[2] === 1,
        JSON.stringify(vCt));

    /* ══ 3 · LAS CURVAS SON REALES ══ */
    // La curva de completados cuenta la fecha del CIERRE (S400): ct-7 lo tiene
    // hace 1 mes (aunque se creo hace 5) → el mes 10, no el 11.
    const serieCerrados = v.cardsCt[2].serie;
    ok('3) la curva de completados cuenta el mes del cierre (S400)',
        serieCerrados[10] === 1 && serieCerrados[11] === 0,
        JSON.stringify(serieCerrados));
    ok('3) la curva sin dato NO se inventa (la linea de puntos)',
        htmlCt.indexOf('stroke-dasharray="3 4"') >= 0,
        'la card de examenes no tiene historial');
    ok('3) la curva NO se estira (sin preserveAspectRatio)',
        htmlSel.indexOf('preserveAspectRatio') < 0 && htmlCt.indexOf('preserveAspectRatio') < 0);

    /* ══ 4 · "EN PROCESO" CUENTA LAS ETAPAS 4 A 6 ══ */
    ok('4) "en proceso" de la contratacion cuenta SOLO las etapas 4 a 6',
        v.cardsCt[1].value === 2 &&
        v.cardsCt[1].chipTexto === '1 firma - 1 afiliación - 0 activación',
        v.cardsCt[1].value + ' | ' + v.cardsCt[1].chipTexto);
    ok('4) el cancelado no cuenta en ninguna tarjeta',
        v.cardsCt[0].value === 3 && v.cardsCt[2].value === 1,
        'el total son 3 y 1 completado');

    /* ══ 5 · EL PIE LLEVA A LA SECCIÓN DE LA MISMA PANTALLA ══ */
    const piesCt = v.kpiCt.querySelectorAll('.gh-metric__foot');
    ok('5) la contratacion tiene 4 pies',
        piesCt.length === 4, piesCt.length);
    piesCt.forEach(function (p) { p.click(); });
    const clavesCt = Object.keys(v.contCt._destinos);
    // 4 pies, 3 destinos: las dos primeras cards comparten el bloque de los
    // procesos en curso.
    ok('5) el pie de la contratacion baja a su bloque',
        clavesCt.length === 3 && clavesCt.indexOf('#ct-en-proceso') >= 0 &&
        clavesCt.indexOf('#ct-completados-semana') >= 0 &&
        clavesCt.indexOf('#ct-completados-stats') >= 0 &&
        clavesCt.reduce(function (n, k) { return n + v.contCt._destinos[k].scrolls; }, 0) === 4,
        clavesCt.join(' | '));
    ok('5) el ancla de cada pie existe en el HTML de la vista',
        v.cardsCt.every(function (c) { return A.htmlCt.indexOf(sinPuntuacion(c.ancla)) >= 0; }),
        'los bloques existen');

    /* ══ 6 · EL CSS COMPACTO VIVE UNA VEZ ══ */
    ok('6) el CSS compacto esta en el archivo compartido del modulo (y en uno solo)',
        /\.gh-cards\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fit/.test(A.css) &&
        /\.gh-cards \.gh-metric\.gh-metric--v2 \.gh-metric__inner\s*\{/.test(A.css) &&
        A.cssDashboard.indexOf('gh-cards') < 0,
        'shared/kpi-cards.css');
    ok('6) el CSS del modulo NO recibe la variante compacta',
        A.cssModulo.indexOf('gh-cards') < 0,
        'el CSS compartido del modulo se queda como estaba');
    ok('6) el index.html carga el CSS compartido de las cards',
        /shared\/kpi-cards\.css\?v=GH-20261130-cards-v5/.test(A.idx));

    /* ══ 7 · LA INTEGRIDAD ══ */
    const cjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/;
    ok('7) sin CJK, cirilico ni hangul en lo que se toco',
        !cjk.test(A.sel) && !cjk.test(A.ct) && !cjk.test(A.css));
    ok('7) el EOL de lo que se toco es LF puro',
        eolDe(A.sel) === 'lf' && eolDe(A.ct) === 'lf' && eolDe(A.css) === 'lf',
        eolDe(A.sel) + '/' + eolDe(A.ct) + '/' + eolDe(A.css));
    ok('7) las 2 vistas y el helper compilan',
        compila(A.sel) && compila(A.ct) && compila(A.helper));
    ok('7) el index.html carga las 2 vistas con el sello nuevo',
        /seleccion\/index\.js\?v=GH-20261203-centrado1155/.test(A.idx) &&
        /contratacion\/index\.js\?v=GH-20261130-cards-v4/.test(A.idx));

    return {
        checks: checks,
        rojos: checks.filter(function (c) { return !c.c; }).map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
    };
}

// -- Las mordidas -------------------------------------------------------------
const MORDIDAS = [
    {
        nombre: 'la seleccion vuelve a las CARDS v2',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "  _renderKpis() {\n" +
                "    var bar = this.container.querySelector('#selg-kpis');",
                "  _renderKpis() {\n" +
                "    var bar = this.container.querySelector('#selg-kpis');\n" +
                "    if (window.GHKpiCards) window.GHKpiCards.render(bar, [], function () {});",
                'mordida 1');
        }
    },
    {
        nombre: 'la contratacion vuelve a la barra de KPIs',
        muta: function (A) {
            A.ct = mutar(A.ct,
                "    var bar = this.container.querySelector('#ct-kpi-bar');\n" +
                "    if (!bar || !window.GHKpiCards) return;\n" +
                "    var self = this;\n" +
                "    window.GHKpiCards.render(bar, this._cardsContratacion(), function (vista, item) {\n" +
                "      self._irA(item.ancla);\n" +
                "    });",
                "    var bar = this.container.querySelector('#ct-kpi-bar');\n" +
                "    if (!bar || !window.GHKPIBar) return;\n" +
                "    window.GHKPIBar.render(bar, []);",
                'mordida 2');
        }
    },
    {
        nombre: '"en proceso" cuenta todo el modulo (no solo las etapas 4 a 6)',
        muta: function (A) {
            // La vista se queda con TODAS las etapas: su card "en proceso"
            // contaria 5 (las 3 de seleccion tambien) y no 2.
            A.ct = mutar(A.ct,
                "    return (c.pasoActual || 1) >= 4;",
                "    return (c.pasoActual || 1) >= 1;",
                'mordida 3');
        }
    },
    {
        nombre: 'la curva cuenta la creacion (no la fecha del paso)',
        muta: function (A) {
            // La curva de completados contaria el mes de creacion (el 6) y no
            // el del cierre (el 10).
            A.ct = mutar(A.ct,
                "function (c) { return c.s400Fecha || c.updatedAt; }",
                "function (c) { return c.createdAt || c.fechaIngreso; }",
                'mordida 4');
        }
    },
    {
        nombre: 'el pie deja de llevar a la seccion de la pantalla',
        muta: function (A) {
            A.ct = mutar(A.ct,
                "        ancla: '#ct-completados-semana'",
                "        ancla: ''",
                'mordida 5');
        }
    },
    {
        nombre: 'la variante compacta se copia al CSS del dashboard',
        muta: function (A) {
            A.cssDashboard = A.cssDashboard + '\n.gh-cards .gh-metric.gh-metric--v2 .gh-metric__inner { padding: 0; }\n';
        }
    },
    {
        nombre: 'los sellos no se bumpean',
        muta: function (A) {
            A.idx = mutar(A.idx,
                'modules/gestion-humana/seleccion/index.js?v=GH-20261203-centrado1155',
                'modules/gestion-humana/seleccion/index.js?v=GH-20261202-st08',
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
console.log('\n✅ La vista "Contratación" sigue con las cards del módulo y la vista');
console.log('   "Selección" con su KPI strip propio de ST-09 (cap. 6.2):');
console.log('   · 4 cards en Contratación, con la curva REAL de su etapa');
console.log('   · el pie baja a la sección de la misma pantalla');
console.log('   · el CSS compacto vive una vez, en el archivo compartido');
console.log('=======================================');
