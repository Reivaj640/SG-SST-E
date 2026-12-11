// test-plan-kpi-cards-v2.js
// Las 4 tarjetas de KPIs del "Plan de Trabajo Anual SST" (submodulo 2.4.1,
// dentro de Gestion Integral) deben seguir el diseno "card dentro de card" (el
// mismo de Recursos 📦1113, Inducciones 📦1114, Presupuesto 📦1117, Panel de
// Control 📦1118, Programa de Capacitacion 📦1119, Objetivos y Metas 📦1120, el
// home de Gestion Integral 📦1121, Evaluacion Inicial 📦1122 y Verificacion
// 📦1123).
//
// -- Por que este test existe --
// La ronda del 28-nov-2026 llevo el diseno al Dashboard de Avance del Plan de
// Trabajo. Lo que cambia respecto del patron viejo:
//   1. Las 4 tarjetas (Programadas, Realizadas, Pendientes y Vencidas) dejan de
//      ser una card plana con barra y pasan a ser card dentro de card: la
//      EXTERNA toma el tono suave y envuelve a la INTERNA (clara), que lleva
//      rotulo, valor + chip, bajada y curva. El pie vive en la externa, FUERA
//      de la interna.
//   2. El HERO no se toca (el mismo criterio de las rondas anteriores).
//   3. Cada curva es el desglose de SU propio numero, en su unidad:
//      programadas, realizadas y pendientes son el reparto MENSUAL (la serie
//      SUMA el numero) y vencidas son las pendientes de los meses YA CERRADOS.
//   4. "Sin dato" NO es un 0: si el numero de vencidas no cuadra con su propio
//      desglose mensual (pasó en la demo: el literal no coincide con la
//      serie), la curva NO se dibuja y el chip lo dice ("Sin desglose").
//   5. Los pies llevan al detalle de SU dato: tres graficas por scroll y
//      destello propio, y el de vencidas a la pestaña Cronograma.
//   6. El CSS va scopeado bajo .kair-kpis y solo con los tokens del modulo:
//      esta pagina NO tiene modo oscuro, asi que no se inventa un bloque de
//      tema nuevo.
//
// Que comprueba, por CONTENIDO (nunca por numero de linea) y con el JS REAL
// ejecutado en un vm (no mirando el texto):
//   1. Las 4 tarjetas son card dentro de card y el pie queda FUERA de la interna.
//   2. El hero sigue intacto.
//   3. Las curvas son honestas: cada una desglosa SU numero.
//   4. La curva es SVG nativo, escala uniforme y no inventa dato.
//   5. Los pies llevan a su destino y NO hablan con el padre.
//   6. El CSS es scopeado al modulo, usa tokens y no deja codigo muerto.
//   7. El sello del iframe sube.
//   8. Mordidas: el test se cae cuando se rompe el diseno a proposito.
//
// Uso: node main/test-plan-kpi-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const PLAN = path.join(RAIZ, 'modules', 'gestion-integral', 'plan-trabajo', 'plan-view.html');
const LOGIC = path.join(RAIZ, 'modules', 'gestion-integral', 'plan-trabajo', 'plan-trabajo-logic.js');
/* 📦1190 · El modulo son TRES archivos: el tablero (plan-view.html), el motor
   compartido (plan-datos.js) y la pantalla del informe (plan-informe.html). */
const DATOS = path.join(RAIZ, 'modules', 'gestion-integral', 'plan-trabajo', 'plan-datos.js');
const INFORME = path.join(RAIZ, 'modules', 'gestion-integral', 'plan-trabajo', 'plan-informe.html');

const ORIGINAL = {
    plan: fs.readFileSync(PLAN, 'utf8'),
    logic: fs.readFileSync(LOGIC, 'utf8'),
    datos: fs.readFileSync(DATOS, 'utf8'),
    informe: fs.readFileSync(INFORME, 'utf8')
};

// Las 4 tarjetas: clave, rotulo, y los ids de sus piezas.
const TARJETAS = [
    { clave: 'prog', rotulo: 'Programadas', num: 'kpi-num-prog', chip: 'kpi-chip-anio', desc: 'kpi-desc-prog', spark: 'kpi-spark-prog' },
    { clave: 'real', rotulo: 'Realizadas', num: 'kpi-num-real', chip: 'kpi-chip-pct', desc: 'kpi-desc-real', spark: 'kpi-spark-real' },
    { clave: 'pend', rotulo: 'Pendientes', num: 'kpi-num-pend', chip: 'kpi-chip-rest', desc: 'kpi-desc-pend', spark: 'kpi-spark-pend' },
    { clave: 'venc', rotulo: 'Vencidas', num: 'kpi-num-venc', chip: 'kpi-chip-venc', desc: 'kpi-desc-venc', spark: 'kpi-spark-venc' }
];

// El dataset mensual de la demo (E/P por mes). Suma 119 ejecutadas y 135
// planificadas: 254 programadas, que es lo que muestra la tarjeta.
const POR_MES_DEMO = [
    { e: 15, p: 1 }, { e: 22, p: 1 }, { e: 24, p: 0 }, { e: 19, p: 0 },
    { e: 18, p: 2 }, { e: 9, p: 13 }, { e: 10, p: 9 }, { e: 2, p: 19 },
    { e: 0, p: 21 }, { e: 0, p: 21 }, { e: 0, p: 24 }, { e: 0, p: 24 }
];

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

