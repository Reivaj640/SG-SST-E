// main/test-seleccion-perfil-1175.js
// 📦1175 · Los PARÁMETROS DE ACEPTACIÓN: los criterios con los que la app
// SUGIERE el veredicto de la prueba psicotécnica.
//
// -- Por que este test existe --
// El informe del proveedor NO trae veredicto: los criterios tienen que ser
// de la EMPRESA. Este test fija lo que de esa automatizacion NO se puede
// romper:
//
//   1. Los criterios se comparan con los NIVELES del informe (Bajo · Medio ·
//      Alto · Muy alto), no con numeros inventados.
//   2. Un perfil sin criterios NO evalua: el veredicto es de la persona.
//   3. Un dato que el informe NO trae no cuenta como incumplimiento: no se
//      puede incumplir algo que no se midio.
//   4. El perfil es GLOBAL por empresa y VERSIONADO: cambiarlo no borra el
//      anterior (la decision de un proceso conserva su perfil).
//   5. La app SUGIERE: la persona confirma. Y guardar un veredicto NO
//      cierra el proceso (el cierre es un acto aparte, con su motivo).
//
// -- Por que hay mordidas --
// Un test que solo dice "no esta" no prueba nada: las mordidas son mutaciones
// del codigo real que DEBEN hacer caer este test.
//
// Uso: node main/test-seleccion-perfil-1175.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');

const APP = path.join(__dirname, '..');

function leer(rel) {
    const p = path.join(APP, rel);
    if (!fs.existsSync(p)) return null;
    return fs.readFileSync(p, 'utf8');
}

const ORIGINAL = {
    schema: leer('main/gestion-humana-schema-sql.js'),
    bridge: leer('main/seleccion-seguimiento-bridge.js'),
    motor: leer('utils/seleccionPerfilAceptacion.js'),
    preload: leer('preload.js'),
    sel: leer('modules/gestion-humana/seleccion/index.js'),
    selCss: leer('modules/gestion-humana/seleccion/index.css'),
    idx: leer('index.html')
};

// Mutar sin usar String.replace con $ (trampa del PROMPT.md).
function mutar(texto, antes, despues) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' + String(antes).slice(0, 70));
    }
    return partes.join(despues);
}

// -- El barrido de CJK / cirilico / hangul (los rangos, por code point) -------
function barrido(s) {
    const malas = [];
    for (const c of String(s || '')) {
        const q = c.codePointAt(0);
        const esCJK = (q >= 0x4e00 && q <= 0x9fff) || (q >= 0x3400 && q <= 0x4dbf) ||
                      (q >= 0xf900 && q <= 0xfaff) || (q >= 0x3000 && q <= 0x303f) ||
                      (q >= 0xff00 && q <= 0xffef);
        const esCirilico = (q >= 0x0400 && q <= 0x04ff) || (q >= 0x0500 && q <= 0x052f);
        const esHangul = (q >= 0xac00 && q <= 0xd7af) || (q >= 0x1100 && q <= 0x11ff) ||
                         (q >= 0x3130 && q <= 0x318f);
        if (esCJK || esCirilico || esHangul) malas.push({ cp: 'U+' + q.toString(16).toUpperCase() });
    }
    return malas;
}

// ═══════════════════════════════════════════════════════════════════
// UNA BASE DE MENTIRA: el test NO abre la base de datos (§7.7).
// ═══════════════════════════════════════════════════════════════════

function crearDb() {
    const filas = {};
    const eventos = [];
    const perfiles = [];

    const db = {
        filas: filas,
        eventos: eventos,
        perfiles: perfiles,
        prepare: function (sql) {
            const s = String(sql);
            return {
                get: function (arg) {
                    if (s.indexOf('FROM sel_aspirantes WHERE id =') >= 0) return filas[arg] || null;
                    if (s.indexOf('MAX(version)') >= 0) {
                        const vs = perfiles.filter(function (f) { return f.empresa_id === arg; })
                            .map(function (f) { return Number(f.version); });
                        return { v: vs.length ? Math.max.apply(Math, vs) : 0 };
                    }
                    if (s.indexOf('FROM sel_perfil_aceptacion WHERE empresa_id =') >= 0 &&
                        s.indexOf('vigente = 1') >= 0) {
                        const encontrados = perfiles.filter(function (f) {
                            return f.empresa_id === arg && Number(f.vigente) === 1;
                        });
                        return encontrados.length ? encontrados[0] : null;
                    }
                    // La tabla companies no existe en esta base: el puente cae al
                    // nombre recibido (y asi se prueba el aislamiento).
                    throw new Error('tabla desconocida: ' + s.slice(0, 40));
                },
                all: function (arg) {
                    if (s.indexOf('FROM sel_aspirantes WHERE empresa_id =') >= 0) {
                        return Object.keys(filas)
                            .map(function (k) { return filas[k]; })
                            .filter(function (r) { return r.empresa_id === arg; });
                    }
                    if (s.indexOf('FROM sel_perfil_aceptacion WHERE empresa_id =') >= 0) {
                        return perfiles.filter(function (f) { return f.empresa_id === arg; })
                            .sort(function (a, b) { return Number(b.version) - Number(a.version); });
                    }
                    return [];
                },
                run: function () {
                    const a = Array.prototype.slice.call(arguments);
                    if (s.indexOf('INSERT INTO sel_eventos') >= 0) {
                        eventos.push({ tipo: a[2], etapa: a[3], fecha: a[4], texto: a[5] });
                        return { changes: 1 };
                    }
                    if (s.indexOf('INSERT INTO sel_perfil_aceptacion') >= 0) {
                        // El 'vigente' va como literal (1) en el SQL: los
                        // parametros empiezan despues de el.
                        const mapa = {
                            id: 0, empresa_id: 1, version: 2, perfil_disc: 3, disc_min: 4,
                            disc_max: 5, anclas_min: 6, dominantes_req: 7, dominantes_excl: 8,
                            patron_req: 9, nota: 10, creado_por: 11, creado_en: 12,
                            created_at: 13, updated_at: 14
                        };
                        const fila = { vigente: 1 };
                        Object.keys(mapa).forEach(function (col) { fila[col] = a[mapa[col]]; });
                        perfiles.push(fila);
                        return { changes: 1 };
                    }
                    if (s.indexOf('UPDATE sel_perfil_aceptacion') === 0) {
                        const emp = a[a.length - 1];
                        const set = s.slice(s.indexOf('SET ') + 4, s.indexOf(' WHERE empresa_id ='));
                        let pos = 0;
                        set.split(',').forEach(function (frag) {
                            const eq = frag.indexOf('=');
                            const col = frag.slice(0, eq).trim();
                            const valor = frag.slice(eq + 1).trim();
                            perfiles.forEach(function (f) {
                                if (f.empresa_id !== emp) return;
                                if (valor === '?') { f[col] = a[pos]; pos++; }
                                else if (valor.toUpperCase() === 'NULL') { f[col] = null; }
                                else { f[col] = /^-?\d+$/.test(valor) ? Number(valor) : valor; }
                            });
                        });
                        return { changes: 1 };
                    }
                    if (s.indexOf('UPDATE sel_aspirantes') === 0) {
                        const set = s.slice(s.indexOf('SET ') + 4, s.indexOf(' WHERE id ='));
                        const fila = filas[a[a.length - 1]];
                        let pos = 0;
                        set.split(',').forEach(function (frag) {
                            const eq = frag.indexOf('=');
                            const col = frag.slice(0, eq).trim();
                            const valor = frag.slice(eq + 1).trim();
                            if (valor.toUpperCase() === 'NULL') { fila[col] = null; return; }
                            fila[col] = a[pos];
                            pos++;
                        });
                        return { changes: 1 };
                    }
                    return { changes: 0 };
                }
            };
        }
    };
    return db;
}

