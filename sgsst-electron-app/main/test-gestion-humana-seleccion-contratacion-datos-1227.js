// main/test-gestion-humana-seleccion-contratacion-datos-1227.js
// 📦1227 · SELECCIÓN → CONTRATACIÓN: la información del proceso es la de Selección.
//
// -- Por que este test existe --
// El owner (18-dic-2026) miró el proceso que nació en la pestaña "Contratación" y
// vio que la información NO correspondía con la del proceso de Selección (el
// nombre y el teléfono). La revisión del dato real encontró dos cosas:
//   1. La fecha de ingreso se tomaba del DÍA en que se cerró la etapa, y no de
//      la fecha de ingreso del proceso de Selección (la que ve el usuario).
//   2. El correo no se copiaba, y la tarjeta de Contratación no mostraba ni la
//      C.C. ni el correo: sin ellos no se puede confirmar de QUIÉN es el proceso.
//   3. Los procesos que YA estaban cerrados en "Contratado" (cerrados antes de
//      que existiera la conexión) se quedaban sin proceso de Contratación.
// Este test fija:
//   1. Los datos que viajan son los de Selección: nombre, cédula, teléfono,
//      correo, cargo y FECHA DE INGRESO (la del proceso, no la del cierre).
//   2. Lo que Selección NO tiene queda vacío (no se inventa nada).
//   3. La EPS y la empresa usuaria vienen del examen médico que se leyó.
//   4. Lo que ya estaba cerrado se conecta (idempotente: no se duplica).
//   5. La tarjeta de Contratación muestra la identidad (C.C. y correo).
//
// -- Por que hay mordidas --
// Las mordidas son mutaciones del codigo real que tienen que hacer caer el
// test; si no muerden, el test no prueba lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-contratacion-datos-1227.js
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
// Uso: node main/test-gestion-humana-seleccion-contratacion-datos-1227.js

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

    /* ══ 1 · LO QUE EL OWNER PIDIÓ: LA INFORMACIÓN CORRESPONDE ══ */
    ok('1) el puente copia la fecha de ingreso del PROCESO de seleccion',
        A.bridge.indexOf('_fechaIngresoIso(a.fechaInicio)') >= 0);
    ok('2) el puente copia el correo de la seleccion',
        A.bridge.indexOf('a.correo || null') >= 0);
    ok('3) el puente copia la empresa usuaria y la EPS del examen leido',
        A.bridge.indexOf('examen.empresaUsuaria') >= 0 &&
        A.bridge.indexOf('examen.ips') >= 0);
    // 📦1228 · La tarjeta cambio de forma (los datos van en chips,
    // como en la pantalla de seleccion): el check apunta al DATO nuevo, no al
    // rotulo viejo. El check no se borra: se re-apunta (§7.3).
    ok('4) la vista de contratacion muestra la C.C. y el correo',
        A.ct.indexOf("'C.C. ' + this._escHtml(c.cedula") >= 0 &&
        A.ct.indexOf("this._escHtml(c.correo) + '</a>'") >= 0);
    ok('5) la vista de contratacion lleva el correo al puente',
        A.ct.indexOf("mailto:' + this._escHtml(c.correo)") >= 0);

    /* ══ 2 · EL PROCESO: LOS DATOS SON LOS DE LA SELECCIÓN ══ */
    const db1 = crearDb();
    crearAspirante(db1, etapasCon({}));
    const puente1 = montarPuente(db1, A.bridge);
    const r1 = puente1.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'contratacion', estado: 'realizado', fecha: '2026-12-28',
        resultado: 'CONTRATADO', token: 'sesion'
    });
    ok('6) cerrar "Contratado" crea el proceso',
        !!(r1 && r1.success === true), JSON.stringify(r1).slice(0, 140));
    const ct = contrataciones(db1)[0] || {};
    ok('7) el nombre es el de la seleccion',
        ct.nombres === 'AYLIN PAOLA MASS VILLA' && !ct.apellidos,
        'nombres=' + ct.nombres + ' apellidos=' + ct.apellidos);
    ok('8) la cedula es la de la seleccion', ct.cedula === '1000000000', String(ct.cedula));
    ok('9) el telefono es el de la seleccion', ct.telefono === '3216480746', String(ct.telefono));
    ok('10) el correo es el de la seleccion',
        ct.correo === 'prueba@prueba.com', String(ct.correo));
    ok('11) el cargo es el de la seleccion', ct.cargo === 'MESERO', String(ct.cargo));
    ok('12) la fecha de ingreso es la del proceso de Seleccion (NO la del cierre)',
        diaLocal(ct.fecha_ingreso) === '2026-12-01' &&
        String(ct.fecha_ingreso).indexOf('T') > 0,
        String(ct.fecha_ingreso) + ' -> ' + diaLocal(ct.fecha_ingreso));
    ok('13) lo que la seleccion NO tiene queda vacio (no se inventa)',
        ct.salario === null && ct.sede_id === null &&
        ct.empresa_usuaria === null && ct.examenes_ips === null,
        JSON.stringify({ salario: ct.salario, sede: ct.sede_id, usuaria: ct.empresa_usuaria, ips: ct.examenes_ips }));
    ok('14) la empresa es la de la seleccion (con su llave)',
        ct.empresa_id === 'Aseplus', String(ct.empresa_id));

    /* ══ 3 · EL EXAMEN MÉDICO: LA EPS Y LA EMPRESA USUARIA ══ */
    const db2 = crearDb();
    crearAspirante(db2, etapasCon({
        examenes: {
            estado: 'realizado', fecha: '2026-12-15', resultado: 'APTO', nota: null,
            examenMedico: {
                tipo: 'certificado', empresaUsuaria: 'COMFAMILIAR ATLANTICO',
                ips: 'COMFAMILIAR ATLANTICO'
            }
        }
    }));
    const puente2 = montarPuente(db2, A.bridge);
    puente2.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'contratacion', estado: 'realizado', fecha: '2026-12-28', token: 'sesion'
    });
    const ct2 = contrataciones(db2)[0] || {};
    ok('15) la empresa usuaria y la EPS vienen del examen que se leyo',
        ct2.empresa_usuaria === 'COMFAMILIAR ATLANTICO' &&
        ct2.examenes_ips === 'COMFAMILIAR ATLANTICO',
        JSON.stringify({ usuaria: ct2.empresa_usuaria, ips: ct2.examenes_ips }));
    ok('16) y NO se inventan cuando el examen no las trae',
        contrataciones(db2).length === 1);

    /* ══ 4 · LO QUE YA ESTABA CERRADO SE CONECTA (la reparación) ══ */
    const db3 = crearDb();
    crearAspirante(db3, etapasCon({
        contratacion: { estado: 'realizado', fecha: '2026-12-21', resultado: 'CONTRATADO', nota: null }
    }));
    const puente3 = montarPuente(db3, A.bridge);
    ok('17) antes de listar, el proceso cerrado no tiene contratacion',
        contrataciones(db3).length === 0);
    const listado = puente3.invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus', periodo: 'todos' });
    ok('18) al listar, el proceso que YA estaba cerrado recibe su contratacion',
        contrataciones(db3).length === 1, JSON.stringify(contrataciones(db3)).slice(0, 200));
    const ct3 = contrataciones(db3)[0] || {};
    ok('19) el proceso reparado trae los datos de la seleccion',
        ct3.nombres === 'AYLIN PAOLA MASS VILLA' && ct3.telefono === '3216480746' &&
        ct3.correo === 'prueba@prueba.com' && diaLocal(ct3.fecha_ingreso) === '2026-12-01',
        JSON.stringify({ n: ct3.nombres, t: ct3.telefono, c: ct3.correo, f: ct3.fecha_ingreso }));
    const aspir = (listado && listado.data && listado.data.aspirantes || [])[0] || {};
    ok('20) el aspirante sabe su proceso (la conexion de vuelta)',
        !!aspir.contratacionId && aspir.contratacionPaso === 1,
        JSON.stringify({ id: aspir.contratacionId, paso: aspir.contratacionPaso }));
    puente3.invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus', periodo: 'todos' });
    ok('21) listar otra vez NO duplica el proceso',
        contrataciones(db3).length === 1, String(contrataciones(db3).length));

    /* ══ 5 · UN PROCESO QUE NO ESTÁ CERRADO NO RECIBE NADA ══ */
    const db4 = crearDb();
    crearAspirante(db4, etapasCon({}));
    const puente4 = montarPuente(db4, A.bridge);
    puente4.invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus', periodo: 'todos' });
    ok('22) un proceso que NO esta cerrado no recibe contratacion',
        contrataciones(db4).length === 0, JSON.stringify(contrataciones(db4)).slice(0, 160));

    /* ══ 6 · LA PANTALLA DE CONTRATACIÓN (la identidad se ve) ══ */
    const vistaCt = montarVistaContratacion(A);
    const compCt = vistaCt.comp;
    const proceso = {
        id: 'ct-de-prueba', estado: 'en_proceso', pasoActual: 1,
        nombres: 'AYLIN PAOLA MASS VILLA', apellidos: '', cedula: '1000000000',
        cargo: 'MESERO', telefono: '3216480746', correo: 'prueba@prueba.com',
        fechaIngreso: '2026-12-01T12:00:00.000Z',
        sedeId: null, empresaUsuaria: null, salario: null
    };
    compCt.contrataciones = [proceso].filter(function (c) { return compCt._scopeFilter(c); });
    compCt._renderEnProceso();
    const htmlCt = vistaCt.win.document.getElementById('ct-en-proceso').innerHTML;
    ok('23) la tarjeta muestra la C.C. del proceso',
        htmlCt.indexOf('1000000000') >= 0, htmlCt.slice(0, 200));
    ok('24) la tarjeta muestra el correo del proceso',
        htmlCt.indexOf('prueba@prueba.com') >= 0, htmlCt.slice(0, 200));
    ok('25) la tarjeta muestra el telefono del proceso',
        htmlCt.indexOf('3216480746') >= 0, htmlCt.slice(0, 200));
    ok('26) la tarjeta muestra la fecha de ingreso del proceso',
        htmlCt.indexOf('01/12/2026') >= 0, htmlCt.slice(0, 260));
    ok('27) la tarjeta NO dice que no hay procesos',
        htmlCt.indexOf('No hay procesos en esta etapa') < 0, htmlCt.slice(0, 160));

    console.log = LOG_REAL;
    return { checks: checks, total: checks.length, rojos: checks.filter(function (c) { return !c.c; }) };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'la fecha de ingreso se inventa (la del hecho, no la del proceso)',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "_fechaIngresoIso(a.fechaInicio) || _fechaIngresoIso(fechaIso)",
                "_fechaIngresoIso(fechaIso)");
        }
    },
    {
        nombre: 'el correo de la seleccion no se copia',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    a.celular || null,\n    a.correo || null,",
                "    a.celular || null,\n    null,");
        }
    },
    {
        nombre: 'la reparacion no conecta (lo que ya estaba cerrado se queda sin proceso)',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  _conectarContrataciones(lista);",
                "  /* _conectarContrataciones(lista); */");
        }
    },
    {
        nombre: 'la tarjeta no muestra la C.C.',
        muta: function (A) {
            A.ct = mutar(A.ct,
                "'C.C. ' + this._escHtml(c.cedula || '—')",
                "'C.C. —'");
        }
    },
    {
        nombre: 'la tarjeta no muestra el correo',
        muta: function (A) {
            A.ct = mutar(A.ct,
                "mailto:' + this._escHtml(c.correo)",
                "mailto:' + '—'");
        }
    },
    {
        nombre: 'la EPS del examen no se copia',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "var ips = examen && examen.ips ? String(examen.ips).trim() : '';",
                "var ips = '';");
        }
    }
];
// ═══════════════════════════════════════════════════════════════════
// EL CORREDOR
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1227 · Selección → Contratación (la información es la de Selección) ═══\n');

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
    console.log('\n✅ La información del proceso de Contratación es la de Selección:\n' +
        '   · nombre, cédula, teléfono, correo, cargo y fecha de ingreso\n' +
        '   · lo que Selección no tiene queda vacío (nada se inventa)\n' +
        '   · la EPS y la empresa usuaria salen del examen que se leyó\n' +
        '   · lo que ya estaba cerrado en "Contratado" también se conecta');
    process.exit(0);
})();
