// main/test-plan-informe-1183.js
// 📦1183 · El Informe Gerencial del Plan de Trabajo: un documento que se puede descargar.
// 📦1190 · El informe tiene SU PROPIA PANTALLA (plan-informe.html). Antes era una
// tercera pestana dentro de la vista del cronograma.
//
// -- Por qué este test existe --
// La tarjeta "Informe Gerencial" del portal era un alert que no hacia nada: la
// pantalla prometia un PDF que no existia. Ahora hay una pantalla propia que
// arma el documento con el MISMO dato del dashboard, y un puente que lo baja en PDF.
//
// Lo que este test fija:
//   · El informe tiene su propia pantalla y el tablero ya NO lo tiene dentro.
//   · Las dos pantallas cargan el MISMO motor de datos (plan-datos.js): los
//     numeros del informe son los del tablero, no una segunda cuenta.
//   · El informe cuenta CELDAS (no actividades) y sus numeros son los del KPI.
//   · La tabla mensual suma lo que dice el KPI; las lineas y los puntos
//     criticos salen del dato, no de un texto escrito a mano.
//   · El PDF que se descarga DICE los numeros reales (se arma con el codigo bajo
//     prueba, se LEE y se compara: un PDF que no se lee no esta verificado).
//   · La conclusion no inventa vencidas que no hay.
//   · Cada actividad pendiente dice a que grupo padre y subgrupo pertenece,
//     y las pendientes van en una TARJETA por grupo.
//   · El puente (preload -> renderer -> main) esta completo y la tarjeta ya
//     no es un alert.
//
// Uso: node main/test-plan-informe-1183.js

'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const vm = require('vm');
const url = require('url');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');

const ORIGINAL = {
    vista: leer('modules/gestion-integral/plan-trabajo/plan-view.html'),
    datos: leer('modules/gestion-integral/plan-trabajo/plan-datos.js'),
    informe: leer('modules/gestion-integral/plan-trabajo/plan-informe.html'),
    logica: leer('modules/gestion-integral/plan-trabajo/plan-trabajo-logic.js'),
    homeHtml: leer('modules/gestion-integral/plan-trabajo/plan-home.html'),
    homeJs: leer('modules/gestion-integral/plan-trabajo/plan-home.js'),
    preload: leer('preload.js'),
    renderer: leer('renderer.js'),
    main: leer('main.js'),
    idx: leer('index.html'),
    modal: leer('modules/gestion-integral/plan-trabajo/plan-modal.css'),
    pdf: leer('main/plan-informe-pdf.js')
};

// ── Mutar sin String.replace con $ (trampa del PROMPT.md) ────────────────
function mutar(texto, antes, despues) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' + String(antes).slice(0, 70));
    }
    return partes.join(despues);
}

// ── Extraer una funcion por su nombre ─────────────────────────────────────
function extraerFns(src, nombres) {
    let out = '';
    nombres.forEach(function (n) {
        let i = src.indexOf('function ' + n + '(');
        if (i < 0) throw new Error('no se encontro la funcion ' + n);
        /* 📦1183 · Si la funcion es "async", el "async" es parte de ella:
           sin el, el "await" de adentro se queda solo y el bloque no compila. */
        if (src.slice(Math.max(0, i - 6), i) === 'async ') i -= 6;
        const j = src.indexOf('\n}\n', i);
        if (j < 0) throw new Error('no se pudo cerrar la funcion ' + n);
        out += src.slice(i, j + 3) + '\n';
    });
    return out;
}

// ── Extraer un bloque suelto (los listeners de los botones) ───────────────
function extraerDespues(src, marcador) {
    const i = src.indexOf(marcador);
    if (i < 0) throw new Error('no se encontro el bloque: ' + marcador);
    const j = src.indexOf('\n\n', i);
    return src.slice(i, j < 0 ? src.length : j);
}

// ── El <body> de una pantalla, sin los <script> (no se ejecutan solos) ────
function cuerpoDe(html) {
    const i = html.indexOf('<body>');
    const j = html.lastIndexOf('</body>');
    const cuerpo = (i >= 0 && j > i) ? html.slice(i + 6, j) : '';
    return cuerpo.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
}

// ── Barrido de caracteres prohibidos ──────────────────────────────────────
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

// ── El fixture: el mismo plan de siempre, contado a mano ─────────────────
const ANIO = new Date().getFullYear();
const MES_ACTUAL = new Date().getMonth();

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
    /* 📦1189 · El fixture tiene los TRES niveles del plan real: grupo padre
       (nivel 1) > programa (nivel 2) > fase (nivel 3). Con dos niveles no se
       puede probar que la agrupacion para en el PROGRAMA y no baja a la fase. */
    items.push(item(id++, 'SVE', 2, 'header', m12({ 4: 'P' })));
    items.push(item(id++, 'PLANEAR', 3, 'header', m12({})));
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

// Lo que el fixture DICE (contado a mano, sin tocar el codigo de produccion):
// 124 C · 4 P · 128 celdas con marca · 49 actividades · 44 con avance ·
// 3 solo pendientes · 2 sin marcar · 97% de ejecucion.
// Las P que caen en meses ya cerrados (los meses < al que corre) son las
// vencidas; las demas NO son vencidas.
const ESPERADO = {
    celdasC: 124,
    celdasP: 4,
    programadas: 128,
    pct: 97,
    actividades: 49,
    conAvance: 44,
    soloPendientes: 3,
    sinProgramar: 2,
    vencidas: [5, 7, 9].filter(function (i) { return i < MES_ACTUAL; }).length,
    /* 📦1184 · Las actividades con celdas pendientes. Da igual el mes: la
       lista las trae TODAS; el mes solo decide si va marcada como vencida. */
    pendientes: [
        { nombre: 'Actividad con p minuscula', mes: 5 },
        { nombre: 'Actividad mixta', mes: 7 },
        { nombre: 'Actividad octubre', mes: 9 },
        { nombre: 'Actividad P en diciembre', mes: 11 }
    ]
};

// ── La pantalla montada (jsdom) ───────────────────────────────────────────
let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }

/* 📦1190 · El codigo quedo repartido en tres archivos:
   · plan-datos.js  -> el MOTOR (esc, buildArbol, computeDerived): lo comparten
     las dos pantallas, asi que el KPI se calcula UNA vez.
   · plan-view.html -> el TABLERO (graficas, dashboard, pestañas).
   · plan-informe.html -> el INFORME (el documento). */
/* 📦1199 · La regla de los meses ya cerrados (mesesCerradosDe) es del motor:
   el informe la usa, asi que el sandbox la tiene que tener. */
const FN_MOTOR = ['esc', 'buildArbol', 'mesesCerradosDe', 'computeDerived'];
const FN_TABLERO = [
    'escala', 'el', 'rowHtml', 'makeTip',
    'renderEstado', 'renderAvance', 'renderTrim', 'renderMes', 'renderCat', 'renderRadar',
    'renderCharts', 'renderHero', 'refreshRadarCards', 'serieKpi', 'curvaPlanSVG',
    'setChipKpi', 'pintarCurvasKpi', 'pintarKpiCards', 'pintarSinProgramar', 'refreshDashboard',
    'switchTab'
];
const FN_INFORME = [
    'actividadesDelPlan', 'rutasDeActividades', 'mesesCerradosInforme',
    /* 📦1199 · La NOTA DE CORTE (la arma una vez y viaja al PDF) y el corte
       que ella usa (la foto en la demo, la regla del motor en el dato real). */
    'mesesCerradosDelCorte', 'textoCorteInforme',
    'actividadesPendientesInforme',
    'gruposDePendientesInforme', 'notaGrupoInforme',
    'pctLineaInforme', 'lineaConMenorAvanceInforme', 'textoResumenInforme',
    'textoConclusionInforme', 'datosParaInforme', 'renderInforme', 'descargarInforme'
];

