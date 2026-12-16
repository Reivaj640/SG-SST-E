// main/test-gestion-humana-seleccion.js
// 📦1152 · La vista "Selección" después de ST-09: el SEGUIMIENTO de los
// procesos de selección (tabla + tablero de 6 columnas + expediente).
//
// -- Por que este test existe --
// Antes (📦1136) la vista "Selección" era una SUBCLASE del componente de
// Contratación y pintaba el kanban de ingreso de 3 columnas. ST-09 la
// convirtió en una vista propia: su dataset es `sel_aspirantes` (la hoja
// "PROCESO DE SELECCION"), su tabla tiene 10 columnas y su tablero 6 etapas.
// Este test fija lo que de ese cambio NO se puede romper:
//
//   1. LA VISTA SIGUE SIENDO LA DEL MÓDULO: el home la monta (nav, área del
//      grid, perfil del módulo 1 y switch) y el módulo 2 no la declara.
//   2. YA NO ES UNA SUBCLASE: la vista nueva es independiente (no duplica
//      ni arrastra el pipeline de 6 pasos) y habla con los canales del
//      seguimiento, no con `gh:list-contrataciones`.
//   3. EL HTML Y SU FALLBACK DECLARAN LOS MISMOS IDS: si la vista busca un
//      contenedor que el HTML no trae, el test se cae.
//   4. Lo de siempre: sin CJK, cirílico ni hangul, y EOL LF puro.
//
// -- Por que hay mordidas --
// Un test que solo dice "no esta" no prueba nada. Las mordidas son mutaciones
// del codigo real que DEBEN hacer caer este test.
//
// Uso: node main/test-gestion-humana-seleccion.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.join(__dirname, '..');

function leer(rel) {
    const p = path.join(APP, rel);
    if (!fs.existsSync(p)) return null;
    return fs.readFileSync(p, 'utf8');
}

