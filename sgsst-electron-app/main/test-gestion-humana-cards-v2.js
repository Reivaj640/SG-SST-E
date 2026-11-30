// test-gestion-humana-cards-v2.js
// Las 3 metricas del Resumen de Gestion Humana (Contrataciones en proceso ·
// Onboarding completados · Procesos cancelados) deben seguir el diseno "card
// dentro de card" (el mismo de 📦1113-📦1131): la EXTERNA toma el tono suave y
// envuelve a la INTERNA (clara), que lleva rotulo, valor + chip, bajada y
// curva. El pie vive en la externa, FUERA de la interna, y es el BOTON.
//
// -- Por que este test existe --
// La ronda del 28-nov-2026 llevo el diseno al home de Gestion Humana. Lo que
// cambia:
//   1. Las 3 metricas dejan de ser cards planas (rotulo + valor + barra de
//      progreso) y pasan a ser card dentro de card, con chip, bajada y curva.
//   2. La BARRA DE PROGRESO se fue: el chip dice lo que FALTA ("N por cerrar",
//      "Al dia") y su color lo pone el DATO, no la tarjeta (0 cancelados NO es
//      una alarma: es gris).
//   3. La curva de un HOME es la EVOLUCION de los ultimos 12 meses (trampa
//      269): iniciados, finalizados y descartados por mes. Cada card cuenta
//      su propia dimension.
//   4. "Sin dato" NO es un 0: sin movimientos la curva dibuja la linea de
//      puntos.
//   5. Los 3 pies abren la vista de Contratacion (que es la unica con esos
//      datos) y el pie NO promete mostrar los cancelados: esa vista no los
//      lista.
//
// EL HERO NO SE TOCA: el test lo comprueba (rotulo, titulo, cifra y pie).
//
// Uso: node main/test-gestion-humana-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const DIR = path.join(RAIZ, 'modules', 'gestion-humana');
const ORIGINAL = {
    js: fs.readFileSync(path.join(DIR, 'gestion-humana-home.js'), 'utf8'),
    // 📦1142 · El helper de las CARDS v2: aca viven el marcado de la card y
    // la ventana de 12 meses (el home delega en el).
    helper: fs.readFileSync(path.join(DIR, 'shared', 'kpi-cards.js'), 'utf8'),
    css: fs.readFileSync(path.join(DIR, 'gestion-humana-home.css'), 'utf8'),
    shellHtml: fs.readFileSync(path.join(DIR, 'gestion-humana-home.html'), 'utf8'),
    shell: fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8')
};

const SELLO = 'GH-20261128-v2-cards';
// 📦1135 · El componente del home cambio (Gestion Humana se parte en dos
// modulos): su sello sube. La HOJA no cambio y conserva el suyo.
// 📦1137 · La Fase B (vista "Selección") subió el sello del componente.
// 📦1139 · El Resumen se bifurcó por módulo (Fase F): el componente del home
// volvió a cambiar y su sello sube otra vez.
// 📦1142 · El componente del home cambio otra vez (delega en el helper de
// las cards v2): su sello sube.
const SELLO_COMPONENTE = 'GH-20261130-cards-v2';

