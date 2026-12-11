// main/test-plan-corte-1198.js
// 📦1199 · EL CORTE DEL INFORME GERENCIAL DEL PLAN DE TRABAJO.
//
// -- Que es el corte --
// Un plan anual tiene doce meses. El informe se genera en una fecha: unas
// celdas YA DEBIAN estar hechas (las de los meses que ya pasaron) y otras
// todavia no (las del mes en curso). Antes el informe mezclaba las dos y
// ademásumania mal el año:
//
//   · La regla de "meses ya cerrados" estaba DUPLICADA: el motor (plan-datos.js)
//     y la pantalla del informe (plan-informe.html) tenian cada una la suya, y
//     las dos miraban solo "el plan es del año en curso". Para un plan de un año
//     YA CERRADO devolvian 0 meses cerrados: el informe de diciembre generado
//     en enero decia que NO habia nada vencido, cuando TODAS las pendientes de
//     ese año lo estan.
//   · El "% de ejecucion" del año castiga al plan que va bien: en diciembre,
//     lo de diciembre todavia no tenia que estar hecho, y ese 0 pesa igual que
//     una actividad que se dejo para atras.
//   · El lector no tenia NI UNA LINEA que le dijera donde estaba el corte, asi
//     que leia mal las pendientes del mes en curso (que parecen incumplidas).
//
// -- Que fija este test --
//   · La regla de los meses ya cerrados es UNA y vive en el motor compartido:
//     el informe y el tablero la usan (trampa 402: la regla no se duplica).
//   · El año ya cerrado devuelve los DOCE meses (12), no cero.
//   · El "% de cumplimiento a la fecha" mide SOLO lo que ya debia estar hecho:
//     el mes en curso NO cuenta (ni como deber ni como hecho).
//   · La nota de corte existe, dice cuantos meses cuentan, y es la MISMA en
//     la pantalla y en el PDF.
//   · Sin dato no es un 0: si no hay nada que debiera estar hecho, la tarjeta
//     dice "—", no "0%".
//   · El PDF DICE las mismas cifras que la pantalla (se arma con el codigo bajo
//     prueba, se LEE y se compara).
//
// Uso: node main/test-plan-corte-1198.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const url = require('url');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');

const ORIGINAL = {
    datos: leer('modules/gestion-integral/plan-trabajo/plan-datos.js'),
    informe: leer('modules/gestion-integral/plan-trabajo/plan-informe.html'),
    vista: leer('modules/gestion-integral/plan-trabajo/plan-view.html'),
    logica: leer('modules/gestion-integral/plan-trabajo/plan-trabajo-logic.js'),
    pdf: leer('main/plan-informe-pdf.js'),
    idx: leer('index.html')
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

// ── El fixture: un plan pequeño, contado a mano ───────────────────────────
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

/* El fixture tiene celdas en los cuatro lados del corte:
   · C en los meses 0, 1 y 2 (meses que YA pasaron: son lo que debia estar hecho)
   · C en el mes EN CURSO (esta hecho, pero todavia no era obligatorio)
   · P en el mes EN CURSO (no es vencida: el mes no termino)
   · P en los meses 0 y 1 (vencidas: su mes ya paso)
   · P en el mes 11 (un mes que todavia no cierra: no es vencida) */
function fixture() {
    const items = [];
    let id = 1;
    items.push(item(id++, 'MEDICINA PREVENTIVA Y DEL TRABAJO', 1, 'header', m12({})));
    for (let i = 0; i < 10; i++) {
        items.push(item(id++, 'Actividad trimestral ' + (i + 1), 4, 'activity', m12({ 0: 'C', 1: 'C', 2: 'C' })));
    }
    items.push(item(id++, 'Actividad cumplida este mes', 4, 'activity', m12({ [MES_ACTUAL]: 'C' })));
    items.push(item(id++, 'Actividad pendiente del mes en curso', 4, 'activity', m12({ [MES_ACTUAL]: 'P' })));
    items.push(item(id++, 'Actividad pendiente del primer mes', 4, 'activity', m12({ 0: 'P' })));
    items.push(item(id++, 'Actividad pendiente del segundo mes', 4, 'activity', m12({ 1: 'P' })));
    items.push(item(id++, 'Actividad pendiente de un mes que no cierra', 4, 'activity', m12({ 11: 'P' })));
    items.push(item(id++, 'Actividad sin marcar', 4, 'activity', m12({})));
    items.push(item(id++, 'SEGURIDAD INDUSTRIAL', 1, 'header', m12({})));
    return items;
}

// Lo que el fixture DICE (contado a mano, sin tocar el codigo de produccion):
//   31 C (30 en los meses 0-2 + 1 en el mes en curso) · 4 P · 35 celdas con marca.
//   El CORTE (los meses ya cerrados = los que ya pasaron) NO incluye el mes en
//   curso, ni para lo que debia estar hecho ni para lo que se hizo.
const CERRADOS = MES_ACTUAL;
const ESPERADO = {
    celdasC: 31,
    celdasP: 4,
    programadas: 35,
    pctAnio: Math.round(31 / 35 * 100),
    /* Las C de los tres primeros meses que ya cerraron (10 actividades). */
    corteC: 10 * Math.min(3, CERRADOS),
    /* Las P de los meses 0 y 1: solo cuentan si ese mes ya cerro. */
    corteP: (CERRADOS >= 1 ? 1 : 0) + (CERRADOS >= 2 ? 1 : 0),
    aplica: false
};
ESPERADO.corteCeldas = ESPERADO.corteC + ESPERADO.corteP;
ESPERADO.pctCorte = ESPERADO.corteCeldas > 0
    ? Math.round(ESPERADO.corteC / ESPERADO.corteCeldas * 100)
    : null;
ESPERADO.aplica = ESPERADO.corteCeldas > 0;

// ── La pantalla montada (jsdom) ───────────────────────────────────────────
let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }

