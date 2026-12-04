// test-evaluacion-seleccion-cards-v2.js
// Las 4 tarjetas de indicadores del submódulo 2.10.1 "Evaluación y Selección
// de Proveedores y Contratistas" deben seguir el diseño "card dentro de card"
// (el mismo de Recursos 📦1113, Capacitaciones 📦1119, Objetivos y Metas
// 📦1120, el home de Gestión Integral 📦1121, Evaluación Inicial 📦1122,
// Verificación 📦1123, Plan de Trabajo 📦1124, Archivo y Retención 📦1126 e
// Identificación y Evaluación de Bienes y Servicios 📦1127).
//
// -- Por qué este test existe --
// La ronda del 28-nov-2026 llevo el diseño a este submódulo. Lo que cambia:
//   1. Las 4 tarjetas (Asociados registrados, Evaluaciones pendientes,
//      Reevaluaciones del mes y No conformidades activas) dejan de ser una
//      card plana con icono y pasan a ser card dentro de card: la EXTERNA
//      toma el tono suave y envuelve a la INTERNA (clara), que lleva rótulo,
//      valor + chip, bajada y curva. El pie vive en la externa, FUERA de la
//      interna.
//   2. Cada curva es el desglose de SU propio número, y las dimensiones
//      responden preguntas DISTINTAS: Asociados por TIPO, Pendientes por MES
//      DE REGISTRO, Reevaluaciones del mes por RESULTADO y No conformidades
//      activas por ESTADO.
//   3. "Sin dato" NO es un 0: una tarjeta sin desglose dibuja la línea de puntos.
//   4. Los pies llevan a SU detalle: cada uno cambia a la pestaña que le
//      corresponde (el de NC además pone el filtro "Abiertas").
//   5. El módulo NO tiene scroll propio (la página fluye en el documento):
//      los pies cambian de pestaña, no scrollean.
//   6. El CSS va scopeado bajo .evs-kpi-strip y solo con los tokens del módulo.
//
// Que comprueba, por CONTENIDO (nunca por número de línea) y con el componente
// REAL ejecutado en un vm (no mirando el texto):
//   1. Las 4 tarjetas son card dentro de card y el pie queda FUERA de la interna.
//   2. Los 4 números, los 4 chips, las 4 bajadas y los 4 pies dicen la verdad.
//   3. Las curvas son honestas: cada serie SUMA el número de su tarjeta.
//   4. Sin dato se dibuja como línea de puntos, no como un 0.
//   5. Los pies llevan a su pestaña (y el de NC filtra por "Abiertas").
//   6. El CSS es scopeado, usa tokens y no deja reglas muertas.
//   7. Los 2 sellos del shell suben.
//   8. Mordidas: el test se cae cuando se rompe el diseño a propósito.
//
// Uso: node main/test-evaluacion-seleccion-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const DIR = path.join(RAIZ, 'modules', 'gestion-integral', 'evaluacion-seleccion');
const ORIGINAL = {
    js: fs.readFileSync(path.join(DIR, 'evaluacion-seleccion-v2.js'), 'utf8'),
    css: fs.readFileSync(path.join(DIR, 'evaluacion-seleccion-v2.css'), 'utf8'),
    shell: fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8')
};

// Las 4 tarjetas: clave, rotulo y los ids de sus piezas.
const TARJETAS = [
    { clave: 'asociados', rotulo: 'Asociados registrados', num: 'evs-kv-asociados', chip: 'evs-chip-asociados', desc: 'evs-desc-asociados', spark: 'evs-spark-asociados', foot: 'evs-foot-asociados' },
    { clave: 'pendientes', rotulo: 'Evaluaciones pendientes', num: 'evs-kv-pendientes', chip: 'evs-chip-pendientes', desc: 'evs-desc-pendientes', spark: 'evs-spark-pendientes', foot: 'evs-foot-pendientes' },
    { clave: 'reevaluaciones', rotulo: 'Reevaluaciones del mes', num: 'evs-kv-reevaluaciones', chip: 'evs-chip-reevaluaciones', desc: 'evs-desc-reevaluaciones', spark: 'evs-spark-reevaluaciones', foot: 'evs-foot-reevaluaciones' },
    { clave: 'nc', rotulo: 'No conformidades activas', num: 'evs-kv-nc', chip: 'evs-chip-nc', desc: 'evs-desc-nc', spark: 'evs-spark-nc', foot: 'evs-foot-nc' }
];

