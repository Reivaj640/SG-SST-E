// main/test-dashboard-carpeta-1176.js
// 📦1176 · El Panel de Control NO se cae cuando la carpeta de la empresa no
// está (el Drive está desconectado o la carpeta se movió).
//
// -- Por qué este test existe --
// El owner vio en el Panel de Control un error crudo: "ENOENT: no such file
// or directory, access 'G:\...\3.2.1 Reporte de los accidentes de trabajo'".
// El panel se caía ENTERO por una carpeta que no estaba: no mostraba ni los
// KPIs que sí están en la base, y lo único que se veía era el error.
//
// Lo que este test fija:
//   1. Que la carpeta que falta NO tumba el panel (se avisa y se sigue).
//   2. Que el ENOENT crudo NUNCA sale en pantalla: sale una frase clara.
//   3. Que la traza queda en el log (sin ella un ENOENT no dice de dónde salió).
//   4. Que la vista dice el aviso chiquito, DESPUÉS del subtítulo que la
//      pisa (si va antes, el aviso no se ve).
//
// Uso: node main/test-dashboard-carpeta-1176.js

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
    main: leer('main.js'),
    renderer: leer('renderer.js')
};

// Mutar sin usar String.replace con $ (trampa del PROMPT.md).
function mutar(texto, antes, despues) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' + String(antes).slice(0, 70));
    }
    return partes.join(despues);
}

// El EOL de cada archivo está fijado por su test: las anclas de una
// mutación se arman con el EOL del archivo que se está mutando.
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
        if (esCJK || esCirilico || esHangul) malas.push({ cp: 'U+' + q.toString(16).toUpperCase() });
    }
    return malas;
}

// ═══════════════════════════════════════════════════════════════════
// EL HANDLER DEL PANEL, EXTRAÍDO DEL MAIN REAL Y EJECUTADO EN UN vm
// (trampa 358: el código mutado se EVALÚA, no se lee como texto)
// ═══════════════════════════════════════════════════════════════════

function extraerHandler(mainSrc) {
    const inicio = mainSrc.indexOf("ipcMain.handle('get-dashboard-summary'");
    if (inicio < 0) throw new Error('no se encontro el handler del panel');
    // Se corta por la llave que cierra la arrow function del handler.
    let i = mainSrc.indexOf('{', mainSrc.indexOf('=>', inicio));
    let nivel = 0;
    let fin = -1;
    for (let j = i; j < mainSrc.length; j++) {
        const ch = mainSrc[j];
        if (ch === '{') nivel++;
        else if (ch === '}') {
            nivel--;
            if (nivel === 0) { fin = j; break; }
        }
    }
    if (fin < 0) throw new Error('no se pudo cerrar el handler del panel');
    // El corte es en la llave que cierra la arrow function; la llamada
    // ipcMain.handle(...) necesita su paréntesis de cierre.
    return mainSrc.slice(inicio, fin + 1) + ')';
}

// Corre el handler del panel con la BD y el disco de mentira.
// carpetaExiste: si la carpeta de la empresa está o no.
// lanzaEnAlertas: si el cálculo de alertas revienta (con el error dado).
function correrPanel(mainSrc, opciones) {
    const op = opciones || {};
    const fuente = extraerHandler(mainSrc);
    const logs = [];
    const handlers = {};
    let alertasLlamadas = 0;
    let alertasArgs = null;

    const config = {
        companyPaths: {
            Aseplus: { root: 'G:\\Mi unidad\\Aseplus' }
        }
    };

    const fsp = {
        readFile: function () {
            return Promise.resolve(JSON.stringify(config));
        },
        access: function () {
            if (op.carpetaExiste) return Promise.resolve();
            const e = new Error("ENOENT: no such file or directory, access 'G:\\Mi unidad\\Aseplus'");
            e.code = 'ENOENT';
            e.syscall = 'access';
            return Promise.reject(e);
        }
    };

    const sandbox = {
        console: { log: function () { }, error: function () { } },
        ipcMain: { handle: function (canal, fn) { handlers[canal] = fn; } },
        fsp: fsp,
        fs: { existsSync: function () { return false; } },
        path: require('path'),
        configPath: 'config.json',
        sendLog: function (msg) { logs.push(String(msg)); },
        getDashboardAlertas: function (root, companyName) {
            alertasLlamadas++;
            alertasArgs = { root: root, companyName: companyName };
            if (op.lanzaEnAlertas) return Promise.reject(op.lanzaEnAlertas);
            return Promise.resolve({
                kpis: { recursos_alerts: 0 },
                tasks: [],
                module_status: {}
            });
        }
    };
    sandbox.global = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(fuente, sandbox, { filename: 'main-dashboard.js' });

    return handlers['get-dashboard-summary']({}, 'Aseplus').then(function (r) {
        return { r: r, logs: logs, alertasLlamadas: alertasLlamadas, alertasArgs: alertasArgs };
    });
}

