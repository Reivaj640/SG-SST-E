// test-gestion-humana-vistas-cards-v2.js
// 📦1144 · Las vistas "Selección" y "Contratación" pasan de la BARRA de KPIs a
// las CARDS v2 (las mismas del Dashboard): 4 cards, cada una con su curva REAL
// de 12 meses y su pie que lleva a la sección de la misma pantalla.
//
// 📦1156 · LA VISTA "SELECCIÓN" VUELVE AL LENGUAJE DEL MÓDULO: sus 4 KPIs del
// cap. 6.2 de ST-09 se pintan con el renderer compartido (window.GHKpiCards),
// igual que el Dashboard y la Contratación. Los números los sigue calculando el
// MAIN; lo que cambia es la estructura (card dentro de card, chip, curva y pie)
// y que el clic que filtra pasa al PIE (la tarjeta ya no es botón).
//
// -- Lo que este test fija --
//   1. LAS DOS VISTAS USAN LAS CARDS v2 del módulo (4 cada una), con el grid
//      compartido (.gh-cards) y la curva plana del Dashboard.
//   2. Los 4 rótulos de la vista de Selección son los del cap. 6.2 de ST-09 y
//      sus números los calcula el MAIN (no la vista).
//   3. LAS CURVAS SON REALES: cada curva cuenta SU fecha (la del paso), no la
//      de creación. Una curva sin dato dibuja la línea de puntos, nunca un 0.
//   4. "EN PROCESO" DE LA CONTRATACIÓN cuenta TODO el pipeline (📦1226: las
//      6 etapas, porque el proceso que nace en Selección arranca en el 1).
//   5. EL PIE LLEVA A LA SECCIÓN DE LA MISMA PANTALLA (baja y la marca): en
//      Selección, además, APLICA el filtro de la card.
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
    cssSel: leer('modules/gestion-humana/seleccion/index.css'),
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