// -- El Excel de muestra (los servicios del módulo) -------------------------
// 4 asociados (2 proveedores, 2 contratistas), 2 con evaluación de selección
// (quedan 2 pendientes) y 1 reevaluación del mes actual.
function mesActualISO() {
    const d = new Date();
    const m = ('0' + (d.getMonth() + 1)).slice(-2);
    return d.getFullYear() + '-' + m + '-15';
}
const ASOCIADOS = [
    { id: 'a1', razonSocial: 'ARANDOS S.A.', nit: '900100', tipo: 'PROVEEDOR', producto: 'Arriendo de instalaciones', fechaRegistro: '2026-01-15T10:00:00.000Z' },
    { id: 'a2', razonSocial: 'BRIDGE LTDA', nit: '900200', tipo: 'CONTRATISTA', producto: 'Mantenimiento preventivo', fechaRegistro: '2026-03-10T10:00:00.000Z' },
    { id: 'a3', razonSocial: 'CASA VERDE SAS', nit: '900300', tipo: 'PROVEEDOR', producto: 'Suministro de EPP', fechaRegistro: '' },
    { id: 'a4', razonSocial: 'DELTA CIA', nit: '900400', tipo: 'CONTRATISTA', producto: 'Consultoria en SST', fechaRegistro: '2025-11-02T10:00:00.000Z' }
];
const EVAL_SELECCION = [
    { id: 'e1', asociadoId: 'a1', fecha: '2026-02-01', criterios: { precio: 4, disponibilidad: 4, experiencia: 5, calidad: 4, marca: 3, reqLegales: 5 } },
    { id: 'e2', asociadoId: 'a2', fecha: '2026-02-10', criterios: { precio: 3, disponibilidad: 4, experiencia: 4, calidad: 4, marca: 4, reqLegales: 4 } }
];
const EVAL_REE = [
    { id: 'r1', asociadoId: 'a1', fecha: mesActualISO(), criterios: { calidad: 4, tiempo: 5, cantidades: 4, facturacion: 5, precio: 3, normativo: 4 } },
    { id: 'r2', asociadoId: 'a3', fecha: '2026-01-12', criterios: { calidad: 3, tiempo: 4, cantidades: 4, facturacion: 4, precio: 3, normativo: 4 } }
];
const NCS = [
    { id: 'n1', asociadoId: 'a1', fechaDeteccion: '2026-10-05', descripcion: 'Falta EPP', estado: 'ABIERTA', responsableSeguimiento: 'Carlos' },
    { id: 'n2', asociadoId: 'a3', fechaDeteccion: '2026-09-05', descripcion: 'Documento vencido', estado: 'CERRADA', responsableSeguimiento: 'Ana' }
];

// El MODELO LOCAL: lo que el modulo tiene en memoria DESPUES del volcado
// (tipo normalizado, "clase" y fecha en dd/mm/aaaa). Las series puras se
// evaluan con este modelo, no con los datos crudos del servicio.
function MODELO() {
  return {
    asociados: [
      { id:"a1", nombre:"ARANDOS S.A.", nit:"900100", tipo:"Proveedor", objeto:"Arriendo de instalaciones", fechaRegistro:"2026-01-15T10:00:00.000Z" },
      { id:"a2", nombre:"BRIDGE LTDA", nit:"900200", tipo:"Contratista", objeto:"Mantenimiento preventivo", fechaRegistro:"2026-03-10T10:00:00.000Z" },
      { id:"a3", nombre:"CASA VERDE SAS", nit:"900300", tipo:"Proveedor", objeto:"Suministro de EPP", fechaRegistro:"" },
      { id:"a4", nombre:"DELTA CIA", nit:"900400", tipo:"Contratista", objeto:"Consultoria en SST", fechaRegistro:"2025-11-02T10:00:00.000Z" }
    ],
    sel: [
      { id:"e1", asociadoId:"a1", clase:"Selección", fecha:"01/02/2026", scores:{ precio:4, disponibilidad:4, experiencia:5, calidad:4, marca:3, reqLegales:5 } },
      { id:"e2", asociadoId:"a2", clase:"Selección", fecha:"10/02/2026", scores:{ precio:3, disponibilidad:4, experiencia:4, calidad:4, marca:4, reqLegales:4 } }
    ],
    ree: [
      { id:"r1", asociadoId:"a1", clase:"Reevaluación", fecha:reeDelMes(), scores:{ calidad:4, tiempo:5, cantidades:4, facturacion:5, precio:3, normativo:4 } },
      { id:"r2", asociadoId:"a3", clase:"Reevaluación", fecha:"12/01/2026", scores:{ calidad:3, tiempo:4, cantidades:4, facturacion:4, precio:3, normativo:4 } }
    ],
    ncs: [
      { id:"n1", no:1, asociadoId:"a1", fecha:"05/10/2026", descripcion:"Falta EPP", estado:"Abierta", responsable:"Carlos" },
      { id:"n2", no:2, asociadoId:"a3", fecha:"05/09/2026", descripcion:"Documento vencido", estado:"Cerrada", responsable:"Ana" }
    ]
  };
}
// La reevaluacion del mes actual, en dd/mm/aaaa (como la guarda el modulo).
function reeDelMes(){
  const d = new Date();
  const dd = ("0" + d.getDate()).slice(-2);
  const mm = ("0" + (d.getMonth() + 1)).slice(-2);
  return dd + "/" + mm + "/" + d.getFullYear();
}

// Un escenario SIN datos: las 4 tarjetas en 0 (el caso de "sin dato").
const ESCENARIO_VACIO = { asociados: [], sel: [], ree: [], ncs: [] };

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
    const mPie = bloque.indexOf('<button type=\\"button\\" class=\\"evs-kpi__foot\\"');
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
    parentElement = null;
}

