// main/test-gestion-humana-seleccion-flujo-1210.js
// 📦1210 · El FLUJO del proceso de seleccion en 6 etapas y la columna AVANCE
// que cuenta el proceso sin contradecirse.
//
// -- Por que este test existe --
// El owner reviso el flujo con el proceso real en la cabeza:
//   1. El paso 1 es el INGRESO (el memo del cliente).
//   2. El paso 2 es PROGRAMAR LA ENTREVISTA (no "por contactar").
// Y al mirar la tabla vio que la columna AVANCE no contaba la historia:
//   · un candidato en "Memo" mostraba 4 puntos grises (las etapas 1 y 2 no
//     tenian punto, asi que no se veia donde estaba);
//   · un candidato en "Por contactar" mostraba el punto azul en la etapa
//     "Entrevista" (el azul caia en una etapa que no era la actual);
//   · un candidato CONTRATADO seguia en la columna 3 o 5 del tablero con el
//     badge CONTRATADO (dos verdades en la misma pantalla) y la columna
//     "6 · Contratado" estaba siempre vacia.
//
// Lo que este test fija:
//   1. El flujo son 6 etapas (memo, entrevista, pruebas, apto, examenes,
//      contratacion). La etapa "contacto" ya no existe en ningun lado.
//   2. La etapa 2 se llama Entrevista en el tablero, en el modal y en la
//      etiqueta corta de la columna AVANCE.
//   3. La columna AVANCE dibuja UN punto por etapa y el azul cae SIEMPRE en
//      la etapa actual (la que esta agendada se distingue sin mentirse).
//   4. El proceso CERRADO (APTO CONTRATADO sin nada agendado) cae en la
//      columna 6 del tablero con el AVANCE toda en verde, y el dato NO se
//      reescribe: el que tiene un examen AGENDADO sigue en el flujo.
//
// -- Por que hay mordidas --
// Un test que solo dice "no esta" no prueba nada: las mordidas son mutaciones
// del codigo real que DEBEN hacer caer este test.
//
// Uso: node main/test-gestion-humana-seleccion-flujo-1210.js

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
    bridge: leer('main/seleccion-seguimiento-bridge.js'),
    sel: leer('modules/gestion-humana/seleccion/index.js'),
    selCss: leer('modules/gestion-humana/seleccion/index.css'),
    schema: leer('main/gestion-humana-schema-sql.js')
};

// Mutar sin usar String.replace con $ (trampa del PROMPT.md).
function mutar(texto, antes, despues) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' + String(antes).slice(0, 70));
    }
    return partes.join(despues);
}

// ═══════════════════════════════════════════════════════════════════
// UNA BASE DE MENTIRA: el test NO abre la base de datos (§7.7).
// ═══════════════════════════════════════════════════════════════════

const ETAPAS = ['memo', 'entrevista', 'pruebas', 'apto', 'examenes', 'contratacion'];

function etapasVacias() {
    const o = {};
    ETAPAS.forEach(function (e) { o[e] = { estado: 'pendiente', fecha: null, resultado: null, nota: null }; });
    return o;
}

function filaAspirante(id, opciones) {
    const op = opciones || {};
    const etapas = etapasVacias();
    (op.hechas || []).forEach(function (e) {
        etapas[e] = { estado: 'realizado', fecha: '2026-12-04', resultado: 'OK', nota: 'a mano' };
    });
    Object.keys(op.estados || {}).forEach(function (e) {
        etapas[e] = { estado: op.estados[e], fecha: '2026-12-06', resultado: null, nota: null };
    });
    return {
        id: id, empresa_id: 'Aseplus', nombre: op.nombre || ('Aspirante ' + id),
        cedula: '1045326587', celular: '3216480746', correo: 'jrf@gmail.com', cargo: 'Analista',
        fecha_inicio: '2026-12-01', etapas: JSON.stringify(etapas),
        apto_estado: op.aptoEstado || 'pendiente',
        apto_puntaje: null, proximo_contacto: null, observacion: null,
        etiquetas: '[]', eliminado_en: null, eliminado_por: null, motivo_baja: null,
        prueba_psico: null, no_continua_en: null, no_continua_motivo: null, no_continua_por: null,
        created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z'
    };
}

