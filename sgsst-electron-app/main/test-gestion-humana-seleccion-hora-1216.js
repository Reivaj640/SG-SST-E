// main/test-gestion-humana-seleccion-hora-1216.js
// 📦1216 · SELECCION: la hora opcional del hecho (la de la entrevista) al lado
// de la fecha en el modal "Registrar avance", guardada y visible en la linea
// de tiempo.
//
// -- Por que este test existe --
// El owner pidio (18-dic-2026) "en el modal, debemos adicionar la seleccion de
// la hora de la entrevista para que este alineada junto con la fecha del
// hecho". Este test fija:
//   1. El modal agrupa Fecha del hecho + Hora en una sola fila alineada y la
//      hora es un campo opcional con su propia rejilla de 15 minutos (49
//      horarios, de 06:00 a 18:00) y boton "Sin hora". Scrollear la rejilla
//      NO cierra el menu (la barra de desplazamiento se puede usar).
//   2. El rotulo de la hora habla de "la entrevista" cuando esa es la etapa
//      elegida; en las demas etapas es "Hora del hecho".
//   3. El puente valida la hora (HH:MM), la rechaza si es invalida (sin
//      escribir nada), la guarda en la etapa y en el evento, y la devuelve.
//   4. La linea de tiempo muestra la hora al lado de la fecha (y en el
//      tooltip del punto) solo cuando existe.
//   5. El esquema y la migracion agregan la columna hora a sel_eventos.
//
// -- Por que la base es REAL --
// La columna nueva vive en SQLite: un doble que "adivine" la consulta no
// probaria el ALTER ni el INSERT posicional. Se usa el SQLite de verdad.
//
// Uso: node main/test-gestion-humana-seleccion-hora-1216.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { DatabaseSync } = require('node:sqlite');
const { JSDOM } = require('jsdom');

const APP = path.join(__dirname, '..');

function leer(rel) {
    return fs.readFileSync(path.join(APP, rel), 'utf8');
}

const ORIGINAL = {
    bridge: leer('main/seleccion-seguimiento-bridge.js'),
    sel: leer('modules/gestion-humana/seleccion/index.js'),
    selCss: leer('modules/gestion-humana/seleccion/index.css'),
    schema: leer('main/gestion-humana-schema-sql.js')
};

// Mutar sin String.replace con $ (trampa del PROMPT.md). Normaliza a LF.
function mutar(texto, antes, despues) {
    const plano = String(texto).split('\r\n').join('\n');
    const partes = plano.split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' +
            String(antes).slice(0, 80));
    }
    return partes.join(despues);
}

// ═══════════════════════════════════════════════════════════════════
// LA BASE REAL (SQLite de verdad: el esquema del repo, no un doble)
// ═══════════════════════════════════════════════════════════════════

const ETAPAS_VACIAS = {
    memo: { estado: 'pendiente', fecha: null, resultado: null, nota: null },
    entrevista: { estado: 'pendiente', fecha: null, resultado: null, nota: null },
    pruebas: { estado: 'pendiente', fecha: null, resultado: null, nota: null },
    apto: { estado: 'pendiente', fecha: null, resultado: null, nota: null },
    examenes: { estado: 'pendiente', fecha: null, resultado: null, nota: null },
    contratacion: { estado: 'pendiente', fecha: null, resultado: null, nota: null }
};

function etapasCon(cambios) {
    const o = JSON.parse(JSON.stringify(ETAPAS_VACIAS));
    Object.keys(cambios).forEach(function (k) {
        o[k] = Object.assign({}, o[k], cambios[k]);
    });
    return o;
}

function cargarSchema(fuente) {
    const mod = { exports: {} };
    new Function('module', 'exports', fuente)(mod, mod.exports);
    return mod.exports;
}

function crearDb(fuente) {
    const db = new DatabaseSync(':memory:');
    const mod = cargarSchema(fuente);
    db.exec(mod.SCHEMA_SQL || '');
    (mod.MIGRATIONS_SQL || []).forEach(function (m) {
        try { db.exec(m); } catch (e) { /* la columna ya esta: el esquema la trae */ }
    });
    return db;
}

function crearAspirante(db, etapas) {
    db.prepare(
        'INSERT INTO sel_aspirantes (id, empresa_id, nombre, cedula, celular, correo, cargo, ' +
        'fecha_inicio, periodo, etapas, apto_estado, apto_puntaje, proximo_contacto, observacion, ' +
        'etiquetas, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
    ).run('sel_1', 'Aseplus', 'PRUEBA PRUEBA', '1001825304', '3216480746', 'prueba@prueba.com',
        'COLABORADOR', '2026-12-01', '2026-12', JSON.stringify(etapas || ETAPAS_VACIAS),
        'pendiente', null, null, null, '[]', '2026-12-01', '2026-12-01');
}