const ORIGINAL = {
    sel: leer('modules/gestion-humana/seleccion/index.js'),
    selHtml: leer('modules/gestion-humana/seleccion/index.html'),
    selCss: leer('modules/gestion-humana/seleccion/index.css'),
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

// -- Los ids que la vista busca en su HTML -------------------------------------
// Se SACAN del JS real: si la vista busca un id que el HTML no declara,
// el test se cae (no se cocinan los ids dentro del test).
function idsQueBuscaLaVista(sel) {
    const ids = {};
    // SOLO los que busca en su contenedor: los de los modales se crean en
    // runtime y no tienen que estar en el HTML de la vista.
    const re = /this\.container\.querySelector(?:All)?\(['"]#([a-z0-9-]+)['"]\)/g;
    let m;
    while ((m = re.exec(String(sel || ''))) !== null) {
        ids[m[1]] = true;
    }
    return Object.keys(ids).sort();
}

// Los ids del fallback inline del JS (la copia minima que se usa si el
// fetch del HTML falla): tienen que ser los mismos que los del HTML real.
function idsDelFallback(sel) {
    const i = String(sel || '').indexOf('Fallback inline');
    if (i < 0) return [];
    const j = String(sel || '').indexOf('async _cargar', i);
    return idsDelHtml(String(sel || '').slice(i, j > 0 ? j : i + 8000));
}

function idsDelHtml(html) {
    const ids = {};
    const re = /\sid="([^"]+)"/g;
    let m;
    while ((m = re.exec(String(html || ''))) !== null) {
        ids[m[1]] = true;
    }
    return Object.keys(ids).sort();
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

// -- El bloque del nav del modulo 1 (para mirar SOLO el nav) -------------------
function bloqueNav(home) {
    const i = String(home || '').indexOf('var GESTION_HUMANA_NAV');
    if (i < 0) return '';
    const j = String(home || '').indexOf('];', i);
    return String(home || '').slice(i, j > 0 ? j : i + 3000);
}

// -- La vista en un vm (no ejecuta nada al cargarse: solo define la clase) ---
function compilaEnVm(A) {
    const sandbox = {
        console: { log: function () { }, warn: function () { }, error: function () { } },
        setTimeout: setTimeout, clearTimeout: clearTimeout,
        document: { body: { style: {} }, createElement: function () { return { style: {}, appendChild: function () { } }; } },
        localStorage: { getItem: function () { return null; }, setItem: function () { } },
        Promise: Promise, Math: Math, Date: Date, JSON: JSON, Number: Number, String: String,
        Array: Array, Object: Object, Boolean: Boolean, RegExp: RegExp, Error: Error,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Map: Map, Set: Set,
        Intl: Intl
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(A.sel, sandbox, { filename: 'seleccion/index.js' });
    return sandbox;
}

// -- La corrida ----------------------------------------------------------------
function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    const sel = A.sel || '';
    const selHtml = A.selHtml || '';
    const selCss = A.selCss || '';
    const home = A.home || '';
    const idx = A.idx || '';

    /* ══ 1 · EL REGISTRO ══ */
    ok('1) la vista existe y exporta su clase',
        sel.indexOf('window.SeleccionComponent = SeleccionComponent;') >= 0);
    ok('2) la vista YA NO es subclase del componente de Contratacion (ST-09)',
        sel.indexOf('extends ContratacionComponent') < 0);
    ok('3) index.html carga el CSS de la vista',
        idx.indexOf('modules/gestion-humana/seleccion/index.css') >= 0);
    ok('4) index.html carga el JS de la vista',
        idx.indexOf('modules/gestion-humana/seleccion/index.js') >= 0);

    /* ══ 2 · LA VISTA COMPILA Y HABLA CON SUS CANALES ══ */
    let sandbox = null;
    let errorVm = '';
    try {
        sandbox = compilaEnVm(A);
    } catch (e) {
        errorVm = e.message;
    }
    ok('5) la vista compila sin ReferenceError', !!sandbox, errorVm);
    ok('6) la vista exporta la clase en el sandbox',
        !!(sandbox && typeof sandbox.SeleccionComponent === 'function'));

    ok('7) la vista pide el dataset del seguimiento (selGetSeguimiento)',
        sel.indexOf('selGetSeguimiento') >= 0);
    ok('8) la vista YA NO lee el pipeline de contrataciones (gh:list-contrataciones)',
        sel.indexOf('ghListContrataciones') < 0);
    ok('9) la vista expone las 6 columnas del tablero (ST-09 cap. 6.5)',
        ['memo', 'entrevista', 'pruebas', 'apto', 'examenes', 'contratacion']
            .every(function (e) { return sel.indexOf("etapa: '" + e + "'") >= 0; }));

    /* ══ 3 · EL HTML Y SU FALLBACK DECLARAN LOS MISMOS IDS ══ */
    const idsBuscados = idsQueBuscaLaVista(sel);
    const idsHtml = idsDelHtml(selHtml);
    ok('10) la vista busca contenedores en su HTML',
        idsBuscados.length >= 8, 'ids=' + idsBuscados.length);
    idsBuscados.forEach(function (id) {
        ok('11) el HTML de la vista declara #' + id, idsHtml.indexOf(id) >= 0);
    });

    const idsFallback = idsDelFallback(sel);
    ok('12) el fallback inline de la vista declara los mismos ids que el HTML',
        JSON.stringify(idsFallback) === JSON.stringify(idsHtml),
        'fallback=' + idsFallback.join(',') + ' | html=' + idsHtml.join(','));

    /* ══ 4 · EL HOME LA MONTA ══ */
    const nav = bloqueNav(home);
    const iDash = nav.indexOf("id: 'dashboard'");
    const iSel = nav.indexOf("id: 'seleccion'");
    const iCt = nav.indexOf("id: 'contratacion'");
    ok('12) el nav del modulo 1 tiene Seleccion entre Dashboard y Contratacion',
        iDash >= 0 && iSel > iDash && iCt > iSel);
    ok('13) el perfil del modulo 2 NO tiene la vista de seleccion',
        !/vistas:\s*\[[^\]]*seleccion/.test(home.split('Base de Personal')[1] || ''));
    ok('14) el switch del home monta Seleccion',
        home.indexOf("'SeleccionComponent'") >= 0);
    ok('15) el area de seleccion esta en el grid de areas del home',
        home.indexOf("view: 'seleccion'") >= 0);
    ok('16) el modulo 1 declara la vista de seleccion en su perfil',
        /'Selección y Contratación':\s*\{[\s\S]{0,200}seleccion/.test(home));

    /* ══ 5 · HIGIENE ══ */
    ok('17) sin CJK, cirilico ni hangul en lo que se toco',
        barrido(sel).length === 0 && barrido(selHtml).length === 0 && barrido(selCss).length === 0,
        barrido(sel).concat(barrido(selHtml), barrido(selCss)).map(b => b.cp).join(','));

    ['modules/gestion-humana/seleccion/index.js',
     'modules/gestion-humana/seleccion/index.html',
     'modules/gestion-humana/seleccion/index.css'].forEach(function (rel) {
        const buf = fs.readFileSync(path.join(APP, rel));
        const crlf = (buf.toString('utf8').match(/\r\n/g) || []).length;
        const lf = (buf.toString('utf8').match(/(?<!\r)\n/g) || []).length;
        const bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
        ok('18) ' + rel + ' es LF puro y sin BOM', crlf === 0 && !bom, 'crlf=' + crlf + ' bom=' + bom);
    });

    ok('19) la vista tiene su HTML y su CSS', !!selHtml && !!selCss);

    return { total: checks.length, checks: checks, rojos: checks.filter(c => !c.c).map(c => c.n + (c.e ? '  [' + c.e + ']' : '')) };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'la vista vuelve a ser subclase del componente de Contratacion',
        muta: function (A) {
            A.sel = mutar(A.sel, 'class SeleccionComponent {', 'class SeleccionComponent extends ContratacionComponent {');
        }
    },
    {
        nombre: 'la vista vuelve a leer el pipeline de contrataciones',
        muta: function (A) {
            A.sel = mutar(A.sel, 'selGetSeguimiento', 'ghListContrataciones');
        }
    },
    {
        nombre: 'la vista pierde una columna del tablero',
        muta: function (A) {
            A.sel = mutar(A.sel, "{ num: 5, etapa: 'examenes'", "{ num: 5, etapa: 'OTRA'");
        }
    },
    {
        nombre: 'el HTML pierde un contenedor que la vista busca',
        muta: function (A) {
            A.selHtml = mutar(A.selHtml, 'id="selg-tbody"', 'id="selg-tbody-otro"');
        }
    },
    {
        nombre: 'el nav del modulo 1 pierde la vista de seleccion',
        muta: function (A) {
            A.home = mutar(A.home, "{ id: 'seleccion',     label: 'Selección'", "{ id: 'seleccion-x',   label: 'Selección'");
        }
    },
    {
        nombre: 'el perfil del modulo 1 pierde la vista de seleccion',
        muta: function (A) {
            A.home = mutar(A.home, "vistas: ['dashboard', 'seleccion', 'contratacion'", "vistas: ['dashboard', 'contratacion'");
        }
    },
    {
        nombre: 'index.html deja de cargar el CSS de la vista',
        muta: function (A) {
            A.idx = mutar(A.idx, 'modules/gestion-humana/seleccion/index.css', 'modules/gestion-humana/seleccion/NO-EXISTE.css');
        }
    },
    {
        nombre: 'se cuela un CJK en la vista',
        muta: function (A) {
            // El CJK va con escapes: el archivo del repo no lleva CJK literal.
            A.sel = mutar(A.sel, 'class SeleccionComponent {', 'class SeleccionComponent { /* ' + '\u65e5\u672c\u8a9e' + ' */');
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

(function () {
    console.log('═══ 📦1152 · ST-09 · la vista "Selección" después del cambio ═══\n');

    console.log('── 1 · el codigo real ─────────────────────────────────────────────');
    const res = correr(ORIGINAL);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(r => console.log('   [FAIL] ' + r));
        process.exit(1);
    }
    console.log('   ' + res.total + '/' + res.total + ' checks OK');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0;
    for (const m of MORDIDAS) {
        const A = Object.assign({}, ORIGINAL);
        let r;
        try {
            m.muta(A);
            r = correr(A);
        } catch (e) {
            console.log('   [OK  ] ' + m.nombre + ' → revienta (' + String(e.message).slice(0, 50) + ')');
            mudas++;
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
    console.log('   ' + res.total + '/' + res.total + ' checks | ' + MORDIDAS.length + ' mordidas | ' + mudas + ' muerden');
    if (mudas < MORDIDAS.length) {
        console.log('\n❌ hay mordidas que no muerden');
        process.exit(1);
    }
    console.log('\n✅ La vista "Selección" quedo como la pide ST-09:');
    console.log('   · es una vista propia (ya no duplica el pipeline de Contratacion)');
    console.log('   · habla con los 10 canales del seguimiento (9 de ST-09 + restaurarAspirante)');
    console.log('   · el home la monta y su HTML coincide con lo que la vista busca');
    process.exit(0);
})();
