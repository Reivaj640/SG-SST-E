// test-gestion-salud-cards-v2.js
// Las 3 tarjetas del hero strip del HOME de "Gestión de la Salud"
// (Inducciones · Evaluaciones médicas · Seguimientos) deben seguir el diseño
// "card dentro de card": el mismo del home de Recursos (📦1113) y del home de
// Gestión Integral (📦1121).
//
// -- Por qué este test existe --
// La ronda del 28-nov-2026 llevó el diseño a este home. Lo que cambia:
//   1. Las 3 tarjetas dejan de ser una card plana con BARRA DE PROGRESO y
//      pasan a ser card dentro de card: la EXTERNA toma el tono suave y
//      envuelve a la INTERNA (clara), que lleva rótulo, valor + badge, bajada
//      y curva. El pie vive en la externa, FUERA de la interna.
//   2. El badge reemplaza la barra: dice lo que FALTA ("N pendientes",
//      "Al día", "Sin datos") y su color avisa si el módulo va bien.
//   3. "Sin dato" NO es un 0: sin denominador el badge dice "Sin datos" y la
//      curva dibuja la línea de puntos.
//   4. La curva de un HOME es la EVOLUCIÓN de los últimos 12 meses (no un
//      desglose que sume el número de la card).
//   5. El pie sale SOLO si el submódulo existe: Evaluaciones médicas y
//      Ausentismo llevan pie; Inducciones NO (no es submódulo de Salud) y no
//      se inventa un destino.
//   6. El backend no traía serie mensual para exámenes ni para seguimientos:
//      se agregó `mensual[12]` a los 2 handlers IPC (sin romper el contrato).
//   7. DEFECTO REAL corregido: el denominador de la card de Seguimientos era
//      el grupo de casos ABIERTOS (no el total), y con eso el "% de
//      cumplimiento" podía dar más de 100% y el badge contaba mal.
//
// Qué comprueba, por CONTENIDO (nunca por número de línea) y con el componente
// REAL ejecutado en un vm (no mirando el texto):
//   1. Las 3 tarjetas son card dentro de card y el pie queda FUERA de la interna.
//   2. Los 3 números, los 3 badges, las 3 bajadas y las 3 curvas dicen la verdad.
//   3. Sin dato se dibuja como línea de puntos, no como un 0.
//   4. Los pies navegan al submódulo correcto y SOLO los que existen.
//   5. El CSS es scopeado, usa tokens y no inventa colores.
//   6. Los handlers IPC devuelven la serie de 12 meses.
//   7. Mordidas: el test se cae cuando se rompe el diseño a purposely.
//
// Uso: node main/test-gestion-salud-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const DIR = path.join(RAIZ, 'modules', 'gestion-salud');
const ORIGINAL = {
    js: fs.readFileSync(path.join(DIR, 'gestion-salud-home.js'), 'utf8'),
    main: fs.readFileSync(path.join(RAIZ, 'main.js'), 'utf8'),
    shell: fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8')
};

// Los submódulos de Salud que ve el usuario (los que trae el shell, ya
// filtrados por rol). Las inducciones NO están: son de Recursos.
const SUBMODULES = [
    '3.1.1 Control de asistencia',
    '3.1.4 Evaluaciones médicas',
    '3.1.6 Remisiones médicas',
    '3.3.6 Medición del ausentismo por causa médica'
];

// -- El registro de muestra ----------------------------------------------------
// El backend responde con nombres propios; el home los traduce. Estos son los
// datos CRUDOS que llegan por IPC.
function DATOS() {
    return {
        recursos: {
            success: true,
            data: {
                inducciones: {
                    totalTrabajadores: 108, totalInducciones: 108,
                    completadas: 108, pendientes: 0, porcentajeCompletado: 100,
                    mensual: [3, 5, 4, 8, 6, 9, 7, 10, 8, 12, 11, 9]
                }
            }
        },
        ausentismo: { success: true, data: { pendientes: 2, activos: 1, cerrados: 4, total: 7 } },
        accidentes: { success: true, data: { totalYear: 3, mesActual: 1, mensual: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2] } },
        examenes: {
            success: true,
            data: { totalYear: 40, mesActual: 12, year: 2026, mes: 'NOVIEMBRE', mensual: [2, 3, 1, 4, 2, 5, 3, 4, 6, 5, 12, 3] }
        },
        seguimientos: {
            success: true,
            data: { totalAnio: 7, realizadosAnio: 3, totalMes: 2, realizadosMes: 1, year: 2026, mes: 'NOVIEMBRE', mensual: [0, 1, 0, 0, 2, 0, 1, 0, 0, 0, 1, 0] }
        },
        remisiones: { success: true, data: {} },
        indicadores: { success: true, data: { frecuencia: 1.2, severidad: 0.8, prevalencia: 4, incidencia: 2 } }
    };
}

