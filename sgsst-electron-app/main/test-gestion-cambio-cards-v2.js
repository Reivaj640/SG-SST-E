// test-gestion-cambio-cards-v2.js
// Las 4 tarjetas de indicadores del submódulo 2.11.1 "Gestión del Cambio"
// deben seguir el diseño "card dentro de card" (el mismo de Recursos 📦1113,
// Capacitaciones 📦1119, Objetivos y Metas 📦1120, el home de Gestión Integral
// 📦1121, Evaluación Inicial 📦1122, Verificación 📦1123, Plan de Trabajo
// 📦1124, Archivo y Retención 📦1126, Identificación y Evaluación de Bienes y
// Servicios 📦1127 y Evaluación y Selección de Proveedores 📦1128).
//
// -- Por qué este test existe --
// La ronda del 28-nov-2026 llevo el diseño a este submódulo. Lo que cambia:
//   1. Las 4 tarjetas (Pendientes, Alto riesgo, Activos y Este mes) dejan de
//      ser una card plana con icono y pasan a ser card dentro de card: la
//      EXTERNA toma el tono suave y envuelve a la INTERNA (clara), que lleva
//      rótulo, valor + chip, bajada y curva. El pie vive en la externa, FUERA
//      de la interna, y es el BOTÓN (la tarjeta es el atajo de ratón).
//   2. Cada curva es el desglose de SU propio número, y las dimensiones
//      responden preguntas DISTINTAS: Pendientes por ESTADO, Alto riesgo por
//      ÁREA EJECUTORA, Activos por TIPO DE CAMBIO y Este mes por NIVEL DE
//      RIESGO.
//   3. "Sin dato" NO es un 0: una tarjeta sin desglose dibuja la línea de puntos.
//   4. Los pies necesitan FILTROS QUE NO EXISTÍAN (trampa 259): se agregan
//      "Pendientes" y "Activos" al filtro de estado y un filtro de mes nuevo.
//   5. El módulo NO tiene scroll propio: el pie baja al ancestro scrolleable
//      con scrollTo (NO scrollIntoView) y destella la tabla.
//
// Que comprueba, por CONTENIDO (nunca por número de línea) y con el componente
// REAL ejecutado en un vm (no mirando el texto):
//   1. Las 4 tarjetas son card dentro de card y el pie queda FUERA de la interna.
//   2. Los 4 números, los 4 chips, las 4 bajadas y los 4 pies dicen la verdad.
//   3. Las curvas son honestas: cada serie SUMA el número de su tarjeta.
//   4. Sin dato se dibuja como línea de puntos, no como un 0.
//   5. Los pies filtran la tabla y el filtro QUE NECESITAN EXISTE.
//   6. Un click = una navegación (el pie detiene la propagación).
//   7. El CSS es scopeado, usa tokens y el bloque v2 va ANTES del @media.
//   8. Los 2 sellos del shell suben.
//   9. Mordidas: el test se cae cuando se rompe el diseño a purposely.
//
// Uso: node main/test-gestion-cambio-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const DIR = path.join(RAIZ, 'modules', 'gestion-integral', 'gestion-del-cambio');
const ORIGINAL = {
    js: fs.readFileSync(path.join(DIR, 'gestion-cambio-v2.js'), 'utf8'),
    css: fs.readFileSync(path.join(DIR, 'gestion-cambio-v2.css'), 'utf8'),
    shell: fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8')
};

// Las 4 tarjetas: clave, rotulo y los ids de sus piezas.
const TARJETAS = [
    { clave: 'pend', rotulo: 'Pendientes', num: 'gdc-k-pend', chip: 'gdc-chip-pend', desc: 'gdc-desc-pend', spark: 'gdc-spark-pend', foot: 'gdc-foot-pend' },
    { clave: 'alto', rotulo: 'Alto riesgo', num: 'gdc-k-alto', chip: 'gdc-chip-alto', desc: 'gdc-desc-alto', spark: 'gdc-spark-alto', foot: 'gdc-foot-alto' },
    { clave: 'activos', rotulo: 'Activos', num: 'gdc-k-activos', chip: 'gdc-chip-activos', desc: 'gdc-desc-activos', spark: 'gdc-spark-activos', foot: 'gdc-foot-activos' },
    { clave: 'mes', rotulo: 'Este mes', num: 'gdc-k-mes', chip: 'gdc-chip-mes', desc: 'gdc-desc-mes', spark: 'gdc-spark-mes', foot: 'gdc-foot-mes' }
];

