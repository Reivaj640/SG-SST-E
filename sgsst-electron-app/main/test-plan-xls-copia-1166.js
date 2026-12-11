/* ============================================================
 * K+AIR · Test propio — El plan .xls del cliente sobre una COPIA .xlsx (📦1166)
 * ============================================================
 * El plan del cliente es un .xls (BIFF8: "GI-FO-045 PLAN DE TRABAJO ANUAL 2026
 * SST.xls") y el que escribe es ExcelJS, que solo entiende .xlsx. En la 📦1161
 * eso terminó en un "Formato de archivo no soportado": el cambio del usuario
 * se perdía.
 *
 * Decisión del owner: NO se convierte el archivo del cliente (convertir deforma
 * el documento oficial). Se trabaja sobre una COPIA .xlsx en la misma carpeta y
 * el .xls original queda intacto. Y la copia se VERIFICA: tiene que conservar
 * todos los datos del original antes de usarse.
 *
 * Este test corre el CÓDIGO REAL:
 *
 *   A. La conversión: el .xls real del repo -> copia .xlsx, celda a celda.
 *   B. La verificación: detecta un valor, una fórmula y un merge perdidos.
 *   C. El handler REAL (update-plan-trabajo-excel) ejecutado en una caja de
 *      arena contra el .xls real: crea la copia, verifica y guarda ahí.
 *   D. El .xls original queda INTACTO (byte a byte) y la app sigue sobre la copia.
 *   E. La interfaz y el proceso eligen la COPIA cuando están los dos archivos.
 *   F. MORDIDAS: cada defecto tiene que poner el test en rojo. Las mutaciones
 *      se hacen EN MEMORIA (una copia): el archivo del repo no se toca.
 *
 * Correr con: node main/test-plan-xls-copia-1166.js
 * ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const F_MAIN = path.join(ROOT, 'main.js');
const F_PLAN = path.join(ROOT, 'modules', 'gestion-integral', 'plan-trabajo', 'plan-view.html');
/* 📦1190 · La deteccion de archivos (la que prefiere la copia .xlsx) vive en
   el motor compartido (plan-datos.js), que ahora usan las DOS pantallas. */
const F_DATOS = path.join(ROOT, 'modules', 'gestion-integral', 'plan-trabajo', 'plan-datos.js');
const F_XLS = path.join(ROOT, 'utils', 'GI-FO-045 PLAN DE TRABAJO ANUAL 2025 SST.xls');

const XLSX = require(path.join(ROOT, 'node_modules', 'xlsx'));
const ExcelJS = require(path.join(ROOT, 'node_modules', 'exceljs'));

/* ── Utilidades ─────────────────────────────────────────────────────────── */

function contar(src, txt) { return src.split(txt).length - 1; }

function mutar(texto, de, a) {
  const n = contar(texto, de);
  if (n !== 1) throw new Error('el ancla de la mordida aparece ' + n + ' veces: ' + JSON.stringify(de.slice(0, 70)));
  const salida = texto.split(de).join(a);
  if (salida === texto) throw new Error('la mordida no cambio nada: ' + JSON.stringify(de.slice(0, 70)));
  return salida;
}

function sha(archivo) {
  return crypto.createHash('sha256').update(fs.readFileSync(archivo)).digest('hex');
}

/* Extrae el bloque de helpers del 1166 del main.js real */
function extraerHelpers(src) {
  const ini = src.indexOf('// 📦1166 · El plan del cliente es .xls (BIFF8)');
  if (ini < 0) throw new Error('no se encontró el bloque de helpers del 1166');
  const fin = src.indexOf('// Handler para actualizar estados P/C en el Plan de Trabajo', ini);
  if (fin < 0) throw new Error('no se encontró el handler');
  return src.slice(ini, fin);
}

/* Extrae el handler update-plan-trabajo-excel del main.js real.
   OJO: dentro del handler hay un '});' a columna 0 (el forEach de
   actividades), así que el final NO es el primer '});': es el último
   antes del siguiente handler. */
