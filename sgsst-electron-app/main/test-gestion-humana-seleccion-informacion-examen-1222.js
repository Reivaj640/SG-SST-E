// main/test-gestion-humana-seleccion-informacion-examen-1222.js
// 📦1222 · SELECCIÓN: el examen médico muestra su INFORMACIÓN RELEVANTE.
//
// -- Por que este test existe --
// El owner (18-dic-2026) pidió, junto al botón del examen, un botón que
// mostrara la información relevante del documento: las recomendaciones
// médicas, las restricciones y los exámenes realizados. Este test fija:
//   1. El puente GUARDA esa información con la etapa (la evidencia), y no
//      solo el tipo de documento: los extractores que ya existen la leen
//      (la IPS, el evaluador, las recomendaciones, los exámenes que se
//      hicieron y las restricciones).
//   2. Las restricciones NO van pegadas a las recomendaciones (son dos
//      cosas distintas) y el documento que las dice las muestra.
//   3. El avance guarda la evidencia completa y vuelve al leer la fila.
//   4. La vista: el botón "Ver información" abre un modal con esa
//      información, y si la evidencia es vieja (sin el detalle) lo avisa.
//
// -- Por que hay mordidas --
// Las mordidas son mutaciones del codigo real que tienen que hacer caer el
// test; si no muerden, el test no prueba lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-informacion-examen-1222.js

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
    sel: leer('modules/gestion-humana/seleccion/index.js'),
    selCss: leer('modules/gestion-humana/seleccion/index.css')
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
        try { db.exec(m); } catch (e) { /* la columna ya esta */ }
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

