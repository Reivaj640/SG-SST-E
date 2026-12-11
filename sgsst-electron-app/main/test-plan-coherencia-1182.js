// main/test-plan-coherencia-1182.js
// 📦1182 · El Plan de Trabajo cuenta SIEMPRE lo mismo, en todas partes.
//
// -- Por qué este test existe --
// El owner pidió que las actividades cumplidas, pendientes y sin programar
// correspondieran con los datos de la sección de avance, y que las gráficas y
// las tablas correspondieran. La auditoría encontró NUEVE cosas:
//
//   1. Las marcas en minúscula del Excel ('p', 'c') se descartaban: el módulo
//      mostraba 273/237/36/10 y 87% cuando el archivo dice 278/238/40/13 y 86%,
//      y 5 actividades "sin programar" sí tenían marca.
//   2. El home contaba ACTIVIDADES (56 de 105 = 53%) y el módulo CELDAS (86%).
//   3. "Actividades por Estado" mezclaba unidades: 28 actividades contra 36 y
//      237 celdas (sumaban 301 con solo 105 actividades).
//   4. La leyenda "Programadas" graficaba las P, mientras la tarjeta
//      "Programadas" es C + P.
//   5. Los tooltips decian "actividades" y contaban celdas.
//   6. "Vencidas" es un subconjunto de "Pendientes" y se mostraba como categoría
//      aparte, sin decirlo.
//   7. Los ejes eran fijos (72, 120, 30) y el dato ya los superaba.
//   8. El aviso de vencidas decía un "87" escrito a mano.
//   9. Una P en una fila de encabezado que nadie cuenta ni muestra.
//
// Lo que este test fija (con la pantalla MONTADA y con el cálculo del home
// corrido contra un Excel sintético, no contra el archivo del cliente):
//
//   · buildArbol normaliza la marca (minúscula y espacios) y NO cuenta la fila
//     de encabezado.
//   · El KPI es por celdas y las tres barras de "Actividades por Estado" son
//     por ACTIVIDAD y suman el total del plan.
//   · Los cinco ejes se calculan con el dato (escala) y ningún punto se sale.
//   · Cada rótulo y cada tooltip dice la unidad y la serie que grafica.
//   · "Vencidas" se dice como subconjunto de las pendientes.
//   · El aviso de vencidas lleva el número real.
//   · El home (main.js + gestion-integral-home.js) cuenta lo mismo que el
//     módulo, y su curva termina en el mismo % que su chip.
//
// Uso: node main/test-plan-coherencia-1182.js

'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');

const ORIGINAL = {
    vista: leer('modules/gestion-integral/plan-trabajo/plan-view.html'),
    datos: leer('modules/gestion-integral/plan-trabajo/plan-datos.js'),
    informe: leer('modules/gestion-integral/plan-trabajo/plan-informe.html'),
    logica: leer('modules/gestion-integral/plan-trabajo/plan-trabajo-logic.js'),
    idx: leer('index.html'),
    main: leer('main.js'),
    home: leer('modules/gestion-integral/gestion-integral-home.js')
};

// ── Mutar sin String.replace con $ (trampa del PROMPT.md) ────────────────
function mutar(texto, antes, despues) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' + String(antes).slice(0, 70));
    }
    return partes.join(despues);
}

// ── Extraer una función por su nombre (cierre en la columna 0) ───────────
function extraerFns(src, nombres) {
    let out = '';
    nombres.forEach(function (n) {
        const i = src.indexOf('function ' + n + '(');
        if (i < 0) throw new Error('no se encontro la funcion ' + n);
        const j = src.indexOf('\n}\n', i);
        if (j < 0) throw new Error('no se pudo cerrar la funcion ' + n);
        out += src.slice(i, j + 3) + '\n';
    });
    return out;
}

// calculatePlanTrabajoStats NO se puede cortar con "\n}\n": el for interno
// cierra con una llave en la columna 0 y deja el bloque desbalanceado.
function extraerPlanStats(src) {
    const i = src.indexOf('async function calculatePlanTrabajoStats(');
    if (i < 0) throw new Error('no se encontro calculatePlanTrabajoStats');
    const fin = src.indexOf('\n  return stats;\n}', i);
    if (fin < 0) throw new Error('no se pudo cerrar calculatePlanTrabajoStats');
    return src.slice(i, fin + '\n  return stats;\n}'.length);
}

// ── El barrido de CJK / cirilico / hangul ────────────────────────────────
function barrido(s) {
    const malas = [];
    for (const c of String(s || '')) {
        const q = c.codePointAt(0);
        const esCJK = (q >= 0x4e00 && q <= 0x9fff) || (q >= 0x3400 && q <= 0x4dbf) ||
                      (q >= 0xf900 && q <= 0xfaff) || (q >= 0x3000 && q <= 0x303f) ||
                      (q >= 0xff00 && q <= 0xffef);
        const esCirilico = (q >= 0x0400 && q <= 0x04ff) || (q >= 0x0500 && q <= 0x052f);
        const esHangul = (q >= 0xac00 && q <= 0xd7af) || (q >= 0x1100 && q <= 0x11ff) ||
                         (q >= 0x3130 && q <= 0x318f);
        if (esCJK || esCirilico || esHangul) malas.push('U+' + q.toString(16).toUpperCase());
    }
    return malas;
}