// 📦1156 · La muestra de la vista de Selección (el dataset `sel_aspirantes`).
// OJO: el apto de a-1 es de hace 1 mes y el de a-3 de este mes, pero se
// INICIARON hace 0 y 2 meses: así el test ve que la curva de contratados cuenta
// la fecha del APTO y no la de inicio.
function ASPIRANTES() {
    return [
        { id: 'a-1', nombre: 'UNO', cargo: 'ANALISTA', fechaInicio: isoMes(0),
          aptoEstado: 'contratado',
          etapas: { pruebas: { estado: 'realizado', fecha: isoMes(0) },
                    examenes: { estado: 'programado', fecha: isoMes(1) },
                    apto: { estado: 'realizado', fecha: isoMes(-1) },
                    contratacion: { estado: 'pendiente', fecha: null } } },
        { id: 'a-2', nombre: 'DOS', cargo: 'ANALISTA', fechaInicio: isoMes(-2),
          aptoEstado: 'pendiente',
          etapas: { pruebas: { estado: 'pendiente', fecha: null } } },
        { id: 'a-3', nombre: 'TRES', cargo: 'AUXILIAR', fechaInicio: isoMes(-2),
          aptoEstado: 'contratado',
          etapas: { pruebas: { estado: 'realizado', fecha: isoMes(-2) },
                    apto: { estado: 'realizado', fecha: isoMes(0) } } }
    ];
}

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
// 📦1156 · Cada vista pide SU nodo: la de Contratación pide '#ct-kpi-bar' y la
// de Selección '#selg-kpis'. Lo que no es de ninguno es un "destino" (el pie
// baja y marca). `soloDestinos` acota qué selectores SON destino: la vista de
// Selección repinta la tabla al filtrar y en este vm no hay tabla (si el nodo
// existiera, `_renderTabla` le pediría `querySelectorAll` y reventaría).
function contenedor(nodos, soloDestinos) {
    const destinos = {};
    const mapa = nodos || {};
    const lista = soloDestinos || null;
    return {
        _destinos: destinos,
        innerHTML: '', textContent: '', style: {}, children: [],
        querySelector: function (sel) {
            if (Object.prototype.hasOwnProperty.call(mapa, sel)) return mapa[sel];
            if (lista && lista.indexOf(sel) < 0) return null;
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
            // 📦1157 · La vista sincroniza sus desplegables propios con el
            // documento (los del toolbar y los de los modales viven ahí).
            querySelectorAll: function () { return []; },
            getElementById: function () { return null; },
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

    // 📦1156 · La vista de Selección pinta sus 4 KPIs con el renderer
    // compartido: se le da su nodo, su dataset y los KPIs que calcula el MAIN.
    const kpiSel = nodoKpi();
    const contSel = contenedor({ '#selg-kpis': kpiSel }, ['#selg-panel-tabla']);
    const instSel = new sandbox.window.SeleccionComponent(contSel, 'EMPRESA DEMO', 'Selección y Contratación', 'Selección', function () { });
    instSel.aspirantes = ASPIRANTES();
    instSel.kpis = { aspirantesMes: 3, pruebasPendientes: 1, examenesPorCoordinar: 1, contratados: 2 };
    instSel.periodo = isoMes(0).slice(0, 7);
    instSel._renderKpis();

    const kpiCt = nodoKpi();
    const contCt = contenedor({ '#ct-kpi-bar': kpiCt });
    const instCt = new sandbox.window.ContratacionComponent(contCt, 'EMPRESA DEMO', 'Selección y Contratación', 'Contratación', function () { });
    instCt.contrataciones = MUESTRA().filter(function (c) { return instCt._scopeFilter(c); });
    instCt._renderCards();

    return {
        instSel: instSel, contSel: contSel, kpiSel: kpiSel,
        instCt: instCt, contCt: contCt, kpiCt: kpiCt,
        cardsSel: instSel._cardsKpis(),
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
// 📦1156 · Los rotulos de las cards de la vista de Selección (ST-09, cap. 6.2).
function rotulosSel(html) {
    return (html.match(/gh-metric__label">([^<]*)/g) || []).map(function (s) { return s.split('">')[1]; });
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

    /* ══ 1 · LAS DOS VISTAS USAN LAS CARDS v2 DEL MÓDULO ══ */
    ok('1) la vista de seleccion pinta 4 CARDS v2 (las mismas del Dashboard)',
        (htmlSel.match(/<article class="gh-metric/g) || []).length === 4 &&
        htmlSel.indexOf('gh-kpi-bar') < 0 && A.sel.indexOf('GHKpiCards') >= 0 &&
        A.htmlSel.indexOf('id="selg-kpis"') >= 0,
        (htmlSel.match(/<article class="gh-metric/g) || []).length + ' cards');
    ok('1) la vista de contratacion pinta 4 CARDS (no la barra vieja)',
        (htmlCt.match(/<article class="gh-metric/g) || []).length === 4 &&
        htmlCt.indexOf('gh-kpi-bar') < 0,
        (htmlCt.match(/<article class="gh-metric/g) || []).length + ' cards');
    ok('1) cada vista declara el grid compartido del modulo (gh-cards)',
        /id="ct-kpi-bar" class="ct-kpi-bar gh-cards"/.test(A.htmlCt) &&
        /class="selg-kpis gh-cards" id="selg-kpis"/.test(A.htmlSel) &&
        A.htmlCt.indexOf('gh-metrics') < 0 && A.htmlSel.indexOf('gh-metrics') < 0,
        'la clase vive en el HTML de cada vista');
    ok('1) las dos vistas usan la curva plana (viewBox 200x12)',
        (htmlCt.match(/viewBox="0 0 200 12"/g) || []).length === 4 &&
        (htmlSel.match(/viewBox="0 0 200 12"/g) || []).length === 4,
        (htmlSel.match(/viewBox="0 0 200 12"/g) || []).length + ' curvas en seleccion');
    ok('1) la vista de seleccion ya NO trae la anatomia vieja de su strip',
        htmlSel.indexOf('selg-kpi') < 0 && A.sel.indexOf('selg-kpi__') < 0 &&
        A.cssSel.indexOf('.selg-kpi {') < 0 && A.cssSel.indexOf('.selg-kpi__') < 0,
        'ni el HTML pintado, ni el JS, ni el CSS de la vista');
    /* ══ 2 · LOS 4 KPI DE LA SELECCIÓN (cap. 6.2 de ST-09) ══ */
    const rSel = rotulosSel(htmlSel);
    ok('2) la vista de seleccion pinta los 4 KPI del cap. 6.2 (ST-09)',
        rSel.length === 4 && rSel[0] === 'Aspirantes del mes' &&
        rSel[1] === 'Pruebas pendientes' && rSel[2] === 'Exámenes por coordinar' &&
        rSel[3] === 'Contratados', rSel.join(' | '));
    ok('2) los KPI de la seleccion los calcula el MAIN (no la vista)',
        A.sel.indexOf('this.kpis = d.kpis') >= 0 && A.sel.indexOf('selGetSeguimiento') >= 0,
        'la vista solo pinta lo que le llega');
    ok('2) la card de aspirantes trae el numero del MAIN (no el de la serie)',
        v.cardsSel[0].value === 3 && v.cardsSel[0].serie.length === 12,
        v.cardsSel[0].value + ' | ' + JSON.stringify(v.cardsSel[0].serie));
    const rCt = rotulos(htmlCt);
    ok('2) la contratacion cuenta su pipeline',
        rCt.length === 4 && rCt[0] === 'Total procesos' && rCt[1] === 'En proceso' &&
        rCt[2] === 'Completados' && rCt[3] === 'Ingresan esta semana', rCt.join(' | '));
    const vCt = v.cardsCt.map(function (c) { return c.value; });
    ok('2) los numeros de la barra vieja siguen a la vista (contratacion)',
        vCt[0] === 7 && vCt[1] === 6 && vCt[2] === 1,
        JSON.stringify(vCt));

    /* ══ 3 · LAS CURVAS SON REALES ══ */
    // La curva de completados cuenta la fecha del CIERRE (S400): ct-7 lo tiene
    // hace 1 mes (aunque se creo hace 5) → el mes 10, no el 11.
    const serieCerrados = v.cardsCt[2].serie;
    ok('3) la curva de completados cuenta el mes del cierre (S400)',
        serieCerrados[10] === 1 && serieCerrados[11] === 0,
        JSON.stringify(serieCerrados));
    // 📦1156 · La curva de contratados de la Selección cuenta el mes del APTO
    // (a-1 lo tiene hace 1 mes y a-3 este mes), no el de inicio.
    const serieSel = v.cardsSel[3].serie;
    ok('3) la curva de contratados de la seleccion cuenta el mes del apto',
        serieSel[10] === 1 && serieSel[11] === 1 && serieSel[9] === 0,
        JSON.stringify(serieSel));
    ok('3) la curva sin dato NO se inventa (la linea de puntos)',
        htmlCt.indexOf('stroke-dasharray="3 4"') >= 0 &&
        htmlSel.indexOf('stroke-dasharray="3 4"') >= 0,
        'la card de examenes no tiene historial');
    ok('3) la curva NO se estira (sin preserveAspectRatio)',
        htmlSel.indexOf('preserveAspectRatio') < 0 && htmlCt.indexOf('preserveAspectRatio') < 0);

    /* ══ 4 · "EN PROCESO" CUENTA TODO EL PIPELINE ══ */
    // 📦1226 · La pantalla de Contratación muestra el pipeline ENTERO (las
    // 6 etapas): el proceso que nace en Selección arranca en el paso 1 y con
    // el filtro viejo (solo las etapas 4 a 6) quedaba invisible en las DOS
    // pantallas.
    ok('4) "en proceso" de la contratacion cuenta TODO el pipeline',
        v.cardsCt[1].value === 6 &&
        v.cardsCt[1].chipTexto === '2 memo - 1 contacto - 1 exámenes - 1 firma - 1 afiliación',
        v.cardsCt[1].value + ' | ' + v.cardsCt[1].chipTexto);
    ok('4) el cancelado no cuenta en ninguna tarjeta',
        v.cardsCt[0].value === 7 && v.cardsCt[2].value === 1,
        'el total son 7 y 1 completado');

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

    // 📦1156 · Los pies de la Selección: bajan a la tabla y aplican su filtro.
    const piesSel = v.kpiSel.querySelectorAll('.gh-metric__foot');
    ok('5) la seleccion tiene 4 pies', piesSel.length === 4, piesSel.length);
    piesSel.forEach(function (p) { p.click(); });
    const destinoSel = v.contSel._destinos['#selg-panel-tabla'];
    ok('5) el pie de la seleccion baja a la tabla',
        !!destinoSel && destinoSel.scrolls === 4,
        destinoSel ? destinoSel.scrolls + ' bajadas' : 'sin destino');
    ok('5) el pie de la seleccion aplica el filtro de su card',
        v.instSel.filtros.pruebas === true && v.instSel.filtros.examenes === true &&
        v.instSel.filtros.estado === 'contratados',
        JSON.stringify(v.instSel.filtros));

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
    // 📦1174 · El sello se DERIVA del index.html (trampa 28): el check no se
    // queda verde por accidente ni rojo porque el sello envejeció.
    const selloCss = (A.idx.match(/seleccion\/index\.css\?v=([^"'\s]+)/) || [])[1] || '';
    const selloJs = (A.idx.match(/seleccion\/index\.js\?v=([^"'\s]+)/) || [])[1] || '';
    ok('7) el index.html carga la vista de seleccion con su sello ?v=',
        !!selloCss && selloCss === selloJs,
        'css=' + selloCss + ' js=' + selloJs);

    /* ══ 7 · LA INTEGRIDAD ══ */
    const cjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/;
    ok('7) sin CJK, cirilico ni hangul en lo que se toco',
        !cjk.test(A.sel) && !cjk.test(A.ct) && !cjk.test(A.css) && !cjk.test(A.cssSel));
    ok('7) el EOL de lo que se toco es LF puro',
        eolDe(A.sel) === 'lf' && eolDe(A.ct) === 'lf' && eolDe(A.css) === 'lf' &&
        eolDe(A.cssSel) === 'lf',
        eolDe(A.sel) + '/' + eolDe(A.ct) + '/' + eolDe(A.css));
    ok('7) las 2 vistas y el helper compilan',
        compila(A.sel) && compila(A.ct) && compila(A.helper));
    ok('7) el index.html carga las 2 vistas con su sello ?v=',
        !!selloJs && selloJs === selloCss &&
        /contratacion\/index\.js\?v=GH-20261218-ct1227/.test(A.idx));

    return {
        checks: checks,
        rojos: checks.filter(function (c) { return !c.c; }).map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
    };
}

// -- Las mordidas -------------------------------------------------------------
const MORDIDAS = [
    {
        nombre: 'la seleccion vuelve a su KPI strip propio (sin las cards v2)',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    window.GHKpiCards.render(bar, this._cardsKpis(), function (vista) {",
                "    bar.innerHTML = '<span class=\"selg-kpi__l\">viejo</span>';\n" +
                "    if (false) window.GHKpiCards.render(bar, this._cardsKpis(), function (vista) {",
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
        nombre: '"en proceso" vuelve a contar SOLO las etapas 4 a 6',
        muta: function (A) {
            // 📦1226 · La mordida se re-apunta: el filtro viejo (solo las
            // etapas 4 a 6) deja INVISIBLE el proceso que nace en Seleccion.
            // Si vuelve, la card "en proceso" contaria 2 y no 6.
            A.ct = mutar(A.ct,
                "    return c.estado === 'en_proceso' || c.estado === 'completado';",
                "    return c.estado === 'completado' || (c.estado === 'en_proceso' && (c.pasoActual || 1) >= 4);",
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
            const sello = (A.idx.match(/seleccion\/index\.js\?v=([^"'\s]+)/) || [])[1] || 'NO-HAY';
            A.idx = mutar(A.idx,
                'modules/gestion-humana/seleccion/index.js?v=' + sello,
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
    },
    {
        nombre: 'el pie de la seleccion deja de bajar a la tabla',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      window.GHKpiCards.irA(self.container, '#selg-panel-tabla');",
                "      window.GHKpiCards.irA(self.container, '');",
                'mordida 9');
        }
    },
    {
        nombre: 'la curva de contratados de la seleccion cuenta la fecha de inicio',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "function (a) { return a.etapas && a.etapas.apto ? a.etapas.apto.fecha : null; }",
                "function (a) { return a.fechaInicio; }",
                'mordida 10');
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
console.log('\n✅ Las dos vistas usan las CARDS v2 del módulo (las del Dashboard):');
console.log('   · 4 cards en Selección y 4 en Contratación, con la curva REAL de su fecha');
console.log('   · el pie baja a la sección de la misma pantalla (y en Selección filtra)');
console.log('   · el CSS compacto vive una vez, en el archivo compartido');
console.log('=======================================');
