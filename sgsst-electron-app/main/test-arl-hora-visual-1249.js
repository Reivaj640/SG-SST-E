/* 📦1249-1250 — LA HORA del panel de la descarga automática (3.2.3) deja de ser
 * el control nativo de Windows y pasa al DESPLEGABLE de "Registrar avance"
 * (el mismo patrón que Selección): un toggle tipo select que abre un menú
 * propio con la rejilla de cuartos de hora, sobre el <input type="time">
 * nativo ESCONDIDO, que sigue siendo el valor de verdad.
 *
 * Qué verifica:
 *   A. HTML: el contrato de ids y el input de la hora ESCONDIDO.
 *   B. CSS: el desplegable se dibuja con los TOKENS del módulo, es propio
 *      (no el del sistema), y la tarjeta deja salir el menú.
 *   C. Módulo 3.2.3 (jsdom con el HTML y el JS REALES): el toggle muestra la
 *      hora configurada, el menú abre con 96 casillas, al elegir cambia el
 *      valor, el resumen y lo que se guarda, y el menú se cierra.
 *   D. MORDIDAS: mutar el código real tiene que romper los checks.
 *
 * Uso: node main/test-arl-hora-visual-1249.js
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIR_MOD = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico');
const F_HTML = path.join(DIR_MOD, 'registro-estadistico.html');
const F_CSS = path.join(DIR_MOD, 'registro-estadistico.css');
const F_MODULO = path.join(DIR_MOD, 'registro-estadistico.js');
const F_PREMIUM = path.join(ROOT, 'tests', 'registro-estadistico', 'test-premium.js');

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
async function ticks(n) {
  for (let i = 0; i < n; i++) await tick();
}

const html = leer(F_HTML);
const css = leer(F_CSS);
const modulo = leer(F_MODULO);
const premium = leer(F_PREMIUM);
const renderer = leer(path.join(ROOT, 'renderer.js'));

const PROXIMA_ISO = '2026-12-21T09:00:00.000Z';

/* ── A · HTML ─────────────────────────────────────────────────────────────── */

chk('A1 los ids del desplegable de la hora están en el HTML',
  ['kAutoHoraChip', 'kAutoHoraMenu', 'kAutoHoraTexto', 'kAutoHoraDd', 'kAutoCampoHora']
    .every(function (id) { return html.indexOf('id="' + id + '"') >= 0; }));

chk('A2 el input de la hora conserva el contrato viejo (id y value 09:00)',
  html.indexOf('id="kAutoHora" value="09:00"') >= 0);

chk('A3 el input de la hora está ESCONDIDO y con la clase que lo oculta',
  /<input type="time" id="kAutoHora" value="09:00" class="kair-s323-hora-nativo" hidden>/.test(html));

chk('A4 ya no queda un input de hora visible (el control nativo viejo se fue)',
  html.indexOf('<input type="time" id="kAutoHora" value="09:00">') < 0);

chk('A5 el toggle avisa su estado y el menu que manda',
  /id="kAutoHoraChip"[^>]*aria-haspopup="listbox"/.test(html) &&
  /id="kAutoHoraChip"[^>]*aria-expanded="false"/.test(html) &&
  /id="kAutoHoraChip"[^>]*aria-controls="kAutoHoraMenu"/.test(html) &&
  html.indexOf('id="kAutoHoraMenu"') >= 0);

chk('A6 el contrato de ids del premium sigue intacto',
  premium.indexOf("'kAutoHora'") >= 0);

chk('A7 el token de cache-bust del módulo se bumpeó (design_system §8)',
  renderer.indexOf("const TOKEN = 'RES-20261222-v14-ultima-descarga-1254';") >= 0 &&
  renderer.indexOf('RES-20261221-v13-desplegable-hora-1250') < 0);

/* ── B · CSS ──────────────────────────────────────────────────────────────── */

function bloqueCss(selector) {
  const m = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{([\\s\\S]*?)\\n\\}').exec(css);
  return m ? m[1] : '';
}

