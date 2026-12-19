/* 📦1241 — El Tablero Estadístico del 3.2.3: coherencia con los datos y
 * comportamiento de las cards y las gráficas.
 *
 * Qué verifica:
 *   A. COHERENCIA CON LOS DATOS (la tabla y el tablero tienen que contar lo
 *      mismo):
 *      A1. "Distribución por Severidad" muestra la SEVERIDAD (índice 9) y no
 *          el estado (índice 10: Cerrado/Abierto).
 *      A2. La alerta de pico se calcula sobre los meses CON DATOS (año-mes),
 *          no sobre 12 meses inventados.
 *      A3. La comparación de años es CRONOLÓGICA (y el incremento nunca es
 *          negativo).
 *      A4. El KPI "Tasa por Mes" cuenta años-mes (no nombres de mes).
 *      A5. Los índices SG-SST usan los Días IT del archivo, la jornada de
 *          1.920 H-H/año y una base VISIBLE y AJUSTABLE.
 *   B. COMPORTAMIENTO Y ESTRUCTURA (skill impeccable):
 *      B1. Las series de los gráficos salen de los tokens: siguen el tema
 *          oscuro.
 *      B2. Los ejes, la leyenda y la rejilla también salen de los tokens.
 *      B3. "Distribución Mensual" tiene umbral RELATIVO (se resalta de verdad).
 *      B4. El panel de alertas usa iconos SVG, no emojis como sistema de
 *          iconos, y solo tres niveles con la paleta canónica.
 *      B5. Las cards del tablero no tienen cards anidadas y las KPI no
 *          usan barra de acento (el tono lo pone el chip de la card v2).
 *   C. MORDIDAS: cinco mutaciones del código que este test tiene que
 *      DETECTAR (si el test no las ve, no está probando nada).
 *
 * Se corre con: node main/test-registro-estadistico-tablero-1241.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico');
const F_HTML = path.join(DIR, 'registro-estadistico.html');
const F_JS = path.join(DIR, 'registro-estadistico.js');
const F_CSS = path.join(DIR, 'registro-estadistico.css');

const checks = [];
function chk(name, cond, extra) {
  checks.push({ name: name, ok: !!cond, extra: extra || '' });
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

function leer(p) { return fs.readFileSync(p, 'utf8'); }
const html = leer(F_HTML);
const js = leer(F_JS);
const css = leer(F_CSS);

/* Los tokens del tema oscuro (los mismos del bloque [data-theme^="dark"]). */
const TOKENS_OSCUROS = {
  '--k-primary': '#6ea8fe', '--k-success': '#3ecf9a', '--k-warning': '#f0b45a',
  '--k-danger': '#e56a76', '--k-info': '#6ea8fe', '--k-purple': '#a794e8',
  '--k-text-muted': '#98a6bf', '--k-border': '#2f3d55'
};

/**
 * Corre el módulo del 3.2.3 de verdad (jsdom) y devuelve el DOM, las
 * instancias de Chart (para ver qué datos y colores se pintaron) y la
 * ventana.
 */
function correrModulo(src, opciones) {
  opciones = opciones || {};
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;

  const instancias = [];
  class ChartFalso {
    constructor(el, config) {
      this.el = el; this.config = config; this.destroyed = false;
      instancias.push(this);
    }
    destroy() { this.destroyed = true; }
  }
  ChartFalso.defaults = { color: '', borderColor: '', font: { family: '' } };
  w.Chart = ChartFalso;

  if (opciones.tokens) {
    w.getComputedStyle = function () {
      return { getPropertyValue: function (n) { return opciones.tokens[n] || ''; } };
    };
  }
  // 📦 1244 — Los datos SIEMPRE vienen por la API (como el Excel de
  // verdad). Antes el modulo los traia de su propia muestra.
  const datos = opciones.datos || DATOS;
  w.currentCompany = 'EMPRESA DEMO';
  w.electronAPI = {
    registroEstadisticoCargarDatos: function () {
      return Promise.resolve({
        success: true, data: datos,
        file: 'demo.xlsx', ruta: '/tmp/demo.xlsx'
      });
    }
  };

  w.eval(src);
  return { dom: dom, w: w, charts: instancias };
}

