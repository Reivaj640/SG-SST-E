// test-gestion-humana-costura.js
// 📦1137 · Gestión Humana se parte: la COSTURA entre los dos módulos y los
// enlaces que cruzan.
//
// -- Por que este test existe --
// La Fase A partió el módulo en dos, y con dos módulos un enlace puede mandar
// al usuario al módulo equivocado (o a uno donde no tiene permiso). Además,
// el paso 5 del pipeline (Afiliaciones) es la costura entre los dos: la MARCA
// vive en el pipeline (módulo 1) y el DATO vive en la ficha del trabajador.
//
// Lo que este test fija:
//   1. EL BUS VALIDA EL DESTINO: el home solo navega a vistas de SU perfil; si
//      le piden una de otro módulo, no navega y le dice dónde está.
//   2. LA FICHA ES TRANSVERSAL: se abre desde el pipeline del módulo 1 y es la
//      costura, no una pestaña.
//   3. EL PASO 5 LLEVA "Ir a la ficha del trabajador" (solo si el proceso tiene
//      trabajadorId) y el botón manda al bus con ese id.
//   4. EL HOME MONTA LA FICHA con su id.
//
// -- Por que hay mordidas --
// Un test que solo dice "no está" no prueba nada. Las mordidas son mutaciones
// del código real que DEBEN hacer caer este test.
//
// Uso: node main/test-gestion-humana-costura.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.join(__dirname, '..');
const N1 = 'Selección y Contratación';
const N2 = 'Gestión del Personal';

function leer(rel) {
    const p = path.join(APP, rel);
    if (!fs.existsSync(p)) return null;
    return fs.readFileSync(p, 'utf8');
}

