// main/test-seleccion-psico-1174.js
// 📦1174 · La prueba psicotécnica como insumo de la decisión "pasa / no pasa"
// y el estado terminal "No continúa".
//
// -- Por que este test existe --
// El informe del proveedor NO trae veredicto: la decisión y su motivo son
// siempre de una persona. Este test fija lo que de esa decisión NO se puede
// romper:
//
//   1. El veredicto y el motivo son OBLIGATORIOS (no hay "pasa" sin por qué).
//   2. Un DISC a medias no se guarda (la tarjeta no se puede leer).
//   3. Un "NO PASA" CIERRA el proceso, y un proceso cerrado no avanza.
//   4. Cerrar NO borra: el historial y la prueba quedan, y se puede reabrir.
//   5. Lo de siempre: sin CJK, cirílico ni hangul, y EOL LF puro.
//
// -- Por que hay mordidas --
// Un test que solo dice "no esta" no prueba nada: las mordidas son mutaciones
// del codigo real que DEBEN hacer caer este test.
//
// Uso: node main/test-seleccion-psico-1174.js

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
    extractor: leer('utils/seleccionPruebaPdf.js'),
    preload: leer('preload.js'),
    sel: leer('modules/gestion-humana/seleccion/index.js'),
    selHtml: leer('modules/gestion-humana/seleccion/index.html'),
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
// UNA BASE DE MENTIRA: el test NO abre la base de datos (§7.7). Solo
// interpreta las cuatro formas de SQL que usa este puente.
// ═══════════════════════════════════════════════════════════════════

