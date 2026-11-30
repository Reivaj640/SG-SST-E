// test-gestion-humana-personal-cards-v2.js
// 📦1145 · El modulo "Gestion del Personal" pasa de las BARRAS de KPIs a las
// CARDS v2 (las mismas del Dashboard): el Dashboard del personal (3 cards),
// Vacaciones (4), Permisos y Estados (5) y Comunicacion (4).
//
// -- Por que este test existe --
// El owner cambio de decision en la 📦1142 (alli el modulo de personal se
// dejo con la barra vieja). Con esa decision, el modulo se veia de dos
// maneras: el Dashboard de ingreso con cards y las pantallas del trabajador
// con numeros planos. Ademas, estas pantallas tienen fechas que la barra no
// mostraba (la fecha de inicio de cada permiso, la de aprobacion de cada
// vacacion, la de publicacion de cada anuncio): con esas fechas se puede
// pintar una curva REAL de 12 meses en cada indicador.
//
// -- Lo que este test fija --
//   1. LAS CUATRO PANTALLAS PINTAN CARDS (no la barra vieja) y usan el MISMO
//      grid compartido del modulo.
//   2. LOS NUMEROS DE LA BARRA VIEJA SIGUEN A LA VISTA (no se pierde ninguno:
//      el valor de la card es el numero, el chip y la bajada son el desglose).
//   3. LAS CURVAS SON REALES: cada curva cuenta SU fecha (la del hecho), no
//      la de creacion. Una curva sin dato dibuja la linea de puntos, nunca un 0.
//   4. EL PIE LLEVA AL DATO DE LA MISMA PANTALLA: un tab (Vacaciones y
//      Comunicacion), un filtro (Permisos) o una vista hermana del modulo
//      (el Dashboard del personal).
//   5. EL GRID COMPARTIDO: 220px para que 5 cards quepan y el modificador
//      gh-cards--5 (5 en una fila, o 3 + 2, nunca 4 + 1 sola).
//   6. LA INTEGRIDAD: sin CJK, EOL LF, sellos al dia y todo compila.
//
// -- Por que hay mordidas --
// Un test que solo dice "no esta" no prueba nada. Las mordidas son mutaciones
// del codigo real que DEBEN hacer caer este test.
//
// Uso: node main/test-gestion-humana-personal-cards-v2.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.join(__dirname, '..');

function leer(rel) {
    const p = path.join(APP, rel);
    if (!fs.existsSync(p)) return '';
    return fs.readFileSync(p, 'utf8');
}

const ORIGINAL = {
    helper: leer('modules/gestion-humana/shared/kpi-cards.js'),
    css: leer('modules/gestion-humana/shared/kpi-cards.css'),
    db: leer('modules/gestion-humana/dashboard/index.js'),
    va: leer('modules/gestion-humana/vacaciones/index.js'),
    pe: leer('modules/gestion-humana/permisos/index.js'),
    cm: leer('modules/gestion-humana/comunicacion/index.js'),
    htmlVa: leer('modules/gestion-humana/vacaciones/index.html'),
    htmlPe: leer('modules/gestion-humana/permisos/index.html'),
    htmlCm: leer('modules/gestion-humana/comunicacion/index.html'),
    idx: leer('index.html')
};

// Mutar sin usar String.replace con $ (trampa del PROMPT.md).
function mutar(texto, antes, despues, etiqueta) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico [' + etiqueta + ']: aparece ' + (partes.length - 1) + ' veces');
    }
    return partes.join(despues);
}

function eolDe(txt) {
    if (!txt) return 'nada';
    const crlf = (txt.match(/\r\n/g) || []).length;
    const lf = (txt.match(/\n/g) || []).length;
    if (crlf === 0) return 'lf';
    if (crlf === lf) return 'crlf';
    return 'mixto';
}

function compila(src) {
    try { new vm.Script(src); return true; } catch (e) { return false; }
}

// -- Las fechas: relativas a hoy, para que caigan en la ventana de 12 meses --
function isoMes(offset, dia) {
    const d = new Date();
    const y = d.getFullYear(), m = d.getMonth() + offset;
    const yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12;
    return yy + '-' + ('0' + (mm + 1)).slice(-2) + '-' + ('0' + (dia || 15)).slice(-2);
}

