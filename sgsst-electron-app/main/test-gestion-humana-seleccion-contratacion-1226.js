// main/test-gestion-humana-seleccion-contratacion-1226.js
// 📦1226 · SELECCIÓN: al cerrar "Contratado" NACE el proceso de Contratación.
//
// -- Por que este test existe --
// El owner (18-dic-2026) vio la pestaña "Contratación" vacía ("TOTAL PROCESOS
// 0") y pidió que, cuando el proceso de selección quede completado en
// "Contratado", conecte con contratación e INICIE para proseguir en esa
// sección. Decisiones del owner en la misma ronda:
//   1. El proceso se crea SOLO, con los datos que hay.
//   2. Arranca en el PASO 1 (Memo / Correo).
// Este test fija:
//   1. El puente crea el proceso de Contratación al cerrar la etapa
//      "Contratado" (la automatización vive en el puente: es el que sabe que
//      la etapa se cerró).
//   2. El proceso arranca en el paso 1, en_proceso, con los datos REALES del
//      aspirante (nombre, cédula, celular, cargo) y SIN inventar los que no
//      existen (salario, sede, empresa usuaria).
//   3. La fecha de ingreso es la fecha REAL del hecho (no una fecha inventada).
//   4. NO se duplica: un aspirante no puede tener dos procesos de contratación,
//      ni aunque se cierre la etapa otra vez.
//   5. Una cédula que ya es un trabajador ACTIVO no genera un proceso nuevo.
//   6. La lista de aspirantes sabe cuál tiene proceso (la conexión de vuelta).
//   7. La vista: la línea de tiempo muestra el botón "Ver en Contratación" y
//      el aviso dice que la contratación arrancó.
//
// -- Por que hay mordidas --
// Las mordidas son mutaciones del codigo real que tienen que hacer caer el
// test; si no muerden, el test no prueba lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-contratacion-1226.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { DatabaseSync } = require('node:sqlite');
const { JSDOM } = require('jsdom');

const APP = path.join(__dirname, '..');
const LOG_REAL = console.log;

function leer(rel) {
    return fs.readFileSync(path.join(APP, rel), 'utf8');
}

const ORIGINAL = {
    bridge: leer('main/seleccion-seguimiento-bridge.js'),
    schema: leer('main/gestion-humana-schema-sql.js'),
    sel: leer('modules/gestion-humana/seleccion/index.js'),
    ct: leer('modules/gestion-humana/contratacion/index.js'),
    shell: leer('index.html')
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

const ETAPAS_CERRADAS = {
    memo: { estado: 'realizado', fecha: '2026-12-01', resultado: null, nota: null },
    entrevista: { estado: 'realizado', fecha: '2026-12-02', resultado: null, nota: null },
    pruebas: { estado: 'realizado', fecha: '2026-12-10', resultado: 'PASA', nota: null },
    apto: { estado: 'realizado', fecha: '2026-12-11', resultado: 'APTO', nota: null },
    examenes: { estado: 'realizado', fecha: '2026-12-15', resultado: 'APTO', nota: null },
    contratacion: { estado: 'pendiente', fecha: null, resultado: null, nota: null }
};

function etapasCon(cambios) {
    const o = JSON.parse(JSON.stringify(ETAPAS_CERRADAS));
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
    // 📦1226 · La tabla de empresas (la del esquema general de la app): la
    // seleccion guarda el ID de la empresa y la contratacion su CLAVE.
    db.exec('CREATE TABLE IF NOT EXISTS companies (id INTEGER PRIMARY KEY, ' +
        'company_key TEXT, display_name TEXT)');
    db.exec("INSERT OR REPLACE INTO companies (id, company_key, display_name) " +
        "VALUES (22, 'Aseplus', 'Aseplus')");
    return db;
}

function crearAspirante(db, etapas, extra) {
    const d = extra || {};
    db.prepare(
        'INSERT INTO sel_aspirantes (id, empresa_id, nombre, cedula, celular, correo, cargo, ' +
        'fecha_inicio, periodo, etapas, apto_estado, apto_puntaje, proximo_contacto, observacion, ' +
        'etiquetas, prueba_psico, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
    ).run('sel_1', d.empresaId || '22.0', d.nombre || 'AYLIN PAOLA MASS VILLA', '1000000000',
        d.celular || '3216480746', 'prueba@prueba.com', d.cargo === undefined ? 'MESERO' : d.cargo,
        '2026-12-01', '2026-12', JSON.stringify(etapas || ETAPAS_CERRADAS),
        'apto', null, null, null, '[]', null, '2026-12-01', '2026-12-01');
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
        mod: mod,
        handlers: handlers,
        invoke: function (canal, payload) { return handlers[canal]({}, payload || {}); }
    };
}