function extraerHandler(src) {
  const ini = src.indexOf("ipcMain.handle('update-plan-trabajo-excel'");
  if (ini < 0) throw new Error('no se encontró el handler update-plan-trabajo-excel');
  const siguiente = src.indexOf('ipcMain.handle(', ini + 10);
  const limite = siguiente > 0 ? siguiente : src.length;
  const fin = src.lastIndexOf('\n});\n', limite);
  if (fin < 0 || fin <= ini) throw new Error('no se encontró el final del handler');
  const bloque = src.slice(ini, fin + 5);
  if (bloque.indexOf('catch (error)') < 0) throw new Error('el handler extraído está incompleto');
  return bloque;
}

/* Arma la caja de arena con el main.js real (helpers + handler) */
function armarMain(srcMain, xlsxReal) {
  const handlers = {};
  const logs = [];
  const sandbox = {
    ipcMain: { handle: function (nombre, fn) { handlers[nombre] = fn; } },
    sendLog: function () { logs.push(Array.prototype.slice.call(arguments)); },
    console: { log: function () {}, warn: function () {}, error: function () {} },
    fs: fs,
    fsp: fs.promises,
    path: path,
    xlsx: xlsxReal,
    require: function (mod) {
      if (mod === 'exceljs') return ExcelJS;
      return require(mod);
    }
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(extraerHelpers(srcMain) + '\n' + extraerHandler(srcMain), sandbox, { filename: 'main.js' });
  return { sandbox: sandbox, handlers: handlers, logs: logs };
}

/* Una carpeta de trabajo con el .xls real copiado dentro */
function prepararCarpeta(base, sub) {
  const dir = path.join(base, sub);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const nombre = 'GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST';
  const xls = path.join(dir, nombre + '.xls');
  fs.copyFileSync(F_XLS, xls);
  return { dir: dir, nombre: nombre, xls: xls, xlsx: path.join(dir, nombre + '.xlsx') };
}

/* Los datos que la interfaz mandaría: una actividad real del plan (fila 10) */
const PERIODS_DATA = {
  '2026': [{
    id: 1,
    type: 'activity',
    level: 4,
    name: 'Revisión y actualización procedimiento de realizacion de examenes ocupacionales.',
    responsible: 'Profesional SST',
    rowIndex: 10,
    months: ['C', '', '', '', '', '', '', '', '', '', '', ''],
    observations: ''
  }]
};

/* Lee un archivo y devuelve sus celdas CON dato (valor + fórmula) */
function celdasConDato(archivo) {
  const wb = XLSX.readFile(archivo, { cellFormula: true, cellStyles: true, cellNF: true });
  const out = {};
  wb.SheetNames.forEach(function (n) {
    const ws = wb.Sheets[n];
    const celdas = {};
    Object.keys(ws).forEach(function (k) {
      if (k.charAt(0) === '!') return;
      const c = ws[k];
      const vacio = (c.v === undefined || c.v === null || c.v === '');
      if (vacio && !c.f) return;
      celdas[k] = { v: c.v, f: c.f || '' };
    });
    out[n] = celdas;
  });
  return { hojas: wb.SheetNames, celdas: out };
}

/* Cuántas fórmulas tiene el archivo */
function cuentaFormulas(archivo) {
  const wb = XLSX.readFile(archivo, { cellFormula: true });
  let n = 0;
  wb.SheetNames.forEach(function (hoja) {
    Object.keys(wb.Sheets[hoja]).forEach(function (k) {
      if (k.charAt(0) !== '!' && wb.Sheets[hoja][k].f) n++;
    });
  });
  return n;
}

/* Los merges del archivo, ordenados */
function mergesDe(archivo) {
  const wb = XLSX.readFile(archivo);
  const out = [];
  wb.SheetNames.forEach(function (hoja) {
    (wb.Sheets[hoja]['!merges'] || []).forEach(function (m) {
      out.push(hoja + '!' + XLSX.utils.encode_range(m));
    });
  });
  return out.sort();
}

/* Extrae una función de primer nivel del HTML del módulo */
function extraerFuncion(src, nombre) {
  const lineas = src.split('\n');
  const re = new RegExp('^(async\\s+)?function\\s+' + nombre + '\\s*\\(');
  let ini = -1;
  for (let i = 0; i < lineas.length; i++) { if (re.test(lineas[i])) { ini = i; break; } }
  if (ini < 0) throw new Error('no se encontró la función ' + nombre);
  for (let j = ini + 1; j < lineas.length; j++) {
    if (lineas[j].replace(/\r$/, '') === '}') return lineas.slice(ini, j + 1).join('\n');
  }
  throw new Error('no se encontró el final de ' + nombre);
}

/* Arma la caja de arena de la INTERFAZ: su saveToExcel real, con el
   proceso principal simulado que devuelve la copia .xlsx. */
function armarPlanVm(srcPlan) {
  const toasts = [];
  const REAL = {
    demo: false, isSaving: false, saveTimer: null,
    submodulePath: 'G:/plan/2.4.1 Plan de Trabajo Anual',
    availableFilesMap: { '2026': 'GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xls' },
    periodsData: { '2026': [] }
  };
  const sandbox = {
    console: { log: function () {}, warn: function () {}, error: function () {} },
    setTimeout: function () { return 0; }, clearTimeout: function () {},
    REAL: REAL,
    anioSel: '2026',
    callParentAPI: function (tipo) {
      if (tipo === 'update-plan-trabajo-excel') {
        return Promise.resolve({ success: true, savedToName: 'GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xlsx', copiaCreada: true });
      }
      return Promise.resolve({ success: false });
    },
    toast: function (msg) { toasts.push(msg); },
    processExcelBuffer: function () { return Promise.resolve({}); },
    rebuildFromData: function () {}
  };
  sandbox.globalThis = sandbox; sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(extraerFuncion(srcPlan, 'saveToExcel'), sandbox, { filename: 'plan-view.html' });
  return { sandbox: sandbox, toasts: toasts };
}

/* Rompe la copia a propósito: un valor, una fórmula y un merge */
function romperCopia(ruta) {
  try {
    const w = XLSX.readFile(ruta, { cellFormula: true });
    const hoja = w.Sheets[w.SheetNames[0]];
    hoja.B10 = { t: 's', v: 'DATO PERDIDO' };
    hoja.P10 = { t: 'n', v: 0, f: 'SUMA()' };
    XLSX.writeFile(w, ruta, { bookType: 'xlsx' });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/* ── Los checks ─────────────────────────────────────────────────────────── */

async function evaluar(f) {
  const c = [];
  const ok = (n, cond, extra) => c.push({ name: n, ok: !!cond, extra: extra });

  const mainSrc = f.main, planSrc = f.plan, datosSrc = f.datos || '';
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ka-1166-'));

  const { sandbox, handlers } = armarMain(mainSrc, XLSX);

  /* ── A. La conversión real ── */
  const carpeta = prepararCarpeta(base, 'a');
  const verifica = sandbox.verificarCopiaPlan(carpeta.xls, carpeta.xls);   /* el .xls contra sí mismo */
  ok('A1 el verificador acepta un archivo consigo mismo',
     verifica.ok === true && verifica.valoresDistintos === 0 && verifica.formulasDistintas === 0,
     JSON.stringify({ ok: verifica.ok, celdas: verifica.celdas }));

  const conv = sandbox.convertirPlanXlsACopia(carpeta.xls, carpeta.xlsx);
  ok('A2 la conversión crea la copia .xlsx y la verifica',
     conv.ok === true && fs.existsSync(carpeta.xlsx), JSON.stringify({ ok: conv.ok, celdas: conv.celdas }));
  ok('A3 la verificación cuenta las celdas con dato del plan real (900)',
     conv.celdas === 900, 'celdas: ' + conv.celdas);
  ok('A4 la verificación no encuentra ninguna diferencia',
     conv.valoresDistintos === 0 && conv.formulasDistintas === 0 && conv.mergesDistintos === 0,
     'valores: ' + conv.valoresDistintos + ' · fórmulas: ' + conv.formulasDistintas + ' · merges: ' + conv.mergesDistintos);
  ok('A5 la copia conserva las 251 fórmulas del plan',
     cuentaFormulas(carpeta.xlsx) === 251 && cuentaFormulas(carpeta.xls) === 251,
     'fórmulas: ' + cuentaFormulas(carpeta.xlsx));

  const orig = celdasConDato(carpeta.xls);
  const copia = celdasConDato(carpeta.xlsx);
  let difVals = 0, difForm = 0, faltantes = 0;
  Object.keys(orig.celdas).forEach(function (hoja) {
    const a = orig.celdas[hoja], b = copia.celdas[hoja] || {};
    Object.keys(a).forEach(function (k) {
      if (!b[k]) { faltantes++; return; }
      if (String(a[k].v) !== String(b[k].v)) difVals++;
      if (String(a[k].f) !== String(b[k].f)) difForm++;
    });
  });
  ok('A6 la copia tiene los MISMOS datos que el .xls (celda a celda)',
     difVals === 0 && difForm === 0 && faltantes === 0 && JSON.stringify(orig.hojas) === JSON.stringify(copia.hojas),
     'valores: ' + difVals + ' · fórmulas: ' + difForm + ' · faltantes: ' + faltantes);
  ok('A7 la copia conserva las celdas combinadas (los 21 merges)',
     JSON.stringify(mergesDe(carpeta.xls)) === JSON.stringify(mergesDe(carpeta.xlsx)),
     mergesDe(carpeta.xls).length + ' vs ' + mergesDe(carpeta.xlsx).length);

  /* ── B. La verificación DETECTA lo que se pierde ── */
  const carpeta2 = prepararCarpeta(base, 'b');
  sandbox.convertirPlanXlsACopia(carpeta2.xls, carpeta2.xlsx);
  const roto = romperCopia(carpeta2.xlsx);
  ok('B0 la copia se pudo abrir para romperla a propósito', roto.ok === true, roto.error || '');

  const det = sandbox.verificarCopiaPlan(carpeta2.xls, carpeta2.xlsx);
  ok('B1 la verificación DETECTA el dato que se perdió',
     det.ok === false && det.valoresDistintos > 0, 'valores distintos: ' + det.valoresDistintos);
  ok('B2 la verificación DETECTA la fórmula que se perdió',
     det.formulasDistintas > 0, 'fórmulas distintas: ' + det.formulasDistintas);
  ok('B3 la verificación dice QUÉ le falta (para que el aviso sea útil)',
     det.diferencias.length > 0, JSON.stringify(det.diferencias.slice(0, 2)));

  /* una conversión que no conserva los datos NO deja la copia a medias */
  const carpeta3 = prepararCarpeta(base, 'c');
  const xlsxRoto = {
    readFile: XLSX.readFile.bind(XLSX),
    writeFile: function (wb, ruta) { fs.writeFileSync(ruta, 'ARCHIVO BASURA'); },
    utils: XLSX.utils
  };
  const main3 = armarMain(f.main, xlsxRoto);
  const convRota = main3.sandbox.convertirPlanXlsACopia(carpeta3.xls, carpeta3.xlsx);
  ok('B4 una conversión que no conserva los datos borra la copia (no queda a medias)',
     convRota.ok === false && !fs.existsSync(carpeta3.xlsx),
     'ok: ' + convRota.ok + ' · existe: ' + fs.existsSync(carpeta3.xlsx));

  /* ── C. El handler REAL con el .xls real ── */
  const carpeta4 = prepararCarpeta(base, 'd');
  const hashAntes4 = sha(carpeta4.xls);
  const main4 = armarMain(f.main, XLSX);
  const res = await main4.handlers['update-plan-trabajo-excel'](null, {
    filePath: carpeta4.xls,
    periodsData: PERIODS_DATA,
    period: '2026'
  });
  ok('C1 el handler guarda con un .xls (antes rechazaba el archivo)',
     res && res.success === true, res && res.error ? res.error : JSON.stringify(res));
  ok('C2 el handler dice qué archivo guardó (la copia .xlsx)',
     res && res.savedToName === carpeta4.nombre + '.xlsx' && String(res.savedTo).toLowerCase().endsWith('.xlsx'),
     res && res.savedToName);
  ok('C3 el handler avisa que la copia se creó y la verificó',
     res && res.copiaCreada === true && res.verificacion && res.verificacion.ok === true && res.verificacion.celdas === 900,
     res && res.verificacion ? ('celdas: ' + res.verificacion.celdas) : 'sin verificación');
  ok('C4 el .xls original quedó INTACTO (byte a byte)',
     sha(carpeta4.xls) === hashAntes4,
     'hash antes ' + hashAntes4.slice(0, 12) + ' · ahora ' + sha(carpeta4.xls).slice(0, 12));
  ok('C5 la copia .xlsx existe al lado del .xls', fs.existsSync(carpeta4.xlsx));
  ok('C6 la marca del usuario quedó en la COPIA',
     (function () {
       const wb = XLSX.readFile(carpeta4.xlsx);
       const h = wb.Sheets[wb.SheetNames[0]];
       return !!(h.D10 && h.D10.v === 'C');
     })(), 'D10 de la copia');
  ok('C7 el .xls NO tiene la marca (sigue siendo el documento oficial)',
     (function () {
       const wb = XLSX.readFile(carpeta4.xls);
       const h = wb.Sheets[wb.SheetNames[0]];
       return !(h.D10 && h.D10.v === 'C');
     })(), 'D10 del .xls');

  const res2 = await main4.handlers['update-plan-trabajo-excel'](null, {
    filePath: carpeta4.xls,
    periodsData: PERIODS_DATA,
    period: '2026'
  });
  ok('C8 el segundo guardado reutiliza la copia (no crea otra)',
     res2 && res2.success === true && res2.copiaCreada === false && fs.existsSync(carpeta4.xlsx),
     'copiaCreada: ' + (res2 && res2.copiaCreada));
  ok('C9 el .xls sigue intacto después del segundo guardado', sha(carpeta4.xls) === hashAntes4);

  /* con un .xlsx se guarda en el sitio (sin copia) */
  const carpeta5 = prepararCarpeta(base, 'e');
  const xlsxPlano = path.join(carpeta5.dir, 'plan normal.xlsx');
  sandbox.convertirPlanXlsACopia(carpeta5.xls, xlsxPlano);
  const main5 = armarMain(f.main, XLSX);
  const res5 = await main5.handlers['update-plan-trabajo-excel'](null, {
    filePath: xlsxPlano,
    periodsData: PERIODS_DATA,
    period: '2026'
  });
  ok('C10 con un .xlsx se guarda en el sitio (no se crea ninguna copia)',
     res5 && res5.success === true && res5.copiaCreada === false && res5.savedToName === 'plan normal.xlsx',
     res5 && res5.savedToName);

  /* un formato que no es ni .xls ni .xlsx se rechaza con motivo */
  const main6 = armarMain(f.main, XLSX);
  const rutaTxt = path.join(carpeta5.dir, 'plan.txt');
  fs.writeFileSync(rutaTxt, 'esto no es un Excel');
  const res6 = await main6.handlers['update-plan-trabajo-excel'](null, {
    filePath: rutaTxt,
    periodsData: PERIODS_DATA,
    period: '2026'
  });
  ok('C11 un formato que no es Excel se rechaza diciendo cuál es',
     res6 && res6.success === false && /plan\.txt/.test(res6.error || ''), res6 && res6.error);

  /* ── D. La app elige la COPIA ── */
  const lista = ['GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xls', 'GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xlsx'];
  ok('D1 el proceso elige la COPIA .xlsx cuando están los dos archivos',
     sandbox.elegirArchivoPlan(lista, '2026') === lista[1], sandbox.elegirArchivoPlan(lista, '2026'));
  ok('D2 el proceso usa el .xls cuando no hay copia',
     sandbox.elegirArchivoPlan([lista[0]], '2026') === lista[0]);
  ok('D3 el proceso no se confunde con el archivo temporal de Excel (~$)',
     sandbox.elegirArchivoPlan(['~$GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xlsx', lista[0]], '2026') === lista[0]);

  /* ── E. El código (lo que no se puede correr) ── */
  ok('E1 el proceso principal ya no rechaza el .xls',
     !/Convertilo a \.xlsx para poder guardar los cambios/.test(mainSrc) &&
     /extPlan === '\.xls'/.test(mainSrc));
  ok('E2 el proceso principal tiene el verificador y el conversor',
     /function verificarCopiaPlan\(/.test(mainSrc) && /function convertirPlanXlsACopia\(/.test(mainSrc));
  ok('E3 la copia se guarda en archivoAGuardar (no en el archivo original)',
     /writeFile\(archivoAGuardar\)/.test(mainSrc) && !/GUARDAR ARCHIVO[\s\S]{0,400}writeFile\(filePath\)/.test(mainSrc));
  ok('E4 la reparación usa el hermano .xls (el del mismo año) como plantilla',
     /hermanoXls/.test(mainSrc));
  const planVm = armarPlanVm(planSrc);
  await planVm.sandbox.saveToExcel();
  ok('E5 la interfaz REAL sigue sobre la copia cuando el proceso la devuelve',
     planVm.sandbox.REAL.availableFilesMap['2026'] === 'GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xlsx' &&
     planVm.toasts.length > 0,
     'mapa: ' + planVm.sandbox.REAL.availableFilesMap['2026'] + ' · avisos: ' + planVm.toasts.length);
  ok('E6 la interfaz prefiere la copia .xlsx al detectar los archivos',
     /esCopia && !actualEsCopia/.test(datosSrc));
  ok('E7 la interfaz avisa que se guardó en la copia',
     /El plan se guardó en la copia/.test(planSrc));

  return c;
}

/* ── Arranque ───────────────────────────────────────────────────────────── */

(async function () {
  const base = {
    main: fs.readFileSync(F_MAIN, 'utf8').replace(/\r\n/g, '\n'),
    plan: fs.readFileSync(F_PLAN, 'utf8').replace(/\r\n/g, '\n'),
    datos: fs.readFileSync(F_DATOS, 'utf8').replace(/\r\n/g, '\n')
  };

  const checks = await evaluar(base);

  /* ── F: las mordidas ──────────────────────────────────────────────────── */
  const MORDIDAS = [
    {
      n: 'la copia se crea sin verificar',
      quieto: 'A3',
      aplicar: function (f) {
        f.main = mutar(f.main,
          "  const v = verificarCopiaPlan(origenPath, copiaPath);",
          "  const v = { ok: true, celdas: 0, valoresDistintos: 0, formulasDistintas: 0, mergesDistintos: 0, hojas: 0, diferencias: [] };");
      }
    },
    {
      n: 'la verificación no compara los valores',
      quieto: 'B1',
      aplicar: function (f) {
        f.main = mutar(f.main,
          "      if (!mismoValorPlan(cO[k].v, cC[k].v)) {",
          "      if (false) {");
      }
    },
    {
      n: 'la verificación no compara las fórmulas',
      quieto: 'B2',
      aplicar: function (f) {
        f.main = mutar(f.main,
          "      if (String(cO[k].f || '') !== String(cC[k].f || '')) {",
          "      if (false) {");
      }
    },
    {
      n: 'la copia rota se queda en la carpeta',
      quieto: 'B4',
      aplicar: function (f) {
        f.main = mutar(f.main,
          "    try { fs.unlinkSync(copiaPath); } catch (e) { /* nada que borrar */ }",
          "    /* la copia se queda */");
      }
    },
    {
      n: 'el guardado escribe en el archivo original',
      quieto: 'C4',
      aplicar: function (f) {
        f.main = mutar(f.main,
          "\tawait workbook.xlsx.writeFile(archivoAGuardar);",
          "\tawait workbook.xlsx.writeFile(filePath);");
      }
    },
    {
      n: 'la interfaz no sigue sobre la copia',
      quieto: 'E5',
      aplicar: function (f) {
        f.plan = mutar(f.plan,
          "      if (result.savedToName && REAL.availableFilesMap[year] !== result.savedToName){",
          "      if (false) {");
      }
    },
    {
      n: 'al detectar los archivos gana el .xls',
      quieto: 'E6',
      aplicar: function (f) {
        f.datos = mutar(f.datos,
          "        if (!actual || (esCopia && !actualEsCopia)) REAL.availableFilesMap[anio] = item.name;",
          "        if (!actual) REAL.availableFilesMap[anio] = item.name;");
      }
    },
    {
      n: 'el proceso elige el .xls en vez de la copia',
      quieto: 'D1',
      aplicar: function (f) {
        f.main = mutar(f.main,
          "  return candidatos.find(function (f) { return f.toLowerCase().endsWith('.xlsx'); }) || candidatos[0] || null;",
          "  return candidatos[0] || null;");
      }
    }
  ];

  let mordidasVacias = 0, mordidasMuertas = 0;
  for (const m of MORDIDAS) {
    const copia = { main: base.main, plan: base.plan, datos: base.datos };
    try {
      m.aplicar(copia);
    } catch (e) {
      mordidasVacias++;
      console.log('FAIL MORDIDA VACÍA (' + m.n + '): ' + e.message);
      continue;
    }
    let ev;
    try {
      ev = await evaluar(copia);
    } catch (e) {
      console.log('FAIL MORDIDA NO MUERDE (no se pudo evaluar: ' + m.n + '): ' + e.message);
      continue;
    }
    const fallen = ev.filter(x => !x.ok);
    const quietoOk = fallen.length > 0 &&
      fallen.some(x => m.quieto.split('/').some(q => x.name.indexOf(q) !== -1));
    if (quietoOk) mordidasMuertas++;
    else console.log('FAIL MORDIDA NO MUERDE: ' + m.n + ' (cayeron: ' + fallen.map(x => x.name).join(' | ') + ')');
  }
  checks.push({ name: 'F1 ninguna mordida quedó vacía', ok: mordidasVacias === 0, extra: 'vacías: ' + mordidasVacias });
  checks.push({ name: 'F2 las ' + MORDIDAS.length + ' mordidas ponen el test en rojo', ok: mordidasMuertas === MORDIDAS.length, extra: 'muertas: ' + mordidasMuertas + '/' + MORDIDAS.length });

  /* ── Salida ───────────────────────────────────────────────────────────── */
  let failed = 0;
  checks.forEach(function (x) {
    if (x.ok) console.log('[OK  ] ' + x.name);
    else { failed++; console.log('[FAIL] ' + x.name + (x.extra ? ' → ' + x.extra : '')); }
  });
  console.log('\n' + (checks.length - failed) + '/' + checks.length + ' checks OK');
  console.log('OK: ' + (checks.length - failed) + ' · FAIL: ' + failed);
  if (failed) { console.log('❌ ' + failed + ' checks FALLARON'); process.exit(1); }
  console.log('✅ El plan .xls del cliente se trabaja sobre una copia .xlsx verificada, y el original queda intacto');
})();
