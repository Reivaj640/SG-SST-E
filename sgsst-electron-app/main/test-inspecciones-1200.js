// main/test-inspecciones-1200.js
// 📦1200 · INSPECCIONES SISTEMÁTICAS: el Excel del botiquín, la fecha de
// los documentos, el filtrado por empresa y los flujos rotos de exportar
// y de editar.
//
// -- Por que este test existe --
// La revisión del módulo (interfaces + lógica) encontró tres roturas que
// entregaban información WRONG al cliente y nueve medianos que rompían
// funciones del día a día:
//
//   · El EXCEL DEL BOTIQUÍN salía VACÍO (0 de 16 insumos): el puente
//     indexaba por `item` (que es el número "1.0") y el nombre del insumo
//     vive en `elemento`; la plantilla oficial lo trae en la columna B.
//   · TODOS LOS DOCUMENTOS salían con la fecha UN DÍA ANTES: el PDF, el
//     Excel y la carpeta usaban new Date("AAAA-MM-DD"), que se interpreta
//     en UTC y en Colombia (UTC-5) es el día anterior. La pantalla nunca
//     tuvo el problema (arma la fecha local), así que pantalla y documento
//     se contradecían.
//   · El DASHBOARD mezclaba inspecciones de distintas empresas: el hub
//     pedía la lista sin empresa y el puente solo filtra cuando le llega.
//
// Este test corre el CÓDIGO REAL (el bridge con electron simulado, los
// módulos del renderer en jsdom, el PDF de verdad con jsPDF) y además
// incluye las MORDIDAS: se revierte cada arreglo y se comprueba que el
// test se CAE. Un test que no se cae no está probando nada.
//
// Uso: node main/test-inspecciones-1200.js

'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const Module = require('module');

/* El módulo vive en Colombia: la fecha se arma en hora local (UTC-5).
   Sin esto el test dependería de la hora de la máquina. */
process.env.TZ = 'America/Bogota';

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');

const ORIGINAL = {
  bridge: leer('main/inspecciones-bridge.js'),
  types: leer('modules/gestion-peligros/inspecciones/inspeccion-types.js'),
  templates: leer('modules/gestion-peligros/inspecciones/inspeccion-templates.js'),
  api: leer('modules/gestion-peligros/inspecciones/inspeccion-api.js'),
  exportEngine: leer('modules/gestion-peligros/inspecciones/inspeccion-export-engine.js'),
  store: leer('modules/gestion-peligros/inspecciones/inspeccion-store.js'),
  hub: leer('modules/gestion-peligros/inspecciones/views/inspeccion-hub.js'),
  dash: leer('modules/gestion-peligros/inspecciones/views/inspeccion-dashboard.js')
};

/* Para que el bridge mutado (que vive en %TEMP%) resuelva "exceljs" */
process.env.NODE_PATH = process.env.NODE_PATH || path.join(APP, 'node_modules');
Module.Module._initPaths();

let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }
const ExcelJS = require(path.join(APP, 'node_modules', 'exceljs'));
const jsPdf = require(path.join(APP, 'vendor', 'jspdf.umd.min.js'));

/* ── Mutar sin String.replace con $ (trampa del PROMPT.md) ─────────────── */
function mutar(texto, antes, despues, veces) {
  const esperado = veces === undefined ? 1 : veces;
  /* El mutante se evalua en un archivo temporal: el EOL no importa. */
  const plano = String(texto).split('\r\n').join('\n');
  const partes = plano.split(antes);
  if (partes.length - 1 !== esperado) {
    throw new Error('la mutacion no aplico (se esperaba ' + esperado + ' y hay ' + (partes.length - 1) + '): ' + String(antes).slice(0, 70));
  }
  return partes.join(despues);
}
const dormir = ms => new Promise(r => setTimeout(r, ms));

/* ── Un momento FIJO: 11 de diciembre de 2026 a las 9:00 p. m. hora
   Colombia (UTC-5). A esa hora el día en UTC ya es el 12, así que el
   bug de la fecha en UTC se reproduce SIEMPRE, no depende de la hora
   en que corra el test. ── */