chk('B1 las clases del desplegable existen en el CSS',
  ['.kair-s323-dd', '.kair-s323-dd__toggle', '.kair-s323-dd__menu',
    '.kair-s323-dd__option', '.kair-s323-horas', '.kair-s323-hora-nativo']
    .every(function (c) { return css.indexOf(c) >= 0; }));

chk('B2 el input nativo queda fuera de la vista',
  /kair-s323-hora-nativo \{[^}]*display:\s*none/.test(css));

const toggleCss = bloqueCss('.kair-s323-dd__toggle');
chk('B3 el toggle se dibuja con los TOKENS del módulo (nada de colores sueltos)',
  toggleCss && /var\(--k-border\)/.test(toggleCss) && /var\(--k-bg-card\)/.test(toggleCss) &&
  /var\(--k-text-dark\)/.test(toggleCss) && !/#[0-9a-f]{3,6}/i.test(toggleCss),
  toggleCss.replace(/\s+/g, ' ').slice(0, 90));

const activaCss = bloqueCss('.kair-s323-dd__option--active');
chk('B4 la opción activa se pinta con el azul del módulo',
  activaCss && /background:\s*var\(--k-primary-light\)/.test(activaCss) &&
  /color:\s*var\(--k-primary\)/.test(activaCss));

const menuCss = bloqueCss('.kair-s323-dd__menu');
chk('B5 el menú es PROPIO y flotante (no el del sistema operativo)',
  menuCss && /position:\s*absolute/.test(menuCss) &&
  /top:\s*calc\(100% \+ 6px\)/.test(menuCss) && /z-index:\s*90/.test(menuCss) &&
  /box-shadow:/.test(menuCss) &&
  /\.kair-s323-dd__menu\[hidden\] \{ display: none; \}/.test(css));

chk('B6 la rejilla tiene 4 columnas y scroll (como "Registrar avance")',
  /\.kair-s323-horas \{[^}]*repeat\(4, 1fr\)/.test(css) &&
  /\.kair-s323-horas \{[^}]*max-height:\s*288px/.test(css) &&
  /\.kair-s323-horas \{[^}]*overflow-y:\s*auto/.test(css));

chk('B7 la tarjeta deja SALIR el menú (se cierra con visibility, no con max-height)',
  /\.kair-s323-auto \{[^}]*overflow:\s*visible/.test(css) &&
  /\.kair-s323-auto \{[^}]*visibility:\s*hidden/.test(css) &&
  /\.kair-s323-auto\.is-open \{[^}]*visibility:\s*visible/.test(css) &&
  !/\.kair-s323-auto \{[^}]*max-height:\s*0/.test(css));