function contarEventos(db) {
    const r = db.prepare('SELECT COUNT(*) AS n FROM sel_eventos WHERE aspirante_id = ?').get('sel_1');
    return r.n;
}

function leerEtapa(db, etapa) {
    const r = db.prepare('SELECT etapas FROM sel_aspirantes WHERE id = ?').get('sel_1');
    return JSON.parse(r.etapas)[etapa];
}

function horaUltimoEvento(db, etapa) {
    try {
        const r = db.prepare(
            'SELECT hora FROM sel_eventos WHERE aspirante_id = ? AND etapa = ? ' +
            'ORDER BY rowid DESC LIMIT 1'
        ).get('sel_1', etapa);
        return r ? r.hora : undefined;
    } catch (e) {
        return undefined;
    }
}

function montarPuente(db, fuente) {
    const mod = { exports: {} };
    const sandbox = {
        module: mod, exports: mod.exports,
        require: function (id) { return require(id); },
        console: { log: function () { }, warn: function () { }, error: function () { } },
        __filename: 'seleccion-seguimiento-bridge.js',
        __dirname: path.join(APP, 'main'),
        process: process, Buffer: Buffer,
        setTimeout: setTimeout, clearTimeout: clearTimeout,
        Date: Date, JSON: JSON, Math: Math, String: String, Number: Number,
        Array: Array, Object: Object, Boolean: Boolean, RegExp: RegExp, Error: Error,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Map: Map, Set: Set
    };
    vm.createContext(sandbox);
    vm.runInContext(fuente, sandbox, { filename: 'seleccion-seguimiento-bridge.js' });
    const handlers = {};
    mod.exports.registerSeleccionSeguimientoHandlers.init({
        handle: function (canal, fn) { handlers[canal] = fn; }
    });
    mod.exports.registerSeleccionSeguimientoHandlers(
        { getPath: function () { return require('os').tmpdir(); } },
        {
            getDb: function () { return db; },
            validateSession: function () { return { ok: true, user: { id: 1, full_name: 'Javier' } }; }
        }
    );
    return {
        handlers: handlers,
        invoke: function (canal, payload) { return handlers[canal]({}, payload || {}); }
    };
}

// ═══════════════════════════════════════════════════════════════════
// LA VISTA (jsdom)
// ═══════════════════════════════════════════════════════════════════