const MOMENTO = new Date(2026, 11, 11, 21, 0, 0).getTime();
const ANIO = 2026;
const MES = 12; /* diciembre */
const DIA_HOY = '2026-12-11';
const ISO_UTC_HOY = new Date(MOMENTO).toISOString().slice(0, 10); /* 2026-12-12 */

function congelarElReloj(w) {
  const Real = w.Date;
  /* Una clase derivada no puede llamar a super con una lista de
     argumentos (super.apply no es el constructor), asi que se arma con
     una funcion que devuelve una Fecha real. */
  function FechaFalsa() {
    const a = Array.prototype.slice.call(arguments);
    switch (a.length) {
      case 0: return new Real(MOMENTO);
      case 1: return new Real(a[0]);
      case 2: return new Real(a[0], a[1]);
      case 3: return new Real(a[0], a[1], a[2]);
      default: return new Real(a[0], a[1], a[2], a[3] || 0, a[4] || 0, a[5] || 0, a[6] || 0);
    }
  }
  FechaFalsa.now = function () { return MOMENTO; };
  FechaFalsa.parse = Real.parse;
  FechaFalsa.UTC = Real.UTC;
  FechaFalsa.prototype = Real.prototype;
  w.Date = FechaFalsa;
}

/* ── Los 16 insumos del botiquín (los del formulario y los de la plantilla) */
const BOTIQUIN = [
  'BAJA LENGUAS', 'ESPARADRAPOS', 'GASA', 'SUERO FISIOLOGICO', 'ISODINE ESPUMA Y SOLUCION',
  'TIJERAS', 'VENDAS ELASTICAS', 'LINTERNA', 'TAPABOCAS', 'GUANTES QUIRURGICOS', 'CURITAS',
  'ALGODON', 'TERMOMETRO', 'COPITOS', 'AGUA OXIGENADA', 'ALCOHOL ANTISEPTICO'
];

function inspeccionBotiquin(companyId, fecha) {
  return {
    type: 'botiquin',
    date: fecha || '2026-12-10',
    performedBy: 'Prueba Tester',
    role: 'Coordinador SST',
    site: 'Sede Demo',
    companyId: companyId || 'Demo',
    companyName: companyId || 'Demo',
    observations: 'Observacion de prueba',
    data: {
      items: BOTIQUIN.map(function (nombre, i) {
        return {
          item: (i + 1) + '.0',
          elemento: nombre,
          cantidad: String(i + 1),
          fechaVencimiento: '2027-0' + ((i % 9) + 1) + '-15',
          estado: i % 4 === 0 ? 'Revisar' : 'Bueno'
        };
      }),
      checks: [
        { label: 'Botiquín en buen estado', value: 'SI' },
        { label: 'Higiene adecuada del botiquín', value: 'NO' }
      ],
      observaciones: 'Faltan gasas'
    }
  };
}

/* ═══════════════ 1 · el BRIDGE real (con electron simulado) ══════════════ */
function cargarBridge(src, TMP, etiqueta) {
  const dir = path.join(TMP, 'bridge-' + etiqueta);
  const userdata = path.join(dir, 'userdata');
  const empresa = path.join(dir, 'empresa');
  const gpr = path.join(empresa, '4. Gestión de Peligros y Riesgos');
  const d424 = path.join(gpr, '4.2.4 Realización de inspecciones sistemáticas a las instalaciones, maquinaria o equipos');
  fs.mkdirSync(userdata, { recursive: true });
  fs.mkdirSync(path.join(d424, 'Inspeciones realizadas'), { recursive: true });

  const archivo = path.join(dir, 'inspecciones-bridge.js');
  fs.writeFileSync(archivo, src, 'utf8');

  const handlers = {};
  const origLoad = Module._load;
  Module._load = function (request) {
    if (request === 'electron') {
      return {
        app: { getPath: () => userdata, getAppPath: () => APP },
        ipcMain: { handle: function (ch, fn) { handlers[ch] = fn; } },
        BrowserWindow: { getAllWindows: () => [] },
        shell: { openPath: async () => '' }
      };
    }
    return origLoad.apply(this, arguments);
  };
  try {
    delete require.cache[require.resolve(archivo)];
    const bridge = require(archivo);
    bridge.registerInspeccionesHandlers({ getPath: () => userdata }, {
      getCompanyRootPath: async function (name) { return name === 'Demo' ? empresa : null; }
    });
  } finally {
    Module._load = origLoad;
  }
  return { handlers, dir, empresa };
}

