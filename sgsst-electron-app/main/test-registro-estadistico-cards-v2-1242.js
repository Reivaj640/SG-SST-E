/* 📦1242 — Las cards y las gráficas del Tablero Estadístico con el lenguaje
 * de Gestión Humana (cards v2): card dentro de card, chip y curva en las KPI,
 * los tres índices SG-SST como metric cards, los donuts con la leyenda al
 * lado y los encabezados de card con bajada y su icono en un cuadro de tono.
 *
 * Qué verifica:
 *   A. LAS CARDS v2: la KPI es una card EXTERNA con la INTERNA dentro, trae
 *      chip (el tono lo pone el dato) y curva en SVG nativo (sin imágenes).
 *   B. LOS ÍNDICES SG-SST: los tres son metric cards y su estado va en el chip.
 *   C. LAS GRÁFICAS: los donuts llevan la leyenda AL LADO (con los MISMOS
 *      colores que la figura) y las barras usan los tokens del tema.
 *   D. LA ESTRUCTURA: card plana (sin sombra), encabezado con bajada e icono,
 *      sin barra de acento lateral y sin cards anidadas.
 *   E. MORDIDAS: cinco mutaciones del código que este test tiene que DETECTAR
 *      (si el test no las ve, no está probando nada).
 *
 * Se corre con: node main/test-registro-estadistico-cards-v2-1242.js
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

/* 📦 1244 — Los datos de prueba salen del FIXTURE (inventados): el
 * módulo del 3.2.3 ya no lleva datos dentro. */
const DATOS = require(path.join(ROOT, 'tests', 'registro-estadistico', 'fixtures', 'datos-demo-3-2-3.js'));

const html = fs.readFileSync(F_HTML, 'utf8');
const js = fs.readFileSync(F_JS, 'utf8');
const css = fs.readFileSync(F_CSS, 'utf8');
const cssPlano = css.replace(/\n/g, ' ');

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

  // 📦 1244 — Los datos llegan por la API (como el Excel de verdad).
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

function textoDe(el) { return (el && el.textContent ? el.textContent : '').trim(); }

