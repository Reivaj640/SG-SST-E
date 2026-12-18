// main/test-gestion-humana-seleccion-flujo-1212.js
// 📦1212 · SELECCIÓN: el avance se entiende sin iniciales y el alta manual
// ya nace con el memo hecho.
//
// -- Por que este test existe --
// El owner miro la columna AVANCE y vio un circulo con la letra "M" que no
// explicaba nada; ademas, al crear un aspirante a mano ("Prueba Prueba") el
// proceso lo dejaba en "Memo por recibir" pidiendo un memo que ya habia
// llegado. Este test fija:
//   1. El alta manual registra el paso 1 (Memo) como realizado y el proceso
//      arranca en Entrevista (paso 2). La migracion arregla las filas viejas
//      con evento "alta" manual sin pisar las que ya tocaron el memo.
//   2. La columna AVANCE muestra el NUMERO de cada paso (1 a 6) o el check
//      si ya se hizo, y al lado "Paso N de 6 · Etapa". Ya no hay iniciales.
//   3. La leyenda de la tabla y la ayuda del tablero dicen que significa
//      cada color y que hace arrastrar una tarjeta.
//   4. El modal "Registrar avance" habla en palabras (etapas numeradas,
//      estados descriptivos, subtitulo con el paso actual y un avance previo
//      de lo que va a pasar al guardar).
//   5. El esqueleto de carga se limpia SIEMPRE, tambien cuando la lectura
//      falla (antes dejaba 5 filas grises para siempre).
//
// -- Por que hay mordidas --
// Las mordidas son mutaciones del codigo real que tienen que hacer caer el
// test; si no muerden, el test no prueba lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-flujo-1212.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');
const initSqlJs = require('sql.js');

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
// BASE DE MENTIRA PARA EL PUENTE (guarda filas y eventos insertados)
// ═══════════════════════════════════════════════════════════════════

const COLS_ASPIRANTE = [
    'id', 'empresa_id', 'nombre', 'cedula', 'celular', 'correo', 'cargo',
    'fecha_inicio', 'etapas', 'apto_estado', 'apto_puntaje', 'proximo_contacto',
    'observacion', 'etiquetas', 'created_at', 'updated_at'
];

function filaBase(row) {
    const defaults = {
        eliminado_en: null, eliminado_por: null, motivo_baja: null,
        prueba_psico: null, no_continua_en: null, no_continua_motivo: null,
        no_continua_por: null, periodo: null
    };
    return Object.assign({}, defaults, row);
}

function crearDbPuente() {
    const filas = [];
    const eventos = [];
    const db = {
        filas: filas,
        eventos: eventos,
        exec: function () { return undefined; },
        prepare: function (sql) {
            const s = String(sql);
            return {
                get: function () {
                    const a = Array.prototype.slice.call(arguments);
                    if (s.indexOf('FROM companies') >= 0) return undefined;
                    if (s.indexOf('FROM sel_aspirantes WHERE id =') >= 0) {
                        return filas.filter(function (r) { return r.id === a[0]; })[0];
                    }
                    if (s.indexOf('FROM sel_aspirantes WHERE empresa_id = ? AND cedula = ?') >= 0) {
                        return filas.filter(function (r) {
                            return r.empresa_id === a[0] && r.cedula === a[1];
                        })[0];
                    }
                    return undefined;
                },
                all: function () {
                    const a = Array.prototype.slice.call(arguments);
                    if (s.indexOf('FROM sel_eventos') >= 0) {
                        return eventos.filter(function (e) { return e.aspirante_id === a[0]; });
                    }
                    if (s.indexOf('FROM sel_aspirantes WHERE empresa_id =') >= 0) {
                        return filas.filter(function (r) {
                            if (r.empresa_id !== a[0]) return false;
                            if (s.indexOf('AND eliminado_en IS NULL') >= 0 && r.eliminado_en != null) return false;
                            return true;
                        });
                    }
                    return [];
                },
                run: function () {
                    const a = Array.prototype.slice.call(arguments);
                    if (s.indexOf('INSERT INTO sel_aspirantes') >= 0) {
                        const row = {};
                        COLS_ASPIRANTE.forEach(function (c, i) { row[c] = a[i]; });
                        filas.push(filaBase(row));
                        return { changes: 1 };
                    }
                    if (s.indexOf('INSERT INTO sel_eventos') >= 0) {
                        eventos.push({
                            id: a[0], aspirante_id: a[1], tipo: a[2], etapa: a[3],
                            fecha: a[4], texto: a[5], fuente: a[6]
                        });
                        return { changes: 1 };
                    }
                    return { changes: 1 };
                }
            };
        }
    };
    return db;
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
    return { handlers: handlers };
}

// ═══════════════════════════════════════════════════════════════════
// FIXTURES DE LA VISTA
// ═══════════════════════════════════════════════════════════════════

const ETAPAS = ['memo', 'entrevista', 'pruebas', 'apto', 'examenes', 'contratacion'];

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
    return Object.assign({
        id: id, nombre: nombre, cedula: '1045326587', celular: '3216480746',
        correo: 'jrf@gmail.com', cargo: 'Analista', fechaInicio: '2026-12-01',
        etapas: etapas, aptoEstado: 'pendiente', aptoPuntaje: null, proximoContacto: null,
        observacion: null, etiquetas: [], etapaActual: etapaActual, etiquetaActual: etiquetaActual,
        pruebaPsico: null, noContinua: false, baja: false, procesoCerrado: false
    }, extra || {});
}

