/* ============================================================
 * K+AIR · Test propio — El 3.2.1 ve sus FURAT y los lee (📦1170)
 * ============================================================
 * El owner miró el submódulo 3.2.1 (Reportes de Accidentes de Trabajo) y vio
 * dos cosas: la BIBLIOTECA con 28 reportes y el RESUMEN en cero. El motivo
 * eran DOS bugs distintos:
 *
 *   1. El Resumen leía UN solo nivel de carpetas, pero los FURAT viven a DOS
 *      (3.2.1/2018/Enero/Furat X.pdf) → contaba 0. Y el año/mes se buscaban en
 *      el NOMBRE del archivo ("Furat Jorge Cantillo.pdf"), que no trae fecha.
 *   2. La metadata (tabla furat_metadata) estaba VACÍA: los 28 son anteriores
 *      a la app, así que nunca pasaron por el formulario. Sin metadata no hay
 *      Análisis (ni tipo, ni gravedad, ni áreas).
 *
 * Lo que este test protege:
 *   A. El EXTRACTOR (utils/furatExtractor.js): lee el PDF del FURAT y mapea el
 *      MECANISMO al tipo que la UI ya tiene, y la LESIÓN a la gravedad
 *      (leve/moderado/grave/mortal). No inventa datos: lo que no está, queda vacío.
 *   B. El PUENTE: handler IPC, preload y la ruta del visor.
 *   C. La LÓGICA: el Resumen ve los FURAT de verdad (esto se prueba CORRIENDO
 *      la lógica contra un árbol de carpetas de mentira, no leyendo el texto).
 *   D. La VISTA: el modal prellenado, el botón "Extraer datos" y la cadena
 *      "Guardar y siguiente".
 *   E. MORDIDAS: cada defecto tiene que poner el test en rojo. Las mutaciones
 *      se hacen EN MEMORIA: los archivos del repo no se tocan.
 *
 * Correr con: node main/test-reportes-accidentes-extraccion.js
 * ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const MOD = path.join(ROOT, 'modules', 'gestion-salud', 'reportes-accidentes');
const F_HTML = path.join(MOD, 'reportes-accidentes-view.html');
const F_CSS = path.join(MOD, 'reportes-accidentes-view.css');
const F_JS = path.join(MOD, 'reportes-accidentes-viewer.js');
const F_LOGIC = path.join(MOD, 'reportes-accidentes-logic.js');
const F_BRIDGE = path.join(ROOT, 'main', 'furat-bridge.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');
const F_EXTRACTOR = path.join(ROOT, 'utils', 'furatExtractor.js');
const F_SHIM = path.join(ROOT, 'utils', 'pdfjs-shim.js');

/* ── El árbol de prueba: un 3.2.1 de mentira ──────────────────────
   3.2.1/
     2018/Enero/Furat 2018.pdf      <- dos niveles (el caso que rompía)
     1998/Enero/CARACTERIZACION.xls <- NO es un FURAT
     <año actual>/<mes actual>/Furat Actual.pdf
     Furat 2023.pdf                 <- PDF suelto en la raíz
     ReporteDeAccidentalidad.xls    <- NO es un FURAT                        */
const RAIZ = 'C:\\prueba\\3.2.1 Reporte de los accidentes de trabajo';
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const AHORA = new Date();
const ANIO = AHORA.getFullYear();
const MES_NOM = MESES[AHORA.getMonth()];

function archivo(nombre, size, modified) {
  return { name: nombre, size: size, modified: modified, extension: path.extname(nombre).slice(1).toLowerCase() };
}

function arbol() {
  return {
    name: '3.2.1 Reporte de los accidentes de trabajo',
    path: RAIZ,
    dirs: [
      {
        name: '2018', path: RAIZ + '\\2018', dirs: [
          {
            name: 'Enero', path: RAIZ + '\\2018\\Enero',
            files: [archivo('Furat 2018.pdf', 100, 1000), archivo('CARACTERIZACION.xls', 100, 1000)]
          }
        ]
      },
      {
        name: String(ANIO), path: RAIZ + '\\' + ANIO, dirs: [
          {
            name: MES_NOM, path: RAIZ + '\\' + ANIO + '\\' + MES_NOM,
            files: [archivo('Furat Actual.pdf', 100, 2000)]
          }
        ]
      }
    ],
    files: [archivo('Furat 2023.pdf', 100, 3000), archivo('ReporteDeAccidentalidad.xls', 100, 3000)]
  };
}