function leerEtapa(db, etapa) {
    return JSON.parse(db.prepare('SELECT etapas FROM sel_aspirantes WHERE id = ?').get('sel_1').etapas)[etapa];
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
// LA MUESTRA (el texto del PDF real del owner, recortado)
// ═══════════════════════════════════════════════════════════════════

const MUESTRA = [
    'COMFAMILIAR ATLANTICO',
    '',
    'ORDEN Nº',
    '',
    '1199475',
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
    '2. DATOS DEL EMPLEADOR',
    'Empleador: ASEPLUS CARIBE S.A.S NIT: 900829731',
    '',
    '3. EXÁMENES REALIZADOS',
    '',
    'EXAMEN MEDICO OSTEOMUSCULAR DE INGRESO, VISIOMETRIA',
    '',
    'PATOLOGIA DE REFRACCION NO CORREGIDA',
    '',
    '4. RECOMENDACIONES LABORALES',
    '',
    'PROMOVER HÁBITOS DE VIDA SALUDABLES Y ACTIVIDADES DE PREVENCIÓN DE RIESGOS LABORALES.',
    '',
    '5. RESTRICCIONES LABORALES',
    '',
    'NO TRABAJAR EN ALTURAS SOBRE 2 METROS',
    '',
    'MANEJO EPS/ARL: SEGUIMIENTO POR OPTOMETRIA POR SU',
    '',
    'INCLUIR SVE:',
    'EPS PARA CORRECCIÓN VISUAL PARA LABORAL',
    '',
    '6. CONCEPTO MÉDICO OCUPACIONAL',
    'Concepto Médico: Sin restricciones para el cargo',
    ''
].join('\n');

const EVIDENCIA = {
    tipo: 'certificado',
    archivo: 'concepto-medico.pdf',
    cedula: '1000000000',
    nombre: 'NOMBRE FICTICIO DE PRUEBA',
    cargo: 'MESERO',
    fecha: '2026-11-24',
    concepto: 'APTO',
    ips: 'COMFAMILIAR ATLANTICO',
    empleador: 'ASEPLUS CARIBE S.A.S',
    recomendaciones: 'PROMOVER HÁBITOS DE VIDA SALUDABLES.',
    restricciones: 'NO TRABAJAR EN ALTURAS SOBRE 2 METROS',
    examenes: 'EXAMEN MEDICO OSTEOMUSCULAR DE INGRESO, VISIOMETRIA'
};

// ═══════════════════════════════════════════════════════════════════
// LA VISTA (jsdom)
// ═══════════════════════════════════════════════════════════════════

function montarVista(A) {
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
            return Promise.resolve({ success: true, data: { advertencias: [], aptoAutomatico: null } });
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

// 📦1223 · El boton del examen va en la linea del examen que se leyo.
const EVENTO_EXAMEN = {
    id: 'ev_1', tipo: 'etapa', etapa: 'examenes', fecha: '2026-12-18',
    texto: 'APTO', etapasEstado: 'realizado', fuente: 'app'
};

function candidatoCon(evidencia) {
    return {
        id: 'sel_1', nombre: 'NOMBRE FICTICIO DE PRUEBA', cedula: '1000000000',
        cargo: 'MESERO', aptoEstado: 'apto', aptoPuntaje: null,
        etapas: etapasCon({
            examenes: { estado: 'realizado', fecha: '2026-12-18', resultado: 'APTO', examenMedico: evidencia }
        }),
        etapaActual: 'contratacion', procesoCerrado: false, noContinua: false
    };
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
    ok('1) el puente guarda la informacion del documento',
        A.bridge.indexOf('recomendaciones: recs') >= 0 &&
        A.bridge.indexOf("examenes: rem('Exámenes realizados')") >= 0 &&
        A.bridge.indexOf("restricciones: rem('Restricciones Laborales')") >= 0, '');
    ok('2) la vista tiene el boton de informacion del examen',
        A.sel.indexOf('data-selg-accion="examen-medico"') >= 0 &&
        A.sel.indexOf('Ver información') >= 0, '');
    ok('3) la vista tiene el modal del examen',
        A.sel.indexOf('_modalExamenMedico') >= 0 &&
        A.sel.indexOf('selg-em-titulo') >= 0, '');

    /* ══ 2 · EL PUENTE: LA INFORMACIÓN DEL DOCUMENTO ══ */
    const db1 = crearDb();
    crearAspirante(db1, ETAPAS_VACIAS);
    const puente1 = montarPuente(db1, A.bridge);
    const clasificar = puente1.mod.exports._clasificarDocumentoMedico;
    ok('4) la clasificacion esta disponible', typeof clasificar === 'function');
    const doc = clasificar(MUESTRA, 'concepto-medico.pdf');
    ok('5) el documento medico se reconoce',
        !!doc && doc.cedula === '1000000000' && String(doc.concepto).indexOf('APTO') >= 0,
        JSON.stringify(doc).slice(0, 180));
    ok('6) el documento dice los EXAMENES que se hicieron',
        !!doc && String(doc.examenes).indexOf('VISIOMETRIA') >= 0,
        doc ? String(doc.examenes).slice(0, 140) : 'sin documento');
    ok('7) el documento dice las RECOMENDACIONES',
        !!doc && String(doc.recomendaciones).indexOf('HÁBITOS DE VIDA SALUDABLES') >= 0,
        doc ? String(doc.recomendaciones).slice(0, 140) : 'sin documento');
    ok('8) el documento dice las RESTRICCIONES (y NO van pegadas a las recomendaciones)',
        !!doc && String(doc.restricciones).indexOf('ALTURAS') >= 0 &&
        String(doc.recomendaciones).indexOf('RESTRICCIONES') < 0,
        'restricciones=' + (doc ? String(doc.restricciones).slice(0, 80) : '') +
        ' · recomendaciones=' + (doc ? String(doc.recomendaciones).slice(0, 80) : ''));
    ok('9) el documento dice la IPS y el evaluador',
        !!doc && String(doc.ips).indexOf('COMFAMILIAR') >= 0 &&
        String(doc.empleador).indexOf('ASEPLUS') >= 0,
        doc ? (String(doc.ips) + ' / ' + String(doc.empleador)) : 'sin documento');

    /* ══ 3 · LA EVIDENCIA GUARDADA CON LA ETAPA ══ */
    const validar = puente1.mod.exports._validarExamenMedico;
    ok('10) la evidencia validada conserva la informacion',
        validar(EVIDENCIA).recomendaciones === 'PROMOVER HÁBITOS DE VIDA SALUDABLES.' &&
        validar(EVIDENCIA).restricciones === 'NO TRABAJAR EN ALTURAS SOBRE 2 METROS' &&
        validar(EVIDENCIA).examenes.indexOf('VISIOMETRIA') >= 0,
        JSON.stringify(validar(EVIDENCIA)).slice(0, 200));

    const guardado = puente1.invoke('registrarAvance', {
        id: 'sel_1', etapa: 'examenes', estado: 'realizado', fecha: '2026-12-18',
        resultado: 'APTO', nota: 'Examen hecho', token: 'sesion', examenMedico: EVIDENCIA
    });
    ok('11) el avance con la evidencia se guarda',
        guardado && guardado.success === true, JSON.stringify(guardado).slice(0, 160));
    const etapa = leerEtapa(db1, 'examenes');
    ok('12) la etapa guarda la informacion del examen',
        !!etapa.examenMedico &&
        etapa.examenMedico.recomendaciones === 'PROMOVER HÁBITOS DE VIDA SALUDABLES.' &&
        etapa.examenMedico.restricciones === 'NO TRABAJAR EN ALTURAS SOBRE 2 METROS' &&
        etapa.examenMedico.examenes.indexOf('VISIOMETRIA') >= 0 &&
        etapa.examenMedico.ips === 'COMFAMILIAR ATLANTICO',
        JSON.stringify(etapa.examenMedico).slice(0, 220));
    ok('13) la evidencia vuelve al leer la fila',
        !!((leerAspirante(puente1) || {}).etapas.examenes.examenMedico),
        JSON.stringify((leerAspirante(puente1) || {}).etapas.examenes).slice(0, 160));

    /* ══ 4 · LA VISTA: EL BOTON Y EL MODAL ══ */
    const vista = montarVista(A);
    const comp = vista.comp;
    const doc2 = vista.win.document;
    comp.aspirantes = [candidatoCon(EVIDENCIA)];
    comp._eventos = [];
    comp._renderExpediente(comp.aspirantes[0], [EVENTO_EXAMEN]);
    const boton = doc2.querySelector('#selg-exp [data-selg-accion="examen-medico"]');
    // 📦1223 · El boton esta DENTRO de la linea de tiempo del examen.
    const lineaExamen = doc2.querySelector('#selg-exp .selg-tl');
    ok('14) el expediente tiene el boton de informacion EN la linea de tiempo',
        !!boton && !!lineaExamen && lineaExamen.contains(boton) &&
        String(boton.textContent).indexOf('Ver información') >= 0,
        boton ? String(boton.textContent) : 'sin boton');

    if (boton) boton.click();
    const modal = doc2.querySelector('#selg-backdrop');
    ok('15) el boton abre el modal',
        !!modal, modal ? 'modal' : 'sin modal');
    const cuerpo = modal ? modal.querySelector('.ct-modal__body') : null;
    const texto = cuerpo ? String(cuerpo.textContent) : '';
    ok('16) el modal muestra las recomendaciones',
        texto.indexOf('PROMOVER HÁBITOS DE VIDA SALUDABLES') >= 0, texto.slice(0, 200));
    ok('17) el modal muestra las restricciones',
        texto.indexOf('NO TRABAJAR EN ALTURAS') >= 0, texto.slice(0, 200));
    ok('18) el modal muestra los examenes realizados',
        texto.indexOf('VISIOMETRIA') >= 0, texto.slice(0, 200));
    ok('19) el modal muestra la IPS y el evaluador',
        texto.indexOf('COMFAMILIAR') >= 0 && texto.indexOf('ASEPLUS') >= 0, texto.slice(0, 240));
    const cerrar = modal ? modal.querySelector('.ct-modal__close') : null;
    if (cerrar) cerrar.click();
    ok('20) el modal se cierra',
        !doc2.querySelector('#selg-backdrop'),
        doc2.querySelector('#selg-backdrop') ? 'sigue abierto' : 'cerrado');

    /* ══ 5 · UNA EVIDENCIA VIEJA (sin el detalle) ══ */
    const vieja = {
        tipo: 'certificado', archivo: 'concepto-medico.pdf', cedula: '1000000000',
        nombre: 'NOMBRE FICTICIO DE PRUEBA', cargo: 'MESERO', fecha: '2026-11-24',
        concepto: 'APTO', leidoEn: '2026-12-18T10:00:00.000Z'
    };
    comp.aspirantes = [candidatoCon(vieja)];
    comp._renderExpediente(comp.aspirantes[0], [EVENTO_EXAMEN]);
    const botonViejo = doc2.querySelector('#selg-exp [data-selg-accion="examen-medico"]');
    if (botonViejo) botonViejo.click();
    const modalViejo = doc2.querySelector('#selg-backdrop');
    const textoViejo = modalViejo ? String(modalViejo.textContent) : '';
    ok('21) con una evidencia vieja el modal lo avisa (no inventa datos)',
        textoViejo.indexOf('Leer el examen') >= 0 ||
        textoViejo.indexOf('volver a leerlo') >= 0 ||
        textoViejo.indexOf('volver a leer') >= 0,
        textoViejo.slice(0, 260));
    const cerrarViejo = modalViejo ? modalViejo.querySelector('.ct-modal__close') : null;
    if (cerrarViejo) cerrarViejo.click();

    console.log = LOG_REAL;
    return { checks: checks, total: checks.length, rojos: checks.filter(function (c) { return !c.c; }) };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'el puente no guarda las recomendaciones',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "      recomendaciones: recs,",
                "      recomendaciones: '',");
        }
    },
    {
        nombre: 'el puente no guarda los examenes que se hicieron',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "      examenes: rem('Exámenes realizados'),",
                "      examenes: '',");
        }
    },
    {
        nombre: 'el puente no guarda las restricciones',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "      restricciones: rem('Restricciones Laborales'),",
                "      restricciones: '',");
        }
    },
    {
        nombre: 'la evidencia validada pierde la informacion',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "    recomendaciones: String(obj.recomendaciones || '').trim(),",
                "    recomendaciones: '',");
        }
    },
    {
        nombre: 'la vista no pone el boton de informacion',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "              'data-selg-accion=\"examen-medico\" data-id=\"' + self._escHtml(a.id) + '\">' +",
                "              'data-selg-accion=\"examen-medico-nada\" data-id=\"' + self._escHtml(a.id) + '\">' +");
        }
    },
    {
        nombre: 'el modal no muestra las restricciones',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    var restricciones = fila('Restricciones', ev.restricciones) +",
                "    var restricciones = '' +");
        }
    },
    {
        nombre: 'el modal no avisa de la evidencia vieja',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "          (detalle ? \"\" :",
                "          (true ? \"\" :");
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// EL CORREDOR
// ═══════════════════════════════════════════════════════════════════