// -- Las muestras -------------------------------------------------------------
// El indice de la serie va del 11 (el mes en curso) al 0 (hace 11 meses).
function VACACIONES() {
    return [
        // Pendiente: se pidio HACE 2 MESES.
        { id: 'v-1', estado: 'solicitada', fechaSolicitud: isoMes(-2), fechaInicio: isoMes(1), fechaFin: '', fechaAprobacion: '', clienteNotificado: false },
        // Pendiente: se pidio ESTE MES.
        { id: 'v-2', estado: 'solicitada', fechaSolicitud: isoMes(0), fechaInicio: isoMes(2), fechaFin: '', fechaAprobacion: '', clienteNotificado: false },
        // Aprobada hace 3 meses: se pidio hace 4 y NO se aviso al cliente.
        { id: 'v-3', estado: 'aprobada', fechaSolicitud: isoMes(-4), fechaInicio: isoMes(1), fechaFin: isoMes(5), fechaAprobacion: isoMes(-3), clienteNotificado: false },
        // Aprobada hace 5 meses: ya se aviso al cliente.
        { id: 'v-4', estado: 'aprobada', fechaSolicitud: isoMes(-6), fechaInicio: isoMes(-1), fechaFin: isoMes(3), fechaAprobacion: isoMes(-5), clienteNotificado: true },
        // Disfrutada: se pidio hace 8, se aprobo hace 7 y se-disfruto HACE 2 MESES.
        { id: 'v-5', estado: 'disfrutada', fechaSolicitud: isoMes(-8), fechaInicio: isoMes(-2), fechaFin: isoMes(2), fechaAprobacion: isoMes(-7), clienteNotificado: true }
    ];
}
function PERMISOS() {
    return [
        { id: 'p-1', tipo: 'incapacidad', estado: 'activo', fechaInicio: isoMes(-2), fechaFin: '' },
        { id: 'p-2', tipo: 'incapacidad', estado: 'activo', fechaInicio: isoMes(0), fechaFin: '' },
        { id: 'p-3', tipo: 'maternidad', estado: 'activo', fechaInicio: isoMes(-3), fechaFin: '' },
        { id: 'p-4', tipo: 'paternidad', estado: 'activo', fechaInicio: isoMes(-1), fechaFin: '' },
        { id: 'p-5', tipo: 'luto', estado: 'activo', fechaInicio: isoMes(-5), fechaFin: '' },
        { id: 'p-6', tipo: 'cita_medica', estado: 'activo', fechaInicio: isoMes(0), fechaFin: '' },
        // FINALIZADO: no cuenta en los KPIs (que cuentan los activos) pero SI
        // entra en la curva (que cuenta el historico de inicios).
        { id: 'p-7', tipo: 'incapacidad', estado: 'finalizado', fechaInicio: isoMes(-6), fechaFin: isoMes(-4) }
    ];
}
function ANUNCIOS() {
    return [
        { id: 'a-1', activo: true, tipo: 'info', fechaPublicacion: isoMes(-2) },
        { id: 'a-2', activo: true, tipo: 'urgente', fechaPublicacion: isoMes(0) },
        { id: 'a-3', activo: true, tipo: 'urgente', fechaPublicacion: isoMes(-1) },
        // INACTIVO: no cuenta en nada.
        { id: 'a-4', activo: false, tipo: 'urgente', fechaPublicacion: isoMes(0) }
    ];
}
function MENSAJES() {
    return [
        { id: 'm-1', remitenteId: 'RRHH', createdAt: isoMes(0) + 'T15:00:00.000Z' },
        { id: 'm-2', remitenteId: 'trab-1', createdAt: isoMes(-1) + 'T15:00:00.000Z' },
        { id: 'm-3', remitenteId: 'trab-2', createdAt: isoMes(-3) + 'T15:00:00.000Z' }
    ];
}
function PERSONALES() {
    return [
        { id: 'pe-1', estado: 'activo', fechaIngreso: isoMes(-1) },
        { id: 'pe-2', estado: 'activo', fechaIngreso: isoMes(-3) },
        { id: 'pe-3', estado: 'retirado', fechaIngreso: isoMes(-9), fechaRetiro: isoMes(-1) },
        { id: 'pe-4', estado: 'incapacitado', fechaIngreso: isoMes(-6) },
        { id: 'pe-5', estado: 'maternidad', fechaIngreso: isoMes(-5) },
        { id: 'pe-6', estado: 'vacaciones', fechaIngreso: isoMes(-7) }
    ];
}

