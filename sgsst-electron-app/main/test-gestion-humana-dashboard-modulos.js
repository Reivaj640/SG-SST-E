// test-gestion-humana-dashboard-modulos.js
// 📦1137 · Gestión Humana se parte: el DASHBOARD también se parte.
//
// -- Por que este test existe --
// Los dos módulos comparten el mismo componente de dashboard, pero NO deben
// mostrar lo mismo:
//   · "Selección y Contratación" → métricas de INGRESO (candidatos, pipeline,
//     estados, ingresos por mes) y los accesos rápidos de su módulo.
//   · "Gestión del Personal"      → métricas de PERSONAL y AUSENCIAS.
// Antes los dos veían el dashboard de personal, y 3 de los 4 accesos rápidos
// mandaban a vistas del módulo equivocado.
//
// Lo que este test fija:
//   1. EL PERFIL: el dashboard sabe en qué módulo está (y el nombre viejo cae
//      en el perfil de personal, que es como venía).
//   2. LO QUE PIDE: cada módulo pide SOLO las fuentes que usa (antes se pedían
//      las 4 siempre y "vacaciones" se descartaba).
//   3. LO QUE MUESTRA: KPIs y charts de su módulo; la fila de charts que no
//      toca queda oculta.
//   4. LOS ENLACES: cada acceso rápido apunta a una vista del PROPIO módulo
//      (el perfil del home es la lista de vistas válidas).
//
// -- Por que hay mordidas --
// Un test que solo dice "no está" no prueba nada. Las mordidas son mutaciones
// del código real que DEBEN hacer caer este test.
//
// Uso: node main/test-gestion-humana-dashboard-modulos.js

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
    db: leer('modules/gestion-humana/dashboard/index.js'),
    dbHtml: leer('modules/gestion-humana/dashboard/index.html'),
    home: leer('modules/gestion-humana/gestion-humana-home.js'),
    // 📦1142 · El helper de las CARDS v2 (la ventana de 12 meses vive ahi).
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

// -- Los ids de los charts, para comparar el HTML con su fallback inline ----
function idsDeCharts(html) {
    const ids = [];
    const re = /id="(db-chart-[a-z-]+)"/g;
    let m;
    while ((m = re.exec(String(html || ''))) !== null) {
        if (ids.indexOf(m[1]) < 0) ids.push(m[1]);
    }
    return ids.sort();
}

// -- Los numeros que pintan las barras de un chart ------------------------
function valoresDe(html, clase) {
    // 📦1137 · El flag 'g' es OBLIGATORIO: sin el, `exec` siempre arranca en
    // 0 y devuelve el primer match una y otra vez (bucle infinito).
    const re = new RegExp(clase + '">(\\d+)', 'g');
    const out = [];
    let m;
    while ((m = re.exec(String(html || ''))) !== null) {
        if (m[0].length === 0) break;
        out.push(m[1]);
    }
    return out;
}