function esperar(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

/** Abre el panel del tablero (la pestaña) y espera al render. */
async function abrirTablero(corrida) {
  const tab = corrida.w.document.querySelector('.kair-s323-tab[data-tab="tablero"]');
  if (tab) tab.dispatchEvent(new corrida.w.MouseEvent('click', { bubbles: true }));
  await esperar(150);
}

function chartDe(corrida, id) {
  for (let i = 0; i < corrida.charts.length; i++) {
    if (corrida.charts[i].el && corrida.charts[i].el.id === id) return corrida.charts[i];
  }
  return null;
}

/* 📦 1244 — Los datos de prueba salen del FIXTURE (inventados):
 * desde la 📦1244 el módulo del 3.2.3 NO lleva datos dentro (los 77
 * registros que tenía eran filas REALES del Excel del cliente).
 * El fixture es la fuente del test: el módulo se mide contra él. */
const DATOS = require(path.join(ROOT, 'tests', 'registro-estadistico', 'fixtures', 'datos-demo-3-2-3.js'));
const TOTAL = DATOS.length;
const ANIO_MES = new Set(DATOS.map(function (r) { return String(r[0]) + '-' + r[2]; }));
const TASA_ESPERADA = (TOTAL / ANIO_MES.size).toFixed(1);
const TASA_MALA = (TOTAL / 12).toFixed(1);
const AT = DATOS.filter(function (r) { return r[4] === 'At'; }).length;
const ANIOS = new Set(DATOS.map(function (r) { return r[0]; }));
const IFA_ESPERADA = ((AT / (200 * 1920 * ANIOS.size)) * 1000000).toFixed(2);
const IFA_BASE_VIEJA = ((AT / (200 * 1000 * ANIOS.size)) * 1000000).toFixed(2);

(async function main() {
  /* ═══════════ A. COHERENCIA CON LOS DATOS ═══════════ */
  const corrida = correrModulo(js);
  await esperar(60);
  await abrirTablero(corrida);
  const doc = corrida.w.document;

  const kpiValores = Array.prototype.map.call(
    doc.querySelectorAll('#kKpiGrid .kair-s323-metric__value'), function (el) { return el.textContent.trim(); }
  );
  const kpiSubs = Array.prototype.map.call(
    doc.querySelectorAll('#kKpiGrid .kair-s323-metric__sub'), function (el) { return el.textContent.trim(); }
  );
  const kpiChips = Array.prototype.map.call(
    doc.querySelectorAll('#kKpiGrid .kair-s323-metric__chip'), function (el) { return el.textContent.trim(); }
  );

  /* --- A1: la gráfica de severidad muestra la severidad --- */
  const sev = chartDe(corrida, 'kChartSeveridad');
  chk('A1.1 la gráfica de severidad existe', !!sev);
  if (sev) {
    const labels = sev.config.data.labels;
    chk('A1.2 las etiquetas son severidades (no Cerrado/Abierto)',
      labels.indexOf('Cerrado') === -1 && labels.indexOf('Abierto') === -1,
      labels.join('|'));
    chk('A1.3 las etiquetas traen la severidad real del archivo',
      labels.indexOf('Muy leve') !== -1, labels.join('|'));
    const suma = sev.config.data.datasets[0].data.reduce(function (a, b) { return a + b; }, 0);
    chk('A1.4 la gráfica de severidad suma todos los eventos filtrados',
      suma === TOTAL, suma + ' vs ' + TOTAL);
  }

  /* --- A4: el KPI "Tasa por Mes" cuenta años-mes --- */
  chk('A4.1 el KPI "Tasa por Mes" vale eventos/meses-con-dato',
    kpiValores[6] === TASA_ESPERADA, kpiValores[6] + ' vs ' + TASA_ESPERADA);
  chk('A4.2 el KPI NO usa el denominador de 12 meses',
    kpiValores[6] !== TASA_MALA, kpiValores[6] + ' vs (mal) ' + TASA_MALA);
  chk('A4.3 el KPI dice cuántos meses con registro hay',
    kpiChips[6].indexOf(ANIO_MES.size + ' meses con registro') !== -1, kpiChips[6]);

  /* --- A2 y A3: las alertas --- */
  const alertas = Array.prototype.map.call(
    doc.querySelectorAll('#kAlertList .kair-s323-alert-item'),
    function (el) {
      return {
        titulo: (el.querySelector('.k-alert-title') || {}).textContent || '',
        desc: (el.querySelector('.k-alert-desc') || {}).textContent || ''
      };
    }
  );
  const picos = alertas.filter(function (a) { return a.titulo.indexOf('Pico en ') === 0; });
  chk('A2.1 hay alertas de pico por mes', picos.length > 0, 'picos: ' + picos.length);
  chk('A2.2 el pico usa el promedio de los meses CON DATOS',
    picos.length > 0 && picos[0].desc.indexOf('promedio de ' + (TOTAL / ANIO_MES.size).toFixed(1)) !== -1,
    picos.length ? picos[0].desc : '');
  chk('A2.3 el pico NO usa el promedio de 12 meses',
    picos.length > 0 && picos[0].desc.indexOf('promedio de ' + TASA_MALA) === -1,
    picos.length ? picos[0].desc : '');
  chk('A2.4 el pico dice el AÑO y el MES',
    picos.length > 0 && /Pico en \w+ de \d{4}/.test(picos[0].titulo),
    picos.length ? picos[0].titulo : '');

  const aumentos = alertas.filter(function (a) { return a.titulo.indexOf('Aumento significativo') === 0; });
  chk('A3.1 hay alguna alerta de aumento entre años', aumentos.length > 0, 'aumentos: ' + aumentos.length);
  chk('A3.2 ninguna alerta de aumento dice un incremento NEGATIVO',
    aumentos.every(function (a) { return a.desc.indexOf('del -') === -1; }),
    aumentos.map(function (a) { return a.titulo + ' :: ' + a.desc; }).join(' | '));
  chk('A3.3 los años del aumento son CRONOLÓGICOS (el año nuevo es el título)',
    aumentos.every(function (a) {
      const m = a.desc.match(/(\d+) eventos vs \d+ en (\d{4})/);
      if (!m) return true;
      return parseInt(m[1], 10) > 0 && parseInt(a.titulo.replace(/\D/g, ''), 10) > parseInt(m[2], 10);
    }),
    aumentos.map(function (a) { return a.titulo; }).join(' | '));

  /* --- A5: los índices SG-SST --- */
  const sgsstValores = Array.prototype.map.call(
    doc.querySelectorAll('#kSgsstGrid .kair-s323-metric__value'), function (el) { return el.textContent.trim(); }
  );
  const sgsstFormulas = Array.prototype.map.call(
    doc.querySelectorAll('#kSgsstGrid .kair-s323-metric__sub'), function (el) { return el.textContent.trim(); }
  );
  const baseTexto = (doc.getElementById('kSgsstBaseText') || {}).textContent || '';

  chk('A5.1 el IFA se calcula con 1.920 H-H/año (no con 1.000)',
    sgsstValores[0] === IFA_ESPERADA, sgsstValores[0] + ' vs ' + IFA_ESPERADA);
  chk('A5.2 el IFA NO es el de la base vieja',
    sgsstValores[0] !== IFA_BASE_VIEJA, sgsstValores[0] + ' vs (mal) ' + IFA_BASE_VIEJA);
  chk('A5.3 la base dice 1.920 H-H/año y las horas del periodo',
    baseTexto.indexOf('1.920 H-H/año') !== -1 && baseTexto.indexOf('H-H trabajadas') !== -1, baseTexto);
  chk('A5.4 la base se VE y avisa que es estimada',
    baseTexto.indexOf('Base estimada') !== -1, baseTexto);
  chk('A5.5 sin Días IT el IG NO inventa los días perdidos',
    sgsstValores[1] === '—', sgsstValores[1]);
  chk('A5.6 sin Días IT el IG lo explica',
    sgsstFormulas[1].indexOf('Días IT') !== -1, sgsstFormulas[1]);
  chk('A5.7 la base NO usa los días deducidos de la severidad',
    baseTexto.indexOf('Días perdidos') === -1, baseTexto);

  /* --- A5 bis: con Días IT reales el IG se calcula --- */
  const REGISTROS = [
    [2024, '2024-01-10', 'enero', 'Barranquilla', 'At', 'Ana Uno', 'CC 1', 'Auxiliar', 'Propios del trabajo', 'Muy leve', 'Cerrado', 'NO', 'Pies', 'Caida de objetos', 'Oficinas', 'Suelo', 'Golpe', 'Golpe en el pie', 10],
    [2024, '2024-02-10', 'febrero', 'Barranquilla', 'At', 'Ana Uno', 'CC 1', 'Auxiliar', 'Propios del trabajo', 'Leve', 'Cerrado', 'NO', 'Pies', 'Caida de objetos', 'Oficinas', 'Suelo', 'Golpe', 'Otro golpe en el pie', 5],
    [2024, '2024-03-10', 'marzo', 'Barranquilla', 'Ep', 'Beto Dos', 'CC 2', 'Auxiliar', '', 'Ep', 'Cerrado', 'NO', '', '', '', '', '', 'Enfermedad laboral', 0]
  ];
  const corrida2 = correrModulo(js, { datos: REGISTROS });
  await esperar(80);
  await abrirTablero(corrida2);
  const doc2 = corrida2.w.document;
  const sg2 = Array.prototype.map.call(
    doc2.querySelectorAll('#kSgsstGrid .kair-s323-metric__value'), function (el) { return el.textContent.trim(); }
  );
  const base2 = (doc2.getElementById('kSgsstBaseText') || {}).textContent || '';
  chk('A5.8 con Días IT en el archivo el IG se calcula (15 días)',
    sg2[1] === ((15 / (200 * 1920 * 1)) * 1000000).toFixed(2), sg2[1]);
  chk('A5.9 la base dice cuántos días perdidos salieron del archivo',
    base2.indexOf('Días perdidos: 15') !== -1 && base2.indexOf('de 2 AT') !== -1, base2);

  /* --- A5 ter: la base se puede AJUSTAR (emergente) --- */
  const editor = doc2.getElementById('kSgsstBaseEditor');
  const toggle = doc2.getElementById('kSgsstBaseToggle');
  chk('A5.10 el editor de la base arranca cerrado (emergente)',
    !!editor && !editor.classList.contains('is-open'));
  toggle.dispatchEvent(new corrida2.w.MouseEvent('click', { bubbles: true }));
  chk('A5.11 al pedirlo, el editor se abre y se pre-llena con la base',
    editor.classList.contains('is-open') &&
    doc2.getElementById('kSgsstTrabajadores').value === '200' &&
    doc2.getElementById('kSgsstHoras').value === '1920',
    doc2.getElementById('kSgsstTrabajadores').value + '/' + doc2.getElementById('kSgsstHoras').value);
  doc2.getElementById('kSgsstTrabajadores').value = '50';
  doc2.getElementById('kSgsstBaseGuardar').dispatchEvent(new corrida2.w.MouseEvent('click', { bubbles: true }));
  await esperar(120);
  const sg3 = Array.prototype.map.call(
    doc2.querySelectorAll('#kSgsstGrid .kair-s323-metric__value'), function (el) { return el.textContent.trim(); }
  );
  const base3 = (doc2.getElementById('kSgsstBaseText') || {}).textContent || '';
  chk('A5.12 al ajustar la base el IFA se recalcula con los 50 trabajadores',
    sg3[0] === ((2 / (50 * 1920 * 1)) * 1000000).toFixed(2), sg3[0]);
  chk('A5.13 la base ajustada se ve y dice que la ajustó el owner',
    base3.indexOf('50 trabajadores') !== -1 && base3.indexOf('Base ajustada por el owner') !== -1, base3);
  chk('A5.14 la base ajustada queda guardada en el equipo',
    (corrida2.w.localStorage.getItem('kair.s323.baseSgsst') || '').indexOf('"trabajadores":50') !== -1,
    corrida2.w.localStorage.getItem('kair.s323.baseSgsst') || '');
  chk('A5.15 el editor se cierra al aplicar',
    !editor.classList.contains('is-open'));

  /* ═══════════ B. COMPORTAMIENTO Y ESTRUCTURA ═══════════ */
  /* --- B1: las series siguen el tema --- */
  const porAnio = chartDe(corrida, 'kChartByYear');
  chk('B1.1 la serie de barras usa el token --k-primary (claro)',
    porAnio && porAnio.config.data.datasets[0].backgroundColor === '#2057b8',
    porAnio ? porAnio.config.data.datasets[0].backgroundColor : '');

  const corridaOscura = correrModulo(js, { tokens: TOKENS_OSCUROS });
  await esperar(60);
  await abrirTablero(corridaOscura);
  const porAnioOscuro = chartDe(corridaOscura, 'kChartByYear');
  const sevOscura = chartDe(corridaOscura, 'kChartSeveridad');
  chk('B1.2 en tema oscuro la serie usa el token oscuro',
    porAnioOscuro && porAnioOscuro.config.data.datasets[0].backgroundColor === '#6ea8fe',
    porAnioOscuro ? porAnioOscuro.config.data.datasets[0].backgroundColor : '');
  chk('B1.3 los ejes y la leyenda salen de los tokens del tema',
    corridaOscura.w.Chart.defaults.color === '#98a6bf' &&
    corridaOscura.w.Chart.defaults.borderColor === '#2f3d55',
    corridaOscura.w.Chart.defaults.color + ' / ' + corridaOscura.w.Chart.defaults.borderColor);
  chk('B1.4 el doughnut de severidad usa los tokens (no una lista fija)',
    !!sevOscura && sevOscura.config.data.datasets[0].backgroundColor.indexOf('#e56a76') !== -1,
    sevOscura ? sevOscura.config.data.datasets[0].backgroundColor.join(',') : '');
  chk('B1.5 ninguna serie se queda con el color escrito a mano',
    !!porAnioOscuro && porAnioOscuro.config.data.datasets[0].backgroundColor !== '#2057b8');

  /* --- B3: el umbral de la gráfica mensual es relativo --- */
  const mensual = chartDe(corrida, 'kChartMensual');
  const coloresMes = mensual ? mensual.config.data.datasets[0].backgroundColor : [];
  const nRojos = coloresMes.filter(function (c) { return c === '#da5563'; }).length;
  const nAmbar = coloresMes.filter(function (c) { return c === '#e7a224'; }).length;
  chk('B3.1 la gráfica mensual RESALTA los meses por encima del promedio',
    nRojos > 0 && nAmbar > 0, 'rojos=' + nRojos + ' ambar=' + nAmbar);
  chk('B3.2 no todas las barras quedan del mismo color (umbrales absolutos)',
    new Set(coloresMes).size > 1, coloresMes.join(','));
  const nota = (doc.getElementById('kChartMensualNote') || {}).textContent || '';
  chk('B3.3 la gráfica explica qué significa el resaltado',
    nota.indexOf('1,5× el promedio') !== -1, nota);

  /* --- B4: el panel de alertas --- */
  const htmlAlertas = doc.getElementById('kAlertList').innerHTML;
  chk('B4.1 el panel de alertas NO usa emojis como sistema de iconos',
    htmlAlertas.indexOf('\u{1F534}') === -1 && htmlAlertas.indexOf('\u{1F7E0}') === -1 &&
    htmlAlertas.indexOf('\u{1F7E1}') === -1 && htmlAlertas.indexOf('\u{1F535}') === -1);
  chk('B4.2 el panel de alertas usa iconos SVG',
    htmlAlertas.indexOf('<svg') !== -1);
  chk('B4.3 el panel tiene TRES niveles (paleta canónica), no cuatro',
    css.indexOf('.kair-s323-alert-orange') === -1 &&
    doc.querySelectorAll('#kAlertList .kair-s323-alert-red').length >= 0 &&
    doc.querySelectorAll('#kAlertList .kair-s323-alert-yellow').length >= 0 &&
    doc.querySelectorAll('#kAlertList .kair-s323-alert-blue').length >= 0);
  chk('B4.4 no queda el naranja fuera de la paleta',
    css.indexOf('#e08a2e') === -1);

  /* --- B5: la estructura de las cards --- */
  const cardsAnidadas = doc.querySelectorAll('.kair-s323-card .kair-s323-card').length;
  chk('B5.1 no hay cards anidadas en el tablero', cardsAnidadas === 0, 'anidadas: ' + cardsAnidadas);
  chk('B5.2 la KPI nueva NO usa barra de acento (el tono lo pone el chip)',
    css.indexOf('k-kpi-accent-bar') === -1);
  chk('B5.3 la card v2 NO tiene barra de acento lateral',
    !/\.kair-s323-metric\s*\{[^}]*border-left/.test(css.replace(/\n/g, ' ')) &&
    !/\.kair-s323-card\s*\{[^}]*border-left/.test(css.replace(/\n/g, ' ')));
  chk('B5.4 el filtro del tablero se llama "Evento" (como la columna de la tabla)',
    html.indexOf('>Evento</label>') !== -1 && html.indexOf('<label>Tipo Evento</label>') === -1);
  chk('B5.5 los índices SG-SST muestran la base (no solo el número)',
    doc.querySelectorAll('#kSgsstBaseText').length === 1 && baseTexto.length > 40);

  /* --- C. El código sigue siendo coherente --- */
  chk('C1. el JS compila (node --check)',
    (function () {
      try {
        require('child_process').execSync('node --check "' + F_JS + '"', { stdio: 'pipe' });
        return true;
      } catch (e) { return false; }
    })());
  chk('C2. el JS no escribe colores a mano en las series',
    (function () {
      const m = js.match(/backgroundColor: '#[0-9a-f]{6}'/gi);
      return !m;
    })());
  chk('C3. el CSS usa el selector de dark mode correcto',
    css.indexOf('[data-theme^="dark"]') !== -1 &&
    !/\.kair-s323[^{]*\[data-theme="dark"\]/.test(css));
  chk('C4. el módulo no tiene emojis (el sistema de iconos es SVG)',
    !/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(js.replace(/[\u{1F4E6}-\u{1F4FF}]/gu, '')));

  /* ═══════════ MORDIDAS: el test tiene que VER estas mutaciones ═══════════ */
  /* Cada mordida mete una mutación en el código: si el resultado NO cambia,
     es que el test no está midiendo lo que dice medir. */
  async function mordida(nombre, srcMutado, que, opciones) {
    const c = correrModulo(srcMutado, opciones);
    await esperar(60);
    await abrirTablero(c);
    const detectada = que(c);
    chk('MORDIDA · ' + nombre, detectada, 'la mutación NO se detectó');
  }

  await mordida('M1 la severidad vuelve al índice 10 (estado)',
    js.split('countBy(data, 9)').join('countBy(data, 10)'),
    function (c) {
      const s = chartDe(c, 'kChartSeveridad');
      return !!(s && s.config.data.labels.indexOf('Cerrado') !== -1);
    });

  await mordida('M2 la tasa por mes vuelve a contar meses por nombre',
    js.split('new Set(data.map(r => String(r[0]) + \'-\' + String(r[2])))').join('new Set(data.map(r => r[2]))'),
    function (c) {
      const v = c.w.document.querySelectorAll('#kKpiGrid .kair-s323-metric__value')[6];
      return !!(v && v.textContent.trim() === TASA_MALA);
    });

  await mordida('M3 las series vuelven al color escrito a mano',
    js.split('backgroundColor: pal.primary, borderRadius: 6').join('backgroundColor: \'#2057b8\', borderRadius: 6'),
    function (c) {
      const s = chartDe(c, 'kChartByYear');
      return !!(s && s.config.data.datasets[0].backgroundColor === '#2057b8');
    },
    { tokens: TOKENS_OSCUROS });

  await mordida('M4 la base vuelve a 1.000 H-H/año',
    js.split('base.trabajadores * base.horasPorTrabajador * numYears').join('base.trabajadores * 1000 * numYears'),
    function (c) {
      const v = c.w.document.querySelectorAll('#kSgsstGrid .kair-s323-metric__value')[0];
      return !!(v && v.textContent.trim() === IFA_BASE_VIEJA);
    });

  await mordida('M5 los años vuelven al orden por cantidad',
    js.split('countBy(data, 0).sort((a, b) => a[0] - b[0])').join('countBy(data, 0)'),
    function (c) {
      const t = Array.prototype.map.call(
        c.w.document.querySelectorAll('#kAlertList .k-alert-title'),
        function (el) { return el.textContent.trim(); }
      ).filter(function (x) { return x.indexOf('Aumento significativo') === 0; });
      return t.length !== 2;
    });

  /* ═══════════ FIN ═══════════ */
  correr();
})().catch(function (e) {
  console.error('ERROR EN EL TEST:', e && e.stack ? e.stack : e);
  process.exit(1);
});
