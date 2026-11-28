// test-verificacion-cards-v2.js
// Las 3 tarjetas de la tira del hero del home de "Verificación" deben seguir el
// diseño "card dentro de card" (el mismo de Recursos 📦1113, Inducciones 📦1114,
// Presupuesto 📦1117, Panel de Control 📦1118, Programa de Capacitación 📦1119,
// Objetivos y Metas 📦1120, el home de Gestión Integral 📦1121 y Evaluación
// Inicial 📦1122).
//
// ── Por que este test existe ────────────────────────────────────────────────
// La ronda del 28-nov-2026 llevo el diseño al home de Verificación. Lo que
// cambia respecto del patrón viejo:
//   1. Las 3 tarjetas (Total Actividades, Eficacia del Ciclo y Hallazgos
//      Críticos) dejan de ser una card plana con barra de progreso y pasan a
//      ser card dentro de card: la EXTERNA toma el tono suave y envuelve a la
//      INTERNA (clara), que lleva rótulo, valor + chip, bajada y curva. El pie
//      vive en la externa, fuera de la interna.
//   2. El HERO no se toca (mismo criterio de las rondas anteriores).
//   3. Cada curva es el desglose de SU propio número, en su unidad:
//      actividades -> las actividades de cada proceso (la serie SUMA el número),
//      eficacia -> el % de cada proceso (el número es su PROMEDIO), hallazgos ->
//      los hallazgos por estado (el PRIMER punto ES el número).
//   4. La curva de eficacia es un PORCENTAJE, así que tiene TECHO FIJO 100.
//   5. "Sin dato" NO es un 0: si el número viene de un ciclo real, ese promedio
//      ya no lo desglosa y la curva sale como línea de puntos.
//   6. El esqueleto tiene que CRECER con la card en la misma ronda (si no, al
//      llegar los datos todo salta de lugar).
//
// Que comprueba, por CONTENIDO (nunca por número de línea) y con el JS REAL
// ejecutado en un vm (no mirando el texto):
//   1. Las 3 tarjetas son card dentro de card y el pie queda FUERA de la interna.
//   2. El hero sigue intacto.
//   3. Las curvas son honestas: cada una desglosa SU número.
//   4. La curva escala uniforme, con techo 100, y no inventa dato.
//   5. Los pies llevan a su destino (y el de eficacia al título EXACTO del
//      maestro de renderer.js) y NO hablan con el padre.
//   6. El CSS es scopeado al módulo y usa tokens (el oscuro se invierte solo).
//   7. El sello (index.html).
//   8. Mordidas: el test se cae cuando se rompe el diseño a propósito.
//
// Uso: node main/test-verificacion-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const HOME = path.join(RAIZ, 'modules', 'verificacion', 'verificacion-home.js');
const INDEX = path.join(RAIZ, 'index.html');
const RENDERER = path.join(RAIZ, 'renderer.js');

const ORIGINAL = {
    js: fs.readFileSync(HOME, 'utf8'),
    idx: fs.readFileSync(INDEX, 'utf8'),
    renderer: fs.readFileSync(RENDERER, 'utf8')
};

// ── Utilidades ──────────────────────────────────────────────────────────────

// El código SIN comentarios: un check que busca "postMessage" no puede
// encontrarlo en la frase que explica por qué no se usa.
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

// El maestro de submódulos de Verificación tal como está en renderer.js.
function maestroVerificacion(src) {
    const a = src.indexOf('"Verificación": [');
    if (a < 0) return [];
    const b = src.indexOf(']', a);
    if (b < 0) return [];
    const bloque = src.slice(a, b);
    const out = [];
    const re = /"([^"]+)"/g;
    let m;
    while ((m = re.exec(bloque)) !== null) {
        if (m.index === 0) continue;
        out.push(m[1]);
    }
    return out;
}