function eolDe(txt) {
    const s = String(txt || '');
    const crlf = (s.match(/\r\n/g) || []).length;
    const lf = (s.match(/(?<!\r)\n/g) || []).length;
    if (crlf === 0) return 'LF';
    if (lf === 0) return 'CRLF';
    return 'MIXTO';
}

// ── La pantalla se MONTA en jsdom (§7.2b) ────────────────────────────────
let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }
let XLSX = null;
try { XLSX = require('xlsx'); } catch (e) { XLSX = null; }

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const ANIO = new Date().getFullYear();
const MES_ACTUAL = new Date().getMonth();

/* 📦1190 · El motor (esc, buildArbol, computeDerived) vive en plan-datos.js:
   lo comparten el tablero y el informe, para que el KPI se calcule UNA vez.
   El resto de las funciones son del tablero. */
/* 📦1199 · La regla de los meses ya cerrados (mesesCerradosDe) es del motor:
   la usa el tablero, asi que el sandbox la tiene que tener. */
const FN_MOTOR = ['esc', 'buildArbol', 'mesesCerradosDe', 'computeDerived'];
const FN_VISTA = [
    'escala', 'el', 'rowHtml', 'makeTip',
    'renderEstado', 'renderAvance', 'renderTrim', 'renderMes', 'renderCat', 'renderRadar',
    'renderCharts', 'renderHero', 'refreshRadarCards', 'serieKpi', 'curvaPlanSVG',
    'setChipKpi', 'pintarCurvasKpi', 'pintarKpiCards', 'pintarSinProgramar', 'refreshDashboard'
];

// ── El fixture: los datos que el handler le da al módulo ─────────────────
function m12(pares) {
    const out = new Array(12).fill('');
    Object.keys(pares).forEach(function (k) { out[Number(k)] = pares[k]; });
    return out;
}
function item(id, name, level, type, months) {
    return {
        id: id, rowIndex: id + 8, name: name, level: level, type: type, expanded: true,
        responsible: 'Profesional SST', months: months, observations: '', avance: '', estado: ''
    };
}
function fixture() {
    const items = [];
    let id = 1;
    items.push(item(id++, 'MEDICINA PREVENTIVA Y DEL TRABAJO', 1, 'header', m12({})));
    // 📦 La fila de encabezado con una P en mayo: nadie la cuenta ni la muestra.
    items.push(item(id++, 'PLANEAR', 2, 'header', m12({ 4: 'P' })));
    for (let i = 0; i < 40; i++) {
        items.push(item(id++, 'Actividad trimestral ' + (i + 1), 4, 'activity', m12({ 0: 'C', 1: 'C', 2: 'C' })));
    }
    items.push(item(id++, 'Actividad con c minuscula', 4, 'activity', m12({ 3: 'c' })));
    items.push(item(id++, 'Actividad con espacios', 4, 'activity', m12({ 4: ' C ' })));
    items.push(item(id++, 'Actividad con p minuscula', 4, 'activity', m12({ 5: 'p' })));
    items.push(item(id++, 'Actividad P en diciembre', 4, 'activity', m12({ 11: 'P' })));
    items.push(item(id++, 'Actividad mixta', 4, 'activity', m12({ 6: 'C', 7: 'P' })));
    items.push(item(id++, 'Actividad sin marca', 4, 'activity', m12({})));
    items.push(item(id++, 'SEGURIDAD INDUSTRIAL', 1, 'header', m12({})));
    items.push(item(id++, 'Actividad septiembre', 4, 'activity', m12({ 8: 'C' })));
    items.push(item(id++, 'Actividad octubre', 4, 'activity', m12({ 9: 'P' })));
    items.push(item(id++, 'Actividad sin marca 2', 4, 'activity', m12({})));
    return items;
}

// Lo que el fixture DICE (contado a mano, celda a celda, sin tocar el código
// de producción): 124 C · 4 P · 49 actividades · 44 / 3 / 2.
const ESPERADO = {
    actividades: 49,
    celdasC: 124,
    celdasP: 4,
    programadas: 128,
    pct: 97,
    conAvance: 44,
    soloPendientes: 3,
    sinProgramar: 2,
    // las P de meses ya cerrados (Jun, Ago, Oct) — Dic todavía no cierra
    vencidas: [5, 7, 9].filter(function (i) { return i < MES_ACTUAL; }).length,
    porMes: [
        { e: 40, p: 0 }, { e: 40, p: 0 }, { e: 40, p: 0 }, { e: 1, p: 0 },
        { e: 1, p: 0 }, { e: 0, p: 1 }, { e: 1, p: 0 }, { e: 0, p: 1 },
        { e: 1, p: 0 }, { e: 0, p: 1 }, { e: 0, p: 0 }, { e: 0, p: 1 }
    ],
    categorias: [
        { n: 'MEDICINA PREVENTIVA Y DEL TRABAJO', e: 123, p: 3 },
        { n: 'SEGURIDAD INDUSTRIAL', e: 1, p: 1 }
    ]
};

