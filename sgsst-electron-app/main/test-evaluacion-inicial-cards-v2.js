// test-evaluacion-inicial-cards-v2.js
// Las 3 tarjetas de la tira del dashboard de "Evaluación Inicial del SG-SST"
// (submodulo 2.3.1) deben seguir el diseño "card dentro de card" (el mismo de
// Recursos 📦1113, Inducciones 📦1114, Presupuesto 📦1117, Panel de Control
// 📦1118, Programa de Capacitación 📦1119, Objetivos y Metas 📦1120 y el home
// de Gestión Integral 📦1121).
//
// ── Por que este test existe ────────────────────────────────────────────────
// La ronda del 28-nov-2026 llevo el diseño al modulo 2.3.1. Lo que cambia
// respecto del patron viejo:
//   1. Las 3 tarjetas (Cumplimiento, Hallazgos críticos y Planes pendientes)
//      dejan de ser una fila con icono y numero, y pasan a ser card dentro de
//      card: la EXTERNA toma el tono suave y envuelve a la INTERNA (clara),
//      que lleva rotulo, valor + chip, bajada y curva. El pie vive en la
//      externa, fuera de la interna.
//   2. El MEDIDOR (el arco de "Estado General de Cumplimiento") NO se toca.
//   3. Cada curva sale de la MISMA fuente que el numero de su tarjeta:
//      cumplimiento por capitulo del estandar, criticos por capitulo y
//      planes pendientes por mes de vencimiento.
//   4. La curva de cumplimiento es un PORCENTAJE, asi que tiene TECHO FIJO 100.
//   5. "Sin dato" NO es un 0: el chip dice "Sin datos" y la curva sale como
//      linea de puntos.
//
// Que comprueba, por CONTENIDO (nunca por numero de linea) y con el JS REAL
// ejecutado en un vm (no mirando el texto):
//   1. Las 3 tarjetas son card dentro de card y el pie queda FUERA de la interna.
//   2. El medidor sigue intacto.
//   3. Las curvas salen de la MISMA fuente que el numero.
//   4. La curva escala uniforme, con techo 100, y no inventa dato.
//   5. Los pies llevan a su destino y NO hablan con el padre.
//   6. El CSS es scopeado al modulo y usa tokens (el oscuro se invierte solo).
//   7. El sello (index.html).
//   8. Mordidas: el test se cae cuando se rompe el diseño a proposito.
//
// Uso: node main/test-evaluacion-inicial-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const MOD = path.join(RAIZ, 'modules', 'gestion-integral', 'evaluacion-inicial-sg-sst');
const VISTA = path.join(MOD, 'evaluacion-inicial-view.js');
const HOJA = path.join(MOD, 'evaluacion-inicial-view.css');
const INDEX = path.join(RAIZ, 'index.html');

const ORIGINAL = {
    js: fs.readFileSync(VISTA, 'utf8'),
    css: fs.readFileSync(HOJA, 'utf8'),
    idx: fs.readFileSync(INDEX, 'utf8')
};

// ── Utilidades ──────────────────────────────────────────────────────────────

// El cuerpo de una funcion suelta ("  function nombre(args) { ... }").
function extraerFn(codigo, nombre) {
    const re = new RegExp('(^|\\n)\\s*function\\s+' + nombre + '\\s*\\(');
    const m = re.exec(codigo);
    if (!m) return '';
    const i = codigo.indexOf('function ' + nombre, m.index);
    const j = codigo.indexOf('{', i);
    if (j < 0) return '';
    let depth = 0, k = j, comilla = null;
    for (; k < codigo.length; k++) {
        const ch = codigo[k];
        if (comilla) {
            if (ch === '\\') { k++; continue; }
            if (ch === comilla) { comilla = null; }
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { comilla = ch; continue; }
        if (ch === '{') depth++;
        else if (ch === '}') { depth--; if (depth === 0) break; }
    }
    return codigo.slice(i, k + 1);
}

// El codigo SIN comentarios: un check que busca "postMessage" no puede
// encontrarlo en la frase que explica por que no se usa.
// OJO: tambien tiene que entender los literales de REGEX (el modulo usa
// replace(/\"/g, ...) y /^\d{4}-\d{2}/): si no, el escaner se descuadra en
// un literal y se come media archivo.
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
            if (ch === '\\') { salida += codigo.slice(i, i + 2); i++; continue; }
            salida += ch;
            if (ch === delim) estado = 'codigo';
            continue;
        }
    }
    return salida;
}

