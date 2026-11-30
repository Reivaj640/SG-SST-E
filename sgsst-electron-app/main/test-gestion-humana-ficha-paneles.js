// test-gestion-humana-ficha-paneles.js
// 📦1141 · Los `hidden` que NO esconden: la ficha del trabajador (Base de
// Personal) apilaba sus 3 paneles y el menu de Sede quedaba abierto.
//
// -- Por que este test existe --
// El `[hidden]` del navegador es ESTILO DE AGENTE: una clase de autor que
// define `display` lo sobrepasa. En el CSS de Base de Personal, las clases
// que se esconden con `hidden` tenian `display: grid` / `display: flex` y no
// tenian su regla `[hidden] { display: none }`. El resultado (medido en el
// navegador, no supuesto):
//   · el modal de la ficha showed los 3 paneles a la vez (Informacion
//     Personal, Datos Laborales y Afiliaciones);
//   · el menu de Sede aparecia ABIERTO encima de la tabla, sin hacer clic;
//   · en el modo ver se veia el nombre CON sus inputs y los 3 botones
//     (Editar, Cancelar y Guardar) a la vez.
//
// Lo que este test fija:
//   1. Cada elemento que se esconde con `hidden` y tiene `display` de autor
//      tiene su regla `[hidden] { display: none; }`.
//   2. El BARRIDO: ninguna clase del modulo puede volver a quedar sin esa
//      regla (asi el bug no regresa cuando se toca el CSS).
//   3. El JS esconde con el ATRIBUTO `hidden` (no con style.display).
//   4. El sello del CSS sube.
//
// -- Por que hay mordidas --
// Un test que solo dice "no esta" no prueba nada. Las mordidas son mutaciones
// del codigo real que DEBEN hacer caer este test.
//
// Uso: node main/test-gestion-humana-ficha-paneles.js

'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..');

function leer(rel) {
    const p = path.join(APP, rel);
    if (!fs.existsSync(p)) return null;
    return fs.readFileSync(p, 'utf8');
}

const ORIGINAL = {
    css: leer('modules/gestion-humana/base-personal/index.css'),
    js: leer('modules/gestion-humana/base-personal/index.js'),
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

function crlfDe(txt) {
    return (String(txt).match(/\r\n/g) || []).length;
}

// -- El BARRIDO: que clases tienen display de autor --------------------------
function clasesConDisplay(css) {
    const set = new Set();
    const re = /([^{}]+)\{([^{}]*)\}/g;
    let m;
    while ((m = re.exec(css))) {
        if (!/display\s*:/.test(m[2])) continue;
        m[1].split(',').forEach(function (s) {
            s = s.trim();
            if (!s) return;
            if (s.charAt(0) === '@') return;             // media query
            if (/\s/.test(s)) return;                     // descendiente: el display es del hijo
            if (s.indexOf('[data-theme') >= 0) return;   // el tema no define display
            const mm = s.match(/\.([A-Za-z0-9_-]+)/);
            if (mm) set.add(mm[1]);
        });
    }
    return set;
}

// -- Que clases se esconden con `hidden` (en el MISMO tag) -------------------
function clasesEscondidas(js) {
    const set = new Set();
    const tags = String(js).match(/<[a-zA-Z][^>]{0,600}>/g) || [];
    tags.forEach(function (t) {
        if (t.indexOf('hidden') < 0) return;
        const cr = t.match(/class="([^"]+)"/);
        if (!cr) return;
        cr[1].split(/\s+/).forEach(function (c) { if (c) set.add(c); });
    });
    return set;
}

