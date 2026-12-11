// main/test-plan-clonar-1191.js
// 📦1191 · "Clonar periodos" con la interfaz moderna de la app.
//
// -- Por que este test existe --
// El portal del Plan de Trabajo pedia el clon con el `confirm()` NATIVO de
// Electron: el dialog gris del sistema, con el titulo de la app, que en nada
// se parece al resto de la interfaz. Y despues, un `alert()` por cada
// resultado. Ademas el clon no hacia nada real: leia y escribia un Excel con
// un nombre fijo ("Plan_Trabajo_2025.xlsx") que en la carpeta del cliente
// nunca existio, mientras que el tablero clona bien con duplicate-budget-file.
//
// Lo que este test fija:
//   · La pantalla no usa ningun dialogo nativo: confirm() y alert() estan
//     prohibidos (en el camino real) y se usan KairConfirm y KAIRToast.
//   · El modal de clon dice QUE archivo se crea (origen y destino), no un
//     "si/no" a ciegas.
//   · La copia la hace el proceso principal (duplicate-budget-file), igual que
//     el tablero, y el archivo original no se toca.
//   · Si el proceso principal NO puede clonar, la pantalla lo avisa y NO
//     dice que si (un mensaje no puede mentir).
//   · Si no hay ningun plan en la carpeta, avisa y NO clona.
//   · La pila "Anio Activo" muestra el ano REAL (antes se quedaba en el 2025
//     escrito a mano, porque 'detect-years-request' no lo atendia nadie).
//
// Uso: node main/test-plan-clonar-1191.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');

let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }

const ORIGINAL = {
    homeJs: leer('modules/gestion-integral/plan-trabajo/plan-home.js'),
    homeHtml: leer('modules/gestion-integral/plan-trabajo/plan-home.html'),
    logic: leer('modules/gestion-integral/plan-trabajo/plan-trabajo-logic.js'),
    renderer: leer('renderer.js')
};

// ── Mutar sin String.replace con $ (trampa del PROMPT.md) ────────────────
function mutar(texto, antes, despues) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' + String(antes).slice(0, 70));
    }
    return partes.join(despues);
}

/**
 * Quita los comentarios del CODIGO (trampa 405: el stripper es una maquina de
 * estados y se le pasa codigo, no el HTML entero). Sin esto, un comentario que
 * menciona "confirm()" haria creer que el codigo lo usa. Es el MISMO stripper
 * que usa test-plan-kpi-cards-v2.js (incluye los literales de regex: /"/g
 * desbalancea un stripper simple y deja los comentarios puestos).
 */
function esRegex(sofar) {
    let i = sofar.length - 1;
    while (i >= 0 && /\s/.test(sofar[i])) i--;
    if (i < 0) return true;
    return '(,=:[!&|?{};+-*%~^<>'.indexOf(sofar[i]) !== -1;
}
function sinComentarios(codigo) {
    let salida = '', estado = 'codigo', delim = '';
    for (let i = 0; i < codigo.length; i++) {
        const ch = codigo[i], sig = codigo[i + 1];
        if (estado === 'codigo') {
            if (ch === '/' && sig === '/') { estado = 'linea'; i++; continue; }
            if (ch === '/' && sig === '*') { estado = 'bloque'; i++; continue; }
            if (ch === '/' && esRegex(salida)) {
                salida += ch; i++;
                let enClase = false;
                while (i < codigo.length) {
                    const c2 = codigo[i];
                    if (c2 === '\\') { salida += codigo.slice(i, i + 2); i += 2; continue; }
                    if (c2 === '[') enClase = true;
                    else if (c2 === ']') enClase = false;
                    else if (c2 === '/' && !enClase) { salida += c2; i++; break; }
                    salida += c2; i++;
                }
                continue;
            }
            if (ch === '"' || ch === "'" || ch === '`') { estado = 'cadena'; delim = ch; salida += ch; continue; }
            salida += ch; continue;
        }
        if (estado === 'linea') { if (ch === '\n') { estado = 'codigo'; salida += ch; } continue; }
        if (estado === 'bloque') { if (ch === '*' && sig === '/') { estado = 'codigo'; i++; } continue; }
        if (estado === 'cadena') {
            if (ch === '\\') { salida += codigo.slice(i, i + 2); i += 2; continue; }
            salida += ch;
            if (ch === delim) estado = 'codigo';
            continue;
        }
    }
    return salida;
}
// ── El puente con el proceso principal (simulado) ─────────────────────────
const ARCHIVO_2026 = 'GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xlsx';
const ARCHIVO_2027 = 'GI-FO-045 PLAN DE TRABAJO ANUAL 2027 SST.xlsx';
const CARPETA = 'C:/EMPRESA/2. Gestion Integral/2.4.1 Plan de Trabajo Anual';

