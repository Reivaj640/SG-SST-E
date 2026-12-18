// main/test-gestion-humana-seleccion-estado-1213.js
// 📦1213 · SELECCIÓN: la línea de tiempo dice lo que la persona marcó.
//
// -- Por que este test existe --
// El owner avanzó una entrevista a "programado" y en el expediente el evento
// salía con el badge REALIZADO (verde) y el check verde: la linea de tiempo
// decía que ya se habia hecho algo que solo estaba agendado. La causa, verificada
// contra el codigo: el evento NO guardaba el estado (la vista leia un campo
// "etapas_estado" que nadie escribia, asi que siempre era undefined) y el badge
// estaba fijo en REALIZADO. Este test fija:
//   1. El puente guarda el estado que marco la persona (columna etapas_estado)
//      y lo devuelve con cada evento (etapasEstado).
//   2. La etiqueta del evento sale del estado: REALIZADO, PROGRAMADO,
//      EN CURSO o PENDIENTE (y el apto conserva su veredicto).
//   3. El punto de la linea de tiempo sigue al estado (check, calendario,
//      reloj) y el texto no repite lo que el badge ya dice.
//   4. Los eventos VIEJOS (que no guardaban estado) siguen con la regla de antes.
//   5. La migracion agrega la columna y el import guarda el estado.
//
// -- Por que hay mordidas --
// Las mordidas son mutaciones del codigo real que tienen que hacer caer el
// test; si no muerden, el test no prueba lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-estado-1213.js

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
// LA BASE DE MENTIRA PARA EL PUENTE
// ═══════════════════════════════════════════════════════════════════

function filaBase(row) {
    const defaults = {
        eliminado_en: null, eliminado_por: null, motivo_baja: null,
        prueba_psico: null, no_continua_en: null, no_continua_motivo: null,
        no_continua_por: null, periodo: null
    };
    return Object.assign({}, defaults, row);
}

function crearDb() {
    const filas = {};
    const eventos = [];
    return {
        filas: filas,
        eventos: eventos,
        exec: function () { },
        prepare: function (sql) {
            const s = String(sql);
            return {
                get: function () {
                    const a = Array.prototype.slice.call(arguments);
                    if (s.indexOf('FROM companies') >= 0) {
                        return { company_key: 'Aseplus', display_name: 'Aseplus' };
                    }
                    if (s.indexOf('FROM sel_aspirantes WHERE id =') >= 0) return filas[a[0]];
                    return undefined;
                },
                all: function () {
                    const a = Array.prototype.slice.call(arguments);
                    if (s.indexOf('FROM sel_eventos') >= 0) {
                        return eventos.filter(function (e) { return e.aspirante_id === a[0]; });
                    }
                    if (s.indexOf('FROM sel_aspirantes WHERE empresa_id =') >= 0) {
                        return Object.keys(filas).map(function (k) { return filas[k]; })
                            .filter(function (r) { return r.empresa_id === a[0]; });
                    }
                    return [];
                },
                run: function () {
                    const a = Array.prototype.slice.call(arguments);
                    if (s.indexOf('INSERT INTO sel_eventos') >= 0) {
                        eventos.push({
                            id: a[0], aspirante_id: a[1], tipo: a[2], etapa: a[3], fecha: a[4],
                            texto: a[5], fuente: a[6], created_at: a[7], etapas_estado: a[8]
                        });
                        return { changes: 1 };
                    }
                    if (s.indexOf('INSERT INTO sel_aspirantes') >= 0) {
                        const cols = s.match(/\(([^)]*)\)\s*VALUES/)[1].split(',').map(function (c) {
                            return c.trim();
                        });
                        const row = {};
                        cols.forEach(function (c, i) { row[c] = a[i]; });
                        filas[row.id] = filaBase(row);
                        return { changes: 1 };
                    }
                    if (s.indexOf('UPDATE sel_aspirantes SET') === 0) {
                        const id = a[14];
                        if (filas[id]) {
                            filas[id].nombre = a[0];
                            filas[id].cedula = a[1];
                            filas[id].celular = a[2];
                            filas[id].correo = a[3];
                            filas[id].cargo = a[4];
                            filas[id].fecha_inicio = a[5];
                            filas[id].etapas = a[7];
                            filas[id].apto_estado = a[8];
                            filas[id].observacion = a[11];
                            filas[id].etiquetas = a[12];
                            filas[id].updated_at = a[13];
                        }
                        return { changes: 1 };
                    }
                    return { changes: 1 };
                }
            };
        }
    };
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
    return { handlers: handlers, invoke: function (canal, payload) { return handlers[canal]({}, payload || {}); } };
}