const FN_MOTOR = ['esc', 'buildArbol', 'mesesCerradosDe', 'computeDerived'];
const FN_INFORME = [
    'actividadesDelPlan', 'rutasDeActividades', 'mesesCerradosInforme',
    /* 📦1199 · La nota de corte habla del CORTE que se reporta (la foto en
       la demo, la regla del motor en el dato real). */
    'mesesCerradosDelCorte', 'textoCorteInforme',
    'actividadesPendientesInforme', 'gruposDePendientesInforme', 'notaGrupoInforme',
    'pctLineaInforme', 'lineaConMenorAvanceInforme', 'textoResumenInforme',
    'textoConclusionInforme', 'datosParaInforme', 'renderInforme', 'descargarInforme'
];

function montar(F) {
    if (!JSDOM) return { ok: false, detalle: 'jsdom no esta disponible' };
    const src = '<!DOCTYPE html><html><head></head><body>' + cuerpoDe(F.informe) + '</body></html>';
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
            + extraerFns(F.informe, FN_INFORME) + '\n'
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
        setTimeout: setTimeout
    };
    sandbox.$ = function (s, c) { return (c || d).querySelector(s); };
    sandbox.$all = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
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
    sandbox.computeDerived();
    sandbox.renderInforme();
    return { ok: true, w: w, d: d, sandbox: sandbox, items: items };
}

// ── El PDF: se arma con el codigo BAJO PRUEBA y se LEE (pdf-lib + pdf.js) ─
function builderDelPdf(src) {
    const pdfLib = require('pdf-lib');
    /* 📦1183 · El módulo se ejecuta con "new Function" y NO con vm.createContext:
       en un vm los arrays son de OTRO realm y pdf-lib valida el tamaño de la
       página con "instanceof Array". Con new Function el código corre en
       ESTE realm y las mordidas siguen mutando el código real. */
    const mod = { exports: {} };
    const req = function (m) { return m === 'pdf-lib' ? pdfLib : require(m); };
    const fn = new Function('require', 'module', 'exports', 'Buffer',
        src + '\n;return module.exports;');
    const salida = fn(req, mod, mod.exports, Buffer);
    return salida.construirInformePdf;
}