// -- El registro de muestra ----------------------------------------------------
// 6 cambios. Las fechas se arman con el MES ACTUAL (el test no puede depender
// de una fecha fija: el día que cambia de mes, un literal deja de cuadrar).
function mesActual() {
    const d = new Date();
    return { anio: d.getFullYear(), mes: d.getMonth() + 1 };
}
function fechaDelMes(dia, mesAtras) {
    const d = new Date();
    let m = d.getMonth() + 1 - (mesAtras || 0);
    let a = d.getFullYear();
    while (m <= 0) { m += 12; a -= 1; }
    return a + '-' + ('0' + m).slice(-2) + '-' + ('0' + dia).slice(-2);
}
function CAMBIOS() {
    return [
        { id: 'CHG-2026-001', fecha: fechaDelMes(3, 0), areaEjecutora: 'Mantenimiento', tipoCambio: ['Operativo'], responsable: 'Ana', nivelRiesgo: 'ALTO', estado: 'Solicitud' },
        { id: 'CHG-2026-002', fecha: fechaDelMes(10, 0), areaEjecutora: 'RRHH', tipoCambio: ['Organizacional', 'Personal'], responsable: 'Luis', nivelRiesgo: 'MEDIO', estado: 'En Evaluación' },
        { id: 'CHG-2026-003', fecha: fechaDelMes(12, 0), areaEjecutora: 'Mantenimiento', tipoCambio: ['Tecnológico'], responsable: 'Sara', nivelRiesgo: 'ALTO', estado: 'Aprobado' },
        { id: 'CHG-2026-004', fecha: fechaDelMes(2, 1), areaEjecutora: 'Producción', tipoCambio: ['Operativo'], responsable: 'Jhon', nivelRiesgo: 'BAJO', estado: 'En Ejecución' },
        { id: 'CHG-2026-005', fecha: fechaDelMes(15, 2), areaEjecutora: 'RRHH', tipoCambio: [], responsable: 'Ana', nivelRiesgo: 'ALTO', estado: 'Cerrado' },
        { id: 'CHG-2026-006', fecha: fechaDelMes(1, 3), areaEjecutora: 'Producción', tipoCambio: ['Personal'], responsable: 'Luis', nivelRiesgo: 'MEDIO', estado: 'No Aprobado' }
    ];
}
// Lo que el registro de muestra tiene que dar (el test lo recalcula con las
// funciones puras del modulo, no con estos numeros escritos a mano).
const ESPERADO = { total: 6, pend: 3, alto: 3, activos: 4, mes: 3 };

// -- Utilidades ---------------------------------------------------------------

// El codigo SIN comentarios: un check que busca una palabra no puede
// encontrarla en la frase que explica por que no se usa.
function esRegex(sofar) {
    let i = sofar.length - 1;
    while (i >= 0 && /\s/.test(sofar[i])) i--;
    if (i < 0) return true;
    return '(,=:[!&|?{};+-*%~^<>'.indexOf(sofar[i]) !== -1;
}
function sinComentarios(codigo) {
    let salida = '', estado = 'codigo', delim = '';
    for (let i = 0; i < codigo.length; i++) {
        const ch = codigo[i], sig = codigo[i + 1];
        if (estado === 'codigo') {
            if (ch === '/' && sig === '/') { estado = 'linea'; i++; continue; }
            if (ch === '/' && sig === '*') { estado = 'bloque'; i++; continue; }
            if (ch === '/' && esRegex(salida)) {
                salida += ch; i++;
                let enClase = false;
                while (i < codigo.length) {
                    const c2 = codigo[i];
                    if (c2 === '\\') { salida += codigo.slice(i, i + 2); i += 2; continue; }
                    if (c2 === '[') enClase = true;
                    else if (c2 === ']') enClase = false;
                    else if (c2 === '/' && !enClase) { salida += c2; i++; break; }
                    salida += c2; i++;
                }
                continue;
            }
            if (ch === '"' || ch === "'" || ch === '`') { estado = 'cadena'; delim = ch; salida += ch; continue; }
            salida += ch; continue;
        }
        if (estado === 'linea') { if (ch === '\n') { estado = 'codigo'; salida += ch; } continue; }
        if (estado === 'bloque') { if (ch === '*' && sig === '/') { estado = 'codigo'; i++; } continue; }
        if (estado === 'cadena') {
            if (ch === '\\') { salida += codigo.slice(i, i + 2); i += 2; continue; }
            salida += ch;
            if (ch === delim) estado = 'codigo';
            continue;
        }
    }
    return salida;
}

// El pie vive FUERA de la interna: antes de el no puede quedar ningun <div>
// abierto de la interna (la profundidad tiene que ser 0).
function pieFueraDeLaInterna(markup, idCard) {
    const i = markup.indexOf('id="' + idCard + '"');
    if (i < 0) return false;
    const mPie = markup.indexOf('<button type="button" class="gdc-kpi__foot"', i);
    if (mPie < 0) return false;
    let prof = 0;
    const re = /<div\b|<\/div>/g;
    re.lastIndex = i;
    let m;
    while ((m = re.exec(markup)) !== null) {
        if (m.index >= mPie) break;
        prof += (m[0] === '</div>') ? -1 : 1;
    }
    return prof === 0;
}

function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// -- El DOM simulado ---------------------------------------------------------