// El CSV minimo del cliente (11 columnas) con una fila de cada caso.
const CSV_CLIENTE = [
    'FECHA INICIO;NOMBRE ASPIRANTE;CEDULA;CELULAR;CORREO;CARGO;PRUEBAS;ENTREVISTA;APTO;ESTADO;OBSERVACION',
    '23/11/2026;MARRIAGA PALLARES MANUEL DAVID;1001825304;3216480746;marriaga17@gmail.com;COLABORADOR CRU 48;REALIZADO;REALIZADO;CONTRATADO;30-11;EXA-01-12'
].join('\n');

// ═══════════════════════════════════════════════════════════════════
// LA VISTA (jsdom)
// ═══════════════════════════════════════════════════════════════════

function montarVista(A) {
    const dom = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
        { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
    const win = dom.window;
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
        }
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

function evento(etapa, estado, texto, tipo) {
    return {
        id: 'ev_1', aspiringId: null, tipo: tipo || 'etapa', etapa: etapa,
        fecha: '2026-12-18', texto: texto, fuente: 'manual',
        etapasEstado: estado, createdAt: '2026-12-18T00:00:00.000Z'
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

    /* ══ 1 · EL PUENTE: el evento guarda el estado ══ */
    const db = crearDb();
    db.filas.sel_1 = filaBase({
        id: 'sel_1', empresa_id: 'Aseplus', nombre: 'MARRIAGA', cedula: '1001825304',
        celular: '3216480746', correo: 'marriaga17@gmail.com', cargo: 'COLABORADOR',
        fecha_inicio: '2026-12-01', periodo: '2026-12',
        etapas: JSON.stringify({
            memo: { estado: 'realizado', fecha: '2026-12-01', resultado: null, nota: null },
            entrevista: { estado: 'pendiente', fecha: null, resultado: null, nota: null },
            pruebas: { estado: 'pendiente', fecha: null, resultado: null, nota: null },
            apto: { estado: 'pendiente', fecha: null, resultado: null, nota: null },
            examenes: { estado: 'pendiente', fecha: null, resultado: null, nota: null },
            contratacion: { estado: 'pendiente', fecha: null, resultado: null, nota: null }
        }),
        apto_estado: 'pendiente', apto_puntaje: null, proximo_contacto: null,
        observacion: null, etiquetas: '[]', created_at: '2026-12-01', updated_at: '2026-12-01'
    });

    const puente = montarPuente(db, A.bridge);

    const antes = db.eventos.length;
    const avance = puente.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'programado', fecha: '2026-12-18'
    });
    ok('1) el avance responde ok', avance && avance.success === true, JSON.stringify(avance));
    ok('2) el avance creo un evento', db.eventos.length === antes + 1, db.eventos.length);
    const evProgramado = db.eventos[db.eventos.length - 1];
    ok('3) el evento guarda el estado que marco la persona',
        evProgramado && evProgramado.etapas_estado === 'programado',
        evProgramado ? JSON.stringify(evProgramado) : 'sin evento');
    ok('4) el evento guarda el texto que se ve (el estado, si no hay resultado)',
        evProgramado && evProgramado.texto === 'programado',
        evProgramado ? evProgramado.texto : 'sin evento');

    // El mismo con "realizado".
    puente.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-19', resultado: 'PASA'
    });
    const evRealizado = db.eventos[db.eventos.length - 1];
    ok('5) un avance "realizado" guarda ese estado',
        evRealizado && evRealizado.etapas_estado === 'realizado',
        evRealizado ? JSON.stringify(evRealizado) : 'sin evento');

    // Los eventos vuelven con el estado.
    const leidos = puente.invoke('getSeleccionSeguimiento', {
        empresaId: 'Aseplus', incluirEventosDe: 'sel_1'
    });
    const eventos = (leidos.data && leidos.data.eventos) || [];
    // 📦1219 · Ahora hay un evento mas: el del APTO que se ejecuta solo al
    // cerrar Pruebas. Los tres vuelven con su estado.
    ok('6) los eventos vuelven con su estado (etapasEstado)',
        eventos.length === 3 && eventos.every(function (e) { return !!e.etapasEstado; }),
        JSON.stringify(eventos));
    const evAptoAuto = eventos.filter(function (e) { return e.etapa === 'apto'; })[0];
    ok('6b) el evento del apto automatico tambien vuelve con su estado',
        !!evAptoAuto && evAptoAuto.etapasEstado === 'realizado',
        JSON.stringify(evAptoAuto || null));

    /* ══ 2 · EL IMPORT: tambien guarda el estado ══ */
    const db2 = crearDb();
    const puente2 = montarPuente(db2, A.bridge);
    const imp = puente2.invoke('importarSeleccionCSV', { empresaId: 'Aseplus', csv: CSV_CLIENTE });
    ok('7) el import responde ok', imp && imp.success === true, JSON.stringify(imp).slice(0, 120));
    const evImport = db2.eventos.filter(function (e) { return e.etapa === 'examenes'; })[0];
    ok('8) el evento del examen importado queda PROGRAMADO',
        evImport && evImport.etapas_estado === 'programado',
        evImport ? JSON.stringify(evImport) : 'sin evento');
    const evPruebasImport = db2.eventos.filter(function (e) { return e.etapa === 'pruebas'; })[0];
    ok('9) el evento de las pruebas importadas queda REALIZADO',
        evPruebasImport && evPruebasImport.etapas_estado === 'realizado',
        evPruebasImport ? JSON.stringify(evPruebasImport) : 'sin evento');

    /* ══ 3 · LA VISTA: la etiqueta sigue al estado ══ */
    const vista = montarVista(A);
    const comp = vista.comp;
    const a = { etapas: { contratacion: { estado: 'pendiente' } }, procesoCerrado: false };

    function linea(ev) {
        return comp._timeline(a, [ev]);
    }

    const lProg = linea(evento('entrevista', 'programado', 'programado'));
    ok('10) un evento "programado" se etiqueta PROGRAMADO (no REALIZADO)',
        lProg.indexOf('PROGRAMADO') >= 0 && lProg.indexOf('REALIZADO') < 0,
        lProg.slice(0, 200));
    ok('11) un evento "programado" se etiqueta en azul',
        lProg.indexOf('selg-badge--blue') >= 0, lProg.slice(0, 200));

    const lReal = linea(evento('entrevista', 'realizado', 'REALIZADO'));
    ok('12) un evento "realizado" se etiqueta REALIZADO',
        lReal.indexOf('REALIZADO') >= 0 && lReal.indexOf('selg-badge--green') >= 0,
        lReal.slice(0, 200));

    const lCurso = linea(evento('entrevista', 'en_curso', 'en curso'));
    ok('13) un evento "en curso" se etiqueta EN CURSO',
        lCurso.indexOf('EN CURSO') >= 0, lCurso.slice(0, 200));

    const lPend = linea(evento('entrevista', 'pendiente', 'pendiente'));
    ok('14) un evento "pendiente" se etiqueta PENDIENTE',
        lPend.indexOf('PENDIENTE') >= 0, lPend.slice(0, 200));

    // El punto de la linea de tiempo.
    ok('15) un evento "programado" lleva el punto de calendario (no el check verde)',
        lProg.indexOf('selg-tl__dot--sched') >= 0, lProg.slice(0, 200));
    ok('16) un evento "realizado" lleva el check verde',
        lReal.indexOf('selg-tl__dot--done') >= 0, lReal.slice(0, 200));
    ok('17) un evento "en curso" lleva el reloj',
        lCurso.indexOf('selg-tl__dot--cur') >= 0, lCurso.slice(0, 200));

    // El texto no repite lo que el badge ya dice.
    ok('18) el texto no repite el estado que ya dice el badge',
        lProg.indexOf('>programado<') < 0, lProg.slice(0, 200));
    const lConResultado = linea(evento('pruebas', 'realizado', 'PASA'));
    ok('19) el resultado (PASA) si se muestra',
        lConResultado.indexOf('>PASA<') >= 0, lConResultado.slice(0, 200));

    // El apto conserva su veredicto.
    const lApto = linea(evento('apto', 'realizado', 'CONTRATADO'));
    ok('20) el apto CONTRATADO sigue con su badge verde',
        lApto.indexOf('CONTRATADO') >= 0 && lApto.indexOf('selg-badge--green') >= 0,
        lApto.slice(0, 200));
    const lAptoPuntaje = linea(evento('apto', 'realizado', '500'));
    ok('21) el apto con puntaje sigue mostrando el puntaje',
        lAptoPuntaje.indexOf('500') >= 0, lAptoPuntaje.slice(0, 200));

    // Los eventos VIEJOS (sin estado) siguen con la regla de antes.
    const viejo = evento('entrevista', null, 'REALIZADO');
    delete viejo.etapasEstado;
    const lViejo = linea(viejo);
    ok('22) un evento viejo (sin estado) se etiqueta REALIZADO',
        lViejo.indexOf('REALIZADO') >= 0 && lViejo.indexOf('selg-badge--green') >= 0,
        lViejo.slice(0, 200));
    const viejoExamen = evento('examenes', null, 'EXA-01-12');
    delete viejoExamen.etapasEstado;
    ok('23) un evento viejo de examenes se etiqueta PROGRAMADO',
        linea(viejoExamen).indexOf('PROGRAMADO') >= 0, linea(viejoExamen).slice(0, 200));

    // El evento VIEJO que registro la persona antes de esta ronda: no tiene
    // estado guardado, pero su texto dice "programado" (el texto del evento
    // es el resultado o, si no hay resultado, el estado).
    const viejoProg = evento('entrevista', null, 'programado');
    delete viejoProg.etapasEstado;
    const lViejoProg = linea(viejoProg);
    ok('24) un evento viejo con texto "programado" se etiqueta PROGRAMADO',
        lViejoProg.indexOf('PROGRAMADO') >= 0 && lViejoProg.indexOf('REALIZADO') < 0,
        lViejoProg.slice(0, 200));
    ok('25) un evento viejo con texto "programado" lleva el punto de calendario',
        lViejoProg.indexOf('selg-tl__dot--sched') >= 0, lViejoProg.slice(0, 200));

    /* ══ 4 · EL ESQUEMA: la columna y la migracion ══ */
    const mod = { exports: {} };
    new Function('module', 'exports', A.schema)(mod, mod.exports);
    const schemaSql = mod.exports.SCHEMA_SQL || '';
    ok('26) la tabla sel_eventos se crea con la columna del estado',
        schemaSql.indexOf('etapas_estado') >= 0, 'no esta en el SCHEMA_SQL');
    const migs = mod.exports.MIGRATIONS_SQL || [];
    const migEstado = migs.filter(function (s) { return s.indexOf('etapas_estado') >= 0; })[0];
    ok('27) hay una migracion que agrega la columna',
        typeof migEstado === 'string', migs.length + ' migraciones');
    if (typeof migEstado === 'string') {
        const dbSql = new SQL.Database();
        dbSql.run('CREATE TABLE sel_eventos (id TEXT PRIMARY KEY, aspirante_id TEXT, tipo TEXT, ' +
            'etapa TEXT, fecha TEXT, texto TEXT, fuente TEXT, created_at TEXT);');
        dbSql.run(migEstado);
        const info = dbSql.exec('PRAGMA table_info(sel_eventos)');
        const nombres = info[0].values.map(function (v) { return v[1]; });
        ok('28) la migracion deja la columna en la tabla',
            nombres.indexOf('etapas_estado') >= 0, JSON.stringify(nombres));
    }

    return { checks: checks, total: checks.length, rojos: checks.filter(function (c) { return !c.c; }) };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'el badge vuelve a decir REALIZADO para todo',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    var badge = this._badgeEstado(estado);",
                "    var badge = null;");
        }
    },
    {
        nombre: 'el punto vuelve al check verde',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        if (estadoEvento === 'programado') est = 'sched';",
                "        if (estadoEvento === 'programado') est = 'done';");
        }
    },
    {
        // 📦1219 · El texto no se repite ni con el estado (📦1213) ni con el
        // badge (que la linea de tiempo ahora tambien compara): la mordida
        // desactiva LAS DOS reglas.
        nombre: 'el texto vuelve a repetir el estado',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      if (texto && estadoEvento && texto.toUpperCase() === String(estadoEvento).toUpperCase()) {",
                "      if (false) {");
            A.sel = mutar(A.sel,
                "      if (texto && badge && texto.toUpperCase() === String(badge.texto).toUpperCase()) {",
                "      if (false) {");
        }
    },
    {
        nombre: 'el puente deja de guardar el estado',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    (resultado || estado), 'manual', estado, h);",
                "    (resultado || estado), 'manual', null, h);");
        }
    },
    {
        nombre: 'los eventos no devuelven el estado',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "      etapasEstado: row.etapas_estado || null,",
                "      etapasEstado: null,");
        }
    },
    {
        nombre: 'la migracion no agrega la columna',
        muta: function (A) {
            A.schema = mutar(A.schema,
                "  \"ALTER TABLE sel_eventos ADD COLUMN etapas_estado TEXT;\"",
                "  \"SELECT 1;\"");
        }
    },
    {
        nombre: 'el estado deja de deducirse del texto del evento viejo',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    if (ev.etapasEstado) return ev.etapasEstado;",
                "    if (ev.etapasEstado) return ev.etapasEstado;\n    return null;");
        }
    },
    {
        nombre: 'el import deja de guardar el estado',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "          d.etapas.examenes.resultado || 'EXA', 'import', 'programado');",
                "          d.etapas.examenes.resultado || 'EXA', 'import');");
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

let SQL = null;

(async function () {
    console.log('═══ 📦1213 · Selección: la línea de tiempo dice lo que se marcó ═══\n');
    SQL = await initSqlJs();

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
    console.log('\n✅ La línea de tiempo dice lo que la persona marcó:');
    console.log('   · "programado" se etiqueta PROGRAMADO (azul) con el punto de calendario');
    console.log('   · "realizado" se etiqueta REALIZADO (verde) con el check');
    console.log('   · el texto ya no repite lo que el badge dice');
})();