function montarVista(A) {
    const dom = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
        { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
    const win = dom.window;
    const llamadas = { avance: 0, payload: null };
    win.electronAPI = {
        selGetSeguimiento: function () {
            return Promise.resolve({
                success: true,
                data: {
                    aspirantes: [], bajas: [], eventos: [], periodos: [], periodoActivo: 'todos',
                    kpis: { aspirantesMes: 0, pruebasPendientes: 0, examenesPorCoordinar: 0, contratados: 0 },
                    eventosResumen: { proximos7dias: 0, vencidos: 0 }, motivosBaja: [],
                    perfilesDisc: [], nivelesAncla: [], veredictosPrueba: []
                }
            });
        },
        selRegistrarAvance: function (payload) {
            llamadas.avance++;
            llamadas.payload = payload;
            return Promise.resolve({ success: true, data: { advertencias: [] } });
        }
    };
    win.GestionHumanaToast = {
        success: function () { }, error: function () { }, warning: function () { }, info: function () { }
    };
    win.fetch = function () { return Promise.reject(new Error('sin html')); };
    win.eval(A.sel);
    const comp = new win.SeleccionComponent(win.document.getElementById('raiz'),
        'Aseplus', 'Selección y Contratación', 'Selección', function () { });
    return { dom: dom, win: win, comp: comp, llamadas: llamadas };
}

function evento(etapa, estado, fecha, texto, hora, id) {
    return {
        id: id || 'ev_1', aspiranteId: 'sel_1', tipo: 'etapa', etapa: etapa,
        fecha: fecha || '2026-12-18', hora: hora === undefined ? null : hora,
        texto: texto || 'programado', fuente: 'manual',
        etapasEstado: estado === null ? null : estado, createdAt: '2026-12-17T00:00:00.000Z'
    };
}

// ═══════════════════════════════════════════════════════════════════
// LOS CHECKS
// ═══════════════════════════════════════════════════════════════════

async function correr(A) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · EL PUENTE: la hora viaja y se guarda ══ */
    const db = crearDb(A.schema);
    crearAspirante(db, etapasCon({ memo: { estado: 'realizado', fecha: '2026-12-01' } }));
    const puente = montarPuente(db, A.bridge);

    const prog = puente.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'programado', fecha: '2026-12-18', hora: '08:00'
    });
    ok('1) programar la entrevista CON hora se guarda',
        prog && prog.success === true, JSON.stringify(prog).slice(0, 140));
    ok('2) la etapa guarda la hora programada (08:00)',
        leerEtapa(db, 'entrevista').hora === '08:00', JSON.stringify(leerEtapa(db, 'entrevista')));
    ok('3) el evento guarda la hora en su columna',
        horaUltimoEvento(db, 'entrevista') === '08:00', horaUltimoEvento(db, 'entrevista'));

    const real = puente.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'realizado', fecha: '2026-12-18', hora: '09:30'
    });
    ok('4) el avance del MISMO dia con hora 09:30 se guarda',
        real && real.success === true, JSON.stringify(real).slice(0, 140));
    ok('5) la etapa realizada guarda la hora 09:30',
        leerEtapa(db, 'entrevista').hora === '09:30', JSON.stringify(leerEtapa(db, 'entrevista')));
    ok('6) el evento del avance guarda la hora 09:30',
        horaUltimoEvento(db, 'entrevista') === '09:30', horaUltimoEvento(db, 'entrevista'));

    const lista = puente.invoke('getSeleccionSeguimiento', {
        empresaId: 'Aseplus', incluirEventosDe: 'sel_1'
    });
    const fila = lista && lista.success && lista.data && (lista.data.aspirantes || []).filter(function (x) {
        return x.id === 'sel_1';
    })[0];
    ok('7) el listado devuelve la etapa con su hora',
        !!fila && !!fila.etapas && !!fila.etapas.entrevista &&
        fila.etapas.entrevista.hora === '09:30',
        fila && fila.etapas ? JSON.stringify(fila.etapas.entrevista) : 'sin fila');
    const eventosLista = (lista && lista.success && lista.data && lista.data.eventos) || [];
    ok('8) los eventos devuelven su hora (09:30)',
        eventosLista.some(function (e) { return e.hora === '09:30'; }),
        JSON.stringify(eventosLista.map(function (e) { return e.hora; })));

    /* ══ 2 · EL PUENTE: hora invalida se rechaza sin escribir nada ══ */
    const antesMal = contarEventos(db);
    const etapaAntesMal = leerEtapa(db, 'entrevista');
    const mal25 = puente.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'realizado', fecha: '2026-12-18', hora: '25:99'
    });
    ok('9) una hora 25:99 se rechaza con INVALID_INPUT',
        mal25 && mal25.success === false && mal25.error && mal25.error.code === 'INVALID_INPUT',
        JSON.stringify(mal25).slice(0, 140));
    ok('10) el rechazo no escribe ningun evento',
        contarEventos(db) === antesMal, contarEventos(db) + ' vs ' + antesMal);
    ok('11) el rechazo no cambia la etapa',
        JSON.stringify(leerEtapa(db, 'entrevista')) === JSON.stringify(etapaAntesMal),
        JSON.stringify(leerEtapa(db, 'entrevista')));
    const malCorta = puente.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'realizado', fecha: '2026-12-18', hora: '9:30'
    });
    ok('12) una hora sin dos cifras ("9:30") se rechaza',
        malCorta && malCorta.success === false && malCorta.error &&
        malCorta.error.code === 'INVALID_INPUT', JSON.stringify(malCorta).slice(0, 140));

    /* ══ 3 · SIN HORA: es opcional y la etapa conserva su forma de siempre ══ */
    const db2 = crearDb(A.schema);
    crearAspirante(db2, ETAPAS_VACIAS);
    const puente2 = montarPuente(db2, A.bridge);
    const sinHora = puente2.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'programado', fecha: '2026-12-18'
    });
    ok('13) un avance sin hora se guarda igual',
        sinHora && sinHora.success === true, JSON.stringify(sinHora).slice(0, 140));
    const etapaSin = leerEtapa(db2, 'entrevista');
    ok('14) sin hora, la etapa no guarda la propiedad hora',
        !Object.prototype.hasOwnProperty.call(etapaSin, 'hora'), JSON.stringify(etapaSin));
    ok('15) sin hora, el evento queda con la columna en NULL',
        horaUltimoEvento(db2, 'entrevista') === null, String(horaUltimoEvento(db2, 'entrevista')));
    const vacia = puente2.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'programado', fecha: '2026-12-18', hora: '   '
    });
    ok('16) una hora vacia se acepta como "sin hora"',
        vacia && vacia.success === true && horaUltimoEvento(db2, 'entrevista') === null,
        JSON.stringify(vacia).slice(0, 140));

    /* ══ 4 · ESQUEMA Y MIGRACION: la columna hora de sel_eventos ══ */
    const modSchema = cargarSchema(A.schema);
    const dbEsquema = new DatabaseSync(':memory:');
    dbEsquema.exec(modSchema.SCHEMA_SQL || '');
    const colsEsquema = dbEsquema.prepare('PRAGMA table_info(sel_eventos)').all()
        .map(function (c) { return c.name; });
    ok('17) el esquema base crea sel_eventos con la columna hora',
        colsEsquema.indexOf('hora') >= 0, colsEsquema.join(','));
    const migs = modSchema.MIGRATIONS_SQL || [];
    ok('18) las migraciones incluyen el ALTER que agrega hora',
        migs.some(function (m) { return /ALTER\s+TABLE\s+sel_eventos\s+ADD\s+COLUMN\s+hora\s+TEXT/i.test(m); }),
        migs.length + ' migraciones');
    const dbVieja = new DatabaseSync(':memory:');
    dbVieja.exec('CREATE TABLE sel_eventos (id TEXT PRIMARY KEY, aspirante_id TEXT, tipo TEXT, ' +
        'etapa TEXT, fecha TEXT, texto TEXT, fuente TEXT, created_at TEXT, etapas_estado TEXT);');
    let aplicoAlter = false;
    migs.forEach(function (m) {
        if (/ADD\s+COLUMN\s+hora/i.test(m)) {
            try { dbVieja.exec(m); aplicoAlter = true; } catch (e) { /* nada */ }
        }
    });
    const colsVieja = dbVieja.prepare('PRAGMA table_info(sel_eventos)').all()
        .map(function (c) { return c.name; });
    ok('19) la migracion agrega hora a una sel_eventos vieja',
        aplicoAlter && colsVieja.indexOf('hora') >= 0, colsVieja.join(','));
    let rowVieja = null;
    try {
        dbVieja.exec("INSERT INTO sel_eventos (id, aspirante_id, tipo, fecha, fuente, created_at) " +
            "VALUES ('e1', 'a1', 'alta', '2026-12-18', 'manual', 'x')");
        rowVieja = dbVieja.prepare("SELECT hora FROM sel_eventos WHERE id = 'e1'").get();
    } catch (e) {
        rowVieja = null;
    }
    ok('20) una fila vieja queda con hora NULL (sin romper el INSERT)',
        !!rowVieja && rowVieja.hora === null, JSON.stringify(rowVieja));

    /* ══ 5 · LA VISTA: la hora en el modal de avance ══ */
    const vista = montarVista(A);
    const comp = vista.comp;
    const doc = vista.win.document;
    const a = {
        id: 'sel_1', nombre: 'PRUEBA PRUEBA',
        etapas: etapasCon({ entrevista: { estado: 'programado', fecha: '2026-12-18' } }),
        etapaActual: 'entrevista',
        procesoCerrado: false
    };
    comp.aspirantes = [a];
    comp._eventos = [evento('entrevista', 'programado', '2026-12-18')];
    comp._hoyIso = function () { return '2026-12-17'; };
    comp._modalAvance('sel_1');

    const filaDom = doc.querySelector('.selg-av-fila');
    const fechaEl = doc.querySelector('#selg-av-fecha');
    const horaEl = doc.querySelector('#selg-av-hora');
    ok('21) el modal agrupa Fecha del hecho + Hora en una fila (.selg-av-fila)',
        !!filaDom && !!fechaEl && !!horaEl, 'fila=' + !!filaDom + ' fecha=' + !!fechaEl + ' hora=' + !!horaEl);
    ok('22) la fecha y la hora estan DENTRO de la misma fila',
        !!filaDom && !!fechaEl && !!horaEl &&
        fechaEl.closest('.selg-av-fila') === filaDom && horaEl.closest('.selg-av-fila') === filaDom, '');
    ok('23) la hora es un <input type="time"> oculto (fuente de verdad)',
        !!horaEl && horaEl.tagName === 'INPUT' && horaEl.type === 'time' &&
        String(horaEl.className).indexOf('selg-dd__native') >= 0,
        horaEl ? (horaEl.tagName + ' ' + horaEl.type + ' ' + horaEl.className) : 'sin hora');
    const rotulo = doc.querySelector('label[for="selg-av-hora"]');
    const selEtapa = doc.querySelector('#selg-av-etapa');
    ok('24) con Entrevista elegida el rotulo dice "Hora de la entrevista"',
        !!rotulo && String(rotulo.textContent).trim() === 'Hora de la entrevista',
        rotulo ? rotulo.textContent : 'sin rotulo');
    if (selEtapa) {
        selEtapa.value = 'pruebas';
        selEtapa.dispatchEvent(new vista.win.Event('change', { bubbles: true }));
        ok('25) al elegir otra etapa el rotulo pasa a "Hora del hecho"',
            !!rotulo && String(rotulo.textContent).trim() === 'Hora del hecho',
            rotulo ? rotulo.textContent : 'sin rotulo');
        selEtapa.value = 'entrevista';
        selEtapa.dispatchEvent(new vista.win.Event('change', { bubbles: true }));
        ok('26) al volver a Entrevista el rotulo recupera "Hora de la entrevista"',
            !!rotulo && String(rotulo.textContent).trim() === 'Hora de la entrevista',
            rotulo ? rotulo.textContent : 'sin rotulo');
    } else {
        ok('25) al elegir otra etapa el rotulo pasa a "Hora del hecho"', false, 'sin select de etapa');
        ok('26) al volver a Entrevista el rotulo recupera "Hora de la entrevista"', false, 'sin select de etapa');
    }

    const dd = doc.querySelector('.selg-dd--hora');
    ok('27) el campo de hora tiene su desplegable propio (.selg-dd--hora)',
        !!dd && !!dd.querySelector('.selg-dd__toggle') && !!dd.querySelector('.selg-dd__menu'), '');
    ok('28) sin hora el boton dice "Sin hora" (no "Seleccione...")',
        !!dd && dd.querySelector('.selg-dd__value') &&
        String(dd.querySelector('.selg-dd__value').textContent).trim() === 'Sin hora',
        dd && dd.querySelector('.selg-dd__value') ? dd.querySelector('.selg-dd__value').textContent : '');
    const slots = comp._buildTimeSlotsSelg();
    ok('29) los horarios son 49 pasos de 15 minutos, de 06:00 a 18:00',
        slots.length === 49 && slots[0] === '06:00' && slots[48] === '18:00' &&
        slots.every(function (s) { return /^([01]\d|2[0-3]):(00|15|30|45)$/.test(s); }),
        slots.length + ' · ' + slots[0] + '..' + slots[slots.length - 1]);
    ok('29b) solo se ofrecen horas de 6 am a 6 pm',
        slots.indexOf('05:45') < 0 && slots.indexOf('06:00') >= 0 &&
        slots.indexOf('18:00') >= 0 && slots.indexOf('18:15') < 0,
        slots.length + ' · ' + slots[0] + '..' + slots[slots.length - 1]);
    ok('30) "09:30" es uno de los horarios de la rejilla',
        slots.indexOf('09:30') >= 0, '');
    if (dd) {
        const toggle = dd.querySelector('.selg-dd__toggle');
        const menu = dd.querySelector('.selg-dd__menu');
        if (toggle) toggle.click();
        const opciones = menu ? menu.querySelectorAll('.selg-hora').length : 0;
        ok('31) al abrir la hora se pintan las 49 casillas',
            !!menu && menu.hidden === false && opciones === 49,
            'hidden=' + (menu ? menu.hidden : '?') + ' opciones=' + opciones);
        const btn0930 = menu
            ? menu.querySelector('[data-selg-accion="hora"][data-value="09:30"]') : null;
        if (btn0930) btn0930.click();
        ok('32) elegir 09:30 escribe el campo y el boton muestra 09:30',
            !!horaEl && horaEl.value === '09:30' && dd.querySelector('.selg-dd__value') &&
            String(dd.querySelector('.selg-dd__value').textContent).trim() === '09:30',
            'valor=' + (horaEl ? horaEl.value : '?') + ' boton=' +
            (dd.querySelector('.selg-dd__value') ? dd.querySelector('.selg-dd__value').textContent : '?'));
        ok('33) al elegir una hora el menu se cierra',
            !!menu && menu.hidden === true, 'hidden=' + (menu ? menu.hidden : '?'));
        if (toggle) toggle.click();
        const clear = menu ? menu.querySelector('[data-selg-accion="limpiar"]') : null;
        if (clear) clear.click();
        ok('34) "Sin hora" limpia el campo y el boton vuelve a decirlo',
            !!horaEl && horaEl.value === '' && dd.querySelector('.selg-dd__value') &&
            String(dd.querySelector('.selg-dd__value').textContent).trim() === 'Sin hora',
            'valor=' + (horaEl ? horaEl.value : '?'));
        if (horaEl) {
            horaEl.value = '09:37';
            horaEl.dispatchEvent(new vista.win.Event('change', { bubbles: true }));
        }
        if (toggle) toggle.click();
        const primero = menu ? menu.querySelector('.selg-hora') : null;
        ok('35) un valor fuera de la rejilla (09:37) sigue alcanzable al abrir',
            !!primero && primero.getAttribute('data-value') === '09:37',
            primero ? primero.getAttribute('data-value') : 'sin casillas');
        ok('36) al abrir con una hora elegida el menu queda abierto (centrar no lo cierra)',
            !!menu && menu.hidden === false, 'hidden=' + (menu ? menu.hidden : '?'));
        const gridHoras = menu ? menu.querySelector('.selg-horas') : null;
        if (gridHoras) gridHoras.dispatchEvent(new vista.win.Event('scroll'));
        ok('37) scrollear la rejilla de horas NO cierra el menu (la barra se puede usar)',
            !!menu && menu.hidden === false, 'hidden=' + (menu ? menu.hidden : '?'));
        doc.body.dispatchEvent(new vista.win.Event('scroll'));
        ok('38) scrollear la pagina (fuera del desplegable) si cierra el menu',
            !!menu && menu.hidden === true, 'hidden=' + (menu ? menu.hidden : '?'));
    } else {
        ['31) al abrir la hora se pintan las 49 casillas',
            '32) elegir 09:30 escribe el campo y el boton muestra 09:30',
            '33) al elegir una hora el menu se cierra',
            '34) "Sin hora" limpia el campo y el boton vuelve a decirlo',
            '35) un valor fuera de la rejilla (09:37) sigue alcanzable al abrir',
            '36) al abrir con una hora elegida el menu queda abierto (centrar no lo cierra)',
            '37) scrollear la rejilla de horas NO cierra el menu (la barra se puede usar)',
            '38) scrollear la pagina (fuera del desplegable) si cierra el menu'
        ].forEach(function (n) { ok(n, false, 'sin desplegable de hora'); });
    }

    /* ══ 6 · EL MODAL MANDA LA HORA AL PUENTE ══ */
    if (fechaEl) {
        fechaEl.value = '2026-12-18';
        fechaEl.dispatchEvent(new vista.win.Event('change', { bubbles: true }));
    }
    if (horaEl) {
        horaEl.value = '09:30';
        horaEl.dispatchEvent(new vista.win.Event('change', { bubbles: true }));
    }
    const boton = doc.querySelector('[data-action="save"]');
    if (boton) boton.click();
    await new Promise(function (r) { setTimeout(r, 30); });
    ok('39) al guardar, el modal manda la hora elegida al puente',
        vista.llamadas.avance === 1 && vista.llamadas.payload &&
        vista.llamadas.payload.hora === '09:30' &&
        vista.llamadas.payload.etapa === 'entrevista',
        JSON.stringify(vista.llamadas.payload));

    /* ══ 7 · LA LINEA DE TIEMPO: la hora junto a la fecha ══ */
    const evHora = evento('entrevista', 'realizado', '2026-12-18', 'REALIZADO', '09:30');
    const lineaHora = comp._timeline(a, [evHora]);
    const fechaSpan = (lineaHora.match(/<span class="selg-tl__date">([^<]*)<\/span>/) || [])[1] || '';
    ok('40) la fecha de la linea de tiempo muestra la hora al lado',
        fechaSpan.indexOf('09:30') >= 0 && fechaSpan.indexOf('· 09:30') >= 0, fechaSpan);
    ok('41) el tooltip del punto tambien lleva la hora',
        /title="[^"]*09:30/.test(lineaHora), lineaHora.slice(0, 220));
    const lineaSin = comp._timeline(a, [evento('entrevista', 'realizado', '2026-12-18', 'REALIZADO')]);
    const fechaSin = (lineaSin.match(/<span class="selg-tl__date">([^<]*)<\/span>/) || [])[1] || '';
    ok('42) sin hora, la fecha queda como siempre (sin separador)',
        fechaSin.indexOf('·') < 0, fechaSin);

    /* ══ 8 · EL CSS: la fila alineada y la rejilla de horas ══ */
    const css = String(A.selCss).replace(/\/\*[\s\S]*?\*\//g, ' ');
    const reglas = [];
    const re = /([^{}]+)\{([^{}]*)\}/g;
    let m;
    while ((m = re.exec(css))) {
        const sel = m[1].replace(/\s+/g, ' ').trim();
        if (sel) reglas.push({ sel: sel, cuerpo: m[2] });
    }
    const cuerpoDe = function (sel) {
        for (let i = 0; i < reglas.length; i++) {
            if (reglas[i].sel === sel) return reglas[i].cuerpo;
        }
        return null;
    };
    const filaCss = cuerpoDe('.selg-av-fila');
    ok('43) la fila fecha+hora es una grilla de dos columnas alineadas abajo',
        !!filaCss && /display:\s*grid/.test(filaCss) &&
        /grid-template-columns:\s*minmax\(0,\s*1\.35fr\)\s*minmax\(0,\s*1fr\)/.test(filaCss) &&
        /align-items:\s*end/.test(filaCss),
        filaCss ? filaCss.replace(/\s+/g, ' ').slice(0, 150) : 'no se encontro');
    const horaCss = cuerpoDe('.selg-horas');
    ok('44) las horas se pintan en una rejilla de 4 columnas con scroll',
        !!horaCss && /display:\s*grid/.test(horaCss) &&
        /grid-template-columns:\s*repeat\(4,\s*1fr\)/.test(horaCss) &&
        /overflow-y:\s*auto/.test(horaCss),
        horaCss ? horaCss.replace(/\s+/g, ' ').slice(0, 150) : 'no se encontro');
    const menuHoraCss = cuerpoDe('.selg-dd--hora .selg-dd__menu');
    ok('45) el menu de la hora tiene ancho propio (272 px) como el calendario',
        !!menuHoraCss && /width:\s*272px/.test(menuHoraCss) &&
        /min-width:\s*272px/.test(menuHoraCss) &&
        /max-width:\s*272px/.test(menuHoraCss),
        menuHoraCss ? menuHoraCss.replace(/\s+/g, ' ').slice(0, 150) : 'no se encontro');
    ok('46) en pantallas estrechas la fila se apila (una sola columna)',
        String(A.selCss).indexOf('.selg-av-fila { grid-template-columns: 1fr; gap: 0; }') >= 0, '');

    return { checks: checks, total: checks.length, rojos: checks.filter(function (c) { return !c.c; }) };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'el puente deja de validar el formato de la hora',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (!/^([01]\\d|2[0-3]):[0-5]\\d$/.test(s)) return null;",
                "  if (false) return null;");
        }
    },
    {
        nombre: 'el handler deja de rechazar una hora invalida',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    if (!hora) {\n" +
                "      return _err('INVALID_INPUT', 'La hora indicada no es válida (use HH:MM).');\n" +
                "    }",
                "");
        }
    },
    {
        nombre: 'el puente no guarda la hora en la etapa',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (h) etapas[etapa].hora = h;",
                "  if (false) etapas[etapa].hora = h;");
        }
    },
    {
        nombre: 'el puente no manda la hora al evento',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    (resultado || estado), 'manual', estado, h);",
                "    (resultado || estado), 'manual', estado);");
        }
    },
    {
        nombre: 'el handler no pasa la hora a _registrarAvance',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  var advertencias = _registrarAvance(a, p.etapa, p.estado, fecha, p.resultado, p.nota, hora, p.examenMedico);",
                "  var advertencias = _registrarAvance(a, p.etapa, p.estado, fecha, p.resultado, p.nota, null, p.examenMedico);");
        }
    },
    {
        nombre: 'los eventos no devuelven la hora',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "      hora: row.hora || null,",
                "      hora: null,");
        }
    },
    {
        nombre: 'la fila no devuelve la hora de la etapa',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "      if (etapas[e].hora) base[e].hora = etapas[e].hora;",
                "      if (false) base[e].hora = etapas[e].hora;");
        }
    },
    {
        nombre: 'el esquema base pierde la columna hora',
        muta: function (A) {
            A.schema = mutar(A.schema,
                "  hora TEXT,                   -- HH:MM opcional del hecho (p. ej. hora de la entrevista)\n",
                "");
        }
    },
    {
        nombre: 'la migracion deja de agregar la columna hora',
        muta: function (A) {
            A.schema = mutar(A.schema,
                "  \"ALTER TABLE sel_eventos ADD COLUMN hora TEXT;\"",
                "  \"SELECT 1;\"");
        }
    },
    {
        nombre: 'la rejilla de horarios pierde los cuartos de hora',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    for (var m = 0; m < 60; m += 15) {",
                "    for (var m = 0; m < 60; m += 30) {");
        }
    },
    {
        nombre: 'los horarios empiezan a las 00:00 (fuera de las 6 am)',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    for (var h = 6; h <= 18; h++) {",
                "    for (var h = 0; h <= 18; h++) {");
        }
    },
    {
        nombre: 'los horarios se pasan de las 6 pm',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        if (h === 18 && m !== 0) break;",
                "        if (false) break;");
        }
    },
    {
        nombre: 'scrollear la rejilla de horas vuelve a cerrar el menu',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      if (!dentro) self._cerrarTodosSelg();\n" +
                "    };\n" +
                "    document.addEventListener('scroll', this._selgDocScroll, true);",
                "      self._cerrarTodosSelg();\n" +
                "    };\n" +
                "    document.addEventListener('scroll', this._selgDocScroll, true);");
        }
    },
    {
        nombre: 'al elegir una hora el campo nativo no cambia',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        if (tipo === 'hora') {\n" +
                "          native.value = acc.getAttribute('data-value') || '';\n" +
                "        } else if (tipo === 'limpiar') {",
                "        if (tipo === 'hora') {\n" +
                "          native.value = '';\n" +
                "        } else if (tipo === 'limpiar') {");
        }
    },
    {
        nombre: 'la hora sale de la fila de la fecha (se desalinea)',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "          '<div class=\"selg-av-fila\">' +\n" +
                "            this._campoFecha('selg-av-fecha', 'Fecha del hecho', 'Seleccione...', this._hoyIso()) +\n" +
                "            this._campoHora('selg-av-hora', 'Hora de la entrevista', 'Sin hora', '') +\n" +
                "          '</div>' +",
                "          '<div class=\"selg-av-fila\">' +\n" +
                "            this._campoFecha('selg-av-fecha', 'Fecha del hecho', 'Seleccione...', this._hoyIso()) +\n" +
                "          '</div>' +\n" +
                "          this._campoHora('selg-av-hora', 'Hora de la entrevista', 'Sin hora', '') +");
        }
    },
    {
        nombre: 'el rotulo de la hora no habla de la entrevista',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        rotuloHora.textContent = nativoEtapa.value === 'entrevista'\n" +
                "          ? 'Hora de la entrevista' : 'Hora del hecho';",
                "        rotuloHora.textContent = 'Hora del hecho';");
        }
    },
    {
        nombre: 'el modal no manda la hora elegida al guardar',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      self._avanzar(id, etapa, estado, fecha, resultado || null, nota || null, hora || null,\n" +
                "        examenMedico || null);",
                "      self._avanzar(id, etapa, estado, fecha, resultado || null, nota || null, null,\n" +
                "        examenMedico || null);");
        }
    },
    {
        nombre: 'la vista no manda la hora al puente',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      // 📦1216 · La hora opcional del hecho (p. ej. la de la entrevista).\n" +
                "      hora: hora || null,\n",
                "");
        }
    },
    {
        nombre: 'la hora desaparece de la fecha en la linea de tiempo',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "          self._escHtml(self._fechaCorta(ev.fecha) + (ev.hora ? ' · ' + ev.hora : '')) +",
                "          self._escHtml(self._fechaCorta(ev.fecha)) +");
        }
    },
    {
        nombre: 'la fila fecha+hora deja de ser una grilla',
        muta: function (A) {
            A.selCss = mutar(A.selCss,
                ".selg-av-fila {\n  display: grid;\n  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);",
                ".selg-av-fila {\n  display: block;\n  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);");
        }
    },
    {
        nombre: 'la rejilla de horas pierde sus 4 columnas',
        muta: function (A) {
            A.selCss = mutar(A.selCss,
                ".selg-horas {\n  display: grid;\n  grid-template-columns: repeat(4, 1fr);",
                ".selg-horas {\n  display: grid;\n  grid-template-columns: 1fr 1fr;");
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1216 · Selección: la hora opcional junto a la fecha del hecho ═══\n');

    console.log('── 1 · los checks con el codigo real ─────────────────────────────');
    const res = await correr(ORIGINAL);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(function (r) { console.log('   [FALL] ' + r.n + '  ' + r.e); });
        process.exit(1);
    }
    console.log('   ' + res.total + '/' + res.total + ' checks OK');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0;
    let vacias = 0;
    for (const m of MORDIDAS) {
        const A = Object.assign({}, ORIGINAL);
        let r;
        try {
            m.muta(A);
            r = await correr(A);
        } catch (e) {
            vacias++;
            console.log('   [FALLA] ' + m.nombre + ' → mutante VACIO (' + String(e.message).slice(0, 80) + ')');
            continue;
        }
        if (r.rojos.length > 0) {
            console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
            mudas++;
        } else {
            vacias++;
            console.log('   [FALLA] ' + m.nombre + ' → el test NO se cayo: la mordida no muerde');
        }
    }

    console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
    console.log('   ' + res.total + '/' + res.total + ' checks | ' + MORDIDAS.length +
        ' mordidas | ' + mudas + ' muerden | ' + vacias + ' vacias');
    if (vacias > 0) {
        console.log('\n❌ hay mordidas que no muerden: el test no esta probando lo que dice');
        process.exit(1);
    }
    console.log('\n✅ La hora opcional del hecho quedo alineada con la fecha en el modal:');
    console.log('   · rejilla propia de 15 minutos (49 horarios, 06:00 a 18:00) y boton "Sin hora"');
    console.log('   · scrollear la rejilla de horas NO cierra el menu (la barra se usa normal)');
    console.log('   · rotulo "Hora de la entrevista" en Entrevista; "Hora del hecho" en las demas');
    console.log('   · el puente la valida, la guarda en la etapa y en el evento, y la devuelve');
    console.log('   · la linea de tiempo la muestra al lado de la fecha solo cuando existe');
})();
