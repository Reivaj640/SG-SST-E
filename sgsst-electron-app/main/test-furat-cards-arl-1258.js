// test-furat-cards-arl-1258.js
// 📦1258 — Las cards del Resumen del 3.2.1 y la card "Accidentes (año)" del
// Panel de Control salen de la ULTIMA CONSULTA a la ARL (los accidentes sin
// radicar), no de los archivos del modulo ni del Excel del 3.2.3.
//
// ── Por que este test existe ────────────────────────────────────────────────
// El owner pidio que las cards se actualizaran con el resultado de la consulta
// a la ARL. Las decisiones que se tomaron:
//   1. El numero de "Accidentes del año" y "del mes" sale SOLO de la ARL.
//   2. La card del mes queda VACIA si la ARL no reporta un evento del mes en
//      curso (no se inventa un 0 ni se muestra un evento de otro mes).
//   3. Sin consulta (o con la ultima corrida fallida) NO hay numero: se dice
//      por que, en vez de pintar un 0.
//   4. La card de accidentes del Panel lee la consulta del 3.2.1.
//
// Que comprueba, con el JS REAL ejecutado (jsdom para el visor, vm para el
// main y el renderer), nunca mirando numeros de linea:
//   A. El visor: furatFechaArl, furatResumenArl, renderFuratCards y la
//      integracion con cargarUltimaAutoSinRadicar.
//   B. main.js: leerUltimaConsultaFurat (ejecutada de verdad) y el bloque 2.6
//      que alimenta los KPIs del panel.
//   C. renderer.js: la card de accidentes del Panel y el hero.
//   D. El CSS de la card vacia y los sellos de cache-bust.
//   E. Mordidas: el test se cae cuando se rompe el comportamiento a proposito.
//
// Uso: node main/test-furat-cards-arl-1258.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');

const RAIZ = path.join(__dirname, '..');
const MOD = path.join(RAIZ, 'modules', 'gestion-salud', 'reportes-accidentes');
const VISOR = path.join(MOD, 'reportes-accidentes-viewer.js');
const CSS = path.join(MOD, 'reportes-accidentes-view.css');
const VISTA = path.join(MOD, 'reportes-accidentes-view.html');
const LOGIC = path.join(MOD, 'reportes-accidentes-logic.js');
const MAIN = path.join(RAIZ, 'main.js');
const RENDERER = path.join(RAIZ, 'renderer.js');
const INDEX = path.join(RAIZ, 'index.html');

const ORIGINAL = {
  visor: fs.readFileSync(VISOR, 'utf8'),
  css: fs.readFileSync(CSS, 'utf8'),
  vista: fs.readFileSync(VISTA, 'utf8'),
  logic: fs.readFileSync(LOGIC, 'utf8'),
  main: fs.readFileSync(MAIN, 'utf8'),
  rend: fs.readFileSync(RENDERER, 'utf8'),
  index: fs.readFileSync(INDEX, 'utf8')
};

// ── Utilidades ──────────────────────────────────────────────────────────────

/** Saca del visor las funciones y las variables de modulo que el test necesita. */
function extraer(src, funciones, variables) {
  const partes = [];
  (variables || []).forEach(function (nombre) {
    const re = new RegExp('var ' + nombre + ' = [\\s\\S]*?;[ \\t]*\\r?\\n');
    const m = re.exec(src);
    if (!m) throw new Error('no se encontro la variable ' + nombre);
    partes.push(m[0]);
  });
  funciones.forEach(function (nombre) {
    const re = new RegExp('(async )?function ' + nombre + '\\([\\s\\S]*?\\n\\}');
    const m = re.exec(src);
    if (!m) throw new Error('no se encontro la funcion ' + nombre);
    partes.push(m[0]);
  });
  return partes.join('\n');
}

const FUNCIONES_VISOR = [
  'furatFechaArl', 'furatResumenArl', 'furatSpark', '_furatTono', '_furatChip',
  '_furatSpark', 'renderFuratCards', 'cargarUltimaAutoSinRadicar'
];
const VARIABLES_VISOR = ['furatKpiState', 'FURAT_KPI_TONES', 'FURAT_MESES'];

