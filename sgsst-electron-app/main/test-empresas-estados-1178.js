// main/test-empresas-estados-1178.js
// 📦1178 · El HOME de empresas ("¿Con qué empresa vas a trabajar?"): los
// ESTADOS y los COMPORTAMIENTOS de cada tarjeta y de cada botón, coordinados
// con el contenido que llevan.
//
// -- Por qué este test existe --
// El owner vio en la pantalla de empresas tres incoherencias:
//   1. Una empresa INACTIVA se veía atenuada pero se entraba igual que a una
//      activa: el estado se mostraba y no cambiaba la conducta.
//   2. La región viva anunciaba "Empresa seleccionada: X" al ENFOCAR un chip:
//      un mensaje de la app diciendo algo que no había pasado.
//   3. El hover de cada tarjeta no coordinaba con su contenido: la flecha de
//      la inactiva se ponía azul (invitando a entrar), el botón "Ver todas"
//      se levantaba como si fuera una tarjeta y no tenía anillo de foco.
//
// Lo que este test fija:
//   1. La INACTIVA no es una puerta: aria-disabled, título que dice por qué,
//      el clic avisa y NO navega, y el hover no invita.
//   2. La región viva solo anuncia lo que pasó: al enfocar no se anuncia una
//      seleccion (el boton ya se lee al enfocarlo); al clic si, y con el motivo.
//   3. Cada hover mueve lo que significa lo que dice: la flecha del chip
//      acompaña a la tarjeta, la del CTA avanza, y el control "Ver todas" se
//      tiñe (no se levanta) y tiene anillo de foco.
//
// Uso: node main/test-empresas-estados-1178.js

'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');

const ORIGINAL = {
    rend: leer('renderer.js'),
    premium: leer('shared/kair-premium.css'),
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

// El EOL de cada archivo está fijado por su test: las anclas de una mutación
// se arman con el EOL del archivo que se está mutando.
function eolDe(txt) {
    const s = String(txt || '');
    const crlf = (s.match(/\r\n/g) || []).length;
    const lf = (s.match(/(?<!\r)\n/g) || []).length;
    if (crlf === 0) return '\n';
    if (lf === 0) return '\r\n';
    return crlf >= lf ? '\r\n' : '\n';
}
function nl(eol, lineas) { return lineas.join(eol); }

// -- El barrido de CJK / cirilico / hangul ---------------------------------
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
        if (esCJK || esCirilico || esHangul) malas.push('U+' + q.toString(16).toUpperCase());
    }
    return malas;
}

// ── EL CSS: el cuerpo de una regla ─────────────────────────────────────────
function cuerpoDe(css, sel) {
    const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = new RegExp('(?:^|[\\n};])[ \\t]*' + esc + '[ \\t]*\\{').exec(css);
    if (!m) return null;
    let depth = 0;
    for (let i = m.index + m[0].length - 1; i < css.length; i++) {
        if (css[i] === '{') depth++;
        else if (css[i] === '}') { depth--; if (depth === 0) return css.slice(m.index, i + 1); }
    }
    return null;
}
function cuerpo(css, sel) {
    const b = cuerpoDe(css, sel);
    return b ? b.slice(b.indexOf('{') + 1, b.lastIndexOf('}')) : null;
}
function decl(cuerpoCss, prop) {
    if (cuerpoCss === null) return null;
    const m = new RegExp('(?:^|;)\\s*' + prop.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+)').exec(cuerpoCss);
    return m ? m[1].trim() : null;
}

// ── EL DOM REAL: la pantalla se monta en jsdom ─────────────────────────────
function extraerD1(src) {
    const ini = src.indexOf("const stack = document.createElement('div');");
    if (ini < 0) return '';
    const fin = src.indexOf('homePageDiv.appendChild(uiContainer);', ini);
    if (fin < 0) return '';
    return src.slice(ini, fin);
}

let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }

async function montar(src, stubs) {
    if (!JSDOM) return { ok: false, detalle: 'jsdom no esta disponible' };
    const codigo = extraerD1(src);
    if (!codigo) return { ok: false, detalle: 'no se encontro el bloque de la pantalla' };
    let dom = null;
    try {
        dom = new JSDOM('<!DOCTYPE html><html><body><div id="caja"></div></body></html>',
            { runScripts: 'outside-only', url: 'http://localhost/' });
    } catch (e) {
        return { ok: false, detalle: 'jsdom no pudo crear el DOM: ' + (e && e.message) };
    }
    const w = dom.window;
    Object.keys(stubs).forEach(k => { w[k] = stubs[k]; });
    w.uiContainer = w.document.getElementById('caja');
    try {
        const fab = new w.Function('{' + codigo);
        fab();
    } catch (e) {
        return { ok: false, detalle: 'el bloque tiro: ' + (e && e.message) };
    }
    await new Promise(r => setTimeout(r, 140));
    return { ok: true, w: w, doc: w.document };
}

