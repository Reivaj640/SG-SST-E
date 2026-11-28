// test-archivo-retencion-cards-v2.js
// Las 4 tarjetas de indicadores del modulo "Archivo y Retencion Documental"
// (submodulo 2.5.1 de Gestion Integral) deben seguir el diseno "card dentro de
// card" (el mismo de Recursos 📦1113, Capacitaciones 📦1119, Objetivos y Metas
// 📦1120, el home de Gestion Integral 📦1121, Evaluacion Inicial 📦1122,
// Verificacion 📦1123 y Plan de Trabajo 📦1124).
//
// -- Por que este test existe --
// La ronda del 28-nov-2026 llevo el diseno a este modulo. Lo que cambia:
//   1. Las 4 tarjetas (Total, Documentos, Registros y Archivo muerto) dejan de
//      ser una card plana con icono y pasan a ser card dentro de card: la
//      EXTERNA toma el tono suave y envuelve a la INTERNA (clara), que lleva
//      rotulo, valor + chip, bajada y curva. El pie vive en la externa, FUERA
//      de la interna.
//   2. Cada curva es el desglose de SU propio numero, y las cuatro dimensiones
//      son DISTINTAS y excluyentes: Total por disposicion final, Documentos por
//      ano de creacion, Registros por tiempo de retencion y Muertos por tipo.
//   3. "Sin dato" NO es un 0: una tarjeta sin desglose (el archivo muerto en 0)
//      dibuja la linea de puntos, nunca una curva plana inventada.
//   4. Los pies llevan al detalle de SU dato: el de Total limpia los filtros,
//      los de Documentos y Registros filtran la tabla por su tipo (por eso
//      aparece el filtro por tipo) y el de Muertos usa el filtro que ya
//      existia.
//   5. El CSS va scopeado bajo .kpis y solo con los tokens del modulo (este
//      modulo SI tiene modo oscuro: los tokens ya se invierten solos).
//
// Que comprueba, por CONTENIDO (nunca por numero de linea) y con el JS REAL
// ejecutado en un vm (no mirando el texto):
//   1. Las 4 tarjetas son card dentro de card y el pie queda FUERA de la interna.
//   2. Las curvas son honestas: cada serie SUMA el numero de su tarjeta.
//   3. El reparto por tipo de los muertos es EXCLUYENTE.
//   4. Sin dato se dibuja como linea de puntos, no como un 0.
//   5. Los pies llevan a SU destino y no hablan con el padre.
//   6. El filtro por tipo existe y es simetrico con los demas.
//   7. El CSS es scopeado, usa tokens y el destello es propio del modulo.
//   8. Los 3 sellos suben.
//   9. Mordidas: el test se cae cuando se rompe el diseno a proposito.
//
// Uso: node main/test-archivo-retencion-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const DIR = path.join(RAIZ, 'modules', 'gestion-integral', 'archivo-retencion');

const ORIGINAL = {
    html: fs.readFileSync(path.join(DIR, 'index.html'), 'utf8'),
    css: fs.readFileSync(path.join(DIR, 'archivo-retencion-view.css'), 'utf8'),
    js: fs.readFileSync(path.join(DIR, 'archivo-retencion-view.js'), 'utf8'),
    wrapper: fs.readFileSync(path.join(DIR, 'archivo-retencion.js'), 'utf8')
};

// Las 4 tarjetas: clave, rotulo y los ids de sus piezas.
const TARJETAS = [
    { clave: 'total', rotulo: 'Total', card: 'kpi-card-total', num: 'kpi-total', chip: 'kpi-chip-total', desc: 'kpi-desc-total', spark: 'kpi-spark-total', foot: 'kpi-foot-total' },
    { clave: 'doc', rotulo: 'Documentos', card: 'kpi-card-doc', num: 'kpi-doc', chip: 'kpi-chip-doc', desc: 'kpi-desc-doc', spark: 'kpi-spark-doc', foot: 'kpi-foot-doc' },
    { clave: 'reg', rotulo: 'Registros', card: 'kpi-card-reg', num: 'kpi-reg', chip: 'kpi-chip-reg', desc: 'kpi-desc-reg', spark: 'kpi-spark-reg', foot: 'kpi-foot-reg' },
    { clave: 'muerto', rotulo: 'Archivo muerto', card: 'kpi-card-muerto', num: 'kpi-m', chip: 'kpi-chip-m', desc: 'kpi-desc-m', spark: 'kpi-spark-m', foot: 'kpi-foot-m' }
];

