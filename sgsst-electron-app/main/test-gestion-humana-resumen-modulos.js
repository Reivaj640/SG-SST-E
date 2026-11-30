// test-gestion-humana-resumen-modulos.js
// 📦1139 · Gestión Humana se parte en dos módulos: el RESUMEN (home) también
// tiene que ser de un módulo, no del módulo viejo.
//
// -- Por que este test existe --
// Cuando la Fase A partió el módulo, se bifurcó el GRID DE AREAS del home y
// (en la Fase C) el Dashboard, pero el RESUMEN siguió igual en los dos
// módulos: las mismas 3 tarjetas (todas de contratación) y el mismo hero
// ("trabajadores activos"). Peor: el pie de esas tarjetas saltaba DIRECTO a
// la vista (sin pasar por el bus validado de la 📦1138), así que desde
// "Gestión del Personal" se entraba a "Contratación", que es del módulo 1.
//
// Lo que este test fija:
//   1. CADA MÓDULO TIENE SU RESUMEN: el de ingreso mide el proceso de
//      ingreso; el de personal, la vida del trabajador.
//   2. LAS 3 TARJETAS SON DEL MÓDULO y su pie abre una vista DE SU PERFIL.
//   3. EL PIE PASA POR EL CAMINO VALIDADO: una vista ajena no navega, avisa.
//   4. EL HOME NUNCA MONTA UNA VISTA DE OTRO MÓDULO (el blindaje).
//   5. CADA MÓDULO PIDE SOLO SUS FUENTES (no se cargan datos para nada).
//
// -- Por que hay mordidas --
// Un test que solo dice "no está" no prueba nada. Las mordidas son mutaciones
// del código real que DEBEN hacer caer este test.
//
// Uso: node main/test-gestion-humana-resumen-modulos.js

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
    // 📦1142 · El helper de las CARDS v2 (la ventana de 12 meses vive ahi y
    // el home delega en el).
    helper: leer('modules/gestion-humana/shared/kpi-cards.js'),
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

// -- Datos de muestra --------------------------------------------------------
function mesRelative(n) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - n);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-01';
}
function hoyIso() {
    const d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}
function diasDesplaza(dias) {
    const d = new Date();
    d.setDate(d.getDate() + dias);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}

const CONTRATACIONES = [
    { id: 'c1', estado: 'en_proceso', memoFecha: mesRelative(1), createdAt: mesRelative(1) },
    { id: 'c2', estado: 'completado', s400Fecha: mesRelative(2), updatedAt: mesRelative(2) },
    { id: 'c3', estado: 'cancelado', updatedAt: mesRelative(3) }
];
const PERSONALES = [
    { id: 'bp1', nombres: 'Ana', estado: 'activo', eps: 'EPS SANA', pension: 'PENSION', arl: 'ARL', cajaCompensacion: 'CAJA', epsFecha: mesRelative(2), pensionFecha: mesRelative(2), arlFecha: mesRelative(1), cajaFecha: mesRelative(1) },
    { id: 'bp2', nombres: 'Luis', estado: 'activo', eps: 'EPS SANA', pension: 'PENSION', arl: 'ARL', epsFecha: mesRelative(1), pensionFecha: mesRelative(1), arlFecha: mesRelative(1) },
    { id: 'bp3', nombres: 'Sara', estado: 'activo' }
];
const VACACIONES = [
    { id: 'v1', fechaInicio: mesRelative(1), fechaFin: mesRelative(1), estado: 'aprobada' },
    { id: 'v2', fechaInicio: hoyIso(), fechaFin: diasDesplaza(5), estado: 'aprobada' },
    { id: 'v3', fechaInicio: mesRelative(13), fechaFin: mesRelative(13), estado: 'aprobada' }
];
const PERMISOS = [
    { id: 'p1', tipo: 'incapacidad', fechaInicio: mesRelative(2), fechaFin: mesRelative(2), estado: 'activo' }
];

// -- Un elemento de DOM que no explota ---------------------------------------
function elDom() {
    return {
        className: '', innerHTML: '', textContent: '', style: {}, children: [],
        setAttribute: function () { }, getAttribute: function () { return null; },
        appendChild: function (c) { this.children.push(c); return c; },
        querySelector: function () { return null; },
        querySelectorAll: function () { return []; },
        addEventListener: function () { },
        classList: { add: function () { }, remove: function () { }, toggle: function () { } }
    };
}