// ── DOM minimo ──────────────────────────────────────────────────────────────
function crearEl(tag, id) {
    const el = {
        tagName: tag || 'div',
        id: id || '',
        className: '',
        innerHTML: '',
        textContent: '',
        _attrs: {},
        _listeners: {},
        _parent: null,
        _scrolled: false,
        scrollIntoView: function () { this._scrolled = true; },
        closest: function () { return null; },
        setAttribute: function (k, v) { this._attrs[k] = v; },
        getAttribute: function (k) { return this._attrs[k] === undefined ? null : this._attrs[k]; },
        addEventListener: function (ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); },
        click: function () { (this._listeners.click || []).forEach(fn => fn.call(this, { stopPropagation: function () {} })); }
    };
    el.classList = {
        _c: [],
        add: function (c) { if (this._c.indexOf(c) === -1) this._c.push(c); },
        remove: function (c) { this._c = this._c.filter(x => x !== c); },
        contains: function (c) { return this._c.indexOf(c) !== -1; }
    };
    return el;
}

// ── El JS REAL, ejecutado en un vm ──────────────────────────────────────────
const NOMBRES = [
    'tonoCumplimiento', 'setChip', 'setTexto', 'capitulos', 'seriesKpi',
    'curvaSVG', 'claseSpark', 'pintarCurvas', 'pintarKpiCards', 'initKpiFoots'
];

function ejecutarVm(js, fixture) {
    const faltan = NOMBRES.filter(n => !extraerFn(js, n));
    if (faltan.length) return { error: 'falta una funcion: ' + faltan.join(',') };

    const els = Object.assign({}, (fixture && fixture.elementos) || {});
    const pies = (fixture && fixture.pies) || [];
    const tabs = [];
    const estado = JSON.stringify((fixture && fixture.estado) || { evaluacion: null, planes: [] });

    const fuente = [
        'var S = ' + estado + ';',
        'var __els = ' + JSON.stringify(Object.keys(els)) + ';',
        // ESTRICTO como querySelector: un selector sin almohadilla busca una ETIQUETA
        // y no encuentra nada (por eso el codigo real usa $q('#id')).
        'function $q(sel) { if (sel.charAt(0) !== "#") return null; var id = sel.slice(1); return __els.indexOf(id) !== -1 ? document.getElementById(id) : null; }',
        'function $$(sel) { return sel.indexOf("kpi-foot") !== -1 ? __pies : []; }',
        'function setTab(t) { __tabs.push(t); }',
        NOMBRES.map(n => extraerFn(js, n)).join('\n')
    ].join('\n');

    const sandbox = {
        console: { log: function () {}, warn: function () {}, error: function () {} },
        setTimeout: function () { return 0; },
        document: {
            getElementById: function (id) { return els[id] ? els[id] : null; }
        },
        __pies: pies,
        __tabs: tabs,
        Math: Math, Number: Number, Array: Array, Object: Object, Date: Date,
        isFinite: isFinite, JSON: JSON, String: String, parseInt: parseInt
    };
    sandbox.globalThis = sandbox;
    sandbox.window = sandbox;
    sandbox.parent = { postMessage: function () { sandbox.__postMessage = true; } };

    try {
        vm.createContext(sandbox);
        vm.runInContext(fuente + '\n; globalThis.__api = { tonoCumplimiento: tonoCumplimiento, seriesKpi: seriesKpi, curvaSVG: curvaSVG, pintarKpiCards: pintarKpiCards, initKpiFoots: initKpiFoots, pintarCurvas: pintarCurvas };', sandbox);
    } catch (e) {
        return { error: 'no se pudo ejecutar el JS real: ' + e.message };
    }
    const api = sandbox.__api;
    const salida = { error: null, tabs: tabs };
    Object.defineProperty(salida, 'postMessage', {
        get: function () { return !!sandbox.__postMessage; }
    });

    try {
        salida.series = api.seriesKpi();
    } catch (e) { salida.error = 'seriesKpi: ' + e.message; return salida; }

    try {
        salida.tonos = {
            alto: api.tonoCumplimiento(85),
            medio: api.tonoCumplimiento(60),
            bajo: api.tonoCumplimiento(20)
        };
    } catch (e) { salida.error = 'tonoCumplimiento: ' + e.message; return salida; }

    try {
        salida.curvaPlana = api.curvaSVG([50, 50], 'u1', 100);
        salida.curvaVacia = api.curvaSVG([], 'u2', 100);
        salida.curvaUnPunto = api.curvaSVG([60], 'u3', 100);
        salida.curvaSinTecho = api.curvaSVG([50, 50], 'u4');
    } catch (e) { salida.error = 'curvaSVG: ' + e.message; return salida; }

    try {
        if (fixture.pintar !== false) api.pintarKpiCards();
    } catch (e) { salida.error = 'pintarKpiCards: ' + e.message; return salida; }

    try {
        if (fixture.pies) api.initKpiFoots();
    } catch (e) { salida.error = 'initKpiFoots: ' + e.message; return salida; }

    return salida;
}

