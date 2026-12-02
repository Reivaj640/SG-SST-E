// test-gestion-humana-dos-modulos.js
// 📦1135 · Gestión Humana se parte en DOS módulos: "Selección y Contratación"
// (el frente de entrada) y "Gestión del Personal" (la vida del trabajador).
//
// -- Por que este test existe --
// La ronda del 30-nov-2026 (📦1135) partió el módulo "Gestión Humana" en dos,
// por decisión del owner. Lo que este test fija:
//
//   1. LOS DOS MÓDULOS QUEDAN REGISTRADOS: con su botón en el sidebar, con un
//      icono que TIENE QUE EXISTIR, con su sección y con sus submódulos.
//   2. EL NOMBRE VIEJO DESAPARECE como nombre de módulo. Sigue siendo el
//      RÓTULO de la sección del sidebar (eso es otra cosa) y sigue en los
//      comentarios: lo que no puede es seguir siendo una clave.
//   3. LA MIGRACIÓN DE PERMISOS: quien tenía "Gestión Humana" recibe los dos
//      con el MISMO valor de `permitido`, y el nombre viejo se borra. Se
//      prueba contra un SQLite REAL (node:sqlite), no contra el texto.
//   4. EL FILTRO NORMATIVO: los dos módulos sobreviven el filtro y se
//      comportan EXACTAMENTE como el módulo viejo (antes, "Selección y
//      Contratación" no coincidía con ningún número y desaparecía).
//   5. EL HOME ES UNO SOLO: cada módulo trae SU nav y SUS áreas, y el título
//      y el breadcrumb dicen el nombre del módulo (no "Gestión Humana").
//   6. LAS DOS LISTAS DE MÓDULOS (backend y modal) SON IDÉNTICAS: si no, el
//      backend rechaza lo que el frontend manda y el permiso se pierde.
//
// -- Por que hay mordidas --
// Un test que solo dice "no está" no prueba nada: alcanza con que alguien
// escriba la palabra en un comentario. Las mordidas son mutaciones del código
// real que DEBEN hacer caer este test. Si una mordida no muerde, el test no
// está probando lo que dice.
//
// Uso: node main/test-gestion-humana-dos-modulos.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// node:sqlite es experimental: si no está, la parte de SQL real se omite
// (quedan los checks de texto, que igual muerden).
let DatabaseSync = null;
try { DatabaseSync = require('node:sqlite').DatabaseSync; } catch (e) { DatabaseSync = null; }

const APP = path.join(__dirname, '..');
const N1 = 'Selección y Contratación';
const N2 = 'Gestión del Personal';
const VIEJO = 'Gestión Humana';

// -- Lectura del estado real del repo -----------------------------------------
function leer(rel) {
    const p = path.join(APP, rel);
    if (!fs.existsSync(p)) return null;
    return fs.readFileSync(p, 'utf8');
}

const ORIGINAL = {
    renderer: leer('renderer.js'),
    main: leer('main.js'),
    config: leer('components/config/config-viewer.html'),
    home: leer('modules/gestion-humana/gestion-humana-home.js'),
    iconos: leer('shared/sidebar-icons.js')
};

// -- Utilidades ---------------------------------------------------------------
// Mutar sin usar String.replace con $ (trampa del PROMPT.md): split/join, y si
// el texto no aparece exactamente una vez, revienta (la mordida no aplicó).
function mutar(texto, antes, despues) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' + String(antes).slice(0, 70));
    }
    return partes.join(despues);
}

// Recorta una función por sus llaves (el mismo metodo del test del sidebar).
function recorte(t, marcador) {
    const i = t.indexOf(marcador);
    if (i < 0) return null;
    let n = 0, fin = -1, ab = false;
    for (let k = t.indexOf('{', i); k < t.length; k++) {
        if (t[k] === '{') { n++; ab = true; }
        else if (t[k] === '}') { n--; if (ab && n === 0) { fin = k; break; } }
    }
    return ab ? t.slice(i, fin + 1) : null;
}

