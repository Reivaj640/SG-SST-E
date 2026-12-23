/* 📦1259 — LA SINCRONIZACION AUTOMATICA DE LAS INDUCCIONES (1.1)
 *
 * Qué verifica:
 *   A. HTML: el botón con el engranaje, el panel flotante y las 4 fases.
 *   B. CSS: el panel es un desplegable FLOTANTE y usa los TOKENS del módulo.
 *   C. EL CABLE: main -> preload -> lógica, con sus PROPIOS canales y SIN el
 *      handler viejo (el botón pasa por el reloj: un solo camino).
 *   D. EL RELOJ: el mismo reloj del 3.2.3 con su archivo, apagado por defecto,
 *      sin empresa NO hay corrida, y el mensaje nombra al módulo correcto.
 *   E. LA SINCRONIZACION: las mismas columnas de siempre, el refresh con
 *     Visibility, un TIMEOUT que NO se reporta como éxito y el candado.
 *   F. LA ULTIMA SINCRONIZACION: por empresa, con su error, rico/básico.
 *   G. MODULO REAL (jsdom): el engranaje abre el panel, los días y la hora se
 *      mueven, "Guardar" NO pisa el estado y "Sincronizar ahora" guarda antes.
 *   H. MORDIDAS: mutar el código real tiene que romper los checks.
 *
 * Uso: node main/test-inducciones-programacion-1259.js
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

// 📦1259 · El techo del refresh del modulo (lo usa el helper de abajo).
const TIMEOUT_REFRESH_SEGUNDOS = 300;

/**
 * 📦1259 · El VBS NO se verifica leyendo el fuente: cscript.exe lo parsea
 * entero y un error de sintaxis (una coma de mas, por ejemplo) SOLO se ve
 * cuando corre. Este helper arma el VBS tal como lo arma el modulo y lo
 * corre de verdad: con una ruta que no existe tiene que llegar al chequeo
 * del archivo y salir con codigo 1.
 */
function compilaVbs(src) {
  try {
    const ini = src.indexOf('const vbsScript = [');
    const fin = src.indexOf("].join('\\r\\n');", ini);
    if (ini < 0 || fin < 0) return false;
    const arr = eval(src.slice(ini + 'const vbsScript = '.length, fin + 1));
    const vbsPath = path.join(os.tmpdir(), 'ka-1259-test-' + Date.now() + '.vbs');
    fs.writeFileSync(vbsPath, arr.join('\r\n'), 'utf8');
    const r = spawnSync('cscript.exe', ['//Nologo', vbsPath, path.join(os.tmpdir(), 'no-existe-1259.xlsx')], { encoding: 'latin1' });
    try { fs.unlinkSync(vbsPath); } catch (e) { /* nada que limpiar */ }
    const salida = (r.stdout || '') + (r.stderr || '');
    const ok = r.status === 1 && /El archivo no existe/.test(r.stdout || '') &&
      !/error de compilaci/i.test(salida) && !/Expected/i.test(salida);
    return ok ? arr.join('\r\n') : false;
  } catch (e) { return false; }
}

const ROOT = path.join(__dirname, '..');
const DIR_MOD = path.join(ROOT, 'modules', 'recursos', 'inducciones');
const F_HTML = path.join(DIR_MOD, 'inducciones-view.html');
const F_CSS = path.join(DIR_MOD, 'inducciones-view.css');
const F_LOGIC = path.join(DIR_MOD, 'inducciones-logic.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');
const F_MAINJS = path.join(ROOT, 'main.js');
const F_PROG_ARL = path.join(ROOT, 'main', 'arl-programador.js');
const F_SYNC = path.join(ROOT, 'main', 'inducciones-sync.js');
const F_PROG = path.join(ROOT, 'main', 'inducciones-programador.js');
const F_ULTIMA = path.join(ROOT, 'main', 'inducciones-ultima-sync.js');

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
const logic = leer(F_LOGIC);
const preload = leer(F_PRELOAD);
const mainjs = leer(F_MAINJS);
const progArl = leer(F_PROG_ARL);
const sync = leer(F_SYNC);
const prog = leer(F_PROG);
const ultima = leer(F_ULTIMA);

/* ── A · HTML ─────────────────────────────────────────────────────────────── */

chk('A1 el botón de sincronizar sigue ahí (un clic sigue sincronizando)',
  html.indexOf('id="btn-sync"') >= 0);

chk('A2 el engranaje tiene su id y el de la próxima corrida',
  html.indexOf('id="indAutoGear"') >= 0 &&
  html.indexOf('id="indAutoProxima"') >= 0);

chk('A3 el panel tiene TODOS los controles de la referencia',
  ['indAutoPanel', 'indAutoActiva', 'indAutoVentana', 'indAutoDias', 'indAutoHoraChip',
    'indAutoHoraMenu', 'indAutoHora', 'indAutoEstado', 'indAutoAviso', 'indAutoAhora',
    'indAutoGuardar', 'indAutoWrap', 'indAutoDetalle']
    .every(function (id) { return html.indexOf('id="' + id + '"') >= 0; }));

chk('A4 los 7 dias estan en el panel (el mismo set que el 3.2.3)',
  ['1', '2', '3', '4', '5', '6', '0'].every(function (d) {
    return html.indexOf('class="ind-auto__dia" data-dia="' + d + '"') >= 0;
  }));

chk('A5 el panel arranca OCULTO (no es una seccion permanente)',
  /id="indAutoPanel" aria-hidden="true"/.test(html));

chk('A6 el panel dice lo que hace (sincronizar sola, Excel, ahora y guardar)',
  html.indexOf('Que la app sincronice sola') >= 0 &&
  html.indexOf('Mostrar Excel durante la sincronización') >= 0 &&
  html.indexOf('Sincronizar ahora') >= 0 &&
  html.indexOf('Guardar') >= 0);