// ── DOM mínimo ──────────────────────────────────────────────────────────────
function crearEl(tag, id) {
    const el = {
        tagName: tag || 'div',
        id: id || '',
        className: '',
        textContent: '',
        _attrs: {},
        _listeners: {},
        _children: [],
        _html: '',
        _scrolled: false,
        scrollIntoView: function () { this._scrolled = true; },
        closest: function () { return null; },
        setAttribute: function (k, v) { this._attrs[k] = v; },
        getAttribute: function (k) { return this._attrs[k] === undefined ? null : this._attrs[k]; },
        addEventListener: function (ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); },
        click: function () { (this._listeners.click || []).forEach(fn => fn.call(this, { stopPropagation: function () {} })); },
        appendChild: function (hijo) { this._children.push(hijo); return hijo; },
        querySelector: function () { return null; },
        querySelectorAll: function () { return []; }
    };
    Object.defineProperty(el, 'innerHTML', {
        get: function () {
            if (this._children.length) return this._children.map(c => htmlDe(c)).join('');
            return this._html;
        },
        set: function (v) { this._html = String(v); this._children = []; }
    });
    el.classList = {
        _c: [],
        add: function (c) { if (this._c.indexOf(c) === -1) this._c.push(c); },
        remove: function (c) { this._c = this._c.filter(x => x !== c); },
        contains: function (c) { return this._c.indexOf(c) !== -1; }
    };
    return el;
}

// El HTML de un nodo INCLUDING su id y su clase (en el DOM real la clase
// vive en el elemento, no dentro de su innerHTML).
function htmlDe(el) {
    if (!el) return '';
    const id = el.id ? ' id="' + el.id + '"' : '';
    const clase = el.className ? ' class="' + el.className + '"' : '';
    return '<' + el.tagName + id + clase + '>' + el.innerHTML + '</' + el.tagName + '>';
}

// ── El JS REAL, ejecutado en un vm ──────────────────────────────────────────
const MAESTRO = maestroVerificacion(ORIGINAL.renderer);
const TITULO_613 = MAESTRO.filter(s => s.indexOf('6.1.3') === 0)[0];