// El dataset de muestra: 114 registros (42 documentos, 67 registros y 5 sin
// clasificar), 12 obsoletos y 0 muertos: los numeros que ve el usuario.
function datosMuestra(muertos, conAmbos) {
    const out = [];
    const plazos = ['1 año', '2 años', '5 años', '10 años', 'Indefinido', '', '3 meses'];
    const anios = ['2016', '2019', '2022', '2025', '2026'];
    for (let i = 0; i < 114; i++) {
        let tipoDoc = false, tipoReg = false;
        if (i < 42) tipoDoc = true;
        else if (i < 109) tipoReg = true;
        if (conAmbos && i === 0) tipoReg = true; // uno es documento Y registro a la vez
        let disposicion = '';
        if (i >= 20 && i < 32) disposicion = 'Obsoleto';
        if (muertos && muertos.indexOf(i) >= 0) disposicion = 'Muerto';
        let retencion = '';
        if (tipoReg) retencion = plazos[i % plazos.length];
        let fecha = '';
        if (tipoDoc) {
            fecha = anios[i % anios.length] + '-0' + ((i % 9) + 1) + '-1' + (i % 9);
            if (i % 7 === 3) fecha = '';
        }
        out.push({
            numero: i + 1, descripcion: 'REGISTRO ' + (i + 1), codigo: 'GT-XX-' + (100 + i),
            revision: '01', tipoDoc: tipoDoc, tipoReg: tipoReg, tipoInterno: false, tipoExterno: false,
            fechaCreacion: fecha, fechaActualizacion: '', almacenamiento: 'Carpeta fisica',
            retencion: retencion, disposicion: disposicion, hojaOrigen: 'listado maestro actualizado'
        });
    }
    return out;
}

// -- Utilidades --------------------------------------------------------------

// El codigo SIN comentarios: un check que busca "postMessage" no puede
// encontrarlo en la frase que explica por que no se usa.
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
    const mPie = bloque.indexOf('<button type="button" class="kair-kpi__foot"');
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

// El bloque del CSS de la tira v2 (desde su comentario hasta el Toolbar).
function bloqueCssV2(css) {
    const a = css.indexOf('KPI STRIP v2');
    if (a < 0) return '';
    const b = css.indexOf('TOOLBAR', a);
    if (b < 0) return '';
    return css.slice(a, b);
}

// -- El DOM simulado ---------------------------------------------------------

