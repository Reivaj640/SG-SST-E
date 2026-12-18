// main/test-gestion-humana-contratacion-presentacion-1228.js
// 📦1228 · CONTRATACIÓN: la presentación habla el idioma de Selección.
//
// -- Por que este test existe --
// El owner (18-dic-2026) puso las dos pantallas lado a lado (la pestaña
// "Selección" con su expediente y la pestaña "Contratación" con su modal) y
// pidió: "modernizar la presentación así como ya lo tenemos en selección".
// La imagen es la especificación: las dos pestañas viven en la MISMA
// pantalla ("Selección y Contratación"), así que tienen que verse como
// parte del mismo sistema.
//
// Y hay una regla del repo detrás (PROMPT.md §4): el sistema visual tiene
// TRES islas de paleta y la isla 1 (los tokens --kair-*) es la del shell.
// La vista de Contratación escribía sus colores a mano (la paleta vieja),
// así que el modo oscuro no la alcanzaba y la pantalla se veía distinta de
// su hermana.
//
// Este test fija:
//   1. La tarjeta del proceso es la de Selección (avatar, puntos, chips).
//   2. El detalle es un EXPEDIENTE (cabecera + avance + contacto + línea de
//      tiempo), no una lista de cajas.
//   3. Los 6 pasos son una línea de tiempo y cada uno dice su estado.
//   4. Los estados vacíos dicen qué hacer (no son cajas con un guion).
//   5. El CSS de la vista usa SOLO tokens de la isla 1.
//   6. La base compartida con la vista de Selección (.ct-modal*, .ct-btn*,
//      .ct-field*) NO se tocó: es la de los modales del módulo.
//   7. Los tres activos de la vista llevan el mismo sello.
//   8. La tarjeta se abre con el teclado.
//
// -- Por que hay mordidas --
// Las mordidas son mutaciones del codigo real que tienen que hacer caer el
// test; si no muerden, el test no prueba lo que dice.
//
// Uso: node main/test-gestion-humana-contratacion-presentacion-1228.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');

const APP = path.join(__dirname, '..');
const LOG_REAL = console.log;

function leer(rel) {
    return fs.readFileSync(path.join(APP, rel), 'utf8');
}

