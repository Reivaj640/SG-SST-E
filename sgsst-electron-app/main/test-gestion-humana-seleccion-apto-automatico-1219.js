// main/test-gestion-humana-seleccion-apto-automatico-1219.js
// 📦1219 · SELECCIÓN: la etapa "Apto por definir" se EJECUTA sola.
//
// -- Por que este test existe --
// El owner (18-dic-2026) pidio automatizar el paso 4 del proceso: el "Apto
// por definir" no se define a mano, se ejecuta con el resultado de las
// pruebas. Si las pruebas dan APTO, marca apto y el proceso sigue al paso 5
// (Exámenes médicos). Si las pruebas dan NO APTO, marca NO APTO y el proceso
// TERMINA ahí, con la nota opcional que se escribió. Este test fija:
//   1. El puente ejecuta el apto al cerrar Pruebas (y al guardar el informe
//      psicotécnico) y devuelve la decisión.
//   2. APTO deja el apto definido y el proceso en el paso 5.
//   3. NO APTO marca el NO APTO, cierra el proceso con la nota y deja el
//      proceso en el paso 4.
//   4. Un resultado que NO decide no inventa nada: el apto lo sigue
//      definiendo una persona.
//   5. Un apto ya decidido (CONTRATADO) no se pisa.
//   6. Editar el perfil NO borra la decisión del apto.
//   7. Reabrir el proceso devuelve el apto a pendiente.
//   8. La vista: los badges del APTO y del NO APTO, y el aviso de que el
//      apto se define solo.
//
// -- Por que hay mordidas --
// Las mordidas son mutaciones del codigo real que tienen que hacer caer el
// test; si no muerden, el test no prueba lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-apto-automatico-1219.js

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
    sel: leer('modules/gestion-humana/seleccion/index.js')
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
    memo: { estado: 'realizado', fecha: '2026-12-01', resultado: null, nota: null },
    entrevista: { estado: 'realizado', fecha: '2026-12-02', resultado: null, nota: null },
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

function crearDb() {
    const db = new DatabaseSync(':memory:');
    const mod = { exports: {} };
    new Function('module', 'exports', leer('main/gestion-humana-schema-sql.js'))(mod, mod.exports);
    db.exec(mod.exports.SCHEMA_SQL || '');
    (mod.exports.MIGRATIONS_SQL || []).forEach(function (m) {
        try { db.exec(m); } catch (e) { /* la columna ya esta: el esquema la trae */ }
    });
    return db;
}

function crearAspirante(db, etapas, pruebaPsico, aptoEstado, aptoPuntaje) {
    db.prepare(
        'INSERT INTO sel_aspirantes (id, empresa_id, nombre, cedula, celular, correo, cargo, ' +
        'fecha_inicio, periodo, etapas, apto_estado, apto_puntaje, proximo_contacto, observacion, ' +
        'etiquetas, prueba_psico, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
    ).run('sel_1', 'Aseplus', 'PRUEBA PRUEBA', '1001825304', '3216480746', 'prueba@prueba.com',
        'COLABORADOR', '2026-12-01', '2026-12', JSON.stringify(etapas || ETAPAS_VACIAS),
        aptoEstado || 'pendiente', aptoPuntaje == null ? null : aptoPuntaje, null, null, '[]',
        pruebaPsico ? JSON.stringify(pruebaPsico) : null, '2026-12-01', '2026-12-01');
}

function leerFila(db) {
    return db.prepare('SELECT * FROM sel_aspirantes WHERE id = ?').get('sel_1');
}

function leerEtapa(db, etapa) {
    return JSON.parse(leerFila(db).etapas)[etapa];
}