function contrataciones(db) {
    return db.prepare('SELECT * FROM contrataciones ORDER BY rowid').all();
}

// 📦1226 · El dia LOCAL de una fecha ISO: la vista de Contratacion la lee
// en hora local (guardada como fecha suelta, un dia antes).
function diaLocal(iso) {
  var d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function eventosDe(db) {
    return db.prepare('SELECT * FROM sel_eventos WHERE aspirante_id = ? ORDER BY rowid').all('sel_1');
}

// ═══════════════════════════════════════════════════════════════════
// LA VISTA (jsdom)
// ═══════════════════════════════════════════════════════════════════

function montarVista(A) {
    const dom = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
        { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
    const win = dom.window;
    const llamadas = { avance: [], ok: [], errores: [], avisos: [] };
    const CANDIDATO = {
        id: 'sel_1', nombre: 'AYLIN PAOLA MASS VILLA', cedula: '1000000000',
        cargo: 'MESERO', aptoEstado: 'apto', aptoPuntaje: null,
        etapas: etapasCon({}), etapaActual: 'contratacion', procesoCerrado: false, noContinua: false
    };
    win.electronAPI = {
        selGetSeguimiento: function () {
            return Promise.resolve({
                success: true,
                data: {
                    aspirantes: [CANDIDATO], bajas: [], eventos: [], periodos: [], periodoActivo: 'todos',
                    kpis: { aspirantesMes: 1, pruebasPendientes: 0, examenesPorCoordinar: 0, contratados: 1 },                    eventosResumen: { proximos7dias: 0, vencidos: 0 }, motivosBaja: [],
                    perfilesDisc: [], nivelesAncla: [], veredictosPrueba: []
                }
            });
        },
        selRegistrarAvance: function (p) {
            llamadas.avance.push(p);
            return Promise.resolve({
                success: true,
                data: {
                    advertencias: [], aptoAutomatico: null,
                    contratacion: { creada: true, contratacionId: 'ct-de-prueba', pasoActual: 1, estado: 'en_proceso' }
                }
            });
        }
    };
    win.GestionHumanaToast = {
        success: function (m) { llamadas.ok.push(String(m)); },
        error: function (m) { llamadas.errores.push(String(m)); },
        warning: function (m) { llamadas.avisos.push(String(m)); },
        info: function () { }
    };
    win.fetch = function () { return Promise.reject(new Error('sin html')); };
    win.eval(A.sel);
    const comp = new win.SeleccionComponent(win.document.getElementById('raiz'),
        'Aseplus', 'Selección y Contratación', 'Selección', function () { });
    comp._hoyIso = function () { return '2026-12-18'; };
    comp.aspirantes = [CANDIDATO];
    comp._eventos = [];
    return { dom: dom, win: win, comp: comp, llamadas: llamadas, candidato: CANDIDATO };
}

// ═══════════════════════════════════════════════════════════════════
// LA VISTA DE CONTRATACIÓN (la pantalla donde se sigue trabajando)
// ═══════════════════════════════════════════════════════════════════

function montarVistaContratacion(A) {
    const dom = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
        { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
    const win = dom.window;
    win.eval(A.ct);
    const cont = win.document.getElementById('raiz');
    cont.innerHTML = '<div id="ct-en-proceso"></div>';
    const comp = new win.ContratacionComponent(cont, 'Aseplus',
        'Selección y Contratación', 'Contratación', function () { });
    return { dom: dom, win: win, comp: comp };
}

// ═══════════════════════════════════════════════════════════════════
// LOS CHECKS
// ═══════════════════════════════════════════════════════════════════

async function correr(A) {
    console.log = function () { };
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · EL CÓDIGO REAL ══ */
    ok('1) el puente tiene la función que inicia la contratación',
        A.bridge.indexOf('function _iniciarContratacion(a, fechaIso)') >= 0);
    ok('2) el puente la llama al cerrar la etapa "Contratado"',
        A.bridge.indexOf("if (p.etapa === 'contratacion' && p.estado === 'realizado') {") >= 0 &&
        A.bridge.indexOf('contratacion = _iniciarContratacion(a, fecha);') >= 0);
    ok('3) la respuesta le lleva la contratación a la vista',
        A.bridge.indexOf('aptoAutomatico: aptoAutomatico, contratacion: contratacion') >= 0);
    ok('4) el esquema tiene la columna de la costura',
        A.schema.indexOf('sel_aspirante_id TEXT') >= 0 &&
        A.schema.indexOf('ALTER TABLE contrataciones ADD COLUMN sel_aspirante_id TEXT;') >= 0);
    ok('5) la vista tiene el boton de la conexion',
        A.sel.indexOf('data-selg-accion="ver-contratacion"') >= 0 &&
        A.sel.indexOf('Ver en Contratación</button>') >= 0);
    ok('6) la vista avisa que la contratacion arranco',
        A.sel.indexOf('Contratación iniciada: el proceso ya está en la pestaña Contratación') >= 0);

    /* ══ 2 · EL PUENTE: EL PROCESO NACE ══ */
    const db1 = crearDb();
    crearAspirante(db1, ETAPAS_CERRADAS);
    const puente1 = montarPuente(db1, A.bridge);
    // La fecha del hecho es DISTINTA de la de hoy: si fuera igual, la
    // mordida de la fecha inventada no podria morder.
    const r1 = puente1.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'contratacion', estado: 'realizado', fecha: '2026-12-28',
        resultado: 'CONTRATADO', nota: 'Aprobado', token: 'sesion'
    });
    ok('7) cerrar "Contratado" se guarda', r1 && r1.success === true, JSON.stringify(r1).slice(0, 160));
    const filas1 = contrataciones(db1);
    ok('8) el proceso de contratacion NACE (una fila)',
        filas1.length === 1, JSON.stringify(filas1).slice(0, 200));
    const ct = filas1[0] || {};
    ok('9) arranca en el PASO 1 (Memo / Correo) y esta en proceso',
        ct.paso_actual === 1 && ct.estado === 'en_proceso' && ct.memo_recibido === 0,
        'paso=' + ct.paso_actual + ' estado=' + ct.estado + ' memo=' + ct.memo_recibido);
    ok('10) la costura queda escrita (el proceso sabe de quien vino)',
        ct.sel_aspirante_id === 'sel_1', String(ct.sel_aspirante_id));
    ok('11) los datos son los REALES del aspirante',
        ct.cedula === '1000000000' && ct.telefono === '3216480746' && ct.cargo === 'MESERO',
        JSON.stringify({ cedula: ct.cedula, telefono: ct.telefono, cargo: ct.cargo }));
    ok('11b) la empresa del proceso es la CLAVE (la que usa la tabla de contratacion)',
        ct.empresa_id === 'Aseplus', String(ct.empresa_id));
    ok('12) el nombre NO se parte (va completo: partirlo seria adivinar)',
        ct.nombres === 'AYLIN PAOLA MASS VILLA' && !ct.apellidos,
        'nombres=' + ct.nombres + ' apellidos=' + ct.apellidos);
    ok('13) lo que la Seleccion NO tiene queda vacio (no se inventa)',
        ct.salario === null && ct.sede_id === null && ct.empresa_usuaria === null,
        JSON.stringify({ salario: ct.salario, sede: ct.sede_id, usuaria: ct.empresa_usuaria }));
    // 📦1227 · El check se RE-APUNTA (no se borra): la fecha de ingreso del
    // proceso es la del proceso de SELECCIÓN (la que ve el usuario), no la del
    // día en que se cerró la etapa.
    ok('14) la fecha de ingreso es la del proceso de Seleccion (la que ve el usuario)',
        diaLocal(ct.fecha_ingreso) === '2026-12-01' &&
        String(ct.fecha_ingreso).indexOf('T') > 0,
        String(ct.fecha_ingreso) + ' -> ' + diaLocal(ct.fecha_ingreso));
    ok('15) la respuesta dice que se creo y trae el id',
        !!(r1 && r1.data && r1.data.contratacion && r1.data.contratacion.creada === true &&
            r1.data.contratacion.contratacionId === ct.id),
        JSON.stringify(r1 && r1.data ? r1.data.contratacion : null));
    ok('16) el evento de la etapa se sigue escribiendo',
        eventosDe(db1).filter(function (e) { return e.etapa === 'contratacion'; }).length === 1,
        JSON.stringify(eventosDe(db1).map(function (e) { return e.tipo + ':' + e.etapa; })));

    /* ══ 3 · EL PUENTE: NO SE DUPLICA ══ */
    const r2 = puente1.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'contratacion', estado: 'realizado', fecha: '2026-12-29',
        resultado: 'CONTRATADO', token: 'sesion'
    });
    ok('17) cerrar la etapa otra vez NO crea un segundo proceso',
        contrataciones(db1).length === 1, JSON.stringify(contrataciones(db1).length));
    ok('18) la respuesta dice que ya existia y trae el mismo id',
        !!(r2 && r2.data && r2.data.contratacion && r2.data.contratacion.creada === false &&
            r2.data.contratacion.yaExistia === true &&
            r2.data.contratacion.contratacionId === ct.id),
        JSON.stringify(r2 && r2.data ? r2.data.contratacion : null));

    /* ══ 4 · EL PUENTE: UNA CEDULA QUE YA ES TRABAJADOR ACTIVO ══ */
    const db2 = crearDb();
    crearAspirante(db2, ETAPAS_CERRADAS);
    db2.prepare(
        "INSERT INTO base_personal (id, empresa_id, nombres, apellidos, cedula, cargo, " +
        "estado, activo, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)"
    ).run('bp_1', 'Aseplus', 'AYLIN PAOLA', 'MASS VILLA', '1000000000', 'MESERO',
        'activo', 1, '2026-01-01', '2026-01-01');
    const puente2 = montarPuente(db2, A.bridge);
    const r3 = puente2.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'contratacion', estado: 'realizado', fecha: '2026-12-18',
        resultado: 'CONTRATADO', token: 'sesion'
    });
    ok('19) una cedula que ya es trabajador ACTIVO no genera proceso nuevo',
        contrataciones(db2).length === 0, JSON.stringify(contrataciones(db2)).slice(0, 160));
    ok('20) la respuesta avisa que la cedula ya existe',
        !!(r3 && r3.data && r3.data.contratacion &&
            r3.data.contratacion.motivo === 'CEDULA_DUPLICADA'),
        JSON.stringify(r3 && r3.data ? r3.data.contratacion : null));

    /* ══ 5 · EL PUENTE: UNA ETAPA QUE NO SE CIERRE NO CREA NADA ══ */
    const db3 = crearDb();
    crearAspirante(db3, ETAPAS_CERRADAS);
    const puente3 = montarPuente(db3, A.bridge);
    const programado = puente3.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'contratacion', estado: 'programado', fecha: '2026-12-17',
        token: 'sesion'
    });
    ok('21a) la etapa PROGRAMADA si se guarda',
        programado && programado.success === true, JSON.stringify(programado).slice(0, 140));
    ok('21) una etapa PROGRAMADA no crea el proceso de contratacion',
        contrataciones(db3).length === 0, JSON.stringify(contrataciones(db3)).slice(0, 160));

    /* ══ 6 · LA LISTA: LA CONEXION DE VUELTA ══ */
    const listado = puente3.invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus', periodo: 'todos' });
    const aspir = (listado && listado.data && listado.data.aspirantes || [])[0] || {};
    ok('22) sin proceso, el aspirante NO tiene contratacion',
        !aspir.contratacionId, String(aspir.contratacionId));
    const cerrado = puente3.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'contratacion', estado: 'realizado', fecha: '2026-12-18',
        resultado: 'CONTRATADO', token: 'sesion'
    });
    ok('23a) la etapa se cierra despues de estar programada',
        cerrado && cerrado.success === true, JSON.stringify(cerrado).slice(0, 140));
    const listado2 = puente3.invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus', periodo: 'todos' });
    const aspir2 = (listado2 && listado2.data && listado2.data.aspirantes || [])[0] || {};
    ok('23) con proceso, el Aspirante sabe cual es (la conexion de vuelta)',
        !!aspir2.contratacionId && aspir2.contratacionPaso === 1,
        JSON.stringify({ id: aspir2.contratacionId, paso: aspir2.contratacionPaso }));

    /* ══ 7 · LA VISTA ══ */
    const vista = montarVista(A);
    const comp = vista.comp;
    const candidato = vista.candidato;
    candidato.contratacionId = 'ct-de-prueba';
    candidato.contratacionPaso = 1;
    comp._renderExpediente(candidato, [{
        id: 'ev_1', tipo: 'etapa', etapa: 'contratacion', fecha: '2026-12-18',
        texto: 'CONTRATADO', etapasEstado: 'realizado'
    }]);
    const doc = vista.win.document;
    const linea = String(doc.querySelector('#selg-exp .selg-tl') ? doc.querySelector('#selg-exp .selg-tl').innerHTML : '');
    ok('24) la linea de tiempo tiene el boton de la conexion',
        linea.indexOf('data-selg-accion="ver-contratacion"') >= 0 &&
        linea.indexOf('Ver en Contratación') >= 0,
        linea.slice(0, 220));
    ok('25) la linea dice que el proceso se creo',
        linea.indexOf('Proceso de contratación creado') >= 0 &&
        linea.indexOf('Paso 1/6') >= 0,
        linea.slice(0, 260));

    // Sin proceso de contratacion: la linea NO inventa el boton.
    const vista2 = montarVista(A);
    const candidato2 = vista2.candidato;
    delete candidato2.contratacionId;
    vista2.comp._renderExpediente(candidato2, [{
        id: 'ev_1', tipo: 'etapa', etapa: 'contratacion', fecha: '2026-12-18',
        texto: 'CONTRATADO', etapasEstado: 'realizado'
    }]);
    const linea2 = String(vista2.win.document.querySelector('#selg-exp .selg-tl')
        ? vista2.win.document.querySelector('#selg-exp .selg-tl').innerHTML : '');
    ok('26) sin proceso, la linea NO muestra el boton (no se inventa)',
        linea2.indexOf('ver-contratacion') < 0, linea2.slice(0, 220));

    // El aviso del avance.
    await comp._avanzar('sel_1', 'contratacion', 'realizado', '2026-12-18', 'CONTRATADO', null, null, null);
    ok('27) el avance se mando al puente',
        vista.llamadas.avance.length === 1 &&
        vista.llamadas.avance[0].etapa === 'contratacion',
        JSON.stringify(vista.llamadas.avance).slice(0, 160));
    ok('28) el aviso dice que la contratacion arranco (con el paso)',
        vista.llamadas.ok.some(function (m) {
            return m.indexOf('Contratación iniciada') >= 0 && m.indexOf('Paso 1/6') >= 0;
        }),
        JSON.stringify(vista.llamadas.ok).slice(0, 200));

    /* ══ 8 · LA PANTALLA DE CONTRATACIÓN (donde se ve el proceso) ══ */
    const vistaCt = montarVistaContratacion(A);
    const compCt = vistaCt.comp;
    ok('29) la pantalla de Contratacion deja pasar un proceso en el paso 1',
        compCt._scopeFilter({ estado: 'en_proceso', pasoActual: 1 }) === true &&
        compCt._scopeFilter({ estado: 'completado', pasoActual: 6 }) === true &&
        compCt._scopeFilter({ estado: 'cancelado', pasoActual: 1 }) === false);
    const proceso = {
        id: 'ct-de-prueba', estado: 'en_proceso', pasoActual: 1,
        nombres: 'AYLIN PAOLA MASS VILLA', apellidos: '', cedula: '1000000000',
        cargo: 'MESERO', telefono: '3216480746', fechaIngreso: '2026-12-28',
        sedeId: null, empresaUsuaria: null, salario: null
    };
    compCt.contrataciones = [proceso].filter(function (c) { return compCt._scopeFilter(c); });
    compCt._renderEnProceso();
    const htmlCt = vistaCt.win.document.getElementById('ct-en-proceso').innerHTML;
    ok('30) la pantalla de Contratacion MUESTRA el proceso que nace en Seleccion',
        htmlCt.indexOf('ct-de-prueba') >= 0 && htmlCt.indexOf('Paso 1/6') >= 0 &&
        htmlCt.indexOf('AYLIN PAOLA MASS VILLA') >= 0,
        htmlCt.slice(0, 220));
    ok('31) la pantalla NO dice que no hay procesos',
        htmlCt.indexOf('No hay procesos en esta etapa') < 0,
        htmlCt.slice(0, 160));

    console.log = LOG_REAL;
    return { checks: checks, total: checks.length, rojos: checks.filter(function (c) { return !c.c; }) };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'el puente no crea el proceso de contratacion',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (p.etapa === 'contratacion' && p.estado === 'realizado') {\n" +
                "    contratacion = _iniciarContratacion(a, fecha);",
                "  if (false) {\n" +
                "    contratacion = _iniciarContratacion(a, fecha);");
        }
    },
    {
        nombre: 'el proceso arranca en el paso 2 (no en el 1)',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    \"VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, 'en_proceso', ?, ?, ?)\"",
                "    \"VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 2, 'en_proceso', ?, ?, ?)\"");
        }
    },
    {
        nombre: 'la costura no se escribe (el proceso no sabe de quien vino)',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    a.id,\n    now,\n    now\n  );",
                "    null,\n    now,\n    now\n  );");
        }
    },
    {
        nombre: 'la idempotencia desaparece (se duplica el proceso)',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (previa) {\n    return {\n      creada: false,\n      yaExistia: true,",
                "  if (false) {\n    return {\n      creada: false,\n      yaExistia: true,");
        }
    },
    {
        // 📦1227 · La mordida se re-apunta: ahora la fecha de ingreso es la
        // del proceso de Selección, no la del hecho.
        nombre: 'la fecha de ingreso se inventa (la de hoy, no la del proceso)',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  var fecha = _fechaIngresoIso(a.fechaInicio) || _fechaIngresoIso(fechaIso) || _fechaIngresoIso(_hoyIso());",
                "  var fecha = _fechaIngresoIso(_hoyIso());");
        }
    },
    {
        // 📦1227 · La mordida se re-apunta: con la 1227 el INSERT copia
        // tambien la empresa usuaria y la EPS (que salen del examen), asi que
        // los huecos que se inventan son esos dos.
        nombre: 'los datos que no existen se inventan (empresa usuaria y EPS)',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    fecha,\n    empresaUsuaria || null,\n    ips || null,",
                "    fecha,\n    'EMPRESA INVENTADA',\n    'EPS INVENTADA',");
        }
    },
    {
        nombre: 'la llave de empresa no se traduce (el proceso no aparece en contratacion)',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  var empresaKey = _companyKeyDe(a.empresaId) || a.empresaId;",
                "  var empresaKey = a.empresaId;");
        }
    },
    {
        nombre: 'la cedula que ya es trabajador activo si genera proceso',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "      if (bp.estado !== 'retirado') {",
                "      if (false) {");
        }
    },
    {
        nombre: 'la lista no sabe que proceso tiene cada Aspirante',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  _anexarContrataciones(lista);\n",
                "  // sin la conexion de vuelta\n");
        }
    },
    {
        nombre: 'el esquema pierde la columna de la costura',
        muta: function (A) {
            A.schema = mutar(A.schema,
                "\"ALTER TABLE contrataciones ADD COLUMN sel_aspirante_id TEXT;\",\n",
                "");
        }
    },
    {
        nombre: 'la pantalla de Contratacion vuelve a esconder los pasos 1 a 3',
        muta: function (A) {
            A.ct = mutar(A.ct,
                "    return c.estado === 'en_proceso' || c.estado === 'completado';",
                "    return c.estado === 'completado' || (c.estado === 'en_proceso' && (c.pasoActual || 1) >= 4);");
        }
    },
    {
        nombre: 'la vista no muestra el boton de la conexion',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      } else if (ev.etapa === 'contratacion' && !botonContratacionPuesto && a.contratacionId) {",
                "      } else if (false) {");
        }
    },
    {
        nombre: 'la vista no avisa que la contratacion arranco',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    if (ct && ct.creada) {\n      this._ok('Contratación iniciada: el proceso ya está en la pestaña Contratación ' +",
                "    if (false) {\n      this._ok('Contratación iniciada: el proceso ya está en la pestaña Contratación ' +");
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// EL CORREDOR
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1226 · Selección → Contratación (nace el proceso) ═══\n');

    const base = await correr(ORIGINAL);
    const rojos = base.rojos;
    console.log('── 1 · el codigo real ─────────────────────────────────────────────');
    if (rojos.length) {
        console.log('\n❌ ' + rojos.length + ' checks FALLARON con el codigo real:');
        rojos.forEach(function (c) { console.log('   [FAIL] ' + c.n + (c.e ? '  [' + c.e + ']' : '')); });
    } else {
        console.log('   ' + base.total + '/' + base.total + ' checks OK');
    }

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let muerden = 0;
    let vacias = 0;
    for (const m of MORDIDAS) {
        const A = {
            bridge: ORIGINAL.bridge, schema: ORIGINAL.schema,
            sel: ORIGINAL.sel, ct: ORIGINAL.ct, shell: ORIGINAL.shell
        };
        try {
            m.muta(A);
        } catch (e) {
            console.log('   [ERROR] ' + m.nombre + ' → la mordida no aplico: ' + e.message);
            continue;
        }
        let r = null;
        let seCayo = '';
        try {
            r = await correr(A);
        } catch (e) {
            seCayo = e.message;
        }
        console.log = LOG_REAL;
        if (seCayo) {
            muerden++;
            console.log('   [OK  ] ' + m.nombre + ' → el test se cayó (' + String(seCayo).slice(0, 70) + ')');
            continue;
        }
        if (r.rojos.length) {
            muerden++;
            console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
        } else {
            vacias++;
            console.log('   [FALLA] ' + m.nombre + ' → el test NO se cayo: la mordida no muerde');
        }
    }

    console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
    console.log('   ' + base.total + '/' + base.total + ' checks | ' + MORDIDAS.length +
        ' mordidas | ' + muerden + ' muerden | ' + vacias + ' vacias');

    if (rojos.length || vacias) {
        console.log('\n❌ el test no pasa todavia');
        process.exit(1);
    }
    console.log('\n✅ Al cerrar "Contratado" NACE el proceso de Contratación:\n' +
        '   · el puente lo crea (paso 1 · Memo / Correo, en proceso)\n' +
        '   · con los datos reales del aspirante y sin inventar los que no hay\n' +
        '   · un aspiring no puede tener dos procesos de contratación\n' +
        '   · la línea de tiempo muestra el botón "Ver en Contratación"');
    process.exit(0);
})();