// ═══════════════════════════════════════════════════════════════════
// LOS CHECKS
// ═══════════════════════════════════════════════════════════════════

function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });
    const main = A.main || '';
    const renderer = A.renderer || '';

    /* ══ 1 · EL CÓDIGO ══ */
    // Los checks del handler se miran DENTRO del handler: el patrón
    // "success: false, error: error.message" existe en decenas de handlers
    // de main.js y en otro handler no dice nada del panel.
    let handler = '';
    let errorHandler = '';
    try { handler = extraerHandler(main); } catch (e) { errorHandler = e.message; }
    ok('1) el handler del panel existe', !!handler, errorHandler);
    ok('2) la ruta de la empresa se declara FUERA del try (para poder decir cuál es)',
        handler.indexOf('var companyPath = null;') >= 0 &&
        handler.indexOf('companyPath = config.companyPaths[companyName].root;') >= 0);
    ok('3) el acceso a la carpeta va dentro de un try (no tumba el panel)',
        handler.indexOf('var carpetaDisponible = true;') >= 0 &&
        handler.indexOf('await fsp.access(companyPath);') >= 0 &&
        handler.indexOf('} catch (accesoErr) {') >= 0);
    ok('4) el ENOENT crudo NO sale en pantalla',
        handler.indexOf("'No se pudo leer la carpeta de la empresa ('") >= 0 &&
        handler.indexOf('success: false, error: error.message') < 0);
    ok('5) la traza queda en el log',
        handler.indexOf('STACK: ${error.stack') >= 0);
    ok('6) el aviso viaja con los datos',
        handler.indexOf('result.aviso = carpetaDisponible ? null') >= 0);
    ok('7) la vista pinta el aviso chiquito, no como error',
        renderer.indexOf('if (data.aviso) {') >= 0 &&
        renderer.indexOf("document.getElementById('radar-sub')") >= 0);
    ok('8) el aviso va DESPUÉS de updateFilterUI (si no, lo pisa)',
        renderer.indexOf('updateFilterUI(null);') <
        renderer.indexOf('if (data.aviso) {'));
    ok('9) el aviso de la vista NO es un error que tapa todo',
        renderer.indexOf('data.aviso') >= 0 &&
        !/tasksContainer\.innerHTML[^;]*data\.aviso/.test(renderer));

    /* ══ 2 · EL BARRIDO ══ */
    const malas = barrido(main).concat(barrido(renderer));
    ok('10) sin CJK, cirilico ni hangul en lo que se toco',
        malas.length === 0, malas.map(function (m) { return m.cp; }).join(','));

    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(function (c) { return !c.c; })
            .map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
    };
}

// ═══════════════════════════════════════════════════════════════════
// LA PARTE ASYNC: el handler de verdad, con el disco de mentira
// ═══════════════════════════════════════════════════════════════════

