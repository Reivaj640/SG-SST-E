// main/test-cap-home-bloques-1198.js
// 📦1198 · El home de Capacitaciones con la misma visual de cards del home de
// Presupuesto y del home de Plan de Trabajo (📦1196).
//
// -- Por que este test existe --
// El owner pidio replicar en Capacitaciones el patron "card sobre card" que ya
// tienen Presupuesto y Plan de Trabajo: bloques con marco (.kair-block), con el
// encabezado AFUERA y el panel DENTRO, la tarjeta oscura con flecha y una
// rejilla de herramientas.
//
// Lo que este test fija:
//   · Las DOS secciones del portal usan el bloque con marco y el marco NO se
//     duplica en cap-home.css: se hereda de shared/kair-components.css (lo
//     carga index.html globalmente).
//   · Las tarjetas grandes llevan la flecha y el relleno derecho que le deja el
//     sitio; la flecha se VE en claro y en oscuro (WCAG 1.4.11).
//   · Las cuatro herramientas conservan sus manejadores y viven en el panel.
//   · NINGUNA regla de tarjeta queda sin scope: este fragmento se inyecta en el
//     documento principal (no es iframe), asi que `.action-card` suelto se
//     filtraria a las demas vistas (misma fuga de 📦759, 📦766 y 📦810).
//
// Uso: node main/test-cap-home-bloques-1198.js

'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');

let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }

const ORIGINAL = {
    homeHtml: leer('modules/recursos/capacitaciones/cap-home.html'),
    css: leer('modules/recursos/capacitaciones/cap-home.css'),
    portal: leer('modules/recursos/capacitaciones/capacitaciones-portal-logic.js'),
    idx: leer('index.html'),
    componentes: leer('shared/kair-components.css')
};

// ── Mutar sin String.replace con $ (trampa del PROMPT.md) ────────────────
function mutar(texto, antes, despues) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' + String(antes).slice(0, 70));
    }
    return partes.join(despues);
}

/** El valor de una propiedad en una regla CSS, por selector exacto. */
function valorDe(css, sel, prop) {
    const esc = function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    const m = css.match(new RegExp('(?:^|[}\\n])\\s*' + esc(sel) + '\\s*\\{([^}]*)\\}'));
    if (!m) return null;
    const pm = m[1].match(new RegExp('(?:^|;)\\s*' + esc(prop) + '\\s*:\\s*([^;]+)'));
    return pm ? pm[1].replace(/\s+/g, ' ').trim() : null;
}