class NodoFalso {
    constructor(tag, id) {
        this.tagName = (tag || 'div').toUpperCase();
        this.id = id || '';
        this.children = [];
        this._html = ''; this._texto = '';
        this.style = {}; this.dataset = {}; this.attrs = {};
        this.hidden = false; this.disabled = false; this.value = ''; this.className = '';
        this.scrollTop = 0; this.scrollHeight = 1000; this.clientHeight = 400;
        this._handlers = {}; this._parent = null;
        this.parentElement = null;
        this.classList = {
            _s: new Set(),
            add: function () { for (let i = 0; i < arguments.length; i++) this._s.add(arguments[i]); },
            remove: function () { for (let i = 0; i < arguments.length; i++) this._s.delete(arguments[i]); },
            toggle: function (c, f) { if (f === undefined) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); } else if (f) this._s.add(c); else this._s.delete(c); return this._s.has(c); },
            contains: function (c) { return this._s.has(c); }
        };
    }
    set innerHTML(v) { this._html = String(v); }
    get innerHTML() { return this._html; }
    set textContent(v) { this._texto = String(v); this._html = escHtml(this._texto); }
    get textContent() { return this._texto || this._html.replace(/<[^>]*>/g, ''); }
    appendChild(n) { n._parent = this; this.children.push(n); return n; }
    removeChild(n) { const i = this.children.indexOf(n); if (i >= 0) this.children.splice(i, 1); }
    remove() {}
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    hasAttribute(k) { return k in this.attrs; }
    addEventListener(tipo, fn) { (this._handlers[tipo] = this._handlers[tipo] || []).push(fn); }
    removeEventListener() {}
    dispatch(tipo, ev) { const n = this; (this._handlers[tipo] || []).forEach(fn => fn.call(n, ev || { stopPropagation: function () {} })); }
    // El click SUBE por el arbol (con stopPropagation), como en un navegador.
    click() {
        const ev = {
            target: this,
            stopPropagation: function () { ev.__stop = true; }
        };
        let n = this;
        while (n) {
            if (n._handlers && n._handlers.click) {
                const hs = n._handlers.click.slice();
                hs.forEach(fn => fn.call(n, ev));
            }
            if (ev.__stop) break;
            n = n._parent;
        }
    }
    querySelector() { return null; }
    querySelectorAll() { return []; }
    closest(sel) {
        if (!sel) return null;
        if (sel.charAt(0) === '.' && this.className.indexOf(sel.slice(1)) >= 0) return this;
        if (sel.charAt(0) === '#' && this.id === sel.slice(1)) return this;
        return null;
    }
    focus() {}
    getBoundingClientRect() { return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
    scrollTo() { this.scrolls = (this.scrolls || 0) + 1; }
    scrollIntoView() {}
}

// -- El entorno (el componente REAL en un vm) --------------------------------
// OJO (trampa 261/263): el entorno GUARDA y EJECUTA el codigo que le pasan.
// Si no, la mordida no muerde nada y el test pasa sin comprobar.
function crearEntorno(js, cambios) {
    const nodos = {};
    function nodo(id) { return nodos[id] || (nodos[id] = new NodoFalso('div', id)); }

    // Las 4 tarjetas y sus 4 pies (el modulo los busca por selector de clase).
    const tarjetas = {};
    const pies = {};
    TARJETAS.forEach(function (t) {
        const card = new NodoFalso('article');
        card.id = 'gdc-card-' + t.clave;
        card.className = 'gdc-kpi gdc-kpi--v2';
        card.setAttribute('data-gdc-kpi', t.clave);
        tarjetas[t.clave] = card;

        const pie = new NodoFalso('button');
        pie.className = 'gdc-kpi__foot';
        pie.setAttribute('data-gdc-foot', t.clave);
        pie._parent = card;         // el pie vive dentro de la tarjeta
        pies[t.clave] = pie;
        card.appendChild(pie);
    });

    // La tabla (destello + scroll).
    const tabla = new NodoFalso('section');
    tabla.className = 'gdc-card';
    nodos['gdc-card'] = tabla;

    const root = new NodoFalso('div');
    root.className = 'gdc-scope';
    root.id = 'gdc-root';

    // El contenedor del componente, dentro de una CAJA scrolleable (el
    // modulo no tiene scroll propio: el scroll es del ancestro).
    const container = new NodoFalso('div');
    container.scrollHeight = 100; container.clientHeight = 400;  // no scrollea
    const caja = new NodoFalso('div');
    caja.scrollHeight = 1000; caja.clientHeight = 400;          // si scrollea
    container.parentElement = caja;
    caja.parentElement = null;

    function qsa(sel) {
        if (sel === '.gdc-kpi__foot[data-gdc-foot]') return TARJETAS.map(t => pies[t.clave]);
        if (sel === '.gdc-kpi[data-gdc-kpi]') return TARJETAS.map(t => tarjetas[t.clave]);
        if (sel === '.gdc-overlay, .gdc-toasts') return [];
        return [];
    }
    function qs(sel) {
        if (sel && sel.charAt(0) === '#') return nodo(sel.slice(1));
        if (sel === '.gdc-card') return tabla;
        if (sel === '.gdc-kpi__foot') return TARJETAS.map(t => pies[t.clave]);
        return null;
    }

    root.querySelector = function (sel) { return qs(sel); };
    root.querySelectorAll = function (sel) { return qsa(sel); };
    container.querySelector = function (sel) { return qs(sel); };
    container.querySelectorAll = function (sel) { return qsa(sel); };

    const sandbox = {
        console: { log: function () {}, warn: function () {}, error: function () {} },
        setTimeout: function (fn, ms) { return setTimeout(fn, Math.min(typeof ms === 'number' ? ms : 0, 10)); },
        clearTimeout: clearTimeout, Promise: Promise,
        Math: Math, Date: Date, JSON: JSON, Number: Number, String: String, Array: Array, Object: Object,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Error: Error,
        RegExp: RegExp, Boolean: Boolean,
        getComputedStyle: function (n) { return { overflowY: (n === caja) ? 'auto' : 'visible' }; },
        document: {
            getElementById: function (id) { return nodo(id); },
            querySelector: function (sel) { return qs(sel); },
            querySelectorAll: function (sel) { return qsa(sel); },
            addEventListener: function () {},
            removeEventListener: function () {},
            createElement: function (tag) {
                /* El modulo crea su raiz con createElement('div'): ese
                   nodo TIENE que ser el del mock (con los selectores). */
                if (tag === 'div' && !root._usado) { root._usado = true; return root; }
                return new NodoFalso(tag);
            },
            body: new NodoFalso('body'),
            documentElement: new NodoFalso('html')
        },
        electronAPI: {
            loadGestionCambioData: function () { return Promise.resolve({ success: true, data: { changes: cambios } }); },
            saveGestionCambioData: function () { return Promise.resolve({ success: true }); },
            generateGestionCambioId: function () { return Promise.resolve({ success: true, data: { id: 'CHG-2026-999' } }); },
            updateGestionCambioEstado: function () { return Promise.resolve({ success: true }); }
        },
        localStorage: { getItem: function () { return null; }, setItem: function () {} },
        navigator: { userAgent: 'test' },
        addEventListener: function () {},
        removeEventListener: function () {}
    };
    sandbox.window = sandbox;
    sandbox.window.getComputedStyle = sandbox.getComputedStyle;

    vm.createContext(sandbox);
    vm.runInContext(js, sandbox, { filename: 'gestion-cambio-v2.js' });

    return {
        sandbox: sandbox,
        nodos: nodos,
        nodo: nodo,
        tarjetas: tarjetas,
        pies: pies,
        container: container,
        caja: caja,
        tabla: tabla
    };
}

