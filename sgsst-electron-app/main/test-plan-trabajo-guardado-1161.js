/* ============================================================
 * K+AIR · Test propio — Errores de consola del Plan de Trabajo y de las hojas (📦1161)
 * ============================================================
 * El owner pegó el registro de la consola de la app y vio tres errores:
 *
 *   1. `/C:/assets/css/google-fonts.css:1 Failed to load resource: net::ERR_FILE_NOT_FOUND`
 *      `/C:/assets/css/font-awesome.min.css:1  Failed to load resource: net::ERR_FILE_NOT_FOUND`
 *      → Los HTML que se cargan con fetch + innerHTML (el portal del Plan y el de
 *        Rendición) quedan en el DOCUMENTO PRINCIPAL, así que su ruta relativa
 *        tiene que ser la de la raíz de la app (`assets/css/...`). Con la ruta
 *        `../../../assets/css/...` resolvía a la raíz de la unidad C:.
 *
 *   2. `Uncaught (in promise) Error: Archivo no encontrado`
 *      → El guardado armaba el nombre del archivo A MANO con `.xlsx`, pero el
 *        plan del cliente es `.xls`: ese archivo nunca existió. Y como la
 *        promesa no tenía `catch`, el error salía crudo en la consola y el
 *        usuario no se enteraba de que su cambio NO se guardó.
 *
 *   3. `[PLAN] Auto-repair omitido: No se encontró hoja en el archivo`
 *      → La reparación solo aplica a los `.xlsx`; con un `.xls` no hay nada que
 *        reparar y el aviso asustaba sin motivo.
 *
 * Este test comprueba, sobre el código REAL (el JS del módulo ejecutado en un vm
 * y el main.js real):
 *
 *   A. El guardado usa el nombre REAL del archivo de la carpeta.
 *   B. Un fallo al guardar NO queda como promesa sin manejar y vuelve el motivo.
 *   C. El aviso al usuario dice POR QUÉ no se pudo guardar.
 *   D. La reparación solo se intenta con un `.xlsx`.
 *   E. El proceso principal trabaja sobre una COPIA `.xlsx` del `.xls` (📦1166):
 *      el original no se toca y la copia se verifica.
 *   F. Las hojas de los HTML inyectados apuntan a la raíz de la app, y el que
 *      vive en un iframe conserva su ruta propia.
 *   G. MORDIDAS: 8 mutaciones sobre el código real; cada una tiene que poner
 *      el test en rojo. Las mutaciones se hacen EN MEMORIA (una copia): el
 *      archivo del repo no se toca.
 *
 * Correr con: node main/test-plan-trabajo-guardado-1161.js
 * ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const F_PLAN = path.join(ROOT, 'modules', 'gestion-integral', 'plan-trabajo', 'plan-view.html');
/* 📦1190 · cargarAnio vive en el motor compartido (plan-datos.js). */
const F_DATOS = path.join(ROOT, 'modules', 'gestion-integral', 'plan-trabajo', 'plan-datos.js');
const F_MAIN = path.join(ROOT, 'main.js');
const F_RENDERER = path.join(ROOT, 'renderer.js');
const HTMLS = {
  rendicionHome: path.join(ROOT, 'modules', 'gestion-integral', 'rendicion-cuentas', 'rendicion-home.html'),
  rendicionCuentas: path.join(ROOT, 'modules', 'gestion-integral', 'rendicion-cuentas', 'rendicion-cuentas.html'),
  planHome: path.join(ROOT, 'modules', 'gestion-integral', 'plan-trabajo', 'plan-home.html'),
  planView: path.join(ROOT, 'modules', 'gestion-integral', 'plan-trabajo', 'plan-view.html'),
  inducciones: path.join(ROOT, 'modules', 'recursos', 'inducciones', 'inducciones-view.html')
};

