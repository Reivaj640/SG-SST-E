// main/test-inspecciones-1201.js
// 📦1201 · INSPECCIONES SISTEMÁTICAS: la alineación visual del módulo al
// design system (los mismos tokens, el mismo header, los mismos bloques con
// marco, los mismos botones, las tablas blindadas y el foco visible que
// Capacitaciones, Plan de Trabajo y Presupuesto).
//
// -- Por que este test existe --
// El owner revisó el módulo 4.2.4 y dijo la verdad: "no lo tenemos y no está
// alineado". La revisión encontró que el módulo se había fabrication su propio
// sistema visual en vez de usar el del shell:
//
//   · REDEFINÍA los tokens CANÓNICOS del shell (--kair-card, --kair-text,
//     --kair-shadow-card, --kair-transition): en oscuro la tarjeta del módulo
//     era #2d3748 y la del resto de la app #384151. DOS superficies oscuras
//     distintas en la misma aplicación.
//   · Su CSS era GLOBAL: unas 190 reglas sin scope, que `index.html` carga
//     DESPUÉS de styles.css y de las hojas compartidas, así que pisaba a otros
//     módulos (por ejemplo el diálogo de confirmación de toda la app, que usa
//     `.kair-input`).
//   · NO tenía las piezas que sí tienen los otros tres: cero `.kair-block`
//     (el bloque con marco), tabla sin blindar, foco casi inexistente, el
//     header con la anatomía vieja (v6 con fondo de tarjeta) y el CSS
//     cargado DOS veces (el segundo sin sello).
//
// Este test mira el CSS REAL (parseándolo), monta el renderer REAL en jsdom
// y además incluye las MORDIDAS: se revierte cada arreglo y se comprueba que
// el test se CAE. Un test que no se cae no está probando nada.
//
// 📦1202bis · También cuenta la profundidad de llaves del CSS: con una
// llave de mas el navegador descarta la regla que viene despues (el parser de
// reglas no lo ve) y el modulo se queda sin estilos sin que nada lo note.
//
// Uso: node main/test-inspecciones-1201.js

'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');
const MOD = 'modules/gestion-peligros/inspecciones/';

const ORIGINAL = {
  css: leer(MOD + 'inspeccion.css'),
  templates: leer(MOD + 'inspeccion-templates.js'),
  component: leer(MOD + 'inspeccion-component.js'),
  types: leer(MOD + 'inspeccion-types.js'),
  store: leer(MOD + 'inspeccion-store.js'),
  api: leer(MOD + 'inspeccion-api.js'),
  hub: leer(MOD + 'views/inspeccion-hub.js'),
  dash: leer(MOD + 'views/inspeccion-dashboard.js'),
  hist: leer(MOD + 'views/inspeccion-historial.js'),
  det: leer(MOD + 'views/inspeccion-detalle.js'),
  fBot: leer(MOD + 'views/inspeccion-form-botiquin.js'),
  fExt: leer(MOD + 'views/inspeccion-form-extintores.js'),
  fIns: leer(MOD + 'views/inspeccion-form-instalaciones.js'),
  fEme: leer(MOD + 'views/inspeccion-form-emergencia.js'),
  html: leer('index.html')
};

let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }

/* ── Mutar sin String.replace con $ (trampa del PROMPT.md) ─────────────── */
function mutar(texto, antes, despues, veces) {
  const esperado = veces === undefined ? 1 : veces;
  const plano = String(texto).split('\r\n').join('\n');
  const partes = plano.split(antes);
  if (partes.length - 1 !== esperado) {
    throw new Error('la mutacion no aplico (se esperaba ' + esperado + ' y hay ' + (partes.length - 1) + '): ' + String(antes).slice(0, 70));
  }
  return partes.join(despues);
}
const dormir = ms => new Promise(r => setTimeout(r, ms));

/* ═══════════════ 1 · el CSS REAL, parseado ══════════════════════════════ */
/* Extrae las reglas hoja del CSS. La cabecera puede ocupar varias lineas. */
function reglas(css) {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const head = m[1];
    const i = head.lastIndexOf('*/');
    let sel;
    if (i !== -1) sel = head.slice(i + 2).trim();
    else sel = head.trim();
    if (!sel) continue;
    out.push({ sel: sel, cuerpo: m[2] });
  }
  return out;
}
function cuerpoDe(css, selector) {
  const rs = reglas(css);
  for (const r of rs) {
    const sels = r.sel.split(',').map(x => x.trim());
    if (sels.indexOf(selector) !== -1) return r.cuerpo;
  }
  return null;
}
function bloqueDeTokens(css) {
  const i = css.indexOf('.kair-app {');
  if (i === -1) return '';
  const j = css.indexOf('}', i);
  return css.slice(i, j + 1);
}