// -- El registro de muestra ----------------------------------------------------
// Contrataciones crudas (como las devuelve el puente: el estado es el que usa
// el pipeline) + 2 trabajadores.
function isoMes(offset) {
    // offset 0 = el mes actual, -1 = el mes pasado. Dia 15 (nunca fin de mes).
    const d = new Date();
    const y = d.getFullYear(), m = d.getMonth() + offset;
    const yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12;
    return yy + '-' + ('0' + (mm + 1)).slice(-2) + '-15';
}
function FILAS() {
    return [
        // 2 en proceso (una de hace 2 meses, otra del mes pasado)
        { id: 'ct-1', nombres: 'Ana', apellidos: 'Restrepo', cargo: 'Operaria', estado: 'en_proceso', fechaIngreso: isoMes(-2), memoFecha: isoMes(-2), createdAt: isoMes(-2) + 'T15:00:00.000Z', updatedAt: isoMes(-2) + 'T15:00:00.000Z' },
        { id: 'ct-2', nombres: 'Luis', apellidos: 'Castro', cargo: 'Supervisor', estado: 'en_proceso', fechaIngreso: isoMes(-1), memoFecha: isoMes(-1), createdAt: isoMes(-1) + 'T15:00:00.000Z', updatedAt: isoMes(-1) + 'T15:00:00.000Z' },
        // 3 completados (este mes, el pasado y hace 3 meses)
        { id: 'ct-3', nombres: 'Sara', apellidos: 'Gomez', cargo: 'Auxiliar', estado: 'completado', fechaIngreso: isoMes(-1), memoFecha: isoMes(-2), s400Fecha: isoMes(0), createdAt: isoMes(-2) + 'T15:00:00.000Z', updatedAt: isoMes(0) + 'T15:00:00.000Z' },
        { id: 'ct-4', nombres: 'Julian', apellidos: 'Ortiz', cargo: 'Operario', estado: 'completado', fechaIngreso: isoMes(-2), memoFecha: isoMes(-3), s400Fecha: isoMes(-1), createdAt: isoMes(-3) + 'T15:00:00.000Z', updatedAt: isoMes(-1) + 'T15:00:00.000Z' },
        { id: 'ct-5', nombres: 'Mateo', apellidos: 'Rios', cargo: 'Tecnico', estado: 'completado', fechaIngreso: isoMes(-4), memoFecha: isoMes(-5), s400Fecha: isoMes(-3), createdAt: isoMes(-5) + 'T15:00:00.000Z', updatedAt: isoMes(-3) + 'T15:00:00.000Z' },
        // 2 cancelados (este mes y hace 2 meses)
        { id: 'ct-6', nombres: 'Valeria', apellidos: 'Paz', cargo: 'Operaria', estado: 'cancelado', fechaIngreso: isoMes(-1), memoFecha: isoMes(-1), createdAt: isoMes(-1) + 'T15:00:00.000Z', updatedAt: isoMes(0) + 'T15:00:00.000Z' },
        { id: 'ct-7', nombres: 'Diego', apellidos: 'Salas', cargo: 'Conductor', estado: 'cancelado', fechaIngreso: isoMes(-3), memoFecha: isoMes(-3), createdAt: isoMes(-3) + 'T15:00:00.000Z', updatedAt: isoMes(-2) + 'T15:00:00.000Z' },
        // 1 en proceso MUY viejo (hace 14 meses): esta FUERA de la ventana de 12
        // meses, asi que el numero de la card lo incluye y la curva no.
        { id: 'ct-8', nombres: 'Camila', apellidos: 'Hoyos', cargo: 'Auxiliar', estado: 'en_proceso', fechaIngreso: isoMes(-14), memoFecha: isoMes(-14), createdAt: isoMes(-14) + 'T15:00:00.000Z', updatedAt: isoMes(-14) + 'T15:00:00.000Z' }
    ];
}
// Escenarios con UN solo estado: hay contrataciones, pero no de ese estado.
// Sirven para comprobar los chips del dato ausente: "Al día" (0 en proceso),
// "Sin descartes" (0 cancelados) y "Ninguno finalizado" (0 completados).
function FILAS_SOLO(estado) {
    return FILAS().filter(c => c.estado === estado);
}
const PERSONAS = [
    { id: 'bp-1', nombres: 'Ana', apellidos: 'Restrepo', estado: 'activo' },
    { id: 'bp-2', nombres: 'Luis', apellidos: 'Castro', estado: 'activo' }
];