async function ejecutarVm(js, fixture) {
    const f = fixture || {};
    const els = {};
    (f.elementos || []).forEach(id => { els[id] = crearEl('div', id); });
    Object.keys(f.anclas || {}).forEach(id => { els[id] = f.anclas[id]; });
    const pies = f.pies || [];
    const navegaciones = [];

    const sandbox = {
        console: { log: function () {}, warn: function () {}, error: function () {} },
        setTimeout: function () { return 0; },
        clearTimeout: function () {},
        Math: Math, Number: Number, Array: Array, Object: Object, Date: Date,
        isFinite: isFinite, JSON: JSON, String: String, parseInt: parseInt,
        document: {
            getElementById: function (id) { return els[id] ? els[id] : null; },
            querySelectorAll: function (sel) {
                if (sel.indexOf('kair-metric-foot') !== -1) return pies;
                return [];
            },
            querySelector: function () { return null; },
            createElement: function (tag) { return crearEl(tag); },
            head: { appendChild: function () {} },
            body: { appendChild: function () {} },
            documentElement: { appendChild: function () {} }
        },
        __navegaciones: navegaciones
    };
    sandbox.globalThis = sandbox;
    sandbox.window = sandbox;
    sandbox.parent = { postMessage: function () { sandbox.__postMessage = true; } };
    sandbox.showSubmoduleContent = function (contenedor, modulo, sub) {
        navegaciones.push({ contenedor: contenedor, modulo: modulo, sub: sub });
    };

    try {
        vm.createContext(sandbox);
        vm.runInContext(js, sandbox, { filename: 'verificacion-home.js' });
    } catch (e) {
        return { error: 'no se pudo ejecutar el JS real: ' + e.message };
    }

    const Ctor = sandbox.VerificacionHome;
    if (typeof Ctor !== 'function') return { error: 'no se exportó la clase VerificacionHome' };

    const container = crearEl('div');
    const inst = new Ctor(container, 'Verificación', f.submodules || MAESTRO, 'Empresa');
    inst.cicloActivoProgreso = f.cicloActivoProgreso || 0;
    inst.cicloActivoId = f.cicloActivoId || null;

    const salida = { error: null, navegaciones: navegaciones, inst: inst, container: container, elementos: els };
    Object.defineProperty(salida, 'postMessage', {
        get: function () { return !!sandbox.__postMessage; }
    });

    try {
        await inst.renderMainArea(container);
    } catch (e) {
        salida.error = 'renderMainArea: ' + e.message;
        return salida;
    }

    // El health es el primer hijo que se colgó en el contenedor.
    const health = container._children[0];
    salida.health = health ? htmlDe(health) : '';
    salida.contenido = container._children[1] ? htmlDe(container._children[1]) : '';
    salida.modulos = container._children[2] ? htmlDe(container._children[2]) : '';

    try {
        salida.serie = inst._serieTira(
            [
                { code: '6.1.1', name: 'Definición de Indicadores', total: 18, completados: 14, pendientes: 4 },
                { code: '6.1.2', name: 'Auditoría Anual', total: 4, completados: 3, pendientes: 1 },
                { code: '6.1.3', name: 'Revisión Alta Dirección', total: 6, completados: 4, pendientes: 2 },
                { code: '6.1.4', name: 'Planificación Auditoría', total: 3, completados: 2, pendientes: 1 }
            ],
            { criticos: 3, abiertos: 7, cerrados: 24 }
        );
    } catch (e) { salida.error = '_serieTira: ' + e.message; return salida; }

    try {
        salida.curvaPlana = inst._curvaSVG([50, 50], 'u1', 100);
        salida.curvaVacia = inst._curvaSVG([], 'u2', 100);
        salida.curvaUnPunto = inst._curvaSVG([60], 'u3', 100);
        salida.curvaSinTecho = inst._curvaSVG([50, 50], 'u4');
    } catch (e) { salida.error = '_curvaSVG: ' + e.message; return salida; }

    try {
        salida.chipConTono = inst._chipHTML('warning', 'x');
        salida.chipSinTono = inst._chipHTML('', 'x');
    } catch (e) { salida.error = '_chipHTML: ' + e.message; return salida; }

    try {
        salida.sub613 = inst._submoduloPorCodigo('6.1.3');
        salida.subInexistente = inst._submoduloPorCodigo('9.9.9');
    } catch (e) { salida.error = '_submoduloPorCodigo: ' + e.message; return salida; }

    return salida;
}

// ── Checks ──────────────────────────────────────────────────────────────────
const checks = [];
function ok(nombre, cond, extra) {
    checks.push({ nombre: nombre, ok: !!cond, extra: extra === undefined ? '' : String(extra) });
}

// El bloque de CSS nuevo (la hoja inyectada por injectStyles).
function bloqueCss(js) {
    const i = js.indexOf('.verificacion-home .kair-health .kair-metric-card.kair-metric-card--v2');
    if (i < 0) return '';
    const fin = js.indexOf('\n        `;', i);
    return fin < 0 ? js.slice(i) : js.slice(i, fin);
}

// Los chips de la tira, en orden: [{clase, texto}].
function chipsDe(html) {
    const re = /class="kair-metric-badge([^"]*)"[^>]*>([^<]*)</g;
    const salida = [];
    let m;
    while ((m = re.exec(html)) !== null) salida.push({ clase: m[1].trim(), texto: m[2].trim() });
    return salida;
}

// El "y" del ultimo punto de una curva SVG.
function yDelUltimoPunto(svg) {
    const re = /class="kair-spark__dot" cx="[\d.]+" cy="([\d.]+)"/g;
    let m, ultimo = null;
    while ((m = re.exec(svg)) !== null) ultimo = parseFloat(m[1]);
    return ultimo;
}