function crearDb() {
    const filas = {};
    const eventos = [];
    const db = {
        filas: filas,
        eventos: eventos,
        exec: function () { return undefined; },
        prepare: function (sql) {
            const s = String(sql);
            return {
                get: function (arg) {
                    if (s.indexOf('FROM sel_aspirantes WHERE id =') >= 0) return filas[arg] || null;
                    throw new Error('tabla desconocida: ' + s.slice(0, 40));
                },
                all: function (arg) {
                    if (s.indexOf('FROM sel_aspirantes WHERE empresa_id =') >= 0) {
                        return Object.keys(filas)
                            .map(function (k) { return filas[k]; })
                            .filter(function (r) { return r.empresa_id === arg; });
                    }
                    if (s.indexOf('FROM sel_eventos') >= 0) return [];
                    return [];
                },
                run: function () {
                    const a = Array.prototype.slice.call(arguments);
                    if (s.indexOf('INSERT INTO sel_eventos') >= 0) {
                        eventos.push({ tipo: a[2], etapa: a[3], fecha: a[4], texto: a[5] });
                        return { changes: 1 };
                    }
                    return { changes: 1 };
                }
            };
        }
    };
    return db;
}

// ═══════════════════════════════════════════════════════════════════
// EL PUENTE EN UN vm (trampa 358: el codigo mutado se EVALUA)
// ═══════════════════════════════════════════════════════════════════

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

// ═══════════════════════════════════════════════════════════════════
// LA VISTA MONTADA (jsdom)
// ═══════════════════════════════════════════════════════════════════

function etapasDeVista(hechas, estados) {
    const o = {};
    ETAPAS.forEach(function (e) {
        if (hechas.indexOf(e) >= 0) {
            o[e] = { estado: 'realizado', fecha: '2026-12-04', resultado: 'OK', nota: null };
        } else if (estados && estados[e]) {
            o[e] = { estado: estados[e], fecha: '2026-12-06', resultado: null, nota: null };
        } else {
            o[e] = { estado: 'pendiente', fecha: null, resultado: null, nota: null };
        }
    });
    return o;
}

function aspirante(id, nombre, etapaActual, etiquetaActual, etapas, extra) {
    const a = {
        id: id, nombre: nombre, cedula: '1045326587', celular: '3216480746',
        correo: 'jrf@gmail.com', cargo: 'Analista', fechaInicio: '2026-12-01',
        etapas: etapas, aptoEstado: 'pendiente', aptoPuntaje: null, proximoContacto: null,
        observacion: null, etiquetas: [], etapaActual: etapaActual, etiquetaActual: etiquetaActual,
        pruebaPsico: null, noContinua: false, baja: false
    };
    return Object.assign(a, extra || {});
}

const ASPIRANTES = [
    // En la entrevista: el paso 2 del proceso (la entrevista por agendar).
    aspirante('sel_1', 'Bernardo', 'entrevista', 'Entrevista',
        etapasDeVista(['memo'])),
    // En las pruebas: ya se hizo la entrevista.
    aspirante('sel_2', 'Zulma', 'pruebas', 'Pruebas',
        etapasDeVista(['memo', 'entrevista'])),
    // Contratado con un examen AGENDADO: el proceso sigue (falta el
    // examen y la firma). El azul cae en la etapa del examen.
    aspirante('sel_3', 'Yolanda', 'examenes', 'Exámenes',
        etapasDeVista(['memo', 'entrevista', 'pruebas', 'apto'], { examenes: 'programado' }),
        { aptoEstado: 'contratado' }),
    // El memo todavia no llego pero la entrevista ya esta agendada.
    aspirante('sel_4', 'Prueba', 'memo', 'Memo',
        etapasDeVista([], { entrevista: 'programado' })),
    // Contratado sin nada agendado: el proceso esta CERRADO. Va a la
    // columna 6 y su AVANCE va toda en verde.
    aspirante('sel_5', 'Maribel', 'contratacion', 'Contratado',
        etapasDeVista(['memo', 'entrevista', 'pruebas', 'apto']),
        { aptoEstado: 'contratado', procesoCerrado: true })
];

function celdasDeFila(html, id) {
    const re = new RegExp('<tr tabindex="0" data-id="' + id + '"[^>]*>([\\s\\S]*?)<\\/tr>');
    const m = html.match(re);
    if (!m) return [];
    return m[1].split('<td').slice(1);
}

