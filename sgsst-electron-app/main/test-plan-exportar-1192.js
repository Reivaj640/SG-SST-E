// main/test-plan-exportar-1192.js
// 📦1192 · "Exportar Plan" con periodos y formato.
//
// -- Por que este test existe --
// La tarjeta "Exportar Plan" era un aviso de mentira: un modal que decia
// "se generará un archivo Excel/PDF del plan de trabajo vigente" y no
// exportaba nada. Ademas el año que nombraba estaba FIJO en el HTML (2025),
// porque la inicializacion del portal nunca corria (el script se inyecta
// cuando el DOM ya cargo: el DOMContentLoaded ya habia pasado). Con un solo
// plan no se nota, pero con varios periodos el owner no podia exportar el
// que no fuera el último.
//
// Lo que este test fija:
//   · La tarjeta abre un modal ESTRUCTURADO: los periodos que hay en la
//     carpeta (con el archivo de cada uno) y el formato.
//   · El Excel se COPIA de verdad (download-document + el diálogo de guardado
//     de la app + upload-document) y el original no se toca.
//   · El PDF lo arma la pantalla del Informe Gerencial, que es la que tiene el
//     dato y el calculo: el portal le pide un PDF por cada periodo.
//   · Sin periodos marcados no se exporta nada (ni se dice que sí).
//   · El portal se inicializa aunque el DOM ya esté cargado.
//
// Uso: node main/test-plan-exportar-1192.js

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
    informe: leer('modules/gestion-integral/plan-trabajo/plan-informe.html'),
    renderer: leer('renderer.js'),
    preload: leer('preload.js'),
    main: leer('main.js')
};

// ── Mutar sin String.replace con $ (trampa del PROMPT.md) ────────────────
function mutar(texto, antes, despues) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' + String(antes).slice(0, 70));
    }
    return partes.join(despues);
}

/** El codigo SIN comentarios (trampa 405: el stripper se le pasa codigo). */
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
const ARCHIVO_2025 = 'GI-FO-045 PLAN DE TRABAJO ANUAL 2025 SST.xlsx';
const ARCHIVO_2026 = 'GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xlsx';
const CARPETA = 'C:/EMPRESA/2. Gestion Integral/2.4.1 Plan de Trabajo Anual';

