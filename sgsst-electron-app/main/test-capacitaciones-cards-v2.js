// test-capacitaciones-cards-v2.js
// Las 3 metric cards del Dashboard de "Programa de Capacitación" (1.2.1) deben
// seguir el diseño "card dentro de card" (el mismo de Recursos 📦1113,
// Inducciones 📦1114, Presupuesto 📦1117 y Panel de Control 📦1118).
//
// ── Por qué este test existe ────────────────────────────────────────────────
// La ronda del 28-nov-2026 llevó el diseño al Programa de Capacitación. Lo que
// cambia respecto del patrón viejo:
//   1. La BARRA de progreso sale de las 3 cards (su dato, el %, lo carga ahora
//      el chip) y entra la CURVA de 12 meses, con dato REAL.
//   2. Aparece el pie "Ver detalle →" en la tarjeta EXTERNA, que lleva al
//      detalle de SU dato.
//   3. El HERO (el bloque oscuro con el % de cumplimiento) NO se toca.
//
// Qué comprueba, por CONTENIDO (nunca por número de línea) y con el JS REAL
// ejecutado en un vm (no mirando el texto):
//   1. Las 3 cards son card dentro de card y el pie queda FUERA de la interna.
//   2. Las barras se fueron de verdad.
//   3. El hero sigue intacto.
//   4. La curva escala uniforme, no se estira y no inventa dato.
//   5. La serie sale de la MISMA fuente que las gráficas (una sola verdad).
//   6. Los pies llevan a su destino y NO hablan con el padre.
//   7. El CSS es scopeado al módulo y usa tokens (el oscuro se invierte solo).
//   8. Los sellos (index.html + el fetch del HTML de la vista).
//   9. Mordidas: el test se cae cuando se rompe el diseño a propósito.
//
// Uso: node main/test-capacitaciones-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const MOD = path.join(RAIZ, 'modules', 'recursos', 'capacitaciones');
const LOGIC = path.join(MOD, 'capacitaciones-logic.js');
const HTML = path.join(MOD, 'capacitaciones-view.html');
const CSS = path.join(MOD, 'capacitaciones-view.css');
const INDEX = path.join(RAIZ, 'index.html');

const ORIGINAL = {
    log: fs.readFileSync(LOGIC, 'utf8'),
    html: fs.readFileSync(HTML, 'utf8'),
    css: fs.readFileSync(CSS, 'utf8'),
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
        if (comilla) {
            if (ch === '\\') { k++; continue; }
            if (ch === comilla) comilla = null;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { comilla = ch; continue; }
        if (ch === '{') depth++;
        else if (ch === '}') { depth--; if (depth === 0) break; }
    }
    return codigo.slice(i, k + 1);
}

// El codigo SIN comentarios (un check que busca "preserveAspectRatio" no puede
// encontrarlo en la frase que explica por que no se usa).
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

// El bloque de CSS de las cards v2 (desde la primera regla hasta el fin).
function bloqueCards(css) {
    const i = css.indexOf('.capacitaciones-container .kair-metric-card--v2');
    return i < 0 ? '' : css.slice(i);
}