/** El cuerpo de una funcion: balance de llaves saltando comillas. */
function cuerpoDeFuncion(codigo, nombre) {
  const i = codigo.indexOf('function ' + nombre + '(');
  if (i === -1) return '';
  let j = codigo.indexOf('{', i);
  let depth = 0, k = j, comilla = null;
  for (; k < codigo.length; k++) {
    const ch = codigo[k];
    if (comilla) {
      if (ch === '\\') { k++; continue; }
      if (ch === comilla) comilla = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { comilla = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) break; }
  }
  return codigo.slice(i, k + 1);
}

/** El codigo SIN comentarios (un check no puede encontrar la frase que lo explica). */
function sinComentarios(codigo) {
  let salida = '', estado = 'codigo', delim = '';
  for (let i = 0; i < codigo.length; i++) {
    const ch = codigo[i], sig = codigo[i + 1];
    if (estado === 'codigo') {
      if (ch === '/' && sig === '/') { estado = 'linea'; i++; continue; }
      if (ch === '/' && sig === '*') { estado = 'bloque'; i++; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { estado = 'cadena'; delim = ch; salida += ch; continue; }
      salida += ch; continue;
    }
    if (estado === 'linea') { if (ch === '\n') { estado = 'codigo'; salida += ch; } continue; }
    if (estado === 'bloque') { if (ch === '*' && sig === '/') { estado = 'codigo'; i++; } continue; }
    if (estado === 'cadena') {
      if (ch === '\\') { salida += codigo.slice(i, i + 2); i++; continue; }
      salida += ch;
      if (ch === delim) estado = 'codigo';
    }
  }
  return salida;
}

function texto(d, id) {
  const el = d.getElementById(id);
  return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : '';
}

// ── El DOM minimo de las 4 cards del Resumen ────────────────────────────────
const HTML_CARDS = [
  '<div class="furat-kpi-cards">',
  '  <article class="furat-kair-kpi furat-kair-kpi--v2" data-kpi="total">',
  '    <span id="statTotal">-</span><span id="chipTotal">-</span>',
  '    <p id="subTotal">Archivos</p><div id="sparkTotal"></div>',
  '  </article>',
  '  <article class="furat-kair-kpi furat-kair-kpi--v2" data-kpi="anio">',
  '    <span id="statCurrentYear">-</span><span id="chipYear">-</span>',
  '    <p id="subYear">Este año</p><div id="sparkYear"></div>',
  '  </article>',
  '  <article class="furat-kair-kpi furat-kair-kpi--v2" data-kpi="mes">',
  '    <span id="statCurrentMonth">-</span><span id="chipMonth">-</span>',
  '    <p id="subMonth">Este mes</p><div id="sparkMonth"></div>',
  '  </article>',
  '  <article class="furat-kair-kpi furat-kair-kpi--v2" data-kpi="carpetas">',
  '    <span id="statFolders">-</span><span id="chipFolders">-</span>',
  '    <p id="subFolders">Periodos</p><div id="sparkFolders"></div>',
  '  </article>',
  '  <span id="sinRadicarRango"></span><span id="sinRadicarHint"></span>',
  '</div>'
].join('\n');

/**
 * Monta el subconjunto del visor en jsdom. Los vecinos que NO se extraen
 * (el render de la tabla, el aviso, la empresa) se estuban: lo que se verifica
 * es el contrato de las cards, no la tabla.
 */
function montarVisor(src, opciones) {
  const o = opciones || {};
  const dom = new JSDOM(HTML_CARDS, { runScripts: 'outside-only' });
  const w = dom.window;
  const pintadas = [];
  w.callParentAPI = function (tipo) {
    if (tipo === 'furat-ultima-consulta-leer') {
      return Promise.resolve({ success: true, data: { empresa: 'Aseplus Caribe Sas', ultima: o.rica || null } });
    }
    if (tipo === 'furat-sin-radicar-ultimo') {
      return Promise.resolve({ success: true, data: { empresa: 'Aseplus Caribe Sas', ultima: o.ultima || null } });
    }
    return Promise.resolve({ success: true, data: {} });
  };
  w.getModuleParams = function () { return { companyName: 'Aseplus Caribe Sas' }; };
  w._empresaActualFurat = function () { return 'Aseplus Caribe Sas'; };
  w.renderSinRadicar = function (datos) { pintadas.push({ tabla: datos }); };
  w.mostrarAvisoSinRadicar = function (msg) { pintadas.push({ aviso: msg }); };
  w.fechaLegibleFuratAutoSinRadicar = function (f) { return String(f || ''); };
  w.guardarUltimaConsultaFuratAutoSinRadicar = function () {};
  w.eval(extraer(src, FUNCIONES_VISOR, VARIABLES_VISOR));
  return { w: w, d: w.document, pintadas: pintadas };
}

/** La card del mes VACIA: sin valor, sin chip, sin bajada, sin curva y marcada. */
function cardMesVacia(d) {
  const card = d.querySelector('[data-kpi="mes"]');
  const spark = d.getElementById('sparkMonth');
  return !!card && card.classList.contains('furat-kair-kpi--vacia') &&
    texto(d, 'statCurrentMonth') === '' && texto(d, 'chipMonth') === '' &&
    texto(d, 'subMonth') === '' && !!spark && spark.innerHTML === '';
}

function fecha(dia, mes, anio) {
  const dd = String(dia).length < 2 ? '0' + dia : String(dia);
  const mm = String(mes + 1).length < 2 ? '0' + (mes + 1) : String(mes + 1);
  return dd + '/' + mm + '/' + anio;
}

// ── A · El visor ────────────────────────────────────────────────────────────
async function checksVisor(f, ok) {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = hoy.getMonth();
  const otroMes = mes === 0 ? 1 : mes - 1;

  // A1 · La fecha de la ARL ("dd/mm/yyyy").
  const v1 = montarVisor(f.visor);
  const f1 = v1.w.furatFechaArl('19/12/2026');
  ok('A1 furatFechaArl lee dd/mm/yyyy',
    !!f1 && f1.anio === 2026 && f1.mes === 11,
    JSON.stringify(f1));
  ok('A1 furatFechaArl rechaza lo que no es una fecha legible',
    v1.w.furatFechaArl('2026-12-19') === null &&
    v1.w.furatFechaArl('') === null &&
    v1.w.furatFechaArl(null) === null &&
    v1.w.furatFechaArl('31/13/2026') === null);

  // A2 · Sin consulta: no se inventa un 0.
  v1.w.renderFuratCards();
  ok('A2 sin consulta la card del anio no inventa un 0',
    texto(v1.d, 'statCurrentYear') === '—', texto(v1.d, 'statCurrentYear'));
  ok('A2 sin consulta el chip dice por que no hay numero',
    texto(v1.d, 'chipYear') === 'Sin consultar', texto(v1.d, 'chipYear'));
  ok('A2 sin consulta la bajada lo dice',
    /Consulta la ARL/.test(texto(v1.d, 'subYear')), texto(v1.d, 'subYear'));
  ok('A2 sin consulta la card del mes queda vacia', cardMesVacia(v1.d));

  // A3 · Con consulta: 3 del anio (2 del mes en curso) y 1 del anio pasado.
  const items = [
    { numero: '1', fechaOcurrencia: fecha(3, mes, anio), identificacion: '11', tipoTrabajador: 'Dependiente' },
    { numero: '2', fechaOcurrencia: fecha(9, mes, anio), identificacion: '22', tipoTrabajador: 'Dependiente' },
    { numero: '3', fechaOcurrencia: fecha(15, otroMes, anio), identificacion: '33', tipoTrabajador: 'Independiente' },
    { numero: '4', fechaOcurrencia: fecha(20, mes, anio - 1), identificacion: '44', tipoTrabajador: 'Dependiente' }
  ];
  const v2 = montarVisor(f.visor);
  v2.w.furatKpiState.arl = { fecha: '2026-12-23T10:00:00.000Z', datos: { items: items } };
  v2.w.renderFuratCards();
  ok('A3 el numero del anio sale de la ARL (3, el del anio pasado no cuenta)',
    texto(v2.d, 'statCurrentYear') === '3', texto(v2.d, 'statCurrentYear'));
  ok('A3 el chip del anio dice cuantos sin radicar',
    texto(v2.d, 'chipYear') === '3 sin radicar', texto(v2.d, 'chipYear'));
  ok('A3 la bajada del anio dice de donde sale el dato',
    texto(v2.d, 'subYear') === anio + ' · según la ARL', texto(v2.d, 'subYear'));
  ok('A3 la curva del anio se dibuja con dato',
    /<path/.test(v2.d.getElementById('sparkYear').innerHTML));
  ok('A3 con eventos del mes la card del mes muestra el numero',
    texto(v2.d, 'statCurrentMonth') === '2' &&
    texto(v2.d, 'chipMonth') === '2 sin radicar' &&
    !v2.d.querySelector('[data-kpi="mes"]').classList.contains('furat-kair-kpi--vacia'),
    texto(v2.d, 'statCurrentMonth') + ' / ' + texto(v2.d, 'chipMonth'));

  // A4 · Con consulta pero SIN eventos del mes en curso: la card queda vacia.
  const v3 = montarVisor(f.visor);
  v3.w.furatKpiState.arl = { fecha: '2026-12-23T10:00:00.000Z', datos: { items: [items[2]] } };
  v3.w.renderFuratCards();
  ok('A4 sin eventos del mes la card del mes queda VACIA (no un 0 ni otro mes)',
    cardMesVacia(v3.d));
  ok('A4 la card del anio si muestra su numero',
    texto(v3.d, 'statCurrentYear') === '1', texto(v3.d, 'statCurrentYear'));

  // A5 · La integracion: cargarUltimaAutoSinRadicar deja las cards al dia.
  const v4 = montarVisor(f.visor, {
    rica: { estado: 'terminado', mensaje: 'Consulta completada' },
    ultima: { fecha: '2026-12-23T10:00:00.000Z', datos: { items: items } }
  });
  await v4.w.cargarUltimaAutoSinRadicar();
  ok('A5 al cargar la ultima consulta las cards se repintan con el dato de la ARL',
    texto(v4.d, 'statCurrentYear') === '3' && texto(v4.d, 'statCurrentMonth') === '2',
    texto(v4.d, 'statCurrentYear') + ' / ' + texto(v4.d, 'statCurrentMonth'));
  ok('A5 la tabla de sin radicar se pinta una sola vez',
    v4.pintadas.filter(function (p) { return p.tabla; }).length === 1);

  // A6 · La ultima corrida fallo: no se pinta la tabla vieja ni un numero.
  const v5 = montarVisor(f.visor, {
    rica: { estado: 'error', mensaje: 'La sesion de la ARL caduco.' },
    ultima: { fecha: '2026-12-20T10:00:00.000Z', datos: { items: items } }
  });
  await v5.w.cargarUltimaAutoSinRadicar();
  ok('A6 si la ultima consulta fallo, la card lo dice y no muestra un numero',
    texto(v5.d, 'statCurrentYear') === '—' &&
    texto(v5.d, 'chipYear') === 'La última consulta falló',
    texto(v5.d, 'statCurrentYear') + ' / ' + texto(v5.d, 'chipYear'));
  ok('A6 si la ultima consulta fallo, no se pinta la tabla vieja',
    v5.pintadas.filter(function (p) { return p.tabla; }).length === 0 &&
    v5.pintadas.filter(function (p) { return p.aviso; }).length === 1);

  // A7 · Sin nada guardado: las cards lo dicen.
  const v6 = montarVisor(f.visor, {});
  await v6.w.cargarUltimaAutoSinRadicar();
  ok('A7 sin consulta guardada la card del anio queda en "—" y la del mes vacia',
    texto(v6.d, 'statCurrentYear') === '—' && cardMesVacia(v6.d));
}

// ── B · main.js ─────────────────────────────────────────────────────────────
function checksMain(f, ok) {
  // B1 · leerUltimaConsultaFurat, ejecutada de verdad.
  const fnLeer = cuerpoDeFuncion(f.main, 'leerUltimaConsultaFurat');
  ok('B1 main.js tiene leerUltimaConsultaFurat', fnLeer.length > 0);
  const archivos = {};
  const caja = {
    path: {
      join: function () { return Array.prototype.slice.call(arguments).join('/'); },
      dirname: function (p) { return String(p).replace(/\/[^/]*$/, ''); }
    },
    fs: {
      existsSync: function (a) { return Object.prototype.hasOwnProperty.call(archivos, a); },
      readFileSync: function (a) { return archivos[a]; }
    },
    configPath: '/datos/config.json',
    JSON: JSON, Object: Object, String: String
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(fnLeer, caja);
  const pedir = function (empresa) {
    return vm.runInContext('leerUltimaConsultaFurat(' + JSON.stringify(empresa) + ')', caja);
  };
  ok('B1 sin archivo de consultas devuelve null (no un 0)', pedir('Aseplus Caribe Sas') === null);

  archivos['/datos/furat-sin-radicados.json'] = JSON.stringify({
    empresas: {
      'Aseplus Caribe Sas': { fecha: '2026-12-23T10:00:00.000Z', datos: { items: [{ numero: '1' }] } },
      'Tempoactiva': { fecha: '2026-12-22T10:00:00.000Z', datos: { items: [] } }
    }
  });
  const hallada = pedir('Aseplus Caribe Sas');
  ok('B1 con consulta devuelve la de la empresa pedida',
    !!hallada && hallada.datos && hallada.datos.items.length === 1);
  const otra = pedir('tempoactiva');
  ok('B1 la empresa se encuentra aunque cambie el case',
    !!otra && otra.fecha === '2026-12-22T10:00:00.000Z');
  ok('B1 una empresa que no consulto devuelve null', pedir('Otra Empresa') === null);

  // B2 · El bloque 2.6 que alimenta los KPIs del panel.
  const main = sinComentarios(f.main);
  const iLee = main.indexOf('const consultaArl = leerUltimaConsultaFurat(companyName);');
  const iExcel = main.indexOf('dashboard_data.kpis.accidents_year = count;');
  ok('B2 la consulta se lee antes de que el Excel escriba los KPIs',
    iLee !== -1 && iExcel !== -1 && iLee < iExcel, 'lee@' + iLee + ' excel@' + iExcel);
  ok('B2 el Excel ya no pisa el dato cuando hay consulta',
    /if \(!consultaArl\) \{[\s\S]{0,400}?dashboard_data\.kpis\.accidents_year = count;/.test(main));
  ok('B2 con consulta los KPIs salen de la ARL',
    /if \(consultaArl\) \{[\s\S]{0,1200}?dashboard_data\.kpis\.accidents_year = delAnio;[\s\S]{0,400}?dashboard_data\.kpis\.accidents_fuente = 'arl-3\.2\.1';/.test(main));
  ok('B2 sin consulta los KPIs quedan en null y se dice por que',
    /dashboard_data\.kpis\.accidents_year = null;[\s\S]{0,300}?dashboard_data\.kpis\.accidents_fuente = 'sin-consulta';/.test(main));
  ok('B2 el mes sale de la serie (no de un 0 inventado)',
    main.indexOf('dashboard_data.kpis.accidents_month = mensual[currentMonth] || 0;') !== -1);
}

// ── C · El Panel de Control (renderer.js) ───────────────────────────────────
function checksPanel(f, ok) {
  const fnSpark = cuerpoDeFuncion(f.rend, 'dashSparkline');
  const fnKpis = cuerpoDeFuncion(f.rend, 'renderDashKpis');
  const fnHero = cuerpoDeFuncion(f.rend, 'renderDashHero');
  ok('C el renderer tiene el render del panel', fnKpis.length > 0 && fnSpark.length > 0 && fnHero.length > 0);

  const slot = { innerHTML: '', querySelectorAll: function () { return []; } };
  const caja = {
    document: { getElementById: function (id) { return id === 'kpi-slot' ? slot : null; } },
    Date: Date, Math: Math, Number: Number, String: String, Array: Array,
    Object: Object, JSON: JSON, isFinite: isFinite,
    DASH_GLYPH: { activity: '<svg a/>', users: '<svg b/>', filex: '<svg c/>', trend: '<svg d/>' },
    dashEsc: function (v) { return String(v == null ? '' : v); },
    navigateToModule: function () {},
    console: console
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(fnSpark, caja);
  vm.runInContext(fnKpis, caja);

  const pintar = function (kpis) {
    slot.innerHTML = '';
    vm.runInContext('renderDashKpis({ kpis: ' + JSON.stringify(kpis) + ' });', caja);
    return slot.innerHTML;
  };
  const base = {
    pric_active: 0, overdue_docs: 2, compliance: 36,
    overdue_docs_monthly: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    plan_monthly: [0, 5, 10, 15, 20, 25, 30, 36, 36, 36, 36, 36]
  };

  // C1 · Sin consulta: la card no inventa un 0.
  const sinConsulta = pintar(Object.assign({}, base, {
    accidents_year: null, accidents_month: null, accidents_monthly: null,
    accidents_fuente: 'sin-consulta'
  }));
  ok('C1 sin consulta la card del panel no muestra un numero',
    /Accidentes \(año\)[\s\S]{0,400}?class="kair-kpi__value[^"]*">—/.test(sinConsulta));
  ok('C1 sin consulta la bajada lo dice',
    sinConsulta.indexOf('Todavía sin consultar en la ARL.') !== -1);
  ok('C1 sin consulta no hay chip del mes', sinConsulta.indexOf('este mes') === -1);

  // C2 · Con consulta y eventos del mes.
  const conMes = pintar(Object.assign({}, base, {
    accidents_year: 3, accidents_month: 2,
    accidents_monthly: [0, 1, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0],
    accidents_fuente: 'arl-3.2.1'
  }));
  ok('C2 con consulta la card muestra el numero de la ARL',
    /Accidentes \(año\)[\s\S]{0,400}?class="kair-kpi__value[^"]*">3</.test(conMes));
  ok('C2 con eventos del mes aparece el chip', conMes.indexOf('2 este mes') !== -1);
  ok('C2 la bajada dice de donde sale el dato',
    conMes.indexOf('Accidentes sin radicar que reporta la ARL.') !== -1);
  ok('C2 el pie lleva al 3.2.1',
    conMes.indexOf('data-dash-kpi-mod="reportes-accidentes"') !== -1 &&
    /data-dash-kpi-mod="reportes-accidentes" data-dash-kpi-sub="3\.2\.1/.test(conMes));

  // C3 · Con consulta pero sin eventos del mes: el chip no aparece.
  const sinMes = pintar(Object.assign({}, base, {
    accidents_year: 3, accidents_month: 0,
    accidents_monthly: [0, 1, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0],
    accidents_fuente: 'arl-3.2.1'
  }));
  ok('C3 sin eventos del mes el chip no aparece (no se inventa)',
    sinMes.indexOf('este mes') === -1 &&
    /Accidentes \(año\)[\s\S]{0,400}?class="kair-kpi__value[^"]*">3</.test(sinMes));

  // C4 · El hero: sin consulta no dice "0 accidentes".
  const hero = {};
  const cajaHero = {
    document: {
      getElementById: function (id) {
        if (!hero[id]) hero[id] = { textContent: '', className: '', style: {} };
        return hero[id];
      }
    },
    Date: Date, Math: Math, Number: Number, String: String, Array: Array, Object: Object, console: console
  };
  cajaHero.globalThis = cajaHero;
  vm.createContext(cajaHero);
  vm.runInContext(fnHero, cajaHero);
  vm.runInContext('renderDashHero({ tasks: [], kpis: { accidents_year: null, overdue_docs: 0, compliance: 10 } });', cajaHero);
  ok('C4 el hero sin consulta no dice "0 accidentes"',
    hero['hero-sub'].textContent.indexOf('accidentes sin consultar en la ARL') !== -1 &&
    hero['hero-sub'].textContent.indexOf('0 accidentes') === -1,
    hero['hero-sub'].textContent);
  vm.runInContext('renderDashHero({ tasks: [], kpis: { accidents_year: 1, overdue_docs: 0, compliance: 10 } });', cajaHero);
  ok('C4 el hero con consulta dice el numero real',
    hero['hero-sub'].textContent.indexOf('1 accidente en el año') !== -1,
    hero['hero-sub'].textContent);
}

// ── D · El CSS de la card vacia y los sellos ────────────────────────────────
function checksCssYSellos(f, ok) {
  ok('D1 la card vacia oculta valor, chip, bajada y curva',
    /\.furat-kair-kpi--vacia \.furat-kair-kpi__top,\s*\.furat-kair-kpi--vacia \.furat-kair-kpi__sub,\s*\.furat-kair-kpi--vacia \.furat-kair-kpi__spark \{ display: none; \}/.test(f.css));

  const sello = function (src, re) { return (src.match(re) || [])[1] || ''; };
  const css = sello(f.vista, /reportes-accidentes-view\.css\?v=([A-Za-z0-9-]+)/);
  const visor = sello(f.vista, /reportes-accidentes-viewer\.js\?v=([A-Za-z0-9-]+)/);
  const logic = sello(f.index, /reportes-accidentes-logic\.js\?v=([A-Za-z0-9-]+)/);
  const iframe = sello(f.logic, /reportes-accidentes-view\.html\?[^\s]*?&v=([A-Za-z0-9-]+)/);
  ok('D2 los cuatro sellos del modulo son el mismo token',
    !!css && css === visor && css === logic && css === iframe, [css, visor, logic, iframe].join(' | '));
  ok('D2 el sello del modulo es nuevo (no el de la ronda anterior)',
    css !== 'FURAT-20261223-v15-sin-radicados-1256' && css.indexOf('1258') !== -1, css);
  const tokenRenderer = sello(f.index, /renderer\.js\?v=([A-Za-z0-9-]+)/);
  ok('D2 el sello de renderer.js tiene formato de fecha',
    /^\d{8}-[a-z0-9-]+$/.test(tokenRenderer), tokenRenderer);
}

// ── La bateria completa ─────────────────────────────────────────────────────
async function correrChecks(fuentes) {
  const checks = [];
  const ok = function (n, c, e) { checks.push({ name: n, ok: !!c, extra: e }); };
  try { await checksVisor(fuentes, ok); }
  catch (e) { ok('A el visor se puede montar y ejecutar', false, String((e && e.message) || e)); }
  try { checksMain(fuentes, ok); }
  catch (e) { ok('B main.js se puede evaluar', false, String((e && e.message) || e)); }
  try { checksPanel(fuentes, ok); }
  catch (e) { ok('C el panel se puede renderizar', false, String((e && e.message) || e)); }
  try { checksCssYSellos(fuentes, ok); }
  catch (e) { ok('D el CSS y los sellos se pueden leer', false, String((e && e.message) || e)); }
  return checks;
}

(async function () {
  const checks = await correrChecks(ORIGINAL);
  let failed = 0;
  console.log('\n=======================================');
  checks.forEach(function (c) {
    if (!c.ok) failed++;
    console.log((c.ok ? 'OK  ' : 'FAIL') + '  ' + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
  });

  // ── Mordidas (PROMPT §7.2): los checks tienen que morder ──────────────────
  const MUTACIONES = [
    {
      nombre: 'la card del mes vuelve a inventar un 0',
      aplicar: function (f) { f.visor = f.visor.split('if (r.hay && r.delMes > 0) {').join('if (r.hay) {'); },
      check: 'A4 sin eventos del mes la card del mes queda VACIA (no un 0 ni otro mes)'
    },
    {
      nombre: 'sin consulta se inventa un 0',
      aplicar: function (f) { f.visor = f.visor.split("if (elAnio) elAnio.textContent = '—';").join("if (elAnio) elAnio.textContent = '0';"); },
      check: 'A2 sin consulta la card del anio no inventa un 0'
    },
    {
      nombre: 'furatFechaArl deja de validar el mes',
      aplicar: function (f) { f.visor = f.visor.split('if (!(mes >= 0 && mes < 12)) return null;').join('if (false) return null;'); },
      check: 'A1 furatFechaArl rechaza lo que no es una fecha legible'
    },
    {
      nombre: 'la carga de la ultima consulta deja de marcar el error',
      aplicar: function (f) { f.visor = f.visor.split("furatKpiState.arlError = !!(rica && rica.estado === 'error');").join('furatKpiState.arlError = false;'); },
      check: 'A6 si la ultima consulta fallo, la card lo dice y no muestra un numero'
    },
    {
      nombre: 'la carga de la ultima consulta deja de repintar las cards',
      aplicar: function (f) { f.visor = f.visor.split('furatKpiState.arl = (!furatKpiState.arlError && u && u.datos) ? u : null;').join('furatKpiState.arl = null;'); },
      check: 'A5 al cargar la ultima consulta las cards se repintan con el dato de la ARL'
    },
    {
      nombre: 'el panel sin consulta inventa un 0',
      aplicar: function (f) { f.main = f.main.split('dashboard_data.kpis.accidents_year = null;').join('dashboard_data.kpis.accidents_year = 0;'); },
      check: 'B2 sin consulta los KPIs quedan en null y se dice por que'
    },
    {
      nombre: 'el Excel vuelve a pisar el dato de la ARL',
      aplicar: function (f) { f.main = f.main.split('if (!consultaArl) {').join('if (true) {'); },
      check: 'B2 el Excel ya no pisa el dato cuando hay consulta'
    },
    {
      nombre: 'el chip del mes del panel aparece siempre',
      aplicar: function (f) { f.rend = f.rend.split('(!accVacio && accMes > 0)').join('(true)'); },
      check: 'C3 sin eventos del mes el chip no aparece (no se inventa)'
    },
    {
      nombre: 'la card del panel sin consulta inventa un 0',
      aplicar: function (f) { f.rend = f.rend.split("value: accVacio ? '—'").join("value: accVacio ? '0'"); },
      check: 'C1 sin consulta la card del panel no muestra un numero'
    },
    {
      nombre: 'el hero vuelve a decir "0 accidentes"',
      aplicar: function (f) { f.rend = f.rend.split('var accVacio = (k.accidents_year === null || k.accidents_year === undefined);').join('var accVacio = false;'); },
      check: 'C4 el hero sin consulta no dice "0 accidentes"'
    },
    {
      nombre: 'se quita la regla de la card vacia',
      aplicar: function (f) { f.css = f.css.split('.furat-kair-kpi--vacia .furat-kair-kpi__spark { display: none; }').join(''); },
      check: 'D1 la card vacia oculta valor, chip, bajada y curva'
    },
    {
      nombre: 'el sello del modulo no se bumpea',
      aplicar: function (f) { f.vista = f.vista.split('v16-cards-arl-sin-radicados-1258').join('v15-sin-radicados-1256'); },
      check: 'D2 el sello del modulo es nuevo (no el de la ronda anterior)'
    }
  ];

  console.log('\n--- Mordidas ---');
  let fallosMordidas = 0;
  for (const m of MUTACIONES) {
    const f = Object.assign({}, ORIGINAL);
    m.aplicar(f);
    if (f.visor === ORIGINAL.visor && f.css === ORIGINAL.css && f.main === ORIGINAL.main &&
      f.rend === ORIGINAL.rend && f.vista === ORIGINAL.vista) {
      fallosMordidas++;
      console.log('FAIL  mordida "' + m.nombre + '": la mutacion no cambio nada (mutante vacio)');
      continue;
    }
    const res = await correrChecks(f);
    const objetivo = res.find(function (c) { return c.name === m.check; });
    if (!objetivo) {
      fallosMordidas++;
      console.log('FAIL  mordida "' + m.nombre + '": no existe el check que tenia que caer');
      continue;
    }
    if (objetivo.ok) {
      fallosMordidas++;
      console.log('FAIL  mordida "' + m.nombre + '": el check "' + m.check + '" siguio en verde');
      continue;
    }
    console.log('OK    mordida "' + m.nombre + '" -> cae "' + m.check + '"');
  }

  const fallosChecks = checks.filter(function (c) { return !c.ok; }).length;
  console.log('---');
  console.log((checks.length - fallosChecks) + '/' + checks.length + ' OK (checks)');
  console.log((MUTACIONES.length - fallosMordidas) + '/' + MUTACIONES.length + ' OK (mordidas)');
  console.log('=======================================');
  process.exit((fallosChecks === 0 && fallosMordidas === 0) ? 0 : 1);
})();
