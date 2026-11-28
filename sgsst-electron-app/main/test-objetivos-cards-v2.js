// test-objetivos-cards-v2.js
// Las 2 metric cards del strip de "Objetivos y Metas" (2.2.1) deben seguir el
// diseno "card dentro de card" (el mismo de Recursos 📦1113, Inducciones 📦1114,
// Presupuesto 📦1117, Panel de Control 📦1118 y Capacitaciones 📦1119).
//
// ── Por que este test existe ────────────────────────────────────────────────
// La ronda del 28-nov-2026 llevo el diseno al modulo de Objetivos y Metas. Lo
// que cambia respecto del patron viejo:
//   1. Las 2 metric cards (Indicadores y Seguridad) dejan de ser una etiqueta
//      con un numero y pasan a ser card dentro de card: la EXTERNA toma el tono
//      suave y envuelve a la INTERNA (clara), que lleva rotulo, valor + chip,
//      bajada y curva. El pie "Ver detalle" vive en la externa.
//   2. Aparece el HERO INTACTO: "Plan estrategico / Objetivos del SG-SST / N
//      objetivos definidos" no se toca (lo dijo el owner de esta ronda).
//   3. La curva tiene un TECHO FIJO de 100, porque los datos son PORCENTAJES de
//      cumplimiento: una serie de 80 y 95 pegada al borde pareceria 100/100.
//
// Que comprueba, por CONTENIDO (nunca por numero de linea) y con el JS REAL
// ejecutado en un vm (no mirando el texto):
//   1. Las 2 cards son card dentro de card y el pie queda FUERA de la interna.
//   2. El hero sigue intacto.
//   3. La curva escala uniforme, con techo 100, y no inventa dato.
//   4. Un indicador SIN resultado no es un 0: no se dibuja como si lo fuera.
//   5. La serie sale de la MISMA fuente que la tabla (una sola verdad).
//   6. Los pies llevan a su destino y NO hablan con el padre.
//   7. El CSS es scopeado al modulo y usa tokens (el oscuro se invierte solo).
//   8. Los sellos (index.html + el fetch del HTML de la vista + el viewer).
//   9. Mordidas: el test se cae cuando se rompe el diseno a proposito.
//
// Uso: node main/test-objetivos-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const MOD = path.join(RAIZ, 'modules', 'gestion-integral', 'objetivos-sst');
const VIEWER = path.join(MOD, 'objetivos-sst-viewer.js');
const HTML = path.join(MOD, 'objetivos-sst-view.html');
const LOGIC = path.join(MOD, 'objetivos-sst-logic.js');
const INDEX = path.join(RAIZ, 'index.html');