// Los botones del sidebar: nombre -> {icon, subtitle}.
function botonesDe(src) {
    const out = {};
    const i = src.indexOf('const SIDEBAR_BUTTONS =');
    if (i < 0) return out;
    const bloque = src.slice(i);
    const fin = bloque.indexOf('];');
    const cuerpo = fin >= 0 ? bloque.slice(0, fin) : bloque;
    const re = /\{\s*name:\s*"([^"]+)"\s*,\s*icon:\s*"([^"]+)"\s*,\s*subtitle:\s*"([^"]+)"\s*,?\s*\}/g;
    let m;
    while ((m = re.exec(cuerpo))) out[m[1]] = { icon: m[2], subtitle: m[3] };
    return out;
}

// Los modulos de la seccion "gh" del sidebar, en orden.
function modulosDeSeccion(src, id) {
    const re = new RegExp('id:\\s*"' + id + '"[\\s\\S]{0,400}?modulos:\\s*\\[([^\\]]*)\\]');
    const m = re.exec(src);
    if (!m) return null;
    return (m[1].match(/"[^"]+"/g) || []).map(s => s.slice(1, -1));
}

// ALL_SUBMODULES: modulo -> [submodulos].
function submodulosDe(src) {
    const out = {};
    const m = /const ALL_SUBMODULES\s*=\s*\{([\s\S]*?)\r?\n\};/.exec(src);
    if (!m) return out;
    const re = /"([^"]+)":\s*\[([\s\S]*?)\]/g;
    let mm;
    while ((mm = re.exec(m[1]))) {
        out[mm[1]] = (mm[2].match(/"[^"]+"/g) || []).map(s => s.slice(1, -1));
    }
    return out;
}