/* 📦1190 · El codigo JavaScript de una pantalla (los bloques <script> SIN src).
   El stripper de comentarios es una maquina de estados: si se le pasa el HTML
   entero, un apostrofo del texto lo desbalancea y deja de quitar los
   comentarios (por eso el texto decia que el modulo usaba scrollIntoView
   cuando lo unico que habia era un comentario que lo explicaba). */
function jsDe(html) {
    const out = [];
    const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = re.exec(html)) !== null) out.push(m[1]);
    return out.join('\n');
}

// Saca una funcion completa del fuente (balance de llaves, ignorando cadenas
// y comentarios). Si no la encuentra, devuelve cadena vacia.
function extraerFuncion(src, nombre) {
    const marca = 'function ' + nombre + '(';
    const i = src.indexOf(marca);
    if (i < 0) return '';
    const j = src.indexOf('{', i);
    if (j < 0) return '';
    let depth = 0, estado = 'codigo', delim = '';
    for (let k = j; k < src.length; k++) {
        const ch = src[k], sig = src[k + 1];
        if (estado === 'codigo') {
            if (ch === '"' || ch === "'" || ch === '`') { estado = 'cadena'; delim = ch; continue; }
            if (ch === '/' && sig === '/') { estado = 'linea'; k++; continue; }
            if (ch === '/' && sig === '*') { estado = 'bloque'; k++; continue; }
            if (ch === '{') depth++;
            else if (ch === '}') { depth--; if (depth === 0) return src.slice(i, k + 1); }
            continue;
        }
        if (estado === 'linea') { if (ch === '\n') estado = 'codigo'; continue; }
        if (estado === 'bloque') { if (ch === '*' && sig === '/') { estado = 'codigo'; k++; } continue; }
        if (estado === 'cadena') {
            if (ch === '\\') { k++; continue; }
            if (ch === delim) estado = 'codigo';
            continue;
        }
    }
    return '';
}

// El article de una tarjeta del markup.
function articleDe(src, clave) {
    const marca = 'id="kpi-card-' + clave + '"';
    const i = src.indexOf(marca);
    if (i < 0) return '';
    const ini = src.lastIndexOf('<article', i);
    const fin = src.indexOf('</article>', i);
    if (ini < 0 || fin < 0) return '';
    return src.slice(ini, fin + 10);
}

// El indice del '<' del </div> que cierra el <div> abierto en posApertura.
function finDeDiv(s, posApertura) {
    let i = s.indexOf('>', posApertura) + 1;
    let depth = 1;
    while (i < s.length && depth > 0) {
        const abre = s.indexOf('<div', i);
        const cierra = s.indexOf('</div>', i);
        if (cierra < 0) return -1;
        if (abre >= 0 && abre < cierra) { depth++; i = abre + 4; continue; }
        depth--; i = cierra + 6;
    }
    return depth === 0 ? i - 6 : -1;
}

// El bloque de CSS de las tarjetas (seccion 8 del modulo).
function bloqueCssKpi(src) {
    const a = src.indexOf('8. KPI CARDS');
    if (a < 0) return '';
    const b = src.indexOf('9. GRID DE', a);
    if (b < 0) return '';
    // El bloque arranca en el comentario que ABRE la seccion (si no, el
    // parser se come media linea de comentario como si fuera un selector).
    const abre = src.lastIndexOf('/*', a);
    const cierra = src.lastIndexOf('/*', b);
    return src.slice(abre < 0 ? a : abre, cierra < 0 ? b : cierra);
}

// Los selectores de un bloque de CSS, sin las reglas @.
function selectoresDe(css) {
    const salida = [];
    const re = /([^{}]+)\{/g;
    let m;
    while ((m = re.exec(css)) !== null) {
        const sel = m[1].trim();
        if (!sel) continue;
        if (sel.charAt(0) === '@') continue;
        salida.push(sel);
    }
    return salida;
}

// El DOM minimo: un elemento con lo que necesitan las funciones del modulo.
function crearEl(tag, id) {
    const el = {
        tagName: tag || 'div',
        id: id || '',
        className: '',
        textContent: '',
        _attrs: {},
        _listeners: {},
        _html: '',
        _scrolled: false,
        scrollIntoView: function () { this._scrolled = true; },
        closest: function () { return null; },
        setAttribute: function (k, v) { this._attrs[k] = v; },
        getAttribute: function (k) { return this._attrs[k] === undefined ? null : this._attrs[k]; },
        hasAttribute: function (k) { return this._attrs[k] !== undefined; },
        addEventListener: function (ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); },
        click: function () { (this._listeners.click || []).forEach(fn => fn.call(this, { stopPropagation: function () {} })); },
        querySelector: function () { return null; },
        querySelectorAll: function () { return []; }
    };
    Object.defineProperty(el, 'innerHTML', {
        get: function () { return this._html; },
        set: function (v) { this._html = String(v); }
    });
    el.classList = {
        _c: [],
        add: function (c) { if (this._c.indexOf(c) === -1) this._c.push(c); },
        remove: function (c) { this._c = this._c.filter(x => x !== c); },
        contains: function (c) { return this._c.indexOf(c) !== -1; }
    };
    return el;
}

// Una fecha fija: el test no puede depender del dia en que corre. Se fija en
// noviembre de 2026 (mes 10) porque los meses ya cerrados son los 10 primeros.
function FakeDate() { }
FakeDate.prototype.getFullYear = function () { return 2026; };
FakeDate.prototype.getMonth = function () { return 10; };
FakeDate.prototype.getDate = function () { return 28; };
FakeDate.prototype.getTime = function () { return 0; };
FakeDate.prototype.toString = function () { return '2026-11-28'; };