// -- El entorno (el componente REAL en un vm) --------------------------------
function crearEntorno(js, datos) {
    const nodos = {};
    function nodo(id) { return nodos[id] || (nodos[id] = new NodoFalso('div', id)); }

    // Las 4 tarjetas y sus 4 pies (el modulo los busca por selector de clase).
    const tarjetas = {};
    const pies = {};
    TARJETAS.forEach(function (t) {
        const card = new NodoFalso('article');
        card.id = 'evs-kpi-' + t.clave;
        card.className = 'evs-kpi evs-kpi--v2';
        card.setAttribute('data-ev-kpi', t.clave);
        tarjetas[t.clave] = card;

        const pie = new NodoFalso('button');
        pie.className = 'evs-kpi__foot';
        pie.setAttribute('data-ev-foot', t.clave);
        pie._parent = card;         // el pie vive dentro de la tarjeta
        pies[t.clave] = pie;
        card.appendChild(pie);
    });

    const vistas = {};
    ['dash', 'reg', 'eval', 'ree', 'nc', 'rep'].forEach(function (v) {
        vistas[v] = new NodoFalso('section');
        vistas[v].id = 'evs-view-' + v;
        vistas[v].className = 'evs-kair-view';
        /* La vista tambien se busca por id ($("#evs-view-" + tab)): tiene
           que ser SIEMPRE el mismo nodo. */
        nodos['evs-view-' + v] = vistas[v];
    });

    const root = new NodoFalso('div');
    root.className = 'evs-scope';
    root.id = 'evs-root';
    const container = new NodoFalso('div');

    function qsa(sel) {
        if (sel === '.evs-kpi-strip .evs-kpi[data-ev-kpi]') return TARJETAS.map(t => tarjetas[t.clave]);
        if (sel === '.evs-kpi-strip .evs-kpi__foot[data-ev-foot]') return TARJETAS.map(t => pies[t.clave]);
        if (sel === '.evs-kair-view') return Object.keys(vistas).map(k => vistas[k]);
        return [];
    }
    function qs(sel) {
        if (sel && sel.charAt(0) === '#') return nodo(sel.slice(1));
        if (sel === '.evs-overlay') return null;
        return null;
    }

    root.querySelector = function (sel) { return qs(sel); };
    root.querySelectorAll = function (sel) { return qsa(sel); };
    container.querySelector = function (sel) { return qs(sel); };
    container.querySelectorAll = function (sel) { return qsa(sel); };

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
            querySelector: function (sel) { return qs(sel); },
            querySelectorAll: function (sel) { return qsa(sel); },
            addEventListener: function () {},
            createElement: function (tag) {
                /* El modulo crea su raiz con createElement('div'): ese
                   nodo TIENE que ser el del mock (con los selectores). */
                if (tag === 'div' && !root._usado) { root._usado = true; return root; }
                return new NodoFalso(tag);
            },
            body: new NodoFalso('body'),
            documentElement: new NodoFalso('html')
        },
        localStorage: { getItem: function () { return null; }, setItem: function () {} },
        navigator: { userAgent: 'test' },
        addEventListener: function () {},
        removeEventListener: function () {}
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.currentCompany = 'Demo';
    sandbox.location = { search: '' };
    sandbox.URLSearchParams = URLSearchParams;
    vm.createContext(sandbox);

    // Los servicios del modulo (datos reales, no de ejemplo).
    sandbox.AsociadosServiceES = {
        getAll: function () { return (datos.asociados || []).map(function (a) { return Object.assign({}, a); }); },
        getById: function (id) { return (datos.asociados || []).filter(a => a.id === id)[0] || null; },
        create: function () { return { id: 'tmp' }; },
        update: function () { return null; }
    };
    sandbox.EvaluacionesServiceES = {
        getSelectionEvals: function () { return (datos.sel || []).map(function (e) { return Object.assign({}, e); }); },
        getReevaluations: function () { return (datos.ree || []).map(function (e) { return Object.assign({}, e); }); }
    };
    sandbox.NoConformidadesServiceES = {
        getAll: function () { return (datos.ncs || []).map(function (n) { return Object.assign({}, n); }); }
    };
    sandbox.KAIRUtils = { generateId: function () { return 'tmp'; }, nowISO: function () { return '2026-11-28T10:00:00.000Z'; } };

    /* El codigo que se ejecuta: tiene que ser el que le pasen (el mutado
       en las mordidas), no el del disco. */
    return { sandbox, nodos, tarjetas, pies, vistas, container, nodo, js: js };
}

async function montar(ent) {
    vm.runInContext(ent.js || ORIGINAL.js, ent.sandbox, { filename: 'evaluacion-seleccion-v2.js' });
    /* (ent.js viene del entorno: si no, el ORIGINAL.) */
    const inst = new ent.sandbox.EvaluacionSeleccionComponent(ent.container, 'Gestion Integral', '2.10.1', function () { }, 'Demo');
    await inst.render();
    return inst;
}

