// main/test-gestion-humana-seleccion-examen-medico-1220.js
// 📦1220 · SELECCIÓN: el examen médico se LEE (remisión o certificado de aptitud).
//
// -- Por que este test existe --
// El owner (18-dic-2026) pidio que en la etapa "5 · Exámenes médicos" haya un
// boton como el de las pruebas, dentro del modal de "Registrar avance", que
// aproveche la lectura que YA existe en los submódulos de Remisiones médicas
// (3.1.6) y de Evaluaciones médicas (3.1.4), y que esa lectura sea OBLIGATORIA
// antes de avanzar al paso 6. Este test fija:
//   1. El puente tiene un canal que LEE el documento y reconoce si es una
//      remisión o un certificado de aptitud (reusando los extractores que ya
//      existen: no se reescriben).
//   2. Cerrar la etapa "examenes" con estado "realizado" SIN la lectura NO se
//      guarda: el puente responde VALIDATION y no escribe ni la fila ni el
//      evento.
//   3. Con la lectura, el avance se guarda y la EVIDENCIA queda en la etapa.
//   4. Lo que ya esta escrito no se borra: una etapa ya realizada (las filas
//      viejas) o una etapa que ya tiene la lectura no se vuelven a pedir.
//   5. La vista: la zona aparece SOLO en la etapa de exámenes, el boton lee el
//      PDF y el modal no deja avanzar sin la lectura.
//
// -- Por que hay mordidas --
// Las mordidas son mutaciones del codigo real que tienen que hacer caer el
// test; si no muerden, el test no prueba lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-examen-medico-1220.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { DatabaseSync } = require('node:sqlite');
const { JSDOM } = require('jsdom');

const APP = path.join(__dirname, '..');
// El log real de la consola: el extractor escribe en ella y el test la
// tapa mientras corren los checks.
const LOG_REAL = console.log;

function leer(rel) {
    return fs.readFileSync(path.join(APP, rel), 'utf8');
}

const ORIGINAL = {
    bridge: leer('main/seleccion-seguimiento-bridge.js'),
    sel: leer('modules/gestion-humana/seleccion/index.js'),
    preload: leer('preload.js')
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
    pruebas: { estado: 'realizado', fecha: '2026-12-10', resultado: 'PASA', nota: null },
    apto: { estado: 'realizado', fecha: '2026-12-11', resultado: 'PASA', nota: null },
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

function crearAspirante(db, etapas) {
    db.prepare(
        'INSERT INTO sel_aspirantes (id, empresa_id, nombre, cedula, celular, correo, cargo, ' +
        'fecha_inicio, periodo, etapas, apto_estado, apto_puntaje, proximo_contacto, observacion, ' +
        'etiquetas, prueba_psico, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
    ).run('sel_1', 'Aseplus', 'NOMBRE FICTICIO DE PRUEBA', '1000000000', '3216480746',
        'prueba@prueba.com', 'MESERO', '2026-12-01', '2026-12', JSON.stringify(etapas || ETAPAS_VACIAS),
        'apto', null, null, null, '[]', null, '2026-12-01', '2026-12-01');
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
        mod: mod,
        handlers: handlers,
        invoke: function (canal, payload) { return handlers[canal]({}, payload || {}); }
    };
}

function leerAspirante(puente) {
    const r = puente.invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus', periodo: 'todos' });
    if (!r || !r.success) return null;
    return (r.data.aspirantes || [])[0] || null;
}

// ═══════════════════════════════════════════════════════════════════
// LAS MUESTRAS (el texto de un PDF medico de verdad, recortado)
// ═══════════════════════════════════════════════════════════════════

const MUESTRA_MEDICA = [
    'IPS DE PRUEBA DEL CARIBE',
    '',
    'FECHA DE ATENCIÓN',
    '',
    '24/11/2026',
    '',
    'CONCEPTO MÉDICO OCUPACIONAL',
    '',
    'TIPO DE EVALUACIÓN REALIZADA',
    '',
    'X Ingreso Periódica programada Cambio de ocupación',
    '',
    'Departamento de la evaluación: ATLÁNTICO Ciudad de la evaluación: BARRANQUILLA Cargo: MESERO',
    '',
    '1. DATOS DEL PACIENTE',
    'PACIENTE: NOMBRE FICTICIO DE PRUEBA DOCUMENTO: CC 1000000000',
    '',
    'FECHA DE NAC: 22/05/1999 EDAD: 27 Años 6 Meses GENERO: Masculino',
    '',
    '3. EXÁMENES REALIZADOS',
    '',
    'EXAMEN MEDICO OSTEOMUSCULAR DE INGRESO, VISIOMETRIA',
    '',
    '6. CONCEPTO MÉDICO OCUPACIONAL',
    '',
    'Concepto Médico: Sin restricciones para el cargo',
    '',
    'Página 1 de 1',
    ''
].join('\n');