function montar(F) {
    if (!JSDOM) return { ok: false, detalle: 'jsdom no esta disponible' };
    let dom = null;
    try {
        dom = new JSDOM(F.vista, { runScripts: 'outside-only', url: 'http://localhost/' });
    } catch (e) {
        return { ok: false, detalle: 'jsdom no pudo crear el DOM: ' + (e && e.message) };
    }
    const w = dom.window;
    const d = w.document;
    let codigo = '';
    try {
        codigo = extraerFns(F.datos, FN_MOTOR) + '\n' + extraerFns(F.vista, FN_VISTA);
    } catch (e) {
        return { ok: false, detalle: 'no se pudo extraer el bloque: ' + e.message };
    }
    const sandbox = {
        document: d,
        window: w,
        console: { log: function () {}, warn: function () {}, error: function () {} },
        MESES: MESES,
        NS: 'http://www.w3.org/2000/svg',
        REAL: { periodsData: {}, demo: false },
        anioSel: ANIO,
        POR_MES: [],
        CATEGORIAS: [],
        KPI: {},
        ESTADOS_BARRAS: [],
        ARBOL: [],
        log: function () {},
        toast: function () {},
        setTimeout: setTimeout
    };
    sandbox.$ = function (s, c) { return (c || d).querySelector(s); };
    sandbox.$all = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
    vm.createContext(sandbox);
    try {
        vm.runInContext(codigo, sandbox);
    } catch (e) {
        return { ok: false, detalle: 'el bloque tiro: ' + (e && e.message) };
    }
    if (typeof sandbox.refreshDashboard !== 'function') {
        return { ok: false, detalle: 'no quedo definida refreshDashboard' };
    }
    const items = fixture();
    sandbox.REAL.periodsData[String(ANIO)] = items;
    sandbox.ARBOL = sandbox.buildArbol(items);
    sandbox.refreshDashboard();
    return { ok: true, w: w, d: d, sandbox: sandbox, items: items };
}

// ── Los rótulos del eje de una gráfica ──────────────────────────────────
function ejeDe(d, id, anchor, fontSize) {
    const svg = d.querySelector('#' + id + ' svg');
    if (!svg) return [];
    return Array.prototype.slice.call(svg.querySelectorAll('text'))
        .filter(function (t) {
            return t.getAttribute('text-anchor') === anchor && t.getAttribute('font-size') === fontSize;
        })
        .map(function (t) { return Number(t.textContent); })
        .filter(function (n) { return isFinite(n); });
}
function maxDe(arr) { return arr.length ? Math.max.apply(null, arr) : NaN; }

function tipDe(M, selector) {
    const el = (typeof selector === 'string') ? M.d.querySelector(selector) : selector;
    if (!el) return null;
    const cuerpo = el.closest('.kair-chart-body');
    const tip = cuerpo ? cuerpo.querySelector('.kair-tip') : null;
    if (!tip) return null;
    el.dispatchEvent(new M.w.MouseEvent('mousemove', { bubbles: true, clientX: 20, clientY: 20 }));
    return tip.innerHTML;
}