// ── El JS REAL, ejecutado en un vm ──────────────────────────────────────────
// Devuelve { serie, curvas, pies } con lo que produjo el codigo de verdad.
function ejecutarVm(log, fixture) {
    const fnSerie = cuerpoDeMetodo(log, '_seriesMensuales');
    const fnCurva = cuerpoDeMetodo(log, '_curvaSVG');
    const fnPintar = cuerpoDeMetodo(log, '_pintarCurvas');
    const fnPies = cuerpoDeMetodo(log, '_initKpiFoots');

    // FIXTURA por defecto: 4 capacitaciones reales (2 ejecutadas, 2 pendientes) +
    // una con participantes y una sin fecha.
    if (!fixture) fixture = [
        { estado: 'completed', fechaProgramada: '2026-02-10', participantes: 12 },
        { estado: 'completed', fechaProgramada: '2026-02-24', participantes: 0 },
        { estado: 'pending', fechaProgramada: '2026-03-05', participantes: 0 },
        { estado: 'pending', fechaProgramada: '2026-06-18', participantes: 0 },
        { estado: 'pending', fechaProgramada: '', participantes: 8 }
    ];

    const ids = {};
    const registro = { scrolls: [], vistas: [], destellos: [] };
    const getEl = id => {
        if (!ids[id]) {
            ids[id] = {
                id, innerHTML: '', textContent: '', className: '', style: {},
                classList: { add() {}, remove() {} },
                closest() { return this; },
                scrollIntoView() { registro.scrolls.push(id); }
            };
        }
        return ids[id];
    };
    const botones = [];
    ['ejecucion', 'pendientes', 'asistencia'].forEach(destino => {
        const b = {
            _destino: destino,
            _fn: null,
            getAttribute: a => (a === 'data-cap-foot' ? destino : null),
            addEventListener: (ev, fn) => { b._fn = fn; }
        };
        botones.push(b);
    });

    const sandbox = {
        document: {
            getElementById: id => getEl(id),
            querySelectorAll: sel => (sel.indexOf('kair-metric-foot') >= 0 ? botones : []),
            querySelector: sel => (sel === '#trainingChart' ? getEl('trainingChart')
                : sel === '#radar-list' ? getEl('radar-list') : null)
        },
        console: { log() {}, warn() {}, error() {} },
        setTimeout: () => {},
        Date, Math, Number, parseInt, isNaN, Array, JSON, String, Object, Boolean
    };
    vm.createContext(sandbox);

    const codigo = `
        const obj = {
            filteredCapacitaciones: FIXTURA,
            switchView(v) { registro.vistas.push(v); },
            ${fnSerie},
            ${fnCurva},
            ${fnPintar},
            ${fnPies}
        };
        const serie = obj._seriesMensuales();
        obj._pintarCurvas();
        obj._initKpiFoots();
        const curvas = {
            ejecucion: document.getElementById('spark-ejecucion').innerHTML,
            pendientes: document.getElementById('spark-pendientes').innerHTML,
            asistencia: document.getElementById('spark-asistencia').innerHTML
        };
        // Se ejecutan los 3 pies: cada uno tiene que ir a SU destino.
        for (const b of BOTONES) { if (b._fn) b._fn(); }
        RESULTADO = { serie, curvas };
    `;
    sandbox.FIXTURA = fixture;
    sandbox.BOTONES = botones;
    sandbox.registro = registro;
    sandbox.RESULTADO = null;

    try {
        vm.runInContext(codigo, sandbox, { timeout: 5000 });
    } catch (e) {
        return { error: e.message };
    }
    return { serie: sandbox.RESULTADO.serie, curvas: sandbox.RESULTADO.curvas, registro };
}