chk('A7 el avance tiene las 4 fases (Archivo, Power Query, Lectura, Datos)',
  ['Archivo', 'Power Query', 'Lectura', 'Datos'].every(function (f) {
    return html.indexOf('>' + f + '<') >= 0 || html.indexOf(f + '</span>') >= 0;
  }) && (html.match(/ind-auto-prog-nodo/g) || []).length >= 4);

chk('A8 el engranaje es un SVG (el header del modulo no usa Font Awesome)',
  /id="indAutoGear"[\s\S]{0,600}<svg/.test(html));

chk('A9 el aviso de "Guardar" tiene su propio espacio con aria-live',
  /id="indAutoAviso"[^>]*aria-live="polite"/.test(html));

/* 📦1260 · La TOPBAR del 1.1: sin el chip de origen, el engranaje DENTRO
 * del boton de sincronizar y los botones en orden (automatizacion, exportar,
 * volver). El helper mide el engranaje por posiciones: tiene que caer
 * entre el id del boton y el cierre de ese boton. */
function engranajeDentroDe(src) {
  const iBtn = src.indexOf('id="btn-sync"');
  const iGear = src.indexOf('id="indAutoGear"');
  const iCierre = src.indexOf('</button>', iBtn);
  return iBtn >= 0 && iGear > iBtn && iGear < iCierre;
}

chk('A10 la topbar NO dice de donde vienen los datos (se fue el chip de Tempoactiva)',
  html.indexOf('id="chip-origen"') < 0 && html.indexOf('Tempoactiva') < 0);

chk('A11 el engranaje esta DENTRO del boton de sincronizar',
  engranajeDentroDe(html));

chk('A12 la topbar queda en orden: automatizacion, exportar y volver',
  html.indexOf('id="indAutoWrap"') < html.indexOf('id="btn-exportar"') &&
  html.indexOf('id="btn-exportar"') < html.indexOf('id="btn-volver"'));

/* ── B · CSS ──────────────────────────────────────────────────────────────── */

function bloqueCss(selector, fuente) {
  const src = (fuente === undefined ? css : fuente);
  const m = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w-])\\s*\\{([\\s\\S]*?)\\}').exec(src);
  return m ? m[1] : '';
}
const autoCss = bloqueCss('.inducciones-container .ind-auto');
const abiertoCss = bloqueCss('.inducciones-container .ind-auto.is-open');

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

chk('B4 el panel usa los TOKENS del modulo (nada de colores sueltos)',
  (function () {
    const bloque = bloqueCss('.inducciones-container .ind-auto__cuerpo');
    if (!bloque) return false;
    return !/#[0-9a-fA-F]{3,6}\b/.test(bloque.replace(/var\(--[^)]+\)/g, ''));
  })());

chk('B5 TODO el bloque nuevo esta scopeado bajo .inducciones-container',
  (function () {
    const i = css.indexOf('.inducciones-container .ind-auto-wrap');
    if (i < 0) return false;
    const bloque = css.slice(i);
    const sinScope = bloque.split('\n').filter(function (l) {
      const t = l.trim();
      if (!t || t.indexOf('/*') === 0 || t.indexOf('*') === 0) return false;
      if (t.indexOf('@media') === 0) return false;
      return /^\.(ind-auto|kair-ind)/.test(t);
    });
    return sinScope.length === 0;
  })());

chk('B6 las clases nuevas son ind-auto__* (las kair-ind-* son del módulo de Indicadores)',
  !/\.kair-ind-/.test(css) && css.indexOf('.inducciones-container .ind-auto__cuerpo') >= 0);

chk('B7 el CSS del módulo sigue sin reglas sueltas sin scope (el blindaje no se rompió)',
  (css.split('\n').filter(function (l) { return /^\.(kair-|k-)/.test(l.trim()); }).length) === 0);

/* ── C · EL CABLE ─────────────────────────────────────────────────────────── */

chk('C1 el main registra el reloj del 1.1 y el almacén de la última sincronización',
  mainjs.indexOf("require('./main/inducciones-programador')") >= 0 &&
  mainjs.indexOf("require('./main/inducciones-ultima-sync')") >= 0 &&
  mainjs.indexOf('registrarProgramadorInducciones(app, {') >= 0 &&
  mainjs.indexOf('registrarUltimaSyncInducciones(app, {') >= 0);

chk('C2 el handler viejo (sync-inducciones-from-forms) YA NO existe (un solo camino)',
  mainjs.indexOf("ipcMain.handle('sync-inducciones-from-forms'") < 0 &&
  preload.indexOf('syncInduccionesFromForms') < 0);

chk('C3 el preload expone los canales propios del 1.1',
  ['induccionesProgramacionEstado', 'induccionesProgramacionGuardar', 'induccionesProgramacionCorrer',
    'induccionesProgramacionEmpresa', 'induccionesSyncUltimo', 'induccionesSyncGuardar',
    'onInduccionesProgreso', 'onInduccionesProgramacion']
    .every(function (k) { return preload.indexOf(k + ':') >= 0; }));

chk('C4 el preload NO toca los canales del 3.2.3 ni los del 3.2.1',
  preload.indexOf('induccions') < 0 &&
  preload.indexOf('furat:programacion') >= 0 && preload.indexOf('arl:programacion') >= 0);

chk('C5 el botón manual pasa por el reloj (no por un handler propio)',
  logic.indexOf('induccionesProgramacionCorrer') >= 0 &&
  logic.indexOf('syncInduccionesFromForms') < 0);

chk('C6 get-inducciones-data devuelve el hash (sin él el banner comparaba contra null)',
  /currentHash/.test(mainjs) &&
  mainjs.indexOf('data: inducciones, filePath, currentHash') >= 0);

