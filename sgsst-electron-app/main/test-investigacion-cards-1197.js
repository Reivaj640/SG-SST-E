// main/test-investigacion-cards-1197.js
// 📦1197 · El home de Investigación de Accidentes e Incidentes con "card dentro
// de card" (el diseño ya aprobado en el resto de la app).
//
// -- Por que este test existe --
// El owner vio el home de 3.2.2 (Gestión de la Salud) con los dos KPI PLANOS
// (0 PENDIENTES / 41 COMPLETADAS: ícono + número + rótulo) y pidió: "ahora con
// accidente de trabajo las cards dentro de cards como ya lo hicimos antes".
//
// Lo que este test fija:
//   · La EXTERNA de cada indicador lleva el tono suave y el pie; la INTERNA
//     (clara) lleva el rótulo, el valor + chip, la bajada y la curva.
//   · Todo sale de los tokens de ESTE módulo (--invp-*): ni un color fijo, y el
//     modo oscuro se invierte solo (no se inventa una isla de paleta).
//   · El texto nuevo pasa AA (4,5:1) en claro y en oscuro: el --invp-muted del
//     módulo (3,98:1) NO alcanza para texto normal.
//   · La curva va en LÍNEA DE PUNTOS: este KPI no trae desglose por mes y un
//     cero dibujado sería una curva inventada (una mentira en la pantalla).
//   · El chip dice el ESTADO real (el criterio del módulo: "completada" = hay
//     informe final; "pendiente" = no lo hay) y la bajada dice el dato.
//   · El pie de cada card FILTRA de verdad el listado (pendiente / completada).
//   · Si las estadísticas no llegan, la tarjeta NO muestra un 0: dice que no
//     pudo leerlas y qué hacer.
//
// Uso: node main/test-investigacion-cards-1197.js

'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..');
const DIR = path.join(APP, 'modules', 'gestion-salud', 'investigacion-accidentes');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');

let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }

const ORIGINAL = {
    home: leer('modules/gestion-salud/investigacion-accidentes/investigacion-home.html'),
    homeJs: leer('modules/gestion-salud/investigacion-accidentes/investigacion-home.js'),
    logic: leer('modules/gestion-salud/investigacion-accidentes/investigacion-accidentes-logic.js'),
    viewer: leer('modules/gestion-salud/investigacion-accidentes/investigaciones-viewer.js'),
    lista: leer('modules/gestion-salud/investigacion-accidentes/investigaciones-view.html'),
    handlers: leer('modules/gestion-salud/investigacion-accidentes/investigacion_handlers.js')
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

/** El contenido de un <style> SIN sus comentarios. */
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

/** Un color rgba encima de un fondo hex, en hex. */
function componer(fondoHex, rgba) {
    const m = String(rgba).match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/);
    if (!m) return fondoHex;
    const a = m[4] === undefined ? 1 : parseFloat(m[4]);
    const f = fondoHex.replace('#', '');
    const out = [0, 1, 2].map(function (i) {
        const fb = parseInt(f.substr(i * 2, 2), 16);
        const c = Math.round(parseFloat(m[i + 1]) * a + fb * (1 - a));
        return ('0' + Math.max(0, Math.min(255, c)).toString(16)).slice(-2);
    });
    return '#' + out.join('');
}

/** Todas las apariciones de un token en el HTML, en orden (la 0 es la clara). */
function valoresToken(html, token) {
    const re = new RegExp('--' + token + ':\\s*([^;]+);', 'g');
    const out = [];
    let m = re.exec(html);
    while (m !== null) { out.push(m[1].trim()); m = re.exec(html); }
    return out;
}

/** Mutar solo la PRIMERA ocurrencia (las dos curvas son identicas). */
function mutarPrimero(texto, antes, despues) {
    const t = String(texto);
    const i = t.indexOf(antes);
    if (i < 0) throw new Error('la mutacion no aplico: ' + String(antes).slice(0, 70));
    return t.slice(0, i) + despues + t.slice(i + antes.length);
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
    while (m !== null) { malos.push(m[0]); m = re.exec(texto); }
    return malos;
}