class NodoFalso {
    constructor(tag, id) {
        this.tagName = (tag || 'div').toUpperCase();
        this.id = id || '';
        this.children = [];
        this._html = ''; this._texto = '';
        this.style = {}; this.dataset = {}; this.attrs = {};
        this.hidden = false; this.disabled = false; this.value = '';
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
    scrollIntoView() { this.scrolls++; }
    parentElement = null;
}

// -- Corrida de la vista real ------------------------------------------------

async function correr(files, datos) {
    const checks = [];
    const ok = (nombre, cond, extra) => checks.push({ nombre: nombre, ok: !!cond, extra: extra });

    const html = files.html, css = files.css, js = files.js;

    const nodos = {};
    function nodo(id) { return nodos[id] || (nodos[id] = new NodoFalso('div', id)); }

    // Los 4 pies de las tarjetas, con su data-arc-foot.
    const pies = {};
    ['total', 'doc', 'reg', 'muerto'].forEach(k => {
        const p = new NodoFalso('button');
        p.setAttribute('data-arc-foot', k);
        pies[k] = p;
    });

    const wrap = new NodoFalso('section');
    const card = new NodoFalso('div');

    const listeners = {};
    const sandbox = {
        console: { log: function () {} }, setTimeout: setTimeout, clearTimeout: clearTimeout, Promise: Promise,
        Math: Math, Date: Date, JSON: JSON, Number: Number, String: String, Array: Array, Object: Object,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Error: Error,
        Blob: function () {}, URL: { createObjectURL: function () { return ''; } },
        requestAnimationFrame: function (fn) { return setTimeout(fn, 0); },
        document: {
            getElementById: function (id) { return nodo(id); },
            querySelector: function (sel) {
                if (sel === '.tablewrap') return wrap;
                if (sel === '.tablewrap .kair-card') return card;
                return null;
            },
            querySelectorAll: function (sel) {
                if (sel === '.kpis .kair-kpi__foot[data-arc-foot]') return Object.keys(pies).map(k => pies[k]);
                if (sel === '.kair-thbtn') return [];
                if (sel === '.kair-tipo__chip') return [];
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
        removeEventListener: function (tipo, fn) {
            if (!listeners[tipo]) return;
            listeners[tipo] = listeners[tipo].filter(f => f !== fn);
        }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.window.location = { search: '?company=Tempoactiva' };
    sandbox.URLSearchParams = URLSearchParams;
    sandbox.postMessage = function (data) { (listeners['message'] || []).forEach(fn => fn({ data: data })); };
    vm.createContext(sandbox);

    // Todo lo que la vista le manda al padre (para verificar que los pies NO
    // hablan con el padre).
    const alPadre = [];
    sandbox.window.parent = {
        postMessage: function (m) {
            if (!m || typeof m.type !== 'string') return;
            alPadre.push(m.type);
            if (m.type.slice(-8) !== '-request') return;
            const t = m.type.slice(0, -8);
            if (t === 'leer-todos') {
                sandbox.window.postMessage({
                    type: 'leer-todos-response', requestId: m.requestId,
                    payload: { success: true, data: datos }
                }, '*');
            }
        }
    };

    let arranco = true;
    try { vm.runInContext(js, sandbox, { filename: 'archivo-retencion-view.js' }); }
    catch (e) { arranco = false; ok('1) la vista arranca sin errores', false, e.message); }
    if (arranco) ok('1) la vista arranca sin errores', true);

    // Deja que el puente responda y los datos lleguen a la vista.
    await new Promise(function (r) { setTimeout(r, 0); });

    // ── 1 · La estructura: card dentro de card ───────────────────────────────
    ok('1) el HTML tiene las 4 tarjetas v2',
        (html.match(/<article class="kair-kpi kair-kpi--v2/g) || []).length === 4,
        'encontradas: ' + (html.match(/<article class="kair-kpi kair-kpi--v2/g) || []).length);

    const articles = html.split('<article class="kair-kpi kair-kpi--v2').slice(1).map(a => a.split('</article>')[0]);
    articles.forEach(function (a, i) {
        const t = TARJETAS[i] || { rotulo: '#' + i, clave: '#' + i, card: '#' + i, num: '', chip: '', desc: '', spark: '', foot: '' };
        ok('1) la tarjeta ' + t.rotulo + ' es un article con id propio',
            a.indexOf('id="' + t.card + '"') >= 0, t.card);
        ok('1) la tarjeta ' + t.rotulo + ' tiene la interna (card dentro de card)',
            a.indexOf('<div class="kair-kpi__inner">') >= 0);
        ok('1) la tarjeta ' + t.rotulo + ' lleva su rotulo',
            a.indexOf('<span class="kair-kpi__label">' + t.rotulo + '</span>') >= 0, t.rotulo);
        ok('1) la tarjeta ' + t.rotulo + ' tiene valor, chip, bajada y curva',
            a.indexOf('id="' + t.num + '"') >= 0 && a.indexOf('id="' + t.chip + '"') >= 0 &&
            a.indexOf('id="' + t.desc + '"') >= 0 && a.indexOf('id="' + t.spark + '"') >= 0);
        ok('1) la tarjeta ' + t.rotulo + ' tiene su pie', a.indexOf('id="' + t.foot + '"') >= 0);
        ok('1) el pie de ' + t.rotulo + ' vive FUERA de la interna', pieFueraDeLaInterna(a));
        ok('1) el pie de ' + t.rotulo + ' es un boton con data-arc-foot',
            /<button type="button" class="kair-kpi__foot" data-arc-foot="(total|doc|reg|muerto)"/.test(a));
        ok('1) la interna de ' + t.rotulo + ' lleva rotulo, valor, chip, bajada y curva',
            /kair-kpi__label/.test(a) && /kair-kpi__num/.test(a) && /kair-kpi__chip/.test(a) &&
            /kair-kpi__sub/.test(a) && /kair-kpi__spark/.test(a));
    });

    // ── 2 · Lo que la vista PINTA con los datos de muestra ─────────────────
    ok('2) el numero de Total es el del archivo', nodo('kpi-total').textContent === '114', nodo('kpi-total').textContent);
    ok('2) el numero de Documentos es el del archivo', nodo('kpi-doc').textContent === '42', nodo('kpi-doc').textContent);
    ok('2) el numero de Registros es el del archivo', nodo('kpi-reg').textContent === '67', nodo('kpi-reg').textContent);
    ok('2) el numero de Archivo muerto es el del archivo', nodo('kpi-m').textContent === '0', nodo('kpi-m').textContent);

    ok('2) el chip de Total dice cuantos registros estan SIN disposicion',
        nodo('kpi-chip-total').textContent === 'Sin definir: 102', nodo('kpi-chip-total').textContent);
    ok('2) el chip de Documentos dice el porcentaje del total',
        nodo('kpi-chip-doc').textContent === '37% del total', nodo('kpi-chip-doc').textContent);
    ok('2) el chip de Registros dice el porcentaje del total',
        nodo('kpi-chip-reg').textContent === '59% del total', nodo('kpi-chip-reg').textContent);
    ok('2) el chip de Archivo muerto dice el porcentaje del total',
        nodo('kpi-chip-m').textContent === '0% del total', nodo('kpi-chip-m').textContent);

    ok('2) la bajada de Total dice la dimension de su curva',
        nodo('kpi-desc-total').textContent === 'Registros por disposición final', nodo('kpi-desc-total').textContent);
    ok('2) la bajada de Documentos dice la dimension de su curva',
        nodo('kpi-desc-doc').textContent === 'Documentos por año de creación', nodo('kpi-desc-doc').textContent);
    ok('2) la bajada de Registros dice la dimension de su curva',
        nodo('kpi-desc-reg').textContent === 'Registros por tiempo de retención', nodo('kpi-desc-reg').textContent);
    ok('2) la bajada de Archivo muerto dice que no hay ninguno',
        nodo('kpi-desc-m').textContent === 'Ninguno con disposición Muerta', nodo('kpi-desc-m').textContent);

    ok('2) el pie de Total dice cuantos hay', nodo('kpi-foot-total').textContent === 'Ver los 114', nodo('kpi-foot-total').textContent);
    ok('2) el pie de Documentos dice cuantos hay', nodo('kpi-foot-doc').textContent === 'Ver los 42', nodo('kpi-foot-doc').textContent);
    ok('2) el pie de Registros dice cuantos hay', nodo('kpi-foot-reg').textContent === 'Ver los 67', nodo('kpi-foot-reg').textContent);
    ok('2) el pie de Archivo muerto dice que filtre', nodo('kpi-foot-m').textContent === 'Filtrar los muertos', nodo('kpi-foot-m').textContent);

    // ── 3 · Las curvas: SVG nativo, honestas y sin inventar dato ─────────────
    ok('3) las curvas viven en un div (no hay canvas en el markup)', html.indexOf('<canvas') < 0);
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
        nodo('kpi-spark-total').innerHTML.indexOf('kair-kpi__spark__line') >= 0);
    ok('3) sin dato NO es un 0: la curva de Archivo muerto es la linea de puntos',
        nodo('kpi-spark-m').innerHTML.indexOf('kair-kpi__spark__line') < 0 &&
        nodo('kpi-spark-m').innerHTML.indexOf('stroke-dasharray="3 4"') >= 0);
    ok('3) la curva de Archivo muerto no inventa valores',
        nodo('kpi-spark-m').innerHTML.indexOf('<path') < 0);

    // ── 4 · Las series: cada una SUMA el numero de SU tarjeta ───────────────
    // Las funciones de serie se extraen del archivo real y se evaluan con el
    // dataset de muestra: no se mira el texto, se corre el codigo.
    const series = extraerSeries(js, datos);
    ok('4) se pudieron extraer las 4 series del JS real', series !== null);
    if (series) {
        const suma = a => a.reduce((x, y) => x + y, 0);
        ok('4) la serie de la disposicion SUMA el total',
            suma(series.disp.values) === 114, 'serie=' + series.disp.values.join(',') + ' suma=' + suma(series.disp.values));
        ok('4) la serie de los anos SUMA los documentos',
            suma(series.anios.values) === 42, 'serie=' + series.anios.values.join(',') + ' suma=' + suma(series.anios.values));
        ok('4) la serie de la retencion SUMA los registros',
            suma(series.ret.values) === 67, 'serie=' + series.ret.values.join(',') + ' suma=' + suma(series.ret.values));
        ok('4) la serie del tipo de los muertos SUMA los muertos',
            suma(series.muerto.values) === 0, 'serie=' + series.muerto.values.join(','));
        ok('4) la disposicion trae los 3 bloques canonicos',
            series.disp.labels.join(',') === 'Sin definir,Obsoleto,Muerto', series.disp.labels.join(','));
        ok('4) la retencion ordena los plazos canonicos',
            series.ret.labels.indexOf('1 año') >= 0 && series.ret.labels.indexOf('1 año') < series.ret.labels.indexOf('5 años'),
            series.ret.labels.join(','));
        ok('4) la retencion separa los que NO tienen plazo',
            series.ret.labels.indexOf('Sin plazo') >= 0, series.ret.labels.join(','));
        ok('4) la retencion junta los plazos desconocidos en Otros',
            series.ret.labels.indexOf('Otros') >= 0, series.ret.labels.join(','));
        ok('4) los anos solo traen los que hay (y Sin fecha si falta)',
            series.anios.labels.indexOf('Sin fecha') >= 0, series.anios.labels.join(','));
    }

    // El reparto por tipo de los muertos es EXCLUYENTE: un registro que es
    // documento Y registro cuenta una sola vez.
    const conMuertos = extraerSeries(js, datosMuestra([0, 3, 40, 70], true));
    ok('4) el reparto por tipo de los muertos es EXCLUYENTE',
        conMuertos !== null && conMuertos.muerto.values.reduce((x, y) => x + y, 0) === 4,
        conMuertos ? conMuertos.muerto.labels.map((l, i) => l + ':' + conMuertos.muerto.values[i]).join(' ') : 'no se pudo');
    ok('4) un registro que es documento Y registro va a "Ambos"',
        conMuertos !== null && conMuertos.muerto.labels.indexOf('Ambos') >= 0 &&
        conMuertos.muerto.values[conMuertos.muerto.labels.indexOf('Ambos')] === 1,
        conMuertos ? conMuertos.muerto.labels.join(',') : '');

    // ── 5 · Los pies: cada uno va a SU detalle ──────────────────────────────
    const antes = alPadre.length;
    pies.doc.click();
    ok('5) el pie de Documentos filtra la tabla por su tipo',
        nodo('f-tipo').value === 'Documento', 'f-tipo=' + nodo('f-tipo').value);
    ok('5) el pie de Documentos deja la tabla con los documentos',
        nodo('foot-count').textContent === 'de 42 registros', nodo('foot-count').textContent);
    ok('5) el pie de Documentos limpia el filtro de disposicion',
        nodo('f-disp').value === '');
    ok('5) el pie de Documentos deja ver que hay un filtro activo',
        nodo('btn-clear').hidden === false);

    pies.reg.click();
    ok('5) el pie de Registros filtra la tabla por su tipo',
        nodo('f-tipo').value === 'Registro', 'f-tipo=' + nodo('f-tipo').value);
    ok('5) el pie de Registros deja la tabla con los registros',
        nodo('foot-count').textContent === 'de 67 registros', nodo('foot-count').textContent);

    pies.total.click();
    ok('5) el pie de Total limpia los filtros',
        nodo('f-tipo').value === '' && nodo('f-disp').value === '' && nodo('f-hoja').value === '',
        'tipo=' + nodo('f-tipo').value + ' disp=' + nodo('f-disp').value);
    ok('5) el pie de Total deja la tabla con todo el archivo',
        nodo('foot-count').textContent === 'de 114 registros', nodo('foot-count').textContent);
    ok('5) sin filtros, el boton Limpiar se oculta',
        nodo('btn-clear').hidden === true);

    pies.muerto.click();
    ok('5) el pie de Archivo muerto usa el filtro de Muertos',
        nodo('f-disp').value === 'muerto', 'f-disp=' + nodo('f-disp').value);
    ok('5) el pie de Archivo muerto limpia el filtro por tipo',
        nodo('f-tipo').value === '');
    ok('5) el pie de Archivo muerto deja la tabla con los muertos',
        nodo('foot-count').textContent === 'de 0 registros', nodo('foot-count').textContent);
    ok('5) los pies NO hablan con el padre (es navegacion local)',
        alPadre.length === antes, 'mensajes nuevos: ' + alPadre.slice(antes).join(','));

    // ── 6 · El filtro por tipo: existe y es simetrico ───────────────────────
    ok('6) el HTML tiene el filtro por tipo', html.indexOf('id="f-tipo"') >= 0);
    ok('6) el filtro por tipo ofrece los 4 tipos de la vista',
        ['Documento', 'Registro', 'Interno', 'Externo'].every(function (v) {
            return nodo('f-tipo').innerHTML.indexOf('>' + v + '<') >= 0;
        }), nodo('f-tipo').innerHTML);
    ok('6) todos los elementos que el JS busca existen en el HTML',
        contratoDom(js, html) === '', contratoDom(js, html));

    // ── 7 · El CSS: scopeado, con tokens y con destello propio ─────────────
    const bloque = bloqueCssV2(css);
    ok('7) el CSS trae la seccion de la tira v2', bloque.length > 0);
    ok('7) la tira v2 esta scopeada bajo .kpis',
        /\.kpis \.kair-kpi\.kair-kpi--v2/.test(css) && !/^\s*\.kair-kpi\.kair-kpi--v2/m.test(bloque));
    ok('7) la tira v2 usa SOLO tokens (ningun color escrito a mano)',
        bloque.length > 0 && !/#[0-9A-Fa-f]{3,6}\b/.test(bloque) && !/rgb\(/i.test(bloque));
    ok('7) la externa toma el tono suave y la interna la superficie',
        /\.kair-kpi--v2\s*\{[^}]*background:\s*var\(--kair-surface-2\)/.test(css) &&
        /\.kair-kpi__inner\s*\{[^}]*background:\s*var\(--kair-surface\)/.test(css));
    ok('7) el pie lleva el borde con la externa',
        /\.kair-kpi__foot\s*\{[^}]*border-top:\s*1px solid var\(--kair-border\)/.test(css));
    ok('7) el pie se come el margen de la externa',
        /\.kair-kpi__foot\s*\{[^}]*margin:\s*0 calc\(var\(--kar-gap\) \* -1\)/.test(css));
    ok('7) el destello es PROPIO del modulo',
        /\.kair-card\.arc-kpi-flash/.test(css) && /@keyframes arc-kpi-flash/.test(css));
    ok('7) el modo oscuro alcanza la interna de la tarjeta',
        /\[data-theme="dark"\][^{]*\.kair-kpi \.kair-kpi__inner/.test(css) &&
        /\[data-theme="dark-legacy"\][^{]*\.kair-kpi \.kair-kpi__inner/.test(css));
    ok('7) la curva se dibuja con width:100% y height:auto',
        /\.kair-kpi__spark__svg\s*\{[^}]*width:\s*100%/.test(css) && /\.kair-kpi__spark__svg\s*\{[^}]*height:\s*auto/.test(css));

    // ── 8 · Los 3 sellos suben ─────────────────────────────────────────────
    ok('8) el iframe del contenedor lleva el sello nuevo',
        /index\.html\?v=ARCHIVO-20261128-v2-cards/.test(files.wrapper));
    ok('8) el CSS y el JS de la vista llevan el sello nuevo',
        (html.match(/\?v=ARCHIVO-20261128-v2-cards/g) || []).length === 2,
        'sellos internos: ' + (html.match(/\?v=ARCHIVO-20261128-v2-cards/g) || []).length);
    ok('8) no queda el sello viejo en la vista de las tarjetas',
        html.indexOf('ARCHIVO-20260918-premium') < 0 &&
        !/index\.html\?v=ARCHIVO-20260918-premium/.test(files.wrapper),
        'la otra vista (el dashboard) conserva su propio sello');

    return checks;
}

// -- Extraccion de las series (codigo real, no texto) ------------------------

// Se corta el bloque de las series del archivo real y se evalua con el dataset
// de muestra. Si el bloque no existe, devuelve null.
function extraerSeries(js, datos) {
    const a = js.indexOf('var TIPOS_FILTRO');
    if (a < 0) return null;
    const b = js.indexOf('function curvaArcSVG', a);
    if (b < 0) return null;
    const src = js.slice(a, b);
    const modelo = datos.map(function (d, i) {
        const partes = [];
        if (d.tipoDoc) partes.push('Documento');
        if (d.tipoReg) partes.push('Registro');
        if (d.tipoInterno) partes.push('Interno');
        if (d.tipoExterno) partes.push('Externo');
        return {
            id: 'r' + (i + 1), n: i + 1, desc: d.descripcion || '', codigo: d.codigo || '',
            rev: d.revision == null ? '' : String(d.revision), tipo: partes.join(', '),
            fcre: d.fechaCreacion || '', fact: d.fechaActualizacion || '',
            alm: d.almacenamiento || '', ret: d.retencion || '',
            disp: (d.disposicion === 'N/A' ? '' : (d.disposicion || '')), hoja: d.hojaOrigen || '', _dirty: false
        };
    });
    try {
        const fn = vm.runInNewContext(
            '(function(){' + src + '\nreturn { disp: serieDisposicion(), anios: serieAnios(), ret: serieRetencion(), muerto: serieTipoMuerto() };})()',
            {
                REGISTROS: modelo,
                norm: function (s) { return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); },
                Math: Math, Object: Object, String: String, Number: Number, Array: Array
            });
        return fn;
    } catch (e) {
        return null;
    }
}

// -- El contrato DOM: todo lo que el JS busca existe en el HTML --------------
function contratoDom(js, html) {
    const ids = [];
    const re = /\$\('([a-z0-9-]+)'\)/g;
    let m;
    while ((m = re.exec(js)) !== null) { if (ids.indexOf(m[1]) < 0) ids.push(m[1]); }
    const faltan = ids.filter(function (id) { return html.indexOf('id="' + id + '"') < 0; });
    return faltan.length === 0 ? '' : faltan.join(', ');
}

// -- Corrida normal ----------------------------------------------------------
(async function main() {
    const res = await correr(ORIGINAL, datosMuestra(null));
    const greens = res.filter(c => c.ok).length;
    res.forEach(c => { if (!c.ok) console.log('FALLA  ' + c.nombre + (c.extra ? '  [' + c.extra + ']' : '')); });
    console.log(greens + '/' + res.length + ' OK (checks)');
    if (greens !== res.length) process.exit(1);

    // -- Mordidas: cada una tiene que hacer FALLAR al menos un check ---------
    const MUT = [
        ['la tarjeta se queda plana (se quita la interna)',
            f => { f.html = f.html.split('<div class="kair-kpi__inner">').join('<div>'); }],
        ['el pie se mete dentro de la interna',
            f => { f.html = f.html.split('</div>\n        <button type="button" class="kair-kpi__foot"').join('\n        <button type="button" class="kair-kpi__foot"'); }],
        ['los pies dejan de ser botones',
            f => { f.html = f.html.split('<button type="button" class="kair-kpi__foot"').join('<div class="kair-kpi__foot"'); }],
        ['una tarjeta cambia de rotulo',
            f => { f.html = f.html.split('<span class="kair-kpi__label">Archivo muerto</span>').join('<span class="kair-kpi__label">Archivo viejo</span>'); }],
        ['se quita el filtro por tipo del markup',
            f => { f.html = f.html.split('<select class="kair-select" id="f-tipo" aria-label="Filtrar por tipo"></select>').join(''); }],
        ['el filtro por tipo no filtra la tabla',
            f => { f.js = f.js.split("      if (S.tipo && r.tipo.indexOf(S.tipo) < 0) return;").join(''); }],
        ['el filtro por tipo no se limpia',
            f => { f.js = f.js.split("S.q = ''; S.hoja = ''; S.tipo = ''; S.disp = '';").join("S.q = ''; S.hoja = ''; S.disp = '';"); }],
        ['la serie de la disposicion ya no suma el total',
            f => { f.js = f.js.split("if (!d) { cuenta['Sin definir']++; return; }").join("if (!d) { cuenta['Sin definir'] += 2; return; }"); }],
        ['la serie de los anos cuenta los registros',
            f => { f.js = f.js.split("      if (r.tipo.indexOf('Documento') < 0) return;\n      var iso").join("      var iso"); }],
        ['la serie de la retencion cuenta los documentos',
            f => { f.js = f.js.split("      if (r.tipo.indexOf('Registro') < 0) return;\n      var ret").join("      var ret"); }],
        ['el reparto por tipo de los muertos cuenta dos veces',
            f => { f.js = f.js.split("if (esDoc && esReg) cuenta['Ambos']++;").join("if (esDoc && esReg) { cuenta['Ambos']++; cuenta['Documento']++; }"); }],
        ['sin dato se dibuja como un 0',
            f => { f.js = f.js.split('var serie = (numero > 0) ? (values || []) : [];').join('var serie = (numero > 0) ? (values || []) : [0, 0, 0];'); }],
        ['el pie de Documentos deja de filtrar por su tipo',
            f => { f.js = f.js.split("else if (destino === 'doc') pieTipo('Documento');").join("else if (destino === 'doc') pieTotal();"); }],
        ['el pie de Muertos deja de usar su filtro',
            f => { f.js = f.js.split("else if (destino === 'muerto') pieMuertos();").join("else if (destino === 'muerto') pieTotal();"); }],
        ['el chip del Total miente',
            f => { f.js = f.js.split("'Sin definir: ' + st.sinDisp").join("'Sin definir: 0'"); }],
        ['el chip de Documentos miente',
            f => { f.js = f.js.split("pctArc(st.doc, st.total) + '% del total'").join("'99% del total'"); }],
        ['la bajada de Archivo muerto miente',
            f => { f.js = f.js.split("st.muertos > 0 ? 'Muertos por tipo' : 'Ninguno con disposición Muerta'").join("'Muertos por tipo'"); }],
        ['el texto del pie miente',
            f => { f.js = f.js.split("'Ver los ' + st.total").join("'Ver '"); }],
        ['se quita la llamada que pinta las tarjetas',
            f => { f.js = f.js.split('    pintarCardsArc(st);\n').join(''); }],
        ['se quita el enlace de los pies al arrancar',
            f => { f.js = f.js.split('    initArcFoots();\n').join(''); }],
        ['la curva se estira',
            f => { f.js = f.js.split('class="kair-kpi__spark__svg"').join('preserveAspectRatio="none" class="kair-kpi__spark__svg"'); }],
        ['vuelve el canvas',
            f => { f.html = f.html.split('<div class="kair-kpi__spark" id="kpi-spark-total"></div>').join('<canvas id="kpi-spark-total"></canvas>'); }],
        ['se quita el scope del CSS',
            f => { f.css = f.css.split('.kpis .kair-kpi.kair-kpi--v2 {').join('.kair-kpi.kair-kpi--v2 {'); }],
        ['se mete un color fijo en la tarjeta',
            f => { f.css = f.css.split('background: var(--kair-surface-2);').join('background: #F0F2F4;'); }],
        ['el pie pierde el borde con la externa',
            f => { f.css = f.css.split('background: none; border: 0; border-top: 1px solid var(--kair-border);').join('background: none; border: 0;'); }],
        ['el destello deja de ser propio del modulo',
            f => { f.css = f.css.split('arc-kpi-flash').join('gi-kpi-flash'); }],
        ['el modo oscuro deja de alcanzar la interna',
            f => { f.css = f.css.split('.kair-kpi .kair-kpi__inner').join('.kair-kpi__inner'); }],
        ['el sello del iframe no sube',
            f => { f.wrapper = f.wrapper.split('?v=ARCHIVO-20261128-v2-cards').join('?v=ARCHIVO-20260918-premium'); }],
        ['los sellos internos no suben',
            f => { f.html = f.html.split('?v=ARCHIVO-20261128-v2-cards').join('?v=ARCHIVO-20260918-premium'); }]
    ];

    let mordidasOk = 0;
    for (const par of MUT) {
        const nombre = par[0], mut = par[1];
        const copia = { html: ORIGINAL.html, css: ORIGINAL.css, js: ORIGINAL.js, wrapper: ORIGINAL.wrapper };
        mut(copia);
        if (copia.html === ORIGINAL.html && copia.css === ORIGINAL.css && copia.js === ORIGINAL.js && copia.wrapper === ORIGINAL.wrapper) {
            console.log('MORDIDA "' + nombre + '" NO MUTA NADA (el texto no existe)');
            process.exit(1);
        }
        const res2 = await correr(copia, datosMuestra(null));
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