async function leerPdfBytes(bytes) {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const fuentes = url.pathToFileURL(
        path.join(APP, 'node_modules', 'pdfjs-dist', 'standard_fonts') + path.sep
    ).href;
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

// ═════════════════════════════════════════════════════════════════════════
// LOS CHECKS
// ═════════════════════════════════════════════════════════════════════════
async function evaluar(F) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · LA REGLA DE LOS MESES YA CERRADOS ══ */
    const cuerpoInforme = extraerFns(F.informe, ['mesesCerradosInforme']);
    const cuerpoSerie = extraerFns(F.vista, ['serieKpi']);
    ok('1) la regla de los meses ya cerrados vive en el motor compartido',
        F.datos.indexOf('function mesesCerradosDe(') !== -1,
        'plan-datos.js');
    ok('2) el INFORME usa la regla del motor (no tiene copia propia)',
        cuerpoInforme.indexOf('mesesCerradosDe(') !== -1 &&
        !/getMonth\(\)|getFullYear\(\)/.test(cuerpoInforme),
        cuerpoInforme.replace(/\s+/g, ' ').slice(0, 140));
    ok('3) el TABLERO usa la regla del motor (no tiene copia propia)',
        cuerpoSerie.indexOf('mesesCerradosDe(') !== -1 &&
        !/getMonth\(\)|getFullYear\(\)/.test(cuerpoSerie),
        cuerpoSerie.replace(/\s+/g, ' ').slice(0, 140));
    const selloVista = (F.vista.match(/plan-datos\.js\?v=([^"']+)/) || [])[1];
    const selloInforme = (F.informe.match(/plan-datos\.js\?v=([^"']+)/) || [])[1];
    ok('4) las dos pantallas cargan el MISMO motor de datos',
        !!selloVista && selloVista === selloInforme,
        'tablero=' + selloVista + ' informe=' + selloInforme);

    const M = montar(F);
    ok('5) la pantalla del informe se monta con el plan del fixture', M.ok, M.detalle || '');
    if (!M.ok) {
        return {
            total: checks.length, checks: checks,
            rojos: checks.filter(c => !c.c).map(c => c.n + (c.e ? '  [' + c.e + ']' : ''))
        };
    }
    const S = M.sandbox;
    const d = M.d;

    /* -- La regla, medida -- */
    ok('6) el año EN CURSO: los meses cerrados son los que YA PASARON',
        S.mesesCerradosDe(String(ANIO)) === MES_ACTUAL,
        'cerrados=' + S.mesesCerradosDe(String(ANIO)) + ' esperado=' + MES_ACTUAL);
    ok('7) el AÑO YA CERRADO: los DOCE meses están cerrados (aquí estaba el bug)',
        S.mesesCerradosDe(String(ANIO - 1)) === 12,
        'cerrados=' + S.mesesCerradosDe(String(ANIO - 1)) + ' esperado=12');
    ok('8) un año que TODAVIA NO EMPIEZA: cero meses cerrados',
        S.mesesCerradosDe(String(ANIO + 1)) === 0,
        'cerrados=' + S.mesesCerradosDe(String(ANIO + 1)) + ' esperado=0');
    ok('9) sin dato no se inventa: un año que no es un año da cero',
        S.mesesCerradosDe('no es un año') === 0,
        'cerrados=' + S.mesesCerradosDe('no es un año'));

    /* -- El informe usa la MISMA regla que el motor -- */
    const anioAntes = S.anioSel;
    S.anioSel = String(ANIO - 1);
    const cerradosDelInforme = S.mesesCerradosInforme();
    const textoAnioCerrado = S.textoCorteInforme();
    S.anioSel = anioAntes;
    ok('10) el informe usa la MISMA regla que el motor (12 meses para el año cerrado)',
        cerradosDelInforme === 12,
        'informe=' + cerradosDelInforme + ' motor=' + S.mesesCerradosDe(String(ANIO - 1)));

    /* ══ 2 · EL "% DE CUMPLIMIENTO A LA FECHA" ══ */
    const kpi = S.KPI || {};
    const a = kpi.aLaFecha || {};
    ok('11) el KPI trae el corte con sus seis medidas',
        !!kpi.aLaFecha &&
        ['mesesCerrados', 'celdas', 'ejecutadas', 'pendientes', 'pct', 'aplica'].every(function (k) {
            return kpi.aLaFecha[k] !== undefined;
        }),
        JSON.stringify(kpi.aLaFecha));
    ok('12) el corte mide SOLO lo que ya debia estar hecho (mes en curso excluido)',
        a.celdas === ESPERADO.corteCeldas &&
        a.ejecutadas === ESPERADO.corteC &&
        a.pendientes === ESPERADO.corteP,
        'celdas=' + a.celdas + '/' + ESPERADO.corteCeldas +
        ' ejecutadas=' + a.ejecutadas + '/' + ESPERADO.corteC +
        ' pendientes=' + a.pendientes + '/' + ESPERADO.corteP);
    ok('13) el % del corte es el de lo que debia estar hecho',
        a.pct === ESPERADO.pctCorte,
        'pct=' + a.pct + ' esperado=' + ESPERADO.pctCorte);
    ok('14) el mes en curso NO cuenta ni como hecho ni como pendiente',
        (MES_ACTUAL >= 3 || a.ejecutadas === ESPERADO.corteC) &&
        a.pendientes === ESPERADO.corteP &&
        a.celdas <= ESPERADO.programadas,
        'ejecutadas=' + a.ejecutadas + ' pendientes=' + a.pendientes);
    ok('15) el % de ejecucion del año sigue existiendo (responde otra pregunta)',
        kpi.pct === ESPERADO.pctAnio && kpi.pct !== a.pct,
        'anio=' + kpi.pct + '% corte=' + a.pct + '%');
    ok('16) las vencidas del plan son las pendientes de los meses ya cerrados',
        kpi.vencidas === ESPERADO.corteP,
        'vencidas=' + kpi.vencidas + ' esperado=' + ESPERADO.corteP);
    ok('17) el corte dice cuantos meses cerrados usa',
        a.mesesCerrados === MES_ACTUAL,
        'mesesCerrados=' + a.mesesCerrados + ' esperado=' + MES_ACTUAL);

    /* ══ 3 · LA NOTA DE CORTE ══ */
    const textoCorte = S.textoCorteInforme();
    ok('18) la nota de corte existe y dice cuantos meses cuentan',
        typeof textoCorte === 'string' && textoCorte.length > 20 &&
        textoCorte.indexOf(String(MES_ACTUAL) + ' ') !== -1,
        textoCorte.slice(0, 200));
    ok('19) la nota explica que el mes en curso NO cuenta',
        textoCorte.indexOf('NO cuentan') !== -1 || textoCorte.indexOf('no cuentan') !== -1,
        textoCorte.slice(0, 220));
    ok('20) el pie del documento lleva la nota de corte',
        (d.getElementById('inf-pie').textContent || '').indexOf(textoCorte.slice(0, 40)) !== -1,
        (d.getElementById('inf-pie').textContent || '').slice(-220));
    ok('21) para un año YA CERRADO la nota dice que todo lo pendiente esta vencido',
        textoAnioCerrado.indexOf('ya terminó') !== -1 &&
        textoAnioCerrado.indexOf('TODAS') !== -1,
        textoAnioCerrado.slice(0, 220));

    /* ══ 4 · LA TARJETA Y LA FILA DEL ACUMULADO ══ */
    const tarjetas = Array.prototype.slice.call(d.querySelectorAll('#inf-kpis .kair-informe__kpi'));
    const kpiDe = {};
    tarjetas.forEach(function (c) {
        const l = c.querySelector('.kair-informe__kpi-lbl');
        const v = c.querySelector('.kair-informe__kpi-val');
        const n = c.querySelector('.kair-informe__kpi-note');
        if (l) kpiDe[l.textContent.trim()] = {
            valor: v ? v.textContent.trim() : '',
            nota: n ? n.textContent.trim() : ''
        };
    });
    const textoTarjetas = tarjetas.map(function (c) {
        return c.textContent.replace(/\s+/g, ' ').trim();
    }).join(' | ');
    ok('22) la pantalla trae la tarjeta "Cumplimiento a la fecha"',
        !!kpiDe['Cumplimiento a la fecha'],
        textoTarjetas.slice(0, 240));
    ok('23) la tarjeta muestra el % del corte',
        ESPERADO.aplica
            ? kpiDe['Cumplimiento a la fecha'] && kpiDe['Cumplimiento a la fecha'].valor === ESPERADO.pctCorte + '%'
            : true,
        'valor=' + (kpiDe['Cumplimiento a la fecha'] || {}).valor +
        ' esperado=' + (ESPERADO.aplica ? ESPERADO.pctCorte + '%' : '—'));
    ok('24) la tarjeta dice de cuantas celdas habla',
        ESPERADO.aplica
            ? kpiDe['Cumplimiento a la fecha'] &&
              kpiDe['Cumplimiento a la fecha'].nota.indexOf(String(ESPERADO.corteCeldas) + ' celdas') !== -1
            : true,
        (kpiDe['Cumplimiento a la fecha'] || {}).nota);

    const filasMes = d.querySelectorAll('#inf-mensual tbody tr');
    const ultimaFila = filasMes[filasMes.length - 1];
    ok('25) la tabla mensual tiene los 12 meses + el acumulado + el TOTAL',
        filasMes.length === (ESPERADO.aplica ? 14 : 13),
        'filas=' + filasMes.length);
    ok('26) el TOTAL sigue siendo la ULTIMA fila (no se confunde con el corte)',
        !!ultimaFila && ultimaFila.querySelectorAll('td')[0].textContent.trim() === 'TOTAL',
        ultimaFila ? ultimaFila.textContent.replace(/\s+/g, ' ').trim() : 'sin filas');
    const filaCorte = ESPERADO.aplica ? filasMes[filasMes.length - 2] : null;
    ok('27) la fila del ACUMULADO A LA FECHA va antes del TOTAL y con su propia clase',
        ESPERADO.aplica
            ? !!filaCorte &&
              filaCorte.querySelectorAll('td')[0].textContent.trim() === 'ACUMULADO A LA FECHA' &&
              filaCorte.className.indexOf('kair-informe__fila-corte') !== -1
            : true,
        filaCorte ? filaCorte.textContent.replace(/\s+/g, ' ').trim() : 'sin fila de corte');
    ok('28) la fila del acumulado dice las MISMAS cifras que la tarjeta',
        ESPERADO.aplica
            ? !!filaCorte &&
              Number(filaCorte.querySelectorAll('td')[1].textContent) === ESPERADO.corteC &&
              Number(filaCorte.querySelectorAll('td')[2].textContent) === ESPERADO.corteP &&
              filaCorte.querySelectorAll('td')[3].textContent === ESPERADO.pctCorte + '%'
            : true,
        filaCorte ? filaCorte.textContent.replace(/\s+/g, ' ').trim() : 'sin fila de corte');

    /* ══ 5 · SIN DATO NO ES UN 0 ══ */
    const kpiVacio = S.KPI;
    S.KPI = {};
    S.renderInforme();
    const tarjetaVacia = (function () {
        const t = d.querySelectorAll('#inf-kpis .kair-informe__kpi');
        for (let i = 0; i < t.length; i++) {
            const l = t[i].querySelector('.kair-informe__kpi-lbl');
            if (l && l.textContent.trim() === 'Cumplimiento a la fecha') {
                const v = t[i].querySelector('.kair-informe__kpi-val');
                return v ? v.textContent.trim() : '';
            }
        }
        return null;
    })();
    const filasVacias = d.querySelectorAll('#inf-mensual tbody tr').length;
    S.KPI = kpiVacio;
    S.renderInforme();
    ok('29) sin nada que debiera estar hecho la tarjeta dice "—" (no un 0 inventado)',
        tarjetaVacia === '—',
        'valor=' + JSON.stringify(tarjetaVacia));
    ok('30) sin nada que debiera estar hecho NO hay fila de acumulado',
        filasVacias === 13, 'filas=' + filasVacias);

    /* ══ 6 · EL PDF DICE LO MISMO ══ */
    const datos = S.datosParaInforme();
    let textoPdf = '';
    try {
        const construir = builderDelPdf(F.pdf);
        const bytes = await construir(datos);
        const leido = await leerPdfBytes(bytes);
        textoPdf = leido.texto.replace(/\s+/g, ' ');
    } catch (e) {
        ok('31) el PDF se arma y se lee', false, String(e && e.message).slice(0, 160));
    }
    if (textoPdf) {
        ok('31) el PDF se arma y se lee', true);
        ok('32) el PDF trae la tarjeta del corte',
            textoPdf.indexOf('Cumplimiento a la fecha') !== -1,
            textoPdf.slice(0, 200));
        ok('33) el PDF trae la fila del ACUMULADO A LA FECHA',
            textoPdf.indexOf('ACUMULADO A LA FECHA') !== -1,
            textoPdf.slice(0, 200));
        /* 📦1199 · La pantalla y el PDF tienen que DECIR LO MISMO: el texto
           del corte se arma UNA vez y viaja. Se comprueba por palabras: el
           PDF las puede partir en varias lineas. */
        const palabras = textoCorte.split(/\s+/).filter(function (p) { return p.length > 4; });
        const halladas = palabras.filter(function (p) { return textoPdf.indexOf(p) !== -1; });
        ok('34) el PDF imprime la NOTA DE CORTE (la misma de la pantalla)',
            palabras.length > 0 && halladas.length >= Math.ceil(palabras.length * 0.6),
            'encontradas=' + halladas.length + '/' + palabras.length);
        ok('35) el PDF dice el % del corte',
            ESPERADO.aplica ? textoPdf.indexOf(String(ESPERADO.pctCorte) + '%') !== -1 : true,
            'pct=' + ESPERADO.pctCorte);
    }

    /* ══ 7 · EOL Y CARACTERES ══ */
    ok('36) cada archivo conserva su EOL',
        eolDe(F.vista) === 'LF' && eolDe(F.datos) === 'LF' && eolDe(F.informe) === 'LF' &&
        eolDe(F.logica) === 'CRLF' && eolDe(F.pdf) === 'LF' && eolDe(F.idx) === 'LF',
        [eolDe(F.vista), eolDe(F.datos), eolDe(F.informe), eolDe(F.logica),
         eolDe(F.pdf), eolDe(F.idx)].join(' | '));
    const malas = barrido(F.vista).concat(barrido(F.datos), barrido(F.informe),
        barrido(F.logica), barrido(F.pdf), barrido(F.idx));
    ok('37) sin CJK, cirilico ni hangul en lo que se toco', malas.length === 0, malas.join(','));

    /* 📦1199 · El texto del documento ocupa TODA la columna: con un tope de
       ancho (74ch) el parrafo se quedaba en 538 px dentro de una columna de
       918: el vacio de la derecha se leia como "aun le cabe mas texto" (lo
       senalo el owner) y dejaba el texto mas angosto que las tablas, las
       tarjetas y el pie, que si usan toda la columna. */
    const reglaTexto = (F.informe.match(/\.kair-informe__texto\{[^}]*\}/) || [''])[0];
    ok('38) el texto del documento usa toda la columna (no tiene tope de ancho)',
        reglaTexto !== '' && reglaTexto.indexOf('max-width') === -1,
        reglaTexto);

    return {
        total: checks.length, checks: checks,
        rojos: checks.filter(c => !c.c).map(c => c.n + (c.e ? '  [' + c.e + ']' : ''))
    };
}

// ═════════════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═════════════════════════════════════════════════════════════════════════
function construirMordidas() {
    return [
        {
            nombre: 'la regla se duplica en el informe (el año cerrado vuelve a cero)',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    'function mesesCerradosInforme(){\n  return mesesCerradosDe(anioSel);\n}',
                    'function mesesCerradosInforme(){\n  var now = new Date();\n  if (parseInt(anioSel, 10) !== now.getFullYear()) return 0;\n  return now.getMonth();\n}');
            }
        },
        {
            nombre: 'el motor vuelve a decir que el año cerrado no tiene nada vencido',
            muta: function (A) {
                A.datos = mutar(A.datos,
                    '  if (y < actual) return 12;',
                    '  if (y < actual) return 0;');
            }
        },
        {
            nombre: 'el tablero vuelve a tener su propia copia de la regla',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    '  var limite = mesesCerradosDe(anioSel);',
                    '  var limite = new Date().getMonth();');
            }
        },
        {
            nombre: 'el mes en curso cuenta como cerrado',
            muta: function (A) {
                A.datos = mutar(A.datos,
                    '          if (idx < cerrados) corteE++;',
                    '          if (idx <= cerrados) corteE++;');
            }
        },
        {
            nombre: 'el corte usa todas las celdas con marca (no solo las debidas)',
            muta: function (A) {
                A.datos = mutar(A.datos,
                    '      celdas: corteE + corteP,',
                    '      celdas: marked,');
            }
        },
        {
            nombre: 'el % de la fecha se calcula sobre el año entero',
            muta: function (A) {
                A.datos = mutar(A.datos,
                    '      pct: (corteE + corteP) > 0 ? Math.round(corteE / (corteE + corteP) * 100) : null,',
                    '      pct: marked > 0 ? Math.round(completed / marked * 100) : null,');
            }
        },
        {
            nombre: 'la nota de corte desaparece del pie',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    "      + '. Las cifras corresponden a las celdas con marca del plan de trabajo.'\n" +
                    "      + (d.corte && d.corte.texto ? ' ' + d.corte.texto : '');",
                    "      + '. Las cifras corresponden a las celdas con marca del plan de trabajo.';");
            }
        },
        {
            nombre: 'la fila del acumulado va DESPUES del total',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    "    if (a.aplica){\n" +
                    "      hM += '<tr class=\"kair-informe__fila-corte\"><td>ACUMULADO A LA FECHA</td><td>' + a.ejecutadas + '</td><td>' + a.pendientes + '</td><td>' + a.pct + '%</td></tr>';\n" +
                    '    }\n' +
                    "    hM += '<tr><td>TOTAL</td><td>' + totE + '</td><td>' + totP + '</td><td>' + totPct + '%</td></tr></tbody>';\n",
                    "    hM += '<tr><td>TOTAL</td><td>' + totE + '</td><td>' + totP + '</td><td>' + totPct + '%</td></tr>';\n" +
                    "    if (a.aplica){\n" +
                    "      hM += '<tr class=\"kair-informe__fila-corte\"><td>ACUMULADO A LA FECHA</td><td>' + a.ejecutadas + '</td><td>' + a.pendientes + '</td><td>' + a.pct + '%</td></tr>';\n" +
                    '    }\n' +
                    "    hM += '</tbody>';\n");
            }
        },
        {
            nombre: 'la tarjeta del corte se inventa un 0%',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    "      { l: 'Cumplimiento a la fecha', v: a.aplica ? a.pct + '%' : '—',",
                    "      { l: 'Cumplimiento a la fecha', v: a.aplica ? a.pct + '%' : '0%',");
            }
        },
        {
            nombre: 'el PDF no dibuja la tarjeta del corte',
            muta: function (A) {
                A.pdf = mutar(A.pdf,
                    "    { label: 'Cumplimiento a la fecha', valor: a.aplica ? (a.pct + '%') : '—', nota: a.aplica ? ('de ' + a.ejecutadas + ' de ' + a.celdas + ' celdas debidas') : 'todavía no había celdas debidas', color: a.aplica ? COLOR.verde : COLOR.gris },\n",
                    '');
            }
        },
        {
            nombre: 'el PDF no imprime la nota de corte',
            muta: function (A) {
                A.pdf = mutar(A.pdf,
                    "    parrafo(flujo, d.corte.texto, 8.5);\n",
                    '');
            }
        },
        {
            nombre: 'el texto del documento vuelve a quedar angosto (con tope de ancho)',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    '.kair-informe__texto{margin:0;font-size:13.5px;line-height:1.62;color:var(--kair-text)}',
                    '.kair-informe__texto{margin:0;font-size:13.5px;line-height:1.62;color:var(--kair-text);max-width:74ch}');
            }
        }
    ];
}

// ═════════════════════════════════════════════════════════════════════════
// MAIN
// ═════════════════════════════════════════════════════════════════════════
(async function () {
    console.log('═══ 📦1199 · el corte del Informe Gerencial del Plan de Trabajo ═══\n');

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
    console.log('\n✅ El informe dice donde esta el corte:');
    console.log('   · la regla de los meses ya cerrados es UNA (y el año cerrado ya no dice "nada vencido")');
    console.log('   · el "% de cumplimiento a la fecha" mide solo lo que ya debia estar hecho');
    console.log('   · la pantalla y el PDF dicen lo mismo');
    process.exit(0);
})();
