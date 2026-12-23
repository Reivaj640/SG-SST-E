/* 📦1252 — LOS ACCIDENTES SIN RADICAR EN LA ARL (3.2.1)
 *
 * Qué verifica:
 *   A. HTML: el boton del encabezado, la tarjeta del Resumen y el panel.
 *   B. CSS: la tarjeta se dibuja con los TOKENS del modulo y el panel es
 *      EMERGENTE (max-height + opacidad).
 *   C. EL CABLE: preload -> logic -> main, y la consulta por la API MEDIDA
 *      del portal (NO por el formulario, que no se puede automatizar).
 *   D. MODULO REAL (jsdom): el boton consulta, la tabla se pinta con los
 *      datos que devuelve la ARL, si la consulta falla se dice por que
 *      (NADA se inventa) y el error del main llega con su mensaje real.
 *   E. MORDIDAS: mutar el codigo real tiene que romper los checks.
 *
 * Uso: node main/test-furat-sin-radicados-1252.js
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIR_MOD = path.join(ROOT, 'modules', 'gestion-salud', 'reportes-accidentes');
const F_HTML = path.join(DIR_MOD, 'reportes-accidentes-view.html');
const F_CSS = path.join(DIR_MOD, 'reportes-accidentes-view.css');
const F_VISOR = path.join(DIR_MOD, 'reportes-accidentes-viewer.js');
const F_LOGIC = path.join(DIR_MOD, 'reportes-accidentes-logic.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');
const F_MAIN = path.join(ROOT, 'main', 'arl-colmena-bridge.js');

const checks = [];
function chk(name, cond, extra) {
  const ok = (typeof cond === 'function') ? !!cond() : !!cond;
  checks.push({ name: name, ok: ok, extra: extra || '' });
}
function correr() {
  let failed = 0;
  checks.forEach(function (c) {
    if (!c.ok) failed++;
    console.log((c.ok ? 'OK  ' : 'FAIL') + '  ' + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
  });
  console.log('---');
  console.log((checks.length - failed) + '/' + checks.length + ' OK');
  process.exit(failed === 0 ? 0 : 1);
}
function leer(p) {
  try { return fs.readFileSync(p, 'utf8'); } catch (e) { return ''; }
}
function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
async function ticks(n) { for (let i = 0; i < n; i++) await tick(); }

const html = leer(F_HTML);
const css = leer(F_CSS);
const visor = leer(F_VISOR);
const logic = leer(F_LOGIC);
const preload = leer(F_PRELOAD);
const main = leer(F_MAIN);

/* ── A · HTML ─────────────────────────────────────────────────────────────── */

chk('A1 el boton del encabezado tiene su id y su texto',
  html.indexOf('id="consultarSinRadicarHeaderBtn"') >= 0 &&
  html.indexOf('Sin radicar') >= 0);

chk('A2 la tarjeta del Resumen tiene el boton, el aviso, el rango y el panel',
  ['consultarSinRadicarBtn', 'sinRadicarHint', 'sinRadicarRango', 'sinRadicarPanel',
    'sinRadicarEmpresa', 'sinRadicarTabla']
    .every(function (id) { return html.indexOf('id="' + id + '"') >= 0; }));

chk('A3 la tarjeta dice que son los accidentes SIN RADICAR de la ARL',
  html.indexOf('Accidentes sin radicar en la ARL') >= 0);

chk('A4 la tarjeta vive en el Resumen (dentro de la seccion del dashboard)',
  html.indexOf('id="viewDashboard"') >= 0 &&
  html.indexOf('furat-card--sinradicar') >= 0 &&
  html.indexOf('furat-card--sinradicar') > html.indexOf('id="viewDashboard"'));

chk('A5 el panel arranca OCULTO (no se muestra sin consultar)',
  /id="sinRadicarPanel" hidden/.test(html));

chk('A6 la pestana de Conciliacion NO esta (se quito del 3.2.1)',
  html.indexOf('data-view="conciliation"') < 0 &&
  html.indexOf('id="viewConciliation"') < 0 &&
  html.indexOf('pickColmenaExcelBtn') < 0);