function filaAspirante(id) {
    const etapas = {};
    ['memo', 'entrevista', 'pruebas', 'apto', 'examenes', 'contratacion'].forEach(function (e) {
        etapas[e] = { estado: 'pendiente', fecha: null, resultado: null, nota: null };
    });
    return {
        id: id, empresa_id: 'Aseplus', nombre: 'Garcias Lagares Juan Pablo',
        cedula: '1045326587', celular: '3216480746', correo: 'jrf@gmail.com', cargo: 'Analista',
        fecha_inicio: '2026-12-01', etapas: JSON.stringify(etapas), apto_estado: 'pendiente',
        apto_puntaje: null, proximo_contacto: null, observacion: null, etiquetas: '[]',
        eliminado_en: null, eliminado_por: null, motivo_baja: null,
        prueba_psico: null, no_continua_en: null, no_continua_motivo: null, no_continua_por: null,
        created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z'
    };
}

// El motor se EVALUA desde su texto (asi una mordida se ejecuta).
function montarMotor(fuente) {
    const mod = { exports: {} };
    const sandbox = {
        module: mod, exports: mod.exports, require: require,
        console: { log: function () { }, warn: function () { }, error: function () { } },
        process: process, Date: Date, JSON: JSON, Math: Math,
        String: String, Number: Number, Array: Array, Object: Object, RegExp: RegExp, Error: Error,
        parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN
    };
    vm.createContext(sandbox);
    vm.runInContext(fuente, sandbox, { filename: 'seleccionPerfilAceptacion.js' });
    return mod.exports;
}

