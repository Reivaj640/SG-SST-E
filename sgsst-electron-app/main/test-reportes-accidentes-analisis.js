/* ============================================================
 * K+AIR · Test propio — El Análisis del 3.2.1 se llena (📦1171)
 * ============================================================
 * El owner miró el 3.2.1 (Reportes de Accidentes de Trabajo) y dijo:
 * "ok esto es lo que muestra ahora, perfecto, pero si miramos los datos de
 * abajo no están mostrando información".
 *
 * Lo de abajo es la sección "Análisis": Tendencia de 12 meses, Por tipo,
 * Por gravedad y Top áreas. Las 4 decían "Sin datos" porque el Análisis se
 * armaba SOLO con las filas de la tabla `furat_metadata` — y los FURAT del
 * cliente (28) son anteriores a la app, así que la tabla estaba vacía.
 *
 * Lo que este test protege:
 *   A. El MÓDULO DE ANÁLISIS (utils/furatAnalytics.js): lee los PDF que no
 *      tienen ficha (con cache por mtime), FUSIONA con la ficha guardada
 *      (la guardada MANDA) y agrega las 4 distribuciones sin inventar datos.
 *   B. EL PUENTE: el handler acepta la empresa sola o con la lista de FURAT,
 *      el extractor se carga LAZOSO y el análisis NO escribe en la base
 *      (leer un PDF no es guardar la ficha).
 *   C. LA LÓGICA: el Resumen devuelve los FURAT que encontró y los manda.
 *   D. LA VISTA: el Análisis pide los PDF, la pista dice de dónde salió cada
 *      dato y el chip dice "con datos" (no "con ficha": puede ser lo leído).
 *   E. EL SELLO: los 4 sitios llevan el mismo token (se DERIVA del HTML).
 *   F. MORDIDAS: cada defecto tiene que poner el test en rojo. Las
 *      mutaciones se hacen EN MEMORIA: los archivos del repo no se tocan.
 *
 * Correr con: node main/test-reportes-accidentes-analisis.js
 * ============================================================ */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const MOD = path.join(ROOT, 'modules', 'gestion-salud', 'reportes-accidentes');
const F_HTML = path.join(MOD, 'reportes-accidentes-view.html');
const F_JS = path.join(MOD, 'reportes-accidentes-viewer.js');
const F_LOGIC = path.join(MOD, 'reportes-accidentes-logic.js');
const F_BRIDGE = path.join(ROOT, 'main', 'furat-bridge.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');
const F_ANALYTICS = path.join(ROOT, 'utils', 'furatAnalytics.js');
const F_INDEX = path.join(ROOT, 'index.html');

/* ── Archivos de prueba (PDF de mentira en disco real: el cache mira el mtime) ── */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ka-1171-'));
const CONTEO = { n: 0 };
function contenidoDistinto() {
  CONTEO.n++;
  return 'contenido-' + CONTEO.n + '-' + 'x'.repeat(CONTEO.n);
}
function crearArchivo(nombre) {
  const p = path.join(TMP, nombre);
  fs.writeFileSync(p, contenidoDistinto(), 'utf8');
  return p;
}
const PDF_A = crearArchivo('a.pdf');
const PDF_B = crearArchivo('b.pdf');
const PDF_C = crearArchivo('c.pdf');

/* ── El extractor de mentira: no toca PDF.js, solo devuelve metadata ── */
function extractorFalso(llamadas) {
  return async function (p) {
    llamadas.push(p);
    if (path.basename(p).indexOf('ROTO') !== -1) {
      return { success: false, error: { code: 'NO_LEIBLE', message: 'no se pudo leer' } };
    }
    return {
      success: true,
      metadata: {
        accidentDate: '2020-05-04',
        accidentType: 'golpe',
        severity: 'leve',
        area: 'OFICINAS',
        description: 'leido del PDF',
        reportedBy: 'alguien'
      }
    };
  };
}