chk('C7 el avance del main viaja con la EMPRESA (la vista ignora el de otra)',
  /progreso\(\{ empresa: empresa, fase: fase/.test(sync) &&
  logic.indexOf('empresa !== this.currentCompany') >= 0);

chk('C8 la sincronización vive en el módulo y main.js la re-importa (nada de codigo muerto)',
  mainjs.indexOf("require('./main/inducciones-sync')") >= 0 &&
  mainjs.indexOf('refreshExcelPowerQueryInducciones') >= 0 &&
  mainjs.indexOf('sincronizarInducciones') >= 0);

chk('C9 el registro de la empresa con la que se trabaja llega al reloj',
  logic.indexOf('induccionesProgramacionEmpresa') >= 0 &&
  prog.indexOf('leerEmpresa') >= 0 && prog.indexOf('guardarEmpresa') >= 0);

chk('C10 el main invalida la cache de recursos cuando termina la sincronización',
  mainjs.indexOf("'recursos_' + String(empresa || '').toUpperCase()") >= 0 &&
  mainjs.indexOf('statsMemoryCache.delete(clave)') >= 0);

/* ── D · EL RELOJ (real) ──────────────────────────────────────────────────── */

const { crearProgramador } = require(F_PROG_ARL);
const { crearProgramadorInducciones } = require(F_PROG);
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ind1259-'));
const CONFIG = path.join(DIR, 'config.json');
fs.writeFileSync(CONFIG, JSON.stringify({ companyPaths: { 'EMPRESA PRUEBA': { root: DIR } } }, null, 2));

(async function () {
  const D1 = crearProgramadorInducciones({ configPath: CONFIG });
  const estado = await D1.prog.estado();
  chk('D1 el reloj del 1.1 arranca APAGADO (lo enciende el owner)',
    estado.success === true && estado.data.activa === false);

  chk('D2 la configuración vive en su PROPIO archivo (no en el config.json de 2,4 MB)',
    D1.archivo === path.join(DIR, 'inducciones-programacion.json') && D1.archivo !== CONFIG);

  chk('D3 los valores por defecto son los del reloj (lunes y viernes a las 09:00)',
    estado.data.dias.length === 2 && estado.data.dias.indexOf(1) >= 0 &&
    estado.data.dias.indexOf(5) >= 0 && estado.data.hora === '09:00');

  await D1.prog.guardarDesde({ activa: true, dias: [2], hora: '10:30', mostrarVentana: true });
  const confTras = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
  chk('D4 guardar la programación NO toca el config.json',
    Object.keys(confTras).length === 1 && confTras.companyPaths !== undefined);

  const guardado = JSON.parse(fs.readFileSync(D1.archivo, 'utf8'));
  chk('D5 lo guardado es lo que se pidió (activa, días, hora y Excel a la vista)',
    guardado.activa === true && guardado.dias.length === 1 && guardado.dias[0] === 2 &&
    guardado.hora === '10:30' && guardado.mostrarVentana === true);

  let llamado = null;
  const D6 = crearProgramadorInducciones({
    configPath: CONFIG,
    leerEmpresa: async function () { return 'EMPRESA PRUEBA'; },
    sincronizar: async function (p) {
      llamado = p;
      return { success: true, data: { registros: 7, hash: 'hash-1' } };
    }
  });
  const corrida = await D6.prog.correr('manual', ['EMPRESA PRUEBA']);
  chk('D6 el reloj corre para la empresa registrada y con la acción inyectada',
    corrida.success === true && llamado && llamado.empresa === 'EMPRESA PRUEBA' &&
    llamado.origen === 'manual', llamado ? llamado.origen : 'no llamo');

  const D7 = crearProgramadorInducciones({
    configPath: CONFIG,
    leerEmpresa: async function () { return ''; },
    sincronizar: async function () { return { success: true, data: { registros: 0 } }; }
  });
  const sinEmpresa = await D7.prog.correr('programada');
  chk('D7 sin empresa NO hay corrida: es un error, no una "exitosa" de 0',
    sinEmpresa.success === false && sinEmpresa.error && sinEmpresa.error.code === 'SIN_EMPRESA',
    sinEmpresa.error ? sinEmpresa.error.code : 'sin error');

  /* El mensaje de "ya hay una corrida en curso" nombra al modulo correcto. */
  let soltar = null;
  const P1 = crearProgramador({
    archivo: path.join(DIR, 'a.json'),
    etiquetaCorrida: 'sincronización',
    etiquetaModulo: 'las inducciones',
    exportar: function () { return new Promise(function (r) { soltar = r; }); }
  });
  const enCurso = P1.correr('manual', ['E']);
  const segundo = await P1.correr('manual', ['E']);
  chk('D8 el mensaje de "ya corre" nombra al módulo (no dice "de la ARL")',
    segundo.success === false && segundo.error.code === 'YA_CORRE' &&
    segundo.error.message.indexOf('las inducciones') >= 0 &&
    segundo.error.message.indexOf('ARL') < 0, segundo.error ? segundo.error.message : '');

  let soltar2 = null;
  const P2 = crearProgramador({
    archivo: path.join(DIR, 'b.json'),
    exportar: function () { return new Promise(function (r) { soltar2 = r; }); }
  });
  const enCurso2 = P2.correr('manual', ['E']);
  const segundo2 = await P2.correr('manual', ['E']);
  chk('D9 sin etiquetaModulo el reloj compartido sigue diciendo "de la ARL" (el 3.2.3 no cambia)',
    segundo2.success === false && segundo2.error.message.indexOf('de la ARL') >= 0,
    segundo2.error ? segundo2.error.message : '');
  if (soltar) soltar({ success: true, data: { nombre: 'ok' } });
  if (soltar2) soltar2({ success: true, data: { nombre: 'ok' } });
  await enCurso; await enCurso2;

  /* ── E · LA SINCRONIZACION (real) ──────────────────────────────────────── */
  const { sincronizarInducciones, leerInduccionesDeExcel, buscarArchivoInducciones,
    refreshExcelPowerQuery } = require(F_SYNC);

  const XLSX = require('xlsx');
  const raiz = path.join(DIR, 'EMPRESA');
  const carpeta = path.join(raiz, '1. Recursos', '1.1 Inducción y Reinducción');
  fs.mkdirSync(carpeta, { recursive: true });
  const filas = [
    ['', 'Puntaje', 'Estado', 'Fecha', 'Año', '', 'Nombre del empleado', 'Cedula', 'Cargo', '', '', 'Genero'],
    ['', 22, 'Aprobado', 45000, 2024, '', 'ANA LOPEZ', '123', 'Operadora', '', '', 'F'],
    ['', 15, 'Reprobado', 45001, 2024, '', 'JUAN PEREZ', '456', 'Supervisor', '', '', 'M']
  ];
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'Hoja1');
  XLSX.writeFile(libro, path.join(carpeta, 'Registro de Induccion FO-046.xlsx'));

  const leido = leerInduccionesDeExcel(path.join(carpeta, 'Registro de Induccion FO-046.xlsx'));
  chk('E1 el lector trae las MISMAS columnas de siempre (nombre 6, cedula 7, cargo 8, genero 11)',
    leido.inducciones.length === 2 &&
    leido.inducciones[0].name === 'ANA LOPEZ' &&
    leido.inducciones[0].idCard === '123' &&
    leido.inducciones[0].position === 'Operadora' &&
    leido.inducciones[0].gender === 'F' &&
    leido.inducciones[0].score === 22 &&
    leido.inducciones[0].status === 'approved' &&
    leido.inducciones[1].status === 'failed',
    JSON.stringify(leido.inducciones[0] || {}));

  const encontrado = await buscarArchivoInducciones(raiz, {});
  chk('E2 la carpeta y el Excel se buscan con los MISMOS plan B',
    !encontrado.error && encontrado.archivo === 'Registro de Induccion FO-046.xlsx',
    encontrado.error || encontrado.archivo);

  const syncSinEmpresa = await sincronizarInducciones({ empresa: '', configPath: CONFIG });
  chk('E3 sin empresa la sincronización dice SIN_EMPRESA (no adivina)',
    syncSinEmpresa.success === false && syncSinEmpresa.error.code === 'SIN_EMPRESA');

  const empresaFalsa = await sincronizarInducciones({ empresa: 'NO EXISTE', configPath: CONFIG });
  chk('E4 una empresa que no está en la config se dice (no se inventa una carpeta)',
    empresaFalsa.success === false &&
    (empresaFalsa.error.code === 'EMPRESA_NO_ENCONTRADA' || empresaFalsa.error.code === 'ARCHIVO_NO_ENCONTRADO'),
    empresaFalsa.error ? empresaFalsa.error.code : '');

  const refreshMal = await refreshExcelPowerQuery(path.join(DIR, 'no-existe.xlsx'), {})
    .then(function () { return { ok: true }; })
    .catch(function (e) { return { ok: false, msg: e.message }; });
  chk('E5 un refresh que falla se DEVUELVE como error (no como "Sincronización Completa")',
    refreshMal.ok === false && /No se encontro el Excel de inducciones/.test(refreshMal.msg), refreshMal.msg);

  chk('E6 el VBS recibe si el Excel se muestra a la vista (el interruptor del panel)',
    /WScript.Arguments\(1\)/.test(sync) && /excelApp.Visible = visible/.test(sync));

  const vbs = sync.split('const vbsScript = [')[1] || '';
  chk('E7 el refresh es SINCRONICO: no espera con un flag que NO existe en este Excel',
    !/BackgroundQueryDownloading/.test(vbs) &&
    !/Do While/.test(vbs) &&
    /conn\.BackgroundQuery = False/.test(vbs) &&
    /workbook\.Connections\(mashup\)\.Refresh/.test(vbs),
    'medido: BackgroundQueryDownloading da error 438; el bucle gastaba 300 s a ciegas');

  /* El VBS se mira GENERADO (en el fuente el numero es una variable). */
  const vbsReal = compilaVbs(sync);
  chk('E7b el techo de 5 MINUTOS es ahora el WATCHDOG del proceso principal',
    /TIMEOUT_REFRESH_SEGUNDOS = 300/.test(sync) &&
    /setTimeout\(function \(\)/.test(sync) &&
    /TIMEOUT_REFRESH_SEGUNDOS \* 1000/.test(sync) &&
    /vbsProcess\.kill\(\)/.test(sync) &&
    /_matarProceso/.test(sync),
    'medido: el refresh real tarda 15 s; el techo solo corta un Excel colgado de verdad');

  chk('E7c el error REAL de Excel llega al owner (no un timeout inventado)',
    /ERROR\|5\|/.test(vbs) &&
    /Excel no pudo actualizar la consulta/.test(vbs) &&
    /Err\.Number & " - " & Err\.Description/.test(vbs) &&
    /5: 'Excel no pudo actualizar la consulta\.'/.test(sync),
    'medido: 1004 - [DataSource.Error] Web.Contents failed to get contents from ...');

  chk('E7d el Excel del USUARIO no se toca: solo se matan los Excel de nuestra corrida',
    /CreateObject\("Excel\.Application"\)/.test(vbs) &&
    /pidsAntes/.test(sync) &&
    /pidsAntes\.indexOf\(pid\) === -1/.test(sync),
    'medido: CreateObject crea una instancia aparte (2 CreateObject = 2 EXCEL.EXE)');

  chk('E7e el archivo se guarda SOLO si el refresh termino bien',
    /workbook\.Connections\(mashup\)\.Refresh[\s\S]{0,900}workbook\.Save/.test(vbs) &&
    /workbook\.Close False/.test(vbs) &&
    !/ERROR\|5\|[\s\S]{0,300}workbook\.Save/.test(vbs),
    'antes: el timeout no guardaba NADA; ahora se guarda o se dice por que');

  chk('E10 el VBS generado COMPILA (cscript.exe lo parsea entero)',
    !!vbsReal);

  chk('E8 el exito del refresh exige el codigo 0 Y el "SUCCESS" (no uno solo)',
    /code === 0 && linea\.indexOf\('SUCCESS'\) === 0/.test(sync) &&
    /ERROR\|/.test(sync) && /CODIGOS_REFRESH/.test(sync),
    'cada codigo dice QUE paso: el 5 trae el error real de Excel');

  chk('E9 la sincronización tiene un candado propio (dos refresh se pisan)',
    /if \(_corriendo\)[\s\S]{0,200}YA_CORRE/.test(sync));

  /* ── F · LA ULTIMA SINCRONIZACION (real) ───────────────────────────────── */
  const { crearAlmacenUltimaSync, normalizarSync } = require(F_ULTIMA);
  const almacen = crearAlmacenUltimaSync({ configPath: CONFIG });

  const rico = {
    estado: 'terminado', empresa: 'EMPRESA PRUEBA', fase: 4, pct: 100,
    mensaje: 'Sincronización completada', cantidad: 12, hash: 'h-rico',
    inicioTs: 1000, finTs: 2000, origen: 'manual', validado: true,
    fases: [{ estado: 'done', mensaje: 'ok', logs: [{ hora: '10:00', texto: 'listo', nivel: 'ok' }] }]
  };
  await almacen.guardar('EMPRESA PRUEBA', rico);
  const leidoRico = await almacen.leer('EMPRESA PRUEBA');
  chk('F1 la última sincronización se guarda POR EMPRESA y con su detalle',
    !!leidoRico && leidoRico.estado === 'terminado' && leidoRico.cantidad === 12 &&
    leidoRico.hash === 'h-rico' && leidoRico.validado === true &&
    leidoRico.fases.length === 4, JSON.stringify(leidoRico ? leidoRico.fases[0] : null));

  await almacen.guardarResultadoEmpresa('EMPRESA PRUEBA', {
    ok: true, mensaje: '12 registros sincronizados', codigo: '', motivo: 'manual',
    inicioTs: 900, finTs: 2100, hash: 'h-basico', cantidad: 12
  });
  const trasBasico = await almacen.leer('EMPRESA PRUEBA');
  chk('F2 el resultado BÁSICO del reloj NO pisa el RICO de la vista (misma corrida)',
    trasBasico.validado === true && trasBasico.hash === 'h-rico',
    trasBasico.validado + ' / ' + trasBasico.hash);

  await almacen.guardar('OTRA EMPRESA', Object.assign({}, rico, { empresa: 'OTRA EMPRESA', hash: 'h-otra' }));
  const otra = await almacen.leer('OTRA EMPRESA');
  const primera = await almacen.leer('EMPRESA PRUEBA');
  chk('F3 una empresa NO pisa a otra',
    !!otra && otra.hash === 'h-otra' && primera.hash === 'h-rico');

  await almacen.guardarResultadoEmpresa('EMPRESA PRUEBA', {
    ok: false, mensaje: 'No se pudo abrir el archivo - el Excel está abierto', codigo: 'ERROR',
    motivo: 'programada', inicioTs: 5000, finTs: 6000
  });
  const conError = await almacen.leer('EMPRESA PRUEBA');
  chk('F4 un error se guarda CON SU MENSAJE (no se disimula como "terminado")',
    conError.estado === 'error' &&
    /Excel está abierto/.test(conError.mensaje) && conError.codigo === 'ERROR',
    conError.mensaje);

  chk('F5 la empresa con la que se trabaja se registra y se lee',
    (await almacen.guardarEmpresa('EMPRESA PRUEBA')) === 'EMPRESA PRUEBA' &&
    (await almacen.leerEmpresa()) === 'EMPRESA PRUEBA');

  chk('F6 un guardado roto no rompe el almacen (la forma siempre es la misma)',
    normalizarSync({ estado: 'inventado' }) === null &&
    normalizarSync(null) === null &&
    !!normalizarSync({ estado: 'error', mensaje: 'x' }).fases);

  /* ── G · EL MODULO REAL (jsdom) ─────────────────────────────────────────── */
  const { JSDOM } = require('jsdom');

  function apiStub(extra) {
    return Object.assign({
      induccionesProgramacionEstado: async function () {
        return { success: true, data: { activa: false, dias: [1, 5], hora: '09:00', mostrarVentana: false, proxima: null, ultimaCorrida: null, empresa: 'EMPRESA PRUEBA' } };
      },
      induccionesProgramacionGuardar: async function (p) {
        return { success: true, data: { activa: p.activa, dias: p.dias, hora: p.hora, mostrarVentana: p.mostrarVentana, proxima: null } };
      },
      induccionesProgramacionCorrer: async function () {
        return { success: true, data: { resultados: [{ ok: true, mensaje: '7 registros sincronizados' }] } };
      },
      induccionesProgramacionEmpresa: async function () { return { success: true, data: { empresa: 'EMPRESA PRUEBA' } }; },
      induccionesSyncUltimo: async function () { return { success: true, data: { ultima: null } }; },
      induccionesSyncGuardar: async function () { return { success: true, data: { ultima: null } }; },
      getInduccionesData: async function () { return { success: true, data: [], currentHash: 'x-1' }; },
      checkInduccionesChanges: async function () { return { success: true, hasChanges: false }; }
    }, extra || {});
  }

  function montar(api) {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true });
    const win = dom.window;
    win.electronAPI = api || apiStub();
    const cont = win.document.createElement('div');
    cont.className = 'inducciones-container';
    cont.innerHTML = html;
    win.document.body.appendChild(cont);
    win.eval(logic);
    const comp = new win.InduccionesComponent(cont, 'EMPRESA PRUEBA', 'Talento Humano', 'Induccion', null);
    comp._bindEvents();
    return { win: win, d: win.document, comp: comp };
  }

  const M = montar();
  const d = M.d;

  d.getElementById('indAutoGear').click();
  await ticks(2);
  chk('G1 el engranaje abre el panel flotante',
    d.getElementById('indAutoPanel').classList.contains('is-open') &&
    d.getElementById('indAutoPanel').getAttribute('aria-hidden') === 'false');

  d.getElementById('indAutoGear').click();
  await ticks(2);
  chk('G2 el engranaje lo vuelve a cerrar',
    !d.getElementById('indAutoPanel').classList.contains('is-open'));

  d.getElementById('indAutoGear').click();
  await ticks(2);
  const diaMartes = d.querySelector('#indAutoDias .ind-auto__dia[data-dia="2"]');
  diaMartes.click();
  await ticks(1);
  chk('G3 los días se pueden marcar y desmarcar',
    diaMartes.getAttribute('aria-pressed') === 'true');
  diaMartes.click();
  await ticks(1);
  chk('G4 el día se puede desmarcar',
    diaMartes.getAttribute('aria-pressed') === 'false');

  d.getElementById('indAutoHoraChip').click();
  await ticks(2);
  const opciones = d.querySelectorAll('#indAutoHoraMenu .ind-auto__hora-opcion');
  chk('G5 el chip de hora abre el menú de 96 casillas (un cuarto de hora)',
    opciones.length === 96 && !d.getElementById('indAutoHoraMenu').hidden);

  /* "Guardar" avisa en SU espacio y NO pisa el estado de la última corrida. */
  M.comp._ultimaSync = { estado: 'terminado', finTs: Date.now(), cantidad: 12, origen: 'manual', mensaje: 'ok' };
  M.comp._autoPintarConfig();
  const estadoAntes = d.getElementById('indAutoEstado').textContent;
  let guardadoCon = null;
  M.win.electronAPI.induccionesProgramacionGuardar = async function (p) {
    guardadoCon = p;
    return { success: true, data: { activa: p.activa, dias: p.dias, hora: p.hora, mostrarVentana: p.mostrarVentana } };
  };
  d.getElementById('indAutoActiva').checked = true;
  d.getElementById('indAutoGuardar').click();
  await ticks(4);
  const estadoDespues = d.getElementById('indAutoEstado').textContent;
  chk('G6 "Guardar" NO pisa el estado de la última corrida (avisa en su propio espacio)',
    estadoDespues === estadoAntes && estadoDespues.indexOf('Guardado') < 0 &&
    d.getElementById('indAutoAviso').textContent.indexOf('Guardado') >= 0,
    estadoDespues + ' | ' + d.getElementById('indAutoAviso').textContent);

  chk('G7 "Guardar" manda lo que se ve (interruptor, días, hora y Excel a la vista)',
    !!guardadoCon && guardadoCon.activa === true && Array.isArray(guardadoCon.dias) &&
    guardadoCon.hora === '09:00' && guardadoCon.mostrarVentana === false,
    JSON.stringify(guardadoCon));

  /* "Sincronizar ahora": guarda ANTES de correr. */
  const orden = [];
  M.win.electronAPI.induccionesProgramacionGuardar = async function (p) {
    orden.push('guardar');
    return { success: true, data: { activa: p.activa, dias: p.dias, hora: p.hora, mostrarVentana: p.mostrarVentana } };
  };
  M.win.electronAPI.induccionesProgramacionCorrer = async function (p) {
    orden.push('correr:' + p.empresa);
    return { success: true, data: { resultados: [{ ok: true, mensaje: '7 registros sincronizados' }] } };
  };
  d.getElementById('indAutoAhora').click();
  await ticks(8);
  chk('G8 "Sincronizar ahora" guarda lo que se ve ANTES de correr',
    orden.length >= 2 && orden[0] === 'guardar' && /correr:EMPRESA PRUEBA/.test(orden[1]),
    orden.join(' > '));

  /* El botón de la topbar sigue sincronizando (un clic). */
  const M2 = montar();
  let corrio = null;
  M2.win.electronAPI.induccionesProgramacionCorrer = async function (p) {
    corrio = p;
    return { success: true, data: { resultados: [{ ok: true, mensaje: '7 registros sincronizados' }] } };
  };
  // 📦1260 · El banner estaba OBSOLETO: decia "hay 334 registros nuevos"
  // justo despues de sincronizar. Si ya sincronizo, no hay nada que ofrecer.
  const bannerM2 = M2.d.getElementById('sync-banner');
  bannerM2.style.display = 'flex';
  M2.d.getElementById('btn-sync').click();
  await ticks(6);
  chk('G9 el botón de la topbar sigue sincronizando con un clic (y por el reloj)',
    !!corrio && corrio.empresa === 'EMPRESA PRUEBA', corrio ? corrio.empresa : 'no corrio');
  chk('G14 tras sincronizar, el banner de "registros nuevos" se oculta',
    bannerM2.style.display === 'none', bannerM2.style.display);

  /* El avance de 4 fases se pinta en el botón. */
  const M3 = montar();
  M3.comp._autoProgreso({ empresa: 'EMPRESA PRUEBA', fase: 2, pct: 25, mensaje: 'Actualizando Google Forms (Power Query)...' });
  await ticks(1);
  const nodos = M3.d.querySelectorAll('#indAutoWrap .ind-auto-prog-nodo');
  chk('G10 el avance pinta la fase y los nodos (4 fases)',
    M3.d.getElementById('indAutoProgFase').textContent === 'Power Query' &&
    M3.d.getElementById('indAutoProgPct').textContent === '25%' &&
    nodos.length === 4 && nodos[1].classList.contains('is-running') &&
    nodos[0].classList.contains('is-done'),
    M3.d.getElementById('indAutoProgFase').textContent + ' / ' + M3.d.getElementById('indAutoProgPct').textContent);

  /* El avance de OTRA empresa no se pinta. */
  M3.comp._autoProgreso({ empresa: 'OTRA EMPRESA', fase: 4, pct: 100, mensaje: 'listo' });
  await ticks(1);
  chk('G11 el avance de otra empresa NO se pinta en esta vista',
    M3.d.getElementById('indAutoProgFase').textContent === 'Power Query');

  /* 📦1260 · El RESULTADO: una linea, sin barra y sin titulo truncado. */
  const M4 = montar();
  M4.comp._autoIniciar('manual');
  M4.comp._autoCfg().estado = 'terminado';
  M4.comp._autoCfg().finTs = Date.now();
  M4.comp._autoPintar();
  const faseFin = M4.d.getElementById('indAutoProgFase').textContent;
  chk('G12 el resultado se lee en UNA linea y el titulo NO se trunca',
    faseFin === 'Sincronizado' && faseFin.length <= 20 &&
    !!M4.d.getElementById('indAutoProgMsg').getAttribute('title'),
    faseFin);
  chk('G13 el resultado compacto: la barra y el chip de % se esconden al terminar',
    /\.ind-auto-wrap\.is-terminado \.ind-auto-prog-track/.test(css) &&
    /\.ind-auto-wrap\.is-terminado \.ind-auto-prog-pct/.test(css) &&
    /\.ind-auto-wrap\.is-terminado \.ind-auto-prog\{width:auto/.test(css) &&
    /\.ind-auto-prog-nodo\{flex:0 0 auto;width:8px;height:8px/.test(css) &&
    /\.ind-auto-prog-track\{[^}]*height:6px/.test(css) &&
    /\.ind-auto-prog\{[^}]*gap:5px/.test(css),
    'el boton no debe pesar mas que un boton');

  /* ── H · MORDIDAS ───────────────────────────────────────────────────────── */
  const FUENTES = {
    html: html, css: css, logic: logic, preload: preload, mainjs: mainjs,
    sync: sync, prog: prog, ultima: ultima, progArl: progArl
  };
  const MUT = [
    ['el titulo del resultado vuelve a truncarse', 'logic',
      function (s) { return s.split("faseEl.textContent = 'Sincronizado';").join("faseEl.textContent = 'Sincronización completada';"); },
      "faseEl.textContent = 'Sincronización completada';", true,
      function (s) { return /faseEl\.textContent = 'Sincronización completada';/.test(s); }],
    ['el banner sigue ofreciendo sincronizar despues de sincronizar', 'logic',
      function (s) { return s.split("if (banner) banner.style.display = 'none';").join("if (banner) banner.style.display = 'flex';"); },
      "if (banner) banner.style.display = 'flex';", true,
      function (s) { return /if \(banner\) banner\.style\.display = 'flex';/.test(s); }],
    ['el preload pierde un canal', 'preload',
      function (s) { return s.split('induccionesProgramacionCorrer:').join('otraCosa:'); },
      'induccionesProgramacionCorrer:', false,
      function (s) { return s.indexOf('induccionesProgramacionCorrer:') < 0; }],
    ['el main deja de registrar el reloj del 1.1', 'mainjs',
      function (s) { return s.split('registrarProgramadorInducciones(app, {').join('registrarOtra(app, {'); },
      'registrarProgramadorInducciones(app, {', false,
      function (s) {
        return !(s.indexOf("require('./main/inducciones-programador')") >= 0 &&
          s.indexOf('registrarProgramadorInducciones(app, {') >= 0);
      }],
    ['vuelve el handler viejo del boton (dos caminos)', 'mainjs',
      function (s) { return s.split('ipcMain.handle(\'get-inducciones-data\'').join("ipcMain.handle('sync-inducciones-from-forms'").replace(/get-inducciones-data/, 'get-inducciones-data'); },
      "ipcMain.handle('sync-inducciones-from-forms'", true,
      function (s) { return s.indexOf("ipcMain.handle('sync-inducciones-from-forms'") >= 0; }],
    ['la logica vuelve a llamar al handler viejo', 'logic',
      function (s) { return s.split('window.electronAPI.induccionesProgramacionCorrer').join('window.electronAPI.syncInduccionesFromForms'); },
      'window.electronAPI.syncInduccionesFromForms', true,
      function (s) { return s.indexOf('window.electronAPI.syncInduccionesFromForms') >= 0; }],
    ['el VBS deja de compilar (una coma de mas)', 'sync',
      function (s) { return s.split("'conn.BackgroundQuery = False',").join("'conn.BackgroundQuery = False',','"); },
      "conn.BackgroundQuery = False',','", true,
      function (s) { return !compilaVbs(s); }],
    ['el error del refresh vuelve a ser un "exito"', 'sync',
      function (s) { return s.split('"ERROR|5|Excel no pudo actualizar la consulta: "').join('"SUCCESS|Power Query actualizado en "'); },
      'SUCCESS|Power Query actualizado en "', true,
      function (s) { return !/ERROR\|5\|Excel no pudo actualizar la consulta/.test(s); }],
    ['el refresh vuelve a ser en segundo plano (nunca espera)', 'sync',
      function (s) { return s.split("'conn.BackgroundQuery = False',").join("'conn.BackgroundQuery = True',"); },
      "conn.BackgroundQuery = True',", true,
      function (s) { return /conn\.BackgroundQuery = True/.test(s) && !/conn\.BackgroundQuery = False/.test(s); }],
    ['el VBS vuelve a esperar con el flag que no existe', 'sync',
      function (s) { return s.split("'conn.BackgroundQuery = False',").join("'conn.BackgroundQuery = False',\n      'Do While excelApp.BackgroundQueryDownloading',"); },
      'Do While excelApp.BackgroundQueryDownloading', true,
      function (s) { return /Do While excelApp\.BackgroundQueryDownloading/.test(s); }],
    ['el watchdog deja de matar al Excel que se cuelga', 'sync',
      function (s) { return s.split('vbsProcess.kill();').join('vbsProcess.noKill();'); },
      'vbsProcess.noKill();', true,
      function (s) { return /vbsProcess\.noKill\(\)/.test(s) && !/vbsProcess\.kill\(\)/.test(s); }],
    ['el VBS deja de recibir la visibilidad', 'sync',
      function (s) { return s.split('excelApp.Visible = visible').join('excelApp.Visible = False'); },
      'excelApp.Visible = False', true,
      function (s) { return /excelApp.Visible = False/.test(s) && !/excelApp.Visible = visible/.test(s); }],
    ['el reloj del 1.1 se enciende solo', 'prog',
      function (s) { return s.split('activaPorDefecto: false').join('activaPorDefecto: true'); },
      'activaPorDefecto: false', false,
      function (s) { return s.indexOf('activaPorDefecto: false') < 0; }],
    ['el reloj deja de guardar el resultado por empresa', 'prog',
      function (s) { return s.split('guardarResultadoEmpresa: function (empresa, res) {').join('guardarResultadoEmpresa: function (empresa, res) { if (empresa) return null;'); },
      'guardarResultadoEmpresa: function (empresa, res) {', true,
      function (s) {
        const i = s.indexOf('guardarResultadoEmpresa: function (empresa, res) {');
        return i >= 0 && s.indexOf('if (empresa) return null;', i) >= 0;
      }],
    ['el panel deja de ser un desplegable flotante', 'css',
      function (s) { return s.split('.inducciones-container .ind-auto{').join('.inducciones-container .ind-auto-alto{'); },
      '.inducciones-container .ind-auto{', false,
      function (s) {
        const b = bloqueCss('.inducciones-container .ind-auto', s);
        return !(/position:\s*absolute/.test(b) && /visibility:\s*hidden/.test(b));
      }],
    ['el boton pierde el engranaje', 'html',
      function (s) { return s.split('id="indAutoGear"').join('id="indAutoEngranaje"'); },
      'id="indAutoGear"', false,
      function (s) { return s.indexOf('id="indAutoGear"') < 0; }],
    ['el modulo nuevo usa las clases del modulo de Indicadores', 'css',
      function (s) { return s.split('.inducciones-container .ind-auto__cuerpo').join('.kair-ind-auto__cuerpo'); },
      '.kair-ind-auto__cuerpo', true,
      function (s) { return s.indexOf('.kair-ind-auto__cuerpo') >= 0 && s.indexOf('kair-ind-') >= 0; }],
    ['la sincronizacion no viaja con la empresa', 'sync',
      function (s) { return s.split('progreso({ empresa: empresa, fase: fase, pct: pct, mensaje: mensaje });').join('progreso({ fase: fase, pct: pct, mensaje: mensaje });'); },
      'progreso({ empresa: empresa, fase: fase', false,
      function (s) { return s.indexOf('progreso({ empresa: empresa, fase: fase') < 0; }],
    ['el reloj compartido nombra siempre a la ARL', 'progArl',
      function (s) { return s.split("const etiquetaModulo = op.etiquetaModulo || 'la ARL';").join("const etiquetaModulo = 'la ARL';"); },
      "const etiquetaModulo = op.etiquetaModulo || 'la ARL';", false,
      function (s) { return s.indexOf("const etiquetaModulo = op.etiquetaModulo || 'la ARL';") < 0; }],
    ['la ultima sincronizacion deja de separar rico y basico', 'ultima',
      function (s) { return s.split('validado: !!bruto.validado').join('validado: true'); },
      'validado: !!bruto.validado', false,
      function (s) { return s.indexOf('validado: !!bruto.validado') < 0; }],
    ['el engranaje vuelve a quedar por fuera del boton', 'html',
      function (s) {
        var re = /(<span class="ind-auto-gear" id="indAutoGear"[\s\S]*?<\/span>)([\s\S]*?)(<\/button>)/;
        return s.replace(re, function (m, g1, g2, g3) { return g3 + g2 + g1; });
      },
      'id="indAutoGear"', true,
      function (s) { return !engranajeDentroDe(s); }],
    ['vuelve el chip de origen en la topbar', 'html',
      function (s) {
        var re = /(<div class="kair-topbar__actions">)/;
        return s.replace(re, function (m, g1) {
          return g1 + '\n      <span class="kair-chip" id="chip-origen">Tempoactiva</span>';
        });
      },
      'id="chip-origen"', true,
      function (s) { return !(s.indexOf('id="chip-origen"') < 0 && s.indexOf('Tempoactiva') < 0); }],
    ['los botones de la topbar vuelven al orden viejo', 'html',
      function (s) {
        var re = /(<button type="button" class="kair-btn kair-btn--ghost" id="btn-exportar">[\s\S]*?<\/button>)([\s\S]*?)(<button type="button" class="kair-btn kair-btn--ghost" id="btn-volver">[\s\S]*?<\/button>)/;
        return s.replace(re, function (m, g1, g2, g3) { return g3 + g2 + g1; });
      },
      'id="btn-volver"', true,
      function (s) {
        return !(s.indexOf('id="indAutoWrap"') < s.indexOf('id="btn-exportar"') &&
          s.indexOf('id="btn-exportar"') < s.indexOf('id="btn-volver"'));
      }]
  ];
  let mordidas = 0;
  const detalle = [];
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
  chk('H1 las mutaciones del codigo real rompen los checks (' + mordidas + '/' + MUT.length + ')',
    mordidas === MUT.length, detalle.join(' | '));

  correr();
})().catch(function (e) {
  console.error('ERROR en el test:', e && e.stack ? e.stack : e);
  process.exit(1);
});