// ── LOS CHECKS ─────────────────────────────────────────────────────────────
async function evaluar(F) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · EL DOM: LOS ESTADOS Y LAS CONDUCTAS ══ */
    const llamado = [];
    const stubs = function (empresas, historial) {
        return {
            dynamicCompanies: empresas,
            ultimaSesionPorEmpresa: historial,
            COMPANY_LOGOS: {},
            selectCompany: function (nombre, btn) { llamado.push({ nombre: nombre, btn: btn }); }
        };
    };

    // Con una empresa inactiva (la lista de inactivas es ilustrativa todavia:
    // hoy esta vacia, asi que el caso se monta con una copia).
    const conInactiva = F.rend.split('const empresasInactivas = [];')
        .join("const empresasInactivas = ['Alfa'];");
    llamado.length = 0;
    const A = await montar(conInactiva, stubs(['Zeta', 'Alfa', 'Media'], { Media: '2026-12-02T10:00:00.000Z' }));
    ok('1) la pantalla se monta con una empresa inactiva', A.ok, A.detalle || '');
    if (A.ok) {
        const doc = A.doc;
        const chipInactiva = Array.prototype.find.call(doc.querySelectorAll('.kair-company-chip'),
            c => { const n = c.querySelector('.kair-company-chip__n'); return n && n.textContent === 'Alfa'; });
        const chipActiva = Array.prototype.find.call(doc.querySelectorAll('.kair-company-chip'),
            c => { const n = c.querySelector('.kair-company-chip__n'); return n && n.textContent === 'Zeta'; });

        ok('2) la empresa inactiva se marca como no disponible', !!chipInactiva &&
            chipInactiva.getAttribute('aria-disabled') === 'true',
            chipInactiva ? String(chipInactiva.getAttribute('aria-disabled')) : 'no hay chip');
        ok('3) la inactiva explica por que (el titulo)', !!chipInactiva &&
            /inactiva/.test(chipInactiva.getAttribute('title') || ''),
            chipInactiva ? String(chipInactiva.getAttribute('title')) : 'no hay chip');
        ok('4) la empresa activa NO esta marcada como no disponible', !!chipActiva &&
            chipActiva.getAttribute('aria-disabled') === null,
            chipActiva ? String(chipActiva.getAttribute('aria-disabled')) : 'no hay chip');

        // El clic en la INACTIVA: avisa y NO entra.
        const live = doc.querySelector('.kair-company-live');
        if (chipInactiva) {
            chipInactiva.dispatchEvent(new A.w.MouseEvent('click', { bubbles: true }));
            ok('5) el clic en la inactiva NO entra a esa empresa', llamado.length === 0,
                JSON.stringify(llamado));
            ok('6) el clic en la inactiva avisa POR QUE (sin mentir)', !!live &&
                /inactiva/.test(live.textContent) &&
                live.textContent.indexOf('Empresa seleccionada') < 0,
                live ? String(live.textContent) : 'sin region viva');
        }

        // El clic en la ACTIVA: entra y avisa.
        if (chipActiva) {
            chipActiva.dispatchEvent(new A.w.MouseEvent('click', { bubbles: true }));
            ok('7) el clic en la activa entra y avisa', llamado.length === 1 &&
                llamado[0].nombre === 'Zeta' && !!live &&
                /Empresa seleccionada: Zeta/.test(live.textContent),
                (llamado.length ? llamado[0].nombre : 'nada') + ' | ' + (live ? String(live.textContent) : ''));
        }

        // ENFOCAR no anuncia una seleccion: nada se habia seleccionado.
        const B = await montar(conInactiva, stubs(['Zeta', 'Alfa'], {}));
        if (B.ok) {
            const chip = B.doc.querySelector('.kair-company-chip');
            const liveB = B.doc.querySelector('.kair-company-live');
            if (chip) chip.dispatchEvent(new B.w.FocusEvent('focus', { bubbles: false }));
            await new Promise(r => setTimeout(r, 30));
            ok('8) enfocar un chip NO anuncia una seleccion', !!liveB &&
                liveB.textContent.indexOf('Empresa seleccionada') < 0,
                liveB ? String(liveB.textContent) : 'sin region viva');
        }

        // El rotulo de la grilla es un encabezado.
        const etiq = doc.querySelector('.kair-company-label');
        ok('9) el rotulo de la grilla es un encabezado', !!etiq && /^(H2|H3|H4)$/.test(etiq.tagName),
            etiq ? etiq.tagName : 'no existe');

        // "Ver todas (N)" declara lo que controla.
        const muchas = ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E07', 'E08', 'E09', 'E10'];
        const C = await montar(F.rend, stubs(muchas, {}));
        if (C.ok) {
            const mas = C.doc.querySelector('.kair-company-more');
            ok('10) el control "Ver todas" declara lo que controla', !!mas &&
                mas.getAttribute('aria-controls') === 'company-selection' &&
                mas.getAttribute('aria-expanded') === 'false',
                mas ? String(mas.getAttribute('aria-expanded')) : 'no existe');
            if (mas) {
                mas.dispatchEvent(new C.w.MouseEvent('click', { bubbles: true }));
                ok('11) el control cambia su estado al desplegarse', mas.getAttribute('aria-expanded') === 'true',
                    String(mas.getAttribute('aria-expanded')));
            }
        }
    }

    /* ══ 2 · EL CSS: LOS ESTADOS DE HOVER Y DE INACTIVIDAD ══ */
    const css = String(F.premium || '');
    const cuerpoInactiva = cuerpo(css, '.kair-company-chip.is-off');
    ok('12) la inactiva no muestra el cursor de puerta',
        cuerpoInactiva !== null && decl(cuerpoInactiva, 'cursor') === 'not-allowed',
        String(decl(cuerpoInactiva, 'cursor')));
    const cuerpoCola = cuerpo(css, '.kair-company-chip.is-off:hover .kair-company-chip__tail');
    ok('13) la flecha de la inactiva no se pone azul ni se mueve',
        cuerpoCola !== null && decl(cuerpoCola, 'color') !== null &&
        decl(cuerpoCola, 'color').indexOf('--kair-blue') < 0 &&
        decl(cuerpoCola, 'transform') === 'none',
        (cuerpoCola || '') + '');
    const cuerpoColaHover = cuerpo(css, '.kair-company-chip:hover .kair-company-chip__tail');
    ok('14) la flecha del chip acompaña el movimiento de la tarjeta',
        cuerpoColaHover !== null && /translateX/.test(decl(cuerpoColaHover, 'transform') || ''),
        String(decl(cuerpoColaHover, 'transform')));
    const cuerpoCtaHover = cuerpo(css, '.kair-company-featured:hover .kair-company-featured__cta svg');
    ok('15) la flecha del CTA avanza con el mouse',
        cuerpoCtaHover !== null && /translateX/.test(decl(cuerpoCtaHover, 'transform') || ''),
        String(decl(cuerpoCtaHover, 'transform')));
    const cuerpoMas = cuerpo(css, '.kair-company-more');
    const cuerpoMasHover = cuerpo(css, '.kair-company-more:hover');
    ok('16) "Ver todas" es un control: no se levanta',
        cuerpoMasHover !== null && !/translateY/.test(cuerpoMasHover) &&
        decl(cuerpoMasHover, 'transform') === 'none',
        String(decl(cuerpoMasHover, 'transform')));
    ok('17) "Ver todas" tiene anillo de foco',
        cuerpo(css, '.kair-company-more:focus-visible') !== null);
    const cuerpoRotulo = cuerpo(css, '.kair-company-label');
    ok('18) el rotulo (que ahora es un encabezado) no trae margen de abajo',
        cuerpoRotulo !== null && decl(cuerpoRotulo, 'margin-bottom') === '0',
        String(decl(cuerpoRotulo, 'margin-bottom')));

    /* ══ 3 · LOS SELLOS Y LOS CARACTERES ══ */
    ok('19) el premium se pide con el sello nuevo',
        /shared\/kair-premium\.css\?v=20261210-empresas-d2/.test(F.idx) &&
        /shared\/kair-premium\.css\?v=20261202-empresas-d1/.test(F.idx) === false);
    ok('20) el renderer se pide con el sello nuevo',
        /renderer\.js\?v=20261210-empresas-d2/.test(F.idx) &&
        /renderer\.js\?v=20261202-empresas-d1/.test(F.idx) === false);
    ok('21) sin CJK, cirilico ni hangul en lo que se toco',
        barrido(F.rend).length === 0 && barrido(css).length === 0,
        barrido(F.rend).concat(barrido(css)).join(','));

    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(c => !c.c).map(c => c.n + (c.e ? '  [' + c.e + ']' : ''))
    };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