// -- El JS REAL, ejecutado en un vm -----------------------------------------
const FUNCIONES = ['serieKpi', 'curvaPlanSVG', 'setChipKpi', 'pintarCurvasKpi', 'pintarKpiCards', 'initKpiFoots', 'irAKpi'];

function jsParaVm(src, motor) {
    let out = '';
    const faltan = [];
    /* 📦1199 · La regla de los meses ya cerrados vive en el motor compartido
       (plan-datos.js) y el tablero la usa: el vm la trae del codigo REAL. */
    const regla = extraerFuncion(motor || '', 'mesesCerradosDe');
    if (!regla) return { error: 'no se encontro mesesCerradosDe en el motor' };
    out += regla + '\n';
    FUNCIONES.forEach(function (n) {
        const f = extraerFuncion(src, n);
        if (!f) { faltan.push(n); return; }
        out += f + '\n';
    });
    if (faltan.length) return { error: 'no se encontraron las funciones: ' + faltan.join(', ') };
    return { js: out };
}

function ejecutarVm(src, fixture, motor) {
    const f = fixture || {};
    const armado = jsParaVm(src, motor);
    if (armado.error) return { error: armado.error };

    const ids = ['kpi-chip-anio', 'kpi-chip-pct', 'kpi-chip-rest', 'kpi-chip-venc', 'kpi-desc-venc',
        'kpi-spark-prog', 'kpi-spark-real', 'kpi-spark-pend', 'kpi-spark-venc'];
    const els = {};
    ids.forEach(function (id) { els[id] = crearEl('div', id); });

    const botones = [];
    ['prog', 'real', 'pend', 'venc'].forEach(function (clave) {
        const b = crearEl('button');
        b.setAttribute('data-plan-foot', clave);
        botones.push(b);
    });

    // El contenedor que scrollea el modulo (#plan-scroll). El documento NO
    // se mueve: ese es el "techo" del modulo (895/898).
    const caja = {
        scrollTop: 0,
        clientHeight: 400,
        scrollHeight: 1400,
        _opts: null,
        getBoundingClientRect: function () { return { top: 100, bottom: 500 }; },
        scrollTo: function (opts) { caja.scrollTop = opts.top; caja._opts = opts; }
    };

    const anclas = {};
    const cartas = {};
    ['ch-estado', 'ch-avance', 'ch-mes'].forEach(function (id) {
        const a = crearEl('div', '#' + id);
        const card = crearEl('div');
        card.className = 'kair-card';
        a.closest = function (sel) { return sel === '.kair-card' ? card : null; };
        // El grafico esta POR DEBAJO de la vista del contenedor (que va de
        // 100 a 500): bajarlo son 0 + (1000 - 500) + 24 = 524 px.
        a.getBoundingClientRect = function () { return { top: 700, bottom: 1000 }; };
        anclas['#' + id] = a;
        cartas['#' + id] = card;
    });
    anclas['#plan-scroll'] = caja;

    const nav = [];
    const toasts = [];
    const timers = [];
    const sandbox = {
        console: { log: function () {}, warn: function () {}, error: function () {} },
        setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms }); return timers.length; },
        clearTimeout: function () {},
        Math: Math, Number: Number, Array: Array, Object: Object, Date: FakeDate,
        isFinite: isFinite, JSON: JSON, String: String, parseInt: parseInt,
        POR_MES: f.porMes || POR_MES_DEMO,
        KPI: f.kpi || { programadas: 254, realizadas: 119, pendientes: 135, vencidas: 87, pct: 47 },
        anioSel: f.anio || 2026,
        document: {
            getElementById: function (id) { return els[id] ? els[id] : null; },
            querySelector: function (s) { return anclas[s] || null; },
            querySelectorAll: function (s) { return s.indexOf('kair-kpi__foot') !== -1 ? botones : []; },
            createElement: function (t) { return crearEl(t); }
        }
    };
    sandbox.globalThis = sandbox;
    sandbox.window = sandbox;
    sandbox.parent = { postMessage: function () { sandbox.__postMessage = true; } };
    sandbox.$ = function (s) { return anclas[s] || null; };
    sandbox.$all = function (s) { return s.indexOf('kair-kpi__foot') !== -1 ? botones : []; };
    sandbox.switchTab = function (t) { nav.push(t); };
    sandbox.toast = function (msg, kind) { toasts.push({ msg: msg, kind: kind }); };

    try {
        vm.createContext(sandbox);
        vm.runInContext(armado.js, sandbox, { filename: 'plan-view.html' });
    } catch (e) {
        return { error: 'no se pudo ejecutar el JS real: ' + e.message };
    }

    const salida = { error: null, nav: nav, toasts: toasts, timers: timers, els: els, botones: botones, cartas: cartas, scroll: caja };

    try {
        salida.serie = sandbox.serieKpi();
    } catch (e) { salida.error = 'serieKpi: ' + e.message; return salida; }

    try {
        salida.svgVacio = sandbox.curvaPlanSVG([], 'u1');
        salida.svgUnPunto = sandbox.curvaPlanSVG([7], 'u2');
        salida.svgSerie = sandbox.curvaPlanSVG([1, 2, 3], 'u3');
    } catch (e) { salida.error = 'curvaPlanSVG: ' + e.message; return salida; }

    try {
        sandbox.pintarKpiCards();
    } catch (e) { salida.error = 'pintarKpiCards: ' + e.message; return salida; }

    try {
        sandbox.initKpiFoots();
        sandbox.initKpiFoots(); // el segundo llamado no debe volver a enlazar
    } catch (e) { salida.error = 'initKpiFoots: ' + e.message; return salida; }

    salida.postMessage = !!sandbox.__postMessage;
    return salida;
}