// -- El DOM de mentira ---------------------------------------------------------
// Un nodo que sabe contar sus clics (para los pies) y sus scrolls (para el
// "bajar y marcar" de los pies).
function nodo(sel) {
    const o = {
        sel: sel, className: '', textContent: '', innerHTML: '', style: {}, children: [],
        _pies: [], _scrolls: 0, _clase: '',
        setAttribute: function () { },
        getAttribute: function () { return null; },
        appendChild: function (c) { this.children.push(c); },
        querySelector: function () { return null; },
        querySelectorAll: function (s) { return s === '.gh-metric__foot' ? this._pies : []; },
        scrollIntoView: function () { this._scrolls++; },
        classList: {
            add: function (c) { o._clase = c; },
            remove: function (c) { if (o._clase === c) o._clase = ''; }
        }
    };
    Object.defineProperty(o, 'innerHTML', {
        get: function () { return o._html || ''; },
        set: function (v) {
            o._html = String(v);
            o._pies = [];
            const re = /<button type="button" class="gh-metric__foot" data-gh-foot="([^"]+)">/g;
            let m;
            while ((m = re.exec(o._html)) !== null) {
                const clave = m[1];
                const listeners = [];
                o._pies.push({
                    clave: clave,
                    getAttribute: function (n) { return n === 'data-gh-foot' ? clave : null; },
                    addEventListener: function (t, fn) { if (t === 'click') listeners.push(fn); },
                    click: function () { listeners.forEach(function (fn) { fn(); }); }
                });
            }
        }
    });
    return o;
}

function contenedor(nodos) {
    return {
        _nodos: nodos,
        innerHTML: '', textContent: '', style: {}, children: [],
        querySelector: function (sel) { return this._nodos[sel] || null; },
        querySelectorAll: function () { return []; },
        appendChild: function (c) { this.children.push(c); },
        setAttribute: function () { }, getAttribute: function () { return null; }
    };
}

function sandboxBase(captura) {
    const s = {
        console: { log: function () { }, warn: function () { }, error: function () { } },
        // El temporizador nunca dispara: asi la marca del pie se puede mirar.
        setTimeout: function () { return 0; }, clearTimeout: function () { },
        document: {
            body: { style: {} },
            createElement: function () {
                return {
                    className: '', innerHTML: '', onclick: null, style: {},
                    setAttribute: function () { }, getAttribute: function () { return null; },
                    appendChild: function () { }
                };
            }
        },
        Promise: Promise, Math: Math, Date: Date, JSON: JSON, Number: Number, String: String,
        Array: Array, Object: Object, Boolean: Boolean, RegExp: RegExp, Error: Error,
        isNaN: isNaN, isFinite: isFinite, parseInt: parseInt, parseFloat: parseFloat,
        Map: Map, Set: Set, Intl: Intl,
        CustomEvent: function (t, o) { this.type = t; this.detail = o && o.detail; }
    };
    s.window = s;
    s.globalThis = s;
    s.dispatchEvent = function (e) {
        if (e && e.detail && e.detail.view) captura.vistas.push(e.detail.view);
        return true;
    };
    // La barra vieja: si alguna vista la usara, el test se entero.
    s.GHKPIBar = { render: function (bar, kpis) { captura.barra = kpis; } };
    return s;
}