async function correr(source, idxHtml) {
    checks.length = 0;
    const idx = idxHtml || ORIGINAL.idx;
    const cssNuevo = bloqueCss(source);

    // ── 0 · Estructura del archivo ───────────────────────────────────────────
    ok('0) el home ya trae el diseño v2 de las tarjetas', source.indexOf('kair-metric-card--v2') !== -1);
    ok('0) el home NO habla con el padre por postMessage (en el CODIGO, no en un comentario)',
        sinComentarios(source).indexOf('postMessage') === -1);

    // ── 1 · La estructura: card dentro de card ───────────────────────────────
    const r = await ejecutarVm(source, {
        elementos: ['ver-spark-actividades', 'ver-spark-eficacia', 'ver-spark-hallazgos']
    });
    ok('1) el JS real se ejecuta sin errores', !r.error, r.error || '');
    if (r.error) return checks;

    const tira = r.health;
    ok('1) las 3 tarjetas de la tira son v2',
        (tira.match(/class="kair-metric-card kair-metric-card--v2"/g) || []).length === 3,
        'encontradas: ' + (tira.match(/class="kair-metric-card kair-metric-card--v2"/g) || []).length);
    ok('1) cada tarjeta abre con la interna (card dentro de card)',
        (tira.match(/<div class="kair-metric-inner">/g) || []).length === 3,
        'internas: ' + (tira.match(/<div class="kair-metric-inner">/g) || []).length);
    ok('1) el pie vive FUERA de la interna',
        (function () {
            const partes = tira.split('class="kair-metric-card kair-metric-card--v2"');
            if (partes.length < 4) return false;
            return partes.slice(1).every(function (p) {
                const abre = p.indexOf('<div class="kair-metric-inner">');
                const pie = p.indexOf('class="kair-metric-foot"');
                if (abre === -1 || pie === -1 || pie <= abre) return false;
                return p.slice(abre, pie).indexOf('</div>') !== -1;
            });
        })());
    ok('1) la interna lleva rotulo, valor + chip, bajada y curva',
        (tira.match(/class="kair-metric-head"/g) || []).length === 3 &&
        (tira.match(/class="kair-metric-row"/g) || []).length === 3 &&
        (tira.match(/class="kair-metric-value"/g) || []).length === 3 &&
        (tira.match(/class="kair-metric-badge/g) || []).length === 3 &&
        (tira.match(/class="kair-metric-desc"/g) || []).length === 3 &&
        (tira.match(/class="kair-spark" id="ver-spark-/g) || []).length === 3);
    ok('1) el pie es un boton con data-ver-foot',
        (tira.match(/<button type="button" class="kair-metric-foot" data-ver-foot="/g) || []).length === 3);
    ok('1) las 3 tarjetas conservan sus ids',
        ['ver-card-actividades', 'ver-card-eficacia', 'ver-card-hallazgos'].every(id => tira.indexOf('id="' + id + '"') !== -1) &&
        ['ver-spark-actividades', 'ver-spark-eficacia', 'ver-spark-hallazgos'].every(id => tira.indexOf('id="' + id + '"') !== -1));

    // ── 2 · Lo que salió y lo que NO se tocó ────────────────────────────────
    ok('2) la barra de progreso salió de las tarjetas', tira.indexOf('kair-progress') === -1);
    ok('2) el hero sigue intacto (rotulo, mensaje y score)',
        tira.indexOf('CUMPLIMIENTO DE VERIFICACIÓN') !== -1 &&
        tira.indexOf('23/31 actividades completadas') !== -1 &&
        tira.indexOf('kair-hero-score') !== -1);
    ok('2) al hero NO le colgaron curva, chip ni pie',
        (function () {
            const a = tira.indexOf('kair-hero-eyebrow');
            const b = tira.indexOf('kair-metric-card--v2');
            if (a < 0 || b < 0 || b <= a) return false;
            const zona = tira.slice(a, b);
            return zona.indexOf('kair-spark') === -1 && zona.indexOf('kair-metric-foot') === -1 &&
                zona.indexOf('kair-metric-badge') === -1;
        })());

    // ── 3 · Los números que ya estaban ──────────────────────────────────────
    ok('3) los 3 valores grandes siguen siendo los de antes (31 · 72% · 3)',
        /class="kair-metric-value">31</.test(tira) &&
        /class="kair-metric-value">72<span class="kair-metric-unit">%<\/span></.test(tira) &&
        /class="kair-metric-value">3</.test(tira));
    const chips = chipsDe(tira);
    ok('3) el chip de actividades dice cuantas están completadas',
        chips[0] && chips[0].texto === '23 de 31 completadas', chips[0] ? chips[0].texto : 'sin chip');
    ok('3) el chip de eficacia dice cuantos procesos se promedian',
        chips[1] && chips[1].texto === '4 procesos promediados', chips[1] ? chips[1].texto : 'sin chip');
    ok('3) el chip de hallazgos cuenta abiertos y cerrados',
        chips[2] && chips[2].texto === '7 abiertos · 24 cerrados', chips[2] ? chips[2].texto : 'sin chip');
    ok('3) el tono del chip de hallazgos es rojo (hay críticos)',
        chips[2] && chips[2].clase === 'kair-metric-badge--danger', chips[2] ? chips[2].clase : 'sin chip');

    // ── 4 · El CSS ───────────────────────────────────────────────────────────
    ok('4) las reglas nuevas viven bajo .verificacion-home .kair-health',
        cssNuevo.indexOf('.verificacion-home .kair-health .kair-metric-card.kair-metric-card--v2') !== -1 &&
        (cssNuevo.match(/\.verificacion-home \.kair-health/g) || []).length >= 12,
        'reglas: ' + (cssNuevo.match(/\.verificacion-home \.kair-health/g) || []).length);
    ok('4) los tonos salen de tokens (no de colores fijos)',
        (cssNuevo.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length === 0,
        (cssNuevo.match(/#[0-9a-fA-F]{3,8}\b/g) || []).join(','));
    ok('4) NO se invento un bloque de tema oscuro (los tokens se invierten solos)',
        (cssNuevo.match(/data-theme/g) || []).length === 0);
    ok('4) la interna es clara y la externa toma el tono suave',
        /background:\s*var\(--kair-card\)/.test(cssNuevo) && /background:\s*var\(--kair-soft\)/.test(cssNuevo));
    ok('4) el CSS no se cuelga de :root (los tokens se resuelven en el ambito)',
        (cssNuevo.match(/:root/g) || []).length === 0);
    ok('4) el esqueleto CRECE con la card (misma clase real, mismo alto)',
        /\.verificacion-home \.kair-health \.kair-metric-card \{[^}]*min-height:\s*clamp\(200px, 17vw, 224px\)/.test(cssNuevo));
    ok('4) el destello del pie es PROPIO del modulo',
        cssNuevo.indexOf('.verificacion-home .kair-card.ver-kpi-flash') !== -1 &&
        cssNuevo.indexOf('@keyframes ver-kpi-flash') !== -1);
    ok('4) la curva escala uniforme (width 100% + height auto, nunca preserveAspectRatio)',
        /width:\s*100%;/.test(cssNuevo) && /height:\s*auto;/.test(cssNuevo) &&
        sinComentarios(source).indexOf('preserveAspectRatio') === -1);

    // ── 5 · Los sellos ───────────────────────────────────────────────────────
    ok('5) index.html pide el script con el sello de esta ronda',
        idx.indexOf('modules/verificacion/verificacion-home.js?v=VERIFICACION-20261128-v2-cards') !== -1);

    // ── 6 · Las curvas son honestas ──────────────────────────────────────────
    const serie = r.serie;
    ok('6) la serie de actividades trae un punto por proceso',
        serie.act.length === 4, 'len=' + serie.act.length);
    ok('6) la serie de actividades SUMA el número de su tarjeta (31)',
        serie.act.reduce((a, b) => a + b, 0) === 31, 'suma=' + serie.act.reduce((a, b) => a + b, 0));
    ok('6) la serie de eficacia trae el % de cada proceso',
        serie.efi.join(',') === '78,75,67,67', serie.efi.join(','));
    ok('6) el número de eficacia es el PROMEDIO de la serie que lo desglosa',
        Math.round(serie.efi.reduce((a, b) => a + b, 0) / serie.efi.length) === 72,
        'promedio=' + (serie.efi.reduce((a, b) => a + b, 0) / serie.efi.length));
    ok('6) la serie de hallazgos trae un punto por estado',
        serie.hall.join(',') === '3,7,24', serie.hall.join(','));
    ok('6) el PRIMER punto de la serie de hallazgos ES el número de su tarjeta',
        serie.hall[0] === 3, 'primero=' + serie.hall[0]);

    // ── 7 · La curva: escala uniforme, techo 100 y sin inventar dato ──────────
    ok('7) la curva escala uniforme (viewBox fijo + width/height auto en el CSS)',
        /viewBox="0 0 200 34"/.test(r.curvaPlana) && cssNuevo.indexOf('height: auto') !== -1);
    ok('7) la curva de eficacia tiene TECHO 100: una serie plana de 50% no toca el techo',
        (function () {
            const y = yDelUltimoPunto(r.curvaPlana);
            return y !== null && y > 10 && y < 22;
        })(), 'y=' + yDelUltimoPunto(r.curvaPlana));
    ok('7) sin tope, la misma serie se pegaria al techo (por eso el tope es un dato)',
        (function () {
            const y = yDelUltimoPunto(r.curvaSinTecho);
            return y !== null && y < 10;
        })(), 'y=' + yDelUltimoPunto(r.curvaSinTecho));
    ok('7) sin dato no hay curva: sale la linea de puntos, no un invento',
        r.curvaVacia.indexOf('stroke-dasharray="3 4"') !== -1 &&
        r.curvaVacia.indexOf('kair-spark__line') === -1);
    ok('7) un solo dato medido se dibuja como punto + halo (no como linea de puntos)',
        r.curvaUnPunto.indexOf('kair-spark__dot') !== -1 &&
        r.curvaUnPunto.indexOf('kair-spark__halo') !== -1 &&
        r.curvaUnPunto.indexOf('kair-spark__line') === -1);
    ok('7) la curva de eficacia se PINTA con techo 100 (no pegada al borde)',
        (function () {
            const y = yDelUltimoPunto(r.elementos['ver-spark-eficacia'].innerHTML);
            return y !== null && y > 10 && y < 22;
        })(), 'y=' + yDelUltimoPunto(r.elementos['ver-spark-eficacia'].innerHTML));
    ok('7) el chip sin tono es el verde base y con tono lleva su clase',
        r.chipSinTono === '<span class="kair-metric-badge">x</span>' &&
        r.chipConTono === '<span class="kair-metric-badge kair-metric-badge--warning">x</span>',
        r.chipSinTono + ' | ' + r.chipConTono);

    // ── 8 · Los pies van a su destino ────────────────────────────────────────
    const chartCard = crearEl('div');
    const radarCard = crearEl('div');
    const anclaChart = crearEl('div');
    anclaChart.closest = function (sel) { return sel === '.kair-card' ? chartCard : null; };
    radarCard.closest = function (sel) { return sel === '.kair-card' ? radarCard : null; };
    const pieAct = crearEl('button');
    pieAct.setAttribute('data-ver-foot', 'actividades');
    const pieEfi = crearEl('button');
    pieEfi.setAttribute('data-ver-foot', 'eficacia');
    const pieHall = crearEl('button');
    pieHall.setAttribute('data-ver-foot', 'hallazgos');

    const rPies = await ejecutarVm(source, {
        elementos: ['ver-spark-actividades', 'ver-spark-eficacia', 'ver-spark-hallazgos'],
        anclas: { 'ver-chart-cumplimiento': anclaChart, 'ver-radar': radarCard },
        pies: [pieAct, pieEfi, pieHall]
    });
    ok('8) el home con pies se ejecuta sin errores', !rPies.error, rPies.error || '');

    if (!rPies.error) {
        pieAct.click();
        ok('8) el pie de actividades baja al gráfico de cumplimiento (scroll + destello)',
            anclaChart._scrolled === true && chartCard.classList.contains('ver-kpi-flash'),
            'scrolled=' + anclaChart._scrolled + ' flash=' + chartCard.classList.contains('ver-kpi-flash'));
        pieEfi.click();
        ok('8) el pie de eficacia abre el submódulo 6.1.3 con el título EXACTO del maestro',
            rPies.navegaciones.length === 1 && rPies.navegaciones[0].sub === TITULO_613,
            rPies.navegaciones.map(n => n.sub).join(' | '));
        ok('8) el pie de eficacia abre el módulo correcto',
            rPies.navegaciones.length === 1 && rPies.navegaciones[0].modulo === 'Verificación',
            rPies.navegaciones.map(n => n.modulo).join(' | '));
        pieHall.click();
        ok('8) el pie de hallazgos baja al panel "En tu radar" (scroll + destello)',
            radarCard._scrolled === true && radarCard.classList.contains('ver-kpi-flash'),
            'scrolled=' + radarCard._scrolled + ' flash=' + radarCard.classList.contains('ver-kpi-flash'));
        ok('8) los pies NO hablan con el padre', !rPies.postMessage);
        ok('8) el maestro de renderer.js tiene un 6.1.3 (el destino del pie existe)',
            MAESTRO.filter(s => s.indexOf('6.1.3') === 0).length === 1, MAESTRO.join(' | '));
    }

    // ── 9 · Con ciclo real la curva NO inventa el desglose ───────────────────
    const rCiclo = await ejecutarVm(source, {
        elementos: ['ver-spark-actividades', 'ver-spark-eficacia', 'ver-spark-hallazgos'],
        pies: [],
        cicloActivoProgreso: 42,
        cicloActivoId: 'REV-2026-01'
    });
    ok('9) con ciclo real, la serie de eficacia queda vacía (no es un desglose inventado)',
        !rCiclo.error && rCiclo.serie.efi.length === 0,
        rCiclo.error || JSON.stringify(rCiclo.serie.efi));
    const chipsCiclo = chipsDe(rCiclo.health || '');
    ok('9) con ciclo real, el chip de eficacia dice "Ciclo real"',
        chipsCiclo[1] && chipsCiclo[1].texto === 'Ciclo real',
        chipsCiclo[1] ? chipsCiclo[1].texto : 'sin chip');
    ok('9) con ciclo real, la bajada nombra el ciclo',
        (rCiclo.health || '').indexOf('Ciclo: REV-2026-01') !== -1);
    ok('9) con ciclo real, las otras dos series NO cambian',
        !rCiclo.error && rCiclo.serie.act.join(',') === '18,4,6,3' &&
        rCiclo.serie.hall.join(',') === '3,7,24');

    // ── 10 · El submódulo inexistente no se inventa ──────────────────────────
    ok('10) un código de submódulo que no existe devuelve null (no se navega a cualquier lado)',
        r.subInexistente === null, String(r.subInexistente));
    ok('10) el 6.1.3 se resuelve con el título del maestro',
        r.sub613 === TITULO_613, String(r.sub613));

    return checks;
}

// ── Corrida normal ──────────────────────────────────────────────────────────
(async function main() {
    const fallan = await correr(ORIGINAL.js);
    const greens = fallan.filter(c => c.ok).length;
    fallan.forEach(c => { if (!c.ok) console.log('FALLA  ' + c.nombre + (c.extra ? '  [' + c.extra + ']' : '')); });
    console.log(greens + '/' + fallan.length + ' OK (checks)');
    if (greens !== fallan.length) process.exit(1);

    // ── Mordidas: cada una tiene que hacer FALLAR al menos un check ────────
    const MUT = [
        ['se quita el scope del CSS',
            f => { f.js = f.js.split('.verificacion-home .kair-health .kair-metric-card.kair-metric-card--v2').join('.kair-metric-card--v2'); }],
        ['se mete un color fijo en la card nueva',
            f => { f.js = f.js.split('background: var(--kair-card);').join('background: #FFFFFF;'); }],
        ['vuelve la barra de progreso',
            f => { f.js = f.js.split('class="kair-spark" id="').join('class="kair-progress" id="'); }],
        ['se estira el SVG',
            f => { f.js = f.js.split('class="kair-spark__svg"').join('preserveAspectRatio="none" class="kair-spark__svg"'); }],
        ['la curva se inventa el dato (dibuja aunque no haya serie)',
            f => { f.js = f.js.split('if (serie.length < 2) {').join('if (serie.length < 0) {'); }],
        ['la serie de actividades ya no suma el número de su tarjeta',
            f => { f.js = f.js.split('act.push(submStats[i].total);').join('act.push(submStats[i].completados);'); }],
        ['la curva pierde el techo fijo',
            f => { f.js = f.js.split('const topes = [null, 100, null];').join('const topes = [null, null, null];'); }],
        ['la serie de eficacia usa el promedio aunque el numero venga de un ciclo real',
            f => { f.js = f.js.split('const hayCicloReal = this.cicloActivoProgreso > 0;').join('const hayCicloReal = false;'); }],
        ['el pie abre el submódulo equivocado',
            f => { f.js = f.js.split('self._submoduloPorCodigo(\'6.1.3\')').join('self._submoduloPorCodigo(\'6.1.1\')'); }],
        ['el pie de hallazgos cuelga de otra tarjeta',
            f => { f.js = f.js.split('destino === \'actividades\' ? \'ver-chart-cumplimiento\' : \'ver-radar\'').join('destino === \'actividades\' ? \'ver-chart-cumplimiento\' : \'ver-chart-cumplimiento\''); }],
        ['el pie habla con el padre por postMessage',
            f => { f.js = f.js.split('showSubmoduleContent(self.container, self.moduleName, sub);').join('window.parent.postMessage({ tipo: \'abrir\' }, \'*\');'); }],
        ['el esqueleto no crece con la card',
            f => { f.js = f.js.split('.verificacion-home .kair-health .kair-metric-card {').join('.verificacion-home .kair-health .kair-metric-card--v2 {'); }],
        ['el destello del pie deja de ser propio del módulo',
            f => { f.js = f.js.split('.verificacion-home .kair-card.ver-kpi-flash').join('.verificacion-home .kair-card.gi-kpi-flash'); }],
        ['el sello no sube en index.html',
            f => { f.idx = f.idx.split('VERIFICACION-20261128-v2-cards').join('VERIFICACION-20260918-bar-chart-html'); }],
        ['el chip de actividades pierde el dato',
            f => { f.js = f.js.split('this._chipHTML(tonoAct, totalCompletados + \' de \' + totalActividades + \' completadas\')').join('this._chipHTML(tonoAct, \'completadas\')'); }],
        ['la interna pierde el chip (la barra vuelve a ser el dato)',
            f => { f.js = f.js.split('+ \'    \' + (opts.chipHTML || \'\')').join('+ \'    \''); }],
        ['al hero le cuelgan curva y pie',
            f => { f.js = f.js.split('<div class="kair-hero-eyebrow">CUMPLIMIENTO DE VERIFICACIÓN</div>').join('<div class="kair-hero-eyebrow">CUMPLIMIENTO DE VERIFICACIÓN</div><div class="kair-spark"></div><button class="kair-metric-foot"></button>'); }]
    ];

    let mordidasOk = 0;
    for (const par of MUT) {
        const nombre = par[0], mut = par[1];
        const copia = { js: ORIGINAL.js, idx: ORIGINAL.idx };
        mut(copia);
        if (copia.js === ORIGINAL.js && copia.idx === ORIGINAL.idx) {
            console.log('MORDIDA "' + nombre + '" NO MUTA NADA (el texto no existe)');
            continue;
        }
        const res = await correr(copia.js, copia.idx);
        const rojos = res.filter(c => !c.ok).length;
        if (rojos === 0) {
            console.log('MORDIDA "' + nombre + '" NO CAE (0 checks rojos)');
            continue;
        }
        mordidasOk++;
        console.log('mordida OK · ' + nombre + ' -> ' + rojos + '/' + res.length + ' checks rojos');
    }
    console.log(mordidasOk + '/' + MUT.length + ' OK (mordidas)');
    if (mordidasOk !== MUT.length) process.exit(1);
})();