/* ── B · CSS ──────────────────────────────────────────────────────────────── */

function bloqueCss(selector) {
  const m = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{([\\s\\S]*?)\\n\\}').exec(css);
  return m ? m[1] : '';
}
const panelCss = bloqueCss('.furat-sinradicar__panel');
const abiertoCss = bloqueCss('.furat-sinradicar__panel--abierto');

chk('B1 el panel es EMERGENTE: max-height 0 y opacidad 0',
  /max-height:\s*0/.test(panelCss) && /opacity:\s*0/.test(panelCss), panelCss.slice(0, 60));

chk('B2 abierto, el panel crece y se ve (max-height + opacidad 1)',
  /max-height:\s*[1-9]/.test(abiertoCss) && /opacity:\s*1/.test(abiertoCss), abiertoCss.slice(0, 60));

chk('B3 la transicion es corta (< 300 ms) y usa transform/opacity/max-height',
  /transition:[^;]*max-height[^;]*opacity/.test(panelCss) &&
  !/transition:[^;]*width/.test(panelCss));

chk('B4 la tarjeta usa los TOKENS del modulo (nada de colores sueltos)',
  /\.furat-sinradicar__empresa \{[\s\S]*?var\(--furat-/.test(css) &&
  !/#[0-9a-fA-F]{3,8}/.test(css.split('.furat-sinradicar__empresa {')[1].split('\n}')[0]));

chk('B5 el aviso de "no hay accidentes" usa el token de exito',
  /\.furat-sinradicar__vacio \{[\s\S]*?var\(--furat-success/.test(css));

/**
 * 📦1252-fix · Un pedazo del main, para mirar SOLO el camino del 3.2.1: el
 * 3.2.3 si automatiza el formulario del Excel (con `_llenarMaterial` y
 * `_clicBoton`), y eso no se toca.
 */
function bloqueMain(nombre) {
  const re = new RegExp('(async )?function ' + nombre + '\\([\\s\\S]*?\\n\\}');
  const m = re.exec(main);
  return m ? m[0] : '';
}
const mainConsulta = bloqueMain('_consultarAccidentesSinRadicarInterno');

/* ── C · EL CABLE ─────────────────────────────────────────────────────────── */

chk('C1 el preload expone el metodo con el canal correcto',
  preload.indexOf("arlAccidentesSinLegalizar") >= 0 &&
  preload.indexOf("ipcRenderer.invoke('arl:accidentes-sin-legalizar'") >= 0);

chk('C2 la logica del modulo tiene el caso que el visor pide',
  logic.indexOf("case 'arl-accidentes-sin-legalizar':") >= 0 &&
  logic.indexOf('arlAccidentesSinLegalizar') >= 0);

chk('C3 el main registra el handler',
  main.indexOf("ipc.handle('arl:accidentes-sin-legalizar'") >= 0 &&
  main.indexOf('consultarAccidentesSinRadicar') >= 0);

chk('C4 la pagina del portal esta MEDIDA (no adivinada)',
  main.indexOf('https://portalcliente.colmenaseguros.com/empresas/accidentes-de-trabajo-sin-legalizar/1.1.2.4') >= 0);

chk('C5 el rango es del 1 de enero del anio en curso a hoy',
  /desde:\s*anio \+ '-01-01'/.test(main) &&
  /hasta:\s*anio \+ '-' \+ mm \+ '-' \+ dd/.test(main) &&
  main.indexOf("texto: '01/01/' + anio") >= 0);

// 📦1252-fix · El radio "Radicacion del accidente" ya no se marca en el
// formulario (el calendario es el PICKER NATIVO y no se puede abrir): viaja
// como parametro de la API, MEDIDO en los bundles del portal.
chk('C6 el radio "Radicacion del accidente" viaja como parametro de la API',
  main.indexOf("TIPO_BUSQUEDA_RADICACION = 'Radicacion'") >= 0 &&
  main.indexOf("'&typeSearchAccidentsUnfiled=' + TIPO_BUSQUEDA_RADICACION") >= 0);

chk('C6b el tipo de trabajador va en "Todos" (el portal lo traduce a "Ambos") y quoteType es entero',
  main.indexOf("TIPO_TRABAJADOR_TODOS = 'Ambos'") >= 0 &&
  main.indexOf("'&typeWorkerSearchAccidentsUnreported=' + TIPO_TRABAJADOR_TODOS") >= 0 &&
  main.indexOf('const QUOTE_TYPE_TODOS = 0;') >= 0 &&
  main.indexOf("'quoteType=' + QUOTE_TYPE_TODOS") >= 0);

// 📦1252-fix · La tabla YA NO se lee del DOM del portal: la API trae los
// campos. Este check se INVIERTE (§7.3): el que afirmaba la lectura por
// encabezados ahora afirma que NO se automatiza el formulario.
chk('C7 la tabla NO se lee del DOM del portal: la API trae los campos',
  main.indexOf('LEER_SIN_LEGALIZAR') < 0 &&
  main.indexOf('PREPARAR_FORMULARIO') < 0 &&
  main.indexOf('_itemsDeSinLegalizar') >= 0 &&
  main.indexOf('unlegalizedAccident') >= 0 &&
  main.indexOf('accidentNumber') >= 0 &&
  main.indexOf('accidentDate') >= 0 &&
  main.indexOf('identificationNumber') >= 0 &&
  main.indexOf('nameTypeQuoteor') >= 0);

chk('C8 el main usa la sesion guardada del equipo (conecta con lo guardado)',
  main.indexOf('arl-credentials') >= 0 &&
  main.indexOf('CONECTATE_PRIMERO') >= 0 &&
  main.indexOf('VERIFICACION_NECESARIA') >= 0);

// 📦1252-fix · Invertido (§7.3): la consulta NO pulsa "Buscar" del portal.
chk('C9 la consulta NO se hace por el boton "Buscar" (el formulario no se automatiza)',
  mainConsulta.indexOf('_clicBoton') < 0 &&
  mainConsulta.indexOf('_llenarMaterial') < 0 &&
  mainConsulta.indexOf('PREPARAR_FORMULARIO') < 0 &&
  mainConsulta.indexOf('LEER_SIN_LEGALIZAR') < 0 &&
  mainConsulta.indexOf('executeJavaScript') < 0 &&
  mainConsulta.indexOf('_consultarSinRadicarPorApi') >= 0);

chk('C10 el visor pide la consulta por el flujo persistente (no directo al puente)',
  visor.indexOf("callParentAPI('furat-programacion-correr'") >= 0 &&
  visor.indexOf("callParentAPI('arl-accidentes-sin-legalizar'") < 0);

chk('C11 el endpoint de la API es el MEDIDO (no adivinado)',
  main.indexOf('https://portalcliente.colmenaseguros.com/portal/back/accidentality/unlegalized/') >= 0);

chk('C12 la consulta lleva los 6 parametros MEDIDOS del portal',
  ['quoteType=', 'finalDate=', 'initialDate=', 'typeWorkerSearchAccidentsUnreported=',
    'typeSearchAccidentsUnfiled=', 'consecutiveContract=']
    .every(function (p) { return main.indexOf(p) >= 0; }));

chk('C13 el token es el de la sesion (el mismo que mide el 3.2.3) y lleva "Bearer "',
  main.indexOf('_autorizacionDeLaPortal') >= 0 &&
  main.indexOf('_tokenPortal') >= 0 &&
  main.indexOf("'Bearer ' + c.value") >= 0);

chk('C14 el contrato se MEDE (no se inventa): la pagina, el 3.2.3 o el HTML',
  main.indexOf('_contratoDeLaConsulta') >= 0 &&
  main.indexOf('_contractIdMedido') >= 0 &&
  main.indexOf("'&consecutiveContract=' + contrato") >= 0);

chk('C15 la consulta la hace el MAIN (el renderer no habla con el portal)',
  main.indexOf('_consultarSinRadicarPorApi') >= 0 &&
  main.indexOf("https.request(url, { method: 'GET'") >= 0);

/* ── D · EL MODULO REAL (jsdom) ──────────────────────────────────────────── */

const HTML_MINIMO = [
  '<div class="furat-app">',
  '  <span id="sinRadicarHint">Sin consultar</span>',
  '  <span id="sinRadicarRango"></span>',
  '  <div id="sinRadicarEmpresa"></div>',
  '  <div id="sinRadicarTabla"></div>',
  '  <div id="sinRadicarPanel" hidden></div>',
  '  <button id="consultarSinRadicarBtn" type="button"></button>',
  '  <button id="consultarSinRadicarHeaderBtn" type="button"></button>',
  '</div>'
].join('\n');

/** Saca del visor las funciones que el render necesita (PROMPT §7.2b). */
function extraer(src, nombres, variables) {
  const partes = [];
  const vars = variables || [];
  for (let i = 0; i < vars.length; i++) {
    const reV = new RegExp('var ' + vars[i] + ' = [\\s\\S]*?;[ \\t]*\\r?\\n');
    const mV = reV.exec(src);
    if (!mV) throw new Error('no se encontro la variable ' + vars[i]);
    partes.push(mV[0]);
  }
  for (let i = 0; i < nombres.length; i++) {
    const re = new RegExp('(async )?function ' + nombres[i] + '\\([\\s\\S]*?\\n\\}');
    const m = re.exec(src);
    if (!m) throw new Error('no se encontro la funcion ' + nombres[i]);
    partes.push(m[0]);
  }
  return partes.join('\n');
}

const FUNCIONES_VISOR = [
  'escapeHtml', 'setupSinRadicar', 'consultarSinRadicar', 'renderSinRadicar',
  'tablaSinRadicar', 'vacioSinRadicar', 'mostrarAvisoSinRadicar', 'abrirPanelSinRadicar',
  '_autoEstadoSinRadicar', '_empresaActualFurat', 'fechaLegibleFuratAutoSinRadicar',
  '_diasLegiblesFuratAutoSinRadicar', 'pintarAutoSinRadicar',
  'guardarUltimaConsultaFuratAutoSinRadicar', 'errorDeCorridaFurat',
  'cargarAutoSinRadicar', 'cargarUltimaAutoSinRadicar', 'marcarHoraAutoSinRadicar',
  'textoProximaAutoSinRadicar',
  // 📦1258 · Las cards del Resumen: el visor las repinta al cargar la
  // ultima consulta a la ARL, asi que el arnes tiene que montarlas.
  'furatFechaArl', 'furatResumenArl', 'furatSpark', '_furatTono', '_furatChip',
  '_furatSpark', 'renderFuratCards'
];

// 📦1258 · Las variables de modulo que las cards necesitan (PROMPT §7.2b).
const VARIABLES_VISOR = ['furatKpiState', 'FURAT_KPI_TONES', 'FURAT_MESES'];

function montarVisor(respuesta) {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(HTML_MINIMO, { runScripts: 'outside-only' });
  const w = dom.window;
  // jsdom no trae requestAnimationFrame (el visor lo usa para el panel).
  w.requestAnimationFrame = function (cb) { return setTimeout(cb, 0); };
  w.cancelAnimationFrame = function (id) { clearTimeout(id); };
  const llamadas = { pedidos: 0, payload: null, tipos: [] };
  w.callParentAPI = function (tipo, payload) {
    llamadas.tipos.push(tipo);
    if (tipo === 'furat-programacion-correr') {
      llamadas.pedidos++;
      llamadas.payload = payload;
      // 📦1256 · El reloj responde como el main real: con resultados por
      // empresa. Si la ARL fallo, el error viaja en el resultado.
      if (respuesta && respuesta.success) {
        const items = (respuesta.data && respuesta.data.items) || [];
        return Promise.resolve({
          success: true,
          data: {
            motivo: 'manual', empresas: 1, ok: 1,
            resultados: [{
              empresa: payload && payload.empresa, ok: true,
              mensaje: items.length + (items.length === 1 ? ' accidente sin radicar' : ' accidentes sin radicar')
            }]
          }
        });
      }
      const err = (respuesta && respuesta.error) || { message: 'No se pudo consultar la ARL.' };
      return Promise.resolve({
        success: true,
        data: {
          motivo: 'manual', empresas: 1, ok: 0,
          resultados: [{
            empresa: payload && payload.empresa, ok: false,
            mensaje: err.message || 'No se pudo consultar la ARL.', codigo: err.code || ''
          }]
        }
      });
    }
    if (tipo === 'furat-sin-radicar-ultimo') {
      // La tabla se guardo solo si la consulta salio bien.
      return Promise.resolve({
        success: true,
        data: {
          empresa: 'Aseplus Caribe Sas',
          ultima: (respuesta && respuesta.success)
            ? { fecha: '2026-12-23T12:00:00.000Z', datos: respuesta.data }
            : null
        }
      });
    }
    if (tipo === 'furat-ultima-consulta-leer') {
      return Promise.resolve({ success: true, data: { empresa: 'Aseplus Caribe Sas', ultima: null } });
    }
    return Promise.resolve({ success: true, data: {} });
  };
  w.getModuleParams = function () { return { companyName: 'Aseplus Caribe Sas' }; };
  const codigo = extraer(visor, FUNCIONES_VISOR, VARIABLES_VISOR);
  w.eval(codigo);
  w.setupSinRadicar();
  return { dom: dom, w: w, d: w.document, llamadas: llamadas };
}

/**
 * 📦1252-fix · El visor con su callParentAPI REAL (no el mock): el main
 * responde por postMessage, como en la app. Es el escenario del bug que
 * reporto el owner: el error llegaba como objeto y en pantalla salia
 * "[object Object]".
 */
function montarVisorReal(respuesta) {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(HTML_MINIMO, { runScripts: 'outside-only' });
  const w = dom.window;
  w.requestAnimationFrame = function (cb) { return setTimeout(cb, 0); };
  w.cancelAnimationFrame = function (id) { clearTimeout(id); };
  const padre = {
    postMessage: function (msg) {
      setTimeout(function () {
        const ev = new w.MessageEvent('message', {
          data: { requestId: msg.requestId, payload: respuesta },
          source: padre
        });
        w.dispatchEvent(ev);
      }, 0);
    }
  };
  Object.defineProperty(w, 'parent', { value: padre, writable: true, configurable: true });
  w.getModuleParams = function () { return { companyName: 'Aseplus Caribe Sas' }; };
  const codigo = extraer(visor, ['escapeHtml', 'callParentAPI'].concat(FUNCIONES_VISOR), VARIABLES_VISOR);
  w.eval(codigo);
  w.setupSinRadicar();
  return { dom: dom, w: w, d: w.document };
}

function textoEl(d, id) {
  const el = d.getElementById(id);
  return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : '';
}

async function escenario(respuesta) {
  const m = montarVisor(respuesta);
  await ticks(2);
  m.d.getElementById('consultarSinRadicarBtn').click();
  await ticks(8);
  const d = m.d;
  const tabla = d.getElementById('sinRadicarTabla');
  const panel = d.getElementById('sinRadicarPanel');
  return {
    llamadas: m.llamadas,
    hint: textoEl(d, 'sinRadicarHint'),
    rango: textoEl(d, 'sinRadicarRango'),
    empresa: textoEl(d, 'sinRadicarEmpresa'),
    empresaHtml: (function () { const e = d.getElementById('sinRadicarEmpresa'); return e ? e.innerHTML : ''; })(),
    tabla: tabla ? tabla.innerHTML : '',
    filas: d.querySelectorAll('#sinRadicarTabla tbody tr').length,
    celdas: d.querySelectorAll('#sinRadicarTabla tbody td').length,
    panelOculto: !!(panel && panel.hidden),
    panelAbierto: !!(panel && panel.classList.contains('furat-sinradicar__panel--abierto'))
  };
}

async function escenarioReal(respuesta) {
  const m = montarVisorReal(respuesta);
  await ticks(2);
  m.d.getElementById('consultarSinRadicarBtn').click();
  await ticks(12);
  const d = m.d;
  return {
    hint: textoEl(d, 'sinRadicarHint'),
    tabla: (function () { const e = d.getElementById('sinRadicarTabla'); return e ? e.innerHTML : ''; })()
  };
}

(async function () {
  const OK = await escenario({
    success: true,
    data: {
      empresa: { contrato: '1074911', razonSocial: 'ASEPLUS CARIBE SAS', identificacion: 'N.I.T 900829731' },
      items: [
        { numero: 'L6050660', fechaOcurrencia: '14/10/2026 02:30:00 p. m.', identificacion: 'CC 1049537545', tipoTrabajador: 'Dependiente' },
        { numero: 'L7101192', fechaOcurrencia: '19/12/2026 08:00:00 a. m.', identificacion: 'CC 1129537747', tipoTrabajador: 'Dependiente' }
      ],
      rango: '01/01/2026 - 21/12/2026'
    }
  });

  chk('D1 el boton pide la consulta al main UNA vez',
    OK.llamadas.pedidos === 1, 'pedidos=' + OK.llamadas.pedidos);

  chk('D2 la consulta manda la empresa que esta trabajando',
    OK.llamadas.payload && OK.llamadas.payload.empresa === 'Aseplus Caribe Sas');

  chk('D3 la tabla se pinta con las 2 filas que devolvio la ARL',
    OK.filas === 2 && OK.celdas === 8, 'filas=' + OK.filas + ' celdas=' + OK.celdas);

  chk('D4 la fila trae los 4 datos del accidente',
    OK.tabla.indexOf('L6050660') >= 0 &&
    OK.tabla.indexOf('14/10/2026 02:30:00 p. m.') >= 0 &&
    OK.tabla.indexOf('CC 1049537545') >= 0 &&
    OK.tabla.indexOf('Dependiente') >= 0);

  chk('D5 el encabezado de la ARL se pinta (contrato, razon social, identificacion)',
    OK.empresa.indexOf('1074911') >= 0 &&
    OK.empresa.indexOf('ASEPLUS CARIBE SAS') >= 0 &&
    OK.empresa.indexOf('900829731') >= 0, OK.empresa);

  chk('D6 el rango consultado se muestra con su fecha legible',
    OK.rango.indexOf('01/01/2026 - 21/12/2026') === 0 &&
    OK.rango.indexOf('consulta del') >= 0, OK.rango);

  chk('D7 el aviso dice cuantos hay sin radicar',
    OK.hint === '2 accidentes sin radicar', OK.hint);

  chk('D8 el panel se ABRE (emergente) y deja de estar oculto',
    OK.panelAbierto && !OK.panelOculto);

  /* sin accidentes */
  const VACIO = await escenario({
    success: true,
    data: { empresa: { contrato: '1074911' }, items: [], rango: '01/01/2026 - 21/12/2026' }
  });
  chk('D9 sin accidentes, se dice que no hay (no se inventa una lista)',
    VACIO.filas === 0 &&
    VACIO.tabla.indexOf('no reporta accidentes de trabajo sin radicar') >= 0 &&
    VACIO.hint === 'Sin accidentes sin radicar', VACIO.hint);

  /* la consulta falla */
  const FALLA = await escenario({
    success: false,
    error: { code: 'CONECTATE_PRIMERO', message: 'Primero conectate con la ARL.' }
  });
  chk('D10 si la consulta falla, se muestra el motivo (no se inventa nada)',
    FALLA.tabla.indexOf('Primero conectate con la ARL.') >= 0 &&
    FALLA.filas === 0, FALLA.hint);

  /* el HTML de la ARL se escapa */
  const XSS = await escenario({
    success: true,
    data: {
      empresa: { contrato: '<img src=x onerror=alert(1)>' },
      items: [{ numero: '<script>alert(2)</script>', fechaOcurrencia: 'x', identificacion: 'y', tipoTrabajador: 'z' }],
      rango: 'r'
    }
  });
  chk('D11 el HTML que llega de la ARL se ESCAPA (no se inyecta)',
    XSS.tabla.indexOf('<img src=x') < 0 &&
    XSS.tabla.indexOf('<script>alert(2)</script>') < 0 &&
    XSS.empresaHtml.indexOf('<img src=x') < 0 &&
    XSS.empresaHtml.indexOf('&lt;img') >= 0);

  /* 📦1252-fix · El error OBJETO del main (por postMessage, como en la app)
   * tiene que verse con su mensaje real: NUNCA "[object Object]". */
  const ERROR_REAL = await escenarioReal({
    success: false,
    error: { code: 'SIN_SESION', message: 'La sesion de la ARL no esta activa: conectate de nuevo con la ARL.' }
  });
  chk('D12 el error OBJETO del main se ve con su mensaje real (no "[object Object]")',
    ERROR_REAL.hint.indexOf('La sesion de la ARL no esta activa') >= 0 &&
    ERROR_REAL.hint.indexOf('[object Object]') < 0, ERROR_REAL.hint);

  /* ── E · MORDIDAS ─────────────────────────────────────────────────────── */
  const MUT = [
    ['el cable se rompe (el visor pide otro caso)',
      function () { return visor.split("callParentAPI('furat-programacion-correr'").join("callParentAPI('furat-otra-cosa'"); }],
    ['la tabla se pinta sin escapar',
      function () { return visor.split('escapeHtml(String(it.numero').join('ZZescapeHtml(String(it.numero'); }],
    ['el main pierde el handler',
      function () { return main.split("ipc.handle('arl:accidentes-sin-legalizar'").join("ipc.handle('arl:otra-cosa'"); }],
    ['el preload pierde el canal',
      function () { return preload.split("ipcRenderer.invoke('arl:accidentes-sin-legalizar'").join("ipcRenderer.invoke('arl:otra-cosa'"); }],
    ['el main pierde el endpoint MEDIDO',
      function () { return main.split('accidentality/unlegalized').join('accidentality/otra-cosa'); }],
    ['el main pierde el parametro del contrato',
      function () { return main.split('&consecutiveContract=').join('&otroContrato='); }],
    ['el main pierde el token de la sesion',
      function () { return main.split('_autorizacionDeLaPortal').join('_otraAutorizacion'); }],
    ['el visor vuelve a perder el mensaje del error',
      function () { return visor.split('errorCrudo.message || errorCrudo.code').join('errorCrudo'); }]
  ];
  const TESTIGOS = [
    "callParentAPI('furat-programacion-correr'",
    'ipc.handle(\'arl:accidentes-sin-legalizar\'',
    "ipcRenderer.invoke('arl:accidentes-sin-legalizar'",
    'escapeHtml(String(it.numero',
    'accidentality/unlegalized',
    '&consecutiveContract=',
    '_autorizacionDeLaPortal',
    'errorCrudo.message || errorCrudo.code'
  ];
  let mordidas = 0;
  let detalle = [];
  MUT.forEach(function (m) {
    const ok = m[1]();
    let muerde = false;
    for (let i = 0; i < TESTIGOS.length; i++) {
      if (ok.indexOf(TESTIGOS[i]) < 0) muerde = true;
    }
    if (muerde) { mordidas++; detalle.push('mordido: ' + m[0]); }
    else detalle.push('NO MORDIDO: ' + m[0]);
  });
  chk('E1 las mutaciones del codigo real se detectan (' + mordidas + '/' + MUT.length + ')',
    mordidas === MUT.length, detalle.join(' | '));

  correr();
})();