// -- Las cuatro pantallas en un vm ---------------------------------------------
function pantallasEnVm(A) {
    const cap = { vistas: [], barra: null };
    const s = sandboxBase(cap);
    vm.createContext(s);
    vm.runInContext(A.helper, s, { filename: 'shared/kpi-cards.js' });
    vm.runInContext(A.db, s, { filename: 'dashboard/index.js' });
    vm.runInContext(A.va, s, { filename: 'vacaciones/index.js' });
    vm.runInContext(A.pe, s, { filename: 'permisos/index.js' });
    vm.runInContext(A.cm, s, { filename: 'comunicacion/index.js' });

    // -- El Dashboard del personal --
    const kpiDb = nodo('#db-kpi-bar');
    const contDb = contenedor({ '#db-kpi-bar': kpiDb });
    const db = new s.window.DashboardComponent(contDb, 'EMPRESA DEMO', 'Gestión del Personal', 'Dashboard', function () { });
    db.data.personales = PERSONALES();
    db.data.vacaciones = VACACIONES().slice(0, 3);
    db.data.permisos = [{ id: 'x-1', estado: 'activo' }];
    db.data.contrataciones = [];
    db._renderKpis();

    // -- Vacaciones --
    const kpiVa = nodo('#va-kpi-bar');
    const destinoVa = nodo('#va-table-wrap');
    const contVa = contenedor({
        '#va-kpi-bar': kpiVa, '#va-table-wrap': destinoVa, '#va-tabs': nodo('#va-tabs')
    });
    const va = new s.window.VacacionesComponent(contVa, 'EMPRESA DEMO', 'Gestión del Personal', 'Vacaciones', function () { });
    va.items = VACACIONES();
    va.trabajadores = [];
    va.sedes = [];
    va._renderKpiCards();
    // La tabla y los tabs se prueban aparte: aqui solo el contrato del pie.
    va._renderTable = function () { va._tablaPintada = true; };

    // -- Permisos --
    const kpiPe = nodo('#pe-kpi-bar');
    const destinoPe = nodo('#pe-cards');
    const contPe = contenedor({
        '#pe-kpi-bar': kpiPe, '#pe-cards': destinoPe,
        '#pe-filtro-tipo': nodo('#pe-filtro-tipo'), '#pe-filtro-estado': nodo('#pe-filtro-estado')
    });
    const pe = new s.window.PermisosComponent(contPe, 'EMPRESA DEMO', 'Gestión del Personal', 'Permisos', function () { });
    pe.items = PERMISOS();
    pe.trabajadores = [];
    pe._renderKpiCards();

    // -- Comunicacion --
    const kpiCm = nodo('#cm-kpi-bar');
    const destinoCm = nodo('#cm-content');
    const contCm = contenedor({
        '#cm-kpi-bar': kpiCm, '#cm-content': destinoCm,
        '#cm-count-anuncios': nodo('#cm-count-anuncios'), '#cm-count-mensajes': nodo('#cm-count-mensajes')
    });
    const cm = new s.window.ComunicacionComponent(contCm, 'EMPRESA DEMO', 'Gestión del Personal', 'Comunicación', function () { });
    cm.anuncios = ANUNCIOS();
    cm.mensajes = MENSAJES();
    cm._renderKpiCards();
    cm._renderContent = function () { cm._contenidoPintado = true; };

    return {
        cap: cap,
        db: db, kpiDb: kpiDb,
        va: va, kpiVa: kpiVa, destinoVa: destinoVa,
        pe: pe, kpiPe: kpiPe, destinoPe: destinoPe,
        cm: cm, kpiCm: kpiCm, destinoCm: destinoCm,
        cardsDb: db._cardsPersonal(db._computeKpis()),
        cardsVa: va._cardsVacaciones(),
        cardsPe: pe._cardsPermisos(),
        cardsCm: cm._cardsComunicacion()
    };
}