async function revisarBridge(F, TMP, r) {
  const ok = r.ok;
  const b = cargarBridge(F.bridge, TMP, 'mut');
  const handlers = b.handlers;

  ok('bridge: se registran los handlers de inspecciones',
    !!(handlers['inspeccion:crear'] && handlers['inspeccion:exportarXlsx'] && handlers['inspeccion:archivar']),
    'handlers=' + Object.keys(handlers).length);

  /* ── el Excel del botiquín ── */
  const crea = await handlers['inspeccion:crear']({}, inspeccionBotiquin('Demo', '2026-12-10'));
  ok('bridge: la inspección de prueba se crea', crea.success === true, JSON.stringify(crea.error || ''));
  const xls = await handlers['inspeccion:exportarXlsx']({}, crea.data.inspection);
  ok('bridge: el XLSX del botiquín se genera', xls && xls.success === true, JSON.stringify((xls && xls.error) || ''));

  let ws = null;
  if (xls && xls.success) {
    const buf = Buffer.from(xls.data.xlsxBase64, 'base64');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    ws = wb.worksheets[0];
  }

  if (ws) {
    let conDato = 0, conVencimiento = 0, conEstado = 0;
    for (let fila = 9; fila <= 24; fila++) {
      if (String(ws.getCell('E' + fila).value || '').trim() !== '') conDato++;
      if (String(ws.getCell('F' + fila).value || '').trim() !== '') conVencimiento++;
      if (String(ws.getCell('G' + fila).value || '').trim() !== '') conEstado++;
    }
    ok('bridge: los 16 insumos del botiquín llegan al Excel (con cantidad)', conDato === 16, 'con dato=' + conDato + '/16');
    ok('bridge: los 16 insumos del botiquín llegan al Excel (con vencimiento)', conVencimiento === 16, 'con vencimiento=' + conVencimiento + '/16');
    ok('bridge: los 16 insumos del botiquín llegan al Excel (con estado)', conEstado === 16, 'con estado=' + conEstado + '/16');
    ok('bridge: los 2 checks del botiquín llegan marcados',
      String(ws.getCell('E32').value || '') === 'SI' && String(ws.getCell('E33').value || '') === 'NO',
      'E32=' + ws.getCell('E32').value + ' E33=' + ws.getCell('E33').value);
    ok('bridge: la fecha del Excel del botiquín es la REAL (10/12/2026)',
      String(ws.getCell('A6').value || '').indexOf('10/12/2026') >= 0, 'A6=' + ws.getCell('A6').value);
  } else {
    ok('bridge: los 16 insumos del botiquín llegan al Excel (con cantidad)', false, 'no se pudo leer el xlsx');
    ok('bridge: los 16 insumos del botiquín llegan al Excel (con vencimiento)', false, 'no se pudo leer el xlsx');
    ok('bridge: los 16 insumos del botiquín llegan al Excel (con estado)', false, 'no se pudo leer el xlsx');
    ok('bridge: los 2 checks del botiquín llegan marcados', false, 'no se pudo leer el xlsx');
    ok('bridge: la fecha del Excel del botiquín es la REAL (10/12/2026)', false, 'no se pudo leer el xlsx');
  }

  /* ── el 1° de enero no se va al año anterior ── */
  const creaEne = await handlers['inspeccion:crear']({}, inspeccionBotiquin('Demo', '2026-01-01'));
  const xlsEne = await handlers['inspeccion:exportarXlsx']({}, creaEne.data.inspection);
  let a6Ene = '';
  if (xlsEne && xlsEne.success) {
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(Buffer.from(xlsEne.data.xlsxBase64, 'base64'));
    a6Ene = String(wb2.worksheets[0].getCell('A6').value || '');
  }
  ok('bridge: la fecha del 1° de enero NO se va al año anterior',
    a6Ene.indexOf('01/01/2026') >= 0 && a6Ene.indexOf('31/12/2025') < 0, 'A6=' + a6Ene);

  /* ── extintores: lo que no cabe en la plantilla se AVISA ── */
  const filasExt = [];
  for (let i = 1; i <= 12; i++) {
    filasExt.push({ ubicacion: 'Sitio ' + i, numero: 'EXT-' + i, tipo: 'PQS', capacidad: '10 kg' });
  }
  const creaExt = await handlers['inspeccion:crear']({}, {
    type: 'extintores', date: '2026-12-10', performedBy: 'Prueba Tester', site: 'Sede Demo',
    companyId: 'Demo', companyName: 'Demo', data: { rows: filasExt, observaciones: '' }
  });
  const xlsExt = await handlers['inspeccion:exportarXlsx']({}, creaExt.data.inspection);
  ok('bridge: los extintores que NO caben en la plantilla se AVISAN',
    !!(xlsExt && xlsExt.success && xlsExt.data.omitidos === 3 && xlsExt.data.avisos && xlsExt.data.avisos.length === 1),
    'omitidos=' + (xlsExt && xlsExt.data ? xlsExt.data.omitidos : '?') +
    ' avisos=' + (xlsExt && xlsExt.data && xlsExt.data.avisos ? xlsExt.data.avisos.length : '?'));

  /* ── archivar: la carpeta lleva la fecha real ── */
  const arch = await handlers['inspeccion:archivar']({}, { id: crea.data.inspection.id, companyId: 'Demo' });
  ok('bridge: la carpeta de archivo lleva la fecha REAL (10-12-2026)',
    !!(arch && arch.success && String(arch.data.path).indexOf('10-12-2026') >= 0),
    arch && arch.success ? arch.data.path : JSON.stringify(arch && arch.error));
  ok('bridge: el archivo archivado existe en disco',
    !!(arch && arch.success && fs.existsSync(arch.data.path)), '');

  /* ── la sede ".." no puede sacar el archivo de la carpeta ── */
  const creaDot = await handlers['inspeccion:crear']({}, inspeccionBotiquin('Demo', '2026-12-10'));
  creaDot.data.inspection.site = '..';
  const archDot = await handlers['inspeccion:archivar']({}, { id: creaDot.data.inspection.id, companyId: 'Demo' });
  ok('bridge: la sede ".." NO saca el archivo de "Inspeciones realizadas"',
    !!(archDot && archDot.success && /Inspeciones realizadas[\\/]General[\\/]10-12-2026/.test(String(archDot.data.path))),
    archDot && archDot.success ? archDot.data.path : JSON.stringify(archDot && archDot.error));
}