(async function main() {
  const corrida = correrModulo(js);
  await esperar(60);
  await abrirTablero(corrida);
  const doc = corrida.w.document;

  /* ═══════════ A. LAS CARDS v2 DE LAS KPI ═══════════ */
  const metric = doc.querySelectorAll('#kKpiGrid .kair-s323-metric');
  chk('A1.1 las ocho KPI son metric cards', metric.length === 8, 'metric: ' + metric.length);
  chk('A1.2 cada metric card tiene la card INTERNA dentro',
    doc.querySelectorAll('#kKpiGrid .kair-s323-metric > .kair-s323-metric__inner').length === 8);
  chk('A1.3 cada KPI trae rotulo, cifra, chip y bajada',
    doc.querySelectorAll('#kKpiGrid .kair-s323-metric__label').length === 8 &&
    doc.querySelectorAll('#kKpiGrid .kair-s323-metric__value').length === 8 &&
    doc.querySelectorAll('#kKpiGrid .kair-s323-metric__chip').length === 8 &&
    doc.querySelectorAll('#kKpiGrid .kair-s323-metric__sub').length === 8);
  chk('A1.4 el chip dice algo (no esta vacio)',
    Array.prototype.every.call(doc.querySelectorAll('#kKpiGrid .kair-s323-metric__chip'), function (el) {
      return textoDe(el).length > 0;
    }));
  chk('A1.5 cada KPI trae la curva en SVG nativo (sin imagenes)',
    doc.querySelectorAll('#kKpiGrid .kair-s323-metric__spark__svg').length === 8 &&
    doc.querySelectorAll('#kKpiGrid img').length === 0);
  chk('A1.6 la curva tiene el viewBox del modulo (200 x 34)',
    Array.prototype.every.call(doc.querySelectorAll('#kKpiGrid .kair-s323-metric__spark__svg'), function (el) {
      return el.getAttribute('viewBox') === '0 0 200 34';
    }));
  chk('A1.7 el tono lo pone el DATO (la metric trae un tono, no la tarjeta)',
    doc.querySelectorAll('#kKpiGrid .kair-s323-metric--primary').length > 0 &&
    Array.prototype.every.call(metric, function (el) {
      return /kair-s323-metric--/.test(el.className);
    }));

  /* ═══════════ B. LOS ÍNDICES SG-SST ═══════════ */
  chk('A1.8 la curva tiene su PROPIO tono (el del chip lo pone el dato)',
    doc.querySelectorAll('#kKpiGrid .kair-s323-metric--curva-primary, #kKpiGrid .kair-s323-metric--curva-info, ' +
      '#kKpiGrid .kair-s323-metric--curva-purple, #kKpiGrid .kair-s323-metric--curva-danger, ' +
      '#kKpiGrid .kair-s323-metric--curva-success, #kKpiGrid .kair-s323-metric--curva-warning, ' +
      '#kKpiGrid .kair-s323-metric--curva-slate').length === 8 &&
    /\.kair-s323-metric--curva-primary \{[^}]*--k-m-curva: var\(--k-primary\);/.test(cssPlano) &&
    !/\.kair-s323-metric--primary \.kair-s323-metric__spark \{/.test(cssPlano));

  chk('B1.1 los tres indices son metric cards',
    doc.querySelectorAll('#kSgsstGrid .kair-s323-metric').length === 3);
  chk('B1.2 cada indice trae el estado en el chip',
    doc.querySelectorAll('#kSgsstGrid .kair-s323-metric__chip').length === 3 &&
    Array.prototype.every.call(doc.querySelectorAll('#kSgsstGrid .kair-s323-metric__chip'), function (el) {
      return /Aceptable|Moderado|Cr\u00edtico|Sin base/.test(textoDe(el));
    }));
  chk('B1.3 cada indice trae la formula debajo (que se calcula y con que base)',
    Array.prototype.every.call(doc.querySelectorAll('#kSgsstGrid .kair-s323-metric__sub'), function (el) {
      return textoDe(el).length > 10;
    }));
  chk('B1.4 el estado del indice define el TONO de la card',
    doc.querySelectorAll('#kSgsstGrid .kair-s323-metric--success, #kSgsstGrid .kair-s323-metric--warning, ' +
      '#kSgsstGrid .kair-s323-metric--danger, #kSgsstGrid .kair-s323-metric--slate').length === 3);

  /* ═══════════ C. LAS GRÁFICAS ═══════════ */
  const sev = chartDe(corrida, 'kChartSeveridad');
  const les = chartDe(corrida, 'kChartTipoLesion');
  const leyendaSev = doc.querySelectorAll('#kChartSeveridadLegend li');
  const leyendaLes = doc.querySelectorAll('#kChartTipoLesionLegend li');
  chk('C1.1 el donut de severidad lleva leyenda AL LADO (una fila por categoria)',
    leyendaSev.length > 0 && sev && leyendaSev.length === sev.config.data.labels.length,
    'leyenda: ' + leyendaSev.length + ' vs ' + (sev ? sev.config.data.labels.length : 0));
  chk('C1.2 la leyenda trae el nombre y el valor',
    leyendaSev.length > 0 &&
    textoDe(leyendaSev[0].querySelector('.k-legend-name')).length > 0 &&
    textoDe(leyendaSev[0].querySelector('.k-legend-value')).length > 0);
  chk('C1.3 la leyenda usa los MISMOS colores que la figura',
    leyendaSev.length > 0 && sev &&
    (leyendaSev[0].querySelector('.k-swatch').getAttribute('style') || '').indexOf(
      sev.config.data.datasets[0].backgroundColor[0]) !== -1);
  chk('C1.4 los donuts NO usan la leyenda de Chart.js (la de al lado la reemplaza)',
    !!sev && !!les &&
    sev.config.options.plugins.legend.display === false &&
    les.config.options.plugins.legend.display === false);
  chk('C1.5 el donut de lesion tambien lleva la leyenda al lado',
    leyendaLes.length > 0 && les && leyendaLes.length === les.config.data.labels.length);
  chk('C1.6 las barras NO usan leyenda de Chart.js',
    chartDe(corrida, 'kChartByYear').config.options.plugins.legend.display === false);
  chk('C1.7 las barras usan la rejilla y los ejes del tema',
    chartDe(corrida, 'kChartByYear').config.options.scales.x.grid.display === false &&
    typeof chartDe(corrida, 'kChartByYear').config.options.scales.y.grid.color === 'string' &&
    chartDe(corrida, 'kChartByYear').config.options.scales.y.grid.color.length > 0 &&
    typeof chartDe(corrida, 'kChartByYear').config.options.scales.y.ticks.color === 'string' &&
    chartDe(corrida, 'kChartByYear').config.options.scales.y.ticks.color.length > 0);
  chk('C1.8 las barras salen con las puntas redondeadas',
    chartDe(corrida, 'kChartByYear').config.data.datasets[0].borderRadius >= 4 &&
    chartDe(corrida, 'kChartByYear').config.data.datasets[0].borderSkipped === false);

  const corridaOscura = correrModulo(js, { tokens: TOKENS_OSCUROS });
  await esperar(60);
  await abrirTablero(corridaOscura);
  const sevOscura = chartDe(corridaOscura, 'kChartSeveridad');
  const swOscuro = corridaOscura.w.document.querySelector('#kChartSeveridadLegend .k-swatch');
  chk('C1.9 en tema oscuro la leyenda usa los colores oscuros de la figura',
    !!swOscuro && !!sevOscura &&
    (swOscuro.getAttribute('style') || '').indexOf(
      sevOscura.config.data.datasets[0].backgroundColor[0]) !== -1,
    swOscuro ? swOscuro.getAttribute('style') : 'sin swatch');

  /* ═══════════ D. LA ESTRUCTURA DE LAS CARDS ═══════════ */
  chk('C1.10 el grafico tiene alto FIJO y el canvas no infla la columna',
    /\.kair-s323-chart-container \{[^}]*height: 260px;/.test(cssPlano) &&
    /\.kair-s323-chart-container canvas \{[^}]*position: absolute;/.test(cssPlano) &&
    /\.kair-s323-charts-grid > \*,/.test(cssPlano));

  const cardNormal = (cssPlano.match(/\.kair-s323-card \{[^}]*\}/) || [''])[0];
  chk('D1.1 la card del tablero es PLANA (borde, sin sombra)',
    cardNormal.indexOf('box-shadow') === -1 &&
    cardNormal.indexOf('border: 1px solid var(--k-border)') !== -1,
    cardNormal.slice(0, 90));
  chk('D1.2 el encabezado tiene bajada (titulo + texto de apoyo)',
    doc.querySelectorAll('.kair-s323-card-head-text h3').length >= 12 &&
    doc.querySelectorAll('.kair-s323-card-head-text p').length >= 12);
  chk('D1.3 el encabezado lleva su icono en un cuadro de tono',
    doc.querySelectorAll('.kair-s323-card-icon svg').length >= 12 &&
    doc.querySelectorAll('.kair-s323-card-icon--primary, .kair-s323-card-icon--warning, ' +
      '.kair-s323-card-icon--danger, .kair-s323-card-icon--info, .kair-s323-card-icon--success, ' +
      '.kair-s323-card-icon--purple').length >= 4);
  chk('D1.4 ninguna card tiene barra de acento lateral',
    !/border-left:\s*[34]px/.test(html) &&
    !/\.kair-s323-card\s*\{[^}]*border-left/.test(cssPlano) &&
    !/\.kair-s323-metric\s*\{[^}]*border-left/.test(cssPlano));
  chk('D1.5 no hay cards anidadas de seccion',
    doc.querySelectorAll('.kair-s323-card .kair-s323-card').length === 0);
  chk('D1.6 la KPI nueva NO usa la barra de acento de antes',
    css.indexOf('k-kpi-accent-bar') === -1);
  chk('D1.7 la base de los indices SG-SST sigue a la vista (emergente, no fija)',
    doc.querySelectorAll('#kSgsstBaseText').length === 1 &&
    doc.querySelectorAll('#kSgsstBaseEditor').length === 1 &&
    !doc.getElementById('kSgsstBaseEditor').classList.contains('is-open'));

  /* ═══════════ E. MORDIDAS ═══════════ */
  async function mordida(nombre, srcMutado, que) {
    const c = correrModulo(srcMutado);
    await esperar(60);
    await abrirTablero(c);
    const detectada = que(c);
    chk('MORDIDA · ' + nombre, detectada, detectada ? 'la mutacion se detecto' : 'la mutacion NO se detecto');
  }

  await mordida('M1 la leyenda del donut se queda vacia',
    js.split("_pintarLeyenda('kChartSeveridadLegend'").join("_pintarLeyenda('kChartSeveridadLegendVacia'"),
    function (c) {
      return c.w.document.querySelectorAll('#kChartSeveridadLegend li').length === 0;
    });

  await mordida('M2 el chip de la card v2 desaparece',
    js.split('kair-s323-metric__chip').join('kair-s323-metric__chipX'),
    function (c) {
      return c.w.document.querySelectorAll('#kKpiGrid .kair-s323-metric__chip').length === 0;
    });

  await mordida('M3 la card v2 pierde la card interna',
    js.split('kair-s323-metric__inner').join('kair-s323-metric__innerX'),
    function (c) {
      return c.w.document.querySelectorAll('#kKpiGrid .kair-s323-metric > .kair-s323-metric__inner').length === 0;
    });

  await mordida('M4 la curva de la KPI se borra',
    js.split('_spark(k.serie, k.id)').join("''"),
    function (c) {
      return c.w.document.querySelectorAll('#kKpiGrid .kair-s323-metric__spark__svg').length === 0;
    });

  await mordida('M5 el donut vuelve a la leyenda de Chart.js',
    js.split('plugins: { legend: { display: false } }').join('plugins: { legend: { display: true } }'),
    function (c) {
      const s = chartDe(c, 'kChartSeveridad');
      return !!(s && s.config.options.plugins.legend.display === true);
    });

  /* ═══════════ FIN ═══════════ */
  correr();
})().catch(function (e) {
  console.error('ERROR EN EL TEST:', e && e.stack ? e.stack : e);
  process.exit(1);
});