// -- Lo esperado (se RECALCULA aqui, no se lee del codigo) --------------------
function mesLocal(fecha) {
    if (!fecha) return '';
    const s = String(fecha).trim();
    if (!s) return '';
    if (s.length > 10 && s.charAt(10) === 'T') {
        const d = new Date(s);
        if (isNaN(d.getTime())) return '';
        return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
    }
    return s.length >= 7 ? s.slice(0, 7) : '';
}
// Los 12 meses que terminan en el mes actual (el indice 11 es el mes en curso).
function serieEsperada(filas, estado, fechaDe) {
    const hoy = new Date();
    const y0 = hoy.getFullYear(), m0 = hoy.getMonth();
    const claves = [], cuenta = {};
    for (let i = 11; i >= 0; i--) {
        const mm = m0 - i;
        const y = y0 + Math.floor(mm / 12);
        const m = ((mm % 12) + 12) % 12;
        const k = y + '-' + ('0' + (m + 1)).slice(-2);
        claves.push(k); cuenta[k] = 0;
    }
    filas.forEach(c => {
        if (!c || c.estado !== estado) return;
        const k = mesLocal(fechaDe(c));
        if (k && cuenta.hasOwnProperty(k)) cuenta[k]++;
    });
    return claves.map(k => cuenta[k]);
}
const SERIE_EN_PROCESO = (filas) => serieEsperada(filas, 'en_proceso', c => c.memoFecha || c.createdAt);
const SERIE_COMPLETADOS = (filas) => serieEsperada(filas, 'completado', c => c.s400Fecha || c.updatedAt);
const SERIE_CANCELADOS = (filas) => serieEsperada(filas, 'cancelado', c => c.updatedAt);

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
        this.style = {
            cssText: '', display: '',
            _vars: {},
            setProperty: function (k, v) { this._vars[k] = String(v); },
            getPropertyValue: function (k) { return this._vars[k] || ''; },
            removeProperty: function (k) { delete this._vars[k]; }
        };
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
// El texto plano de un fragmento de markup (sin tags).
function texto(fragmento) {
    return String(fragmento).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
// El pie vive FUERA de la interna: antes de el no puede quedar ningun <div>
// abierto de la interna (la profundidad tiene que ser 0).
function pieFueraDeLaInterna(markup, pie) {
    const iInner = markup.indexOf('<div class="gh-metric__inner">');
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
// Los puntos de una curva SVG (los que se dibujan).
function puntosDeCurva(svg) {
    const m = /class="gh-metric__spark__line"[^>]*\sd="([^"]+)"/.exec(svg);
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
/* La curva dibujada tiene que ser la serie esperada. El svg mapea el valor al
   alto como y = 29 - (v/max)*24, asi que (29 - y) es PROPORCIONAL al valor:
   con la escala conocida (24 / maximo esperado) se compara punto a punto. */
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

// -- El entorno (el componente REAL en un vm) --------------------------------
// OJO (trampa 261/263): el entorno GUARDA y EJECUTA el codigo que le pasan.
function crearEntorno(js, helper, shellHtml, filas, personas) {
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
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Map: Map, Set: Set, Intl: Intl,
        navigator: { userAgent: 'test', clipboard: null },
        innerWidth: 1440,
        getComputedStyle: function (n) { return { overflowY: (n && n.__scrollable) ? 'auto' : 'visible' }; },
        document: doc,
        fetch: function () {
            return Promise.resolve({ ok: true, text: function () { return Promise.resolve(shellHtml); } });
        },
        electronAPI: {
            ghListPersonal: function () {
                return Promise.resolve({ success: true, data: { count: personas.length, personales: personas } });
            },
            ghListContrataciones: function () {
                return Promise.resolve({ success: true, data: { count: filas.length, contrataciones: filas } });
            }
        },
        currentCompany: 'EMPRESA DEMO',
        addEventListener: function () {},
        removeEventListener: function () {}
    };
    sandbox.window = sandbox;
    sandbox.window.currentCompany = 'EMPRESA DEMO';
    vm.createContext(sandbox);
    // 📦1142 · El helper de las CARDS v2 se carga ANTES del home: el home
    // delega en el la ventana de 12 meses, la curva y el marcado de la card.
    vm.runInContext(helper, sandbox, { filename: 'shared/kpi-cards.js' });
    vm.runInContext(js, sandbox, { filename: 'gestion-humana-home.js' });
    return { sandbox: sandbox, doc: doc, container: container };
}
async function montar(js, helper, shellHtml, filas, personas) {
    const ent = crearEntorno(js, helper, shellHtml, filas, personas);
    // 📦1139 · El resumen se bifurco por modulo (📦1139): las 3 tarjetas de
    // contratacion que este test verifica son las del modulo 1 ("Seleccion y
    // Contratacion"). El modulo 2 tiene sus propias tarjetas.
    const comp = new ent.sandbox.window.GestionHumanaHome(ent.container, 'Selección y Contratación', [], 'EMPRESA DEMO');
    await comp.render();
    ent.comp = comp;
    return ent;
}