/**
 * Monta el portal en jsdom (PROMPT.md §7.2b), con el puente simulado, los
 * diálogos de la app stubbeados y el puente de electronAPI (el que copia el
 * Excel) también.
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
    const RESP = {
        'find-submodule-path-request': { success: true, path: CARPETA },
        'get-documents-in-folder-request': { success: true, files: archivos },
        'get-file-path-request': { success: true, path: CARPETA + '/' + (archivos[0] ? archivos[0].name : '') }
    };
    const registro = {
        requests: [], toasts: [], alertas: [], copiados: [], pdf: null, guardados: []
    };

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

    w.KairConfirm = {
        confirm: function (o) { registro.confirms = (registro.confirms || []).concat([o]); return Promise.resolve(opts.confirm !== false); },
        alert: function (o) { registro.alertas.push(o); return Promise.resolve(); }
    };
    w.KAIRToast = { show: function (msg, tipo) { registro.toasts.push({ msg: String(msg), tipo: String(tipo || 'info') }); } };
    w.confirm = function () { throw new Error('se uso el confirm() nativo de Electron'); };
    w.alert = function () { throw new Error('se uso el alert() nativo de Electron'); };

    // El puente que copia el Excel (download + dialogo de guardado + escritura).
    w.electronAPI = {
        /* 📦1195 · La ruta del archivo se pide por el puente DIRECTO (no por
           el postMessage): si el mensaje se pierde, el await queda colgado y
           el clic se queda mudo (trampa 407). */
        getFilePath: function (payload) {
            registro.rutas = (registro.rutas || []).concat([payload]);
            /* 📦1195 · Se captura el boton EN EL MOMENTO en que la exportacion
               esta en curso (sin carreras de tiempo). */
            const boton = d.getElementById('plan-export-ok');
            registro.botonDurante = boton
                ? { disabled: !!boton.disabled, texto: String(boton.textContent || '') }
                : null;
            const listo = function () {
                return Promise.resolve({
                    success: true,
                    path: CARPETA + '/' + (payload && payload.fileName ? payload.fileName : ''),
                    exists: true
                });
            };
            if (!opts.esperar) return listo();
            return new Promise(function (r) { setTimeout(function () { listo().then(r); }, opts.esperar); });
        },
        planLog: function (mensaje) {
            registro.logs = (registro.logs || []).concat([String(mensaje)]);
            return Promise.resolve(true);
        },
        downloadDocument: function (filePath) {
            if (opts.fallarDescarga) return Promise.resolve({ success: false, error: 'No se pudo leer el archivo.' });
            registro.copiados.push({ op: 'download', filePath: filePath });
            return Promise.resolve({ success: true, fileName: 'plan.xlsx', base64Data: 'BASE64' });
        },
        showSaveDialog: function (options) {
            registro.guardados.push(options);
            if (opts.cancelarGuardado) return Promise.resolve(null);
            if (opts.destinoOriginal) {
                const primero = (opts.archivos || [{ name: ARCHIVO_2026 }])[0];
                return Promise.resolve(CARPETA + '/' + primero.name);
            }
            return Promise.resolve(CARPETA + '/EXPORT ' + (registro.guardados.length) + '.xlsx');
        },
        uploadDocument: function (payload) {
            registro.copiados.push({ op: 'upload', payload: payload });
            return Promise.resolve({ success: true, path: payload.destinationPath });
        }
    };

    w.planPortalComponent = {
        companyName: 'Tempoactiva SAS',
        enterInformeGerencial: function (anios) { registro.pdf = anios || null; return Promise.resolve(); }
    };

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
    if (typeof sandbox.exportPlan !== 'function') {
        return { ok: false, detalle: 'no quedo definida exportPlan' };
    }

    return { ok: true, w: w, d: d, s: sandbox, registro: registro };
}

function checksDe(reg, tipo) {
    return reg.requests.filter(function (r) { return r.type === tipo; });
}

/** El bloque de una funcion dentro de un archivo: los checks que protegen un
 *  comportamiento se anclan AL BLOQUE, no a una cadena que puede aparecer en
 *  otro lado (una cadena repetida deja el check sin proteccion). */
function bloqueDe(texto, desde, hasta) {
    const i = texto.indexOf(desde);
    if (i === -1) return '';
    const j = hasta ? texto.indexOf(hasta, i) : -1;
    return texto.slice(i, j === -1 ? texto.length : j);
}

/** Marca un periodo del modal si existe. Si el modal no se abrio (mutante),
 *  no se truena: que lo delate un check, no una excepcion. */
function marcarEn(d, anio) {
    const t = d.querySelector('#plan-export-years .kair-year[data-anio="' + anio + '"]');
    if (t) t.classList.add('is-sel');
}

/** 📦1193 · Hace clic en una tarjeta del modal (como el owner) y deja correr
 *  los manejadores. */
async function clicEn(M, selector) {
    const el = M.d.querySelector(selector);
    if (!el) return false;
    el.dispatchEvent(new M.w.MouseEvent('click', { bubbles: true, cancelable: true }));
    for (let i = 0; i < 10; i++) await new Promise(function (r) { setTimeout(r, 0); });
    return true;
}