async function correrAsync(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    try {
        const conCarpeta = await correrPanel(A.main || '', { carpetaExiste: true });
        ok('11) con la carpeta disponible el panel responde bien y sin aviso',
            conCarpeta.r.success === true &&
            conCarpeta.r.data.aviso === null &&
            conCarpeta.alertasLlamadas === 1 &&
            conCarpeta.alertasArgs.root === 'G:\\Mi unidad\\Aseplus',
            JSON.stringify(conCarpeta.r).slice(0, 140));

        const sinCarpeta = await correrPanel(A.main || '', { carpetaExiste: false });
        ok('12) SIN la carpeta el panel NO se cae (responde success)',
            sinCarpeta.r.success === true,
            JSON.stringify(sinCarpeta.r).slice(0, 140));
        ok('13) sin la carpeta el panel igual calcula lo que puede',
            sinCarpeta.alertasLlamadas === 1);
        ok('14) sin la carpeta el aviso dice cuál es la ruta',
            !!sinCarpeta.r.data.aviso &&
            sinCarpeta.r.data.aviso.indexOf('G:\\Mi unidad\\Aseplus') >= 0,
            String(sinCarpeta.r.data && sinCarpeta.r.data.aviso).slice(0, 120));
        ok('15) sin la carpeta queda en el log (no es un fallo silencioso)',
            sinCarpeta.logs.some(function (l) { return l.indexOf('no está disponible') >= 0; }),
            sinCarpeta.logs.join(' | ').slice(0, 140));

        const enoent = new Error("ENOENT: no such file or directory, access 'G:\\x\\3.2.1'");
        enoent.code = 'ENOENT';
        const revienta = await correrPanel(A.main || '', { carpetaExiste: true, lanzaEnAlertas: enoent });
        ok('16) si el cálculo revienta con ENOENT, NO sale el error crudo',
            revienta.r.success === false &&
            revienta.r.error.indexOf('ENOENT') < 0 &&
            revienta.r.error.indexOf('No se pudo leer la carpeta de la empresa') >= 0,
            String(revienta.r.error).slice(0, 140));
        ok('17) el fallo queda en el log CON la traza',
            revienta.logs.some(function (l) { return l.indexOf('STACK:') >= 0; }),
            revienta.logs.join(' | ').slice(0, 140));
    } catch (e) {
        ok('11-17) el handler del panel se pudo ejercitar', false, e.message);
    }

    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(function (c) { return !c.c; })
            .map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
    };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'la carpeta que falta vuelve a tumbar el panel',
        muta: function (A) {
            A.main = mutar(A.main,
                '      carpetaDisponible = false;',
                '      throw accesoErr;');
        }
    },
    {
        nombre: 'el ENOENT crudo vuelve a la pantalla',
        muta: function (A) {
            A.main = mutar(A.main,
                "      error: esRuta",
                '      error: false ? error.message :');
        }
    },
    {
        nombre: 'la traza deja de quedar en el log',
        muta: function (A) {
            A.main = mutar(A.main,
                "    sendLog(`[DASHBOARD] Error crítico: ${error.message} | STACK: ${error.stack || ''}`, 'ERROR');",
                '    // sin traza');
        }
    },
    {
        nombre: 'la vista no muestra el aviso',
        muta: function (A) {
            A.renderer = mutar(A.renderer,
                '      if (data.aviso) {',
                '      if (false) {');
        }
    },
    {
        nombre: 'el aviso se pinta antes del subtítulo que lo pisa',
        muta: function (A) {
            // renderer.js es CRLF: las anclas se arman con SU EOL.
            const E = eolDe(A.renderer);
            const bloque = nl(E, [
                '      if (data.aviso) {',
                "        const radarSub = document.getElementById('radar-sub');",
                '        if (radarSub) { radarSub.textContent = data.aviso; radarSub.title = data.aviso; }',
                '      }'
            ]);
            A.renderer = mutar(A.renderer, bloque, '');
            A.renderer = mutar(A.renderer,
                nl(E, [
                    '      updateModuleBadges(data.module_status || {}, data.kpis?.recursos_alerts || 0, data.kpis?.gestion_salud_alerts || 0, data.kpis?.gestion_integral_alerts || 0);',
                    '      updateFilterUI(null);'
                ]),
                nl(E, [
                    '      updateModuleBadges(data.module_status || {}, data.kpis?.recursos_alerts || 0, data.kpis?.gestion_salud_alerts || 0, data.kpis?.gestion_integral_alerts || 0);',
                    bloque,
                    '      updateFilterUI(null);'
                ]));
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('═══ 📦1176 · el Panel de Control no se cae sin la carpeta de la empresa ═══\n');

    console.log('── 1 · el codigo real ─────────────────────────────────────────────');
    const res = correr(ORIGINAL);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(function (r) { console.log('   [FAIL] ' + r); });
        process.exit(1);
    }
    console.log('   ' + res.total + '/' + res.total + ' checks OK');

    const resAsync = await correrAsync(ORIGINAL);
    if (resAsync.rojos.length) {
        console.log('\n❌ ' + resAsync.rojos.length + ' checks FALLARON (async):');
        resAsync.rojos.forEach(function (r) { console.log('   [FAIL] ' + r); });
        process.exit(1);
    }
    console.log('   ' + resAsync.total + '/' + resAsync.total + ' checks OK (async)');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0;
    let vacios = 0;
    for (const m of MORDIDAS) {
        const A = Object.assign({}, ORIGINAL);
        let r, rAsync;
        try {
            m.muta(A);
            r = correr(A);
            rAsync = await correrAsync(A);
        } catch (e) {
            vacios++;
            console.log('   [FALLA] ' + m.nombre + ' → mutante VACIO (' + String(e.message).slice(0, 60) + ')');
            continue;
        }
        const rojos = r.rojos.length + rAsync.rojos.length;
        if (rojos > 0) {
            console.log('   [OK  ] ' + m.nombre + ' → ' + rojos + ' checks rojos');
            mudas++;
        } else {
            console.log('   [FALLA] ' + m.nombre + ' → el test NO se cayo: la mordida no muerde');
        }
    }

    console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
    console.log('   ' + (res.total + resAsync.total) + '/' + (res.total + resAsync.total) +
        ' checks | ' + MORDIDAS.length + ' mordidas | ' + mudas + ' muerden | ' + vacios + ' vacias');
    if (mudas < MORDIDAS.length) {
        console.log('\n❌ hay mordidas que no muerden');
        process.exit(1);
    }
    console.log('\n✅ El panel avisa lo que no pudo leer y sigue sirviendo lo demás:');
    console.log('   · la carpeta de la empresa que falta NO tumba el Panel de Control');
    console.log('   · el ENOENT crudo nunca se muestra: sale una frase clara');
    console.log('   · la traza queda en el log (un ENOENT sin traza no dice de dónde salió)');
    process.exit(0);
})();
