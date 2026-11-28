// test-evaluacion-proveedores-cards-v2.js
// Las 4 tarjetas de indicadores del submódulo 2.9.1 "Identificación y Evaluación
// de Bienes y Servicios" deben seguir el diseño "card dentro de card" (el mismo
// de Recursos 📦1113, Capacitaciones 📦1119, Objetivos y Metas 📦1120, el home de
// Gestión Integral 📦1121, Evaluación Inicial 📦1122, Verificación 📦1123,
// Plan de Trabajo 📦1124 y Archivo y Retención 📦1126).
//
// -- Por qué este test existe --
// La ronda del 28-nov-2026 llevo el diseño a este submódulo. Lo que cambia:
//   1. Las 4 tarjetas (Total Evaluados, Aprobados, Pendientes y Rechazados)
//      dejan de ser una card plana con icono y pasan a ser card dentro de card:
//      la EXTERNA toma el tono suave y envuelve a la INTERNA (clara), que lleva
//      rótulo, valor + chip, bajada y curva. El pie vive en la externa, FUERA
//      de la interna.
//   2. Cada curva es el desglose de SU propio número, y las dimensiones
//      responden preguntas DISTINTAS: Total, Aprobados y Rechazados por TIPO,
//      Pendientes por MES DE EVALUACIÓN (la antigüedad de lo que falta).
//   3. "Sin dato" NO es un 0: una tarjeta sin desglose dibuja la línea de puntos.
//   4. Los pies llevan al detalle de SU dato: el de Total limpia los filtros y
//      los otros tres usan el filtro por estado que YA existía.
//   5. El módulo tiene scroll PROPIO (.ep-content-scroll): los pies mueven ese
//      contenedor con scrollTo, nunca con scrollIntoView.
//   6. El CSS va scopeado bajo .ep-kpis y solo con los tokens del módulo.
//
// Que comprueba, por CONTENIDO (nunca por número de línea) y con el componente
// REAL ejecutado en un vm (no mirando el texto):
//   1. Las 4 tarjetas son card dentro de card y el pie queda FUERA de la interna.
//   2. Los 4 números, los 4 chips, las 4 bajadas y los 4 pies dicen la verdad.
//   3. Las curvas son honestas: cada serie SUMA el número de su tarjeta.
//   4. Sin dato se dibuja como línea de puntos, no como un 0.
//   5. Los pies filtran la tabla por su estado y no usan scrollIntoView.
//   6. El CSS es scopeado, usa tokens y el destello es propio del módulo.
//   7. Los 2 sellos del shell suben.
//   8. Mordidas: el test se cae cuando se rompe el diseño a propósito.
//
// Uso: node main/test-evaluacion-proveedores-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const DIR = path.join(RAIZ, 'modules', 'gestion-integral', 'evaluacion-proveedores');
const ORIGINAL = {
    js: fs.readFileSync(path.join(DIR, 'evaluacion-proveedores.js'), 'utf8'),
    css: fs.readFileSync(path.join(DIR, 'evaluacion-proveedores.css'), 'utf8'),
    shell: fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8')
};

// Las 4 tarjetas: clave, rotulo y los ids de sus piezas.
const TARJETAS = [
    { clave: 'total', rotulo: 'Total Evaluados', num: 'ep-kpi-total', chip: 'ep-chip-total', desc: 'ep-desc-total', spark: 'ep-spark-total', foot: 'ep-foot-total' },
    { clave: 'approved', rotulo: 'Aprobados', num: 'ep-kpi-approved', chip: 'ep-chip-approved', desc: 'ep-desc-approved', spark: 'ep-spark-approved', foot: 'ep-foot-approved' },
    { clave: 'pending', rotulo: 'Pendientes', num: 'ep-kpi-pending', chip: 'ep-chip-pending', desc: 'ep-desc-pending', spark: 'ep-spark-pending', foot: 'ep-foot-pending' },
    { clave: 'rejected', rotulo: 'Rechazados', num: 'ep-kpi-rejected', chip: 'ep-chip-rejected', desc: 'ep-desc-rejected', spark: 'ep-spark-rejected', foot: 'ep-foot-rejected' }
];

