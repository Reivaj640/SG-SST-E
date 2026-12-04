// test-evaluaciones-medicas-cards-v2.js
// Las 4 tarjetas del submódulo 3.1.4 "Evaluaciones médicas" deben seguir el
// diseño "card dentro de card" (el mismo de 📦1113-📦1130): la EXTERNA toma el
// tono suave y envuelve a la INTERNA (clara), que lleva rótulo, valor + chip,
// bajada y curva. El pie vive en la externa, FUERA de la interna, y es el
// BOTÓN (la tarjeta sigue siendo clicable como atajo de ratón).
//
// -- Por qué este test existe --
// La ronda del 28-nov-2026 llevó el diseño al submódulo 3.1.4. Lo que cambia:
//   1. Las 4 tarjetas dejan de ser planas (icono + número + rótulo) y pasan a
//      ser card dentro de card, con chip, bajada y curva.
//   2. Las 3 tarjetas de estado SE REPARTEN: Total = Aptos y vigentes +
//      Requieren atención + Vencidos o no aptos. Antes un certificado "por
//      vencer" contaba en los dos primeros y la suma de los 3 no daba el total.
//      Decisión del owner en esta ronda.
//   3. Cada curva es un desglose DISTINTO que SUMA el número de SU tarjeta
//      (trampa 254): Total → por tipo · Aptos y vigentes → por mes de
//      vencimiento · Requieren atención → por concepto · Vencidos/no aptos →
//      por área.
//   4. "Sin dato" NO es un 0: sin desglose la curva dibuja la línea de puntos.
//   5. Los pies filtran EXACTAMENTE lo que cuenta su tarjeta, así que el filtro
//      necesita 2 grupos NUEVOS: 'requieren-atencion' y 'vencidos-o-no-apto'
//      (trampa 259: el filtro que un pie necesita tiene que existir).
//   6. Un click = una navegación: el pie detiene la propagación.
//
// Qué comprueba, por CONTENIDO (nunca por número de línea) y con el componente
// REAL ejecutado en un vm (no mirando el texto):
//   1. La anatomía v2 de las 4 tarjetas y el pie FUERA de la interna.
//   2. Los 4 números, el reparto, los chips, las bajadas y las curvas.
//   3. Que cada curva dibujada sea la serie esperada (y sume su tarjeta).
//   4. Que cada pie filtre exactamente lo de su tarjeta.
//   5. El CSS scopeado, con tokens y sin inventar colores.
//   6. Mordidas: el test se cae cuando se rompe el diseño a propósito.
//
// Uso: node main/test-evaluaciones-medicas-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const DIR = path.join(RAIZ, 'modules', 'gestion-salud', 'evaluaciones-medicas');
const ORIGINAL = {
    js: fs.readFileSync(path.join(DIR, 'evaluaciones-medicas-v2.js'), 'utf8'),
    css: fs.readFileSync(path.join(DIR, 'evaluaciones-medicas-v2.css'), 'utf8'),
    shell: fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8')
};

const SELLO = 'EMO-20261204-v12-empresa-trabajador';

// -- Los catálogos (los del módulo, para recalcular lo esperado) --------------
const TIPOS = ['Preingreso', 'Periódico', 'Cambio de Ocupación', 'Post-Incapacidad',
    'Retorno al Trabajo', 'Retiro', 'Seguimiento'];
const CONCEPTOS_DB = ['APTO', 'APTO CON RECOMENDACIONES', 'APLAZADO', 'NO APTO'];
const DIAS_POR_VENCER = 30;

// -- El registro de muestra ----------------------------------------------------
// Filas CRUDAS como las devuelve el puente: el `concepto` va en MAYÚSCULAS y
// el módulo lo traduce. Se armaron para que caigan en los 3 grupos.
function iso(dias) {
    const d = new Date();
    d.setDate(d.getDate() + dias);
    const mm = String(d.getMonth() + 1); const dd = String(d.getDate());
    return d.getFullYear() + '-' + (mm.length < 2 ? '0' + mm : mm) + '-' + (dd.length < 2 ? '0' + dd : dd);
}
function FILAS() {
    return [
        { id: 'c1', trabajador: 'Ana Restrepo', cedula: '10101010', cargo: 'Operaria', area: 'Producción', tipo: 'Periódico', ips: 'IPS Norte', fechaExamen: iso(-40), vencimiento: iso(200), concepto: 'APTO' },
        { id: 'c2', trabajador: 'Luis Castro', cedula: '20202020', cargo: 'Supervisor', area: 'Producción', tipo: 'Periódico', ips: 'IPS Norte', fechaExamen: iso(-60), vencimiento: iso(100), concepto: 'APTO' },
        { id: 'c3', trabajador: 'Sara Gómez', cedula: '30303030', cargo: 'Auxiliar', area: 'Bodega', tipo: 'Preingreso', ips: 'IPS Sur', fechaExamen: iso(-10), vencimiento: '', concepto: 'APTO' },
        { id: 'c4', trabajador: 'Julián Ortiz', cedula: '40404040', cargo: 'Operario', area: 'Mantenimiento', tipo: 'Periódico', ips: 'IPS Norte', fechaExamen: iso(-50), vencimiento: iso(20), concepto: 'APTO CON RECOMENDACIONES' },
        { id: 'c5', trabajador: 'Mateo Ríos', cedula: '50505050', cargo: 'Técnico', area: 'Mantenimiento', tipo: 'Periódico', ips: 'IPS Centro', fechaExamen: iso(-30), vencimiento: iso(400), concepto: 'APLAZADO' },
        { id: 'c6', trabajador: 'Valeria Paz', cedula: '60606060', cargo: 'Operaria', area: 'Producción', tipo: 'Periódico', ips: 'IPS Sur', fechaExamen: iso(-70), vencimiento: iso(50), concepto: 'NO APTO' },
        { id: 'c7', trabajador: 'Diego Salas', cedula: '70707070', cargo: 'Conductor', area: 'Bodega', tipo: 'Periódico', ips: 'IPS Centro', fechaExamen: iso(-400), vencimiento: iso(-10), concepto: 'APTO' },
        { id: 'c8', trabajador: 'Camila Hoyos', cedula: '80808080', cargo: 'Auxiliar', area: 'Bodega', tipo: 'Cambio de Ocupación', ips: 'IPS Sur', fechaExamen: iso(-15), vencimiento: '', concepto: 'APTO' },
        { id: 'c9', trabajador: 'Nicolás Vega', cedula: '90909090', cargo: 'Operario', area: 'Producción', tipo: 'Periódico', ips: 'IPS Norte', fechaExamen: iso(-20), vencimiento: iso(15), concepto: 'APTO CON RECOMENDACIONES' },
        { id: 'c10', trabajador: 'Sofía Lara', cedula: '10101011', cargo: 'Analista', area: 'Administración', tipo: 'Seguimiento', ips: 'IPS Centro', fechaExamen: iso(-25), vencimiento: iso(500), concepto: 'APTO' }
    ];
}