// ── La bateria de checks (se puede correr sobre los archivos mutados) ───────
function correrChecks(fuentes) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ name: n, ok: !!c, extra: e });
    const log = fuentes.log, html = fuentes.html, css = fuentes.css, idx = fuentes.idx;

    const fnSerie = cuerpoDeMetodo(log, '_seriesMensuales');
    const fnCurva = cuerpoDeMetodo(log, '_curvaSVG');
    const fnPintar = cuerpoDeMetodo(log, '_pintarCurvas');
    const fnPies = cuerpoDeMetodo(log, '_initKpiFoots');
    const fnCharts = cuerpoDeMetodo(log, 'updateCharts');
    const fnStats = cuerpoDeMetodo(log, 'updateDashboardStats');

    // ── 1) La estructura: card dentro de card ───────────────────────────────
    const MARCAS = [
        'kair-metric-card kair-metric-card--v2',
        '<div class="kair-metric-inner">',
        '<div class="kair-metric-row">',
        'class="kair-metric-value"',
        'class="kair-metric-desc"',
        'class="kair-spark"',
        '<button type="button" class="kair-metric-foot"'
    ];
    for (const m of MARCAS) {
        ok('1) el markup usa ' + m, html.indexOf(m) !== -1, m);
    }
    ok('1) las 3 cards tienen su pie', (html.match(/class="kair-metric-foot"/g) || []).length === 3,
        (html.match(/class="kair-metric-foot"/g) || []).length + ' pies');
    ok('1) el pie queda FUERA de la interna (la interna se cierra antes)',
        (function () {
            const i = html.indexOf('kair-metric-inner');
            const j = html.indexOf('</div>', i);
            const k = html.indexOf('kair-metric-foot', i);
            return j > 0 && k > j;
        })());

    // ── 2) Las barras se fueron ─────────────────────────────────────────────
    ok('2) la barra de progreso sale de las cards',
        html.indexOf('kair-progress') === -1 && html.indexOf('metric-comp-bar') === -1 &&
        html.indexOf('metric-pend-bar') === -1 && html.indexOf('metric-asist-bar') === -1);
    ok('2) la logica ya no pinta el ancho de las barras',
        fnStats.indexOf('metric-comp-bar') === -1 && fnStats.indexOf('metric-pend-bar') === -1 &&
        fnStats.indexOf('metric-asist-bar') === -1);
    ok('2) el % del plan lo carga ahora el chip',
        fnStats.indexOf('metric-comp-chip') !== -1 && fnStats.indexOf('metric-pend-chip') !== -1 &&
        fnStats.indexOf('metric-asist-chip') !== -1);

    // ── 3) El hero no se tocó ───────────────────────────────────────────────
    ok('3) el hero sigue con su eyebrow, su titulo y su score',
        html.indexOf('id="hero-eyebrow"') !== -1 && html.indexOf('id="hero-title"') !== -1 &&
        html.indexOf('id="hero-score"') !== -1 && html.indexOf('hero-progress-bar') !== -1);
    ok('3) al hero no le colgaron curva, chip ni pie',
        (function () {
            const i = html.indexOf('class="kair-hero-card cap-hero"');
            if (i < 0) return false;
            const j = html.indexOf('</article>', i);
            const trozo = html.slice(i, j);
            return trozo.indexOf('kair-spark') === -1 && trozo.indexOf('kair-metric-badge') === -1 &&
                trozo.indexOf('kair-metric-foot') === -1 && trozo.indexOf('kair-metric-card--v2') === -1;
        })());
    ok('3) la logica no toca el markup del hero',
        fnStats.indexOf('hero-progress-bar') !== -1 && fnStats.indexOf('hero-score') !== -1);

    // ── 4) La curva: uniforme, sin inventar ────────────────────────────────
    const codigo = sinComentarios(fnCurva + '\n' + fnSerie);
    ok('4) la curva usa un viewBox fijo (escala uniforme)',
        fnCurva.indexOf('const W = 200, H = 34') !== -1);
    ok('4) la curva NO estira el dibujo', codigo.indexOf('preserveAspectRatio') === -1);
    ok('4) sin dato no hay curva: se dibuja una linea de puntos',
        fnCurva.indexOf('serie.length < 2') !== -1 && fnCurva.indexOf('stroke-dasharray="3 4"') !== -1);
    ok('4) el SVG escala con width:100% + height:auto',
        (css.match(/\.kair-spark__svg\s*\{[^}]*width:\s*100%[^}]*height:\s*auto/s) || [''])[0] !== '');

    // ── 5) Una sola fuente para la serie ────────────────────────────────────
    ok('5) las cards y las graficas usan la MISMA serie',
        fnCharts.indexOf('_seriesMensuales()') !== -1 && fnPintar.indexOf('_seriesMensuales()') !== -1 &&
        fnCharts.indexOf('Array(12).fill(0)') === -1);
    ok('5) la serie trae los 4 datos que necesita',
        fnSerie.indexOf('completadas') !== -1 && fnSerie.indexOf('pendientes') !== -1 &&
        fnSerie.indexOf('ejecAcum') !== -1 && fnSerie.indexOf('asistencia') !== -1);

    // ── 6) Los pies ─────────────────────────────────────────────────────────
    ok('6) los 3 pies tienen su destino',
        (html.match(/data-cap-foot="/g) || []).length === 3 &&
        html.indexOf('data-cap-foot="ejecucion"') !== -1 &&
        html.indexOf('data-cap-foot="pendientes"') !== -1 &&
        html.indexOf('data-cap-foot="asistencia"') !== -1);
    ok('6) el pie navega dentro del modulo',
        fnPies.indexOf('scrollIntoView') !== -1 && fnPies.indexOf("switchView('trainings')") !== -1);
    ok('6) el pie NO habla con el padre (no hay postMessage)',
        fnPies.indexOf('postMessage') === -1 && fnPies.indexOf('electronAPI') === -1);

    // ── 7) El CSS ───────────────────────────────────────────────────────────
    const bloque = bloqueCards(css);
    ok('7) las reglas nuevas viven bajo .capacitaciones-container',
        bloque.indexOf('.capacitaciones-container .kair-metric-card--v2') !== -1 &&
        (bloque.match(/\.capacitaciones-container\s+\.kair-metric/g) || []).length >= 3);
    ok('7) los tonos salen de tokens (no de colores fijos)',
        (bloque.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length === 0,
        'colores fijos: ' + ((bloque.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length));
    ok('7) el modulo NO necesita un bloque de tema nuevo (los tokens giran solos)',
        (css.match(/\.capacitaciones-container\[data-theme\^="dark"\]/g) || []).length === 47 &&
        (css.match(/\.capacitaciones-container\[data-theme="dark"\]/g) || []).length === 0,
        'bloques oscuros: ' + (css.match(/\.capacitaciones-container\[data-theme\^="dark"\]/g) || []).length);
    ok('7) la externa toma el tono suave y la interna el color de card',
        bloque.indexOf('background: var(--kair-soft)') !== -1 &&
        bloque.indexOf('background: var(--kair-card)') !== -1);

    // ── 8) Los sellos ───────────────────────────────────────────────────────
    ok('8) index.html carga la logica con el sello de esta ronda',
        /capacitaciones-logic\.js\?v=CAP-20261128-v5-cards/.test(idx));
    ok('8) el HTML de la vista se pide con el sello de esta ronda',
        /capacitaciones-view\.html\?v=CAP-20261128-v5-cards/.test(log));
    ok('8) el sello viejo ya no esta',
        idx.indexOf('CAP-20261126-v4-filtros') === -1 && log.indexOf('CAP-20261126-v4-filtros') === -1);

    // ── 9) El JS REAL, ejecutado en un vm ───────────────────────────────────
    const r = ejecutarVm(log);
    ok('9) el JS real se ejecuta sin error', !r.error, r.error || '');
    if (!r.error) {
        const s = r.serie;
        // Fixture: 2 ejecutadas en febrero, 2 pendientes (marzo y junio),
        // una sin fecha (no cuenta) y una con participantes.
        ok('9) la serie cuenta las ejecutadas por mes',
            s.completadas[1] === 2 && s.completadas[0] === 0 && s.completadas.reduce((a, b) => a + b, 0) === 2,
            JSON.stringify(s.completadas));
        ok('9) la serie cuenta las pendientes por mes',
            s.pendientes[2] === 1 && s.pendientes[5] === 1 && s.pendientes.reduce((a, b) => a + b, 0) === 2,
            JSON.stringify(s.pendientes));
        ok('9) el acumulado de ejecutadas termina en el total',
            s.ejecAcum[11] === 2 && s.ejecAcum[0] === 0, JSON.stringify(s.ejecAcum));
        ok('9) la asistencia es el promedio de participantes del mes',
            s.asistencia[1] === 12 && s.asistencia[0] === 0, JSON.stringify(s.asistencia));
        ok('9) la actividad sin fecha no cuenta para nada',
            s.completadas[11] === 0 && s.pendientes[11] === 0 && s.asistencia[11] === 0);

        ok('9) las 3 curvas se pintan', r.curvas.ejecucion !== '' && r.curvas.pendientes !== '' && r.curvas.asistencia !== '');
        ok('9) la curva de ejecucion es un SVG con area, linea y punto final',
            r.curvas.ejecucion.indexOf('kair-spark__area') !== -1 &&
            r.curvas.ejecucion.indexOf('kair-spark__line') !== -1 &&
            r.curvas.ejecucion.indexOf('kair-spark__dot') !== -1);
        ok('9) la curva usa un viewBox fijo y NO estira el dibujo',
            r.curvas.ejecucion.indexOf('viewBox="0 0 200 34"') !== -1 &&
            r.curvas.ejecucion.indexOf('preserveAspectRatio') === -1);
        ok('9) la curva de pendientes tiene un tramo por cada mes (11 tramos por camino)',
            (r.curvas.pendientes.match(/<path/g) || []).length === 2 &&
            (r.curvas.pendientes.match(/Q /g) || []).length === 22,
            'paths=' + (r.curvas.pendientes.match(/<path/g) || []).length + ' Q=' + (r.curvas.pendientes.match(/Q /g) || []).length);

        // Los pies: cada uno a su destino
        ok('9) el pie de ejecucion baja al grafico de ejecucion mensual',
            r.registro.scrolls.indexOf('trainingChart') !== -1, JSON.stringify(r.registro.scrolls));
        ok('9) el pie de pendientes baja al radar',
            r.registro.scrolls.indexOf('radar-list') !== -1, JSON.stringify(r.registro.scrolls));
        ok('9) el pie de asistencia abre el listado',
            r.registro.vistas.indexOf('trainings') !== -1, JSON.stringify(r.registro.vistas));

        // Sin registros de asistencia NO hay curva: es ausencia de dato, no
        // "cero participantes en todos los meses".
        const r2 = ejecutarVm(log, [
            { estado: 'completed', fechaProgramada: '2026-02-10', participantes: 0 },
            { estado: 'pending', fechaProgramada: '2026-03-05', participantes: 0 }
        ]);
        ok('9) la asistencia sin registros se dibuja como linea de puntos',
            !r2.error && r2.curvas.asistencia.indexOf('stroke-dasharray="3 4"') !== -1 &&
            r2.curvas.asistencia.indexOf('kair-spark__line') === -1,
            r2.error || ('linea=' + (r2.curvas.asistencia.indexOf('kair-spark__line') !== -1)));
        ok('9) la asistencia CON registros si trae curva',
            r.curvas.asistencia.indexOf('kair-spark__line') !== -1);
    }
    return checks;
}

// ── Mordidas: cada una tiene que hacer FALLAR al menos un check ────────────
const MUT = [
    ['se quita el scope del CSS',
        f => { f.css = f.css.split('.capacitaciones-container .kair-metric-card--v2').join('.kair-metric-card--v2'); }],
    ['se mete un color fijo en la card nueva',
        f => { f.css = f.css.split('background: var(--kair-soft);').join('background: #F1F4F8;'); }],
    ['vuelve la barra de progreso',
        f => { f.html = f.html.split('<div class="kair-spark" id="spark-ejecucion"></div>').join('<div class="kair-progress"><i id="metric-comp-bar"></i></div>'); }],
    ['se estira el SVG',
        f => { f.log = f.log.split("'<svg viewBox=\"0 0 ' + W + ' ' + H + '\" class=\"kair-spark__svg\" aria-hidden=\"true\">'").join("'<svg viewBox=\"0 0 ' + W + ' ' + H + '\" preserveAspectRatio=\"none\" class=\"kair-spark__svg\" aria-hidden=\"true\">'"); }],
    ['la curva se inventa el dato (dibuja aunque no haya serie)',
        f => { f.log = f.log.split('if (serie.length < 2) {').join('if (false) {'); }],
    ['la serie cuenta todo como ejecutado',
        f => { f.log = f.log.split("if (cap.estado === 'completed') completadas[m]++;\n          else pendientes[m]++;").join('completadas[m]++;\n          pendientes[m] += 0;'); }],
    ['el pie deja de navegar',
        f => { f.log = f.log.split('tarjeta.scrollIntoView({ behavior: \'smooth\', block: \'center\' });').join(''); }],
    ['el pie habla con el padre',
        f => { f.log = f.log.split("if (destino === 'asistencia') { this.switchView('trainings'); return; }").join("window.parent.postMessage({ destino: destino }, '*');"); }],
    ['se le cuelga una curva al hero',
        f => { f.html = f.html.split('<div class="cap-hero-foot">').join('<div class="kair-spark" id="spark-hero"></div>\n      <div class="cap-hero-foot">'); }],
    ['la grafica se inventa su propia serie (ya no es la misma)',
        f => { f.log = f.log.split('const s = this._seriesMensuales();\n    const completedData = s.completadas;').join('const completedData = Array(12).fill(0);\n    const pendingData = Array(12).fill(0);'); }]
];

const clonar = f => ({ log: f.log, html: f.html, css: f.css, idx: f.idx });

// ── Corrida base ────────────────────────────────────────────────────────────
const checks = correrChecks(ORIGINAL);
const bad = checks.filter(c => !c.ok);
if (process.env.VERBOSO) {
    checks.forEach(c => console.log((c.ok ? '  ok  ' : ' FALLA') + ' ' + c.name + (c.extra ? '  [' + c.extra + ']' : '')));
}
console.log((checks.length - bad.length) + '/' + checks.length + ' OK (checks)');

if (bad.length) {
    console.log('\nDetalle:');
    bad.forEach(c => console.log('  - ' + c.name + (c.extra ? '  [' + c.extra + ']' : '')));
}

// ── Mordidas ────────────────────────────────────────────────────────────────
let mutDetectadas = 0, mutVacias = 0;
for (const [nombre, aplicar] of MUT) {
    const F = clonar(ORIGINAL);
    try { aplicar(F); } catch (e) {
        console.log('FAIL MUTANTE LANZO ' + nombre + ': ' + e.message);
        mutVacias++;
        continue;
    }
    if (JSON.stringify(F) === JSON.stringify(ORIGINAL)) {
        mutVacias++;
        console.log('FAIL MUTANTE VACIO ' + nombre);
        continue;
    }
    const r = correrChecks(F);
    const rojos = r.filter(c => !c.ok).length;
    if (rojos > 0) mutDetectadas++;
    else console.log('FAIL MUTANTE NO DETECTADO ' + nombre);
}
console.log((mutDetectadas) + '/' + MUT.length + ' OK (mordidas)');
if (mutVacias > 0) console.log('mordidas vacias: ' + mutVacias);

if (bad.length || mutDetectadas !== MUT.length || mutVacias > 0) process.exit(1);