// El plan real del cliente (nombre VERBATIM de la carpeta) es .xls:
// "GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xls". Eso es lo que motivó el error.
const NOMBRE_XLS = 'GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xls';
const NOMBRE_XLSX_FALSO = 'GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xlsx';
const CARPETA = 'G:/plan/2.4.1 Plan de Trabajo Anual';

/* ── Utilidades ─────────────────────────────────────────────────────────── */

// Extrae una función de primer nivel del HTML: desde la línea donde empieza
// hasta la línea que es exactamente '}' en la columna 0.
function extraerBloque(src, nombre) {
  const lineas = src.split('\n');
  const re = new RegExp('^(async\\s+)?function\\s+' + nombre + '\\s*\\(');
  let ini = -1;
  for (let i = 0; i < lineas.length; i++) {
    if (re.test(lineas[i])) { ini = i; break; }
  }
  if (ini < 0) return '';
  for (let j = ini + 1; j < lineas.length; j++) {
    // renderer.js es CRLF: la linea viene con el \r pegado.
    if (lineas[j].replace(/\r$/, '') === '}') {
      return lineas.slice(ini, j + 1).join('\n').replace(/\r\n/g, '\n');
    }
  }
  return '';
}

/* 📦1190 · El guardado y el persistido son de la vista; cargarAnio es del
   motor compartido (plan-datos.js), que ahora usan las DOS pantallas. */
function bloquesDelPlan(srcVista, srcDatos) {
  const deLaVista = ['saveToExcel', 'persistEstadoMes']
    .map(n => extraerBloque(srcVista, n)).filter(Boolean).join('\n');
  const delMotor = extraerBloque(srcDatos, 'cargarAnio');
  return deLaVista + '\n' + delMotor;
}