function construirMordidas(F) {
    const E = eolDe(F.rend);
    return [
        {
            nombre: 'la inactiva vuelve a dejar entrar',
            muta: function (A) {
                A.rend = mutar(A.rend, nl(E, [
                    '            if (!esActiva(nombre)) {',
                    "              avisar(nombre + ' está inactiva: no se puede trabajar con ella');",
                    '              return;',
                    '            }'
                ]), '            // sin guarda');
            }
        },
        {
            nombre: 'el aviso de la inactiva miente: dice que se selecciono',
            muta: function (A) {
                A.rend = mutar(A.rend,
                    "              avisar(nombre + ' está inactiva: no se puede trabajar con ella');",
                    "              anunciar(nombre);");
            }
        },
        {
            nombre: 'el foco vuelve a anunciar una seleccion',
            muta: function (A) {
                A.rend = mutar(A.rend, nl(E, [
                    '          // 📦1178 · Al ENFOCAR no se anuncia nada: el nombre del boton ya',
                    "          // se lee al enfocarlo, y \"Empresa seleccionada\" al solo enfocar",
                    '          // era MENTIR: nada se habia seleccionado todavia.'
                ]), "          chip.addEventListener('focus', function () { anunciar(nombre); });");
            }
        },
        {
            nombre: 'la inactiva deja de marcarse como no disponible',
            muta: function (A) {
                A.rend = mutar(A.rend,
                    "            chip.setAttribute('aria-disabled', 'true');", '');
            }
        },
        {
            nombre: 'el rotulo vuelve a ser un div suelto',
            muta: function (A) {
                A.rend = mutar(A.rend, "const etiqueta = document.createElement('h3');",
                    "const etiqueta = document.createElement('div');");
            }
        },
        {
            nombre: '"Ver todas" deja de declarar su estado',
            muta: function (A) {
                A.rend = mutar(A.rend,
                    "          mas.setAttribute('aria-expanded', mostrandoTodas ? 'true' : 'false');", '');
            }
        },
        {
            nombre: 'la flecha de la inactiva vuelve a ponerse azul',
            muta: function (A) {
                A.premium = mutar(A.premium,
                    '.kair-company-chip.is-off:hover .kair-company-chip__tail{color:var(--kair-faint,#9AA4B8);transform:none}', '');
            }
        },
        {
            nombre: '"Ver todas" vuelve a levantarse como una tarjeta',
            muta: function (A) {
                A.premium = mutar(A.premium,
                    '.kair-company-more:hover{transform:none;border-color:var(--kair-blue,#2057B8);background:var(--kair-blue-soft,#eaf1fb)}',
                    '.kair-company-more:hover{transform:translateY(-2px);border-color:var(--kair-blue,#2057B8)}');
            }
        },
        {
            nombre: 'la inactiva vuelve a mostrar el cursor de puerta',
            muta: function (A) {
                A.premium = mutar(A.premium, '.kair-company-chip.is-off{cursor:not-allowed}', '');
            }
        }
    ];
}

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1178 · los estados y los comportamientos del home de empresas ═══\n');

    console.log('── 1 · el codigo real ─────────────────────────────────────────────');
    const res = await evaluar(ORIGINAL);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(r => console.log('   [FAIL] ' + r));
        process.exit(1);
    }
    console.log('   ' + res.total + '/' + res.total + ' checks OK');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0, vacios = 0;
    const mordidas = construirMordidas(ORIGINAL);
    for (const m of mordidas) {
        const A = Object.assign({}, ORIGINAL);
        let r;
        try {
            m.muta(A);
            r = await evaluar(A);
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
    console.log('   ' + res.total + '/' + res.total + ' checks | ' + mordidas.length +
        ' mordidas | ' + mudas + ' muerden | ' + vacios + ' vacias');
    if (mudas < mordidas.length) {
        console.log('\n❌ hay mordidas que no muerden');
        process.exit(1);
    }
    console.log('\n✅ El home de empresas cuenta lo que hace:');
    console.log('   · la empresa inactiva se ve pero NO es una puerta');
    console.log('   · la región viva solo dice lo que pasó (nada más)');
    console.log('   · cada hover mueve lo que significa lo que dice');
    process.exit(0);
})();