// -- Checks ------------------------------------------------------------------
const checks = [];
function ok(nombre, cond, extra) {
    checks.push({ nombre: nombre, ok: !!cond, extra: extra === undefined ? '' : String(extra) });
}

function sumar(serie) {
    let t = 0;
    for (let i = 0; i < serie.length; i++) t += serie[i];
    return t;
}

async function correr(plan, logic, datos, informe) {
    checks.length = 0;
    const src = plan;
    const css = bloqueCssKpi(src);

    // ── 0 · Estructura del archivo ───────────────────────────────────────────
    ok('0) el modulo trae las 4 tarjetas en el diseno v2',
        src.indexOf('kair-kpi kair-kpi--v2') !== -1);
    ok('0) el archivo sigue en LF puro (lo fija test-plan-scroll-895.js)',
        (src.match(/\r\n/g) || []).length === 0,
        'CRLF=' + (src.match(/\r\n/g) || []).length);

    // ── 1 · La estructura: card dentro de card ───────────────────────────────
    TARJETAS.forEach(function (t) {
        const art = articleDe(src, t.clave);
        ok('1) la tarjeta ' + t.clave + ' existe', art !== '', t.clave);
        if (!art) return;

        ok('1) ' + t.clave + ': es una card v2',
            art.indexOf('<article class="kair-kpi kair-kpi--v2"') !== -1);
        ok('1) ' + t.clave + ': abre con la interna (card dentro de card)',
            art.indexOf('<div class="kair-kpi__inner">') !== -1);
        ok('1) ' + t.clave + ': el rotulo es "' + t.rotulo + '"',
            art.indexOf('class="kair-kpi__label">' + t.rotulo + '</span>') !== -1,
            t.rotulo);
        ok('1) ' + t.clave + ': el numero vive en la interna',
            art.indexOf('class="kair-kpi__num" id="' + t.num + '"') !== -1);
        ok('1) ' + t.clave + ': el chip vive en la interna',
            art.indexOf('kair-kpi__chip" id="' + t.chip + '"') !== -1);
        ok('1) ' + t.clave + ': la bajada vive en la interna',
            art.indexOf('class="kair-kpi__sub" id="' + t.desc + '"') !== -1);
        ok('1) ' + t.clave + ': la curva vive en la interna',
            art.indexOf('class="kair-kpi__spark" id="' + t.spark + '"') !== -1);

        // El pie tiene que ser hijo DIRECTO del article: va despues del cierre
        // de la interna y sin nada en medio.
        const posInner = art.indexOf('<div class="kair-kpi__inner">');
        const posCierre = finDeDiv(art, posInner);
        const posFoot = art.indexOf('<button type="button" class="kair-kpi__foot"');
        ok('1) ' + t.clave + ': el pie vive FUERA de la interna',
            posInner >= 0 && posCierre > 0 && posFoot > posCierre,
            'inner=' + posInner + ' cierre=' + posCierre + ' pie=' + posFoot);
        ok('1) ' + t.clave + ': el pie es hijo directo de la card (nada en medio)',
            posCierre > 0 && posFoot > posCierre && art.slice(posCierre + 6, posFoot).trim() === '',
            JSON.stringify(art.slice(posCierre + 6, posFoot)));
        ok('1) ' + t.clave + ': el pie apunta a su propio dato',
            art.indexOf('data-plan-foot="' + t.clave + '"') !== -1);
        ok('1) ' + t.clave + ': el pie es un boton (no un div disfrazado)',
            art.indexOf('<button type="button" class="kair-kpi__foot"') !== -1);
    });

    ok('1) no quedan iconos muertos en el markup ni en el CSS',
        src.indexOf('kair-kpi__icon') === -1);

    // ── 2 · El hero sigue intacto ────────────────────────────────────────────
    const hero = (function () {
        const i = src.indexOf('<div class="kair-hero">');
        if (i < 0) return '';
        const j = src.indexOf('<div class="kair-kpis">', i);
        return j < 0 ? '' : src.slice(i, j);
    })();
    ok('2) el hero sigue en el modulo', hero !== '');
    ok('2) el hero NO tiene curva de tarjeta',
        hero !== '' && hero.indexOf('kair-kpi__spark') === -1);
    ok('2) el hero NO tiene pie de tarjeta',
        hero !== '' && hero.indexOf('kair-kpi__foot') === -1);
    ok('2) el hero NO se convirtio en una card v2',
        hero !== '' && hero.indexOf('kair-kpi--v2') === -1);
    ok('2) el hero conserva su rotulo, su porcentaje y su CTA',
        hero !== '' && hero.indexOf('id="hero-eyebrow"') !== -1 &&
        hero.indexOf('id="hero-pct"') !== -1 && hero.indexOf('id="btn-ver-vencidas"') !== -1);
    ok('2) el hero sigue mostrando el porcentaje del plan',
        hero !== '' && hero.indexOf('del plan ejecutado') !== -1);

    // ── 3 · El CSS: scopeado, con tokens y sin codigo muerto ────────────────
    ok('3) el bloque de CSS de las tarjetas existe', css !== '');
    const sels = selectoresDe(sinComentarios(css));
    const sinScope = sels.filter(function (s) {
        return s.indexOf('.kair-kpi') !== -1 &&
            s.indexOf('.kair-card.plan-kpi-flash') === -1 &&
            s.indexOf('.kair-kpis') !== 0;
    });
    ok('3) toda regla de tarjeta esta scopeada bajo .kair-kpis',
        sinScope.length === 0, sinScope.join(' | '));
    ok('3) la externa usa el token de tono suave',
        css.indexOf('background:var(--kair-border-soft)') !== -1);
    ok('3) la interna usa el token de superficie clara',
        css.indexOf('background:var(--kair-surface)') !== -1);
    ok('3) el pie se pega a los bordes de la externa',
        css.indexOf('margin:0 calc(var(--kpk-gap) * -1)') !== -1);
    ok('3) el pie lleva su propia linea de borde',
        css.indexOf('border-top:1px solid var(--kair-border)') !== -1);
    ok('3) la curva es SVG con viewBox y escala uniforme',
        css.indexOf('.kair-kpi__spark__svg') !== -1 &&
        css.indexOf('width:100%') !== -1 && css.indexOf('height:auto') !== -1);
    ok('3) la curva no se estira (sin preserveAspectRatio="none")',
        css.indexOf('preserveAspectRatio') === -1);
    ok('3) el destello del pie es PROPIO del modulo',
        css.indexOf('.kair-card.plan-kpi-flash') !== -1 &&
        css.indexOf('@keyframes plan-kpi-flash') !== -1);
    ok('3) no se inventa un bloque de tema oscuro (esta pagina no tiene modo oscuro)',
        src.indexOf('[data-theme') === -1 && css.indexOf('prefers-color-scheme') === -1);
    ok('3) el fondo de la card sale de un token (no de un color fijo)',
        css.indexOf('background:#') === -1 && css.indexOf('background: #') === -1);
    ok('3) la curva nativa no usa canvas ni Chart.js',
        src.indexOf('<canvas') === -1 && src.indexOf('new Chart(') === -1);

    // ── 4 · Las curvas son honestas (el JS REAL, en un vm) ──────────────────
    const coherente = {
        kpi: { programadas: 254, realizadas: 119, pendientes: 135, vencidas: 87, pct: 47 }
    };
    const rA = ejecutarVm(src, coherente, datos);
    ok('4) el JS real se ejecuta sin errores', !rA.error, rA.error || '');
    if (!rA.error) {
        ok('4) la serie de programadas SUMA el numero de su tarjeta',
            sumar(rA.serie.prog) === 254,
            'suma=' + sumar(rA.serie.prog));
        ok('4) la serie de realizadas SUMA el numero de su tarjeta',
            sumar(rA.serie.real) === 119, 'suma=' + sumar(rA.serie.real));
        ok('4) la serie de pendientes SUMA el numero de su tarjeta',
            sumar(rA.serie.pend) === 135, 'suma=' + sumar(rA.serie.pend));
        ok('4) la serie de vencidas cubre los meses YA CERRADOS (no el mes en curso)',
            rA.serie.venc.length === 10, 'meses=' + rA.serie.venc.length);
        ok('4) con el dato coherente, la serie de vencidas SI desglosa su numero',
            rA.serie.vencSumaElNumero === true && sumar(rA.serie.venc) === 87,
            'suma=' + sumar(rA.serie.venc));

        ok('4) el chip del anio dice el anio del plan',
            rA.els['kpi-chip-anio'].textContent === 'A\u00f1o 2026',
            rA.els['kpi-chip-anio'].textContent);
        ok('4) el chip de realizadas dice el porcentaje del plan',
            rA.els['kpi-chip-pct'].textContent === '47% del plan',
            rA.els['kpi-chip-pct'].textContent);
        ok('4) el chip de pendientes dice lo que resta',
            rA.els['kpi-chip-rest'].textContent === '53% restante',
            rA.els['kpi-chip-rest'].textContent);
        ok('4) el chip de vencidas dice que requieren accion',
            rA.els['kpi-chip-venc'].textContent === 'Requieren acci\u00f3n',
            rA.els['kpi-chip-venc'].textContent);
        ok('4) la bajada de vencidas nombra su desglose',
            rA.els['kpi-desc-venc'].textContent === 'De las 135 pendientes \u00b7 meses ya cerrados',
            rA.els['kpi-desc-venc'].textContent);

        ok('4) cada curva toma el tono de su chip',
            rA.els['kpi-spark-prog'].className === 'kair-kpi__spark kair-kpi__spark--blue' &&
            rA.els['kpi-spark-real'].className === 'kair-kpi__spark kair-kpi__spark--green' &&
            rA.els['kpi-spark-pend'].className === 'kair-kpi__spark kair-kpi__spark--amber' &&
            rA.els['kpi-spark-venc'].className === 'kair-kpi__spark kair-kpi__spark--red',
            [rA.els['kpi-spark-prog'].className, rA.els['kpi-spark-venc'].className].join(' | '));
        ok('4) las 4 curvas se dibujan cuando hay dato',
            TARJETAS.every(function (t) {
                return rA.els[t.spark].innerHTML.indexOf('class="kair-kpi__spark__line"') !== -1;
            }));
    }

    // La curva vacia es una linea de puntos, NUNCA un 0.
    if (!rA.error) {
        ok('4) sin dato la curva es una linea de puntos (no un 0)',
            rA.svgVacio.indexOf('stroke-dasharray="3 4"') !== -1 &&
            rA.svgVacio.indexOf('<path') === -1 &&
            rA.svgVacio.indexOf('<circle') === -1,
            rA.svgVacio.slice(0, 160));
        ok('4) con un solo dato se dibuja el punto (con su halo), no una linea inventada',
            rA.svgUnPunto.indexOf('class="kair-kpi__spark__dot"') !== -1 &&
            rA.svgUnPunto.indexOf('class="kair-kpi__spark__halo"') !== -1 &&
            rA.svgUnPunto.indexOf('class="kair-kpi__spark__line"') === -1);
        ok('4) la curva con serie trae linea, area, guia y punto final',
            rA.svgSerie.indexOf('class="kair-kpi__spark__line"') !== -1 &&
            rA.svgSerie.indexOf('class="kair-kpi__spark__area"') !== -1 &&
            rA.svgSerie.indexOf('class="kair-kpi__spark__guide"') !== -1 &&
            rA.svgSerie.indexOf('class="kair-kpi__spark__dot"') !== -1);
        ok('4) la curva lleva su viewBox y su clase (SVG nativo)',
            rA.svgSerie.indexOf('viewBox="0 0 200 34"') !== -1 &&
            rA.svgSerie.indexOf('class="kair-kpi__spark__svg"') !== -1);
        ok('4) la curva generada no se estira (sin preserveAspectRatio="none")',
            rA.svgSerie.indexOf('preserveAspectRatio') === -1 &&
            rA.svgUnPunto.indexOf('preserveAspectRatio') === -1 &&
            rA.svgVacio.indexOf('preserveAspectRatio') === -1);
    }

    // ── 5 · Cuando el numero NO cuadra con su desglose, no se inventa ──────
    const incoherente = {
        kpi: { programadas: 254, realizadas: 119, pendientes: 135, vencidas: 41, pct: 47 }
    };
    const rB = ejecutarVm(src, incoherente, datos);
    ok('5) el JS real se ejecuta con el dato incoherente', !rB.error, rB.error || '');
    if (!rB.error) {
        ok('5) si la serie no suma el numero, NO se declara desglose',
            rB.serie.vencSumaElNumero === false,
            'suma=' + sumar(rB.serie.venc) + ' numero=' + 41);
        ok('5) sin desglose el chip lo dice',
            rB.els['kpi-chip-venc'].textContent === 'Sin desglose',
            rB.els['kpi-chip-venc'].textContent);
        ok('5) sin desglose la bajada lo explica',
            rB.els['kpi-desc-venc'].textContent === 'El plan no desglosa las vencidas',
            rB.els['kpi-desc-venc'].textContent);
        ok('5) sin desglose la curva NO se dibuja (linea de puntos)',
            rB.els['kpi-spark-venc'].innerHTML.indexOf('stroke-dasharray="3 4"') !== -1 &&
            rB.els['kpi-spark-venc'].innerHTML.indexOf('class="kair-kpi__spark__line"') === -1);
        ok('5) sin desglose la curva queda en tono gris (no en rojo de alarma)',
            rB.els['kpi-spark-venc'].className === 'kair-kpi__spark kair-kpi__spark--slate',
            rB.els['kpi-spark-venc'].className);
        ok('5) las otras tres curvas NO cambian con el dato incoherente',
            rB.els['kpi-spark-prog'].innerHTML === rA.els['kpi-spark-prog'].innerHTML &&
            rB.els['kpi-spark-pend'].innerHTML === rA.els['kpi-spark-pend'].innerHTML);
    }

    // ── 6 · Los pies llevan al detalle de SU dato ───────────────────────────
    if (!rA.error) {
        const p = rA.botones;
        const caja = rA.scroll;
        // El contenedor va de 100 a 500 y el grafico de 700 a 1000: bajarlo
        // son 0 + (1000 - 500) + 24 = 524 px.
        function medir(indice, destinoId) {
            caja.scrollTop = 0;
            caja._opts = null;
            p[indice].click();
            return {
                scrollTop: caja.scrollTop,
                suave: caja._opts ? caja._opts.behavior : null,
                flash: rA.cartas[destinoId].classList.contains('plan-kpi-flash')
            };
        }
        const mProg = medir(0, '#ch-estado');
        ok('6) el pie de programadas baja al grafico de estados',
            mProg.flash && mProg.scrollTop === 524, JSON.stringify(mProg));
        ok('6) el pie mueve SOLO el contenedor del modulo (el techo)',
            mProg.suave === 'smooth' && mProg.scrollTop > 0, JSON.stringify(mProg));
        const mReal = medir(1, '#ch-avance');
        ok('6) el pie de realizadas baja al avance mensual',
            mReal.flash && mReal.scrollTop === 524, JSON.stringify(mReal));
        const mPend = medir(2, '#ch-mes');
        ok('6) el pie de pendientes baja al mes x estado',
            mPend.flash && mPend.scrollTop === 524, JSON.stringify(mPend));
        p[3].click();
        ok('6) el pie de vencidas abre el cronograma',
            rA.nav.length === 1 && rA.nav[0] === 'cron', rA.nav.join(' | '));
        ok('6) el pie de vencidas avisa cuantas hay',
            rA.toasts.length === 1 && rA.toasts[0].msg.indexOf('87') !== -1 &&
            rA.toasts[0].msg.indexOf('vencidas') !== -1,
            rA.toasts.length ? rA.toasts[0].msg : 'sin toast');
        ok('6) los pies NO hablan con el padre', !rA.postMessage);
        ok('6) cada pie se enlaza una sola vez (no se duplica el enlace)',
            p[0]._listeners.click && p[0]._listeners.click.length === 1,
            'enlaces=' + (p[0]._listeners.click ? p[0]._listeners.click.length : 0));
        ok('6) el destello se quita solo (a los 1400 ms)',
            rA.timers.length > 0 && rA.timers[0].ms === 1400,
            'timers=' + rA.timers.length);
    }

    // Los pies existen en el markup y sus destinos existen en la pagina.
    ok('6) el grafico de estados existe en la pagina', src.indexOf('id="ch-estado"') !== -1);
    ok('6) el grafico de avance mensual existe en la pagina', src.indexOf('id="ch-avance"') !== -1);
    ok('6) el grafico de mes x estado existe en la pagina', src.indexOf('id="ch-mes"') !== -1);
    ok('6) la pestaña del cronograma existe', src.indexOf('id="tab-cron"') !== -1);

    // El codigo de los pies no usa postMessage (este modulo si lo usa para
    // pedir los datos al padre, pero la navegacion de las tarjetas es local).
    const codigoPies = sinComentarios(extraerFuncion(src, 'initKpiFoots') + extraerFuncion(src, 'irAKpi'));
    ok('6) el codigo de los pies no habla con el padre',
        codigoPies.indexOf('postMessage') === -1);
    const codigoModulo = sinComentarios(jsDe(src) + '\n' + jsDe(datos || '') + '\n' + jsDe(informe || ''));
    ok('6) el modulo NO usa scrollIntoView (el techo: el scroll lo lleva #plan-scroll)',
        codigoModulo.indexOf('scrollIntoView') === -1);
    ok('6) el pie mueve el contenedor #plan-scroll del modulo',
        codigoPies.indexOf('#plan-scroll') !== -1);

    // ── 7 · El cableado: las tarjetas se pintan y los pies se enlazan ───────
    const refresh = extraerFuncion(src, 'refreshDashboard');
    const boot = extraerFuncion(src, 'boot');
    ok('7) el dashboard pinta las tarjetas (chips, bajadas y curvas)',
        refresh.indexOf('pintarKpiCards()') !== -1);
    ok('7) los chips ya NO se pintan a mano en el dashboard',
        refresh.indexOf("setNum('kpi-chip-") === -1);
    ok('7) los 4 numeros se siguen alimentando del KPI',
        TARJETAS.every(function (t) { return refresh.indexOf("setNum('" + t.num + "'") !== -1; }));
    ok('7) el arranque enlaza los pies antes de pintar',
        boot.indexOf('initKpiFoots()') !== -1 && boot.indexOf('refreshDashboard()') !== -1 &&
        boot.indexOf('initKpiFoots()') < boot.indexOf('refreshDashboard()'));
    ok('7) el arranque sigue pintando el hero',
        refresh.indexOf("id('hero-eyebrow')") !== -1 || refresh.indexOf('hero-eyebrow') !== -1);

    // ── 8 · El sello del iframe sube ─────────────────────────────────────────
    ok('8) el iframe del plan lleva su propio sello',
        logic.indexOf('plan-view.html?v=PLAN-') !== -1);
    ok('8) el sello NO es el viejo (el modulo cambio)',
        logic.indexOf('v=PLAN-20260916-v3-fullwidth') === -1,
        (logic.match(/plan-view\.html\?v=([^&'"]+)/) || [])[1] || 'sin sello');

    // ── 9 · El dato de muestra tiene que cuadrar con su propio reparto ────
    // El literal de vencidas del dataset de muestra es el numero de las
    // pendientes de los meses YA CERRADOS. No puede ser un numero suelto:
    // si no, la curva no puede desglosarlo y la tarjeta cae en "Sin
    // desglose". El check es independiente de la fecha: exige que el
    // literal sea SOME prefijo de las P (los meses cerrados de algun mes).
    const demoMes = (function () {
        const i = (datos || src).indexOf('var DEMO_POR_MES');
        if (i < 0) return null;
        const j = src.indexOf('];', i);
        if (j < 0) return null;
        const out = [];
        const re = /\{e:(\d+),p:(\d+)\}/g;
        let m;
        while ((m = re.exec((datos || src).slice(i, j))) !== null) out.push({ e: Number(m[1]), p: Number(m[2]) });
        return out;
    })();
    const demoVenc = (function () {
        const m = /var DEMO_KPI\s*=\s*\{[^}]*vencidas:(\d+)/.exec(datos || src);
        return m ? Number(m[1]) : null;
    })();
    const prefijos = [];
    if (demoMes) {
        let acc = 0;
        demoMes.forEach(function (m) { acc += m.p; prefijos.push(acc); });
    }
    ok('9) el dataset de muestra trae su reparto mensual de 12 meses',
        !!demoMes && demoMes.length === 12, demoMes ? 'meses=' + demoMes.length : 'no se encontro');
    ok('9) el literal de vencidas es una suma de meses YA CERRADOS',
        demoVenc !== null && prefijos.indexOf(demoVenc) !== -1,
        'literal=' + demoVenc + ' | prefijos=' + prefijos.join(','));
    ok('9) el literal de vencidas no es un 0 (sin dato no es un numero)',
        demoVenc !== null && demoVenc > 0, 'literal=' + demoVenc);

    return checks;
}

// -- Corrida normal ----------------------------------------------------------
(async function main() {
    const res = await correr(ORIGINAL.plan, ORIGINAL.logic, ORIGINAL.datos, ORIGINAL.informe);
    const greens = res.filter(c => c.ok).length;
    res.forEach(c => { if (!c.ok) console.log('FALLA  ' + c.nombre + (c.extra ? '  [' + c.extra + ']' : '')); });
    console.log(greens + '/' + res.length + ' OK (checks)');
    if (greens !== res.length) process.exit(1);

    // -- Mordidas: cada una tiene que hacer FALLAR al menos un check ---------
    const MUT = [
        ['la card se queda plana (se quita la interna)',
            f => { f.plan = f.plan.split('<div class="kair-kpi__inner">').join('<div>'); }],
        ['el pie se mete dentro de la interna',
            f => { f.plan = f.plan.split('\n        </div>\n        <button type="button" class="kair-kpi__foot"').join('\n        <button type="button" class="kair-kpi__foot"'); }],
        ['el pie baja a otro grafico',
            f => { f.plan = f.plan.split("destino === 'prog') irAKpi('#ch-estado')").join("destino === 'prog') irAKpi('#ch-mes')"); }],
        ['la curva de vencidas se dibuja aunque no desglose el numero',
            f => { f.plan = f.plan.split('s.vencSumaElNumero ? s.venc : []').join('s.venc'); }],
        ['la serie de realizadas ya no suma su numero',
            f => { f.plan = f.plan.split('real.push(e);').join('real.push(0);'); }],
        ['la serie de pendientes usa las ejecutadas',
            f => { f.plan = f.plan.split('pend.push(p);').join('pend.push(e);'); }],
        ['sin dato se dibuja como un 0',
            f => { f.plan = f.plan.split('if (serie.length < 2){').join('if (serie.length < 0){'); }],
        ['la curva se estira',
            f => { f.plan = f.plan.split('class="kair-kpi__spark__svg"').join('preserveAspectRatio="none" class="kair-kpi__spark__svg"'); }],
        ['el pie vuelve a usar scrollIntoView (rompe el techo del modulo)',
            f => { f.plan = f.plan.split("caja.scrollTo({ top: destino, behavior: 'smooth' });").join("el.scrollIntoView({ behavior:'smooth', block:'center' });"); }],
        ['se quita el scope del CSS',
            f => { f.plan = f.plan.split('.kair-kpis .kair-kpi.kair-kpi--v2{').join('.kair-kpi.kair-kpi--v2{'); }],
        ['se mete un color fijo en la card',
            f => { f.plan = f.plan.split('background:var(--kair-border-soft);').join('background:#F0F2F4;'); }],
        ['se quita la llamada que pinta las tarjetas',
            f => { f.plan = f.plan.split('  pintarKpiCards();\n').join(''); }],
        ['se quita el enlace de los pies al arrancar',
            f => { f.plan = f.plan.split('  initKpiFoots();\n').join(''); }],
        ['al hero le cuelgan curva y pie',
            f => { f.plan = f.plan.split('<span class="kair-hero__eyebrow" id="hero-eyebrow">Estado General</span>').join('<span class="kair-hero__eyebrow" id="hero-eyebrow">Estado General</span><div class="kair-kpi__spark"></div><button class="kair-kpi__foot"></button>'); }],
        ['el pie pierde el borde con la externa',
            f => { f.plan = f.plan.split('margin:0 calc(var(--kpk-gap) * -1);').join('margin:0;'); }],
        ['el destello deja de ser propio del modulo',
            f => { f.plan = f.plan.split('plan-kpi-flash').join('gi-kpi-flash'); }],
        ['el sello del iframe no sube',
            f => { f.logic = f.logic.split('?v=PLAN-').join('?v=PLAN-20260916-v3-fullwidth&x=1&v=PLAN-'); }],
        ['vuelve el canvas',
            f => { f.plan = f.plan.split('<div class="kair-kpi__spark" id="kpi-spark-prog"></div>').join('<canvas id="kpi-spark-prog"></canvas>'); }],
        ['el chip de vencidas miente',
            f => { f.plan = f.plan.split("setChipKpi('kpi-chip-venc', '', 'Sin desglose');").join("setChipKpi('kpi-chip-venc', '', 'Requieren acci\\u00f3n');"); }],
        ['el literal de vencidas del dataset deja de cuadrar con su reparto mensual',
            f => { f.datos = f.datos.split('vencidas:87').join('vencidas:41'); }],
        ['la bajada de vencidas miente',
            f => { f.plan = f.plan.split("'De las ' + KPI.pendientes + ' pendientes \u00b7 meses ya cerrados'").join("'Vencidas por mes'"); }],
        ['una tarjeta cambia de rotulo',
            f => { f.plan = f.plan.split('<span class="kair-kpi__label">Vencidas</span>').join('<span class="kair-kpi__label">Vencidas viejas</span>'); }],
        ['los pies dejan de ser botones',
            f => { f.plan = f.plan.split('<button type="button" class="kair-kpi__foot"').join('<div class="kair-kpi__foot"'); }]
    ];

    let mordidasOk = 0;
    for (const par of MUT) {
        const nombre = par[0], mut = par[1];
        const copia = { plan: ORIGINAL.plan, logic: ORIGINAL.logic, datos: ORIGINAL.datos, informe: ORIGINAL.informe };
        mut(copia);
        if (copia.plan === ORIGINAL.plan && copia.logic === ORIGINAL.logic &&
            copia.datos === ORIGINAL.datos && copia.informe === ORIGINAL.informe) {
            console.log('MORDIDA "' + nombre + '" NO MUTA NADA (el texto no existe)');
            process.exit(1);
        }
        const res2 = await correr(copia.plan, copia.logic, copia.datos, copia.informe);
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