// -- La corrida de checks (con el codigo que le pasen) -----------------------
async function correr(js, css, shellHtml, shell, helper) {
    const rojos = [];
    let total = 0;
    function check(nombre, ok, extra) {
        total++;
        if (!ok) rojos.push(nombre + (extra ? ' → ' + extra : ''));
        return !!ok;
    }
    const jsSinComentarios = sinComentarios(js);
    const filas = FILAS();

    const ent = await montar(js, helper, shellHtml, filas, PERSONAS);
    const doc = ent.doc;
    const cards = doc.querySelectorAll('.gh-metric--v2');
    const enProceso = filas.filter(c => c.estado === 'en_proceso').length;
    const completados = filas.filter(c => c.estado === 'completado').length;
    const cancelados = filas.filter(c => c.estado === 'cancelado').length;

    /* ══════════ 1 · LA ANATOMÍA DE LAS 3 CARDS ══════════ */
    check('Anatomía: hay 3 tarjetas v2 (card dentro de card)',
        cards.length === 3, String(cards.length));
    check('Anatomía: cada tarjeta tiene su INTERNA (gh-metric__inner)',
        cards.length === 3 && cards.every(c => c.querySelector('.gh-metric__inner')));
    check('Anatomía: cada tarjeta tiene rótulo, valor, chip, bajada y curva',
        cards.length === 3 && cards.every(c =>
            c.querySelector('.gh-metric__label') &&
            c.querySelector('.gh-metric__value') &&
            c.querySelector('.gh-metric__chip') &&
            c.querySelector('.gh-metric__sub') &&
            c.querySelector('.gh-metric__spark')));
    check('Anatomía: el pie es un BOTÓN (la tarjeta es el atajo de ratón)',
        cards.length === 3 && cards.every(c => {
            const pie = c.querySelector('.gh-metric__foot');
            return pie && pie.tagName === 'BUTTON';
        }));
    check('Anatomía: el pie vive FUERA de la interna (en las 3 tarjetas)',
        cards.length === 3 && cards.every(c => pieFueraDeLaInterna(c.innerHTML, 'gh-metric__foot')));
    check('Anatomía: la tarjeta NO es un botón (el pie sí lo es)',
        cards.length === 3 && cards.every(c => c.tagName === 'ARTICLE'));
    check('Anatomía: ya no queda la barra de progreso (la carga el chip)',
        jsSinComentarios.indexOf('gh-metric__progress') < 0 &&
        jsSinComentarios.indexOf('gh-metric__bar') < 0 &&
        doc.querySelectorAll('.gh-metric__progress').length === 0);
    check('Anatomía: las 3 cards dicen de qué estado hablan',
        cards.length === 3 && cards[0].querySelector('.gh-metric__label').textContent === 'Contrataciones en proceso' &&
        cards[1].querySelector('.gh-metric__label').textContent === 'Onboarding completados' &&
        cards[2].querySelector('.gh-metric__label').textContent === 'Procesos cancelados');

    /* ══════════ 2 · EL HERO NO SE TOCA ══════════ */
    const hero = doc.querySelector('.gh-hero');
    check('Hero: sigue en la fila del resumen', !!hero);
    check('Hero: no se convirtió en card dentro de card',
        hero && hero.querySelector('.gh-metric__inner') === null &&
        hero.querySelector('.gh-metric__foot') === null);
    check('Hero: conserva su rótulo, título, cifra y pie',
        hero && hero.innerHTML.indexOf('Resumen del módulo') >= 0 &&
        hero.innerHTML.indexOf('El ingreso, bajo control') >= 0 &&
        hero.innerHTML.indexOf('procesos en curso') >= 0 &&
        hero.innerHTML.indexOf('iniciados') >= 0,
        hero ? texto(hero.innerHTML).slice(0, 120) : 'no hay hero');
    check('Hero: su cifra es la de procesos en curso (' + enProceso + ' de ' + filas.length + ')',
        hero && hero.querySelector('.gh-hero__value').textContent === String(enProceso) &&
        hero.querySelector('.gh-hero__foot').textContent === 'de ' + filas.length + ' iniciados',
        hero ? texto(hero.innerHTML).slice(0, 160) : '');

    /* ══════════ 3 · LOS NÚMEROS Y LOS CHIPS ══════════ */
    const valor = (i) => cards[i].querySelector('.gh-metric__value').textContent;
    const chip = (i) => cards[i].querySelector('.gh-metric__chip');
    check('Números: Contrataciones en proceso = ' + enProceso,
        valor(0).indexOf(String(enProceso)) === 0, valor(0));
    check('Números: Onboarding completados = ' + completados,
        valor(1).indexOf(String(completados)) === 0, valor(1));
    check('Números: Procesos cancelados = ' + cancelados,
        valor(2).indexOf(String(cancelados)) === 0, valor(2));
    check('Números: cada card conserva el total (la fracción /N)',
        cards.every(c => c.querySelector('.gh-metric__total').textContent === '/' + filas.length),
        cards.map(c => c.querySelector('.gh-metric__total').textContent).join(' '));
    check('Chip: "Contrataciones en proceso" dice lo que falta ("N por cerrar")',
        chip(0).textContent === enProceso + ' por cerrar', chip(0).textContent);
    check('Chip: "Onboarding completados" dice cuántos se finalizaron',
        chip(1).textContent === completados + ' finalizados', chip(1).textContent);
    check('Chip: "Procesos cancelados" dice cuántos se descartaron',
        chip(2).textContent === cancelados + ' descartados', chip(2).textContent);
    check('Chip: el tono lo pone el DATO (hay procesos = ámbar, hay descartes = rojo)',
        chip(0).className.indexOf('--warn') >= 0 &&
        chip(1).className.indexOf('--ok') >= 0 &&
        chip(2).className.indexOf('--danger') >= 0,
        chip(0).className + ' | ' + chip(1).className + ' | ' + chip(2).className);
    check('Chip: el chip dice LO QUE FALTA, no el porcentaje (no hay "% del total")',
        [0, 1, 2].every(i => chip(i).textContent.indexOf('%') < 0));

    /* ══════════ 3b · EL CHIP CUANDO NO HAY NADA QUE REPORTAR ══════════ */
    // Escenario A: solo hay completados -> 0 en proceso y 0 descartes.
    const entLimpio = await montar(js, helper, shellHtml, FILAS_SOLO('completado'), PERSONAS);
    const cardsL = entLimpio.doc.querySelectorAll('.gh-metric--v2');
    check('Chip: 0 en proceso = "Al día" (no es una alarma)',
        cardsL[0].querySelector('.gh-metric__chip').textContent === 'Al día',
        cardsL[0].querySelector('.gh-metric__chip').textContent);
    check('Chip: 0 en proceso = verde',
        cardsL[0].querySelector('.gh-metric__chip').className.indexOf('--ok') >= 0,
        cardsL[0].querySelector('.gh-metric__chip').className);
    check('Chip: 0 descartes = gris (NUNCA rojo: descartar es una buena noticia)',
        cardsL[2].querySelector('.gh-metric__chip').textContent === 'Sin descartes' &&
        cardsL[2].querySelector('.gh-metric__chip').className.indexOf('--slate') >= 0,
        cardsL[2].querySelector('.gh-metric__chip').textContent + ' / ' + cardsL[2].querySelector('.gh-metric__chip').className);
    // Escenario B: solo hay descartados -> 0 completados.
    const entLimpio2 = await montar(js, helper, shellHtml, FILAS_SOLO('cancelado'), PERSONAS);
    const cardsL2 = entLimpio2.doc.querySelectorAll('.gh-metric--v2');
    check('Chip: 0 completados = "Ninguno finalizado" (gris, no verde)',
        cardsL2[1].querySelector('.gh-metric__chip').textContent === 'Ninguno finalizado' &&
        cardsL2[1].querySelector('.gh-metric__chip').className.indexOf('--slate') >= 0,
        cardsL2[1].querySelector('.gh-metric__chip').textContent);
    check('Chip: hay descartes = rojo (el dato manda)',
        cardsL2[2].querySelector('.gh-metric__chip').className.indexOf('--danger') >= 0,
        cardsL2[2].querySelector('.gh-metric__chip').className);

    /* ══════════ 4 · LAS CURVAS (12 meses por estado) ══════════ */
    const SERIE = [SERIE_EN_PROCESO(filas), SERIE_COMPLETADOS(filas), SERIE_CANCELADOS(filas)];
    const CLAVES = ['enproceso', 'completados', 'cancelados'];
    for (let i = 0; i < 3; i++) {
        const svg = cards[i].querySelector('.gh-metric__spark').innerHTML;
        const puntos = puntosDeCurva(svg);
        check('Curva: la de ' + CLAVES[i] + ' dibuja su serie de 12 meses',
            curvaCoincide(puntos, SERIE[i]),
            puntos ? puntos.length + ' puntos' : 'sin curva');
        check('Curva: la de ' + CLAVES[i] + ' es SVG nativo (viewBox 200x34)',
            svg.indexOf('<svg viewBox="0 0 200 34"') >= 0);
        check('Curva: la de ' + CLAVES[i] + ' tiene línea y área (no es un 0 inventado)',
            svg.indexOf('gh-metric__spark__line') >= 0 && svg.indexOf('gh-metric__spark__area') >= 0);
    }
    check('Curva: las 3 curvas son 3 dimensiones DISTINTAS',
        JSON.stringify(SERIE[0]) !== JSON.stringify(SERIE[1]) &&
        JSON.stringify(SERIE[1]) !== JSON.stringify(SERIE[2]));
    check('Curva: en un HOME la curva es la evolución de 12 meses (no un desglose que sume la card)',
        /trampa 269/.test(js) && /_serie12MesesGh/.test(jsSinComentarios));
    check('Curva: el mes de una fecha local se LEE DEL TEXTO (el día 1 no se corre de mes)',
        ent.comp._mesDeGh('2026-12-01') === '2026-12');
    check('Curva: el mes de una marca con hora se lee en hora LOCAL',
        ent.comp._mesDeGh('2026-10-01T02:00:00.000Z') === mesLocal('2026-10-01T02:00:00.000Z'));
    check('Curva: el proceso viejo (hace 14 meses) cuenta en la card pero NO en la curva',
        SERIE[0].reduce((s, v) => s + v, 0) === enProceso - 1 &&
        SERIE[0].reduce((s, v) => s + v, 0) < enProceso);

    /* ══════════ 5 · LOS PIES ══════════ */
    const pie = (i) => cards[i].querySelector('.gh-metric__foot');
    const textoPie = (i) => cards[i].querySelector('[data-gh-foot-text]').textContent;
    check('Pie: los 3 pies dicen a donde llevan',
        textoPie(0) === 'Ver el pipeline' &&
        textoPie(1) === 'Ver los completados' &&
        textoPie(2) === 'Ver Contratación',
        textoPie(0) + ' | ' + textoPie(1) + ' | ' + textoPie(2));
    check('Pie: el de cancelados NO promete mostrarlos (esa vista no los lista)',
        textoPie(2).indexOf('descartados') < 0 && textoPie(2).indexOf('cancelados') < 0, textoPie(2));
    check('Pie: los 3 pies van a la vista de Contratación',
        /vista: 'contratacion'/.test(jsSinComentarios) &&
        (jsSinComentarios.match(/vista: 'contratacion'/g) || []).length === 3);
    // Un click real del pie: tiene que cambiar de vista (una sola navegacion).
    const entPie = await montar(js, helper, shellHtml, filas, PERSONAS);
    const pieReal = entPie.doc.querySelectorAll('.gh-metric__foot')[1];
    check('Pie: el pie existe en el DOM', !!pieReal);
    if (pieReal) {
        pieReal.click();
        await new Promise(r => setTimeout(r, 30));
        check('Pie: el click abre la vista de Contratación',
            entPie.comp.currentView === 'contratacion', entPie.comp.currentView);
    }
    check('Pie: el pie NO es la tarjeta (un click = una navegacion)',
        cards.every(c => c.tagName === 'ARTICLE') && !/onclick/.test(cards[0].innerHTML));

    /* ══════════ 6 · EL ESCENARIO SIN DATOS ══════════ */
    const entVacio = await montar(js, helper, shellHtml, [], []);
    const cardsV = entVacio.doc.querySelectorAll('.gh-metric--v2');
    check('Vacío: pintó las 3 tarjetas igual', cardsV.length === 3, String(cardsV.length));
    for (let i = 0; i < 3; i++) {
        const c = cardsV[i].querySelector('.gh-metric__chip');
        check('Vacío: el chip ' + i + ' dice "Sin datos" (NO un 0)',
            c.textContent === 'Sin datos', c.textContent);
        check('Vacío: el chip ' + i + ' queda en gris (slate)',
            c.className.indexOf('--slate') >= 0, c.className);
        const svg = cardsV[i].querySelector('.gh-metric__spark').innerHTML;
        check('Vacío: la curva ' + i + ' es la LÍNEA DE PUNTOS (sin dato NO es un 0)',
            svg.indexOf('stroke-dasharray="3 4"') >= 0 && svg.indexOf('<path') < 0);
    }

    /* ══════════ 7 · EL CSS ══════════ */
    const iV2 = css.indexOf('.gh-metric.gh-metric--v2 {');
    const iFin = css.indexOf('/* ═══ HOME: GRID DE ÁREAS ═══ */');
    const cssV2 = (iV2 >= 0 && iFin > iV2) ? css.slice(iV2, iFin) : '';
    check('CSS: el bloque v2 existe', cssV2.length > 0);
    check('CSS: la EXTERNA usa el tono suave (--bg-color)',
        /\.gh-metric\.gh-metric--v2\s*\{[^}]*background:\s*var\(--bg-color\)/.test(cssV2));
    check('CSS: la INTERNA usa la superficie clara (--widget-bg-color)',
        /\.gh-metric__inner\s*\{[^}]*background:\s*var\(--widget-bg-color\)/.test(cssV2));
    check('CSS: el chip tiene sus 4 tonos (verde / ámbar / rojo / gris)',
        /\.gh-metric--ok \.gh-metric__chip/.test(cssV2) &&
        /\.gh-metric--warn \.gh-metric__chip/.test(cssV2) &&
        /\.gh-metric--danger \.gh-metric__chip/.test(cssV2) &&
        /\.gh-metric--slate \.gh-metric__chip/.test(cssV2));
    check('CSS: el pie va con borde de arriba (vive en la externa)',
        /\.gh-metric__foot\s*\{[^}]*border-top:\s*1px solid var\(--border-color\)/.test(cssV2));
    check('CSS: el pie tiene foco visible (teclado)',
        /\.gh-metric__foot:focus-visible/.test(cssV2));
    check('CSS: la curva es SVG nativo (width:100% + height:auto)',
        /\.gh-metric__spark__svg\s*\{[^}]*width:\s*100%;[^}]*height:\s*auto/.test(cssV2));
    check('CSS: ya no hay reglas de la card plana (barra de progreso)',
        css.indexOf('.gh-metric__progress') < 0 && css.indexOf('.gh-metric__bar') < 0);
    check('CSS: los tonos suaves de los chips existen en claro y en oscuro',
        /--gh-mint-soft:\s*#E4F6F0/.test(css) && /--gh-amber-soft:\s*#FCF3DF/.test(css) &&
        /--gh-red-soft:\s*#FBECEE/.test(css) &&
        /--gh-slate:\s*#64748B/.test(css) &&
        /--gh-mint-soft:\s*rgba/.test(css) && /--gh-slate:\s*#AAB4C4/.test(css));
    check('CSS: el bloque v2 NO inventa colores (todo sale de tokens)',
        cssV2.length > 0 && /#[0-9a-fA-F]{3,8}/.test(cssV2) === false,
        (cssV2.match(/#[0-9a-fA-F]{3,8}/g) || []).join(' '));
    check('CSS: el HERO no se toco (sigue con su propio fondo y su radio)',
        /\.gh-hero\s*\{[^}]*background:\s*linear-gradient/.test(css) &&
        /\.gh-hero\s*\{[^}]*border-radius:\s*var\(--gh-radius\)/.test(css));

    /* ══════════ 8 · LOS SELLOS DEL SHELL ══════════ */
    check('Shell: la hoja del modulo sube su sello (' + SELLO + ')',
        /gestion-humana-home\.css\?v=GH-20261128-v2-cards/.test(shell));
    check('Shell: el componente sube su sello (' + SELLO_COMPONENTE + ')',
        shell.indexOf('gestion-humana-home.js?v=' + SELLO_COMPONENTE) >= 0);
    check('Shell: el sello viejo de la hoja ya no esta',
        shell.indexOf('GH-20261002-impeccable-fix') < 0);
    check('Shell: el sello viejo del componente ya no esta',
        shell.indexOf('GH-20260927-metrics-no-icon') < 0);

    /* ══════════ 9 · LA INTEGRIDAD ══════════ */
    check('Integridad: el archivo compila',
        (function () {
            try { new vm.Script(js, { filename: 'gestion-humana-home.js' }); return true; }
            catch (e) { return false; }
        })());
    check('Integridad: la clase sigue exportándose igual',
        /window\.GestionHumanaHome\s*=\s*GestionHumanaHome/.test(js));
    check('Integridad: el shell HTML del modulo no se toco',
        shellHtml.indexOf('gh-shell') >= 0 && shellHtml.indexOf('gh-content') >= 0);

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
        nombre: 'el chip deja de decir lo que falta',
        js: (js) => mutar(js,
            "      : (completados > 0 ? ['ok', completados + ' finalizados'] : ['slate', 'Ninguno finalizado']);",
            "      : (completados > 0 ? ['ok', '0 finalizados'] : ['slate', 'Ninguno finalizado']);",
            'mordida 1')
    },
    {
        nombre: 'el tono del chip lo pone la tarjeta y no el dato (0 cancelados en rojo)',
        js: (js) => mutar(js,
            "      : (cancelados > 0 ? ['danger', cancelados + ' descartados'] : ['slate', 'Sin descartes']);",
            "      : ['danger', cancelados + ' descartados'];",
            'mordida 2')
    },
    {
        nombre: 'la curva del total se pinta con la serie de otro estado',
        js: (js) => mutar(js,
            "        serie: this._serie12MesesGh(listaCt, 'en_proceso', function (c) { return c.memoFecha || c.createdAt; }),",
            "        serie: this._serie12MesesGh(listaCt, 'completado', function (c) { return c.s400Fecha || c.updatedAt; }),",
            'mordida 3')
    },
    {
        nombre: 'el pie se mete dentro de la interna',
        // 📦1142 · El markup de la card vive en el helper.
        helper: (h) => mutar(h,
            "      '</div>' +\n      '<button type=\"button\" class=\"gh-metric__foot\"",
            "      '<button type=\"button\" class=\"gh-metric__foot\"",
            'mordida 4')
    },
    {
        nombre: 'el pie deja de llevar a Contratacion',
        js: (js) => mutar(js,
            "        pieTexto: 'Ver el pipeline',\n        vista: 'contratacion'",
            "        pieTexto: 'Ver el pipeline',\n        vista: 'dashboard'",
            'mordida 5')
    },
    {
        nombre: 'la curva sin dato deja de ser la linea de puntos',
        // 📦1142 · La curva vive en el helper.
        helper: (h) => mutar(h,
            'stroke-dasharray="3 4"',
            'stroke-dasharray="0"',
            'mordida 6')
    },
    {
        nombre: 'el mes de la fecha se saca con new Date() (el día 1 se corre de mes)',
        // 📦1142 · El mes de la fecha vive en el helper.
        helper: (h) => mutar(h,
            "    return s.length >= 7 ? s.slice(0, 7) : '';",
            "    return s.length >= 7 ? new Date(s).getMonth() : '';",
            'mordida 7')
    },
    {
        nombre: 'la ventana de la curva deja de ser de 12 meses',
        // 📦1142 · La ventana de 12 meses vive en el helper.
        helper: (h) => mutar(h,
            '    for (var i = 11; i >= 0; i--) {',
            '    for (var i = 5; i >= 0; i--) {',
            'mordida 8')
    },
    {
        nombre: 'el CSS pierde el tono suave de la externa',
        css: (css) => mutar(css,
            '  padding: var(--gh-m-gap) var(--gh-m-gap) 0;\n  background: var(--bg-color);',
            '  padding: var(--gh-m-gap) var(--gh-m-gap) 0;\n  background: var(--widget-bg-color);',
            'mordida 9')
    },
    {
        nombre: 'el CSS inventa un color en vez de usar el token',
        css: (css) => mutar(css,
            '  padding: var(--gh-m-gap) var(--gh-m-gap) 0;\n  background: var(--bg-color);',
            '  padding: var(--gh-m-gap) var(--gh-m-gap) 0;\n  background: #FF0000;',
            'mordida 10')
    },
    {
        nombre: 'el sello del shell no sube',
        shell: (shell) => shell.split(SELLO_COMPONENTE).join('GH-20261002-impeccable-fix')
    },
    {
        nombre: 'el hero se toca (le cambian el titulo)',
        js: (js) => mutar(js,
            "    var heroTitulo = esIngreso ? 'El ingreso, bajo control' : 'Talento humano bajo control';",
            "    var heroTitulo = 'Talento humano';",
            'mordida 12')
    }
];

// -- La corrida ---------------------------------------------------------------
(async function () {
    console.log('── 1 · el codigo real ─────────────────────────────────────────');
    const res = await correr(ORIGINAL.js, ORIGINAL.css, ORIGINAL.shellHtml, ORIGINAL.shell, ORIGINAL.helper);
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
        const helper = m.helper ? m.helper(ORIGINAL.helper) : ORIGINAL.helper;
        let r;
        try {
            r = await correr(js, css, ORIGINAL.shellHtml, shell, helper);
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
    console.log('\n✅ Gestion Humana: las 3 metricas del Resumen son una card dentro de otra,');
    console.log('   el chip dice lo que falta y la curva cuenta los ultimos 12 meses.');
})();