function eventosDe(db) {
    return db.prepare('SELECT * FROM sel_eventos WHERE aspirante_id = ? ORDER BY rowid').all('sel_1');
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

// La fila tal como la ve la vista (la misma que devuelve el puente).
function leerAspirante(puente) {
    const r = puente.invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus', periodo: 'todos' });
    if (!r || !r.success) return null;
    return (r.data.aspirantes || [])[0] || null;
}

// ═══════════════════════════════════════════════════════════════════
// LA VISTA (jsdom)
// ═══════════════════════════════════════════════════════════════════

function montarVista(A, aptoAutomatico) {
    const dom = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
        { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
    const win = dom.window;
    const llamadas = { avance: [], errores: [], ok: [] };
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
        selRegistrarAvance: function (p) {
            llamadas.avance.push(p);
            return Promise.resolve({
                success: true,
                data: { advertencias: [], aptoAutomatico: aptoAutomatico || null }
            });
        }
    };
    win.GestionHumanaToast = {
        success: function (m) { llamadas.ok.push(String(m)); },
        error: function (m) { llamadas.errores.push(String(m)); },
        warning: function () { }, info: function () { }
    };
    win.fetch = function () { return Promise.reject(new Error('sin html')); };
    win.eval(A.sel);
    const comp = new win.SeleccionComponent(win.document.getElementById('raiz'),
        'Aseplus', 'Selección y Contratación', 'Selección', function () { });
    return { dom: dom, win: win, comp: comp, llamadas: llamadas };
}

// ═══════════════════════════════════════════════════════════════════
// LOS CHECKS
// ═══════════════════════════════════════════════════════════════════

async function correr(A) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · EL PUENTE: APTO (las pruebas pasan) ══ */
    const db = crearDb();
    crearAspirante(db, ETAPAS_VACIAS);
    const puente = montarPuente(db, A.bridge);

    const r1 = puente.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-18',
        resultado: 'PASA', nota: 'Perfil alto, pasa la prueba', token: 'sesion'
    });
    ok('1) cerrar Pruebas con resultado APTO se guarda',
        r1 && r1.success === true, JSON.stringify(r1).slice(0, 140));
    ok('2) la respuesta trae la decision del apto automatico',
        r1 && r1.data && r1.data.aptoAutomatico && r1.data.aptoAutomatico.decision === 'apto',
        JSON.stringify(r1 && r1.data ? r1.data.aptoAutomatico : null));
    const etapaApto = leerEtapa(db, 'apto');
    ok('3) la etapa APTO queda REALIZADA con el resultado de las pruebas',
        etapaApto && etapaApto.estado === 'realizado' && etapaApto.resultado === 'PASA',
        JSON.stringify(etapaApto));
    ok('4) la nota opcional queda guardada en la etapa APTO',
        etapaApto && etapaApto.nota === 'Perfil alto, pasa la prueba', JSON.stringify(etapaApto));
    ok('5) el estado del apto es "apto"',
        leerFila(db).apto_estado === 'apto', leerFila(db).apto_estado);
    const asis = leerAspirante(puente);
    ok('6) el proceso sigue al paso 5 (Examenes medicos)',
        asis && asis.etapaActual === 'examenes', asis ? asis.etapaActual : 'sin fila');
    ok('7) el proceso NO queda cerrado',
        asis && asis.noContinua === false, asis ? String(asis.noContinua) : 'sin fila');
    const evs = eventosDe(db);
    const evApto = evs.filter(function (e) { return e.etapa === 'apto'; })[0];
    ok('8) se escribe el evento del APTO en la linea de tiempo',
        !!evApto && String(evApto.texto).indexOf('APTO') >= 0,
        evApto ? evApto.texto : 'sin evento');
    ok('9) el evento del APTO dice que fue automatico',
        !!evApto && evApto.fuente === 'automatico', evApto ? evApto.fuente : 'sin evento');

    /* ══ 2 · EL PUENTE: NO APTO (las pruebas no pasan) ══ */
    const db2 = crearDb();
    crearAspirante(db2, ETAPAS_VACIAS);
    const puente2 = montarPuente(db2, A.bridge);
    const r2 = puente2.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-18',
        resultado: 'NO PASA', nota: 'No tiene el perfil requerido', token: 'sesion'
    });
    ok('10) cerrar Pruebas con resultado NO APTO se guarda',
        r2 && r2.success === true, JSON.stringify(r2).slice(0, 140));
    ok('11) la respuesta dice que el apto quedo en no_apto',
        r2 && r2.data && r2.data.aptoAutomatico && r2.data.aptoAutomatico.decision === 'no_apto',
        JSON.stringify(r2 && r2.data ? r2.data.aptoAutomatico : null));
    const etapaNoApto = leerEtapa(db2, 'apto');
    ok('12) la etapa APTO queda REALIZADA con resultado NO APTO',
        etapaNoApto && etapaNoApto.estado === 'realizado' && etapaNoApto.resultado === 'NO APTO',
        JSON.stringify(etapaNoApto));
    ok('13) la nota opcional queda guardada en la etapa APTO',
        etapaNoApto && etapaNoApto.nota === 'No tiene el perfil requerido', JSON.stringify(etapaNoApto));
    ok('14) el estado del apto es "no_apto"',
        leerFila(db2).apto_estado === 'no_apto', leerFila(db2).apto_estado);
    const fila2 = leerFila(db2);
    ok('15) el proceso queda CERRADO (no continua)',
        !!fila2.no_continua_en, String(fila2.no_continua_en));
    ok('16) el motivo del cierre es la nota opcional',
        fila2.no_continua_motivo === 'No tiene el perfil requerido', String(fila2.no_continua_motivo));
    const asis2 = leerAspirante(puente2);
    ok('17) el proceso TERMINA en el paso 4 (Apto por definir)',
        asis2 && asis2.etapaActual === 'apto', asis2 ? asis2.etapaActual : 'sin fila');
    ok('18) el proceso queda marcado como "no continua"',
        asis2 && asis2.noContinua === true, asis2 ? String(asis2.noContinua) : 'sin fila');
    const evs2 = eventosDe(db2);
    ok('19) se escribe el evento del NO APTO',
        evs2.filter(function (e) { return e.etapa === 'apto' && String(e.texto).indexOf('NO APTO') >= 0; }).length === 1,
        JSON.stringify(evs2.map(function (e) { return e.tipo + ':' + e.etapa; })));
    ok('20) se escribe el evento del cierre del proceso',
        evs2.filter(function (e) { return e.tipo === 'no_continua'; }).length === 1,
        JSON.stringify(evs2.map(function (e) { return e.tipo; })));

    /* ══ 3 · el puntaje es el apto (cap. 2.3) ══ */
    const db3 = crearDb();
    crearAspirante(db3, ETAPAS_VACIAS);
    const puente3 = montarPuente(db3, A.bridge);
    const r3 = puente3.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-18', resultado: '500'
    });
    ok('21) un puntaje en el resultado DEFINE el apto',
        r3 && r3.success === true && r3.data.aptoAutomatico &&
        r3.data.aptoAutomatico.decision === 'apto', JSON.stringify(r3 && r3.data));
    ok('22) el puntaje queda guardado como el apto',
        leerFila(db3).apto_puntaje === 500 && leerFila(db3).apto_estado === 'apto',
        leerFila(db3).apto_estado + ' / ' + leerFila(db3).apto_puntaje);
    ok('23) con puntaje el proceso sigue al paso 5',
        (leerAspirante(puente3) || {}).etapaActual === 'examenes',
        (leerAspirante(puente3) || {}).etapaActual);

    /* ══ 4 · un resultado que NO decide no inventa nada ══ */
    const db4 = crearDb();
    crearAspirante(db4, ETAPAS_VACIAS);
    const puente4 = montarPuente(db4, A.bridge);
    const r4 = puente4.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-18',
        resultado: 'REALIZADO'
    });
    ok('24) un resultado que no decide NO hace falta el apto',
        r4 && r4.success === true, JSON.stringify(r4).slice(0, 140));
    ok('25) el apto queda PENDIENTE (lo define una persona)',
        leerEtapa(db4, 'apto').estado === 'pendiente' && leerFila(db4).apto_estado === 'pendiente',
        JSON.stringify(leerEtapa(db4, 'apto')));
    ok('26) el proceso NO se cierra',
        !leerFila(db4).no_continua_en, String(leerFila(db4).no_continua_en));

    /* ══ 5 · un apto YA decidido no se pisa ══ */
    const db5 = crearDb();
    crearAspirante(db5, etapasCon({ apto: { estado: 'realizado', fecha: '2026-12-10', resultado: 'CONTRATADO' } }),
        null, 'contratado');
    const puente5 = montarPuente(db5, A.bridge);
    puente5.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-18', resultado: 'NO PASA'
    });
    ok('27) un apto ya decidido NO se pisa',
        leerFila(db5).apto_estado === 'contratado' &&
        leerEtapa(db5, 'apto').resultado === 'CONTRATADO',
        leerFila(db5).apto_estado + ' / ' + JSON.stringify(leerEtapa(db5, 'apto')));
    ok('28) el proceso NO se cierra (el contratado manda)',
        !leerFila(db5).no_continua_en, String(leerFila(db5).no_continua_en));

    /* ══ 6 · editar el perfil NO borra el apto ══ */
    const db6 = crearDb();
    crearAspirante(db6, ETAPAS_VACIAS);
    const puente6 = montarPuente(db6, A.bridge);
    puente6.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-18', resultado: 'PASA'
    });
    const ed = puente6.invoke('updateAspirante', {
        id: 'sel_1', empresaId: 'Aseplus', nombre: 'PRUEBA PRUEBA', cedula: '1001825304',
        celular: '3216480746', correo: 'prueba@prueba.com', cargo: 'COORDINADOR',
        fechaInicio: '2026-12-01'
    });
    ok('29) editar el perfil se guarda', ed && ed.success === true, JSON.stringify(ed).slice(0, 140));
    ok('30) editar el perfil NO borra el apto',
        leerFila(db6).apto_estado === 'apto' && leerEtapa(db6, 'apto').resultado === 'PASA',
        leerFila(db6).apto_estado + ' / ' + JSON.stringify(leerEtapa(db6, 'apto')));

    /* ══ 7 · reabrir el proceso devuelve el apto a pendiente ══ */
    const db7 = crearDb();
    crearAspirante(db7, ETAPAS_VACIAS);
    const puente7 = montarPuente(db7, A.bridge);
    puente7.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-18', resultado: 'NO PASA'
    });
    const reab = puente7.invoke('reabrirProceso', { id: 'sel_1', token: 'sesion' });
    ok('31) el proceso se puede reabrir',
        reab && reab.success === true, JSON.stringify(reab).slice(0, 140));
    ok('32) al reabrir, el apto vuelve a PENDIENTE',
        leerFila(db7).apto_estado === 'pendiente' && leerEtapa(db7, 'apto').estado === 'pendiente',
        leerFila(db7).apto_estado + ' / ' + JSON.stringify(leerEtapa(db7, 'apto')));
    ok('33) al reabrir, el proceso vuelve a estar abierto',
        !leerFila(db7).no_continua_en, String(leerFila(db7).no_continua_en));

    /* ══ 8 · el informe psicotecnico tambien ejecuta el apto ══ */
    const db8 = crearDb();
    crearAspirante(db8, ETAPAS_VACIAS);
    const puente8 = montarPuente(db8, A.bridge);
    const inf1 = puente8.invoke('guardarPruebaPsico', {
        id: 'sel_1', token: 'sesion', fecha: '2026-12-18', proveedor: 'Ancla',
        perfil: 'laboral', veredicto: 'pasa', motivo: 'Perfil alto', disc: {}, anclas: []
    });
    ok('34) el informe psicotecnico con veredicto PASA se guarda',
        inf1 && inf1.success === true, JSON.stringify(inf1).slice(0, 160));
    ok('35) el informe PASA tambien define el apto',
        inf1 && inf1.data && inf1.data.aptoAutomatico && inf1.data.aptoAutomatico.decision === 'apto',
        JSON.stringify(inf1 && inf1.data ? inf1.data.aptoAutomatico : null));
    ok('36) con el informe PASA el proceso sigue al paso 5',
        (leerAspirante(puente8) || {}).etapaActual === 'examenes',
        (leerAspirante(puente8) || {}).etapaActual);

    const db9 = crearDb();
    crearAspirante(db9, ETAPAS_VACIAS);
    const puente9 = montarPuente(db9, A.bridge);
    const inf2 = puente9.invoke('guardarPruebaPsico', {
        id: 'sel_1', token: 'sesion', fecha: '2026-12-18', proveedor: 'Ancla',
        perfil: 'laboral', veredicto: 'no_pasa', motivo: 'No cumple el perfil', disc: {}, anclas: []
    });
    ok('37) el informe psicotecnico con veredicto NO PASA se guarda',
        inf2 && inf2.success === true, JSON.stringify(inf2).slice(0, 160));
    ok('38) el informe NO PASA marca el NO APTO',
        leerFila(db9).apto_estado === 'no_apto' && leerEtapa(db9, 'apto').resultado === 'NO APTO',
        leerFila(db9).apto_estado + ' / ' + JSON.stringify(leerEtapa(db9, 'apto')));
    ok('39) el informe NO PASA termina el proceso (con el motivo como nota)',
        !!leerFila(db9).no_continua_en && leerFila(db9).no_continua_motivo === 'No cumple el perfil',
        String(leerFila(db9).no_continua_motivo));

    /* ══ 9 · LA VISTA: los badges y los avisos ══ */
    const vista = montarVista(A);
    const comp = vista.comp;
    comp._hoyIso = function () { return '2026-12-18'; };

    const conApto = {
        id: 'sel_1', aptoEstado: 'apto', aptoPuntaje: null,
        etapas: etapasCon({ apto: { estado: 'realizado', fecha: '2026-12-18', resultado: 'PASA' } }),
        etapaActual: 'examenes', procesoCerrado: false
    };
    const badgeApto = comp._badgeApto(conApto);
    ok('40) el badge del APTO definido es verde',
        badgeApto.indexOf('selg-badge--green') >= 0 && badgeApto.indexOf('PASA') >= 0, badgeApto);
    const conNoApto = {
        id: 'sel_1', aptoEstado: 'no_apto', aptoPuntaje: null,
        etapas: etapasCon({ apto: { estado: 'realizado', fecha: '2026-12-18', resultado: 'NO APTO' } }),
        etapaActual: 'apto', procesoCerrado: false
    };
    const badgeNoApto = comp._badgeApto(conNoApto);
    ok('41) el badge del NO APTO es rojo',
        badgeNoApto.indexOf('selg-badge--red') >= 0 && badgeNoApto.indexOf('NO APTO') >= 0, badgeNoApto);

    // El modal de avance avisa que el apto se define solo.
    comp.aspirantes = [Object.assign({}, conApto, {
        etapas: etapasCon({ pruebas: { estado: 'pendiente', fecha: null, resultado: null } }),
        etapaActual: 'pruebas'
    })];
    comp._eventos = [];
    comp._modalAvance('sel_1');
    const doc = vista.win.document;
    const preview = doc.querySelector('#selg-av-preview');
    ok('42) el modal avisa que el apto se define solo',
        !!preview && String(preview.textContent).indexOf('El apto se define solo') >= 0,
        preview ? String(preview.textContent).slice(0, 160) : 'sin preview');

    // El mensaje tras registrar el avance con apto automatico.
    const vista2 = montarVista(A, { decision: 'apto', resultado: 'PASA' });
    vista2.comp.aspirantes = [];
    vista2.comp._eventos = [];
    await vista2.comp._avanzar('sel_1', 'pruebas', 'realizado', '2026-12-18', 'PASA', 'nota', null);
    ok('43) el avance avisa que el apto quedo definido y el proceso sigue',
        vista2.llamadas.ok.length === 1 &&
        vista2.llamadas.ok[0].indexOf('apto quedó definido') >= 0,
        JSON.stringify(vista2.llamadas.ok));
    const vista3 = montarVista(A, { decision: 'no_apto', resultado: 'NO APTO' });
    vista3.comp.aspirantes = [];
    vista3.comp._eventos = [];
    await vista3.comp._avanzar('sel_1', 'pruebas', 'realizado', '2026-12-18', 'NO PASA', 'nota', null);
    ok('44) el avance avisa que el proceso termino en el paso 4',
        vista3.llamadas.ok.length === 1 &&
        vista3.llamadas.ok[0].indexOf('NO APTO') >= 0 &&
        vista3.llamadas.ok[0].indexOf('terminó en el paso 4') >= 0,
        JSON.stringify(vista3.llamadas.ok));

    /* ══ 10 · LA DERIVACION: el apto se resuelve AL LEER ══ */
    const db10 = crearDb();
    crearAspirante(db10, etapasCon({
      pruebas: { estado: 'realizado', fecha: '2026-12-18', resultado: 'PASA', nota: 'Perfil alto' }
    }));
    const puente10 = montarPuente(db10, A.bridge);
    const der10 = leerAspirante(puente10);
    ok('45) una fila con el resultado ya registrado queda con el APTO definido',
        der10 && der10.aptoEstado === 'apto', der10 ? der10.aptoEstado : 'sin fila');
    ok('46) esa fila avanza al paso 5 (Examenes medicos)',
        der10 && der10.etapaActual === 'examenes', der10 ? der10.etapaActual : 'sin fila');
    ok('47) la derivacion NO reescribe la fila (el apto sigue pendiente en la base)',
        leerFila(db10).apto_estado === 'pendiente', leerFila(db10).apto_estado);
    ok('48) el resultado del apto derivado es el de las pruebas',
        der10 && der10.etapas.apto.resultado === 'PASA',
        der10 ? JSON.stringify(der10.etapas.apto) : 'sin fila');

    const db11 = crearDb();
    crearAspirante(db11, etapasCon({
      pruebas: { estado: 'realizado', fecha: '2026-12-18', resultado: 'NO PASA', nota: 'No cumple' }
    }));
    const puente11 = montarPuente(db11, A.bridge);
    const der11 = leerAspirante(puente11);
    ok('49) una fila con NO PASA queda marcada como NO APTO',
        der11 && der11.aptoEstado === 'no_apto', der11 ? der11.aptoEstado : 'sin fila');
    ok('50) esa fila se queda en el paso 4 (el proceso termina ahi)',
        der11 && der11.etapaActual === 'apto', der11 ? der11.etapaActual : 'sin fila');

    const db12 = crearDb();
    crearAspirante(db12, etapasCon({
      pruebas: { estado: 'realizado', fecha: '2026-12-18', resultado: 'PASA' }
    }), null, 'contratado');
    const puente12 = montarPuente(db12, A.bridge);
    const der12 = leerAspirante(puente12);
    ok('51) un apto ya decidido (CONTRATADO) no se deriva',
        der12 && der12.aptoEstado === 'contratado', der12 ? der12.aptoEstado : 'sin fila');

    const db13 = crearDb();
    crearAspirante(db13, etapasCon({
      pruebas: { estado: 'realizado', fecha: '2026-12-18', resultado: 'REALIZADO' }
    }));
    const puente13 = montarPuente(db13, A.bridge);
    const der13 = leerAspirante(puente13);
    ok('52) un resultado que no decide NO deriva el apto',
        der13 && der13.aptoEstado === 'pendiente' && der13.etapaActual === 'apto',
        der13 ? der13.aptoEstado + ' / ' + der13.etapaActual : 'sin fila');

    return { checks: checks, total: checks.length, rojos: checks.filter(function (c) { return !c.c; }) };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'el puente deja de ejecutar el apto automatico',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (p.etapa === 'pruebas' && p.estado === 'realizado') {\n" +
                "    aptoAutomatico = _ejecutarAptoAutomatico(a, {",
                "  if (false) {\n" +
                "    aptoAutomatico = _ejecutarAptoAutomatico(a, {");
        }
    },
    {
        nombre: 'la clasificacion confunde NO APTO con APTO',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (/(^|\\s)NO\\s*(APTO|PASA|PROBADO|APROBADO)(\\s|:|$)/.test(txt)) return 'no_apto';",
                "  if (/(^|\\s)NO\\s*(APTO|PASA|PROBADO|APROBADO)(\\s|:|$)/.test(txt)) return 'apto';");
        }
    },
    {
        nombre: 'la clasificacion decide con cualquier texto',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (!txt) return null;",
                "  if (!txt) return null;\n  return 'apto';");
        }
    },
    {
        nombre: 'el NO APTO no cierra el proceso',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  _cerrarProceso(a, nota || 'No apto en las pruebas', o.autor);",
                "  // sin cierre");
        }
    },
    {
        nombre: 'el NO APTO se guarda con otro resultado',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    resultado: 'NO APTO',",
                "    resultado: texto,");
        }
    },
    {
        nombre: 'la nota opcional no se guarda en la etapa apto',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "      resultado: texto || 'APTO',\n      nota: nota",
                "      resultado: texto || 'APTO',\n      nota: null");
        }
    },
    {
        nombre: 'el NO APTO no se queda en el paso 4 (el proceso no termina ahi)',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (aptoEstado === 'no_apto') etapaActual = 'apto';",
                "  if (aptoEstado === 'no_apto') etapaActual = 'examenes';");
        }
    },
    {
        nombre: 'editar el perfil vuelve a borrar el apto',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (p.aptoEstado) {",
                "  if (true) {");
        }
    },
    {
        nombre: 'reabrir el proceso no devuelve el apto a pendiente',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (a.aptoEstado === 'no_apto') {",
                "  if (false) {");
        }
    },
    {
        nombre: 'la derivacion del apto al leer desaparece',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  var aptoDerivado = _derivarEtapaApto(base, aptoEstado);",
                "  var aptoDerivado = null;");
        }
    },
    {
        nombre: 'la vista pierde el badge verde del APTO',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    if (a.aptoEstado === 'apto') {",
                "    if (false) {");
        }
    },
    {
        nombre: 'la vista pierde el badge rojo del NO APTO',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    if (a.aptoEstado === 'no_apto') {",
                "    if (false) {");
        }
    },
    {
        nombre: 'el modal deja de avisar que el apto se define solo',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        if (et === 'pruebas') {\n          preview.textContent += ' El apto se define solo:",
                "        if (false) {\n          preview.textContent += ' El apto se define solo:");
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1219 · Selección: el "Apto por definir" se ejecuta solo ═══\n');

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
    console.log('\n✅ La etapa "Apto por definir" se ejecuta sola:');
    console.log('   · APTO (o un puntaje): el apto queda definido y el proceso sigue al paso 5');
    console.log('   · NO APTO: el apto queda NO APTO y el proceso termina en el paso 4, con la nota');
    console.log('   · un resultado que no decide no inventa nada: el apto lo define una persona');
})();
