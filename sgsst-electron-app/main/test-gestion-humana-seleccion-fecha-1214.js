// main/test-gestion-humana-seleccion-fecha-1214.js
// 📦1214 · SELECCIÓN: un avance no puede ser anterior a la fecha programada.
//
// -- Por que este test existe --
// El owner (17-dic-2026) vio en el expediente que una entrevista PROGRAMADA
// para el 18/12 tenia un avance REALIZADO con fecha 17/12: la linea de tiempo
// decia que ya se habia hecho algo que apenas estaba agendado. Pidio que la
// app NO permitiera grabar un avance con una fecha anterior a la programada.
// Este test fija:
//   1. El puente BLOQUEA un "realizado" (y un "en curso") anterior a la fecha
//      programada de esa etapa, y no escribe NI el evento NI la fila.
//   2. La MISMA fecha y las posteriores si se permiten.
//   3. "programado" (la reprogramacion) y "pendiente" pueden llevar cualquier fecha.
//   4. La fecha programada sale del ULTIMO evento "programado" de la etapa (la
//      bitacora es append-only) y sobrevive a que la etapa avance a "realizado".
//   5. La vista avisa ANTES de guardar y no deja guardar.
//
// -- Por que la base es REAL --
// La consulta que busca la fecha programada (el ULTIMO evento "programado" de
// la etapa) se ejecuta contra el SQLite de verdad, con el esquema del repo:
// un doble que "adivine" la consulta no probaria el ORDER BY ni el rowid.
//
// Uso: node main/test-gestion-humana-seleccion-fecha-1214.js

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
    selHtml: leer('modules/gestion-humana/seleccion/index.html'),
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