function montar(F) {
    if (!JSDOM) return { ok: false, detalle: 'jsdom no esta disponible' };
    /* El DOM lleva las DOS pantallas: la del informe (el documento) y la del
       tablero (las tarjetas que dicen cuantas actividades hay sin programar).
       Los ids repetidos no molestan: cada check busca el suyo. */
    const src = '<!DOCTYPE html><html><head></head><body>'
        + cuerpoDe(F.informe) + cuerpoDe(F.vista) + '</body></html>';
    let dom = null;
    try {
        dom = new JSDOM(src, { runScripts: 'outside-only', url: 'http://localhost/' });
    } catch (e) {
        return { ok: false, detalle: 'jsdom no pudo crear el DOM: ' + (e && e.message) };
    }
    const w = dom.window;
    const d = w.document;
    let codigo = '';
    try {
        codigo = extraerFns(F.datos, FN_MOTOR) + '\n'
            + extraerFns(F.vista, FN_TABLERO) + '\n'
            + extraerFns(F.informe, FN_INFORME) + '\n'
            + extraerDespues(F.vista, "tabDash.addEventListener('click'") + '\n'
            + extraerDespues(F.informe, "var btnInformePdf = document.getElementById('btn-informe-pdf');");
    } catch (e) {
        return { ok: false, detalle: 'no se pudo extraer el bloque: ' + e.message };
    }
    const sandbox = {
        document: d,
        window: w,
        console: { log: function () {}, warn: function () {}, error: function () {} },
        MESES: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
        NS: 'http://www.w3.org/2000/svg',
        REAL: { periodsData: {}, availableFilesMap: {}, demo: false, company: 'Tempoactiva Est SAS' },
        anioSel: ANIO,
        POR_MES: [],
        CATEGORIAS: [],
        KPI: {},
        ESTADOS_BARRAS: [],
        ARBOL: [],
        log: function () {},
        toast: function () {},
        dashboardPendiente: false,
        setTimeout: setTimeout
    };
    sandbox.$ = function (s, c) { return (c || d).querySelector(s); };
    sandbox.$all = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
    // Las referencias de las pestanas (en el codigo real son "var" sueltas):
    // se definen ANTES de correr el bloque, porque los listeners las usan.
    const camel = id => id.replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); });
    ['tab-dash', 'tab-cron'].forEach(function (id) { sandbox[camel(id)] = d.getElementById(id); });
    ['view-dash', 'view-cron'].forEach(function (id) { sandbox[camel(id)] = d.getElementById(id); });
    vm.createContext(sandbox);
    try {
        vm.runInContext(codigo, sandbox, { filename: 'plan-informe.html' });
    } catch (e) {
        return { ok: false, detalle: 'el bloque tiro: ' + (e && e.message) };
    }

    const items = fixture();
    sandbox.REAL.periodsData[String(ANIO)] = items;
    sandbox.REAL.availableFilesMap[String(ANIO)] = 'GI-FO-045 PLAN DE TRABAJO ANUAL ' + ANIO + ' SST.xlsx';
    sandbox.ARBOL = sandbox.buildArbol(items);
    sandbox.refreshDashboard();
    /* 📦1190 · El informe ya no es una pestana del tablero: es su propia
       pantalla, asi que el documento se arma con renderInforme() (no con
       "switchTab('informe')" como antes). */
    sandbox.renderInforme();
    return { ok: true, w: w, d: d, sandbox: sandbox, items: items };
}

// ── El PDF: se arma con el codigo BAJO PRUEBA y se LEE (pdf-lib + pdf.js) ─
function builderDelPdf(src) {
    const pdfLib = require('pdf-lib');
    /* 📦1183 · El módulo se ejecuta con "new Function" y NO con vm.createContext:
       en un vm los arrays son de OTRO realm y pdf-lib valida el tamaño de la
       página con "instanceof Array" (medido: TypeError page must be of type
       ... but was actually of type NaN). Con new Function el código corre en
       ESTE realm y las mordidas siguen mutando el código real. */
    const mod = { exports: {} };
    const req = function (m) { return m === 'pdf-lib' ? pdfLib : require(m); };
    const fn = new Function('require', 'module', 'exports', 'Buffer',
        src + '\n;return module.exports;');
    const salida = fn(req, mod, mod.exports, Buffer);
    return salida.construirInformePdf;
}

/* 📦1188 · Leer un PDF YA ARMADO (bytes sueltos): asi se puede leer el
   archivo que se guardo en disco, no solo el que devuelve el modulo. */
async function leerPdfBytes(bytes) {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    /* 📦1183 · En Windows la ruta de las fuentes NO sirve: pdf.js la exige
       como URL (medido: "Invalid factory url ... must include trailing slash").
       Con pathToFileURL la arma bien y el PDF se lee. */
    const fuentes = url.pathToFileURL(
        path.join(APP, 'node_modules', 'pdfjs-dist', 'standard_fonts') + path.sep
    ).href;
    /* pdf.js avisa por consola que no pudo bajar las fuentes liberacion (no las
       usa para el texto): se silencia para que el test no ensucie la salida. */
    const silencio = { warn: console.warn, error: console.error, log: console.log };
    console.warn = function () {};
    console.error = function () {};
    try {
        const doc = await pdfjs.getDocument({
            data: new Uint8Array(bytes),
            standardFontDataUrl: fuentes
        }).promise;
        let texto = '';
        for (let i = 1; i <= doc.numPages; i++) {
            const page = await doc.getPage(i);
            const content = await page.getTextContent();
            texto += content.items.map(function (it) { return it.str; }).join(' ') + '\n';
        }
        return { texto: texto, paginas: doc.numPages };
    } finally {
        console.warn = silencio.warn;
        console.error = silencio.error;
        console.log = silencio.log;
    }
}

async function textoDelPdf(srcPdf, datos) {
    const construir = builderDelPdf(srcPdf);
    const bytes = await construir(datos);
    const leido = await leerPdfBytes(bytes);
    return { bytes: bytes, texto: leido.texto, paginas: leido.paginas };
}