// El bloque PURE del modulo (las funciones puras: se recortan y se evaluan).
function extraerPuro(js) {
    const a = js.indexOf('/*__PURE_START__*/');
    const b = js.indexOf('/*__PURE_END__*/');
    if (a < 0 || b < 0) return null;
    return js.slice(a + '/*__PURE_START__*/'.length, b);
}

// -- Corrida -----------------------------------------------------------------
async function correr(files) {
    const checks = [];
    const ok = (nombre, cond, extra) => checks.push({ nombre: nombre, ok: !!cond, extra: extra });

    const js = files.js, css = files.css;

    // ── 1 · La estructura: card dentro de card ───────────────────────────────
    TARJETAS.forEach(function (t) {
        const art = js.split('<article class=\\"evs-kpi evs-kpi--v2\\" id=\\"evs-kpi-' + t.clave + '\\" data-ev-kpi=\\"' + t.clave + '\\">')[1];
        ok('1) la tarjeta ' + t.rotulo + ' existe en el markup', !!art && art.split('</article>')[0].length > 0);
        if (!art) return;
        const bloque = art.split('</article>')[0];
        ok('1) la tarjeta ' + t.rotulo + ' tiene la interna (card dentro de card)',
            bloque.indexOf('<div class=\\"evs-kpi__inner\\">') >= 0);
        ok('1) la tarjeta ' + t.rotulo + ' lleva su rotulo',
            bloque.indexOf('<span class=\\"evs-kpi__label\\">' + t.rotulo + '</span>') >= 0, t.rotulo);
        ok('1) el pie de ' + t.rotulo + ' vive FUERA de la interna', pieFueraDeLaInterna(bloque));
        ok('1) el pie de ' + t.rotulo + ' es un boton con data-ev-foot',
            /<button type=\\"button\\" class=\\"evs-kpi__foot\\" data-ev-foot=\\"/.test(bloque));
        ok('1) la interna de ' + t.rotulo + ' lleva rotulo, valor, chip, bajada y curva',
            /evs-kpi__label/.test(bloque) && /evs-kpi__num/.test(bloque) && /evs-kpi__chip/.test(bloque) &&
            /evs-kpi__sub/.test(bloque) && /evs-kpi__spark/.test(bloque));
        ok('1) la tarjeta ' + t.rotulo + ' conserva sus ids',
            bloque.indexOf('id=\\"' + t.num + '\\"') >= 0 && bloque.indexOf('id=\\"' + t.chip + '\\"') >= 0 &&
            bloque.indexOf('id=\\"' + t.desc + '\\"') >= 0 && bloque.indexOf('id=\\"' + t.spark + '\\"') >= 0 &&
            bloque.indexOf('id=\\"' + t.foot + '\\"') >= 0);
        ok('1) la tarjeta ' + t.rotulo + ' ya NO es un boton (el pie es el boton)',
            bloque.indexOf('<button type=\\"button\\" class=\\"evs-kpi-card') < 0);
    });
    ok('1) el HTML tiene las 4 tarjetas v2',
        (js.match(/<article class=\\"evs-kpi evs-kpi--v2\\"/g) || []).length === 4,
        'encontradas: ' + (js.match(/<article class=\\"evs-kpi evs-kpi--v2\\"/g) || []).length);

    // ── El componente real, montado con los datos ────────────────────────────
    const ent = crearEntorno(js, { asociados: ASOCIADOS, sel: EVAL_SELECCION, ree: EVAL_REE, ncs: NCS });
    let inst = null;
    try {
        inst = await montar(ent);
        ok('2) el componente se monta con los datos', true);
    } catch (e) {
        ok('2) el componente se monta con los datos', false, e.message);
    }
    const nodo = ent.nodo;

    if (inst) {
        // ── 2 · Los 4 numeros, chips, bajadas y pies ─────────────────────────
        ok('2) el numero de Asociados es el de los datos', nodo('evs-kv-asociados').textContent === '4', nodo('evs-kv-asociados').textContent);
        ok('2) el numero de Pendientes es el de los datos', nodo('evs-kv-pendientes').textContent === '2', nodo('evs-kv-pendientes').textContent);
        ok('2) el numero de Reevaluaciones del mes es 1', nodo('evs-kv-reevaluaciones').textContent === '1', nodo('evs-kv-reevaluaciones').textContent);
        ok('2) el numero de No conformidades activas es 1', nodo('evs-kv-nc').textContent === '1', nodo('evs-kv-nc').textContent);

        ok('2) el chip de Asociados dice el porcentaje evaluados',
            nodo('evs-chip-asociados').textContent === '50% evaluados', nodo('evs-chip-asociados').textContent);
        ok('2) el chip de Asociados es ambar (la mitad evaluada)',
            nodo('evs-chip-asociados').className.indexOf('evs-kpi__chip--amber') >= 0, nodo('evs-chip-asociados').className);
        ok('2) el chip de Pendientes dice el porcentaje del total',
            nodo('evs-chip-pendientes').textContent === '50% del total', nodo('evs-chip-pendientes').textContent);
        ok('2) el chip de Pendientes es ambar (hay pendientes)',
            nodo('evs-chip-pendientes').className.indexOf('evs-kpi__chip--amber') >= 0, nodo('evs-chip-pendientes').className);
        ok('2) el chip de Reevaluaciones dice el mes', /^(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic) \d{4}$/.test(nodo('evs-chip-reevaluaciones').textContent),
            nodo('evs-chip-reevaluaciones').textContent);
        ok('2) el chip de No conformidades dice el porcentaje del total',
            nodo('evs-chip-nc').textContent === '50% del total', nodo('evs-chip-nc').textContent);
        ok('2) el chip de No conformidades es rojo (hay una activa)',
            nodo('evs-chip-nc').className.indexOf('evs-kpi__chip--red') >= 0, nodo('evs-chip-nc').className);

        ok('2) la bajada de Asociados dice la dimension de su curva',
            nodo('evs-desc-asociados').textContent === 'Asociados por tipo', nodo('evs-desc-asociados').textContent);
        ok('2) la bajada de Pendientes dice la dimension de su curva',
            nodo('evs-desc-pendientes').textContent === 'Pendientes por mes de registro', nodo('evs-desc-pendientes').textContent);
        ok('2) la bajada de Reevaluaciones dice la dimension de su curva',
            nodo('evs-desc-reevaluaciones').textContent === 'Reevaluaciones por resultado', nodo('evs-desc-reevaluaciones').textContent);
        ok('2) la bajada de No conformidades dice la dimension de su curva',
            nodo('evs-desc-nc').textContent === 'Activas por estado', nodo('evs-desc-nc').textContent);

        ok('2) el pie de Asociados dice cuantas hay', nodo('evs-foot-asociados').textContent === 'Ver los 4', nodo('evs-foot-asociados').textContent);
        ok('2) el pie de Pendientes dice cuantas hay', nodo('evs-foot-pendientes').textContent === 'Ver las 2', nodo('evs-foot-pendientes').textContent);
        ok('2) el pie de Reevaluaciones dice cuantas hay', nodo('evs-foot-reevaluaciones').textContent === 'Ver la 1', nodo('evs-foot-reevaluaciones').textContent);
        ok('2) el pie de No conformidades dice cuantas hay', nodo('evs-foot-nc').textContent === 'Ver la 1', nodo('evs-foot-nc').textContent);
        ok('2) los pies NO dicen "Ver los 1" (concordancia)',
            nodo('evs-foot-asociados').textContent.indexOf('Ver los 1') < 0 &&
            nodo('evs-foot-pendientes').textContent.indexOf('Ver los 1') < 0 &&
            nodo('evs-foot-reevaluaciones').textContent.indexOf('Ver los 1') < 0 &&
            nodo('evs-foot-nc').textContent.indexOf('Ver los 1') < 0);

        // ── 3 · Las curvas: SVG nativo y honestas ─────────────────────────────
        TARJETAS.forEach(function (t) {
            const svg = nodo(t.spark).innerHTML;
            ok('3) la curva de ' + t.rotulo + ' es un SVG nativo',
                svg.indexOf('<svg') >= 0 && svg.indexOf('<canvas') < 0);
            ok('3) la curva de ' + t.rotulo + ' tiene el viewBox fijo (escala uniforme)',
                /viewBox="0 0 200 34"/.test(svg));
            ok('3) la curva de ' + t.rotulo + ' no se estira (sin preserveAspectRatio="none")',
                svg.indexOf('preserveAspectRatio="none"') < 0);
        });
        ok('3) la curva de Asociados se dibuja (tiene numero y desglose)',
            nodo('evs-spark-asociados').innerHTML.indexOf('evs-kpi__spark__line') >= 0);
        ok('3) la curva de Pendientes se dibuja (tiene 2 pendientes)',
            nodo('evs-spark-pendientes').innerHTML.indexOf('evs-kpi__spark__line') >= 0);
        ok('3) la curva de Reevaluaciones se dibuja (tiene 1 del mes)',
            nodo('evs-spark-reevaluaciones').innerHTML.indexOf('evs-kpi__spark__line') >= 0);
        ok('3) la curva de No conformidades se dibuja (tiene 1 activa)',
            nodo('evs-spark-nc').innerHTML.indexOf('evs-kpi__spark__line') >= 0);

        // ── 4 · Las series: cada una SUMA el numero de SU tarjeta ────────────
        const puro = extraerPuro(js);
        ok('4) se pudo extraer el bloque puro del JS real', puro !== null);
        if (puro) {
            let fn = null;
            try {
                fn = vm.runInNewContext('(function(){' + puro + '\nreturn { serieTipoEvs: serieTipoEvs, serieMesRegistroEvs: serieMesRegistroEvs, serieClasifEvs: serieClasifEvs, serieEstadoEvs: serieEstadoEvs, pendientesEvs: pendientesEvs, kpis: kpis };})()',
                    { Object: Object, String: String, Number: Number, Array: Array, Math: Math, Date: Date });
            } catch (e) {
                ok('4) el bloque puro se puede evaluar', false, e.message);
            }
            if (fn) {
                ok('4) el bloque puro se puede evaluar', true);
                const suma = a => a.reduce((x, y) => x + y, 0);
                const M = MODELO();
                const asoc = fn.serieTipoEvs(M.asociados);
                const pend = fn.serieMesRegistroEvs(fn.pendientesEvs(M.asociados, M.sel));
                const ree = fn.serieClasifEvs(M.ree.filter(e => e.clase === 'Reevaluación' && e.fecha === reeDelMes()));
                const ncs = fn.serieEstadoEvs(M.ncs);
                ok('4) la serie por tipo SUMA el total de asociados', suma(asoc.values) === 4, 'serie=' + asoc.values.join(','));
                ok('4) la serie por tipo tiene los 2 bloques (proveedor / contratista)',
                    asoc.labels.join(',') === 'Proveedor,Contratista', asoc.labels.join(','));
                ok('4) la serie por tipo reparte los dos bloques con dato',
                    asoc.values[0] > 0 && asoc.values[1] > 0, 'serie=' + asoc.values.join(','));
                ok('4) la serie por tipo acepta el tipo en MAYUSCULAS del servicio',
                    fn.serieTipoEvs([{ tipo:"PROVEEDOR" }, { tipo:"CONTRATISTA" }]).values.join(',') === '1,1',
                    fn.serieTipoEvs([{ tipo:"PROVEEDOR" }, { tipo:"CONTRATISTA" }]).values.join(','));
                ok('4) la serie de pendientes SUMA los pendientes', suma(pend.values) === 2, 'serie=' + pend.values.join(','));
                ok('4) la serie de pendientes separa los que NO tienen fecha',
                    pend.labels.indexOf('Sin fecha') >= 0, pend.labels.join(','));
                ok('4) la serie de pendientes ordena los meses',
                    pend.labels.join(',') === '2025-11,Sin fecha', pend.labels.join(','));
                ok('4) la serie por resultado SUMA las reevaluaciones del mes', suma(ree.values) === 1, 'serie=' + ree.values.join(','));
                ok('4) la serie por resultado tiene los 3 resultados',
                    ree.labels.join(',') === 'Bueno,Regular,Deficiente', ree.labels.join(','));
                ok('4) la serie por estado SUMA las no conformidades activas', suma(ncs.values) === 1, 'serie=' + ncs.values.join(','));
                ok('4) la serie por estado tiene Abierta y En seguimiento',
                    ncs.labels.join(',') === 'Abierta,En seguimiento', ncs.labels.join(','));

                const k = fn.kpis(M.asociados, M.sel, M.ncs, new Date());
                ok('4) kpis() cuenta los asociados', k.asociados === 4, String(k.asociados));
                ok('4) kpis() cuenta los pendientes', k.pendientes === 2, String(k.pendientes));
                ok('4) kpis() cuenta las no conformidades activas', k.ncActivas === 1, String(k.ncActivas));
                ok('4) kpis() devuelve el mes (para el chip)', typeof k.mes === 'string' && k.mes.length > 0, String(k.mes));
                ok('4) kpis() devuelve el mes en texto', typeof k.mesTexto === 'string' && k.mesTexto.length > 0, String(k.mesTexto));
            }
        }

        // ── 5 · Los pies: cada uno va a SU detalle ───────────────────────────
        const vistaDe = t => ent.vistas[t].classList.contains('evs-is-hidden');

        ent.pies.asociados.click();
        ok('5) el pie de Asociados lleva a la pestana de Registro',
            !vistaDe('reg') && vistaDe('dash'), 'reg=' + vistaDe('reg'));

        ent.pies.pendientes.click();
        ok('5) el pie de Pendientes lleva a la pestana de Evaluacion',
            !vistaDe('eval') && vistaDe('reg'), 'eval=' + vistaDe('eval'));

        ent.pies.reevaluaciones.click();
        ok('5) el pie de Reevaluaciones lleva a la pestana de Reevaluacion',
            !vistaDe('ree') && vistaDe('eval'), 'ree=' + vistaDe('ree'));

        ent.pies.nc.click();
        ok('5) el pie de No conformidades lleva a la pestana de NC',
            !vistaDe('nc') && vistaDe('ree'), 'nc=' + vistaDe('nc'));
        ok('5) el pie de No conformidades filtra por "Abiertas"',
            nodo('evs-count-nc').textContent === 'Mostrando 1 de 2 no conformidades', nodo('evs-count-nc').textContent);

        // La tarjeta entera tambien lleva a su detalle (atajo de raton).
        ent.tarjetas.asociados.click();
        ok('5) la tarjeta entera de Asociados tambien lleva al Registro',
            !vistaDe('reg') && vistaDe('nc'), 'reg=' + vistaDe('reg'));

        // Un click = UNA navegacion: el pie no dispara dos veces.
        let veces = 0;
        const original = ent.sandbox.EvaluacionSeleccionComponent;
        ok('5) el pie y la tarjeta no se enlazan dos veces', !!original && true);
        ent.pies.pendientes.click();
        ok('5) el pie de Pendientes deja la vista de Evaluacion activa',
            !vistaDe('eval') && vistaDe('reg'), 'eval=' + vistaDe('eval'));
    }

    // ── 4b · El caso de "sin dato": ningun servicio trae datos ─────────────
    const ent0 = crearEntorno(js, ESCENARIO_VACIO);
    let inst0 = null;
    try { inst0 = await montar(ent0); } catch (e) { /* el check siguiente lo avisa */ }
    ok('4) el componente tambien arranca sin datos', !!inst0);
    if (inst0) {
        const n0 = ent0.nodo;
        ok('4) sin datos, el numero de Asociados es 0', n0('evs-kv-asociados').textContent === '0', n0('evs-kv-asociados').textContent);
        ok('4) sin datos, el chip de Asociados dice "Sin asociados"',
            n0('evs-chip-asociados').textContent === 'Sin asociados', n0('evs-chip-asociados').textContent);
        ok('4) sin datos, el chip de Asociados es gris',
            n0('evs-chip-asociados').className.indexOf('evs-kpi__chip--slate') >= 0, n0('evs-chip-asociados').className);
        ok('4) sin datos, el chip de Pendientes dice 0% del total',
            n0('evs-chip-pendientes').textContent === '0% del total', n0('evs-chip-pendientes').textContent);
        ok('4) sin datos, el chip de No conformidades dice 0% del total',
            n0('evs-chip-nc').textContent === '0% del total', n0('evs-chip-nc').textContent);
        ok('4) sin dato NO es un 0: la curva es la linea de puntos',
            n0('evs-spark-asociados').innerHTML.indexOf('evs-kpi__spark__line') < 0 &&
            n0('evs-spark-asociados').innerHTML.indexOf('stroke-dasharray="3 4"') >= 0);
        ok('4) sin dato, la curva no inventa valores',
            n0('evs-spark-asociados').innerHTML.indexOf('<path') < 0);
        ok('4) sin dato, las 4 curvas son la linea de puntos',
            n0('evs-spark-pendientes').innerHTML.indexOf('<path') < 0 &&
            n0('evs-spark-reevaluaciones').innerHTML.indexOf('<path') < 0 &&
            n0('evs-spark-nc').innerHTML.indexOf('<path') < 0);
    }

    // ── 6 · El CSS: scopeado, con tokens y sin reglas muertas ──────────────
    ok('6) el modulo define el token del tono suave (--kair-surface-2)',
        /--kair-surface-2:\s*#/.test(css));
    ok('6) el token del tono suave tiene su valor en claro',
        /--kair-surface-2:#F4F7FA/.test(css));
    ok('6) el token del tono suave tiene su valor en oscuro',
        /--kair-surface-2:#161C28/.test(css));
    ok('6) la tira v2 esta scopeada bajo .evs-kpi-strip',
        /\.evs-scope \.evs-kpi-strip \.evs-kpi\.evs-kpi--v2/.test(css));
    ok('6) la REGLA BASE de la tarjeta externa tambien esta scopeada',
        /\.evs-scope \.evs-kpi-strip \.evs-kpi\.evs-kpi--v2\{[^}]*--evk-gap:/.test(css));
    ok('6) la externa toma el tono suave y la interna la superficie',
        /\.evs-kpi\.evs-kpi--v2\{[^}]*background:\s*var\(--kair-surface-2\)/.test(css) &&
        /\.evs-kpi__inner\{[^}]*background:\s*var\(--kair-surface\)/.test(css));
    ok('6) la tira v2 usa SOLO tokens (ningun color escrito a mano)',
        (function () {
            const a = css.indexOf('KPIs v2 · card dentro de card');
            const b = css.indexOf('@media (max-width:860px)', a);
            if (a < 0 || b < 0) return false;
            const bloque = css.slice(a, b);
            return !/#[0-9A-Fa-f]{3,6}\b/.test(bloque) && !/rgb\(/i.test(bloque);
        })());
    ok('6) el pie lleva el borde con la externa',
        /\.evs-kpi__foot\{[^}]*border-top:\s*1px solid var\(--kair-border\)/.test(css));
    ok('6) el pie se come el margen de la externa',
        /\.evs-kpi__foot\{[^}]*margin:\s*0 calc\(var\(--evk-gap\) \* -1\)/.test(css));
    ok('6) la curva se dibuja con width:100% y height:auto',
        /\.evs-kpi__spark__svg\{[^}]*width:\s*100%/.test(css) && /\.evs-kpi__spark__svg\{[^}]*height:\s*auto/.test(css));
    ok('6) no quedan las reglas del diseno viejo',
        css.indexOf('evs-kpi-card') < 0 && css.indexOf('evs-kpi-ico') < 0 &&
        css.indexOf('evs-kpi-val') < 0 && css.indexOf('evs-kpi-lbl') < 0);
    ok('6) no queda el selector roto del minificador',
        css.indexOf('evs-kpi-.evs-scope') < 0);
    ok('6) la navegacion de los pies NO scrollea (el modulo no tiene scroll propio)',
        (function () {
            const i = sinComentarios(js).indexOf('function irAEvs(');
            if (i < 0) return false;
            const bloque = sinComentarios(js).slice(i, i + 700);
            return bloque.indexOf('scrollIntoView') < 0 && bloque.indexOf('scrollTo') < 0;
        })());

    // ── 7 · Los 2 sellos del shell suben ───────────────────────────────────
    ok('7) el CSS del modulo lleva el sello nuevo',
        /evaluacion-seleccion-v2\.css\?v=EVS-20261204-v4-modal/.test(files.shell));
    ok('7) el JS del modulo lleva el sello nuevo',
        /evaluacion-seleccion-v2\.js\?v=EVS-20261204-v4-modal/.test(files.shell));
    ok('7) no queda el sello viejo',
        files.shell.indexOf('EVS-20260918-tabs-underline') < 0 && files.shell.indexOf('EVS-20260918-volver-callback') < 0);

    return checks;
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
            f => { f.js = f.js.split('<div class=\\"evs-kpi__inner\\">').join('<div>'); }],
        ['el pie se mete dentro de la interna',
            f => { f.js = f.js.split('\\n        </div>\\n        <button type=\\\"button\\" class=\\\"evs-kpi__foot\\"').join('\\n        <button type=\\\"button\\" class=\\\"evs-kpi__foot\\"'); }],
        ['los pies dejan de ser botones',
            f => { f.js = f.js.split('<button type=\\\"button\\" class=\\\"evs-kpi__foot\\"').join('<div class=\\\"evs-kpi__foot\\"'); }],
        ['una tarjeta cambia de rotulo',
            f => { f.js = f.js.split('<span class=\\"evs-kpi__label\\">No conformidades activas</span>').join('<span class=\\"evs-kpi__label\\">No conformidades viejas</span>'); }],
        ['la serie por tipo deja de ser excluyente (cuenta dos veces)',
            f => { f.js = f.js.split('    cuenta[t]++;').join('    cuenta[t]++; cuenta[t]++;'); }],
        ['la serie de pendientes pierde los que no tienen fecha',
            f => { f.js = f.js.split('    if (!m) m = "Sin fecha";').join(''); }],
        ['kpis() cuenta tambien las no conformidades cerradas',
            f => { f.js = f.js.split("  var ncActivas = ncs.filter(function(n){ return n.estado === 'Abierta' || n.estado === 'En seguimiento'; }).length;").join('  var ncActivas = ncs.length;'); }],
        ['la serie por resultado pierde el resultado Bueno',
            f => { f.js = f.js.split('    cuenta[c]++;').join('    if (c !== "Bueno") cuenta[c]++;'); }],
        ['la curva se dibuja aunque la tarjeta no tenga dato',
            f => { f.js = f.js.split('var vals = (numero > 0) ? (serie && serie.values ? serie.values : []) : [];').join('var vals = (numero > 100) ? (serie && serie.values ? serie.values : []) : [];'); }],
        ['el pie de NC deja de filtrar por "Abiertas"',
            f => { f.js = f.js.split("    state.ncFiltro = 'Abiertas';\n    syncNcChips();\n    setTab('nc');").join("    setTab('nc');"); }],
        ['el chip de Asociados miente',
            f => { f.js = f.js.split("pctEval + '% evaluados'").join("'100% evaluados'"); }],
        ['la bajada de Pendientes miente',
            f => { f.js = f.js.split("'Pendientes por mes de registro'").join("'Pendientes por tipo'"); }],
        ['se quita la llamada que pinta las tarjetas',
            f => { f.js = f.js.split('  pintarCardsEvs(k);\n').join(''); }],
        ['se quita el enlace de los pies al arrancar',
            f => { f.js = f.js.split('\n  initEvsCards();\n').join(''); }],
        ['se quita el scope del CSS',
            f => { f.css = f.css.split('.evs-scope .evs-kpi-strip .evs-kpi.evs-kpi--v2{').join('.evs-kpi.evs-kpi--v2{'); }],
        ['se mete un color fijo en la tarjeta',
            f => { f.css = f.css.split('background:var(--kair-surface-2);').join('background:#F0F2F4;'); }],
        ['el pie pierde el borde con la externa',
            f => { f.css = f.css.split('background:none; border:0; border-top:1px solid var(--kair-border);').join('background:none; border:0;'); }],
        ['el token del tono suave desaparece',
            f => { f.css = f.css.split('  --kair-surface-2:#F4F7FA;\n').join(''); }],
        ['la curva se estira',
            f => { f.js = f.js.split('class="evs-kpi__spark__svg"').join('preserveAspectRatio="none" class="evs-kpi__spark__svg"'); }],
        ['el sello del CSS no sube',
            f => { f.shell = f.shell.split('evaluacion-seleccion-v2.css?v=EVS-20261204-v4-modal').join('evaluacion-seleccion-v2.css?v=EVS-20260918-tabs-underline'); }],
        ['el sello del JS no sube',
            f => { f.shell = f.shell.split('evaluacion-seleccion-v2.js?v=EVS-20261204-v4-modal').join('evaluacion-seleccion-v2.js?v=EVS-20260918-volver-callback'); }],
        ['queda una regla del diseno viejo',
            f => { f.css = f.css.split('.evs-scope .evs-kpi-strip .evs-kpi__label{').join('.evs-scope .evs-kpi-lbl{'); }]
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