// Monta el puente con una base de mentira y devuelve los canales.
// `mods` reemplaza un modulo del puente (el extractor del PDF, para poder
// ejercitar el canal del informe sin un PDF de verdad).
function montarPuente(db, fuente, mods) {
    const mod = { exports: {} };
    const sandbox = {
        module: mod, exports: mod.exports,
        require: function (id) {
            if (mods && mods[id]) return mods[id];
            return require(id);
        },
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
    const puente = mod.exports;
    const handlers = {};
    puente.registerSeleccionSeguimientoHandlers.init({
        handle: function (canal, fn) { handlers[canal] = fn; }
    });
    puente.registerSeleccionSeguimientoHandlers(
        { getPath: function () { return require('os').tmpdir(); } },
        {
            getDb: function () { return db; },
            validateSession: function () { return { ok: true, user: { id: 1, full_name: 'Javier' } }; }
        }
    );
    return { puente: puente, handlers: handlers };
}

// La vista en un vm (no ejecuta nada al cargarse: solo define la clase).
function compilaVista(sel) {
    const sandbox = {
        console: { log: function () { }, warn: function () { }, error: function () { } },
        setTimeout: setTimeout, clearTimeout: clearTimeout,
        document: { body: { style: {} }, createElement: function () { return { style: {}, appendChild: function () { } }; } },
        localStorage: { getItem: function () { return null; }, setItem: function () { } },
        Promise: Promise, Math: Math, Date: Date, JSON: JSON, Number: Number, String: String,
        Array: Array, Object: Object, Boolean: Boolean, RegExp: RegExp, Error: Error,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Map: Map, Set: Set, Intl: Intl
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(sel, sandbox, { filename: 'seleccion/index.js' });
    return sandbox;
}

// ═══════════════════════════════════════════════════════════════════
// LOS DATOS DEL INFORME REAL (la salida del extractor del 📦1174)
// ═══════════════════════════════════════════════════════════════════

const DATOS = {
    nombre: 'Garcias Lagares Juan Pablo',
    proveedor: 'Ancla de Carrera + DISC',
    anclas: [
        { nombre: 'Servicio-Dedicación', puntaje: 5.8, nivel: 'Muy alto', reconocido: true },
        { nombre: 'Seguridad-Estabilidad', puntaje: 5.4, nivel: 'Muy alto', reconocido: true },
        { nombre: 'Puro Reto-Desafíos', puntaje: 5.2, nivel: 'Muy alto', reconocido: true },
        { nombre: 'Técnico Funcional', puntaje: 4.8, nivel: 'Alto', reconocido: true },
        { nombre: 'Autonomía-Independencia', puntaje: 4, nivel: 'Alto', reconocido: true },
        { nombre: 'Estilo de Vida', puntaje: 4, nivel: 'Alto', reconocido: true },
        { nombre: 'Dirección General', puntaje: 3.6, nivel: 'Moderado', reconocido: true },
        { nombre: 'Creatividad Emprendedora', puntaje: 3.6, nivel: 'Moderado', reconocido: true }
    ],
    dominantes: 'S, C',
    dominantesNombres: ['Estable', 'Cumplimiento'],
    patron: 'Perfeccionista',
    experiencia: '6 años',
    fase: 'Aspiración',
    disc: {
        d: { personal: { valor: 3, nivel: 'Bajo' }, laboral: { valor: 10, nivel: 'Bajo' }, combinado: { valor: 2, nivel: 'Bajo' } },
        i: { personal: { valor: 16, nivel: 'Bajo' }, laboral: { valor: 95, nivel: 'Alto' }, combinado: { valor: 60, nivel: 'Alto' } },
        s: { personal: { valor: 95, nivel: 'Alto' }, laboral: { valor: 90, nivel: 'Alto' }, combinado: { valor: 91, nivel: 'Alto' } },
        c: { personal: { valor: 95, nivel: 'Alto' }, laboral: { valor: 93, nivel: 'Alto' }, combinado: { valor: 96, nivel: 'Alto' } }
    }
};

// Un perfil que el informe CUMPLE y uno que NO.
const PERFIL_CUMPLE = {
    version: 1, perfilDisc: 'laboral',
    discMin: { s: 'Alto', c: 'Alto' },
    discMax: { d: 'Bajo' },
    anclasMin: [{ nombre: 'Servicio-Dedicación', nivel: 'Muy alto' }],
    dominantesReq: ['S', 'C'], dominantesExcl: [], patronReq: []
};
const PERFIL_NO_CUMPLE = {
    version: 1, perfilDisc: 'laboral',
    discMin: { s: 'Muy alto' },
    discMax: {}, anclasMin: [],
    dominantesReq: [], dominantesExcl: [], patronReq: []
};

// ═══════════════════════════════════════════════════════════════════
// LA CORRIDA
// ═══════════════════════════════════════════════════════════════════

function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    const schema = A.schema || '';
    const bridge = A.bridge || '';
    const preload = A.preload || '';
    const sel = A.sel || '';
    const selCss = A.selCss || '';

    /* ══ 1 · EL MOTOR ══ */
    const motor = montarMotor(A.motor || '');
    ok('1) el motor conoce los niveles del DISC',
        motor.normalizarNivel('Alto', 'disc') === 'Alto' &&
        motor.normalizarNivel('ALTO', 'disc') === 'Alto' &&
        motor.normalizarNivel('Medio', 'disc') === 'Medio');
    ok('2) el motor conoce los niveles de las anclas ("Medio" = "Moderado")',
        motor.normalizarNivel('Moderado', 'ancla') === 'Moderado' &&
        motor.normalizarNivel('Medio', 'ancla') === 'Moderado');
    ok('3) un nivel que no existe NO se compara (no se inventa)',
        motor.normalizarNivel('Excelente', 'disc') === null &&
        motor.compararNiveles('Excelente', 'Alto', 'disc') === null);
    ok('4) los niveles se comparan en orden',
        motor.compararNiveles('Bajo', 'Alto', 'disc') === -1 &&
        motor.compararNiveles('Muy alto', 'Alto', 'disc') === 1 &&
        motor.compararNiveles('Alto', 'Alto', 'disc') === 0);

    const cumple = motor.evaluarPerfil(DATOS, PERFIL_CUMPLE);
    ok('5) un perfil que el informe cumple devuelve "cumple"',
        cumple && cumple.cumple === true && cumple.criterios.length >= 4,
        cumple ? JSON.stringify(cumple.criterios.map(function (c) { return c.clave + ':' + c.ok; })) : 'null');
    ok('6) el motivo del "cumple" nombra el perfil',
        cumple && cumple.motivo.indexOf('Cumple el perfil de aceptación') >= 0 &&
        cumple.motivo.length <= 280,
        cumple ? cumple.motivo : 'null');
    const noCumple = motor.evaluarPerfil(DATOS, PERFIL_NO_CUMPLE);
    ok('7) un perfil que el informe NO cumple devuelve "no cumple"',
        noCumple && noCumple.cumple === false && noCumple.incumplidos.length === 1,
        noCumple ? JSON.stringify(noCumple.incumplidos) : 'null');
    ok('8) el motivo del "no cumple" CITA el criterio que fallo',
        noCumple && noCumple.motivo.indexOf('Serenidad') >= 0 &&
        noCumple.motivo.indexOf('exige') >= 0 && noCumple.motivo.length <= 280,
        noCumple ? noCumple.motivo : 'null');
    ok('9) un perfil SIN criterios no evalua (el veredicto es de la persona)',
        motor.evaluarPerfil(DATOS, { version: 1, perfilDisc: 'laboral' }) === null);
    const conAnclaAusente = motor.evaluarPerfil(DATOS, {
        version: 1, perfilDisc: 'laboral',
        anclasMin: [{ nombre: 'Liderazgo-Flexibilidad', nivel: 'Muy alto' }]
    });
    ok('10) un dato que el informe NO trae NO cuenta como incumplimiento',
        conAnclaAusente && conAnclaAusente.cumple === true &&
        conAnclaAusente.criterios[0].ok === null,
        conAnclaAusente ? JSON.stringify(conAnclaAusente.criterios) : 'null');
    ok('11) las dominantes exigidas se comparan',
        motor.evaluarPerfil(DATOS, { version: 1, perfilDisc: 'laboral', dominantesReq: ['S', 'C'] }).cumple === true &&
        motor.evaluarPerfil(DATOS, { version: 1, perfilDisc: 'laboral', dominantesReq: ['D'] }).cumple === false);
    ok('12) el patron se compara',
        motor.evaluarPerfil(DATOS, { version: 1, perfilDisc: 'laboral', patronReq: ['Perfeccionista'] }).cumple === true &&
        motor.evaluarPerfil(DATOS, { version: 1, perfilDisc: 'laboral', patronReq: ['Promotor'] }).cumple === false);
    ok('13) el perfil dice que perfil DISC se evalua',
        motor.evaluarPerfil(DATOS, { version: 1, perfilDisc: 'personal', discMin: { i: 'Alto' } }).cumple === false,
        'el informe personal tiene Influencia 16 (Bajo)');

    /* ══ 2 · EL ESQUEMA ══ */
    ok('14) la tabla del perfil existe',
        schema.indexOf('CREATE TABLE IF NOT EXISTS sel_perfil_aceptacion') >= 0);
    ok('15) la tabla es versionada y tiene una sola vigente',
        schema.indexOf('version INTEGER NOT NULL') >= 0 &&
        schema.indexOf('vigente INTEGER NOT NULL DEFAULT 1') >= 0);
    ok('16) los criterios van en JSON',
        schema.indexOf('disc_min TEXT') >= 0 && schema.indexOf('anclas_min TEXT') >= 0 &&
        schema.indexOf('dominantes_req TEXT') >= 0 && schema.indexOf('patron_req TEXT') >= 0);

    /* ══ 3 · EL PUENTE: CONTRATO ══ */
    ok('17) el puente registra los dos canales del perfil',
        bridge.indexOf("['leerPerfilAceptacion', _handlerLeerPerfilAceptacion]") >= 0 &&
        bridge.indexOf("['guardarPerfilAceptacion', _handlerGuardarPerfilAceptacion]") >= 0);
    ok('18) el preload los expone',
        preload.indexOf('selLeerPerfilAceptacion') >= 0 &&
        preload.indexOf('selGuardarPerfilAceptacion') >= 0);
    ok('19) el canal del PDF trae la evaluacion',
        bridge.indexOf('evaluacion: evaluacion') >= 0);
    ok('19b) el canal del PDF dice si pudo identificar la empresa',
        bridge.indexOf('empresaResuelta: empresaResuelta') >= 0);
    ok('19c) el puente NO se traga la excepcion en silencio',
        bridge.indexOf('no se pudo evaluar el perfil') >= 0 &&
        bridge.indexOf('catch (e) {\n    evaluacion = null;\n  }') < 0);
    // 📦1219 · El veredicto ya NO es un dato suelto: EJECUTA la etapa "Apto
    // por definir". APTO deja el apto definido (el proceso sigue al paso 5) y
    // NO APTO lo marca y termina el proceso ahi (con la nota como motivo).
    ok('20) guardar un veredicto EJECUTA la etapa apto',
        bridge.indexOf('_ejecutarAptoAutomatico(a, {') >= 0 &&
        bridge.indexOf("resultado: datos.veredicto === 'pasa' ? 'PASA' : 'NO PASA',") >= 0);
    ok('21) el origen del veredicto lo deduce el puente',
        bridge.indexOf("datos.veredictoOrigen = (evaluacion && esperado === datos.veredicto) ? 'perfil' : 'manual';") >= 0);

    /* ══ 4 · EL PUENTE: COMPORTAMIENTO ══ */
    try {
        const db = crearDb();
        db.filas.sel_1 = filaAspirante('sel_1');
        // 📦1219 · Una segunda fila: el "no pasa" CIERRA el proceso (el
        // proceso termina en el paso 4), asi que el veredicto manual se
        // guarda en una fila que sigue abierta.
        db.filas.sel_2 = filaAspirante('sel_2');
        const m = montarPuente(db, bridge);
        const inv = function (canal, payload) { return m.handlers[canal]({}, payload || {}); };
        const log = console.log;
        console.log = function () { };
        try {
            const sinPerfil = inv('leerPerfilAceptacion', { empresaId: 'Aseplus' });
            const guardadoV1 = inv('guardarPerfilAceptacion', {
                empresaId: 'Aseplus', token: 't', perfilDisc: 'laboral',
                discMin: { s: 'Alto', c: 'Alto' }, discMax: { d: 'Bajo' },
                anclasMin: [{ nombre: 'Servicio-Dedicación', nivel: 'Muy alto' }],
                dominantesReq: ['S', 'C'], dominantesExcl: [], patronReq: [],
                nota: 'Criterios acordados con la gerencia'
            });
            const guardadoV2 = inv('guardarPerfilAceptacion', {
                empresaId: 'Aseplus', token: 't', perfilDisc: 'laboral',
                discMin: { s: 'Muy alto' }, discMax: {}, anclasMin: [],
                dominantesReq: [], dominantesExcl: [], patronReq: [], nota: ''
            });
            const leidos = inv('leerPerfilAceptacion', { empresaId: 'Aseplus' });
            const nivelMalo = inv('guardarPerfilAceptacion', {
                empresaId: 'Aseplus', token: 't', perfilDisc: 'laboral',
                discMin: { s: 'Excelente' }, nota: ''
            });
            const sinCriterios = inv('guardarPerfilAceptacion', {
                empresaId: 'Aseplus', token: 't', perfilDisc: 'laboral', nota: ''
            });
            const perfilDiscMalo = inv('guardarPerfilAceptacion', {
                empresaId: 'Aseplus', token: 't', perfilDisc: 'inventado',
                discMin: { s: 'Alto' }, nota: ''
            });

            ok('22) sin perfil no hay perfil vigente',
                sinPerfil.success === true && sinPerfil.data.perfil === null);
            ok('23) guardar un perfil devuelve la version 1',
                guardadoV1.success === true && guardadoV1.data.version === 1 &&
                guardadoV1.data.perfil.version === 1 &&
                guardadoV1.data.perfil.creadoPor === 'Javier');
            ok('24) guardar otra vez crea la version 2 (el perfil es versionado)',
                guardadoV2.success === true && guardadoV2.data.version === 2);
            ok('25) la version anterior deja de ser vigente (una sola vigente)',
                leidos.data.perfil.version === 2 &&
                Number(leidos.data.perfil.vigente) === 1 &&
                leidos.data.versiones.length === 2 &&
                Number(leidos.data.versiones[1].vigente) === 0);
            ok('26) un nivel que no existe se rechaza',
                nivelMalo.success === false && !!nivelMalo.error.extra.errores['disc.s'],
                JSON.stringify(nivelMalo.error && nivelMalo.error.extra && nivelMalo.error.extra.errores));
            ok('27) un perfil sin criterios se rechaza (no decide nada)',
                sinCriterios.success === false && !!sinCriterios.error.extra.errores.criterios);
            ok('28) un perfil DISC que no existe se rechaza',
                perfilDiscMalo.success === false && !!perfilDiscMalo.error.extra.errores.perfilDisc);

            // El veredicto: del perfil o manual. 📦1219 · Cada veredicto se
            // guarda en un proceso ABIERTO: el "no pasa" cierra el proceso
            // (el proceso termina en el paso 4), asi que el "pasa" manual
            // va en otra fila.
            const conEvaluacion = {
                cumple: false, perfilVersion: 2,
                criterios: [{ clave: 'discMin.s', etiqueta: 'Serenidad (S)', valor: 'Alto (90)', exigido: 'mínimo Muy alto', ok: false }]
            };
            const guardadoPrueba = inv('guardarPruebaPsico', {
                id: 'sel_1', fecha: '2026-12-09', veredicto: 'no_pasa',
                motivo: 'No cumple el perfil de aceptación', token: 't',
                evaluacion: conEvaluacion
            });
            const registro = JSON.parse(db.filas.sel_1.prueba_psico || '{}');
            const guardadoManual = inv('guardarPruebaPsico', {
                id: 'sel_2', fecha: '2026-12-09', veredicto: 'pasa',
                motivo: 'Lo decide la persona', token: 't',
                evaluacion: conEvaluacion
            });
            const registroManual = JSON.parse(db.filas.sel_2.prueba_psico || '{}');

            ok('29) el veredicto que coincide con el perfil queda "del perfil"',
                guardadoPrueba.success === true && registro.veredictoOrigen === 'perfil' &&
                registro.evaluacion && registro.evaluacion.perfilVersion === 2);
            ok('30) un veredicto que la persona cambio queda "manual"',
                guardadoManual.success === true && registroManual.veredictoOrigen === 'manual');
            // 📦1219 · El "no pasa" ahora TERMINA el proceso en el paso 4: se
            // cierra con la nota escrita como motivo. El cierre sigue siendo
            // reversible (el proceso se puede reabrir desde el expediente).
            ok('31) guardar un "no pasa" cierra el proceso con la nota como motivo',
                db.filas.sel_1.no_continua_en !== null &&
                db.filas.sel_1.no_continua_motivo === 'No cumple el perfil de aceptación' &&
                guardadoPrueba.data.noContinua === true);
        } finally {
            console.log = log;
        }
    } catch (e) {
        ok('22-31) el puente se pudo ejercitar', false, e.message);
    }

    /* ══ 5 · LA VISTA ══ */
    ok('32) la vista tiene el boton de los parametros',
        sel.indexOf('id="selg-perfil"') >= 0 &&
        sel.indexOf('Parámetros de aceptación') >= 0);
    ok('33) la vista tiene el modal de los parametros',
        sel.indexOf('_modalPerfilAceptacion()') >= 0 &&
        sel.indexOf('selg-pf-perfil') >= 0 &&
        sel.indexOf('selg-pf-an-n') >= 0);
    ok('34) el modal de los parametros explica que la app SUGIERE',
        sel.indexOf('sugiere') >= 0 || sel.indexOf('Sugiere') >= 0);
    ok('35) la vista pre-selecciona el veredicto con la evaluacion',
        sel.indexOf("selVeredicto.value = evaluacion.cumple ? 'pasa' : 'no_pasa';") >= 0 &&
        sel.indexOf("selMotivo.value = evaluacion.motivo || '';") >= 0);
    ok('36) la vista avisa cuando NO hay parametros cargados',
        sel.indexOf('Todavía no hay parámetros de aceptación para esta empresa') >= 0);
    ok('63) la vista NO dice "no hay parametros" cuando SI los hay',
        sel.indexOf('No hay parámetros de aceptación cargados') < 0 &&
        sel.indexOf('Hay parámetros de aceptación guardados') >= 0);
    ok('64) la vista explica cuando no se pudo identificar la empresa',
        sel.indexOf('No se pudo identificar la empresa activa') >= 0);
    ok('37) la vista guarda la evaluacion con el veredicto',
        sel.indexOf('evaluacion: evaluacionGuardada') >= 0);
    // 📦1219 · El mensaje ya no dice "el proceso sigue abierto": dice lo que
    // paso con el apto (si quedo definido, o si el proceso termino ahi).
    ok('38) el mensaje del veredicto refleja el apto automatico',
        sel.indexOf('el apto quedó marcado como NO APTO y el proceso terminó en el paso 4') >= 0 &&
        sel.indexOf('el apto quedó definido') >= 0);
    ok('39) el CSS tiene el modificador de las anclas del perfil',
        selCss.indexOf('.selg-psico__ancla--perfil') >= 0);

    /* ══ 6 · EL BARRIDO ══ */
    const archivos = [['esquema', schema], ['puente', bridge], ['motor', A.motor || ''],
        ['preload', preload], ['vista', sel], ['css', selCss]];
    const malas = [];
    archivos.forEach(function (par) {
        barrido(par[1]).forEach(function (m) { malas.push(par[0] + ' ' + m.cp); });
    });
    ok('40) sin CJK, cirilico ni hangul en lo de esta ronda',
        malas.length === 0, malas.join(','));

    /* ══ 7 · LA VISTA COMPILE ══ */
    let sandbox = null;
    let errorVm = '';
    try { sandbox = compilaVista(sel); } catch (e) { errorVm = e.message; }
    ok('41) la vista compila', !!sandbox, errorVm);

    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(function (c) { return !c.c; })
            .map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
    };
}