/* 📦1202bis · El balance de llaves del CSS. El parser de arriba (reglas())
   NO ve el desbalance: con una llave de mas el navegador descarta la regla
   que sigue y todo lo que abria despues, y el test igual daba verde.
   Aqui se cuenta la profundidad real (los comentarios se saltan). */
function balanceCss(css) {
  /* Los comentarios se sacan primero: si no, su texto se pega al selector
     y la clave del mapa no calza. */
  const limpio = css.replace(/\/\*[\s\S]*?\*\//g, ' ');
  let depth = 0, min = 0, i = 0, head = '';
  const prof = {};
  while (i < limpio.length) {
    const c = limpio[i];
    if (c === '{') {
      const sel = head.trim();
      /* Un selector puede aparecer varias veces (la regla base y la de
         un @media): importa la MENOR profundidad, la de la regla base. */
      if (sel) prof[sel] = (sel in prof) ? Math.min(prof[sel], depth) : depth;
      depth++;
      head = '';
      i++;
      continue;
    }
    if (c === '}') {
      depth--;
      if (depth < min) min = depth;
      head = '';
      i++;
      continue;
    }
    head += c;
    i++;
  }
  return { final: depth, min: min, prof: prof };
}

function revisarCss(A, ok) {
  const css = A.css;

  /* 1. Los tokens canónicos NO se redefinen en el módulo. */
  const tok = bloqueDeTokens(css);
  const canonicos = ['--kair-card', '--kair-text:', '--kair-shadow-card', '--kair-transition'];
  const redefinidos = canonicos.filter(c => tok.indexOf(c + ':') !== -1);
  ok('css: el módulo NO redefine los tokens canónicos del shell',
    redefinidos.length === 0, 'redefine=' + redefinidos.join(','));

  /* 2. Los alias apuntan a los tokens del shell. */
  ok('css: --kair-primary es alias de --kair-blue (la paleta del shell)',
    /--kair-primary:\s*var\(--kair-blue\)/.test(tok), tok.slice(0, 120));
  ok('css: --kair-font es alias de --kair-font-ui (DM Sans, no Segoe)',
    /--kair-font:\s*var\(--kair-font-ui\)/.test(tok) && tok.indexOf('Segoe') === -1, '');

  /* 3. Ninguna regla del CSS queda GLOBAL. */
  const rs = reglas(css);
  const globales = [];
  for (const r of rs) {
    r.sel.split(',').forEach(s => {
      const t = s.trim();
      if (!t || t === 'from' || t === 'to') return;   /* los @keyframes */
      if (/^\d+(\.\d+)?%$/.test(t)) return;        /* los paradas de un @keyframes */
      if (t.indexOf('.kair-app') === -1) globales.push(t);
    });
  }
  ok('css: NINGUNA regla queda global (el módulo no pisa a otros módulos)',
    globales.length === 0, globales.slice(0, 6).join(' | '));

  /* 4. El dark mode: un solo selector y sin hexes. */
  ok('css: no queda ni una regla con [data-theme="dark"] exacto',
    css.indexOf('[data-theme="dark"]') === -1, '');
  ok('css: no queda ni una regla con [data-theme="dark-legacy"]',
    css.indexOf('[data-theme="dark-legacy"]') === -1, '');

  /* 5. La tabla blindada. */
  const cuerpoTabla = cuerpoDe(css, '.kair-app .kair-table');
  ok('css: la tabla está blindada (table-layout fijo + min-width 0 + max-width 100)',
    !!cuerpoTabla && cuerpoTabla.indexOf('table-layout: fixed') !== -1 &&
    /min-width:\s*0\s*!important/.test(cuerpoTabla) && /max-width:\s*100%\s*!important/.test(cuerpoTabla),
    cuerpoTabla ? cuerpoTabla.slice(0, 160) : 'no se encontro la regla');

  /* 6. El header: transparente, con la anatomía de los homes. */
  const hdr = cuerpoDe(css, '.kair-app .kmi-header');
  ok('css: el header es transparente y sin borde inferior (v7)',
    !!hdr && /background:\s*transparent/.test(hdr) && /border-bottom:\s*none/.test(hdr),
    hdr ? hdr.replace(/\s+/g, ' ').slice(0, 140) : 'no se encontro');
  const icono = cuerpoDe(css, '.kair-app .kmi-header__icon');
  ok('css: el chip del header es 44x44 con el azul-soft del sistema',
    !!icono && /width:\s*44px/.test(icono) && icono.indexOf('var(--kair-blue-soft)') !== -1,
    icono ? icono.replace(/\s+/g, ' ').slice(0, 140) : 'no se encontro');
  const titulo = cuerpoDe(css, '.kair-app .kmi-header__title');
  ok('css: el título del header usa la tipografía display del sistema (Manrope)',
    !!titulo && titulo.indexOf('var(--kair-font-display)') !== -1,
    titulo ? titulo.replace(/\s+/g, ' ').slice(0, 120) : 'no se encontro');

  /* 7. Los botones: el módulo NO vuelve a definir los del shared. */
  ok('css: el módulo NO redefine .kair-btn-primary (manda el shared)',
    cuerpoDe(css, '.kair-app .kair-btn-primary') === null, '');
  ok('css: el módulo NO redefine .kair-btn-ghost (manda el shared)',
    cuerpoDe(css, '.kair-app .kair-btn-ghost') === null, '');

  /* 8. El foco visible. */
  const foco = cuerpoDe(css, '.kair-app *:focus-visible');
  ok('css: el anillo de foco usa el azul del sistema',
    !!foco && foco.indexOf('var(--kair-blue)') !== -1, foco ? foco.replace(/\s+/g, ' ') : 'no se encontro');
  ok('css: los inputs tienen su propia regla :focus-visible (el outline:none no mata el anillo)',
    css.indexOf('.kair-app .kair-input:focus-visible') !== -1, '');

  /* 9. El main-area con el scroll interno (flex chain). */
  const main = cuerpoDe(css, '.kair-app .kair-main');
  ok('css: el main-area tiene min-height:0 y scroll interno (flex chain del sistema)',
    !!main && /min-height:\s*0/.test(main) && /overflow-y:\s*auto/.test(main),
    main ? main.replace(/\s+/g, ' ').slice(0, 140) : 'no se encontro');

  /* 10. 📦1202 · La tarjeta de indicador: la "card dentro de card" (la
     EXTERNA suave con el pie "Ver detalle" y la INTERNA clara con rótulo,
     valor + chip, bajada y curva). */
  const v2 = cuerpoDe(css, '.kair-app .kair-metric-card--v2');
  ok('css: la tarjeta de indicador es la "card dentro de card" (externa suave + interna clara)',
    !!v2 && /display:\s*flex/.test(v2) && /flex-direction:\s*column/.test(v2) &&
    /var\(--kair-soft\)/.test(v2),
    v2 ? v2.replace(/\s+/g, ' ').slice(0, 150) : 'no se encontro');
  const inner = cuerpoDe(css, '.kair-app .kair-metric-card--v2 .kair-metric-inner');
  ok('css: la interna de la tarjeta es clara y la tarjeta trae el pie "Ver detalle"',
    !!inner && /var\(--kair-card\)/.test(inner) &&
    !!cuerpoDe(css, '.kair-app .kair-metric-foot'),
    inner ? inner.replace(/\s+/g, ' ').slice(0, 150) : 'no se encontro');
  ok('css: la tarjeta tiene chip (badge) y curva (spark)',
    !!cuerpoDe(css, '.kair-app .kair-metric-badge') &&
    !!cuerpoDe(css, '.kair-app .kair-metric-card--v2 .kair-spark'), '');

  /* 11. 📦1202 · El hero con la anatomía de los homes (Capacitaciones). */
  const hero = cuerpoDe(css, '.kair-app .kmi-hero');
  ok('css: el hero usa la anatomía del sistema (columna, sin blobs, con pie)',
    !!hero && /flex-direction:\s*column/.test(hero) &&
    !!cuerpoDe(css, '.kair-app .kmi-hero__foot') &&
    !!cuerpoDe(css, '.kair-app .kmi-hero__progress'),
    hero ? hero.replace(/\s+/g, ' ').slice(0, 150) : 'no se encontro');
  const filaHero = cuerpoDe(css, '.kair-app .kmi-metrics-row > .kmi-hero');
  const tiraEnFila = cuerpoDe(css, '.kair-app .kmi-metrics-row > .kmi-metric-strip');
  ok('css: el hero y las tarjetas comparten la MISMA grilla (el hero al doble, la tira con display: contents)',
    !!filaHero && /span 2/.test(filaHero) &&
    !!tiraEnFila && /display:\s*contents/.test(tiraEnFila) &&
    !!cuerpoDe(css, '.kair-app .kmi-metrics-row'),
    'hero=' + (filaHero || 'no') + ' tira=' + (tiraEnFila || 'no'));
  ok('css: el hero NO vuelve a pintarse con su propio gradiente (manda el azul-ink del shared)',
    css.indexOf('kair-hero-card--program') === -1 &&
    css.indexOf('linear-gradient') === -1, '');

  /* 12. 📦1202bis · El CSS tiene que estar BIEN ARMADO: una llave de mas deja
     al parser del navegador en estado invalido y descarta la regla que sigue
     (asi se perdio el padding del hero). El parser de reglas de arriba no lo
     ve: hace falta contar la profundidad. */
  const bal = balanceCss(css);
  ok('css: las llaves estan balanceadas (nada de llaves huerfanas)',
    bal.final === 0 && bal.min === 0,
    'profundidad final=' + bal.final + ' minima=' + bal.min);
  const claves = ['.kair-app .kmi-hero', '.kair-app .kmi-metrics-row',
    '.kair-app .kmi-metric-strip', '.kair-app .kair-metric-card--v2'];
  const anidadas = claves.filter(x => bal.prof[x] !== 0);
  ok('css: las reglas clave del hub estan en el nivel superior (no dentro de un bloque roto)',
    anidadas.length === 0,
    'mal=' + anidadas.join(',') + ' prof=' +
    claves.map(x => x + ':' + bal.prof[x]).join(' '));
}

/* ═══════════════ 2 · el COMPONENTE (código real) ════════════════════════ */
function revisarComponent(A, ok) {
  const c = A.component;
  ok('componente: el CSS se busca POR RUTA (si no, se cargaba dos veces)',
    c.indexOf('link[href*="inspecciones/inspeccion.css"]') !== -1, '');
  ok('componente: el contenedor tiene la cadena de flex del sistema (min-height:0)',
    /wrap\.style\.cssText = "height:100%;display:flex;flex-direction:column;min-height:0;"/.test(c), '');
}

/* ═══════════════ 3 · el RENDERER real (jsdom) ══════════════════════════ */
async function revisarRenderer(A, ok) {
  if (!JSDOM) { ok('renderer: jsdom esta disponible', false, 'jsdom no se pudo cargar'); return; }
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root"></div></body></html>',
    { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;

  w.eval(A.types);
  w.eval(A.store);
  w.eval(A.api);
  w.eval(A.templates);
  w.eval(A.hub);
  w.eval(A.dash);
  w.eval(A.hist);
  w.eval(A.det);
  w.eval(A.fBot);
  w.eval(A.fExt);
  w.eval(A.fIns);
  w.eval(A.fEme);

  /* ── datos de prueba ── */
  const insp = {
    id: 'i1', type: 'botiquin', code: 'GI-FO-031', title: 'Inspección de Botiquín',
    date: '2026-12-10', performedBy: 'Prueba', role: 'Coord', site: 'Sede',
    companyId: 'Demo', companyName: 'Demo', status: 'Completada', observations: 'Prueba',
    data: { items: [], checks: [], observaciones: '' }
  };
  w.localStorage.setItem('kair.company', JSON.stringify({ id: 'Demo', name: 'Demo' }));
  w.localStorage.setItem('kair.inspections', JSON.stringify([insp]));
  w.localStorage.setItem('kair.program', JSON.stringify({
    'Demo:2026': { id: 'p', year: 2026, companyId: 'Demo', generalObjective: 'Objetivo', activities: [] }
  }));
  w.KairStore.setCompany('Demo', 'Demo');

  const tpl = w.KairTemplates;

  /* ── el header con la anatomía de los homes ── */
  const hdr = tpl.buildHeader({
    title: 'Inspecciones Sistemáticas',
    subtitle: 'Centro de inspecciones',
    companyName: 'Demo',
    actions: [
      { label: 'Ver Historial', variant: 'secondary', icon: tpl.icon('history', 15) },
      { label: 'Nueva Inspección', variant: 'primary', icon: tpl.icon('plus', 15) }
    ],
    tabs: [{ id: 'hub', label: 'Dashboard', active: true }, { id: 'd', label: 'Programa anual' }]
  });

  ok('header: tiene el chip de icono de 44 (como los homes)',
    !!hdr.querySelector('.kmi-header__icon'), '');
  ok('header: tiene el título y la bajada',
    !!hdr.querySelector('.kmi-header__title') && !!hdr.querySelector('.kmi-header__sub'), '');
  ok('header: tiene la píldora de estado y el contenedor de acciones',
    !!hdr.querySelector('.kmi-header__pill') && !!hdr.querySelector('.kmi-header__actions'), '');

  const crumbActual = hdr.querySelector('.kmi-header__crumb[aria-current="page"]');
  ok('header: la miga actual se marca con aria-current="page"',
    !!crumbActual, crumbActual ? crumbActual.textContent : 'no hay crumb con aria-current');

  const tabs = Array.prototype.slice.call(hdr.querySelectorAll('[role="tab"]'));
  ok('header: las pestañas declaran aria-selected',
    tabs.length === 2 && tabs[0].getAttribute('aria-selected') === 'true' &&
    tabs[1].getAttribute('aria-selected') === 'false',
    tabs.map(t => t.getAttribute('aria-selected')).join(' | '));

  const acciones = Array.prototype.slice.call(hdr.querySelectorAll('.kmi-header__actions button'));
  ok('header: las acciones usan la familia del shared (kair-btn)',
    acciones.length === 2 && acciones.every(b => b.className.indexOf('kair-btn') === 0),
    acciones.map(b => b.className).join(' | '));
  ok('header: no queda ninguna acción con la familia vieja (.k-btn)',
    acciones.every(b => b.className.indexOf('k-btn') === -1), '');

  /* ── la tira de KPIs ── */
  const tira = tpl.buildKpiStrip([
    { value: 68, label: 'Meses Cumplidos', subdata: 'Meses cerrados del programa', icon: tpl.icon('check', 20), tone: 'success' },
    { value: 18, label: 'Sin Realizar', subdata: 'Meses programados sin cerrar', icon: tpl.icon('alert', 20), tone: 'danger' }
  ]);
  ok('kpi: la tarjeta usa la anatomía del shared (.kair-metric-card)',
    !!tira.querySelector('.kair-metric-card'), '');
  ok('kpi: el rótulo, el valor y la bajada usan las clases del shared',
    !!tira.querySelector('.kair-metric-head') && !!tira.querySelector('.kair-metric-value') &&
    !!tira.querySelector('.kair-metric-desc'), '');

  /* ── el bloque con marco ── */
  const card = tpl.buildCard('Título', tpl.el('p', { textContent: 'cuerpo' }), null, 'clipboard-list');
  ok('bloque: buildCard devuelve el bloque con marco del shared',
    card.classList.contains('kair-block') && !!card.querySelector('.kair-block__head') &&
    !!card.querySelector('.kair-block__panel') && !!card.querySelector('.kair-block__title'), '');

  /* ── las vistas montadas ── */
  const root = w.document.getElementById('root');
  const ctx = { go: function () {}, backToModule: function () {} };
  w.KairViews.Hub(root, ctx);

  const rootDash = w.document.createElement('div');
  w.KairViews.Dashboard(rootDash, ctx);

  const rootHist = w.document.createElement('div');
  w.KairViews.Historial(rootHist, ctx);

  const rootDet = w.document.createElement('div');
  w.KairViews.Detalle(rootDet, { go: function () {}, inspectionId: 'i1' });

  await dormir(120);

  const vistas = [
    { nombre: 'hub', nodo: root },
    { nombre: 'programa anual', nodo: rootDash },
    { nombre: 'historial', nodo: rootHist },
    { nombre: 'detalle', nodo: rootDet }
  ];

  let sinBloque = [], conBotonViejo = [], conHex = [];
  vistas.forEach(v => {
    if (!v.nodo.querySelector('.kair-block') || !v.nodo.querySelector('.kair-block__panel')) sinBloque.push(v.nombre);
    if (v.nodo.querySelector('.k-btn') || v.nodo.querySelector('[class*="kair-header__action"]')) conBotonViejo.push(v.nombre);
    Array.prototype.slice.call(v.nodo.querySelectorAll('[style]')).forEach(n => {
      const st = n.getAttribute('style') || '';
      if (/#[0-9a-fA-F]{3,8}\b/.test(st) || /rgba?\(/.test(st)) conHex.push(v.nombre + ':' + st.slice(0, 40));
    });
  });

  ok('vistas: las cuatro usan el bloque con marco del shared',
    sinBloque.length === 0, 'sin bloque=' + sinBloque.join(', '));
  ok('vistas: no queda ninguna clase de botón vieja (.k-btn / kair-header__action)',
    conBotonViejo.length === 0, 'con boton viejo=' + conBotonViejo.join(', '));
  ok('vistas: no queda ningún hex ni rgba en el estilo en línea',
    conHex.length === 0, conHex.slice(0, 4).join(' | '));

  ok('hub: la tira de KPIs usa la anatomía del shared',
    !!root.querySelector('.kmi-metric-strip') && !!root.querySelector('.kair-metric-card'), '');
  const cardsV2 = root.querySelectorAll('.kair-metric-card--v2');
  const chipsV2 = root.querySelectorAll('.kair-metric-card--v2 .kair-metric-badge');
  ok('hub: las tarjetas son "card dentro de card" (interna + chip + curva + pie)',
    cardsV2.length === 4 &&
    !!root.querySelector('.kair-metric-card--v2 .kair-metric-inner') &&
    chipsV2.length === cardsV2.length &&
    !!root.querySelector('.kair-spark') &&
    !!root.querySelector('.kair-metric-foot'),
    'cards=' + cardsV2.length + ' chips=' + chipsV2.length);
  const filaHub = root.querySelector('.kmi-metrics-row');
  ok('hub: el hero y las cuatro tarjetas están en la MISMA fila (el hero al lado, no arriba)',
    !!filaHub && !!filaHub.querySelector('.kmi-hero') &&
    filaHub.querySelectorAll('.kair-metric-card--v2').length === 4,
    'fila=' + (filaHub ? 'si' : 'no') +
    ' cards=' + (filaHub ? filaHub.querySelectorAll('.kair-metric-card--v2').length : 0));
  ok('hub: el hero tiene la anatomía del sistema (pie con barra y score)',
    !!root.querySelector('.kmi-hero__main') && !!root.querySelector('.kmi-hero__foot') &&
    !!root.querySelector('.kmi-hero__progress') &&
    !!root.querySelector('#insp-hero-pct') && !!root.querySelector('#insp-hero-bar'), '');
  ok('hub: el hero NO vuelve al donut propio (el score lo lleva el pie)',
    !root.querySelector('#insp-hero-donut'), '');
  ok('hub: la tabla de recientes está dentro de un wrap con la tabla blindada',
    !!root.querySelector('.kair-table-wrap .kair-table'), '');
  ok('programa: la tabla del programa conserva su clase y sus 16 columnas',
    !!rootDash.querySelector('.kair-program-table') &&
    rootDash.querySelectorAll('.kair-program-table thead th').length === 16,
    'columnas=' + rootDash.querySelectorAll('.kair-program-table thead th').length);

  /* ── los 4 formularios: la asociación label/control ── */
  const formularios = [
    { nombre: 'botiquín', vista: 'FormBotiquin' },
    { nombre: 'extintores', vista: 'FormExtintores' },
    { nombre: 'instalaciones', vista: 'FormInstalaciones' },
    { nombre: 'emergencia', vista: 'FormEmergencia' }
  ];
  let labelsSinFor = [], controlesSinId = [];
  formularios.forEach(f => {
    const r = w.document.createElement('div');
    w.KairViews[f.vista](r, { go: function () {}, mode: 'nueva' });
    const labels = Array.prototype.slice.call(r.querySelectorAll('label'));
    labels.forEach(l => {
      if (!l.getAttribute('for')) labelsSinFor.push(f.nombre);
      else if (!r.querySelector('#' + l.getAttribute('for'))) labelsSinFor.push(f.nombre + '->' + l.getAttribute('for'));
    });
    Array.prototype.slice.call(r.querySelectorAll('input, select, textarea')).forEach(c => {
      if (!c.getAttribute('id')) controlesSinId.push(f.nombre + ':' + (c.getAttribute('aria-label') || c.tagName));
    });
  });
  ok('formularios: cada <label> tiene su `for` y el control existe',
    labelsSinFor.length === 0, 'labels sin for=' + labelsSinFor.slice(0, 5).join(', '));
  ok('formularios: cada control tiene `id` (para que se le pueda apuntar)',
    controlesSinId.length === 0, 'controles sin id=' + controlesSinId.slice(0, 5).join(', '));
}

/* ═══════════════ 4 · los SELLOS ════════════════════════════════════════ */
function revisarSellos(A, ok) {
  const h = A.html;
  const archivos = [
    'inspeccion.css', 'inspeccion-templates.js', 'inspeccion-component.js',
    'views/inspeccion-hub.js', 'views/inspeccion-dashboard.js', 'views/inspeccion-historial.js',
    'views/inspeccion-detalle.js', 'views/inspeccion-form-botiquin.js',
    'views/inspeccion-form-extintores.js', 'views/inspeccion-form-instalaciones.js',
    'views/inspeccion-form-emergencia.js'
  ];
  const viejos = archivos.filter(a => {
    const re = new RegExp(a.replace(/\//g, '\\/') + '\\?v=([0-9A-Za-z._-]+)');
    const m = h.match(re);
    return !m || m[1].indexOf('1202') === -1;
  });
  ok('sellos: los 11 archivos que cambiaron llevan el sello de la ronda',
    viejos.length === 0, 'con sello viejo=' + viejos.join(', '));
}

/* ═══════════════ 5 · evaluar ═══════════════════════════════════════════ */
async function evaluar(A) {
  const rojos = [];
  let total = 0;
  const ok = (msg, cond, detalle) => {
    total++;
    if (!cond) rojos.push(msg + (detalle ? '  [' + detalle + ']' : ''));
  };
  try {
    revisarCss(A, ok);
    revisarComponent(A, ok);
    await revisarRenderer(A, ok);
    revisarSellos(A, ok);
  } catch (e) {
    rojos.push('EXCEPCION: ' + (e && e.message ? e.message : String(e)));
  }
  return { total: total, rojos: rojos };
}

/* ═══════════════ 6 · las MORDIDAS ══════════════════════════════════════ */
function construirMordidas() {
  return [
    {
      nombre: 'el CSS vuelve a redefinir el token --kair-card (dos oscuros distintos)',
      muta: A => { A.css = mutar(A.css, '--kair-app-bg: var(--kair-canvas);', '--kair-card: #ffffff;\n  --kair-app-bg: var(--kair-canvas);'); }
    },
    {
      nombre: 'una regla del CSS vuelve a ser global (pisa a otros módulos)',
      muta: A => { A.css = mutar(A.css, '.kair-app .kair-empty {', '.kair-empty {'); }
    },
    {
      nombre: 'vuelve el selector oscuro exacto [data-theme="dark"]',
      muta: A => { A.css = mutar(A.css, '.kair-app .kmi-tone-ico--danger {', '[data-theme="dark"] .kair-app .kmi-tone-ico--danger {'); }
    },
    {
      nombre: 'la tabla vuelve a no estar blindada (se sale del panel)',
      muta: A => { A.css = mutar(A.css, '  table-layout: fixed;\n  border-collapse: separate;', '  border-collapse: separate;'); }
    },
    {
      nombre: 'el header vuelve a tener fondo de tarjeta (v6, no v7)',
      muta: A => { A.css = mutar(A.css, '.kair-app .kmi-header {\n  flex-shrink: 0;\n  width: 100%;\n  background: transparent;', '.kair-app .kmi-header {\n  flex-shrink: 0;\n  width: 100%;\n  background: var(--kair-card);'); }
    },
    {
      nombre: 'el módulo vuelve a definir los botones del shared por su cuenta',
      muta: A => { A.css = mutar(A.css, '.kair-app .kmi-btn--sm {', '.kair-app .kair-btn-primary { background: var(--kair-primary); color: #fff; }\n.kair-app .kmi-btn--sm {'); }
    },
    {
      nombre: 'el anillo de foco vuelve a usar el color viejo del módulo',
      muta: A => { A.css = mutar(A.css, '.kair-app *:focus-visible {\n  outline: 2px solid var(--kair-blue);\n  outline-offset: 2px;\n}', '.kair-app *:focus-visible {\n  outline: 2px solid var(--kair-primary);\n  outline-offset: 1px;\n}'); }
    },
    {
      nombre: 'el header vuelve a la anatomía vieja (sin chip de icono)',
      muta: A => { A.templates = mutar(A.templates, 'className: "kmi-header__icon"', 'className: "kmi-header__chip"'); }
    },
    {
      nombre: 'la miga actual vuelve a no marcar aria-current',
      muta: A => { A.templates = mutar(A.templates, '"aria-current": current ? "page" : null', '"aria-current": null'); }
    },
    {
      nombre: 'las pestañas vuelven a no declarar aria-selected',
      muta: A => { A.templates = mutar(A.templates, '"aria-selected": t.active ? "true" : "false",', ''); }
    },
    {
      nombre: 'las acciones del header vuelven a la familia vieja (.k-btn)',
      muta: A => { A.templates = mutar(A.templates, 'className: "kair-btn " + (BTN_VARIANT[a.variant] || "kair-btn-primary") + " kmi-btn--sm"', 'className: "k-btn k-btn-primary k-btn-sm"'); }
    },
    {
      nombre: 'la tira de KPIs vuelve a la anatomía vieja (.kair-kpi-item)',
      muta: A => { A.templates = mutar(A.templates, 'className: "kair-metric-card kair-metric-card--v2 kmi-metric"', 'className: "kair-kpi-item"'); }
    },
    {
      nombre: 'un formulario vuelve a soltar el `for` de los labels',
      muta: A => { A.fBot = mutar(A.fBot, 'for: id, textContent: label', 'for: null, textContent: label'); }
    },
    {
      nombre: 'el componente vuelve a buscar el href EXACTO (el CSS se carga dos veces)',
      muta: A => { A.component = mutar(A.component, "link[href*=\"inspecciones/inspeccion.css\"]", "link[href=\"modules/gestion-peligros/inspecciones/inspeccion.css\"]"); }
    },
    {
      nombre: 'el hero vuelve a pintarse con su propio gradiente (el azul viejo)',
      muta: A => { A.css = mutar(A.css, '.kair-app .kmi-hero {', '.kair-app .kmi-hero {\n  background: linear-gradient(120deg, #14264f 0%, #1d4ed8 100%);'); }
    },
    {
      nombre: 'la tarjeta de indicador vuelve a la anatomía vieja (icono + cuerpo)',
      muta: A => { A.templates = mutar(A.templates, 'className: "kair-metric-inner"', 'className: "kmi-metric__body"'); }
    },
    {
      nombre: 'la tarjeta de indicador pierde el chip (el valor queda solo)',
      muta: A => { A.templates = mutar(A.templates, 'className: "kair-metric-badge" + (item.badgeClass ? " " + item.badgeClass : "")', 'className: "kmi-chip"'); }
    },
    {
      nombre: 'la tarjeta de indicador pierde la curva',
      muta: A => { A.templates = mutar(A.templates, 'className: "kair-spark"', 'className: "kmi-spark"'); }
    },
    {
      nombre: 'la tarjeta de indicador pierde el pie "Ver detalle"',
      muta: A => { A.templates = mutar(A.templates, 'className: "kair-metric-foot"', 'className: "kmi-foot"'); }
    },
    {
      nombre: 'el hero vuelve a quedar en su propio bloque (arriba de las tarjetas)',
      muta: A => { A.hub = mutar(A.hub,
        'var fila = tpl.el("div", { className: "kmi-metrics-row" });\n    fila.appendChild(buildHeroCard());\n    fila.appendChild(buildMetricStrip());\n    main.appendChild(fila);',
        'main.appendChild(buildHeroCard());\n    main.appendChild(buildMetricStrip());'); }
    },
    {
      nombre: 'el hero deja de ocupar el doble (las tarjetas se salen de su lado)',
      muta: A => { A.css = mutar(A.css,
        '.kair-app .kmi-metrics-row > .kmi-hero { grid-column: span 2; }',
        '.kair-app .kmi-metrics-row > .kmi-hero { grid-column: span 1; }'); }
    },
    {
      nombre: 'los sellos vuelven al de la ronda anterior',
      muta: A => { A.html = mutar(A.html, 'inspeccion.css?v=20261214-insp-1202b', 'inspeccion.css?v=20261014-tokens889-card'); }
    },
    {
      nombre: 'el CSS vuelve a tener una llave huerfana (el navegador descarta las reglas siguientes)',
      muta: A => { A.css = mutar(A.css, '.kair-app .kmi-hero {\n  margin: 0;', '}\n.kair-app .kmi-hero {\n  margin: 0;'); }
    }
  ];
}

/* ═══════════════ 7 · correr ═════════════════════════════════════════════ */
(async function () {
  console.log('=== 📦1201 · Inspecciones Sistemáticas: la alineación visual, probada ===\n');

  console.log('── 1 · los checks con el código real ──────────────────────────');
  const res = await evaluar(Object.assign({}, ORIGINAL));
  if (res.rojos.length) {
    console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el código real:');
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
    } catch (e) {
      console.log('   [FALLA] ' + m.nombre + ' → la mutacion NO aplico: ' + (e && e.message ? e.message : e));
      vacias++;
      continue;
    }
    try {
      r = await evaluar(A);
    } catch (e) {
      console.log('   [OK  ] ' + m.nombre + ' → el test reventó (cuenta como mordida)');
      mudas++;
      continue;
    }
    if (r.rojos.length > 0) {
      console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
      mudas++;
    } else {
      console.log('   [FALLA] ' + m.nombre + ' → el test NO se cayo: la mordida no muerde');
      vacias++;
    }
  }

  console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
  console.log('   ' + res.total + '/' + res.total + ' checks | ' + mordidas.length +
    ' mordidas | ' + mudas + ' muerden | ' + vacias + ' vacias');
  if (vacias > 0) {
    console.log('\n❌ hay mordidas que no muerden');
    process.exit(1);
  }

  console.log('\n✅ La alineación queda probada:');
  console.log('   · el módulo consume los tokens del shell (no pisa los canónicos)');
  console.log('   · su CSS no sale de su scope: no pisa a otros módulos');
  console.log('   · el dark mode sale de los tokens, sin selectores ni hexes propios');
  console.log('   · header, bloques, KPIs y botones son los del design system');
  console.log('   · las tablas están blindadas y el foco se ve');
  console.log('   · cada label apunta a su control y el CSS se carga una sola vez');
  process.exit(0);
})();
