// test-gestion-integral-cards-v2.js
// Las 3 metric cards de la tira del home de "Gestion Integral" deben seguir el
// diseno "card dentro de card" (el mismo de Recursos 📦1113, Inducciones 📦1114,
// Presupuesto 📦1117, Panel de Control 📦1118, Capacitaciones 📦1119 y Objetivos
// y Metas 📦1120).
//
// ── Por que este test existe ────────────────────────────────────────────────
// La ronda del 28-nov-2026 llevo el diseno al home de Gestion Integral. Lo que
// cambia respecto del patron viejo:
//   1. Las 3 metric cards (Plan de trabajo anual, Objetivos SST y Evaluacion
//      inicial) dejan de ser una etiqueta con un numero y una barra, y pasan a
//      ser card dentro de card: la EXTERNA toma el tono suave y envuelve a la
//      INTERNA (clara), que lleva rotulo, valor + chip, bajada y curva. El pie
//      "Ver detalle" vive en la externa.
//   2. Aparece el HERO INTACTO: el bloque oscuro "Estado general" con el score
//      de cumplimiento no se toca (lo dijo el owner de esta ronda).
//   3. La BARRA sale y su dato pasa al CHIP, con las MISMAS reglas de tono que
//      usaba la barra (ok / warning / danger): el color no cambia.
//   4. Las 3 curvas son PORCENTAJES, asi que tienen TECHO FIJO de 100.
//   5. "Sin dato" NO es un 0: el chip dice "Sin datos" y la curva no se dibuja.
//
// Que comprueba, por CONTENIDO (nunca por numero de linea) y con el JS REAL
// ejecutado en un vm (no mirando el texto):
//   1. Las 3 cards son card dentro de card y el pie queda FUERA de la interna.
//   2. El hero sigue intacto.
//   3. La barra salio y su dato esta en el chip.
//   4. La curva escala uniforme, con techo 100, y no inventa dato.
//   5. Cada curva sale de la MISMA fuente que el numero de su tarjeta.
//   6. La ventana del plan es de enero al mes en curso.
//   7. Los pies llevan a su destino y NO hablan con el padre.
//   8. El CSS es scopeado al modulo y usa tokens (el oscuro se invierte solo).
//   9. El sello (index.html).
//  10. Mordidas: el test se cae cuando se rompe el diseno a proposito.
//
// Uso: node main/test-gestion-integral-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const HOME = path.join(RAIZ, 'modules', 'gestion-integral', 'gestion-integral-home.js');
const INDEX = path.join(RAIZ, 'index.html');

const ORIGINAL = {
    home: fs.readFileSync(HOME, 'utf8'),
    idx: fs.readFileSync(INDEX, 'utf8')
};

// ── Utilidades ──────────────────────────────────────────────────────────────

// El cuerpo de un metodo de clase ("  _curvaSVG(vals, uid) { ... }").
function cuerpoDeMetodo(codigo, nombre) {
    const re = new RegExp('(^|\\n)\\s*' + nombre + '\\s*\\(');
    const m = re.exec(codigo);
    if (!m) return '';
    const i = codigo.indexOf(nombre, m.index);
    const j = codigo.indexOf('{', i);
    if (j < 0) return '';
    let depth = 0, k = j, comilla = null;
    for (; k < codigo.length; k++) {
        const ch = codigo[k];
        if (comilla) { if (ch === '\\') { k++; continue; } if (ch === comilla) { comilla = null; } continue; }
        if (ch === '"' || ch === "'" || ch === '`') { comilla = ch; continue; }
        if (ch === '{') depth++;
        else if (ch === '}') { depth--; if (depth === 0) break; }
    }
    return codigo.slice(i, k + 1);
}

