/* 📦1253 — LA CONSULTA AUTOMATICA DE LOS ACCIDENTES SIN RADICAR (3.2.1)
 *
 * Qué verifica:
 *   A. HTML: el engranaje y el panel (los MISMOS controles que el 3.2.3).
 *   B. CSS: el panel es un desplegable FLOTANTE (position + visibility) y usa los TOKENS.
 *   C. EL CABLE: main -> preload -> logica -> visor, con sus PROPIOS canales.
 *   D. EL PUENTE: la consulta usa la EMPRESA con la que se esta trabajando
 *      (el contrato se elige SIN navegar, se CONFIRMA que la SPA lo agarro y
 *      el token sale de la cookie de la sesion actual).
 *   E. EL RELOJ: el mismo reloj del 3.2.3, con su archivo y su consulta.
 *   F. MODULO REAL (jsdom): el engranaje abre el panel, los dias y la hora se
 *      mueven, "Guardar" y "Consultar ahora" le hablan al main.
 *   G. MORDIDAS: mutar el codigo real tiene que romper los checks.
 *
 * Uso: node main/test-furat-programacion-1253.js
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
const F_MAINJS = path.join(ROOT, 'main.js');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');
const F_PROG = path.join(ROOT, 'main', 'furat-programador.js');
const F_PROG_ARL = path.join(ROOT, 'main', 'arl-programador.js');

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
const mainjs = leer(F_MAINJS);
const bridge = leer(F_BRIDGE);
const prog = leer(F_PROG);
const progArl = leer(F_PROG_ARL);

/* ── A · HTML ─────────────────────────────────────────────────────────────── */

chk('A1 el engranaje tiene su id y su id de "próxima corrida"',
  html.indexOf('id="autoSinRadicarGear"') >= 0 &&
  html.indexOf('id="autoSinRadicarProxima"') >= 0);

chk('A2 el panel tiene TODOS los controles de la referencia',
  ['autoSinRadicarPanel', 'autoSinRadicarActiva', 'autoSinRadicarVentana',
    'autoSinRadicarDias', 'autoSinRadicarHoraChip', 'autoSinRadicarHoraMenu',
    'autoSinRadicarHora', 'autoSinRadicarEstado', 'autoSinRadicarAviso', 'autoSinRadicarAhora',
    'autoSinRadicarGuardar']
    .every(function (id) { return html.indexOf('id="' + id + '"') >= 0; }));

chk('A3 los 7 dias estan en el panel (el mismo set que el 3.2.3)',
  ['1', '2', '3', '4', '5', '6', '0'].every(function (d) {
    return html.indexOf('class="furat-auto__dia" data-dia="' + d + '"') >= 0;
  }));

chk('A4 el panel arranca OCULTO (no es una seccion permanente)',
  /id="autoSinRadicarPanel" aria-hidden="true"/.test(html));

chk('A5 el panel dice lo que hace (consultar sola, ventanas, ahora y guardar)',
  html.indexOf('Que la app consulte sola') >= 0 &&
  html.indexOf('Mostrar las ventanas del portal') >= 0 &&
  html.indexOf('Consultar ahora') >= 0 &&
  html.indexOf('Guardar') >= 0);

chk('A6 el engranaje es un SVG (el header del modulo no usa Font Awesome)',
  /id="autoSinRadicarGear"[\s\S]{0,900}<svg/.test(html));

/* ── B · CSS ──────────────────────────────────────────────────────────────── */

function bloqueCss(selector) {
  const m = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{([\\s\\S]*?)\\n\\}').exec(css);
  return m ? m[1] : '';
}
const autoCss = bloqueCss('.furat-auto');
const abiertoCss = bloqueCss('.furat-auto.is-open');

chk('B1 el panel es un desplegable FLOTANTE: absolute, opacidad 0 y oculto',
  /position:\s*absolute/.test(autoCss) && /opacity:\s*0/.test(autoCss) &&
  /visibility:\s*hidden/.test(autoCss), autoCss.slice(0, 60));

chk('B2 abierto, el panel se ve y recibe clics (opacidad 1 + visible)',
  /opacity:\s*1/.test(abiertoCss) && /visibility:\s*visible/.test(abiertoCss) &&
  /pointer-events:\s*auto/.test(abiertoCss), abiertoCss.slice(0, 60));

chk('B3 la transicion usa opacidad y transform (no width) y el panel no se recorta',
  /transition:[^;]*opacity[^;]*transform/.test(autoCss) &&
  !/transition:[^;]*width/.test(autoCss) &&
  /overflow:\s*visible/.test(autoCss));

chk('B4 los estilos del panel usan los TOKENS del modulo (nada de colores sueltos)',
  (function () {
    const bloque = css.split('.furat-auto__cuerpo {')[1];
    if (!bloque) return false;
    const fin = bloque.indexOf('.furat-auto__acciones');
    const parte = fin > 0 ? bloque.slice(0, fin) : bloque;
    return !/#[0-9a-fA-F]{3,8}/.test(parte);
  })());