// -- Lo esperado (se RECALCULA aquí, no se lee del código) --------------------
function diasPara(fecha) {
    if (!fecha) return null;
    const f = new Date(fecha + 'T00:00:00');
    const h = new Date(iso(0) + 'T00:00:00');
    if (isNaN(f.getTime())) return null;
    return Math.round((f - h) / 86400000);
}
function estadoDe(f) {
    if (f.concepto === 'NO APTO') return 'no-apto';
    if (f.concepto === 'APLAZADO') return 'aplazado';
    if (!f.vencimiento) return 'sin-vencimiento';
    const d = diasPara(f.vencimiento);
    if (d === null) return 'sin-vencimiento';
    if (d < 0) return 'vencido';
    if (d <= DIAS_POR_VENCER) return 'por-vencer';
    return 'vigente';
}
const GRUPOS = {
    total: null,
    vigente: ['vigente', 'sin-vencimiento'],
    atencion: ['por-vencer', 'aplazado'],
    criticos: ['vencido', 'no-apto']
};
function delGrupo(filas, grupo) {
    if (!GRUPOS[grupo]) return filas.slice();
    return filas.filter(f => GRUPOS[grupo].indexOf(estadoDe(f)) >= 0);
}
function expTipo(filas) {
    const cuenta = {};
    filas.forEach(f => { cuenta[f.tipo] = (cuenta[f.tipo] || 0) + 1; });
    const labels = [], values = [];
    TIPOS.forEach(t => {
        if (cuenta[t]) { labels.push(t); values.push(cuenta[t]); delete cuenta[t]; }
    });
    Object.keys(cuenta).sort().forEach(k => { labels.push(k); values.push(cuenta[k]); });
    return values;
}
function expVencimiento(filas) {
    const hoy = new Date();
    const y0 = hoy.getFullYear(), m0 = hoy.getMonth();
    const claves = [], cuenta = {};
    for (let i = 0; i < 12; i++) {
        const mm = m0 + i;
        const k = (y0 + Math.floor(mm / 12)) + '-' + ('0' + (mm % 12 + 1)).slice(-2);
        claves.push(k); cuenta[k] = 0;
    }
    let sinVencimiento = 0, masAdelante = 0;
    filas.forEach(f => {
        const v = String(f.vencimiento || '').trim();
        const k = v.length >= 7 ? v.slice(0, 7) : '';
        if (k && cuenta.hasOwnProperty(k)) { cuenta[k]++; return; }
        if (!k) { sinVencimiento++; return; }
        masAdelante++;
    });
    const values = claves.map(k => cuenta[k]);
    if (sinVencimiento) values.push(sinVencimiento);
    if (masAdelante) values.push(masAdelante);
    return values;
}
function expConcepto(filas) {
    const cuenta = {};
    filas.forEach(f => { cuenta[f.concepto] = (cuenta[f.concepto] || 0) + 1; });
    const values = [];
    CONCEPTOS_DB.forEach(db => {
        if (cuenta[db]) { values.push(cuenta[db]); delete cuenta[db]; }
    });
    Object.keys(cuenta).sort().forEach(k => values.push(cuenta[k]));
    return values;
}
function expArea(filas) {
    const cuenta = {};
    filas.forEach(f => {
        const k = (f.area && String(f.area).trim()) ? String(f.area).trim() : 'Sin área';
        cuenta[k] = (cuenta[k] || 0) + 1;
    });
    const claves = Object.keys(cuenta).sort((a, b) => (cuenta[b] - cuenta[a]) || a.localeCompare(b));
    const MAX = 8;
    const values = claves.slice(0, MAX).map(k => cuenta[k]);
    if (claves.length > MAX) values.push(claves.slice(MAX).reduce((s, k) => s + cuenta[k], 0));
    return values;
}
// La serie esperada de cada tarjeta (4 dimensiones DISTINTAS).
function serieEsperada(clave, filas) {
    if (clave === 'total') return expTipo(filas);
    if (clave === 'vigente') return expVencimiento(delGrupo(filas, 'vigente'));
    if (clave === 'atencion') return expConcepto(delGrupo(filas, 'atencion'));
    return expArea(delGrupo(filas, 'criticos'));
}

// -- El DOM simulado -----------------------------------------------------------
// Un DOM chico pero REAL: parsea el HTML que inyecta el módulo y resuelve los
// selectores que usa (id, clase, atributo, descendencia y coma).

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
    'link', 'meta', 'param', 'source', 'track', 'wbr']);