function respuestas(archivos, extras) {
    const base = {
        'find-submodule-path-request': { success: true, path: CARPETA },
        'get-documents-in-folder-request': { success: true, files: archivos },
        'get-file-path-request': { success: true, path: CARPETA + '/' + (archivos[0] ? archivos[0].name : '') },
        'duplicate-budget-file-request': { success: true, newFileName: ARCHIVO_2027, newFilePath: CARPETA + '/' + ARCHIVO_2027 }
    };
    return Object.assign(base, extras || {});
}

/**
 * Monta el portal en jsdom (PROMPT.md §7.2b: la pantalla se prueba montada),
 * con el puente simulado y los dialogos de la app stubbeados.
 */
async function montar(F, opts) {
    opts = opts || {};
    if (!JSDOM) return { ok: false, detalle: 'jsdom no esta disponible' };

    let dom = null;
    try {
        dom = new JSDOM(F.homeHtml, { runScripts: 'outside-only', url: 'http://localhost/' });
    } catch (e) {
        return { ok: false, detalle: 'jsdom no pudo crear el DOM: ' + (e && e.message) };
    }
    const w = dom.window;
    const d = w.document;

    const archivos = opts.archivos || [{ name: ARCHIVO_2026 }];
    const RESP = respuestas(archivos, opts.respuestas);
    const registro = { requests: [], confirms: [], alerts: [], toasts: [], nativos: [] };

    // El puente: el portal pregunta por postMessage y el renderer contesta.
    w.postMessage = function (data) {
        registro.requests.push(data);
        const r = RESP[data.type];
        const payload = r || { success: false, error: 'sin respuesta para ' + data.type };
        setTimeout(function () {
            const ev = new w.MessageEvent('message', {
                data: {
                    type: String(data.type).replace(/-request$/, '-response'),
                    payload: payload,
                    requestId: data.requestId
                },
                origin: 'file://'
            });
            w.dispatchEvent(ev);
        }, 0);
    };

    // Los dialogos de la app.
    w.KairConfirm = {
        confirm: function (o) {
            registro.confirms.push(o);
            return Promise.resolve(opts.confirm !== false);
        },
        alert: function (o) {
            registro.alerts.push(o);
            return Promise.resolve();
        }
    };
    w.KAIRToast = {
        show: function (msg, tipo) {
            registro.toasts.push({ msg: String(msg), tipo: String(tipo || 'info') });
        }
    };

    // Si el codigo usa el dialogo NATIVO, el test se cae aqui.
    w.confirm = function () {
        registro.nativos.push('confirm');
        throw new Error('se uso el confirm() nativo de Electron');
    };
    w.alert = function () {
        registro.nativos.push('alert');
        throw new Error('se uso el alert() nativo de Electron');
    };

    w.planPortalComponent = { companyName: 'Tempoactiva SAS' };

    // Que el DOMContentLoaded de jsdom no corra initializePortal por su cuenta:
    // se llama a mano, para que las peticiones sean deterministas.
    await new Promise(function (r) { setTimeout(r, 0); });

    const sandbox = {
        window: w,
        document: d,
        console: { log: function () {}, warn: function () {}, error: function () {} },
        setTimeout: setTimeout,
        clearTimeout: clearTimeout
    };
    try {
        vm.createContext(sandbox);
        vm.runInContext(F.homeJs, sandbox);
    } catch (e) {
        return { ok: false, detalle: 'plan-home.js tiro al evaluarse: ' + (e && e.message) };
    }
    if (typeof sandbox.initializePortal !== 'function') {
        return { ok: false, detalle: 'no quedo definida initializePortal' };
    }
    if (typeof sandbox.clonePlan !== 'function') {
        return { ok: false, detalle: 'no quedo definida clonePlan' };
    }

    try {
        await sandbox.initializePortal();
    } catch (e) {
        return { ok: false, detalle: 'initializePortal tiro: ' + (e && e.message) };
    }

    return { ok: true, w: w, d: d, s: sandbox, registro: registro };
}

function peticionesDe(reg, tipo) {
    return reg.requests.filter(function (r) { return r.type === tipo; });
}

/** 📦1193 · Hace clic en un boton del modal y deja correr los awaits del
 *  manejador (el clon es asincrono: el clic no espera la respuesta). */