// ═════════════════════════════════════════════════════════════════════════
// LOS CHECKS
// ═════════════════════════════════════════════════════════════════════════
async function evaluar(F) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · LA PANTALLA PROPIA Y EL DOCUMENTO ══ */
    const M = montar(F);
    ok('1) la pantalla se monta con el plan del fixture', M.ok, M.detalle || '');
    if (!M.ok) {
        return { total: checks.length, checks: checks, rojos: checks.filter(c => !c.c).map(c => c.n + (c.e ? '  [' + c.e + ']' : '')) };
    }
    const S = M.sandbox;
    const d = M.d;

    /* 📦1190 · El informe tiene SU PROPIA pantalla: el tablero ya no lo trae. */
    const pestanas = d.querySelectorAll('.kair-tabs .kair-tab');
    ok('2) el tablero ya NO tiene la pestana del informe (son dos)', pestanas.length === 2 && !d.getElementById('tab-informe'),
        'pestanas=' + pestanas.length);
    ok('3) el informe es una pantalla propia: encabezado, documento y boton de PDF',
        !!d.getElementById('inf-titulo') && !!d.getElementById('inf-kpis') &&
        !!d.getElementById('btn-informe-pdf') && !!d.getElementById('btn-ver-plan') &&
        !d.getElementById('view-informe'));
    ok('3b) el tablero NO vuelve a meter el informe dentro (ni la vista, ni el CSS, ni las funciones)',
        F.vista.indexOf('view-informe') === -1 &&
        F.vista.indexOf('renderInforme') === -1 &&
        F.vista.indexOf('kair-informe__') === -1);
    ok('42) la tarjeta del portal abre la pantalla nueva (no una pestana del tablero)',
        F.logica.indexOf('enterInformeGerencial') !== -1 &&
        F.logica.indexOf('plan-informe.html') !== -1 &&
        F.logica.indexOf('&vista=informe') === -1);
    /* 📦1190 · Las dos pantallas cargan el MISMO motor: por eso el informe
       dice los MISMOS numeros que el tablero (si el KPI se calculara dos
       veces, un dia los dos contarian distinto). */
    const selloVista = (F.vista.match(/plan-datos\.js\?v=([^"']+)/) || [])[1];
    const selloInforme = (F.informe.match(/plan-datos\.js\?v=([^"']+)/) || [])[1];
    ok('43) las dos pantallas cargan el MISMO motor de datos',
        !!selloVista && selloVista === selloInforme &&
        F.vista.indexOf('./plan-datos.js?v=') !== -1 &&
        F.informe.indexOf('./plan-datos.js?v=') !== -1,
        'tablero=' + selloVista + ' informe=' + selloInforme);
    ok('44) el KPI se calcula en UN solo lugar (plan-datos.js)',
        F.datos.indexOf('function computeDerived') !== -1 &&
        F.vista.indexOf('function computeDerived') === -1 &&
        F.informe.indexOf('function computeDerived') === -1);
    /* 📦1190 · El motor es global y llama a rebuildFromData(): cada pantalla
       tiene que exponer la suya, o el motor no la encuentra. */
    ok('45) cada pantalla expone su rebuildFromData (al motor compartido lo llama)',
        /window\.rebuildFromData\s*=\s*rebuildFromData/.test(F.vista) &&
        /window\.rebuildFromData\s*=\s*rebuildFromData/.test(F.informe));
    ok('46) el boton "Ver Plan de Trabajo" le pide al portal abrir el tablero',
        /btn-ver-plan[\s\S]{0,400}plan-trabajo-ver-plan/.test(F.informe) &&
        F.renderer.indexOf("'plan-trabajo-ver-plan'") !== -1 &&
        F.renderer.indexOf('window.planPortalComponent.enterCronograma()') !== -1);
    /* 📦1190b · El encabezado de la interfaz NO se pega con la hoja del
       informe (lo pidio el owner en la revision visual). */
    const separaTopbar = (F.informe.match(/\.kair-topbar\{[^}]*margin-bottom:\s*(\d+)px/) || [])[1];
    ok('47) el encabezado de la interfaz se despega del documento',
        !!separaTopbar && Number(separaTopbar) >= 24 &&
        /\.kair-informe\{padding:0 0/.test(F.informe),
        'margen=' + separaTopbar + 'px');

    /* -- Las cifras del informe --
       📦1183 · Cada indicador es una tarjeta con etiqueta, valor y nota. El
       textContent del contenedor los junta SIN espacios ("Celdas programadas128
       con marca..."), asi que se leen tarjeta por tarjeta. */
    const tarjetas = Array.prototype.slice.call(d.querySelectorAll('#inf-kpis .kair-informe__kpi'));
    const kpi = {};
    tarjetas.forEach(function (c) {
        const l = c.querySelector('.kair-informe__kpi-lbl');
        const v = c.querySelector('.kair-informe__kpi-val');
        const n = c.querySelector('.kair-informe__kpi-note');
        if (l) kpi[l.textContent.trim()] = {
            valor: v ? v.textContent.trim() : '',
            nota: n ? n.textContent.trim() : ''
        };
    });
    const textoKpis = tarjetas.map(function (c) {
        return c.textContent.replace(/\s+/g, ' ').trim();
    }).join(' | ');
    ok('4) el informe cuenta CELDAS: 128 programadas, 124 ejecutadas y 4 pendientes',
        !!kpi['Celdas programadas'] && kpi['Celdas programadas'].valor === String(ESPERADO.programadas) &&
        !!kpi['Celdas ejecutadas'] && kpi['Celdas ejecutadas'].valor === String(ESPERADO.celdasC) &&
        !!kpi['Celdas pendientes'] && kpi['Celdas pendientes'].valor === String(ESPERADO.celdasP),
        textoKpis.slice(0, 200));
    ok('5) el % de ejecucion del informe es el del plan (97%)',
        !!kpi['% de ejecución'] && kpi['% de ejecución'].valor === ESPERADO.pct + '%', textoKpis.slice(0, 200));
    ok('6) el informe tambien dice las actividades (49: 44 con avance, 3 por cumplir, 2 sin marcar)',
        !!kpi['Actividades'] && kpi['Actividades'].valor === String(ESPERADO.actividades) &&
        kpi['Actividades'].nota.indexOf(ESPERADO.conAvance + ' con avance') !== -1 &&
        kpi['Actividades'].nota.indexOf(ESPERADO.soloPendientes + ' por cumplir') !== -1 &&
        kpi['Actividades'].nota.indexOf(ESPERADO.sinProgramar + ' sin marcar') !== -1,
        textoKpis.slice(0, 260));

    /* -- La tabla mensual -- */
    const filasMes = d.querySelectorAll('#inf-mensual tbody tr');
    /* 📦1199 · La tabla mensual tiene los 12 meses + el ACUMULADO A LA FECHA
       (el corte) + el TOTAL. El TOTAL sigue siendo la ultima fila. */
    const aplicaCorte = !!(S.KPI && S.KPI.aLaFecha && S.KPI.aLaFecha.aplica);
    ok('7) la tabla mensual tiene los 12 meses, mas el acumulado y mas el TOTAL',
        filasMes.length === (aplicaCorte ? 14 : 13), 'filas=' + filasMes.length);
    let sumaE = 0, sumaP = 0;
    filasMes.forEach(function (f, i) {
        if (i < 12) {
            const c = f.querySelectorAll('td');
            sumaE += Number(c[1].textContent);
            sumaP += Number(c[2].textContent);
        }
    });
    ok('8) los meses suman las celdas del plan (124 ejecutadas y 4 pendientes)',
        sumaE === ESPERADO.celdasC && sumaP === ESPERADO.celdasP, 'suma=' + sumaE + '/' + sumaP);
    /* 📦1199 · El TOTAL es la ULTIMA fila: la del acumulado va antes. */
    const totalRow = filasMes[filasMes.length - 1];
    const celdasTotal = totalRow ? totalRow.querySelectorAll('td') : [];
    ok('9) la fila TOTAL dice las mismas celdas que los meses',
        celdasTotal.length === 4 && Number(celdasTotal[1].textContent) === ESPERADO.celdasC &&
        Number(celdasTotal[2].textContent) === ESPERADO.celdasP,
        celdasTotal.length ? celdasTotal[1].textContent + '/' + celdasTotal[2].textContent : 'sin fila');

    /* -- 📦1185 · Las actividades SIN PROGRAMAR se ven en el tablero -- */
    const sinProg = (S.KPI && S.KPI.sinProgramar) || 0;
    const badges = d.querySelectorAll('.kair-card__sinprog');
    ok('3d) todas las tarjetas del tablero dicen cuantas actividades hay sin programar',
        badges.length === 5 &&
        Array.prototype.every.call(badges, function (b) {
          return b.textContent.indexOf(sinProg + ' act. sin programar') !== -1;
        }),
        'badges=' + badges.length + ' sinProg=' + sinProg + ' texto=' + (badges[0] ? badges[0].textContent : ''));
    const cat = S.CATEGORIAS || [];
    const conSp = cat.filter(function (c) { return (c.sp || 0) > 0; });
    ok('3e) la tarjeta por linea dice cuantas actividades SIN PROGRAMAR tiene cada linea',
        conSp.length === 2 && conSp.every(function (c) { return c.sp === 1; }),
        JSON.stringify(cat.map(function (c) { return { n: c.n, sp: c.sp }; })));
    ok('3f) el total de "sin programar" por linea es el mismo que el del KPI',
        cat.reduce(function (a, c) { return a + (c.sp || 0); }, 0) === sinProg,
        'suma=' + cat.reduce(function (a, c) { return a + (c.sp || 0); }, 0) + ' kpi=' + sinProg);

    /* -- La tabla de lineas -- */
    const filasLinea = d.querySelectorAll('#inf-lineas tbody tr');
    ok('10) la tabla de lineas trae las lineas del plan con su %',
        filasLinea.length === 2 && filasLinea[0].textContent.indexOf('MEDICINA PREVENTIVA Y DEL TRABAJO') !== -1 &&
        filasLinea[0].textContent.indexOf('123') !== -1 && filasLinea[0].textContent.indexOf('98%') !== -1,
        filasLinea.length ? filasLinea[0].textContent.replace(/\s+/g, ' ') : 'sin filas');

    /* -- Las actividades pendientes del cronograma -- */
    const pendientes = S.actividadesPendientesInforme();
    const nombresPend = pendientes.map(function (p) { return p.nombre; });
    const pendEsperados = ESPERADO.pendientes.map(function (p) { return p.nombre; });
    ok('11) la lista trae TODAS las actividades pendientes (no solo las de mes ya cerrado)',
        nombresPend.length === pendEsperados.length &&
        pendEsperados.every(function (n) { return nombresPend.indexOf(n) !== -1; }),
        'obtenidos=' + JSON.stringify(nombresPend) + ' esperados=' + JSON.stringify(pendEsperados));
    const cerradasN = pendientes.filter(function (p) { return p.cerradas > 0; }).map(function (p) { return p.nombre; });
    const enPlazoN = pendientes.filter(function (p) { return p.cerradas === 0; }).map(function (p) { return p.nombre; });
    ok('12) primero las que tienen mes ya cerrado y despues las que estan en plazo',
        cerradasN.length === ESPERADO.pendientes.filter(function (p) { return p.mes < MES_ACTUAL; }).length &&
        nombresPend.slice(0, cerradasN.length).every(function (n) { return cerradasN.indexOf(n) !== -1; }) &&
        nombresPend.slice(cerradasN.length).every(function (n) { return enPlazoN.indexOf(n) !== -1; }),
        'cerradas=' + JSON.stringify(cerradasN) + ' enplazo=' + JSON.stringify(enPlazoN));
    ok('13) una actividad con P en un mes abierto TAMBIEN sale (era la que faltaba)',
        nombresPend.indexOf('Actividad P en diciembre') !== -1,
        JSON.stringify(nombresPend));
    const fichas = d.querySelectorAll('#inf-pendientes .kair-informe__pendiente');
    const marcadas = d.querySelectorAll('#inf-pendientes .kair-informe__pendiente-vencida');
    ok('13b) la pantalla lista las pendientes y marca las de mes ya cerrado',
        fichas.length === pendEsperados.length && marcadas.length === cerradasN.length,
        'fichas=' + fichas.length + ' marcadas=' + marcadas.length);
    const notaPend = (d.getElementById('inf-pendientes-nota') || {}).textContent || '';
    ok('13c) la nota dice cuantas actividades y cuantas celdas faltan',
        notaPend.indexOf(pendEsperados.length + ' actividades pendientes') !== -1 &&
        notaPend.indexOf('celdas por ejecutar') !== -1,
        notaPend.slice(0, 160));

    /* -- 📦1186 · Cada pendiente dice a que grupo padre y subgrupo pertenece -- */
    const rutaDe = function (nombre) {
        const p = pendientes.filter(function (x) { return x.nombre === nombre; })[0];
        return p ? (p.ruta || []) : null;
    };
    const rMed = rutaDe('Actividad con p minuscula');
    const rSeg = rutaDe('Actividad octubre');
    ok('13d) cada pendiente lleva su ruta (grupo padre > programa > fase)',
        !!rMed && rMed.length === 3 &&
        rMed[0] === 'MEDICINA PREVENTIVA Y DEL TRABAJO' && rMed[1] === 'SVE' && rMed[2] === 'PLANEAR' &&
        !!rSeg && rSeg.length === 1 && rSeg[0] === 'SEGURIDAD INDUSTRIAL',
        'med=' + JSON.stringify(rMed) + ' seg=' + JSON.stringify(rSeg));
    const htmlPend = (d.getElementById('inf-pendientes') || {}).innerHTML || '';
    /* -- 📦1187 · Las pendientes van en una TARJETA POR GRUPO -- */
    const datosPantalla = S.datosParaInforme();
    const gruposPantalla = datosPantalla.grupos || [];
    const tarjetasGrupo = d.querySelectorAll('#inf-pendientes .kair-informe__grupo');

    /* 📦1189 · La ruta (grupo padre + programa) va en la TARJETA: ninguna
       actividad repite el grupo al que pertenece. */
    const nombresDeRuta = [];
    gruposPantalla.forEach(function (g) { g.ruta.forEach(function (r) { if (r) nombresDeRuta.push(r); }); });
    const filasPendiente = d.querySelectorAll('#inf-pendientes .kair-informe__pendiente');
    ok('13e) la ruta va en la TARJETA del grupo, no repetida en cada actividad',
        htmlPend.indexOf('kair-informe__grupo-ruta') !== -1 &&
        htmlPend.indexOf('kair-informe__pendiente-ruta') === -1 &&
        htmlPend.indexOf('MEDICINA PREVENTIVA Y DEL TRABAJO') !== -1 &&
        htmlPend.indexOf('SVE') !== -1 &&
        htmlPend.indexOf('SEGURIDAD INDUSTRIAL') !== -1 &&
        filasPendiente.length > 0 &&
        !Array.prototype.some.call(filasPendiente, function (f) {
            const txt = f.textContent;
            return nombresDeRuta.some(function (r) { return txt.indexOf(r) !== -1; });
        }),
        htmlPend.slice(0, 200));
    ok('13f) hay una tarjeta por grupo padre y una por cada programa, y cada tarjeta dice su ruta',
        gruposPantalla.length > 0 &&
        tarjetasGrupo.length === gruposPantalla.length &&
        Array.prototype.every.call(tarjetasGrupo, function (t, i) {
            const r = t.querySelector('.kair-informe__grupo-ruta');
            const g = gruposPantalla[i];
            return !!r && !!g && r.textContent.replace(/\s+/g, '') === g.ruta.join('›').replace(/\s+/g, '');
        }),
        'tarjetas=' + tarjetasGrupo.length + ' grupos=' + gruposPantalla.length +
        ' rutas=' + JSON.stringify(gruposPantalla.map(function (g) { return g.ruta; })));

    /* 📦1189 · Las tarjetas son el GRUPO PADRE y sus PROGRAMAS: la fase
       (nivel 3) ya no es un nivel de tarjeta. */
    const rutasDeTarjeta = gruposPantalla.map(function (g) { return g.ruta; });
    const padresDeTarjeta = gruposPantalla.filter(function (g) { return g.nivel === 'padre'; });
    const programasDeTarjeta = gruposPantalla.filter(function (g) { return g.nivel === 'programa'; });
    ok('13i) las tarjetas son el grupo padre y su programa: ninguna baja a la fase',
        padresDeTarjeta.length > 0 &&
        rutasDeTarjeta.every(function (r) { return r.length === 1 || r.length === 2; }) &&
        padresDeTarjeta.length === new Set(gruposPantalla.map(function (g) { return g.ruta[0]; })).size &&
        programasDeTarjeta.every(function (g) { return g.ruta.length === 2 && g.ruta[1]; }) &&
        /* El nivel de la tarjeta es un PREFIJO EXACTO de la ruta de sus
           actividades: si bajara a la fase, la tarjeta no calzaria. */
        gruposPantalla.every(function (g) {
            return (g.items || []).every(function (it) {
                const r = (it.ruta || []).filter(function (x) { return !!x; });
                return r.slice(0, g.ruta.length).join('|') === g.ruta.join('|');
            });
        }),
        'rutas=' + JSON.stringify(rutasDeTarjeta));
    /* 📦1189 · Cada pendiente sale UNA vez: la del padre si es del padre, la
       del programa si esta dentro de un programa. */
    const veces = {};
    gruposPantalla.forEach(function (g) {
        (g.items || []).forEach(function (it) { veces[it.nombre] = (veces[it.nombre] || 0) + 1; });
    });
    const totalEnTarjetas = gruposPantalla.reduce(function (a, g) { return a + (g.nAct || 0); }, 0);
    ok('13j) cada pendiente sale una sola vez (y todas estan en alguna tarjeta)',
        totalEnTarjetas === pendientes.length &&
        Object.keys(veces).every(function (k) { return veces[k] === 1; }),
        'en tarjetas=' + totalEnTarjetas + ' pendientes=' + pendientes.length +
        ' repetidas=' + JSON.stringify(Object.keys(veces).filter(function (k) { return veces[k] > 1; })));
    /* 📦1189 · El grupo padre AVISA cuantos programas tiene: esa es la
       "otra tarjeta" que pidio el owner. */
    const padresConProgramas = padresDeTarjeta.filter(function (g) { return (g.programas || 0) > 0; });
    ok('13k) el grupo padre avisa cuantos programas tiene',
        padresConProgramas.length > 0 &&
        padresConProgramas.every(function (g) {
            const t2 = tarjetasGrupo[gruposPantalla.indexOf(g)];
            const nota = t2 && t2.querySelector('.kair-informe__grupo-nota');
            return !!nota && nota.textContent.indexOf(String(g.programas) +
                (g.programas === 1 ? ' programa' : ' programas')) !== -1;
        }),
        'padres con programas=' + padresConProgramas.length + ' de ' + padresDeTarjeta.length);
    /* 📦1189 · Un padre SIN actividad propia no dice "0 act. · 0 celdas":
       suena a que no tiene nada pendiente. Su nota lo explica. */
    const padreSinPropias = padresDeTarjeta.filter(function (g) { return (g.nAct || 0) === 0; });
    ok('13l) un grupo padre sin actividad propia no inventa una cuenta de 0: lo dice en la nota',
        padreSinPropias.length > 0 &&
        padreSinPropias.every(function (g) {
            const t2 = tarjetasGrupo[gruposPantalla.indexOf(g)];
            const cuenta = t2 && t2.querySelector('.kair-informe__grupo-n');
            const nota = t2 && t2.querySelector('.kair-informe__grupo-nota');
            return !cuenta && !!nota && nota.textContent.indexOf('Sin actividad propia') !== -1;
        }),
        'padres sin actividad propia=' + padreSinPropias.length);
    /* 📦1189 · Un padre SIN pendientes (ni propias ni de programas) no tiene
       tarjeta: se pregunta por un subconjunto que no lo incluye. */
    const soloUnPadre = S.gruposDePendientesInforme(pendientes.filter(function (p) {
        return (p.ruta || [])[0] === 'MEDICINA PREVENTIVA Y DEL TRABAJO';
    }));
    ok('13m) un grupo padre sin pendientes no tiene tarjeta',
        soloUnPadre.length > 0 &&
        soloUnPadre.every(function (g) { return g.ruta[0] === 'MEDICINA PREVENTIVA Y DEL TRABAJO'; }) &&
        !soloUnPadre.some(function (g) { return g.ruta[0] === 'SEGURIDAD INDUSTRIAL'; }),
        'tarjetas del subconjunto=' + JSON.stringify(soloUnPadre.map(function (g) { return g.ruta; })));
    /* 📦1187 · La tarjeta de un grupo con meses ya cerrados se marca en rojo. */
    const urgentes = gruposPantalla.filter(function (g) { return (g.urgentes || 0) > 0; });
    ok('13h) la tarjeta de un grupo con meses ya cerrados se marca en rojo',
        urgentes.length > 0 &&
        Array.prototype.every.call(tarjetasGrupo, function (t, i) {
            const g = gruposPantalla[i];
            const marcada = t.className.indexOf('kair-informe__grupo--urgente') !== -1;
            return marcada === ((g.urgentes || 0) > 0);
        }),
        'urgentes=' + urgentes.length + ' de ' + gruposPantalla.length);

    const sumaAct = gruposPantalla.reduce(function (a, g) { return a + (g.nAct || 0); }, 0);
    const sumaCel = gruposPantalla.reduce(function (a, g) { return a + (g.nCeldas || 0); }, 0);
    ok('13g) las cuentas de las tarjetas por grupo cuadran con el total',
        sumaAct === pendientes.length &&
        sumaCel === (datosPantalla.pendientesCeldas || 0) &&
        Array.prototype.every.call(tarjetasGrupo, function (t, i) {
            return t.querySelectorAll('.kair-informe__pendiente').length === gruposPantalla[i].nAct;
        }),
        'act=' + sumaAct + '/' + pendientes.length + ' cel=' + sumaCel + '/' + datosPantalla.pendientesCeldas);

    /* -- El resumen y la conclusion -- */
    const resumen = (d.getElementById('inf-resumen') || {}).textContent || '';
    ok('14) el resumen dice las celdas con marca (128) y no las actividades',
        resumen.indexOf('128 celdas con marca') !== -1 && resumen.indexOf('49 celdas') === -1,
        resumen.slice(0, 210));
    const conclusion = (d.getElementById('inf-conclusion') || {}).textContent || '';
    if (ESPERADO.vencidas === 0) {
        ok('15) sin vencidas, la conclusion dice que NO hay celdas vencidas',
            conclusion.toLowerCase().indexOf('ninguna celda pendiente está en un mes ya cerrado') !== -1,
            conclusion.slice(0, 210));
    } else if (ESPERADO.vencidas === 1) {
        ok('15) la conclusion nombra la vencida que hay (1) y no dice "las 1 celdas"',
            conclusion.indexOf('1 celda pendiente') !== -1 &&
            conclusion.indexOf('las 1 celdas') === -1,
            conclusion.slice(0, 210));
    } else {
        ok('15) la conclusion nombra las vencidas que hay (' + ESPERADO.vencidas + ')',
            conclusion.indexOf(ESPERADO.vencidas + ' celdas pendientes') !== -1,
            conclusion.slice(0, 210));
    }

    /* -- El boton de PDF -- */
    let pedido = null;
    S.callParentAPI = function (tipo, payload) {
        pedido = { tipo: tipo, payload: payload };
        return Promise.resolve({ success: true, data: { nombre: 'informe.pdf' } });
    };
    const btn = d.getElementById('btn-informe-pdf');
    if (btn) btn.dispatchEvent(new M.w.MouseEvent('click', { bubbles: true }));
    await new Promise(function (r) { setTimeout(r, 30); });
    ok('16) el boton pide el PDF al proceso principal con el resumen del plan',
        !!pedido && pedido.tipo === 'generar-informe-gerencial-pdf' &&
        pedido.payload && pedido.payload.datos && pedido.payload.datos.kpi &&
        pedido.payload.datos.kpi.programadas === ESPERADO.programadas,
        pedido ? pedido.tipo : 'no pidio nada');

    /* ══ 📦1188 · LA TABLA DE LINEAS NO ES UN TOTAL ══ */
    /* El dueño vio la ultima fila (VERIFICACIÓN Y MEJORAMIENTO) en negrita
       y resaltada y leyo que el total del plan era esa linea. La tabla de
       lineas solo recounts lo que ya sabemos: NO tiene fila de total. */
    const filasLineasTodas = d.querySelectorAll('#inf-lineas tbody tr');
    const nLineasDato = (datosPantalla.lineas || []).length;
    ok('31) la tabla de lineas NO inventa una fila de total (la ultima linea es una linea mas)',
        filasLineasTodas.length === nLineasDato && nLineasDato > 0 &&
        !Array.prototype.some.call(filasLineasTodas, function (f) {
            const c = f.querySelector('td');
            return !!c && c.textContent.trim().toUpperCase() === 'TOTAL';
        }),
        'filas=' + filasLineasTodas.length + ' lineas=' + nLineasDato);
    const tMensual = d.getElementById('inf-mensual');
    const tLineas = d.getElementById('inf-lineas');
    ok('32) la tabla mensual es la UNICA que lleva el estilo de total',
        !!tMensual && !!tLineas &&
        /(^|\s)kair-informe__tabla--total(\s|$)/.test(tMensual.className) &&
        !/(^|\s)kair-informe__tabla--total(\s|$)/.test(tLineas.className),
        'mensual=' + (tMensual && tMensual.className) + ' lineas=' + (tLineas && tLineas.className));
    /* La regla de CSS es la que hace el daño: una regla generica de
       "la ultima fila es el total" reaching a las DOS tablas del informe. */
    const reglasGenericas = F.informe.match(/\.kair-informe__tabla\s+tr:last-child\s+td\s*\{[^}]*\}/g) || [];
    ok('33) no hay ninguna regla que resalte la ultima fila de TODAS las tablas del informe',
        reglasGenericas.length === 0,
        reglasGenericas.join(' | '));
    ok('34) la regla del total sigue, pero SOLO para la tabla que trae fila TOTAL',
        /\.kair-informe__tabla--total\s+tr:last-child\s+td\s*\{[^}]*font-weight:\s*800[^}]*\}/.test(F.informe),
        (F.informe.match(/\.kair-informe__tabla--total[^}]*\}/) || [''])[0].slice(0, 120));

    /* ══ 📦1188 · EL BOTON DE EXPORTAR ES FUNCIONAL ══ */
    const btnPdf = d.getElementById('btn-informe-pdf');
    ok('35) el informe trae su boton de exportar en PDF',
        !!btnPdf && /pdf/i.test(btnPdf.textContent || ''),
        btnPdf ? btnPdf.textContent.replace(/\s+/g, ' ').trim() : 'sin boton');
    /* El boton se bloquea mientras arma el PDF y se rehabilita cuando el
       proceso principal responde: si no, el segundo clic no hace nada. */
    let avisos = [];
    S.toast = function (msg, kind) { avisos.push({ msg: String(msg), kind: kind }); };
    let liberar = null;
    S.callParentAPI = function (tipo, payload) {
        pedido = { tipo: tipo, payload: payload };
        return new Promise(function (r) { liberar = r; });
    };
    if (btnPdf) btnPdf.dispatchEvent(new M.w.MouseEvent('click', { bubbles: true }));
    await new Promise(function (r) { setTimeout(r, 25); });
    const durante = { off: !!btnPdf && btnPdf.disabled === true, txt: btnPdf ? btnPdf.textContent : '' };
    if (liberar) liberar({ success: true, data: { nombre: 'informe.pdf' } });
    await new Promise(function (r) { setTimeout(r, 25); });
    ok('36) el boton se bloquea mientras arma el PDF y vuelve a la vida despues',
        durante.off && /generando/i.test(durante.txt) && !!btnPdf && btnPdf.disabled === false &&
        !/generando/i.test(btnPdf.textContent),
        'durante=' + JSON.stringify(durante) + ' despues=' + (btnPdf ? btnPdf.textContent : ''));
    ok('37) el boton avisa donde quedo el informe',
        avisos.length === 1 && avisos[0].kind === 'ok' && avisos[0].msg.indexOf('informe.pdf') !== -1,
        JSON.stringify(avisos));
    /* El documento es largo: si el boton se va con el scroll, el dueño no lo
       encuentra (por eso lo pidio de nuevo). El encabezado queda pegado. */
    const reglaHead = (F.informe.match(/\.kair-informe__head\s*\{[^}]*\}/) || [''])[0];
    ok('38) el encabezado del informe queda pegado al scroll: el boton esta siempre a la vista',
        /position:\s*sticky/.test(reglaHead),
        reglaHead.slice(0, 150));

    /* ══ 📦1188 · LA CADENA DEL INFORME, DE PUNTA A PUNTA ══ */
    const tipo = (F.informe.match(/callParentAPI\('([^']+)'\s*,\s*\{\s*datos:\s*datosParaInforme\(\)/) || [])[1];
    const iCaso = tipo ? F.renderer.indexOf("case '" + tipo + "-request':") : -1;
    const bloqueCaso = iCaso >= 0 ? F.renderer.slice(iCaso, iCaso + 300) : '';
    const api = (bloqueCaso.match(/window\.electronAPI\.(\w+)/) || [])[1];
    const canalPreload = api ? (((F.preload.split(api + ':')[1] || '').match(/ipcRenderer\.invoke\('([^']+)'/) || [])[1]) : null;
    ok('39) la cadena del informe es la MISMA en las cuatro capas (vista -> renderer -> preload -> main)',
        tipo === 'generar-informe-gerencial-pdf' && iCaso >= 0 &&
        api === 'generarInformeGerencialPdf' &&
        canalPreload === 'generar-informe-gerencial-pdf' &&
        F.main.indexOf("ipcMain.handle('" + canalPreload + "'") !== -1 &&
        F.main.indexOf('fs.writeFileSync(filePath, bytes)') !== -1,
        'tipo=' + tipo + ' api=' + api + ' canal=' + canalPreload);

    /* El PDF que pide el boton se GUARDA de verdad: se arma con el codigo
       real, se escribe en un archivo y se lee el archivo. */
    let archivo = null;
    try {
        const construir = builderDelPdf(F.pdf);
        const bytes = await construir(pedido.payload.datos);
        const destino = path.join(os.tmpdir(), 'ka-1188-informe-prueba.pdf');
        fs.writeFileSync(destino, bytes);
        const leido = fs.readFileSync(destino);
        const textoLeido = await leerPdfBytes(leido);
        archivo = { bytes: leido.length, magic: leido.slice(0, 4).toString('latin1'), texto: textoLeido.texto };
    } catch (e) {
        archivo = { error: e && e.message };
    }
    ok('40) el PDF que pide el boton se puede guardar en disco y es un PDF de verdad',
        !!archivo && !archivo.error && archivo.magic === '%PDF' && archivo.bytes > 500,
        archivo && archivo.error ? archivo.error : 'bytes=' + (archivo && archivo.bytes) + ' magic=' + (archivo && archivo.magic));
    ok('41) el PDF guardado dice los numeros reales del plan',
        !!archivo && !archivo.error && typeof archivo.texto === 'string' &&
        archivo.texto.replace(/\s+/g, ' ').indexOf('Celdas programadas 128') !== -1,
        archivo && archivo.texto ? archivo.texto.replace(/\s+/g, ' ').slice(0, 180) : (archivo && archivo.error) || '');

    /* ══ 2 · EL PDF: SE ARMA Y DICE LOS NUMEROS ══ */
    const datos = S.datosParaInforme();
    let pdf = null;
    try {
        pdf = await textoDelPdf(F.pdf, datos);
    } catch (e) {
        ok('17) el PDF se arma y se puede leer', false, e && (e.message + ' | ' +
            String((e && e.stack) || '').split('\n').slice(0, 5).join(' ')));
    }
    if (pdf) {
        ok('17) el PDF se arma y se puede leer', pdf.bytes.length > 500 && pdf.paginas >= 1,
            'bytes=' + pdf.bytes.length + ' paginas=' + pdf.paginas);
        const t = pdf.texto.replace(/\s+/g, ' ');
        ok('18) el PDF dice los numeros reales del plan (128 celdas, 124 ejecutadas, 97%)',
            t.indexOf('Celdas programadas 128') !== -1 &&
            t.indexOf('Celdas ejecutadas 124') !== -1 &&
            t.indexOf('97%') !== -1,
            t.slice(0, 210));
        ok('19) el PDF trae el resumen y la conclusion',
            t.indexOf('1 · RESUMEN EJECUTIVO') !== -1 && t.indexOf('6 · CONCLUSIÓN') !== -1,
            t.slice(0, 170));
        ok('20) el PDF tampoco inventa: dice las actividades del plan (49 y 44 con avance)',
            t.indexOf('Actividades 49') !== -1 && t.indexOf('44 con avance') !== -1,
            t.slice(0, 230));
        ok('20c) el PDF lista las pendientes EN PLAZO tambien (no solo las vencidas)',
            t.indexOf('5 · ACTIVIDADES PENDIENTES') !== -1 &&
            t.indexOf('Actividad P en diciembre') !== -1,
            t.slice(0, 230));
        ok('20d) el PDF agrupa las pendientes: una tarjeta por grupo',
            t.indexOf('MEDICINA PREVENTIVA Y DEL TRABAJO') !== -1 &&
            t.indexOf('PLANEAR') !== -1 &&
            t.indexOf(' act. · ') !== -1,
            t.slice(0, 230));
        /* 📦1189 · El PDF dice la MISMA agrupacion que la pantalla: el grupo
           padre, sus programas y la nota de cuantos programas tiene. */
        ok('20f) el PDF dice lo mismo que la pantalla (el padre avisa sus programas)',
            t.indexOf('1 programa con pendientes') !== -1 &&
            t.indexOf('Sin actividad propia pendiente') !== -1,
            t.slice(0, 260));

        /* -- Un plan grande NO se corta: el PDF pagina -- */
        /* 📦1187 · El PDF sin grupos (un resumen viejo) no se rompe: dibuja
           la lista sola. */
        let pdfSinGrupos = null;
        try {
            const sinGrupos = Object.assign({}, datos);
            delete sinGrupos.grupos;
            pdfSinGrupos = await textoDelPdf(F.pdf, sinGrupos);
        } catch (e) {
            ok('20e) el PDF sin grupos no se rompe', false, e && e.message);
        }
        if (pdfSinGrupos) {
            ok('20e) el PDF sin grupos no se rompe: dibuja la lista sola',
                pdfSinGrupos.bytes.length > 500 &&
                pdfSinGrupos.texto.indexOf('Actividad con p minuscula') !== -1,
                'bytes=' + pdfSinGrupos.bytes.length);
        }

        /* -- Un plan grande NO se corta: el PDF pagina -- */
        const grande = Object.assign({}, datos, {
            lineas: (datos.lineas || []).concat(Array.from({ length: 30 }, function (_, i) {
                return { n: 'LINEA DE PRUEBA ' + (i + 1), e: 10 + i, p: i, pct: 90 };
            })),
            pendientes: (datos.pendientes || []).concat(Array.from({ length: 12 }, function (_, i) {
                return { nombre: 'CRITICO DE PRUEBA ' + (i + 1), resp: 'Profesional SST', linea: 'MEDICINA', n: 1, meses: ['Mayo'], cerradas: 0 };
            })),
            /* 📦1187 · Los grupos del plan largo: las mismas 12 actividades,
               en su propia tarjeta de grupo (si no, el PDF dibuja los
               grupos viejos y estas actividades no salen). */
            grupos: (datos.grupos || []).concat([{
                ruta: ['LINEA DE PRUEBA'],
                nAct: 12,
                nCeldas: 12,
                urgentes: 0,
                items: Array.from({ length: 12 }, function (_, i) {
                    return { nombre: 'CRITICO DE PRUEBA ' + (i + 1), resp: 'Profesional SST', linea: 'MEDICINA', n: 1, meses: ['Mayo'], cerradas: 0 };
                })
            }]),
            pendientesCeldas: (datos.pendientesCeldas || 0) + 12
        });
        let pdfGrande = null;
        try {
            pdfGrande = await textoDelPdf(F.pdf, grande);
        } catch (e) {
            ok('20b) un plan largo pagina en vez de cortarse', false, e && e.message);
        }
        if (pdfGrande) {
            const tg = pdfGrande.texto.replace(/\s+/g, ' ');
            ok('20b) un plan largo pagina en vez de cortarse (nada se queda afuera)',
                pdfGrande.paginas > 1 &&
                tg.indexOf('LINEA DE PRUEBA 30') !== -1 &&
                tg.indexOf('CRITICO DE PRUEBA 12') !== -1,
                'paginas=' + pdfGrande.paginas + ' len=' + tg.length);
        }
    }

    /* ══ 3 · EL PUENTE Y LA TARJETA ══ */
    ok('21) preload expone la api del informe',
        F.preload.indexOf('generarInformeGerencialPdf') !== -1 &&
        F.preload.indexOf("ipcRenderer.invoke('generar-informe-gerencial-pdf'") !== -1);
    ok('22) renderer enruta el pedido del informe',
        F.renderer.indexOf("case 'generar-informe-gerencial-pdf-request':") !== -1 &&
        F.renderer.indexOf('window.electronAPI.generarInformeGerencialPdf') !== -1);
    ok('23) main registra el handler y le pregunta al usuario donde guardarlo',
        F.main.indexOf("ipcMain.handle('generar-informe-gerencial-pdf'") !== -1 &&
        F.main.indexOf('construirInformePdf(datos)') !== -1 &&
        F.main.indexOf('dialog.showSaveDialog') !== -1);

    ok('24) la tarjeta del portal ya no es un alert: abre el informe',
        F.homeJs.indexOf('enterInformeGerencial') !== -1 &&
        F.homeJs.indexOf('Función: Informe Gerencial') === -1);
    ok('25) la tarjeta dice lo que hace',
        F.homeHtml.indexOf('Ver el resumen ejecutivo del plan y descargarlo en PDF.') !== -1);
    ok('26) el informe se abre con su PROPIA pantalla (no con ?vista=informe)',
        F.logica.indexOf('enterInformeGerencial') !== -1 &&
        F.logica.indexOf('plan-informe.html') !== -1 &&
        F.logica.indexOf('&vista=informe') === -1);
    ok('27) el sello de la logica subio',
        /* 📦1199 · El sello del index subio con la ronda del corte. */
        F.idx.indexOf('plan-trabajo-logic.js?v=PLAN-20261210-v27-informe') !== -1 &&
        F.idx.indexOf('plan-trabajo-logic.js?v=PLAN-20261210-v25-informe') === -1,
        (F.idx.match(/plan-trabajo-logic\.js\?v=([^"']+)/) || [])[1]);
    /* 📦1183 · El sello del iframe se sube cada vez que cambia la vista: si
       no, la app muestra la copia vieja del informe. 📦1190 · El tablero y
       el informe son dos pantallas distintas: cada una con su sello. */
    var sellosIframe = F.logica.split('plan-view.html?v=').length - 1;
    var sellosInforme = F.logica.split('plan-informe.html?v=').length - 1;
    ok('28) el tablero y el informe tienen su propio sello de cache',
        sellosIframe === 1 && sellosInforme === 1 &&
        F.logica.indexOf('plan-view.html?v=PLAN-20261210-v22-plan') === -1,
        'tablero=' + sellosIframe + ' informe=' + sellosInforme);

    /* 📦1193 · El modal de periodos del portal y el del tablero se ven IGUALES
       porque comparten el CSS (plan-modal.css). Este check es el contrato: si
       el tablero cambia una medida, el compartido tiene que cambiarla tambien
       (si no, el portal se ve distinto al tablero). */
    function valorDe(css, sel, prop) {
        const esc = function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
        const m = css.match(new RegExp('(?:^|[}\\n])\\s*' + esc(sel) + '\\s*\\{([^}]*)\\}'));
        if (!m) return null;
        const pm = m[1].match(new RegExp('(?:^|;)\\s*' + esc(prop) + '\\s*:\\s*([^;]+)'));
        return pm ? pm[1].replace(/\\s+/g, ' ').trim() : null;
    }
    const PARES = [
        ['.kair-years', 'grid-template-columns'], ['.kair-years', 'gap'],
        ['.kair-year', 'border-radius'], ['.kair-year', 'padding'],
        ['.kair-year.is-sel', 'border-color'], ['.kair-year.is-sel', 'box-shadow'],
        ['.kair-year__ico', 'width'], ['.kair-year__ico', 'background'],
        ['.kair-year b', 'font-size'], ['.kair-year b', 'font-weight'],
        ['.kair-year__check', 'width'], ['.kair-year__check', 'background'],
        ['.kair-year__check', 'border-radius'],
        ['.kair-modal', 'max-width'], ['.kair-modal', 'padding'],
        ['.kair-modal h3', 'font-size'], ['.kair-modal__sub', 'font-size'],
        ['.kair-modal__x', 'top'], ['.kair-modal__x', 'right'],
        ['.kair-modal__note', 'font-size'],
        /* 📦1195 · El pie del modal (donde vive el boton): el margen es lo que
           separa las tarjetas del boton. Sin esto, el boton queda pegado. */
        ['.kair-modal__foot', 'display'], ['.kair-modal__foot', 'margin-top'],
        ['.kair-modal__foot', 'gap'],
        /* 📦1196 · El overlay CERRADO: si los dos no coinciden, el modal se ve
           igual abierto pero el fondo NO (en uno el velo tapa la pantalla y en
           el otro no). */
        ['.kair-overlay', 'visibility'], ['.kair-overlay', 'backdrop-filter']
    ];
    const diferencias = [];
    for (const par of PARES) {
        const a = valorDe(F.vista, par[0], par[1]);
        const b = valorDe(F.modal, '#plan-portal-container ' + par[0], par[1]);
        if (a !== b) diferencias.push(par[0] + '{' + par[1] + '} tablero=' + a + ' compartido=' + b);
    }
    ok('31) el CSS compartido del modal replica el del tablero (misma apariencia)',
        diferencias.length === 0,
        diferencias.join(' | '));
    /* 📦1194 · Los grises del tablero NO pasaban AA (#748096 daba 3.98:1 y
       #9AA4B8 daba 2.51:1 sobre blanco): el subtitulo y la nota del pie se
       leian con dificultad. El CSS compartido fija unos que SI pasan, y este
       check lo MIDE (no lo supone). */
    function contraste(hex1, hex2) {
        const lum = function (hex) {
            const c = hex.replace('#', '');
            const v = [0, 2, 4].map(function (i) {
                const x = parseInt(c.substr(i, 2), 16) / 255;
                return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
            });
            return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
        };
        const la = lum(hex1), lb = lum(hex2);
        const hi = Math.max(la, lb), lo = Math.min(la, lb);
        return (hi + 0.05) / (lo + 0.05);
    }
    const tokenDe = function (css, token) {
        const m = css.match(new RegExp(token + '\\s*:\\s*(#[0-9A-Fa-f]{6})'));
        return m ? m[1] : null;
    };
    const t2 = tokenDe(F.modal, '--kair-text-2');
    const t3 = tokenDe(F.modal, '--kair-text-3');
    const c2 = t2 ? contraste(t2, '#FFFFFF') : 0;
    const c3 = t3 ? contraste(t3, '#FFFFFF') : 0;
    ok('32) los textos del modal pasan el contraste AA (4.5:1) sobre blanco',
        c2 >= 4.5 && c3 >= 4.5,
        'text-2=' + t2 + ' (' + c2.toFixed(2) + ':1) · text-3=' + t3 + ' (' + c3.toFixed(2) + ':1)');
    ok('33) el modal del tablero usa los MISMOS grises que el compartido (paridad y legibilidad)',
        F.vista.indexOf('color:#5C6B85') !== -1 &&
        F.vista.indexOf('color:#6B7689') !== -1,
        'el tablero y el portal se verian con grises distintos');
    ok('34) las tarjetas y la X del modal tienen anillo de foco (teclado)',
        F.modal.indexOf('.kair-year:focus-visible') !== -1 &&
        F.modal.indexOf('.kair-modal__x:focus-visible') !== -1,
        'las tarjetas son botones y no muestran donde esta el foco');

    /* ══ 4 · EOL Y CARACTERES ══ */
    ok('29) cada archivo conserva su EOL',
        eolDe(F.vista) === 'LF' && eolDe(F.datos) === 'LF' && eolDe(F.informe) === 'LF' &&
        eolDe(F.logica) === 'CRLF' && eolDe(F.homeHtml) === 'LF' &&
        eolDe(F.homeJs) === 'LF' && eolDe(F.preload) === 'LF' && eolDe(F.renderer) === 'CRLF' &&
        eolDe(F.main) === 'LF' && eolDe(F.idx) === 'LF' && eolDe(F.pdf) === 'LF' &&
        eolDe(F.modal) === 'LF',
        [eolDe(F.vista), eolDe(F.datos), eolDe(F.informe), eolDe(F.logica), eolDe(F.homeHtml),
         eolDe(F.homeJs), eolDe(F.preload), eolDe(F.renderer), eolDe(F.main), eolDe(F.idx), eolDe(F.pdf)].join(' | '));
    const malas = barrido(F.vista).concat(barrido(F.datos), barrido(F.informe), barrido(F.logica),
        barrido(F.homeHtml), barrido(F.homeJs), barrido(F.preload), barrido(F.renderer),
        barrido(F.main), barrido(F.idx), barrido(F.pdf), barrido(F.modal));
    ok('30) sin CJK, cirilico ni hangul en lo que se toco', malas.length === 0, malas.join(','));

    /* 📦1194 · La jerarquia de titulos NO salta niveles: h1 (la pantalla) →
       h2 (el titulo del documento) → h3 (las secciones). Un salto rompe el
       indice por pantalla y hace que un lector de pantalla salte de nivel. */
    const niveles = [];
    const reH = /<h([1-6])[\s>]/g;
    let mH = reH.exec(F.informe);
    while (mH !== null) { niveles.push(Number(mH[1])); mH = reH.exec(F.informe); }
    let salto = '';
    for (let i = 1; i < niveles.length; i++) {
        if (niveles[i] > niveles[i - 1] + 1) { salto = 'h' + niveles[i - 1] + ' -> h' + niveles[i]; break; }
    }
    ok('48) la jerarquia de titulos no salta niveles (h1 → h2 → h3)',
        niveles.length >= 3 && niveles[0] === 1 && !salto,
        'niveles=' + niveles.join(',') + (salto ? ' · salto=' + salto : ''));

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
            nombre: 'el informe cuenta actividades en vez de celdas',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    '      programadas: k.programadas || 0,',
                    '      programadas: k.actividades || 0,');
            }
        },
        {
            nombre: 'el PDF se arma con un numero escrito a mano',
            muta: function (A) {
                A.pdf = mutar(A.pdf,
                    "    { label: 'Celdas programadas', valor: String(k.programadas || 0), nota: 'con marca en el Excel', color: COLOR.azul },",
                    "    { label: 'Celdas programadas', valor: '87', nota: 'con marca en el Excel', color: COLOR.azul },");
            }
        },
        {
            nombre: 'la tarjeta del portal vuelve al alert',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "function generateInforme() {\n    if (window.planPortalComponent && window.planPortalComponent.enterInformeGerencial) {\n        window.planPortalComponent.enterInformeGerencial();\n    } else {\n        _aviso('No se pudo abrir el Informe Gerencial', 'El módulo no está disponible en esta ventana.', 'error');\n    }\n}",
                    "function generateInforme() {\n    alert('Función: Informe Gerencial\\n\\nEsta acción generará el informe gerencial del plan de trabajo anual.');\n}");
            }
        },
        {
            nombre: 'la conclusion inventa vencidas',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    "    txt = 'El plan va en ' + k.pct + '% de ejecución. ' + prio + ' ' + resto;",
                    "    return 'El plan va en ' + k.pct + '% de ejecución. La prioridad inmediata son 9 celdas pendientes de meses ya cerrados.';");
            }
        },
        {
            nombre: 'las lineas vuelven a esconder las actividades sin programar',
            muta: function (A) {
                A.datos = mutar(A.datos,
                    "      else { actsSinProgramar++; sp++; }",
                    "      else { actsSinProgramar++; }");
            }
        },
        {
            nombre: 'las pendientes vuelven a esconder el grupo',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    '        ruta: x.ruta || [],',
                    '        ruta: [],');
            }
        },
        {
            nombre: 'las pendientes vuelven a un solo grupo',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    "    var padre = ruta[0] || 'SIN GRUPO PADRE';",
                    "    var padre = 'UN SOLO GRUPO';");
            }
        },
        {
            nombre: 'las pendientes vuelven a agruparse por la fase',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    "    var prog = ruta.length > 1 ? ruta[1] : '';",
                    "    var prog = ruta.slice(1).join(' › ');");
            }
        },
        {
            nombre: 'el grupo padre deja de avisar cuantos programas tiene',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    "    g.nota = notaGrupoInforme(g);",
                    "    g.nota = '';");
            }
        },
        {
            nombre: 'la lista vuelve a mostrar solo las de mes ya cerrado',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    "      if (x.act.est[k] === 'P' && idx >= 0){",
                    "      if (x.act.est[k] === 'P' && idx >= 0 && idx < limite){");
            }
        },
        {
            nombre: 'la ultima fila de la tabla de lineas vuelve a salir como un total',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    '.kair-informe__tabla--total tr:last-child td{font-weight:800;background:var(--kair-blue-soft);border-bottom:none}',
                    '.kair-informe__tabla tr:last-child td{font-weight:800;background:var(--kair-hover);border-bottom:none}\n.kair-informe__tabla--total tr:last-child td{font-weight:800;background:var(--kair-blue-soft);border-bottom:none}');
            }
        },
        {
            nombre: 'el boton de exportar deja de pedir el PDF',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    "if (btnInformePdf) btnInformePdf.addEventListener('click', function(){ descargarInforme(); });",
                    "if (btnInformePdf) btnInformePdf.addEventListener('click', function(){ /* no hace nada */ });");
            }
        },
        {
            nombre: 'el boton pide el PDF sin datos (el archivo sale vacio)',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    "var res = await callParentAPI('generar-informe-gerencial-pdf', { datos: datosParaInforme() });",
                    "var res = await callParentAPI('generar-informe-gerencial-pdf', { datos: {} });");
            }
        },
        {
            nombre: 'el encabezado del informe deja de quedar pegado (el boton se va con el scroll)',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    'position:sticky;top:0;z-index:5;background:var(--kair-surface);',
                    'background:var(--kair-surface);');
            }
        },
        {
            nombre: 'el puente se rompe (el renderer no enruta el pedido)',
            muta: function (A) {
                A.renderer = mutar(A.renderer,
                    "      case 'generar-informe-gerencial-pdf-request':\r\n        apiCallFunction = window.electronAPI.generarInformeGerencialPdf;\r\n        apiCallArgs = [payload];\r\n        break;",
                    '      /* sin el caso del informe */');
            }
        },
        {
            nombre: 'el informe vuelve a meterse dentro del tablero',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    '<script src="./plan-datos.js?v=PLAN-20261210-v2-datos"></script>',
                    '<script src="./plan-datos.js?v=PLAN-20261210-v2-datos"></script>\n<!-- el informe vuelve aca: <section id="view-informe" class="kair-informe__page"></section> -->');
            }
        },
        {
            nombre: 'las dos pantallas dejan de compartir el motor (el KPI se cuenta dos veces)',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    '<script src="./plan-datos.js?v=PLAN-20261210-v2-datos"></script>',
                    '<script src="./plan-datos-otro.js?v=PLAN-20261210-v2-datos"></script>');
            }
        },
        {
            nombre: 'el tablero vuelve a una tercera pestana en vez de una pantalla propia',
            muta: function (A) {
                A.logica = mutar(A.logica,
                    'plan-informe.html?v=PLAN-20261210-v6-informe',
                    'plan-view.html?v=PLAN-20261210-v23-plan&vista=informe');
            }
        },
        {
            nombre: 'la jerarquia de titulos vuelve a saltarse un nivel',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    '<h3 class="kair-informe__sec-title">6 · Conclusión</h3>',
                    '<h5 class="kair-informe__sec-title">6 · Conclusión</h5>');
            }
        },
        {
            nombre: 'el encabezado de la interfaz vuelve a pegarse al documento',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    '.kair-topbar{flex:0 0 auto;margin-bottom:36px}',
                    '.kair-topbar{flex:0 0 auto;margin-bottom:0}');
            }
        }
    ];
}

// ═════════════════════════════════════════════════════════════════════════
// MAIN
// ═════════════════════════════════════════════════════════════════════════
(async function () {
    console.log('═══ 📦1183 · el Informe Gerencial del Plan de Trabajo ═══\n');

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
    console.log('\n✅ El informe gerencial es un documento, no un alert:');
    console.log('   · la tarjeta abre la pantalla PROPIA del informe, con el dato real');
    console.log('   · el documento cuenta celdas y su PDF dice los mismos numeros');
    console.log('   · lo que no esta en el dato, el informe no lo inventa');
    process.exit(0);
})();