function desescapar(t) {
    return String(t)
        .replace(/&rarr;/g, '→').replace(/&larr;/g, '←')
        .replace(/&mdash;/g, '—').replace(/&ndash;/g, '–')
        .replace(/&laquo;/g, '«').replace(/&raquo;/g, '»')
        .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&');
}
function leerAtributos(txt) {
    const attrs = {};
    const re = /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
    let m;
    while ((m = re.exec(txt)) !== null) {
        const v = (m[2] !== undefined) ? m[2] : (m[3] !== undefined) ? m[3] : (m[4] !== undefined ? m[4] : '');
        attrs[m[1]] = desescapar(v);
    }
    return attrs;
}
function serializar(n) {
    if (n.tipo === 'texto') return n.texto;
    const tag = n.tagName.toLowerCase();
    const attrs = Object.keys(n.attrs).map(k => ' ' + k + '="' + String(n.attrs[k]).replace(/"/g, '&quot;') + '"').join('');
    if (VOID.has(tag)) return '<' + tag + attrs + '>';
    return '<' + tag + attrs + '>' + n.childNodes.map(serializar).join('') + '</' + tag + '>';
}

class Nodo {
    constructor(tag, attrs) {
        this.tipo = 'elemento';
        this.tagName = String(tag).toUpperCase();
        this.attrs = attrs || {};
        this.childNodes = [];
        this.parentNode = null;
        this.style = { cssText: '', display: '' };
        this.value = '';
        this.disabled = false;
        this.hidden = false;
        this._listeners = {};
        this._escrituras = 0;
        this.scrollHeight = 0;
        this.clientHeight = 0;
    }
    get className() { return this.attrs['class'] || ''; }
    set className(v) { this.attrs['class'] = String(v); }
    get classList() {
        const n = this;
        const lista = () => String(n.className).split(/\s+/).filter(Boolean);
        return {
            add: function () {
                const l = lista();
                for (let i = 0; i < arguments.length; i++) if (l.indexOf(arguments[i]) < 0) l.push(arguments[i]);
                n.className = l.join(' ');
            },
            remove: function () {
                const l = lista();
                for (let i = 0; i < arguments.length; i++) {
                    const j = l.indexOf(arguments[i]);
                    if (j >= 0) l.splice(j, 1);
                }
                n.className = l.join(' ');
            },
            contains: function (c) { return lista().indexOf(c) >= 0; },
            toggle: function (c, f) {
                const tiene = lista().indexOf(c) >= 0;
                const doit = (f === undefined) ? !tiene : !!f;
                if (doit) this.add(c); else this.remove(c);
                return doit;
            }
        };
    }
    getAttribute(k) { return (k in this.attrs) ? this.attrs[k] : null; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    hasAttribute(k) { return k in this.attrs; }
    removeAttribute(k) { delete this.attrs[k]; }
    get parentElement() { return (this.parentNode && this.parentNode.tipo === 'elemento') ? this.parentNode : null; }
    get children() { return this.childNodes.filter(c => c.tipo === 'elemento'); }
    set innerHTML(v) {
        this._escrituras++;
        const hijos = parsear(String(v));
        this.childNodes = hijos;
        this.childNodes.forEach(c => { if (c.tipo === 'elemento') c.parentNode = this; });
    }
    get innerHTML() { return this.childNodes.map(serializar).join(''); }
    get textContent() {
        return this.childNodes.map(c => (c.tipo === 'texto') ? c.texto : c.textContent).join('');
    }
    set textContent(v) { this.childNodes = [{ tipo: 'texto', texto: String(v) }]; }
    appendChild(n) {
        // MOVER el nodo (como el DOM real): si ya estaba en otro padre, sale de ahi.
        if (n.parentNode && n.parentNode.childNodes) {
            const i = n.parentNode.childNodes.indexOf(n);
            if (i >= 0) n.parentNode.childNodes.splice(i, 1);
        }
        n.parentNode = this; this.childNodes.push(n); return n;
    }
    removeChild(n) {
        const i = this.childNodes.indexOf(n);
        if (i >= 0) this.childNodes.splice(i, 1);
        n.parentNode = null;
    }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); }
    removeEventListener(t, fn) {
        const l = this._listeners[t]; if (!l) return;
        const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1);
    }
    /* Un click sube por los ancestros (como en el navegador). El `stopPropagation`
       corta el recorrido: por eso el pie del módulo puede frenar la navegación
       duplicada. */
    click() {
        const ev = { target: this, stopPropagation: function () { ev.__stop = true; } };
        let n = this;
        while (n) {
            (n._listeners.click || []).slice().forEach(fn => fn.call(n, ev));
            if (ev.__stop) break;
            n = n.parentNode;
        }
        return ev;
    }
    querySelector(sel) { const r = this.querySelectorAll(sel); return r.length ? r[0] : null; }
    querySelectorAll(sel) {
        const grupos = partirSelector(sel);
        const out = [];
        const recorrer = (nodo) => {
            for (const c of nodo.childNodes) {
                if (c.tipo !== 'elemento') continue;
                if (cumpleSelector(c, grupos)) out.push(c);
                recorrer(c);
            }
        };
        recorrer(this);
        return out;
    }
    closest(sel) {
        const grupos = partirSelector(sel);
        let n = this;
        while (n && n.tipo === 'elemento') {
            if (cumpleSelector(n, grupos)) return n;
            n = n.parentNode;
        }
        return null;
    }
    getBoundingClientRect() { return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
    scrollTo(opts) { this.scrolls = (this.scrolls || 0) + 1; this._scrollOpts = opts; }
    scrollIntoView() { this.scrollIntoViewCalls = (this.scrollIntoViewCalls || 0) + 1; }
    focus() {}
    get id() { return this.attrs['id'] || ''; }
    set id(v) { this.attrs['id'] = String(v); }
}

function partirCompuesto(txt) {
    const c = { tag: null, id: null, clases: [], attrs: [] };
    const re = /([#.]?[\w-]+)|(\[[^\]]+\])/g;
    let m;
    while ((m = re.exec(txt)) !== null) {
        const t = m[0];
        if (t[0] === '#') c.id = t.slice(1);
        else if (t[0] === '.') c.clases.push(t.slice(1));
        else if (t[0] === '[') {
            const dentro = t.slice(1, -1);
            const p = dentro.indexOf('=');
            if (p < 0) c.attrs.push([dentro.trim(), null]);
            else {
                let v = dentro.slice(p + 1).trim();
                if ((v[0] === '"' && v[v.length - 1] === '"') || (v[0] === "'" && v[v.length - 1] === "'")) v = v.slice(1, -1);
                c.attrs.push([dentro.slice(0, p).trim(), v]);
            }
        } else if (t !== '*') c.tag = t.toLowerCase();
    }
    return c;
}
function cumpleCompuesto(nodo, c) {
    if (!nodo || nodo.tipo !== 'elemento') return false;
    if (c.tag && nodo.tagName.toLowerCase() !== c.tag) return false;
    if (c.id && nodo.getAttribute('id') !== c.id) return false;
    for (const cl of c.clases) if (!nodo.classList.contains(cl)) return false;
    for (const par of c.attrs) {
        if (!nodo.hasAttribute(par[0])) return false;
        if (par[1] !== null && String(nodo.getAttribute(par[0])) !== par[1]) return false;
    }
    return true;
}
function partirSelector(sel) {
    return String(sel).split(',')
        .map(g => g.trim().split(/\s+/).filter(Boolean))
        .filter(cadena => cadena.length)
        .map(cadena => cadena.map(partirCompuesto));
}
function cumpleCadena(nodo, cadena) {
    if (!cumpleCompuesto(nodo, cadena[cadena.length - 1])) return false;
    let i = cadena.length - 2;
    let n = nodo.parentNode;
    while (i >= 0) {
        let encontrado = false;
        while (n) {
            if (n.tipo === 'elemento' && cumpleCompuesto(n, cadena[i])) { encontrado = true; n = n.parentNode; break; }
            n = n.parentNode;
        }
        if (!encontrado) return false;
        i--;
    }
    return true;
}
function cumpleSelector(nodo, grupos) {
    for (const cadena of grupos) if (cumpleCadena(nodo, cadena)) return true;
    return false;
}
function parsear(html) {
    const raiz = [];
    const pila = [{ children: raiz, node: null }];
    const re = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+)/g;
    let m;
    while ((m = re.exec(html)) !== null) {
        if (m[0].indexOf('<!--') === 0) continue;
        if (m[1]) {
            for (let i = pila.length - 1; i > 0; i--) {
                if (pila[i].tag === m[1].toLowerCase()) { pila.length = i; break; }
            }
            continue;
        }
        if (m[2]) {
            const tag = m[2].toLowerCase();
            const nodo = new Nodo(tag, leerAtributos(m[3] || ''));
            const frame = pila[pila.length - 1];
            frame.children.push(nodo);
            nodo.parentNode = frame.node;
            if (!VOID.has(tag) && m[4] !== '/') pila.push({ children: nodo.childNodes, node: nodo, tag: tag });
            continue;
        }
        const txt = m[5];
        if (txt && txt.trim() !== '') {
            pila[pila.length - 1].children.push({ tipo: 'texto', texto: desescapar(txt) });
        }
    }
    return raiz;
}
function crearDocumento() {
    const doc = new Nodo('#document');
    const head = new Nodo('head');
    const body = new Nodo('body');
    head.parentNode = doc; body.parentNode = doc;
    doc.childNodes.push(head, body);
    doc.head = head; doc.body = body;
    doc.createElement = function (tag) { return new Nodo(tag); };
    doc.getElementById = function (id) {
        let res = null;
        const recorrer = (n) => {
            for (const c of n.childNodes) {
                if (c.tipo !== 'elemento') continue;
                if (c.getAttribute('id') === id) { res = c; return; }
                recorrer(c);
                if (res) return;
            }
        };
        recorrer(this);
        return res;
    };
    return doc;
}

// -- El entorno (el componente REAL en un vm) --------------------------------
// OJO (trampa 261/263): el entorno GUARDA y EJECUTA el código que le pasan.
// Si no, la mordida no muerde nada y el test pasa sin comprobar.
function crearEntorno(js, filas) {
    const doc = crearDocumento();
    const container = new Nodo('div');
    container.id = 'contenedor';
    container.__scrollable = true;
    container.scrollHeight = 2400;
    container.clientHeight = 700;
    doc.body.appendChild(container);

    const sandbox = {
        console: { log: function () {}, warn: function () {}, error: function () {} },
        setTimeout: function (fn, ms) { return setTimeout(fn, Math.min(typeof ms === 'number' ? ms : 0, 5)); },
        clearTimeout: clearTimeout,
        Promise: Promise, Math: Math, Date: Date, JSON: JSON, Number: Number, String: String,
        Array: Array, Object: Object, Boolean: Boolean, RegExp: RegExp, Error: Error,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Map: Map, Set: Set,
        navigator: { userAgent: 'test', clipboard: null },
        getComputedStyle: function (n) { return { overflowY: (n && n.__scrollable) ? 'auto' : 'visible' }; },
        document: doc,
        electronAPI: {
            evaluacionesMedicas: {
                listar: function () {
                    return Promise.resolve({ success: true, data: filas.map(f => Object.assign({}, f)) });
                }
            },
            getDocumentFolders: function () { return Promise.resolve({ success: true, files: [] }); }
        },
        currentCompany: 'EMPRESA DEMO'
    };
    sandbox.window = sandbox;
    sandbox.window.currentCompany = 'EMPRESA DEMO';
    vm.createContext(sandbox);
    vm.runInContext(js, sandbox, { filename: 'evaluaciones-medicas-v2.js' });
    return { sandbox: sandbox, doc: doc, container: container };
}
async function montar(js, filas) {
    const ent = crearEntorno(js, filas);
    const comp = new ent.sandbox.window.EvaluacionesMedicasView(
        ent.container, 'EMPRESA DEMO', 'Gestión de la Salud', '3.1.4 Evaluaciones médicas', function () { });
    await comp.render();
    ent.comp = comp;
    return ent;
}

// -- Utilidades ---------------------------------------------------------------
// El código SIN comentarios: un check que busca una palabra no puede
// encontrarla en la frase que explica por qué no se usa.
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
// El texto plano de un fragmento de markup (sin tags).
function texto(fragmento) {
    return String(fragmento).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
// El pie vive FUERA de la interna: antes de él no puede quedar ningún <div>
// abierto de la interna (la profundidad tiene que ser 0).
function pieFueraDeLaInterna(markup, pie) {
    const iInner = markup.indexOf('<div class="emo-kair-kpi__inner">');
    if (iInner < 0) return false;
    const iPie = markup.indexOf(pie);
    if (iPie < 0) return false;
    let prof = 0;
    const re = /<div\b|<\/div>/g;
    re.lastIndex = iInner;
    let m;
    while ((m = re.exec(markup)) !== null) {
        if (m.index >= iPie) break;
        prof += (m[0] === '</div>') ? -1 : 1;
    }
    return prof === 0;
}
// Los selectores de un bloque (los @keyframes no cuentan: no son selectores).
function selectoresDe(bloque) {
    const sinKf = String(bloque).replace(/@keyframes[\s\S]*$/, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const sels = [];
    const re = /([^{}]+)\{/g;
    let m;
    while ((m = re.exec(sinKf)) !== null) sels.push(m[1].trim());
    return sels;
}
function finDeBloque(txt, desde) {
    let prof = 0;
    for (let i = desde; i < txt.length; i++) {
        if (txt[i] === '{') prof++;
        else if (txt[i] === '}') { prof--; if (prof === 0) return i + 1; }
    }
    return txt.length;
}
function regla(css, sel) {
    const i = css.indexOf(sel);
    if (i < 0) return '';
    const j = css.indexOf('{', i);
    if (j < 0) return '';
    return css.slice(i, finDeBloque(css, j));
}
// Los puntos de una curva SVG (los que se dibujan): el "M" y los puntos de
// control de cada curva cuadrática (el último es el punto final).
function puntosDeCurva(svg) {
    const m = /class="emo-kair-kpi__spark__line"[^>]*\sd="([^"]+)"/.exec(svg);
    if (!m) return null;
    const d = m[1];
    const puntos = [];
    const reM = /^M\s+(-?[\d.]+)\s+(-?[\d.]+)/.exec(d);
    if (reM) puntos.push({ x: parseFloat(reM[1]), y: parseFloat(reM[2]) });
    const reQ = /Q\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)/g;
    const qs = [];
    let mm;
    while ((mm = reQ.exec(d)) !== null) {
        qs.push({ cx: parseFloat(mm[1]), cy: parseFloat(mm[2]), ex: parseFloat(mm[3]), ey: parseFloat(mm[4]) });
    }
    for (let i = 0; i < qs.length - 1; i++) puntos.push({ x: qs[i].cx, y: qs[i].cy });
    if (qs.length) { const ultimo = qs[qs.length - 1]; puntos.push({ x: ultimo.ex, y: ultimo.ey }); }
    return puntos;
}
/* La curva dibujada tiene que ser la serie esperada. La svg mapea el valor al
   alto como y = 29 - (v/max)*24, así que (29 - y) es PROPORCIONAL al valor:
   con la escala conocida (24 / máximo esperado) se compara punto a punto. */
function curvaCoincide(puntos, esperados) {
    if (!puntos || !puntos.length) return false;
    if (puntos.length !== esperados.length) return false;
    const maxEsp = Math.max.apply(null, esperados);
    if (!(maxEsp > 0)) return false;
    const k = 24 / maxEsp;
    for (let i = 0; i < puntos.length; i++) {
        if (Math.abs((29 - puntos[i].y) - k * esperados[i]) > 0.08) return false;
    }
    return true;
}
function filasDe(html) {
    return (String(html).match(/<tr\b/g) || []).length;
}

// -- La corrida de checks (con el código que le pasen) -----------------------
async function correr(js, css, shell) {
    const rojos = [];
    let total = 0;
    function check(nombre, ok, extra) {
        total++;
        if (!ok) rojos.push(nombre + (extra ? ' → ' + extra : ''));
        return !!ok;
    }
    const jsSinComentarios = sinComentarios(js);

    /* ══════════ 1 · LA ANATOMÍA DE LAS 4 TARJETAS ══════════ */
    const ent = await montar(js, FILAS());
    const doc = ent.doc;
    const cards = doc.querySelectorAll('.emo-kair-kpi--v2');
    check('Anatomía: hay 4 tarjetas v2 (card dentro de card)',
        cards.length === 4, String(cards.length));
    check('Anatomía: la tarjeta externa es la que lleva el fondo y el pie',
        cards.length === 4 && cards.every(c => c.classList.contains('emo-kair-kpi')));
    check('Anatomía: cada tarjeta tiene su INTERNA (emo-kair-kpi__inner)',
        cards.length === 4 && cards.every(c => c.querySelector('.emo-kair-kpi__inner')));
    check('Anatomía: cada tarjeta tiene rótulo, valor, chip, bajada y curva',
        cards.length === 4 && cards.every(c =>
            c.querySelector('.emo-kair-kpi__label') &&
            c.querySelector('.emo-kair-kpi__value') &&
            c.querySelector('.emo-kair-kpi__chip') &&
            c.querySelector('.emo-kair-kpi__sub') &&
            c.querySelector('.emo-kair-kpi__spark')));
    check('Anatomía: el pie es un BOTÓN (la tarjeta es el atajo de ratón)',
        cards.length === 4 && cards.every(c => {
            const pie = c.querySelector('.emo-kair-kpi__foot');
            return pie && pie.tagName === 'BUTTON';
        }));
    check('Anatomía: el pie vive FUERA de la interna (en las 4 tarjetas)',
        cards.length === 4 && cards.every(c =>
            pieFueraDeLaInterna(c.innerHTML, 'emo-kair-kpi__foot')));
    check('Anatomía: la tarjeta NO es un botón (el pie sí lo es)',
        cards.length === 4 && cards.every(c => c.tagName === 'ARTICLE'));
    check('Anatomía: ya no queda la tarjeta PLANA (sin interna)',
        cards.length === 4 && doc.querySelectorAll('.emo-kair-kpi').length === 4);
    check('Anatomía: los ids del contrato siguen dentro de la interna',
        ['kpi-total', 'kpi-vigentes', 'kpi-atencion', 'kpi-criticos'].every(id => {
            const n = doc.getElementById(id);
            return n && n.closest('.emo-kair-kpi__inner') !== null;
        }));
    check('Anatomía: no se colaron ids nuevos (las piezas nuevas usan data-emo-*)',
        /data-emo-(chip|desc|spark|foot)/.test(jsSinComentarios) &&
        cards.every(c => !c.getAttribute('id')));

    /* ══════════ 2 · LOS 4 NÚMEROS Y EL REPARTO ══════════ */
    const filas = FILAS();
    const num = (id) => doc.getElementById(id).textContent;
    check('Números: Total certificados = ' + filas.length,
        num('kpi-total') === String(filas.length), num('kpi-total'));
    check('Números: Aptos y vigentes = ' + delGrupo(filas, 'vigente').length,
        num('kpi-vigentes') === String(delGrupo(filas, 'vigente').length), num('kpi-vigentes'));
    check('Números: Requieren atención = ' + delGrupo(filas, 'atencion').length,
        num('kpi-atencion') === String(delGrupo(filas, 'atencion').length), num('kpi-atencion'));
    check('Números: Vencidos o no aptos = ' + delGrupo(filas, 'criticos').length,
        num('kpi-criticos') === String(delGrupo(filas, 'criticos').length), num('kpi-criticos'));
    check('Reparto: Total = Aptos y vigentes + Requieren atención + Vencidos o no aptos',
        Number(num('kpi-total')) === Number(num('kpi-vigentes')) + Number(num('kpi-atencion')) + Number(num('kpi-criticos')),
        num('kpi-total') + ' vs ' + num('kpi-vigentes') + '+' + num('kpi-atencion') + '+' + num('kpi-criticos'));
    check('Reparto: ningún certificado cuenta en dos grupos a la vez',
        delGrupo(filas, 'vigente').length + delGrupo(filas, 'atencion').length + delGrupo(filas, 'criticos').length === filas.length);
    check('Reparto: el código reparte (no se traslapa: un "por vencer" NO es vigente)',
        /if \(e === 'vigente' \|\| e === 'sin-vencimiento'\) r\.vigentes\+\+;/.test(jsSinComentarios) &&
        /else if \(e === 'por-vencer'\) \{ r\.atencion\+\+; r\.porVencer\+\+; \}/.test(jsSinComentarios));

    /* ══════════ 3 · LOS CHIPS Y LAS BAJADAS ══════════ */
    const chip = (clave) => doc.querySelector('[data-emo-chip="' + clave + '"]');
    const periodicos = filas.filter(f => f.tipo === 'Periódico').length;
    check('Chip: el de Total dice cuántos son periódicos ("' + periodicos + ' periódicos")',
        chip('total').textContent === periodicos + ' periódicos', chip('total').textContent);
    check('Chip: el de Total usa el tono azul',
        chip('total').className.indexOf('emo-kair-kpi__chip--blue') >= 0, chip('total').className);
    check('Chip: Aptos y vigentes dice el % del total',
        chip('vigente').textContent === Math.round(delGrupo(filas, 'vigente').length / filas.length * 100) + '% del total',
        chip('vigente').textContent);
    check('Chip: Requieren atención dice el % del total',
        chip('atencion').textContent === Math.round(delGrupo(filas, 'atencion').length / filas.length * 100) + '% del total',
        chip('atencion').textContent);
    check('Chip: Vencidos o no aptos dice el % del total',
        chip('criticos').textContent === Math.round(delGrupo(filas, 'criticos').length / filas.length * 100) + '% del total',
        chip('criticos').textContent);
    check('Chip: los 3 grupos usan su tono (verde / ámbar / rojo)',
        chip('vigente').className.indexOf('--green') >= 0 &&
        chip('atencion').className.indexOf('--amber') >= 0 &&
        chip('criticos').className.indexOf('--red') >= 0);
    const bajada = (clave) => doc.querySelector('[data-emo-desc="' + clave + '"]').textContent;
    check('Bajada: Total → "Por tipo de evaluación"', bajada('total') === 'Por tipo de evaluación', bajada('total'));
    check('Bajada: Aptos y vigentes → "Por mes de vencimiento"', bajada('vigente') === 'Por mes de vencimiento', bajada('vigente'));
    check('Bajada: Requieren atención → "Por concepto de aptitud"', bajada('atencion') === 'Por concepto de aptitud', bajada('atencion'));
    check('Bajada: Vencidos o no aptos → "Por área"', bajada('criticos') === 'Por área', bajada('criticos'));

    /* ══════════ 4 · LAS CURVAS (cada una suma SU número) ══════════ */
    const CLARAVES = ['total', 'vigente', 'atencion', 'criticos'];
    CLARAVES.forEach(function (clave) {
        const svg = doc.querySelector('[data-emo-spark="' + clave + '"]').innerHTML;
        const esperados = serieEsperada(clave, filas);
        const sumaEsperada = esperados.reduce((s, v) => s + v, 0);
        const numero = Number(doc.getElementById('kpi-' + (clave === 'total' ? 'total' : (clave === 'vigente' ? 'vigentes' : (clave === 'atencion' ? 'atencion' : 'criticos')))).textContent);
        check('Curva: la serie de ' + clave + ' SUMA el número de su tarjeta',
            sumaEsperada === numero, sumaEsperada + ' vs ' + numero);
        const puntos = puntosDeCurva(svg);
        check('Curva: la de ' + clave + ' dibuja la serie esperada (' + esperados.length + ' puntos)',
            curvaCoincide(puntos, esperados),
            puntos ? puntos.length + ' puntos' : 'sin curva');
        check('Curva: la de ' + clave + ' es SVG nativo (viewBox + width:100%)',
            svg.indexOf('<svg viewBox="0 0 200 34"') >= 0);
        check('Curva: la de ' + clave + ' NO es un 0 inventado (tiene área y línea)',
            svg.indexOf('emo-kair-kpi__spark__line') >= 0 && svg.indexOf('emo-kair-kpi__spark__area') >= 0);
    });
    check('Curva: las 4 curvas son 4 dimensiones DISTINTAS',
        JSON.stringify(serieEsperada('total', filas)) !== JSON.stringify(serieEsperada('vigente', filas)) &&
        JSON.stringify(serieEsperada('atencion', filas)) !== JSON.stringify(serieEsperada('criticos', filas)));
    check('Curva: el mes de vencimiento se LEE del texto de la fecha (nunca new Date())',
        /iso\.slice\(0, 7\)/.test(jsSinComentarios) &&
        /clave = y \+ '-' \+ \('0' \+ \(m \+ 1\)\)\.slice\(-2\)/.test(jsSinComentarios));

    /* ══════════ 5 · LOS PIES ══════════ */
    const pie = (clave) => doc.querySelector('.emo-kair-kpi__foot[data-emo-foot="' + clave + '"]');
    const textoPie = (clave) => doc.querySelector('[data-emo-foot-text="' + clave + '"]').textContent;
    check('Pie: hay 4 pies', ['total', 'vigente', 'atencion', 'criticos'].every(k => !!pie(k)));
    check('Pie: el de Total dice "Ver los certificados"',
        textoPie('total') === 'Ver los certificados', textoPie('total'));
    check('Pie: el de Aptos y vigentes dice cuántos hay (con plural)',
        textoPie('vigente') === 'Ver los ' + delGrupo(filas, 'vigente').length + ' aptos y vigentes', textoPie('vigente'));
    check('Pie: el de Requieren atención dice cuántos hay (con plural)',
        textoPie('atencion') === 'Ver los ' + delGrupo(filas, 'atencion').length + ' que requieren atención', textoPie('atencion'));
    check('Pie: el de Vencidos o no aptos dice cuántos hay (con plural)',
        textoPie('criticos') === 'Ver los ' + delGrupo(filas, 'criticos').length + ' vencidos o no aptos', textoPie('criticos'));
    check('Pie: los 4 pies están habilitados (hay datos)',
        ['total', 'vigente', 'atencion', 'criticos'].every(k => pie(k).disabled === false));

    // Cada pie filtra EXACTAMENTE lo que cuenta su tarjeta (trampa 259).
    const ESPERA_FILTRO = {
        total: ['todos', filas.length],
        vigente: ['vigente', delGrupo(filas, 'vigente').length],
        atencion: ['requieren-atencion', delGrupo(filas, 'atencion').length],
        criticos: ['vencidos-o-no-apto', delGrupo(filas, 'criticos').length]
    };
    for (const clave of ['total', 'vigente', 'atencion', 'criticos']) {
        const sel = doc.querySelector('#f-estado');
        const tbody = doc.querySelector('#tbody-certificados');
        const antes = tbody._escrituras;
        pie(clave).click();
        const despues = tbody._escrituras;
        const esperado = ESPERA_FILTRO[clave];
        check('Pie: el de ' + clave + ' pone el filtro "' + esperado[0] + '"',
            sel.value === esperado[0], sel.value);
        check('Pie: el de ' + clave + ' deja EXACTAMENTE ' + esperado[1] + ' filas (las de su tarjeta)',
            doc.querySelector('#f-contador').textContent === esperado[1] + (esperado[1] === 1 ? ' certificado' : ' certificados'),
            doc.querySelector('#f-contador').textContent);
        check('Pie: el de ' + clave + ' trae a la pantalla de certificados',
            doc.querySelector('#screen-certificados').classList.contains('emo-is-active'));
        check('Pie: el de ' + clave + ' hace UNA sola navegación (un click = una)',
            despues - antes === 1, String(despues - antes));
        check('Pie: el de ' + clave + ' dibuja las filas de su tarjeta',
            filasDe(tbody.innerHTML) === Math.min(esperado[1], 8), String(filasDe(tbody.innerHTML)));
    }
    // Los 2 filtros de grupo tienen que EXISTIR (trampa 259).
    const opciones = doc.querySelector('#f-estado').innerHTML;
    check('Filtro: existe el grupo "requieren-atencion" (lo usa el pie de atención)',
        opciones.indexOf('value="requieren-atencion"') >= 0);
    check('Filtro: existe el grupo "vencidos-o-no-apto" (lo usa el pie de vencidos)',
        opciones.indexOf('value="vencidos-o-no-apto"') >= 0);
    check('Filtro: el filtro se arma en runtime con los 2 grupos',
        /<option value="requieren-atencion">/.test(jsSinComentarios) &&
        /<option value="vencidos-o-no-apto">/.test(jsSinComentarios));
    check('Filtro: la opción muerta "histórico" ya no está',
        opciones.indexOf('historico') < 0 && jsSinComentarios.indexOf('"historico"') < 0);
    check('Filtro: las opciones del select coinciden con las que el código filtra',
        /S\.estado === 'por-vencer'/.test(jsSinComentarios) &&
        /value="por-vencer"/.test(opciones) &&
        /value="no-apto"/.test(opciones));

    // El atajo de la tarjeta (el clic en la card) hace lo mismo que el pie.
    const tbody2 = doc.querySelector('#tbody-certificados');
    const antes2 = tbody2._escrituras;
    cards[2].click();
    check('Atajo: el clic en la tarjeta también lleva a la tabla (una sola vez)',
        tbody2._escrituras - antes2 === 1, String(tbody2._escrituras - antes2));
    check('Atajo: el clic en la tarjeta pone el filtro de su tarjeta',
        doc.querySelector('#f-estado').value === 'requieren-atencion', doc.querySelector('#f-estado').value);

    // El scroll lo lleva el ancestro (trampa 253) y se destella la tabla.
    check('Scroll: el módulo NO usa scrollIntoView (el scroll es del ancestro)',
        jsSinComentarios.indexOf('scrollIntoView') < 0);
    check('Scroll: el pie baja al ancestro scrolleable con scrollTo',
        ent.container.scrolls > 0, String(ent.container.scrolls));
    check('Destello: la tabla destella al llegar (clase propia del módulo)',
        /emo-kpi-flash/.test(jsSinComentarios) && /emo-kpi-flash/.test(css));

    /* ══════════ 6 · EL ESCENARIO SIN DATOS ══════════ */
    const entVacio = await montar(js, []);
    const docV = entVacio.doc;
    ['total', 'vigente', 'atencion', 'criticos'].forEach(function (clave) {
        const c = docV.querySelector('[data-emo-chip="' + clave + '"]');
        check('Vacío: el chip de ' + clave + ' dice "Sin datos" (NO un 0)',
            c.textContent === 'Sin datos', c.textContent);
        check('Vacío: el chip de ' + clave + ' queda en gris (slate)',
            c.className.indexOf('--slate') >= 0, c.className);
        const svg = docV.querySelector('[data-emo-spark="' + clave + '"]').innerHTML;
        check('Vacío: la curva de ' + clave + ' es la LÍNEA DE PUNTOS (sin dato NO es un 0)',
            svg.indexOf('stroke-dasharray="3 4"') >= 0 && svg.indexOf('<path') < 0);
    });
    check('Vacío: los 4 pies quedan deshabilitados (un botón que no lleva a nada)',
        ['total', 'vigente', 'atencion', 'criticos'].every(k =>
            docV.querySelector('.emo-kair-kpi__foot[data-emo-foot="' + k + '"]').disabled === true));
    check('Vacío: los pies dicen "Sin ..." (no prometen un listado vacío)',
        docV.querySelector('[data-emo-foot-text="vigente"]').textContent === 'Sin aptos y vigentes' &&
        docV.querySelector('[data-emo-foot-text="atencion"]').textContent === 'Sin los que requieren atención' &&
        docV.querySelector('[data-emo-foot-text="criticos"]').textContent === 'Sin vencidos ni no aptos',
        docV.querySelector('[data-emo-foot-text="atencion"]').textContent);

    /* ══════════ 7 · EL CSS ══════════ */
    const iV2 = css.indexOf('.emo-scope .emo-kair-kpis{');
    const iKf = css.indexOf('@keyframes emo-kpi-flash{');
    const cssV2 = (iV2 >= 0 && iKf > iV2) ? css.slice(iV2, finDeBloque(css, iKf)) : '';
    const selectoresV2 = selectoresDe(cssV2);
    check('CSS: el bloque v2 es scopeado al módulo (.emo-scope)',
        /\.emo-scope \.emo-kair-kpis \.emo-kair-kpi\.emo-kair-kpi--v2/.test(cssV2));
    check('CSS: TODAS las reglas del bloque v2 son scopeadas (.emo-scope)',
        selectoresV2.length > 0 && selectoresV2.every(x => x.indexOf('.emo-scope') === 0),
        selectoresV2.filter(x => x.indexOf('.emo-scope') !== 0).join(' | '));
    check('CSS: la EXTERNA usa el tono suave (--kair-surface-2)',
        /\.emo-kair-kpi--v2\{[^}]*background:\s*var\(--kair-surface-2\)/.test(cssV2));
    check('CSS: la INTERNA usa la superficie clara (--kair-surface)',
        /\.emo-kair-kpi__inner\{[^}]*background:\s*var\(--kair-surface\)/.test(cssV2));
    check('CSS: el chip tiene sus 5 variantes (azul / verde / ámbar / rojo / gris)',
        /\.emo-kair-kpi__chip--green/.test(cssV2) && /\.emo-kair-kpi__chip--amber/.test(cssV2) &&
        /\.emo-kair-kpi__chip--red/.test(cssV2) && /\.emo-kair-kpi__chip--slate/.test(cssV2));
    check('CSS: el pie va con borde de arriba (vive en la externa)',
        /\.emo-kair-kpi__foot\{[^}]*border-top:\s*1px solid var\(--kair-border\)/.test(cssV2));
    check('CSS: el pie deshabilitado se ve deshabilitado',
        /\.emo-kair-kpi__foot:disabled\{/.test(cssV2));
    check('CSS: el pie tiene foco visible (teclado)',
        /\.emo-kair-kpi__foot:focus-visible/.test(cssV2));
    check('CSS: la curva es SVG nativo (width:100% + height:auto)',
        /\.emo-kair-kpi__spark__svg\{[^}]*width:\s*100%;[^}]*height:\s*auto/.test(cssV2));
    check('CSS: el bloque v2 NO inventa colores (todo sale de tokens)',
        cssV2.length > 0 && /#[0-9a-fA-F]{3,8}/.test(cssV2) === false,
        (cssV2.match(/#[0-9a-fA-F]{3,8}/g) || []).join(' '));
    check('CSS: el token nuevo --kair-surface-2 existe (claro y oscuro)',
        /--kair-surface-2:\s*#F4F7FA/.test(css) && /--kair-surface-2:\s*#161C28/.test(css));
    check('CSS: el gris nuevo (--kair-slate) existe para el chip "Sin datos"',
        /--kair-slate:\s*#64748B/.test(css) && /--kair-slate:\s*#AAB4C4/.test(css));
    check('CSS: el destello es PROPIO del módulo (no toca la app)',
        /\.emo-scope \.emo-kair-card\.emo-kpi-flash\{/.test(css) &&
        /@keyframes emo-kpi-flash\{/.test(css));

    /* ══════════ 8 · LOS SELLOS DEL SHELL ══════════ */
    check('Shell: la hoja del módulo sube su sello (' + SELLO + ')',
        /evaluaciones-medicas-v2\.css\?v=EMO-20261204-v12-empresa-trabajador/.test(shell));
    check('Shell: el componente sube su sello (' + SELLO + ')',
        /evaluaciones-medicas-v2\.js\?v=EMO-20261204-v12-empresa-trabajador/.test(shell));
    check('Shell: el componente se carga DESPUÉS del -logic.js (el orden decide el global)',
        shell.indexOf('evaluaciones-medicas-logic.js') < shell.indexOf('evaluaciones-medicas-v2.js'));

    /* ══════════ 9 · LA INTEGRIDAD ══════════ */
    check('Integridad: el archivo compila',
        (function () {
            try { new vm.Script(js, { filename: 'evaluaciones-medicas-v2.js' }); return true; }
            catch (e) { return false; }
        })());
    check('Integridad: la clase sigue exportándose igual',
        /window\.EvaluacionesMedicasView\s*=\s*EvaluacionesMedicasView/.test(js) &&
        /window\.EvaluacionesMedicasComponent\s*=\s*EvaluacionesMedicasView/.test(js));
    check('Integridad: el componente NO usa scrollIntoView',
        jsSinComentarios.indexOf('scrollIntoView') < 0);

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
        nombre: 'las tarjetas se traslapan (un "por vencer" vuelve a ser vigente)',
        js: (js) => mutar(js,
            "    else if (e === 'por-vencer') { r.atencion++; r.porVencer++; }",
            "    else if (e === 'por-vencer') { r.vigentes++; r.atencion++; r.porVencer++; }",
            'mordida 1')
    },
    {
        nombre: 'el pie de atención filtra por un grupo que no es el suyo',
        js: (js) => mutar(js,
            "    if (destino === 'atencion') return 'requieren-atencion';",
            "    if (destino === 'atencion') return 'por-vencer';",
            'mordida 2')
    },
    {
        nombre: 'la curva del total se dibuja con otra serie (ya no es por tipo)',
        js: (js) => mutar(js,
            "    setCurvaEmo('total', serieTipoEmo(lista), 'spk-emo-total', 'blue', r.total);",
            "    setCurvaEmo('total', serieVencimientoEmo(lista), 'spk-emo-total', 'blue', r.total);",
            'mordida 3')
    },
    {
        nombre: 'el pie se mete dentro de la interna',
        js: (js) => mutar(js,
            '          </div>\n          <button type="button" class="emo-kair-kpi__foot" data-emo-foot="total">',
            '          <button type="button" class="emo-kair-kpi__foot" data-emo-foot="total">',
            'mordida 4')
    },
    {
        nombre: 'el filtro de grupo que usa el pie de atención desaparece',
        js: (js) => mutar(js,
            "        '<option value=\"requieren-atencion\">Requieren atención</option>' +",
            "        '' +",
            'mordida 5')
    },
    {
        nombre: 'el chip inventa un 0% cuando no hay datos',
        js: (js) => mutar(js,
            "    setChipEmo('vigente', hayTotal && r.vigentes > 0 ? 'green' : 'slate', hayTotal && r.vigentes > 0 ? pct(r.vigentes, r.total) + '% del total' : 'Sin datos');",
            "    setChipEmo('vigente', 'green', pct(r.vigentes, r.total) + '% del total');",
            'mordida 6')
    },
    {
        nombre: 'la curva sin dato deja de ser la línea de puntos',
        js: (js) => mutar(js,
            'stroke-dasharray="3 4"',
            'stroke-dasharray="0"',
            'mordida 7')
    },
    {
        nombre: 'el pie deja de detener la propagación (un click = dos navegaciones)',
        js: (js) => mutar(js,
            '        if (ev && ev.stopPropagation) ev.stopPropagation();',
            '        /* sin stopPropagation */',
            'mordida 8')
    },
    {
        nombre: 'el filtro de grupo filtra de más',
        js: (js) => mutar(js,
            "        if (S.estado === 'vencidos-o-no-apto' && !(e === 'vencido' || e === 'no-apto')) return false;",
            "        if (S.estado === 'vencidos-o-no-apto' && !(e === 'vencido' || e === 'no-apto' || e === 'por-vencer')) return false;",
            'mordida 9')
    },
    {
        nombre: 'el CSS pierde el scope del módulo',
        css: (css) => mutar(css,
            '.emo-scope .emo-kair-kpis .emo-kair-kpi.emo-kair-kpi--v2{',
            '.emo-kair-kpis .emo-kair-kpi.emo-kair-kpi--v2{',
            'mordida 10')
    },
    {
        nombre: 'el CSS inventa un color en vez de usar el token',
        css: (css) => mutar(css,
            '  background:var(--kair-surface-2);',
            '  background:#FF0000;',
            'mordida 11')
    },
    {
        nombre: 'el sello del shell no sube',
        shell: (shell) => shell.split(SELLO).join('EMO-20260901-v1-cards')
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
        let r;
        try {
            r = await correr(js, css, shell);
        } catch (e) {
            console.log('   [OK  ] ' + m.nombre + ' → el componente se cayó');
            continue;
        }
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
    console.log('\n✅ Evaluaciones Médicas: las 4 tarjetas son una card dentro de otra,');
    console.log('   se reparten sin traslaparse y cada curva cuenta lo de SU tarjeta.');
})();