function armarVm(bloques, fx) {
  const sandbox = {
    console: { log: function () {}, warn: function () {}, error: function () {} },
    setTimeout: function (fn, ms) { fx.timers.push({ fn: fn, ms: ms }); return fx.timers.length; },
    clearTimeout: function () {},
    Math: Math, JSON: JSON, String: String, Number: Number, Array: Array, Object: Object, Date: Date,
    REAL: fx.REAL,
    anioSel: fx.anioSel,
    callParentAPI: fx.callParentAPI,
    toast: fx.toast,
    processExcelBuffer: fx.processExcelBuffer,
    rebuildFromData: fx.rebuildFromData
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(bloques, sandbox, { filename: 'plan-view.html' });
  return sandbox;
}

function realBase(nombreArchivo) {
  return {
    demo: false,
    isSaving: false,
    saveTimer: null,
    submodulePath: CARPETA,
    availableFilesMap: { '2026': nombreArchivo },
    periodsData: { '2026': [] }
  };
}

/* ── La evaluación (corre sobre cualquier par de fuentes: la real o la mutada) ── */

async function evaluar(planSrc, mainSrc, htmls, rendererSrc, datosSrc) {
  const checks = [];
  const ok = (name, cond, extra) => checks.push({ name: name, ok: !!cond, extra: extra });

  const bloques = bloquesDelPlan(planSrc, datosSrc);
  ok('A0 se encontraron las 3 funciones del modulo', bloques.split('\n').length > 40, 'bloques: ' + bloques.length);

  /* ── A y B: el nombre real del archivo y el fallo sin promesa suelta ── */
  {
    const llamadas = [];
    const toasts = [];
    const fx = {
      REAL: realBase(NOMBRE_XLS),
      anioSel: 2026,
      timers: [],
      callParentAPI: function (type, payload) {
        llamadas.push({ type: type, payload: payload });
        return Promise.reject(new Error('Archivo no encontrado'));
      },
      toast: function (msg, kind) { toasts.push({ msg: msg, kind: kind }); },
      processExcelBuffer: function () { return { '2026': [] }; },
      rebuildFromData: function () {}
    };
    const s = armarVm(bloques, fx);
    let res = null, lanzo = null;
    try { res = await s.saveToExcel(); } catch (e) { lanzo = e; }

    ok('A1 el guardado NO lanza (no queda una promesa sin manejar)', lanzo === null,
      lanzo ? ('lanzo: ' + lanzo.message) : '');
    ok('A2 el fallo vuelve como resultado con el motivo',
      !!res && res.success === false && res.error === 'Archivo no encontrado',
      JSON.stringify(res));
    const llamada = llamadas.filter(c => c.type === 'update-plan-trabajo-excel')[0];
    ok('A3 el guardado usa el nombre REAL del archivo de la carpeta',
      !!llamada && llamada.payload.filePath === CARPETA + '/' + NOMBRE_XLS,
      llamada ? llamada.payload.filePath : 'no llamo al padre');
    ok('A4 el guardado NO inventa un nombre .xlsx que no existe',
      !!llamada && llamada.payload.filePath.indexOf(NOMBRE_XLSX_FALSO) === -1,
      llamada ? llamada.payload.filePath : '');

    /* ── C: el aviso dice por que ── */
    const fx2 = {
      REAL: realBase(NOMBRE_XLS),
      anioSel: 2026,
      timers: [],
      callParentAPI: function (type, payload) {
        llamadas.push({ type: type, payload: payload });
        return Promise.reject(new Error('Archivo no encontrado'));
      },
      toast: function (msg, kind) { toasts.push({ msg: msg, kind: kind }); },
      processExcelBuffer: function () { return { '2026': [] }; },
      rebuildFromData: function () {}
    };
    const s2 = armarVm(bloques, fx2);
    try { await s2.persistEstadoMes({ _ref: { months: new Array(12).fill('') } }, 12, 'C'); }
    catch (e) { /* si el catch del guardado esta roto, aqui revienta: lo mide A1 */ }
    const aviso = toasts[toasts.length - 1];
    ok('C1 al marcar un mes se avisa al usuario', !!aviso, 'toasts: ' + toasts.length);
    ok('C2 el aviso dice el motivo real (no un "error al guardar" a secas)',
      !!aviso && aviso.msg.indexOf('Archivo no encontrado') !== -1,
      aviso ? aviso.msg : '');
    ok('C3 el aviso ya no es el mensaje viejo genérico',
      !!aviso && aviso.msg.indexOf('Error al guardar los cambios. Intente nuevamente.') === -1,
      aviso ? aviso.msg : '');
  }

  /* ── D: la reparación solo con .xlsx ── */
  {
    function correrCarga(nombreArchivo) {
      const tipos = [];
      const fx = {
        REAL: realBase(nombreArchivo),
        anioSel: 2026,
        timers: [],
        callParentAPI: function (type, payload) {
          tipos.push(type);
          if (type === 'get-file-path') return Promise.resolve({ success: true, path: CARPETA + '/' + nombreArchivo });
          if (type === 'read-excel-file') return Promise.resolve({ success: true, data: 'buffer' });
          return Promise.resolve({ success: true });
        },
        toast: function () {},
        processExcelBuffer: function () { return { '2026': [] }; },
        rebuildFromData: function () {}
      };
      const s = armarVm(bloques, fx);
      return s.cargarAnio('2026').then(() => tipos);
    }
    const conXls = await correrCarga(NOMBRE_XLS);
    const conXlsx = await correrCarga('GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xlsx');

    ok('D1 con un .xls NO se intenta la reparación (no tiene nada que reparar)',
      conXls.indexOf('repair-plan-trabajo-excel') === -1, conXls.join(','));
    ok('D2 con un .xls el archivo se lee igual', conXls.indexOf('read-excel-file') !== -1, conXls.join(','));
    ok('D3 con un .xlsx la reparación sí se intenta',
      conXlsx.indexOf('repair-plan-trabajo-excel') !== -1, conXlsx.join(','));
  }

  /* ── E: el proceso principal trabaja sobre una COPIA .xlsx del .xls (📦1166) ──
     En la 📦1161 el handler RECHAZABA el .xls (el que escribe es ExcelJS y solo
     entiende .xlsx). La 📦1166 cambió la regla por decisión del owner: el .xls del
     cliente NO se convierte (deformaría el documento oficial); se crea una COPIA
     .xlsx al lado, se verifica y el trabajo se hace sobre la copia. ── */
  {
    const iHandler = mainSrc.indexOf("ipcMain.handle('update-plan-trabajo-excel'");
    ok('E0 existe el handler update-plan-trabajo-excel', iHandler >= 0);
    const bloque = iHandler >= 0 ? mainSrc.slice(iHandler, iHandler + 9000) : '';
    const iCopia = bloque.indexOf("extPlan === '.xls'");
    const iLee = bloque.indexOf('workbook.xlsx.readFile(archivoAGuardar)');
    ok('E1 con un .xls el handler lee la COPIA, no el archivo original',
      iCopia >= 0 && iLee >= 0,
      'copia: ' + iCopia + ' | lectura: ' + iLee);
    ok('E2 el motivo que devuelve dice qué formatos se pueden guardar',
      bloque.indexOf('Formato de archivo no soportado') !== -1 &&
      bloque.indexOf('.xls o .xlsx') !== -1);
    ok('E3 el handler tiene la rama del .xls (trabaja sobre la copia)',
      bloque.indexOf("extPlan === '.xls'") !== -1);
  }

  /* ── F: las rutas de las hojas ── */
  {
    ok('F1 el portal de Rendición apunta a la raíz de la app',
      htmls.rendicionHome.indexOf('href="assets/css/google-fonts.css"') !== -1 &&
      htmls.rendicionHome.indexOf('../../../assets/css/') === -1);
    ok('F2 el formulario de Rendición apunta a la raíz de la app',
      htmls.rendicionCuentas.indexOf('href="assets/css/google-fonts.css"') !== -1 &&
      htmls.rendicionCuentas.indexOf('../../../assets/css/') === -1);
    ok('F3 el portal del Plan apunta a la raíz de la app',
      htmls.planHome.indexOf('href="assets/css/font-awesome.min.css"') !== -1 &&
      htmls.planHome.indexOf('../../../assets/css/') === -1);
    ok('F4 el módulo del cronograma (vive en un iframe) conserva su ruta propia',
      htmls.planView.indexOf('href="../../../assets/css/google-fonts.css"') !== -1);

    ok('F5 el módulo de Inducciones (se inyecta entero) apunta a la raíz de la app',
      htmls.inducciones.indexOf('href="assets/css/google-fonts.css"') !== -1 &&
      htmls.inducciones.indexOf('../../../assets/css/') === -1);

    // El resolver del renderer: se EJECUTA, no se mira.
    const fnResolver = extraerBloque(rendererSrc, 'resolverUrlContraArchivo');
    ok('F6 el renderer tiene el resolver de rutas contra el archivo',
      fnResolver.indexOf('new URL(ruta, urlArchivo)') !== -1);
    let resuelto = '';
    try {
      const sb = { URL: URL, Math: Math };
      sb.globalThis = sb;
      vm.createContext(sb);
      vm.runInContext(fnResolver, sb, { filename: 'renderer.js' });
      resuelto = sb.resolverUrlContraArchivo(
        '../../../assets/css/google-fonts.css',
        'file:///C:/app/modules/gestion-salud/ausentismo/informe-pri-builder.html');
    } catch (e) { resuelto = 'ERROR: ' + e.message; }
    ok('F7 el resolver lleva la hoja a la raíz de la app (no a /C:/assets)',
      resuelto === 'file:///C:/app/assets/css/google-fonts.css', resuelto);

    ok('F8 el renderer resuelve el href CRUDO del link y el src CRUDO del script',
      rendererSrc.indexOf("resolverUrlContraArchivo(style.getAttribute('href'), urlArchivo)") !== -1 &&
      rendererSrc.indexOf("resolverUrlContraArchivo(oldScript.getAttribute('src'), urlArchivo)") !== -1);
  }

  return checks;
}

/* ── Mordidas ────────────────────────────────────────────────────────────── */

function mutar(texto, de, a) {
  const n = texto.split(de).length - 1;
  if (n !== 1) throw new Error('el ancla de la mordida aparece ' + n + ' veces: ' + de.slice(0, 60));
  const salida = texto.split(de).join(a);
  if (salida === texto) throw new Error('la mordida no cambio nada: ' + de.slice(0, 60));
  return salida;
}

/* ── Arranque ───────────────────────────────────────────────────────────── */

(async function () {
  const planSrc = fs.readFileSync(F_PLAN, 'utf8');
  const datosSrc = fs.readFileSync(F_DATOS, 'utf8');
  const mainSrc = fs.readFileSync(F_MAIN, 'utf8');
  const rendererSrc = fs.readFileSync(F_RENDERER, 'utf8');
  const htmls = {
    rendicionHome: fs.readFileSync(HTMLS.rendicionHome, 'utf8'),
    rendicionCuentas: fs.readFileSync(HTMLS.rendicionCuentas, 'utf8'),
    planHome: fs.readFileSync(HTMLS.planHome, 'utf8'),
    planView: fs.readFileSync(HTMLS.planView, 'utf8'),
    inducciones: fs.readFileSync(HTMLS.inducciones, 'utf8')
  };

  const checks = await evaluar(planSrc, mainSrc, htmls, rendererSrc, datosSrc);

  /* ── G: las mordidas ──────────────────────────────────────────────────── */
  const MORDIDAS = [
    {
      n: 'el guardado vuelve a armar el nombre a mano (.xlsx)',
      quieto: 'A3/A4',
      aplicar: function (f) {
        f.plan = mutar(f.plan,
          "var archivoPlan = REAL.availableFilesMap[year] || ('GI-FO-045 PLAN DE TRABAJO ANUAL ' + year + ' SST.xlsx');",
          "var archivoPlan = 'GI-FO-045 PLAN DE TRABAJO ANUAL ' + year + ' SST.xlsx';");
      }
    },
    {
      n: 'el fallo al guardar vuelve a dispararse como error (sin catch)',
      quieto: 'A1/A2',
      aplicar: function (f) {
        f.plan = mutar(f.plan,
          "    return { success: false, error: motivo };",
          "    throw err;");
      }
    },
    {
      n: 'el aviso vuelve al mensaje viejo genérico',
      quieto: 'C2/C3',
      aplicar: function (f) {
        f.plan = mutar(f.plan,
          "    var motivo = (result && result.error) ? result.error : 'intente nuevamente';\n    toast('No se pudo guardar el cambio en el Excel: ' + motivo, 'warn');",
          "    toast('Error al guardar los cambios. Intente nuevamente.', 'warn');");
      }
    },
    {
      n: 'la reparación se vuelve a intentar con cualquier archivo',
      quieto: 'D1',
      aplicar: function (f) {
        f.datos = mutar(f.datos, "if (/\\.xlsx$/i.test(fileName)){", "if (true){");
      }
    },
    {
      n: 'la reparación deja de correr con los .xlsx',
      quieto: 'D3',
      aplicar: function (f) {
        f.datos = mutar(f.datos, "if (/\\.xlsx$/i.test(fileName)){", "if (false){");
      }
    },
    {
      n: 'el proceso principal vuelve a rechazar el .xls (deja de trabajar sobre la copia)',
      quieto: 'E1/E3',
      aplicar: function (f) {
        f.main = mutar(f.main,
          "    if (extPlan === '.xls') {",
          "    if (false) {");
      }
    },
    {
      n: 'el portal de Rendición vuelve a la ruta rota',
      quieto: 'F1',
      aplicar: function (f) {
        f.htmls.rendicionHome = mutar(f.htmls.rendicionHome,
          'href="assets/css/google-fonts.css"', 'href="../../../assets/css/google-fonts.css"');
      }
    },
    {
      n: 'el portal del Plan vuelve a la ruta rota',
      quieto: 'F3',
      aplicar: function (f) {
        f.htmls.planHome = mutar(f.htmls.planHome,
          'href="assets/css/font-awesome.min.css"', 'href="../../../assets/css/font-awesome.min.css"');
      }
    },
    {
      n: 'el módulo de Inducciones vuelve a la ruta rota',
      quieto: 'F5',
      aplicar: function (f) {
        f.htmls.inducciones = mutar(f.htmls.inducciones,
          'href="assets/css/google-fonts.css"', 'href="../../../assets/css/google-fonts.css"');
      }
    },
    {
      n: 'el renderer vuelve a copiar el href YA resuelto (el que pide /C:/assets)',
      quieto: 'F8',
      aplicar: function (f) {
        f.renderer = mutar(f.renderer,
          "resolverUrlContraArchivo(style.getAttribute('href'), urlArchivo)",
          'style.href');
      }
    },
    {
      n: 'el renderer deja de resolver el src del script',
      quieto: 'F8',
      aplicar: function (f) {
        f.renderer = mutar(f.renderer,
          "resolverUrlContraArchivo(oldScript.getAttribute('src'), urlArchivo)",
          'oldScript.src');
      }
    }
  ];

  let mordidasVacias = 0, mordidasMuertas = 0;
  for (const m of MORDIDAS) {
    const copia = { plan: planSrc, datos: datosSrc, main: mainSrc, renderer: rendererSrc, htmls: Object.assign({}, htmls) };
    try {
      m.aplicar(copia);
    } catch (e) {
      mordidasVacias++;
      console.log('FAIL MORDIDA VACÍA (' + m.n + '): ' + e.message);
      continue;
    }
    let ev;
    try {
      ev = await evaluar(copia.plan, copia.main, copia.htmls, copia.renderer, copia.datos);
    } catch (e) {
      console.log('FAIL MORDIDA NO MUERDE (no se pudo evaluar: ' + m.n + '): ' + e.message);
      continue;
    }
    const fallen = ev.filter(c => !c.ok);
    const quietoOk = fallen.length > 0 &&
      fallen.some(c => m.quieto.split('/').some(q => c.name.indexOf(q) !== -1));
    if (quietoOk) mordidasMuertas++;
    else console.log('FAIL MORDIDA NO MUERDE: ' + m.n + ' (cayeron: ' + fallen.map(c => c.name).join(' | ') + ')');
  }
  checks.push({ name: 'G1 ninguna mordida quedó vacía', ok: mordidasVacias === 0, extra: 'vacías: ' + mordidasVacias });
  checks.push({ name: 'G2 las ' + MORDIDAS.length + ' mordidas ponen el test en rojo', ok: mordidasMuertas === MORDIDAS.length, extra: 'muertas: ' + mordidasMuertas + '/' + MORDIDAS.length });

  /* ── Salida ───────────────────────────────────────────────────────────── */
  let failed = 0;
  checks.forEach(function (c) {
    if (c.ok) console.log('[OK  ] ' + c.name);
    else { failed++; console.log('[FAIL] ' + c.name + (c.extra ? ' → ' + c.extra : '')); }
  });
  console.log('\n' + (checks.length - failed) + '/' + checks.length + ' checks OK');
  console.log('OK: ' + (checks.length - failed) + ' · FAIL: ' + failed);
  if (failed) { console.log('❌ ' + failed + ' checks FALLARON'); process.exit(1); }
  console.log('✅ Los errores de consola del Plan de Trabajo y de las hojas quedan corregidos');
})();