async function clicEn(M, selector) {
    const el = M.d.querySelector(selector);
    if (!el) return false;
    el.dispatchEvent(new M.w.MouseEvent('click', { bubbles: true, cancelable: true }));
    for (let i = 0; i < 25; i++) await new Promise(function (r) { setTimeout(r, 0); });
    return true;
}

// ── La evaluacion ─────────────────────────────────────────────────────────
async function evaluar(F) {
    const rojos = [];
    let total = 0;
    const codigo = sinComentarios(F.homeJs);
    const ok = function (nombre, cond, detalle) {
        total++;
        if (!cond) rojos.push(nombre + (detalle ? ' → ' + detalle : ''));
    };

    // ── 1 · el camino feliz: clonar ──
    const M = await montar(F, { archivos: [{ name: ARCHIVO_2026 }] });
    if (!M.ok) {
        return { total: 1, rojos: ['no se pudo montar el portal → ' + M.detalle] };
    }
    const reg = M.registro;

    let fallo = null;
    try {
        await M.s.clonePlan();
    } catch (e) {
        fallo = e && e.message;
    }
    ok('1) la clonacion no se cae (el flujo completo)', !fallo, fallo || '');

    ok('2) la pantalla NO usa el confirm() nativo de Electron',
        reg.nativos.indexOf('confirm') === -1 &&
        !/(^|[^.\w])confirm\s*\(/.test(codigo),
        'nativos=' + reg.nativos.join(',') + ' · el codigo tiene un confirm() desnudo');

    ok('3) la clonacion pide confirmacion con el MODAL DE PERIODOS (el del tablero)',
        reg.confirms.length === 0 &&
        M.d.querySelector('#plan-clonar') !== null &&
        M.d.querySelector('#plan-clonar').classList.contains('is-open') &&
        M.d.querySelectorAll('#plan-clonar-years .kair-year').length === 1,
        'confirmaciones=' + reg.confirms.length +
        ' · modal=' + (M.d.querySelector('#plan-clonar') ? M.d.querySelector('#plan-clonar').className : 'nada') +
        ' · tarjetas=' + M.d.querySelectorAll('#plan-clonar-years .kair-year').length);

    const nota = M.d.querySelector('#plan-clonar-note');
    ok('4) el modal dice QUE archivo se crea (origen y destino)',
        !!nota &&
        nota.textContent.indexOf(ARCHIVO_2027) !== -1 &&
        nota.textContent.indexOf('2027') !== -1,
        'nota=' + (nota ? nota.textContent : 'nada'));

    /* 📦1193 · El clon pide la eleccion en el modal de periodos (como el
       tablero) y recien despues clona. */
    await clicEn(M, '#plan-clonar-ok');

    const dups = peticionesDe(reg, 'duplicate-budget-file-request');
    ok('5) la copia la hace el proceso principal (duplicate-budget-file), como el tablero',
        dups.length === 1 &&
        String(dups[0].payload.newYear) === '2027' &&
        String(dups[0].payload.currentFilePath).indexOf(ARCHIVO_2026) !== -1,
        'peticiones=' + dups.length + ' · ' + JSON.stringify(dups[0] && dups[0].payload));

    ok('6) el archivo original NO se reescribe a mano',
        peticionesDe(reg, 'write-excel-file-request').length === 0 &&
        peticionesDe(reg, 'read-excel-file-request').length === 0 &&
        codigo.indexOf('write-excel-file') === -1,
        'el portal sigue escribiendo el Excel a mano');

    ok('7) el exito se avisa con el toast de la app (no con un alert)',
        reg.toasts.length === 1 &&
        reg.toasts[0].tipo === 'success' &&
        reg.toasts[0].msg.indexOf(ARCHIVO_2027) !== -1 &&
        reg.nativos.indexOf('alert') === -1,
        'toasts=' + JSON.stringify(reg.toasts) + ' · nativos=' + reg.nativos.join(','));

    ok('8) la pila "Anio Activo" muestra el anio REAL del plan',
        M.d.querySelector('#activeYear').textContent.trim() === '2026',
        'pildora=' + M.d.querySelector('#activeYear').textContent);

    ok('9) el portal no deja dialogos nativos de funcion en la pantalla',
        codigo.indexOf("alert('Función") === -1 &&
        codigo.indexOf('alert(`Función') === -1,
        'quedan alerts() de las tarjetas de la portada');

    // ── 2 · al cancelar ──
    const C = await montar(F, { archivos: [{ name: ARCHIVO_2026 }] });
    if (!C.ok) {
        return { total: total + 1, rojos: rojos.concat('no se pudo montar el portal (cancelar) → ' + C.detalle) };
    }
    let falloC = null;
    try {
        await C.s.clonePlan();
    } catch (e) {
        falloC = e && e.message;
    }
    ok('10) al cerrar el modal sin confirmar NO se clona nada',
        !falloC &&
        C.registro.confirms.length === 0 &&
        peticionesDe(C.registro, 'duplicate-budget-file-request').length === 0 &&
        C.registro.toasts.length === 0,
        'fallo=' + falloC + ' · dups=' + peticionesDe(C.registro, 'duplicate-budget-file-request').length);

    // ── 3 · el proceso principal NO puede clonar ──
    const E = await montar(F, {
        archivos: [{ name: ARCHIVO_2026 }],
        respuestas: {
            'duplicate-budget-file-request': {
                success: false,
                error: 'Ya existe un archivo con el nombre "' + ARCHIVO_2027 + '" en la carpeta.'
            }
        }
    });
    if (!E.ok) {
        return { total: total + 1, rojos: rojos.concat('no se pudo montar el portal (falla el proceso) → ' + E.detalle) };
    }
    let falloE = null;
    try {
        await E.s.clonePlan();
        await clicEn(E, '#plan-clonar-ok');
    } catch (e) {
        falloE = e && e.message;
    }
    ok('11) si el proceso principal NO puede clonar, la pantalla lo avisa y NO dice que si',
        !falloE &&
        E.registro.alerts.length === 1 &&
        E.registro.alerts[0].type === 'error' &&
        E.registro.toasts.length === 0 &&
        E.registro.nativos.indexOf('alert') === -1,
        'fallo=' + falloE + ' · alerts=' + JSON.stringify(E.registro.alerts) +
        ' · toasts=' + JSON.stringify(E.registro.toasts));

    // ── 4 · no hay ningun plan ──
    const V = await montar(F, { archivos: [] });
    if (!V.ok) {
        return { total: total + 1, rojos: rojos.concat('no se pudo montar el portal (sin planes) → ' + V.detalle) };
    }
    let falloV = null;
    try {
        await V.s.clonePlan();
    } catch (e) {
        falloV = e && e.message;
    }
    ok('12) si no hay ningun plan en la carpeta, avisa y NO clona',
        !falloV &&
        V.registro.alerts.length === 1 &&
        V.registro.alerts[0].type === 'warning' &&
        peticionesDe(V.registro, 'duplicate-budget-file-request').length === 0,
        'fallo=' + falloV + ' · alerts=' + JSON.stringify(V.registro.alerts));

    // ── 5 · el puente: los mensajes que el portal manda ──
    ok('13) el portal busca los planes por el contrato real (find-submodule-path + get-documents-in-folder)',
        peticionesDe(reg, 'find-submodule-path-request').length >= 1 &&
        peticionesDe(reg, 'get-documents-in-folder-request').length >= 1 &&
        codigo.indexOf('detect-years-request') === -1,
        'find=' + peticionesDe(reg, 'find-submodule-path-request').length +
        ' · docs=' + peticionesDe(reg, 'get-documents-in-folder-request').length);

    ok('14) el renderer tiene el puente del clonado (duplicate-budget-file)',
        F.renderer.indexOf("case 'duplicate-budget-file-request':") !== -1 &&
        F.renderer.indexOf('window.electronAPI.duplicateBudgetFile') !== -1);

    ok('15) el portal se carga con su propio sello (cache-bust del portal)',
        /plan-home\.js\?v=PLAN-20261210-v\d+-/.test(F.logic));

    /* 📦1193 · El modal del portal es el MISMO del tablero: mismas clases y
       el CSS compartido (plan-modal.css). Si el tablero cambia el modal, el
       portal tiene que cambiar con el (el CSS compartido es una sola fuente). */
    ok('16) el modal de clonar es el MISMO selector de periodos del tablero',
        F.homeHtml.indexOf('id="plan-clonar"') !== -1 &&
        F.homeHtml.indexOf('class="kair-years" id="plan-clonar-years"') !== -1 &&
        F.homeHtml.indexOf('kair-modal__x') !== -1 &&
        F.homeHtml.indexOf('kair-modal__foot') !== -1 &&
        F.homeHtml.indexOf('plan-modal.css') !== -1 &&
        codigo.indexOf('kair-year__ico') !== -1 &&
        codigo.indexOf('kair-year__check') !== -1,
        'el modal del portal no usa las clases del tablero');

    ok('17) el modal de clonar se titula "Clonar Plan" y lo dice antes de clonar',
        F.homeHtml.indexOf('id="t-plan-clonar">Clonar Plan</h3>') !== -1 &&
        F.homeHtml.indexOf('Clonar Plan Actual a Nuevo Año') !== -1,
        'falta el titulo o el boton del tablero');

    /* 📦1193 · El CSS compartido del modal se acota a #plan-portal-container:
       si el renderer crea el contenedor con otro id, el modal sale SIN
       ESTILO (se ve como texto pelado). Este check ata el contrato. */
    ok('18) el CSS del modal encuentra el contenedor que crea el renderer',
        F.logic.indexOf("portalContainer.id = 'plan-portal-container'") !== -1 &&
        F.homeHtml.indexOf('plan-modal.css?v=PLAN-20261210-v2-modal') !== -1,
        'el CSS del modal no encontraria su contenedor');

    /* 📦1194 · Expectations nativas: Escape cierra cualquier dialogo. El modal
       de clonar se quedaba abierto (solo el de exportar escuchaba la tecla). */
    const X = await montar(F, { archivos: [{ name: ARCHIVO_2026 }] });
    if (!X.ok) {
        return { total: total + 1, rojos: rojos.concat('no se pudo montar el portal (escape) → ' + X.detalle) };
    }
    let falloX = null;
    let abiertoX = false;
    let cerradoX = false;
    try {
        await X.s.clonePlan();
        const modalX = X.d.getElementById('plan-clonar');
        abiertoX = !!modalX && modalX.className.indexOf('is-open') !== -1;
        X.d.dispatchEvent(new X.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        cerradoX = !!modalX && modalX.className.indexOf('is-open') === -1;
    } catch (e) {
        falloX = e && e.message;
    }
    ok('19) Escape cierra el modal de clonar (se cierra como cualquier dialogo)',
        !falloX && abiertoX && cerradoX,
        'fallo=' + falloX + ' · abrio=' + abiertoX + ' · cerro=' + cerradoX);

    return { total: total, rojos: rojos };
}

// ── Las mordidas: el test tiene que caerse ───────────────────────────────
function construirMordidas() {
    return [
        {
            nombre: 'el modal de clonar deja de cerrarse con Escape',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "    document.addEventListener('keydown', _escapeClonar);",
                    "    /* sin escape */");
            }
        },
        {
            nombre: 'el clon vuelve a clonar sin preguntar',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    '_abrirModalClonar(planes);',
                    '_abrirModalClonar(planes); _clonarSeleccion();');
            }
        },
        {
            nombre: 'el clon deja de decir que archivo se va a crear',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "const nuevo = _nombreClonado(planes.archivos[anio], destino);",
                    "const nuevo = '';");
            }
        },
        {
            nombre: 'el clon vuelve a copiar el Excel a mano (write-excel-file)',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "const clon = await callParentAPI('duplicate-budget-file', {",
                    "const clon = await callParentAPI('write-excel-file', {");
            }
        },
        {
            nombre: 'la portada vuelve a preguntar los anos por un mensaje que nadie atiende',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "const sub = await callParentAPI('find-submodule-path', {",
                    "const sub = await callParentAPI('detect-years-request', {");
            }
        },
        {
            nombre: 'el modal de clon vuelve a ser un si/no a ciegas',
            muta: function (A) {
                A.homeHtml = mutar(A.homeHtml,
                    'id="t-plan-clonar">Clonar Plan</h3>',
                    'id="t-plan-clonar">Clonar</h3>');
            }
        },
        {
            nombre: 'la pantalla miente: dice que clono aunque el proceso principal falle',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "await _aviso('No se pudo clonar el plan', error.message || 'Ocurrió un error inesperado.', 'error');",
                    "_kairToast('Plan clonado', 'success');");
            }
        }
    ];
}

// ═════════════════════════════════════════════════════════════════════════
// MAIN
// ═════════════════════════════════════════════════════════════════════════
(async function () {
    console.log('═══ 📦1191 · clonar periodos con la interfaz de la app ═══\n');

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
    const mordidas = construirMordidas();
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

    console.log('\n✅ Clonar periodos se confirma con el modal de la app y clona de verdad:\n' +
        '   · no hay ningun dialogo nativo en la pantalla\n' +
        '   · el modal dice que archivo se crea antes de crear\n' +
        '   · la copia la hace el proceso principal, como en el tablero');
})();
