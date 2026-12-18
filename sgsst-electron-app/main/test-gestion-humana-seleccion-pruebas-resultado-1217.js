// main/test-gestion-humana-seleccion-pruebas-resultado-1217.js
// 📦1217 · SELECCIÓN: cerrar Pruebas exige el resultado de la prueba.
//
// -- Por que este test existe --
// El owner vio en el expediente que la etapa Pruebas qued�� REALIZADA (y el
// proceso habia avanzado al paso 4) mientras el informe de la prueba
// psicotecnica decia "Sin resultado registrado": dos verdades en la misma
// pantalla. Pidio que el modal OBLIGUE a registrar el resultado de la prueba
// antes de cerrar la etapa o de avanzar. Este test fija:
//   1. El puente BLOQUEA "pruebas + realizado" sin resultado y no escribe ni
//      el evento ni la fila.
//   2. Con resultado (o con el veredicto de la prueba psicotecnica ya
//      registrado) si se guarda, y el resultado que ya existe no se borra.
//   3. Los demas estados de Pruebas y las demas etapas no piden resultado.
//   4. La vista: el rotulo del resultado pasa a "obligatorio", el modal no
//      deja guardar sin el y el arrastre desde Pruebas abre el modal.
//
// -- Por que hay mordidas --
// Las mordidas son mutaciones del codigo real que tienen que hacer caer el
// test; si no muerden, el test no prueba lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-pruebas-resultado-1217.js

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
    selHtml: leer('modules/gestion-humana/seleccion/index.html')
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

function crearAspirante(db, etapas, pruebaPsico) {
    db.prepare(
        'INSERT INTO sel_aspirantes (id, empresa_id, nombre, cedula, celular, correo, cargo, ' +
        'fecha_inicio, periodo, etapas, apto_estado, apto_puntaje, proximo_contacto, observacion, ' +
        'etiquetas, prueba_psico, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
    ).run('sel_1', 'Aseplus', 'PRUEBA PRUEBA', '1001825304', '3216480746', 'prueba@prueba.com',
        'COLABORADOR', '2026-12-01', '2026-12', JSON.stringify(etapas || ETAPAS_VACIAS),
        'pendiente', null, null, null, '[]',
        pruebaPsico ? JSON.stringify(pruebaPsico) : null, '2026-12-01', '2026-12-01');
}