// ═════════════════════════════════════════════════════════════════════════
// LA EVALUACION
// ═════════════════════════════════════════════════════════════════════════
async function evaluar(F) {
    const rojos = [];
    let total = 0;
    const ok = function (nombre, cond, detalle) {
        total++;
        if (!cond) rojos.push(nombre + (detalle ? ' → ' + detalle : ''));
    };

    const estilo = estiloSinComentarios(F.home);
    let D = null;
    if (JSDOM) {
        try {
            D = new JSDOM(F.home, { runScripts: 'outside-only', url: 'http://localhost/' });
        } catch (e) { D = null; }
    }
    const qa = function (sel) { return D ? Array.prototype.slice.call(D.window.document.querySelectorAll(sel)) : []; };

    // ── 1 · la card dentro de card ─────────────────────────────────────────
    const cards = qa('.invp-kpis .invp-kpi');
    ok('1) los dos indicadores son cards (articulos con rol de lista)',
        cards.length === 2 && cards.every(function (c) { return c.tagName === 'ARTICLE'; }),
        'cards=' + cards.length);

    ok('2) cada card tiene la interna y el pie',
        cards.length === 2 && cards.every(function (c) {
            return c.querySelector('.invp-kpi__inner') && c.querySelector('.invp-kpi__foot');
        }),
        'a una card le falta la interna o el pie');

    ok('3) la interna lleva rotulo, valor + chip, bajada y curva',
        cards.length === 2 && cards.every(function (c) {
            const i = c.querySelector('.invp-kpi__inner');
            return i && i.querySelector('.invp-kpi__label') &&
                i.querySelector('.invp-kpi__valuerow') &&
                i.querySelector('.invp-kpi__value') &&
                i.querySelector('.invp-kpi__chip') &&
                i.querySelector('.invp-kpi__sub') &&
                i.querySelector('.invp-kpi__spark');
        }),
        'a una interna le falta rotulo, valor, chip, bajada o curva');

    ok('4) el pie es un boton (se puede pulsar y tiene foco)',
        cards.length === 2 && cards.every(function (c) {
            const f = c.querySelector('.invp-kpi__foot');
            return f && f.tagName === 'BUTTON' && f.getAttribute('type') === 'button';
        }),
        'un pie no es boton');

    ok('5) el pie lleva la flecha',
        cards.length === 2 && cards.every(function (c) {
            const a = c.querySelector('.invp-kpi__foot__arrow');
            return a && a.textContent.trim().length > 0;
        }),
        'un pie no tiene flecha');

    // ── 1.1 · los valores siguen siendo los del modulo ────────────────────
    ok('6) los ids de los valores no se movieron',
        F.home.indexOf('id="investigacionesPendientes"') !== -1 &&
        F.home.indexOf('id="investigacionesCompletadas"') !== -1,
        'falta el id de pendientes o de completadas');

    // ── 2 · los tonos salen de los tokens del modulo ───────────────────────
    const bg = valorDe(estilo, '.inv-portal-scope .invp-kpi', 'background');
    const bgInterna = valorDe(estilo, '.inv-portal-scope .invp-kpi__inner', 'background');
    ok('7) la externa usa el tono suave del modulo (--invp-track)',
        bg === 'var(--invp-track)', 'background=' + bg);
    ok('8) la interna usa la tarjeta del modulo (--invp-card)',
        bgInterna === 'var(--invp-card)', 'background=' + bgInterna);

    // 8.1 · Ni un color fijo en las reglas nuevas de los KPIs.
    const reglasKpi = [];
    const reRegla = /([^{}]+)\{([^}]*)\}/g;
    let m = reRegla.exec(estilo);
    while (m !== null) {
        if (m[1].indexOf('.invp-kpi') !== -1) reglasKpi.push(m[2]);
        m = reRegla.exec(estilo);
    }
    const conHex = reglasKpi.filter(function (r) { return /#[0-9A-Fa-f]{3,6}\b/.test(r); });
    ok('9) las reglas de los KPIs no llevan colores fijos (solo tokens)',
        reglasKpi.length > 0 && conHex.length === 0,
        'reglas con hex: ' + conHex.length);

    // 9.1 · Los tokens nuevos existen en el bloque claro Y en el oscuro:
    //       si faltan en el oscuro, la isla de paleta queda rota.
    const faltan = [];
    ['invp-track', 'invp-text-2', 'invp-amber-ink', 'invp-green-ink'].forEach(function (t) {
        const vs = valoresToken(F.home, t);
        if (vs.length !== 2) faltan.push(t + ' (apariciones=' + vs.length + ')');
    });
    ok('10) los tokens nuevos estan en el bloque claro y en el oscuro',
        faltan.length === 0, faltan.join(', '));

    ok('11) el modulo conserva su bloque de tema oscuro',
        /\[data-theme="dark"\] \.inv-portal-scope/.test(F.home) &&
        /\[data-theme="dark-legacy"\] \.inv-portal-scope/.test(F.home),
        'el portal perdio el tema oscuro');

    // ── 3 · el contraste del texto nuevo (AA) ──────────────────────────────
    const t2 = valoresToken(F.home, 'invp-text-2');
    const ambar = valoresToken(F.home, 'invp-amber-ink');
    const verde = valoresToken(F.home, 'invp-green-ink');
    const card = valoresToken(F.home, 'invp-card');
    const track = valoresToken(F.home, 'invp-track');
    const amberSoft = valoresToken(F.home, 'invp-amber-soft');
    const greenSoft = valoresToken(F.home, 'invp-green-soft');

    if (t2.length === 2 && card.length === 2) {
        const cClaro = contraste(t2[0], card[0]);
        ok('12) el texto secundario pasa AA sobre la tarjeta clara (4,5:1)',
            cClaro >= 4.5, cClaro.toFixed(2) + ':1');
        const cOscuro = contraste(t2[1], card[1]);
        ok('13) el texto secundario pasa AA sobre la tarjeta oscura',
            cOscuro >= 4.5, cOscuro.toFixed(2) + ':1');
        if (track.length === 2) {
            const cPie = contraste(t2[0], track[0]);
            ok('14) el pie se lee sobre el tono suave de la externa',
                cPie >= 4.5, cPie.toFixed(2) + ':1');
            const cPieOscuro = contraste(t2[1], track[1]);
            ok('15) el pie se lee en el modo oscuro',
                cPieOscuro >= 4.5, cPieOscuro.toFixed(2) + ':1');
        }
    } else {
        ok('12) el texto secundario pasa AA sobre la tarjeta clara (4,5:1)', false, 'faltan tokens');
        ok('13) el texto secundario pasa AA sobre la tarjeta oscura', false, 'faltan tokens');
        ok('14) el pie se lee sobre el tono suave de la externa', false, 'faltan tokens');
        ok('15) el pie se lee en el modo oscuro', false, 'faltan tokens');
    }

    if (ambar.length === 2 && amberSoft.length === 2) {
        const cChip = contraste(ambar[0], amberSoft[0]);
        ok('16) el chip ambar se lee sobre su fondo (4,5:1)',
            cChip >= 4.5, cChip.toFixed(2) + ':1');
        const cOsc = contraste(ambar[1], componer(card[1], amberSoft[1]));
        ok('17) el chip ambar se lee en el modo oscuro',
            cOsc >= 4.5, cOsc.toFixed(2) + ':1');
    } else {
        ok('16) el chip ambar se lee sobre su fondo (4,5:1)', false, 'faltan tokens');
        ok('17) el chip ambar se lee en el modo oscuro', false, 'faltan tokens');
    }

    if (verde.length === 2 && greenSoft.length === 2) {
        const cChip = contraste(verde[0], greenSoft[0]);
        ok('18) el chip verde se lee sobre su fondo (4,5:1)',
            cChip >= 4.5, cChip.toFixed(2) + ':1');
        const cOsc = contraste(verde[1], componer(card[1], greenSoft[1]));
        ok('19) el chip verde se lee en el modo oscuro',
            cOsc >= 4.5, cOsc.toFixed(2) + ':1');
    } else {
        ok('18) el chip verde se lee sobre su fondo (4,5:1)', false, 'faltan tokens');
        ok('19) el chip verde se lee en el modo oscuro', false, 'faltan tokens');
    }

    // ── 4 · la curva es la de "sin dato", no una curva inventada ───────────
    const sparks = qa('.invp-kpi__spark');
    const svgs = sparks.map(function (s) { return s.innerHTML; });
    ok('20) las dos curvas son la linea de puntos (sin dato)',
        svgs.length === 2 && svgs.every(function (s) {
            return s.indexOf('stroke-dasharray') !== -1 && s.indexOf('<path') === -1;
        }),
        'una curva dibujada como serie inventada');

    ok('21) la curva no se estira (nada de preserveAspectRatio="none")',
        F.home.indexOf('preserveAspectRatio') === -1,
        'la curva se estira');

    // 21.1 · La escala es UNIFORME (viewBox fijo + width:100% + height:auto):
    //       si el viewBox es angosto, la curva sale altisima y la card se
    //       estira (medido: 274 px de alto con un viewBox de 200).
    const vb = (svgs[0] || '').match(/viewBox="0 0 (\d+) (\d+)"/);
    ok('43) la curva no estira la card (viewBox ancho y escala uniforme)',
        vb !== null && parseInt(vb[1], 10) >= 400 &&
        (parseInt(vb[1], 10) / parseInt(vb[2], 10)) >= 8,
        'viewBox=' + (vb ? vb[0] : 'no hay'));

    ok('22) hay una nota que explica la linea de puntos',
        qa('.invp-kpi-note').length === 1 &&
        /desglose/i.test((qa('.invp-kpi-note')[0] || {}).textContent || ''),
        'falta la nota de la curva');

    // ── 5 · el chip y la bajada dicen la verdad ────────────────────────────
    // 5.1 · El criterio del modulo: "completada" = hay informe final.
    ok('23) el criterio del modulo es "completada = con informe final"',
        /hasInforme[\s\S]{0,140}estado: 'completada'/.test(F.handlers),
        'el modulo cambio su criterio y el chip diria otra cosa');

    ok('24) el chip de pendientes dice el estado real',
        F.homeJs.indexOf("'Requieren informe'") !== -1 &&
        F.homeJs.indexOf("'Al día'") !== -1,
        'el chip de pendientes no dice el estado');

    ok('25) el chip de completadas dice "Con informe final"',
        F.homeJs.indexOf("'Con informe final'") !== -1,
        'falta el chip de completadas');

    // ── 6 · el pie FILTRA de verdad ────────────────────────────────────────
    ok('26) el pie de pendientes pide el filtro pendiente',
        F.home.indexOf("verInvestigaciones('pendiente')") !== -1,
        'el pie de pendientes no filtra');
    ok('27) el pie de completadas pide el filtro completada',
        F.home.indexOf("verInvestigaciones('completada')") !== -1,
        'el pie de completadas no filtra');

    ok('28) el boton de "Ver Investigaciones" abre el listado completo',
        /verInvestigaciones\(\)/.test(F.home) &&
        /filtro: filtro \|\| 'todas'/.test(F.homeJs),
        'el boton grande ya no abre el listado completo');

    ok('29) el filtro viaja en el mensaje al padre',
        /action: 'ver-investigaciones',[\s\S]{0,80}filtro:/.test(F.homeJs),
        'el postMessage no lleva el filtro');

    ok('30) el padre pasa el filtro al listado',
        /handleViewInvestigation\(event\.data\.filtro\)/.test(F.logic) &&
        /showModernDocumentViewer\(filtro\)/.test(F.logic) &&
        /filtroValido/.test(F.logic),
        'el padre se come el filtro');

    ok('31) solo viajan los filtros que existen',
        /filtro === 'pendiente' \|\| filtro === 'completada'/.test(F.logic),
        'el padre acepta cualquier filtro');

    ok('32) el listado abre con el filtro puesto',
        /urlParams\.get\('filtro'\)/.test(F.viewer) &&
        /currentFilter = filtroInicial/.test(F.viewer) &&
        /classList\.toggle\('active'/.test(F.viewer),
        'el listado ignora el filtro inicial');

    // ── 7 · si las estadisticas no llegan, la card NO inventa un 0 ────────
    ok('33) el valor inicial no es un 0 (es un guion)',
        /id="investigacionesPendientes">&mdash;<\/span>/.test(F.home) &&
        /id="investigacionesCompletadas">&mdash;<\/span>/.test(F.home),
        'la card arranca mostrando 0');

    ok('34) si fallan las estadisticas, la card lo dice',
        F.homeJs.indexOf('_estadisticasSinLeer') !== -1 &&
        /No se pudieron leer las estadísticas/.test(F.homeJs),
        'no hay estado de error en la card');

    // ── 8 · la pantalla MONTADA: los numeros entran bien ──────────────────
    let montadoOk = false;
    let montadoDetalle = 'jsdom no disponible';
    if (JSDOM) {
        try {
            const M = new JSDOM(F.home, { runScripts: 'dangerously', url: 'http://localhost/' });
            M.window.eval(F.homeJs);
            M.window.callParentAPI = function () {
                return Promise.resolve({ pendientes: 3, completadas: 41, total: 44 });
            };
            await M.window.eval('loadStats()');
            const d = M.window.document;
            const pend = d.getElementById('investigacionesPendientes').textContent;
            const comp = d.getElementById('investigacionesCompletadas').textContent;
            const chipP = d.getElementById('chipInvestigacionesPendientes').textContent;
            const chipC = d.getElementById('chipInvestigacionesCompletadas').textContent;
            const subP = d.getElementById('subInvestigacionesPendientes').textContent;
            const subC = d.getElementById('subInvestigacionesCompletadas').textContent;
            montadoOk = pend === '3' && comp === '41' &&
                chipP === 'Requieren informe' && chipC === 'Con informe final' &&
                /3 de 44/.test(subP) && /41 de 44/.test(subC);
            montadoDetalle = [pend, comp, chipP, chipC, subP, subC].join(' | ');
        } catch (e) {
            montadoOk = false;
            montadoDetalle = String(e && e.message).slice(0, 120);
        }
    }
    ok('35) la pantalla montada pinta los numeros, el chip y la bajada',
        montadoOk, montadoDetalle);

    // 8.1 · Y si la llamada falla: guion + aviso (nunca un 0 mentiroso).
    let errorOk = false;
    let errorDetalle = 'jsdom no disponible';
    if (JSDOM) {
        try {
            const M = new JSDOM(F.home, { runScripts: 'dangerously', url: 'http://localhost/' });
            M.window.eval(F.homeJs);
            M.window.console.log = function () {};
            M.window.callParentAPI = function () { return Promise.reject(new Error('sin datos')); };
            await M.window.eval('loadStats()');
            const d = M.window.document;
            const v = d.getElementById('investigacionesPendientes').textContent;
            const sub = d.getElementById('subInvestigacionesPendientes').textContent;
            errorOk = v !== '0' && v !== '0 ' && /No se pudieron leer/.test(sub);
            errorDetalle = v + ' | ' + sub;
        } catch (e) {
            errorOk = false;
            errorDetalle = String(e && e.message).slice(0, 120);
        }
    }
    ok('36) sin datos, la card NO muestra 0 (dice que no pudo leer)',
        errorOk, errorDetalle);

    // ── 9 · nada se rompio del portal ──────────────────────────────────────
    ok('37) los dos handlers del portal siguen',
        /realizarInvestigacion\(\)/.test(F.home) &&
        /verInvestigaciones\(\)/.test(F.home) &&
        /goBackToModule\(\)/.test(F.home) &&
        /abrirEstadisticas\(\)/.test(F.home),
        'falta un handler del portal');

    ok('38) las dos acciones grandes y las cuatro herramientas siguen',
        (F.home.match(/class="invp-action /g) || []).length === 2 &&
        (F.home.match(/class="invp-quick-card"/g) || []).length === 4,
        'acciones o herramientas cambiadas');

    ok('39) el portal NO le cambia el estilo a la app (sin reglas sin acotar)',
        !new RegExp('(?:^|[}\\n])\\s*(?:body|\\*)\\s*\\{').test(estilo),
        'el <style> del portal tiene una regla body o * sin acotar');

    // ── 10 · EOL, caracteres y sellos ──────────────────────────────────────
    ok('40) cada archivo conserva su EOL',
        eolDe(F.home) === 'LF' && eolDe(F.homeJs) === 'LF' && eolDe(F.logic) === 'LF' &&
        eolDe(F.viewer) === 'CRLF' && eolDe(F.lista) === 'LF',
        [eolDe(F.home), eolDe(F.homeJs), eolDe(F.logic), eolDe(F.viewer), eolDe(F.lista)].join(' | '));

    const malas = barrido(F.home).concat(barrido(F.homeJs), barrido(F.logic),
        barrido(F.viewer), barrido(F.lista));
    ok('41) sin CJK, cirilico ni hangul en lo que se toco', malas.length === 0, malas.join(','));

    ok('42) los sellos de cache subieron',
        F.home.indexOf('investigacion-home.js?v=INV-20261211-v2-cards') !== -1 &&
        F.logic.indexOf('investigacion-home.html?') !== -1 &&
        /investigacion-home\.html\?[^`]*&v=INV-20261211-v2-cards/.test(F.logic) &&
        /investigaciones-view\.html\?[^`]*&v=INV-20261211-v2-filtro/.test(F.logic) &&
        F.lista.indexOf('investigaciones-viewer.js?v=INV-20261211-v2-filtro') !== -1,
        'home=' + ((F.home.match(/investigacion-home\.js\?v=([^"']+)/) || [])[1]) +
        ' lista=' + ((F.lista.match(/investigaciones-viewer\.js\?v=([^"']+)/) || [])[1]));

    return { total: total, rojos: rojos };
}

// ═════════════════════════════════════════════════════════════════════════
// LAS MORDIDAS: el test tiene que caerse
// ═════════════════════════════════════════════════════════════════════════
function construirMordidas() {
    return [
        {
            nombre: 'la interna pierde el chip (el valor queda solo)',
            muta: function (A) {
                A.home = mutar(A.home,
                    '<span class="invp-kpi__chip" id="chipInvestigacionesPendientes">&mdash;</span>',
                    '');
            }
        },
        {
            nombre: 'la externa se queda sin el pie (la card no lleva a ningun lado)',
            muta: function (A) {
                A.home = mutar(A.home,
                    '                <button type="button" class="invp-kpi__foot" onclick="verInvestigaciones(\'pendiente\')">',
                    '                <span class="invp-kpi__foot" onclick="verInvestigaciones(\'pendiente\')">');
            }
        },
        {
            nombre: 'el texto secundario vuelve al gris que no pasa AA',
            muta: function (A) {
                A.home = mutar(A.home, '--invp-text-2: #5b6b8c;', '--invp-text-2: #748096;');
            }
        },
        {
            nombre: 'el token nuevo se borra del tema oscuro (la isla queda rota)',
            muta: function (A) {
                A.home = mutar(A.home, '            --invp-track: #141d2e;\n', '');
            }
        },
        {
            nombre: 'la curva pasa a ser una serie inventada',
            muta: function (A) {
                A.home = mutarPrimero(A.home,
                    'stroke="var(--invp-line)" stroke-width="1.5" stroke-dasharray="3 4"',
                    'stroke="var(--invp-green-ink)" stroke-width="1.5"');
            }
        },
        {
            nombre: 'la curva vuelve a estirar la card (viewBox angosto)',
            muta: function (A) {
                A.home = mutarPrimero(A.home, 'viewBox="0 0 600 34"', 'viewBox="0 0 200 34"');
            }
        },
        {
            nombre: 'la nota que explica la curva desaparece',
            muta: function (A) {
                A.home = mutar(A.home,
                    '        <p class="invp-kpi-note">La curva de estos dos indicadores',
                    '        <p class="invp-kpi-note-x">La curva de estos dos indicadores');
            }
        },
        {
            nombre: 'el chip dice una cosa que el modulo no dice',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs, "'Con informe final'", "'Con informe de cierre'");
            }
        },
        {
            nombre: 'el filtro se queda en el boton (no llega al listado)',
            muta: function (A) {
                A.homeJs = mutar(A.homeJs,
                    "            action: 'ver-investigaciones',\n            filtro: filtro || 'todas'\n",
                    "            action: 'ver-investigaciones'\n");
            }
        },
        {
            nombre: 'el padre acepta cualquier filtro (inventa uno que no existe)',
            muta: function (A) {
                A.logic = mutar(A.logic,
                    "const filtroValido = (filtro === 'pendiente' || filtro === 'completada') ? '&filtro=' + filtro : '';",
                    "const filtroValido = filtro ? '&filtro=' + filtro : '';");
            }
        },
        {
            nombre: 'el listado deja de aplicar el filtro inicial',
            muta: function (A) {
                A.viewer = mutar(A.viewer,
                    "currentFilter = filtroInicial;",
                    "currentFilter = 'todas';");
            }
        },
        {
            nombre: 'sin datos, la card vuelve a mentir con un 0',
            muta: function (A) {
                A.home = mutar(A.home,
                    'id="investigacionesPendientes">&mdash;</span>',
                    'id="investigacionesPendientes">0</span>');
            }
        },
        {
            nombre: 'la card vuelve al color fijo (cada pantalla mide distinto)',
            muta: function (A) {
                A.home = mutar(A.home,
                    'background: var(--invp-track); border: 1px solid var(--invp-line);',
                    'background: #F1F4F8; border: 1px solid #E8EBEE;');
            }
        }
    ];
}

// ═════════════════════════════════════════════════════════════════════════
// MAIN
// ═════════════════════════════════════════════════════════════════════════
(async function () {
    console.log('═══ 📦1197 · el home de Accidentes con cards dentro de cards ═══\n');

    console.log('── 1 · el codigo real ─────────────────────────────────────────────');
    const res = await evaluar(ORIGINAL);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(r => console.log('   [FAIL] ' + r));
        process.exit(1);
    }
    console.log('   ' + res.total + '/' + res.total + ' checks OK');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0, vacias = 0;
    const mordidas = construirMordidas();
    for (const m of mordidas) {
        const A = Object.assign({}, ORIGINAL);
        let r;
        try {
            m.muta(A);
            r = await evaluar(A);
        } catch (e) {
            vacias++;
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
        mudas + ' muerden | ' + vacias + ' vacias');

    if (mudas < mordidas.length) {
        console.log('\n❌ Hay mordidas que no muerden: el test no protege el comportamiento.');
        process.exit(1);
    }
    if (vacias > 0) {
        console.log('\n❌ Hay mordidas vacias: no se aplicaron sobre el codigo real.');
        process.exit(1);
    }

    console.log('\n✅ El home de 3.2.2 Investigation de Accidentes e Incidentes:\n' +
        '   · las dos cards llevan el tono suave y el pie (externa) y el rotulo,\n' +
        '     el valor + chip, la bajada y la curva (interna)\n' +
        '   · todo con los tokens del modulo: el tema oscuro se invierte solo\n' +
        '   · el texto nuevo pasa AA y la curva es la de "sin dato", no un cero\n' +
        '   · el pie filtra el listado de verdad y el chip dice el estado real\n' +
        '   · sin datos, la card lo dice: nunca muestra un 0 inventado');
})();
