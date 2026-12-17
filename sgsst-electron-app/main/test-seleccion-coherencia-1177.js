// main/test-seleccion-coherencia-1177.js
// 📦1177 · La coherencia de la vista de SELECCIÓN: el espaciado, el expediente
// de UNA persona y las columnas que cuentan el proceso.
//
// -- Por qué este test existe --
// El owner vio tres cosas raras en la pantalla:
//   1. Secciones PEGADAS a otras (cada bloque midia su aire a su antojo).
//   2. Al abrir un aspiring el expediente le mostraba TODOS los demás.
//   3. En la tabla el chip "PASA" salía bajo el nombre y las columnas APTO y
//      ESTADO mostraban "—": la fila no contaba la historia del proceso.
// La causa de la 3 era de datos: guardar el informe de la prueba psicotécnica
// NO marcaba la etapa "pruebas" como realizada, así que había dos verdades.
//
// Lo que este test fija:
//   1. El informe de la prueba ES la etapa "pruebas" (se deriva al leer y se
//      guarda al escribir) → los puntos de avance y el detalle cuentan lo mismo.
//   2. El expediente es de UNA persona: no lista a los demás.
//   3. La columna APTO lleva la decisión (el veredicto va ahí, no bajo el
//      nombre) y la columna ESTADO dice lo que falta cuando no hay fecha.
//   4. El espaciado sale de UNA escala (4 · 8 · 12 · 16 · 24 · 32).
//
// -- Por qué hay mordidas --
// Un test que solo dice "no está" no prueba nada: las mordidas son mutaciones
// del código real que DEBEN hacer caer este test.
//
// Uso: node main/test-seleccion-coherencia-1177.js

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
    selCss: leer('modules/gestion-humana/seleccion/index.css')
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
    const db = {
        filas: filas,
        eventos: eventos,
        prepare: function (sql) {
            const s = String(sql);
            return {
                get: function (arg) {
                    if (s.indexOf('FROM sel_aspirantes WHERE id =') >= 0) return filas[arg] || null;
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
                    if (s.indexOf('FROM sel_eventos') >= 0) return [];
                    return [];
                },
                run: function () {
                    const a = Array.prototype.slice.call(arguments);
                    if (s.indexOf('INSERT INTO sel_eventos') >= 0) {
                        eventos.push({ tipo: a[2], etapa: a[3], fecha: a[4], texto: a[5] });
                        return { changes: 1 };
                    }
                    if (s.indexOf('UPDATE sel_aspirantes SET prueba_psico') === 0) {
                        const id = a[a.length - 1];
                        if (filas[id]) {
                            filas[id].prueba_psico = a[0];
                            filas[id].etapas = a[1];
                        }
                        return { changes: 1 };
                    }
                    return { changes: 0 };
                }
            };
        }
    };
    return db;
}

// 📦1210 · Las 6 etapas del flujo: el paso 2 es la entrevista.
const ETAPAS = ['memo', 'entrevista', 'pruebas', 'apto', 'examenes', 'contratacion'];

function etapasVacias() {
    const o = {};
    ETAPAS.forEach(function (e) { o[e] = { estado: 'pendiente', fecha: null, resultado: null, nota: null }; });
    return o;
}