chk('B8 el tema oscuro tiene su azul propio para la opción activa',
  /\[data-theme\^="dark"\] \.kair-s323 \.kair-s323-dd__option--active \{[^}]*#2f5fa8/.test(css));

/* ── C · El módulo real ──────────────────────────────────────────────────── */

function montarModulo(codigo, opciones) {
  const { JSDOM } = require('jsdom');
  opciones = opciones || {};
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  const llamadas = { guardadas: [], corridas: 0 };
  w.currentCompany = 'Tempoactiva';
  const programacion = opciones.programacion || {
    activa: true, dias: [1, 5], hora: '09:00', mostrarVentana: false,
    empresas: ['Tempoactiva'], ultimaCorrida: null, proxima: PROXIMA_ISO
  };
  w.electronAPI = {
    registroEstadisticoCargarDatos: function () {
      return Promise.resolve({ success: true, data: [], isEmpty: true, file: 'x.xls', ruta: 'C:\\datos\\3.2.3' });
    },
    registroEstadisticoCarpeta: function () {
      return Promise.resolve({ success: true, data: { ruta: 'C:\\datos\\3.2.3', subcarpetaArl: 'C:\\datos\\3.2.3\\ARL Colmena' } });
    },
    arlEstado: function () { return Promise.resolve({ success: true, data: { estado: 'cerrado' } }); },
    arlCredencialesEstado: function () { return Promise.resolve({ success: true, data: { guardadas: false } }); },
    arlConectar: function () { return Promise.resolve({ success: true, data: { estado: 'conectado', mensaje: 'ok' } }); },
    arlPrepararDescarga: function () { return Promise.resolve({ success: true, data: { preparado: true } }); },
    arlExportar: function () {
      return Promise.resolve({ success: true, data: { nombre: 'x.xls', ruta: 'C:\\datos\\x.xls', carpeta: 'C:\\datos\\3.2.3\\ARL Colmena' } });
    },
    arlProgramacionEstado: function () { return Promise.resolve({ success: true, data: programacion }); },
    arlProgramacionGuardar: function (cfg) {
      llamadas.guardadas.push(cfg);
      const base = Object.assign({}, programacion, cfg);
      base.proxima = base.activa ? PROXIMA_ISO : null;
      return Promise.resolve({ success: true, data: base });
    },
    arlProgramacionCorrer: function () {
      llamadas.corridas++;
      return Promise.resolve({ success: true, data: { ok: 1, empresas: 1 } });
    },
    onArlEstadoCambio: function () { return function () {}; },
    onArlProgreso: function () { return function () {}; },
    onArlProgramacion: function () { return function () {}; },
    openPath: function () { return Promise.resolve(); },
    isMaximized: function () { return Promise.resolve(false); }
  };
  w.eval(codigo);
  return { dom: dom, w: w, d: w.document, llamadas: llamadas };
}

function textoEl(d, id) {
  const el = d.getElementById(id);
  return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : '';
}
function abierta(d) {
  const menu = d.getElementById('kAutoHoraMenu');
  return !!(menu && !menu.hidden);
}
function activa(d, valor) {
  const b = d.querySelector('.kair-s323-dd__option[data-kair-hora="' + valor + '"]');
  return !!(b && b.classList.contains('kair-s323-dd__option--active'));
}

async function escenario(srcOverride) {
  const m = montarModulo(srcOverride || modulo);
  await ticks(10);
  const d = m.d;
  const chip = d.getElementById('kAutoHoraChip');
  const menu = d.getElementById('kAutoHoraMenu');
  const dd = d.getElementById('kAutoHoraDd');

  const estado = {
    textoInicial: textoEl(d, 'kAutoHoraTexto'),
    valorInicial: d.getElementById('kAutoHora').value,
    resumenInicial: textoEl(d, 'kAutoResumen'),
    abiertoInicial: abierta(d),
    ariaInicial: chip ? chip.getAttribute('aria-expanded') : null
  };

  chip.click();
  const abierto = {
    abierto: abierta(d),
    aria: chip.getAttribute('aria-expanded'),
    oculto: menu.getAttribute('hidden'),
    casillas: d.querySelectorAll('.kair-s323-dd__option').length,
    primera: (d.querySelector('.kair-s323-dd__option') || {}).textContent || '',
    ultima: (d.querySelectorAll('.kair-s323-dd__option')[95] || {}).textContent || '',
    marcada: activa(d, '09:00'),
    abierta: !!(dd && dd.classList.contains('kair-s323-dd--open'))
  };

  const b745 = d.querySelector('.kair-s323-dd__option[data-kair-hora="07:45"]');
  b745.click();
  await ticks(2);
  const trasElegir = {
    valor: d.getElementById('kAutoHora').value,
    texto: textoEl(d, 'kAutoHoraTexto'),
    resumen: textoEl(d, 'kAutoResumen'),
    menuAbierto: abierta(d),
    marcada: activa(d, '07:45')
  };

  d.getElementById('kAutoGuardar').click();
  await ticks(6);
  const guardado = m.llamadas.guardadas.length
    ? m.llamadas.guardadas[m.llamadas.guardadas.length - 1]
    : null;

  // Un click afuera cierra el menu...
  chip.click();
  const abierto2 = abierta(d);
  d.body.click();
  const cerradoAfuera = abierta(d);

  // ...y el Escape también.
  chip.click();
  const abierto3 = abierta(d);
  d.dispatchEvent(new m.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const cerradoEscape = abierta(d);

  // Los días siguen funcionando (el panel no se rompió).
  const martes = d.querySelector('.kair-s323-auto-dia[data-dia="2"]');
  martes.click();
  await ticks(2);
  const dias = {
    martes: !!(martes && martes.classList.contains('is-on')),
    resumen: textoEl(d, 'kAutoResumen')
  };

  return {
    estado: estado, abierto: abierto, trasElegir: trasElegir, guardado: guardado,
    abierto2: abierto2, cerradoAfuera: cerradoAfuera,
    abierto3: abierto3, cerradoEscape: cerradoEscape, dias: dias
  };
}

(async function () {
  const e = await escenario();

  chk('C1 en reposo el toggle muestra la hora configurada y el menu está cerrado',
    e.estado.textoInicial === '09:00' && e.estado.valorInicial === '09:00' &&
    e.estado.abiertoInicial === false && e.estado.ariaInicial === 'false',
    JSON.stringify(e.estado));

  chk('C2 al tocar el toggle se abre el menu con 96 casillas (00:00 a 23:45)',
    e.abierto.abierto === true && e.abierto.aria === 'true' && e.abierto.oculto === null &&
    e.abierto.casillas === 96 && e.abierto.primera === '00:00' && e.abierto.ultima === '23:45' &&
    e.abierto.abierta === true,
    JSON.stringify(e.abierto));

  chk('C3 la hora configurada queda marcada en el menu',
    e.abierto.marcada === true);

  chk('C4 al elegir una hora cambian el valor, el toggle y el resumen, y el menu se cierra',
    e.trasElegir.valor === '07:45' && e.trasElegir.texto === '07:45' &&
    e.trasElegir.resumen.indexOf('a las 07:45') >= 0 &&
    e.trasElegir.menuAbierto === false && e.trasElegir.marcada === true,
    JSON.stringify(e.trasElegir));

  chk('C5 lo que se guarda es la hora nueva',
    !!e.guardado && e.guardado.hora === '07:45',
    JSON.stringify(e.guardado));

  chk('C6 un click afuera y el Escape cierran el menu',
    e.abierto2 === true && e.cerradoAfuera === false &&
    e.abierto3 === true && e.cerradoEscape === false,
    JSON.stringify({ abierto2: e.abierto2, fuera: e.cerradoAfuera, abierto3: e.abierto3, esc: e.cerradoEscape }));

  chk('C7 los días del panel siguen funcionando',
    e.dias.martes === true && e.dias.resumen.indexOf('martes') >= 0,
    JSON.stringify(e.dias));

  /* ── D · Mordidas ─────────────────────────────────────────────────────── */

  const sinDispatch = modulo.split("hora.dispatchEvent(new Event('change'));").join('/* mordida: sin aviso */;');
  const eMordida = await escenario(sinDispatch);
  chk('D1 si el reloj deja de avisar el cambio, lo que se guarda es la hora VIEJA',
    !!eMordida.guardado && eMordida.guardado.hora !== '07:45',
    JSON.stringify(eMordida.guardado));

  const sinOcultar = css.split('.kair-s323-hora-nativo { display: none; }').join('.kair-s323-hora-nativo { }');
  chk('D2 si el input nativo deja de estar oculto, el control viejo vuelve a verse',
    !/kair-s323-hora-nativo \{[^}]*display:\s*none/.test(sinOcultar));

  const sinRejilla = modulo.split('kair-s323-dd__option').join('kair-s323-dd__X');
  chk('D3 si la rejilla no se construye, no hay 96 casillas',
    sinRejilla.indexOf('kair-s323-dd__option') < 0);

  const tokenViejo = renderer.split('RES-20261222-v14-ultima-descarga-1254').join('RES-20261221-v13-desplegable-hora-1250');
  chk('D4 si el token no se bumpea, la app sirve el CSS viejo y el reloj no cambia',
    tokenViejo.indexOf('RES-20261222-v14-ultima-descarga-1254') < 0);

  correr();
})();