/** CSS sin comentarios: un check no se puede satisfacer con la nota de al lado. */
function sinComentarios(css) {
    return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** La razon de contraste de WCAG entre dos colores hex. */
function contraste(hex1, hex2) {
    const lum = function (hex) {
        const c = hex.replace('#', '');
        const v = [0, 1, 2].map(function (i) {
            const x = parseInt(c.substr(i * 2, 2), 16) / 255;
            return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    };
    const la = lum(hex1), lb = lum(hex2);
    const hi = Math.max(la, lb), lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
}

/** El EOL de un texto (LF, CRLF o MIXTO). */
function eolDe(texto) {
    const crlf = (texto.match(/\r\n/g) || []).length;
    const lf = (texto.match(/(?<!\r)\n/g) || []).length;
    if (crlf > 0 && lf > 0) return 'MIXTO';
    return crlf > 0 ? 'CRLF' : 'LF';
}

/** Los caracteres prohibidos (CJK, cirilico, hangul). */
function barrido(texto) {
    const malos = [];
    const re = /[\u3000-\u303F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uAC00-\uD7AF\u1100-\u11FF\u0400-\u04FF\u3130-\u318F]/g;
    let m = re.exec(texto);
    while (m !== null) {
        malos.push(m[0]);
        m = re.exec(texto);
    }
    return malos;
}

const SELLO = 'CAP-20261211-v1-bloques';

// ═════════════════════════════════════════════════════════════════════════
// LA EVALUACION
// ═════════════════════════════════════════════════════════════════════════
function evaluar(F) {
    const rojos = [];
    let total = 0;
    const ok = function (nombre, cond, detalle) {
        total++;
        if (!cond) rojos.push(nombre + (detalle ? ' → ' + detalle : ''));
    };

    const estilo = sinComentarios(F.css);
    let D = null;
    if (JSDOM) {
        try {
            D = new JSDOM(F.homeHtml, { runScripts: 'outside-only', url: 'http://localhost/' });
        } catch (e) { D = null; }
    }
    const qa = function (sel) { return D ? Array.prototype.slice.call(D.window.document.querySelectorAll(sel)) : []; };

    // ── 1 · las dos secciones usan el bloque con marco ────────────────────
    const bloques = qa('.kair-block');
    ok('1) el portal tiene los dos bloques con marco',
        bloques.length === 2,
        'bloques=' + bloques.length);

    ok('2) cada bloque tiene encabezado (chip + titulo + bajada) y panel',
        bloques.length === 2 && bloques.every(function (b) {
            return b.querySelector('.kair-block__chip') &&
                b.querySelector('.kair-block__title') &&
                b.querySelector('.kair-block__sub') &&
                b.querySelector('.kair-block__panel');
        }),
        'un bloque se quedo sin encabezado o sin panel');

    const titulos = qa('.kair-block__title').map(function (t) { return t.textContent.trim(); });
    ok('3) el bloque 1 es el cronograma',
        titulos.length === 2 && titulos[0] === 'Cronograma de capacitaciones',
        titulos[0]);
    ok('4) el bloque 2 es el de herramientas',
        titulos.length === 2 && titulos[1] === 'Herramientas de capacitación',
        titulos[1]);

    const bajadas = qa('.kair-block__sub').map(function (t) { return t.textContent.trim(); });
    ok('5) los dos bloques tienen una bajada que explica',
        bajadas.length === 2 && bajadas.every(function (b) { return b.length > 20; }),
        bajadas.join(' | '));

    // 5.1 · El marco NO se duplica en el portal: vive en el CSS compartido.
    ok('6) el portal NO redefine el marco (lo hereda del CSS compartido)',
        !/(^|\n)\s*\.kair-block/.test(estilo),
        'el portal redefine el marco: cada pantalla mide distinto');
    ok('7) el CSS compartido tiene el bloque con marco',
        F.componentes.indexOf('.kair-block__panel') !== -1 &&
        F.componentes.indexOf('.kair-block__head') !== -1 &&
        F.componentes.indexOf('.kair-block__chip') !== -1,
        'shared/kair-components.css no trae el bloque');
    ok('8) la app carga el CSS compartido (si no, el portal sale sin marco)',
        F.idx.indexOf('shared/kair-components.css') !== -1,
        'index.html no carga shared/kair-components.css');

    // ── 2 · las tarjetas grandes llevan la flecha ─────────────────────────
    const grandes = qa('.main-action-card');
    ok('9) las dos tarjetas grandes siguen ahi',
        grandes.length === 2,
        'tarjetas=' + grandes.length);
    ok('10) las tarjetas grandes se dibujan sobre el marco del panel',
        qa('.kair-block__panel .main-action-card').length === 2,
        'las tarjetas grandes no estan dentro del panel');

    const despues = valorDe(estilo, '.cap-home .main-action-card::after', 'border-top');
    ok('11) la tarjeta grande tiene la flecha dibujada',
        despues !== null && /^2px solid/.test(despues),
        'borde=' + despues);
    const relleno = valorDe(estilo, '.cap-home .main-action-card', 'padding');
    ok('12) la tarjeta grande deja el sitio de la flecha (padding derecho)',
        relleno !== null && /(^|\s)3\.25rem/.test(relleno),
        'padding=' + relleno);

    const colorPrimaria = valorDe(estilo, '.cap-home .main-action-card.primary::after', 'border-color');
    const alfa = colorPrimaria ? parseFloat((colorPrimaria.match(/([\d.]+)\s*\)/) || [])[1] || '0') : 0;
    ok('13) la flecha de la tarjeta oscura va en claro (contra el azul)',
        colorPrimaria !== null && colorPrimaria.indexOf('255,255,255') !== -1 && alfa >= 0.7,
        'color=' + colorPrimaria);
    const hex = despues ? ((despues.match(/#[0-9A-Fa-f]{6}/g) || [])[0] || null) : null;
    ok('14) la flecha de la tarjeta blanca tiene contraste contra el blanco',
        hex !== null && contraste(hex, '#FFFFFF') >= 3,
        'color=' + despues + ' → ' + hex + (hex ? ' (' + contraste(hex, '#FFFFFF').toFixed(2) + ':1)' : ''));

    // ── 3 · los grids se adaptan ──────────────────────────────────────────
    const g1 = valorDe(estilo, '.cap-home__main-actions', 'grid-template-columns');
    const g2 = valorDe(estilo, '.cap-home__actions-grid', 'grid-template-columns');
    ok('15) la rejilla de tarjetas grandes se adapta (auto-fit + minmax)',
        g1 !== null && g1.indexOf('auto-fit') !== -1 && g1.indexOf('minmax') !== -1,
        'grandes=' + g1);
    ok('16) la rejilla de herramientas se adapta (auto-fit + minmax)',
        g2 !== null && g2.indexOf('auto-fit') !== -1 && g2.indexOf('minmax') !== -1,
        'herramientas=' + g2);
    ok('17) las rejillas usan la clase compartida del panel',
        qa('.kair-block__grid').length === 2,
        'rejillas=' + qa('.kair-block__grid').length);

    // ── 4 · las cuatro herramientas ───────────────────────────────────────
    const herramientas = qa('.action-card');
    ok('18) las cuatro herramientas estan dentro del panel',
        herramientas.length === 4 && qa('.kair-block__panel .action-card').length === 4,
        'herramientas=' + herramientas.length +
        ' en panel=' + qa('.kair-block__panel .action-card').length);

    const acciones = ['enterCronograma', 'cloneCronograma', 'importFromExcel',
        'exportCronograma', 'openMatrizFormacion', 'openRegistroAsistencia'];
    const faltan = acciones.filter(function (a) { return F.homeHtml.indexOf('onclick="' + a + '()') === -1; });
    ok('19) las seis tarjetas siguen con su accion',
        faltan.length === 0,
        'faltan: ' + faltan.join(', '));

    // 19.1 · Ninguna regla de tarjeta queda sin scope (fuga al documento principal).
    const fueraDeScope = /(?:^|\n)\.(main-action-card|main-action-icon|action-card|action-icon|action-title|action-desc)(?=[\s,{:.])/.test(estilo);
    ok('20) las reglas de tarjeta estan scopeadas a .cap-home',
        !fueraDeScope,
        'hay una regla de tarjeta sin scope: se filtraria a las demas vistas');

    // ── 5 · EOL, caracteres y sellos ───────────────────────────────────────
    ok('21) cada archivo conserva su EOL (LF)',
        eolDe(F.homeHtml) === 'LF' && eolDe(F.css) === 'LF' &&
        eolDe(F.portal) === 'LF' && eolDe(F.idx) === 'LF',
        [eolDe(F.homeHtml), eolDe(F.css), eolDe(F.portal), eolDe(F.idx)].join(' | '));

    const malas = barrido(F.homeHtml).concat(barrido(F.css), barrido(F.portal), barrido(F.idx));
    ok('22) sin CJK, cirilico ni hangul en lo que se toco', malas.length === 0, malas.join(','));

    ok('23) los sellos de cache subieron',
        F.homeHtml.indexOf('cap-home.css?v=' + SELLO) !== -1 &&
        F.portal.indexOf('cap-home.html?v=' + SELLO) !== -1 &&
        F.idx.indexOf('capacitaciones-portal-logic.js?v=' + SELLO) !== -1,
        'css=' + ((F.homeHtml.match(/cap-home\.css\?v=([^"']+)/) || [])[1]) +
        ' html=' + ((F.portal.match(/cap-home\.html\?v=([^&"']+)/) || [])[1]) +
        ' portal=' + ((F.idx.match(/capacitaciones-portal-logic\.js\?v=([^"']+)/) || [])[1]));

    // ── 6 · las hojas compartidas se piden con el sello del shell ──────────
    // El fragmento se inyecta DESPUES de los <link> de index.html. Mismo archivo
    // con otro `?v=` = dos hojas distintas, y la segunda gana: con el sello viejo
    // (27-sep, anterior a 📦887) el portal pisaba los tokens oscuros.
    const selloCompartido = function (texto, archivo) {
        const esc = archivo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const m = texto.match(new RegExp(esc + "\\?v=([^\"']+)"));
        return m ? m[1] : null;
    };
    const tokFragmento = selloCompartido(F.homeHtml, 'kair-design-tokens.css');
    const compFragmento = selloCompartido(F.homeHtml, 'kair-components.css');
    const tokShell = selloCompartido(F.idx, 'kair-design-tokens.css');
    const compShell = selloCompartido(F.idx, 'kair-components.css');
    ok('24) las hojas compartidas piden el MISMO sello que index.html',
        !!tokFragmento && tokFragmento === tokShell &&
        !!compFragmento && compFragmento === compShell,
        'fragmento=' + tokFragmento + '/' + compFragmento +
        ' shell=' + tokShell + '/' + compShell);

    return { total: total, rojos: rojos };
}

// ═════════════════════════════════════════════════════════════════════════
// LAS MORDIDAS: el test tiene que caerse
// ═════════════════════════════════════════════════════════════════════════
function construirMordidas() {
    return [
        {
            nombre: 'el portal vuelve a las tarjetas sueltas (sin marco)',
            muta: function (A) {
                A.homeHtml = mutar(A.homeHtml,
                    '<div class="kair-block__panel">\n      <div class="cap-home__main-actions kair-block__grid">',
                    '<div class="kair-block__marco">\n      <div class="cap-home__main-actions kair-block__grid">');
            }
        },
        {
            nombre: 'la tarjeta grande pierde la flecha',
            muta: function (A) {
                A.css = mutar(A.css,
                    'padding: 1.6rem 3.25rem 1.6rem 1.6rem;',
                    'padding: 1.6rem;');
            }
        },
        {
            nombre: 'el marco se duplica en el portal (cada pantalla mide distinto)',
            muta: function (A) {
                A.css = mutar(A.css,
                    '.cap-home__main-actions {',
                    '.kair-block__panel{background:#fff;border:0;padding:0}\n.cap-home__main-actions {');
            }
        },
        {
            nombre: 'la flecha de la tarjeta oscura se pierde contra el azul',
            muta: function (A) {
                A.css = mutar(A.css,
                    '.cap-home .main-action-card.primary::after { border-color: rgba(255,255,255,.78); }',
                    '.cap-home .main-action-card.primary::after { border-color: #748096; }');
            }
        },
        {
            nombre: 'la rejilla vuelve a dos columnas fijas',
            muta: function (A) {
                A.css = mutar(A.css,
                    'repeat(auto-fit, minmax(320px, 1fr))',
                    'repeat(2, 1fr)');
            }
        },
        {
            nombre: 'una regla de tarjeta pierde el scope y se filtra',
            muta: function (A) {
                A.css = mutar(A.css, '.cap-home .action-card {', '.action-card {');
            }
        },
        {
            nombre: 'el fragmento vuelve a pedir los tokens con el sello viejo (pisa el modo oscuro)',
            muta: function (A) {
                A.homeHtml = mutar(A.homeHtml,
                    'kair-design-tokens.css?v=20261014-recursos887-fix1',
                    'kair-design-tokens.css?v=20260927-cap-home-premium-v2');
            }
        }
    ];
}

// ═════════════════════════════════════════════════════════════════════════
// MAIN
// ═════════════════════════════════════════════════════════════════════════
(function () {
    console.log('═══ 📦1198 · el home de Capacitaciones con la visual de cards de Presupuesto ═══\n');

    console.log('── 1 · el codigo real ─────────────────────────────────────────────');
    const res = evaluar(ORIGINAL);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(r => console.log('   [FAIL] ' + r));
        process.exit(1);
    }
    console.log('   ' + res.total + '/' + res.total + ' checks OK');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0, vacios = 0;
    const mordidas = construirMordidas();
    for (const m of mordidas) {
        const A = Object.assign({}, ORIGINAL);
        let r;
        try {
            m.muta(A);
            r = evaluar(A);
        } catch (e) {
            vacios++;
            console.log('   [FALLA] ' + m.nombre + ' → mutante VACIO (' + String(e.message).slice(0, 70) + ')');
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
    console.log('   ' + res.total + '/' + res.total + ' checks | ' + mordidas.length + ' mordidas | ' +
        mudas + ' muerden | ' + vacios + ' vacias');

    if (mudas < mordidas.length) {
        console.log('\n❌ Hay mordidas que no muerden: el test no protege el comportamiento.');
        process.exit(1);
    }
    if (vacios > 0) {
        console.log('\n❌ Hay mordidas vacias: no se aplicaron sobre el codigo real.');
        process.exit(1);
    }

    console.log('\n✅ El home de Capacitaciones se ve como el de Presupuesto:\n' +
        '   · las dos secciones van en bloque con marco (el compartido, no una copia)\n' +
        '   · las tarjetas grandes llevan la flecha y el sitio para ella\n' +
        '   · las cuatro herramientas viven en el panel y conservan su accion\n' +
        '   · ninguna regla de tarjeta se filtra a las demas vistas');
})();