chk('B5 el interruptor (pista + boton) tiene su CSS',
  /\.furat-auto__pista \{/.test(css) && /\.furat-auto__boton \{/.test(css) &&
  /\.furat-auto__fila input:checked ~ \.furat-auto__pista/.test(css));

/* ── C · EL CABLE ─────────────────────────────────────────────────────────── */

chk('C1 el main registra el reloj del 3.2.1 (con su propio modulo)',
  mainjs.indexOf("require('./main/furat-programador')") >= 0 &&
  mainjs.indexOf('registrarProgramadorFurat(app, {') >= 0);

chk('C2 el reloj del 3.2.1 consulta por la consulta de la ARL (no por el Excel)',
  mainjs.indexOf('arlConsultarAccidentesSinRadicar') >= 0 &&
  mainjs.indexOf('consultar: function (params) { return arlConsultarAccidentesSinRadicar(params); }') >= 0);

chk('C3 el preload expone los canales PROPIOS del 3.2.1',
  ['furatProgramacionEstado', 'furatProgramacionGuardar', 'furatProgramacionCorrer',
    'furatProgramacionEmpresa', 'furatSinRadicarUltimo', 'onFuratProgramacion']
    .every(function (a) { return preload.indexOf(a + ':') >= 0; }));

chk('C4 los canales del preload son los del 3.2.1 (no los del 3.2.3)',
  preload.indexOf("ipcRenderer.invoke('furat:programacion-estado')") >= 0 &&
  preload.indexOf("ipcRenderer.invoke('furat:programacion-guardar'") >= 0 &&
  preload.indexOf("ipcRenderer.invoke('furat:programacion-correr'") >= 0 &&
  preload.indexOf("ipcRenderer.invoke('furat:sin-radicar-ultimo'") >= 0);

chk('C5 la logica del modulo tiene los 5 casos nuevos',
  ["case 'furat-programacion-estado':", "case 'furat-programacion-guardar':",
    "case 'furat-programacion-correr':", "case 'furat-programacion-empresa':",
    "case 'furat-sin-radicar-ultimo':"]
    .every(function (c) { return logic.indexOf(c) >= 0; }));

chk('C6 la logica llama a las APIs del preload (no al renderer)',
  logic.indexOf('window.electronAPI.furatProgramacionEstado') >= 0 &&
  logic.indexOf('window.electronAPI.furatProgramacionGuardar') >= 0 &&
  logic.indexOf('window.electronAPI.furatProgramacionCorrer') >= 0 &&
  logic.indexOf('window.electronAPI.furatSinRadicarUltimo') >= 0);

chk('C7 el visor le habla al main por los canales del 3.2.1',
  ["callParentAPI('furat-programacion-estado'", "callParentAPI('furat-programacion-guardar'",
    "callParentAPI('furat-programacion-correr'", "callParentAPI('furat-programacion-empresa'",
    "callParentAPI('furat-sin-radicar-ultimo'"]
    .every(function (c) { return visor.indexOf(c) >= 0; }));

/* ── D · EL PUENTE (la empresa con la que se esta trabajando) ────────────── */

function bloqueBridge(nombre) {
  const re = new RegExp('(async )?function ' + nombre + '\\([\\s\\S]*?\\n\\}');
  const m = re.exec(bridge);
  return m ? m[0] : '';
}
const elegir = bloqueBridge('_elegirContratoDeEmpresa');
const consulta = bloqueBridge('_consultarAccidentesSinRadicarInterno');

chk('D1 el contrato se elige PRIMERO en la pantalla que ya esta a la vista (sin navegar)',
  elegir.indexOf('_seleccionarContrato') >= 0 &&
  elegir.indexOf('_seleccionarContrato') < elegir.indexOf('_clicModulo') &&
  elegir.indexOf('_seleccionarContrato') < elegir.indexOf('_abrirPantallaDeContratos') &&
  (elegir.indexOf('loadURL(') < 0 ||
   elegir.indexOf('loadURL(') > elegir.indexOf('_seleccionarContrato')));

chk('D2 el cambio de contrato se CONFIRMA (no se da por hecho que el clic sirvio)',
  bridge.indexOf('_esperarCambioDeContrato') >= 0 &&
  bridge.indexOf('new-login-with-new-contract') >= 0 &&
  elegir.indexOf('_esperarCambioDeContrato') >= 0);

chk('D3 si el clic no lo agarra la SPA, se reintenta (no se sigue con la empresa anterior)',
  /for \(let intento = 0; intento < 3; intento\+\+\)/.test(elegir) &&
  elegir.indexOf('se reintenta') >= 0);

chk('D4 el token sale de la COOKIE de la sesion (la de la ARL, no la de antes)',
  (function () {
    const b = bloqueBridge('_autorizacionDeLaPortal');
    if (!b) return false;
    const iCookie = b.indexOf('cookies.get(');
    const iFallback = b.indexOf('if (_tokenPortal) return _tokenPortal;');
    return iCookie >= 0 && iFallback >= 0 && iCookie < iFallback;
  })());

chk('D5 el id del contrato sale de la peticion de la EMPRESA (con su NIT)',
  bridge.indexOf('identification=') >= 0 &&
  bridge.indexOf('_contratoDeLaConsulta') >= 0 &&
  consulta.indexOf('nitElegido') >= 0);

chk('D6 la consulta usa la EMPRESA que se esta trabajando (params.empresa)',
  consulta.indexOf('params.empresa') >= 0 &&
  consulta.indexOf('_elegirContratoDeEmpresa(win, empresa') >= 0);

chk('D7 si la sesion viva treria el contrato de otra, se reinicia y se entra de nuevo',
  consulta.indexOf('_reiniciarSesionPortal') >= 0 &&
  consulta.indexOf('se reinicia la sesion del portal') >= 0);

chk('D8 los datos de otra empresa NO se muestran (EMPRESA_DISTINTA)',
  bridge.indexOf('EMPRESA_DISTINTA') >= 0 &&
  bridge.indexOf('_laEmpresaEsLaPedida') >= 0);

chk('D9 el NIT de la empresa sale de la config (la prueba objetiva)',
  bridge.indexOf('_nitDeLaEmpresa') >= 0 &&
  bridge.indexOf('companyPaths') >= 0);

chk('D10 la consulta y la descarga del Excel no pueden pisarse (ARL_OCUPADA)',
  bridge.indexOf('ARL_OCUPADA') >= 0);

/* ── E · EL RELOJ ─────────────────────────────────────────────────────────── */

chk('E1 el reloj del 3.2.1 REUSA el del 3.2.3 (no hay una copia del reloj)',
  prog.indexOf("require('./arl-programador')") >= 0 &&
  prog.indexOf('crearProgramador({') >= 0);

chk('E2 el reloj del 3.2.1 empieza APAGADO (el owner lo enciende)',
  prog.indexOf('activaPorDefecto: false') >= 0);

chk('E3 el reloj del 3.2.1 tiene su PROPIO archivo (no el del 3.2.3)',
  prog.indexOf("'furat-programacion.json'") >= 0 &&
  progArl.indexOf("'arl-programacion.json'") >= 0);

chk('E4 el resultado de la consulta se guarda por empresa (el 3.2.1 lo muestra al abrirse)',
  prog.indexOf("'furat-sin-radicados.json'") >= 0 &&
  prog.indexOf('await guardarConsulta(empresa, d)') >= 0 &&
  prog.indexOf('leerConsulta') >= 0);

chk('E5 la empresa con la que se consulta la REGISTRA el 3.2.1 (el reloj no adivina)',
  prog.indexOf('guardarEmpresa') >= 0 &&
  prog.indexOf('SIN_EMPRESA') >= 0);

chk('E6 los canales del reloj del 3.2.1 son PROPIOS (no los del 3.2.3)',
  prog.indexOf("'furat:programacion'") >= 0 &&
  prog.indexOf("'furat:sin-radicar-ultimo'") >= 0);

chk('E7 el 3.2.3 NO se rompió: sigue con su archivo, su default y su mensaje',
  progArl.indexOf("'arl-programacion.json'") >= 0 &&
  progArl.indexOf('const etiquetaCorrida = op.etiquetaCorrida') >= 0 &&
  progArl.indexOf('activaPorDefecto') >= 0);

chk('E8 el reloj del 3.2.1 no prepara carpeta (no baja archivos: solo consulta)',
  prog.indexOf('sinCarpeta: true') >= 0);

/* ── F · EL MODULO REAL (jsdom) ───────────────────────────────────────────── */

const HTML_MINIMO = [
  '<div class="furat-app">',
  '  <span id="sinRadicarHint">Sin consultar</span>',
  '  <span id="sinRadicarRango"></span>',
  '  <div id="sinRadicarEmpresa"></div>',
  '  <div id="sinRadicarTabla"></div>',
  '  <div id="sinRadicarPanel" hidden></div>',
  '  <button id="consultarSinRadicarBtn" type="button"></button>',
  '  <button id="consultarSinRadicarHeaderBtn" type="button"></button>',
  '  <div id="autoSinRadicarWrap" class="furat-auto-wrap">',
  '    <div id="autoSinRadicarBtn" role="button" tabindex="0" aria-expanded="false">',
  '      <span id="autoSinRadicarProg">',
  '        <span id="autoSinRadicarProgFase">Sesión</span>',
  '        <span id="autoSinRadicarProgPct">0%</span>',
  '        <span id="autoSinRadicarProgTiempo">0s</span>',
  '        <span id="autoSinRadicarProgFill"></span>',
  '        <span id="autoSinRadicarProgMsg">Preparando…</span>',
  '        <span class="furat-auto-prog-nodo" data-fase="1"></span>',
  '        <span class="furat-auto-prog-nodo" data-fase="2"></span>',
  '        <span class="furat-auto-prog-nodo" data-fase="3"></span>',
  '        <span class="furat-auto-prog-nodo" data-fase="4"></span>',
  '      </span>',
  '      <span id="autoSinRadicarAjena">Consulta en curso</span>',
  '      <span id="autoSinRadicarGear" role="button" tabindex="0" aria-expanded="false">',
  '        <span id="autoSinRadicarProxima">Próxima: —</span>',
  '      </span>',
  '    </div>',
  '    <div id="autoSinRadicarDetalle" aria-hidden="true">',
  '      <strong id="autoSinRadicarDetalleTitulo"></strong>',
  '      <span id="autoSinRadicarDetalleEmpresa"></span>',
  '      <ol id="autoSinRadicarDetalleFases">',
  '        <li><span class="furat-auto-detalle-nombre">Sesión</span><span class="furat-auto-detalle-estado">En espera</span><ul class="furat-auto-detalle-logs"></ul></li>',
  '        <li><span class="furat-auto-detalle-nombre">Contrato</span><span class="furat-auto-detalle-estado">En espera</span><ul class="furat-auto-detalle-logs"></ul></li>',
  '        <li><span class="furat-auto-detalle-nombre">Consulta</span><span class="furat-auto-detalle-estado">En espera</span><ul class="furat-auto-detalle-logs"></ul></li>',
  '        <li><span class="furat-auto-detalle-nombre">Resultado</span><span class="furat-auto-detalle-estado">En espera</span><ul class="furat-auto-detalle-logs"></ul></li>',
  '      </ol>',
  '    </div>',
  '    <div id="autoSinRadicarPanel" aria-hidden="true">',
  '    <input type="checkbox" id="autoSinRadicarActiva">',
  '    <input type="checkbox" id="autoSinRadicarVentana">',
  '    <span id="autoSinRadicarResumen"></span>',
  '    <span id="autoSinRadicarVentanaResumen"></span>',
  '    <div id="autoSinRadicarDias">',
  '      <button type="button" class="furat-auto__dia" data-dia="1" aria-pressed="false">L</button>',
  '      <button type="button" class="furat-auto__dia" data-dia="5" aria-pressed="false">V</button>',
  '    </div>',
  '    <button type="button" id="autoSinRadicarHoraChip" aria-expanded="false">',
  '      <span id="autoSinRadicarHoraTexto">09:00</span>',
  '    </button>',
  '    <div id="autoSinRadicarHoraMenu" role="listbox" hidden></div>',
  '    <input type="time" id="autoSinRadicarHora" value="09:00">',
  '    <p id="autoSinRadicarEstado"></p>',
  '    <p id="autoSinRadicarAviso"></p>',
  '    <button type="button" id="autoSinRadicarAhora"></button>',
  '    <button type="button" id="autoSinRadicarGuardar"></button>',
  '    </div>',
  '  </div>',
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
  'setupAutoSinRadicar', 'alternarPanelAutoSinRadicar', 'construirMenuHoraAutoSinRadicar',
  'alternarMenuHoraAutoSinRadicar', 'cerrarMenuHoraAutoSinRadicar', 'marcarHoraAutoSinRadicar',
  'cargarAutoSinRadicar', 'pintarResumenAutoSinRadicar', 'pintarResumenVentanaAutoSinRadicar',
  'pintarProximaAutoSinRadicar', 'textoProximaAutoSinRadicar', 'guardarAutoSinRadicar',
  'consultarAhoraAutoSinRadicar', 'cargarUltimaAutoSinRadicar',
  'iniciarProgresoFuratAutoSinRadicar',
  'escapeHtml', 'renderSinRadicar', 'tablaSinRadicar', 'vacioSinRadicar',
  'mostrarAvisoSinRadicar', 'abrirPanelSinRadicar',
  '_autoEstadoSinRadicar', '_empresaActualFurat', 'fechaLegibleFuratAutoSinRadicar',
  '_diasLegiblesFuratAutoSinRadicar', 'pintarAutoSinRadicar',
  'guardarUltimaConsultaFuratAutoSinRadicar', 'errorDeCorridaFurat',
  // 📦1258 · Las cards del Resumen: el visor las repinta al cargar la
  // ultima consulta a la ARL, asi que el arnes tiene que montarlas.
  'furatFechaArl', 'furatResumenArl', 'furatSpark', '_furatTono', '_furatChip',
  '_furatSpark', 'renderFuratCards'
];

// 📦1258 · Las variables de modulo que las cards necesitan (PROMPT §7.2b).
const VARIABLES_VISOR = ['furatKpiState', 'FURAT_KPI_TONES', 'FURAT_MESES'];

function montarVisor(estado, opciones) {
  const { JSDOM } = require('jsdom');
  const o = opciones || {};
  const dom = new JSDOM(HTML_MINIMO, { runScripts: 'outside-only' });
  const w = dom.window;
  w.requestAnimationFrame = function (cb) { return setTimeout(cb, 0); };
  w.cancelAnimationFrame = function (id) { clearTimeout(id); };
  const llamadas = [];
  w.callParentAPI = function (tipo, payload) {
    llamadas.push({ tipo: tipo, payload: payload });
    if (tipo === 'furat-programacion-estado') {
      return Promise.resolve({ success: true, data: estado || {} });
    }
    if (tipo === 'furat-sin-radicar-ultimo') {
      return Promise.resolve({
        success: true,
        data: { empresa: 'Aseplus Caribe Sas', ultima: o.ultima || null }
      });
    }
    if (tipo === 'furat-ultima-consulta-leer') {
      return Promise.resolve({
        success: true,
        data: { empresa: 'Aseplus Caribe Sas', ultima: o.rica || null }
      });
    }
    if (tipo === 'furat-ultima-consulta-guardar') {
      return Promise.resolve({
        success: true,
        data: { empresa: 'Aseplus Caribe Sas', ultima: payload && payload.consulta }
      });
    }
    return Promise.resolve({ success: true, data: {} });
  };
  w.getModuleParams = function () { return { companyName: 'Aseplus Caribe Sas' }; };
  w.eval(extraer(visor, FUNCIONES_VISOR, VARIABLES_VISOR));
  w.setupAutoSinRadicar();
  return { dom: dom, w: w, d: w.document, llamadas: llamadas };
}

(async function () {
  /* F1 · el engranaje abre el panel (emergente) */
  const v = montarVisor({ activa: true, dias: [1, 5], hora: '07:30', mostrarVentana: false, proxima: null });
  await ticks(4);
  // Lo que se pide AL ABRIRSE (antes de tocar nada).
  const pedidasAlAbrir = v.llamadas.filter(function (c) { return c.tipo === 'furat-sin-radicar-ultimo'; }).length;
  const panel = v.d.getElementById('autoSinRadicarPanel');
  const gear = v.d.getElementById('autoSinRadicarGear');
  gear.click();
  await ticks(3);
  chk('F1 el engranaje abre el desplegable (y lo marca como abierto)',
    panel.classList.contains('is-open') &&
    gear.getAttribute('aria-expanded') === 'true');

  /* F9 · el avance REAL de la consulta (furat:progreso) se pinta en el botón */
  const v2 = montarVisor({ activa: false, dias: [1, 5], hora: '09:00', mostrarVentana: false, proxima: null });
  await ticks(4);
  const wrap2 = v2.d.getElementById('autoSinRadicarWrap');
  v2.w.postMessage({ type: 'furat-evento', canal: 'progreso',
    payload: { tipo: 'inicio', empresa: 'Aseplus Caribe Sas', origen: 'manual', corrida: 1 } }, '*');
  await ticks(3);
  v2.w.postMessage({ type: 'furat-evento', canal: 'progreso',
    payload: { tipo: 'fase', empresa: 'Aseplus Caribe Sas', corrida: 1, fase: 3, estado: 'running',
      pct: 74, mensaje: 'Consultando la ARL…', nivel: 'info' } }, '*');
  await ticks(3);
  chk('F9 el avance real de la consulta se pinta en el botón "Automática"',
    wrap2.classList.contains('is-progreso') &&
    v2.d.getElementById('autoSinRadicarProgFase').textContent === 'Consulta' &&
    v2.d.getElementById('autoSinRadicarProgPct').textContent === '74%' &&
    v2.d.getElementById('autoSinRadicarProgMsg').textContent === 'Consultando la ARL…' &&
    v2.d.querySelector('.furat-auto-prog-nodo[data-fase="1"]').classList.contains('is-done') &&
    v2.d.querySelector('.furat-auto-prog-nodo[data-fase="3"]').classList.contains('is-running'),
    v2.d.getElementById('autoSinRadicarProgPct').textContent + ' / ' +
      v2.d.getElementById('autoSinRadicarProgFase').textContent);

  /* F10 · el final de la consulta */
  v2.w.postMessage({ type: 'furat-evento', canal: 'progreso',
    payload: { tipo: 'fin', empresa: 'Aseplus Caribe Sas', corrida: 1, ok: true, error: '' } }, '*');
  await ticks(3);
  chk('F10 la consulta terminada deja el botón en 100% y "Consulta completada"',
    wrap2.classList.contains('is-terminado') &&
    v2.d.getElementById('autoSinRadicarProgPct').textContent === '100%' &&
    v2.d.getElementById('autoSinRadicarProgFase').textContent === 'Consulta completada');

  /* F11 · la consulta de OTRA empresa no se pinta como propia */
  const v3 = montarVisor({ activa: false, dias: [1, 5], hora: '09:00', mostrarVentana: false, proxima: null });
  await ticks(4);
  const wrap3 = v3.d.getElementById('autoSinRadicarWrap');
  v3.w.postMessage({ type: 'furat-evento', canal: 'progreso',
    payload: { tipo: 'inicio', empresa: 'Tempoactiva', origen: 'automatico', corrida: 2 } }, '*');
  await ticks(3);
  chk('F11 la consulta de OTRA empresa no se pinta como propia',
    wrap3.classList.contains('is-ajena') && !wrap3.classList.contains('is-progreso') &&
    v3.d.getElementById('autoSinRadicarAjena').textContent.indexOf('Tempoactiva') >= 0);

  /* F2 · el estado del reloj se pinta */
  chk('F2 el estado del reloj se pinta (el toggle, los dias y la hora)',
    v.d.getElementById('autoSinRadicarActiva').checked === true &&
    v.d.getElementById('autoSinRadicarHoraTexto').textContent === '07:30' &&
    v.d.getElementById('autoSinRadicarHora').value === '07:30');

  chk('F3 los dias marcados del reloj se pintan (lun y vie)',
    v.d.querySelector('#autoSinRadicarDias .furat-auto__dia[data-dia="1"]').getAttribute('aria-pressed') === 'true' &&
    v.d.querySelector('#autoSinRadicarDias .furat-auto__dia[data-dia="5"]').getAttribute('aria-pressed') === 'true');

  chk('F4 el resumen dice que corre y cuando',
    /lunes/.test(v.d.getElementById('autoSinRadicarResumen').textContent) &&
    /07:30/.test(v.d.getElementById('autoSinRadicarResumen').textContent),
    v.d.getElementById('autoSinRadicarResumen').textContent);

  chk('F5 el resumen de las ventanas dice que estan apagadas',
    /Apagada/.test(v.d.getElementById('autoSinRadicarVentanaResumen').textContent));

  /* F6 · el menu de la hora tiene 96 casillas (cada cuarto de hora) */
  v.w.alternarMenuHoraAutoSinRadicar();
  await ticks(2);
  const menu = v.d.getElementById('autoSinRadicarHoraMenu');
  chk('F6 el menu de la hora se abre con 96 casillas (cada cuarto de hora)',
    !menu.hidden && menu.querySelectorAll('.furat-auto__hora-opcion').length === 96,
    menu.querySelectorAll('.furat-auto__hora-opcion').length + ' casillas');

  /* F7 · elegir una hora la deja en el input (la verdad) y en el chip */
  const op = menu.querySelector('.furat-auto__hora-opcion[data-hora="10:45"]');
  op.click();
  await ticks(2);
  chk('F7 elegir una hora la deja en el input y en el chip',
    v.d.getElementById('autoSinRadicarHora').value === '10:45' &&
    v.d.getElementById('autoSinRadicarHoraTexto').textContent === '10:45' &&
    menu.hidden === true);

  /* F8 · un dia se marca y se desmarca */
  const dia = v.d.querySelector('#autoSinRadicarDias .furat-auto__dia[data-dia="1"]');
  dia.click();
  chk('F8 un dia se puede desmarcar (el interruptor de los dias)',
    dia.getAttribute('aria-pressed') === 'false');

  /* F9 · "Guardar" le manda al main lo que el owner dejo */
  v.d.getElementById('autoSinRadicarActiva').checked = true;
  v.d.getElementById('autoSinRadicarVentana').checked = true;
  await v.w.guardarAutoSinRadicar();
  await ticks(4);
  const guardado = v.llamadas.filter(function (c) { return c.tipo === 'furat-programacion-guardar'; })[0];
  chk('F9 "Guardar" le manda al main la activacion, los dias, la hora y las ventanas',
    !!guardado && guardado.payload.activa === true && guardado.payload.mostrarVentana === true &&
    guardado.payload.hora === '10:45' && guardado.payload.dias.length === 1 &&
    guardado.payload.dias[0] === 5,
    guardado ? JSON.stringify(guardado.payload) : 'no se llamo');

  /* F10 · "Consultar ahora" corre la consulta del reloj */
  await v.w.consultarAhoraAutoSinRadicar();
  await ticks(4);
  chk('F10 "Consultar ahora" le pide al main la corrida',
    v.llamadas.filter(function (c) { return c.tipo === 'furat-programacion-correr'; }).length === 1);

  /* F11 · el 3.2.1 le dice al main con que empresa se esta trabajando */
  chk('F11 el 3.2.1 registra la empresa con la que se esta trabajando',
    v.llamadas.filter(function (c) { return c.tipo === 'furat-programacion-empresa'; }).length === 1 &&
    v.llamadas.filter(function (c) { return c.tipo === 'furat-programacion-empresa'; })[0].payload.empresa === 'Aseplus Caribe Sas');

  /* F12 · la ultima consulta guardada se pinta al abrirse */
  chk('F12 el 3.2.1 pide la ultima consulta guardada al abrirse',
    pedidasAlAbrir === 1, pedidasAlAbrir + ' al abrirse');

  /* F10b · el flujo persistente manda la empresa y el reloj la respeta */
  const corrida = v.llamadas.filter(function (c) { return c.tipo === 'furat-programacion-correr'; })[0];
  chk('F10b "Consultar ahora" corre para la empresa actual por el flujo persistente',
    !!corrida && corrida.payload && corrida.payload.empresa === 'Aseplus Caribe Sas',
    corrida ? JSON.stringify(corrida.payload) : 'no se corrio');

  /* F13 · al terminar BIEN, la vista guarda el resultado RICO (validado) */
  const guardadoRico = v2.llamadas.filter(function (c) {
    return c.tipo === 'furat-ultima-consulta-guardar';
  })[0];
  chk('F13 al terminar bien la vista guarda la ultima consulta RICA (validado)',
    !!guardadoRico && guardadoRico.payload.empresa === 'Aseplus Caribe Sas' &&
    guardadoRico.payload.consulta.estado === 'terminado' &&
    guardadoRico.payload.consulta.validado === true &&
    Array.isArray(guardadoRico.payload.consulta.fases) &&
    guardadoRico.payload.consulta.fases.length === 4,
    guardadoRico ? JSON.stringify({
      estado: guardadoRico.payload.consulta.estado,
      validado: guardadoRico.payload.consulta.validado,
      fases: guardadoRico.payload.consulta.fases.length
    }) : 'no se guardo');

  /* F14 · al terminar MAL, la vista guarda el error real (no lo olvida) */
  const vErr = montarVisor({ activa: false, dias: [1], hora: '09:00', mostrarVentana: false, proxima: null });
  await ticks(4);
  vErr.w.postMessage({ type: 'furat-evento', canal: 'progreso',
    payload: { tipo: 'inicio', empresa: 'Aseplus Caribe Sas', origen: 'automatico', corrida: 1 } }, '*');
  vErr.w.postMessage({ type: 'furat-evento', canal: 'progreso',
    payload: { tipo: 'fase', empresa: 'Aseplus Caribe Sas', corrida: 1, fase: 2, estado: 'error',
      mensaje: 'La sesion de la ARL no esta activa.', nivel: 'err' } }, '*');
  vErr.w.postMessage({ type: 'furat-evento', canal: 'progreso',
    payload: { tipo: 'fin', empresa: 'Aseplus Caribe Sas', corrida: 1, ok: false,
      error: 'La sesion de la ARL no esta activa.' } }, '*');
  await ticks(6);
  const guardadoError = vErr.llamadas.filter(function (c) {
    return c.tipo === 'furat-ultima-consulta-guardar';
  })[0];
  chk('F14 al terminar mal la vista tambien guarda el error real',
    !!guardadoError && guardadoError.payload.consulta.estado === 'error' &&
    guardadoError.payload.consulta.mensaje === 'La sesion de la ARL no esta activa.' &&
    guardadoError.payload.consulta.validado === true &&
    vErr.d.getElementById('autoSinRadicarWrap').classList.contains('is-error'),
    guardadoError ? JSON.stringify({
      estado: guardadoError.payload.consulta.estado,
      mensaje: guardadoError.payload.consulta.mensaje
    }) : 'no se guardo');

  /* F15 · al REABRIR, el error guardado sobrevive (no queda "Sin consultar") */
  const vRestErr = montarVisor(
    { activa: true, dias: [1, 5], hora: '09:00', mostrarVentana: false, proxima: null },
    {
      rica: {
        estado: 'error', empresa: 'Aseplus Caribe Sas', fase: 2, pct: 35,
        mensaje: 'La sesion de la ARL no esta activa: conectate de nuevo.',
        codigo: 'SIN_SESION', cantidad: 0, inicioTs: 1000, finTs: 2500,
        origen: 'automatico', validado: true,
        fases: [
          { estado: 'done', mensaje: '', logs: [] },
          { estado: 'error', mensaje: '', logs: [{ hora: '09:00:01', texto: 'La sesion no esta activa', nivel: 'err' }] },
          { estado: 'pending', mensaje: '', logs: [] },
          { estado: 'pending', mensaje: '', logs: [] }
        ]
      }
    }
  );
  await ticks(6);
  const wrapErr = vRestErr.d.getElementById('autoSinRadicarWrap');
  chk('F15 al reabrir, la ultima consulta FALLIDA se restaura (estado, fases y aviso)',
    wrapErr.classList.contains('is-error') &&
    vRestErr.d.getElementById('autoSinRadicarProgMsg').textContent.indexOf('La sesion de la ARL no esta activa') >= 0 &&
    vRestErr.d.getElementById('autoSinRadicarProgFase').textContent === 'Error en Contrato' &&
    vRestErr.d.getElementById('sinRadicarHint').textContent.indexOf('La sesion de la ARL no esta activa') >= 0 &&
    vRestErr.d.getElementById('sinRadicarTabla').innerHTML.indexOf('La sesion de la ARL no esta activa') >= 0 &&
    wrapErr.querySelector('.furat-auto-prog-nodo[data-fase="1"]').classList.contains('is-done') &&
    wrapErr.querySelector('.furat-auto-prog-nodo[data-fase="2"]').classList.contains('is-error'),
    vRestErr.d.getElementById('autoSinRadicarProgMsg').textContent);

  /* F16 · al REABRIR, la ultima consulta BUENA restaura la tabla y la fecha */
  const vRestOk = montarVisor(
    { activa: true, dias: [1, 5], hora: '09:00', mostrarVentana: false, proxima: null },
    {
      rica: {
        estado: 'terminado', empresa: 'Aseplus Caribe Sas', fase: 4, pct: 100,
        mensaje: '2 accidentes sin radicar', codigo: '', cantidad: 2,
        inicioTs: 1000, finTs: 2500, origen: 'manual', validado: true,
        fases: [
          { estado: 'done', mensaje: '', logs: [] },
          { estado: 'done', mensaje: '', logs: [] },
          { estado: 'done', mensaje: '', logs: [] },
          { estado: 'done', mensaje: '2 accidentes sin radicar', logs: [] }
        ]
      },
      ultima: {
        fecha: '2026-12-23T12:00:00.000Z',
        datos: {
          empresa: { contrato: '1074911', razonSocial: 'ASEPLUS CARIBE SAS', identificacion: 'N.I.T 900829731' },
          items: [
            { numero: 'L6050660', fechaOcurrencia: '14/10/2026', identificacion: 'CC 1', tipoTrabajador: 'Dependiente' },
            { numero: 'L7101192', fechaOcurrencia: '19/12/2026', identificacion: 'CC 2', tipoTrabajador: 'Dependiente' }
          ],
          rango: '01/01/2026 - 23/12/2026'
        }
      }
    }
  );
  await ticks(6);
  const wrapOk = vRestOk.d.getElementById('autoSinRadicarWrap');
  chk('F16 al reabrir, la ultima consulta BUENA restaura la tabla, la cantidad y la fecha',
    wrapOk.classList.contains('is-terminado') &&
    vRestOk.d.getElementById('autoSinRadicarProgPct').textContent === '100%' &&
    vRestOk.d.getElementById('sinRadicarHint').textContent === '2 accidentes sin radicar' &&
    vRestOk.d.querySelectorAll('#sinRadicarTabla tbody tr').length === 2 &&
    vRestOk.d.getElementById('sinRadicarRango').textContent.indexOf('01/01/2026 - 23/12/2026') === 0 &&
    vRestOk.d.getElementById('sinRadicarRango').textContent.indexOf('consulta del') >= 0 &&
    vRestOk.d.getElementById('sinRadicarPanel').classList.contains('furat-sinradicar__panel--abierto'),
    vRestOk.d.getElementById('sinRadicarRango').textContent);

  /* F17 · "Guardar" no pisa la ultima corrida con la palabra "Guardado." */
  const vSave = montarVisor({ activa: true, dias: [1], hora: '09:00', mostrarVentana: false,
    ultimaCorrida: { fecha: '2026-12-23', hora: '09:05', empresas: 1, ok: 1, resultados: [] } });
  await ticks(4);
  const estadoAntes = vSave.d.getElementById('autoSinRadicarEstado').textContent;
  vSave.d.getElementById('autoSinRadicarActiva').checked = true;
  vSave.d.getElementById('autoSinRadicarGuardar').click();
  await ticks(6);
  const estadoDespues = vSave.d.getElementById('autoSinRadicarEstado').textContent;
  chk('F17 "Guardar" conserva la ultima corrida (no la pisa con "Guardado.")',
    estadoAntes.indexOf('Última corrida') >= 0 && estadoDespues === estadoAntes &&
    estadoDespues.indexOf('Guardado') < 0 &&
    vSave.d.getElementById('autoSinRadicarAviso').textContent.indexOf('Guardado') >= 0,
    estadoDespues + ' | ' + vSave.d.getElementById('autoSinRadicarAviso').textContent);

  /* ── G · MORDIDAS ────────────────────────────────────────────────────────── */
  /*
   * Cada mutacion cambia UN archivo del codigo real y el test tiene que
   * notarlo por DOS vias: el "testigo" (la linea que el check mira) cambia y
   * el check que lo vigila deja de pasar. Si una mutacion no rompe nada,
   * ese check no tiene dientes y hay que arreglarlo.
   */
  const FUENTES = {
    visor: visor, preload: preload, logic: logic, mainjs: mainjs,
    bridge: bridge, prog: prog, css: css
  };
  function bloqueEn(src, nombre) {
    const re = new RegExp('(async )?function ' + nombre + '\\([\\s\\S]*?\\n\\}');
    const m = re.exec(src);
    return m ? m[0] : '';
  }
  function bloqueCssEn(src, selector) {
    const m = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{([\\s\\S]*?)\\n\\}').exec(src);
    return m ? m[1] : '';
  }
  function primero(src, a, b) {
    const i = src.indexOf(a);
    if (i < 0) return src;
    return src.slice(0, i) + b + src.slice(i + a.length);
  }
  /* [descripcion, archivo, mutar, testigo, el testigo DEBE estar?, check que lo vigila] */
  const MUT = [
    ['el cable se rompe (el visor pide otro caso)', 'visor',
      function (s) { return s.split("callParentAPI('furat-programacion-correr'").join("callParentAPI('furat-otra-cosa'"); },
      "callParentAPI('furat-programacion-correr'", false,
      function (s) { return s.indexOf("callParentAPI('furat-programacion-correr'") < 0; }],
    ['el preload pierde un canal', 'preload',
      function (s) { return s.split('furatProgramacionEstado:').join('furatOtraEstado:'); },
      'furatProgramacionEstado:', false,
      function (s) { return s.indexOf('furatProgramacionEstado:') < 0; }],
    ['la logica pierde un caso', 'logic',
      function (s) { return s.split("case 'furat-programacion-guardar':").join("case 'furat-otra-cosa':"); },
      "case 'furat-programacion-guardar':", false,
      function (s) { return s.indexOf("case 'furat-programacion-guardar':") < 0; }],
    ['el main deja de registrar el reloj', 'mainjs',
      function (s) { return s.split('registrarProgramadorFurat(app, {').join('registrarOtraCosa(app, {'); },
      'registrarProgramadorFurat(app, {', false,
      function (s) {
        return !(s.indexOf("require('./main/furat-programador')") >= 0 &&
          s.indexOf('registrarProgramadorFurat(app, {') >= 0);
      }],
    ['el puente deja de confirmar el cambio de contrato', 'bridge',
      function (s) { return s.split('_esperarCambioDeContrato').join('_otraConfirmacion'); },
      '_esperarCambioDeContrato', false,
      function (s) {
        const b = bloqueEn(s, '_elegirContratoDeEmpresa');
        return !(s.indexOf('_esperarCambioDeContrato') >= 0 &&
          s.indexOf('new-login-with-new-contract') >= 0 &&
          b.indexOf('_esperarCambioDeContrato') >= 0);
      }],
    ['el puente vuelve a navegar antes de elegir el contrato', 'bridge',
      function (s) {
        return primero(s, 'r = await _seleccionarContrato(win, clave);',
          'await win.loadURL(PANTALLA_CONTRATOS);\n    r = await _seleccionarContrato(win, clave);');
      },
      'loadURL(PANTALLA_CONTRATOS)', true,
      function (s) {
        const b = bloqueEn(s, '_elegirContratoDeEmpresa');
        const iSel = b.indexOf('_seleccionarContrato');
        const iLoad = b.indexOf('loadURL(');
        return iSel >= 0 && iLoad >= 0 && iLoad <= iSel;
      }],
    ['el puente toma el token viejo (la cookie deja de ser la primera fuente)', 'bridge',
      function (s) { return s.split('if (_tokenPortal) return _tokenPortal;').join('// quitado'); },
      'if (_tokenPortal) return _tokenPortal;', false,
      function (s) {
        const b = bloqueEn(s, '_autorizacionDeLaPortal');
        const iCookie = b.indexOf('cookies.get(');
        const iFallback = b.indexOf('if (_tokenPortal) return _tokenPortal;');
        return !(iCookie >= 0 && iFallback >= 0 && iCookie < iFallback);
      }],
    ['el reloj del 3.2.1 se enciende solo', 'prog',
      function (s) { return s.split('activaPorDefecto: false').join('activaPorDefecto: true'); },
      'activaPorDefecto: false', false,
      function (s) { return s.indexOf('activaPorDefecto: false') < 0; }],
    ['el reloj del 3.2.1 deja de guardar el resultado', 'prog',
      function (s) { return s.split('await guardarConsulta(empresa, d)').join('// no se guarda'); },
      'await guardarConsulta(empresa, d)', false,
      function (s) { return s.indexOf('await guardarConsulta(empresa, d)') < 0; }],
    ['el panel deja de ser un desplegable flotante', 'css',
      function (s) { return s.split('.furat-auto {').join('.furat-auto-alto {'); },
      '.furat-auto {', false,
      function (s) {
        const bloque = bloqueCssEn(s, '.furat-auto');
        return !(/position:\s*absolute/.test(bloque) && /visibility:\s*hidden/.test(bloque));
      }]
  ];
  let mordidas = 0;
  let detalle = [];
  MUT.forEach(function (m) {
    const original = FUENTES[m[1]];
    const mutado = m[2](original);
    if (mutado === original) { detalle.push(m[0] + ': la mutacion no cambio el codigo'); return; }
    const testigo = mutado.indexOf(m[3]) >= 0;
    if (testigo !== m[4]) {
      detalle.push(m[0] + ': el testigo ' + (m[4] ? 'no aparece' : 'sigue en el codigo mutado'));
      return;
    }
    if (!m[5](mutado)) { detalle.push(m[0] + ': el check NO lo ve'); return; }
    mordidas++;
    detalle.push('mordido: ' + m[0]);
  });
  chk('G1 las mutaciones del codigo real rompen los checks (' + mordidas + '/' + MUT.length + ')',
    mordidas === MUT.length, detalle.join(' | '));

  correr();
})();