/** 📦1193 · Desmarcar todas las tarjetas de periodo. */
function desmarcarTodos(d) {
    d.querySelectorAll('#plan-export-years .kair-year').forEach(function (t) {
        t.classList.remove('is-sel');
    });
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

    // ── 1 · el modal se abre con los periodos REALES ──
    const M = await montar(F, { archivos: [{ name: ARCHIVO_2025 }, { name: ARCHIVO_2026 }] });
    if (!M.ok) return { total: 1, rojos: ['no se pudo montar el portal → ' + M.detalle] };
    const reg = M.registro;

    let fallo = null;
    try {
        await M.s.exportPlan();
    } catch (e) {
        fallo = e && e.message;
    }
    ok('1) la tarjeta abre el modal de exportacion (no se cae)', !fallo, fallo || '');

    const modal = M.d.querySelector('#plan-export');
    ok('2) el modal de exportacion existe y esta en el portal',
        !!modal && F.homeHtml.indexOf('id="plan-export"') !== -1,
        'no se encontro el modal en el HTML del portal');

    const tarjetas = M.d.querySelectorAll('#plan-export-years .kair-year');
    const valores = Array.prototype.map.call(tarjetas, function (t) { return t.getAttribute('data-anio'); });
    ok('3) el modal lista UNA TARJETA por periodo encontrado',
        tarjetas.length === 2 &&
        valores[0] === '2026' && valores[1] === '2025',
        'tarjetas=' + tarjetas.length + ' · valores=' + valores.join(','));

    const listaAnios = M.d.querySelector('#plan-export-years');
    ok('4) el modal dice el archivo de cada periodo (no solo el año)',
        !!listaAnios &&
        listaAnios.innerHTML.indexOf(ARCHIVO_2026) !== -1 &&
        listaAnios.innerHTML.indexOf(ARCHIVO_2025) !== -1);

    ok('5) el modal ofrece los dos formatos (Excel del plan / Informe gerencial)',
        M.d.querySelectorAll('#plan-export-formatos .kair-year').length === 2 &&
        M.d.querySelector('#plan-export-formatos .kair-year[data-formato="excel"]') !== null &&
        M.d.querySelector('#plan-export-formatos .kair-year[data-formato="pdf"]') !== null);

    ok('6) el modal es el MISMO selector de periodos del tablero (misma estructura y CSS)',
        modal && modal.className.indexOf('kair-overlay') !== -1 &&
        F.homeHtml.indexOf('class="kair-years" id="plan-export-years"') !== -1 &&
        F.homeHtml.indexOf('kair-btn--primary') !== -1 &&
        F.homeHtml.indexOf('plan-modal.css') !== -1);

    // ── 2 · la copia del Excel (el caso real) ──
    marcarEn(M.d, '2026');
    marcarEn(M.d, '2025');
    let falloExcel = null;
    try {
        await M.s._exportarSeleccion();
    } catch (e) {
        falloExcel = e && e.message;
    }
    ok('7) al exportar se COPIAN los archivos (download + guardado + escritura)',
        !falloExcel &&
        reg.copiados.filter(function (c) { return c.op === 'download'; }).length === 2 &&
        reg.guardados.length === 2 &&
        reg.copiados.filter(function (c) { return c.op === 'upload'; }).length === 2,
        'fallo=' + falloExcel + ' · copiados=' + JSON.stringify(reg.copiados) + ' · guardados=' + reg.guardados.length);

    const up = reg.copiados.filter(function (c) { return c.op === 'upload'; })[0];
    ok('8) la copia se escribe con el nombre y la carpeta que eligió el owner',
        !!up && up.payload.fileName === 'EXPORT 1.xlsx' &&
        up.payload.destinationPath === CARPETA + '/' &&
        up.payload.base64Data === 'BASE64',
        up ? JSON.stringify(up.payload) : 'no se copió nada');

    ok('9) el original NO se toca: se copia, no se mueve ni se borra',
        F.homeJs.indexOf('delete-document') === -1 &&
        F.homeJs.indexOf('move-document') === -1 &&
        F.homeJs.indexOf('write-excel-file') === -1);

    ok('10) la exportacion avisa el resultado con el toast de la app',
        reg.toasts.filter(function (t) { return t.tipo === 'success'; }).length >= 2 &&
        reg.toasts.some(function (t) { return t.msg.indexOf('2026') !== -1; }) &&
        reg.toasts.some(function (t) { return t.msg.indexOf('2025') !== -1; }),
        JSON.stringify(reg.toasts));

    // ── 3 · sin periodos marcados no se exporta ──
    const S = await montar(F, { archivos: [{ name: ARCHIVO_2026 }] });
    if (!S.ok) return { total: total + 1, rojos: rojos.concat('no se pudo montar el portal (sin marcar) → ' + S.detalle) };
    let falloS = null;
    try {
        await S.s.exportPlan();
        // El modal abre con el periodo mas reciente marcado: para el caso
        // "sin marcar" hay que desmarcarlo a mano.
        desmarcarTodos(S.d);
        await S.s._exportarSeleccion();
    } catch (e) {
        falloS = e && e.message;
    }
    ok('11) sin periodos marcados NO se exporta nada (y avisa)',
        !falloS &&
        S.registro.copiados.length === 0 &&
        S.registro.toasts.some(function (t) { return t.tipo === 'warning'; }),
        'fallo=' + falloS + ' · copiados=' + S.registro.copiados.length + ' · toasts=' + JSON.stringify(S.registro.toasts));

    // ── 4 · el PDF lo arma la pantalla del Informe ──
    const P = await montar(F, { archivos: [{ name: ARCHIVO_2025 }, { name: ARCHIVO_2026 }] });
    if (!P.ok) return { total: total + 1, rojos: rojos.concat('no se pudo montar el portal (pdf) → ' + P.detalle) };
    let falloP = null;
    try {
        // El modal se puebla al ABRIRSE: primero se abre, despues se marca.
        await P.s.exportPlan();
        // El 2026 viene marcado por defecto: se desmarca y se marca el 2025.
        await clicEn(P, '#plan-export-years .kair-year[data-anio="2026"]');
        await clicEn(P, '#plan-export-years .kair-year[data-anio="2025"]');
        // El PDF: un clic deselecciona el Excel.
        await clicEn(P, '#plan-export-formatos .kair-year[data-formato="pdf"]');
        await P.s._exportarSeleccion();
    } catch (e) {
        falloP = e && e.message;
    }
    ok('12) el PDF se pide a la pantalla del Informe (la que tiene el dato)',
        !falloP && P.registro.pdf && P.registro.pdf.length === 1 && P.registro.pdf[0] === '2025',
        'fallo=' + falloP + ' · pdf=' + JSON.stringify(P.registro.pdf));

    const bloqueExporta = bloqueDe(F.informe, 'async function exportarPeriodos(anios){', '/* ---------------- Botones');
    ok('13) la pantalla del Informe arma un PDF por cada periodo (no uno solo)',
        /exportarPeriodos/.test(F.informe) &&
        /urlParams\.get\('exportar'\)/.test(F.informe) &&
        bloqueExporta.indexOf('for (var i = 0; i < anios.length; i++)') !== -1 &&
        bloqueExporta.indexOf('await cargarAnio(String(anioSel));') !== -1,
        'el informe no tiene el bucle de exportacion');

    ok('14) el portal pasa los periodos pedidos a la pantalla del Informe',
        /enterInformeGerencial\(aniosExport\)/.test(F.logic) &&
        F.logic.indexOf('&exportar=') !== -1);

    ok('15) el puente tiene lo que hace falta para copiar y guardar el Excel',
        F.preload.indexOf('showSaveDialog: (options) => ipcRenderer.invoke(\'save-file-dialog\', options)') !== -1 &&
        F.preload.indexOf('downloadDocument: (filePath)') !== -1 &&
        F.preload.indexOf('uploadDocument: (payload)') !== -1 &&
        F.renderer.indexOf("case 'download-document-request':") !== -1 &&
        F.renderer.indexOf("case 'upload-document-request':") !== -1);

    ok('16) el portal se inicializa aunque el DOM ya esté cargado',
        /document\.readyState === 'loading'/.test(codigo) &&
        codigo.indexOf('addEventListener(\'DOMContentLoaded\', initializePortal)') !== -1,
        'el portal sigue esperando un DOMContentLoaded que ya pasó');

    ok('17) el modal no inventa datos: los periodos vienen de la carpeta',
        codigo.indexOf('detectarPlanes()') !== -1 &&
        /planes\.anios\.forEach/.test(codigo) &&
        F.homeHtml.indexOf('id="plan-export-years"') !== -1,
        'el modal no lee los periodos reales');

    // ── 5 · lo que la revision del diff objected ──
    // El dialogo de guardado: por defecto NO puede ofrecer el archivo del
    // plan (el proceso principal SOBRESCRIBE lo que ya existe).
    ok('18) el dialogo de guardado NO ofrece el archivo del plan por defecto',
        reg.guardados.length >= 1 &&
        String(reg.guardados[0].defaultPath || '').indexOf('(copia)') !== -1 &&
        String(reg.guardados[0].defaultPath || '').indexOf(ARCHIVO_2026) === -1,
        'defaultPath=' + (reg.guardados[0] ? reg.guardados[0].defaultPath : 'nada'));

    // Si el owner elige la ruta del ORIGINAL, no se escribe nada y se avisa.
    const O = await montar(F, { archivos: [{ name: ARCHIVO_2026 }], destinoOriginal: true });
    if (!O.ok) return { total: total + 1, rojos: rojos.concat('no se pudo montar el portal (destino original) -> ' + O.detalle) };
    let falloO = null;
    try {
        await O.s.exportPlan();
        await O.s._exportarSeleccion();
    } catch (e) {
        falloO = e && e.message;
    }
    ok('19) si el destino es el mismo archivo del plan, NO se escribe (el original no se toca)',
        !falloO &&
        O.registro.copiados.filter(function (c) { return c.op === 'upload'; }).length === 0 &&
        O.registro.toasts.some(function (t) { return t.tipo === 'warning' && t.msg.indexOf('mismo archivo') !== -1; }),
        'fallo=' + falloO + ' · copiados=' + JSON.stringify(O.registro.copiados) + ' · toasts=' + JSON.stringify(O.registro.toasts));

    // El puente: si no responde, el await no queda colgado para siempre.
    ok('20) si el puente no responde, el portal avisa (no queda mudo)',
        /setTimeout/.test(codigo) &&
        /no respond/.test(codigo) &&
        /reject\(new Error/.test(codigo),
        'el portal puede quedarse esperando para siempre');

    // El informe: cancelar el guardado NO es un fallo.
    const bloqueDescarga = bloqueDe(F.informe, 'async function descargarInforme(){', '/* ---------------- Cada pantalla');
    const bloqueCatch = bloqueDe(bloqueDescarga, '} catch (e) {', '} finally {');
    ok('21) el informe distingue "cancelado" de "fallo"',
        bloqueCatch.indexOf("indexOf('cancelado')") !== -1 &&
        bloqueCatch.indexOf('Guardado cancelado') !== -1,
        'el catch del informe trata la cancelacion como un error');

    // El informe: un ano sin actividades no genera un PDF en blanco.
    ok('22) el informe no genera un PDF de un ano sin actividades y no dice "terminada" si no salio nada',
        bloqueExporta.indexOf('if (!datos.length)') !== -1 &&
        bloqueExporta.indexOf('periodsData') !== -1 &&
        bloqueExporta.indexOf('hechos') !== -1 &&
        bloqueExporta.indexOf('No se genero ningun informe') !== -1,
        'el informe puede generar un PDF vacio y decir que salio bien');

    // ── 6 · 📦1194 · el modal se LEE bien ──
    // Los dos bloques (periodos y formato) van rotulados igual: sin la
    // etiqueta "Periodos" el primer grupo de tarjetas no se entendia.
    const htmlModal = F.homeHtml;
    const iEtqPer = htmlModal.indexOf('>Periodos<');
    const iAnios = htmlModal.indexOf('id="plan-export-years"');
    const iEtqFor = htmlModal.indexOf('>Formato<');
    const iFormatos = htmlModal.indexOf('id="plan-export-formatos"');
    ok('23) el modal rotula los dos bloques: "Periodos" y "Formato" (se lee sin adivinar)',
        iEtqPer !== -1 && iAnios !== -1 && iEtqFor !== -1 && iFormatos !== -1 &&
        iEtqPer < iAnios && iEtqFor < iFormatos,
        'etiquetas=' + iEtqPer + '/' + iEtqFor + ' · bloques=' + iAnios + '/' + iFormatos);

    // La nota del pie dice lo que va a pasar SEGUN el formato: con Excel se
    // copia el archivo del periodo, con PDF se genera un informe. Antes decia
    // "se crea una copia" para los dos casos (y con PDF no es una copia).
    const N = await montar(F, { archivos: [{ name: ARCHIVO_2026 }] });
    if (!N.ok) return { total: total + 1, rojos: rojos.concat('no se pudo montar el portal (nota) -> ' + N.detalle) };
    let notaExcel = '', notaPdf = '';
    try {
        await N.s.exportPlan();
        const n1 = N.d.getElementById('plan-export-note');
        notaExcel = n1 ? n1.textContent : '';
        await clicEn(N, '#plan-export-formatos .kair-year[data-formato="pdf"]');
        const n2 = N.d.getElementById('plan-export-note');
        notaPdf = n2 ? n2.textContent : '';
    } catch (e) {
        notaExcel = 'ERROR: ' + (e && e.message);
    }
    ok('24) la nota del pie dice lo que va a pasar segun el formato (Excel copia, PDF informe)',
        notaExcel.indexOf('COPIA') !== -1 &&
        notaExcel.indexOf('no se toca') !== -1 &&
        notaPdf.indexOf('PDF') !== -1 &&
        notaExcel !== notaPdf,
        'excel="' + notaExcel + '" · pdf="' + notaPdf + '"');

    // ── 6 · 📦1195 · el clic TIENE que llegar al botón ──
    // Lo que el Dueño reportó: al pulsar "Exportar" no pasaba nada. Con el
    // botón enganchado al ABRIR el modal, el clic llega siempre.
    const Z = await montar(F, { archivos: [{ name: ARCHIVO_2026 }] });
    if (!Z.ok) return { total: total + 1, rojos: rojos.concat('no se pudo montar el portal (clic) -> ' + Z.detalle) };
    let falloZ = null;
    try {
        await Z.s.exportPlan();
        await clicEn(Z, '#plan-export-ok');
    } catch (e) {
        falloZ = e && e.message;
    }
    ok('25) al pulsar Exportar el clic LLEGA al boton (la exportacion arranca)',
        !falloZ && Z.registro.guardados.length === 1 && Z.registro.copiados.length >= 1,
        'fallo=' + falloZ + ' · guardados=' + Z.registro.guardados.length + ' · copiados=' + Z.registro.copiados.length);

    // ── 7 · 📦1195 · el botón dice que está trabajando ──
    const durante = Z.registro.botonDurante;
    ok('26) mientras exporta, el boton dice "Exportando" y no se puede volver a pulsar',
        !!durante && durante.disabled === true && durante.texto.indexOf('Exportando') !== -1,
        'estado del boton=' + JSON.stringify(durante));

    // ── 8 · 📦1195 · el aviso dice DÓNDE quedó el archivo ──
    const okDestino = Z.registro.toasts.some(function (t) {
        return t.tipo === 'success' && t.msg.indexOf('exportado en') !== -1 && t.msg.indexOf(CARPETA) !== -1;
    });
    ok('27) el aviso de exito dice DONDE quedo el archivo',
        okDestino,
        JSON.stringify(Z.registro.toasts));

    // ── 9 · 📦1195 · un fallo SIEMPRE se ve (nunca un clic mudo) ──
    const F2 = await montar(F, { archivos: [{ name: ARCHIVO_2026 }], fallarDescarga: true });
    if (!F2.ok) return { total: total + 1, rojos: rojos.concat('no se pudo montar el portal (fallo) -> ' + F2.detalle) };
    let falloF2 = null;
    try {
        await F2.s.exportPlan();
        await clicEn(F2, '#plan-export-ok');
        await new Promise(function (r) { setTimeout(r, 30); });
    } catch (e) {
        falloF2 = e && e.message;
    }
    ok('28) si la exportacion falla, el Dueño ve el aviso (no queda mudo)',
        !falloF2 && F2.registro.alertas.length >= 1 &&
        String(F2.registro.alertas[0].message || '').indexOf('No se pudo leer') !== -1,
        'fallo=' + falloF2 + ' · alertas=' + JSON.stringify(F2.registro.alertas));

    // ── 10 · 📦1195 · la nota dice que el archivo se guarda donde él elija ──
    ok('29) la nota del modal dice DONDE se guarda el archivo',
        String(Z.d.getElementById('plan-export-note').textContent).indexOf('elegir dónde guardarla') !== -1,
        (Z.d.getElementById('plan-export-note') || {}).textContent);

    return { total: total, rojos: rojos };
}

// ── Las mordidas: el test tiene que caerse ───────────────────────────────
function construirMordidas() {
    return [
        {
            nombre: 'la tarjeta vuelve a ser un aviso de un solo año',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "async function exportPlan() {\n    let planes = null;",
                    "async function exportPlan() {\n    await _aviso('Exportar Plan 2025', 'Se generará un archivo Excel/PDF con el plan de trabajo vigente.', 'info');\n    return;\n    let planes = null;");
            }
        },
        {
            nombre: 'el modal deja de listar los periodos (solo el año fijo)',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "    planes.anios.forEach(function (anio, i) {\n        const tarjeta = document.createElement('button');\n        tarjeta.type = 'button';\n        tarjeta.className = 'kair-year' + (i === 0 ? ' is-sel' : '');\n        tarjeta.setAttribute('data-anio', anio);\n        tarjeta.innerHTML =\n            '<span class=\"kair-year__ico\">' + _SVG_DOC + '</span>' +\n            '<b>' + _esc(anio) + '</b>' +\n            '<small>' + _esc(planes.archivos[anio]) + '</small>' +\n            '<span class=\"kair-year__check\">' + _SVG_CHECK + '</span>';\n        tarjeta.addEventListener('click', function () {\n            tarjeta.classList.toggle('is-sel');\n        });",
                    "    [{ anio: '2025' }].forEach(function (anio, i) {\n        const tarjeta = document.createElement('button');\n        tarjeta.type = 'button';\n        tarjeta.className = 'kair-year' + (i === 0 ? ' is-sel' : '');\n        tarjeta.setAttribute('data-anio', anio);\n        tarjeta.innerHTML =\n            '<span class=\"kair-year__ico\">' + _SVG_DOC + '</span>' +\n            '<b>' + _esc(anio) + '</b>' +\n            '<small>' + _esc(planes.archivos[anio]) + '</small>' +\n            '<span class=\"kair-year__check\">' + _SVG_CHECK + '</span>';\n        tarjeta.addEventListener('click', function () {\n            tarjeta.classList.toggle('is-sel');\n        });");
            }
        },
        {
            nombre: 'la copia del Excel deja de preguntar dónde guardarla',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "            const destino = await api.showSaveDialog({",
                    "            const destino = CARPETA + '/copia.xlsx'; if (false) await api.showSaveDialog({");
            }
        },
        {
            nombre: 'el PDF deja de delegar en la pantalla del Informe',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "await window.planPortalComponent.enterInformeGerencial(anios);",
                    "await window.planPortalComponent.enterInformeGerencial();");
            }
        },
        {
            nombre: 'la pantalla del Informe solo saca el PDF del primer periodo',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    'for (var i = 0; i < anios.length; i++){',
                    'for (var i = 0; i < 1; i++){');
            }
        },
        {
            nombre: 'el portal vuelve a esperar un DOMContentLoaded que ya pasó',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "if (document.readyState === 'loading') {\n    document.addEventListener('DOMContentLoaded', initializePortal);\n} else {\n    initializePortal();\n}",
                    "document.addEventListener('DOMContentLoaded', function () { initializePortal(); });");
            }
        },
        {
            nombre: 'el dialogo de guardado vuelve a ofrecer el archivo del plan',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    '_nombreExportado(planes.archivos[anio])',
                    'planes.archivos[anio]');
            }
        },
        {
            nombre: 'el portal vuelve a dejar el await colgado si el puente no responde',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "        const cuenta = setTimeout(function () {\n            window.removeEventListener('message', handleResponse);\n            reject(new Error('El proceso principal no respondió a tiempo (' + type + ').'));\n        }, 15000);",
                    "        const cuenta = 0;");
            }
        },
        {
            nombre: 'el informe vuelve a tratar "cancelado" como un fallo',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    "    if (String(msg).toLowerCase().indexOf('cancelado') !== -1){\n      toast('Guardado cancelado.', 'info');\n    } else {",
                    "    if (false){\n      toast('Guardado cancelado.', 'info');\n    } else {");
            }
        },
        {
            nombre: 'el informe vuelve a generar el PDF sin comprobar los datos',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    "      var datos = REAL.periodsData[String(anioSel)] || [];\n      if (!datos.length){\n        toast('No se pudo calcular el informe de ' + y + ': el archivo no tiene actividades.', 'warn');\n        continue;\n      }",
                    "      var datos = REAL.periodsData[String(anioSel)] || [];");
            }
        },
        {
            nombre: 'la pantalla del Informe deja de recargar el ano antes de cada PDF',
            muta: function (A) {
                A.informe = mutar(A.informe,
                    "await cargarAnio(String(anioSel));\n      /* 📦1192",
                    "/* 📦1192");
            }
        },
        {
            nombre: 'la nota del pie deja de decir lo que pasa segun el formato',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "    nota.textContent = (formato === 'pdf')\n        ? 'Se genera un informe en PDF por cada periodo elegido y te deja elegir dónde guardarlo.'\n        : 'Se crea una COPIA del archivo del periodo y te deja elegir dónde guardarla. El plan original no se toca.';",
                    "    nota.textContent = 'Se crea una copia del archivo del periodo. El plan no se toca.';");
            }
        },
        {
            nombre: 'el boton deja de decir que esta trabajando',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "        btn.innerHTML = '<svg width=\"15\" height=\"15\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><path d=\"M21 12a9 9 0 1 1-6.2-8.6\"/></svg> Exportando\\u2026';",
                    "        btn.innerHTML = _htmlBotonExportar;");
            }
        },
        {
            nombre: 'el aviso de exito deja de decir donde quedo el archivo',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "_kairToast('Plan ' + anio + ' exportado en ' + carpeta, 'success');",
                    "_kairToast('Plan ' + anio + ' exportado.', 'success');");
            }
        },
        {
            nombre: 'el modal deja de rotular el bloque de periodos',
            muta: function (A) {
                A.homeHtml = mutar(A.homeHtml,
                    '<div class="kair-modal__label">Periodos</div>',
                    '<div class="kair-modal__label"></div>');
            }
        }
    ];
}

// ═════════════════════════════════════════════════════════════════════════
// MAIN
// ═════════════════════════════════════════════════════════════════════════
(async function () {
    console.log('═══ 📦1192 · exportar el plan: periodos y formato ═══\n');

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

    console.log('\n✅ Exportar el plan deja de ser un aviso:\n' +
        '   · el modal lista los periodos que hay y el formato\n' +
        '   · el Excel se copia de verdad y el original no se toca\n' +
        '   · el PDF lo arma la pantalla del Informe, un PDF por periodo');
})();