// Lo que las 3 cards tienen que decir con esos datos (el test NO lee estos
// números del código: los recalcula desde los datos crudos).
const ESPERADO = {
    inducciones: { valor: '108 / 108', badge: 'Al día', variant: 'ok', pie: null },
    examenes: { valor: '12 / 40', badge: '28 pendientes', variant: 'danger', pie: '3.1.4 Evaluaciones médicas' },
    seguimientos: { valor: '3 / 10', badge: '7 pendientes', variant: 'danger', pie: '3.3.6 Medición del ausentismo por causa médica' }
};
const ORDEN = ['inducciones', 'examenes', 'seguimientos'];
const ROTULOS = { inducciones: 'Inducciones', examenes: 'Evaluaciones médicas', seguimientos: 'Seguimientos' };
const BAJADAS = {
    inducciones: 'Personal con inducción al día',
    examenes: 'Exámenes realizados',
    seguimientos: 'Seguimientos completados'
};

// -- Utilidades ---------------------------------------------------------------

// El código SIN comentarios: un check que busca una palabra no puede
// encontrarla en la frase que explica por qué no se usa.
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

// El pie vive FUERA de la interna: antes de él no puede quedar ningún <div>
// abierto de la interna (la profundidad tiene que ser 0).
function pieFueraDeLaInterna(markup) {
    const iInner = markup.indexOf('<div class="kair-metric-inner">');
    if (iInner < 0) return false;
    const iPie = markup.indexOf('<button type="button" class="kair-metric-foot"');
    if (iPie < 0) return true;   // sin pie, no hay nada que infraccionar
    let prof = 0;
    const re = /<div\b|<\/div>/g;
    re.lastIndex = iInner;
    let m;
    while ((m = re.exec(markup)) !== null) {
        if (m.index >= iPie) break;
        prof += (m[0] === '</div>') ? -1 : 1;
    }
    return prof === 0;
}

