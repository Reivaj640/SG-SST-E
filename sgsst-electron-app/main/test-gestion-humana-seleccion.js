// test-gestion-humana-seleccion.js
// 📦1136 · Gestión Humana se parte: la vista "Selección" (los candidatos en
// las etapas 1 a 3 del ingreso) y la vista "Contratación" (las etapas 4 a 6
// y los completados).
//
// -- Por que este test existe --
// La Fase A partió el MÓDULO en dos; esta fase parte el TABLERO del proceso.
// Lo que este test fija:
//
//   1. LOS ÁMBITOS NO SE CRUZAN: un candidato en el paso 3 no aparece en
//      "Contratación" y uno en el paso 5 no aparece en "Selección". Un
//      proceso cancelado no aparece en ninguna.
//   2. LA VISTA NUEVA NO DUPLICA EL PIPELINE: es una SUBCLASE del componente
//      de Contratación (6 pasos, modal de detalle, soportes, alta), así que
//      no hay dos copias que se desincronicen.
//   3. EL TABLERO TIENE 3 COLUMNAS (una por etapa de la selección), cuenta
//      sus candidatos y cada tarjeta muestra el estado de las 3 etapas con
//      su fecha, más los datos del candidato. Los números de columna salen
//      del HTML REAL de la vista: si el tablero pierde una columna, el test
//      se cae (no se cocinan las columnas dentro del test).
//   4. EL ALTA DEL PROCESO NACE EN "SELECCIÓN" (el pipeline arranca en el
//      paso 1, que es el memo): "Contratación" ya no ofrece el botón.
//   5. EL HOME LA MONTA: nav, área del grid, perfil del módulo 1 y switch.
//
// -- Por que hay mordidas --
// Un test que solo dice "no está" no prueba nada. Las mordidas son mutaciones
// del código real que DEBEN hacer caer este test.
//
// Uso: node main/test-gestion-humana-seleccion.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.join(__dirname, '..');
const DIR_GH = path.join(APP, 'modules', 'gestion-humana');

function leer(rel) {
    const p = path.join(APP, rel);
    if (!fs.existsSync(p)) return null;
    return fs.readFileSync(p, 'utf8');
}