/* La metadata que ya existiría (un FURAT con fecha real guardada). */
const METADATA = [{
  file_path: RAIZ + '\\Furat 2023.pdf',
  company_name: 'PRUEBA',
  accident_date: '2015-03-10',
  accident_type: 'caida',
  severity: 'leve',
  area: 'OFICINAS',
  description: null,
  reported_by: null
}];

function hacerApi(arbolRaiz, metadata) {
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
      const r = listar(arbolRaiz);
      return { success: true, folders: r.folders, files: r.files };
    },
    readDirectory: async function (p) {
      const n = buscar(arbolRaiz, p);
      if (!n) return { success: false, path: p, files: [], folders: [] };
      const r = listar(n);
      return { success: true, path: p, files: r.files, folders: r.folders };
    },
    furatListMetadata: async function () { return { success: true, metadata: metadata || [] }; }
  };
}

/* Corre la lógica REAL contra el árbol de mentira. */
function correrLogica(src, metadata) {
  const caja = {
    window: { electronAPI: hacerApi(arbol(), metadata) },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    URLSearchParams: URLSearchParams,
    module: { exports: {} }, exports: {}
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(src, caja, { filename: 'reportes-accidentes-logic.js' });
  return caja.window.ReportesAccidentesComponent;
}

/* Corre el extractor REAL (sin tocar la base, sin electron). */
function correrExtractor(src) {
  const caja = {
    module: { exports: {} }, exports: {},
    require: function (id) {
      if (id === './pdfjs-shim') return require(F_SHIM);
      return require(id);
    },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    __filename: F_EXTRACTOR,
    __dirname: path.dirname(F_EXTRACTOR)
  };
  caja.globalThis = caja;
  vm.createContext(caja);
  vm.runInContext(src, caja, { filename: 'furatExtractor.js' });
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

/* ── Los checks ─────────────────────────────────────────────────────────── */

async function evaluar(f, conMordidas) {
  const c = [];
  const ok = (n, cond, extra) => c.push({ name: n, ok: !!cond, extra: extra });

  const html = f.html, css = f.css, js = f.js, logic = f.logic, bridge = f.bridge, preload = f.preload;

  /* ══════════════ A. EL EXTRACTOR ══════════════ */
  let ex = null;
  try { ex = correrExtractor(f.extractor); } catch (e) { ex = null; }
  ok('A0 el extractor carga (sintaxis valida y sin electron)', !!ex);
  if (ex) {
    const map = ex._internal.mapearTipo;
    const grav = ex._internal.mapearGravedad;

    ok('A1 el extractor expone extractFuratMetadata (la API que usa el puente)',
      typeof ex.extractFuratMetadata === 'function');

    /* El MECANISMO es el tipo (decisión del owner del 7-dic-2026). */
    const MECANISMOS = {
      'PISADAS, CHOQUES O GOLPES': 'golpe',
      'CAIDA DE PERSONAS': 'caida',
      'CAIDA DE OBJETOS': 'golpe',
      'SOBREESFUERZO, ESFUERZO EXCESIVO O FALSO': 'esfuerzo',
      'EXPOSICION O CONTACTO CON TEMPERATURA EX': 'exposicion',
      'EXPOSICION O CONTACTO CON SUSTANCIAS NOC': 'exposicion',
      'EXPOSICION O CONTACTO CON LA ELECTRICIDAD': 'exposicion',
      'APLASTAMIENTO POR PRENSA': 'atrapamiento',
      'CORTADA CON CUCHILLO': 'corte',
      'QUEMADURA POR CALOR': 'quemadura',
      'MOVIMIENTO IZQUIERDO': 'otro'
    };
    const tipos = Object.keys(MECANISMOS).map(m => map(m) + '=' + MECANISMOS[m]);
    ok('A2 el mecanismo se mapea al tipo que la UI ya traduce (caida|golpe|atrapamiento|corte|quemadura|esfuerzo|exposicion|otro)',
      Object.keys(MECANISMOS).every(m => map(m) === MECANISMOS[m]), tipos.join(' · '));

    /* La LESIÓN es la gravedad, en el orden que decidió el owner. */
    const LESIONES = {
      'GOLPE O CONTUSION O APLASTAMIENTO': 'leve',
      'HERIDA': 'moderado',
      'TORCEDURA, ESGUINCE, DESGARRO MUSCULAR,': 'leve',
      'QUEMADURA': 'moderado',
      'EFECTO DEL TIEMPO, DEL CLIMA U OTRO RELA': 'leve',
      'OTRO Lumbalgia': 'moderado',
      'OTRO Esguince': 'leve',
      'OTRO CAIDA DE PERSONA': 'moderado',
      'OTRO Proyeccion de Particulas': 'moderado',
      'EFECTO DE LA ELECTRICIDAD': 'moderado',
      'TRAUMA SUPERFICIAL': 'leve',
      'LUXACION': 'grave',
      'FRACTURA': 'grave',
      'CONMOCION O TRAUMA INTERNO': 'grave'
    };
    const gravs = Object.keys(LESIONES).map(l => grav(l, false) + '=' + LESIONES[l]);
    ok('A3 la lesion se mapea a la gravedad (leve|moderado|grave|mortal) con el orden del owner (leve -> moderado -> grave)',
      Object.keys(LESIONES).every(l => grav(l, false) === LESIONES[l]), gravs.join(' · '));

    ok('A4 si el accidente genero muerte, la gravedad es mortal (pasa por encima de la lesion)',
      grav('HERIDA', true) === 'mortal' && grav('FRACTURA', true) === 'mortal');

    ok('A5 la fecha del PDF (DD/MM/AAAA) sale en el formato que el <input type="date"> entiende (YYYY-MM-DD)',
      ex._internal.leerFecha(['Fecha y Hora del Accidente', '22/01/2018 7:40:00 AM']) === '2018-01-22',
      ex._internal.leerFecha(['Fecha y Hora del Accidente', '22/01/2018 7:40:00 AM']));

    ok('A6 el SI/NO de la muerte se lee sin inventar (SI -> true, NO -> false, ausente -> null)',
      ex._internal.leerMuerte(['El Accidente genero Muerte', 'SI']) === true &&
      ex._internal.leerMuerte(['El Accidente genero Muerte', 'NO']) === false &&
      ex._internal.leerMuerte(['El Accidente genero Muerte']) === null);

    const bloque = ex._internal.leerBloque(
      ['Observaciones', '', 'Todos los Derechos Reservados Colmena Seguros', '', 'Resumen Del Caso:', 'Esta en Riesgo La Vida del Accidentado:NO'],
      'observaciones');
    ok('A7 las Observaciones NO se pierden cuando el pie de pagina esta en el medio (Colmena Seguros)',
      (bloque || '').indexOf('Resumen Del Caso') !== -1, bloque);

    ok('A8 el extractor NO inventa: lo que el PDF no tiene, queda vacio',
      map(null) === null && grav(null, null) === null &&
      ex._internal.leerFecha([]) === null && ex._internal.leerValor([], 'tipo de lesion') === null);

    const TIPOS_UI = ['caida', 'golpe', 'atrapamiento', 'corte', 'quemadura', 'esfuerzo', 'exposicion', 'otro'];
    const NIVELES_UI = ['leve', 'moderado', 'grave', 'mortal'];
    ok('A9 el extractor nunca devuelve un valor que la UI no tiene (los 8 tipos y los 4 niveles)',
      Object.keys(MECANISMOS).every(m => TIPOS_UI.indexOf(map(m)) !== -1) &&
      Object.keys(LESIONES).every(l => NIVELES_UI.indexOf(grav(l, false)) !== -1) &&
      NIVELES_UI.indexOf(grav('HERIDA', true)) !== -1);

    ok('A10 el extractor usa el shim de PDF que YA usa el main process (sin dependencias nuevas)',
      f.extractor.includes("require('./pdfjs-shim')") && f.extractor.includes('PDFParse'));
  }

  /* ══════════════ B. EL PUENTE ══════════════ */
  ok('B1 el puente tiene el handler del extractor',
    bridge.includes("ipcMain.handle('furat:extract-metadata'") &&
    bridge.includes('furatExtractor') && bridge.includes('extractFuratMetadata'));
  ok('B2 el log del puente declara los 10 handlers (contar el nuevo, no dejar el 8)',
    /handlers=10/.test(bridge) && bridge.includes('extract-metadata'));
  ok('B3 el preload expone furatExtractMetadata (la exposicion, no una palabra suelta)',
    /\bfuratExtractMetadata:\s*\(/.test(preload) && preload.includes("'furat:extract-metadata'"));
  ok('B4 el visor enruta la peticion de extraccion',
    logic.includes("case 'furat-extract-metadata'") && logic.includes('furatExtractMetadata'));

  /* ══════════════ C. LA LOGICA (se CORRE, no se lee) ══════════════ */
  let Cls = null;
  try { Cls = correrLogica(f.logic, METADATA); } catch (e) { Cls = null; }
  ok('C0 la logica carga (sintaxis valida)', !!Cls);
  if (Cls) {
    const comp = new Cls({}, 'PRUEBA', '3. Gestion de la Salud', '3.2.1 Reporte de los accidentes de trabajo', function () {});
    const params = {
      companyName: 'PRUEBA',
      moduleName: '3. Gestion de la Salud',
      submoduleName: '3.2.1 Reporte de los accidentes de trabajo'
    };
    const d = await comp.getDashboardData(params);
    const l = await comp.getLibraryData(params);
    const anios = {};
    (d.yearDistribution || []).forEach(function (y) { anios[y.year] = y.count; });

    ok('C1 el Resumen ve los FURAT de DOS niveles (3 PDFs: el de la carpeta de mes, el del año actual y el suelto en la raiz)',
      d.success && d.stats.total === 3, 'total=' + (d.stats && d.stats.total));

    ok('C2 los .xls NO son FURAT: no cuentan en el Resumen (pero la Biblioteca si los muestra)',
      d.stats.total === 3 && l.files.length === 5, 'resumen=' + d.stats.total + ' biblioteca=' + l.files.length);

    ok('C3 el año sale de la CARPETA (2018/Enero), no del nombre del archivo',
      anios['2018'] === 1, JSON.stringify(anios));

    ok('C4 la fecha REAL del accidente (accident_date de la metadata) manda sobre la carpeta',
      anios['2015'] === 1 && anios['2023'] === undefined, JSON.stringify(anios));

    ok('C5 los 4 stats del Resumen: total, año actual, mes actual y carpetas',
      d.stats.total === 3 && d.stats.currentYear === 1 && d.stats.currentMonth === 1 && d.stats.folders === 2,
      JSON.stringify(d.stats));

    ok('C6 el año actual y el mes actual se cuentan con el año y el mes de la carpeta',
      d.stats.currentYearLabel === String(ANIO) && d.stats.currentMonthLabel === MES_NOM,
      d.stats.currentYearLabel + ' · ' + d.stats.currentMonthLabel);

    ok('C7 la Biblioteca sigue mostrando TODOS los archivos y sus carpetas (no solo los PDF)',
      l.files.length === 5 && l.folders.length === 4, 'archivos=' + l.files.length + ' carpetas=' + l.folders.length);

    ok('C8 los Ultimos reportes son los FURAT (no los .xls de caracterizacion)',
      d.recentReports.length > 0 && d.recentReports.every(function (r) { return /\.pdf$/i.test(r.name); }),
      d.recentReports.map(function (r) { return r.name; }).join(' · '));
  } else {
    ok('C1 el Resumen ve los FURAT de DOS niveles', false, 'la logica no cargo');
  }

  /* ══════════════ D. LA VISTA ══════════════ */
  ok('D1 la Biblioteca tiene el boton "Extraer datos" (con su CSS y su id)',
    html.includes('id="extractFuratBtn"') && html.includes('furat-btn--extract') &&
    css.includes('.furat-btn--extract {') && js.includes("getElementById('extractFuratBtn')"));

  ok('D2 el modal tiene el boton "Guardar y siguiente"',
    html.includes('id="editMetadataModalSaveNext"') && js.includes("getElementById('editMetadataModalSaveNext')"));

  ok('D3 el modal se prellena con el extractor (lee el PDF y llena el formulario)',
    js.includes("callParentAPI('furat-extract-metadata'") && js.includes('aplicarMetadataAlForm'));

  ok('D4 la metadata YA GUARDADA manda: el extractor no se dispara si el reporte ya tiene ficha',
    js.indexOf('if (hayGuardada)') !== -1 &&
    js.indexOf('if (hayGuardada)') < js.indexOf("callParentAPI('furat-extract-metadata'"));

  ok('D5 "Guardar y siguiente" encadena: guarda este y abre el siguiente pendiente',
    js.includes('furatColaExtraccion.shift()') && js.includes('openEditMetadataModal(siguiente)'));

  ok('D6 cancelar CORTA la cadena (no queda ningun pendiente abierto)',
    /function furatCancelarExtraccion\(\)\s*\{\s*furatColaExtraccion = \[\];/.test(js) &&
    js.includes("addEventListener('click', furatCancelarExtraccion)"));

  ok('D7 el boton "Extraer datos" arma la cola con los PDF que NO tienen metadata',
    js.includes('function furatPendientesDeMetadata()') && js.includes('furatColaExtraccion = pendientes.slice()'));

  ok('D8 hay una accion por fila para editar la metadata (sin click derecho)',
    js.includes("action === 'metadata'") && js.includes('data-action="metadata"'));

  ok('D9 el modal le dice al owner de donde salieron los datos',
    html.includes('id="editMetadataSourceHint"') && js.includes('furatPistaDeOrigen'));

  ok('D10 el extractor se pide solo para los PDF (un .xls no se intenta leer)',
    /\.pdf\$\/i\.test\(f\.name/.test(js));

  ok('D11 el visor y la logica siguen con sintaxis valida',
    (function () { try { new Function(js); return true; } catch (e) { return false; } })() &&
    (function () { try { new Function(logic); return true; } catch (e) { return false; } })());

  /* ══════════════ E. LAS MORDIDAS ══════════════ */
  if (conMordidas) {
    const MUT = [
      ['la logica deja de bajar a las carpetas de mes (vuelve al bug de 1 nivel)',
        { logic: l => mutar(l, 'await scanFuratFolder(sub, depth + 1,\n                        this.heredaPeriodo(periodo, this.periodoDeCarpeta(sub.name)));', '// sin recursion') }],
      ['la logica cuenta los .xls como FURAT',
        { logic: l => mutar(l, "if (ext !== 'pdf') return;   // el FURAT es PDF", '// sin filtro de pdf') }],
      ['la logica deja de heredar el año de la carpeta del año',
        { logic: l => mutar(l, 'year: periodo.year,', 'year: null,') }],
      ['la logica ignora la fecha real del accidente (accident_date)',
        { logic: l => mutar(l, 'if (meta && meta.accident_date) {', 'if (false && meta && meta.accident_date) {') }],
      ['el extractor cambia el tipo de la caida',
        { extractor: e => mutar(e, "tipo: 'caida',", "tipo: 'otro',") }],
      ['el extractor cambia el tipo del golpe',
        { extractor: e => mutar(e, "tipo: 'golpe',", "tipo: 'otro',") }],
      ['el extractor inventa una gravedad donde no la hay',
        { extractor: e => mutar(e, 'if (!lesion) return null;', "if (!lesion) return 'leve';") }],
      ['el extractor deja de marcar la muerte como mortal',
        { extractor: e => mutar(e, "if (generoMuerte === true) return 'mortal';", "if (generoMuerte === false) return 'mortal';") }],
      ['el extractor devuelve la fecha sin convertirla',
        { extractor: e => mutar(e, "return anio + '-' + mes + '-' + dia;", 'return v;') }],
      ['el extractor corta la descripcion con el pie de pagina',
        { extractor: e => mutar(e, 'if (PIES.some(function (c) { return n.indexOf(c) !== -1; })) continue;', '') }],
      ['el puente pierde el handler del extractor',
        { bridge: b => mutar(b, "ipcMain.handle('furat:extract-metadata'", "ipcMain.handle('furat:extract-metadataX'") }],
      ['el preload pierde la exposicion',
        { preload: p => mutar(p, 'furatExtractMetadata:', 'furatExtractMetadataX:') }],
      ['la logica pierde la ruta del extractor',
        { logic: l => mutar(l, "case 'furat-extract-metadata':", "case 'furat-extract-metadataX':") }],
      ['la vista pierde el boton "Extraer datos"',
        { html: h => mutar(h, 'id="extractFuratBtn"', 'id="extractFuratBtnX"') }],
      ['la vista pierde el boton "Guardar y siguiente"',
        { html: h => mutar(h, 'id="editMetadataModalSaveNext"', 'id="editMetadataModalSaveNextX"') }],
      ['la vista deja de pedir la extraccion (el modal queda vacio)',
        { js: j => mutar(j, "callParentAPI('furat-extract-metadata'", "callParentAPI('furat-extract-metadataX'") }],
      ['la cadena deja de abrir el siguiente',
        { js: j => mutar(j, 'openEditMetadataModal(siguiente);', '/* abierto perdido */') }],
      ['cancelar ya no corta la cadena',
        { js: j => mutar(j, 'function furatCancelarExtraccion() {\n    furatColaExtraccion = [];', 'function furatCancelarExtraccion() {') }],
      ['la accion por fila desaparece',
        { js: j => mutar(j, "action === 'metadata'", "action === 'metadataX'") }],
      ['la pista de origen desaparece',
        { html: h => mutar(h, 'id="editMetadataSourceHint"', 'id="editMetadataSourceHintX"') }]
    ];

    let vacios = 0, detectados = 0;
    for (const m of MUT) {
      const mutado = Object.assign({}, f);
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
      const c2 = await evaluar(mutado, false);
      const fallos2 = c2.filter(function (x) { return !x.ok; });
      if (fallos2.length > 0) detectados++;
      else console.log('FAIL MORDIDA NO DETECTADA: ' + m[0]);
    }

    ok('E1 ninguna mordida quedo vacia', vacios === 0, 'vacias=' + vacios);
    ok('E2 las ' + MUT.length + ' mordidas ponen el test en rojo', detectados === MUT.length,
      'detectadas=' + detectados + ' de ' + MUT.length);
  }

  return c;
}

/* ── Correr ─────────────────────────────────────────────────────────────── */

function leer(ruta) {
  return fs.readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');
}

(async function () {
  const archivos = {
    html: leer(F_HTML),
    css: leer(F_CSS),
    js: leer(F_JS),
    logic: leer(F_LOGIC),
    bridge: leer(F_BRIDGE),
    preload: leer(F_PRELOAD),
    extractor: leer(F_EXTRACTOR)
  };

  const c = await evaluar(archivos, true);
  const fallos = c.filter(function (x) { return !x.ok; });

  console.log('');
  c.forEach(function (x) {
    console.log((x.ok ? '[OK  ] ' : '[FALLA] ') + x.name + (x.extra ? '  ->  ' + x.extra : ''));
  });
  console.log('');
  console.log(c.length - fallos.length + '/' + c.length + ' checks OK');
  console.log(fallos.length === 0
    ? 'OK: el 3.2.1 ve sus FURAT, los lee del PDF y deja la metadata lista para guardar'
    : 'FALLOS: ' + fallos.length + ' checks en rojo');
  process.exit(fallos.length === 0 ? 0 : 1);
})();