// El texto plano de un fragmento de markup (sin tags).
function texto(fragmento) {
    return String(fragmento).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

// La región de un handler IPC dentro de main.js.
function regionMain(main, marcador) {
    const i = main.indexOf(marcador);
    if (i < 0) return '';
    const j = main.indexOf('ipcMain.handle(', i + marcador.length);
    return main.slice(i, j === -1 ? main.length : j);
}

// -- El DOM simulado ---------------------------------------------------------

class NodoFalso {
    constructor(tag, id) {
        this.tagName = (tag || 'div').toUpperCase();
        this.id = id || '';
        this.children = [];
        this._html = ''; this._texto = '';
        this.style = { cssText: '' };
        this.dataset = {}; this.attrs = {};
        this.className = '';
        this.onclick = null;
        this._handlers = {}; this._parent = null;
        this.parentElement = null;
        this._pie = null;
        this.classList = {
            _s: new Set(),
            add: function () { for (let i = 0; i < arguments.length; i++) this._s.add(arguments[i]); },
            remove: function () { for (let i = 0; i < arguments.length; i++) this._s.delete(arguments[i]); },
            toggle: function (c, f) { if (f === undefined) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); } else if (f) this._s.add(c); else this._s.delete(c); return this._s.has(c); },
            contains: function (c) { return this._s.has(c); }
        };
    }
    set innerHTML(v) { this._html = String(v); this._pie = null; }
    get innerHTML() { return this._html; }
    set textContent(v) { this._texto = String(v); this._html = v; }
    get textContent() { return this._texto || this._html.replace(/<[^>]*>/g, ''); }
    appendChild(n) { n._parent = this; this.children.push(n); return n; }
    removeChild(n) { const i = this.children.indexOf(n); if (i >= 0) this.children.splice(i, 1); }
    remove() {}
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    hasAttribute(k) { return k in this.attrs; }
    addEventListener(tipo, fn) { (this._handlers[tipo] = this._handlers[tipo] || []).push(fn); }
    removeEventListener() {}
    dispatch(tipo, ev) { const n = this; (this._handlers[tipo] || []).forEach(fn => fn.call(n, ev || { stopPropagation: function () {} })); }
    click() {
        const ev = { target: this, stopPropagation: function () { ev.__stop = true; } };
        if (typeof this.onclick === 'function') this.onclick.call(this, ev);
        let n = this;
        while (n) {
            if (n._handlers && n._handlers.click) {
                const hs = n._handlers.click.slice();
                hs.forEach(fn => fn.call(n, ev));
            }
            if (ev.__stop) break;
            n = n._parent;
        }
    }
    /* El home busca el pie con `card.querySelector('[data-kair-metric-link]')`
       DESPUÉS de armarse el markup: el mock lo saca del propio HTML. */
    querySelector(sel) {
        if (!sel) return null;
        if (sel.indexOf('data-kair-metric-link') >= 0) {
            const m = /data-kair-metric-link="([^"]*)"/.exec(this._html || '');
            if (!m) return null;
            if (!this._pie) {
                this._pie = new NodoFalso('button');
                this._pie.attrs['data-kair-metric-link'] = m[1];
                this._pie.className = 'kair-metric-foot';
                this._pie._parent = this;
                const b = /<button[^>]*data-kair-metric-link="[^"]*"[^>]*>([\s\S]*?)<\/button>/.exec(this._html || '');
                this._pie._html = b ? b[1] : '';
            }
            return this._pie;
        }
        return null;
    }
    querySelectorAll() { return []; }
    closest(sel) {
        if (!sel) return null;
        if (sel.charAt(0) === '.' && String(this.className).indexOf(sel.slice(1)) >= 0) return this;
        if (sel.charAt(0) === '#' && this.id === sel.slice(1)) return this;
        return null;
    }
    focus() {}
    getBoundingClientRect() { return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
    scrollTo() { this.scrolls = (this.scrolls || 0) + 1; }
    scrollIntoView() {}
}

// -- El entorno (el componente REAL en un vm) --------------------------------
// OJO (trampa 261/263): el entorno GUARDA y EJECUTA el código que le pasan.
// Si no, la mordida no muerde nada y el test pasa sin comprobar.
function crearEntorno(js, datos) {
    const nodos = {};
    function nodo(id) { return nodos[id] || (nodos[id] = new NodoFalso('div', id)); }

    const head = new NodoFalso('head');
    const container = new NodoFalso('div');
    container.id = 'contenedor';

    function qs(sel) {
        if (sel && sel.charAt(0) === '#') return nodo(sel.slice(1));
        return null;
    }

    const sandbox = {
        console: { log: function () {}, warn: function () {}, error: function () {} },
        setTimeout: function (fn, ms) { return setTimeout(fn, Math.min(typeof ms === 'number' ? ms : 0, 10)); },
        clearTimeout: clearTimeout, Promise: Promise,
        Math: Math, Date: Date, JSON: JSON, Number: Number, String: String, Array: Array, Object: Object,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Error: Error,
        RegExp: RegExp, Boolean: Boolean, Map: Map, Set: Set,
        alert: function () {},
        getComputedStyle: function () { return { overflowY: 'visible' }; },
        document: {
            head: head,
            getElementById: function (id) { return nodo(id); },
            querySelector: function (sel) { return qs(sel); },
            querySelectorAll: function () { return []; },
            addEventListener: function () {},
            removeEventListener: function () {},
            createElement: function (tag) { return new NodoFalso(tag); },
            body: new NodoFalso('body'),
            documentElement: new NodoFalso('html')
        },
        electronAPI: {
            getRecursosStats: function () { return Promise.resolve(datos.recursos); },
            getAusentismoStats: function () { return Promise.resolve(datos.ausentismo); },
            getAccidentesStats: function () { return Promise.resolve(datos.accidentes); },
            getExamenesStats: function () { return Promise.resolve(datos.examenes); },
            getSaludSeguimientosStats: function () { return Promise.resolve(datos.seguimientos); },
            getRemisionesStats: function () { return Promise.resolve(datos.remisiones); },
            getIndicadoresSaludStats: function () { return Promise.resolve(datos.indicadores); }
        },
        KairSkeleton: { home: function () { return '<div class="skeleton"></div>'; } },
        localStorage: { getItem: function () { return 'EMPRESA DEMO'; }, setItem: function () {} },
        navigator: { userAgent: 'test' },
        currentCompany: 'EMPRESA DEMO',
        addEventListener: function () {},
        removeEventListener: function () {}
    };
    sandbox.window = sandbox;
    sandbox.window.currentCompany = 'EMPRESA DEMO';

    vm.createContext(sandbox);
    vm.runInContext(js, sandbox, { filename: 'gestion-salud-home.js' });

    return { sandbox: sandbox, nodos: nodos, nodo: nodo, container: container, head: head };
}