function crearDb() {
    const filas = {};
    const eventos = [];
    const db = {
        filas: filas,
        eventos: eventos,
        prepare: function (sql) {
            const s = String(sql);
            return {
                get: function (arg) {
                    if (s.indexOf('FROM sel_aspirantes WHERE id =') >= 0) return filas[arg] || null;
                    return null;   // companies: el puente cae al nombre recibido
                },
                all: function (arg) {
                    if (s.indexOf('FROM sel_aspirantes WHERE empresa_id =') >= 0) {
                        return Object.keys(filas)
                            .map(function (k) { return filas[k]; })
                            .filter(function (r) { return r.empresa_id === arg; });
                    }
                    return [];
                },
                run: function () {
                    const a = Array.prototype.slice.call(arguments);
                    if (s.indexOf('INSERT INTO sel_eventos') >= 0) {
                        eventos.push({ tipo: a[2], etapa: a[3], fecha: a[4], texto: a[5] });
                        return { changes: 1 };
                    }
                    if (s.indexOf('UPDATE sel_aspirantes') === 0) {
                        // Se aplica EXACTAMENTE lo que dice el SET: si una
                        // mutacion saca una columna, esa columna no se toca.
                        const set = s.slice(s.indexOf('SET ') + 4, s.indexOf(' WHERE id ='));
                        const fila = filas[a[a.length - 1]];
                        // Cada fragmento es 'columna = valor'. Un NULL LITERAL
                        // no trae parametro: los placeholders van en orden.
                        let pos = 0;
                        set.split(',').forEach(function (frag) {
                            const eq = frag.indexOf('=');
                            const col = frag.slice(0, eq).trim();
                            const valor = frag.slice(eq + 1).trim();
                            if (valor.toUpperCase() === 'NULL') {
                                fila[col] = null;
                                return;
                            }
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

function filaAspirante(id, extra) {
    const etapas = {};
    ['memo', 'entrevista', 'pruebas', 'apto', 'examenes', 'contratacion'].forEach(function (e) {
        etapas[e] = { estado: 'pendiente', fecha: null, resultado: null, nota: null };
    });
    return Object.assign({
        id: id,
        empresa_id: 'Aseplus',
        nombre: 'Garcias Lagares Juan Pablo',
        cedula: '1045326587',
        celular: '3216480746',
        correo: 'jrf@gmail.com',
        cargo: 'Analista',
        fecha_inicio: '2026-12-01',
        etapas: JSON.stringify(etapas),
        apto_estado: 'pendiente',
        apto_puntaje: null,
        proximo_contacto: null,
        observacion: null,
        etiquetas: '[]',
        eliminado_en: null,
        eliminado_por: null,
        motivo_baja: null,
        prueba_psico: null,
        no_continua_en: null,
        no_continua_motivo: null,
        no_continua_por: null,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z'
    }, extra || {});
}

// Un texto de ejemplo con la forma del informe real. Los checks se hacen
// sobre ESTE texto: no dependen de un PDF de la maquina del usuario.
const INFORME = [
    'INFORME DE RESULTADOS DISC Ancla de Carrera GARCIAS LAGARES JUAN PABLO',
    'Las dimensiones más altas, de Garcias Lagares Juan Pablo son: Estable (S), Cumplimiento (C)',
    'Garcias Lagares Juan Pablo, su Patrón de Perfil Clásico es el Patrón de Perfeccionista ,',
    'Dominancia (D) Personal: 3 (Bajo) - Laboral: 10 (Bajo) - Combinado: 2 (Bajo)',
    'Influencia (I) Personal: 16 (Bajo) - Laboral: 95 (Alto) - Combinado: 60 (Alto)',
    'Serenidad (S) Personal: 95 (Alto) - Laboral: 90 (Alto) - Combinado: 91 (Alto)',
    'Cumplimiento (C) Personal: 95 (Alto) - Laboral: 93 (Alto) - Combinado: 96 (Alto)',
    'Servicio-Dedicación. 1 1 1 1 1 1 1 (5.8; Muy alto)',
    'Seguridad-Estabilidad. 2 2 2 2 2 (5.4; Muy alto)',
    'Puro Reto-Desafíos. 3 3 3 (5.2; Muy alto)',
    'Experiencia: 6 años',
    'Currently usted se encuentra en la fase de Aspiración Characterizada por el descubrimiento'
].join('\n');

// El extractor se EVALUA desde su texto (asi una mordida se ejecuta).
// El shim de PDF va de stub: los checks leen TEXTO, no PDFs.
function montarExtractor(fuente) {
    const mod = { exports: {} };
    const sandbox = {
        module: mod,
        exports: mod.exports,
        require: function (id) {
            if (id === './pdfjs-shim') return { PDFParse: function () { throw new Error('stub'); } };
            return require(id);
        },
        console: { log: function () { }, warn: function () { }, error: function () { } },
        process: process, Buffer: Buffer, Date: Date, JSON: JSON, Math: Math,
        String: String, Number: Number, Array: Array, Object: Object, RegExp: RegExp, Error: Error,
        parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN
    };
    vm.createContext(sandbox);
    vm.runInContext(fuente, sandbox, { filename: 'seleccionPruebaPdf.js' });
    return mod.exports;
}

// Monta el puente con una base de mentira y devuelve los canales.
// El puente se EVALUA desde el texto que le pasan (no del disco): si no,
// una mordida que cambia el fuente no se ejecuta y la mordida no muerde.
function montarPuente(db, fuente) {
    const mod = { exports: {} };
    const sandbox = {
        module: mod,
        exports: mod.exports,
        require: require,
        console: { log: function () { }, warn: function () { }, error: function () { } },
        __filename: 'seleccion-seguimiento-bridge.js',
        __dirname: path.join(APP, 'main'),
        process: process,
        Buffer: Buffer,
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


function montarVistaJsdom(A, extra) {
    const dom = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
        { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
    const win = dom.window;
    win.electronAPI = Object.assign({
        selGetSeguimiento: function () {
            return Promise.resolve({ success: true, data: { aspirantes: [], periodos: [] } });
        }
    }, extra || {});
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
    return { dom: dom, win: win, comp: comp };
}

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
    const selHtml = A.selHtml || '';
    const selCss = A.selCss || '';
    const idx = A.idx || '';

    /* ══ 1 · EL ESQUEMA ══ */
    ok('1) la tabla nueva declara la columna prueba_psico',
        schema.indexOf('prueba_psico TEXT,') >= 0);
    ok('2) la tabla nueva declara las 3 columnas del "No continúa"',
        schema.indexOf('no_continua_en TEXT,') >= 0 &&
        schema.indexOf('no_continua_motivo TEXT,') >= 0 &&
        schema.indexOf('no_continua_por TEXT,') >= 0);
    ok('3) la base que ya existe los recibe por ALTER idempotentes',
        ['prueba_psico', 'no_continua_en', 'no_continua_motivo', 'no_continua_por'].every(function (c) {
            return schema.indexOf('ALTER TABLE sel_aspirantes ADD COLUMN ' + c + ' TEXT;') >= 0;
        }));

    /* ══ 2 · EL PUENTE: CONTRATO ══ */
    ok('4) el puente exporta las 3 listas de la prueba',
        bridge.indexOf('PERFILES_DISC: PERFILES_DISC') >= 0 &&
        bridge.indexOf('NIVELES_ANCLA: NIVELES_ANCLA') >= 0 &&
        bridge.indexOf('VEREDICTOS_PRUEBA: VEREDICTOS_PRUEBA') >= 0);
    ok('5) el puente registra los 3 canales nuevos',
        ['guardarPruebaPsico', 'marcarNoContinua', 'reabrirProceso'].every(function (c) {
            return bridge.indexOf("['" + c + "',") >= 0;
        }));
    ok('6) el Aspirante trae la prueba y el estado del proceso',
        bridge.indexOf('pruebaPsico: pruebaPsico') >= 0 &&
        bridge.indexOf('_derivarEtapaPruebas(base, pruebaPsico)') >= 0 &&
        bridge.indexOf('noContinua: !!row.no_continua_en') >= 0);
    ok('7) un proceso cerrado no se toca (el guard cubre los dos casos)',
        /function _rechazarSiCerrado[\s\S]{0,400}NO_CONTINUA/.test(bridge));
    ok('8) el filtro de estado conoce "no_continua"',
        bridge.indexOf("f.estado === 'no_continua'") >= 0);
    ok('9) un proceso cerrado no cuenta como pendiente en los KPIs',
        /mes\.forEach\(function \(a\) \{[\s\S]{0,160}if \(a\.noContinua\) return;/.test(bridge));

    /* ══ 3 · EL PUENTE: COMPORTAMIENTO (base de mentira) ══ */
    let comportamiento = '';
    try {
        const db = crearDb();
        db.filas.sel_1 = filaAspirante('sel_1');
        db.filas.sel_2 = filaAspirante('sel_2');
        const m = montarPuente(db, bridge);
        const h = m.handlers;
        // El wrapper del canal recibe (event, payload): sin el event, el
        // payload se pierde y el handler responde "no existe".
        const inv = function (canal, payload) { return h[canal]({}, payload || {}); };
        const log = console.log;
        console.log = function () { };
        try {
            const sinMotivo = inv('guardarPruebaPsico', { id: 'sel_1', fecha: '2026-12-09', veredicto: 'pasa' });
            const sinVeredicto = inv('guardarPruebaPsico', { id: 'sel_1', fecha: '2026-12-09', motivo: 'Cumple el perfil' });
            const discAMedias = inv('guardarPruebaPsico', {
                id: 'sel_1', fecha: '2026-12-09', veredicto: 'pasa', motivo: 'Cumple',
                disc: { d: 10, i: '', s: '', c: '' }
            });
            const fechaFutura = inv('guardarPruebaPsico', {
                id: 'sel_1', fecha: '2099-01-01', veredicto: 'pasa', motivo: 'Cumple'
            });
            const pasa = inv('guardarPruebaPsico', {
                id: 'sel_1', fecha: '2026-12-09', proveedor: 'Ancla de Carrera + DISC',
                perfil: 'laboral', disc: { d: 10, i: 95, s: 90, c: 93 },
                dominantes: 'S, C', patron: 'Perfeccionista',
                anclas: [{ nombre: 'Servicio-Dedicación', puntaje: '5.8', nivel: 'Muy alto' }],
                veredicto: 'pasa', motivo: 'El perfil coincide con el cargo', token: 't'
            });
            const guardado = JSON.parse(db.filas.sel_1.prueba_psico || '{}');
            // La instantánea es justo después del PASA: más abajo el mismo
            // aspirante se cierra a mano, y el estado deja de ser el de aquí.
            const abiertaTrasPasa = db.filas.sel_1.no_continua_en;

            const noPasa = inv('guardarPruebaPsico', {
                id: 'sel_2', fecha: '2026-12-09', veredicto: 'no_pasa',
                motivo: 'No cumple el perfil del cargo', token: 't'
            });
            // El cierre se mira aquí: más abajo sel_2 se reabre.
            const cierrePorNoPasa = {
                flag: noPasa.data ? noPasa.data.noContinua : null,
                en: db.filas.sel_2.no_continua_en,
                motivo: db.filas.sel_2.no_continua_motivo
            };
            // 📦1219 · Guardar un veredicto ya NO es un dato suelto: el
            // "no pasa" EJECUTA la etapa apto y TERMINA el proceso aqui, con
            // la nota como motivo. El proceso ya cerrado no se puede cerrar
            // otra vez (y no acepta avances: eso se prueba abajo).
            const cierreAMano = inv('marcarNoContinua', {
                id: 'sel_2', motivo: 'No superó la prueba psicotécnica', token: 't'
            });
            // La foto del cierre se toma AQUI: mas abajo sel_2 se reabre
            // y el estado deja de ser el de este momento.
            const cierreManual = {
                ok: cierreAMano.success === true,
                en: db.filas.sel_2.no_continua_en,
                motivo: db.filas.sel_2.no_continua_motivo
            };
            const avanceCerrado = inv('registrarAvance', { id: 'sel_2', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-09' });
            const contactoCerrado = inv('setProximoContacto', { id: 'sel_2', fecha: '2026-12-10' });

            const sinMotivoCierre = inv('marcarNoContinua', { id: 'sel_1' });
            const cerrar = inv('marcarNoContinua', { id: 'sel_1', motivo: 'Retiro voluntario', token: 't' });
            const reabrir = inv('reabrirProceso', { id: 'sel_2', token: 't' });
            const reabrirDosVeces = inv('reabrirProceso', { id: 'sel_2', token: 't' });

            const seguimiento = inv('getSeleccionSeguimiento', { empresaId: 'Aseplus' });
            const exportCerrados = inv('exportarSeleccionCSV', { empresaId: 'Aseplus', filtros: { estado: 'no_continua' } });
            const exportTodos = inv('exportarSeleccionCSV', { empresaId: 'Aseplus', filtros: {} });

            ok('10) sin motivo la prueba NO se guarda',
                sinMotivo.success === false && !!sinMotivo.error.extra.errores.motivo);
            ok('11) sin veredicto la prueba NO se guarda',
                sinVeredicto.success === false && !!sinVeredicto.error.extra.errores.veredicto);
            ok('12) un DISC a medias NO se guarda',
                discAMedias.success === false && !!discAMedias.error.extra.errores.disc);
            ok('13) una fecha futura NO se guarda',
                fechaFutura.success === false && !!fechaFutura.error.extra.errores.fecha);
            ok('14) con PASA se guarda el resultado y el proceso sigue abierto',
                pasa.success === true && guardado.veredicto === 'pasa' &&
                guardado.motivo === 'El perfil coincide con el cargo' &&
                guardado.disc.s === 90 && guardado.anclas.length === 1 &&
                abiertaTrasPasa === null);
            ok('15) el autor de la decisión queda registrado',
                guardado.decididoPor === 'Javier' && !!guardado.decididoEn);
            // 📦1219 · El "no pasa" ahora termina el proceso en el paso 4: se
            // cierra con la nota escrita como motivo. El cierre sigue siendo
            // reversible (mas abajo sel_2 se reabre).
            ok('16) con NO PASA el proceso CIERRA en el paso 4 con la nota como motivo',
                noPasa.success === true && cierrePorNoPasa.flag === true &&
                !!cierrePorNoPasa.en &&
                String(cierrePorNoPasa.motivo).indexOf('No cumple el perfil del cargo') >= 0);
            ok('16b) un proceso ya cerrado no se puede cerrar otra vez',
                cierreManual.ok === false && !!cierreManual.en &&
                String(cierreManual.motivo).indexOf('No cumple el perfil del cargo') >= 0);
            ok('17) un proceso cerrado rechaza el avance',
                avanceCerrado.success === false && avanceCerrado.error.code === 'NO_CONTINUA');
            ok('18) un proceso cerrado rechaza el próximo contacto',
                contactoCerrado.success === false && contactoCerrado.error.code === 'NO_CONTINUA');
            ok('19) cerrar sin motivo se rechaza; con motivo cierra',
                sinMotivoCierre.success === false && cerrar.success === true &&
                db.filas.sel_1.no_continua_motivo === 'Retiro voluntario');
            ok('20) reabrir limpia el cierre y deja el evento en la línea de tiempo',
                reabrir.success === true && db.filas.sel_2.no_continua_en === null &&
                db.filas.sel_2.no_continua_motivo === null &&
                db.eventos.some(function (e) { return e.tipo === 'reapertura'; }));
            ok('21) reabrir dos veces se rechaza (no hay cierre que abrir)',
                reabrirDosVeces.success === false && reabrirDosVeces.error.code === 'NO_CERRADO');
            ok('22) el seguimiento trae las listas de la prueba',
                seguimiento.success === true &&
                seguimiento.data.perfilesDisc.length === 3 &&
                seguimiento.data.nivelesAncla.length === 4 &&
                seguimiento.data.veredictosPrueba.indexOf('no_pasa') >= 0);
            ok('23) el filtro "no_continua" exporta SOLO los cerrados',
                exportCerrados.success === true && exportCerrados.data.filas === 1 &&
                exportTodos.success === true && exportTodos.data.filas === 2);
            ok('24) el cierre y la prueba dejan eventos en la línea de tiempo',
                db.eventos.some(function (e) { return e.tipo === 'prueba_psico'; }) &&
                db.eventos.some(function (e) { return e.tipo === 'no_continua'; }));
        } finally {
            console.log = log;
        }
    } catch (e) {
        comportamiento = e.message;
        ok('10-24) el comportamiento del puente se pudo ejercitar', false, comportamiento);
    }

    /* ══ 4 · EL PRELOAD ══ */
    ok('25) el preload expone los 3 canales',
        preload.indexOf('selGuardarPruebaPsico') >= 0 &&
        preload.indexOf('selMarcarNoContinua') >= 0 &&
        preload.indexOf('selReabrirProceso') >= 0);

    /* ══ 5 · EL EXTRACTOR DEL INFORME ══ */
    let ext = null;
    let errorExt = '';
    try { ext = montarExtractor(A.extractor); } catch (e) { errorExt = e.message; }
    ok('38) el extractor del informe carga', !!ext, errorExt);

    ok('39) el extractor lee el nombre del evaluado',
        !!ext && ext.leerNombre(INFORME) === 'Garcias Lagares Juan Pablo',
        ext ? String(ext.leerNombre(INFORME)) : 'sin extractor');

    ok('40) el extractor lee las anclas con su puntaje y su nivel',
        !!ext && ext.leerAnclas(INFORME).length === 3 &&
        ext.leerAnclas(INFORME)[0].nombre === 'Servicio-Dedicación' &&
        ext.leerAnclas(INFORME)[0].puntaje === 5.8 &&
        ext.leerAnclas(INFORME)[0].nivel === 'Muy alto',
        ext ? JSON.stringify(ext.leerAnclas(INFORME).slice(0, 1)) : 'sin extractor');

    ok('41) el extractor lee los 3 perfiles del DISC',
        !!ext && ext.leerDisc(INFORME).i.laboral.valor === 95 &&
        ext.leerDisc(INFORME).i.personal.valor === 16 &&
        ext.leerDisc(INFORME).d.combinado.valor === 2 &&
        ext.leerDisc(INFORME).c.laboral.nivel === 'Alto',
        ext ? JSON.stringify(ext.leerDisc(INFORME).i) : 'sin extractor');

    ok('42) el extractor lee las dimensiones dominantes',
        !!ext && ext.leerDominantes(INFORME) && ext.leerDominantes(INFORME).texto === 'S, C',
        ext ? String(ext.leerDominantes(INFORME) && ext.leerDominantes(INFORME).texto) : 'sin extractor');

    ok('43) el extractor lee el patrón, la experiencia y la fase',
        !!ext && ext.leerPatron(INFORME) === 'Perfeccionista' &&
        ext.leerExperiencia(INFORME) === '6 años' &&
        ext.leerFase(INFORME) === 'Aspiración',
        ext ? (ext.leerPatron(INFORME) + ' / ' + ext.leerExperiencia(INFORME) + ' / ' + ext.leerFase(INFORME)) : 'sin extractor');

    ok('44) el extractor lee el nombre de la prueba',
        !!ext && ext.leerProveedor(INFORME) === 'Ancla de Carrera + DISC',
        ext ? String(ext.leerProveedor(INFORME)) : 'sin extractor');

    ok('45) un texto que NO es el informe no inventa datos',
        !!ext && ext.analizarTexto('un documento cualquiera sin datos') &&
        ext.analizarTexto('un documento cualquiera sin datos').datos.anclas.length === 0 &&
        ext.analizarTexto('un documento cualquiera sin datos').datos.nombre === null &&
        ext.analizarTexto('un documento cualquiera sin datos').avisos.length > 0);

    /* ══ 6 · EL DROPZONE ══ */
    ok('46) el modal tiene el dropzone y el input de archivo',
        sel.indexOf('id="selg-ps-drop"') >= 0 &&
        sel.indexOf('id="selg-ps-file"') >= 0 &&
        sel.indexOf('accept="application/pdf,.pdf"') >= 0);
    ok('47) el dropzone lee el archivo y pide el informe al main',
        sel.indexOf('new FileReader()') >= 0 &&
        sel.indexOf('readAsArrayBuffer') >= 0 &&
        sel.indexOf('selLeerPruebaPsicoPdf') >= 0);
    ok('48) el dropzone avisa si el nombre del informe NO es el del aspirante',
        sel.indexOf('Ojo: el informe es de') >= 0);
    ok('49) lo que se leyó del informe se guarda (anclas, experiencia, fase)',
        sel.indexOf('anclasInforme: (leido && leido.anclas) || []') >= 0 &&
        sel.indexOf('experiencia: (leido && leido.experiencia) || null') >= 0 &&
        sel.indexOf('fase: (leido && leido.fase) || null') >= 0);
    ok('50) el CSS pinta el dropzone y su estado de arrastre',
        selCss.indexOf('.selg-drop {') >= 0 && selCss.indexOf('.selg-drop.is-drag') >= 0);
    ok('51) el preload y el puente traen el canal del informe',
        preload.indexOf('selLeerPruebaPsicoPdf') >= 0 &&
        bridge.indexOf("['leerPruebaPsicoPdf', _handlerLeerPruebaPsicoPdf]") >= 0);

    /* ══ 7 · LA VISTA MONTADA (jsdom) ══ */
    // §7.2b · Una pantalla se prueba MONTADA: el DOM real, no el texto.
    try {
        const montada = montarVistaJsdom(A);
        const win = montada.win;
        const comp = montada.comp;
        comp._modalPruebaPsico('sel_1');
        const drop = win.document.getElementById('selg-ps-drop');
        const archivo = win.document.getElementById('selg-ps-file');
        ok('54) el modal montado tiene el dropzone, el input y los 4 campos DISC',
            !!drop && !!archivo &&
            win.document.querySelectorAll('#selg-ps-d, #selg-ps-i, #selg-ps-s, #selg-ps-c').length === 4);

        const backdrop = win.document.getElementById('selg-backdrop');
        const aviso = comp._llenarDesdeInforme(backdrop, {
            nombre: 'Garcias Lagares Juan Pablo',
            proveedor: 'Ancla de Carrera + DISC',
            dominantes: 'S, C',
            patron: 'Perfeccionista',
            disc: { d: { personal: { valor: 3 }, laboral: { valor: 10 }, combinado: { valor: 2 } },
                    i: { personal: { valor: 16 }, laboral: { valor: 95 }, combinado: { valor: 60 } },
                    s: { personal: { valor: 95 }, laboral: { valor: 90 }, combinado: { valor: 91 } },
                    c: { personal: { valor: 95 }, laboral: { valor: 93 }, combinado: { valor: 96 } } },
            anclas: [{ nombre: 'Servicio-Dedicación', puntaje: 5.8, nivel: 'Muy alto' }]
        }, comp.aspirantes[0]);
        ok('55) el informe llena el formulario (DISC del perfil laboral, dominantes, patrón y anclas)',
            backdrop.querySelector('#selg-ps-s').value === '90' &&
            backdrop.querySelector('#selg-ps-dominantes').value === 'S, C' &&
            backdrop.querySelector('#selg-ps-patron').value === 'Perfeccionista' &&
            backdrop.querySelector('#selg-ps-an-n0').value === 'Servicio-Dedicación' &&
            backdrop.querySelector('#selg-ps-proveedor').value === 'Ancla de Carrera + DISC');
        ok('56) con el nombre del informe igual NO hay aviso',
            aviso === '');

        const avisoOtro = comp._llenarDesdeInforme(backdrop, {
            nombre: 'OTRO ASPIRANTE', proveedor: 'x', dominantes: null, patron: null, disc: {}, anclas: []
        }, comp.aspirantes[0]);
        ok('57) si el informe es de OTRO persona, la vista avisa',
            typeof avisoOtro === 'string' && avisoOtro.indexOf('OTRO ASPIRANTE') >= 0,
            String(avisoOtro).slice(0, 80));

        // El formulario se LIMPIA antes: si no, los valores de la lectura
        // anterior quedan puestos y el check miente (§7.2).
        ['#selg-ps-d', '#selg-ps-i', '#selg-ps-s', '#selg-ps-c', '#selg-ps-dominantes',
         '#selg-ps-patron', '#selg-ps-proveedor', '#selg-ps-an-n0'].forEach(function (sel) {
            const el = backdrop.querySelector(sel);
            if (el) el.value = '';
        });
        // 📦1174 · El canal devuelve la ENVOLTURA {datos, avisos}. Con esa
        // forma el formulario se tiene que llenar IGUAL: si no, el informe
        // se lee pero el formulario sale vacio.
        const avisoEnv = comp._llenarDesdeInforme(backdrop, {
            datos: {
                nombre: 'Garcias Lagares Juan Pablo',
                proveedor: 'Ancla de Carrera + DISC',
                dominantes: 'S, C',
                patron: 'Perfeccionista',
                disc: { d: { personal: { valor: 3 }, laboral: { valor: 10 }, combinado: { valor: 2 } },
                        i: { personal: { valor: 16 }, laboral: { valor: 95 }, combinado: { valor: 60 } },
                        s: { personal: { valor: 95 }, laboral: { valor: 90 }, combinado: { valor: 91 } },
                        c: { personal: { valor: 95 }, laboral: { valor: 93 }, combinado: { valor: 96 } } },
                anclas: [{ nombre: 'Servicio-Dedicación', puntaje: 5.8, nivel: 'Muy alto' }]
            },
            avisos: []
        }, comp.aspirantes[0]);
        ok('58) con la envoltura del canal el formulario se llena igual',
            backdrop.querySelector('#selg-ps-d').value === '10' &&
            backdrop.querySelector('#selg-ps-s').value === '90' &&
            backdrop.querySelector('#selg-ps-dominantes').value === 'S, C' &&
            backdrop.querySelector('#selg-ps-an-n0').value === 'Servicio-Dedicación' &&
            avisoEnv === '');
        montada.dom.window.close();
    } catch (e) {
        ok('54-58) la vista montada se pudo revisar', false, e.message);
    }

    /* ══ 8 · LA VISTA ══ */
    let sandbox = null;
    let errorVm = '';
    try { sandbox = compilaVista(sel); } catch (e) { errorVm = e.message; }
    ok('26) la vista compila', !!sandbox, errorVm);

    ok('27) el veredicto NO cuelga del nombre y el de "No continúa" sigue',
        sel.indexOf('this._badgePrueba(a) +') < 0 &&
        sel.indexOf('this._badgePrueba(a, ') >= 0 &&
        sel.indexOf('>NO CONTINÚA</span>') >= 0);
    // 📦1223 · El boton de la prueba va DENTRO de la linea de tiempo.
    ok('28) el expediente pone el boton de la prueba en la linea de tiempo',
        sel.indexOf('data-selg-accion="resultados-prueba"') >= 0 &&
        sel.indexOf('selg-psico__motivo') >= 0);
    ok('29) el expediente avisa el cierre y ofrece reabrir',
        sel.indexOf('selg-aviso--nocontinua') >= 0 &&
        sel.indexOf('Reabrir proceso') >= 0);
    ok('30) el tablero excluye los procesos cerrados',
        /_visibles\(\)\.filter\(function \(a\) \{ return !a\.noContinua; \}\)/.test(sel));
    ok('31) el modal de la prueba exige veredicto y motivo',
        sel.indexOf('selg-ps-veredicto') >= 0 &&
        sel.indexOf('Motivo de la decisión (obligatorio)') >= 0);
    ok('32) el modal dice que el informe no trae veredicto',
        sel.indexOf('El informe del proveedor no trae veredicto') >= 0);
    ok('33) el filtro de estado trae la opción en el HTML y en el fallback',
        selHtml.indexOf('<option value="no_continua">No continúa</option>') >= 0 &&
        sel.indexOf('<option value="no_continua">No continúa</option>') >= 0);
    ok('34) el CSS pinta el badge rojo y la tarjeta',
        selCss.indexOf('.selg-badge--red') >= 0 &&
        selCss.indexOf('.selg-psico__fill') >= 0);

    /* ══ 6 · LOS SELLOS ?v= (se derivan, no se fijan) ══ */
    const selloCss = (idx.match(/seleccion\/index\.css\?v=([^"'\s]+)/) || [])[1] || '';
    const selloJs = (idx.match(/seleccion\/index\.js\?v=([^"'\s]+)/) || [])[1] || '';
    const selloHtml = (sel.match(/seleccion\/index\.html\?v=([^"'\s]+)/) || [])[1] || '';
    ok('35) el CSS, el JS y el HTML de la vista comparten el mismo sello ?v=',
        !!selloCss && selloCss === selloJs && selloHtml === selloJs,
        'css=' + selloCss + ' js=' + selloJs + ' html=' + selloHtml);

    /* ══ 7 · HIGIENE ══ */
    const malas = barrido(schema).concat(barrido(bridge), barrido(preload), barrido(A.extractor),
        barrido(sel), barrido(selHtml), barrido(selCss));
    ok('36) sin CJK, cirilico ni hangul en lo que se toco',
        malas.length === 0, malas.map(function (b) { return b.cp; }).join(','));

    ['main/gestion-humana-schema-sql.js',
     'main/seleccion-seguimiento-bridge.js',
     'utils/seleccionPruebaPdf.js',
     'preload.js',
     'modules/gestion-humana/seleccion/index.js',
     'modules/gestion-humana/seleccion/index.html',
     'modules/gestion-humana/seleccion/index.css'].forEach(function (rel) {
        const buf = fs.readFileSync(path.join(APP, rel));
        const txt = buf.toString('utf8');
        const crlf = (txt.match(/\r\n/g) || []).length;
        const bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
        ok('37) ' + rel + ' es LF puro y sin BOM', crlf === 0 && !bom,
            'crlf=' + crlf + ' bom=' + bom);
    });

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
        nombre: 'el motivo de la decisión deja de ser obligatorio',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    errores.motivo = 'El motivo de la decisión es obligatorio.';",
                "    errores.motivo = '';");
        }
    },
    {
        nombre: 'un DISC a medias se acepta',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    errores.disc = 'Los cuatro puntajes DISC van juntos: D, I, S y C.';",
                "    errores.disc = '';");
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
        nombre: 'un proceso cerrado vuelve a aceptar avances',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (a && a.noContinua) {",
                "  if (false) {");
        }
    },
    {
        nombre: 'reabrir ya no limpia el motivo del cierre',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    'UPDATE sel_aspirantes SET no_continua_en = NULL, no_continua_motivo = NULL, ' +",
                "    'UPDATE sel_aspirantes SET no_continua_en = NULL, ' +");
        }
    },
    {
        nombre: 'el tablero vuelve a arrastrar los procesos cerrados',
        muta: function (A) {
            A.sel = mutar(A.sel,
                'var lista = this._visibles().filter(function (a) { return !a.noContinua; });',
                'var lista = this._visibles();');
        }
    },
    {
        nombre: 'la tarjeta del expediente pierde el "por qué"',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "'<p class=\"selg-psico__motivo\"><b>Por qué:</b> ' + this._escHtml(p.motivo || '—') + '</p>' +",
                "'' +");
        }
    },
    {
        nombre: 'el filtro de estado pierde la opción en el HTML',
        muta: function (A) {
            A.selHtml = mutar(A.selHtml,
                '<option value="no_continua">No continúa</option>', '');
        }
    },
    {
        nombre: 'el sello del HTML de la vista se queda viejo',
        muta: function (A) {
            const sello = (A.sel.match(/seleccion\/index\.html\?v=([^"'\s]+)/) || [])[1] || 'NO-HAY';
            A.sel = mutar(A.sel,
                'modules/gestion-humana/seleccion/index.html?v=' + sello,
                'modules/gestion-humana/seleccion/index.html?v=GH-20261203-dd1157');
        }
    },
    {
        nombre: 'el extractor junta las dimensiones dominantes',
        muta: function (A) {
            A.extractor = mutar(A.extractor,
                "        texto: pares.map(function (x) { return x.letra; }).join(', ')",
                "        texto: pares.map(function (x) { return x.letra; }).join('')");
        }
    },
    {
        nombre: 'el extractor toma la fase de la tabla y no de la frase',
        muta: function (A) {
            A.extractor = mutar(A.extractor,
                '    return mejor < 0 ? null : nombre;',
                '    return mejor < 0 ? null : FASES[0];');
        }
    },
    {
        nombre: 'se cuela un CJK en la vista',
        muta: function (A) {
            A.sel = mutar(A.sel, 'class SeleccionComponent {',
                'class SeleccionComponent { /* ' + '\u65e5\u672c\u8a9e' + ' */');
        }
    },
    {
        nombre: 'el dropzone no desenpaqueta la respuesta del canal',
        muta: function (A) {
            A.sel = mutar(A.sel, 'leido = env.datos || {};', 'leido = env || {};');
        }
    },
    {
        nombre: 'la vista no acepta la envoltura del canal',
        muta: function (A) {
            A.sel = mutar(A.sel, 'if (d && d.datos) d = d.datos;', 'if (d && d.datos && false) d = d.datos;');
        }
    }];

// La parte que necesita await: el canal que lee el PDF.
async function correrAsync(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });
    try {
        const db = crearDb();
        db.filas.sel_1 = filaAspirante('sel_1');
        const m = montarPuente(db, A.bridge);
        const inv = function (canal, payload) { return m.handlers[canal]({}, payload || {}); };
        const sinArchivo = await inv('leerPruebaPsicoPdf', {});
        ok('52) sin archivo el canal lo rechaza',
            sinArchivo.success === false && !!sinArchivo.error.code,
            JSON.stringify(sinArchivo).slice(0, 120));
        const noEsPdf = await inv('leerPruebaPsicoPdf', { bytes: new Uint8Array([1, 2, 3]) });
        ok('53) un archivo que no es un PDF se rechaza',
            noEsPdf.success === false && !!noEsPdf.error.code,
            JSON.stringify(noEsPdf).slice(0, 120));
    } catch (e) {
        ok('52-53) el canal del PDF se pudo ejercitar', false, e.message);
    }    // 📦1174 · EL CAMINO REAL DEL DROPZONE: se suelta el archivo, la vista lo
    // lee, lo pasa al canal y el canal devuelve la ENVOLTURA {datos, avisos}.
    // Este camino es el que llego VACIO a la app: la vista leia la envoltura
    // como si fueran los datos.
    try {
        const envelope = {
            datos: {
                nombre: 'Garcias Lagares Juan Pablo',
                proveedor: 'Ancla de Carrera + DISC',
                dominantes: 'S, C',
                patron: 'Perfeccionista',
                experiencia: '6 años',
                fase: 'Aspiración',
                disc: { d: { personal: { valor: 3 }, laboral: { valor: 10 }, combinado: { valor: 2 } },
                        i: { personal: { valor: 16 }, laboral: { valor: 95 }, combinado: { valor: 60 } },
                        s: { personal: { valor: 95 }, laboral: { valor: 90 }, combinado: { valor: 91 } },
                        c: { personal: { valor: 95 }, laboral: { valor: 93 }, combinado: { valor: 96 } } },
                anclas: [
                    { nombre: 'Servicio-Dedicación', puntaje: 5.8, nivel: 'Muy alto' },
                    { nombre: 'Seguridad-Estabilidad', puntaje: 5.4, nivel: 'Muy alto' },
                    { nombre: 'Puro Reto-Desafíos', puntaje: 5.2, nivel: 'Muy alto' },
                    { nombre: 'Técnico Funcional', puntaje: 4.8, nivel: 'Alto' },
                    { nombre: 'Autonomía-Independencia', puntaje: 4.0, nivel: 'Alto' },
                    { nombre: 'Estilo de Vida', puntaje: 4.0, nivel: 'Alto' },
                    { nombre: 'Dirección General', puntaje: 3.6, nivel: 'Moderado' },
                    { nombre: 'Creatividad Emprendedora', puntaje: 3.6, nivel: 'Moderado' }
                ]
            },
            avisos: []
        };
        let pedido = null;
        let guardado = null;
        const montada = montarVistaJsdom(A, {
            selLeerPruebaPsicoPdf: function (payload) {
                pedido = payload;
                return Promise.resolve({ success: true, data: envelope });
            },
            selGuardarPruebaPsico: function (payload) {
                guardado = payload;
                return Promise.resolve({ success: true, data: { noContinua: false } });
            }
        });
        const win = montada.win;
        const comp = montada.comp;
        comp._ok = function () {};
        comp._error = function () {};
        comp._abrirExpediente = function () { return Promise.resolve(); };
        comp._modalPruebaPsico('sel_1');
        const drop = win.document.getElementById('selg-ps-drop');
        const pdf = new win.File(['%PDF-1.4'], 'Informe resultados GARCIAS LAGARES JUAN PABLO.pdf',
            { type: 'application/pdf' });
        const evento = new win.Event('drop', { bubbles: true, cancelable: true });
        Object.defineProperty(evento, 'dataTransfer', { value: { files: [pdf] } });
        drop.dispatchEvent(evento);
        // El FileReader del navegador es asincrono: se le da tiempo.
        await new Promise(function (r) { setTimeout(r, 80); });

        const v = function (sel) {
            const el = win.document.querySelector(sel);
            return el ? el.value : null;
        };
        ok('59) el dropzone manda el archivo al canal',
            !!pedido && !!pedido.nombre && !!pedido.bytes && pedido.bytes.length > 0,
            JSON.stringify(Object.keys(pedido || {})));
        ok('60) con la respuesta del canal el formulario QUEDA LLENO',
            v('#selg-ps-d') === '10' && v('#selg-ps-i') === '95' &&
            v('#selg-ps-s') === '90' && v('#selg-ps-c') === '93' &&
            v('#selg-ps-dominantes') === 'S, C' && v('#selg-ps-patron') === 'Perfeccionista' &&
            v('#selg-ps-proveedor') === 'Ancla de Carrera + DISC' &&
            v('#selg-ps-an-n0') === 'Servicio-Dedicación' && v('#selg-ps-an-p0') === '5.8' &&
            v('#selg-ps-an-v0') === 'Muy alto',
            'D=' + v('#selg-ps-d') + ' S=' + v('#selg-ps-s') + ' ancla=' + v('#selg-ps-an-n0'));

        const mensaje = win.document.getElementById('selg-ps-dropmsg');
        ok('61) el modal avisa que el informe se leyó',
            !!mensaje && String(mensaje.textContent).indexOf('Informe leído') >= 0,
            mensaje ? String(mensaje.textContent).slice(0, 90) : 'sin mensaje');

        // 📦1174 · Lo que se leyó se GUARDA: las 8 anclas del informe, la
        // experiencia, la fase y el nombre. Si el desempacado se rompe, esto
        // se guarda vacio y la evidencia del informe se pierde.
        win.document.getElementById('selg-ps-veredicto').value = 'pasa';
        win.document.getElementById('selg-ps-motivo').value = 'El perfil coincide con el cargo.';
        win.document.querySelector('[data-action="save"]').click();
        await new Promise(function (r) { setTimeout(r, 80); });
        ok('62) lo que se leyó del informe queda guardado (8 anclas, experiencia, fase y nombre)',
            !!guardado && Array.isArray(guardado.anclasInforme) && guardado.anclasInforme.length === 8 &&
            guardado.experiencia === '6 años' && guardado.fase === 'Aspiración' &&
            guardado.nombreInforme === 'Garcias Lagares Juan Pablo' &&
            guardado.anclas && guardado.anclas.length === 3 &&
            guardado.anclas[0].nombre === 'Servicio-Dedicación' &&
            guardado.disc && guardado.disc.s === '90',
            guardado ? JSON.stringify({ anclasInforme: (guardado.anclasInforme || []).length,
                experiencia: guardado.experiencia, fase: guardado.fase,
                nombreInforme: guardado.nombreInforme }).slice(0, 140) : 'no se guardo nada');
        montada.dom.window.close();
    } catch (e) {
        ok('59-62) el camino del dropzone se pudo ejercitar', false, e.message);
    }
    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(function (c) { return !c.c; })
            .map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
    };
}

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1174 · la prueba psicotécnica y el "No continúa" ═══\n');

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
            // La mutación no aplicó: el ancla ya no está o está más de una vez.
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
        ' checks | ' + MORDIDAS.length +
        ' mordidas | ' + mudas + ' muerden | ' + vacios + ' vacias');
    if (mudas < MORDIDAS.length) {
        console.log('\n❌ hay mordidas que no muerden');
        process.exit(1);
    }
    console.log('\n✅ La prueba psicotécnica quedo como insumo de la decision:');
    console.log('   · el veredicto y su motivo son obligatorios y los pone una persona');
    console.log('   · el "no pasa" CIERRA el proceso en el paso 4, con la nota como motivo');
    console.log('   · cerrar no borra nada y se puede reabrir');
    console.log('   · el tablero y los KPIs no cuentan un proceso cerrado como pendiente');
    process.exit(0);
})();