// El codigo SIN comentarios: un check que busca "preserveAspectRatio" no puede
// encontrarlo en la frase que explica por que no se usa.
function sinComentarios(codigo) {
    let salida = '', estado = 'codigo', delim = '';
    for (let i = 0; i < codigo.length; i++) {
        const ch = codigo[i], sig = codigo[i + 1];
        if (estado === 'codigo') {
            if (ch === '/' && sig === '/') { estado = 'linea'; i++; continue; }
            if (ch === '/' && sig === '*') { estado = 'bloque'; i++; continue; }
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
        _attrs: {},
        _listeners: {},
        _parent: null,
        scrollIntoView: function () { this._scrolled = true; },
        closest: function () { return null; },
        setAttribute: function (k, v) { this._attrs[k] = v; },
        getAttribute: function (k) { return this._attrs[k] === undefined ? null : this._attrs[k]; },
        addEventListener: function (ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); },
        click: function () { (this._listeners.click || []).forEach(fn => fn.call(this)); }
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
function ejecutarVm(home, fixture) {
    const nombres = ['_seriesTira', '_curvaSVG', '_pintarCurvas', '_initKpiFoots', 'renderMetricCard', '_chipHTML'];
    const metodos = nombres.map(n => cuerpoDeMetodo(home, n));
    if (metodos.some(m => !m)) return { error: 'falta un metodo: ' + metodos.map((m, i) => m ? '' : nombres[i]).join(',') };

    const els = {};
    (fixture && fixture.elementos) || [];
    Object.keys((fixture && fixture.elementos) || {}).forEach(k => { els[k] = fixture.elementos[k]; });

    const pies = [];
    const botones = fixture && fixture.pies ? fixture.pies : [];

    const documento = {
        getElementById: (id) => (els[id] ? els[id] : null),
        createElement: (tag) => crearEl(tag),
        querySelectorAll: (sel) => (sel.indexOf('kair-metric-foot') !== -1 ? botones : [])
    };

    const sandbox = {
        document: documento,
        console: { log: function () {}, warn: function () {}, error: function () {} },
        setTimeout: function () { return 0; },
        showSubmoduleContent: function (cont, mod, sub) { pies.push(sub); },
        Math: Math, Number: Number, Array: Array, Object: Object, Date: Date,
        isFinite: isFinite, JSON: JSON, String: String, parseInt: parseInt
    };
    sandbox.globalThis = sandbox;
    sandbox.window = sandbox;
    sandbox.parent = { postMessage: function () {} };

    const clase = 'class F {\n' + metodos.join('\n') + '\n}';
    try {
        vm.createContext(sandbox);
        vm.runInContext(clase + '\n; globalThis.__inst = new F();', sandbox);
    } catch (e) {
        return { error: 'no se pudo ejecutar el JS real: ' + e.message };
    }
    const inst = sandbox.__inst;
    const salida = { error: null, pies: pies };

    try {
        salida.series = inst._seriesTira(fixture.plan || {}, fixture.objetivos || {}, fixture.evaluacion || {});
    } catch (e) { salida.error = '_seriesTira: ' + e.message; return salida; }

    try {
        salida.curvaPlana = inst._curvaSVG([50, 50], 'u1', 100);
        salida.curvaVacia = inst._curvaSVG([], 'u2', 100);
        salida.curvaUnPunto = inst._curvaSVG([60], 'u3', 100);
        salida.curvaSinTecho = inst._curvaSVG([50, 50], 'u4');
    } catch (e) { salida.error = '_curvaSVG: ' + e.message; return salida; }

    try {
        if (fixture.pintar !== false) {
            inst._pintarCurvas(fixture.plan || {}, fixture.objetivos || {}, fixture.evaluacion || {});
        }
    } catch (e) { salida.error = '_pintarCurvas: ' + e.message; return salida; }

    try {
        salida.card = inst.renderMetricCard({
            id: 'gi-card-plan',
            label: 'Plan de trabajo anual',
            valueHTML: '38 <small>/ 106</small>',
            desc: 'Celdas cumplidas del plan',
            chipHTML: inst._chipHTML('warning', '36% de avance'),
            sparkId: 'gi-spark-plan',
            foot: 'plan'
        });
    } catch (e) { salida.error = 'renderMetricCard: ' + e.message; return salida; }

    try {
        if (fixture.pies) inst._initKpiFoots();
    } catch (e) { salida.error = '_initKpiFoots: ' + e.message; return salida; }

    return salida;
}

// ── Checks ──────────────────────────────────────────────────────────────────
const checks = [];
function ok(nombre, cond, extra) {
    checks.push({ nombre: nombre, ok: !!cond, extra: extra === undefined ? '' : String(extra) });
}

// La zona del hero: desde su creacion hasta la primera card de metrica.
function zonaHero(home) {
    const a = home.indexOf("hero.className = 'kair-hero-card'");
    const b = home.indexOf('this.renderMetricCard(');
    if (a < 0 || b < 0 || b < a) return '';
    return home.slice(a, b);
}

// El bloque de CSS nuevo (desde la primera regla v2 hasta el fin del style).
function bloqueCss(home) {
    const i = home.indexOf('.gestion-integral-home .kair-health .kair-metric-card.kair-metric-card--v2');
    if (i < 0) return '';
    const j = home.indexOf('document.head.appendChild(style)', i);
    return j < 0 ? '' : home.slice(i, j);
}

function correr(source, idxHtml) {
    checks.length = 0;
    const idx = idxHtml || ORIGINAL.idx;

    // ── 0 · Estructura del archivo ───────────────────────────────────────────
    ok('0) el home tiene el diseno v2 de las cards', source.indexOf('kair-metric-card--v2') !== -1);
    ok('0) el home NO dibuja postMessage (en el CODIGO, no en un comentario que lo explique)',
        sinComentarios(source).indexOf('postMessage') === -1);

    // ── 1 · La estructura: card dentro de card ───────────────────────────────
    const fnCard = cuerpoDeMetodo(source, 'renderMetricCard');
    ok('1) la card externa es la que lleva el sufijo v2',
        fnCard.indexOf("'kair-metric-card kair-metric-card--v2'") !== -1);
    ok('1) la card abre con la interna (card dentro de card)',
        /<div class="kair-metric-inner">/.test(fnCard));
    ok('1) el pie vive FUERA de la interna',
        (function () {
            const a = fnCard.indexOf('<div class="kair-metric-inner">');
            const b = fnCard.indexOf('</div>', fnCard.indexOf('kair-spark'));
            const pie = fnCard.indexOf('kair-metric-foot');
            return a !== -1 && b !== -1 && pie > b;
        })(), 'interna=' + fnCard.indexOf('kair-metric-inner') + ' pie=' + fnCard.indexOf('kair-metric-foot'));
    ok('1) la interna lleva rotulo, valor + chip, bajada y curva',
        fnCard.indexOf('kair-metric-head') !== -1 && fnCard.indexOf('kair-metric-row') !== -1 &&
        fnCard.indexOf('kair-metric-value') !== -1 && fnCard.indexOf('chipHTML') !== -1 &&
        fnCard.indexOf('kair-metric-desc') !== -1 && fnCard.indexOf('kair-spark') !== -1 &&
        cuerpoDeMetodo(source, '_chipHTML').indexOf('kair-metric-badge') !== -1);
    ok('1) el pie es un boton con data-gi-foot',
        /<button type="button" class="kair-metric-foot" data-gi-foot="/.test(fnCard));

    // ── 2 · El hero intacto ──────────────────────────────────────────────────
    const hero = zonaHero(source);
    ok('2) el hero sigue siendo el bloque oscuro "Estado general"',
        hero.indexOf("kair-hero-card") !== -1 && hero.indexOf('Estado general') !== -1 &&
        hero.indexOf('kair-hero-score') !== -1);
    ok('2) al hero NO le colgaron curva, chip ni pie',
        hero.indexOf('kair-spark') === -1 && hero.indexOf('kair-metric-badge') === -1 &&
        hero.indexOf('kair-metric-foot') === -1, 'hero=' + hero.length + ' chars');

    // ── 3 · La barra salio ───────────────────────────────────────────────────
    const fnCardTxt = fnCard;
    ok('3) la barra de progreso salio de las cards',
        fnCardTxt.indexOf('kair-progress') === -1 && source.indexOf("progressPct:") === -1);
    ok('3) el codigo ya no pinta el ancho de una barra',
        source.indexOf('kair-progress') === -1, 'quedan ' + (source.split('kair-progress').length - 1));

    // ── 4 · El CSS ───────────────────────────────────────────────────────────
    const css = bloqueCss(source);
    ok('4) las reglas nuevas viven bajo .gestion-integral-home',
        css.indexOf('.gestion-integral-home .kair-health .kair-metric-card.kair-metric-card--v2') !== -1 &&
        (css.match(/\.gestion-integral-home\s+\.kair-health\s+\.kair-metric/g) || []).length >= 3);
    ok('4) los tonos salen de tokens (no de colores fijos)',
        (css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length === 0,
        (css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).join(','));
    ok('4) NO se invento un bloque de tema oscuro (los tokens se invierten solos)',
        (css.match(/data-theme/g) || []).length === 0);
    ok('4) el esqueleto (skeleton) queda con el alto de la card nueva',
        /\.gestion-integral-home \.kair-health \.kair-metric-card \{[^}]*min-height:\s*clamp\(200px, 17vw, 224px\)/.test(css));

    // ── 5 · El sello ──────────────────────────────────────────────────────────
    ok('5) el sello del home en index.html es el de esta ronda',
        idx.indexOf('gestion-integral-home.js?v=GESTION-INTEGRAL-20261128-v1-cards') !== -1);

    // ── 6 · El JS REAL ───────────────────────────────────────────────────────
    const plan = {
        celdasProgramadas: 106,
        celdasEjecutadas: 38,
        celdasPendientes: 68,
        porcentajeAvanceCeldas: 36,
        currentMonthIdx: 10,
        avancePorMes: [3, 7, 12, 16, 20, 24, 28, 31, 34, 35, 36, 36]
    };
    const objetivos = {
        total: 15, cumplidos: 7, porcentaje: 47,
        porPrincipio: {
            1: { nombre: 'Prevencion', total: 6, cumplidos: 5, porcentaje: 83 },
            2: { nombre: 'Requisitos Legales', total: 4, cumplidos: 2, porcentaje: 50 },
            3: { nombre: 'Satisfaccion Cliente', total: 3, cumplidos: 1, porcentaje: 33 },
            4: { nombre: 'Recursos y Mejora', total: 2, cumplidos: 0, porcentaje: 0 }
        }
    };
    const evaluacion = {
        disponible: true,
        combinado: { cumplimiento: 35, hallazgosCriticos: 3 },
        ministerio: { disponible: true, cumplimiento: 40 },
        arl: { disponible: true, cumplimiento: 30 }
    };

    const sparkPlan = crearEl('div', 'gi-spark-plan');
    const sparkObj = crearEl('div', 'gi-spark-objetivos');
    const sparkEval = crearEl('div', 'gi-spark-evaluacion');
    const chart = crearEl('div', 'kair-chart-plan');
    const chartCard = crearEl('article');
    chart.closest = (sel) => (sel === '.kair-card' ? chartCard : null);

    const piePlan = crearEl('button');
    piePlan.setAttribute('data-gi-foot', 'plan');
    const pieObj = crearEl('button');
    pieObj.setAttribute('data-gi-foot', 'objetivos');
    const pieEval = crearEl('button');
    pieEval.setAttribute('data-gi-foot', 'evaluacion');

    const r = ejecutarVm(source, {
        plan: plan, objetivos: objetivos, evaluacion: evaluacion,
        elementos: {
            'gi-spark-plan': sparkPlan,
            'gi-spark-objetivos': sparkObj,
            'gi-spark-evaluacion': sparkEval,
            'kair-chart-plan': chart
        },
        pies: [piePlan, pieObj, pieEval]
    });

    ok('6) el JS real se ejecuta sin errores', !r.error, r.error || '');

    if (!r.error) {
        // 6a · La serie del plan: de enero al mes en curso, y termina en el % del chip
        ok('6a) la serie del plan va de enero al mes en curso (11 puntos en noviembre)',
            r.series.plan.length === 11, 'len=' + r.series.plan.length);
        ok('6a) la serie del plan NO incluye los meses que todavia no llegan',
            r.series.plan.indexOf(36) !== -1 && r.series.plan.length === 11);
        ok('6a) la curva del plan termina en el mismo % que el chip (36)',
            r.series.plan[r.series.plan.length - 1] === 36,
            'ultimo=' + r.series.plan[r.series.plan.length - 1]);

        // 6b · La serie de objetivos: solo los principios con indicadores
        ok('6b) la serie de objetivos trae los 4 principios con indicadores',
            r.series.objetivos.length === 4, 'len=' + r.series.objetivos.length);
        ok('6b) la serie de objetivos trae el % de cada principio',
            r.series.objetivos.join(',') === '83,50,33,0', r.series.objetivos.join(','));

        // 6c · La serie de evaluacion: Ministerio y ARL
        ok('6c) la serie de evaluacion trae las 2 fuentes disponibles',
            r.series.evaluacion.length === 2 && r.series.evaluacion.join(',') === '40,30',
            r.series.evaluacion.join(','));

        // 6d · La curva: escala uniforme, techo 100 y sin inventar dato
        ok('6d) la curva escala uniforme (viewBox fijo + width/height auto en el CSS)',
            /viewBox="0 0 200 34"/.test(r.curvaPlana) && css.indexOf('height: auto') !== -1);
        ok('6d) la curva NO se estira (nada de preserveAspectRatio="none")',
            sinComentarios(source).indexOf('preserveAspectRatio') === -1);
        ok('6d) la curva tiene TECHO 100: una serie plana de 50% no toca el techo',
            (function () {
                const m = /class="kair-spark__dot" cx="[\d.]+" cy="([\d.]+)"/.exec(r.curvaPlana);
                if (!m) return false;
                const y = parseFloat(m[1]);
                return y > 10 && y < 22;
            })(), 'y=' + (/class="kair-spark__dot" cx="[\d.]+" cy="([\d.]+)"/.exec(r.curvaPlana) || [])[1]);
        ok('6d) el que dibuja es el que pasa el techo 100 (no lo calcula)',
            cuerpoDeMetodo(source, '_pintarCurvas').indexOf(', 100)') !== -1);
        ok('6d) sin tope, la misma serie se pegaria al techo (por eso el tope es un dato)',
            (function () {
                const m = /class="kair-spark__dot" cx="[\d.]+" cy="([\d.]+)"/.exec(r.curvaSinTecho);
                if (!m) return false;
                return parseFloat(m[1]) < 10;
            })());
        ok('6d) sin dato no hay curva: sale la linea de puntos, no un invento',
            r.curvaVacia.indexOf('stroke-dasharray="3 4"') !== -1 &&
            r.curvaVacia.indexOf('kair-spark__line') === -1);
        ok('6d) un solo dato medido se dibuja como punto + halo (no como linea de puntos)',
            r.curvaUnPunto.indexOf('kair-spark__dot') !== -1 &&
            r.curvaUnPunto.indexOf('kair-spark__halo') !== -1 &&
            r.curvaUnPunto.indexOf('kair-spark__line') === -1);

        // 6e · Las curvas se pintan en los 3 huecos
        ok('6e) las 3 curvas se pintan en su tarjeta',
            sparkPlan.innerHTML.indexOf('kair-spark__svg') !== -1 &&
            sparkObj.innerHTML.indexOf('kair-spark__svg') !== -1 &&
            sparkEval.innerHTML.indexOf('kair-spark__svg') !== -1);

        // 6f · La card que produce el JS real
        ok('6f) la card real es card dentro de card con el pie fuera',
            r.card.className.indexOf('kair-metric-card--v2') !== -1 &&
            r.card.innerHTML.indexOf('<div class="kair-metric-inner">') !== -1 &&
            r.card.innerHTML.indexOf('kair-metric-foot') !== -1);
        ok('6f) la card real NO tiene barra de progreso',
            r.card.innerHTML.indexOf('kair-progress') === -1);

        // 6g · Los pies van a su destino
        piePlan.click();
        ok('6g) el pie del plan baja al grafico de ejecucion (scroll + destello)',
            chart._scrolled === true && chartCard.classList.contains('gi-kpi-flash'));
        pieObj.click();
        pieEval.click();
        ok('6g) el pie de objetivos abre el submodulo 2.2.1',
            r.pies.indexOf('2.2.1 Objetivos SST') !== -1, r.pies.join(' | '));
        ok('6g) el pie de evaluacion abre el submodulo 2.3.1',
            r.pies.indexOf('2.3.1 Evaluación inicial del SG-SST') !== -1, r.pies.join(' | '));
    }

    // ── 7 · El "sin dato" NO es un 0 ─────────────────────────────────────────
    const rSin = ejecutarVm(source, {
        plan: { celdasProgramadas: 0, porcentajeAvanceCeldas: 0, currentMonthIdx: 10, avancePorMes: [] },
        objetivos: { total: 0, cumplidos: 0, porcentaje: 0, porPrincipio: {} },
        evaluacion: { disponible: false, combinado: { cumplimiento: 0, hallazgosCriticos: 0 } },
        elementos: {}, pies: []
    });
    ok('7) sin datos, las 3 series quedan vacias (no son ceros inventados)',
        !rSin.error && rSin.series.plan.length === 0 && rSin.series.objetivos.length === 0 &&
        rSin.series.evaluacion.length === 0,
        rSin.error || JSON.stringify(rSin.series));
    // Fixture PARCIAL: un principio con indicadores y otro sin ellos.
    const rParcial = ejecutarVm(source, {
        plan: { celdasProgramadas: 10, porcentajeAvanceCeldas: 50, currentMonthIdx: 3, avancePorMes: [10, 25, 40, 50] },
        objetivos: {
            total: 5, cumplidos: 2, porcentaje: 40,
            porPrincipio: {
                1: { nombre: 'Prevencion', total: 0, cumplidos: 0, porcentaje: 0 },
                2: { nombre: 'Requisitos Legales', total: 5, cumplidos: 2, porcentaje: 40 }
            }
        },
        evaluacion: { disponible: false, combinado: { cumplimiento: 0, hallazgosCriticos: 0 } },
        elementos: {}, pies: []
    });
    ok('7) un principio sin indicadores no entra en la serie (no es un 0)',
        !rParcial.error && rParcial.series.objetivos.length === 1 && rParcial.series.objetivos[0] === 40,
        rParcial.error || JSON.stringify(rParcial.series));

    return checks;
}

// ── Corrida normal ──────────────────────────────────────────────────────────
let fallan = correr(ORIGINAL.home);
const greens = fallan.filter(c => c.ok).length;
fallan.forEach(c => { if (!c.ok) console.log('FALLA  ' + c.nombre + (c.extra ? '  [' + c.extra + ']' : '')); });
console.log(greens + '/' + fallan.length + ' OK (checks)');
if (greens !== fallan.length) process.exit(1);

// ── Mordidas: cada una tiene que hacer FALLAR al menos un check ────────────
const MUT = [
    ['se quita el scope del CSS',
        f => { f.home = f.home.split('.gestion-integral-home .kair-health .kair-metric-card.kair-metric-card--v2').join('.kair-metric-card--v2'); }],
    ['se mete un color fijo en la card nueva',
        f => { f.home = f.home.split('background: var(--kair-soft);').join('background: #F1F4F8;'); }],
    ['vuelve la barra de progreso',
        f => { f.home = f.home.split('<div class="kair-spark" id="\' + (opts.sparkId || \'\') + \'"></div>').join('<div class="kair-progress"><i></i></div>'); }],
    ['se estira el SVG',
        f => { f.home = f.home.split('class="kair-spark__svg"').join('preserveAspectRatio="none" class="kair-spark__svg"'); }],
    ['la curva se inventa el dato (dibuja aunque no haya serie)',
        f => { f.home = f.home.split("if (serie.length < 2) {").join("if (serie.length < 0) {"); }],
    ['la serie del plan no se recorta al mes en curso',
        f => { f.home = f.home.split('var ventana = Math.min(avance.length, mesActual + 1);').join('var ventana = avance.length;'); }],
    ['la serie de objetivos mete los principios sin indicadores',
        f => { f.home = f.home.split('if (!(Number(p.total) > 0)) continue;').join(''); }],
    ['la curva pierde el techo fijo',
        f => { f.home = f.home.split("this._curvaSVG(mapa[ids[i]], 'spk-' + ids[i], 100)").join("this._curvaSVG(mapa[ids[i]], 'spk-' + ids[i])"); }],
    ['el pie cuelga una curva al hero',
        f => { f.home = f.home.split("hero.innerHTML = ''").join("hero.innerHTML = '<div class=\"kair-spark\"></div>';"); }],
    ['el pie abre el submodulo equivocado',
        f => { f.home = f.home.split('2.3.1 Evaluación inicial del SG-SST').join('2.9.1 Lo que sea'); }],
    ['el pie habla con el padre por postMessage',
        f => { f.home = f.home.split('showSubmoduleContent(self.container, self.moduleName, \'2.2.1 Objetivos SST\');').join('window.parent.postMessage({ tipo: \'abrir\' }, \'*\');'); }],
    ['la barra vuelve a ser el dato (se borra el chip)',
        f => { f.home = f.home.split('chipHTML: this._chipHTML(').join('chipHTML: ( \' );'); }],
    ['el esqueleto queda con el alto viejo (salta todo al llegar los datos)',
        f => { f.home = f.home.split('.gestion-integral-home .kair-health .kair-metric-card {\n                min-height: clamp(200px, 17vw, 224px);\n            }').join(''); }],
    ['el sello no sube en index.html',
        f => { f.idx = f.idx.split('GESTION-INTEGRAL-20261128-v1-cards').join('GESTION-INTEGRAL-20260918-bar-chart-html'); }]
];

let mordidasOk = 0;
MUT.forEach(([nombre, mut]) => {
    const copia = { home: ORIGINAL.home, idx: ORIGINAL.idx };
    mut(copia);
    const antes = checks.length;
    const res = correr(copia.home, copia.idx);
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