const TEXTO_QUE_NO_ES_MEDICO = [
    'Reporte de ventas interno',
    '',
    'Este documento no tiene datos de una persona ni de un examen medico.',
    '',
    'Total: 1.250.000 pesos',
    ''
].join('\n');

const EVIDENCIA = {
    tipo: 'certificado',
    archivo: 'concepto-medico.pdf',
    cedula: '1000000000',
    nombre: 'NOMBRE FICTICIO DE PRUEBA',
    cargo: 'MESERO',
    fecha: '2026-11-24',
    concepto: 'APTO'
};

// ═══════════════════════════════════════════════════════════════════
// LA VISTA (jsdom)
// ═══════════════════════════════════════════════════════════════════

function montarVista(A) {
    const dom = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
        { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
    const win = dom.window;
    const llamadas = { avance: [], errores: [], ok: [], lecturas: [] };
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
            return Promise.resolve({ success: true, data: { advertencias: [], aptoAutomatico: null } });
        },
        selLeerExamenMedico: function (p) {
            llamadas.lecturas.push(p);
            return Promise.resolve({ success: true, data: { examenMedico: EVIDENCIA, avisos: [] } });
        },
        selectPdfFile: function () { return Promise.resolve('C:\\pruebas\\concepto-medico.pdf'); }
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
    // El extractor de remisiones escribe en la consola real: se tapa
    // mientras corren los checks (el ruido no es del test).
    console.log = function () { };
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · EL CÓDIGO REAL ══ */
    ok('1) el puente registra el canal de lectura del examen',
        A.bridge.indexOf("['leerExamenMedico', _handlerLeerExamenMedico]") >= 0);
    ok('2) el puente REUSA los extractores que ya existen',
        A.bridge.indexOf("require('./evaluaciones-medicas-bridge.js')") >= 0 &&
        A.bridge.indexOf("require('../utils/remisionUtils.js')") >= 0);
    ok('3) la vista tiene el boton del examen en el modal',
        A.sel.indexOf('id="selg-exmed-btn"') >= 0 &&
        A.sel.indexOf('selLeerExamenMedico') >= 0);
    ok('4) la vista bloquea el guardado sin la lectura',
        A.sel.indexOf('_examenMedicoObligatorio(a, etapa, estado)') >= 0);
    ok('5) el preload expone el canal',
        A.preload.indexOf("selLeerExamenMedico: (payload) => ipcRenderer.invoke('leerExamenMedico', payload)") >= 0);

    /* ══ 2 · EL PUENTE: LA LECTURA ══ */
    const dbL = crearDb();
    crearAspirante(dbL, ETAPAS_VACIAS);
    const puenteL = montarPuente(dbL, A.bridge);

    ok('6) el canal existe', typeof puenteL.handlers.leerExamenMedico === 'function');
    const sinRuta = await puenteL.invoke('leerExamenMedico', {});
    ok('7) sin archivo se rechaza',
        sinRuta && sinRuta.success === false && sinRuta.error.code === 'INVALID_INPUT',
        JSON.stringify(sinRuta).slice(0, 140));
    const noPdf = await puenteL.invoke('leerExamenMedico', { pdfPath: 'C:\\pruebas\\hoja.xlsx' });
    ok('8) un archivo que no es PDF se rechaza',
        noPdf && noPdf.success === false && noPdf.error.code === 'INVALID_INPUT',
        JSON.stringify(noPdf).slice(0, 140));
    const noExiste = await puenteL.invoke('leerExamenMedico', { pdfPath: 'C:\\pruebas\\no-existe.pdf' });
    ok('9) un archivo que no existe se rechaza',
        noExiste && noExiste.success === false && noExiste.error.code === 'NOT_FOUND',
        JSON.stringify(noExiste).slice(0, 140));

    // La clasificación: qué documento es el que se leyó.
    const clasificar = puenteL.mod.exports._clasificarDocumentoMedico;
    ok('10) la clasificación está disponible en el puente', typeof clasificar === 'function');
    const docMedico = clasificar(MUESTRA_MEDICA, 'concepto-medico.pdf');
    ok('11) un documento medico se reconoce',
        !!docMedico && docMedico.cedula === '1000000000' &&
        String(docMedico.nombre).indexOf('NOMBRE FICTICIO') >= 0 &&
        String(docMedico.fecha).indexOf('2026-11-24') >= 0,
        JSON.stringify(docMedico));
    ok('12) el documento dice su concepto (el apto)',
        !!docMedico && String(docMedico.concepto).indexOf('APTO') >= 0,
        docMedico ? docMedico.concepto : 'sin documento');
    const noMedico = clasificar(TEXTO_QUE_NO_ES_MEDICO, 'reporte.pdf');
    ok('13) un texto que NO es un documento medico no se reconoce',
        !noMedico, JSON.stringify(noMedico));

    // La evidencia validada.
    const validar = puenteL.mod.exports._validarExamenMedico;
    ok('14) la evidencia necesita el tipo y el archivo',
        validar({ tipo: 'remision' }) === null &&
        validar({ tipo: 'inventado', archivo: 'x.pdf' }) === null &&
        validar({ tipo: 'certificado', archivo: 'x.pdf' }) !== null);
    ok('15) la evidencia validada queda normalizada',
        validar({ tipo: 'CERTIFICADO', archivo: 'x.pdf', cedula: ' 1000000000 ' }).cedula === '1000000000');

    /* ══ 3 · EL PUENTE: LA REGLA (la lectura es obligatoria) ══ */
    const db1 = crearDb();
    crearAspirante(db1, ETAPAS_VACIAS);
    const puente1 = montarPuente(db1, A.bridge);
    const sinLeer = puente1.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'examenes', estado: 'realizado', fecha: '2026-12-18',
        resultado: 'APTO', nota: 'Examen hecho', token: 'sesion'
    });
    ok('16) cerrar Examenes SIN leer el examen no se guarda',
        sinLeer && sinLeer.success === false && sinLeer.error && sinLeer.error.code === 'VALIDATION',
        JSON.stringify(sinLeer).slice(0, 160));
    ok('17) el error dice que falta la lectura',
        !!(sinLeer && sinLeer.error && sinLeer.error.extra && sinLeer.error.extra.errores.examenMedico),
        JSON.stringify(sinLeer && sinLeer.error ? sinLeer.error.extra : null));
    ok('18) no se escribe NADA (la etapa sigue pendiente y no hay evento)',
        leerEtapa(db1, 'examenes').estado === 'pendiente' &&
        eventosDe(db1).filter(function (e) { return e.etapa === 'examenes'; }).length === 0,
        JSON.stringify(leerEtapa(db1, 'examenes')));

    const conLeer = puente1.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'examenes', estado: 'realizado', fecha: '2026-12-18',
        resultado: 'APTO', nota: 'Examen hecho', token: 'sesion', examenMedico: EVIDENCIA
    });
    ok('19) cerrar Examenes CON la lectura se guarda',
        conLeer && conLeer.success === true, JSON.stringify(conLeer).slice(0, 160));
    const etapaCon = leerEtapa(db1, 'examenes');
    ok('20) la etapa queda REALIZADA',
        etapaCon.estado === 'realizado' && etapaCon.resultado === 'APTO',
        JSON.stringify(etapaCon));
    ok('21) la evidencia del examen queda en la etapa',
        !!etapaCon.examenMedico && etapaCon.examenMedico.tipo === 'certificado' &&
        etapaCon.examenMedico.cedula === '1000000000' &&
        etapaCon.examenMedico.archivo === 'concepto-medico.pdf',
        JSON.stringify(etapaCon.examenMedico));
    ok('22) el proceso avanza al paso 6 (Contratacion)',
        (leerAspirante(puente1) || {}).etapaActual === 'contratacion',
        (leerAspirante(puente1) || {}).etapaActual);
    ok('23) la evidencia vuelve con la etapa (al leerla)',
        !!((leerAspirante(puente1) || {}).etapas.examenes.examenMedico),
        JSON.stringify((leerAspirante(puente1) || {}).etapas.examenes));

    // Una fila VIEJA (la etapa ya realizada, sin la lectura) no se vuelve a pedir.
    const db2 = crearDb();
    crearAspirante(db2, etapasCon({
        examenes: { estado: 'realizado', fecha: '2026-12-15', resultado: 'REALIZADO' }
    }));
    const puente2 = montarPuente(db2, A.bridge);
    const vieja = puente2.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'examenes', estado: 'realizado', fecha: '2026-12-16',
        token: 'sesion'
    });
    ok('24) una etapa YA realizada (fila vieja) no se vuelve a pedir la lectura',
        vieja && vieja.success === true, JSON.stringify(vieja).slice(0, 140));

    // Una etapa que YA tiene la evidencia tampoco.
    const db3 = crearDb();
    crearAspirante(db3, etapasCon({
        examenes: { estado: 'realizado', fecha: '2026-12-15', resultado: 'APTO', examenMedico: EVIDENCIA }
    }));
    const puente3 = montarPuente(db3, A.bridge);
    const repetido = puente3.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'examenes', estado: 'realizado', fecha: '2026-12-16',
        token: 'sesion'
    });
    ok('25) una etapa que YA tiene la evidencia no se vuelve a pedir',
        repetido && repetido.success === true, JSON.stringify(repetido).slice(0, 140));
    ok('26) la evidencia NO se borra cuando el avance nuevo no la trae',
        !!leerEtapa(db3, 'examenes').examenMedico,
        JSON.stringify(leerEtapa(db3, 'examenes')));

    /* ══ 4 · LA VISTA ══ */
    const vista = montarVista(A);
    const comp = vista.comp;
    comp._hoyIso = function () { return '2026-12-18'; };
    const candidato = {
        id: 'sel_1', nombre: 'NOMBRE FICTICIO DE PRUEBA', cedula: '1000000000',
        cargo: 'MESERO', aptoEstado: 'apto', aptoPuntaje: null,
        etapas: etapasCon({}), etapaActual: 'examenes', procesoCerrado: false, noContinua: false
    };
    comp.aspirantes = [candidato];
    comp._eventos = [];
    comp._modalAvance('sel_1');
    const doc = vista.win.document;
    const zona = doc.querySelector('#selg-exmed');
    const botonExamen = doc.querySelector('#selg-exmed-btn');
    const selEtapa = doc.querySelector('#selg-av-etapa');
    const selEstado = doc.querySelector('#selg-av-estado');
    ok('27) el modal tiene la zona del examen y su boton',
        !!zona && !!botonExamen, zona ? 'zona' : 'sin zona');
    selEtapa.value = 'pruebas';
    selEtapa.dispatchEvent(new vista.win.Event('change'));
    ok('28) la zona es EMERGENTE (oculta en las demas etapas)',
        !!zona && zona.hidden === true, zona ? String(zona.hidden) : 'sin zona');
    selEtapa.value = 'examenes';
    selEtapa.dispatchEvent(new vista.win.Event('change'));
    ok('29) la zona aparece cuando la etapa es Examenes medicos',
        !!zona && zona.hidden === false, zona ? String(zona.hidden) : 'sin zona');
    const preview = doc.querySelector('#selg-av-preview');
    ok('30) el modal anticipa que hay que leer el examen',
        !!preview && String(preview.textContent).indexOf('leer el examen') >= 0,
        preview ? String(preview.textContent).slice(0, 160) : 'sin preview');

    // Guardar sin leer: el modal lo bloquea.
    selEstado.value = 'realizado';
    selEstado.dispatchEvent(new vista.win.Event('change'));
    const botonGuardar = doc.querySelector('[data-action="save"]');
    botonGuardar.click();
    const aviso = doc.querySelector('#selg-aviso');
    ok('31) sin la lectura el modal NO guarda',
        vista.llamadas.avance.length === 0, JSON.stringify(vista.llamadas.avance).slice(0, 140));
    ok('32) el modal lo dice en rojo',
        !!aviso && aviso.hidden === false &&
        String(aviso.textContent).indexOf('lee el examen') >= 0,
        aviso ? String(aviso.textContent).slice(0, 160) : 'sin aviso');

    // Leer el examen: el boton llama al canal y deja la evidencia.
    if (botonExamen && typeof botonExamen.onclick === 'function') await botonExamen.onclick();
    ok('33) el boton pide el PDF por el canal nuevo',
        vista.llamadas.lecturas.length === 1 &&
        String(vista.llamadas.lecturas[0].pdfPath).indexOf('concepto-medico.pdf') >= 0,
        JSON.stringify(vista.llamadas.lecturas));
    const msg = doc.querySelector('#selg-exmed-msg');
    ok('34) la zona dice que se leyo el documento',
        !!msg && msg.hidden === false && String(msg.textContent).indexOf('leído') >= 0,
        msg ? String(msg.textContent).slice(0, 160) : 'sin mensaje');
    botonGuardar.click();
    botonGuardar.click();
    ok('35) con la lectura el modal guarda y manda la evidencia',
        vista.llamadas.avance.length === 1 &&
        !!vista.llamadas.avance[0].examenMedico &&
        vista.llamadas.avance[0].examenMedico.cedula === '1000000000',
        JSON.stringify(vista.llamadas.avance).slice(0, 200));

    // 📦1223 · El boton del examen va DENTRO de la linea de tiempo: la
    // linea del examen que se leyo. Arriba del expediente no hay tarjetas.
    comp.aspirantes = [{ id: 'sel_1', nombre: 'PRUEBA', cedula: '1000000000',
        cargo: 'MESERO', aptoEstado: 'apto', aptoPuntaje: null,
        etapas: etapasCon({ examenes: { estado: 'realizado', fecha: '2026-12-18', resultado: 'APTO', examenMedico: EVIDENCIA } }),
        etapaActual: 'contratacion', procesoCerrado: false, noContinua: false }];
    comp._renderExpediente(comp.aspirantes[0], [{
        id: 'ev_1', tipo: 'etapa', etapa: 'examenes', fecha: '2026-12-18',
        texto: 'APTO', etapasEstado: 'realizado'
    }]);
    const elTl = doc.querySelector('#selg-exp .selg-tl');
    const linea = elTl ? String(elTl.innerHTML) : '';
    ok('36) el boton del examen esta en la linea de tiempo',
        linea.indexOf('data-selg-accion="examen-medico"') >= 0 &&
        linea.indexOf('Ver información') >= 0 &&
        linea.indexOf('EXAMEN LEÍDO') < 0,
        linea.slice(0, 200));

    console.log = LOG_REAL;
    return { checks: checks, total: checks.length, rojos: checks.filter(function (c) { return !c.c; }) };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'el puente deja de exigir la lectura del examen',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (p.etapa === 'examenes' && p.estado === 'realizado') {\n" +
                "    var etapaExamenes = a.etapas && a.etapas.examenes;",
                "  if (false) {\n" +
                "    var etapaExamenes = a.etapas && a.etapas.examenes;");
        }
    },
    {
        nombre: 'la lectura no reconoce el documento medico',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (cert && (cert.cedula || cert.trabajador)) {",
                "  if (false) {");
        }
    },
    {
        nombre: 'la lectura acepta cualquier texto',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (remisionOk) {",
                "  if (true) {");
        }
    },
    {
        nombre: 'la evidencia no se guarda en la etapa',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (evidencia) etapas[etapa].examenMedico = evidencia;\n" +
                "  else if (evidenciaPrevia) etapas[etapa].examenMedico = evidenciaPrevia;",
                "  // la evidencia no se guarda");
        }
    },
    {
        nombre: 'la evidencia se borra cuando el avance nuevo no la trae',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (evidencia) etapas[etapa].examenMedico = evidencia;\n" +
                "  else if (evidenciaPrevia) etapas[etapa].examenMedico = evidenciaPrevia;",
                "  if (evidencia) etapas[etapa].examenMedico = evidencia;");
        }
    },
    {
        nombre: 'la vista no bloquea el guardado sin la lectura',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      if (self._examenMedicoObligatorio(a, etapa, estado) && !examenMedico && !evidenciaPrevia) {",
                "      if (false) {");
        }
    },
    {
        nombre: 'la zona del examen aparece siempre (deja de ser emergente)',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      zonaExamen.hidden = !esEtapa;",
                "      zonaExamen.hidden = false;");
        }
    },
    {
        nombre: 'el boton de leer el examen desaparece',
        muta: function (A) {
            A.sel = mutar(A.sel,
                'id="selg-exmed-btn"',
                'id="selg-exmed-btnX"');
        }
    },
    {
        nombre: 'el preload no expone el canal de lectura',
        muta: function (A) {
            A.preload = mutar(A.preload,
                "  selLeerExamenMedico: (payload) => ipcRenderer.invoke('leerExamenMedico', payload),",
                "  // sin canal");
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// EL CORREDOR
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1220 · el examen médico se lee (selección) ═══\n');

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
        const A = { bridge: ORIGINAL.bridge, sel: ORIGINAL.sel, preload: ORIGINAL.preload };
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
    console.log('\n✅ El examen médico se LEE antes de avanzar:\n' +
        '   · el botón del modal lee el PDF (remisión o certificado de aptitud)\n' +
        '   · la lectura es obligatoria para cerrar la etapa de exámenes\n' +
        '   · lo que ya está escrito no se borra ni se vuelve a pedir');
    process.exit(0);
})();