function contarEventos(db) {
    return db.prepare('SELECT COUNT(*) AS n FROM sel_eventos WHERE aspirante_id = ?')
        .get('sel_1').n;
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
    const llamadas = { avance: [], errores: [] };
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
            return Promise.resolve({ success: true, data: { advertencias: [] } });
        }
    };
    win.GestionHumanaToast = {
        success: function () { },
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

    /* ══ 1 · EL PUENTE: cerrar Pruebas sin resultado NO se guarda ══ */
    const db = crearDb();
    crearAspirante(db, ETAPAS_VACIAS);
    const puente = montarPuente(db, A.bridge);

    const sinResultado = puente.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-18'
    });
    ok('1) cerrar Pruebas SIN resultado queda BLOQUEADO',
        sinResultado && sinResultado.success === false, JSON.stringify(sinResultado).slice(0, 140));
    ok('2) el bloqueo es de validacion del resultado',
        sinResultado && sinResultado.error && sinResultado.error.code === 'VALIDATION',
        sinResultado && sinResultado.error ? sinResultado.error.code : 'sin error');
    ok('3) el mensaje dice que hay que registrar el resultado',
        sinResultado && sinResultado.error &&
        String(sinResultado.error.message).indexOf('resultado de la prueba') >= 0,
        sinResultado && sinResultado.error ? sinResultado.error.message : 'sin mensaje');
    ok('4) el bloqueo NO escribe el evento', contarEventos(db) === 0, contarEventos(db));
    const etapaBloqueada = leerEtapa(db, 'pruebas');
    ok('5) el bloqueo NO cambia la etapa (sigue pendiente)',
        etapaBloqueada && etapaBloqueada.estado === 'pendiente', JSON.stringify(etapaBloqueada));

    const enBlanco = puente.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-18', resultado: '   '
    });
    ok('6) un resultado de SOLO ESPACIOS tambien queda bloqueado',
        enBlanco && enBlanco.success === false, JSON.stringify(enBlanco).slice(0, 140));
    ok('7) sigue sin escribirse nada', contarEventos(db) === 0, contarEventos(db));

    const conResultado = puente.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-18', resultado: 'PASA'
    });
    ok('8) con resultado (PASA) Pruebas SI se cierra',
        conResultado && conResultado.success === true, JSON.stringify(conResultado).slice(0, 140));
    // 📦1219 · Ahora se escriben DOS eventos: el de Pruebas y el del APTO
    // (la etapa "Apto por definir" se ejecuta sola con el resultado).
    ok('9) el evento queda escrito', contarEventos(db) === 2, contarEventos(db));
    const evsPruebas = db.prepare('SELECT etapa, texto FROM sel_eventos WHERE aspirante_id = ?')
        .all('sel_1');
    ok('9b) uno de los eventos es el del APTO automatico',
        evsPruebas.filter(function (e) { return e.etapa === 'apto'; }).length === 1,
        JSON.stringify(evsPruebas));
    const etapaCerrada = leerEtapa(db, 'pruebas');
    ok('10) la etapa queda realizada CON el resultado',
        etapaCerrada && etapaCerrada.estado === 'realizado' && etapaCerrada.resultado === 'PASA',
        JSON.stringify(etapaCerrada));

    /* ══ 2 · el veredicto de la prueba psicotecnica ya registrado ══ */
    const db2 = crearDb();
    crearAspirante(db2, ETAPAS_VACIAS, { veredicto: 'pasa', fecha: '2026-12-17', motivo: 'Perfil alto' });
    const puente2 = montarPuente(db2, A.bridge);
    const conVeredicto = puente2.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-18'
    });
    ok('11) con la prueba psicotecnica ya registrada Pruebas SI se cierra',
        conVeredicto && conVeredicto.success === true, JSON.stringify(conVeredicto).slice(0, 140));
    const etapaConVeredicto = leerEtapa(db2, 'pruebas');
    ok('12) el resultado ya registrado NO se borra',
        etapaConVeredicto && etapaConVeredicto.resultado === 'PASA',
        JSON.stringify(etapaConVeredicto));

    /* ══ 3 · los demas estados y las demas etapas ══ */
    const db3 = crearDb();
    crearAspirante(db3, ETAPAS_VACIAS);
    const puente3 = montarPuente(db3, A.bridge);
    const programado = puente3.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'programado', fecha: '2026-12-20'
    });
    ok('13) programar Pruebas NO pide resultado',
        programado && programado.success === true, JSON.stringify(programado).slice(0, 140));
    const enCurso = puente3.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'pruebas', estado: 'en_curso', fecha: '2026-12-21'
    });
    ok('14) "en curso" NO pide resultado',
        enCurso && enCurso.success === true, JSON.stringify(enCurso).slice(0, 140));
    const otraEtapa = puente3.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'entrevista', estado: 'realizado', fecha: '2026-12-18'
    });
    ok('15) otra etapa (entrevista) NO pide resultado',
        otraEtapa && otraEtapa.success === true, JSON.stringify(otraEtapa).slice(0, 140));

    /* ══ 4 · LA VISTA: el resultado es obligatorio en el modal ══ */
    const vista = montarVista(A);
    const comp = vista.comp;
    const a = {
        id: 'sel_1',
        etapas: etapasCon({ pruebas: { estado: 'pendiente', fecha: null, resultado: null } }),
        etapaActual: 'pruebas',
        procesoCerrado: false
    };
    comp.aspirantes = [a];
    comp._eventos = [];
    // La fecha por defecto del modal es la de HOY: se fija para que el test no
    // dependa del dia en que se corre.
    comp._hoyIso = function () { return '2026-12-18'; };

    ok('16) la vista dice que el resultado es obligatorio para Pruebas cerrada',
        comp._resultadoObligatorio(a, 'pruebas', 'realizado') === true, '');
    ok('17) la vista NO lo pide en otra etapa',
        comp._resultadoObligatorio(a, 'entrevista', 'realizado') === false, '');
    ok('18) la vista NO lo pide si Pruebas no se cierra',
        comp._resultadoObligatorio(a, 'pruebas', 'programado') === false, '');
    const conYa = { id: 'sel_1', etapas: etapasCon({ pruebas: { estado: 'pendiente', resultado: 'PASA' } }) };
    ok('19) si la etapa ya tiene resultado, no se vuelve a pedir',
        comp._resultadoObligatorio(conYa, 'pruebas', 'realizado') === false, '');

    comp._modalAvance('sel_1');
    const doc = vista.win.document;
    const modal = doc.querySelector('.selg-modal');
    ok('20) el modal abre con el resultado de la prueba obligatorio',
        !!modal && modal.textContent.indexOf('Resultado de la prueba (obligatorio)') >= 0,
        modal ? modal.textContent.slice(0, 160) : 'sin modal');
    const inputRes = doc.querySelector('#selg-av-resultado');
    ok('21) el campo del resultado queda marcado como obligatorio',
        !!inputRes && inputRes.getAttribute('aria-required') === 'true',
        inputRes ? inputRes.getAttribute('aria-required') : 'sin campo');
    ok('22) el campo ofrece los valores de una prueba',
        !!inputRes && inputRes.placeholder.indexOf('PASA') >= 0,
        inputRes ? inputRes.placeholder : 'sin campo');

    // Guardar SIN resultado: no avanza.
    const btn = doc.querySelector('[data-action="save"]');
    if (btn) btn.click();
    await new Promise(function (r) { setTimeout(r, 30); });
    ok('23) sin resultado el modal NO guarda',
        vista.llamadas.avance.length === 0, vista.llamadas.avance.length + ' llamadas');
    ok('24) sin resultado el modal sigue abierto',
        !!doc.querySelector('.selg-modal'), '');
    const aviso = doc.querySelector('#selg-aviso');
    ok('25) el modal avisa que falta el resultado de la prueba',
        !!aviso && aviso.hidden === false &&
        String(aviso.textContent).indexOf('resultado de la prueba') >= 0,
        aviso ? String(aviso.textContent).slice(0, 140) : 'sin aviso');
    ok('26) el aviso del bloqueo es el rojo',
        !!aviso && String(aviso.className).indexOf('selg-aviso--error') >= 0,
        aviso ? aviso.className : 'sin aviso');

    // Con resultado: avanza.
    if (inputRes) {
        inputRes.value = 'PASA';
        inputRes.dispatchEvent(new vista.win.Event('input', { bubbles: true }));
    }
    const btn2 = doc.querySelector('[data-action="save"]');
    if (btn2) btn2.click();
    await new Promise(function (r) { setTimeout(r, 30); });
    ok('27) con resultado el modal guarda el avance',
        vista.llamadas.avance.length === 1, vista.llamadas.avance.length + ' llamadas');
    ok('28) el avance guardado lleva el resultado',
        vista.llamadas.avance.length === 1 &&
        vista.llamadas.avance[0].etapa === 'pruebas' &&
        vista.llamadas.avance[0].estado === 'realizado' &&
        vista.llamadas.avance[0].resultado === 'PASA',
        JSON.stringify(vista.llamadas.avance[0] || null));

    /* ══ 5 · el arrastre desde Pruebas abre el modal ══ */
    const vista2 = montarVista(A);
    const comp2 = vista2.comp;
    const a2 = {
        id: 'sel_1',
        etapas: etapasCon({ pruebas: { estado: 'pendiente', fecha: null, resultado: null } }),
        etapaActual: 'pruebas',
        procesoCerrado: false
    };
    comp2.aspirantes = [a2];
    comp2._eventos = [];
    comp2._confirmar = function (mensaje, alConfirmar) {
        vista2.confirmacion = mensaje;
        vista2.avisos = (vista2.avisos || []).concat([mensaje]);
        // No se llama alConfirmar: el arrastre desde Pruebas no debe advancing.
    };
    comp2._arrastrarAvance('sel_1', 'apto');
    await new Promise(function (r) { setTimeout(r, 30); });
    ok('29) el arrastre desde Pruebas abre el modal de avance',
        !!vista2.win.document.querySelector('.selg-modal'), '');
    ok('30) el arrastre desde Pruebas NO avanza a ciegas',
        vista2.llamadas.avance.length === 0, vista2.llamadas.avance.length + ' llamadas');
    ok('31) el arrastre desde Pruebas avisa que hay que registrar el resultado',
        vista2.llamadas.errores.length > 0 &&
        String(vista2.llamadas.errores[0]).indexOf('resultado de la prueba') >= 0,
        JSON.stringify(vista2.llamadas.errores));

    return { checks: checks, total: checks.length, rojos: checks.filter(function (c) { return !c.c; }) };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'el puente deja de pedir el resultado',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  if (p.etapa === 'pruebas' && p.estado === 'realizado') {\n" +
                "    var resultadoNuevo = String(p.resultado == null ? '' : p.resultado).trim();",
                "  if (false) {\n" +
                "    var resultadoNuevo = String(p.resultado == null ? '' : p.resultado).trim();");
        }
    },
    {
        nombre: 'el puente pide resultado en TODAS las etapas',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    if (!resultadoNuevo && !resultadoViejo) {",
                "    if (!resultadoNuevo) {");
        }
    },
    {
        nombre: 'el puente acepta un resultado de solo espacios',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    var resultadoNuevo = String(p.resultado == null ? '' : p.resultado).trim();",
                "    var resultadoNuevo = String(p.resultado == null ? '' : p.resultado);");
        }
    },
    {
        nombre: 'el puente borra el resultado que ya estaba',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    if (!resultadoNuevo) p.resultado = resultadoViejo;",
                "    if (!resultadoNuevo) p.resultado = null;");
        }
    },
    {
        nombre: 'la vista deja de decir que el resultado es obligatorio',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    if (etapa !== 'pruebas' || estado !== 'realizado') return false;",
                "    return false;");
        }
    },
    {
        nombre: 'el modal deja de bloquear el guardado sin resultado',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      if (self._resultadoObligatorio(a, etapa, estado) && !resultado) {",
                "      if (false) {");
        }
    },
    {
        nombre: 'el modal deja de avisar que falta el resultado',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        mostrarAviso('Para cerrar Pruebas y avanzar, registra el resultado de la prueba.', true);",
                "        mostrarAviso('Sigue.', false);");
        }
    },
    {
        nombre: 'el arrastre desde Pruebas vuelve a avanzar a ciegas',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    if (origen === 'pruebas') {",
                "    if (false) {");
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1217 · Selección: cerrar Pruebas exige el resultado de la prueba ═══\n');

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
    console.log('\n✅ Cerrar Pruebas (y avanzar) exige el resultado de la prueba:');
    console.log('   · sin resultado el puente no escribe nada y el modal avisa');
    console.log('   · con resultado, o con el veredicto ya registrado, se guarda');
    console.log('   · "programado" y "en curso" no piden resultado');
    console.log('   · arrastrar desde Pruebas abre el modal, no avanza a ciegas');
})();