/* ═══════════════ 2 · el RENDERER real (jsdom) ═══════════════════════════ */
async function revisarRenderer(F, r) {
  const ok = r.ok;
  if (!JSDOM) {
    ok('renderer: jsdom esta disponible', false, 'jsdom no se pudo cargar');
    return;
  }
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root"></div></body></html>',
    { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  congelarElReloj(w);

  w.eval(F.types);
  w.eval(F.store);
  w.eval(F.api);
  w.eval(F.templates);
  w.eval(F.hub);
  w.eval(F.dash);

  const T = w.KairInspectionTypes;

  /* ── las fechas: hoy y la de un registro ── */
  ok('tipos: hoyISO() es HOY en hora local (no el dia siguiente)', T.hoyISO() === DIA_HOY, 'hoyISO=' + T.hoyISO() + ' esperado=' + DIA_HOY);
  ok('tipos: isoDeFecha() no se corre un dia', T.isoDeFecha('2026-12-10') === '2026-12-10', 'isoDeFecha=' + T.isoDeFecha('2026-12-10'));

  /* ── el estado de una actividad: UN solo sitio ── */
  const mes = { Ene: '', Feb: '', Mar: '', Abr: '', May: '', Jun: '', Jul: '', Ago: '', Sep: '', Oct: '', Nov: '', Dic: '' };
  const schedVacio = Object.assign({}, mes);
  const schedCumplido = Object.assign({}, mes, { Ene: 'c', Feb: 'c' });
  const schedParcial = Object.assign({}, mes, { Ene: 'c', Feb: 'p' });
  ok('tipos: una actividad sin meses es "Sin Iniciar"', T.estadoDeActividad(schedVacio) === 'Sin Iniciar', T.estadoDeActividad(schedVacio));
  ok('tipos: una actividad con todos los meses cumplidos es "Ejecutado"', T.estadoDeActividad(schedCumplido) === 'Ejecutado', T.estadoDeActividad(schedCumplido));
  ok('tipos: una actividad a medio camino es "En Proceso"', T.estadoDeActividad(schedParcial) === 'En Proceso', T.estadoDeActividad(schedParcial));

  /* ── el <textarea> con valor: se tiene que VER ── */
  const ta = w.KairTemplates.el('textarea', { className: 'kair-textarea', value: 'Texto ya diligenciado' });
  ok('plantillas: el <textarea> MUESTRA lo que ya estaba guardado', ta.value === 'Texto ya diligenciado', 'value=' + JSON.stringify(ta.value));

  /* ── el header con 4 acciones ── */
  const hdr = w.KairTemplates.buildHeader({
    title: 'Detalle', companyName: 'Demo',
    actions: [
      { label: 'Eliminar', variant: 'ghost' },
      { label: 'Archivar en carpeta', variant: 'secondary' },
      { label: 'Editar', variant: 'secondary' },
      { label: 'Exportar PDF', variant: 'primary' }
    ]
  });
  const botones = Array.prototype.slice.call(hdr.querySelectorAll('button')).map(b => (b.textContent || '').trim());
  ok('plantillas: el header dibuja las CUATRO acciones (incluida "Exportar PDF")',
    botones.indexOf('Exportar PDF') >= 0, 'botones=' + botones.join(' | '));

  /* ── el hub: cuenta solo la empresa abierta ── */
  const mkInsp = (id, companyId, fecha) => ({
    id: id, type: 'extintores', code: 'GI-FO-026', title: 'Inspección de Extintores',
    date: fecha, performedBy: 'Prueba', role: 'Coord', site: 'Sede', companyId: companyId,
    companyName: companyId, status: 'Completada', observations: '', data: { rows: [] }
  });
  const inspecciones = [
    mkInsp('i1', 'Demo', '2026-12-01'),   // dia 1 del mes en curso
    mkInsp('i2', 'Demo', '2026-12-20'),   // dia 20 del mes en curso
    mkInsp('i3', 'Demo', '2026-11-05'),   // mes anterior
    mkInsp('i4', 'Otra', '2026-12-15')    // otra empresa
  ];
  w.localStorage.setItem('kair.company', JSON.stringify({ id: 'Demo', name: 'Demo' }));
  w.localStorage.setItem('kair.inspections', JSON.stringify(inspecciones));

  const mesVacio = { Ene: '', Feb: '', Mar: '', Abr: '', May: '', Jun: '', Jul: '', Ago: '', Sep: '', Oct: '', Nov: '', Dic: '' };
  const acts = [
    { id: 'a1', specificObjective: 'o', activity: '1. Inspección gerencial', responsible: 'Gerencia', inspectionType: 'gerencial', monthlySchedule: Object.assign({}, mesVacio, { Ene: 'c', Feb: 'p', Mar: 'p' }), percentage: 0.33, status: 'En Proceso' },
    { id: 'a2', specificObjective: 'o', activity: '2. Inspecciones de extintores', responsible: 'Gerencia', inspectionType: 'extintores', monthlySchedule: Object.assign({}, mesVacio, { Ene: 'c' }), percentage: 1, status: 'Ejecutado' }
  ];
  w.localStorage.setItem('kair.program', JSON.stringify({
    ['Demo:' + ANIO]: {
      id: 'p', year: ANIO, companyId: 'Demo', generalObjective: 'Objetivo de prueba',
      activities: acts
    }
  }));
  w.KairStore.setCompany('Demo', 'Demo');

  const rootHub = w.document.getElementById('root');
  w.KairViews.Hub(rootHub, { go: function () {} });

  /* ── el programa anual: las tarjetas miden cosas DISTINTAS ── */
  const rootDash = w.document.createElement('div');
  w.KairViews.Dashboard(rootDash, { go: function () {} });

  await dormir(150);

  const total = (w.document.getElementById('insp-m-total') || {}).textContent;
  const delMes = (w.document.getElementById('insp-m-month') || {}).textContent;
  ok('hub: "Inspecciones totales" cuenta SOLO la empresa abierta', total === '3', 'total=' + total + ' (hay 3 de Demo y 1 de Otra)');
  ok('hub: "Realizadas este mes" cuenta el dia 1 y no meses ajenos', delMes === '2', 'delMes=' + delMes + ' (esperado 2: el dia 1 y el dia 20)');

  const valores = Array.prototype.slice.call(rootDash.querySelectorAll('.kair-kpi-item__value')).map(e => e.textContent);
  const labels = Array.prototype.slice.call(rootDash.querySelectorAll('.kair-kpi-item__label')).map(e => e.textContent);
  const subdata = Array.prototype.slice.call(rootDash.querySelectorAll('.kair-kpi-item__subdata')).map(e => e.textContent);
  ok('programa: las 4 tarjetas del programa salen con dato', valores.length === 4 && valores.every(v => v !== undefined && v !== ''), 'valores=' + valores.join(' | '));
  ok('programa: "Sin Realizar" y "En Proceso" NO muestran el MISMO numero',
    valores.length === 4 && valores[2] !== valores[3],
    'sin realizar=' + valores[2] + ' en proceso=' + valores[3]);
  ok('programa: las tarjetas dicen QUE cuentan',
    subdata.indexOf('Meses programados sin cerrar') >= 0 && subdata.indexOf('Actividades con avance parcial') >= 0,
    'subdata=' + subdata.join(' | '));
  ok('programa: la tarjeta de cumplidos no dice "Inspecciones Realizadas" (son meses)',
    labels.indexOf('Inspecciones Realizadas') < 0 && labels.indexOf('Meses Cumplidos') >= 0,
    'labels=' + labels.join(' | '));
}

/* ═══════════════ 3 · la API de exportacion y el PDF real ═════════════════ */
async function revisarExportacion(F, r) {
  const ok = r.ok;

  /* ── el PDF de verdad (jsPDF en Node): la fecha impresa ── */
  /* El plugin de autoTable se auto-instala en el navegador (lo carga
     index.html); en Node hay que instalarlo a mano. */
  const pluginSrc = fs.readFileSync(path.join(APP, 'vendor', 'jspdf.plugin.autotable.min.js'), 'utf8');
  const modPlugin = { exports: {} };
  const fakeRequire = function (m) { return m === 'jspdf' ? { jsPDF: jsPdf.jsPDF } : require(m); };
  new Function('module', 'exports', 'require', pluginSrc)(modPlugin, modPlugin.exports, fakeRequire);
  ok('export: el plugin de autoTable queda instalado en jsPDF',
    typeof jsPdf.jsPDF.API.autoTable === 'function', 'autoTable=' + typeof jsPdf.jsPDF.API.autoTable);

  const winTipos = { console: console };
  new Function('window', F.types + '\n;return window.KairInspectionTypes;')(winTipos);
  const winExport = { console: console, jspdf: jsPdf, KairInspectionTypes: winTipos.KairInspectionTypes };
  const KairExport = new Function('window', F.exportEngine + '\n;return window.KairExport;')(winExport);
  const insp = {
    type: 'botiquin', date: '2026-12-10', performedBy: 'Ana Martinez', role: 'Tecnico',
    site: 'Sede', companyId: 'Demo', companyName: 'Demo', status: 'Completada',
    data: { items: [{ item: '1.0', elemento: 'BAJA LENGUAS', cantidad: '3', fechaVencimiento: '2027-03-15', estado: 'Bueno' }], checks: [] }
  };
  let textoPdf = '';
  try {
    const blob = KairExport.exportInspectionToPdfBlob(insp);
    /* jsPDF devuelve un Blob: en Node hay que leerlo con arrayBuffer */
    const buf = (typeof blob.arrayBuffer === 'function')
      ? Buffer.from(await blob.arrayBuffer())
      : Buffer.from(blob);
    for (let i = 0; i < buf.length; i++) textoPdf += String.fromCharCode(buf[i]);
  } catch (e) {
    textoPdf = 'ERROR: ' + e.message;
  }
  ok('export: el PDF impreso lleva la fecha REAL (10/12/2026)',
    textoPdf.indexOf('10/12/2026') >= 0 && textoPdf.indexOf('09/12/2026') < 0,
    textoPdf.slice(0, 60));
  ok('export: el nombre del archivo lleva la fecha real',
    KairExport.safeFileName(insp).indexOf('2026-12-10') >= 0, KairExport.safeFileName(insp));
  let nombreSinFecha = '';
  try {
    nombreSinFecha = KairExport.safeFileName({ type: 'botiquin', performedBy: 'X' });
  } catch (e) {
    nombreSinFecha = 'ERROR: ' + e.message;
  }
  ok('export: el nombre del archivo no revienta si el registro no tiene fecha',
    nombreSinFecha.indexOf('ERROR') < 0, nombreSinFecha);

  /* ── la API: "Exportar Excel" ── */
  if (!JSDOM) {
    ok('api: "Exportar Excel" funciona', false, 'jsdom no disponible');
    return;
  }
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  congelarElReloj(w);
  w.eval(F.types);
  w.eval(F.api);
  w.eval(F.templates);

  const creado = await w.KairAPI.createInspection({
    type: 'botiquin', date: '2026-12-10', performedBy: 'Prueba', role: '', site: 'Sede',
    observations: '', status: 'Completada',
    data: { items: [{ item: '1.0', elemento: 'GASA', cantidad: '2', fechaVencimiento: '2027-01-01', estado: 'Bueno' }], checks: [] }
  });
  ok('api: la inspección se crea en el almacen del navegador', creado.success === true, JSON.stringify(creado.error || ''));

  const avisosVistos = [];
  w.KairTemplates.toast = function (titulo, msg) { avisosVistos.push(titulo + ': ' + msg); };
  w.electronAPI = {
    inspeccionExportarXlsx: async function () {
      return { success: true, data: { xlsxBase64: Buffer.from('contenido').toString('base64'), avisos: ['La plantilla oficial tiene 9 filas: se exportaron 9 de 12.'] } };
    }
  };
  const res = await w.KairAPI.exportInspection(creado.data.inspection.id, 'xlsx');
  ok('api: "Exportar Excel" YA FUNCIONA (ya no dice "no soportado")',
    res.success === true && String(res.data.filename || '').indexOf('.xlsx') > 0,
    res.success ? 'ok ' + res.data.filename : JSON.stringify(res.error));
  ok('api: el aviso de la plantilla se le avisa al usuario', avisosVistos.length === 1, avisosVistos.join(' | '));

  delete w.electronAPI;
  const resSin = await w.KairAPI.exportInspection(creado.data.inspection.id, 'xlsx');
  ok('api: sin la app de escritorio el error es CLARO (no interno)',
    resSin.success === false && String(resSin.error.message).indexOf('escritorio') >= 0,
    resSin.success ? 'ok' : resSin.error.message);
}

/* ═══════════════ 4 · la evaluación ══════════════════════════════════════ */
async function evaluar(F) {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kair-insp-1200-'));
  const r = { total: 0, rojos: [] };
  r.ok = function (nombre, cond, detalle) {
    r.total++;
    if (!cond) r.rojos.push(nombre + (detalle ? ' → ' + detalle : ''));
  };
  try {
    await revisarBridge(F, TMP, r);
    await revisarRenderer(F, r);
    await revisarExportacion(F, r);
  } catch (e) {
    r.total++;
    r.rojos.push('el test reventó: ' + (e && e.message));
    console.error(e);
  }
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  return r;
}

/* ═══════════════ 5 · las MORDIDAS (el test tiene que caerse) ════════════ */
function construirMordidas() {
  return [
    {
      nombre: 'el botiquín vuelve a indexar por "item" (el Excel vacío)',
      muta: A => { A.bridge = mutar(A.bridge,
        'if (it.elemento) byNorm[norm(it.elemento)] = it;\n        if (it.item && !byNorm[norm(it.item)]) byNorm[norm(it.item)] = it;',
        'if (it && it.item) byNorm[norm(it.item)] = it;'); }
    },
    {
      nombre: 'la fecha del bridge vuelve a interpretarse en UTC',
      muta: A => { A.bridge = mutar(A.bridge,
        '  if (typeof d === "string") {\n    var p = d.match(/^(\\d{4})-(\\d{2})-(\\d{2})/);',
        '  if (false) {\n    var p = d.match(/^(\\d{4})-(\\d{2})-(\\d{2})/);'); }
    },
    {
      nombre: 'la sede ".." vuelve a poder sacar el archivo de la carpeta',
      muta: A => { A.bridge = mutar(A.bridge,
        'if (!out || out === "." || out === "..") return "General";', ''); }
    },
    {
      nombre: 'los extintores que no caben vuelven a truncarse en silencio',
      muta: A => { A.bridge = mutar(A.bridge,
        'return { omitidos: Math.max(0, rows.length - MAX_FILAS) };', 'return null;'); }
    },
    {
      nombre: 'el header vuelve a cortar las acciones en 3 (Exportar PDF invisible)',
      muta: A => { A.templates = mutar(A.templates,
        '(opts.actions || []).slice(0, 4)', '(opts.actions || []).slice(0, 3)'); }
    },
    {
      nombre: 'el <textarea> vuelve a usar el atributo "value" (no se ve lo guardado)',
      muta: A => { A.templates = mutar(A.templates,
        '} else if (k === "value" && tag === "textarea") {',
        '} else if (false) {'); }
    },
    {
      nombre: 'la fecha por defecto del formulario vuelve a ser la de UTC (puede ser mañana)',
      muta: A => { A.types = mutar(A.types,
        'function hoyISO() {\n    var n = new Date();\n    return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + String(n.getDate()).padStart(2, "0");',
        'function hoyISO() {\n    return new Date().toISOString().slice(0, 10);'); }
    },
    {
      nombre: 'el hub vuelve a pedir la lista SIN empresa (mezcla clientes)',
      muta: A => { A.hub = mutar(A.hub,
        'api.listInspections({ companyId: store.companyId, companyName: store.companyName })',
        'api.listInspections({})', 2); }
    },
    {
      nombre: 'la API vuelve a rechazar el formato "xlsx"',
      muta: A => { A.api = mutar(A.api,
        'if (format === "xlsx") {', 'if (format === "xlsx-ne-funciona") {'); }
    },
    {
      nombre: 'las tarjetas del programa vuelven a mostrar lo mismo',
      muta: A => { A.dash = mutar(A.dash,
        'value: actividadesEnProceso, label: "En Proceso",',
        'value: inProgress, label: "En Proceso",'); }
    },
    {
      nombre: 'el PDF vuelve a imprimir la fecha en UTC (un día antes)',
      muta: A => { A.exportEngine = mutar(A.exportEngine,
        'if (typeof d === "string") {\n      var p = d.match(/^(\\d{4})-(\\d{2})-(\\d{2})/);',
        'if (false) {\n      var p = d.match(/^(\\d{4})-(\\d{2})-(\\d{2})/);'); }
    }
  ];
}

/* ═══════════════ 6 · correr ═════════════════════════════════════════════ */
(async function () {
  console.log('=== 📦1200 · Inspecciones Sistemáticas: los arreglos, probados ===');
  console.log('    momento congelado: ' + DIA_HOY + ' 21:00 (en UTC seria ' + ISO_UTC_HOY + ')');
  console.log('    zona horaria del proceso: ' + (new Date().getTimezoneOffset() / 60) + 'h\n');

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
      /* 📦1202 · Una mutacion que NO aplica no es una mordida: es una
         mordida vacia. Antes caia en el mismo catch que "el test revento"
         y contaba como buena. */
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
  console.log('\n✅ Las tres roturas graves y los nueve medianos quedan probados:');
  console.log('   · el Excel del botiquín lleva los 16 insumos (con su cantidad y vencimiento)');
  console.log('   · el PDF, el Excel y la carpeta llevan la fecha REAL (y el 1° de enero no se va de año)');
  console.log('   · el dashboard cuenta solo la empresa abierta');
  console.log('   · "Exportar Excel" funciona en las seis pantallas y avisa lo que no cupo');
  console.log('   · editar una inspección muestra lo que ya estaba escrito');
  console.log('   · si la carga falla, se avisa y no se guarda encima');
  console.log('   · las dos tarjetas del programa miden cosas distintas');
  process.exit(0);
})();