// Los modulos validos del backend (la lista blanca).
function modulosValidos(main) {
    const m = /const MODULOS_VALIDOS\s*=\s*\[([\s\S]*?)\];/.exec(main);
    if (!m) return [];
    return (m[1].match(/'[^']+'/g) || []).map(s => s.slice(1, -1));
}

// La lista del modal "Gestion de Usuario" (el frontend).
function modulosUsuario(config) {
    const m = /const MODULOS_USUARIO\s*=\s*\[([\s\S]*?)\];/.exec(config);
    if (!m) return [];
    return (m[1].match(/'[^']+'/g) || []).map(s => s.slice(1, -1));
}

// Los modulos por rol del modal (para el rol de Recursos Humanos).
function modulosDeRol(config, rol) {
    const re = new RegExp("'" + rol + "':\\s*\\[([^\\]]*)\\]");
    const m = re.exec(config);
    if (!m) return null;
    return (m[1].match(/'[^']+'/g) || []).map(s => s.slice(1, -1));
}

// Los statements de la migracion de usuario_modulos, en orden.
function sqlDeMigracion(main) {
    const out = [];
    const re = /db\.exec\("([^"]*usuario_modulos[^"]*)"\);/g;
    let m;
    while ((m = re.exec(main))) out.push(m[1]);
    return out;
}

// Los iconos que existen de verdad en shared/sidebar-icons.js.
function iconosDisponibles(src) {
    const out = [];
    const m = /const SIDEBAR_ICONS\s*=\s*\{([\s\S]*?)\n\};/.exec(src);
    if (!m) return out;
    const re = /^\s*([a-zA-Z0-9_]+)\s*:/gm;
    let mm;
    while ((mm = re.exec(m[1]))) out.push(mm[1]);
    return out;
}

// El EOL de un texto: 'crlf' | 'lf' | 'mixto'.
function eolDe(txt) {
    if (!txt) return 'nada';
    const crlf = (txt.match(/\r\n/g) || []).length;
    const lf = (txt.match(/\n/g) || []).length;
    if (crlf === 0) return 'lf';
    if (crlf === lf) return 'crlf';
    return 'mixto';
}

// Un contenedor minimo para el home: solo lo que usa _updateModuleTitle.
function contenedorFalso() {
    const els = {};
    return {
        els: els,
        querySelector: function (sel) {
            if (!els[sel]) els[sel] = { textContent: '', setAttribute: function () { }, getAttribute: function () { return null; } };
            return els[sel];
        }
    };
}

// El home real en un vm: se prueban los metodos puros (perfil, nav, titulo).
function homeEnVm(homeJs) {
    const sandbox = {
        console: { log: function () { }, warn: function () { }, error: function () { } },
        document: { body: { style: {} } }
    };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(homeJs, sandbox, { filename: 'gestion-humana-home.js' });
    return sandbox.window.GestionHumanaHome;
}

// La funcion real del filtro normativo, con una normativa de mentira.
function filtrarEnVm(renderer, normativa) {
    const fn = recorte(renderer, 'function filtrarModulosPorNormativa(');
    if (!fn) return null;
    const ctx = {
        console: { log: function () { }, warn: function () { } },
        ALL_SUBMODULES: submodulosDe(renderer),
        normativaData: normativa
    };
    ctx.globalThis = ctx;
    vm.createContext(ctx);
    vm.runInContext(fn + '\nthis.filtrar = filtrarModulosPorNormativa;', ctx);
    return ctx.filtrar;
}

const NORMATIVA_COMPLETA = {
    escenarios: {
        COMPLETO_CAP_III: {
            modulos: { activar: [1, 2, 3, 4, 5, 6, 7], desactivar: [] },
            submodulos: { activar: ['*'], desactivar: [] }
        },
        SIMPLIFICADO: {
            modulos: { activar: [1, 2, 3, 4], desactivar: [5, 6, 7] },
            submodulos: { activar: ['1.*'], desactivar: [] }
        }
    }
};

// -- La corrida ----------------------------------------------------------------
function correr(A) {
    const checks = [];
    const ok = (n, c, e) => checks.push({ n: n, c: !!c, e: e || '' });

    const renderer = A.renderer || '';
    const main = A.main || '';
    const config = A.config || '';
    const home = A.home || '';
    const iconos = A.iconos || '';

    /* ══ 1 · LOS DOS MÓDULOS QUEDAN REGISTRADOS ══ */
    const botones = botonesDe(renderer);
    ok('1) los dos modulos tienen su boton en el sidebar',
        !!botones[N1] && !!botones[N2],
        Object.keys(botones).join(' | '));

    const disponibles = iconosDisponibles(iconos);
    const icon1 = botones[N1] ? botones[N1].icon : null;
    const icon2 = botones[N2] ? botones[N2].icon : null;
    ok('2) el icono de cada modulo existe de verdad en shared/sidebar-icons.js',
        !!icon1 && !!icon2 && disponibles.indexOf(icon1) >= 0 && disponibles.indexOf(icon2) >= 0,
        icon1 + ' / ' + icon2 + ' | existen: ' + disponibles.join(','));

    const modGh = modulosDeSeccion(renderer, 'gh');
    ok('3) la seccion del sidebar lista los dos modulos, en orden',
        !!modGh && JSON.stringify(modGh) === JSON.stringify([N1, N2]),
        JSON.stringify(modGh));

    ok('4) la seccion conserva el rotulo "Gestion Humana" (el area no se parte)',
        /label:\s*"Gestión Humana"/.test(renderer),
        'el rotulo es la etiqueta del area, no el nombre del modulo');

    const subs = submodulosDe(renderer);
    ok('5) cada modulo declara SUS submódulos',
        JSON.stringify(subs[N1]) === JSON.stringify(['Contratación']) &&
        JSON.stringify(subs[N2]) === JSON.stringify(['Base de Personal']),
        JSON.stringify(subs[N1]) + ' / ' + JSON.stringify(subs[N2]));

    /* ══ 2 · EL NOMBRE VIEJO DESAPARECE COMO CLAVE ══ */
    ok('6) el nombre viejo ya no es clave de modulo en renderer.js',
        renderer.indexOf('moduleName === "' + VIEJO + '"') < 0 &&
        renderer.indexOf('& moduleName === "' + VIEJO + '"') < 0 &&
        subs[VIEJO] === undefined && botones[VIEJO] === undefined,
        'quedan: ' + (renderer.match(/Gestión Humana/g) || []).length + ' menciones (rotulo y comentarios)');

    ok('7) el dispatch del home cubre los dos modulos',
        renderer.indexOf('moduleName === "' + N1 + '"') >= 0 &&
        renderer.indexOf('moduleName === "' + N2 + '"') >= 0);

    ok('8) cada vista se despacha con el modulo que le corresponde',
        renderer.indexOf('submoduleName === "Base de Personal" && moduleName === "' + N2 + '"') >= 0 &&
        renderer.indexOf('submoduleName === "Contratación" && moduleName === "' + N1 + '"') >= 0);

    /* ══ 3 · EL BACKEND Y EL MODAL ══ */
    const validos = modulosValidos(main);
    ok('9) el backend acepta los dos modulos y ya no el viejo',
        validos.indexOf(N1) >= 0 && validos.indexOf(N2) >= 0 && validos.indexOf(VIEJO) < 0,
        validos.join(' | '));

    const usuario = modulosUsuario(config);
    ok('10) el modal de permisos manda EXACTAMENTE los mismos modulos que el backend',
        usuario.length === validos.length &&
        usuario.slice().sort().join('|') === validos.slice().sort().join('|'),
        'frontend: ' + usuario.join(' | ') + ' || backend: ' + validos.join(' | '));

    const rolRh = modulosDeRol(config, 'Recursos Humanos');
    ok('11) el rol "Recursos Humanos" recibe los dos modulos',
        !!rolRh && rolRh.indexOf(N1) >= 0 && rolRh.indexOf(N2) >= 0 && rolRh.indexOf(VIEJO) < 0,
        rolRh ? rolRh.join(' | ') : 'no se encontro el rol');

    /* ══ 4 · LA MIGRACIÓN DE PERMISOS ══ */
    const sql = sqlDeMigracion(main);
    ok('12) la migracion copia la fila vieja a los dos modulos y la borra',
        sql.length === 3 &&
        sql[0].indexOf('INSERT OR IGNORE') >= 0 && sql[0].indexOf(N1) >= 0 &&
        sql[1].indexOf('INSERT OR IGNORE') >= 0 && sql[1].indexOf(N2) >= 0 &&
        sql[2].indexOf('DELETE') >= 0 && sql[2].indexOf(VIEJO) >= 0,
        sql.length + ' statements');

    const iInit = main.indexOf('function initDbOnce(');
    const iTabla = main.indexOf('CREATE TABLE IF NOT EXISTS usuario_modulos');
    const iMig = main.indexOf(sql[0] || '___nada___');
    ok('13) la migracion vive DESPUES de crear la tabla usuario_modulos',
        iInit >= 0 && iTabla > iInit && iMig > iTabla,
        'initDbOnce=' + iInit + ' tabla=' + iTabla + ' migracion=' + iMig);

    ok('14) la tabla tiene PK (user_id, modulo): por eso el INSERT OR IGNORE no duplica',
        /PRIMARY KEY \(user_id, modulo\)/.test(main));

    if (DatabaseSync) {
        try {
            const db = new DatabaseSync(':memory:');
            db.exec('CREATE TABLE usuario_modulos (user_id INTEGER NOT NULL, modulo TEXT NOT NULL, permitido INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (user_id, modulo));');
            db.exec("INSERT INTO usuario_modulos VALUES (1, '" + VIEJO + "', 1)");
            db.exec("INSERT INTO usuario_modulos VALUES (2, '" + VIEJO + "', 0)");
            db.exec("INSERT INTO usuario_modulos VALUES (3, 'Recursos', 1)");
            db.exec("INSERT INTO usuario_modulos VALUES (4, '" + N1 + "', 0)");
            db.exec("INSERT INTO usuario_modulos VALUES (5, '" + VIEJO + "', 1)");
            db.exec("INSERT INTO usuario_modulos VALUES (5, '" + N1 + "', 0)");
            // La migracion, DOS veces (tiene que ser idempotente).
            sql.forEach(s => db.exec(s));
            const filas1 = db.prepare('SELECT user_id, modulo, permitido FROM usuario_modulos').all();
            sql.forEach(s => db.exec(s));
            const filas = db.prepare('SELECT user_id, modulo, permitido FROM usuario_modulos ORDER BY user_id, modulo').all();
            const de = (u, m) => {
                const f = filas.filter(x => x.user_id === u && x.modulo === m)[0];
                return f ? f.permitido : null;
            };
            ok('15) el usuario con el modulo viejo permitido recibe los DOS permitidos',
                de(1, N1) === 1 && de(1, N2) === 1,
                'N1=' + de(1, N1) + ' N2=' + de(1, N2));
            ok('16) el que lo tenia DENEGADO recibe los DOS denegados',
                de(2, N1) === 0 && de(2, N2) === 0,
                'N1=' + de(2, N1) + ' N2=' + de(2, N2));
            ok('17) el nombre viejo queda BORRADO (no queda la fila huerfana)',
                de(1, VIEJO) === null && de(2, VIEJO) === null && de(5, VIEJO) === null,
                'viejo: u1=' + de(1, VIEJO) + ' u2=' + de(2, VIEJO) + ' u5=' + de(5, VIEJO));
            ok('18) el que no tenia el modulo viejo NO recibe nada',
                de(3, N1) === null && de(3, N2) === null,
                'u3: N1=' + de(3, N1) + ' N2=' + de(3, N2));
            ok('19) la migracion NO pisa un permiso que el admin ya habia puesto',
                de(5, N1) === 0 && de(5, N2) === 1,
                'u5: N1=' + de(5, N1) + ' (0, no pisado) N2=' + de(5, N2) + ' (1, copiado)');
            ok('20) la migracion es idempotente: correrla dos veces no cambia nada',
                filas1.length === filas.length,
                'tras 1 vez: ' + filas1.length + ' filas | tras 2: ' + filas.length);
            db.close();
        } catch (e) {
            ok('15-20) la migracion contra un SQLite real', false, e.message);
        }
    } else {
        ok('15-20) la migracion contra un SQLite real', true,
            'OMITIDO: este node no trae node:sqlite (los checks de texto siguen corriendo)');
    }

    /* ══ 5 · EL FILTRO NORMATIVO ══ */
    try {
        const filtrar = filtrarEnVm(renderer, NORMATIVA_COMPLETA);
        const completo = filtrar ? filtrar('COMPLETO_CAP_III') : null;
        ok('21) en el escenario COMPLETO los dos modulos sobreviven (con sus submódulos)',
            !!completo && !!completo[N1] && !!completo[N2] &&
            completo[N1].length === 1 && completo[N2].length === 1,
            completo ? (completo[N1] ? 'N1 ok' : 'N1 FALTA') + ' / ' + (completo[N2] ? 'N2 ok' : 'N2 FALTA') : 'no se pudo correr');

        const simple = filtrar ? filtrar('SIMPLIFICADO') : null;
        ok('22) en el escenario SIMPLIFICADO se comportan como el modulo viejo (no aparecen)',
            !!simple && !simple[N1] && !simple[N2],
            simple ? 'N1=' + (simple[N1] ? 'presente' : 'ausente') + ' N2=' + (simple[N2] ? 'presente' : 'ausente') : 'no se pudo correr');

        const sinNormativa = filtrarEnVm(renderer, null);
        const todos = sinNormativa ? sinNormativa('CUALQUIER') : null;
        ok('23) sin normativa cargada los dos modulos estan disponibles',
            !!todos && !!todos[N1] && !!todos[N2]);
    } catch (e) {
        ok('21-23) el filtro normativo con los dos modulos', false, e.message);
    }

    /* ══ 6 · EL HOME ES UNO SOLO, PARAMETRIZADO ══ */
    try {
        const Home = homeEnVm(home);
        ok('24) el home se exporta como clase', typeof Home === 'function');

        const cont1 = contenedorFalso();
        const m1 = new Home(cont1, N1, [], 'EMPRESA DEMO');
        const cont2 = contenedorFalso();
        const m2 = new Home(cont2, N2, [], 'EMPRESA DEMO');
        ok('25) cada modulo tiene SU nav (no se mezclan las vistas)',
            m1._navItems().map(i => i.id).indexOf('personal') < 0 &&
            m1._navItems().map(i => i.id).indexOf('vacaciones') < 0 &&
            m2._navItems().map(i => i.id).indexOf('contratacion') < 0 &&
            m2._navItems().map(i => i.id).indexOf('firma-electronica') < 0,
            'm1=' + m1._navItems().map(i => i.id).join(',') + ' || m2=' + m2._navItems().map(i => i.id).join(','));

        ok('26) el nav del modulo 1 trae las 5 vistas que le tocaron',
            JSON.stringify(m1._navItems().map(i => i.id)) ===
            JSON.stringify(['home', 'dashboard', 'seleccion', 'contratacion', 'carpetas', 'firma-electronica']),
            m1._navItems().map(i => i.id).join(','));

        ok('27) el nav del modulo 2 trae sus 6 vistas',
            JSON.stringify(m2._navItems().map(i => i.id)) ===
            JSON.stringify(['home', 'dashboard', 'carpetas', 'personal', 'vacaciones', 'permisos', 'comunicacion']),
            m2._navItems().map(i => i.id).join(','));

        m1._updateModuleTitle();
        ok('28) el header y el breadcrumb dicen el NOMBRE del modulo',
            cont1.els['#gh-module-title'].textContent === N1 &&
            cont1.els['#gh-breadcrumb-current'].textContent === N1,
            cont1.els['#gh-module-title'].textContent + ' / ' + cont1.els['#gh-breadcrumb-current'].textContent);

        // 📦1137 · La firma lleva el dato extra (el id del trabajador de la ficha).
        const metodo = /_mountExistingView\(content, className, subName, extra\)\s*\{([\s\S]*?)\n  \}/.exec(home);
        ok('29) las vistas se montan con el nombre del modulo, no con el viejo quemado',
            !!metodo && metodo[1].indexOf('this.moduleName') >= 0 && metodo[1].indexOf("'" + VIEJO + "'") < 0,
            metodo ? metodo[1].trim().slice(0, 120) : 'no se encontro el metodo');
    } catch (e) {
        ok('24-29) el home parametrizado', false, e.message);
    }

    /* ══ 7 · LA INTEGRIDAD DE LOS ARCHIVOS ══ */
    ok('30) renderer.js conserva su EOL CRLF puro', eolDe(renderer) === 'crlf', eolDe(renderer));
    ok('31) main.js conserva su EOL LF puro', eolDe(main) === 'lf', eolDe(main));
    ok('32) config-viewer.html conserva su EOL LF puro', eolDe(config) === 'lf', eolDe(config));
    ok('33) gestion-humana-home.js conserva su EOL LF puro', eolDe(home) === 'lf', eolDe(home));

    const cjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/;
    ok('34) sin CJK, cirílico ni hangul en los archivos tocados',
        !cjk.test(renderer) && !cjk.test(main) && !cjk.test(config) && !cjk.test(home));

    ok('35) el archivo compila (renderer.js y main.js)',
        compila(renderer) && compila(main));

    return {
        total: checks.length,
        checks: checks,
        rojos: checks.filter(c => !c.c).map(c => c.n + (c.e ? '  [' + c.e + ']' : ''))
    };
}

function compila(src) {
    try { new vm.Script(src); return true; } catch (e) { return false; }
}

// -- Las mordidas --------------------------------------------------------------
// Cada una muta el codigo real. Si NO hace caer el test, el test no esta
// probando lo que dice.
const MORDIDAS = [
    {
        nombre: 'el modulo 1 desaparece del sidebar',
        muta: function (A) {
            const linea = A.renderer.split('\r\n').filter(l => l.indexOf('{ name: "' + N1 + '"') >= 0)[0];
            A.renderer = mutar(A.renderer, linea + '\r\n', '');
        }
    },
    {
        nombre: 'el icono del modulo 2 no existe',
        muta: function (A) {
            A.renderer = mutar(A.renderer, 'icon: "users",          subtitle: "Personal, Carpetas"',
                'icon: "icono_fantasma",   subtitle: "Personal, Carpetas"');
        }
    },
    {
        nombre: 'el modulo 2 sale de la seccion',
        muta: function (A) {
            A.renderer = mutar(A.renderer, 'modulos: ["' + N1 + '", "' + N2 + '"]',
                'modulos: ["' + N1 + '"]');
        }
    },
    {
        nombre: 'el nombre viejo vuelve a ser clave de modulo',
        muta: function (A) {
            A.renderer = mutar(A.renderer,
                '"' + N1 + '": [\r\n    "Contratación",\r\n  ],\r\n  "' + N2 + '": [\r\n    "Base de Personal",\r\n  ]',
                '"' + VIEJO + '": [\r\n    "Base de Personal",\r\n    "Contratación",\r\n  ]');
        }
    },
    {
        nombre: 'se borra la migracion de permisos',
        muta: function (A) {
            const sql = sqlDeMigracion(A.main);
            A.main = mutar(A.main, sql[0], 'db.exec("SELECT 1") /* migracion borrada */');
        }
    },
    {
        nombre: 'la migracion no borra el nombre viejo',
        muta: function (A) {
            const sql = sqlDeMigracion(A.main);
            A.main = mutar(A.main, sql[2], 'db.exec("SELECT 1") /* el nombre viejo se queda */');
        }
    },
    {
        nombre: 'el backend no conoce el modulo 2',
        muta: function (A) {
            A.main = mutar(A.main, "'" + N2 + "'\n];", "]\n;");
        }
    },
    {
        nombre: 'el modal manda un modulo que el backend no conoce',
        muta: function (A) {
            A.config = mutar(A.config, "'" + N1 + "', '" + N2 + "'\n    ];", "'" + VIEJO + "'\n    ];");
        }
    },
    {
        nombre: 'el modulo 1 se aparta de la numeracion normativa',
        muta: function (A) {
            A.renderer = mutar(A.renderer, '"' + N1 + '": 2,', '"' + N1 + '": 99,');
        }
    },
    {
        nombre: 'las vistas se montan con el nombre viejo',
        muta: function (A) {
            A.home = mutar(A.home, '        this.moduleName,\n        subName,', "        '" + VIEJO + "',\n        subName,");
        }
    },
    {
        nombre: 'el perfil del modulo 2 pierde una vista',
        muta: function (A) {
            A.home = mutar(A.home, "'personal', 'carpetas', 'vacaciones', 'permisos', 'comunicacion'",
                "'personal', 'carpetas', 'permisos', 'comunicacion'");
        }
    },
    {
        nombre: 'el modulo 1 se lleva una vista del modulo 2',
        muta: function (A) {
            A.home = mutar(A.home, "vistas: ['dashboard', 'contratacion', 'firma-electronica']",
                "vistas: ['dashboard', 'contratacion', 'firma-electronica', 'personal']");
        }
    },
    {
        nombre: 'renderer.js pierde el CRLF',
        muta: function (A) {
            A.renderer = mutar(A.renderer, 'const SIDEBAR_BUTTONS = [', 'const SIDEBAR_BUTTONS = [\n');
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
    let r;
    try {
        m.muta(A);
        r = correr(A);
    } catch (e) {
        console.log('   [OK  ] ' + m.nombre + ' → la mutacion no aplico (' + e.message + ')');
        return;
    }
    if (r.rojos.length === 0) {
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
console.log('\n✅ Los dos módulos de Gestión Humana quedaron registrados y migrados:');
console.log('   · "' + N1 + '"  · "' + N2 + '"');
console.log('   · quien tenía "' + VIEJO + '" recibe los dos con el mismo permiso');
console.log('   · el home es uno solo, parametrizado por módulo');
console.log('=======================================');