/* ── Corre el módulo REAL (sin electron, sin PDF.js) ── */
function correrAnalytics(src) {
  const caja = {
    module: { exports: {} }, exports: {},
    require: function (id) { return require(id); },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    __filename: F_ANALYTICS,
    __dirname: path.dirname(F_ANALYTICS)
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(src, caja, { filename: 'furatAnalytics.js' });
  return caja.module.exports;
}

/* ── Corre la lógica REAL contra un árbol de carpetas de mentira ── */
const RAIZ = 'C:\\prueba\\3.2.1 Reporte de los accidentes de trabajo';
function archivo(nombre, size, modified) {
  return { name: nombre, size: size, modified: modified, extension: path.extname(nombre).slice(1).toLowerCase() };
}
function arbol() {
  return {
    name: '3.2.1 Reporte de los accidentes de trabajo',
    path: RAIZ,
    dirs: [{
      name: '2018', path: RAIZ + '\\2018', dirs: [{
        name: 'Enero', path: RAIZ + '\\2018\\Enero',
        files: [archivo('Furat 2018.pdf', 100, 1000), archivo('CARACTERIZACION.xls', 100, 1000)]
      }]
    }],
    files: [archivo('Furat 2023.pdf', 100, 3000), archivo('ReporteDeAccidentalidad.xls', 100, 3000)]
  };
}
function hacerApi(capturado) {
  function listar(nodo) {
    return {
      files: (nodo.files || []).map(function (f) {
        return Object.assign({}, f, { path: nodo.path + '\\' + f.name });
      }),
      folders: (nodo.dirs || []).map(function (d) { return { name: d.name, path: d.path }; })
    };
  }
  function buscar(nodo, p) {
    if (nodo.path === p) return nodo;
    for (const d of (nodo.dirs || [])) {
      const r = buscar(d, p);
      if (r) return r;
    }
    return null;
  }
  return {
    getDocumentFolders: async function () {
      const r = listar(arbol());
      return { success: true, folders: r.folders, files: r.files };
    },
    readDirectory: async function (p) {
      const n = buscar(arbol(), p);
      if (!n) return { success: false, path: p, files: [], folders: [] };
      const r = listar(n);
      return { success: true, path: p, files: r.files, folders: r.folders };
    },
    furatListMetadata: async function () { return { success: true, metadata: [] }; },
    furatGetAnalytics: async function (payload) {
      capturado.payload = payload;
      return { success: true, analytics: { withMetadata: 0, monthlyTrend: [] } };
    }
  };
}
function correrLogica(src, capturado) {
  const caja = {
    window: { electronAPI: hacerApi(capturado) },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    URLSearchParams: URLSearchParams,
    module: { exports: {} }, exports: {}
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(src, caja, { filename: 'reportes-accidentes-logic.js' });
  return caja.window.ReportesAccidentesComponent;
}

/* ── Corre el puente REAL con un electron de mentira ────────────────────── */
function correrBridge(src, opciones) {
  opciones = opciones || {};
  const handlers = {};
  const caja = {
    module: { exports: {} }, exports: {},
    require: function (id) {
      if (id === 'electron') {
        return { ipcMain: { handle: function (canal, fn) { handlers[canal] = fn; } } };
      }
      if (id === './db-instance') return { getDb: function () { return opciones.db || null; } };
      if (id === '../utils/furatAnalytics') return opciones.analytics;
      if (id === '../utils/furatExtractor') return opciones.extractorMod;
      return require(id);
    },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    __filename: F_BRIDGE,
    __dirname: path.dirname(F_BRIDGE)
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(src, caja, { filename: 'furat-bridge.js' });
  // El puente solo DEFINE los handlers: los registra main.js al arrancar.
  // Acá los registramos a mano para poder llamar al del Análisis.
  if (typeof caja.module.exports.registerFuratHandlers === 'function') {
    caja.module.exports.registerFuratHandlers({});
  }
  caja.module.exports.handlers = handlers;
  return caja.module.exports;
}

/* ── Utilidades ─────────────────────────────────────────────────────────── */
function contar(src, txt) { return src.split(txt).length - 1; }
function mutar(texto, de, a) {
  const n = contar(texto, de);
  if (n !== 1) throw new Error('el ancla de la mordida aparece ' + n + ' veces: ' + JSON.stringify(de.slice(0, 70)));
  const salida = texto.split(de).join(a);
  if (salida === texto) throw new Error('la mordida no cambio nada: ' + JSON.stringify(de.slice(0, 70)));
  return salida;
}
/* El cuerpo de una función del código (para mirar qué hace y qué NO hace). */
function cuerpoFuncion(src, nombre) {
  let i = src.indexOf('async function ' + nombre + '(');
  if (i === -1) i = src.indexOf('function ' + nombre + '(');
  if (i === -1) return '';
  const abierta = src.indexOf('{', i);
  let nivel = 0, j = abierta;
  for (; j < src.length; j++) {
    if (src[j] === '{') nivel++;
    else if (src[j] === '}') { nivel--; if (nivel === 0) break; }
  }
  return src.slice(i, j + 1);
}

/* ── Los checks ─────────────────────────────────────────────────────────── */
async function evaluar(f) {
  const c = [];
  const ok = (n, cond, extra) => c.push({ name: n, ok: !!cond, extra: extra });

  const html = f.html, js = f.js, logic = f.logic, bridge = f.bridge, preload = f.preload, indexHtml = f.index;

  /* ══════════════ A. EL MÓDULO DE ANÁLISIS (se CORRE) ══════════════ */
  let an = null;
  try { an = correrAnalytics(f.analytics); } catch (e) { an = null; }
  ok('A0 el módulo de análisis carga (sintaxis válida y sin electron)', !!an);
  if (an) {
    const llamadas = [];
    const ext = extractorFalso(llamadas);

    ok('A1 la ruta se normaliza (misma carpeta con / o \\ y en mayúsculas)',
      an.normalizePath('C:\\Tmp\\A.PDF') === 'c:/tmp/a.pdf' &&
      an.normalizePath('c:/tmp/a.pdf') === an.normalizePath('C:\\Tmp\\A.PDF'),
      an.normalizePath('C:\\Tmp\\A.PDF'));

    const primera = await an.extractAll([PDF_A, PDF_B, PDF_C], { extractor: ext });
    ok('A2 el módulo lee el PDF de cada FURAT que no tiene ficha',
      primera.stats.total === 3 && primera.stats.leidos === 3 && primera.stats.fallidos === 0 &&
      llamadas.length === 3, JSON.stringify(primera.stats));

    const segunda = await an.extractAll([PDF_A, PDF_B, PDF_C], { extractor: ext });
    ok('A3 la 2ª lectura sale del CACHE (no vuelve a leer el PDF)',
      segunda.stats.desdeCache === 3 && segunda.stats.leidos === 0 && llamadas.length === 3,
      'de cache=' + segunda.stats.desdeCache + ' · llamadas al extractor=' + llamadas.length);

    fs.writeFileSync(PDF_C, contenidoDistinto(), 'utf8');
    const tercera = await an.extractAll([PDF_A, PDF_B, PDF_C], { extractor: ext });
    ok('A4 un PDF que CAMBIÓ se vuelve a leer (la huella es mtime+tamaño)',
      tercera.stats.leidos === 1 && tercera.stats.desdeCache === 2 && llamadas.length === 4,
      JSON.stringify(tercera.stats));

    const roto = crearArchivo('ROTO.pdf');
    const conRoto = await an.extractAll([roto], { extractor: ext });
    ok('A5 un PDF que no se puede leer NO se inventa (queda fuera, y se cuenta como fallido)',
      conRoto.stats.fallidos === 1 && conRoto.stats.leidos === 0 &&
      Object.keys(conRoto.map).length === 0, JSON.stringify(conRoto.stats));

    /* La ficha GUARDADA tiene que GANAR sobre lo leído del PDF. */
    const guardado = {
      file_path: PDF_A.replace(/\\/g, '/').toUpperCase(),
      company_name: 'PRUEBA',
      accident_date: '1999-12-31',
      accident_type: 'corte',
      severity: 'grave',
      area: 'FICHA GUARDADA',
      description: 'guardada a mano',
      reported_by: 'el owner'
    };
    const leidos = await an.extractAll([PDF_A, PDF_B, PDF_C], { extractor: ext });
    const recs = an.buildRecords([PDF_A, PDF_B, PDF_C], [guardado], leidos.map);
    const recA = recs.filter(function (r) { return an.normalizePath(r.path) === an.normalizePath(PDF_A); })[0];
    ok('A6 la ficha GUARDADA manda sobre lo leído del PDF (mismo archivo, dato guardado)',
      !!recA && recA.source === 'guardada' && recA.accidentDate === '1999-12-31' &&
      recA.accidentType === 'corte' && recA.area === 'FICHA GUARDADA',
      recA ? (recA.source + ' · ' + recA.accidentDate + ' · ' + recA.accidentType) : 'no esta el registro');

    const recB = recs.filter(function (r) { return an.normalizePath(r.path) === an.normalizePath(PDF_B); })[0];
    ok('A7 el que NO tiene ficha usa lo leído del PDF',
      !!recB && recB.source === 'leida' && recB.accidentType === 'golpe' && recB.severity === 'leve');

    const sinNada = an.buildRecords([PDF_A], [], {});
    ok('A8 un FURAT sin ficha y sin PDF legible NO aparece (no se inventa un registro)',
      sinNada.length === 0, 'registros=' + sinNada.length);

    /* La agregación. */
    const AHORA = new Date();
    const mesActual = AHORA.getFullYear() + '-' + String(AHORA.getMonth() + 1).padStart(2, '0');
    const hace13 = new Date(AHORA.getFullYear(), AHORA.getMonth() - 13, 1);
    const mesViejo = hace13.getFullYear() + '-' + String(hace13.getMonth() + 1).padStart(2, '0');

    const recs2 = [
      { path: 'x.pdf', source: 'leida', accidentDate: mesActual + '-15', accidentType: 'caida', severity: 'leve', area: 'OFICINAS' },
      { path: 'y.pdf', source: 'leida', accidentDate: mesActual + '-20', accidentType: 'golpe', severity: 'grave', area: 'oficinas' },
      { path: 'z.pdf', source: 'guardada', accidentDate: mesViejo + '-02', accidentType: 'esfuerzo', severity: 'moderado', area: 'ALMACEN' },
      { path: 'w.pdf', source: 'leida', accidentDate: null, accidentType: 'corte', severity: null, area: null }
    ];
    const ag = an.aggregate(recs2);

    ok('A9 la distribución por tipo y por gravedad cuenta cada dimensión por separado',
      ag.byType.caida === 1 && ag.byType.golpe === 1 && ag.byType.esfuerzo === 1 && ag.byType.corte === 1 &&
      ag.bySeverity.leve === 1 && ag.bySeverity.grave === 1 && ag.bySeverity.moderado === 1,
      JSON.stringify(ag.byType) + ' · ' + JSON.stringify(ag.bySeverity));

    ok('A10 las áreas se agrupan (OFICINAS y oficinas son la misma) pero se muestran como vinieron',
      ag.byArea.length === 2 && ag.byArea[0].area === 'OFICINAS' && ag.byArea[0].count === 2 &&
      ag.byArea[1].area === 'ALMACEN' && ag.byArea[1].count === 1,
      JSON.stringify(ag.byArea));

    ok('A11 el análisis dice de dónde salió cada dato (guardadas / leídas del PDF)',
      ag.sources.guardadas === 1 && ag.sources.leidas === 3 &&
      ag.withMetadata === 3 && ag.withAnyData === 4,
      JSON.stringify(ag.sources) + ' · completos=' + ag.withMetadata + ' · con algun dato=' + ag.withAnyData);

    ok('A12 la tendencia son los últimos 12 meses CALENDARIO (12 puntos, el actual con el dato)',
      ag.monthlyTrend.length === 12 && ag.monthlyTrend[11].key === mesActual &&
      ag.monthlyTrend[11].count === 2, JSON.stringify(ag.monthlyTrend.map(function (m) { return m.key + '=' + m.count; })));

    const totalEnVentana = ag.monthlyTrend.reduce(function (s, m) { return s + m.count; }, 0);
    ok('A13 la tendencia NO inventa meses con cero (solo cuenta los accidentes que caen en la ventana)',
      totalEnVentana === 2 && ag.monthlyTrend.every(function (m) { return m.count >= 0; }),
      'suma=' + totalEnVentana + ' · mes viejo (' + mesViejo + ') fuera de la ventana');

    ok('A14 la distribución por año sale de la fecha del accidente',
      ag.byYear[String(AHORA.getFullYear())] === 2 && ag.byYear[String(hace13.getFullYear())] === 1,
      JSON.stringify(ag.byYear));

    ok('A15 el módulo NO escribe nada en la base (solo lee y agrega)',
      !/(prepare\s*\(|getDb\b|db-instance)/i.test(f.analytics), 'no hay escritura en el módulo');
  }

  /* ══════════════ B. EL PUENTE (se CORRE con un electron de mentira) ══════════════ */
  const opciones = { analytics: null, extractorMod: null, db: null };
  let puente = null;
  try { puente = correrBridge(f.bridge, opciones); } catch (e) { puente = null; }
  const handlers = (puente && puente.handlers) || {};
  const cuerpoAnalytics = cuerpoFuncion(bridge, 'getFuratAnalytics');

  const llamadas = { extractor: [], extractAll: [], buildRecords: [] };
  opciones.analytics = {
    normalizePath: function (p) { return String(p).replace(/\\/g, '/').toLowerCase(); },
    extractAll: async function (files, opts) {
      llamadas.extractAll.push(files);
      var map = {};
      for (var i = 0; i < files.length; i++) {
        var r = await opts.extractor(files[i]);
        if (r && r.success) map[opciones.analytics.normalizePath(files[i])] = r.metadata;
      }
      return { map: map, stats: { total: files.length, leidos: files.length, desdeCache: 0, fallidos: 0 } };
    },
    buildRecords: function (files, saved, extracted) {
      llamadas.buildRecords.push({ files: files, saved: saved, extracted: extracted });
      return (files || []).map(function (p) {
        return { path: p, source: 'leida', accidentDate: '2026-01-15', accidentType: 'golpe', severity: 'leve', area: 'OFICINAS' };
      });
    },
    aggregate: function (recs) {
      return {
        total: (recs || []).length, withMetadata: 1, withAnyData: 1,
        byYear: {}, byType: {}, bySeverity: {}, byArea: [], monthlyTrend: [],
        sources: { guardadas: 0, leidas: (recs || []).length }
      };
    }
  };
  opciones.extractorMod = {
    extractFuratMetadata: async function (p) {
      llamadas.extractor.push(p);
      return {
        success: true,
        metadata: { accidentDate: '2026-01-15', accidentType: 'golpe', severity: 'leve', area: 'OFICINAS' }
      };
    }
  };

  ok('B0 el puente carga y registra sus handlers (con un electron de mentira)',
    !!puente && typeof handlers['furat:get-analytics'] === 'function');

  let resHandler = null;
  if (handlers['furat:get-analytics']) {
    resHandler = await handlers['furat:get-analytics'](null, {
      companyName: 'PRUEBA',
      filePaths: ['C:\\x\\a.pdf', 'C:\\x\\b.pdf']
    });
  }
  ok('B1 el handler le pasa al análisis la lista de FURAT que recibió',
    llamadas.buildRecords.length === 1 && llamadas.buildRecords[0].files.length === 2 &&
    llamadas.buildRecords[0].files[0] === 'C:\\x\\a.pdf',
    JSON.stringify(llamadas.buildRecords[0] && llamadas.buildRecords[0].files));

  ok('B2 el análisis LEE esos PDF (el extractor es el que los abre)',
    llamadas.extractor.length === 2 && llamadas.extractor[0] === 'C:\\x\\a.pdf',
    'lecturas=' + llamadas.extractor.length);

  ok('B3 el handler devuelve el análisis con la forma que el visor espera',
    !!resHandler && resHandler.success === true && !!resHandler.analytics &&
    resHandler.analytics.total === 2 && !!resHandler.analytics.sources,
    JSON.stringify(resHandler && resHandler.analytics && resHandler.analytics.sources));

  const resSinLista = await handlers['furat:get-analytics'](null, 'PRUEBA');
  ok('B4 el handler también acepta el nombre de la empresa SOLO (como antes)',
    !!resSinLista && resSinLista.success === true && llamadas.buildRecords.length === 2 &&
    llamadas.buildRecords[1].files.length === 0 && llamadas.extractor.length === 2,
    'buildRecords=' + llamadas.buildRecords.length + ' · lecturas=' + llamadas.extractor.length);

  const posFunc = bridge.indexOf('async function getFuratAnalytics');
  const posReqExtractor = bridge.indexOf("require('../utils/furatExtractor')");
  ok('B5 el módulo de análisis y el extractor se cargan DENTRO de la función (el arranque no paga el PDF.js)',
    posFunc !== -1 && posReqExtractor > posFunc &&
    cuerpoAnalytics.includes("require('../utils/furatAnalytics')") &&
    cuerpoAnalytics.includes("require('../utils/furatExtractor')"),
    'require en la posición ' + posReqExtractor + ' · la función empieza en ' + posFunc);

  ok('B6 el análisis NO escribe en la base (leer el PDF no es guardar la ficha)',
    !/(prepare\s*\(|getDb\b|db-instance|upsert)/i.test(cuerpoAnalytics) &&
    !cuerpoAnalytics.includes('furatUpsertMetadata'),
    'el cuerpo no escribe');

  ok('B7 el preload reenvía el payload tal cual (con la lista de FURAT)',
    /\bfuratGetAnalytics:\s*\(payload\)\s*=>\s*ipcRenderer\.invoke\('furat:get-analytics', payload\)/.test(preload));

  /* ══════════════ C. LA LÓGICA (se CORRE) ══════════════ */
  let Cls = null;
  const capturado = {};
  try { Cls = correrLogica(f.logic, capturado); } catch (e) { Cls = null; }
  ok('C0 la lógica carga (sintaxis válida)', !!Cls);
  if (Cls) {
    const comp = new Cls({}, 'PRUEBA', '3. Gestion de la Salud', '3.2.1 Reporte de los accidentes de trabajo', function () {});
    const params = {
      companyName: 'PRUEBA',
      moduleName: '3. Gestion de la Salud',
      submoduleName: '3.2.1 Reporte de los accidentes de trabajo'
    };
    const d = await comp.getDashboardData(params);

    ok('C1 el Resumen devuelve los FURAT que encontró (para que el main pueda leerlos)',
      d.success && Array.isArray(d.furatFiles) && d.furatFiles.length === 2 &&
      d.furatFiles.every(function (p) { return /\.pdf$/i.test(p); }),
      JSON.stringify(d.furatFiles));

    ok('C2 la lista son solo los PDF (los .xls de caracterización no son FURAT)',
      (d.furatFiles || []).every(function (p) { return p.indexOf('.xls') === -1; }),
      JSON.stringify(d.furatFiles));

    await comp.handleAPIRequest({ type: 'furat-get-analytics-request', requestId: 'r1', payload: { companyName: 'PRUEBA', filePaths: d.furatFiles } }, { source: { postMessage: function () {} } });
    ok('C3 la ruta del Análisis manda la empresa Y la lista de FURAT al main',
      !!capturado.payload && capturado.payload.companyName === 'PRUEBA' &&
      Array.isArray(capturado.payload.filePaths) && capturado.payload.filePaths.length === 2,
      JSON.stringify(capturado.payload));

    ok('C4 la lógica enruta la petición del Análisis',
      logic.includes("case 'furat-get-analytics':") && logic.includes('furatGetAnalytics'));
  } else {
    ok('C1 el Resumen devuelve los FURAT que encontró', false, 'la lógica no cargo');
  }

  /* ══════════════ D. LA VISTA ══════════════ */
  ok('D1 el visor le pide al main el análisis con la lista de FURAT',
  js.includes('async function loadAnalytics(filePaths)') && js.includes('filePaths: lista'),
    'loadAnalytics recibe y manda la lista');

  ok('D2 la lista escaneada se guarda (el Análisis se puede refrescar solo)',
  js.includes('var furatFilePaths = [];') &&
  js.includes('furatFilePaths = (result && Array.isArray(result.furatFiles)) ? result.furatFiles : [];') &&
  js.includes('loadAnalytics(furatFilePaths);'));

  ok('D3 la pista de arriba del Análisis dice de dónde salió cada dato',
  js.includes("origen.push(guardadas + ' con ficha guardada');") &&
  js.includes("origen.push(leidas + ' leídos del PDF');") &&
  js.includes("hint.textContent = origen.length ? base + ' · ' + origen.join(' · ') : base;"));

  ok('D4 el chip del total dice "con datos" y los del anio y del mes dicen "sin radicar" (salen de la ARL)',
  js.includes("conDatos + ' con datos'") && js.includes("r.delAnio + ' sin radicar'") &&
  js.includes("r.delMes + ' sin radicar'") && !js.includes("+ ' con ficha'"));

  ok('D5 los estados vacíos ya no prometen "subí FURATs con metadata" (el dato se LEE)',
  !js.includes('al subir FURATs con metadata') && !js.includes('cuando subas FURATs con metadata') &&
  js.includes('Ningún FURAT tiene fecha de accidente') &&
  js.includes('Ningún FURAT tiene un tipo de accidente legible.') &&
  js.includes('Ningún FURAT tiene una gravedad legible.') &&
  js.includes('Ningún FURAT tiene un área legible.'));

  ok('D6 el visor y la lógica siguen con sintaxis válida',
  (function () { try { new Function(js); return true; } catch (e) { return false; } })() &&
  (function () { try { new Function(logic); return true; } catch (e) { return false; } })());

  /* ══════════════ E. EL SELLO (se deriva, no se fija) ══════════════ */
  const sello = (html.match(/reportes-accidentes-view\.css\?v=([A-Za-z0-9._-]+)/) || [])[1];
  ok('E1 el sello del módulo es el MISMO en los 4 sitios (link, script, iframe e index.html)',
  !!sello &&
  html.includes('reportes-accidentes-viewer.js?v=' + sello) &&
  logic.includes('&v=' + sello) &&
  indexHtml.includes('reportes-accidentes-logic.js?v=' + sello),
    sello || 'no se encontro el sello en el HTML');

  const tokens = {};
  [html, js, logic, indexHtml].forEach(function (t2) {
    (t2.match(/FURAT-[A-Za-z0-9._-]+/g) || []).forEach(function (x) { tokens[x] = true; });
  });
  const listaTokens = Object.keys(tokens);
  ok('E2 no quedó un sello viejo colgado (un SOLO token en todo el módulo)',
    listaTokens.length === 1 && !!sello && listaTokens[0] === sello,
    listaTokens.join(' · '));

  return c;
}

/* ── Correr ─────────────────────────────────────────────────────────────── */
function leer(ruta) {
  return fs.readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');
}

(async function () {
  const archivos = {
    html: leer(F_HTML),
    js: leer(F_JS),
    logic: leer(F_LOGIC),
    bridge: leer(F_BRIDGE),
    preload: leer(F_PRELOAD),
    analytics: leer(F_ANALYTICS),
    index: leer(F_INDEX)
  };

  const c = await evaluar(archivos);
  const fallos = c.filter(function (x) { return !x.ok; });

  console.log('');
  c.forEach(function (x) {
    console.log((x.ok ? '[OK  ] ' : '[FALLA] ') + x.name + (x.extra ? '  ->  ' + x.extra : ''));
  });

  /* ── MORDIDAS (mutaciones EN MEMORIA) ── */
  const MUT = [
    ['la ficha guardada deja de mandar sobre lo leído del PDF',
      { analytics: a => mutar(a, 'if (g) {', 'if (false && g) {') }],
    ['el módulo deja de leer los PDF',
      { analytics: a => mutar(a, 'var meta = (res && res.success && res.metadata) ? res.metadata : null;', 'var meta = null;') }],
    ['el cache no guarda nada (se relee todo cada vez)',
      { analytics: a => mutar(a, '_cache.set(key, { stamp: stamp, metadata: meta });', '') }],
    ['la tendencia inventa un accidente en cada mes',
      { analytics: a => mutar(a, 'count: monthlyMap[key] || 0', 'count: 1') }],
    ['las áreas dejan de agruparse',
      { analytics: a => mutar(a, 'var key = txt.toUpperCase();', 'var key = txt;') }],
    ['el módulo empieza a escribir en la base',
      { analytics: a => mutar(a, 'var byYear = {};', "var byYear = {}; if (typeof db !== 'undefined') db.prepare('INSERT INTO furat_metadata VALUES (1)').run();") }],
    ['el puente ignora la lista de FURAT',
      { bridge: b => mutar(b, 'var lista = Array.isArray(filePaths) ? filePaths.filter(function (p) { return !!p; }) : [];', 'var lista = [];') }],
    ['el puente deja de aceptar la lista',
      { bridge: b => mutar(b, "var filePaths = (payload && typeof payload === 'object') ? payload.filePaths : null;", 'var filePaths = null;') }],
    ['la lógica deja de mandar los FURAT',
      { logic: l => mutar(l, 'filePaths: payload.filePaths || []\n                    });', 'filePaths: []\n                    });') }],
    ['la lógica deja de devolver los FURAT encontrados',
      { logic: l => mutar(l, 'furatFiles: allFiles.map(f => f.path)', 'furatFiles: []') }],
    ['el visor deja de pasar la lista al main',
      { js: j => mutar(j, 'filePaths: lista', 'filePaths: []') }],
    ['la pista pierde el origen de los datos',
      { js: j => mutar(j, "origen.push(leidas + ' leídos del PDF');", '') }],
    ['el chip vuelve a decir "con ficha"',
      { js: j => mutar(j, "conDatos + ' con datos'", "conDatos + ' con ficha'") }],
    ['el preload no reenvía el payload',
      { preload: p => mutar(p, "furatGetAnalytics: (payload) => ipcRenderer.invoke('furat:get-analytics', payload)", "furatGetAnalytics: (payload) => ipcRenderer.invoke('furat:get-analytics', payload.companyName)") }],
    ['el sello se queda en un solo sitio',
      { logic: l => mutar(l, '&v=' + (l.match(/&v=([A-Za-z0-9._-]+)/) || [])[1], '&v=SELLO-CADUCADO') }]
  ];

  let vacios = 0, detectados = 0;
  for (const m of MUT) {
    const mutado = Object.assign({}, archivos);
    let cambio = false;
    for (const k of Object.keys(m[1])) {
      const antes = mutado[k];
      try {
        mutado[k] = m[1][k](antes);
        if (mutado[k] !== antes) cambio = true;
      } catch (e) {
        vacios++;
        console.log('FAIL MUTANTE VACIO (la mutacion no se aplico) ' + m[0] + ' -> ' + e.message);
      }
    }
    if (!cambio) {
      vacios++;
      console.log('FAIL MUTANTE VACIO (no cambio el archivo) ' + m[0]);
      continue;
    }
    let c2 = null;
    let rompio = false;
    try {
      c2 = await evaluar(mutado);
    } catch (e) {
      rompio = true;
      console.log('  (mordida detectada porque el módulo reventó: ' + m[0] + ' -> ' + e.message + ')');
    }
    const fallos2 = rompio ? [{}] : c2.filter(function (x) { return !x.ok; });
    if (fallos2.length > 0) detectados++;
    else console.log('FAIL MORDIDA NO DETECTADA: ' + m[0]);
  }

  const c2 = c.concat([
    { name: 'F1 ninguna mordida quedó vacía', ok: vacios === 0, extra: 'vacias=' + vacios },
    { name: 'F2 las ' + MUT.length + ' mordidas ponen el test en rojo', ok: detectados === MUT.length, extra: 'detectadas=' + detectados + ' de ' + MUT.length }
  ]);
  const fallos2 = c2.filter(function (x) { return !x.ok; });

  console.log('');
  c2.forEach(function (x) {
    console.log((x.ok ? '[OK  ] ' : '[FALLA] ') + x.name + (x.extra ? '  ->  ' + x.extra : ''));
  });
  console.log('');
  console.log(c2.length - fallos2.length + '/' + c2.length + ' checks OK');
  console.log(fallos2.length === 0
    ? 'OK: el Análisis del 3.2.1 se llena con la ficha guardada y con lo leído del PDF'
    : 'FALLOS: ' + fallos2.length + ' checks en rojo');

  /* Limpieza de los archivos de prueba. */
  try {
    fs.readdirSync(TMP).forEach(function (n) { fs.unlinkSync(path.join(TMP, n)); });
    fs.rmdirSync(TMP);
  } catch (e) { /* si no se puede, no es un fallo del test */ }

  process.exit(fallos2.length === 0 ? 0 : 1);
})();
