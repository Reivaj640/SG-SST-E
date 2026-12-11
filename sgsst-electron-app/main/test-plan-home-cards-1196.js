// main/test-plan-home-cards-1196.js
// 📦1196 · El home del Plan de Trabajo con la misma visual de cards del home
// de Presupuesto.
//
// -- Por que este test existe --
// El owner mando la captura del home de Presupuesto (bloques con marco, tarjeta
// oscura con flecha, tarjetas de herramienta) y pedio: "asi como tenemos
// implementado la visual de card sobre en el home de presupuesto podemos
// hacerlo en plan de trabajo home".
//
// Lo que este test fija:
//   · Las DOS secciones del portal usan el bloque con marco (.kair-block):
//     encabezado AFUERA + panel DENTRO. Es el patron que ya usan el home de
//     Presupuesto y el selector, y el marco NO se duplica en el portal: se
//     hereda de shared/kair-components.css (que index.html carga globalmente).
//   · Las tarjetas grandes llevan la flecha que dice "esto se abre" y el
//     padding derecho que le deja el sitio.
//   · La flecha se VE: la de la tarjeta oscura en claro (contra el azul) y la de
//     la tarjeta blanca con contraste suficiente contra el blanco.
//   · El overlay CERRADO no se pinta: con solo opacity:0 el backdrop-filter
//     seguia velando y desenfocando la pantalla entera (medido en el preview).
//     Se arregla con visibility:hidden, en el CSS compartido Y en el tablero,
//     y la paridad de los dos queda atada.
//
// Uso: node main/test-plan-home-cards-1196.js

'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');

let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }

const ORIGINAL = {
    homeHtml: leer('modules/gestion-integral/plan-trabajo/plan-home.html'),
    modal: leer('modules/gestion-integral/plan-trabajo/plan-modal.css'),
    vista: leer('modules/gestion-integral/plan-trabajo/plan-view.html'),
    logic: leer('modules/gestion-integral/plan-trabajo/plan-trabajo-logic.js'),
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

/** El contenido de un <style> SIN sus comentarios (en CSS el comentario abre con barra-asterisco). */
function estiloSinComentarios(html) {
    const m = html.match(/<style[^>]*>([\s\S]*?)<\/style>/);
    if (!m) return '';
    return m[1].replace(/\/\*[\s\S]*?\*\//g, '');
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

    const estilo = estiloSinComentarios(F.homeHtml);
    let D = null;
    if (JSDOM) {
        try {
            D = new JSDOM(F.homeHtml, { runScripts: 'outside-only', url: 'http://localhost/' });
        } catch (e) { D = null; }
    }
    const q = function (sel) { return D ? D.window.document.querySelector(sel) : null; };
    const qa = function (sel) { return D ? Array.prototype.slice.call(D.window.document.querySelectorAll(sel)) : []; };

    // ── 1 · las dos secciones usan el bloque con marco ────────────────────
    const bloques = qa('#plan-portal-container .kair-block, .kair-block');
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
    ok('3) los dos bloques dicen que hay adentro',
        titulos.length === 2 && titulos[0] === 'Plan e importación' && titulos[1] === 'Gestión y configuración',
        titulos.join(' | '));

    const bajadas = qa('.kair-block__sub').map(function (t) { return t.textContent.trim(); });
    ok('4) los dos bloques tienen una bajada que explica',
        bajadas.length === 2 && bajadas.every(function (b) { return b.length > 20; }),
        bajadas.join(' | '));

    // 4.1 · El marco NO se duplica en el portal: vive en el CSS compartido.
    ok('5) el portal NO redefine el marco (lo hereda del CSS compartido)',
        !/\.kair-block/.test(estilo),
        'el portal redefine el marco: cada pantalla mide distinto');
    ok('6) el CSS compartido tiene el bloque con marco',
        F.componentes.indexOf('.kair-block__panel') !== -1 &&
        F.componentes.indexOf('.kair-block__head') !== -1 &&
        F.componentes.indexOf('.kair-block__chip') !== -1,
        'shared/kair-components.css no trae el bloque');
    ok('7) la app carga el CSS compartido (si no, el portal sale sin marco)',
        F.idx.indexOf('shared/kair-components.css') !== -1,
        'index.html no carga shared/kair-components.css');

    // ── 2 · las tarjetas grandes llevan la flecha ─────────────────────────
    const grandes = qa('.plan-portal__main-action');
    ok('8) las dos tarjetas grandes siguen ahi',
        grandes.length === 2,
        'tarjetas=' + grandes.length);
    ok('9) las tarjetas grandes se dibujan sobre el marco del panel',
        qa('.kair-block__panel .plan-portal__main-action').length === 2,
        'las tarjetas grandes no estan dentro del panel');

    const despues = valorDe(estilo, '.plan-portal__main-action::after', 'border-top');
    ok('10) la tarjeta grande tiene la flecha dibujada',
        despues !== null && /^2px solid/.test(despues),
        'borde=' + despues);
    const relleno = valorDe(estilo, '.plan-portal__main-action', 'padding');
    ok('11) la tarjeta grande deja el sitio de la flecha (padding derecho)',
        relleno !== null && /(^|\s)3\.25rem/.test(relleno),
        'padding=' + relleno);

    // 11.1 · La flecha se VE contra su fondo: en la oscura va en claro y en la
    //       clara tiene contraste de elemento grafico (3:1, WCAG 1.4.11).
    const colorPrimaria = valorDe(estilo, '.plan-portal__main-action--primary::after', 'border-color');
    const alfa = colorPrimaria ? parseFloat((colorPrimaria.match(/([\d.]+)\s*\)/) || [])[1] || '0') : 0;
    ok('12) la flecha de la tarjeta oscura va en claro (contra el azul)',
        colorPrimaria !== null && colorPrimaria.indexOf('255,255,255') !== -1 && alfa >= 0.7,
        'color=' + colorPrimaria);
    // El color de la clara: el que la regla escribe (con su respaldo si usa un token).
    const hex = despues ? ((despues.match(/#[0-9A-Fa-f]{6}/g) || [])[0] || null) : null;
    ok('13) la flecha de la tarjeta blanca tiene contraste contra el blanco',
        hex !== null && contraste(hex, '#FFFFFF') >= 3,
        'color=' + despues + ' → ' + hex + (hex ? ' (' + contraste(hex, '#FFFFFF').toFixed(2) + ':1)' : ''));

    // ── 3 · los grids se adaptan ──────────────────────────────────────────
    const g1 = valorDe(estilo, '.plan-portal__main-actions', 'grid-template-columns');
    const g2 = valorDe(estilo, '.plan-portal__actions-grid', 'grid-template-columns');
    ok('14) las dos rejillas se adaptan al ancho (auto-fit + minmax)',
        g1 !== null && g1.indexOf('auto-fit') !== -1 && g1.indexOf('minmax') !== -1 &&
        g2 !== null && g2.indexOf('auto-fit') !== -1 && g2.indexOf('minmax') !== -1,
        'grandes=' + g1 + ' herramientas=' + g2);
    ok('15) las rejillas usan la clase compartida del panel',
        qa('.kair-block__grid').length === 2,
        'rejillas=' + qa('.kair-block__grid').length);

    // ── 4 · nada se rompio: las ocho tarjetas siguen con su accion ─────────
    const acciones = ['enterCronograma', 'importFromExcel', 'exportPlan', 'openPresupuesto',
        'clonePlan', 'openConfigPeriodo', 'generateInforme', 'openResponsables'];
    const faltan = acciones.filter(function (a) { return F.homeHtml.indexOf('onclick="' + a + '()') === -1; });
    ok('16) las ocho tarjetas siguen con su accion',
        faltan.length === 0,
        'faltan: ' + faltan.join(', '));

    // ── 4.1 · el portal NO le cambia el estilo a la app ─────────────────────
    //     El HTML del portal se INYECTA en el documento principal (innerHTML),
    //     asi que una regla sin acotar (body, *) le cambia la fuente, el fondo
    //     y el color de texto a TODA la app (el sidebar y el header incluidos)
    //     mientras el modulo este abierto.
    const sinAcotar = new RegExp('(?:^|[}\\n])\\s*(?:body|\\*)\\s*\\{').test(estilo);
    ok('23) el portal NO redefine el cuerpo de la app (sin reglas sin acotar)',
        !sinAcotar,
        'el <style> del portal tiene una regla body o * sin acotar');
    ok('24) el portal declara su tipografia en SU contenedor',
        /#plan-portal-container\s*\{/.test(estilo) &&
        /font-family/.test(estilo.split('#plan-portal-container')[1] || ''),
        'el contenedor del portal no declara la fuente');
    /* 📦1196 · El reset NO se acota con el ID del contenedor: un selector con ID
       (1,0,0) le gana a una clase (0,1,0), asi que
       `#plan-portal-container * { padding: 0 }` le BORRABA el relleno y los
       margenes al propio portal (medido: .plan-portal, .kair-block,
       .kair-block__head y .kair-block__panel, todo en 0). El reset global de
       la app no tiene ID, asi que las clases del portal le ganan. */
    ok('25) el portal no se borra a si mismo con un reset acotado por ID',
        !/#plan-portal-container\s+\*/.test(estilo),
        'el <style> del portal tiene un reset acotado con el ID: le borra el relleno al portal');

    // ── 5 · el overlay cerrado NO se pinta ─────────────────────────────────
    const visCerrado = valorDe(F.modal, '#plan-portal-container .kair-overlay', 'visibility');
    const visAbierto = valorDe(F.modal, '#plan-portal-container .kair-overlay.is-open', 'visibility');
    ok('17) el overlay cerrado no se pinta (si no, vela la pantalla entera)',
        visCerrado === 'hidden',
        'visibility=' + visCerrado);
    ok('18) el overlay abierto si se ve',
        visAbierto === 'visible',
        'visibility=' + visAbierto);
    ok('19) el tablero hace lo mismo (los dos overlays se ven igual)',
        valorDe(F.vista, '.kair-overlay', 'visibility') === 'hidden' &&
        valorDe(F.vista, '.kair-overlay.is-open', 'visibility') === 'visible',
        'tablero=' + valorDe(F.vista, '.kair-overlay', 'visibility') +
        ' abierto=' + valorDe(F.vista, '.kair-overlay.is-open', 'visibility'));

    // ── 6 · EOL, caracteres y sellos ───────────────────────────────────────
    ok('20) cada archivo conserva su EOL',
        eolDe(F.homeHtml) === 'LF' && eolDe(F.modal) === 'LF' && eolDe(F.vista) === 'LF' &&
        eolDe(F.logic) === 'CRLF' && eolDe(F.idx) === 'LF',
        [eolDe(F.homeHtml), eolDe(F.modal), eolDe(F.vista), eolDe(F.logic), eolDe(F.idx)].join(' | '));

    const malas = barrido(F.homeHtml).concat(barrido(F.modal), barrido(F.vista),
        barrido(F.logic), barrido(F.idx));
    ok('21) sin CJK, cirilico ni hangul en lo que se toco', malas.length === 0, malas.join(','));

    ok('22) los sellos de cache subieron',
        F.logic.indexOf('plan-home.html?v=PLAN-20261210-v8-informe') !== -1 &&
        F.homeHtml.indexOf('plan-modal.css?v=PLAN-20261210-v4-modal') !== -1 &&
        /* 📦1199 · Los sellos de los iframes y del index subieron con la
           ronda del corte (el tablero v23 -> v24, la logica v26 -> v27). */
        F.logic.indexOf('plan-view.html?v=PLAN-20261210-v24-plan') !== -1 &&
        F.idx.indexOf('plan-trabajo-logic.js?v=PLAN-20261210-v27-informe') !== -1,
        'home=' + ((F.logic.match(/plan-home\.html\?v=([^&"']+)/) || [])[1]) +
        ' modal=' + ((F.homeHtml.match(/plan-modal\.css\?v=([^"']+)/) || [])[1]) +
        ' tablero=' + ((F.logic.match(/plan-view\.html\?v=([^&"']+)/) || [])[1]) +
        ' logica=' + ((F.idx.match(/plan-trabajo-logic\.js\?v=([^"']+)/) || [])[1]));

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
                    '<div class="kair-block__panel">\n            <div class="plan-portal__main-actions kair-block__grid">',
                    '<div class="kair-block__marco">\n            <div class="plan-portal__main-actions kair-block__grid">');
            }
        },
        {
            nombre: 'la tarjeta grande pierde la flecha',
            muta: function (A) {
                A.homeHtml = mutar(A.homeHtml,
                    'padding: 1.6rem 3.25rem 1.6rem 1.6rem;',
                    'padding: 1.6rem;');
            }
        },
        {
            nombre: 'el overlay vuelve a velar la pantalla entera',
            muta: function (A) {
                A.modal = mutar(A.modal, 'visibility:hidden;', '');
            }
        },
        {
            nombre: 'el marco se duplica en el portal (cada pantalla mide distinto)',
            muta: function (A) {
                A.homeHtml = mutar(A.homeHtml,
                    '        .plan-portal__main-actions {',
                    '        .kair-block__panel{background:#fff;border:0;padding:0}\n        .plan-portal__main-actions {');
            }
        },
        {
            nombre: 'la flecha de la tarjeta oscura se pierde contra el azul',
            muta: function (A) {
                A.homeHtml = mutar(A.homeHtml,
                    '.plan-portal__main-action--primary::after { border-color: rgba(255,255,255,.78); }',
                    '.plan-portal__main-action--primary::after { border-color: #748096; }');
            }
        },
        {
            nombre: 'el portal vuelve a cambiarle el estilo a toda la app',
            muta: function (A) {
                A.homeHtml = mutar(A.homeHtml,
                    '#plan-portal-container {\n            font-family:',
                    'body {\n            font-family:');
            }
        },
        {
            nombre: 'el portal se borra a si mismo con un reset acotado por ID',
            muta: function (A) {
                A.homeHtml = mutar(A.homeHtml,
                    '#plan-portal-container {\n            font-family:',
                    '#plan-portal-container * { margin: 0; padding: 0; }\n        #plan-portal-container {\n            font-family:');
            }
        },
        {
            nombre: 'el tablero vuelve a dejar el overlay abierto de fondo',
            muta: function (A) {
                A.vista = mutar(A.vista,
                    'opacity:0;pointer-events:none;visibility:hidden;',
                    'opacity:0;pointer-events:none;');
            }
        }
    ];
}

// ═════════════════════════════════════════════════════════════════════════
// MAIN
// ═════════════════════════════════════════════════════════════════════════
(function () {
    console.log('═══ 📦1196 · el home del Plan con la visual de cards del Presupuesto ═══\n');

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

    console.log('\n✅ El home del Plan de Trabajo se ve como el de Presupuesto:\n' +
        '   · las dos secciones van en bloque con marco (el compartido, no una copia)\n' +
        '   · las tarjetas grandes llevan la flecha y el sitio para ella\n' +
        '   · el overlay cerrado ya no vela ni desenfoca la pantalla\n' +
        '   · el tablero y el portal comparten el mismo comportamiento');
})();