async function montarVista(sel) {
    const dom = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
        { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
    const win = dom.window;
    win.electronAPI = {
        selGetSeguimiento: function () {
            return Promise.resolve({
                success: true,
                data: {
                    aspirantes: ASPIRANTES, bajas: [], eventos: [], periodos: [],
                    periodoActivo: 'todos', kpis: {}, eventosResumen: {}
                }
            });
        }
    };
    win.GestionHumanaToast = {
        success: function () { }, error: function () { }, warning: function () { }, info: function () { }
    };
    win.fetch = function () { return Promise.reject(new Error('sin html')); };
    win.eval(sel);
    const comp = new win.SeleccionComponent(win.document.getElementById('raiz'),
        'Aseplus', 'Selección y Contratación', 'Selección', function () { });
    await comp.render();
    comp.aspirantes = ASPIRANTES.slice();
    comp._renderTabla();
    return { dom: dom, win: win, comp: comp };
}

// ═══════════════════════════════════════════════════════════════════
// LOS CHECKS
// ═══════════════════════════════════════════════════════════════════

async function correr(A) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · EL FLUJO: 6 etapas, la 2 es la entrevista ══ */
    try {
        const db = crearDb();
        // Bernardo: solo el memo. El paso 2 (entrevista) es lo siguiente.
        db.filas.sel_1 = filaAspirante('sel_1', { nombre: 'Bernardo', hechas: ['memo'] });
        // Zulma: memo y entrevista hechas.
        db.filas.sel_2 = filaAspirante('sel_2', { nombre: 'Zulma', hechas: ['memo', 'entrevista'] });
        // Yolanda: APTO CONTRATADO con un examen AGENDADO: el proceso sigue
        // (falta coordinar el examen y la firma).
        db.filas.sel_3 = filaAspirante('sel_3', {
            nombre: 'Yolanda', hechas: ['memo', 'entrevista', 'pruebas', 'apto'],
            estados: { examenes: 'programado' }, aptoEstado: 'contratado'
        });
        // Maribel: APTO CONTRATADO sin nada agendado: el proceso esta cerrado.
        db.filas.sel_5 = filaAspirante('sel_5', {
            nombre: 'Maribel', hechas: ['memo', 'entrevista', 'pruebas', 'apto'],
            aptoEstado: 'contratado'
        });
        // Chucho: una fila vieja, con la etapa "contacto" todavia en el JSON.
        const viejo = filaAspirante('sel_4', { nombre: 'Chucho', hechas: ['memo'] });
        const etViejo = JSON.parse(viejo.etapas);
        etViejo.contacto = { estado: 'programado', fecha: '2026-12-06', resultado: null, nota: null };
        viejo.etapas = JSON.stringify(etViejo);
        db.filas.sel_4 = viejo;

        const m = montarPuente(db, A.bridge);
        const inv = function (canal, payload) { return m.handlers[canal]({}, payload || {}); };
        const leidos = inv('getSeleccionSeguimiento', { empresaId: 'Aseplus' });
        const porId = {};
        (leidos.data.aspirantes || []).forEach(function (a) { porId[a.id] = a; });
        const kpis = leidos.data.kpis || {};

        ok('1) el flujo tiene 6 etapas y la 2 es la entrevista',
            A.bridge.indexOf("'memo', 'entrevista', 'pruebas', 'apto', 'examenes', 'contratacion'") >= 0);
        ok('2) la etapa "contacto" ya no existe en el enum del proceso',
            A.bridge.indexOf("'memo', 'contacto'") < 0 &&
            A.bridge.indexOf("'contacto', 'pruebas'") < 0);
        ok('3) la columna 2 del tablero se llama Entrevista',
            /entrevista: '2 Entrevista'/.test(A.bridge),
            (A.bridge.match(/entrevista: '[^']*'/) || [''])[0]);
        ok('4) la etiqueta corta de la etapa 2 es "Entrevista"',
            /entrevista: 'Entrevista'/.test(A.bridge));
        ok('5) la columna AVANCE dibuja un punto por etapa (las 6)',
            /var ETAPAS_FLUJO = \['memo', 'entrevista', 'pruebas', 'apto', 'examenes', 'contratacion'\]/.test(A.sel));

        ok('6) el candidato con solo el memo esta en la entrevista (el paso 2)',
            !!porId.sel_1 && porId.sel_1.etapaActual === 'entrevista' &&
            porId.sel_1.etiquetaActual === 'Entrevista',
            porId.sel_1 ? porId.sel_1.etapaActual : '?');
        ok('7) con la entrevista hecha, el candidato esta en pruebas',
            !!porId.sel_2 && porId.sel_2.etapaActual === 'pruebas',
            porId.sel_2 ? porId.sel_2.etapaActual : '?');
        ok('8) el APTO CONTRATADO sin nada agendado cierra el proceso',
            !!porId.sel_5 && porId.sel_5.procesoCerrado === true &&
            porId.sel_5.etapaActual === 'contratacion',
            porId.sel_5 ? porId.sel_5.etapaActual : '?');
        ok('9) el proceso cerrado deja la etiqueta "Contratado"',
            !!porId.sel_5 && porId.sel_5.etiquetaActual === 'Contratado',
            porId.sel_5 ? porId.sel_5.etiquetaActual : '?');
        ok('10) la clave vieja "contacto" del JSON se ignora al leer',
            !!porId.sel_4 && porId.sel_4.etapaActual === 'entrevista',
            porId.sel_4 ? porId.sel_4.etapaActual : '?');
        ok('11) el APTO CONTRATADO con un examen AGENDADO sigue en el flujo',
            !!porId.sel_3 && porId.sel_3.procesoCerrado === false &&
            porId.sel_3.etapaActual === 'examenes',
            porId.sel_3 ? porId.sel_3.etapaActual : '?');
        ok('12) el cierre NO reescribe las etapas que registro el cliente',
            !!porId.sel_5 && porId.sel_5.etapas.examenes.estado === 'pendiente' &&
            porId.sel_5.etapas.contratacion.estado === 'pendiente' &&
            !!porId.sel_3 && porId.sel_3.etapas.examenes.estado === 'programado',
            JSON.stringify(porId.sel_5 ? porId.sel_5.etapas.examenes : null));
        ok('13) el KPI no cuenta un proceso cerrado pero si el que tiene examen agendado',
            kpis.examenesPorCoordinar === 1 && kpis.contratados === 2,
            JSON.stringify(kpis));
    } catch (e) {
        ok('1-13) el puente se pudo ejercitar', false, e.message);
    }

    /* ══ 2 · EL IMPORTADOR ══ */
    ok('14) el importador llena la etapa "entrevista" con la columna ENTREVISTA',
        /etapas\.entrevista = eEntrevista;/.test(A.bridge));
    ok('15) el importador NO escribe la etapa "contacto"',
        A.bridge.indexOf('etapas.contacto') < 0);
    ok('16) el importador NO inventa la firma del contrato',
        /etapas\.contratacion = \{ estado: 'pendiente'/.test(A.bridge));
    ok('17) la migracion borra la clave "contacto" del JSON guardado',
        /json_remove\(etapas, '\$\.contacto'\)/.test(A.schema));

    /* ══ 3 · LA VISTA ══ */
    let vista = null;
    try {
        vista = await montarVista(A.sel);
        const win = vista.win;
        const comp = vista.comp;
        const html = win.document.getElementById('selg-tbody').innerHTML;

        // El tablero: 6 columnas y la 2 es la entrevista.
        comp._cambiarLente('tablero');
        await new Promise(function (r) { setTimeout(r, 20); });
        const cols = win.document.querySelectorAll('#selg-board .selg-col');
        ok('18) el tablero tiene 6 columnas', cols.length === 6, cols.length);
        const col2 = win.document.querySelector('#selg-board .selg-col[data-selg-col="2"]');
        ok('19) la columna 2 del tablero es la etapa "entrevista"',
            !!col2 && col2.getAttribute('data-selg-etapa') === 'entrevista',
            col2 ? col2.getAttribute('data-selg-etapa') : 'sin columna');
        ok('20) la columna 2 se titula "2 · Entrevista"',
            !!col2 && col2.textContent.indexOf('2 · Entrevista') >= 0,
            col2 ? col2.textContent.slice(0, 40) : 'sin columna');
        ok('21) el proceso cerrado va a la columna 6 (Contratado)',
            win.document.querySelectorAll('#selg-board .selg-col[data-selg-col="6"] .selg-tarjeta').length === 1);
        ok('22) el contratado con un examen agendado sigue en la columna 5 (Exámenes)',
            win.document.querySelectorAll('#selg-board .selg-col[data-selg-col="5"] .selg-tarjeta').length === 1);

        // La columna AVANCE: un punto por etapa y el azul en la etapa actual.
        comp._cambiarLente('tabla');
        await new Promise(function (r) { setTimeout(r, 20); });
        const htmlTabla = win.document.getElementById('selg-tbody').innerHTML;
        const celdas1 = celdasDeFila(htmlTabla, 'sel_1');
        const puntos1 = celdas1.length ? (celdas1[5].match(/selg-dot--/g) || []).length : 0;
        ok('23) la columna AVANCE dibuja 6 puntos', puntos1 === 6, puntos1);
        ok('24) el azul cae en la etapa actual (la entrevista, paso 2)',
            celdas1.length >= 6 && celdas1[5].indexOf('selg-dot--cur') >= 0 &&
            celdas1[5].indexOf('>2<') >= 0,
            celdas1.length ? celdas1[5].slice(0, 160) : 'sin celdas');
        ok('25) lo que ya se hizo queda en verde',
            celdas1.length >= 6 && celdas1[5].indexOf('selg-dot--done') >= 0);
        ok('26) la etiqueta de la columna AVANCE dice paso y etapa actual',
            celdas1.length >= 6 && celdas1[5].indexOf('selg-dots__l">Paso 2 de 6 · Entrevista') >= 0,
            celdas1.length ? celdas1[5].slice(0, 200) : 'sin celdas');

        // El candidato con la entrevista agendada pero sin memo: el azul esta en
        // el memo y lo agendado se ve distinto (no se confunde con "estoy aqui").
        const celdas4 = celdasDeFila(htmlTabla, 'sel_4');
        ok('27) lo agendado que NO es la etapa actual se distingue (prog)',
            celdas4.length >= 6 && celdas4[5].indexOf('selg-dot--prog') >= 0,
            celdas4.length ? celdas4[5].slice(0, 200) : 'sin celdas');
        ok('28) el candidato sin memo tiene el azul en el memo (paso 1)',
            celdas4.length >= 6 && celdas4[5].indexOf('selg-dot--cur') >= 0 &&
            celdas4[5].indexOf('>1<') >= 0,
            celdas4.length ? celdas4[5].slice(0, 200) : 'sin celdas');

        // El proceso cerrado: todo en verde.
        const celdas5 = celdasDeFila(htmlTabla, 'sel_5');
        ok('29) el proceso cerrado tiene los 6 puntos en verde',
            celdas5.length >= 6 &&
            (celdas5[5].match(/selg-dot--done/g) || []).length === 6,
            celdas5.length ? celdas5[5].slice(0, 200) : 'sin celdas');
        // El contratado con un examen agendado: el azul cae en el examen.
        const celdas3 = celdasDeFila(htmlTabla, 'sel_3');
        ok('30) el contratado con examen agendado ve el azul en la etapa del examen (paso 5)',
            celdas3.length >= 6 && celdas3[5].indexOf('selg-dot--cur') >= 0 &&
            celdas3[5].indexOf('>5<') >= 0,
            celdas3.length ? celdas3[5].slice(0, 200) : 'sin celdas');

        // El modal de registrar avance: las 6 etapas, la 2 es la entrevista.
        ok('31) el modal de registrar avance usa la lista de etapas del flujo',
            /var etapas = ETAPAS_FLUJO;/.test(A.sel));
        ok('32) la vista ya no tiene la etiqueta "Por contactar"',
            A.sel.indexOf(": 'Por contactar'") < 0 && A.bridge.indexOf(": 'Por contactar'") < 0);
        ok('33) los eventos viejos de "contacto" se muestran como Entrevista',
            /ev\.etapa === 'contacto'\) return 'Entrevista'/.test(A.sel));

        // El css: el punto "prog" existe.
        ok('34) el css tiene el estado "prog" (algo agendado)',
            /\.selg-dot--prog/.test(A.selCss));
    } catch (e) {
        ok('18-34) la vista se pudo ejercitar', false, e.message);
    }
    if (vista) { try { vista.win.document.body.innerHTML = ''; vista.dom.window.close(); } catch (e) { /* noop */ } }

    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(function (c) { return !c.c; })
            .map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
    };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS (el test tiene que caerse)
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'la etapa 2 vuelve a llamarse "Por contactar"',
        muta: function (A) {
            A.bridge = mutar(A.bridge, "  entrevista: '2 Entrevista',", "  entrevista: '2 Por contactar',");
        }
    },
    {
        nombre: 'vuelve la etapa "contacto" al enum',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  'memo', 'entrevista', 'pruebas', 'apto', 'examenes', 'contratacion'",
                "  'memo', 'contacto', 'entrevista', 'pruebas', 'apto', 'examenes', 'contratacion'");
        }
    },
    {
        nombre: 'el proceso cerrado deja de cerrarse',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  var procesoCerrado = _procesoCerrado(row.apto_estado || 'pendiente', base);",
                "  var procesoCerrado = false;");
        }
    },
    {
        nombre: 'el proceso se cierra aunque tenga un examen agendado',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    if (et && (et.estado === 'programado' || et.estado === 'en_curso')) return false;",
                "    if (false) return false;");
        }
    },
    {
        nombre: 'el cierre reescribe las etapas que registro el cliente',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  var etapaActual = procesoCerrado ? 'contratacion' : _etapaActual(base);",
                "  var etapaActual = procesoCerrado ? 'contratacion' : _etapaActual(base);\n" +
                "  if (procesoCerrado) base.examenes = { estado: 'realizado', fecha: null };");
        }
    },
    {
        nombre: 'el KPI cuenta un proceso cerrado',
        muta: function (A) {
            A.bridge = mutar(A.bridge, "    if (a.procesoCerrado) return;", "    if (false) return;");
        }
    },
    {
        nombre: 'el importador inventa la firma del contrato',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  etapas.contratacion = { estado: 'pendiente', fecha: null, resultado: null, nota: null };",
                "  etapas.contratacion = aptoEstado === 'contratado'\n" +
                "    ? { estado: 'realizado', fecha: fecha, resultado: 'CONTRATADO', nota: null }\n" +
                "    : { estado: 'pendiente', fecha: null, resultado: null, nota: null };");
        }
    },
    {
        nombre: 'la columna 2 del tablero deja de ser la entrevista',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      { num: 2, etapa: 'entrevista', titulo: '2 · Entrevista', icono: this._iconoCalendario() },",
                "      { num: 2, etapa: 'pruebas', titulo: '2 · Entrevista', icono: this._iconoCalendario() },");
        }
    },
    {
        nombre: 'el azul vuelve a caer en cualquier etapa en curso',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      } else if (et.estado === 'en_curso' || et.estado === 'programado') {\n" +
                "        clase = 'prog'; marca = String(paso); estado = 'agendado';",
                "      } else if (k === actual || et.estado === 'en_curso' || et.estado === 'programado') {\n" +
                "        clase = 'cur'; marca = String(paso); estado = 'agendado';");
        }
    },
    {
        nombre: 'la columna AVANCE vuelve a dibujar 4 puntos',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    var puntos = ETAPAS_FLUJO.map(function (k) {",
                "    var puntos = ['pruebas', 'entrevista', 'apto', 'examenes'].map(function (k) {");
        }
    },
    {
        nombre: 'el modal vuelve a ofrecer la etapa "contacto"',
        muta: function (A) {
            A.sel = mutar(A.sel, "    var etapas = ETAPAS_FLUJO;",
                "    var etapas = ['memo', 'contacto', 'entrevista', 'pruebas', 'apto', 'examenes', 'contratacion'];");
        }
    },
    {
        nombre: 'la migracion deja de borrar la clave "contacto"',
        muta: function (A) {
            A.schema = mutar(A.schema,
                "json_remove(etapas, '$.contacto')",
                "etapas");
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1210 · el flujo del proceso de selección (6 etapas) ═══\n');

    console.log('── 1 · el codigo real ─────────────────────────────────────────────');
    const res = await correr(ORIGINAL);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(function (r) { console.log('   [FAIL] ' + r); });
        process.exit(1);
    }
    console.log('   ' + res.total + '/' + res.total + ' checks OK');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0;
    let vacios = 0;
    for (const m of MORDIDAS) {
        const A = Object.assign({}, ORIGINAL);
        let r;
        try {
            m.muta(A);
            r = await correr(A);
        } catch (e) {
            vacios++;
            console.log('   [FALLA] ' + m.nombre + ' → mutante VACIO (' + String(e.message).slice(0, 70) + ')');
            continue;
        }
        if (r.rojos.length > 0) {
            console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
            mudas++;
        } else {
            console.log('   [FALLA] ' + m.nombre + ' → el test NO se cayó: la mordida no muerde');
            vacios++;
        }
    }
    console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
    console.log('   ' + res.total + '/' + res.total + ' checks | ' + MORDIDAS.length + ' mordidas | ' + mudas + ' muerden');
    if (vacios > 0) {
        console.log('\n❌ hay mordidas que no muerden: el test no está probando lo que dice');
        process.exit(1);
    }
    console.log('\n✅ el flujo dice una sola cosa: 6 etapas, la 2 es la entrevista,');
    console.log('   el proceso cerrado va a la columna 6 con el AVANCE en verde y el');
    console.log('   dato del cliente no se reescribe.');
})();