function filaAspirante(id, opciones) {
    const op = opciones || {};
    const etapas = etapasVacias();
    // Las etapas que ya pasaron (con su propio resultado: la de "pruebas"
    // cerrada a mano NO es la del informe).
    (op.hechas || []).forEach(function (e) {
        etapas[e] = { estado: 'realizado', fecha: '2026-12-02', resultado: 'OK', nota: 'a mano' };
    });
    return {
        id: id, empresa_id: 'Aseplus', nombre: op.nombre || ('Aspirante ' + id),
        cedula: '1045326587', celular: '3216480746', correo: 'jrf@gmail.com', cargo: 'Analista',
        fecha_inicio: '2026-12-01', etapas: JSON.stringify(etapas), apto_estado: 'pendiente',
        apto_puntaje: null, proximo_contacto: op.proximoContacto || null, observacion: null,
        etiquetas: '[]', eliminado_en: null, eliminado_por: null, motivo_baja: null,
        prueba_psico: op.pruebaPsico ? JSON.stringify(op.pruebaPsico) : null,
        no_continua_en: null, no_continua_motivo: null, no_continua_por: null,
        created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z'
    };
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
// LA VISTA MONTADA (jsdom) con los aspiring de la ronda
// ═══════════════════════════════════════════════════════════════════

function etapasDeVista(hechas) {
    const o = {};
    ETAPAS.forEach(function (e) {
        o[e] = hechas.indexOf(e) >= 0
            ? { estado: 'realizado', fecha: '2026-12-04', resultado: 'OK', nota: null }
            : { estado: 'pendiente', fecha: null, resultado: null, nota: null };
    });
    return o;
}

const ASPIRANTES = [
    {
        id: 'sel_1', nombre: 'Bernardo', cedula: '1045326587', celular: '3216480746',
        correo: 'bernardo@correo.com', cargo: 'Analista', fechaInicio: '2026-12-04',
        etapas: etapasDeVista(['memo', 'pruebas']),
        aptoEstado: 'pendiente', aptoPuntaje: null, proximoContacto: null,
        observacion: null, etiquetas: [], etapaActual: 'entrevista', etiquetaActual: 'Entrevista',
        pruebaPsico: {
            veredicto: 'pasa', fecha: '2026-12-09', proveedor: 'Ancla de Carrera + DISC',
            perfil: 'laboral', dominantes: 'S, C', patron: 'Perfeccionista', motivo: '4 de 4 criterios'
        },
        noContinua: false, baja: false
    },
    {
        id: 'sel_2', nombre: 'Zulma', cedula: '1045326588', celular: '3216480747',
        correo: 'zulma@correo.com', cargo: 'Coordinador', fechaInicio: '2026-12-02',
        etapas: etapasDeVista(['memo', 'entrevista', 'pruebas']),
        aptoEstado: 'puntaje', aptoPuntaje: 500, proximoContacto: '2026-12-20',
        observacion: null, etiquetas: [], etapaActual: 'apto', etiquetaActual: 'Definir apto',
        pruebaPsico: null, noContinua: false, baja: false
    },
    {
        id: 'sel_3', nombre: 'Yolanda', cedula: '1045326589', celular: '3216480748',
        correo: 'yolanda@correo.com', cargo: 'Auxiliar', fechaInicio: '2026-12-03',
        etapas: etapasDeVista([]),
        aptoEstado: 'pendiente', aptoPuntaje: null, proximoContacto: null,
        observacion: null, etiquetas: [], etapaActual: 'memo', etiquetaActual: 'Memo',
        pruebaPsico: null, noContinua: false, baja: false
    }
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

    /* ══ 1 · EL PUENTE: la etapa "pruebas" sale del informe ══ */
    try {
        const db = crearDb();
        // Bernardo: el informe esta guardado pero la etapa quedo "pendiente".
        db.filas.sel_1 = filaAspirante('sel_1', {
            hechas: ['memo'],
            pruebaPsico: { veredicto: 'pasa', fecha: '2026-12-09', motivo: '4 de 4 criterios' }
        });
        // Yolanda: no hay informe: la etapa sigue pendiente.
        db.filas.sel_3 = filaAspirante('sel_3', { nombre: 'Yolanda', hechas: ['memo'] });
        // Zulma: la etapa ya la habia cerrado a mano: no se pisa.
        db.filas.sel_2 = filaAspirante('sel_2', { nombre: 'Zulma', hechas: ['memo', 'entrevista', 'pruebas'] });
        const m = montarPuente(db, A.bridge);
        // El canal se invoca como lo hace ipcMain: (evento, payload).
        const inv = function (canal, payload) { return m.handlers[canal]({}, payload || {}); };

        const leidos = inv('getSeleccionSeguimiento', { empresaId: 'Aseplus' });
        if (!leidos || !leidos.data) {
            throw new Error('el canal no devolvio datos: ' + JSON.stringify(leidos));
        }
        const porId = {};
        (leidos.data.aspirantes || []).forEach(function (a) { porId[a.id] = a; });

        ok('1) el informe guardado deja la etapa "pruebas" realizada',
            !!porId.sel_1 && porId.sel_1.etapas.pruebas.estado === 'realizado' &&
            porId.sel_1.etapas.pruebas.resultado === 'PASA' &&
            porId.sel_1.etapas.pruebas.fecha === '2026-12-09',
            JSON.stringify(porId.sel_1 && porId.sel_1.etapas.pruebas));
        ok('2) con la etapa hecha, la etapa actual avanza a la siguiente',
            !!porId.sel_1 && porId.sel_1.etapaActual === 'entrevista' &&
            porId.sel_1.etiquetaActual === 'Entrevista',
            porId.sel_1 ? porId.sel_1.etapaActual : '?');
        // 📦1210 · Sin informe la etapa "pruebas" sigue pendiente y la etapa
        // actual es la entrevista: es el paso 2 del flujo.
        ok('3) sin informe la etapa "pruebas" sigue pendiente y el proceso esta en la entrevista',
            !!porId.sel_3 && porId.sel_3.etapas.pruebas.estado === 'pendiente' &&
            porId.sel_3.etapaActual === 'entrevista',
            porId.sel_3 ? porId.sel_3.etapaActual : '?');
        ok('4) una etapa ya cerrada a mano no se pisa',
            !!porId.sel_2 && porId.sel_2.etapas.pruebas.resultado === 'OK' &&
            porId.sel_2.etapas.pruebas.fecha === '2026-12-02',
            JSON.stringify(porId.sel_2 && porId.sel_2.etapas.pruebas));

        // Guardar la prueba: la etapa se escribe junto con el informe.
        const guardado = inv('guardarPruebaPsico', {
            id: 'sel_3',
            fecha: '2026-12-09',
            veredicto: 'pasa',
            motivo: '4 de 4 criterios',
            perfil: 'laboral',
            proveedor: 'Ancla de Carrera + DISC',
            token: 'sesion-de-prueba'
        });
        const etapasEscritas = JSON.parse(db.filas.sel_3.etapas);
        ok('5) guardar el informe escribe la etapa "pruebas" realizada',
            guardado.success === true &&
            etapasEscritas.pruebas.estado === 'realizado' &&
            etapasEscritas.pruebas.resultado === 'PASA' &&
            etapasEscritas.pruebas.fecha === '2026-12-09',
            JSON.stringify(etapasEscritas.pruebas));
        const releidos = inv('getSeleccionSeguimiento', { empresaId: 'Aseplus' });
        const yolanda = (releidos.data.aspirantes || []).filter(function (a) { return a.id === 'sel_3'; })[0];
        ok('6) al releer, el proceso ya no esta en "pruebas"',
            !!yolanda && yolanda.etapaActual === 'entrevista',
            yolanda ? yolanda.etapaActual : '?');
    } catch (e) {
        ok('1-6) el puente se pudo ejercitar', false, e.message);
    }

    /* ══ 2 · LA VISTA MONTADA ══ */
    let vista = null;
    try {
        vista = await montarVista(A.sel);
        const win = vista.win;
        const comp = vista.comp;
        const html = win.document.getElementById('selg-tbody').innerHTML;

        const celdas1 = celdasDeFila(html, 'sel_1');
        ok('7) la columna APTO lleva el veredicto de la prueba',
            celdas1.length >= 10 && celdas1[6].indexOf('PASA') >= 0 &&
            celdas1[6].indexOf('selg-badge--green') >= 0,
            celdas1.length ? celdas1[6].slice(0, 110) : 'sin celdas');
        ok('8) el veredicto NO cuelga del nombre',
            celdas1.length >= 10 && celdas1[0].indexOf('PASA') < 0 &&
            celdas1[0].indexOf('NO CONTINÚA') < 0,
            celdas1.length ? celdas1[0].slice(0, 110) : 'sin celdas');
        ok('9) la columna ESTADO dice lo que falta cuando no hay fecha',
            celdas1.length >= 10 && celdas1[7].indexOf('Sin próximo contacto') >= 0 &&
            celdas1[7].indexOf('selg-sincontacto') >= 0,
            celdas1.length ? celdas1[7].slice(0, 110) : 'sin celdas');
        const celdas2 = celdasDeFila(html, 'sel_2');
        ok('10) la columna ESTADO trae la fecha dd-mm cuando si hay proximo contacto',
            celdas2.length >= 10 && celdas2[7].indexOf('20-12') >= 0 &&
            celdas2[7].indexOf('selg-sincontacto') < 0,
            celdas2.length ? celdas2[7].slice(0, 110) : 'sin celdas');
        ok('11) los puntos de avance cuentan el proceso (el primero ya esta hecho)',
            celdas1.length >= 10 && celdas1[5].indexOf('selg-dot--done') >= 0 &&
            celdas1[5].indexOf('selg-dot--cur') >= 0 &&
            celdas1[5].indexOf('Paso 2 de 6 · Entrevista') >= 0 &&
            celdas1[5].indexOf('title="Paso 2 de 6 · Entrevista · paso actual"') >= 0,
            celdas1.length ? celdas1[5].slice(0, 140) : 'sin celdas');

        // El expediente: es de UNA persona.
        await comp._abrirExpediente('sel_1', null);
        await new Promise(function (r) { setTimeout(r, 60); });
        const exp = win.document.getElementById('selg-exp');
        ok('12) el expediente NO lista a los demas aspiring',
            !!exp && exp.querySelectorAll('.selg-ml-row').length === 0,
            exp ? 'filas=' + exp.querySelectorAll('.selg-ml-row').length : 'sin panel');
        ok('13) el expediente muestra un solo aspiring (el que se abrio)',
            !!exp && exp.querySelectorAll('.selg-det__n').length === 1,
            exp ? 'nombres=' + exp.querySelectorAll('.selg-det__n').length : 'sin panel');
        const texto = exp ? String(exp.textContent) : '';
        ok('14) el expediente no menciona a los demas',
            texto.indexOf('Zulma') < 0 && texto.indexOf('Yolanda') < 0 &&
            texto.indexOf('Bernardo') >= 0,
            texto.slice(0, 120));
    } catch (e) {
        ok('12-14) el expediente se pudo abrir', false, e.message);
    }

    /* ══ 3 · EL CSS: UNA escala de espaciado ══ */
    const css = String(A.selCss || '');
    ok('15) el CSS declara la escala de espaciado (4 · 8 · 12 · 16 · 24 · 32)',
        /--selg-sp-1:\s*4px;/.test(css) && /--selg-sp-2:\s*8px;/.test(css) &&
        /--selg-sp-3:\s*12px;/.test(css) && /--selg-sp-4:\s*16px;/.test(css) &&
        /--selg-sp-5:\s*24px;/.test(css) && /--selg-sp-6:\s*32px;/.test(css));
    ok('16) las secciones del expediente usan la escala (no su propio aire)',
        /\.selg-det \{ padding: var\(--selg-sp-5\); \}/.test(css) &&
        /\.selg-actions \{[^}]*gap: var\(--selg-sp-3\);[^}]*margin-top: var\(--selg-sp-5\);/.test(css) &&
        /\.selg-obs \{[^}]*margin-top: var\(--selg-sp-5\);/.test(css) &&
        /\.selg-toolbar \{[^}]*gap: var\(--selg-sp-3\);/.test(css));
    ok('17) no quedan reglas de la lista maestra',
        css.indexOf('.selg-ml') < 0 && css.indexOf('.selg-ml-row') < 0);
    ok('18) sin CJK, cirilico ni hangul en lo que se toco',
        barrido(A.sel).length === 0 && barrido(css).length === 0 &&
        barrido(A.bridge).length === 0);

    if (vista) vista.dom.window.close();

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
        nombre: 'el puente deja de derivar la etapa "pruebas"',
        muta: function (A) {
            A.bridge = mutar(A.bridge, '  _derivarEtapaPruebas(base, pruebaPsico);', '  // sin derivar');
        }
    },
    {
        nombre: 'la etapa derivada queda "pendiente"',
        muta: function (A) {
            A.bridge = mutar(A.bridge,
                "  etapas.pruebas = {\n    estado: 'realizado',",
                "  etapas.pruebas = {\n    estado: 'pendiente',");
        }
    },
    {
        nombre: 'guardar el informe no guarda la etapa',
        muta: function (A) {
            A.bridge = mutar(A.bridge, '  _derivarEtapaPruebas(a.etapas, datos);', '  // sin guardar la etapa');
        }
    },
    {
        nombre: 'la vista vuelve a pintar la lista maestra',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        '<div class=\"selg-det\">' +",
                "        '<div class=\"selg-ml\"><button class=\"selg-ml-row\">x</button></div>' +\n" +
                "        '<div class=\"selg-det\">' +");
        }
    },
    {
        nombre: 'la columna APTO vuelve al guion',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "    var p = a.pruebaPsico;\n    if (p && p.veredicto) {",
                "    var p = null;\n    if (p && p.veredicto) {");
        }
    },
    {
        nombre: 'la columna ESTADO vuelve al guion',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      return '<span class=\"selg-sincontacto\" data-selg-estado=\"' + this._escHtml(a.id) + '\" ' +\n" +
                "        'role=\"button\" tabindex=\"0\" title=\"Sin próximo contacto · clic para programarlo\">Sin próximo contacto</span>';",
                "      return '<span class=\"selg-vacio\">—</span>';");
        }
    },
    {
        nombre: 'la escala de espaciado se descuadra',
        muta: function (A) {
            A.selCss = mutar(A.selCss, '  --selg-sp-5: 24px;', '  --selg-sp-5: 20px;');
        }
    },
    {
        nombre: 'vuelven las reglas de la lista maestra',
        muta: function (A) {
            A.selCss = mutar(A.selCss, '.selg-det { padding: var(--selg-sp-5); }',
                '.selg-ml { display: flex; }\n.selg-det { padding: var(--selg-sp-5); }');
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1177 · la coherencia de la vista de Selección ═══\n');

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
            console.log('   [FALLA] ' + m.nombre + ' → mutante VACIO (' + String(e.message).slice(0, 60) + ')');
            continue;
        }
        if (r.rojos.length > 0) {
            console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
            mudas++;
        } else {
            console.log('   [FALLA] ' + m.nombre + ' → el test NO se cayo: la mordida no muerde');
        }
    }

    console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
    console.log('   ' + res.total + '/' + res.total + ' checks | ' + MORDIDAS.length +
        ' mordidas | ' + mudas + ' muerden | ' + vacios + ' vacias');
    if (mudas < MORDIDAS.length) {
        console.log('\n❌ hay mordidas que no muerden');
        process.exit(1);
    }
    console.log('\n✅ La vista de Selección cuenta la misma historia en todas partes:');
    console.log('   · el aire sale de UNA escala (4 · 8 · 12 · 16 · 24 · 32)');
    console.log('   · el expediente es de UNA persona: no lista a los demás');
    console.log('   · la etapa "pruebas" sale del informe: la tabla y el detalle coinciden');
    console.log('   · APTO lleva la decisión y ESTADO dice lo que falta');
    process.exit(0);
})();