// ── El cálculo del home, corrido de verdad contra un Excel sintético ─────
async function statsDeMain(srcMain) {
    if (!XLSX) return { error: 'xlsx no esta disponible' };
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'ka1182-'));
    const planDir = path.join(raiz, '2. Gestión Integral', '2.4.1 Plan de Trabajo Anual');
    fs.mkdirSync(planDir, { recursive: true });

    const filas = [];
    for (let i = 0; i < 7; i++) filas.push(['TITULO', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
    filas.push(['N°', 'ACTIVIDADES', 'RESPONSABLE', 'ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN',
        'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC', '% DE AVANCE', 'ESTADO', 'OBSERVACIONES']);
    const items = fixture();
    items.forEach(function (it) {
        const colA = it.level === 1 ? 'T1' : (it.level === 2 ? 'T2' : (it.level === 3 ? 'T3' : it.id));
        const fila = [colA, it.name, it.responsible];
        it.months.forEach(function (v) { fila.push(v); });
        fila.push('', '', '');
        filas.push(fila);
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), 'PLAN DE TRABAJO ANUAL');
    const nombre = 'GI-FO-045 PLAN DE TRABAJO ANUAL ' + ANIO + ' SST.xlsx';
    XLSX.writeFile(wb, path.join(planDir, nombre));

    const codigo = extraerFns(srcMain, ['elegirArchivoPlan']) + '\n' + extraerPlanStats(srcMain);
    const caja = {
        console: { log: function () {}, warn: function () {}, error: function () {} },
        fs: fs, fsp: fs.promises, path: path, xlsx: XLSX,
        sendLog: function () {},
        Date: Date, Math: Math, JSON: JSON, String: String, Number: Number,
        Object: Object, Array: Array, Set: Set, Promise: Promise,
        isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt
    };
    caja.globalThis = caja;
    vm.createContext(caja);
    try {
        vm.runInContext(codigo, caja, { filename: 'main.js' });
        const stats = await caja.calculatePlanTrabajoStats(raiz, ANIO);
        try { fs.rmSync(raiz, { recursive: true, force: true }); } catch (e) { /* temporal */ }
        return { stats: stats };
    } catch (e) {
        try { fs.rmSync(raiz, { recursive: true, force: true }); } catch (e2) { /* temporal */ }
        return { error: 'no se pudo ejecutar calculatePlanTrabajoStats: ' + (e && e.message) };
    }
}

// ═════════════════════════════════════════════════════════════════════════
// LOS CHECKS
// ═════════════════════════════════════════════════════════════════════════
async function evaluar(F) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · EL DATO: la pantalla montada con el fixture ══ */
    const M = montar(F);
    ok('1) la pantalla se monta con el plan del fixture', M.ok, M.detalle || '');
    if (!M.ok) {
        return { total: checks.length, checks: checks, rojos: checks.filter(c => !c.c).map(c => c.n + (c.e ? '  [' + c.e + ']' : '')) };
    }
    const S = M.sandbox;
    const K = S.KPI;

    // -- La marca en minúscula y con espacios ya no se descarta --
    const acts = [];
    S.ARBOL.forEach(function (f) {
        (f.hijos || []).forEach(function (a) { acts.push(a); });
        (f.grupos || []).forEach(function (g) { g.hijos.forEach(function (a) { acts.push(a); }); });
    });
    const porNombre = function (n) { return acts.filter(function (a) { return a.nombre.indexOf(n) === 0; })[0]; };
    const minuscula = porNombre('Actividad con c minuscula');
    const espacios = porNombre('Actividad con espacios');
    const pMinuscula = porNombre('Actividad con p minuscula');

    ok('2) la "c" minúscula se lee como C', minuscula && minuscula.est[4] === 'C',
        minuscula ? JSON.stringify(minuscula.est) : 'no esta');
    ok('3) la marca con espacios (" C ") se lee como C', espacios && espacios.est[5] === 'C',
        espacios ? JSON.stringify(espacios.est) : 'no esta');
    ok('4) la "p" minúscula se lee como P', pMinuscula && pMinuscula.est[6] === 'P',
        pMinuscula ? JSON.stringify(pMinuscula.est) : 'no esta');

    // -- El KPI es por celdas y coincide con el fixture --
    ok('5) el KPI cuenta las celdas con marca (128) y NO la P de la fila de encabezado',
        K.programadas === ESPERADO.programadas, 'programadas=' + K.programadas);
    ok('6) las celdas ejecutadas son 124', K.realizadas === ESPERADO.celdasC, 'realizadas=' + K.realizadas);
    ok('7) las celdas pendientes son 4', K.pendientes === ESPERADO.celdasP, 'pendientes=' + K.pendientes);
    ok('8) las vencidas son las P de los meses ya cerrados',
        K.vencidas === ESPERADO.vencidas, 'vencidas=' + K.vencidas + ' esperado=' + ESPERADO.vencidas);
    ok('9) el % del plan es el de las celdas (97)', K.pct === ESPERADO.pct, 'pct=' + K.pct);

    // -- Las tres barras son ACTIVIDADES y suman el total --
    ok('10) el plan tiene 49 actividades', K.actividades === ESPERADO.actividades, 'actividades=' + K.actividades);
    ok('11) las tres barras suman el total de actividades',
        S.ESTADOS_BARRAS.reduce(function (a, b) { return a + b.v; }, 0) === ESPERADO.actividades,
        JSON.stringify(S.ESTADOS_BARRAS.map(function (b) { return b.v; })));
    ok('12) la barra "Sin programar" son las actividades sin ninguna marca',
        S.ESTADOS_BARRAS[0].n === 'Sin programar' && S.ESTADOS_BARRAS[0].v === ESPERADO.sinProgramar,
        S.ESTADOS_BARRAS[0].n + '=' + S.ESTADOS_BARRAS[0].v);
    ok('13) la barra "Pendientes" son las que SOLO tienen meses por cumplir',
        S.ESTADOS_BARRAS[1].n === 'Pendientes' && S.ESTADOS_BARRAS[1].v === ESPERADO.soloPendientes,
        S.ESTADOS_BARRAS[1].n + '=' + S.ESTADOS_BARRAS[1].v);
    ok('14) la barra "Cumplidas" son las que tienen al menos un mes cumplido',
        S.ESTADOS_BARRAS[2].n === 'Cumplidas' && S.ESTADOS_BARRAS[2].v === ESPERADO.conAvance,
        S.ESTADOS_BARRAS[2].n + '=' + S.ESTADOS_BARRAS[2].v);

    // -- El desglose mensual y por categoría --
    const porMesOk = S.POR_MES.every(function (d, i) {
        return d.e === ESPERADO.porMes[i].e && d.p === ESPERADO.porMes[i].p;
    });
    ok('15) el desglose por mes coincide celda a celda', porMesOk, JSON.stringify(S.POR_MES));
    const catOk = S.CATEGORIAS.length === 2 &&
        S.CATEGORIAS[0].e === ESPERADO.categorias[0].e && S.CATEGORIAS[0].p === ESPERADO.categorias[0].p &&
        S.CATEGORIAS[1].e === ESPERADO.categorias[1].e && S.CATEGORIAS[1].p === ESPERADO.categorias[1].p;
    ok('16) el desglose por categoría coincide', catOk, JSON.stringify(S.CATEGORIAS));

    /* ══ 2 · LAS GRÁFICAS: los ejes y los rótulos ══ */
    // Trimestral: el dato mayor es Q1 = 120 ejecutadas.
    const ejeTrim = maxDe(ejeDe(M.d, 'ch-trim', 'end', '9.5'));
    ok('17) el eje del trimestral alcanza al dato mayor (120)',
        ejeTrim >= 120, 'eje=' + ejeTrim);
    ok('18) el eje del trimestral es el que calcula escala() con el dato',
        ejeTrim === S.escala(120).max, 'eje=' + ejeTrim + ' escala=' + S.escala(120).max);

    // Categoría: el dato mayor es 123.
    const ejeCat = maxDe(ejeDe(M.d, 'ch-cat', 'middle', '8.5'));
    ok('19) el eje de categoría alcanza al dato mayor (123)', ejeCat >= 123, 'eje=' + ejeCat);
    ok('20) el eje de categoría es el que calcula escala() con el dato',
        ejeCat === S.escala(123).max, 'eje=' + ejeCat + ' escala=' + S.escala(123).max);

    // Mes y estado: la pila mayor es 40.
    const ejeMes = maxDe(ejeDe(M.d, 'ch-mes', 'end', '9.5'));
    ok('21) el eje de mes×estado alcanza a la pila mayor (40)', ejeMes >= 40, 'eje=' + ejeMes);
    ok('22) el eje de mes×estado es el que calcula escala() con la pila',
        ejeMes === S.escala(40).max, 'eje=' + ejeMes + ' escala=' + S.escala(40).max);

    // Radar: ningún punto puede salirse del anillo exterior.
    const svgRadar = M.d.querySelector('#ch-radar svg');
    const anillos = Array.prototype.slice.call(svgRadar.querySelectorAll('path'))
        .filter(function (p) { return p.getAttribute('fill') === 'none' && p.getAttribute('stroke') === '#EDF1F5'; });
    function radioDe(path) {
        const d = path.getAttribute('d') || '';
        const nums = (d.match(/-?\d+(\.\d+)?/g) || []).map(Number);
        let max = 0;
        const cx = 340 / 2, cy = 218 / 2 + 4;
        for (let i = 0; i + 1 < nums.length; i += 2) {
            const r = Math.sqrt(Math.pow(nums[i] - cx, 2) + Math.pow(nums[i + 1] - cy, 2));
            if (r > max) max = r;
        }
        return max;
    }
    const radioAnillo = anillos.length ? Math.max.apply(null, anillos.map(radioDe)) : 0;
    const puntos = Array.prototype.slice.call(svgRadar.querySelectorAll('circle'))
        .map(function (c) { return { x: Number(c.getAttribute('cx')), y: Number(c.getAttribute('cy')) }; });
    const cx = 340 / 2, cy = 218 / 2 + 4;
    const radioMax = puntos.reduce(function (m, p) {
        return Math.max(m, Math.sqrt(Math.pow(p.x - cx, 2) + Math.pow(p.y - cy, 2)));
    }, 0);
    ok('23) ningún punto del radar se sale del anillo exterior',
        anillos.length === 3 && radioMax <= radioAnillo + 0.6,
        'punto=' + radioMax.toFixed(1) + ' anillo=' + radioAnillo.toFixed(1));

    // -- Los rótulos y los tooltips dicen la unidad y la serie --
    const leyendaTrim = M.d.querySelector('#ch-trim').closest('.kair-card').querySelector('.kair-card__legend');
    ok('24) la leyenda ámbar del trimestral dice "Pendientes" (es lo que grafica)',
        !!leyendaTrim && leyendaTrim.textContent.indexOf('Pendientes') !== -1 &&
        leyendaTrim.textContent.indexOf('Programadas') === -1,
        leyendaTrim ? leyendaTrim.textContent.replace(/\s+/g, ' ').trim() : 'sin leyenda');

    const tipTrim = tipDe(M, '#ch-trim svg rect');
    ok('25) el tooltip del trimestral dice "Pendientes" y no "Programadas"',
        !!tipTrim && tipTrim.indexOf('Pendientes') !== -1 && tipTrim.indexOf('Programadas') === -1,
        tipTrim || 'sin tooltip');

    const tipMes = tipDe(M, '#ch-mes svg rect[fill="transparent"]');
    ok('26) el tooltip de mes×estado cuenta CELDAS (no actividades)',
        !!tipMes && tipMes.indexOf('celdas') !== -1 && tipMes.indexOf('actividades') === -1,
        tipMes || 'sin tooltip');

    const tipRadar = tipDe(M, '#ch-radar svg');
    ok('27) el tooltip del radar dice "Pendientes"',
        !!tipRadar && tipRadar.indexOf('Pendientes') !== -1 && tipRadar.indexOf('Programadas') === -1,
        tipRadar || 'sin tooltip');

    // Las TRES barras: cada una dice cuantas actividades cuenta y cual la define.
    const rectsEstado = Array.prototype.slice.call(M.d.querySelectorAll('#ch-estado svg rect'));
    const tipsEstado = rectsEstado.map(function (r) { return tipDe(M, r); });
    ok('28) el tooltip de cada barra dice cuantas actividades cuenta',
        tipsEstado.length === 3 && tipsEstado.every(function (t) { return !!t && t.indexOf('actividades') !== -1; }),
        JSON.stringify(tipsEstado));
    ok('28b) la barra "Cumplidas" dice que es la que tiene meses cumplidos',
        tipsEstado.some(function (t) { return !!t && t.indexOf('mes cumplido') !== -1; }),
        JSON.stringify(tipsEstado));
    // El eje tiene que LLEGAR a la barra mas alta y no desperdiciar el grafico.
    const ejesEstado = ejeDe(M.d, 'ch-estado', 'end', '9.5');
    const maxBarra = Math.max.apply(null, S.ESTADOS_BARRAS.map(function (b) { return b.v; }));
    ok('28c) el eje de estado llega a la barra mas alta sin desperdiciar el grafico',
        ejesEstado.length > 0 && maxDe(ejesEstado) >= maxBarra &&
        maxDe(ejesEstado) <= maxBarra * 2 + 10,
        'eje=' + maxDe(ejesEstado) + ' barra=' + maxBarra);

    const tituloMes = M.d.querySelector('#ch-mes').closest('.kair-card').querySelector('.kair-card__title');
    ok('29) la gráfica de mes×estado se llama "Celdas por Mes y Estado"',
        !!tituloMes && tituloMes.textContent === 'Celdas por Mes y Estado',
        tituloMes ? tituloMes.textContent : 'sin titulo');

    const subEstado = M.d.getElementById('sub-estado');
    ok('30) la gráfica de estado dice cuántas actividades son',
        !!subEstado && subEstado.textContent.indexOf('49 actividades') !== -1,
        subEstado ? subEstado.textContent : 'sin sub');

    const descVenc = M.d.getElementById('kpi-desc-venc');
    ok('31) la tarjeta de vencidas se dice subconjunto de las pendientes',
        !!descVenc && descVenc.textContent.indexOf('De las 4 pendientes') !== -1,
        descVenc ? descVenc.textContent : 'sin bajada');

    const chipQ4 = M.d.getElementById('radar-chip-2');
    ok('32) el chip del último trimestre dice "pendientes"',
        !!chipQ4 && chipQ4.textContent.indexOf('pendientes') !== -1,
        chipQ4 ? chipQ4.textContent : 'sin chip');

    /* ══ 3 · EL CÓDIGO: lo que no se ve en el DOM ══ */
    const v = F.vista;
    ok('33) el aviso de vencidas ya no lleva un numero escrito a mano',
        v.indexOf("toast('El filtro de vencidas (87)") === -1 &&
        v.indexOf("toast(KPI.vencidas + ' celdas vencidas") !== -1);
    ok('34) la marca se normaliza en buildArbol (una sola vez)',
        F.datos.indexOf("var marca = String(v == null ? '' : v).trim().toUpperCase();") !== -1);
    ok('35) los cinco ejes salen de escala() y no de un numero fijo',
        (v.match(/var eje = escala\(/g) || []).length === 5 &&
        v.indexOf('var max = 72, step = 8;') === -1 &&
        v.indexOf('var max = 120;') === -1 &&
        v.indexOf('var max = 30, step = 10;') === -1);

    /* ══ 4 · EL HOME: main.js + gestion-integral-home.js ══ */
    const m = F.main;
    ok('36) main.js ya no trae el 197 escrito a mano',
        m.indexOf('actividadesProgramadas: 197') === -1 &&
        m.indexOf('stats.celdasEjecutadasPorMes[mIndex]++;') !== -1);
    ok('37) el panel de pendientes cuenta celdas',
        m.indexOf('planTrabajoStats.celdasPendientes') !== -1 &&
        m.indexOf('celdas del Plan de Trabajo pendientes') !== -1);

    const h = F.home;
    ok('38) la tarjeta del home muestra celdas',
        h.indexOf("valueHTML: (plan_trabajo.celdasEjecutadas || 0)") !== -1 &&
        h.indexOf("desc: 'Celdas cumplidas del plan'") !== -1 &&
        h.indexOf("desc: 'Actividades ejecutadas'") === -1);
    ok('39) la grafica del home cuenta celdas',
        h.indexOf('var pct = Number(data.porcentajeAvanceCeldas) || 0;') !== -1 &&
        h.indexOf('var total = Number(data.celdasProgramadas) || 0;') !== -1);
    ok('40) el radar del home dice "celdas pendientes"',
        h.indexOf("sub: plan.celdasPendientes + ' celdas pendientes ('") !== -1);

    // -- El cálculo real del home, contra un Excel sintético --
    const R = await statsDeMain(m);
    ok('41) calculatePlanTrabajoStats corre contra el Excel sintetico', !R.error, R.error || '');
    if (!R.error) {
        const st = R.stats;
        ok('42) el home cuenta las mismas celdas que el modulo',
            st.celdasProgramadas === K.programadas && st.celdasEjecutadas === K.realizadas &&
            st.celdasPendientes === K.pendientes,
            'home=' + st.celdasProgramadas + '/' + st.celdasEjecutadas + '/' + st.celdasPendientes +
            ' modulo=' + K.programadas + '/' + K.realizadas + '/' + K.pendientes);
        ok('43) el home cuenta las mismas vencidas que el modulo',
            st.celdasVencidas === K.vencidas, 'home=' + st.celdasVencidas + ' modulo=' + K.vencidas);
        ok('44) el % del home es el mismo del modulo',
            st.porcentajeAvanceCeldas === K.pct, 'home=' + st.porcentajeAvanceCeldas + ' modulo=' + K.pct);
        ok('45) el home cuenta las mismas actividades y el mismo "sin programar"',
            st.totalActividades === ESPERADO.actividades && st.actividadesProgramadas === 47,
            'total=' + st.totalActividades + ' conMarca=' + st.actividadesProgramadas);
        ok('46) la curva del home termina en el mismo % que su chip',
            st.avancePorMes[11] === st.porcentajeAvanceCeldas,
            'curva=' + st.avancePorMes[11] + ' chip=' + st.porcentajeAvanceCeldas);
    }

    /* ══ 5 · SELLOS, EOL Y CARACTERES ══ */
    const selloIframe = (F.logica.match(/plan-view\.html\?v=([^&'"]+)/) || [])[1] || '';
    const selloLogica = (F.idx.match(/plan-trabajo-logic\.js\?v=([^&'"]+)/) || [])[1] || '';
    ok('47) el sello del iframe no retrocede',
        /^PLAN-\d{8}-/.test(selloIframe) && Number(selloIframe.slice(5, 13)) >= 20261210, selloIframe);
    ok('48) el sello del index no retrocede',
        /^PLAN-\d{8}-/.test(selloLogica) && Number(selloLogica.slice(5, 13)) >= 20261210, selloLogica);
    ok('49) cada archivo conserva su EOL',
        eolDe(F.vista) === 'LF' && eolDe(F.datos) === 'LF' && eolDe(F.informe) === 'LF' &&
        eolDe(F.logica) === 'CRLF' && eolDe(F.idx) === 'LF' &&
        eolDe(F.main) === 'LF' && eolDe(F.home) === 'LF',
        [eolDe(F.vista), eolDe(F.datos), eolDe(F.informe), eolDe(F.logica), eolDe(F.idx), eolDe(F.main), eolDe(F.home)].join(' | '));
    const malas = barrido(F.vista).concat(barrido(F.datos), barrido(F.informe), barrido(F.main), barrido(F.home), barrido(F.logica), barrido(F.idx));
    ok('50) sin CJK, cirilico ni hangul en lo que se toco', malas.length === 0, malas.join(','));

    /* ══ 6 · 📦1190 · EL INFORME CUENTA LO MISMO QUE EL TABLERO ══ */
    /* El informe es otra pantalla, pero el DATO es el mismo: las dos cargan
       el motor compartido (plan-datos.js). Si el KPI se calculara dos veces,
       un dia los dos contarian distinto. */
    const selloVista = (F.vista.match(/plan-datos\.js\?v=([^"']+)/) || [])[1] || '';
    const selloInforme = (F.informe.match(/plan-datos\.js\?v=([^"']+)/) || [])[1] || '';
    ok('51) el tablero y el informe cargan el MISMO motor de datos',
        !!selloVista && selloVista === selloInforme &&
        F.vista.indexOf('./plan-datos.js?v=') !== -1 &&
        F.informe.indexOf('./plan-datos.js?v=') !== -1,
        'tablero=' + selloVista + ' informe=' + selloInforme);
    ok('52) el KPI se calcula en UN solo lugar (plan-datos.js)',
        F.datos.indexOf('function computeDerived') !== -1 &&
        F.vista.indexOf('function computeDerived') === -1 &&
        F.informe.indexOf('function computeDerived') === -1);

    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(c => !c.c).map(c => c.n + (c.e ? '  [' + c.e + ']' : ''))
    };
}

// ═════════════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═════════════════════════════════════════════════════════════════════════
function construirMordidas() {
    return [
        {
            nombre: 'buildArbol vuelve a descartar la marca en minuscula',
            muta: function (A) {
                A.datos = mutar(A.datos,
                    "        var marca = String(v == null ? '' : v).trim().toUpperCase();\n" +
                    "        if (marca === 'C' || marca === 'P') act.est[i + 1] = marca;",
                    "        if (v === 'C' || v === 'P') act.est[i + 1] = v;");
            }
        },
        {
            nombre: 'la fila de encabezado se cuenta como actividad',
            muta: function (A) {
                A.datos = mutar(A.datos,
                    /* 📦1186 · El ancla apunta al bloque de buildArbol CON SU
                       SIGUIENTE linea: la condicion "it.type === 'activity'"
                       ahora tambien existe en rutasDeActividades(), y un ancla
                       que aparece dos veces hace que la mordida NO aplique
                       (se re-apunta, no se borra: §7.3). */
                    "if (it.type === 'activity' || it.level === 4){\n" +
                    "      var act = { id: it.id, nombre: esc(it.name), resp: it.responsible || '', obs: it.observations || '', est: {}, _ref: it };",
                    "if (it.type === 'activity' || it.level >= 2){\n" +
                    "      var act = { id: it.id, nombre: esc(it.name), resp: it.responsible || '', obs: it.observations || '', est: {}, _ref: it };");
            }
        },
        {
            nombre: 'las barras dejan de sumar el total de actividades',
            muta: function (A) {
                A.datos = mutar(A.datos, '      actsTotal++;', '      /* nada */');
            }
        },
        {
            nombre: 'la barra de cumplidas cuenta cualquier marca',
            muta: function (A) {
                A.datos = mutar(A.datos,
                    '      if (tieneC) actsConAvance++;',
                    '      if (tieneC || tieneP) actsConAvance++;');
            }
        },
        {
            nombre: 'el eje del trimestral vuelve a 72',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    "  var eje = escala(Math.max.apply(null, Q.map(function(d){ return Math.max(d.e, d.p); }).concat([1])));",
                    '  var eje = { max: 72, step: 8 };');
            }
        },
        {
            nombre: 'el eje de categoria vuelve a 120',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    "  var eje = escala(Math.max.apply(null, CATEGORIAS.map(function(d){ return Math.max(d.e, d.p); }).concat([1])));",
                    '  var eje = { max: 120, step: 20 };');
            }
        },
        {
            nombre: 'el eje de mes vuelve a 30',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    "  var eje = escala(Math.max.apply(null, POR_MES.map(function(d){ return d.e + d.p; }).concat([1])));",
                    '  var eje = { max: 30, step: 10 };');
            }
        },
        {
            nombre: 'el radar vuelve a 30',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    "  var eje = escala(Math.max.apply(null, POR_MES.map(function(d){ return Math.max(d.e, d.p); }).concat([1])));",
                    '  var eje = { max: 30, step: 10 };');
            }
        },
        {
            nombre: 'el eje de estado vuelve a 600',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    "  var eje = escala(Math.max.apply(null, ESTADOS_BARRAS.map(function(d){ return d.v; }).concat([1])));",
                    '  var eje = { max: 600, step: 100 };');
            }
        },
        {
            nombre: 'la leyenda del trimestral vuelve a decir Programadas',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    '            <p class="kair-card__sub">Pendientes vs ejecutadas por trimestre</p>\n' +
                    '          </div>\n' +
                    '          <div class="kair-card__legend">\n' +
                    '            <span><i style="background:var(--kair-amber)"></i>Pendientes</span>',
                    '            <p class="kair-card__sub">Pendientes vs ejecutadas por trimestre</p>\n' +
                    '          </div>\n' +
                    '          <div class="kair-card__legend">\n' +
                    '            <span><i style="background:var(--kair-amber)"></i>Programadas</span>');
            }
        },
        {
            nombre: 'el tooltip de mes vuelve a decir actividades',
            muta: function (A) {
                A.vista = mutar(A.vista, "tot + ' celdas<br>'", "tot + ' actividades<br>'");
            }
        },
        {
            nombre: 'el aviso de vencidas vuelve al 87',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    "  toast(KPI.vencidas + ' celdas vencidas (pendientes de meses ya cerrados): abre cada actividad y revisa sus meses.', 'info');",
                    "  toast('El filtro de vencidas (87) se activará al integrar con los datos reales.', 'info');");
            }
        },
        {
            nombre: 'la bajada de vencidas vuelve al texto viejo',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    "    if (desc) desc.textContent = 'De las ' + KPI.pendientes + ' pendientes · meses ya cerrados';",
                    "    if (desc) desc.textContent = 'Vencidas por mes (meses ya cerrados)';");
            }
        },
        {
            nombre: 'main.js vuelve al 197 escrito a mano',
            muta: function (A) {
                A.main = mutar(A.main, '    actividadesProgramadas: 0,', '    actividadesProgramadas: 197,');
            }
        },
        {
            nombre: 'la curva del home vuelve a contar actividades',
            muta: function (A) {
                A.main = mutar(A.main,
                    '    acum += stats.celdasEjecutadasPorMes[m];',
                    '    acum += stats.actividadesPorMes[m];');
            }
        },
        {
            nombre: 'la tarjeta del home vuelve a contar actividades',
            muta: function (A) {
                A.home = mutar(A.home,
                    "            valueHTML: (plan_trabajo.celdasEjecutadas || 0) + ' <small>/ ' + (plan_trabajo.celdasProgramadas || 0) + '</small>',",
                    "            valueHTML: (plan_trabajo.actividadesEjecutadas || 0) + ' <small>/ ' + (plan_trabajo.totalActividades || 0) + '</small>',");
            }
        }
    ];
}