const ASPIRANTES_VISTA = [
    // Alta manual recien creada: el memo ya quedo hecho y esta en Entrevista.
    aspirante('v1', 'Bernardo', 'entrevista', 'Entrevista',
        etapasDeVista(['memo'])),
    // Ya hizo memo y entrevista: va en Pruebas (paso 3).
    aspirante('v2', 'Zulma', 'pruebas', 'Pruebas',
        etapasDeVista(['memo', 'entrevista'])),
    // Falta el memo, pero la entrevista ya esta agendada (programado).
    aspirante('v4', 'Chucho', 'memo', 'Memo',
        etapasDeVista([], { entrevista: 'programado' })),
    // Proceso cerrado: los 6 pasos en verde y "Proceso completo".
    aspirante('v5', 'Maribel', 'contratacion', 'Contratado',
        etapasDeVista(['memo', 'entrevista', 'pruebas', 'apto']),
        { aptoEstado: 'contratado', procesoCerrado: true })
];

function respuestaOk(aspirantes) {
    return {
        success: true,
        data: {
            aspirantes: aspirantes, bajas: [], eventos: [],
            periodos: ['2026-12'], periodoActivo: 'todos',
            kpis: { aspirantesMes: aspirantes.length, pruebasPendientes: 0, examenesPorCoordinar: 0, contratados: 0 },
            eventosResumen: { proximos7dias: 0, vencidos: 0 },
            motivosBaja: [], perfilesDisc: [], nivelesAncla: [], veredictosPrueba: []
        }
    };
}