const ORIGINAL = {
    ct: leer('modules/gestion-humana/contratacion/index.js'),
    css: leer('modules/gestion-humana/contratacion/index.css'),
    html: leer('modules/gestion-humana/contratacion/index.html'),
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

// El cuerpo de una regla del CSS (la que empieza con el selector dado).
function bloque(css, sel) {
    const i = css.indexOf('\n' + sel + ' {');
    if (i < 0) return '';
    const j = css.indexOf('}', i);
    if (j < 0) return '';
    return css.slice(i, j);
}

const HEX = /#[0-9a-fA-F]{3,8}\b/;
const PROHIBIDO = /[\u0400-\u04FF\u3000-\u303F\u4E00-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/;

// -- La muestra: un proceso en el paso 1 y otro con pasos hechos ------
function MUESTRA(extra) {
    return Object.assign({
        id: 'ct-1', nombres: 'Prueba', apellidos: '', cedula: '987654321',
        telefono: '3212165383', correo: '321@live.com', cargo: 'RH',
        fechaIngreso: '2026-12-17T12:00:00.000Z', sedeId: null,
        empresaUsuaria: null, salario: null, pasoActual: 1, estado: 'en_proceso',
        memoRecibido: 0, contactoRealizado: 0, examenesProgramados: 0,
        documentosFirmados: 0, afiliacionesCompletadas: 0, s400Activado: 0
    }, extra || {});
}

// -- Montar el componente real en un DOM de verdad ---------------------
function montar(A) {
    const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>',
        { url: 'http://localhost/' });
    const win = dom.window;
    win.electronAPI = {
        ghListarSoportesContratacion: async function () { return { success: true, data: { soportes: [] } }; },
        ghListDocumentos: async function () { return { success: true, data: { documentos: [] } }; }
    };
    const sandbox = {
        console: { log: function () { }, warn: function () { }, error: function () { } },
        setTimeout: setTimeout, clearTimeout: clearTimeout,
        document: win.document,
        CustomEvent: win.CustomEvent, Event: win.Event,
        Promise: Promise, Math: Math, Date: Date, JSON: JSON, Number: Number, String: String,
        Array: Array, Object: Object, Boolean: Boolean, RegExp: RegExp, Error: Error,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Intl: Intl,
        Map: Map, Set: Set
    };
    sandbox.window = win;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(A.ct, sandbox, { filename: 'contratacion/index.js' });
    const cont = win.document.getElementById('app');
    const inst = new sandbox.window.ContratacionComponent(cont, 'EMPRESA DEMO',
        'Selección y Contratación', 'Contratación', function () { });
    inst.contrataciones = [MUESTRA()];
    return { inst: inst, win: win };
}

// ═══════════════════════════════════════════════════════════════════
// EL CORREDOR
// ═══════════════════════════════════════════════════════════════════
async function correr(A) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    const v = montar(A);
    const inst = v.inst;
    const win = v.win;
    const c = MUESTRA();

    /* ══ 1 · LA TARJETA: LA DE SELECCIÓN ══ */
    const card = inst._renderEnProcesoCard(c);
    ok('1) la tarjeta es la de seleccion (la misma clase)',
        card.indexOf('selg-tarjeta"') >= 0, card.slice(0, 90));
    ok('2) la tarjeta lleva el avatar con iniciales (sin color al azar)',
        card.indexOf('selg-av') >= 0 && card.indexOf('_avatarColor') < 0);
    ok('3) la tarjeta lleva el avance en puntos (no una barra con porcentaje)',
        card.indexOf('selg-dots') >= 0 && card.indexOf('selg-dot--') >= 0 &&
        card.indexOf('ct-card__progress-bar') < 0 && card.indexOf('%') < 0);
    ok('4) la tarjeta lleva los datos en chips',
        card.indexOf('selg-mchip') >= 0 && card.indexOf('ct-card__field-label') < 0);
    ok('5) la tarjeta dice el paso actual',
        card.indexOf('Paso actual:') >= 0 && card.indexOf('Memo / Correo') >= 0);
    ok('6) la tarjeta se abre con el teclado (role + tabindex)',
        card.indexOf('role="button"') >= 0 && card.indexOf('tabindex="0"') >= 0);
    ok('7) la tarjeta NO es un <button> (lleva enlaces tel/mailto dentro)',
        card.indexOf('<button') < 0 && card.indexOf('<a href="tel:') >= 0);

    /* ══ 2 · LOS DATOS: LA IDENTIDAD SE VE ══ */
    ok('8) la tarjeta muestra la C.C.',
        card.indexOf('C.C. 987654321') >= 0, card.slice(0, 120));
    ok('9) la tarjeta muestra el correo',
        card.indexOf('mailto:321@live.com') >= 0);
    ok('10) la tarjeta muestra el telefono y el ingreso',
        card.indexOf('tel:3212165383') >= 0 && card.indexOf('Ingreso ') >= 0);

    /* ══ 3 · LOS PUNTOS DEL AVANCE ══ */
    const puntos = inst._puntosContratacion(c);
    ok('11) el avance son 6 puntos',
        (puntos.match(/selg-dot--/g) || []).length === 6,
        (puntos.match(/selg-dot--/g) || []).length + ' puntos');
    ok('12) el avance dice en que paso va el proceso',
        puntos.indexOf('Paso 1 de 6') >= 0 && puntos.indexOf('Memo / Correo') >= 0);
    const puntos2 = inst._puntosContratacion(MUESTRA({
        memoRecibido: 1, contactoRealizado: 1, pasoActual: 3
    }));
    ok('13) el avance distingue lo hecho del paso actual',
        puntos2.indexOf('selg-dot--done') >= 0 && puntos2.indexOf('selg-dot--cur') >= 0 &&
        puntos2.indexOf('selg-dot--todo') >= 0);

    /* ══ 4 · EL DETALLE: UN EXPEDIENTE ══ */
    await inst._openDetailModal(c.id);
    const exp = win.document.getElementById('ct-detail-backdrop');
    ok('14) el detalle se abre como expediente',
        !!exp && exp.className.indexOf('selg-exp') >= 0,
        exp ? exp.className : 'no abrio');
    const texto = exp ? String(exp.textContent) : '';
    const html = exp ? exp.innerHTML : '';
    ok('15) el expediente tiene cabecera, avance, contacto y linea de tiempo',
        html.indexOf('selg-det__head') >= 0 && html.indexOf('selg-det__avance') >= 0 &&
        html.indexOf('selg-contact') >= 0 && html.indexOf('selg-tl') >= 0);
    ok('16) el expediente ya NO es el modal viejo',
        html.indexOf('ct-modal-backdrop') < 0 && html.indexOf('ct-modal__head') < 0);
    ok('17) el expediente tiene los 6 pasos en la linea de tiempo',
        (html.match(/selg-tl__item/g) || []).length === 6,
        (html.match(/selg-tl__item/g) || []).length + ' pasos');
    ok('18) cada paso dice su estado',
        html.indexOf('selg-tl__dot--cur') >= 0 && html.indexOf('selg-tl__dot--todo') >= 0);
    ok('19) el expediente muestra la identidad y el avance',
        texto.indexOf('C.C. 987654321') >= 0 && texto.indexOf('321@live.com') >= 0 &&
        texto.indexOf('Paso 1 de 6') >= 0);
    ok('20) el expediente tiene sus acciones',
        html.indexOf('selg-actions') >= 0 && html.indexOf('Cancelar Contratación') >= 0 &&
        html.indexOf('data-action="close"') >= 0);

    /* ══ 5 · LOS ESTADOS VACÍOS DICEN QUÉ HACER ══ */
    const vacio = inst._renderEnProceso.call(Object.assign(inst, { contrataciones: [] }), MUESTRA);
    const grid = win.document.createElement('div');
    grid.id = 'ct-en-proceso';
    win.document.body.appendChild(grid);
    inst.container = win.document.getElementById('app');
    const contReal = win.document.getElementById('app');
    contReal.innerHTML = '<div id="ct-en-proceso"></div>';
    inst._renderEnProceso();
    const txtVacio = String(contReal.querySelector('#ct-en-proceso').textContent);
    ok('21) el estado vacio dice de donde sale el proceso',
        txtVacio.indexOf('Todav') >= 0 && txtVacio.indexOf('Selecci') >= 0, txtVacio.slice(0, 90));
    ok('22) el estado vacio ofrece el siguiente paso (una contratacion nueva)',
        contReal.querySelector('#ct-en-proceso').innerHTML.indexOf('Nueva Contrataci') >= 0);

    /* ══ 6 · EL CSS: LA ISLA 1 (SOLO TOKENS) ══ */
    const reglasNuevas = [
        '.ct-card', '.ct-card__paso-actual', '.ct-card-row', '.ct-vacio',
        '.ct-periodo-vacio', '.ct-step__title', '.ct-soporte', '.ct-firma-doc',
        '.ct-completados-stat', '.ct-completados-count'
    ];
    let conColor = '';
    for (const sel of reglasNuevas) {
        const b = bloque(A.css, sel);
        if (b && HEX.test(b)) conColor += sel + ' ';
    }
    ok('23) el CSS de la vista usa solo tokens (sin colores a mano)',
        conColor === '', conColor);
    ok('24) el fondo de la vista es el token del canvas',
        bloque(A.css, '.ct-wrapper').indexOf('var(--kair-canvas)') >= 0);

    /* ══ 7 · LA BASE COMPARTIDA CON SELECCIÓN NO SE TOCÓ ══ */
    ok('25) la base de los modales (.ct-modal) sigue como estaba',
        bloque(A.css, '.ct-modal').indexOf('max-width: 720px') >= 0);
    ok('26) el boton de la vista (.ct-btn--primary) sigue como estaba',
        bloque(A.css, '.ct-btn--primary').indexOf('#174ea6') >= 0);
    ok('27) el campo del formulario (.ct-field) sigue como estaba',
        bloque(A.css, '.ct-field label').indexOf('#5a6378') >= 0);
    ok('28) el modo oscuro de la base compartida sigue',
        A.css.indexOf('[data-theme="dark"] .ct-modal') >= 0 &&
        A.css.indexOf('[data-theme="dark"] .ct-field input') >= 0);

    /* ══ 8 · EL SELLO DE LOS TRES ACTIVOS ══ */
    ok('29) el index.html carga el CSS y el JS de la vista con el mismo sello',
        /contratacion\/index\.css\?v=GH-20261218-ct1228/.test(A.shell) &&
        /contratacion\/index\.js\?v=GH-20261218-ct1228/.test(A.shell));
    ok('30) la vista pide su HTML con el mismo sello',
        A.ct.indexOf('contratacion/index.html?v=GH-20261218-ct1228') >= 0);

    /* ══ 9 · LA INTEGRIDAD ══ */
    ok('31) sin CJK, cirilico ni hangul en lo que se toco',
        !PROHIBIDO.test(A.ct) && !PROHIBIDO.test(A.css));
    ok('32) el EOL de lo que se toco es LF puro',
        A.ct.indexOf('\r\n') < 0 && A.css.indexOf('\r\n') < 0);

    return {
        checks: checks,
        total: checks.length,
        rojos: checks.filter(function (c) { return !c.c; }).map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
    };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════
const MORDIDAS = [
    {
        nombre: 'la tarjeta vuelve al markup viejo',
        muta: function (A) {
            A.ct = mutar(A.ct, 'ct-card ct-card--en_proceso selg-tarjeta', 'ct-card ct-card--en_proceso');
        }
    },
    {
        nombre: 'la tarjeta pierde los chips de datos',
        muta: function (A) {
            A.ct = mutar(A.ct, "this._contactoChips(c) + '</span>' +", "'</span>' +");
        }
    },
    {
        nombre: 'el detalle vuelve al modal viejo',
        muta: function (A) {
            A.ct = mutar(A.ct,
                "'<div class=\"selg-exp\" id=\"ct-detail-backdrop\" role=\"dialog\"",
                "'<div class=\"ct-modal-backdrop\" id=\"ct-detail-backdrop\" role=\"dialog\"");
        }
    },
    {
        nombre: 'los pasos dejan de ser una linea de tiempo',
        muta: function (A) {
            A.ct = mutar(A.ct, "' selg-tl__item\" data-paso=\"'", "\" data-paso=\"");
        }
    },
    {
        nombre: 'el estado vacio no dice que hacer',
        muta: function (A) {
            // El ancla es la del boton: el texto del titulo esta en DOS
            // lugares (el estado vacio y el que queda al cancelar el ultimo).
            // Se quita la etiqueta COMPLETA (el boton y su texto).
            A.ct = mutar(A.ct,
                "'Nueva Contrataci\u00f3n</button></div>' +",
                "'</div>' +");
        }
    },
    {
        nombre: 'el CSS vuelve a escribir un color a mano',
        muta: function (A) {
            A.css = mutar(A.css,
                'background: var(--kair-blue-soft);\n  color: var(--kair-blue-text);\n  font-size: 11.5px;',
                'background: #e8f0fe;\n  color: #174ea6;\n  font-size: 11.5px;');
        }
    },
    {
        nombre: 'la base compartida con Seleccion se toca',
        muta: function (A) {
            A.css = mutar(A.css, 'max-width: 720px;', 'max-width: 900px;');
        }
    },
    {
        nombre: 'la tarjeta deja de abrirse con el teclado',
        muta: function (A) {
            A.ct = mutar(A.ct,
                'ct-card ct-card--en_proceso selg-tarjeta" role="button" tabindex="0" data-id="',
                'ct-card ct-card--en_proceso selg-tarjeta" data-id="');
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// EL CORREDOR
// ═══════════════════════════════════════════════════════════════════
(async function () {
    console.log('═══ 📦1228 · Contratación: la presentación habla el idioma de Selección ═══\n');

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
            ct: ORIGINAL.ct, css: ORIGINAL.css, html: ORIGINAL.html, shell: ORIGINAL.shell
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
    console.log('\n✅ La vista de Contratación se ve como la de Selección:\n' +
        '   · la tarjeta y el detalle usan los mismos chips, puntos y timeline\n' +
        '   · el detalle es un expediente (cabecera, avance, contacto, pasos)\n' +
        '   · los estados vacíos dicen qué hacer\n' +
        '   · el CSS usa solo los tokens del sistema (el modo oscuro la alcanza)\n' +
        '   · la base compartida con la otra pestaña no se tocó\n');
})();