// -- Las vistas que el home le da a cada módulo (la lista de destinos válidos)
function vistasDe(home, modulo) {
    const esc = String(modulo).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp("'" + esc + "':\\s*\\{\\s*\\n?\\s*vistas:\\s*\\[([^\\]]*)\\]");
    const m = re.exec(String(home || ''));
    if (!m) return null;
    return m[1].split(',').map(function (s) {
        return s.trim().replace(/^['"]|['"]$/g, '');
    }).filter(Boolean);
}

// -- Un contenedor minimo para los charts, las KPIs y los accesos rápidos ---
function contenedorFalso() {
    const nodos = {};
    function nodo(id) {
        if (!nodos[id]) {
            nodos[id] = {
                id: id, innerHTML: '', textContent: '', style: {},
                querySelector: function () { return null; },
                querySelectorAll: function () { return []; },
                children: [],
                appendChild: function (hijo) { this.children.push(hijo); this.innerHTML += hijo.innerHTML; },
                setAttribute: function () { },
                getAttribute: function (n) { return n === 'data-row' ? (id === 'row-personal' ? 'personal' : id === 'row-ingreso' ? 'ingreso' : null) : null; }
            };
        }
        return nodos[id];
    }
    const filas = [nodo('row-personal'), nodo('row-personal'), nodo('row-ingreso'), nodo('row-ingreso')];
    // Los nodos que el dashboard busca por id: si no existen, el componente
    // se sale por el `if (!x) return` y no pinta nada.
    ['db-kpi-bar', 'db-quick-access', 'db-quick-access-grid',
     'db-chart-cargo', 'db-chart-estado', 'db-chart-antiguedad', 'db-chart-eps',
     'db-chart-etapas', 'db-chart-pipeline', 'db-chart-estados-proceso', 'db-chart-ingresos-mes'
    ].forEach(nodo);
    return {
        nodos: nodos,
        filas: filas,
        querySelector: function (sel) {
            if (sel.charAt(0) === '#') return nodos[sel.slice(1)] || null;
            // 📦1146 · La seccion de accesos rapidos se busca por clase (es lo
            // que hace el dashboard para ocultarla en el modulo de personal).
            if (sel === '.db-quick-access') return nodos['db-quick-access'] || null;
            return null;
        },
        querySelectorAll: function (sel) {
            if (sel === '.db-charts-row[data-row]') return filas;
            return [];
        }
    };
}

// -- El componente REAL en un vm (con electronAPI y GHKPIBar de mentira) -----
function dashboardEnVm(A, modulo, datos) {
    const sandbox = {
        console: { log: function () { }, warn: function () { }, error: function () { } },
        setTimeout: function (fn, ms) { return setTimeout(fn, Math.min(typeof ms === 'number' ? ms : 0, 5)); },
        clearTimeout: clearTimeout,
        document: {
            body: { style: {} },
            createElement: function () {
                return {
                    className: '', innerHTML: '', onclick: null, style: {},
                    setAttribute: function () { }, getAttribute: function () { return null; }, appendChild: function () { }
                };
            }
        },
        Promise: Promise, Math: Math, Date: Date, JSON: JSON, Number: Number, String: String,
        Array: Array, Object: Object, Boolean: Boolean, RegExp: RegExp, Error: Error,
        isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, Map: Map, Set: Set,
        Intl: Intl,
        CustomEvent: function (t, o) { this.type = t; this.detail = o && o.detail; }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.Intl = Intl;
    // electronAPI: cada llamada deja rastro (para probar qué pide cada módulo).
    // 📦1137 · El rastro es un STRING, no un array: un array asignado al
    // sandbox queda contextualizado y después `length = 0` revienta con
    // "Invalid array length".
    sandbox.pedido = '';
    function poner(nombre, filas) {
        return function () {
            sandbox.pedido += nombre + ',';
            return Promise.resolve({ success: true, data: filas });
        };
    }
    sandbox.electronAPI = {
        ghListPersonal: poner('personal', { personales: datos.personales || [] }),
        ghListContrataciones: poner('contrataciones', { contrataciones: datos.contrataciones || [] }),
        ghListVacaciones: poner('vacaciones', { vacaciones: datos.vacaciones || [] }),
        ghListPermisos: poner('permisos', { permisos: datos.permisos || [] })
    };
    // Las KPIs y las vistas que salen por el bus se guardan FUERA del
    // sandbox (en una captura normal): si vivieran en el sandbox, sus
    // arrays quedarían contextualizados.
    const capturas = { kpis: null, vistas: '' };
    sandbox.GHKPIBar = {
        render: function (bar, kpis) { capturas.kpis = kpis; }
    };
    sandbox.dispatchEvent = function (e) {
      if (e && e.detail && e.detail.view) capturas.vistas += e.detail.view + ',';
      return true;
    };

    vm.createContext(sandbox);
    // 📦1142 · El helper se carga ANTES del dashboard: el modulo de ingreso
    // pinta sus cards con el (la ventana de 12 meses vive ahi).
    vm.runInContext(A.helper, sandbox, { filename: 'shared/kpi-cards.js' });
    vm.runInContext(A.db, sandbox, { filename: 'dashboard/index.js' });
    const cont = contenedorFalso();
    const inst = new sandbox.window.DashboardComponent(cont, 'EMPRESA DEMO', modulo, 'Dashboard', function () { });
    return { inst: inst, sandbox: sandbox, cont: cont, capturas: capturas };
}

// -- La muestra: procesos en las 6 etapas + estados ---------------------------
function MUESTRA() {
    // 📦1137 · Las fechas son RELATIVAS a hoy: el chart de "ingresos por
    // mes" mira los ultimos 6 meses, y una fecha fija (diciembre) se
    // quedaba fuera.
    function hace(dias) {
        var d = new Date();
        d.setDate(d.getDate() - dias);
        return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
    function ct(id, paso, estado, extra) {
        return Object.assign({
            id: id, nombres: 'Ana', apellidos: 'Restrepo', cargo: 'Operaria',
            fechaIngreso: hace(0), sedeId: 'sede-1',
            empresaUsuaria: 'EMPRESA DEMO', pasoActual: paso, estado: estado
        }, extra || {});
    }
    return {
        contrataciones: [
            ct('c1', 1, 'en_proceso', { fechaIngreso: hace(0) }),
            ct('c2', 2, 'en_proceso', { fechaIngreso: hace(20) }),
            ct('c3', 3, 'en_proceso', { fechaIngreso: hace(50) }),
            ct('c4', 4, 'en_proceso', { fechaIngreso: hace(80) }),
            ct('c5', 5, 'en_proceso', { fechaIngreso: hace(120) }),
            ct('c6', 6, 'en_proceso', { fechaIngreso: hace(200) }),
            ct('c7', 6, 'completado', { fechaIngreso: hace(30) }),
            ct('c8', 2, 'cancelado', { fechaIngreso: hace(10) })
        ],
        personales: [
            { id: 'bp-1', nombres: 'Ana', apellidos: 'Restrepo', cargo: 'Operaria', estado: 'activo', eps: 'EPS SURA' },
            { id: 'bp-2', nombres: 'Luis', apellidos: 'Castro', cargo: 'Supervisor', estado: 'activo', eps: 'EPS SURA' },
            { id: 'bp-3', nombres: 'Sara', apellidos: 'Gomez', cargo: 'Auxiliar', estado: 'retirado', eps: 'EPS NUEVA' }
        ],
        vacaciones: [{ id: 'v-1' }, { id: 'v-2' }],
        permisos: [{ id: 'pm-1', estado: 'activo' }]
    };
}

// -- La corrida ----------------------------------------------------------------
function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    const db = A.db || '';
    const dbHtml = A.dbHtml || '';
    const home = A.home || '';
    const idx = A.idx || '';

    /* ══ 1 · EL PERFIL ══ */
    ok('1) el dashboard exporta su clase y sabe en que modulo esta',
        db.indexOf('window.DashboardComponent = DashboardComponent;') >= 0 &&
        /_perfil\(\)\s*\{\s*return this\.moduleName === 'Selección y Contratación' \? 'ingreso' : 'personal';/.test(db),
        'el perfil decide que se muestra');

    ok('2) el modulo 1 tiene el perfil de ingreso y el 2 el de personal',
        db.indexOf("'Selección y Contratación' ? 'ingreso' : 'personal'") >= 0);

    ok('3) el nombre viejo (Gestion Humana) cae en el perfil de personal',
        db.indexOf("? 'ingreso' : 'personal'") >= 0,
        'si el nombre no es el modulo 1, es personal (como venia)');

    /* ══ 2 · LO QUE PIDE ══ */
    const bloqueIngreso = /if \(this\._perfil\(\) === 'ingreso'\) \{([\s\S]*?)\n      \} else \{/.exec(db);
    ok('4) el modulo de ingreso pide SOLO contrataciones',
        !!bloqueIngreso &&
        bloqueIngreso[1].indexOf('ghListContrataciones') >= 0 &&
        bloqueIngreso[1].indexOf('ghListPersonal') < 0 &&
        bloqueIngreso[1].indexOf('ghListVacaciones') < 0 &&
        bloqueIngreso[1].indexOf('ghListPermisos') < 0,
        'antes pedia las 4 fuentes y descartaba vacaciones');

    ok('5) el modulo de personal NO pide contrataciones',
        /} else \{[\s\S]{0,600}ghListPersonal[\s\S]{0,400}ghListVacaciones[\s\S]{0,400}ghListPermisos/.test(db) &&
        /} else \{[\s\S]{0,700}ghListContrataciones/.test(db) === false);

    /* ══ 3 · LAS FILAS DE CHARTS ══ */
    const filasIngreso = (dbHtml.match(/data-row="ingreso"/g) || []).length;
    const filasPersonal = (dbHtml.match(/data-row="personal"/g) || []).length;
    ok('6) el HTML declara las 2 filas de cada modulo',
        filasIngreso === 2 && filasPersonal === 2,
        'ingreso=' + filasIngreso + ' personal=' + filasPersonal);

    const idsIngreso = ['db-chart-etapas', 'db-chart-pipeline', 'db-chart-estados-proceso', 'db-chart-ingresos-mes'];
    ok('7) el HTML tiene los 4 charts del modulo de ingreso',
        idsIngreso.every(function (id) { return dbHtml.indexOf('id="' + id + '"') >= 0; }),
        idsIngreso.filter(function (id) { return dbHtml.indexOf('id="' + id + '"') < 0; }).join(','));

    ok('8) el fallback inline declara los MISMOS charts que el HTML',
        JSON.stringify(idsDeCharts(dbHtml)) === JSON.stringify(idsDeCharts(db)),
        idsDeCharts(dbHtml).join(',') + ' vs ' + idsDeCharts(db).join(','));

    ok('9) el render oculta la fila del otro modulo con display (no con [hidden])',
        /row\.style\.display = deIngreso === esIngreso \? '' : 'none';/.test(db) &&
        db.indexOf("row.setAttribute('hidden'") < 0,
        'la fila es un grid: el atributo hidden no gana contra display');

    /* ══ 4 · EL COMPONENTE REAL ══ */
    const mod1 = 'Selección y Contratación';
    const mod2 = 'Gestión del Personal';
    let db1 = null, db2 = null;
    try {
        db1 = dashboardEnVm(A, mod1, MUESTRA());
        db2 = dashboardEnVm(A, mod2, MUESTRA());
    } catch (e) {
        ok('10-20) los componentes reales cargan', false, e.message);
    }

    if (db1 && db2) {
        ok('10) el modulo 1 se identifica como ingreso y el 2 como personal',
            db1.inst._perfil() === 'ingreso' && db2.inst._perfil() === 'personal',
            db1.inst._perfil() + '/' + db2.inst._perfil());

        
        // ── lo que pide cada uno ──
        db1.sandbox.pedido = '';
        db2.sandbox.pedido = '';
        const listo1 = db1.inst._load();
        const listo2 = db2.inst._load();

        return listo1.then(function () { return listo2; }).then(function () {
            const pedidas1 = db1.sandbox.pedido.replace(/,$/, '');
            const pedidas2 = db2.sandbox.pedido.replace(/,$/, '');
            ok('11) el modulo 1 pide solo contrataciones',
                pedidas1 === 'contrataciones', pedidas1);
            ok('12) el modulo 2 pide personal, vacaciones y permisos (NO contrataciones)',
                pedidas2.indexOf('contrataciones') < 0 && pedidas2.indexOf('personal') >= 0 &&
                pedidas2.indexOf('vacaciones') >= 0 && pedidas2.indexOf('permisos') >= 0, pedidas2);

            
            // ── los KPIs ──
            db1.inst._renderKpis();
            db2.inst._renderKpis();
            const kpis1 = db1.capturas.kpis || [];
            const kpis2 = db2.capturas.kpis || [];
            const etiquetas1 = kpis1.map(function (k) { return k.label; });
            const etiquetas2 = kpis2.map(function (k) { return k.label; });
            // 📦1142 · El modulo 1 ya NO pinta la barra de KPIs: pinta las 3
            // CARDS v2 del pipeline. La barra es del modulo 2 (que no cambia).
            const cards1 = db1.cont.nodos['db-kpi-bar'].innerHTML;
            ok('13) el modulo 1 pinta las 3 CARDS v2 del pipeline (no la barra)',
                (cards1.match(/<article class="gh-metric gh-metric--v2/g) || []).length === 3 &&
                (cards1.match(/class="gh-metric__foot"/g) || []).length === 3 &&
                cards1.indexOf('Total Personal') < 0 &&
                etiquetas1.length === 0,
                (cards1.match(/gh-metric__label">([^<]*)/g) || []).join(' | '));
            // 📦1145 · El modulo 2 ya NO pinta la barra: ahora pinta sus 3
            // CARDS v2 con la historia del trabajador.
            const cards2 = db2.cont.nodos['db-kpi-bar'].innerHTML;
            const rot2 = (cards2.match(/gh-metric__label">([^<]*)/g) || []).map(function (s) { return s.split('">')[1]; });
            ok('14) el modulo 2 pinta las 3 CARDS v2 del personal (no la barra)',
                (cards2.match(/<article class="gh-metric gh-metric--v2/g) || []).length === 3 &&
                rot2.indexOf('Total personal') >= 0 && rot2.indexOf('Ausencias de hoy') >= 0 &&
                rot2.indexOf('Vacaciones registradas') >= 0 &&
                rot2.indexOf('En proceso') < 0 && etiquetas2.length === 0,
                rot2.join(' | '));

            const k = db1.inst._computeKpis();
            ok('15) las metricas de ingreso cuentan bien',
                k.enSeleccion === 3 && k.enContratacion === 3 && k.procesosCompletados === 1 &&
                k.procesosCancelados === 1 && k.totalProcesos === 7 && k.ingresosEstaSemana === 1,
                JSON.stringify({ sel: k.enSeleccion, ctr: k.enContratacion, fin: k.procesosCompletados, can: k.procesosCancelados, tot: k.totalProcesos, semana: k.ingresosEstaSemana }));

            
            // ── los accesos rápidos ──
            db1.capturas.vistas = '';
            db2.capturas.vistas = '';
            db1.inst._renderQuickAccess();
            db2.inst._renderQuickAccess();
            const grid1 = db1.cont.nodos['db-quick-access-grid'];
            const grid2 = db2.cont.nodos['db-quick-access-grid'];
            const vistas1 = vistasDe(home, mod1) || [];
            const vistas2 = vistasDe(home, mod2) || [];
            ok('16) el modulo 1 tiene sus 3 accesos y el modulo 2 ya NO tiene accesos',
                grid1.children.length === 3 && grid2.children.length === 0 &&
                db2.cont.nodos['db-quick-access'].style.display === 'none',
                'm1=' + grid1.children.length + ' m2=' + grid2.children.length);
            // El onclick de cada acceso manda su vista al bus del shell.
            var destinos1 = [];
            grid1.children.forEach(function (card) {
                if (typeof card.onclick === 'function') card.onclick();
            });
            db1.capturas.vistas.split(',').filter(Boolean).forEach(function (v) { destinos1.push(v); });
            ok('17) cada acceso rapido manda al bus la vista que abre',
                destinos1.length === grid1.children.length &&
                destinos1.every(function (v) { return vistas1.indexOf(v) >= 0; }),
                destinos1.join(',') + ' | validas: ' + vistas1.join(','));

            // ── el bus ──
            const vistas1Ok = grid1.innerHTML.indexOf('Selección') >= 0 &&
                grid1.innerHTML.indexOf('Contratación') >= 0 &&
                grid1.innerHTML.indexOf('Vacaciones') < 0 && grid1.innerHTML.indexOf('Permisos') < 0;
            ok('18) el dashboard de ingreso NO ofrece vistas del modulo de personal',
                vistas1Ok, grid1.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\\s+/g, ' ').slice(0, 160));

            // 📦1146 · El modulo de personal ya no ofrece accesos rapidos.
            const vistas2Ok = grid2.children.length === 0 &&
                grid2.innerHTML.indexOf('Vacaciones') < 0 &&
                grid2.innerHTML.indexOf('Permisos y Estados') < 0 &&
                grid2.innerHTML.indexOf('Selección') < 0 && grid2.innerHTML.indexOf('Contratación') < 0;
            ok('19) el dashboard de personal NO ofrece accesos rapidos',
                vistas2Ok, grid2.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\\s+/g, ' ').slice(0, 160));

            ok('20) las vistas validas son las del perfil del home',
                vistas1.indexOf('seleccion') >= 0 && vistas1.indexOf('contratacion') >= 0 &&
                vistas2.indexOf('vacaciones') >= 0 && vistas2.indexOf('permisos') >= 0,
                'm1=' + vistas1.join(',') + ' || m2=' + vistas2.join(','));

            
            // ── los charts de ingreso ──
            db1.inst._renderEtapasChart();
            db1.inst._renderPipelineChart();
            db1.inst._renderEstadosProcesoChart();
            db1.inst._renderIngresosMesChart();
            const etapas = db1.cont.nodos['db-chart-etapas'].innerHTML;
            
            const pipe = db1.cont.nodos['db-chart-pipeline'].innerHTML;
            const estados = db1.cont.nodos['db-chart-estados-proceso'].innerHTML;
            const meses = db1.cont.nodos['db-chart-ingresos-mes'].innerHTML;
            ok('21) el chart de etapas cuenta los candidatos por etapa',
                etapas.indexOf('Memo por recibir') >= 0 && etapas.indexOf('Por contactar') >= 0 &&
                etapas.indexOf('Exámenes por coordinar') >= 0 &&
                valoresDe(etapas, 'db-bar-row__value').join(',') === '1,1,1',
                valoresDe(etapas, 'db-bar-row__value').join(','));
            ok('22) el chart del pipeline cuenta las etapas de contratacion',
                pipe.indexOf('Firma de documentos') >= 0 && pipe.indexOf('Afiliaciones') >= 0 &&
                pipe.indexOf('Activación S400') >= 0, (pipe.match(/db-bar-row__value">(\d+)</g) || []).join(','));
            ok('23) el chart de estados cuenta en proceso, completados y cancelados',
                estados.indexOf('En proceso') >= 0 && estados.indexOf('Completados') >= 0 &&
                estados.indexOf('Cancelados') >= 0, (estados.match(/db-bar-vert__head">[^<]*<strong>(\d+)</g) || []).join(','));
            ok('24) el chart de ingresos por mes trae los 6 meses',
                valoresDe(meses, 'db-bar-row__value').length === 6, valoresDe(meses, 'db-bar-row__value').join(','));

            /* ══ 5 · LA INTEGRIDAD ══ */
            const cjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/;
            ok('25) sin CJK, cirilico ni hangul en lo que se toco',
                !cjk.test(db) && !cjk.test(dbHtml) && !cjk.test(home) && !cjk.test(A.helper));
            ok('26) el EOL de los archivos tocados es LF puro',
                eolDe(db) === 'lf' && eolDe(dbHtml) === 'lf' && eolDe(A.helper) === 'lf',
                eolDe(db) + '/' + eolDe(dbHtml) + '/' + eolDe(A.helper));
            ok('27) el dashboard compila', compila(db));
            ok('28) el index.html de la app carga el dashboard con el sello nuevo',
                /dashboard\/index\.js\?v=GH-20261130-cards-v5/.test(idx) &&
                /dashboard\/index\.css\?v=GH-20261130-cards-v4/.test(idx));

            return {
                total: checks.length,
                checks: checks,
                rojos: checks.filter(function (c) { return !c.c; }).map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
            };
        });
    }

    return Promise.resolve({
        total: checks.length,
        checks: checks,
        rojos: checks.filter(function (c) { return !c.c; }).map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
    });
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
        nombre: 'el dashboard deja de bifurcar',
        muta: function (A) {
            A.db = mutar(A.db,
                "return this.moduleName === 'Selección y Contratación' ? 'ingreso' : 'personal';",
                "return 'personal';");
        }
    },
    {
        nombre: 'el modulo 1 vuelve a pedir las 4 fuentes',
        muta: function (A) {
            A.db = mutar(A.db,
                "        var resC = await Promise.all([\n          pedir(api.ghListContrataciones)\n        ]);",
                "        var resC = await Promise.all([\n          pedir(api.ghListContrataciones), pedir(api.ghListPersonal), pedir(api.ghListVacaciones), pedir(api.ghListPermisos)\n        ]);");
        }
    },
    {
        nombre: 'el modulo 2 vuelve a pedir contrataciones',
        muta: function (A) {
            A.db = mutar(A.db,
                "          pedir(api.ghListPersonal),\n          pedir(api.ghListVacaciones),\n          pedir(api.ghListPermisos)",
                "          pedir(api.ghListPersonal),\n          pedir(api.ghListContrataciones),\n          pedir(api.ghListVacaciones),\n          pedir(api.ghListPermisos)");
        }
    },
    {
        nombre: 'los accesos rapidos cruzan de modulo',
        muta: function (A) {
            A.db = mutar(A.db,
                "title: 'Selección',         meta: k.enSeleccion + ' en selección',        view: 'seleccion' }",
                "title: 'Vacaciones',        meta: k.enSeleccion + ' en selección',        view: 'vacaciones' }");
        }
    },
    {
        nombre: 'la fila de ingreso desaparece del HTML',
        muta: function (A) {
            A.dbHtml = mutar(A.dbHtml,
                '  <div class="db-charts-row" data-row="ingreso">\n    <div class="db-chart-card">\n      <div class="db-chart-card__head">\n        <div class="db-chart-card__head-text">\n          <h3>Candidatos por Etapa</h3>',
                '  <div class="db-charts-row">\n    <div class="db-chart-card">\n      <div class="db-chart-card__head">\n        <div class="db-chart-card__head-text">\n          <h3>Candidatos por Etapa</h3>');
        }
    },
    {
        nombre: 'el fallback inline se desincroniza del HTML',
        muta: function (A) {
            A.db = mutar(A.db,
                "'<div class=\"db-chart-card\"><div class=\"db-chart-card__head\"><div class=\"db-chart-card__head-text\"><h3>Ingresos por Mes</h3><p>Últimos 6 meses</p></div></div><div id=\"db-chart-ingresos-mes\" class=\"db-chart-card__body\"></div></div>' +",
                "'<div class=\"db-chart-card\"><div class=\"db-chart-card__head\"><div class=\"db-chart-card__head-text\"><h3>Ingresos por Mes</h3><p>Ultimos 6 meses</p></div></div><div id=\"db-chart-ingresos-mes\" class=\"db-chart-card__body\"></div></div>' +");
            A.db = mutar(A.db,
                "'<div class=\"db-chart-card\"><div class=\"db-chart-card__head\"><div class=\"db-chart-card__head-text\"><h3>Procesos por Estado</h3><p>En proceso, completados y cancelados</p></div></div><div id=\"db-chart-estados-proceso\" class=\"db-chart-card__body\"></div></div>' +",
                "'<div class=\"db-chart-card\"><div class=\"db-chart-card__head\"><div class=\"db-chart-card__head-text\"><h3>Procesos por Estado</h3><p>En proceso</p></div></div><div class=\"db-chart-card__body\"></div></div>' +");
        }
    },
    {
        nombre: 'el chart de etapas no cuenta',
        muta: function (A) {
            A.db = mutar(A.db,
                "      if (porPaso[p] === undefined) porPaso[p] = 0;\n      porPaso[p]++;",
                "      if (porPaso[p] === undefined) porPaso[p] = 0;");
        }
    },
    {
        nombre: 'enSeleccion cuenta las etapas equivocadas',
        muta: function (A) {
            A.db = mutar(A.db,
                "enSeleccion: enProceso.filter(function (x) { return (x.pasoActual || 1) <= 3; }).length,",
                "enSeleccion: enProceso.filter(function (x) { return (x.pasoActual || 1) <= 4; }).length,");
        }
    },
    {
        nombre: 'la fila se oculta con el atributo hidden',
        muta: function (A) {
            A.db = mutar(A.db,
                "      row.style.display = deIngreso === esIngreso ? '' : 'none';",
                "      row.setAttribute('hidden', '');");
        }
    },
    {
        nombre: 'la card de ingreso se mezcla con las de personal',
        muta: function (A) {
            A.db = mutar(A.db,
                "        label: 'Procesos de ingreso',",
                "        label: 'Total Personal',");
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
    // 📦1137 · Las mordidas se corren UNA a una (correr es asincrona):
    // el reduce encadenaba mal y devolvia la ultima promesa.
    const salidas = [];
    let cadena = Promise.resolve();
    MORDIDAS.forEach(function (m) {
        cadena = cadena.then(function () {
            const A = Object.assign({}, ORIGINAL);
            // 📦1137 · Sin esta llamada la mordida no mutaba NADA y el
            // test corria siempre con el codigo original: ninguna mordida
            // podia morder.
            m.muta(A);
            return correr(A)
                .then(function (r) { salidas.push({ m: m, r: r }); })
                .catch(function (e) { salidas.push({ m: m, r: null, error: e }); });
        });
    });
    return cadena.then(function () { return salidas; }).then(function (salidas) {
        salidas.forEach(function (s) {
            if (s.error) {
                if (String(s.error.message || '').indexOf('la mutacion no aplico') === 0) {
                    console.log('   [FALLA] la mordida NO MUERDE (ni siquiera muto): ' + s.m.nombre);
                    mudas++;
                } else {
                    console.log('   [OK  ] ' + s.m.nombre + ' → el test se cae con excepcion (' + s.error.message + ')');
                }
                return;
            }
            if (!s.r || s.r.rojos.length === 0) {
                console.log('   [FALLA] la mordida NO MUERDE: ' + s.m.nombre);
                mudas++;
            } else {
                console.log('   [OK  ] ' + s.m.nombre + ' → ' + s.r.rojos.length + ' checks rojos');
            }
        });

        console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
        console.log('   ' + res.total + '/' + res.total + ' checks | ' + MORDIDAS.length + ' mordidas');
        if (mudas > 0) {
            console.log('\n❌ ' + mudas + ' mordidas no muerden: el test no esta probando lo que dice');
            process.exit(1);
        }
        console.log('\n✅ El dashboard se bifurca por módulo:');
        console.log('   · "Selección y Contratación" → métricas de ingreso y sus accesos');
        console.log('   · "Gestión del Personal" → métricas de personal (sin accesos rápidos)');
        console.log('   · cada módulo pide SOLO los datos que usa');
        console.log('=======================================');
    });
}).catch(function (e) {
    console.error('ERROR en la corrida:', (e && (e.stack || e.message)) || String(e));
    process.exitCode = 1;
});