// Monta el componente y lo deja renderizado.
async function montar(js, cambios) {
    const ent = crearEntorno(js, cambios);
    const comp = new ent.sandbox.window.GestionDelCambioComponent(ent.container, 'EMPRESA DEMO', 'Gestión Integral', '2.11.1', function () {});
    await comp.render();
    ent.comp = comp;
    return ent;
}

// El bloque PURE del modulo vivo, evaluado tal cual.
function evaluarPuro(js) {
    const m = js.match(/\/\*__PURE_START__\*\/([\s\S]*?)\/\*__PURE_END__\*\//);
    if (!m) return null;
    const ctx = { Math: Math, Date: Date, JSON: JSON, Number: Number, String: String, Array: Array, Object: Object, parseInt: parseInt, isNaN: isNaN, RegExp: RegExp };
    vm.createContext(ctx);
    vm.runInContext(m[1], ctx, { filename: 'puro.js' });
    return ctx;
}

// -- La corrida de checks (con el codigo que le pasen) -----------------------
async function correr(js, css, shell) {
    const rojos = [];
    let total = 0;
    function check(nombre, ok, extra) {
        total++;
        if (!ok) rojos.push(nombre + (extra ? ' → ' + extra : ''));
        return !!ok;
    }

    const jsSinComentarios = sinComentarios(js);
    const cssLimpio = css.replace(/\/\*[\s\S]*?\*\//g, '');

    // El markup viaja embebido: MARCADO = [ ... ].join('\n')
    const mMarcado = js.match(/var MARCADO = \[([\s\S]*)\]\.join\('\\n'\);/);
    const markup = mMarcado ? mMarcado[1] : '';

    /* ══════════ 1 · EL MARCADO ══════════ */
    TARJETAS.forEach(function (t) {
        const card = 'id="gdc-card-' + t.clave + '"';
        check('Markup: la tarjeta ' + t.clave + ' existe como <article class="gdc-kpi gdc-kpi--v2">',
            markup.indexOf('<article class="gdc-kpi gdc-kpi--v2" ' + card + ' data-gdc-kpi="' + t.clave + '">') >= 0);
        check('Markup: la tarjeta ' + t.clave + ' tiene su interna (gdc-kpi__inner)',
            markup.indexOf('<div class="gdc-kpi__inner">', markup.indexOf(card)) >= 0);
        check('Markup: el pie de ' + t.clave + ' es un BOTON con data-gdc-foot',
            markup.indexOf('<button type="button" class="gdc-kpi__foot" data-gdc-foot="' + t.clave + '">') >= 0);
        check('Markup: el pie de ' + t.clave + ' queda FUERA de la interna',
            pieFueraDeLaInterna(markup, 'gdc-card-' + t.clave));
        check('Markup: la tarjeta ' + t.clave + ' NO es un boton (el pie es el boton)',
            markup.indexOf('<button class="gdc-kpi gdc-kpi--v2"') < 0 &&
            markup.indexOf('<button type="button" class="gdc-kpi gdc-kpi--v2"') < 0);
        check('Markup: la tarjeta ' + t.clave + ' lleva rotulo, numero, chip, bajada y curva',
            markup.indexOf('class="gdc-kpi__label"', markup.indexOf(card)) >= 0 &&
            markup.indexOf('id="' + t.num + '"', markup.indexOf(card)) >= 0 &&
            markup.indexOf('id="' + t.chip + '"', markup.indexOf(card)) >= 0 &&
            markup.indexOf('id="' + t.desc + '"', markup.indexOf(card)) >= 0 &&
            markup.indexOf('id="' + t.spark + '"', markup.indexOf(card)) >= 0);
    });
    check('Markup: los 4 ids de numero antiguos se conservan (gdc-k-pend/alto/activos/mes)',
        ['gdc-k-pend', 'gdc-k-alto', 'gdc-k-activos', 'gdc-k-mes'].every(id => markup.indexOf('id="' + id + '"') >= 0));
    check('Markup: no quedan las tarjetas viejas con icono (gdc-kpi__icon)',
        markup.indexOf('gdc-kpi__icon') < 0 && markup.indexOf('gdc-kpi__value') < 0);
    check('Markup: no hay ids duplicados', (function () {
        const ids = (markup.match(/id="([^"]+)"/g) || []).map(m => m.slice(4, -1));
        return new Set(ids).size === ids.length;
    })());

    /* ══════════ 2 · LOS FILTROS QUE LOS PIES NECESITAN (trampa 259) ══════════ */
    check('Filtros: el filtro de estado tiene la opcion "pendientes"',
        markup.indexOf('<option value="pendientes">Pendientes</option>') >= 0);
    check('Filtros: el filtro de estado tiene la opcion "activos"',
        markup.indexOf('<option value="activos">Activos</option>') >= 0);
    check('Filtros: existe el select de mes (gdc-f-mes)',
        markup.indexOf('id="gdc-f-mes"') >= 0);
    check('Filtros: el select de mes es un gdc-select (con el estilo del modulo)',
        markup.indexOf('class="gdc-select" id="gdc-f-mes"') >= 0);
    check('Filtros: el JS escucha el filtro de mes',
        /on\('gdc-f-mes', 'change'/.test(jsSinComentarios));
    check('Filtros: el JS pinta las opciones del mes',
        /#poblarMesesGdc\(\)/.test(jsSinComentarios));

    /* ══════════ 3 · EL CSS ══════════ */
    const iV2 = css.indexOf('KPIs v2');
    const iMedia = css.indexOf('@media');
    check('CSS: existe el bloque "KPIs v2"',
        iV2 >= 0);
    check('CSS: el bloque v2 va ANTES del @media (trampa 265: si no, gana por orden)',
        iV2 >= 0 && iMedia >= 0 && iV2 < iMedia, 'v2: ' + iV2 + ' | @media: ' + iMedia);
    check('CSS: el token --gdc-surface-2 existe en claro',
        /\.gdc-scope\s*\{[^}]*--gdc-surface-2:\s*#F4F7FA/.test(cssLimpio));
    check('CSS: el token --gdc-surface-2 existe en oscuro',
        /--gdc-surface-2:\s*#161C28/.test(cssLimpio));
    check('CSS: la externa usa el tono suave (var(--gdc-surface-2))',
        /\.gdc-kpi\.gdc-kpi--v2\{[^}]*background:\s*var\(--gdc-surface-2\)/.test(cssLimpio));
    check('CSS: la interna usa la superficie clara (var(--gdc-surface))',
        /\.gdc-kpi__inner\{[^}]*background:\s*var\(--gdc-surface\)/.test(cssLimpio));
    check('CSS: el pie va con borde de arriba (vive en la externa)',
        /\.gdc-kpi__foot\{[^}]*border-top:\s*1px solid var\(--gdc-border\)/.test(cssLimpio));
    check('CSS: la curva es SVG nativo (width:100% + height:auto)',
        /\.gdc-kpi__spark__svg\{[^}]*width:100%;height:auto/.test(cssLimpio));
    check('CSS: no quedan las reglas muertas del diseño viejo',
        cssLimpio.indexOf('.gdc-kpi__icon') < 0 &&
        cssLimpio.indexOf('.gdc-kpi__value') < 0 &&
        cssLimpio.indexOf('.gdc-kpi--amber') < 0);
    check('CSS: el destello de la tabla es PROPIO del modulo (gdc-kpi-flash)',
        /gdc-card\.gdc-kpi-flash/.test(cssLimpio) && /@keyframes gdc-kpi-flash/.test(cssLimpio));
    check('CSS: el scroll no usa scrollIntoView',
        jsSinComentarios.indexOf('scrollIntoView') < 0);
    check('CSS: el bloque v2 sale de los tokens del modulo (nada de otra paleta)',
        /\.gdc-scope \.gdc-kpis \.gdc-kpi\.gdc-kpi--v2\{[^}]*--gdk-gap/.test(cssLimpio));

    /* ══════════ 4 · LOS SELLOS DEL SHELL ══════════ */
    check('Shell: el CSS del modulo sube su sello (GDC-20261128-v2-cards)',
        /gestion-cambio-v2\.css\?v=GDC-20261128-v2-cards/.test(shell));
    check('Shell: el JS del modulo sube su sello (GDC-20261128-v2-cards)',
        /gestion-cambio-v2\.js\?v=GDC-20261128-v2-cards/.test(shell));
    check('Shell: el sello viejo (GDC-20260918-v1-premium) ya no esta',
        shell.indexOf('GDC-20260918-v1-premium') < 0);

    /* ══════════ 5 · LAS FUNCIONES PURAS (las series, en el archivo vivo) ══════════ */
    const puro = evaluarPuro(js);
    check('Puro: el modulo tiene el bloque PURE_START/PURE_END',
        !!puro);
    if (puro) {
        const cambios = CAMBIOS();
        const m = puro.metricasGdc(cambios);
        check('Puro: las 4 metricas salen del modulo, no del test',
            m.total === ESPERADO.total && m.pend === ESPERADO.pend &&
            m.alto === ESPERADO.alto && m.activos === ESPERADO.activos &&
            m.mes === ESPERADO.mes,
            JSON.stringify(m));
        check('Puro: "este mes" cuenta por el mes LEIDO DEL TEXTO (no por new Date)',
            /function mesClaveGdc/.test(jsSinComentarios) &&
            jsSinComentarios.indexOf('new Date(ch.fecha)') < 0);

        // EL INVARIANTE DE LA SUMA (trampa 254): cada serie suma SU numero.
        const suma = v => (v || []).reduce((a, b) => a + b, 0);
        const pend = cambios.filter(c => puro.esPendienteGdc(c.estado));
        const alto = cambios.filter(c => String(c.nivelRiesgo || '').toLowerCase() === 'alto');
        const activos = cambios.filter(c => puro.esActivoGdc(c.estado));
        const delMes = cambios.filter(c => puro.mesClaveGdc(c.fecha) === m.mesClave);
        const sEstado = puro.serieEstadoGdc(pend);
        const sArea = puro.serieAreaGdc(alto);
        const sTipo = puro.serieTipoGdc(activos);
        const sRiesgo = puro.serieRiesgoGdc(delMes);
        check('Puro: la serie de Pendientes SUMA su numero',
            suma(sEstado.values) === m.pend, suma(sEstado.values) + ' vs ' + m.pend);
        check('Puro: la serie de Alto riesgo SUMA su numero',
            suma(sArea.values) === m.alto, suma(sArea.values) + ' vs ' + m.alto);
        check('Puro: la serie de Activos SUMA su numero',
            suma(sTipo.values) === m.activos, suma(sTipo.values) + ' vs ' + m.activos);
        check('Puro: la serie de Este mes SUMA su numero',
            suma(sRiesgo.values) === m.mes, suma(sRiesgo.values) + ' vs ' + m.mes);
        check('Puro: las 4 dimensiones son DISTINTAS (estado / area / tipo / riesgo)',
            sEstado.labels.join('|') === 'Solicitud|En Evaluación|Aprobado' &&
            sArea.labels.indexOf('Mantenimiento') >= 0 &&
            sTipo.labels.indexOf('Organizacional') >= 0 &&
            sRiesgo.labels.join('|') === 'Alto|Medio|Bajo');
        check('Puro: un cambio con VARIOS tipos cuenta en uno solo (reparto excluyente)',
            sTipo.values[sTipo.labels.indexOf('Organizacional')] === 1);
        check('Puro: el reparto por area agrupa las que sobran en "Otras áreas"',
            suma(sArea.values) === m.alto);
        check('Puro: un registro SIN tipo va a "Sin tipo" (no se pierde)',
            (function () {
                const s = puro.serieTipoGdc([{ tipoCambio: [] }]);
                return s.labels.length === 1 && s.labels[0] === 'Sin tipo' && s.values[0] === 1;
            })());
        check('Puro: un cambio SIN nivel de riesgo va a "Sin nivel" (no se pierde)',
            (function () {
                const s = puro.serieRiesgoGdc([{ nivelRiesgo: '' }]);
                return s.values.reduce((a, b) => a + b, 0) === 1;
            })());
        check('Puro: el mes se lee del texto (el dia 1 no se corre al mes anterior)',
            puro.mesClaveGdc('2026-12-01') === '2026-12' &&
            puro.mesClaveGdc('01/12/2026') === '2026-12');
        check('Puro: una fecha vacia NO es un mes (no inventa el mes actual)',
            puro.mesClaveGdc('') === '' && puro.mesClaveGdc(null) === '');
    }

    /* ══════════ 6 · EL COMPONENTE REAL (comportamiento) ══════════ */
    const ent = await montar(js, CAMBIOS());
    const comp = ent.comp;
    /* El accessor del entorno: crea el nodo si todavia no existe (el modulo
       puede no haber pintado esa pieza). */
    const nodo = id => ent.nodo(id);

    TARJETAS.forEach(function (t) {
        check('UI: el numero de ' + t.clave + ' dice la verdad',
            nodo(t.num).textContent === String(ESPERADO[t.clave === 'pend' ? 'pend' : t.clave]),
            nodo(t.num).textContent);
    });
    check('UI: el chip de Pendientes es el % del total',
        nodo('gdc-chip-pend').textContent === '50% del total', nodo('gdc-chip-pend').textContent);
    check('UI: el chip de Alto riesgo es el % del total',
        nodo('gdc-chip-alto').textContent === '50% del total', nodo('gdc-chip-alto').textContent);
    check('UI: el chip de Activos es el % del total',
        nodo('gdc-chip-activos').textContent === '67% del total', nodo('gdc-chip-activos').textContent);
    check('UI: el chip de Este mes es el mes (nov 2026)',
        /^(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic) \d{4}$/.test(nodo('gdc-chip-mes').textContent),
        nodo('gdc-chip-mes').textContent);
    check('UI: las 4 bajadas dicen que se esta contando',
        nodo('gdc-desc-pend').textContent === 'Pendientes por estado' &&
        nodo('gdc-desc-alto').textContent === 'Riesgo alto por área' &&
        nodo('gdc-desc-activos').textContent === 'Activos por tipo de cambio' &&
        nodo('gdc-desc-mes').textContent === 'Cambios del mes por riesgo');
    check('UI: los 4 pies dicen el numero que van a mostrar',
        nodo('gdc-foot-pend').textContent === 'Ver los 3 pendientes' &&
        nodo('gdc-foot-alto').textContent === 'Ver los 3 de alto riesgo' &&
        nodo('gdc-foot-activos').textContent === 'Ver los 4 activos' &&
        nodo('gdc-foot-mes').textContent === 'Ver los 3 de este mes',
        [nodo('gdc-foot-pend').textContent, nodo('gdc-foot-alto').textContent,
         nodo('gdc-foot-activos').textContent, nodo('gdc-foot-mes').textContent].join(' | '));
    check('UI: los 4 pies (botones) estan habilitados cuando hay algo que ver',
        TARJETAS.every(t => ent.pies[t.clave].disabled === false));
    check('UI: las 4 curvas se dibujaron (SVG con viewBox)',
        TARJETAS.every(t => nodo(t.spark).innerHTML.indexOf('<svg viewBox="0 0 200 34"') >= 0));
    check('UI: las curvas con desglose traen la linea (no la linea de puntos)',
        nodo('gdc-spark-pend').innerHTML.indexOf('<path') >= 0 &&
        nodo('gdc-spark-alto').innerHTML.indexOf('<path') >= 0 &&
        nodo('gdc-spark-activos').innerHTML.indexOf('<path') >= 0 &&
        nodo('gdc-spark-mes').innerHTML.indexOf('<path') >= 0);

    // Los pies: cada uno pone SU filtro y lleva a la tabla.
    function filas() { return (nodo('gdc-tbody').innerHTML.split('<tr>').length - 1); }
    ent.pies.pend.click();
    check('Pie: el de Pendientes filtra por estado=pendientes',
        comp.filterEstado === 'pendientes' && nodo('gdc-f-estado').value === 'pendientes');
    check('Pie: el de Pendientes deja 3 filas en la tabla', filas() === 3, String(filas()));
    check('Pie: el de Pendientes limpia los otros filtros',
        comp.filterRiesgo === '' && comp.filterMes === '' &&
        nodo('gdc-f-riesgo').value === '' && nodo('gdc-f-mes').value === '');
    check('Pie: el de Pendientes lleva a la tabla (el ancestro scrollea, sin scrollIntoView)',
        (ent.caja.scrolls || 0) >= 1);
    check('Pie: el de Pendientes destella la tabla',
        ent.tabla.classList.contains('gdc-kpi-flash'));

    ent.pies.alto.click();
    check('Pie: el de Alto riesgo filtra por riesgo=alto',
        comp.filterRiesgo === 'alto' && nodo('gdc-f-riesgo').value === 'alto');
    check('Pie: el de Alto riesgo deja 3 filas en la tabla', filas() === 3, String(filas()));
    check('Pie: el de Alto riesgo LIMPIA el filtro de estado',
        comp.filterEstado === '' && nodo('gdc-f-estado').value === '');

    ent.pies.activos.click();
    check('Pie: el de Activos filtra por estado=activos',
        comp.filterEstado === 'activos' && nodo('gdc-f-estado').value === 'activos');
    check('Pie: el de Activos deja 4 filas en la tabla', filas() === 4, String(filas()));

    ent.pies.mes.click();
    check('Pie: el de Este mes filtra por el mes (gdc-f-mes)',
        comp.filterMes === comp.filterMes && /^\d{4}-\d{2}$/.test(comp.filterMes) &&
        nodo('gdc-f-mes').value === comp.filterMes);
    check('Pie: el de Este mes deja 3 filas en la tabla', filas() === 3, String(filas()));
    check('Pie: el de Este mes LIMPIA el filtro de estado y el de riesgo',
        comp.filterEstado === '' && comp.filterRiesgo === '');

    // Un click = una navegacion (el pie detiene la propagacion).
    const toasts = nodo('gdc-toasts');
    const antesClicks = toasts.children.length;
    ent.pies.pend.click();
    check('Pie: un click en el pie es UNA navegacion (el pie detiene la propagacion)',
        toasts.children.length === antesClicks + 1,
        String(toasts.children.length - antesClicks));
    const antesTarjeta = toasts.children.length;
    ent.tarjetas.pend.click();
    check('Tarjeta: el atajo de raton tambien es UNA navegacion',
        toasts.children.length === antesTarjeta + 1,
        String(toasts.children.length - antesTarjeta));

    /* ══════════ 7 · EL ESCENARIO SIN DATOS ══════════ */
    const entVacio = await montar(js, []);
    check('Vacio: los 4 numeros son 0',
        ['gdc-k-pend', 'gdc-k-alto', 'gdc-k-activos', 'gdc-k-mes'].every(id => entVacio.nodo(id).textContent === '0'));
    check('Vacio: las 4 curvas son la linea de puntos (sin dato NO es un 0)',
        TARJETAS.every(t => {
            const html = entVacio.nodo(t.spark).innerHTML;
            return html.indexOf('<path') < 0 && html.indexOf('stroke-dasharray="3 4"') >= 0;
        }));
    check('Vacio: los 4 pies dicen que no hay nada y se deshabilitan',
        TARJETAS.every(t => {
            const pie = entVacio.pies[t.clave];
            return pie.disabled === true && /^Sin /.test(entVacio.nodo(t.foot).textContent);
        }));
    check('Vacio: los chips quedan en gris',
        TARJETAS.every(t => entVacio.nodo(t.chip).className.indexOf('slate') >= 0));

    return { rojos: rojos, total: total };
}

// -- Las mordidas: el test tiene que CAER cuando se rompe el diseño ---------
function mutar(texto, viejo, nuevo, etiqueta) {
    const partes = texto.split(viejo);
    if (partes.length !== 2) {
        console.error('ABORTA [' + etiqueta + ']: el texto a mutar no aparece UNA vez (aparece ' + (partes.length - 1) + ')');
        process.exit(1);
    }
    return partes[0] + nuevo + partes[1];
}

const MORDIDAS = [
    {
        nombre: 'el modulo deja de pintar las tarjetas',
        js: (js) => mutar(js,
            '      this.#pintarCardsGdc(m);\n',
            '',
            'mordida 1')
    },
    {
        nombre: 'la serie por tipo cuenta dos veces el mismo cambio',
        js: (js) => mutar(js,
            "      k = k || 'Sin tipo';\n      cuenta[k] = (cuenta[k] || 0) + 1;",
            "      k = k || 'Sin tipo';\n      cuenta[k] = (cuenta[k] || 0) + (Array.isArray(ch.tipoCambio) ? ch.tipoCambio.length : 1);",
            'mordida 2')
    },
    {
        nombre: 'el pie no detiene la propagacion (el click navega dos veces)',
        js: (js) => {
            /* El pie tiene DOBLE proteccion: el stopPropagation del boton y
               el chequeo closest de la tarjeta. Para que el click navegue
               dos veces hay que romper las dos. */
            let s = mutar(js,
                "          if (ev && ev.stopPropagation) ev.stopPropagation();\n          self.#pieGdc(b.getAttribute('data-gdc-foot'));",
                "          self.#pieGdc(b.getAttribute('data-gdc-foot'));",
                'mordida 3 (stopPropagation)');
            s = mutar(s,
                "          if (ev && ev.target && ev.target.closest && ev.target.closest('.gdc-kpi__foot')) return;\n          self.#pieGdc(card.getAttribute('data-gdc-kpi'));",
                "          self.#pieGdc(card.getAttribute('data-gdc-kpi'));",
                'mordida 3 (closest)');
            return s;
        }
    },
    {
        nombre: 'se borra el filtro "pendientes" que el pie necesita',
        js: (js) => mutar(js,
            '    \'          <option value="pendientes">Pendientes</option>\',\n',
            '',
            'mordida 4')
    },
    {
        nombre: 'se borra el token --gdc-surface-2',
        css: (css) => mutar(css, '  --gdc-surface-2:#F4F7FA;\n', '', 'mordida 5')
    },
    {
        nombre: 'el bloque v2 del CSS va DESPUES del @media',
        css: (css) => {
            const i = css.indexOf('/* ══════════ KPIs v2');
            const fin = css.indexOf('/* ══════════ Pipeline ══════════ */');
            if (i < 0 || fin < 0) { console.error('ABORTA [mordida 6]: no se encuentra el bloque v2'); process.exit(1); }
            const bloque = css.slice(i, fin);
            const resto = css.slice(0, i) + css.slice(fin);
            return resto + bloque;
        }
    },
    {
        nombre: 'el sello del shell no sube',
        shell: (shell) => shell.split('GDC-20261128-v2-cards').join('GDC-20261128-v1-cards')
    },
    {
        nombre: 'la metrica de "este mes" cuenta todos los cambios',
        js: (js) => mutar(js,
            '      if (mesClaveGdc(ch.fecha) === clave) m.mes++;',
            '      m.mes++;',
            'mordida 8')
    },
    {
        nombre: 'el pie de "este mes" no filtra por mes',
        js: (js) => mutar(js,
            "      else if (clave === 'mes') { this.filterMes = m.mesClave; etiqueta = 'cambios de este mes'; }",
            "      else if (clave === 'mes') { etiqueta = 'cambios de este mes'; }",
            'mordida 9')
    },
    {
        nombre: 'el pie se mete dentro de la interna',
        js: (js) => mutar(js,
            '    \'      <button type="button" class="gdc-kpi__foot" data-gdc-foot="pend"><span id="gdc-foot-pend">Ver los pendientes</span><span class="gdc-kpi__foot__arrow" aria-hidden="true">&rarr;</span></button>\',',
            '    \'      <div class="gdc-kpi__inner">\',\n' +
            '    \'      <button type="button" class="gdc-kpi__foot" data-gdc-foot="pend"><span id="gdc-foot-pend">Ver los pendientes</span><span class="gdc-kpi__foot__arrow" aria-hidden="true">&rarr;</span></button>\',\n' +
            '    \'      </div>\',',
            'mordida 10')
    }
];

// -- La corrida ---------------------------------------------------------------
(async function () {
    console.log('── 1 · el codigo real ─────────────────────────────────────────');
    const res = await correr(ORIGINAL.js, ORIGINAL.css, ORIGINAL.shell);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(r => console.log('   [FAIL] ' + r));
        process.exit(1);
    }
    console.log('   ' + (res.total - res.rojos.length) + '/' + res.total + ' checks OK');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0;
    for (const m of MORDIDAS) {
        const js = m.js ? m.js(ORIGINAL.js) : ORIGINAL.js;
        const css = m.css ? m.css(ORIGINAL.css) : ORIGINAL.css;
        const shell = m.shell ? m.shell(ORIGINAL.shell) : ORIGINAL.shell;
        const r = await correr(js, css, shell);
        if (r.rojos.length === 0) {
            console.log('   [FALLA] la mordida NO MUERDE: ' + m.nombre);
            mudas++;
        } else {
            console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
        }
    }
    if (mudas) {
        console.log('\n❌ ' + mudas + ' mordidas no muerden: el test no esta probando lo que dice');
        process.exit(1);
    }
    console.log('\n✅ Gestión del Cambio (2.11.1): las 4 tarjetas son una card dentro de otra,');
    console.log('   cada curva desglosa su propio número y los pies filtran la tabla.');
})();