function rotulos(html) {
    return (html.match(/gh-metric__label">([^<]*)/g) || []).map(function (s) { return s.split('">')[1]; });
}
function chips(html) {
    return (html.match(/gh-metric__chip gh-metric__chip--[a-z]+">([^<]*)/g) || []).map(function (s) { return s.split('">')[1]; });
}

// ══════════════════════════════════════════════════════════════════════════
function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    let v = null;
    try {
        v = pantallasEnVm(A);
    } catch (e) {
        ok('1) las cuatro pantallas cargan', false, e.message);
        return { checks: checks, rojos: checks.filter(function (c) { return !c.c; }) };
    }
    const htmlDb = v.kpiDb.innerHTML;
    const htmlVa = v.kpiVa.innerHTML;
    const htmlPe = v.kpiPe.innerHTML;
    const htmlCm = v.kpiCm.innerHTML;

    /* ══ 1 · LAS CUATRO PANTALLAS PINTAN CARDS ══ */
    const nDb = (htmlDb.match(/<article class="gh-metric/g) || []).length;
    const nVa = (htmlVa.match(/<article class="gh-metric/g) || []).length;
    const nPe = (htmlPe.match(/<article class="gh-metric/g) || []).length;
    const nCm = (htmlCm.match(/<article class="gh-metric/g) || []).length;
    ok('1) el dashboard del personal pinta 3 CARDS (no la barra)',
        nDb === 3 && htmlDb.indexOf('gh-kpi-bar') < 0, nDb + ' cards');
    ok('1) vacaciones pinta 4 CARDS (no la barra)',
        nVa === 4 && htmlVa.indexOf('gh-kpi-bar') < 0, nVa + ' cards');
    ok('1) permisos pinta 5 CARDS (no la barra)',
        nPe === 5 && htmlPe.indexOf('gh-kpi-bar') < 0, nPe + ' cards');
    ok('1) comunicacion pinta 4 CARDS (no la barra)',
        nCm === 4 && htmlCm.indexOf('gh-kpi-bar') < 0, nCm + ' cards');
    ok('1) las cuatro usan la curva plana (viewBox 200x12)',
        (htmlDb.match(/viewBox="0 0 200 12"/g) || []).length === 3 &&
        (htmlVa.match(/viewBox="0 0 200 12"/g) || []).length === 4 &&
        (htmlPe.match(/viewBox="0 0 200 12"/g) || []).length === 5 &&
        (htmlCm.match(/viewBox="0 0 200 12"/g) || []).length === 4);
    ok('1) las cuatro usan el MISMO grid compartido del modulo',
        /id="va-kpi-bar" class="va-kpi-bar gh-cards"/.test(A.htmlVa) &&
        /id="pe-kpi-bar" class="pe-kpi-bar gh-cards gh-cards--5"/.test(A.htmlPe) &&
        /id="cm-kpi-bar" class="cm-kpi-bar gh-cards"/.test(A.htmlCm),
        'la clase vive en el HTML de cada vista');

    /* ══ 2 · LOS NÚMEROS DE LA BARRA VIEJA SIGUEN A LA VISTA ══ */
    const rDb = rotulos(htmlDb);
    ok('2) el dashboard cuenta la historia del trabajador',
        rDb.length === 3 && rDb[0] === 'Total personal' &&
        rDb[1] === 'Ausencias de hoy' && rDb[2] === 'Vacaciones registradas',
        rDb.join(' | '));
    const cDb = chips(htmlDb);
    ok('2) los 7 numeros de la barra vieja siguen a la vista (dashboard)',
        v.cardsDb[0].value === 6 && cDb[0] === '2 activos - 1 retirados' &&
        cDb[1] === '1 incapacitados - 1 maternidad' &&
        cDb[2] === '1 aprobadas' &&
        /1 en vacaciones - 1 permisos activos/.test(v.cardsDb[1].sub),
        cDb.join(' | ') + ' || ' + v.cardsDb[1].sub);
    const rVa = rotulos(htmlVa);
    ok('2) las 4 cards de vacaciones',
        rVa.length === 4 && rVa[0] === 'Pendientes' && rVa[1] === 'Aprobadas' &&
        rVa[2] === 'Disfrutadas' && rVa[3] === 'Por notificar a cliente',
        rVa.join(' | '));
    const vVa = v.cardsVa.map(function (c) { return c.value; });
    ok('2) los numeros de vacaciones',
        vVa[0] === 2 && vVa[1] === 2 && vVa[2] === 1 && vVa[3] === 1,
        JSON.stringify(vVa));
    const rPe = rotulos(htmlPe);
    ok('2) las 5 cards de permisos',
        rPe.length === 5 && rPe[0] === 'Permisos activos' && rPe[1] === 'Incapacidades' &&
        rPe[2] === 'Maternidad' && rPe[3] === 'Paternidad' && rPe[4] === 'Luto',
        rPe.join(' | '));
    const vPe = v.cardsPe.map(function (c) { return c.value; });
    ok('2) los numeros de permisos',
        vPe[0] === 6 && vPe[1] === 2 && vPe[2] === 1 && vPe[3] === 1 && vPe[4] === 1,
        JSON.stringify(vPe));
    const rCm = rotulos(htmlCm);
    ok('2) las 4 cards de comunicacion',
        rCm.length === 4 && rCm[0] === 'Anuncios activos' && rCm[1] === 'Urgentes' &&
        rCm[2] === 'Mensajes recibidos' && rCm[3] === 'Mensajes enviados',
        rCm.join(' | '));
    const vCm = v.cardsCm.map(function (c) { return c.value; });
    ok('2) los numeros de comunicacion',
        vCm[0] === 3 && vCm[1] === 2 && vCm[2] === 2 && vCm[3] === 1,
        JSON.stringify(vCm));

    /* ══ 3 · LAS CURVAS SON REALES ══ */
    // Vacaciones: la curva de "pendientes" cuenta cuando se PIDIO.
    ok('3) la curva de vacaciones cuenta la fecha de la SOLICITUD',
        v.cardsVa[0].serie[9] === 1 && v.cardsVa[0].serie[11] === 1,
        JSON.stringify(v.cardsVa[0].serie));
    ok('3) la curva de aprobadas cuenta la fecha de la APROBACION',
        v.cardsVa[1].serie[8] === 1 && v.cardsVa[1].serie[11] === 0,
        JSON.stringify(v.cardsVa[1].serie));
    ok('3) la curva de disfrutadas cuenta la fecha de INICIO',
        v.cardsVa[2].serie[9] === 1 && v.cardsVa[2].serie[11] === 0,
        JSON.stringify(v.cardsVa[2].serie));
    // Permisos: cada curva cuenta SU tipo (y el historico, no solo lo de hoy).
    ok('3) la curva de permisos cuenta la fecha de INICIO de cada tipo',
        v.cardsPe[0].serie[11] === 2 && v.cardsPe[1].serie[9] === 1 &&
        v.cardsPe[1].serie[11] === 1 && v.cardsPe[1].serie[5] === 1 &&
        v.cardsPe[2].serie[8] === 1 && v.cardsPe[3].serie[10] === 1 &&
        v.cardsPe[4].serie[6] === 1,
        JSON.stringify([v.cardsPe[0].serie, v.cardsPe[1].serie]));
    // Comunicacion: la de los anuncios por PUBLICACION, la de los mensajes por
    // cuando se mandaron.
    ok('3) la curva de anuncios cuenta la fecha de PUBLICACION',
        v.cardsCm[0].serie[9] === 1 && v.cardsCm[0].serie[11] === 1 &&
        v.cardsCm[1].serie[11] === 1 && v.cardsCm[1].serie[10] === 1,
        JSON.stringify(v.cardsCm[0].serie));
    ok('3) la curva de mensajes cuenta cuando se mandaron',
        v.cardsCm[2].serie[10] === 1 && v.cardsCm[3].serie[11] === 1,
        JSON.stringify([v.cardsCm[2].serie, v.cardsCm[3].serie]));
    // El dashboard: las altas por mes.
    ok('3) la curva del dashboard cuenta las ALTAS por mes',
        v.cardsDb[0].serie[10] === 1 && v.cardsDb[0].serie[11] === 0,
        JSON.stringify(v.cardsDb[0].serie));
    ok('3) la curva sin dato NO se inventa (la linea de puntos)',
        (htmlDb.match(/stroke-dasharray="3 4"/g) || []).length === 1 &&
        v.cardsDb[1].serie.length === 0,
        'la card de ausencias no tiene historial');
    ok('3) la curva NO se estira (sin preserveAspectRatio)',
        htmlDb.indexOf('preserveAspectRatio') < 0 && htmlVa.indexOf('preserveAspectRatio') < 0 &&
        htmlPe.indexOf('preserveAspectRatio') < 0 && htmlCm.indexOf('preserveAspectRatio') < 0);

    /* ══ 4 · EL PIE LLEVA AL DATO DE LA MISMA PANTALLA ══ */
    // Vacaciones: cada pie cambia el tab que le toca y baja a la tabla.
    const tabsVa = [];
    v.kpiVa.querySelectorAll('.gh-metric__foot').forEach(function (p) { p.click(); tabsVa.push(v.va.tab); });
    ok('4) el pie de vacaciones cambia el TAB y baja a la tabla',
        tabsVa.join(',') === 'solicitada,aprobada,disfrutada,aprobada' &&
        v.destinoVa._scrolls === 4 && v.destinoVa._clase === 'gh-destacado',
        'tabs: ' + tabsVa.join(','));
    // Permisos: cada pie deja la lista en el filtro que explica ese numero
    // (los MISMOS N que cuenta la card).
    const filtrosPe = [];
    v.kpiPe.querySelectorAll('.gh-metric__foot').forEach(function (p) {
        p.click();
        filtrosPe.push(v.pe.filtroTipo + '/' + v.pe.filtroEstado);
    });
    ok('4) el pie de permisos filtra la lista y baja a ella',
        filtrosPe.join(',') === 'all/activo,incapacidad/activo,maternidad/activo,paternidad/activo,luto/activo' &&
        v.destinoPe._scrolls === 5 && v.destinoPe._clase === 'gh-destacado',
        'filtros: ' + filtrosPe.join(','));
    // Comunicacion: cada pie cambia el tab y baja al contenido.
    const tabsCm = [];
    v.kpiCm.querySelectorAll('.gh-metric__foot').forEach(function (p) { p.click(); tabsCm.push(v.cm.tab); });
    ok('4) el pie de comunicacion cambia el TAB y baja al contenido',
        tabsCm.join(',') === 'anuncios,anuncios,mensajes,mensajes' &&
        v.destinoCm._scrolls === 4 && v.destinoCm._clase === 'gh-destacado',
        'tabs: ' + tabsCm.join(','));
    // El dashboard: el pie va a una VISTA hermana del modulo (el bus).
    v.kpiDb.querySelectorAll('.gh-metric__foot').forEach(function (p) { p.click(); });
    ok('4) el pie del dashboard abre las vistas hermanas del modulo',
        v.cap.vistas.indexOf('personal') >= 0 && v.cap.vistas.indexOf('permisos') >= 0 &&
        v.cap.vistas.indexOf('vacaciones') >= 0,
        v.cap.vistas.join(','));

    /* ══ 5 · EL GRID COMPARTIDO ══ */
    ok('5) el grid compartido baja a 220px (para que 5 cards quepan)',
        /\.gh-cards\s*\{[^}]*minmax\(220px,\s*1fr\)/.test(A.css) &&
        A.css.indexOf('minmax(240px') < 0,
        'shared/kpi-cards.css');
    ok('5) las 5 cards de permisos tienen su propio modificador',
        /\.gh-cards\.gh-cards--5/.test(A.css) &&
        /id="pe-kpi-bar" class="pe-kpi-bar gh-cards gh-cards--5"/.test(A.htmlPe) &&
        A.va.indexOf('GHKPIBar.render') < 0,
        'gh-cards--5');
    ok('5) el CSS compacto del modulo NO se toca',
        A.css.indexOf('.gh-cards .gh-metric.gh-metric--v2 .gh-metric__inner') >= 0,
        'la variante compacta sigue en el archivo compartido');

    /* ══ 6 · LA INTEGRIDAD ══ */
    const cjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/;
    ok('6) sin CJK, cirilico ni hangul en lo que se toco',
        !cjk.test(A.db) && !cjk.test(A.va) && !cjk.test(A.pe) && !cjk.test(A.cm) &&
        !cjk.test(A.helper) && !cjk.test(A.css));
    ok('6) el EOL de lo que se toco es LF puro',
        eolDe(A.db) === 'lf' && eolDe(A.va) === 'lf' && eolDe(A.pe) === 'lf' &&
        eolDe(A.cm) === 'lf' && eolDe(A.helper) === 'lf' && eolDe(A.css) === 'lf',
        eolDe(A.db) + '/' + eolDe(A.va) + '/' + eolDe(A.pe) + '/' + eolDe(A.cm) +
        '/' + eolDe(A.helper) + '/' + eolDe(A.css));
    ok('6) las 5 piezas compilan',
        compila(A.db) && compila(A.va) && compila(A.pe) && compila(A.cm) && compila(A.helper));
    ok('6) el index.html carga todo lo que cambio con el sello nuevo',
        /shared\/kpi-cards\.js\?v=GH-20261130-cards-v5/.test(A.idx) &&
        /shared\/kpi-cards\.css\?v=GH-20261130-cards-v5/.test(A.idx) &&
        /dashboard\/index\.js\?v=GH-20261130-cards-v5/.test(A.idx) &&
        /vacaciones\/index\.js\?v=GH-20261130-cards-v5/.test(A.idx) &&
        /permisos\/index\.js\?v=GH-20261130-cards-v5/.test(A.idx) &&
        /comunicacion\/index\.js\?v=GH-20261130-cards-v5/.test(A.idx));

    return {
        checks: checks,
        rojos: checks.filter(function (c) { return !c.c; }).map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
    };
}

// -- Las mordidas -------------------------------------------------------------
const MORDIDAS = [
    {
        nombre: 'el dashboard del personal vuelve a la BARRA',
        muta: function (A) {
            A.db = mutar(A.db,
                "    kpiBar.className = 'db-kpi-bar gh-cards';\n" +
                "    window.GHKpiCards.render(kpiBar, this._cardsPersonal(k), function (vista) {",
                "    kpiBar.className = 'db-kpi-bar';\n" +
                "    window.GHKPIBar.render(kpiBar, []);\n" +
                "    if (false) window.GHKpiCards.render(kpiBar, this._cardsPersonal(k), function (vista) {",
                'mordida 1');
        }
    },
    {
        nombre: 'la curva de vacaciones cuenta la fecha de inicio (no la de la solicitud)',
        muta: function (A) {
            A.va = mutar(A.va,
                "var pedidas = serie(items, function (x) { return x.fechaSolicitud; });",
                "var pedidas = serie(items, function (x) { return x.fechaInicio; });",
                'mordida 2');
        }
    },
    {
        nombre: 'el pie de vacaciones no cambia el tab',
        muta: function (A) {
            A.va = mutar(A.va,
                "  _irATab(tab) {\n    if (!tab) return;\n    this.tab = tab;",
                "  _irATab(tab) {\n    if (!tab) return;\n    this.tab = this.tab;",
                'mordida 3');
        }
    },
    {
        nombre: 'el pie de permisos no filtra la lista',
        muta: function (A) {
            A.pe = mutar(A.pe,
                "    this.filtroTipo = tipo || 'all';\n    this.filtroEstado = estado || 'all';",
                "    this.filtroTipo = 'all';\n    this.filtroEstado = 'all';",
                'mordida 4');
        }
    },
    {
        nombre: 'la curva de comunicacion cuenta otra fecha',
        muta: function (A) {
            A.cm = mutar(A.cm,
                "var publicados = window.GHKpiCards.serie12Meses(activos, function (a) { return a.fechaPublicacion; });",
                "var publicados = window.GHKpiCards.serie12Meses(activos, function (a) { return a.createdAt; });",
                'mordida 5');
        }
    },
    {
        nombre: 'el grid vuelve a 240px (las 5 cards no caben)',
        muta: function (A) {
            A.css = mutar(A.css,
                "minmax(220px, 1fr)",
                "minmax(240px, 1fr)",
                'mordida 6');
        }
    },
    {
        nombre: 'la card de ausencias se inventa una serie',
        muta: function (A) {
            A.db = mutar(A.db,
                "        // Sin serie: el estado de HOY no tiene historico guardado.\n        serie: [],",
                "        serie: [1, 2, 3],",
                'mordida 7');
        }
    },
    {
        nombre: 'los sellos no se bumpean',
        muta: function (A) {
            A.idx = mutar(A.idx,
                'modules/gestion-humana/vacaciones/index.js?v=GH-20261130-cards-v5',
                'modules/gestion-humana/vacaciones/index.js?v=GH-20261130-cards-v4',
                'mordida 8');
        }
    }
];

// -- La corrida ---------------------------------------------------------------
console.log('── 1 · el codigo real ─────────────────────────────────────────────');
const res = correr(ORIGINAL);
res.checks.forEach(function (c) {
    console.log((c.c ? 'OK  ' : 'FAIL') + '  ' + c.n + (c.e ? '  [' + c.e + ']' : ''));
});
if (res.rojos.length) {
    console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
    res.rojos.forEach(function (r) { console.log('   [FAIL] ' + r); });
    process.exit(1);
}
console.log('   ' + res.checks.length + '/' + res.checks.length + ' checks OK');

console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
let mudas = 0;
for (const m of MORDIDAS) {
    const A = Object.assign({}, ORIGINAL);
    let r = null, err = null;
    try {
        m.muta(A);
        r = correr(A);
    } catch (e) {
        err = e;
    }
    if (err) {
        if (String(err.message || '').indexOf('la mutacion no aplico') === 0) {
            console.log('   [MUDA] ' + m.nombre + '  ->  ' + err.message);
            mudas++;
        } else {
            console.log('   [ERROR] ' + m.nombre + '  ->  ' + err.message);
            mudas++;
        }
        continue;
    }
    if (r.rojos.length) {
        console.log('   [OK  ] ' + m.nombre + '  ->  ' + r.rojos.length + ' checks rojos');
    } else {
        console.log('   [MUDA] ' + m.nombre + '  ->  el test NO se caego');
        mudas++;
    }
}
if (mudas) {
    console.log('\n❌ ' + mudas + ' mordidas NO muerden');
    process.exit(1);
}
console.log('   ' + MORDIDAS.length + '/' + MORDIDAS.length + ' mordidas muerden');

console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
console.log('✅ El modulo "Gestion del Personal" muestra la historia del trabajador:');
console.log('   · 3 cards en el Dashboard, 4 en Vacaciones, 5 en Permisos, 4 en Comunicacion');
console.log('   · cada curva cuenta un dato REAL de los ultimos 12 meses');
console.log('   · el pie lleva al dato de la misma pantalla (tab, filtro o vista hermana)');
console.log('=======================================');