// Monta el home y devuelve las 3 cards del hero strip.
async function montar(js, datos, submodules) {
    const ent = crearEntorno(js, datos);
    const comp = new ent.sandbox.window.GestionSaludHome(ent.container, 'Gestión de la Salud', submodules || SUBMODULES, 'EMPRESA DEMO');
    const llamadas = [];
    comp.handleSubmoduleClick = function (nombre) { llamadas.push(nombre); };
    await comp.render();
    ent.comp = comp;
    ent.llamadas = llamadas;

    // layout > contentContainer > mainArea > health > [hero, card1, card2, card3]
    const layout = ent.container.children[0];
    const contentContainer = layout.children[1];
    const mainArea = contentContainer.children[0];
    const health = mainArea.children[0];
    ent.cards = health.children.slice(1);
    return ent;
}

// -- La corrida de checks (con el código que le pasen) -----------------------
async function correr(js, main, shell) {
    const rojos = [];
    let total = 0;
    function check(nombre, ok, extra) {
        total++;
        if (!ok) rojos.push(nombre + (extra ? ' → ' + extra : ''));
        return !!ok;
    }

    const jsSinComentarios = sinComentarios(js);

    // El CSS inyectado por el home (el scope es propio: .gestion-salud-home).
    const mCss = /style\.textContent = `([\s\S]*?)`;/.exec(js);
    const css = mCss ? mCss[1] : '';
    const cssLimpio = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const iV2 = cssLimpio.indexOf('.gestion-salud-home .kair-metric-card--v2');
    const cssV2 = iV2 >= 0 ? cssLimpio.slice(iV2) : '';

    /* ══════════ 1 · LA ANATOMÍA DE LAS CARDS ══════════ */
    check('Anatomía: el home inyecta su CSS en un <style>',
        css.indexOf('kair-metric-card--v2') >= 0);
    check('Anatomía: la card lleva la clase v2 (card dentro de card)',
        /kair-metric-card kair-metric-card--v2/.test(jsSinComentarios));
    check('Anatomía: la card tiene una INTERNA (kair-metric-inner)',
        /kair-metric-inner/.test(jsSinComentarios));
    check('Anatomía: el pie es un BOTON con data-kair-metric-link',
        /<button type="button" class="kair-metric-foot" data-kair-metric-link="/.test(jsSinComentarios));
    check('Anatomía: ya no hay barra de progreso en la card (la carga el badge)',
        /kair-progress/.test(jsSinComentarios) === false);
    check('Anatomía: el pie se arma FUERA de la interna',
        /\+ '<\/div>'\s*\n\s*\+ pie;/.test(jsSinComentarios));

    /* ══════════ 2 · LAS 3 CARDS CON DATOS ══════════ */
    const ent = await montar(js, DATOS(), SUBMODULES);
    const cards = ent.cards;

    check('UI: el hero strip pintó 3 tarjetas',
        cards.length === 3, String(cards.length));

    ORDEN.forEach(function (clave, i) {
        const card = cards[i];
        const esp = ESPERADO[clave];
        const markup = card ? card.innerHTML : '';

        check('UI: la card ' + clave + ' es la externa (card dentro de card)',
            card && String(card.className).indexOf('kair-metric-card--v2') >= 0);
        check('UI: la card ' + clave + ' tiene la interna con el rótulo "' + ROTULOS[clave] + '"',
            markup.indexOf('class="kair-metric-inner"') >= 0 &&
            markup.indexOf('>' + ROTULOS[clave] + '<') >= 0);
        check('UI: la card ' + clave + ' dice la verdad en el valor (' + esp.valor + ')',
            texto(markup).indexOf(esp.valor) >= 0, texto(markup).slice(0, 120));
        check('UI: la card ' + clave + ' dice la verdad en la bajada ("' + BAJADAS[clave] + '")',
            markup.indexOf(BAJADAS[clave]) >= 0);
        check('UI: el badge de ' + clave + ' dice "' + esp.badge + '"',
            markup.indexOf('>' + esp.badge + '</span>') >= 0, texto(markup).slice(0, 160));
        check('UI: el badge de ' + clave + ' usa la variante ' + esp.variant,
            markup.indexOf('kair-metric-badge--' + esp.variant) >= 0);
        check('UI: la card ' + clave + ' dibujó la curva (SVG nativo con viewBox)',
            markup.indexOf('<svg viewBox="0 0 200 34"') >= 0);
        check('UI: la curva de ' + clave + ' tiene la línea (hay datos)',
            markup.indexOf('<path') >= 0);
        check('UI: la curva de ' + clave + ' NO es la línea de puntos (hay datos)',
            markup.indexOf('kair-spark--empty') < 0);
        check('UI: el pie de ' + clave + ' queda FUERA de la interna',
            pieFueraDeLaInterna(markup));
        if (esp.pie === null) {
            check('UI: la card ' + clave + ' NO tiene pie (no hay submódulo destino)',
                markup.indexOf('kair-metric-foot') < 0);
        } else {
            check('UI: la card ' + clave + ' tiene pie con data-kair-metric-link',
                markup.indexOf('data-kair-metric-link="') >= 0);
        }
    });

    check('UI: la card SIN pie (Inducciones) reserva la banda del pie',
        String(cards[0].className).indexOf('kair-metric-card--sin-pie') >= 0 &&
        String(cards[1].className).indexOf('kair-metric-card--sin-pie') < 0 &&
        String(cards[2].className).indexOf('kair-metric-card--sin-pie') < 0);

    /* ══════════ 3 · EL PIE NAVEGA AL SUBMÓDULO QUE ES ══════════ */
    const pieEvaluacion = cards[1].querySelector('[data-kair-metric-link]');
    const pieAusentismo = cards[2].querySelector('[data-kair-metric-link]');
    check('Pie: el de Evaluaciones médicas existe', !!pieEvaluacion);
    check('Pie: el de Ausentismo existe', !!pieAusentismo);
    if (pieEvaluacion) {
        pieEvaluacion.click();
        check('Pie: el de Evaluaciones médicas navega a "3.1.4 Evaluaciones médicas"',
            ent.llamadas.length === 1 && ent.llamadas[0] === ESPERADO.examenes.pie,
            ent.llamadas.join(' | '));
    }
    if (pieAusentismo) {
        pieAusentismo.click();
        check('Pie: el de Ausentismo navega a "3.3.6 Medición del ausentismo por causa médica"',
            ent.llamadas.length === 2 && ent.llamadas[1] === ESPERADO.seguimientos.pie,
            ent.llamadas.join(' | '));
    }
    check('Pie: el pie de Inducciones NO navega (no hay submódulo)',
        ent.llamadas.length === 2, ent.llamadas.join(' | '));

    /* ══════════ 4 · EL DEFECTO DEL DENOMINADOR (Seguimientos) ══════════ */
    const adaptador = ent.comp._adaptarRespuestasSalud({
        recursos: DATOS().recursos,
        ausentismo: DATOS().ausentismo,
        accidentes: DATOS().accidentes,
        examenes: DATOS().examenes,
        seguimientos: DATOS().seguimientos,
        remisiones: DATOS().remisiones,
        indicadores: DATOS().indicadores
    });
    check('Defecto: el total de Seguimientos es el TOTAL de casos (abiertos + cerrados)',
        adaptador.seguimientos.total === 10, String(adaptador.seguimientos.total));
    check('Defecto: los pendientes de Seguimientos son los casos ABIERTOS',
        adaptador.seguimientos.pendientes === 7, String(adaptador.seguimientos.pendientes));
    check('Defecto: los completados de Seguimientos son los cerrados',
        adaptador.seguimientos.completados === 3, String(adaptador.seguimientos.completados));
    check('Defecto: el "% de cumplimiento" de Seguimientos no puede pasar de 100%',
        Math.round((adaptador.seguimientos.completados / adaptador.seguimientos.total) * 100) <= 100);
    check('Defecto: el adaptador ya no usa "totalAnio - realizadosAnio" para los pendientes',
        /pendientes:\s*segTotal/.test(jsSinComentarios) &&
        /Math\.max\(0,\s*segTotal\s*-\s*segHechos\)/.test(jsSinComentarios) === false);

    /* ══════════ 5 · LAS SERIES MENSUALES ══════════ */
    check('Series: el adaptador pasa la serie de exámenes',
        Array.isArray(adaptador.examenes.mensual) && adaptador.examenes.mensual.length === 12);
    check('Series: el adaptador pasa la serie de seguimientos',
        Array.isArray(adaptador.seguimientos.mensual) && adaptador.seguimientos.mensual.length === 12);
    check('Series: la serie de inducciones viene del backend',
        Array.isArray(adaptador.inducciones.mensual) && adaptador.inducciones.mensual.length === 12);

    const regExa = regionMain(main, "ipcMain.handle('get-examenes-stats'");
    const regSeg = regionMain(main, "ipcMain.handle('get-salud-seguimientos-stats'");
    check('Series: el handler de exámenes arma la serie de 12 meses',
        /new Array\(12\)\.fill\(0\)/.test(regExa) && /mensual\[fecha\.getMonth\(\)\]\+\+/.test(regExa));
    check('Series: el handler de exámenes DEVUELVE la serie que armó',
        /mensual:\s*mensual/.test(regExa));
    check('Series: el handler de exámenes devuelve la serie vacía en los 2 caminos sin datos (sin archivo y error)',
        (regExa.match(/mensual:\s*Array\(12\)\.fill\(0\)/g) || []).length === 2,
        String((regExa.match(/mensual:\s*Array\(12\)\.fill\(0\)/g) || []).length));
    check('Series: el handler de seguimientos arma la serie de 12 meses',
        /new Array\(12\)\.fill\(0\)/.test(regSeg) && /mensual\[idxMes\]\+\+/.test(regSeg));
    check('Series: el handler de seguimientos la devuelve',
        /mensual:\s*mensual/.test(regSeg));
    check('Series: el mes del seguimiento sale del TEXTO de la celda (no de la fecha de hoy)',
        /MONTH_NAMES_ES\.findIndex\(m => m === mesVal/.test(regSeg) &&
        /idxMes\s*=\s*new Date/.test(regSeg) === false);
    check('Series: el mes del seguimiento NO se saca con new Date()',
        !/idxMes\s*=\s*new Date/.test(regSeg));

    /* ══════════ 6 · EL ESCENARIO SIN DATOS ══════════ */
    const vacio = {
        recursos: { success: true, data: {} },
        ausentismo: { success: true, data: {} },
        accidentes: { success: true, data: {} },
        examenes: { success: true, data: { totalYear: 0, mesActual: 0 } },
        seguimientos: { success: true, data: { totalAnio: 0, realizadosAnio: 0 } },
        remisiones: { success: true, data: {} },
        indicadores: { success: true, data: {} }
    };
    const entVacio = await montar(js, vacio, SUBMODULES);
    check('Vacio: el hero strip pintó 3 tarjetas',
        entVacio.cards.length === 3, String(entVacio.cards.length));
    entVacio.cards.forEach(function (card, i) {
        const clave = ORDEN[i];
        const markup = card.innerHTML;
        check('Vacio: el badge de ' + clave + ' dice "Sin datos"',
            markup.indexOf('>Sin datos</span>') >= 0, texto(markup).slice(0, 120));
        check('Vacio: el badge de ' + clave + ' queda en gris (slate)',
            markup.indexOf('kair-metric-badge--slate') >= 0);
        check('Vacio: la curva de ' + clave + ' es la LÍNEA DE PUNTOS (sin dato NO es un 0)',
            markup.indexOf('kair-spark--empty') >= 0 &&
            markup.indexOf('stroke-dasharray="3 4"') >= 0 &&
            markup.indexOf('<path') < 0);
    });
    check('Vacio: sin datos NO hay pies que lleven a un submodulo sin sentido',
        entVacio.cards[0].innerHTML.indexOf('kair-metric-foot') < 0);

    /* ══════════ 7 · EL CSS ══════════ */
    check('CSS: el bloque v2 es scopeado al home de Salud',
        /\.gestion-salud-home \.kair-metric-card--v2/.test(cssLimpio));
    check('CSS: la EXTERNA usa el tono suave (var(--kair-soft))',
        /\.kair-metric-card--v2\s*\{[^}]*background:\s*var\(--kair-soft\)/.test(cssV2));
    check('CSS: la INTERNA usa la superficie clara (var(--kair-card))',
        /\.kair-metric-inner\s*\{[^}]*background:\s*var\(--kair-card\)/.test(cssV2));
    check('CSS: el badge tiene sus 4 variantes (ok / warning / danger / slate)',
        /\.kair-metric-badge\s*\{/.test(cssV2) &&
        /\.kair-metric-badge--warning/.test(cssV2) &&
        /\.kair-metric-badge--danger/.test(cssV2) &&
        /\.kair-metric-badge--slate/.test(cssV2));
    check('CSS: el pie va con borde de arriba (vive en la externa)',
        /\.kair-metric-foot\s*\{[^}]*border-top:\s*1px solid var\(--kair-line-soft\)/.test(cssV2));
    check('CSS: la curva es SVG nativo (width:100% + height:auto)',
        /\.kair-spark__svg\s*\{[^}]*width:\s*100%;[\s\S]{0,40}height:\s*auto/.test(cssV2));
    check('CSS: la banda del pie se reserva en las cards SIN pie (curvas alineadas)',
        /--ksg-foot-h:\s*42px/.test(cssV2) &&
        /\.kair-metric-card--sin-pie\s*\{[^}]*padding-bottom:\s*var\(--ksg-foot-h\)/.test(cssV2));
    check('CSS: el pie tiene foco visible (teclado)',
        /\.kair-metric-foot:focus-visible/.test(cssV2));
    check('CSS: el bloque v2 NO inventa colores (todo sale de tokens)',
        cssV2.length > 0 && /#[0-9a-fA-F]{3,8}/.test(cssV2) === false,
        (cssV2.match(/#[0-9a-fA-F]{3,8}/g) || []).join(' '));
    check('CSS: el texto del denominador sale del token (no de un gris fijo)',
        /var\(--kair-text-3\)/.test(jsSinComentarios) &&
        /color:#8791a1/.test(jsSinComentarios) === false);

    /* ══════════ 8 · LOS SELLOS DEL SHELL ══════════ */
    check('Shell: el home sube su sello (GESTION-SALUD-20261128-v2-cards)',
        /gestion-salud-home\.js\?v=GESTION-SALUD-20261128-v2-cards/.test(shell));
    check('Shell: el sello viejo (GESTION-SALUD-20260918-fix-home-cache) ya no esta',
        shell.indexOf('GESTION-SALUD-20260918-fix-home-cache') < 0);

    /* ══════════ 9 · LA INTEGRIDAD ══════════ */
    check('Integridad: el archivo compila',
        (function () {
            try { new vm.Script(js, { filename: 'gestion-salud-home.js' }); return true; }
            catch (e) { return false; }
        })());
    check('Integridad: la clase sigue exportándose igual',
        /window\.GestionSaludHome\s*=\s*GestionSaludHome/.test(js));
    check('Integridad: el home NO usa scrollIntoView (el scroll es del ancestro)',
        jsSinComentarios.indexOf('scrollIntoView') < 0);

    return { rojos: rojos, total: total };
}

// -- Las mordidas: el test tiene que CAER cuando se rompe el diseño ---------
function mutar(texto, viejo, nuevo, etiqueta) {
    const partes = texto.split(viejo);
    if (partes.length !== 2) {
        console.error('ABORTA [' + etiqueta + ']: el texto a mutar no aparece UNA vez (aparece ' + (partes.length - 1) + ')');
        process.exit(1);
    }
    return partes[0] + nuevo + partes[1];
}

const MORDIDAS = [
    {
        nombre: 'el badge deja de decir lo que falta',
        js: (js) => mutar(js,
            "badgeText: totalInducciones === 0 ? 'Sin datos' : (pendInducciones > 0 ? pendInducciones + ' pendientes' : 'Al día'),",
            "badgeText: '',",
            'mordida 1')
    },
    {
        nombre: 'el denominador de Seguimientos vuelve a ser solo el grupo de abiertos',
        js: (js) => mutar(js,
            '                total: segTotal + segHechos,',
            '                total: segTotal,',
            'mordida 2')
    },
    {
        nombre: 'la curva de exámenes se queda sin datos',
        js: (js) => mutar(js,
            '            series: examenes.mensual || [],',
            '            series: [],',
            'mordida 3')
    },
    {
        nombre: 'el pie se mete dentro de la interna',
        js: (js) => mutar(js,
            "            + '</div>'\n            + pie;",
            "            + pie\n            + '</div>';",
            'mordida 4')
    },
    {
        nombre: 'el CSS pierde la variante gris del badge (sin datos)',
        js: (js) => mutar(js,
            '.gestion-salud-home .kair-metric-badge--slate',
            '.gestion-salud-home .kair-metric-badge--gris',
            'mordida 5')
    },
    {
        nombre: 'el handler de exámenes deja de devolver la serie',
        main: (m) => mutar(m,
            '        mensual: mensual\n      };',
            '        mensual: []\n      };',
            'mordida 6')
    },
    {
        nombre: 'el mes del seguimiento se saca con new Date()',
        main: (m) => mutar(m,
            'const idxMes = mesVal ? MONTH_NAMES_ES.findIndex(m => m === mesVal || mesVal.startsWith(m)) : -1;',
            'const idxMes = new Date().getMonth();',
            'mordida 7')
    },
    {
        nombre: 'el pie de Evaluaciones médicas lleva al submódulo equivocado',
        js: (js) => mutar(js,
            "            linkKey: 'evaluacion'",
            "            linkKey: 'ausentismo'",
            'mordida 8')
    },
    {
        nombre: 'el adaptador tira la serie de exámenes',
        js: (js) => mutar(js,
            '                mensual: Array.isArray(exa.mensual) ? exa.mensual : []',
            '                mensual: []',
            'mordida 9')
    },
    {
        nombre: 'la card sin pie deja de reservar la banda (las curvas se descuadran)',
        js: (js) => mutar(js,
            "            + (pie ? '' : ' kair-metric-card--sin-pie');",
            "            + '';",
            'mordida 11')
    },
    {
        nombre: 'el sello del shell no sube',
        shell: (shell) => shell.split('GESTION-SALUD-20261128-v2-cards').join('GESTION-SALUD-20260918-fix-home-cache')
    }
];

// -- La corrida ---------------------------------------------------------------
(async function () {
    console.log('── 1 · el codigo real ─────────────────────────────────────────');
    const res = await correr(ORIGINAL.js, ORIGINAL.main, ORIGINAL.shell);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(r => console.log('   [FAIL] ' + r));
        process.exit(1);
    }
    console.log('   ' + (res.total - res.rojos.length) + '/' + res.total + ' checks OK');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0;
    for (const m of MORDIDAS) {
        const js = m.js ? m.js(ORIGINAL.js) : ORIGINAL.js;
        const main = m.main ? m.main(ORIGINAL.main) : ORIGINAL.main;
        const shell = m.shell ? m.shell(ORIGINAL.shell) : ORIGINAL.shell;
        const r = await correr(js, main, shell);
        if (r.rojos.length === 0) {
            console.log('   [FALLA] la mordida NO MUERDE: ' + m.nombre);
            mudas++;
        } else {
            console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
        }
    }
    if (mudas) {
        console.log('\n❌ ' + mudas + ' mordidas no muerden: el test no esta probando lo que dice');
        process.exit(1);
    }
    console.log('\n✅ Home de Gestión de la Salud: las 3 tarjetas son una card dentro de otra,');
    console.log('   el badge dice lo que falta y la curva cuenta los últimos 12 meses.');
})();