// ═════════════════════════════════════════════════════════════════════════
// MAIN
// ═════════════════════════════════════════════════════════════════════════
(async function () {
    console.log('═══ 📦1182 · el Plan de Trabajo cuenta lo mismo en todas partes ═══\n');

    console.log('── 1 · el codigo real ─────────────────────────────────────────────');
    const res = await evaluar(ORIGINAL);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(r => console.log('   [FAIL] ' + r));
        process.exit(1);
    }
    console.log('   ' + res.total + '/' + res.total + ' checks OK');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0, vacios = 0;
    const mordidas = construirMordidas();
    for (const m of mordidas) {
        const A = Object.assign({}, ORIGINAL);
        let r;
        try {
            m.muta(A);
            r = await evaluar(A);
        } catch (e) {
            vacios++;
            console.log('   [FALLA] ' + m.nombre + ' → mutante VACIO (' + String(e.message).slice(0, 70) + ')');
            continue;
        }
        if (r.rojos.length > 0) {
            console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
            mudas++;
        } else {
            console.log('   [FALLA] ' + m.nombre + ' → el test NO se cayo: la mordida no muerde');
        }
    }

    console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
    console.log('   ' + res.total + '/' + res.total + ' checks | ' + mordidas.length +
        ' mordidas | ' + mudas + ' muerden | ' + vacios + ' vacias');
    if (mudas < mordidas.length) {
        console.log('\n❌ hay mordidas que no muerden');
        process.exit(1);
    }
    console.log('\n✅ El plan cuenta una sola historia:');
    console.log('   · la marca en minuscula se lee, y la fila de encabezado no se cuenta');
    console.log('   · el KPI es por celdas y las barras de estado son por actividad');
    console.log('   · los ejes se calculan con el dato y cada rotulo dice su unidad');
    console.log('   · el home cuenta lo mismo que el modulo');
    process.exit(0);
})();