// node:sqlite tiene la misma API que better-sqlite3 (prepare -> get/all/run
// con argumentos sueltos), asi que el puente habla con ella sin adaptadores.
function crearDb() {
    const db = new DatabaseSync(':memory:');
    const mod = { exports: {} };
    new Function('module', 'exports', ORIGINAL.schema)(mod, mod.exports);
    db.exec(mod.exports.SCHEMA_SQL || '');
    (mod.exports.MIGRATIONS_SQL || []).forEach(function (m) {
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

function contarEventos(db, etapa) {
    const r = db.prepare(
        'SELECT COUNT(*) AS n FROM sel_eventos WHERE aspirante_id = ?' +
        (etapa ? ' AND etapa = ?' : '')
    ).get('sel_1', ...(etapa ? [etapa] : []));
    return r.n;
}

function leerEtapa(db, etapa) {
    const r = db.prepare('SELECT etapas FROM sel_aspirantes WHERE id = ?').get('sel_1');
    return JSON.parse(r.etapas)[etapa];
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
    const llamadas = { avance: 0 };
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
        selRegistrarAvance: function () {
            llamadas.avance++;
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

function evento(etapa, estado, fecha, texto, id) {
    return {
        id: id || 'ev_1', aspiranteId: 'sel_1', tipo: 'etapa', etapa: etapa,
        fecha: fecha || '2026-12-18', texto: texto || 'programado', fuente: 'manual',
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

    /* ══ 1 · EL PUENTE: el caso del owner (entrevista del 18, avance del 17) ══ */
    const db = crearDb();
    crearAspirante(db, etapasCon({
        memo: { estado: 'realizado', fecha: '2026-12-01' }
    }));
    const puente = montarPuente(db, A.bridge);

    const prog = puente.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'programado', fecha: '2026-12-18'
    });
    ok('1) programar la entrevista para el 18 SI se guarda', prog && prog.success === true,
        JSON.stringify(prog).slice(0, 140));
    ok('2) el evento "programado" queda escrito',
        contarEventos(db, 'entrevista') === 1, contarEventos(db, 'entrevista'));

    const antes = contarEventos(db);
    const temprano = puente.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'realizado', fecha: '2026-12-17'
    });
    ok('3) el avance del 17 (antes del 18 programado) queda BLOQUEADO',
        temprano && temprano.success === false, JSON.stringify(temprano).slice(0, 140));
    ok('4) el bloqueo dice que la fecha es anterior a la programada',
        temprano && temprano.error && temprano.error.code === 'FECHA_ANTERIOR',
        temprano && temprano.error ? temprano.error.code : 'sin error');
    ok('5) el mensaje del bloqueo nombra la etapa y las dos fechas',
        temprano && temprano.error &&
        String(temprano.error.message).indexOf('18/12/2026') >= 0 &&
        String(temprano.error.message).indexOf('17/12/2026') >= 0 &&
        String(temprano.error.message).indexOf('Entrevista') >= 0,
        temprano && temprano.error ? temprano.error.message : 'sin mensaje');
    ok('6) el bloqueo NO escribe el evento', contarEventos(db) === antes,
        contarEventos(db) + ' vs ' + antes);
    const etapaTras = leerEtapa(db, 'entrevista');
    ok('7) el bloqueo NO cambia la etapa (sigue programada)',
        etapaTras && etapaTras.estado === 'programado' && etapaTras.fecha === '2026-12-18',
        JSON.stringify(etapaTras));

    const mismoDia = puente.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'realizado', fecha: '2026-12-18'
    });
    ok('8) el avance del MISMO dia que el programado SI se guarda',
        mismoDia && mismoDia.success === true, JSON.stringify(mismoDia).slice(0, 140));

    const despues = puente.invoke('registrarAvance', {
        // 📦1217 · Pruebas cerrada pide el resultado de la prueba.
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-19', resultado: 'PASA'
    });
    ok('9) una etapa SIN programar no se bloquea', despues && despues.success === true,
        JSON.stringify(despues).slice(0, 140));

    /* ══ 2 · la fecha programada manda la ULTIMA (la reprogramacion) ══ */
    const db2 = crearDb();
    crearAspirante(db2, ETAPAS_VACIAS);
    const puente2 = montarPuente(db2, A.bridge);
    puente2.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'programado', fecha: '2026-12-20'
    });
    puente2.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'programado', fecha: '2026-12-15'
    });
    // La etapa avanza: la fila ya no dice "programado", asi que la fecha
    // programada sale de la BITACORA (el ultimo evento "programado").
    puente2.invoke('registrarAvance', {
        // 📦1217 · Pruebas cerrada pide el resultado de la prueba.
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-15', resultado: 'PASA'
    });
    const trasReprogramar = puente2.invoke('registrarAvance', {
        // 📦1217 · Pruebas cerrada pide el resultado de la prueba.
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-16', resultado: 'PASA'
    });
    ok('10) reprogramada la etapa al 15, el avance del 16 SI se guarda',
        trasReprogramar && trasReprogramar.success === true,
        JSON.stringify(trasReprogramar).slice(0, 140));
    const antesDel15 = puente2.invoke('registrarAvance', {
        // 📦1217 · Pruebas cerrada pide el resultado de la prueba.
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-14', resultado: 'PASA'
    });
    ok('11) con la etapa reprogramada al 15, el avance del 14 queda BLOQUEADO',
        antesDel15 && antesDel15.success === false, JSON.stringify(antesDel15).slice(0, 140));

    /* ══ 3 · la fecha programada sobrevive a que la etapa avance ══ */
    const db3 = crearDb();
    crearAspirante(db3, ETAPAS_VACIAS);
    const puente3 = montarPuente(db3, A.bridge);
    puente3.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'programado', fecha: '2026-12-18'
    });
    puente3.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'realizado', fecha: '2026-12-18'
    });
    const viejo = puente3.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'realizado', fecha: '2026-12-17'
    });
    ok('12) aunque la etapa ya avanzo, el avance del 17 sigue BLOQUEADO',
        viejo && viejo.success === false, JSON.stringify(viejo).slice(0, 140));

    /* ══ 4 · "en curso" tambien se bloquea; "pendiente" no ══ */
    const db4 = crearDb();
    crearAspirante(db4, ETAPAS_VACIAS);
    const puente4 = montarPuente(db4, A.bridge);
    puente4.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'programado', fecha: '2026-12-18'
    });
    const enCurso = puente4.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'en_curso', fecha: '2026-12-17'
    });
    ok('13) un "en curso" anterior a la fecha programada queda BLOQUEADO',
        enCurso && enCurso.success === false, JSON.stringify(enCurso).slice(0, 140));
    const pendiente = puente4.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'pendiente', fecha: '2026-12-17'
    });
    ok('14) un "pendiente" no se bloquea (no afirma ningun hecho)',
        pendiente && pendiente.success === true, JSON.stringify(pendiente).slice(0, 140));
    const reprograma = puente4.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'programado', fecha: '2026-12-10'
    });
    ok('15) reprogramar la etapa mas temprano SI se permite',
        reprograma && reprograma.success === true, JSON.stringify(reprograma).slice(0, 140));

    /* ══ 5 · LA VISTA: el conflicto y el aviso ══ */
    const vista = montarVista(A);
    const comp = vista.comp;
    const a = {
        id: 'sel_1',
        etapas: etapasCon({ entrevista: { estado: 'programado', fecha: '2026-12-18' } }),
        etapaActual: 'entrevista',
        procesoCerrado: false
    };
    comp.aspirantes = [a];
    comp._eventos = [evento('entrevista', 'programado', '2026-12-18')];

    const choca = comp._conflictoFechaProgramada(a, 'entrevista', 'realizado', '2026-12-17');
    ok('16) la vista detecta el conflicto (17 antes del 18)',
        !!choca && choca.fecha === '2026-12-17' && choca.fechaProgramada === '2026-12-18',
        JSON.stringify(choca));
    ok('17) el mensaje de la vista nombra la etapa y las dos fechas',
        !!choca && String(choca.mensaje).indexOf('Entrevista') >= 0 &&
        String(choca.mensaje).indexOf('18/12/2026') >= 0 &&
        String(choca.mensaje).indexOf('17/12/2026') >= 0,
        choca ? choca.mensaje : 'sin mensaje');
    ok('18) la vista NO marca conflicto el mismo dia',
        comp._conflictoFechaProgramada(a, 'entrevista', 'realizado', '2026-12-18') === null, '');
    ok('19) la vista NO marca conflicto un dia despues',
        comp._conflictoFechaProgramada(a, 'entrevista', 'realizado', '2026-12-19') === null, '');
    ok('20) la vista NO marca conflicto en otra etapa',
        comp._conflictoFechaProgramada(a, 'pruebas', 'realizado', '2026-12-17') === null, '');
    ok('21) la vista NO marca conflicto al programar (es la reprogramacion)',
        comp._conflictoFechaProgramada(a, 'entrevista', 'programado', '2026-12-17') === null, '');

    // La fecha programada se busca tambien en la bitacora cuando la etapa avanzo.
    const b = { id: 'sel_1', etapas: etapasCon({ entrevista: { estado: 'realizado', fecha: '2026-12-18' } }) };
    comp._eventos = [evento('entrevista', 'programado', '2026-12-18', 'programado', 'ev_9')];
    ok('22) la vista usa el ultimo evento "programado" cuando la etapa avanzo',
        !!comp._conflictoFechaProgramada(b, 'entrevista', 'realizado', '2026-12-17'),
        JSON.stringify(comp._conflictoFechaProgramada(b, 'entrevista', 'realizado', '2026-12-17')));

    /* ══ 6 · EL MODAL: avisa antes y no deja guardar ══ */
    const vista2 = montarVista(A);
    const comp2 = vista2.comp;
    const a2 = {
        id: 'sel_1',
        etapas: etapasCon({ entrevista: { estado: 'programado', fecha: '2026-12-18' } }),
        etapaActual: 'entrevista',
        procesoCerrado: false
    };
    comp2.aspirantes = [a2];
    comp2._eventos = [evento('entrevista', 'programado', '2026-12-18')];
    // La fecha por defecto del modal es la de HOY: se fija para que el test no
    // dependa del dia en que se corre (el 18 el aviso ya no aparecia al abrir).
    comp2._hoyIso = function () { return '2026-12-17'; };
    comp2._modalAvance('sel_1');
    const doc = vista2.win.document;
    const aviso = doc.querySelector('#selg-aviso');
    ok('23) el modal abre con el aviso del bloqueo visible',
        aviso && aviso.hidden === false && String(aviso.textContent).indexOf('18/12/2026') >= 0,
        aviso ? String(aviso.textContent).slice(0, 120) : 'sin aviso');
    ok('24) el aviso del bloqueo es el rojo (no la advertencia ambar)',
        aviso && String(aviso.className).indexOf('selg-aviso--error') >= 0,
        aviso ? aviso.className : 'sin aviso');
    const fechaInput = doc.querySelector('#selg-av-fecha');
    ok('25) el modal tiene el campo de fecha', !!fechaInput, '');
    if (fechaInput) {
        fechaInput.value = '2026-12-17';
        fechaInput.dispatchEvent(new vista2.win.Event('change', { bubbles: true }));
        const aviso2 = doc.querySelector('#selg-aviso');
        ok('26) al elegir la fecha anterior el aviso se actualiza',
            aviso2 && aviso2.hidden === false &&
            String(aviso2.textContent).indexOf('17/12/2026') >= 0,
            aviso2 ? String(aviso2.textContent).slice(0, 120) : 'sin aviso');
        const boton = doc.querySelector('[data-action="save"]');
        if (boton) boton.click();
        await new Promise(function (r) { setTimeout(r, 30); });
        ok('27) el modal NO deja guardar el avance anterior',
            vista2.llamadas.avance === 0, vista2.llamadas.avance + ' llamadas al puente');
    }

    /* ══ 7 · el tooltip del punto de la linea de tiempo ══ */
    const linea = comp._timeline(a, [evento('entrevista', 'programado', '2026-12-18')]);
    ok('28) el punto "programado" explica que es una fecha agendada',
        linea.indexOf('Programado (agendado') >= 0, linea.slice(0, 220));
    const lineaReal = comp._timeline(a, [evento('entrevista', 'realizado', '2026-12-18', 'REALIZADO')]);
    ok('29) el punto "realizado" dice Realizado',
        lineaReal.indexOf('title="Realizado') >= 0, lineaReal.slice(0, 220));

    return { checks: checks, total: checks.length, rojos: checks.filter(function (c) { return !c.c; }) };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'el puente deja de bloquear',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  var bloqueo = _bloqueoFechaProgramada(a, p.etapa, p.estado, fecha);",
                "  var bloqueo = null;");
        }
    },
    {
        nombre: 'el puente bloquea tambien la misma fecha',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (!f || !p || f >= p) return null;",
                "  if (!f || !p || f > p) return null;");
        }
    },
    {
        nombre: 'el puente no bloquea el "en curso"',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (estado !== 'realizado' && estado !== 'en_curso') return null;",
                "  if (estado !== 'realizado') return null;");
        }
    },
    {
        nombre: 'la fecha programada sale del PRIMER evento y no del ultimo',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "      'ORDER BY created_at DESC, rowid DESC LIMIT 1'",
                "      'ORDER BY created_at ASC, rowid ASC LIMIT 1'");
        }
    },
    {
        nombre: 'la vista deja de detectar el conflicto',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    if (estado !== 'realizado' && estado !== 'en_curso') return null;",
                "    return null;");
        }
    },
    {
        nombre: 'el modal deja de avisar',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        mostrarAviso(choca.mensaje, true);\n"
                + "      } else {",
                "      } else {");
        }
    },
    {
        nombre: 'el modal guarda a pesar del conflicto',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      var choca = self._conflictoFechaProgramada(a, etapa, estado, fecha);\n"
                + "      if (choca) { mostrarAviso(choca.mensaje, true); return; }",
                "      var choca = null;");
        }
    },
    {
        nombre: 'el tooltip del punto desaparece',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        '<span class=\"selg-tl__dot selg-tl__dot--' + est + '\" title=\"' +\n"
                + "          self._escHtml(sentido + ' · ' + self._fechaUI(ev.fecha) +\n"
                + "            (ev.hora ? ' ' + ev.hora : '')) + '\">' + punto + '</span>' +",
                "        '<span class=\"selg-tl__dot selg-tl__dot--' + est + '\">' + punto + '</span>' +");
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1214 · Selección: un avance no puede ser anterior a la fecha programada ═══\n');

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
    console.log('\n✅ Un avance no puede ser anterior a la fecha programada de la etapa:');
    console.log('   · programada el 18, un avance del 17 queda BLOQUEADO (no se escribe nada)');
    console.log('   · el mismo dia y los siguientes si se pueden');
    console.log('   · "programado" reprograma y "pendiente" no afirma ningun hecho');
    console.log('   · el modal avisa antes de guardar y no deja guardar');
})();