// -- La corrida ----------------------------------------------------------------
function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    const css = A.css || '';
    const js = A.js || '';
    const idx = A.idx || '';

    /* ══ 1 · LAS REGLAS DEL FIX ══ */
    const REGLAS = [
        '.bp-detail-grid[hidden] { display: none; }',
        '.bp-sede-dropdown__menu[hidden] { display: none; }',
        '.bp-detail-header__name[hidden] { display: none; }',
        '.bp-detail-header__actions[hidden] { display: none; }'
    ];
    REGLAS.forEach(function (r, i) {
        const tiene = css.indexOf(r) >= 0;
        ok('1-' + (i + 1) + ') la regla ' + r.split('[')[0] + '[hidden] existe',
            tiene, tiene ? '' : 'falta: ' + r);
    });

    /* ══ 2 · EL BARRIDO: ninguna clase se queda sin su regla ══ */
    const conDisplay = clasesConDisplay(css);
    const escondidas = clasesEscondidas(js);
    const pendientes = [];
    escondidas.forEach(function (c) {
        if (!conDisplay.has(c)) return;                       // sin display de autor: el hidden la esconde
        if (css.indexOf('.' + c + '[hidden]') < 0) pendientes.push(c);
    });
    ok('2) NINGUNA clase que se esconde con hidden y tiene display de autor se queda sin su regla [hidden]',
        pendientes.length === 0,
        pendientes.length ? ('sin regla: ' + pendientes.join(', ')) : ('clases con display: ' + conDisplay.size));

    /* ══ 3 · EL JS ESCONDE CON EL ATRIBUTO hidden ══ */
    ok('3) el JS esconde los paneles con el atributo hidden',
        /\[data-panel\]'\)\.forEach\(function \(p\) \{ p\.hidden = true; \}\)/.test(js) &&
        /panel\.hidden = false/.test(js),
        'el JS tiene que usar p.hidden, no style.display');
    ok('4) el JS NO esconde los paneles con style.display',
        !/style\.display\s*=\s*'none'/.test(js.replace(/\/\*[\s\S]*?\*\//g, '')),
        'style.display no gana contra el display de autor');

    /* ══ 5 · LOS 3 PANELES DEL MODAL ══ */
    ok('5) el modal genera los 3 paneles (personal, laboral, afiliaciones)',
        /data-panel="personal"/.test(js) &&
        /data-panel="laboral" hidden/.test(js) &&
        /data-panel="afiliaciones" hidden/.test(js));

    /* ══ 6 · EL SELLO DEL CSS ══ */
    ok('6) el index.html carga el CSS con el sello nuevo',
        /base-personal\/index\.css\?v=GH-20261130-ficha-tabs/.test(idx));

    /* ══ 7 · LA INTEGRIDAD ══ */
    const cjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/;
    ok('7) sin CJK, cirilico ni hangul en lo que se toco',
        !cjk.test(css) && !cjk.test(js));
    ok('8) el CSS no metio lineas CRLF (los 10 CRLF son los de siempre)',
        crlfDe(css) === 10, 'CRLF: ' + crlfDe(css));

    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(function (c2) { return !c2.c; }).map(function (c2) { return c2.n + (c2.e ? '  [' + c2.e + ']' : ''); })
    };
}

// -- Las mordidas --------------------------------------------------------------
const MORDIDAS = [
    {
        nombre: 'los paneles de la ficha se apilan otra vez',
        muta: function (A) {
            A.css = mutar(A.css,
                '.bp-detail-grid[hidden] { display: none; }',
                '.bp-detail-grid[hidden] { display: grid; }');
        }
    },
    {
        nombre: 'el menu de Sede queda abierto',
        muta: function (A) {
            A.css = mutar(A.css,
                '.bp-sede-dropdown__menu[hidden] { display: none; }',
                '.bp-sede-dropdown__menu[hidden] { display: flex; }');
        }
    },
    {
        nombre: 'la regla del nombre deja de aplicar al [hidden]',
        muta: function (A) {
            A.css = mutar(A.css,
                '.bp-detail-header__name[hidden] { display: none; }',
                '.bp-detail-header__name[data-edit][hidden] { display: none; }');
        }
    },
    {
        nombre: 'los botones del header salen los 3 a la vez',
        muta: function (A) {
            A.css = mutar(A.css,
                '.bp-detail-header__actions[hidden] { display: none; }',
                '.bp-detail-header__actions { display: none; }');
        }
    },
    {
        nombre: 'el JS esconde los paneles con style.display',
        muta: function (A) {
            A.js = mutar(A.js,
                "modal.querySelectorAll('[data-panel]').forEach(function (p) { p.hidden = true; });",
                "modal.querySelectorAll('[data-panel]').forEach(function (p) { p.style.display = 'none'; });");
        }
    },
    {
        nombre: 'el sello del CSS no sube',
        muta: function (A) {
            A.idx = mutar(A.idx,
                'base-personal/index.css?v=GH-20261130-ficha-tabs',
                'base-personal/index.css?v=GH-20261130-afil-docs');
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
    let r = null, err = null;
    try {
        m.muta(A);
        r = correr(A);
    } catch (e) {
        err = e;
    }
    if (err) {
        if (String(err.message || '').indexOf('la mutacion no aplico') === 0) {
            console.log('   [FALLA] la mordida NO MUERDE (ni siquiera muto): ' + m.nombre);
            mudas++;
        } else {
            console.log('   [OK  ] ' + m.nombre + ' → el test se cae con excepcion (' + err.message + ')');
        }
        return;
    }
    if (!r || r.rojos.length === 0) {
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
console.log('\n✅ La ficha del trabajador se muestra como debe:');
console.log('   · un panel a la vez (los otros 5, escondidos)');
console.log('   · el menu de Sede cerrado hasta que se abre');
console.log('   · el modo ver sin inputs y el modo edicion sin el boton Editar');
console.log('=======================================');