// El Excel de muestra: 6 evaluaciones (3 aprobadas, 2 pendientes, 1 rechazada).
// El estado NO viene del Excel: lo deriva el módulo del puntaje
// (>= 80 aprobado, 1-49 rechazado, lo demás pendiente).
const FILAS = [
    ['ID', 'Razón Social', 'NIT', 'Tipo', 'Objeto Contractual', 'Fecha', 'Puntaje', 'Estado', 'Observaciones', 'Ruta Carpeta', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10'],
    [1, 'ARANDOS S.A.', '900100', 'Bien', 'Arriendo de instalaciones', '2026-01-15', '90', '', '', 'C:/x/arandos', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X'],
    [2, 'BRIDGE LTDA', '900200', 'Servicio', 'Mantenimiento preventivo', '2026-02-10', '85', '', '', 'C:/x/bridge', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X'],
    [3, 'CASA VERDE SAS', '900300', 'Bien', 'Suministro de EPP', '2025-11-02', '95', '', '', 'C:/x/casaverde', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X'],
    [4, 'DELTA CIA', '900400', 'Servicio', 'Consultoria en SST', '2026-03-05', '0', '', '', 'C:/x/delta', '', '', '', '', '', '', '', '', '', ''],
    [5, 'ECO SERVICIOS', '900500', 'Bien', 'Aseo y limpieza', '2026-01-20', '65', '', '', 'C:/x/eco', 'X', 'X', 'X', 'X', 'X', '', '', '', '', ''],
    [6, 'FARO SAS', '900600', 'Servicio', 'Transporte de maquinaria', '2026-04-11', '30', '', '', 'C:/x/faro', 'X', '', '', '', '', '', '', '', '', '']
];

// El mismo Excel SIN el proveedor rechazado: el caso de "sin desglose"
// (0 rechazados), que es el que se ve cuando no hay nada que repartir.
const FILAS_SIN_RECHAZADO = FILAS.filter(f => String(f[1]) !== 'FARO SAS');

// -- Utilidades --------------------------------------------------------------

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
function pieFueraDeLaInterna(bloque) {
    const mPie = bloque.indexOf('<button type="button" class="ep-kpi__foot"');
    if (mPie < 0) return false;
    let prof = 0;
    const re = /<div\b|<\/div>/g;
    let m;
    while ((m = re.exec(bloque)) !== null) {
        if (m.index >= mPie) break;
        prof += (m[0] === '</div>') ? -1 : 1;
    }
    return prof === 0;
}

// Saca un metodo del archivo real (balance de llaves).
function extraerMetodo(src, nombre) {
    const i = src.indexOf(nombre + '(');
    if (i < 0) return null;
    const llave = src.indexOf('{', i);
    if (llave < 0) return null;
    let prof = 0, j = llave;
    for (; j < src.length; j++) {
        const c = src[j];
        if (c === '{') prof++;
        else if (c === '}') { prof--; if (prof === 0) { j++; break; } }
    }
    return 'function ' + src.slice(i, j);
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
        this.scrolls = 0;
        this._handlers = {};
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
    set textContent(v) { this._texto = String(v); }
    get textContent() { return this._texto || this._html.replace(/<[^>]*>/g, ''); }
    appendChild(n) { this.children.push(n); return n; }
    removeChild(n) { const i = this.children.indexOf(n); if (i >= 0) this.children.splice(i, 1); }
    remove() {}
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    addEventListener(tipo, fn) { (this._handlers[tipo] = this._handlers[tipo] || []).push(fn); }
    removeEventListener() {}
    dispatch(tipo, ev) { const n = this; (this._handlers[tipo] || []).forEach(fn => fn.call(n, ev || { stopPropagation: function () {} })); }
    click() { this.dispatch('click', { stopPropagation: function () {} }); }
    querySelector() { return null; }
    querySelectorAll() { return []; }
    closest() { return null; }
    focus() {}
    getBoundingClientRect() { return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
    scrollTo() { this.scrolls++; }
    scrollIntoView() {}
    parentElement = null;
}

// -- El entorno (el componente REAL en un vm) --------------------------------

function crearEntorno(js, filas) {
    const nodos = {};
    function nodo(id) { return nodos[id] || (nodos[id] = new NodoFalso('div', id)); }

    const pies = {};
    ['total', 'approved', 'pending', 'rejected'].forEach(k => {
        const p = new NodoFalso('button');
        p.setAttribute('data-ep-foot', k);
        pies[k] = p;
    });

    const caja = new NodoFalso('div');       // .ep-content-scroll
    const cardTabla = new NodoFalso('div');   // .ep-card (la de la tabla)
    const container = new NodoFalso('div');
    container.querySelector = function (sel) {
        if (sel === '.ep-content-scroll') return caja;
        if (sel === '.ep-card') return cardTabla;
        return null;
    };
    container.querySelectorAll = function (sel) {
        if (sel === '.ep-kpi__foot[data-ep-foot]') return Object.keys(pies).map(k => pies[k]);
        if (sel === '.ep-eval-check') return [];
        return [];
    };

    const listeners = {};
    const sandbox = {
        console: { log: function () {}, warn: function () {}, error: function () {} },
        setTimeout: setTimeout, clearTimeout: clearTimeout, Promise: Promise,
        Math: Math, Date: Date, JSON: JSON, Number: Number, String: String, Array: Array, Object: Object,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Error: Error,
        Blob: function () {}, URL: { createObjectURL: function () { return ''; } },
        requestAnimationFrame: function (fn) { return setTimeout(fn, 0); },
        CSS: { escape: function (s) { return String(s); } },
        document: {
            getElementById: function (id) { return nodo(id); },
            querySelector: function (sel) {
                if (sel === '.ep-content-scroll') return caja;
                if (sel === '.ep-card') return cardTabla;
                if (sel === '.ep-toast-container') return nodo('__toast');
                return null;
            },
            querySelectorAll: function (sel) {
                if (sel === '.ep-kpi__foot[data-ep-foot]') return Object.keys(pies).map(k => pies[k]);
                if (sel === '.ep-eval-check') return [];
                return [];
            },
            addEventListener: function () {},
            createElement: function (t) { return new NodoFalso(t); },
            body: new NodoFalso('body'),
            documentElement: new NodoFalso('html')
        },
        localStorage: { getItem: function () { return null; }, setItem: function () {} },
        navigator: { userAgent: 'test' },
        addEventListener: function (tipo, fn) { (listeners[tipo] = listeners[tipo] || []).push(fn); },
        removeEventListener: function () {}
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.currentCompany = 'Demo';
    sandbox.location = { search: '' };
    sandbox.URLSearchParams = URLSearchParams;
    vm.createContext(sandbox);

    // El puente con el Excel (el componente lo pide por electronAPI).
    sandbox.electronAPI = {
        currentCompany: 'Demo',
        loadConfig: async function () { return { companyPaths: { 'Demo': {} } }; },
        findSubmodulePath: async function () { return { success: true, path: '/tmp/demo' }; },
        readExcelFile: async function () { return { success: true, data: new ArrayBuffer(8) }; },
        listProviderFiles: async function () { return { success: true, files: [] }; },
        saveProveedoresExcelData: async function () { return { success: true }; },
        createProviderFolder: async function () { return { success: true }; },
        copyFileToProviderFolder: async function () { return { success: true }; },
        openPath: async function () { return { success: true }; },
        showSaveDialog: async function () { return { canceled: true }; }
    };
    // El XLSX de muestra: el componente lee el Excel con XLSX.read + sheet_to_json.
    sandbox.XLSX = {
        read: function () { return { SheetNames: ['Hoja1'], Sheets: { 'Hoja1': { '!ref': 'A1:T7' } } }; },
        utils: {
            sheet_to_json: function () { return filas.map(f => f.slice()); }
        }
    };

    return { sandbox, nodos, pies, caja, cardTabla, container, nodo, js: js };
}

async function montar(ent) {
    vm.runInContext(ent.js || ORIGINAL.js, ent.sandbox, { filename: 'evaluacion-proveedores.js' });
    const inst = new ent.sandbox.EvaluacionProveedores(ent.container, 'Gestion Integral', '2.9.1', function () { }, 'Demo');
    await inst.render();
    return inst;
}

// -- Corrida -----------------------------------------------------------------

async function correr(files) {
    const checks = [];
    const ok = (nombre, cond, extra) => checks.push({ nombre: nombre, ok: !!cond, extra: extra });

    const js = files.js, css = files.css;

    // ── 1 · La estructura: card dentro de card ───────────────────────────────
    TARJETAS.forEach(function (t) {
        const art = js.split('<article class="ep-kpi ep-kpi--v2" id="ep-card-' + t.clave + '">')[1];
        ok('1) la tarjeta ' + t.rotulo + ' existe en el markup', !!art && art.split('</article>')[0].length > 0);
        if (!art) return;
        const bloque = art.split('</article>')[0];
        ok('1) la tarjeta ' + t.rotulo + ' tiene la interna (card dentro de card)',
            bloque.indexOf('<div class="ep-kpi__inner">') >= 0);
        ok('1) la tarjeta ' + t.rotulo + ' lleva su rotulo',
            bloque.indexOf('<span class="ep-kpi__label">' + t.rotulo + '</span>') >= 0, t.rotulo);
        ok('1) el pie de ' + t.rotulo + ' vive FUERA de la interna', pieFueraDeLaInterna(bloque));
        ok('1) el pie de ' + t.rotulo + ' es un boton con data-ep-foot',
            /<button type="button" class="ep-kpi__foot" data-ep-foot="/.test(bloque));
        ok('1) la interna de ' + t.rotulo + ' lleva rotulo, valor, chip, bajada y curva',
            /ep-kpi__label/.test(bloque) && /ep-kpi__num/.test(bloque) && /ep-kpi__chip/.test(bloque) &&
            /ep-kpi__sub/.test(bloque) && /ep-kpi__spark/.test(bloque));
        ok('1) la tarjeta ' + t.rotulo + ' conserva sus ids',
            bloque.indexOf('id="' + t.num + '"') >= 0 && bloque.indexOf('id="' + t.chip + '"') >= 0 &&
            bloque.indexOf('id="' + t.desc + '"') >= 0 && bloque.indexOf('id="' + t.spark + '"') >= 0 &&
            bloque.indexOf('id="' + t.foot + '"') >= 0);
    });
    ok('1) el HTML tiene las 4 tarjetas v2',
        (js.match(/<article class="ep-kpi ep-kpi--v2"/g) || []).length === 4,
        'encontradas: ' + (js.match(/<article class="ep-kpi ep-kpi--v2"/g) || []).length);

    // ── El componente real, montado con los datos del Excel ─────────────────
    const ent = crearEntorno(js, FILAS);
    let inst = null;
    try {
        inst = await montar(ent);
        ok('2) el componente se monta con los datos del Excel', true);
    } catch (e) {
        ok('2) el componente se monta con los datos del Excel', false, e.message);
    }
    const nodo = ent.nodo;

    if (inst) {
        ok('2) el numero de Total Evaluados es el del Excel', nodo('ep-kpi-total').textContent === '6', nodo('ep-kpi-total').textContent);
        ok('2) el numero de Aprobados es el del Excel', nodo('ep-kpi-approved').textContent === '3', nodo('ep-kpi-approved').textContent);
        ok('2) el numero de Pendientes es el del Excel', nodo('ep-kpi-pending').textContent === '2', nodo('ep-kpi-pending').textContent);
        ok('2) el numero de Rechazados es el del Excel', nodo('ep-kpi-rejected').textContent === '1', nodo('ep-kpi-rejected').textContent);

        ok('2) el chip de Total dice el puntaje medio de los evaluados',
            nodo('ep-chip-total').textContent === 'Puntaje medio: 73', nodo('ep-chip-total').textContent);
        ok('2) el chip de Aprobados dice el porcentaje del total',
            nodo('ep-chip-approved').textContent === '50% del total', nodo('ep-chip-approved').textContent);
        ok('2) el chip de Pendientes dice el porcentaje del total',
            nodo('ep-chip-pending').textContent === '33% del total', nodo('ep-chip-pending').textContent);
        ok('2) el chip de Rechazados dice el porcentaje del total',
            nodo('ep-chip-rejected').textContent === '17% del total', nodo('ep-chip-rejected').textContent);

        ok('2) la bajada de Total dice la dimension de su curva',
            nodo('ep-desc-total').textContent === 'Evaluaciones por tipo', nodo('ep-desc-total').textContent);
        ok('2) la bajada de Aprobados dice la dimension de su curva',
            nodo('ep-desc-approved').textContent === 'Aprobados por tipo', nodo('ep-desc-approved').textContent);
        ok('2) la bajada de Pendientes dice la dimension de su curva',
            nodo('ep-desc-pending').textContent === 'Pendientes por mes de evaluación', nodo('ep-desc-pending').textContent);
        ok('2) la bajada de Rechazados dice la dimension de su curva',
            nodo('ep-desc-rejected').textContent === 'Rechazados por tipo', nodo('ep-desc-rejected').textContent);

        ok('2) el pie de Total dice cuantas hay', nodo('ep-foot-total').textContent === 'Ver las 6', nodo('ep-foot-total').textContent);
        ok('2) el pie de Aprobados dice cuantas hay', nodo('ep-foot-approved').textContent === 'Ver los 3', nodo('ep-foot-approved').textContent);
        ok('2) el pie de Pendientes dice cuantas hay', nodo('ep-foot-pending').textContent === 'Ver los 2', nodo('ep-foot-pending').textContent);
        ok('2) el pie de Rechazados dice cuantas hay', nodo('ep-foot-rejected').textContent === 'Ver el 1', nodo('ep-foot-rejected').textContent);
        ok('2) los pies NO dicen "Ver los 1" (concordancia)',
            nodo('ep-foot-total').textContent.indexOf('Ver las 1') < 0 &&
            nodo('ep-foot-approved').textContent.indexOf('Ver los 1') < 0 &&
            nodo('ep-foot-pending').textContent.indexOf('Ver los 1') < 0 &&
            nodo('ep-foot-rejected').textContent.indexOf('Ver los 1') < 0);

        // ── 3 · Las curvas: SVG nativo, honestas y sin inventar dato ─────────
        TARJETAS.forEach(function (t) {
            const svg = nodo(t.spark).innerHTML;
            ok('3) la curva de ' + t.rotulo + ' es un SVG nativo',
                svg.indexOf('<svg') >= 0 && svg.indexOf('<canvas') < 0);
            ok('3) la curva de ' + t.rotulo + ' tiene el viewBox fijo (escala uniforme)',
                /viewBox="0 0 200 34"/.test(svg));
            ok('3) la curva de ' + t.rotulo + ' no se estira (sin preserveAspectRatio="none")',
                svg.indexOf('preserveAspectRatio="none"') < 0);
        });
        ok('3) la curva de Total se dibuja (tiene numero y desglose)',
            nodo('ep-spark-total').innerHTML.indexOf('ep-kpi__spark__line') >= 0);
        ok('3) la curva de Rechazados se dibuja (tiene 1 rechazado)',
            nodo('ep-spark-rejected').innerHTML.indexOf('ep-kpi__spark__line') >= 0);

        // ── 4 · Las series: cada una SUMA el numero de SU tarjeta ───────────
        const series = extraerSeries(js);
        ok('4) se pudieron extraer las 2 series del JS real', series !== null);
        if (series) {
            const suma = a => a.reduce((x, y) => x + y, 0);
            const todos = MODELO();
            const total = series.tipo(todos);
            const aprobado = series.tipo(todos.filter(s => s.status === 'Aprobado'));
            const pendiente = series.mes(todos.filter(s => s.status === 'Pendiente'));
            const rechazado = series.tipo(todos.filter(s => s.status === 'Rechazado'));
            ok('4) la serie por tipo SUMA el total', suma(total.values) === 6, 'serie=' + total.values.join(','));
            ok('4) la serie por tipo de los aprobados SUMA los aprobados', suma(aprobado.values) === 3, 'serie=' + aprobado.values.join(','));
            ok('4) la serie por mes SUMA los pendientes', suma(pendiente.values) === 2, 'serie=' + pendiente.values.join(','));
            ok('4) la serie por tipo de los rechazados SUMA los rechazados', suma(rechazado.values) === 1, 'serie=' + rechazado.values.join(','));
            ok('4) la serie por tipo tiene los 2 bloques (bien / servicio)',
                total.labels.join(',') === 'Bien,Servicio', total.labels.join(','));
            ok('4) la serie por tipo reparte los dos bloques con dato',
                total.values[0] > 0 && total.values[1] > 0, 'serie=' + total.values.join(','));
            ok('4) la serie por mes ordena los meses',
                pendiente.labels.join(',') === '2026-01,2026-03', pendiente.labels.join(','));
            ok('4) la serie por mes separa los que NO tienen fecha',
                series.mes([{ type: 'Bien', date: '' }]).labels.join(',') === 'Sin fecha',
                series.mes([{ type: 'Bien', date: '' }]).labels.join(','));
        }

        // ── 5 · Los pies: cada uno va a SU detalle ──────────────────────────
        ent.pies.approved.click();
        ok('5) el pie de Aprobados filtra la tabla por su estado',
            nodo('ep-filter-status').value === 'Aprobado', 'filtro=' + nodo('ep-filter-status').value);
        ok('5) el pie de Aprobados deja la tabla con los aprobados',
            nodo('ep-count').textContent === '3 proveedores', nodo('ep-count').textContent);

        ent.pies.pending.click();
        ok('5) el pie de Pendientes filtra la tabla por su estado',
            nodo('ep-filter-status').value === 'Pendiente', 'filtro=' + nodo('ep-filter-status').value);
        ok('5) el pie de Pendientes deja la tabla con los pendientes',
            nodo('ep-count').textContent === '2 proveedores', nodo('ep-count').textContent);

        ent.pies.rejected.click();
        ok('5) el pie de Rechazados filtra la tabla por su estado',
            nodo('ep-filter-status').value === 'Rechazado', 'filtro=' + nodo('ep-filter-status').value);
        ok('5) el pie de Rechazados deja la tabla con los rechazados',
            nodo('ep-count').textContent === '1 proveedor', nodo('ep-count').textContent);

        ent.pies.total.click();
        ok('5) el pie de Total limpia los filtros',
            nodo('ep-filter-status').value === 'all' && nodo('ep-filter-type').value === 'all' && nodo('ep-search-input').value === '',
            'status=' + nodo('ep-filter-status').value);
        ok('5) el pie de Total deja la tabla con todo',
            nodo('ep-count').textContent === '6 proveedores', nodo('ep-count').textContent);

        ok('5) los pies mueven el contenedor con scrollTo (no con scrollIntoView)',
            ent.caja.scrolls > 0, 'scrollTo=' + ent.caja.scrolls);
        ok('5) los pies destellan la tabla',
            ent.cardTabla.classList.contains('ep-kpi-flash'));
        ok('5) el modulo NO usa scrollIntoView (el scroll lo lleva .ep-content-scroll)',
            sinComentarios(js).indexOf('scrollIntoView') < 0);
    }

    // ── 4b · El caso de "sin dato": un Excel SIN rechazados ─────────────────
    const ent0 = crearEntorno(js, FILAS_SIN_RECHAZADO);
    let inst0 = null;
    try { inst0 = await montar(ent0); } catch (e) { /* el check siguiente lo avisa */ }
    ok('4) el componente tambien arranca con un Excel sin rechazados', !!inst0);
    if (inst0) {
        const n0 = ent0.nodo;
        ok('4) el numero de Rechazados es 0', n0('ep-kpi-rejected').textContent === '0', n0('ep-kpi-rejected').textContent);
        ok('4) el chip de Rechazados dice 0% del total',
            n0('ep-chip-rejected').textContent === '0% del total', n0('ep-chip-rejected').textContent);
        ok('4) el chip de Rechazados es gris (no rojo) cuando no hay ninguno',
            n0('ep-chip-rejected').className.indexOf('ep-pill--slate') >= 0, n0('ep-chip-rejected').className);
        ok('4) sin dato NO es un 0: la curva de Rechazados es la linea de puntos',
            n0('ep-spark-rejected').innerHTML.indexOf('ep-kpi__spark__line') < 0 &&
            n0('ep-spark-rejected').innerHTML.indexOf('stroke-dasharray="3 4"') >= 0);
        ok('4) la curva de Rechazados no inventa valores',
            n0('ep-spark-rejected').innerHTML.indexOf('<path') < 0);
        ok('4) la curva de los que SI hay dato se dibuja igual',
            n0('ep-spark-approved').innerHTML.indexOf('ep-kpi__spark__line') >= 0);
    }

    // ── 6 · El CSS: scopeado, con tokens y con destello propio ─────────────
    ok('6) el modulo define el token del tono suave (--ep-surface-2)',
        /--ep-surface-2:\s*#/.test(css));
    ok('6) la tira v2 esta scopeada bajo .ep-kpis',
        /\.evaluacion-proveedores \.ep-kpis \.ep-kpi\.ep-kpi--v2/.test(css));
    ok('6) la REGLA BASE de la tarjeta externa tambien esta scopeada',
        /\.evaluacion-proveedores \.ep-kpis \.ep-kpi\.ep-kpi--v2\{[^}]*--epk-gap:/.test(css));
    ok('6) la externa toma el tono suave y la interna la superficie',
        /\.ep-kpi\.ep-kpi--v2\{[^}]*background:\s*var\(--ep-surface-2\)/.test(css) &&
        /\.ep-kpi__inner\{[^}]*background:\s*var\(--ep-surface\)/.test(css));
    ok('6) la tira v2 usa SOLO tokens (ningun color escrito a mano)',
        (function () {
            const a = css.indexOf('KPIs v2');
            const b = css.indexOf('/* ================= CARDS', a);
            if (a < 0 || b < 0) return false;
            const bloque = css.slice(a, b);
            return !/#[0-9A-Fa-f]{3,6}\b/.test(bloque) && !/rgb\(/i.test(bloque);
        })());
    ok('6) el pie lleva el borde con la externa',
        /\.ep-kpi__foot\{[^}]*border-top:\s*1px solid var\(--ep-border\)/.test(css));
    ok('6) el pie se come el margen de la externa',
        /\.ep-kpi__foot\{[^}]*margin:\s*0 calc\(var\(--epk-gap\) \* -1\)/.test(css));
    ok('6) el destello es PROPIO del modulo',
        /\.ep-card\.ep-kpi-flash/.test(css) && /@keyframes ep-kpi-flash/.test(css));
    ok('6) la curva se dibuja con width:100% y height:auto',
        /\.ep-kpi__spark__svg\{[^}]*width:\s*100%/.test(css) && /\.ep-kpi__spark__svg\{[^}]*height:\s*auto/.test(css));

    // ── 7 · Los 2 sellos del shell suben ───────────────────────────────────
    ok('7) el CSS del modulo lleva el sello nuevo',
        /evaluacion-proveedores\.css\?v=PROV-20261128-v3-cards/.test(files.shell));
    ok('7) el JS del modulo lleva el sello nuevo',
        /evaluacion-proveedores\.js\?v=PROV-20261128-v3-cards/.test(files.shell));
    ok('7) no queda el sello viejo',
        files.shell.indexOf('PROV-20261002-impeccable-fix') < 0 && files.shell.indexOf('PROV-20260918-v2-header-fix') < 0);

    return checks;
}

// El modelo de la vista (el mismo que arma el componente desde el Excel).
function MODELO() {
    return [
        { type: 'Bien', date: '2026-01-15', score: 90, status: 'Aprobado' },
        { type: 'Servicio', date: '2026-02-10', score: 85, status: 'Aprobado' },
        { type: 'Bien', date: '2025-11-02', score: 95, status: 'Aprobado' },
        { type: 'Servicio', date: '2026-03-05', score: 0, status: 'Pendiente' },
        { type: 'Bien', date: '2026-01-20', score: 65, status: 'Pendiente' },
        { type: 'Servicio', date: '2026-04-11', score: 30, status: 'Rechazado' }
    ];
}

// Extrae del archivo real las 2 series y las evalua.
function extraerSeries(js) {
    const t = extraerMetodo(js, 'serieTipoEp');
    const m = extraerMetodo(js, 'serieMesEp');
    if (!t || !m) return null;
    try {
        const fn = vm.runInNewContext('(function(){' + t + '\n' + m + '\nreturn { tipo: serieTipoEp, mes: serieMesEp };})()',
            { Object: Object, String: String, Number: Number, Array: Array });
        return fn;
    } catch (e) {
        return null;
    }
}

// -- Corrida normal ----------------------------------------------------------
(async function main() {
    const res = await correr(ORIGINAL);
    const greens = res.filter(c => c.ok).length;
    res.forEach(c => { if (!c.ok) console.log('FALLA  ' + c.nombre + (c.extra ? '  [' + c.extra + ']' : '')); });
    console.log(greens + '/' + res.length + ' OK (checks)');
    if (greens !== res.length) process.exit(1);

    // -- Mordidas: cada una tiene que hacer FALLAR al menos un check ---------
    const MUT = [
        ['la tarjeta se queda plana (se quita la interna)',
            f => { f.js = f.js.split('<div class="ep-kpi__inner">').join('<div>'); }],
        ['el pie se mete dentro de la interna',
            f => { f.js = f.js.split('</div>\r\n                                <button type="button" class="ep-kpi__foot"').join('\r\n                                <button type="button" class="ep-kpi__foot"'); }],
        ['los pies dejan de ser botones',
            f => { f.js = f.js.split('<button type="button" class="ep-kpi__foot"').join('<div class="ep-kpi__foot"'); }],
        ['una tarjeta cambia de rotulo',
            f => { f.js = f.js.split('<span class="ep-kpi__label">Rechazados</span>').join('<span class="ep-kpi__label">Rechazados viejos</span>'); }],
        ['la serie por tipo deja de ser excluyente (cuenta dos veces)',
            f => { f.js = f.js.split('                cuenta[t]++;').join('                cuenta[t]++; cuenta[t]++;'); }],
        ['la serie por mes pierde los que no tienen fecha',
            f => { f.js = f.js.split('if (sinFecha) { labels.push(\'Sin fecha\'); values.push(sinFecha); }').join(''); }],
        ['la curva se dibuja aunque la tarjeta no tenga dato',
            f => { f.js = f.js.split('const vals = (numero > 0) ? (serie && serie.values ? serie.values : []) : [];').join('const vals = (numero > 100) ? (serie && serie.values ? serie.values : []) : [];'); }],
        ['el pie de Aprobados deja de filtrar por su estado',
            f => { f.js = f.js.split("const etiqueta = estado === 'approved' ? 'Aprobado' : (estado === 'pending' ? 'Pendiente' : 'Rechazado');").join("const etiqueta = 'all';"); }],
        ['el pie deja de concordar (Ver los 1)',
            f => { f.js = f.js.split("st.rejected === 1 ? 'Ver el 1' : 'Ver los ' + st.rejected").join("'Ver los ' + st.rejected"); }],
        ['el chip del Total miente',
            f => { f.js = f.js.split("'Puntaje medio: ' + st.medio").join("'Puntaje medio: 100'"); }],
        ['la bajada de Pendientes miente',
            f => { f.js = f.js.split("'Pendientes por mes de evaluación'").join("'Pendientes por tipo'"); }],
        ['se quita la llamada que pinta las tarjetas',
            f => { f.js = f.js.split('            this.pintarCardsEp(st);\r\n').join(''); }],
        ['se quita el enlace de los pies al arrancar',
            f => { f.js = f.js.split('            this.initEpFoots();\r\n').join(''); }],
        ['el pie vuelve a usar scrollIntoView (rompe el techo del modulo)',
            f => { f.js = f.js.split("caja.scrollTo({ top: destino, behavior: 'smooth' });").join("objetivo.scrollIntoView({ behavior: 'smooth', block: 'start' });"); }],
        ['se quita el scope del CSS',
            f => { f.css = f.css.split('.evaluacion-proveedores .ep-kpis .ep-kpi.ep-kpi--v2{').join('.ep-kpi.ep-kpi--v2{'); }],
        ['se mete un color fijo en la tarjeta',
            f => { f.css = f.css.split('background:var(--ep-surface-2);').join('background:#F0F2F4;'); }],
        ['el pie pierde el borde con la externa',
            f => { f.css = f.css.split('background:none; border:0; border-top:1px solid var(--ep-border);').join('background:none; border:0;'); }],
        ['el destello deja de ser propio del modulo',
            f => { f.css = f.css.split('ep-kpi-flash').join('gi-kpi-flash'); }],
        ['el token del tono suave desaparece',
            f => { f.css = f.css.split('  --ep-surface-2:#F4F7FA;\n').join(''); }],
        ['la curva se estira',
            f => { f.js = f.js.split('class="ep-kpi__spark__svg"').join('preserveAspectRatio="none" class="ep-kpi__spark__svg"'); }],
        ['el sello del CSS no sube',
            f => { f.shell = f.shell.split('evaluacion-proveedores.css?v=PROV-20261128-v3-cards').join('evaluacion-proveedores.css?v=PROV-20261002-impeccable-fix'); }],
        ['el sello del JS no sube',
            f => { f.shell = f.shell.split('evaluacion-proveedores.js?v=PROV-20261128-v3-cards').join('evaluacion-proveedores.js?v=PROV-20260918-v2-header-fix'); }]
    ];

    let mordidasOk = 0;
    for (const par of MUT) {
        const nombre = par[0], mut = par[1];
        const copia = { js: ORIGINAL.js, css: ORIGINAL.css, shell: ORIGINAL.shell };
        mut(copia);
        if (copia.js === ORIGINAL.js && copia.css === ORIGINAL.css && copia.shell === ORIGINAL.shell) {
            console.log('MORDIDA "' + nombre + '" NO MUTA NADA (el texto no existe)');
            process.exit(1);
        }
        const res2 = await correr(copia);
        const rojos = res2.filter(c => !c.ok).length;
        if (rojos > 0) {
            mordidasOk++;
            console.log('  mordida OK  ' + nombre + '  (' + rojos + ' checks rojos)');
        } else {
            console.log('  MORDIDA SIN EFECTO  ' + nombre);
            process.exit(1);
        }
    }
    console.log(mordidasOk + '/' + MUT.length + ' mordidas OK');
})();