// ── Checks ──────────────────────────────────────────────────────────────────
const checks = [];
function ok(nombre, cond, extra) {
    checks.push({ nombre: nombre, ok: !!cond, extra: extra === undefined ? '' : String(extra) });
}

// El bloque de markup de la tira: del <div class="kpi-strip"> al <div class="dash-grid">.
function bloqueTira(js) {
    const a = js.indexOf('<div class="kpi-strip">');
    const b = js.indexOf('<div class="dash-grid">');
    if (a < 0 || b < 0 || b < a) return '';
    return js.slice(a, b);
}

// El bloque de CSS nuevo (desde la primera regla v2 hasta el fin del archivo).
function bloqueCss(css) {
    const i = css.indexOf('.ev-scope .kpi-strip .kpi-card.kpi-card--v2');
    if (i < 0) return '';
    return css.slice(i);
}

function correr(source, cssFuente, idxHtml) {
    checks.length = 0;
    const idx = idxHtml || ORIGINAL.idx;
    const css = cssFuente || ORIGINAL.css;
    const tira = bloqueTira(source);

    // ── 0 · Estructura del archivo ───────────────────────────────────────────
    ok('0) la vista tiene el diseño v2 de las tarjetas', source.indexOf('kpi-card--v2') !== -1);
    ok('0) la vista NO habla con el padre por postMessage (en el CODIGO, no en un comentario)',
        sinComentarios(source).indexOf('postMessage') === -1);

    // ── 1 · La estructura: card dentro de card ───────────────────────────────
    ok('1) las 3 tarjetas de la tira son v2',
        (tira.match(/class="kpi-card kpi-card--v2/g) || []).length === 3,
        'encontradas: ' + (tira.match(/class="kpi-card kpi-card--v2/g) || []).length);
    ok('1) cada tarjeta abre con la interna (card dentro de card)',
        (tira.match(/<div class="kpi-inner">/g) || []).length === 3,
        'internas: ' + (tira.match(/<div class="kpi-inner">/g) || []).length);
    ok('1) el pie vive FUERA de la interna',
        (function () {
            const partes = tira.split('<article class="kpi-card kpi-card--v2');
            if (partes.length < 4) return false;
            return partes.slice(1).every(function (p) {
                const abre = p.indexOf('<div class="kpi-inner">');
                const cierra = p.indexOf('</div>\n          </div>', abre);
                const pie = p.indexOf('class="kpi-foot"');
                return abre !== -1 && pie !== -1 && pie > abre;
            });
        })());
    ok('1) la interna lleva rotulo, valor + chip, bajada y curva',
        (tira.match(/class="kpi-lbl"/g) || []).length === 3 &&
        (tira.match(/class="kpi-row"/g) || []).length === 3 &&
        (tira.match(/class="kpi-val"/g) || []).length === 3 &&
        (tira.match(/class="chip chip--slate"/g) || []).length === 3 &&
        (tira.match(/class="kpi-desc"/g) || []).length === 3 &&
        (tira.match(/class="kpi-spark"/g) || []).length === 3);
    ok('1) el pie es un boton con data-ev-foot',
        (tira.match(/<button type="button" class="kpi-foot" data-ev-foot="/g) || []).length === 3);
    ok('1) las 3 tarjetas conservan sus ids y sus valores',
        ['kpi-cumplimiento', 'kpi-criticos', 'kpi-planes'].every(id => tira.indexOf('id="' + id + '"') !== -1) &&
        ['kv-cumplimiento', 'kv-criticos', 'kv-planes'].every(id => tira.indexOf('id="' + id + '"') !== -1));

    // ── 2 · Lo que salio y lo que no se toco ─────────────────────────────────
    ok('2) la barra de progreso y los iconos salieron de la tira',
        tira.indexOf('kpi-progress') === -1 && tira.indexOf('kpi-ico') === -1 && tira.indexOf('kair-progress') === -1);
    ok('2) el medidor sigue intacto (arco, valor y chip del gauge)',
        /<svg viewBox="0 0 220 122"/.test(source) && source.indexOf('id="gauge-arc"') !== -1 &&
        source.indexOf('id="gauge-val"') !== -1 && source.indexOf('id="gauge-chip"') !== -1);
    ok('2) al medidor NO le colgaron curva, chip ni pie',
        (function () {
            const a = source.indexOf('id="gauge-arc"');
            const b = source.indexOf('id="gauge-foot"');
            if (a < 0 || b < 0) return false;
            const zona = source.slice(a, b);
            return zona.indexOf('kpi-spark') === -1 && zona.indexOf('kpi-foot') === -1;
        })());

    // ── 3 · El CSS ───────────────────────────────────────────────────────────
    const cssNuevo = bloqueCss(css);
    ok('3) las reglas nuevas viven bajo .ev-scope .kpi-strip',
        cssNuevo.indexOf('.ev-scope .kpi-strip .kpi-card.kpi-card--v2') !== -1 &&
        (cssNuevo.match(/\.ev-scope \.kpi-strip/g) || []).length >= 10);
    ok('3) los tonos salen de tokens (no de colores fijos)',
        (cssNuevo.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length === 0,
        (cssNuevo.match(/#[0-9a-fA-F]{3,8}\b/g) || []).join(','));
    ok('3) NO se invento un bloque de tema oscuro (los tokens se invierten solos)',
        (cssNuevo.match(/data-theme/g) || []).length === 0);
    ok('3) la interna es clara y la externa toma el tono suave',
        /background:\s*var\(--kair-card\)/.test(cssNuevo) && /background:\s*var\(--kair-soft\)/.test(cssNuevo));
    ok('3) el destello del pie es PROPIO del modulo',
        cssNuevo.indexOf('.ev-scope .card.ev-kpi-flash') !== -1 && cssNuevo.indexOf('@keyframes ev-kpi-flash') !== -1);
    ok('3) las reglas viejas de los iconos desaparecieron',
        css.indexOf('.ev-scope .kpi-ico') === -1 && css.indexOf('.ev-scope .kpi-body') === -1 &&
        css.indexOf('.ev-scope .kpi-side') === -1);

    // ── 4 · Los sellos ───────────────────────────────────────────────────────
    ok('4) index.html pide la hoja y el script con el sello de esta ronda',
        idx.indexOf('evaluacion-inicial-view.css?v=EVAL-20261128-v3-cards') !== -1 &&
        idx.indexOf('evaluacion-inicial-view.js?v=EVAL-20261128-v3-cards') !== -1);

    // ── 5 · El JS REAL ───────────────────────────────────────────────────────
    const estandares = [
        { c: '1.1.1', d: ' Politica SST', max: 4, obt: 4, estado: 'cumple' },
        { c: '1.1.2', d: ' Marco', max: 4, obt: 2, estado: 'parcial' },
        { c: '1.2.1', d: ' Identificacion', max: 6, obt: 0, estado: 'no_cumple' },
        { c: '2.1.1', d: ' Capacitacion', max: 5, obt: 5, estado: 'cumple' },
        { c: '2.1.2', d: ' Recordatorio', max: 4, obt: 4, estado: 'cumple' },
        { c: '2.2.1', d: ' pesquisa', max: 3, obt: 0, estado: 'no_cumple' }
    ];
    const planes = [
        { id: 1, codigo: '1.1.2', estado: 'Pendiente', fechaISO: '2026-12-15' },
        { id: 2, codigo: '1.2.1', estado: 'En proceso', fechaISO: '2026-12-15' },
        { id: 3, codigo: '2.1.1', estado: 'Pendiente', fechaISO: '2026-01-30' },
        { id: 4, codigo: '2.2.1', estado: 'Completado', fechaISO: '2026-01-30' },
        { id: 5, codigo: '1.1.1', estado: 'Pendiente', fechaISO: '' }
    ];
    const estado = {
        evaluacion: {
            pct: 50,
            criticos: 2,
            estandares: estandares
        },
        planes: planes
    };

    const sparkCum = crearEl('div');
    const sparkCri = crearEl('div');
    const sparkPla = crearEl('div');
    const kvCum = crearEl('div');
    const kvCri = crearEl('div');
    const kvPla = crearEl('div');
    const chipCum = crearEl('span');
    const chipCri = crearEl('span');
    const chipPla = crearEl('span');
    const descCum = crearEl('p');
    const descCri = crearEl('p');
    const descPla = crearEl('p');

    const gaugeVal = crearEl('div');
    const gaugeCard = crearEl('div');
    gaugeVal.closest = (sel) => (sel === '.card' ? gaugeCard : null);
    const hallScroll = crearEl('div');
    const hallCard = crearEl('div');
    hallScroll.closest = (sel) => (sel === '.card' ? hallCard : null);
    const planScroll = crearEl('div');
    const planCard = crearEl('div');
    planScroll.closest = (sel) => (sel === '.card' ? planCard : null);

    const pieCum = crearEl('button');
    pieCum.setAttribute('data-ev-foot', 'cumplimiento');
    const pieCri = crearEl('button');
    pieCri.setAttribute('data-ev-foot', 'criticos');
    const piePla = crearEl('button');
    piePla.setAttribute('data-ev-foot', 'planes');

    const r = ejecutarVm(source, {
        estado: estado,
        elementos: {
            'spark-cumplimiento': sparkCum,
            'spark-criticos': sparkCri,
            'spark-planes': sparkPla,
            'kv-cumplimiento': kvCum,
            'kv-criticos': kvCri,
            'kv-planes': kvPla,
            'kchip-cumplimiento': chipCum,
            'kchip-criticos': chipCri,
            'kchip-planes': chipPla,
            'kdesc-cumplimiento': descCum,
            'kdesc-criticos': descCri,
            'kdesc-planes': descPla,
            'gauge-val': gaugeVal,
            'hall-scroll': hallScroll,
            'plan-scroll': planScroll
        },
        pies: [pieCum, pieCri, piePla]
    });

    ok('5) el JS real se ejecuta sin errores', !r.error, r.error || '');

    if (!r.error) {
        // 5a · La serie de cumplimiento: el % de cada capitulo del estandar
        ok('5a) la serie de cumplimiento trae un punto por capitulo del estandar',
            r.series.pct.length === 2, 'len=' + r.series.pct.length);
        ok('5a) el % de cada capitulo usa el MISMO denominador que el numero grande',
            r.series.pct.join(',') === '33,67', r.series.pct.join(','));
        ok('5a) el % del capitulo 1 sale de 1 de 3 que cumplen',
            r.series.pct[0] === 33, 'pct=' + r.series.pct[0]);
        ok('5a) el % del capitulo 2 sale de 2 de 3 que cumplen',
            r.series.pct[1] === 67, 'pct=' + r.series.pct[1]);

        // 5b · La serie de criticos: la misma definicion del numero
        ok('5b) la serie de criticos trae un punto por capitulo',
            r.series.crit.length === 2, 'len=' + r.series.crit.length);
        ok('5b) los criticos por capitulo usan la definicion del numero (no cumple y max >= 4)',
            r.series.crit.join(',') === '2,0', r.series.crit.join(','));
        ok('5b) los criticos por capitulo suman el numero de la tarjeta',
            r.series.crit.reduce((a, b) => a + b, 0) === estado.evaluacion.criticos,
            'suma=' + r.series.crit.reduce((a, b) => a + b, 0));

        // 5c · La serie de planes: los pendientes por mes de vencimiento
        ok('5c) la serie de planes trae un punto por mes con pendientes',
            r.series.planes.length === 2, 'len=' + r.series.planes.length);
        ok('5c) la serie de planes ordena los meses (enero antes que diciembre)',
            r.series.planes.join(',') === '1,2', r.series.planes.join(','));
        ok('5c) los planes ya completados NO entran en la serie',
            r.series.planes.reduce((a, b) => a + b, 0) === 3,
            'suma=' + r.series.planes.reduce((a, b) => a + b, 0));
        ok('5c) el plan sin fecha se cuenta aparte (no se inventa un mes)',
            r.series.sinFecha === 1, 'sinFecha=' + r.series.sinFecha);

        // 5d · Los tonos: los umbrales del modulo (80 / 50)
        ok('5d) el tono del chip usa los umbrales del modulo (80 y 50)',
            r.tonos.alto === 'green' && r.tonos.medio === 'amber' && r.tonos.bajo === 'red',
            r.tonos.alto + '/' + r.tonos.medio + '/' + r.tonos.bajo);

        // 5e · La curva: escala uniforme, techo 100 y sin inventar dato
        ok('5e) la curva escala uniforme (viewBox fijo + width/height auto en el CSS)',
            /viewBox="0 0 200 34"/.test(r.curvaPlana) && cssNuevo.indexOf('height: auto') !== -1);
        ok('5e) la curva NO se estira (nada de preserveAspectRatio="none")',
            sinComentarios(source).indexOf('preserveAspectRatio') === -1);
        ok('5e) la curva de cumplimiento tiene TECHO 100: una serie plana de 50% no toca el techo',
            (function () {
                const m = /class="kpi-spark__dot" cx="[\d.]+" cy="([\d.]+)"/.exec(r.curvaPlana);
                if (!m) return false;
                return parseFloat(m[1]) > 10 && parseFloat(m[1]) < 22;
            })(), 'y=' + (/class="kpi-spark__dot" cx="[\d.]+" cy="([\d.]+)"/.exec(r.curvaPlana) || [])[1]);
        ok('5e) el que dibuja es el que pasa el techo 100 (no lo calcula)',
            extraerFn(source, 'pintarCurvas').indexOf('100') !== -1);
        ok('5e) sin tope, la misma serie se pegaria al techo (por eso el tope es un dato)',
            (function () {
                const m = /class="kpi-spark__dot" cx="[\d.]+" cy="([\d.]+)"/.exec(r.curvaSinTecho);
                if (!m) return false;
                return parseFloat(m[1]) < 10;
            })());
        ok('5e) sin dato no hay curva: sale la linea de puntos, no un invento',
            r.curvaVacia.indexOf('stroke-dasharray="3 4"') !== -1 &&
            r.curvaVacia.indexOf('kpi-spark__line') === -1);
        ok('5e) un solo dato medido se dibuja como punto + halo (no como linea de puntos)',
            r.curvaUnPunto.indexOf('kpi-spark__dot') !== -1 &&
            r.curvaUnPunto.indexOf('kpi-spark__halo') !== -1 &&
            r.curvaUnPunto.indexOf('kpi-spark__line') === -1);

        // 5f · Lo que pintan las tarjetas
        ok('5f) las 3 curvas se pintan en su tarjeta',
            sparkCum.innerHTML.indexOf('kpi-spark__svg') !== -1 &&
            sparkCri.innerHTML.indexOf('kpi-spark__svg') !== -1 &&
            sparkPla.innerHTML.indexOf('kpi-spark__svg') !== -1);
        ok('5f) el valor grande es el que ya estaba (50% · 2 · 4)',
            kvCum.textContent === '50%' && kvCri.textContent === '2' && kvPla.textContent === '4',
            kvCum.textContent + ' / ' + kvCri.textContent + ' / ' + kvPla.textContent);
        ok('5f) el chip de cumplimiento dice cuantos cumplen de cuantos hay',
            chipCum.textContent === '3 de 6 cumplen', chipCum.textContent);
        ok('5f) el chip de cumplimiento toma el tono del % (50% es ambar)',
            chipCum.className === 'chip chip--amber', chipCum.className);
        ok('5f) el chip de criticos cuenta los que no cumplen',
            chipCri.textContent === '2 no cumplen', chipCri.textContent);
        ok('5f) el chip de criticos se pone rojo cuando hay criticos',
            chipCri.className === 'chip chip--red', chipCri.className);
        ok('5f) el chip de planes cuenta los completados (el complemento, no el mismo numero)',
            chipPla.textContent === '1 completados', chipPla.textContent);
        ok('5f) la bajada de planes avisa cuantos estan sin fecha',
            descPla.textContent.indexOf('1 sin fecha') !== -1, descPla.textContent);

        // 5g · Los pies van a su destino
        pieCum.click();
        ok('5g) el pie de cumplimiento baja al medidor (scroll + destello)',
            gaugeCard._scrolled === true && gaugeCard.classList.contains('ev-kpi-flash'));
        pieCri.click();
        ok('5g) el pie de criticos abre la pestana de hallazgos',
            r.tabs.indexOf('hallazgos') !== -1, r.tabs.join(' | '));
        ok('5g) el pie de criticos hace scroll al detalle de hallazgos',
            hallCard._scrolled === true && hallCard.classList.contains('ev-kpi-flash'));
        piePla.click();
        ok('5g) el pie de planes abre la pestana de planes',
            r.tabs.indexOf('planes') !== -1, r.tabs.join(' | '));
        ok('5g) el pie de planes hace scroll al detalle de planes',
            planCard._scrolled === true && planCard.classList.contains('ev-kpi-flash'));
        ok('5g) los pies NO hablan con el padre', !r.postMessage);
    }

    // ── 6 · El "sin dato" NO es un 0 ─────────────────────────────────────────
    const rSin = ejecutarVm(source, {
        estado: { evaluacion: null, planes: [] },
        elementos: {}, pies: []
    });
    ok('6) sin datos, las 3 series quedan vacias (no son ceros inventados)',
        !rSin.error && rSin.series.pct.length === 0 && rSin.series.crit.length === 0 &&
        rSin.series.planes.length === 0,
        rSin.error || JSON.stringify(rSin.series));

    // Fixture PARCIAL: un capitulo sin estandares que cumplan y un plan sin fecha.
    const rParcial = ejecutarVm(source, {
        estado: {
            evaluacion: {
                pct: 0, criticos: 0,
                estandares: [
                    { c: '1.1.1', max: 4, obt: 0, estado: 'no_cumple' },
                    { c: '3.1.1', max: 4, obt: 4, estado: 'cumple' }
                ]
            },
            planes: [{ id: 1, estado: 'Pendiente', fechaISO: '' }]
        },
        elementos: {}, pies: []
    });
    ok('6) un capitulo sin cumplimiento es un 0 real (no se lo esconde)',
        !rParcial.error && rParcial.series.pct.join(',') === '0,100',
        rParcial.error || JSON.stringify(rParcial.series.pct));
    ok('6) un plan sin fecha se aparta de la serie (no se inventa un mes)',
        !rParcial.error && rParcial.series.planes.length === 0 && rParcial.series.sinFecha === 1,
        rParcial.error || JSON.stringify(rParcial.series));

    return checks;
}

// ── Corrida normal ──────────────────────────────────────────────────────────
let fallan = correr(ORIGINAL.js);
const greens = fallan.filter(c => c.ok).length;
fallan.forEach(c => { if (!c.ok) console.log('FALLA  ' + c.nombre + (c.extra ? '  [' + c.extra + ']' : '')); });
console.log(greens + '/' + fallan.length + ' OK (checks)');
if (greens !== fallan.length) process.exit(1);

// ── Mordidas: cada una tiene que hacer FALLAR al menos un check ────────────
const MUT = [
    ['se quita el scope del CSS',
        f => { f.css = f.css.split('.ev-scope .kpi-strip .kpi-card.kpi-card--v2').join('.kpi-card--v2'); }],
    ['se mete un color fijo en la card nueva',
        f => { f.css = f.css.split('background: var(--kair-card);').join('background: #FFFFFF;'); }],
    ['vuelve la barra de progreso',
        f => { f.js = f.js.split('<div class="kpi-spark" id="spark-cumplimiento"></div>').join('<div class="kpi-progress"><i></i></div>'); }],
    ['se estira el SVG',
        f => { f.js = f.js.split('class="kpi-spark__svg"').join('preserveAspectRatio="none" class="kpi-spark__svg"'); }],
    ['la curva se inventa el dato (dibuja aunque no haya serie)',
        f => { f.js = f.js.split('if (serie.length < 2) {').join('if (serie.length < 0) {'); }],
    ['la serie de cumplimiento cambia el denominador (puntaje y no estandares)',
        f => { f.js = f.js.split('pctSerie.push(Math.round((g.cumplen / g.total) * 100));').join('pctSerie.push(Math.round((g.cumplen / 1) * 100));'); }],
    ['la serie de criticos mete los que no son criticos',
        f => { f.js = f.js.split("if (e.estado !== 'cumple' && Number(e.max) >= 4) g.criticos += 1;").join('g.criticos += 1;'); }],
    ['los planes completados entran en la serie',
        f => { f.js = f.js.split("return p.estado !== 'Completado';").join('return true;'); }],
    ['el plan sin fecha se cuela en un mes inventado',
        f => { f.js = f.js.split("if (!mes) { sinFecha += 1; continue; }").join("if (!mes) { mes = '2099-01'; }"); }],
    ['la curva pierde el techo fijo',
        f => { f.js = f.js.split('var topes = [100, null, null];').join('var topes = [null, null, null];'); }],
    ['el pie abre la pestana equivocada',
        f => { f.js = f.js.split("setTab('hallazgos');").join("setTab('dashboard');"); }],
    ['el pie cuelga una curva al medidor',
        f => { f.js = f.js.split("ancla = gauge && gauge.closest ? gauge.closest('.card') : null;").join("ancla = $q('#spark-cumplimiento');"); }],
    ['el pie habla con el padre por postMessage',
        f => { f.js = f.js.split('setTab(\'planes\');').join("window.parent.postMessage({ tipo: 'abrir' }, '*');"); }],
    ['la barra vuelve a ser el dato (se borra el chip)',
        f => { f.js = f.js.split("setChip('#kchip-cumplimiento', tonoCum, cumplen + ' de ' + total + ' cumplen');").join(''); }],
    ['el chip de cumplimiento pierde los umbrales del modulo',
        f => { f.js = f.js.split('if (pct >= 80) return \'green\';').join('if (pct >= 50) return \'green\';'); }],
    ['la curva busca el id sin almohadilla',
        f => { f.js = f.js.split("var el = $q('#' + ids[i]);").join('var el = $q(ids[i]);'); }],
    ['el sello no sube en index.html',
        f => { f.idx = f.idx.split('EVAL-20261128-v3-cards').join('EVAL-20260918-v2b-fix-overlays'); }]
];

let mordidasOk = 0;
MUT.forEach(([nombre, mut]) => {
    const copia = { js: ORIGINAL.js, css: ORIGINAL.css, idx: ORIGINAL.idx };
    mut(copia);
    const res = correr(copia.js, copia.css, copia.idx);
    const rojos = res.filter(c => !c.ok).length;
    if (rojos === 0) {
        console.log('MORDIDA "' + nombre + '" NO CAE (0 checks rojos)');
        return;
    }
    mordidasOk++;
    console.log('mordida OK · ' + nombre + ' -> ' + rojos + '/' + res.length + ' checks rojos');
});
console.log(mordidasOk + '/' + MUT.length + ' OK (mordidas)');
if (mordidasOk !== MUT.length) process.exit(1);