async function correrMordidas() {
    const mordidas = [];
    for (const m of MORDIDAS) {
        const A = {
            bridge: ORIGINAL.bridge,
            sel: ORIGINAL.sel,
            selCss: ORIGINAL.selCss
        };
        let r = null;
        let error = '';
        try {
            m.muta(A);
            r = await correr(A);
        } catch (e) {
            error = e.message;
        }
        const rojos = r ? r.rojos.length : 0;
        const muerde = rojos > 0;
        mordidas.push({ nombre: m.nombre, ok: muerde });
        console.log('   [' + (muerde ? 'OK  ' : 'MUERTA') + '] ' + m.nombre + ' -> ' +
            (muerde ? (rojos + ' checks rojos') : (error || 'el test NO se cae')));
    }
    return mordidas;
}

(async function () {
    console.log('═══ 📦1222 · Selección: el examen médico muestra su información relevante ═══');
    console.log('');
    console.log('── 1 · los checks con el codigo real ─────────────────────────────');
    const r = await correr(ORIGINAL);
    r.checks.forEach(function (c) {
        console.log((c.c ? '   OK   ' : '   FALLA') + ' ' + c.n + (c.c ? '' : ' -> ' + c.e));
    });
    console.log('');
    console.log('── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    const mordidas = await correrMordidas();
    console.log('');
    console.log('── 3 · el resumen ────────────────────────────────────────────────');
    const morden = mordidas.filter(function (m) { return m.ok; }).length;
    const vacias = mordidas.filter(function (m) { return !m.ok; }).length;
    console.log('   ' + (r.total - r.rojos.length) + '/' + r.total + ' checks | ' + mordidas.length + ' mordidas | ' +
        morden + ' muerden | ' + vacias + ' vacias');
    if (r.rojos.length) {
        console.log('');
        console.log('   LOS CHECKS ROJOS:');
        r.rojos.forEach(function (c) { console.log('   - ' + c.n + ' -> ' + c.e); });
    }
    if (r.rojos.length === 0 && vacias === 0) {
        console.log('');
        console.log('✅ El examen médico muestra su información relevante:');
        console.log('   · la evidencia guarda lo que dice el documento (recomendaciones,');
        console.log('     restricciones, exámenes realizados, IPS y evaluador)');
        console.log('   · las restricciones van SUyas, no pegadas a las recomendaciones');
        console.log('   · el botón "Ver información" abre el modal con todo eso');
    }
    process.exit(r.rojos.length || vacias ? 1 : 0);
})();