const ORIGINAL = {
    sel: leer('modules/gestion-humana/seleccion/index.js'),
    selHtml: leer('modules/gestion-humana/seleccion/index.html'),
    selCss: leer('modules/gestion-humana/seleccion/index.css'),
    ct: leer('modules/gestion-humana/contratacion/index.js'),
    ctHtml: leer('modules/gestion-humana/contratacion/index.html'),
    home: leer('modules/gestion-humana/gestion-humana-home.js'),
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

// -- Las columnas del tablero se SACAN del HTML real ------------------------
// Si la vista pierde una columna (o la renumera), el tablero del test tiene
// que perderla tambien: por eso los numeros NO se cocinan aqui.
function columnasDelHtml(html) {
    const nums = [];
    const re = /data-sel-col="(\d+)"/g;
    let m;
    while ((m = re.exec(String(html || ''))) !== null) {
        const n = parseInt(m[1], 10);
        if (nums.indexOf(n) < 0) nums.push(n);
    }
    return nums;
}

// -- Un contenedor minimo: el tablero solo necesita sus columnas ------------
function contenedorTablero(nums) {
    const cuerpos = {};
    const cuentas = {};
    const cols = (nums || [1, 2, 3]).map(function (n) {
        const cuerpo = { innerHTML: '', querySelectorAll: function () { return []; } };
        const cuenta = { textContent: '' };
        cuerpos[n] = cuerpo;
        cuentas[n] = cuenta;
        return {
            getAttribute: function (name) { return name === 'data-sel-col' ? String(n) : null; },
            querySelector: function (sel) {
                if (sel === '[data-sel-body]') return cuerpo;
                if (sel === '[data-sel-count]') return cuenta;
                return null;
            }
        };
    });
    return {
        cuerpos: cuerpos,
        cuentas: cuentas,
        cols: cols,
        querySelectorAll: function (sel) { return sel === '[data-sel-col]' ? cols : []; }
    };
}

// -- Los dos componentes REALES en un vm (el padre y la subclase) --------------
function componentesEnVm(A) {
    const sandbox = {
        console: { log: function () { }, warn: function () { }, error: function () { } },
        setTimeout: function (fn, ms) { return setTimeout(fn, Math.min(typeof ms === 'number' ? ms : 0, 5)); },
        clearTimeout: clearTimeout,
        document: { body: { style: {} }, createElement: function () { return { style: {}, appendChild: function () { } }; } },
        Promise: Promise, Math: Math, Date: Date, JSON: JSON, Number: Number, String: String,
        Array: Array, Object: Object, Boolean: Boolean, RegExp: RegExp, Error: Error,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Map: Map, Set: Set,
        Intl: Intl, CustomEvent: function (t, o) { this.type = t; this.detail = o && o.detail; }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(A.ct, sandbox, { filename: 'contratacion/index.js' });
    vm.runInContext(A.sel, sandbox, { filename: 'seleccion/index.js' });
    return sandbox;
}

// -- Una lista de contrataciones de muestra (las 6 etapas + los 3 estados) -----
function MUESTRA() {
    function ct(id, paso, estado, extra) {
        const c = {
            id: id, nombres: 'Ana', apellidos: 'Restrepo', cedula: '1010101',
            telefono: '3001112233', cargo: 'Operaria', salario: 2500000,
            fechaIngreso: '2026-12-01T12:00:00.000Z', sedeId: 'sede-1',
            empresaUsuaria: 'EMPRESA DEMO', pasoActual: paso, estado: estado,
            memoRecibido: 0, contactoRealizado: 0, examenesProgramados: 0,
            documentosFirmados: 0, afiliacionesCompletadas: 0, s400Activado: 0,
            memoFecha: null, contactoFecha: null, examenesFecha: null,
            documentosFecha: null, afiliacionesFecha: null, s400Fecha: null,
            createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z'
        };
        return Object.assign(c, extra || {});
    }
    return [
        ct('c1', 1, 'en_proceso', { memoRecibido: 1, memoFecha: '2026-11-10T12:00:00.000Z' }),
        ct('c2', 2, 'en_proceso', { memoRecibido: 1, memoFecha: '2026-11-11T12:00:00.000Z', contactoRealizado: 1, contactoFecha: '2026-11-12T12:00:00.000Z' }),
        ct('c3', 3, 'en_proceso', { memoRecibido: 1, contactoRealizado: 1, examenesProgramados: 1, examenesFecha: '2026-11-20T12:00:00.000Z' }),
        ct('c4', 4, 'en_proceso', { memoRecibido: 1, contactoRealizado: 1, examenesProgramados: 1, documentosFirmados: 1 }),
        ct('c5', 5, 'en_proceso', { memoRecibido: 1, contactoRealizado: 1, examenesProgramados: 1, documentosFirmados: 1, afiliacionesCompletadas: 1 }),
        ct('c6', 6, 'completado', { memoRecibido: 1, contactoRealizado: 1, examenesProgramados: 1, documentosFirmados: 1, afiliacionesCompletadas: 1, s400Activado: 1 }),
        ct('c7', 3, 'cancelado', { memoRecibido: 1 })
    ];
}

// -- La corrida ----------------------------------------------------------------
function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    const sel = A.sel || '';
    const selHtml = A.selHtml || '';
    const ct = A.ct || '';
    const ctHtml = A.ctHtml || '';
    const selCss = A.selCss || '';
    const home = A.home || '';
    const idx = A.idx || '';
    // Las columnas del tablero: las del HTML que carga la app y las del
    // fallback inline del JS (las dos copias tienen que decir lo mismo).
    const numsSel = columnasDelHtml(selHtml);
    const numsFallback = columnasDelHtml(sel);

    /* ══ 1 · EL REGISTRO ══ */
    ok('1) la vista nueva existe y exporta su clase',
        sel.indexOf('window.SeleccionComponent = SeleccionComponent;') >= 0);

    ok('2) hereda del componente de Contratacion (no copia el pipeline)',
        /class SeleccionComponent\s+extends\s+ContratacionComponent/.test(sel) &&
        sel.indexOf('class ContratacionComponent') < 0,
        'la clase base tiene que ser la de Contratacion');

    const posCt = idx.indexOf('modules/gestion-humana/contratacion/index.js');
    const posSel = idx.indexOf('modules/gestion-humana/seleccion/index.js');
    ok('3) index.html carga la vista DESPUES del padre (hereda de el)',
        posCt >= 0 && posSel > posCt,
        'contratacion=' + posCt + ' seleccion=' + posSel);

    ok('4) index.html carga el CSS de la vista nueva',
        idx.indexOf('modules/gestion-humana/seleccion/index.css') >= 0);

    /* ══ 2 · LOS ÁMBITOS NO SE CRUZAN ══ */
    let comps = null;
    try {
        comps = componentesEnVm(A);
    } catch (e) {
        ok('5-12) los componentes reales cargan', false, e.message);
    }
    const Sel = comps ? comps.window.SeleccionComponent : null;
    const Ct = comps ? comps.window.ContratacionComponent : null;

    if (Sel && Ct) {
        const selInst = new Sel(contenedorTablero(numsSel), 'EMPRESA DEMO', 'Selección y Contratación', 'Selección', function () { });
        const ctInst = new Ct(contenedorTablero(numsSel), 'EMPRESA DEMO', 'Selección y Contratación', 'Contratación', function () { });
        const lista = MUESTRA();
        const enSel = lista.filter(function (c) { return selInst._scopeFilter(c); });
        const enCt = lista.filter(function (c) { return ctInst._scopeFilter(c); });

        ok('5) la Seleccion toma SOLO las etapas 1 a 3 en proceso',
            enSel.length === 3 && enSel.every(function (c) { return c.pasoActual <= 3 && c.estado === 'en_proceso'; }),
            enSel.map(function (c) { return c.id + ':p' + c.pasoActual; }).join(','));

        ok('6) la contratacion toma las etapas 4 a 6 y los completados',
            enCt.length === 3 && enCt.every(function (c) { return c.estado === 'completado' || c.pasoActual >= 4; }),
            enCt.map(function (c) { return c.id + ':p' + c.pasoActual; }).join(','));

        ok('7) ningun proceso aparece en las dos vistas',
            enSel.every(function (c) { return enCt.indexOf(c) < 0; }) &&
            enCt.every(function (c) { return enSel.indexOf(c) < 0; }));

        ok('8) el cancelado no aparece en ninguna',
            enSel.every(function (c) { return c.id !== 'c7'; }) &&
            enCt.every(function (c) { return c.id !== 'c7'; }));

        /* ══ 3 · EL TABLERO ══ */
        const cont = contenedorTablero(numsSel);
        selInst.container = cont;
        selInst.contrataciones = enSel;
        selInst.sedesById = { 'sede-1': { id: 'sede-1', nombre: 'Sede Norte' } };
        selInst._renderEnProceso();

        // Si falta una columna, su cuerpo no existe: el check tiene que CAER,
        // no reventar con una excepcion.
        const html1 = cont.cuerpos[1] ? cont.cuerpos[1].innerHTML : '';
        const html2 = cont.cuerpos[2] ? cont.cuerpos[2].innerHTML : '';
        const html3 = cont.cuerpos[3] ? cont.cuerpos[3].innerHTML : '';
        ok('9) el tablero reparte los candidatos por etapa',
            html1.indexOf('data-id="c1"') >= 0 && html2.indexOf('data-id="c2"') >= 0 &&
            html3.indexOf('data-id="c3"') >= 0 && html2.indexOf('data-id="c1"') < 0,
            'col1=' + (html1.length) + ' col2=' + (html2.length) + ' col3=' + (html3.length));

        const cuenta = function (n) { return cont.cuentas[n] ? cont.cuentas[n].textContent : '(falta)'; };
        ok('10) cada columna cuenta sus candidatos',
            cuenta(1) === '(1)' && cuenta(2) === '(1)' && cuenta(3) === '(1)',
            [cuenta(1), cuenta(2), cuenta(3)].join(' '));

        ok('11) la tarjeta trae los datos del candidato',
            html1.indexOf('Ana Restrepo') >= 0 && html1.indexOf('Operaria') >= 0 &&
            html1.indexOf('Sede Norte') >= 0 && html1.indexOf('1010101') >= 0);

        ok('12) la tarjeta muestra el estado de las 3 etapas con su fecha',
            html1.indexOf('sel-step--done') >= 0 && html1.indexOf('sel-step--pending') >= 0 &&
            html1.indexOf('Memo') >= 0 && html1.indexOf('Contacto') >= 0 && html1.indexOf('Exámenes') >= 0 &&
            html1.indexOf('10/11/2026') >= 0);

        // El paso 3 (c3) tiene las 3 etapas hechas: las 3 deben salir como hechas.
        ok('13) una etapa hecha se ve con su fecha y una pendiente sin fecha',
            html3.indexOf('sel-step--done') >= 0 &&
            (html3.match(/sel-step--done/g) || []).length === 3 &&
            (html3.match(/sel-step--pending/g) || []).length === 0,
            'hechas=' + (html3.match(/sel-step--done/g) || []).length);

        // El click de la tarjeta abre el detalle (el modal de 6 pasos).
        // El cuerpo de la columna devuelve la tarjeta que la vista acaba de
        // pintar: el onclick que se le asigna tiene que pedir el detalle.
        let abierto = null;
        let cardFalso = null;
        selInst._openDetailModal = function (id) { abierto = id; };
        cont.cuerpos[1].querySelectorAll = function (sel) {
            if (sel !== '.sel-card') return [];
            cardFalso = {
                getAttribute: function (n) { return n === 'data-id' ? 'c1' : null; },
                onclick: null
            };
            return [cardFalso];
        };
        selInst._renderEnProceso();
        if (cardFalso && cardFalso.onclick) cardFalso.onclick();
        ok('14) la tarjeta abre el detalle del candidato', abierto === 'c1', 'abierto=' + abierto);

        /* ══ 4 · LOS KPIs DE LA SELECCIÓN ══ */
        const k = selInst._kpisSeleccion();
        ok('15) los KPIs cuentan el total y una por etapa',
            k.total === 3 && k.memo === 1 && k.contacto === 1 && k.examenes === 1,
            JSON.stringify(k));
    }

    /* ══ 5 · EL ALTA NACE EN LA SELECCIÓN ══ */
    ok('16) el boton de alta esta en la vista de Seleccion',
        selHtml.indexOf('id="ct-new-btn"') >= 0 && sel.indexOf('id="ct-new-btn"') >= 0);

    ok('17) el boton de alta YA NO esta en la vista de contratacion',
        ctHtml.indexOf('id="ct-new-btn"') < 0);

    ok('18) el mensaje de vacio de la contratacion ya no pide "Nueva Contratacion"',
        ct.indexOf('No hay procesos en curso') < 0);

    /* ══ 6 · EL HOME LA MONTA ══ */
    ok('19) el nav del modulo 1 tiene Seleccion entre Dashboard y Contratacion',
        /id: 'dashboard'[^\n]*\n\s*\{ id: 'seleccion'/.test(home) &&
        /id: 'seleccion'[^\n]*\n\s*\{ id: 'contratacion'/.test(home));

    ok('20) el perfil del modulo 2 NO tiene la vista de seleccion',
        /'Gestión del Personal':\s*\{\s*\n?\s*vistas:\s*\[[^\]]*'seleccion'/.test(home) === false);

    ok('21) el switch del home monta Seleccion',
        /case 'seleccion':\s*\n\s*this\._mountExistingView\(content, 'SeleccionComponent', 'Selección'\);/.test(home));

    ok('22) el area de seleccion esta en el grid de areas del home',
        /view: 'seleccion'/.test(home) && /title: 'Selección'/.test(home));

    ok('23) el modulo 1 declara la vista de seleccion en su perfil',
        /'Selección y Contratación':\s*\{\s*\n?\s*vistas:\s*\[[^\]]*'seleccion'/.test(home));

    /* ══ 7 · EL FIX DE LA SEDE ══ */
    ok('24) _loadSedes ya no traga el ReferenceError de `self`',
        /async _loadSedes\(\)\s*\{\s*\n\s*if \([^\n]*\)\s*return;\s*\n\s*var self = this;/.test(ct),
        'sin `var self` el nombre de la sede nunca se resolvia');

    /* ══ 8 · LA INTEGRIDAD ══ */
    ok('25) la vista nueva compila', compila(sel) && compila(ct));
    ok('26) la vista nueva tiene su HTML y su CSS', !!selHtml && !!selCss);
    const cjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/;
    ok('27) sin CJK, cirilico ni hangul en lo que se toco',
        !cjk.test(sel) && !cjk.test(selHtml) && !cjk.test(selCss) && !cjk.test(ct) && !cjk.test(home));
    ok('28) el EOL de los archivos nuevos es LF puro',
        eolDe(sel) === 'lf' && eolDe(selHtml) === 'lf' && eolDe(selCss) === 'lf' && eolDe(ct) === 'lf',
        eolDe(sel) + '/' + eolDe(selHtml) + '/' + eolDe(selCss) + '/' + eolDe(ct));
    ok('29) el HTML de la vista y su fallback inline declaran las 3 columnas',
        numsSel.join(',') === '1,2,3' && numsFallback.join(',') === '1,2,3',
        'html=' + numsSel.join(',') + ' fallback=' + numsFallback.join(','));

    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(c => !c.c).map(c => c.n + (c.e ? '  [' + c.e + ']' : ''))
    };
}

function compila(src) {
    try { new vm.Script(src); return true; } catch (e) { return false; }
}
function eolDe(txt) {
    if (!txt) return 'nada';
    const crlf = (txt.match(/\r\n/g) || []).length;
    const lf = (txt.match(/\n/g) || []).length;
    if (crlf === 0) return 'lf';
    if (crlf === lf) return 'crlf';
    return 'mixto';
}

// -- Las mordidas --------------------------------------------------------------
const MORDIDAS = [
    {
        nombre: 'la seleccion se queda con todo',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "  _scopeFilter(c) {\n    if (!c || c.estado !== 'en_proceso') return false;\n    return (c.pasoActual || 1) <= 3;\n  }",
                "  _scopeFilter(c) {\n    return true;\n  }");
        }
    },
    {
        nombre: 'la contratacion no filtra por etapa',
        muta: function (A) {
            A.ct = mutar(A.ct,
                "  _scopeFilter(c) {\n    if (!c) return false;\n    if (c.estado === 'completado') return true;\n    if (c.estado !== 'en_proceso') return false;\n    return (c.pasoActual || 1) >= 4;\n  }",
                "  _scopeFilter(c) {\n    return true;\n  }");
        }
    },
    {
        nombre: 'la columna de examenes desaparece',
        muta: function (A) {
            A.selHtml = mutar(A.selHtml,
                '    <div class="sel-col" data-sel-col="3">',
                '    <div class="sel-col" data-sel-col="4">');
            A.sel = mutar(A.sel,
                "        '<div class=\"sel-col\" data-sel-col=\"3\"><div class=\"sel-col__head\">' +",
                "        '<div class=\"sel-col\" data-sel-col=\"4\"><div class=\"sel-col__head\">' +");
        }
    },
    {
        nombre: 'la tarjeta no muestra las etapas',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "'<div class=\"sel-steps\">' + this._renderEtapas(c) + '</div>' +",
                "'<div class=\"sel-steps\"></div>' +");
        }
    },
    {
        nombre: 'el boton de alta vuelve a la contratacion',
        muta: function (A) {
            A.ctHtml = mutar(A.ctHtml,
                '    </div>\n  </div>\n\n  <div class="ct-block">\n    <h3 class="ct-block__title">EN PROCESO</h3>',
                '    </div>\n    <button id="ct-new-btn" class="ct-btn ct-btn--primary" type="button"><i class="fas fa-plus"></i> Nueva Contratación</button>\n  </div>\n\n  <div class="ct-block">\n    <h3 class="ct-block__title">EN PROCESO</h3>');
        }
    },
    {
        nombre: 'el boton de alta desaparece de la seleccion',
        muta: function (A) {
            A.selHtml = mutar(A.selHtml,
                '    <button id="ct-new-btn" class="ct-btn ct-btn--primary" type="button">\n      <i class="fas fa-plus"></i> Nueva Contratación\n    </button>\n',
                '');
        }
    },
    {
        nombre: 'el modulo 2 gana la vista de seleccion',
        muta: function (A) {
            A.home = mutar(A.home,
                "vistas: ['dashboard', 'personal', 'carpetas', 'vacaciones', 'permisos', 'comunicacion']",
                "vistas: ['dashboard', 'seleccion', 'personal', 'carpetas', 'vacaciones', 'permisos', 'comunicacion']");
        }
    },
    {
        nombre: 'el home no monta la vista',
        muta: function (A) {
            A.home = mutar(A.home,
                "      case 'seleccion':\n        this._mountExistingView(content, 'SeleccionComponent', 'Selección');\n        break;\n",
                '');
        }
    },
    {
        nombre: 'la vista copia la clase en vez de heredarla',
        muta: function (A) {
            A.sel = mutar(A.sel,
                'class SeleccionComponent extends ContratacionComponent {',
                'class SeleccionComponent {');
        }
    },
    {
        nombre: 'los KPIs no cuentan las etapas',
        muta: function (A) {
            A.sel = mutar(A.sel,
                '      if (porPaso[p] !== undefined) porPaso[p]++;',
                '      if (false) porPaso[p]++;');
        }
    },
    {
        nombre: 'la sede vuelve a quedar sin resolver',
        muta: function (A) {
            A.ct = mutar(A.ct,
                "    var self = this;\n    try {\n      var r = await window.electronAPI.ghListSedes({ companyName: this.companyName });",
                "    try {\n      var r = await window.electronAPI.ghListSedes({ companyName: this.companyName });");
        }
    },
    {
        nombre: 'la vista se carga antes que su padre',
        muta: function (A) {
            A.idx = mutar(A.idx,
                '  <script src="modules/gestion-humana/contratacion/index.js?v=GH-20261130-seleccion"></script>\n  <script src="modules/gestion-humana/seleccion/index.js?v=GH-20261130-seleccion"></script>\n',
                '  <script src="modules/gestion-humana/seleccion/index.js?v=GH-20261130-seleccion"></script>\n  <script src="modules/gestion-humana/contratacion/index.js?v=GH-20261130-seleccion"></script>\n');
        }
    }
];

// -- La corrida ----------------------------------------------------------------
console.log('── 1 · el codigo real ─────────────────────────────────────────────');
const res = correr(ORIGINAL);
res.checks.forEach(function (c) {
    console.log((c.c ? 'OK  ' : 'FAIL') + '  ' + c.n + (c.e ? '  [' + c.e + ']' : ''));
});
if (res.rojos.length) {
    console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
    res.rojos.forEach(function (r) { console.log('   [FAIL] ' + r); });
    process.exit(1);
}
console.log('   ' + res.total + '/' + res.total + ' checks OK');

console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
let mudas = 0;
MORDIDAS.forEach(function (m) {
    const A = Object.assign({}, ORIGINAL);
    let r;
    try {
        m.muta(A);
        r = correr(A);
    } catch (e) {
        if (String(e.message || '').indexOf('la mutacion no aplico') === 0) {
            // Ni siquiera muto: no esta probando nada.
            console.log('   [FALLA] la mordida NO MUERDE (ni siquiera muto): ' + m.nombre);
            mudas++;
            return;
        }
        console.log('   [OK  ] ' + m.nombre + ' → el test se cae con excepcion (' + e.message + ')');
        return;
    }
    if (r.rojos.length === 0) {
        console.log('   [FALLA] la mordida NO MUERDE: ' + m.nombre);
        mudas++;
    } else {
        console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
    }
});

console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
console.log('   ' + res.total + '/' + res.total + ' checks | ' + MORDIDAS.length + ' mordidas');
if (mudas > 0) {
    console.log('\n❌ ' + mudas + ' mordidas no muerden: el test no esta probando lo que dice');
    process.exit(1);
}
console.log('\n✅ La vista "Selección" quedó con las etapas 1 a 3 y "Contratación" con las 4 a 6:');
console.log('   · la selección es una SUBCLASE del pipeline: no hay copia');
console.log('   · el tablero tiene una columna por etapa, con el estado de cada una');
console.log('   · las columnas se leen del HTML real: si falta una, el test cae');
console.log('   · el alta del proceso nace en la selección (el memo es el paso 1)');
console.log('=======================================');