const ORIGINAL = {
    viewer: fs.readFileSync(VIEWER, 'utf8'),
    html: fs.readFileSync(HTML, 'utf8'),
    logic: fs.readFileSync(LOGIC, 'utf8'),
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

// ── El JS REAL, ejecutado en un vm ──────────────────────────────────────────
// Devuelve { serie, curvas, chips, pies } con lo que produjo el codigo de verdad.
function ejecutarVm(viewer, fixture) {
    const fnSerie = cuerpoDeMetodo(viewer, '_seriesIndicadores');
    const fnCurva = cuerpoDeMetodo(viewer, '_curvaSVG');
    const fnPintar = cuerpoDeMetodo(viewer, '_pintarCurvas');
    const fnPies = cuerpoDeMetodo(viewer, '_initKpiFoots');
    const fnGetRes = cuerpoDeMetodo(viewer, 'getIndicatorResultado');

    // FIXTURA por defecto: 3 objetivos (grupos) con 5 indicadores.
    //   · grupo 0 = Prevencion (principio 1): 2 indicadores medidos (85 y 40)
    //   · grupo 1 = Requisitos Legales (principio 2): 1 indicador medido (100)
    //   · grupo 2 = Satisfaccion Cliente (principio 3): 2 indicadores SIN
    //     resultado (no medidos: no son un 0, son ausencia de dato)
    if (!fixture) fixture = {
        groups: [
            {
                principleId: 1,
                objective: 'Reducir los accidentes de trabajo',
                indicators: [{ indicator: 'IF promedio' }, { indicator: 'IS promedio' }]
            },
            {
                principleId: 2,
                objective: 'Cumplir la normativa legal',
                indicators: [{ indicator: 'Matriz legal' }]
            },
            {
                principleId: 3,
                objective: 'Satisfaccion del cliente',
                indicators: [{ indicator: 'Encuesta' }, { indicator: 'Quejas' }]
            }
        ],
        resultados: {
            '0-0': { resultado: 'IF promedio: 0.3 (meta: 2)', porcentajeReal: 85, source: 'manual', fechaActualizacion: '2026-11-27' },
            '0-1': { resultado: 'IS promedio: 1.2 (meta: 1)', porcentajeReal: 40, source: 'manual', fechaActualizacion: '2026-11-27' },
            '1-0': { resultado: '12/12 requisitos', porcentajeReal: 100, source: 'manual', fechaActualizacion: '2026-11-27' }
        }
    };

    const ids = {};
    const registro = { scrolls: [], destellos: [], resaltados: [] };
    const getEl = id => {
        if (!ids[id]) {
            ids[id] = {
                id, innerHTML: '', textContent: '', className: '', style: {},
                classList: { add(c) { registro.destellos.push(c); }, remove() {} },
                closest() { return this; },
                scrollIntoView() { registro.scrolls.push(id); }
            };
        }
        return ids[id];
    };
    const botones = [];
    ['indicadores', 'seguridad'].forEach(destino => {
        const b = {
            _destino: destino,
            _fn: null,
            getAttribute: a => (a === 'data-obj-foot' ? destino : null),
            addEventListener: (ev, fn) => { b._fn = fn; }
        };
        botones.push(b);
    });

    const sandbox = {
        document: {
            getElementById: id => getEl(id),
            querySelectorAll: sel => (sel.indexOf('kair-metric-foot') >= 0 ? botones : []),
            querySelector: () => null
        },
        console: { log() {}, warn() {}, error() {} },
        setTimeout: () => {},
        Date, Math, Number, parseInt, isNaN, Array, JSON, String, Object, Boolean
    };
    vm.createContext(sandbox);

    const codigo = `
        const obj = {
            groups: FIXTURA.groups,
            resultados: FIXTURA.resultados,
            activePrinciple: null,
            highlightPrinciple(pid) { registro.resaltados.push(pid); this.activePrinciple = pid; },
            ${fnGetRes},
            ${fnSerie},
            ${fnCurva},
            ${fnPintar},
            ${fnPies}
        };
        const serie = obj._seriesIndicadores();
        obj._pintarCurvas();
        obj._initKpiFoots();
        const curvas = {
            indicadores: document.getElementById('spark-indicadores').innerHTML,
            seguridad: document.getElementById('spark-seguridad').innerHTML
        };
        const chips = {
            indicadores: document.getElementById('stat-indicadores-chip').textContent,
            seguridad: document.getElementById('stat-security-chip').textContent,
            descIndicadores: document.getElementById('stat-indicadores-desc').textContent,
            descSeguridad: document.getElementById('stat-seguridad-desc').textContent
        };
        // Se ejecutan los 2 pies: cada uno tiene que ir a SU destino.
        for (const b of BOTONES) { if (b._fn) b._fn(); }
        RESULTADO = { serie, curvas, chips };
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
    return { serie: sandbox.RESULTADO.serie, curvas: sandbox.RESULTADO.curvas, chips: sandbox.RESULTADO.chips, registro };
}

// ── La bateria de checks (se puede correr sobre los archivos mutados) ───────
function correrChecks(fuentes) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ name: n, ok: !!c, extra: e });
    const viewer = fuentes.viewer, html = fuentes.html, logic = fuentes.logic, idx = fuentes.idx;

    const fnSerie = cuerpoDeMetodo(viewer, '_seriesIndicadores');
    const fnCurva = cuerpoDeMetodo(viewer, '_curvaSVG');
    const fnPintar = cuerpoDeMetodo(viewer, '_pintarCurvas');
    const fnPies = cuerpoDeMetodo(viewer, '_initKpiFoots');
    const fnGetRes = cuerpoDeMetodo(viewer, 'getIndicatorResultado');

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
    ok('1) las 2 cards tienen su pie', (html.match(/class="kair-metric-foot"/g) || []).length === 2,
        (html.match(/class="kair-metric-foot"/g) || []).length + ' pies');
    ok('1) el pie queda FUERA de la interna (la interna se cierra antes)',
        (function () {
            // OJO: el CSS de esta vista es INLINE, asi que "kair-metric-inner"
            // aparece primero en el <style>. Hay que buscar el MARCADO.
            const i = html.indexOf('<div class="kair-metric-inner">');
            if (i < 0) return false;
            const j = html.indexOf('</div>', i);
            const k = html.indexOf('kair-metric-foot', i);
            return j > 0 && k > j;
        })());
    ok('1) las 2 metric cards viejas (peladas) ya no estan',
        html.indexOf('<div class="kair-metric-head">Indicadores</div>') === -1 &&
        html.indexOf('<div class="kair-metric-head">Seguridad</div>') === -1);
    ok('1) los 2 chips y las 2 curvas tienen id',
        html.indexOf('id="stat-indicadores-chip"') !== -1 &&
        html.indexOf('id="stat-security-chip"') !== -1 &&
        html.indexOf('id="spark-indicadores"') !== -1 &&
        html.indexOf('id="spark-seguridad"') !== -1);

    // ── 2) El hero no se toco ───────────────────────────────────────────────
    ok('2) el hero sigue con su eyebrow, su titulo y su score',
        html.indexOf('kair-hero-eyebrow') !== -1 &&
        html.indexOf('Plan estrat') !== -1 &&
        html.indexOf('Objetivos del SG-SST') !== -1 &&
        html.indexOf('id="stat-objectives"') !== -1 &&
        html.indexOf('objetivos definidos') !== -1);
    ok('2) al hero no le colgaron curva, chip ni pie',
        (function () {
            const i = html.indexOf('<div class="kair-hero-card">');
            if (i < 0) return false;
            const j = html.indexOf('</div>', i);
            const trozo = html.slice(i, j);
            return trozo.indexOf('kair-spark') === -1 && trozo.indexOf('kair-metric-badge') === -1 &&
                trozo.indexOf('kair-metric-foot') === -1 && trozo.indexOf('kair-metric-card--v2') === -1;
        })());
    ok('2) la logica no toca el markup del hero',
        fnPintar.indexOf('stat-objectives') === -1);

    // ── 3) La curva: uniforme, con techo 100, sin inventar ─────────────────
    const codigo = sinComentarios(fnCurva + '\n' + fnSerie);
    ok('3) la curva usa un viewBox fijo (escala uniforme)',
        fnCurva.indexOf('const W = 200, H = 34') !== -1);
    ok('3) la curva NO estira el dibujo', codigo.indexOf('preserveAspectRatio') === -1);
    ok('3) sin dato no hay curva: se dibuja una linea de puntos',
        fnCurva.indexOf('serie.length < 2') !== -1 && fnCurva.indexOf('stroke-dasharray="3 4"') !== -1);
    ok('3) la curva tiene TECHO FIJO de 100 (los datos son porcentajes)',
        fnCurva.indexOf('tope') !== -1 &&
        fnPintar.indexOf("'spk-obj-indicadores', 100") !== -1 &&
        fnPintar.indexOf("'spk-obj-seguridad', 100") !== -1);
    ok('3) el SVG escala con width:100% + height:auto',
        (html.match(/\.kair-spark__svg\s*\{[^}]*width:\s*100%[^}]*height:\s*auto/s) || [''])[0] !== '');

    // ── 4) Sin dato no es un 0 ──────────────────────────────────────────────
    ok('4) un indicador sin resultado NO cuenta como medido',
        fnSerie.indexOf('medido:') !== -1 && fnSerie.indexOf('pct > 0') !== -1);
    ok('4) las tasas (frecuencia/severidad) no se dibujan como porcentaje',
        fnSerie.indexOf('esTasa') !== -1 && fnSerie.indexOf('frecuencia') !== -1);
    ok('4) un indicador con resultado de 0% no se inventa como dato medido',
        fnSerie.indexOf('pct > 0 && !esTasa') !== -1);

    // ── 5) Una sola fuente para la serie ────────────────────────────────────
    ok('5) la serie lee los resultados con el metodo de la tabla',
        fnSerie.indexOf('getIndicatorResultado') !== -1 && fnGetRes.indexOf('this.resultados') !== -1);
    ok('5) la serie se arma sobre this.groups (los mismos de la tabla)',
        fnSerie.indexOf('this.groups') !== -1 && fnSerie.indexOf('this.getIndicatorResultado') !== -1);
    ok('5) la tarjeta de seguridad usa el principio 1 (Prevencion), como la tabla',
        fnPintar.indexOf('principleId === 1') !== -1);
    ok('5) el umbral de cumplimiento es 70, el mismo de main.js',
        fnPintar.indexOf('const UMBRAL = 70') !== -1);

    // ── 6) Los pies ─────────────────────────────────────────────────────────
    ok('6) los 2 pies tienen su destino',
        (html.match(/data-obj-foot="/g) || []).length === 2 &&
        html.indexOf('data-obj-foot="indicadores"') !== -1 &&
        html.indexOf('data-obj-foot="seguridad"') !== -1);
    ok('6) el pie navega dentro del modulo',
        fnPies.indexOf('scrollIntoView') !== -1 && fnPies.indexOf('highlightPrinciple(1)') !== -1);
    ok('6) el pie NO habla con el padre (no hay postMessage)',
        fnPies.indexOf('postMessage') === -1 && fnPies.indexOf('electronAPI') === -1);

    // ── 7) El CSS ───────────────────────────────────────────────────────────
    // OJO: el CSS de esta vista es INLINE, asi que el bloque nuevo va del
    // comentario "Card KPI v2" hasta el </style>. Todo lo que hay despues
    // (el <body>) es markup, no reglas: no se puede contar ahi.
    const iCss = html.indexOf('Card KPI v2');
    const iFinCss = iCss >= 0 ? html.indexOf('</style>', iCss) : -1;
    const bloque = (iCss >= 0 && iFinCss > iCss) ? html.slice(iCss, iFinCss) : '';
    ok('7) las reglas nuevas viven bajo .kair-premium-strip',
        bloque.indexOf('.kair-premium-strip .kair-metric-card.kair-metric-card--v2') !== -1 &&
        (bloque.match(/\.kair-premium-strip\s+\.kair-metric/g) || []).length >= 3);
    ok('7) los tonos salen de tokens (no de colores fijos)',
        (bloque.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length === 0,
        'colores fijos: ' + ((bloque.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length));
    ok('7) el modulo NO necesita un bloque de tema nuevo (los tokens giran solos)',
        (bloque.match(/\[data-theme/g) || []).length === 0,
        'bloques oscuros en el CSS nuevo: ' + (bloque.match(/\[data-theme/g) || []).length);
    ok('7) la externa toma el tono suave y la interna el color de card',
        bloque.indexOf('background: var(--kair-soft)') !== -1 &&
        bloque.indexOf('background: var(--kair-card)') !== -1);
    ok('7) el destello del pie es PROPIO del modulo (no depende del CSS de otro)',
        bloque.indexOf('obj-kpi-flash') !== -1 &&
        fnPies.indexOf('obj-kpi-flash') !== -1 &&
        bloque.indexOf('.cap-kpi-flash') === -1);

    // ── 8) Los sellos ───────────────────────────────────────────────────────
    ok('8) index.html carga la logica con el sello de esta ronda',
        /objetivos-sst-logic\.js\?v=OBJETIVOS-20261128-v5-cards/.test(idx));
    ok('8) el HTML de la vista se pide con el sello de esta ronda',
        /objetivos-sst-view\.html\?v=OBJETIVOS-20261128-v5-cards/.test(logic));
    ok('8) el viewer se carga con sello (antes iba sin: podia quedar el viejo)',
        /objetivos-sst-viewer\.js\?v=OBJETIVOS-20261128-v5-cards/.test(html));
    ok('8) el sello viejo ya no esta',
        idx.indexOf('OBJETIVOS-20260915-v4-fix-strip-720') === -1 &&
        logic.indexOf('OBJETIVOS-20260915-v4-fix-strip-720') === -1);

    // ── 9) El JS REAL, ejecutado en un vm ───────────────────────────────────
    const r = ejecutarVm(viewer);
    ok('9) el JS real se ejecuta sin error', !r.error, r.error || '');
    if (!r.error) {
        const s = r.serie;
        ok('9) la serie recorre los 5 indicadores de los 3 objetivos',
            s.length === 5, 'filas: ' + s.length);
        ok('9) solo 3 indicadores estan medidos (2 sin resultado NO son un 0)',
            s.filter(f => f.medido).length === 3,
            'medidos: ' + s.filter(f => f.medido).length);
        ok('9) los % medidos son los de verdad (85, 40 y 100)',
            JSON.stringify(s.filter(f => f.medido).map(f => f.pct)) === JSON.stringify([85, 40, 100]),
            JSON.stringify(s.filter(f => f.medido).map(f => f.pct)));

        ok('9) las 2 curvas se pintan', r.curvas.indicadores !== '' && r.curvas.seguridad !== '');
        ok('9) la curva de indicadores es un SVG con area, linea y punto final',
            r.curvas.indicadores.indexOf('kair-spark__area') !== -1 &&
            r.curvas.indicadores.indexOf('kair-spark__line') !== -1 &&
            r.curvas.indicadores.indexOf('kair-spark__dot') !== -1);
        ok('9) la curva usa un viewBox fijo y NO estira el dibujo',
            r.curvas.indicadores.indexOf('viewBox="0 0 200 34"') !== -1 &&
            r.curvas.indicadores.indexOf('preserveAspectRatio') === -1);
        ok('9) la curva de indicadores trae un tramo por cada indicador medido (3)',
            (r.curvas.indicadores.match(/<path/g) || []).length === 2 &&
            (r.curvas.indicadores.match(/Q /g) || []).length === 4,
            'paths=' + (r.curvas.indicadores.match(/<path/g) || []).length +
            ' Q=' + (r.curvas.indicadores.match(/Q /g) || []).length);
        ok('9) la curva de seguridad trae SOLO los indicadores de prevencion (2)',
            (r.curvas.seguridad.match(/<path/g) || []).length === 2 &&
            (r.curvas.seguridad.match(/Q /g) || []).length === 2,
            'paths=' + (r.curvas.seguridad.match(/<path/g) || []).length +
            ' Q=' + (r.curvas.seguridad.match(/Q /g) || []).length);

        // Los chips: el de indicadores cuenta los medidos; el de seguridad da
        // el veredicto con el umbral 70 del proyecto.
        ok('9) el chip de indicadores cuenta los medidos sobre el total',
            r.chips.indicadores === '3 de 5 medidos', r.chips.indicadores);
        ok('9) la bajada de indicadores dice cuantos hay medidos',
            r.chips.descIndicadores === 'Cumplimiento de 3 indicadores medidos', r.chips.descIndicadores);
        ok('9) el chip de seguridad da el veredicto (85 y 40: 1 de 2 en regla = 50%)',
            r.chips.seguridad.indexOf('50%') !== -1 &&
            (r.chips.seguridad.indexOf('En seguimiento') !== -1 || r.chips.seguridad.indexOf('En regla') !== -1),
            r.chips.seguridad);
        ok('9) la bajada de seguridad cuenta los indicadores de prevencion',
            r.chips.descSeguridad === 'Cumplimiento de 2 indicadores de prevencion', r.chips.descSeguridad);

        // Los pies: cada uno a su destino
        ok('9) el pie baja a la tabla de objetivos',
            r.registro.scrolls.indexOf('objectivesBody') !== -1, JSON.stringify(r.registro.scrolls));
        ok('9) el pie de seguridad resalta el principio de Prevencion',
            r.registro.resaltados.indexOf(1) !== -1, JSON.stringify(r.registro.resaltados));
        ok('9) el pie deja el destello en la columna',
            r.registro.destellos.indexOf('obj-kpi-flash') !== -1, JSON.stringify(r.registro.destellos));

        // SIN NINGUN RESULTADO: no hay curva (linea de puntos) y no hay %.
        const r2 = ejecutarVm(viewer, { groups: ORIGINAL_VACIO.groups, resultados: {} });
        ok('9) sin resultados medidos no hay curva: se dibuja la linea de puntos',
            !r2.error && r2.curvas.indicadores.indexOf('stroke-dasharray="3 4"') !== -1 &&
            r2.curvas.indicadores.indexOf('kair-spark__line') === -1,
            r2.error || ('linea=' + (r2.curvas.indicadores.indexOf('kair-spark__line') !== -1)));
        ok('9) sin resultados medidos el chip dice "Sin medir"',
            !r2.error && r2.chips.indicadores === 'Sin medir', r2.error || r2.chips.indicadores);
        ok('9) sin resultados medidos el chip de seguridad tambien dice "Sin medir"',
            !r2.error && r2.chips.seguridad === 'Sin medir', r2.error || r2.chips.seguridad);

        // Un SOLO indicador medido: se dibuja el punto (no una linea de puntos),
        // porque "sin serie" seria mentir: hay un valor medido.
        const r3 = ejecutarVm(viewer, {
            groups: [{ principleId: 1, objective: 'Uno solo', indicators: [{ indicator: 'IF promedio' }] }],
            resultados: { '0-0': { resultado: '0.3 (meta: 2)', porcentajeReal: 85, source: 'manual', fechaActualizacion: '2026-11-27' } }
        });
        ok('9) con un solo dato medido se dibuja el punto (con su halo), no la linea de puntos',
            !r3.error && r3.curvas.indicadores.indexOf('kair-spark__dot') !== -1 &&
            r3.curvas.indicadores.indexOf('kair-spark__halo') !== -1 &&
            r3.curvas.indicadores.indexOf('stroke-dasharray="3 4"') === -1,
            r3.error || ('punto=' + (r3.curvas.indicadores.indexOf('kair-spark__dot') !== -1)));
    }
    return checks;
}

// La fixture vacia (para el caso "sin resultados medidos").
const ORIGINAL_VACIO = {
    groups: [{
        principleId: 1,
        objective: 'Reducir los accidentes de trabajo',
        indicators: [{ indicator: 'IF promedio' }]
    }],
    resultados: {}
};

// ── Mordidas: cada una tiene que hacer FALLAR al menos un check ────────────
const MUT = [
    ['se quita el scope del CSS',
        f => { f.html = f.html.split('.kair-premium-strip .kair-metric-card.kair-metric-card--v2').join('.kair-metric-card.kair-metric-card--v2'); }],
    ['se mete un color fijo en la card nueva',
        f => { f.html = f.html.split('background: var(--kair-soft);').join('background: #F1F4F8;'); }],
    ['se cuelga una curva al hero',
        f => { f.html = f.html.split('<div class="kair-hero-card">').join('<div class="kair-hero-card"><div class="kair-spark" id="spark-hero"></div>'); }],
    ['se estira el SVG',
        f => { f.viewer = f.viewer.split("'<svg viewBox=\"0 0 ' + W + ' ' + H + '\" class=\"kair-spark__svg\" aria-hidden=\"true\">'").join("'<svg viewBox=\"0 0 ' + W + ' ' + H + '\" preserveAspectRatio=\"none\" class=\"kair-spark__svg\" aria-hidden=\"true\">'"); }],
    ['la curva se inventa el dato (dibuja aunque no haya serie)',
        f => { f.viewer = f.viewer.split('if (serie.length < 2) {').join('if (false) {'); }],
    ['la curva pierde el techo de 100 (la escala vuelve a mentir)',
        f => { f.viewer = f.viewer.split("'spk-obj-indicadores', 100").join("'spk-obj-indicadores'").split("'spk-obj-seguridad', 100").join("'spk-obj-seguridad'"); }],
    ['un indicador sin resultado cuenta como medido (el 0 inventado)',
        f => { f.viewer = f.viewer.split('medido: pct > 0 && !esTasa').join('medido: true'); }],
    ['la serie deja de leer los resultados de la tabla',
        f => { f.viewer = f.viewer.split('const res = this.getIndicatorResultado(gi, ii);').join('const res = { porcentajeReal: 50, resultado: \'x\' };'); }],
    ['el pie deja de navegar',
        f => { f.viewer = f.viewer.split("columna.scrollIntoView({ behavior: 'smooth', block: 'center' });").join(''); }],
    ['el pie habla con el padre',
        f => { f.viewer = f.viewer.split("const destino = btn.getAttribute('data-obj-foot');").join("const destino = btn.getAttribute('data-obj-foot'); window.parent.postMessage({ destino: destino }, '*');"); }],
    ['el destello depende del CSS de otro modulo',
        f => { f.viewer = f.viewer.split("'obj-kpi-flash'").join("'cap-kpi-flash'"); }],
    ['se olvida el sello del viewer',
        f => { f.html = f.html.split('objetivos-sst-viewer.js?v=OBJETIVOS-20261128-v5-cards').join('objetivos-sst-viewer.js'); }]
];

const clonar = f => ({ viewer: f.viewer, html: f.html, logic: f.logic, idx: f.idx });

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