const ORIGINAL = {
    home: leer('modules/gestion-humana/gestion-humana-home.js'),
    ct: leer('modules/gestion-humana/contratacion/index.js'),
    td: leer('modules/gestion-humana/trabajador-detalle/index.js'),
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

function eolDe(txt) {
    if (!txt) return 'nada';
    const crlf = (txt.match(/\r\n/g) || []).length;
    const lf = (txt.match(/\n/g) || []).length;
    if (crlf === 0) return 'lf';
    if (crlf === lf) return 'crlf';
    return 'mixto';
}
function compila(src) {
    try { new vm.Script(src); return true; } catch (e) { return false; }
}

// -- El HOME real en un vm, con los listeners capturados ---------------------
function homeEnVm(A, modulo) {
    const sandbox = {
        console: { log: function () { }, warn: function () { }, error: function () { } },
        setTimeout: function (fn, ms) { return setTimeout(fn, Math.min(typeof ms === 'number' ? ms : 0, 5)); },
        clearTimeout: clearTimeout,
        document: {
            body: { style: {} },
            querySelector: function () {
                return { textContent: '', setAttribute: function () { }, getAttribute: function () { return null; }, style: {} };
            },
            createElement: function () {
                return { className: '', innerHTML: '', style: {}, appendChild: function () { }, setAttribute: function () { }, getAttribute: function () { return null; } };
            }
        },
        fetch: function () { return Promise.resolve({ ok: false }); },
        Promise: Promise, Math: Math, Date: Date, JSON: JSON, Number: Number, String: String,
        Array: Array, Object: Object, Boolean: Boolean, RegExp: RegExp, Error: Error,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Map: Map, Set: Set,
        Intl: Intl, innerWidth: 1280
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    // Los listeners del shell (el bus) se capturan para dispararlos a mano.
    sandbox.listeners = {};
    sandbox.addEventListener = function (tipo, fn) {
        (sandbox.listeners[tipo] = sandbox.listeners[tipo] || []).push(fn);
    };
    sandbox.removeEventListener = function () { };
    sandbox.toasts = [];
    sandbox.GestionHumanaToast = {
        info: function (m) { sandbox.toasts.push(m); },
        success: function (m) { sandbox.toasts.push(m); },
        error: function (m) { sandbox.toasts.push(m); },
        warning: function (m) { sandbox.toasts.push(m); },
        show: function (m) { sandbox.toasts.push(m); }
    };
    sandbox.eventos = [];
    sandbox.dispatchEvent = function (e) { sandbox.eventos.push(e); return true; };
    sandbox.CustomEvent = function (t, o) { this.type = t; this.detail = o && o.detail; };

    vm.createContext(sandbox);
    vm.runInContext(A.home, sandbox, { filename: 'gestion-humana-home.js' });

    // Un contenedor minimo: el home solo necesita que no explote.
    const cont = {
        innerHTML: '',
        style: {},
        querySelector: function () { return null; },
        querySelectorAll: function () { return []; }
    };
    const home = new sandbox.window.GestionHumanaHome(cont, modulo, [], 'EMPRESA DEMO');
    return { home: home, sandbox: sandbox, cont: cont };
}

// -- El COMPONENTE DE CONTRATACION real en un vm -----------------------------
function contratacionEnVm(A) {
    const sandbox = {
        console: { log: function () { }, warn: function () { }, error: function () { } },
        setTimeout: function (fn, ms) { return setTimeout(fn, Math.min(typeof ms === 'number' ? ms : 0, 5)); },
        clearTimeout: clearTimeout,
        document: {
            body: { style: {} },
            querySelector: function () { return null; },
            createElement: function () { return { style: {}, appendChild: function () { } }; }
        },
        Promise: Promise, Math: Math, Date: Date, JSON: JSON, Number: Number, String: String,
        Array: Array, Object: Object, Boolean: Boolean, RegExp: RegExp, Error: Error,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Map: Map, Set: Set,
        Intl: Intl
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.eventos = [];
    sandbox.dispatchEvent = function (e) { sandbox.eventos.push(e); return true; };
    sandbox.CustomEvent = function (t, o) { this.type = t; this.detail = o && o.detail; };
    vm.createContext(sandbox);
    vm.runInContext(A.ct, sandbox, { filename: 'contratacion/index.js' });
    const cont = {
        innerHTML: '',
        querySelector: function () { return null; },
        querySelectorAll: function () { return []; }
    };
    const inst = new sandbox.window.ContratacionComponent(cont, 'EMPRESA DEMO', N1, 'Contratación', function () { });
    return { inst: inst, sandbox: sandbox };
}

// -- Una contratacion de muestra ----------------------------------------------
function CT(extra) {
    return Object.assign({
        id: 'c1', nombres: 'Ana', apellidos: 'Restrepo', cedula: '1010101',
        cargo: 'Operaria', fechaIngreso: '2026-12-01T12:00:00.000Z', sedeId: 'sede-1',
        empresaUsuaria: 'EMPRESA DEMO', pasoActual: 5, estado: 'en_proceso',
        memoRecibido: 1, contactoRealizado: 1, examenesProgramados: 1, documentosFirmados: 1,
        afiliacionesCompletadas: 0, s400Activado: 0
    }, extra || {});
}

// -- La corrida ----------------------------------------------------------------
async function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    const home = A.home || '';
    const ct = A.ct || '';
    const td = A.td || '';
    const idx = A.idx || '';

    /* ══ 1 · EL BUS VALIDA EL DESTINO ══ */
    let h1 = null, h2 = null;
    try {
        h1 = homeEnVm(A, N1);
        h2 = homeEnVm(A, N2);
    } catch (e) {
        ok('1-7) el home real carga', false, e.message);
    }

    if (h1 && h2) {
        ok('1) el home sabe que vista es de su modulo',
            h1.home._vistaEsDelModulo('seleccion') === true &&
            h1.home._vistaEsDelModulo('vacaciones') === false &&
            h2.home._vistaEsDelModulo('vacaciones') === true &&
            h2.home._vistaEsDelModulo('seleccion') === false,
            'm1=' + h1.home._navItems().map(i => i.id).join(','));

        ok('2) el home sabe en que modulo esta cada vista',
            h1.home._moduloDeVista('vacaciones') === N2 &&
            h1.home._moduloDeVista('seleccion') === N1 &&
            h1.home._moduloDeVista('nada-esta') === null,
            h1.home._moduloDeVista('vacaciones') || 'null');

        // El bus de verdad: se registra en render() y se dispara a mano.
        // 📦1137 · render() es async: el listener se registra DESPUES del
        // primer await, asi que hay que esperarlo.
        await h1.home.render();
        const handler = (h1.sandbox.listeners['gh-shell-navigate'] || [])[0];
        ok('3) el home registra el bus del shell',
            typeof handler === 'function', 'listeners: ' + Object.keys(h1.sandbox.listeners).join(','));

        if (typeof handler === 'function') {
            // Un destino ajeno: NO navega y avisa.
            h1.sandbox.toasts.length = 0;
            h1.home.currentView = 'home';
            handler({ detail: { view: 'vacaciones' } });
            ok('4) el bus NO saca al usuario de su modulo',
                h1.home.currentView === 'home',
                'quedo en ' + h1.home.currentView);
            ok('5) y le dice en que modulo esta esa vista',
                h1.sandbox.toasts.length > 0 && String(h1.sandbox.toasts[0]).indexOf(N2) >= 0,
                h1.sandbox.toasts.join(' | '));

            // Un destino propio: navega.
            h1.home.currentView = 'home';
            handler({ detail: { view: 'seleccion' } });
            ok('6) el bus navega a las vistas de su modulo',
                h1.home.currentView === 'seleccion', 'quedo en ' + h1.home.currentView);

            // La ficha: transversal, y con su id.
            h1.home.currentView = 'home';
            handler({ detail: { view: 'trabajador-detalle', personalId: 'bp-9' } });
            ok('7) la ficha del trabajador se abre desde el otro modulo (es la costura)',
                h1.home.currentView === 'trabajador-detalle' && h1.home._fichaPersonalId === 'bp-9',
                'vista=' + h1.home.currentView + ' id=' + h1.home._fichaPersonalId);
        }
    }

    /* ══ 2 · EL PASO 5 LLEVA EL ENLACE ══ */
    let c = null;
    try {
        c = contratacionEnVm(A);
    } catch (e) {
        ok('8-10) el componente real carga', false, e.message);
    }

    if (c) {
        const conFicha = c.inst._renderPasos(CT({ trabajadorId: 'bp-9' }));
        ok('8) el paso 5 lleva "Ir a la ficha del trabajador"',
            conFicha.indexOf('data-action="ir-ficha"') >= 0 &&
            conFicha.indexOf('Ir a la ficha del trabajador') >= 0 &&
            conFicha.indexOf('data-trabajador-id="bp-9"') >= 0,
            (conFicha.match(/data-action="ir-ficha"/g) || []).length + ' botones');

        const sinFicha = c.inst._renderPasos(CT({}));
        ok('9) sin trabajadorId el paso 5 dice que no hay ficha',
            sinFicha.indexOf('data-action="ir-ficha"') < 0 &&
            sinFicha.indexOf('vinculá la cédula') >= 0);

        // El boton manda al bus con el id del trabajador.
        const boton = {
            onclick: null,
            getAttribute: function (n) { return n === 'data-trabajador-id' ? 'bp-9' : null; }
        };
        const paso = {
            getAttribute: function () { return '5'; },
            style: {},
            classList: { toggle: function () { }, add: function () { }, remove: function () { } },
            querySelector: function (sel) {
                if (sel === '[data-action="ir-ficha"]') return boton;
                return null;
            },
            querySelectorAll: function () { return []; }
        };
        const body = {
            querySelectorAll: function (sel) { return sel === '.ct-step' ? [paso] : []; }
        };
        c.inst._wirePasos(body, CT({ trabajadorId: 'bp-9' }));
        c.sandbox.eventos.length = 0;
        if (boton.onclick) boton.onclick();
        const ev = c.sandbox.eventos[0];
        ok('10) el boton manda al bus la ficha del trabajador',
            !!ev && ev.type === 'gh-shell-navigate' &&
            ev.detail && ev.detail.view === 'trabajador-detalle' && ev.detail.personalId === 'bp-9',
            ev && ev.detail ? JSON.stringify(ev.detail) : 'no se emitio');
    }

    /* ══ 3 · EL HOME MONTA LA FICHA ══ */
    ok('11) el home monta la ficha con el id del trabajador',
        /case 'trabajador-detalle':[\s\S]{0,200}TrabajadorDetalleComponent/.test(home) &&
        /_mountExistingView\(content, className, subName, extra\)/.test(home) &&
        /new window\[className\]\([\s\S]{0,300}extra/.test(home),
        'la firma tiene que llevar el extra');

    ok('12) el boton de la ficha es "Volver" (no "Volver a Base de Personal")',
        td.indexOf('Volver a Base de Personal') < 0 && td.indexOf('Volver</button>') >= 0);

    ok('13) el index.html de la app carga la ficha con el sello nuevo',
        /trabajador-detalle\/index\.js\?v=GH-20261130-seleccion/.test(idx));

    /* ══ 4 · LA INTEGRIDAD ══ */
    const cjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/;
    ok('14) sin CJK, cirilico ni hangul en lo que se toco',
        !cjk.test(home) && !cjk.test(ct) && !cjk.test(td));
    ok('15) el EOL de los archivos tocados es LF puro',
        eolDe(home) === 'lf' && eolDe(ct) === 'lf' && eolDe(td) === 'lf',
        eolDe(home) + '/' + eolDe(ct) + '/' + eolDe(td));
    ok('16) los tres archivos compilan',
        compila(home) && compila(ct) && compila(td));

    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(function (c2) { return !c2.c; }).map(function (c2) { return c2.n + (c2.e ? '  [' + c2.e + ']' : ''); })
    };
}

// -- Las mordidas --------------------------------------------------------------
const MORDIDAS = [
    {
        nombre: 'el bus vuelve a montar cualquier vista',
        muta: function (A) {
            A.home = mutar(A.home,
                "        if (!self._vistaEsDelModulo(destino)) {\n" +
                "          self._avisarVistaAjena(destino);\n" +
                "          return;\n" +
                "        }",
                "        if (false) {\n" +
                "          self._avisarVistaAjena(destino);\n" +
                "          return;\n" +
                "        }");
        }
    },
    {
        nombre: 'la ficha deja de ser transversal',
        muta: function (A) {
            A.home = mutar(A.home,
                "var GH_VISTAS_TRANSVERSALES = ['trabajador-detalle'];",
                "var GH_VISTAS_TRANSVERSALES = [];");
        }
    },
    {
        nombre: 'el aviso no dice el modulo',
        muta: function (A) {
            A.home = mutar(A.home,
                "      ? ('«' + etiqueta + '» está en el módulo «' + duenio + '».')",
                "      ? ('«' + etiqueta + '» no está disponible.')");
        }
    },
    {
        nombre: 'el paso 5 pierde el enlace',
        muta: function (A) {
            A.ct = mutar(A.ct,
                "          (p.num === 5 ? self._renderEnlaceFicha(c) : '') +\n",
                "");
        }
    },
    {
        nombre: 'el enlace aparece sin ficha',
        muta: function (A) {
            A.ct = mutar(A.ct,
                "    if (!c.trabajadorId) {\n" +
                "      return '<div class=\"ct-step__meta ct-step__meta--neutral\" style=\"margin-top:0.35rem;\">' +\n" +
                "        '<i class=\"fas fa-id-card\"></i> Sin ficha: vinculá la cédula al crear la contratación.</div>';\n" +
                "    }",
                "    if (false) {\n" +
                "      return '';\n" +
                "    }");
        }
    },
    {
        nombre: 'el enlace manda a otra vista',
        muta: function (A) {
            A.ct = mutar(A.ct,
                "            detail: { view: 'trabajador-detalle', personalId: tid }",
                "            detail: { view: 'personal', personalId: tid }");
        }
    },
    {
        nombre: 'la ficha no recibe el id del trabajador',
        muta: function (A) {
            A.home = mutar(A.home,
                "        function () { self.currentView = 'home'; self.render(); },\n" +
                "        extra",
                "        function () { self.currentView = 'home'; self.render(); }");
        }
    },
    {
        nombre: 'el boton de la ficha vuelve a su texto viejo',
        muta: function (A) {
            A.td = mutar(A.td,
                "<i class=\"fas fa-arrow-left\"></i> Volver</button>';",
                "<i class=\"fas fa-arrow-left\"></i> Volver a Base de Personal</button>';");
        }
    }
];

// -- La corrida ----------------------------------------------------------------
console.log('── 1 · el codigo real ─────────────────────────────────────────────');
correr(ORIGINAL).then(function (res) {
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
    let cadena = Promise.resolve();
    MORDIDAS.forEach(function (m) {
        cadena = cadena.then(function () {
            const A = Object.assign({}, ORIGINAL);
            let r = null, err = null;
            try {
                m.muta(A);
                r = correr(A);
            } catch (e) {
                err = e;
            }
            return Promise.resolve(r).then(function (rr) {
                if (err) {
                    if (String(err.message || '').indexOf('la mutacion no aplico') === 0) {
                        console.log('   [FALLA] la mordida NO MUERDE (ni siquiera muto): ' + m.nombre);
                        mudas++;
                    } else {
                        console.log('   [OK  ] ' + m.nombre + ' → el test se cae con excepcion (' + err.message + ')');
                    }
                    return;
                }
                if (!rr || rr.rojos.length === 0) {
                    console.log('   [FALLA] la mordida NO MUERDE: ' + m.nombre);
                    mudas++;
                } else {
                    console.log('   [OK  ] ' + m.nombre + ' → ' + rr.rojos.length + ' checks rojos');
                }
            });
        });
    });
    return cadena.then(function () {
        console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
        console.log('   ' + res.total + '/' + res.total + ' checks | ' + MORDIDAS.length + ' mordidas');
        if (mudas > 0) {
            console.log('\n❌ ' + mudas + ' mordidas no muerden: el test no esta probando lo que dice');
            process.exit(1);
        }
        console.log('\n✅ La costura quedó cerrada:');
        console.log('   · el bus no saca al usuario de su módulo');
        console.log('   · el paso 5 (Afiliaciones) abre la ficha del trabajador');
        console.log('   · la ficha es transversal: se abre desde el pipeline del módulo 1');
        console.log('=======================================');
    });
}).catch(function (e) {
    console.error('ERROR en la corrida:', (e && (e.stack || e.message)) || String(e));
    process.exit(1);
});