function crearDom(A, getRespuesta) {
    const dom = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
        { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
    const win = dom.window;
    win.electronAPI = {
        selGetSeguimiento: typeof getRespuesta === 'function'
            ? getRespuesta
            : function () { return Promise.resolve(getRespuesta); }
    };
    win.GestionHumanaToast = {
        success: function () { }, error: function () { }, warning: function () { }, info: function () { }
    };
    win.fetch = function () { return Promise.reject(new Error('sin html')); };
    win.eval(A.sel);
    const comp = new win.SeleccionComponent(win.document.getElementById('raiz'),
        'Aseplus', 'Selección y Contratación', 'Selección', function () { });
    return { dom: dom, win: win, comp: comp };
}

function esperar(ms) {
    return new Promise(function (r) { setTimeout(r, ms || 20); });
}

function celdasDeFila(html, id) {
    const re = new RegExp('<tr tabindex="0" data-id="' + id + '"[^>]*>([\\s\\S]*?)<\\/tr>');
    const m = html.match(re);
    if (!m) return [];
    return m[1].split('<td').slice(1);
}

function leerPuntos(win, id) {
    const fila = win.document.querySelector('#selg-tbody tr[data-id="' + id + '"] .selg-dots');
    if (!fila) return null;
    const dots = Array.prototype.slice.call(fila.querySelectorAll('.selg-dot'));
    const etiqueta = fila.querySelector('.selg-dots__l');
    return {
        clases: dots.map(function (d) {
            const m = String(d.className).match(/selg-dot--(\w+)/);
            return m ? m[1] : '';
        }),
        marcas: dots.map(function (d) { return d.textContent.trim(); }),
        titulos: dots.map(function (d) { return d.getAttribute('title') || ''; }),
        etiqueta: etiqueta ? etiqueta.textContent : '',
        bruto: fila.outerHTML
    };
}

// ═══════════════════════════════════════════════════════════════════
// LA MIGRACIÓN (SQL REAL SOBRE sql.js)
// ═══════════════════════════════════════════════════════════════════

function cargarMigraciones(A) {
    const mod = { exports: {} };
    new Function('module', 'exports', A.schema)(mod, mod.exports);
    const migs = mod.exports.MIGRATIONS_SQL || [];
    const sql = migs.filter(function (s) {
        return s.indexOf("'$.memo'") >= 0 && s.indexOf('sel_eventos') >= 0;
    })[0];
    return sql || null;
}

function probarMigracion(A, SQL, ok) {
    const sql = cargarMigraciones(A);
    ok('migracion: existe la migracion que normaliza el memo del alta manual',
        typeof sql === 'string' && sql.indexOf("json_object('estado', 'realizado'") >= 0,
        sql ? sql.slice(0, 80) : 'no se encontro');
    if (!sql) return;

    const db = new SQL.Database();
    db.run('CREATE TABLE sel_aspirantes (id TEXT PRIMARY KEY, empresa_id TEXT, ' +
        'fecha_inicio TEXT, etapas TEXT);');
    db.run('CREATE TABLE sel_eventos (id TEXT, aspirante_id TEXT, tipo TEXT, ' +
        'etapa TEXT, fecha TEXT, texto TEXT, fuente TEXT, created_at TEXT);');

    function addAspirante(id, etapas, fechaInicio) {
        db.run('INSERT INTO sel_aspirantes VALUES (?, ?, ?, ?)', [id, 'Aseplus', fechaInicio, etapas]);
    }
    function addEvento(id, tipo, fuente) {
        db.run('INSERT INTO sel_eventos VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            ['ev_' + id, id, tipo, null, '2026-12-01', 'x', fuente, '2026-12-01T00:00:00.000Z']);
    }
    function leerEtapas(id) {
        const res = db.exec("SELECT etapas FROM sel_aspirantes WHERE id = '" + id + "'");
        return JSON.parse(res[0].values[0][0]);
    }

    // Caso real ("Prueba Prueba"): etapas vacias + evento alta manual.
    addAspirante('legacy', '{}', '2026-12-01');
    addEvento('legacy', 'alta', 'manual');
    // Fila vieja con datos ya registrados: se conservan las otras etapas.
    addAspirante('legacy_con_datos',
        '{"entrevista":{"estado":"realizado","fecha":"2026-12-02","resultado":"OK","nota":"hecho"}}',
        '2026-12-02');
    addEvento('legacy_con_datos', 'alta', 'manual');
    // El memo ya estaba realizado: no se pisa.
    addAspirante('ya_realizado',
        '{"memo":{"estado":"realizado","fecha":"2026-12-03","resultado":"PASA","nota":"hecho a mano"}}',
        '2026-12-03');
    addEvento('ya_realizado', 'alta', 'manual');
    // Alta desde import: no se toca.
    addAspirante('importado', '{}', '2026-12-04');
    addEvento('importado', 'alta', 'import');
    // Sin evento: no se toca.
    addAspirante('sin_evento', '{}', '2026-12-05');
    // JSON malformado o array: se reemplaza por un objeto valido con el memo.
    addAspirante('malformado', 'no-es-json', '2026-12-06');
    addEvento('malformado', 'alta', 'manual');
    addAspirante('array', '[]', '2026-12-07');
    addEvento('array', 'alta', 'manual');

    db.run(sql);
    const legacy1 = leerEtapas('legacy');
    ok('migracion: la fila vieja con alta manual queda con el memo realizado',
        legacy1.memo && legacy1.memo.estado === 'realizado' &&
        legacy1.memo.fecha === '2026-12-01' && legacy1.memo.resultado === null &&
        legacy1.memo.nota === 'Alta desde la app',
        JSON.stringify(legacy1));
    const conDatos = leerEtapas('legacy_con_datos');
    ok('migracion: las otras etapas registradas se conservan',
        conDatos.memo && conDatos.memo.estado === 'realizado' &&
        conDatos.entrevista && conDatos.entrevista.estado === 'realizado' &&
        conDatos.entrevista.nota === 'hecho',
        JSON.stringify(conDatos));
    const ya = leerEtapas('ya_realizado');
    ok('migracion: el memo ya realizado no se pisa',
        ya.memo && ya.memo.fecha === '2026-12-03' && ya.memo.resultado === 'PASA' &&
        ya.memo.nota === 'hecho a mano',
        JSON.stringify(ya));
    const imp = leerEtapas('importado');
    ok('migracion: el alta importada y la fila sin evento no se tocan',
        !imp.memo && !leerEtapas('sin_evento').memo,
        JSON.stringify([imp, leerEtapas('sin_evento')]));
    const mal = leerEtapas('malformado');
    ok('migracion: el JSON malformado o array se reemplaza por un objeto con el memo',
        mal.memo && mal.memo.estado === 'realizado' && mal.memo.fecha === '2026-12-06' &&
        leerEtapas('array').memo && leerEtapas('array').memo.estado === 'realizado',
        JSON.stringify([mal, leerEtapas('array')]));
    // Idempotente: la segunda pasada no cambia nada.
    const antes = JSON.stringify(['legacy', 'legacy_con_datos', 'ya_realizado', 'importado',
        'sin_evento', 'malformado', 'array'].map(leerEtapas));
    db.run(sql);
    const despues = JSON.stringify(['legacy', 'legacy_con_datos', 'ya_realizado', 'importado',
        'sin_evento', 'malformado', 'array'].map(leerEtapas));
    ok('migracion: correrla de nuevo no cambia nada (idempotente)', antes === despues);
    db.close();
}

// ═══════════════════════════════════════════════════════════════════
// LOS CHECKS
// ═══════════════════════════════════════════════════════════════════

let SQL = null;

async function correr(A) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · ALTA MANUAL: nace con el memo hecho y el proceso en Entrevista ══ */
    try {
        const db = crearDbPuente();
        const m = montarPuente(db, A.bridge);
        const inv = function (canal, payload) {
            return m.handlers[canal]({}, payload || {});
        };
        const creado = inv('createAspirante', {
            empresaId: 'Aseplus', nombre: 'Prueba Manual', cedula: '1045326587',
            celular: '3001234567', correo: 'prueba@correo.com', cargo: 'Analista',
            fechaInicio: '2026-12-10'
        });
        ok('1) el alta manual por la app responde ok con el id nuevo',
            creado && creado.success === true && /^sel_/.test((creado.data || {}).id || ''),
            JSON.stringify(creado));
        const row = db.filas[0];
        let etapas = {};
        try { etapas = JSON.parse((row || {}).etapas || '{}'); } catch (e) { etapas = {}; }
        ok('2) el memo nace realizado con la fecha de inicio y la nota del alta',
            !!etapas.memo && etapas.memo.estado === 'realizado' &&
            etapas.memo.fecha === '2026-12-10' && etapas.memo.resultado === null &&
            etapas.memo.nota === 'Alta desde la app',
            JSON.stringify(etapas.memo));
        ok('3) las demas etapas nacen pendientes (no se inventa nada)',
            ETAPAS.slice(1).every(function (e) {
                return !etapas[e] || etapas[e].estado === 'pendiente';
            }),
            JSON.stringify(etapas));
        ok('4) el evento de alta queda registrado como manual',
            db.eventos.length === 1 && db.eventos[0].tipo === 'alta' &&
            db.eventos[0].fuente === 'manual' && db.eventos[0].texto === 'Alta desde la app' &&
            db.eventos[0].fecha === '2026-12-10',
            JSON.stringify(db.eventos[0] || null));
        const leidos = inv('getSeleccionSeguimiento', { empresaId: 'Aseplus' });
        const asp = ((leidos.data || {}).aspirantes || [])[0] || {};
        ok('5) al releer, el aspirante arranca en Entrevista (paso 2) y no en Memo',
            asp.etapaActual === 'entrevista' && asp.etiquetaActual === 'Entrevista' &&
            asp.etapas && asp.etapas.memo && asp.etapas.memo.estado === 'realizado' &&
            asp.procesoCerrado === false,
            JSON.stringify({ etapaActual: asp.etapaActual, etiquetaActual: asp.etiquetaActual }));
    } catch (e) {
        ok('1-5) el puente de alta manual se pudo ejercitar', false, e.message);
    }

    /* ══ 2 · LA VISTA: puntos numerados, leyenda, modal y tablero ══ */
    let domVista = null;
    try {
        const ctx = crearDom(A, respuestaOk(ASPIRANTES_VISTA));
        domVista = ctx.dom;
        const win = ctx.win;
        const comp = ctx.comp;
        await comp.render();
        await esperar(20);

        const p1 = leerPuntos(win, 'v1');
        ok('6) la columna AVANCE dibuja 6 puntos con su numero o check (sin iniciales)',
            !!p1 && p1.clases.length === 6 &&
            JSON.stringify(p1.marcas) === JSON.stringify(['', '2', '3', '4', '5', '6']) &&
            JSON.stringify(p1.clases) === JSON.stringify(['done', 'cur', 'todo', 'todo', 'todo', 'todo']),
            p1 ? JSON.stringify({ clases: p1.clases, marcas: p1.marcas }) : 'sin fila');
        ok('7) la etiqueta visible dice "Paso 2 de 6 · Entrevista"',
            !!p1 && p1.etiqueta === 'Paso 2 de 6 · Entrevista',
            p1 ? p1.etiqueta : 'sin fila');
        ok('8) el titulo de cada punto explica paso, etapa y estado',
            !!p1 && p1.titulos[0].indexOf('Paso 1 de 6 · Memo por recibir · hecho') === 0 &&
            p1.titulos[1] === 'Paso 2 de 6 · Entrevista · paso actual' &&
            p1.titulos[2].indexOf('Paso 3 de 6 · Pruebas · pendiente') === 0,
            p1 ? JSON.stringify(p1.titulos) : 'sin fila');
        ok('9) los puntos ya no escriben iniciales sueltas (M, E, P, A, X, C)',
            !!p1 && !/>E</.test(p1.bruto) && !/>M</.test(p1.bruto) &&
            !/>P</.test(p1.bruto) && !/>X</.test(p1.bruto) &&
            !/>A</.test(p1.bruto) && !/>C</.test(p1.bruto),
            p1 ? p1.bruto.slice(0, 180) : 'sin fila');

        const p2 = leerPuntos(win, 'v2');
        ok('10) en Pruebas el azul cae en el paso 3 y la etiqueta lo dice',
            !!p2 && JSON.stringify(p2.clases) === JSON.stringify(['done', 'done', 'cur', 'todo', 'todo', 'todo']) &&
            p2.etiqueta === 'Paso 3 de 6 · Pruebas',
            p2 ? JSON.stringify({ clases: p2.clases, etiqueta: p2.etiqueta }) : 'sin fila');

        const p4 = leerPuntos(win, 'v4');
        ok('11) lo agendado (entrevista programada) se ve "prog" con su numero de paso',
            !!p4 && JSON.stringify(p4.clases) === JSON.stringify(['cur', 'prog', 'todo', 'todo', 'todo', 'todo']) &&
            JSON.stringify(p4.marcas) === JSON.stringify(['1', '2', '3', '4', '5', '6']) &&
            p4.titulos[1] === 'Paso 2 de 6 · Entrevista · agendado' &&
            p4.etiqueta === 'Paso 1 de 6 · Memo',
            p4 ? JSON.stringify({ clases: p4.clases, marcas: p4.marcas, t: p4.titulos[1], e: p4.etiqueta }) : 'sin fila');

        const p5 = leerPuntos(win, 'v5');
        ok('12) el proceso cerrado pinta los 6 checks y dice "Proceso completo · Contratado"',
            !!p5 && p5.clases.length === 6 &&
            p5.clases.every(function (c) { return c === 'done'; }) &&
            p5.marcas.every(function (t) { return t === ''; }) &&
            p5.etiqueta === 'Proceso completo · Contratado',
            p5 ? JSON.stringify({ clases: p5.clases, marcas: p5.marcas, e: p5.etiqueta }) : 'sin fila');

        const htmlTabla = win.document.getElementById('selg-tbody').innerHTML;
        ok('13) la fila repite la etiqueta del paso para cada aspirante',
            htmlTabla.indexOf('selg-dots__l">Paso 2 de 6 · Entrevista') >= 0 &&
            htmlTabla.indexOf('selg-dots__l">Paso 3 de 6 · Pruebas') >= 0,
            htmlTabla.slice(0, 120));

        // 📦1225 · El tablero muestra los mismos puntos Y el texto del paso:
        // el owner quiere ver el avance igual que en la tabla.
        comp._cambiarLente('tablero');
        await esperar(20);
        const kb = win.document.querySelectorAll('#selg-board .selg-dots--kb');
        ok('14) el tablero muestra el MISMO avance que la tabla (los puntos y el texto del paso)',
            kb.length === ASPIRANTES_VISTA.length &&
            win.document.querySelectorAll('#selg-board .selg-dots__l').length === ASPIRANTES_VISTA.length,
            'tarjetas=' + kb.length);
        comp._cambiarLente('tabla');

        // El modal "Registrar avance" habla en palabras.
        comp._modalAvance('v1');
        await esperar(20);
        const modal = win.document.getElementById('selg-backdrop');
        const nEtapa = win.document.getElementById('selg-av-etapa');
        const nEstado = win.document.getElementById('selg-av-estado');
        const preview = win.document.getElementById('selg-av-preview');
        const textosEtapa = nEtapa ? Array.prototype.slice.call(nEtapa.options).map(function (o) { return o.text; }) : [];
        ok('15) el modal ofrece las 6 etapas numeradas y en el orden del flujo',
            JSON.stringify(textosEtapa) === JSON.stringify([
                '1 · Memo por recibir', '2 · Entrevista', '3 · Pruebas',
                '4 · Apto por definir', '5 · Exámenes médicos', '6 · Contratado'
            ]) && nEtapa.value === 'entrevista',
            JSON.stringify({ textos: textosEtapa, valor: nEtapa ? nEtapa.value : '' }));
        const textosEstado = nEstado ? Array.prototype.slice.call(nEstado.options).map(function (o) { return o.text; }) : [];
        ok('16) el modal explica cada estado con palabras y ofrece Realizado primero',
            JSON.stringify(textosEstado) === JSON.stringify([
                'Realizado · completa la etapa y avanza',
                'En curso · se está haciendo',
                'Programado · queda agendado para la fecha',
                'Pendiente · sin hacer'
            ]) && nEstado.value === 'realizado',
            JSON.stringify({ textos: textosEstado, valor: nEstado ? nEstado.value : '' }));
        const sub = modal ? modal.querySelector('.ct-modal__sub') : null;
        ok('17) el subtitulo del modal dice el paso actual y la etapa',
            !!sub && sub.textContent.indexOf('Bernardo') >= 0 &&
            sub.textContent.indexOf('Paso 2 de 6 · Entrevista') >= 0,
            sub ? sub.textContent : 'sin subtitulo');
        const toggleEtapa = win.document.querySelector('.selg-dd[data-selg-dd="selg-av-etapa"] .selg-dd__value');
        ok('18) el desplegable visible muestra la misma opcion numerada del nativo',
            !!toggleEtapa && toggleEtapa.textContent === '2 · Entrevista',
            toggleEtapa ? toggleEtapa.textContent : 'sin toggle');
        ok('19) la vista previa anticipa que al guardar avanza al paso 3 (Pruebas)',
            !!preview && preview.textContent ===
            'Al guardar: el estado de "Entrevista" pasa a Realizado y el proceso avanza al paso 3 de 6 · Pruebas.',
            preview ? preview.textContent : 'sin vista previa');

        nEstado.value = 'en_curso';
        nEstado.dispatchEvent(new win.Event('change', { bubbles: true }));
        ok('20) al cambiar a En curso, la vista previa dice que el paso actual no cambia',
            !!preview && preview.textContent ===
            'Al guardar: el estado de "Entrevista" pasa a En curso. El paso actual no cambia.',
            preview ? preview.textContent : 'sin vista previa');

        nEtapa.value = 'contratacion';
        nEtapa.dispatchEvent(new win.Event('change', { bubbles: true }));
        nEstado.value = 'realizado';
        nEstado.dispatchEvent(new win.Event('change', { bubbles: true }));
        ok('21) en la ultima etapa realizado, la vista previa dice que el proceso queda completo',
            !!preview && preview.textContent ===
            'Al guardar: el estado de "Contratado" pasa a Realizado y el proceso queda completo.',
            preview ? preview.textContent : 'sin vista previa');
        if (modal && modal.parentNode) modal.parentNode.removeChild(modal);

        // 📦1212 · "Resultado de pruebas" solo se ofrece en la etapa Pruebas.
        const porId = function (id) {
            return comp.aspirantes.filter(function (x) { return x.id === id; })[0];
        };
        comp._renderExpediente(porId('v1'), []);
        const expEntrevista = win.document.getElementById('selg-exp');
        ok('21a) en Entrevista el expediente oculta "Resultado de pruebas" y conserva los demas botones',
            !!expEntrevista &&
            !expEntrevista.querySelector('[data-selg-accion="prueba"]') &&
            !!expEntrevista.querySelector('[data-selg-accion="avance"]') &&
            !!expEntrevista.querySelector('[data-selg-accion="nocontinua"]'),
            expEntrevista ? expEntrevista.querySelector('.selg-actions').textContent : 'sin expediente');

        comp._renderExpediente(porId('v2'), []);
        const expPruebas = win.document.getElementById('selg-exp');
        ok('21b) en Pruebas el expediente si muestra "Resultado de pruebas"',
            !!expPruebas &&
            !!expPruebas.querySelector('[data-selg-accion="prueba"]') &&
            !!expPruebas.querySelector('[data-selg-accion="avance"]'),
            expPruebas ? expPruebas.querySelector('.selg-actions').textContent : 'sin expediente');

        const btnFake = { getBoundingClientRect: function () { return { bottom: 12, right: 90 }; } };
        comp._menuFila(btnFake, 'v1');
        ok('21c) el menu de la fila en Entrevista tampoco ofrece "Resultado de pruebas"',
            !win.document.querySelector('.selg-menu [data-menu="prueba"]') &&
            !!win.document.querySelector('.selg-menu [data-menu="avance"]'),
            win.document.querySelector('.selg-menu') ? win.document.querySelector('.selg-menu').textContent : 'sin menu');
        comp._cerrarMenu();
        comp._menuFila(btnFake, 'v2');
        ok('21d) el menu de la fila en Pruebas si ofrece "Resultado de pruebas"',
            !!win.document.querySelector('.selg-menu [data-menu="prueba"]'),
            win.document.querySelector('.selg-menu') ? win.document.querySelector('.selg-menu').textContent : 'sin menu');
        comp._cerrarMenu();

        // 21e · No continúa / cerrado no habilitan el boton aunque el dato viejo diga pruebas.
        const noCont = Object.assign({}, porId('v2'), { noContinua: true });
        ok('21e) un proceso "No continua" no ofrece "Resultado de pruebas"',
            comp._puedeResultadoPruebas(noCont) === false && comp._puedeResultadoPruebas(porId('v2')) === true,
            'noContinua=' + comp._puedeResultadoPruebas(noCont) + ' normal=' + comp._puedeResultadoPruebas(porId('v2')));
    } catch (e) {
        ok('6-21) la vista, el tablero, el modal y el esqueleto se pudieron ejercitar', false, e.message);
    }
    if (domVista) { try { domVista.window.close(); } catch (e) { /* noop */ } }

    /* ══ 3 · LEYENDA, AYUDA DEL TABLERO, CSS Y EXPEDIENTE ══ */
    try {
        const leyenda = 'Avance (6 pasos): ✓ verde = hecho · azul = paso actual · azul claro = agendado · gris = pendiente';
        const ayudaTablero = 'Arrastra una tarjeta a otra columna para marcar como hecho su paso actual con la fecha de hoy: el proceso avanza al paso siguiente.';
        ok('22) la leyenda de la tabla explica los 6 pasos y los 4 colores',
            A.selHtml.indexOf(leyenda) >= 0, A.selHtml.slice(A.selHtml.indexOf('selg-foot__leyenda') - 20, A.selHtml.indexOf('selg-foot__leyenda') + 140));
        ok('23) la ayuda del tablero dice que arrastrar marca el paso actual como hecho',
            A.selHtml.indexOf(ayudaTablero) >= 0 &&
            A.selHtml.indexOf('selg-board__hint') >= 0,
            (A.selHtml.match(/<p class="selg-board__hint">[^<]*<\/p>/) || [''])[0]);
        ok('24) el respaldo de la vista repite la misma leyenda y la misma ayuda',
            A.sel.indexOf(leyenda) >= 0 && A.sel.indexOf(ayudaTablero) >= 0);
        ok('25) el CSS pinta los puntos pendientes con contraste y monta el avance en el expediente',
            /\.selg-dot--todo\s*\{[^}]*color:\s*var\(--kair-text-3\)/.test(A.selCss) &&
            /\.selg-det__avance\s*\{[^}]*margin-top/.test(A.selCss) &&
            /\.selg-av-preview\s*\{[^}]*margin/.test(A.selCss));
        ok('26) el expediente pinta la misma tira de pasos en la cabecera',
            A.sel.indexOf("'<div class=\"selg-det__avance\">' + this._puntosAvance(a) + '</div>'") >= 0);
        ok('27) el aviso de arrastre dice que marca como hecho el paso actual con la fecha de hoy',
            A.sel.indexOf("' marca como hecho el paso actual (' + this._etiquetaEtapa(origen)") >= 0 &&
            A.sel.indexOf("') con la fecha de hoy y avanza el proceso.'") >= 0);
    } catch (e) {
        ok('22-27) la leyenda, la ayuda y el CSS se pudieron revisar', false, e.message);
    }

    /* ══ 4 · EL ESQUELETO DE CARGA ══ */
    try {
        // 4.1 · Mientras la lectura esta pendiente se ven 5 filas grises; al
        // llegar los datos se reemplazan por las filas reales.
        let resolver = null;
        const pendiente = new Promise(function (r) { resolver = r; });
        const ctxSk = crearDom(A, function () { return pendiente; });
        const compSk = ctxSk.comp;
        const winSk = ctxSk.win;
        const renderP = compSk.render();
        await esperar(30);
        const skelDurante = winSk.document.querySelectorAll('#selg-tbody tr.selg-skel').length;
        const cargandoKpis = winSk.document.getElementById('selg-kpis').classList.contains('is-loading');
        resolver(respuestaOk(ASPIRANTES_VISTA.slice(0, 2)));
        await renderP;
        await esperar(20);
        ok('28) mientras carga se ven 5 filas de esqueleto y los KPIs atenuados',
            skelDurante === 5 && cargandoKpis === true,
            'filas=' + skelDurante + ' cargando=' + cargandoKpis);
        ok('29) al llegar los datos el esqueleto se reemplaza por la tabla real',
            winSk.document.querySelectorAll('#selg-tbody tr.selg-skel').length === 0 &&
            winSk.document.querySelectorAll('#selg-tbody tr[data-id]').length === 2 &&
            winSk.document.getElementById('selg-kpis').classList.contains('is-loading') === false,
            'filas=' + winSk.document.querySelectorAll('#selg-tbody tr[data-id]').length);
        try { ctxSk.dom.window.close(); } catch (e) { /* noop */ }

        // 4.2 · Si la lectura falla, el esqueleto NO queda colgado: se limpia
        // y se ve el aviso de error.
        const ctxErr = crearDom(A, { success: false, error: { code: 'X', message: 'Falla de prueba' } });
        await ctxErr.comp.render();
        await esperar(20);
        const err = ctxErr.win.document.getElementById('selg-error');
        ok('30) si la lectura falla, se limpia el esqueleto y no queda "cargando"',
            ctxErr.win.document.querySelectorAll('#selg-tbody tr.selg-skel').length === 0 &&
            ctxErr.win.document.getElementById('selg-kpis').classList.contains('is-loading') === false &&
            ctxErr.comp._cargando === false,
            'skel=' + ctxErr.win.document.querySelectorAll('#selg-tbody tr.selg-skel').length +
            ' cargando=' + ctxErr.comp._cargando);
        ok('31) si la lectura falla, el aviso de error se muestra con su mensaje',
            !!err && err.hidden === false && err.textContent.indexOf('Falla de prueba') >= 0,
            err ? err.textContent : 'sin aviso');
        try { ctxErr.dom.window.close(); } catch (e) { /* noop */ }
    } catch (e) {
        ok('28-31) el esqueleto de carga se pudo ejercitar', false, e.message);
    }

    /* ══ 5 · LA MIGRACIÓN DE LAS FILAS VIEJAS ══ */
    try {
        probarMigracion(A, SQL, ok);
    } catch (e) {
        ok('migracion: las filas viejas se pudieron normalizar', false, e.message);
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
        nombre: 'el alta manual vuelve a dejar el memo pendiente (proceso en Memo)',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  etapas.memo = {\n    estado: 'realizado',\n    fecha: fechaInicio || _hoyIso(),",
                "  etapas.memo = {\n    estado: 'pendiente',\n    fecha: fechaInicio || _hoyIso(),");
        }
    },
    {
        nombre: 'el memo nace con la fecha de hoy e ignora la fecha de inicio',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  etapas.memo = {\n    estado: 'realizado',\n    fecha: fechaInicio || _hoyIso(),",
                "  etapas.memo = {\n    estado: 'realizado',\n    fecha: _hoyIso(),");
        }
    },
    {
        nombre: 'el memo del alta manual pierde la nota "Alta desde la app"',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    resultado: null,\n    nota: 'Alta desde la app'\n  };",
                "    resultado: null,\n    nota: null\n  };");
        }
    },
    {
        nombre: 'el punto actual vuelve a mostrar una letra en vez de su numero',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        clase = 'cur'; marca = String(paso); estado = 'paso actual';",
                "        clase = 'cur'; marca = 'E'; estado = 'paso actual';");
        }
    },
    {
        nombre: 'la etiqueta de AVANCE vuelve a mostrar solo la etapa (sin "Paso N de 6")',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        ? 'Paso ' + pasoActual + ' de ' + ETAPAS_FLUJO.length + ' · ' + etiqueta",
                "        ? etiqueta");
        }
    },
    {
        nombre: 'los puntos pendientes se quedan sin numero',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        clase = 'todo'; marca = String(paso); estado = 'pendiente';",
                "        clase = 'todo'; marca = ''; estado = 'pendiente';");
        }
    },
    {
        nombre: 'lo agendado se confunde con el paso actual (vuelve a ser "cur")',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        clase = 'prog'; marca = String(paso); estado = 'agendado';",
                "        clase = 'cur'; marca = String(paso); estado = 'agendado';");
        }
    },
    {
        nombre: 'el proceso cerrado deja de decir "Proceso completo"',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      ? 'Proceso completo · ' + etiqueta",
                "      ? etiqueta");
        }
    },
    {
        nombre: 'la leyenda vuelve a los puntos sin explicar los pasos',
        muta: function (A) {
            A.selHtml = mutar(A.selHtml,
                '<span class="selg-foot__leyenda">Avance (6 pasos): ✓ verde = hecho · azul = paso actual · azul claro = agendado · gris = pendiente</span>',
                '<span class="selg-foot__leyenda">Puntos: verde = hecho · azul = en curso · gris = pendiente</span>');
        }
    },
    {
        nombre: 'la ayuda del tablero vuelve a hablar de "registrar el avance" sin explicar',
        muta: function (A) {
            A.selHtml = mutar(A.selHtml,
                'Arrastra una tarjeta a otra columna para marcar como hecho su paso actual con la fecha de hoy: el proceso avanza al paso siguiente.',
                'Arrastra una tarjeta a la columna siguiente para registrar el avance con la fecha de hoy.');
        }
    },
    {
        nombre: 'las opciones de etapa del modal pierden la numeracion de paso',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "                  (i + 1) + ' · ' + self._escHtml(self._etiquetaEtapa(e)) + '</option>';",
                "                  self._escHtml(self._etiquetaEtapa(e)) + '</option>';");
        }
    },
    {
        nombre: 'el modal vuelve a mostrar el estado en crudo ("realizado")',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      { v: 'realizado', t: 'Realizado · completa la etapa y avanza' },",
                "      { v: 'realizado', t: 'realizado' },");
        }
    },
    {
        nombre: 'el modal pierde la vista previa de lo que hara al guardar',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        preview.textContent = 'Al guardar: el estado de \"' + etiq + '\" pasa a Realizado' +",
                "        preview.textContent = 'Al guardar: ' + etiq +");
        }
    },
    {
        nombre: 'el subtitulo del modal pierde el paso actual',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        ? ' · Paso ' + pasoActual + ' de ' + ETAPAS_FLUJO.length + ' · ' +",
                "        ? ' · ' +");
        }
    },
    {
        nombre: 'el esqueleto deja de limpiarse (quedan las 5 filas grises)',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      var skel = t.querySelectorAll('tr.selg-skel');",
                "      var skel = [];");
        }
    },
    {
        nombre: 'el error de lectura no limpia el esqueleto ni apaga "cargando"',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      if (!r || !r.success) {\n        this._cargando = false;\n        this._ocultarSkeleton();\n        this._mostrarError(",
                "      if (!r || !r.success) {\n        this._mostrarError(");
        }
    },
    {
        nombre: 'la migracion deja de normalizar el memo de las filas viejas',
        muta: function (A) {
            A.schema = mutar(A.schema,
                "      \"AND e.tipo = 'alta' AND e.fuente = 'manual') \" +",
                "      \"AND 1 = 0) \" +");
        }
    },
    {
        nombre: 'la migracion pisa el memo que ya estaba realizado',
        muta: function (A) {
            A.schema = mutar(A.schema,
                "      \"ELSE NULL END ELSE NULL END, 'pendiente') <> 'realizado';\"",
                "      \"ELSE NULL END ELSE NULL END, 'pendiente') <> 'imposible';\"");
        }
    },
    {
        nombre: '"Resultado de pruebas" se vuelve a ofrecer en cualquier etapa',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    return !!a && !a.baja && !a.noContinua && a.procesoCerrado !== true &&\n      a.etapaActual === 'pruebas';",
                "    return !!a && !a.baja && !a.noContinua && a.procesoCerrado !== true &&\n      true;");
        }
    },
    {
        nombre: 'el expediente pinta "Resultado de pruebas" aunque no estemos en Pruebas',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "                    (this._puedeResultadoPruebas(a)\n                      ? '<button type=\"button\" class=\"selg-btn selg-btn--ghost\" data-selg-accion=\"prueba\"",
                "                    (true\n                      ? '<button type=\"button\" class=\"selg-btn selg-btn--ghost\" data-selg-accion=\"prueba\"");
        }
    },
    {
        nombre: 'el menu de la fila pinta "Resultado de pruebas" aunque no estemos en Pruebas',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        (this._puedeResultadoPruebas(a)\n          ? '<button type=\"button\" data-menu=\"prueba\">Resultado de pruebas</button>'",
                "        (true\n          ? '<button type=\"button\" data-menu=\"prueba\">Resultado de pruebas</button>'");
        }
    },
    {
        nombre: '"Resultado de pruebas" desaparece tambien cuando SI estamos en Pruebas',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      a.etapaActual === 'pruebas';",
                "      false;");
        }
    },
    {
        nombre: '"Resultado de pruebas" se ofrece en un proceso "No continua"',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    return !!a && !a.baja && !a.noContinua && a.procesoCerrado !== true &&",
                "    return !!a && !a.baja && a.procesoCerrado !== true &&");
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1212 · Selección: avance legible y alta manual con el memo hecho ═══\n');
    SQL = await initSqlJs();

    console.log('── 1 · los checks con el codigo real ─────────────────────────────');
    const res = await correr(ORIGINAL);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(function (r) { console.log('   [FALL] ' + r); });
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
    console.log('   ' + res.total + '/' + res.total + ' checks | ' + MORDIDAS.length + ' mordidas | ' +
        mudas + ' muerden' + (vacias ? ' | ' + vacias + ' MUDAS' : ''));
    if (vacias > 0) {
        console.log('\n❌ hay mordidas que no muerden: el test no esta probando lo que dice');
        process.exit(1);
    }
    console.log('\n✅ El avance se lee como "Paso N de 6 · Etapa", el alta manual nace con');
    console.log('   el memo hecho y el proceso en Entrevista, y el esqueleto no queda colgado.');
})();