// ═══════════════════════════════════════════════════════════════════
// LA PARTE ASYNC: el canal del informe y la vista MONTADA
// ═══════════════════════════════════════════════════════════════════

async function correrAsync(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    /* ══ A · EL CANAL DEL INFORME (con el extractor de stub) ══ */
    try {
        const db = crearDb();
        db.filas.sel_1 = filaAspirante('sel_1');
        const mods = {
            '../utils/seleccionPruebaPdf.js': {
                extraerPruebaPsicoBuffer: function () {
                    return Promise.resolve({ success: true, datos: DATOS, avisos: [] });
                }
            }
        };
        const m = montarPuente(db, A.bridge || '', mods);
        const inv = function (canal, payload) { return m.handlers[canal]({}, payload || {}); };
        const log = console.log;
        console.log = function () { };
        try {
            const sinEmpresa = await inv('leerPruebaPsicoPdf', {
                nombre: 'Informe.pdf', bytes: new Uint8Array([1, 2, 3])
            });
            const sinPerfil = await inv('leerPruebaPsicoPdf', {
                empresaId: 'Aseplus', nombre: 'Informe.pdf', bytes: new Uint8Array([1, 2, 3])
            });
            inv('guardarPerfilAceptacion', {
                empresaId: 'Aseplus', token: 't', perfilDisc: 'laboral',
                discMin: { s: 'Muy alto' }, nota: ''
            });
            const conPerfil = await inv('leerPruebaPsicoPdf', {
                empresaId: 'Aseplus', nombre: 'Informe.pdf', bytes: new Uint8Array([1, 2, 3])
            });
            ok('42) sin parametros el canal NO trae evaluacion (el veredicto es manual)',
                sinPerfil.success === true && !sinPerfil.data.evaluacion,
                JSON.stringify(sinPerfil.data && sinPerfil.data.evaluacion));
            ok('43) con parametros el canal trae la evaluacion contra el perfil vigente',
                conPerfil.success === true && !!conPerfil.data.evaluacion &&
                conPerfil.data.evaluacion.cumple === false &&
                conPerfil.data.evaluacion.criterios.length >= 1 &&
                conPerfil.data.evaluacion.motivo.indexOf('Serenidad') >= 0,
                JSON.stringify(conPerfil.data && conPerfil.data.evaluacion).slice(0, 160));
            ok('65) el informe SIN empresa avisa que no pudo evaluar (y no inventa)',
                sinEmpresa.success === true && sinEmpresa.data.empresaResuelta === false &&
                !sinEmpresa.data.evaluacion,
                JSON.stringify(sinEmpresa.data && sinEmpresa.data.empresaResuelta));
            ok('66) el informe CON empresa resuelve la empresa (el perfil se busca)',
                conPerfil.data.empresaResuelta === true &&
                !!conPerfil.data.evaluacion,
                JSON.stringify(conPerfil.data && conPerfil.data.empresaResuelta));
        } finally {
            console.log = log;
        }
    } catch (e) {
        ok('42-43) el canal del informe se pudo ejercitar', false, e.message);
    }

    /* ══ B · LA VISTA MONTADA: se suelta el PDF de verdad ══ */
    try {
        const envelope = {
            datos: DATOS,
            avisos: [],
            nombre: 'Informe resultados GARCIAS LAGARES JUAN PABLO.pdf',
            evaluacion: {
                cumple: false, perfilVersion: 2, perfilDisc: 'laboral',
                criterios: [
                    { clave: 'discMin.s', etiqueta: 'Serenidad (S)', valor: 'Alto (90)', exigido: 'mínimo Muy alto', ok: false }
                ],
                incumplidos: ['discMin.s'],
                motivo: 'No cumple el perfil de aceptación (v2): Serenidad (S) Alto (90) (exige mínimo Muy alto).'
            }
        };
        let pedido = null;
        let guardado = null;
        const dom = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
            { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
        const win = dom.window;
        win.electronAPI = {
            selGetSeguimiento: function () {
                return Promise.resolve({ success: true, data: { aspirantes: [], periodos: [] } });
            },
            selLeerPruebaPsicoPdf: function (payload) {
                pedido = payload;
                return Promise.resolve({ success: true, data: envelope });
            },
            selGuardarPruebaPsico: function (payload) {
                guardado = payload;
                return Promise.resolve({ success: true, data: { noContinua: false } });
            },
            selLeerPerfilAceptacion: function () {
                return Promise.resolve({ success: true, data: {
                    perfil: {
                        version: 2, perfilDisc: 'laboral',
                        discMin: { s: 'Muy alto' }, discMax: { d: 'Bajo' },
                        anclasMin: [{ nombre: 'Servicio-Dedicación', nivel: 'Muy alto' }],
                        dominantesReq: ['S'], dominantesExcl: [], patronReq: [], nota: ''
                    },
                    versiones: []
                } });
            }
        };
        win.eval(A.sel);
        const comp = new win.SeleccionComponent(win.document.getElementById('raiz'),
            'Aseplus', 'Selección y Contratación', 'Selección', function () {});
        comp.aspirantes = [{
            id: 'sel_1', nombre: 'Garcias Lagares Juan Pablo', cedula: '1045326587',
            celular: '3216480746', correo: 'jrf@gmail.com', cargo: 'Analista',
            fechaInicio: '2026-12-01', etapas: {}, etapaActual: 'pruebas',
            etiquetaActual: 'Pruebas', etiquetas: [], aptoEstado: 'pendiente',
            aptoPuntaje: null, observacion: null, proximoContacto: null,
            pruebaPsico: null, noContinua: false
        }];
        comp._modalPruebaPsico('sel_1');
        const drop = win.document.getElementById('selg-ps-drop');
        const pdf = new win.File(['%PDF-1.4'], 'Informe resultados GARCIAS LAGARES JUAN PABLO.pdf',
            { type: 'application/pdf' });
        const evento = new win.Event('drop', { bubbles: true, cancelable: true });
        Object.defineProperty(evento, 'dataTransfer', { value: { files: [pdf] } });
        drop.dispatchEvent(evento);
        await new Promise(function (r) { setTimeout(r, 80); });

        const v = function (sel) {
            const el = win.document.querySelector(sel);
            return el ? el.value : null;
        };
        ok('44) el dropzone manda el archivo al canal',
            !!pedido && !!pedido.nombre && !!pedido.bytes && pedido.bytes.length > 0);
        ok('45) el canal del informe va CON la empresa (sin ella no hay perfil)',
            !!pedido && pedido.empresaId === 'Aseplus',
            'empresaId=' + (pedido ? String(pedido.empresaId) : 'nada'));
        ok('46) la evaluacion PRE-SELECTEA el veredicto',
            v('#selg-ps-veredicto') === 'no_pasa',
            'veredicto=' + v('#selg-ps-veredicto'));
        // Lo que se VE es el boton del desplegable, no el <select> oculto:
        // poner el valor del nativo no refresca el texto del boton (el
        // owner lo vio en la app real: seguia "Elegi una opcion").
        const ddVeredicto = win.document.querySelector('[data-selg-dd="selg-ps-veredicto"]');
        const textoBoton = ddVeredicto ? ddVeredicto.querySelector('.selg-dd__value') : null;
        ok('46b) el veredicto SE VEA elegido en el boton del desplegable',
            !!textoBoton && textoBoton.textContent.trim() === 'No pasa',
            'boton=' + (textoBoton ? textoBoton.textContent.trim() : 'sin boton'));
        ok('47) la evaluacion escribe el motivo (con el criterio que fallo)',
            String(v('#selg-ps-motivo')).indexOf('Serenidad') >= 0,
            'motivo=' + String(v('#selg-ps-motivo')).slice(0, 90));
        ok('48) el formulario se llena igual que antes (el bug del vacio)',
            v('#selg-ps-d') === '10' && v('#selg-ps-s') === '90' &&
            v('#selg-ps-an-n0') === 'Servicio-Dedicación');
        const mensaje = win.document.getElementById('selg-ps-dropmsg');
        ok('49) el mensaje dice que el perfil no se cumple',
            !!mensaje && String(mensaje.textContent).indexOf('no cumple') >= 0,
            mensaje ? String(mensaje.textContent).slice(0, 100) : 'sin mensaje');

        // 📦1175 · El aviso de "no hay parámetros" (con su botón) va al
        // lado del veredicto. Con perfil y veredicto propuesto el aviso
        // NO estorba (queda oculto); el caso "no hay parámetros" se
        // ejercita en el montaje de más abajo.
        const avisoSinPerfil = win.document.getElementById('selg-ps-sinperfil');
        const btnEscribir = win.document.getElementById('selg-ps-escribir');
        ok('54) el modal trae el aviso de los parametros con su boton',
            !!avisoSinPerfil && !!btnEscribir &&
            String(avisoSinPerfil.textContent).indexOf('Escribir los parámetros') >= 0,
            'aviso=' + (avisoSinPerfil ? 'si' : 'no') +
            ' boton=' + (btnEscribir ? 'si' : 'no'));
        ok('54b) con veredicto propuesto el aviso NO estorba',
            !!avisoSinPerfil && avisoSinPerfil.hidden === true,
            'hidden=' + (avisoSinPerfil ? String(avisoSinPerfil.hidden) : 'nada'));

        win.document.querySelector('[data-action="save"]').click();
        await new Promise(function (r) { setTimeout(r, 80); });
        ok('50) al guardar viaja la evaluacion (el puente deduce el origen)',
            !!guardado && !!guardado.evaluacion && guardado.evaluacion.perfilVersion === 2 &&
            guardado.veredicto === 'no_pasa');

        // 📦1175 · El modal de los PARAMETROS: ningun <select> puede quedar
        // INVISIBLE. Los que llevan la clase selg-dd__native (que el CSS
        // oculta) necesitan su desplegable propio encima; los demas se ven
        // solos. Sin esto, los criterios NO se pueden elegir (lo cazó la
        // maqueta: se veian las etiquetas y no habia con que elegir).
        comp._modalPerfilAceptacion();
        await new Promise(function (r) { setTimeout(r, 80); });
        const sels = Array.prototype.slice.call(win.document.querySelectorAll('#selg-pf-body select'));
        const sinVer = [];
        sels.forEach(function (s) {
            if (!s.classList.contains('selg-dd__native')) return;   // este se ve
            if (!win.document.querySelector('[data-selg-dd="' + s.id + '"] .selg-dd__toggle')) {
                sinVer.push(s.id);
            }
        });
        ok('51) ningun <select> del modal de los parametros queda invisible',
            sels.length >= 12 && sinVer.length === 0,
            'selects=' + sels.length + ' sinVer=' + sinVer.join(','));
        ok('52) el modal trae los criterios del perfil vigente',
            v('#selg-pf-min-s') === 'Muy alto' && v('#selg-pf-max-d') === 'Bajo' &&
            v('#selg-pf-an-n0') === 'Servicio-Dedicación' && v('#selg-pf-an-v0') === 'Muy alto',
            'minS=' + v('#selg-pf-min-s') + ' maxD=' + v('#selg-pf-max-d') +
            ' ancla=' + v('#selg-pf-an-n0'));
        const ddS = win.document.querySelector('[data-selg-dd="selg-pf-min-s"]');
        const tog = ddS ? ddS.querySelector('.selg-dd__toggle') : null;
        if (tog) tog.click();
        const menu = ddS ? ddS.querySelector('.selg-dd__menu') : null;
        ok('53) el desplegable del modal se abre y trae los 4 niveles',
            !!ddS && ddS.classList.contains('selg-dd--open') &&
            !!menu && menu.querySelectorAll('.selg-dd__option').length >= 4,
            'abierto=' + (ddS ? ddS.className : '') +
            ' opciones=' + (menu ? menu.querySelectorAll('.selg-dd__option').length : 0));

        dom.window.close();
    } catch (e) {
        ok('44-54b) el camino del dropzone con perfil se pudo ejercitar', false, e.message);
    }

    /* ══ C · LA VISTA SIN PARÁMETROS: el aviso se pinta y trae el botón ══ */
    try {
        const dom2 = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
            { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
        const win2 = dom2.window;
        // Sin parámetros cargados: la app NO puede proponer el veredicto.
        win2.electronAPI = {
            selGetSeguimiento: function () {
                return Promise.resolve({ success: true, data: { aspirantes: [], periodos: [] } });
            },
            selLeerPruebaPsicoPdf: function () {
                return Promise.resolve({ success: true, data: {
                    datos: DATOS, avisos: [], nombre: 'Informe.pdf', evaluacion: null
                } });
            },
            selLeerPerfilAceptacion: function () {
                return Promise.resolve({ success: true, data: { perfil: null, versiones: [] } });
            },
            selGuardarPruebaPsico: function () {
                return Promise.resolve({ success: true, data: { noContinua: false } });
            }
        };
        win2.eval(A.sel);
        const comp2 = new win2.SeleccionComponent(win2.document.getElementById('raiz'),
            'Aseplus', 'Selección y Contratación', 'Selección', function () {});
        comp2.aspirantes = [{
            id: 'sel_1', nombre: 'Garcias Lagares Juan Pablo', cedula: '1045326587',
            celular: '3216480746', correo: 'jrf@gmail.com', cargo: 'Analista',
            fechaInicio: '2026-12-01', etapas: {}, etapaActual: 'pruebas',
            etiquetaActual: 'Pruebas', etiquetas: [], aptoEstado: 'pendiente',
            aptoPuntaje: null, observacion: null, proximoContacto: null,
            pruebaPsico: null, noContinua: false
        }];
        comp2._modalPruebaPsico('sel_1');
        const drop2 = win2.document.getElementById('selg-ps-drop');
        const pdf2 = new win2.File(['%PDF-1.4'], 'Informe.pdf', { type: 'application/pdf' });
        const evento2 = new win2.Event('drop', { bubbles: true, cancelable: true });
        Object.defineProperty(evento2, 'dataTransfer', { value: { files: [pdf2] } });
        drop2.dispatchEvent(evento2);
        await new Promise(function (r) { setTimeout(r, 80); });

        const aviso2 = win2.document.getElementById('selg-ps-sinperfil');
        const btn2 = win2.document.getElementById('selg-ps-escribir');
        ok('55) sin parametros el aviso se PINTA al lado del veredicto',
            !!aviso2 && aviso2.hidden === false &&
            String(aviso2.textContent).indexOf('no hay parámetros') >= 0,
            'hidden=' + (aviso2 ? String(aviso2.hidden) : 'nada') +
            ' txt=' + (aviso2 ? String(aviso2.textContent).slice(0, 70) : ''));
        ok('56) el boton de escribir los parametros se ve',
            !!btn2 && btn2.hidden === false,
            'hidden=' + (btn2 ? String(btn2.hidden) : 'nada'));
        const antes2 = win2.document.querySelectorAll('.ct-modal__title').length;
        if (btn2) btn2.click();
        await new Promise(function (r) { setTimeout(r, 60); });
        const titulos2 = Array.prototype.slice.call(win2.document.querySelectorAll('.ct-modal__title'))
            .map(function (x) { return x.textContent; });
        ok('57) el boton abre el modal de los parametros de aceptacion',
            titulos2.length > antes2 && titulos2.indexOf('Parámetros de aceptación') >= 0,
            'titulos=' + titulos2.join(' | '));

        // 📦1175 · Cada criterio del modal trae su ayuda (el "?"): el que
        // diligencia tiene que saber QUE mide cada uno y QUE espera.
        const botonesAyuda = win2.document.querySelectorAll('.selg-pf__ayuda-btn');
        const panelesAyuda = win2.document.querySelectorAll('.selg-pf__ayuda');
        let conTexto = 0;
        Array.prototype.forEach.call(botonesAyuda, function (b) {
            if (String(b.getAttribute('data-selg-pf-ayuda-txt') || '').length > 20) conTexto++;
        });
        ok('58) cada criterio del modal tiene su ? con su explicacion',
            botonesAyuda.length >= 14 && panelesAyuda.length >= 5 &&
            conTexto === botonesAyuda.length,
            'botones=' + botonesAyuda.length + ' paneles=' + panelesAyuda.length +
            ' conTexto=' + conTexto);
        const btnPerfil = win2.document.querySelector('[data-selg-pf-ayuda-btn="selg-pf-perfil"]');
        const panelPerfil = win2.document.querySelector('[data-selg-pf-ayuda="selg-pf-perfil"]');
        if (btnPerfil) btnPerfil.click();
        await new Promise(function (r) { setTimeout(r, 40); });
        ok('59) el ? despliega la explicacion del criterio',
            !!panelPerfil && panelPerfil.classList.contains('selg-pf__ayuda--visible') &&
            String(panelPerfil.textContent).indexOf('personal') >= 0,
            'clase=' + (panelPerfil ? String(panelPerfil.className) : 'nada') +
            ' txt=' + (panelPerfil ? String(panelPerfil.textContent).slice(0, 50) : ''));
        if (btnPerfil) btnPerfil.click();
        await new Promise(function (r) { setTimeout(r, 40); });
        ok('60) el ? se cierra al volver a pulsarlo',
            !!panelPerfil && !panelPerfil.classList.contains('selg-pf__ayuda--visible'),
            'clase=' + (panelPerfil ? String(panelPerfil.className) : 'nada'));
        // 📦1175 · Ningún id puede quedar REPETIDO: un input huérfano con
        // el mismo id se ve pelado (sin estilos) y confunde el guardado.
        const idsModal = win2.document.querySelectorAll('#selg-pf-body [id]');
        const vistos = {};
        const repetidos = [];
        Array.prototype.forEach.call(idsModal, function (el) {
            if (vistos[el.id]) repetidos.push(el.id);
            vistos[el.id] = true;
        });
        ok('61) el modal de los parametros no deja ids repetidos',
            repetidos.length === 0,
            'repetidos=' + repetidos.join(','));
        const sueltos = Array.prototype.filter.call(
            win2.document.querySelectorAll('#selg-pf-body input[type="text"]'),
            function (el) { return !el.closest('.selg-field') && !el.closest('.selg-psico__ancla'); });
        ok('62) ningun campo de texto del modal queda fuera de su campo',
            sueltos.length === 0,
            'sueltos=' + sueltos.length);
        dom2.window.close();
    } catch (e) {
        ok('55-62) el camino sin parametros se pudo ejercitar', false, e.message);
    }

    /* ══ D · LA VISTA CON LA EMPRESA SIN RESOLVER: el aviso dice POR QUE ══ */
    try {
        const dom3 = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
            { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
        const win3 = dom3.window;
        // Hay parametros guardados, pero el canal del informe NO pudo
        // identificar la empresa: es el caso que confundio al owner (la
        // app decia "no hay parametros" y si los habia).
        win3.electronAPI = {
            selGetSeguimiento: function () {
                return Promise.resolve({ success: true, data: { aspirantes: [], periodos: [] } });
            },
            selLeerPruebaPsicoPdf: function () {
                return Promise.resolve({ success: true, data: {
                    datos: DATOS, avisos: [], nombre: 'Informe.pdf',
                    evaluacion: null, empresaResuelta: false
                } });
            },
            selLeerPerfilAceptacion: function () {
                return Promise.resolve({ success: true, data: {
                    perfil: { version: 1, vigente: true }, versiones: []
                } });
            },
            selGuardarPruebaPsico: function () {
                return Promise.resolve({ success: true, data: { noContinua: false } });
            }
        };
        win3.eval(A.sel);
        const comp3 = new win3.SeleccionComponent(win3.document.getElementById('raiz'),
            'Aseplus', 'Selección y Contratación', 'Selección', function () {});
        comp3.aspirantes = [{
            id: 'sel_1', nombre: 'Garcias Lagares Juan Pablo', cedula: '1045326587',
            celular: '3216480746', correo: 'jrf@gmail.com', cargo: 'Analista',
            fechaInicio: '2026-12-01', etapas: {}, etapaActual: 'pruebas',
            etiquetaActual: 'Pruebas', etiquetas: [], aptoEstado: 'pendiente',
            aptoPuntaje: null, observacion: null, proximoContacto: null,
            pruebaPsico: null, noContinua: false
        }];
        comp3._modalPruebaPsico('sel_1');
        const drop3 = win3.document.getElementById('selg-ps-drop');
        const pdf3 = new win3.File(['%PDF-1.4'], 'Informe.pdf', { type: 'application/pdf' });
        const evento3 = new win3.Event('drop', { bubbles: true, cancelable: true });
        Object.defineProperty(evento3, 'dataTransfer', { value: { files: [pdf3] } });
        drop3.dispatchEvent(evento3);
        await new Promise(function (r) { setTimeout(r, 120); });

        const aviso3 = win3.document.getElementById('selg-ps-sinperfil');
        const txt3 = aviso3 ? String(aviso3.textContent) : '';
        const msg3 = String((win3.document.getElementById('selg-ps-dropmsg') || {}).textContent || '');
        ok('67) sin empresa el aviso dice POR QUE no pudo calcular (no "no hay parametros")',
            !!aviso3 && aviso3.hidden === false &&
            txt3.indexOf('No se pudo identificar la empresa activa') >= 0 &&
            txt3.indexOf('No hay parámetros de aceptación cargados') < 0,
            'txt=' + txt3.slice(0, 90));
        ok('68) el mensaje del informe tambien lo dice',
            msg3.indexOf('No se pudo identificar la empresa activa') >= 0 &&
            msg3.indexOf('No hay parámetros de aceptación cargados') < 0,
            'msg=' + msg3.slice(0, 120));
        dom3.window.close();
    } catch (e) {
        ok('67-68) el camino sin empresa se pudo ejercitar', false, e.message);
    }

    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(function (c) { return !c.c; })
            .map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
    };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'el motor deja de comparar los niveles',
        muta: function (A) {
            A.motor = mutar(A.motor, '  if (!na || !nb) return null;', '  if (!na || !nb) return 0;');
        }
    },
    {
        nombre: 'el motor no cuenta el incumplimiento',
        muta: function (A) {
            A.motor = mutar(A.motor, '  var cumple = incumplidos.length === 0;', '  var cumple = true;');
        }
    },
    {
        nombre: 'el motor evalua aunque no haya criterios',
        muta: function (A) {
            A.motor = mutar(A.motor, '  if (!criterios.length) return null;',
                '  if (!criterios.length) return { cumple: true, criterios: [], motivo: "ok" };');
        }
    },
    {
        nombre: 'el perfil no se versiona (el anterior sigue vigente)',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    db.prepare('UPDATE sel_perfil_aceptacion SET vigente = 0, updated_at = ? WHERE empresa_id = ? AND vigente = 1')",
                "    db.prepare('UPDATE sel_perfil_aceptacion SET vigente = 1, updated_at = ? WHERE empresa_id = ? AND vigente = 1')");
        }
    },
    {
        nombre: 'el canal del PDF no trae la evaluacion',
        muta: function (A) {
            A.bridge = mutar(A.bridge, '    evaluacion: evaluacion', '    evaluacion: null');
        }
    },
    {
        // 📦1219 · La mordida ahora rompe el CIERRE automatico del "no pasa":
        // si el proceso queda abierto, el test tiene que caerse.
        nombre: 'el "no pasa" deja de cerrar el proceso',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  _cerrarProceso(a, nota || 'No apto en las pruebas', o.autor);",
                '  // el proceso NO se cierra (mordida)');
        }
    },
    {
        nombre: 'el veredicto se declara automatico a mano',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  datos.veredictoOrigen = (evaluacion && esperado === datos.veredicto) ? 'perfil' : 'manual';",
                "  datos.veredictoOrigen = 'perfil';");
        }
    },
    {
        nombre: 'la vista no pre-selecciona el veredicto',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "          if (selVeredicto) selVeredicto.value = evaluacion.cumple ? 'pasa' : 'no_pasa';",
                '          // sin pre-seleccion');
        }
    },
    {
        nombre: 'el campo de texto se queda sin su contenedor',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      return '<div class=\"selg-field\">' +",
                "      return '<div>' +");
        }
    },
    {
        nombre: 'la ayuda del criterio no se despliega',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        panel.classList.add('selg-pf__ayuda--visible');",
                '        // sin abrir la ayuda');
        }
    },
    {
        nombre: 'el boton de los parametros deja de abrir el modal',
        muta: function (A) {
            A.sel = mutar(A.sel,
                '      btnEscribir.onclick = function () { self._modalPerfilAceptacion(); };',
                '      // sin boton');
        }
    },
    {
        nombre: 'el boton del veredicto se queda con el texto viejo',
        muta: function (A) {
            A.sel = mutar(A.sel,
                '          if (ddVeredicto) self._actualizarLabelSelg(ddVeredicto);',
                '          // sin refrescar el boton');
        }
    },
    {
        nombre: 'el canal del informe se queda sin la empresa',
        muta: function (A) {
            A.sel = mutar(A.sel,
                '          empresaId: self.companyName',
                '          // sin empresa');
        }
    },
    {
        nombre: 'el puente se traga la excepcion en silencio',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "_log('PRUEBA', 'ERROR', 'no se pudo evaluar el perfil: ' + e.message);",
                '// tragada');
        }
    },
    {
        nombre: 'la vista vuelve a mentir: dice que no hay parametros',
        muta: function (A) {
            A.sel = mutar(A.sel,
                'Hay parámetros de aceptación guardados',
                'No hay parámetros de aceptación cargados');
        }
    },
    {
        nombre: 'el nivel de cada ancla vuelve a quedar escondido',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "id=\"selg-pf-an-v' + i + '\"",
                "id=\"selg-pf-an-v' + i + '\" class=\"selg-dd__native\"");
        }
    },
    {
        nombre: 'se cuela un CJK en el motor',
        muta: function (A) {
            A.motor = mutar(A.motor,
                "var NIVELES_DISC = ['Bajo', 'Medio', 'Alto', 'Muy alto'];",
                "var NIVELES_DISC = ['\u65e5\u672c\u8a9e', 'Bajo', 'Medio', 'Alto', 'Muy alto'];");
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1175 · los parámetros de aceptación y el veredicto sugerido ═══\n');

    console.log('── 1 · el codigo real ─────────────────────────────────────────────');
    const res = correr(ORIGINAL);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(function (r) { console.log('   [FAIL] ' + r); });
        process.exit(1);
    }
    console.log('   ' + res.total + '/' + res.total + ' checks OK');

    const resAsync = await correrAsync(ORIGINAL);
    if (resAsync.rojos.length) {
        console.log('\n❌ ' + resAsync.rojos.length + ' checks FALLARON (async):');
        resAsync.rojos.forEach(function (r) { console.log('   [FAIL] ' + r); });
        process.exit(1);
    }
    console.log('   ' + resAsync.total + '/' + resAsync.total + ' checks OK (async)');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0;
    let vacios = 0;
    for (const m of MORDIDAS) {
        const A = Object.assign({}, ORIGINAL);
        let r, rAsync;
        try {
            m.muta(A);
            r = correr(A);
            rAsync = await correrAsync(A);
        } catch (e) {
            vacios++;
            console.log('   [FALLA] ' + m.nombre + ' → mutante VACIO (' + String(e.message).slice(0, 60) + ')');
            continue;
        }
        const rojos = r.rojos.length + rAsync.rojos.length;
        if (rojos > 0) {
            console.log('   [OK  ] ' + m.nombre + ' → ' + rojos + ' checks rojos');
            mudas++;
        } else {
            console.log('   [FALLA] ' + m.nombre + ' → el test NO se cayo: la mordida no muerde');
        }
    }

    console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
    console.log('   ' + (res.total + resAsync.total) + '/' + (res.total + resAsync.total) +
        ' checks | ' + MORDIDAS.length + ' mordidas | ' + mudas + ' muerden | ' + vacios + ' vacias');
    if (mudas < MORDIDAS.length) {
        console.log('\n❌ hay mordidas que no muerden');
        process.exit(1);
    }
    console.log('\n✅ Los parámetros de aceptación quedaron como un insumo, no como un judge:');
    console.log('   · los criterios son de la empresa, en niveles, versionados y globales');
    console.log('   · la app SUGIERE el veredicto con su motivo; la persona confirma');
    console.log('   · sin parámetros, sin criterio y sin dato, el veredicto es de la persona');
    console.log('   · guardar un veredicto EJECUTA el apto: APTO sigue al paso 5 y NO APTO termina el proceso');
    process.exit(0);
})();