// -- El HOME real en un vm, con las fuentes de datos registradas -------------
function homeEnVm(A, modulo, conDatos) {
    const sandbox = {
        console: { log: function () { }, warn: function () { }, error: function () { } },
        setTimeout: function (fn, ms) { return setTimeout(fn, Math.min(typeof ms === 'number' ? ms : 0, 5)); },
        clearTimeout: clearTimeout,
        document: {
            body: { style: {} },
            querySelector: function () { return null; },
            createElement: function () { return elDom(); }
        },
        fetch: function () { return Promise.resolve({ ok: false }); },
        Promise: Promise, Math: Math, Date: Date, JSON: JSON, Number: Number, String: String,
        Array: Array, Object: Object, Boolean: Boolean, RegExp: RegExp, Error: Error,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Map: Map, Set: Set,
        Intl: Intl, innerWidth: 1280
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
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

    // 📦1139 · Las fuentes de datos: cada una deja rastro de que la pidieron.
    sandbox.pedidos = [];
    const api = {
        ghListContrataciones: function () {
            sandbox.pedidos.push('ghListContrataciones');
            return Promise.resolve({ success: true, data: { count: CONTRATACIONES.length, contrataciones: CONTRATACIONES } });
        },
        ghListPersonal: function () {
            sandbox.pedidos.push('ghListPersonal');
            return Promise.resolve({ success: true, data: { count: PERSONALES.length, personales: PERSONALES } });
        },
        ghListExpedientes: function () {
            sandbox.pedidos.push('ghListExpedientes');
            return Promise.resolve({ success: true, data: { count: 5, kpis: { expedientesCompletos: 2, documentosTotales: 9 } } });
        },
        ghListVacaciones: function () {
            sandbox.pedidos.push('ghListVacaciones');
            return Promise.resolve({ success: true, data: { count: VACACIONES.length, vacaciones: VACACIONES } });
        },
        ghListPermisos: function () {
            sandbox.pedidos.push('ghListPermisos');
            return Promise.resolve({ success: true, data: { count: PERMISOS.length, permisos: PERMISOS } });
        }
    };
    if (conDatos) sandbox.electronAPI = api;

    vm.createContext(sandbox);
    // 📦1142 · El helper se carga ANTES del home: el home delega en el la
    // ventana de 12 meses, la curva y el marcado de la card.
    vm.runInContext(A.helper, sandbox, { filename: 'shared/kpi-cards.js' });
    vm.runInContext(A.home, sandbox, { filename: 'gestion-humana-home.js' });

    const cont = {
        innerHTML: '', style: {}, children: [],
        appendChild: function (c) { this.children.push(c); return c; },
        querySelector: function () { return null; },
        querySelectorAll: function () { return []; }
    };
    const home = new sandbox.window.GestionHumanaHome(cont, modulo, [], 'EMPRESA DEMO');
    return { home: home, sandbox: sandbox, cont: cont };
}

// -- La corrida ----------------------------------------------------------------
async function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    const home = A.home || '';
    const idx = A.idx || '';

    let h1 = null, h2 = null, hv = null;
    try {
        h1 = homeEnVm(A, N1, true);
        h2 = homeEnVm(A, N2, true);
        hv = homeEnVm(A, 'Gestión Humana', true);   // el nombre viejo
    } catch (e) {
        ok('1-4) el home real carga', false, e.message);
    }

    if (h1 && h2 && hv) {
        /* ══ 1 · CADA MÓDULO TIENE SU RESUMEN ══ */
        ok('1) el módulo 1 es el resumen de INGRESO y el 2 el de PERSONAL',
            h1.home._resumenTipo() === 'ingreso' &&
            h2.home._resumenTipo() === 'personal',
            h1.home._resumenTipo() + '/' + h2.home._resumenTipo());

        ok('2) el nombre viejo (sin perfil) cae en el resumen de personal',
            hv.home._resumenTipo() === 'personal', hv.home._resumenTipo());

        /* ══ 2 · LAS 3 TARJETAS SON DEL MÓDULO ══ */
        const m1 = h1.home._metricasResumen();
        const m2 = h2.home._metricasResumen();

        ok('3) el módulo 1 mide el proceso de ingreso',
            m1.length === 3 &&
            m1[0].clave === 'enproceso' && m1[1].clave === 'completados' && m1[2].clave === 'cancelados',
            m1.map(function (x) { return x.clave; }).join(','));

        ok('4) el módulo 2 NO muestra las tarjetas de contratación',
            m2.length === 3 &&
            m2.map(function (x) { return x.clave; }).indexOf('enproceso') < 0 &&
            m2.map(function (x) { return x.clave; }).indexOf('cancelados') < 0,
            m2.map(function (x) { return x.clave; }).join(','));

        ok('5) el módulo 2 mide lo suyo (afiliación, expedientes, ausencias)',
            m2[0].clave === 'afiliados' && m2[1].clave === 'expedientes' && m2[2].clave === 'ausencias',
            m2.map(function (x) { return x.clave; }).join(','));

        /* ══ 3 · CADA PIE ABRE UNA VISTA DE SU PERFIL ══ */
        const piesM1 = m1.map(function (x) { return x.vista; });
        const piesM2 = m2.map(function (x) { return x.vista; });
        const perfilM1 = h1.home._navItems().map(function (i) { return i.id; });
        const perfilM2 = h2.home._navItems().map(function (i) { return i.id; });

        ok('6) los pies del módulo 1 son vistas de su perfil',
            piesM1.every(function (v) { return perfilM1.indexOf(v) >= 0; }),
            piesM1.join(',') + ' | perfil: ' + perfilM1.join(','));

        ok('7) los pies del módulo 2 son vistas de su perfil',
            piesM2.every(function (v) { return perfilM2.indexOf(v) >= 0; }),
            piesM2.join(',') + ' | perfil: ' + perfilM2.join(','));

        ok('8) NINGÚN pie del módulo 2 lleva a "Contratación" (es del módulo 1)',
            piesM2.indexOf('contratacion') < 0, piesM2.join(','));

        /* ══ 4 · EL PIE PASA POR EL CAMINO VALIDADO ══ */
        h2.sandbox.toasts.length = 0;
        h2.home.currentView = 'home';
        h2.home._irAVista('contratacion');
        ok('9) el pie NO saca al usuario de su módulo',
            h2.home.currentView === 'home', 'quedo en ' + h2.home.currentView);
        ok('10) y le dice en qué módulo está esa vista',
            h2.sandbox.toasts.length > 0 && String(h2.sandbox.toasts[0]).indexOf(N1) >= 0,
            h2.sandbox.toasts.join(' | '));

        h2.home.currentView = 'home';
        h2.home._irAVista('vacaciones');
        ok('11) el pie sí abre las vistas de su propio módulo',
            h2.home.currentView === 'vacaciones', 'quedo en ' + h2.home.currentView);

        ok('12) el pie del home llama al camino validado',
            /pie\.addEventListener\('click', function \(\) \{\s*self\._irAVista\(m\.vista\);/.test(home));

        /* ══ 5 · EL BLINDAJE ══ */
        h2.sandbox.toasts.length = 0;
        h2.home.currentView = 'contratacion';
        try { h2.home._renderViewInto(h2.cont); } catch (e) { /* el render puede pedir mas DOM: el guard ya corrio */ }
        ok('13) el home NO monta una vista de otro módulo',
            h2.home.currentView === 'home', 'quedo en ' + h2.home.currentView);
        ok('14) y avisa dónde está esa vista',
            h2.sandbox.toasts.length > 0 && String(h2.sandbox.toasts[0]).indexOf(N1) >= 0,
            h2.sandbox.toasts.join(' | '));

        /* ══ 6 · CADA MÓDULO PIDE SOLO SUS FUENTES ══ */
        h1.sandbox.pedidos.length = 0;
        await h1.home._loadKpis();
        const pedM1 = h1.sandbox.pedidos.slice();
        ok('15) el módulo 1 pide solo el pipeline',
            pedM1.indexOf('ghListContrataciones') >= 0 &&
            pedM1.indexOf('ghListPersonal') < 0 &&
            pedM1.indexOf('ghListVacaciones') < 0 &&
            pedM1.indexOf('ghListPermisos') < 0 &&
            pedM1.indexOf('ghListExpedientes') < 0,
            pedM1.join(','));

        h2.sandbox.pedidos.length = 0;
        await h2.home._loadKpis();
        const pedM2 = h2.sandbox.pedidos.slice();
        ok('16) el módulo 2 pide solo sus fuentes (y NO el pipeline)',
            pedM2.indexOf('ghListPersonal') >= 0 &&
            pedM2.indexOf('ghListExpedientes') >= 0 &&
            pedM2.indexOf('ghListVacaciones') >= 0 &&
            pedM2.indexOf('ghListPermisos') >= 0 &&
            pedM2.indexOf('ghListContrataciones') < 0,
            pedM2.join(','));

        /* ══ 7 · LOS NÚMEROS SON LOS DEL DATO ══ */
        ok('17) el módulo 1 cuenta los procesos por estado',
            h1.home.kpis.contratacionesTotal === 3 &&
            h1.home.kpis.contratacionesEnProceso === 1 &&
            h1.home.kpis.completados === 1 &&
            h1.home.kpis.cancelados === 1,
            JSON.stringify(h1.home.kpis.contratacionesTotal) + '/' + h1.home.kpis.contratacionesEnProceso);

        ok('18) el módulo 2 cuenta los afiliados con las 4 (EPS, pensión, ARL y caja)',
            h2.home.kpis.personalTotal === 3 && h2.home.kpis.afiliadosCompletos === 1,
            'total=' + h2.home.kpis.personalTotal + ' afiliados=' + h2.home.kpis.afiliadosCompletos);

        ok('19) el módulo 2 usa los KPIs globales de expedientes',
            h2.home.kpis.expedientesTotal === 5 && h2.home.kpis.expedientesCompletos === 2,
            'total=' + h2.home.kpis.expedientesTotal + ' completos=' + h2.home.kpis.expedientesCompletos);

        ok('20) el módulo 2 cuenta las ausencias de los últimos 12 meses (y las en curso)',
            h2.home.kpis.ausenciasTotal === 3 &&
            h2.home.kpis.ausenciasTotalGeneral === 4 &&
            h2.home.kpis.ausenciasEnCurso === 1,
            '12m=' + h2.home.kpis.ausenciasTotal + ' todas=' + h2.home.kpis.ausenciasTotalGeneral +
            ' enCurso=' + h2.home.kpis.ausenciasEnCurso);

        /* ══ 8 · EL HERO ES DEL MÓDULO ══ */
        ok('21) el hero del módulo 1 habla de procesos y el del 2 de trabajadores',
            /esIngreso \? 'El ingreso, bajo control' : 'Talento humano bajo control'/.test(home) &&
            /esIngreso \? 'procesos en curso' : 'trabajadores activos'/.test(home));

        /* ══ 9 · LA INTEGRIDAD ══ */
        const cjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/;
        ok('22) sin CJK, cirilico ni hangul en lo que se toco',
            !cjk.test(home) && !cjk.test(A.helper));
        ok('23) el EOL del home es LF puro',
            eolDe(home) === 'lf' && eolDe(A.helper) === 'lf', eolDe(home));
        ok('24) el home compila', compila(home));
        ok('25) el index.html carga el home con el sello nuevo',
            /gestion-humana-home\.js\?v=GH-20261130-cards-v2/.test(idx));
    }

    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(function (c2) { return !c2.c; }).map(function (c2) { return c2.n + (c2.e ? '  [' + c2.e + ']' : ''); })
    };
}

// -- Las mordidas --------------------------------------------------------------
const MORDIDAS = [
    {
        nombre: 'el módulo 2 toma el resumen de ingreso',
        muta: function (A) {
            A.home = mutar(A.home,
                "subtitulo: 'Gestión del personal',\n    resumen: 'personal'",
                "subtitulo: 'Gestión del personal',\n    resumen: 'ingreso'");
        }
    },
    {
        nombre: 'el pie vuelve a saltar sin validar',
        muta: function (A) {
            A.home = mutar(A.home,
                "    if (!this._vistaEsDelModulo(vista)) {\n" +
                "      this._avisarVistaAjena(vista);\n" +
                "      return;\n" +
                "    }",
                "    if (false) {\n" +
                "      this._avisarVistaAjena(vista);\n" +
                "      return;\n" +
                "    }");
        }
    },
    {
        nombre: 'el blindaje del home desaparece',
        muta: function (A) {
            A.home = mutar(A.home,
                "    if (this.currentView !== 'home' && !this._vistaEsDelModulo(this.currentView)) {",
                "    if (false) {");
        }
    },
    {
        nombre: 'una tarjeta del módulo 2 apunta a Contratación',
        muta: function (A) {
            A.home = mutar(A.home,
                "        pieTexto: 'Ver Carpetas',\n        vista: 'carpetas'",
                "        pieTexto: 'Ver Carpetas',\n        vista: 'contratacion'");
        }
    },
    {
        nombre: 'el módulo 2 deja de pedir el padrón',
        muta: function (A) {
            A.home = mutar(A.home,
                "          pedir(api.ghListPersonal),",
                "          pedir(api.ghListNoExiste),");
        }
    },
    {
        nombre: 'el módulo 1 pide los datos del personal',
        muta: function (A) {
            A.home = mutar(A.home,
                "        var r2 = await pedir(api.ghListContrataciones);",
                "        var r2 = await pedir(api.ghListPersonal);");
        }
    },
    {
        nombre: 'el hero del módulo 2 habla de procesos',
        muta: function (A) {
            A.home = mutar(A.home,
                "    var heroLabel = esIngreso ? 'procesos en curso' : 'trabajadores activos';",
                "    var heroLabel = 'procesos en curso';");
        }
    },
    {
        nombre: 'la afiliacion se cuenta con la EPS sola',
        muta: function (A) {
            A.home = mutar(A.home,
                "    return !!(p.eps && p.pension && p.arl && p.cajaCompensacion);",
                "    return !!p.eps;");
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
        console.log('\n✅ El Resumen quedó por módulo:');
        console.log('   · el módulo 1 mide el ingreso; el módulo 2, la vida del trabajador');
        console.log('   · cada tarjeta abre una vista de SU módulo');
        console.log('   · el pie y el home nunca sacan al usuario de su módulo');
        console.log('=======================================');
    });
}).catch(function (e) {
    console.error('ERROR en la corrida:', (e && (e.stack || e.message)) || String(e));
    process.exit(1);
});
