/* 📦1256 — LA ALINEACION DEL 3.2.1 (Reportes de Accidentes) CON EL 3.2.3
 *
 * Qué verifica:
 *   A. EL PUENTE: la consulta muestra su avance REAL por un canal PROPIO
 *      (furat:progreso, no el del 3.2.3) y respeta la ventana que pidio el
 *      owner en el ingreso inicial.
 *   B. EL RELOJ COMPARTIDO: sin empresa NO hay corrida exitosa (SIN_EMPRESA),
 *      queda guardada y notificada; y se puede correr para una lista.
 *   C. EL RELOJ DEL 3.2.1: las escrituras van EN SERIE y manda la empresa
 *      del PEDIDO (la vista la manda, el main la valida y la registra).
 *   D. EL ALMACEN de la ultima consulta (modulo real, archivo temporal): se
 *      guarda CON su error y el resultado basico no pisa el rico.
 *   E. EL CABLE: main -> preload -> logica.
 *   F. MORDIDAS: mutar el codigo real tiene que romper los checks.
 *
 * Uso: node main/test-furat-alineacion-1256.js
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIR_MOD = path.join(ROOT, 'modules', 'gestion-salud', 'reportes-accidentes');
const F_LOGIC = path.join(DIR_MOD, 'reportes-accidentes-logic.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');
const F_MAINJS = path.join(ROOT, 'main.js');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');
const F_PROG = path.join(ROOT, 'main', 'furat-programador.js');
const F_PROG_ARL = path.join(ROOT, 'main', 'arl-programador.js');
const F_ALMACEN = path.join(ROOT, 'main', 'furat-ultima-consulta.js');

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
function bloqueEn(src, nombre) {
  const re = new RegExp('(async )?function ' + nombre + '\\([\\s\\S]*?\\n\\}');
  const m = re.exec(src);
  return m ? m[0] : '';
}

const logic = leer(F_LOGIC);
const visor = leer(path.join(DIR_MOD, 'reportes-accidentes-viewer.js'));
const css = leer(path.join(DIR_MOD, 'reportes-accidentes-view.css'));
const preload = leer(F_PRELOAD);
const mainjs = leer(F_MAINJS);
const bridge = leer(F_BRIDGE);
const prog = leer(F_PROG);
const progArl = leer(F_PROG_ARL);
const almacenSrc = leer(F_ALMACEN);

const PROG_ARL = require(F_PROG_ARL);
const PROG_FURAT = require(F_PROG);
const ALMACEN = require(F_ALMACEN);

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ka-1256-'));

/* ── A · EL PUENTE ────────────────────────────────────────────────────────── */

chk('A1 · el ingreso inicial respeta la ventana que pidio el owner',
  bridge.indexOf('mostrarVentana: !!params.mostrarVentana') >= 0);

chk('A2 · el avance sale por un canal PROPIO (no por el del 3.2.3)',
  bridge.indexOf("send('furat:progreso', payload)") >= 0 &&
  bloqueEn(bridge, '_progresoFuratBroadcast').indexOf("'arl:progreso'") < 0);

chk('A3 · existen las cuatro funciones del avance',
  ['_progresoFuratIniciar', '_progresoFurat', '_progresoFuratFin', '_progresoFuratBroadcast']
    .every(function (n) { return bridge.indexOf('function ' + n + '(') >= 0; }));

chk('A4 · el avance recorre las 4 fases (sesion, contrato, consulta, resultado)',
  [1, 2, 3, 4].every(function (f) { return bridge.indexOf('_progresoFurat(' + f + ', ') >= 0; }));

chk('A5 · la consulta real vive en la funcion interna; la publica solo avisa',
  bridge.indexOf('async function _consultarAccidentesSinRadicarInterno(params) {') >= 0 &&
  bloqueEn(bridge, 'consultarAccidentesSinRadicar')
    .indexOf('_consultarAccidentesSinRadicarInterno(p)') >= 0);

chk('A6 · si la ARL ya esta ocupada NO se toca el avance ajeno',
  (function () {
    const b = bloqueEn(bridge, 'consultarAccidentesSinRadicar');
    return b.indexOf('if (_consultaEnCurso || _exportEnCurso) {') >= 0 &&
      b.indexOf('return await _consultarAccidentesSinRadicarInterno(p);') >= 0;
  })());

chk('A7 · la envoltura avisa el inicio y el final (bien o mal)',
  (function () {
    const b = bloqueEn(bridge, 'consultarAccidentesSinRadicar');
    return b.indexOf('_progresoFuratIniciar(') >= 0 &&
      b.indexOf('_progresoFuratFin(true,') >= 0 &&
      b.indexOf('_progresoFuratFin(false,') >= 0;
  })());

/* ── B · EL RELOJ COMPARTIDO ──────────────────────────────────────────────── */

/** Un reloj con dependencias falsas: ni Electron, ni portal, ni red. */
function armarReloj(opciones) {
  const o = opciones || {};
  const archivo = path.join(TMP, 'prog-arl-' + (o.nombre || 'x') + '.json');
  const llamadas = { exportadas: [], avisadas: [] };
  const p = PROG_ARL.crearProgramador({
    archivo: archivo,
    leerEmpresas: async function () { return o.empresas || []; },
    resolverCarpetaArl: async function (empresa) { return 'C:\\prueba\\' + empresa; },
    exportar: async function (params) {
      llamadas.exportadas.push(params);
      return { success: true, data: { nombre: 'ok', ruta: 'x' } };
    },
    notificar: function (corrida) { llamadas.avisadas.push(corrida); },
    cerrarPortal: function () {},
    ahora: function () { return new Date(2026, 11, 21, 9, 0, 0); },
    log: function () {},
    sinEmpresasEsError: o.sinEmpresasEsError,
    errorSinEmpresas: o.errorSinEmpresas
  });
  return { prog: p, llamadas: llamadas, archivo: archivo };
}

/* ── C · EL RELOJ DEL 3.2.1 ───────────────────────────────────────────────── */

function armarFurat(opciones) {
  const o = opciones || {};
  const dir = fs.mkdtempSync(path.join(TMP, 'furat-'));
  const llamadas = { consultadas: [], guardadas: [], avisadas: [] };
  const furat = PROG_FURAT.crearProgramadorFurat({
    configPath: path.join(dir, 'config.json'),
    consultar: async function (params) {
      llamadas.consultadas.push(params);
      if (o.falla) {
        return { success: false, error: { code: 'ERROR_CONSULTA', message: 'No se pudo consultar la ARL.' } };
      }
      return { success: true, data: { items: [{ id: 1 }, { id: 2 }] } };
    },
    cerrarPortal: function () {},
    guardarResultadoEmpresa: async function (empresa, res) {
      llamadas.guardadas.push({ empresa: empresa, res: res });
    },
    notificar: function (corrida) { llamadas.avisadas.push(corrida); },
    log: function () {}
  });
  return { furat: furat, llamadas: llamadas, dir: dir };
}

(async function () {

  /* ── B (comportamiento) ─────────────────────────────────────────────────── */

  const r1 = armarReloj({ nombre: 'sin-empresa', sinEmpresasEsError: true });
  const res1 = await r1.prog.correr('programada');
  chk('B1 · sin empresa la corrida NO se da por buena: devuelve SIN_EMPRESA',
    !!(res1 && res1.success === false && res1.error && res1.error.code === 'SIN_EMPRESA'),
    JSON.stringify(res1 && res1.error));

  chk('B2 · la corrida fallida queda GUARDADA (0 empresas, con su error)',
    (function () {
      const crudo = JSON.parse(fs.readFileSync(r1.archivo, 'utf8'));
      const u = crudo.ultimaCorrida;
      return !!u && u.empresas === 0 && u.ok === 0 && !!u.error && u.error.code === 'SIN_EMPRESA';
    })());

  chk('B3 · la corrida fallida se NOTIFICA (la vista se entera)',
    r1.llamadas.avisadas.length === 1 && !!r1.llamadas.avisadas[0].error);

  chk('B4 · sin empresa no se consulta NADA en la ARL',
    r1.llamadas.exportadas.length === 0);

  const r2 = armarReloj({ nombre: 'sin-opcion', empresas: [] });
  const res2 = await r2.prog.correr('programada');
  chk('B5 · sin la opcion el reloj NO cambia (el 3.2.3 sigue igual)',
    !!(res2 && res2.success === true && res2.data.empresas === 0),
    JSON.stringify(res2 && res2.error));

  const r3 = armarReloj({
    nombre: 'lista', empresas: ['Aseplus', 'Tempoactiva'], sinEmpresasEsError: true
  });
  await r3.prog.correr('manual', ['Tempoactiva']);
  chk('B6 · con una lista de empresas se corre SOLO para esas',
    r3.llamadas.exportadas.length === 1 && r3.llamadas.exportadas[0].empresa === 'Tempoactiva',
    r3.llamadas.exportadas.map(function (p) { return p.empresa; }).join(','));

  const r4 = armarReloj({
    nombre: 'aviso', sinEmpresasEsError: true,
    errorSinEmpresas: { code: 'SIN_EMPRESA', message: 'Abre el 3.2.1 de una empresa.' }
  });
  const res4 = await r4.prog.correr('programada');
  chk('B7 · el aviso de "sin empresa" se puede inyectar (el del 3.2.1)',
    !!(res4 && res4.error && res4.error.message === 'Abre el 3.2.1 de una empresa.'));

  chk('B8 · el reloj compartido acepta la lista y la opcion (codigo real)',
    progArl.indexOf('async function correr(motivo, empresasPedidas) {') >= 0 &&
    progArl.indexOf('const sinEmpresasEsError = !!op.sinEmpresasEsError;') >= 0);

  /* ── C (comportamiento) ─────────────────────────────────────────────────── */

  const f1 = armarFurat({ nombre: 'a' });
  const resF1 = await f1.furat.prog.correr('programada');
  chk('C1 · el reloj del 3.2.1, sin empresa registrada, devuelve SIN_EMPRESA',
    !!(resF1 && resF1.success === false && resF1.error && resF1.error.code === 'SIN_EMPRESA'),
    JSON.stringify(resF1 && resF1.error));

  chk('C2 · el aviso por defecto es el del 3.2.1 (abrir el 3.2.1 de una empresa)',
    !!(resF1 && resF1.error && resF1.error.message.indexOf('abre el 3.2.1') >= 0));

  const f2 = armarFurat({ nombre: 'b' });
  await f2.furat.guardarEmpresa('Aseplus');
  const resF2 = await f2.furat.prog.correr('manual', ['Tempoactiva']);
  chk('C3 · la empresa del PEDIDO manda (se consulta esa, no la registrada)',
    f2.llamadas.consultadas.length === 1 && f2.llamadas.consultadas[0].empresa === 'Tempoactiva' &&
    !!resF2 && resF2.success === true,
    JSON.stringify(f2.llamadas.consultadas.map(function (p) { return p.empresa; })));

  chk('C4 · la ultima corrida se guarda CON su resultado (el basico, por empresa)',
    f2.llamadas.guardadas.length === 1 && f2.llamadas.guardadas[0].empresa === 'Tempoactiva' &&
    f2.llamadas.guardadas[0].res.ok === true &&
    f2.llamadas.guardadas[0].res.mensaje === '2 accidentes sin radicar',
    JSON.stringify(f2.llamadas.guardadas));

  const f3 = armarFurat({ nombre: 'c', falla: true });
  await f3.furat.guardarEmpresa('Aseplus');
  const resF3 = await f3.furat.prog.correr('programada');
  chk('C5 · una consulta que FALLA tambien queda guardada (con su error)',
    f3.llamadas.guardadas.length === 1 && f3.llamadas.guardadas[0].res.ok === false &&
    f3.llamadas.guardadas[0].res.codigo === 'ERROR_CONSULTA' &&
    !!resF3 && resF3.success === true && resF3.data.ok === 0,
    JSON.stringify(f3.llamadas.guardadas));

  const f4 = armarFurat({ nombre: 'd' });
  await Promise.all([
    f4.furat.guardarConsulta('Aseplus', { items: [1] }),
    f4.furat.guardarConsulta('Tempoactiva', { items: [2] }),
    f4.furat.guardarEmpresa('Cootracom')
  ]);
  const crudo4 = JSON.parse(fs.readFileSync(f4.furat.archivoDatos, 'utf8'));
  chk('C6 · las escrituras van EN SERIE: tres guardados a la vez no se pisan',
    !!crudo4.empresas && !!crudo4.empresas.Aseplus && !!crudo4.empresas.Tempoactiva &&
    crudo4.empresa === 'Cootracom',
    JSON.stringify(Object.keys(crudo4.empresas || {})));

  chk('C7 · el reloj del 3.2.1 usa la serie y la empresa del pedido (codigo real)',
    prog.indexOf('return await _enSerie(async function () {') >= 0 &&
    prog.indexOf("const pedida = String(p.empresa || '').trim();") >= 0 &&
    prog.indexOf('if (pedida) await furat.guardarEmpresa(pedida);') >= 0 &&
    prog.indexOf("return await prog.correr('manual', [empresa]);") >= 0);

  /* ── D · EL ALMACEN DE LA ULTIMA CONSULTA ───────────────────────────────── */

  chk('D1 · una consulta sin estado valido no se guarda ni se muestra',
    ALMACEN.normalizarConsulta(null) === null &&
    ALMACEN.normalizarConsulta({}) === null &&
    ALMACEN.normalizarConsulta({ estado: 'raro' }) === null);

  chk('D2 · una consulta terminada siempre tiene sus 4 fases y el 100%',
    (function () {
      const c = ALMACEN.normalizarConsulta({ estado: 'terminado', fases: 'no-es-array' });
      return !!c && c.fase === 4 && c.pct === 100 && c.fases.length === 4 &&
        c.fases.every(function (f) { return f.estado === 'pending'; });
    })());

  chk('D3 · los logs de una fase se recortan (30) y se limpian',
    (function () {
      const logs = [];
      for (let i = 0; i < 50; i++) logs.push({ hora: '10:00:00', texto: 'x' + i, nivel: 'raro' });
      const c = ALMACEN.normalizarConsulta({
        estado: 'error', fases: [{ estado: 'error', logs: logs }]
      });
      return !!c && c.fases[0].logs.length === 30 && c.fases[0].logs[0].nivel === 'info';
    })());

  chk('D4 · el resultado del reloj parsea la cantidad del mensaje',
    (function () {
      const c = ALMACEN.armarConsultaProgramador('Aseplus', {
        ok: true, mensaje: '2 accidentes sin radicar', inicioTs: 1000, finTs: 2000
      });
      return c.estado === 'terminado' && c.cantidad === 2 && c.empresa === 'Aseplus' &&
        c.validado === false && c.origen === 'automatico';
    })());

  chk('D5 · el resultado con error marca la primera fase y su log',
    (function () {
      const c = ALMACEN.armarConsultaProgramador('Aseplus', {
        ok: false, mensaje: 'No se pudo consultar la ARL.',
        codigo: 'ERROR_CONSULTA', motivo: 'manual'
      });
      return c.estado === 'error' && c.fase === 0 && c.pct === 0 &&
        c.fases[0].estado === 'error' && c.fases[0].logs[0].nivel === 'err' &&
        c.codigo === 'ERROR_CONSULTA' && c.origen === 'manual';
    })());

  const dirA = fs.mkdtempSync(path.join(TMP, 'alm-'));
  const alm = ALMACEN.crearAlmacenUltimaConsulta({
    configPath: path.join(dirA, 'config.json'), log: function () {}
  });

  const guardado = await alm.guardar('Aseplus', {
    estado: 'terminado', fase: 4, pct: 100,
    mensaje: '2 accidentes sin radicar', cantidad: 2, inicioTs: 1000, finTs: 2000,
    validado: true,
    fases: [{ estado: 'done', mensaje: 'Sesion lista', logs: [] }]
  });
  const leido = await alm.leer('Aseplus');
  chk('D6 · se guarda y se lee la ultima consulta de una empresa',
    guardado === true && !!leido && leido.empresa === 'Aseplus' && leido.cantidad === 2 &&
    leido.validado === true && leido.fases[0].mensaje === 'Sesion lista');

  chk('D7 · una empresa que nunca se consulto devuelve null',
    (await alm.leer('Tempoactiva')) === null);

  await alm.guardarResultadoEmpresa('Aseplus', {
    ok: true, mensaje: '2 accidentes sin radicar', inicioTs: 1000, finTs: 2100
  });
  const trasBasico = await alm.leer('Aseplus');
  chk('D8 · el resultado BASICO del main no pisa el RICO de la vista',
    !!trasBasico && trasBasico.validado === true &&
    trasBasico.fases[0].mensaje === 'Sesion lista',
    JSON.stringify({ validado: trasBasico && trasBasico.validado }));

  await alm.guardarResultadoEmpresa('Aseplus', {
    ok: false, mensaje: 'No se pudo consultar la ARL.', inicioTs: 5000, finTs: 6000
  });
  const trasNueva = await alm.leer('Aseplus');
  chk('D9 · una corrida MAS RECIENTE si reemplaza a la anterior',
    !!trasNueva && trasNueva.estado === 'error' && trasNueva.validado === false);

  const dirB = fs.mkdtempSync(path.join(TMP, 'alm2-'));
  const alm2 = ALMACEN.crearAlmacenUltimaConsulta({
    configPath: path.join(dirB, 'config.json'), log: function () {}
  });
  await Promise.all([
    alm2.guardar('Aseplus', { estado: 'terminado', mensaje: 'a', inicioTs: 1, finTs: 2 }),
    alm2.guardar('Tempoactiva', { estado: 'terminado', mensaje: 'b', inicioTs: 1, finTs: 2 }),
    alm2.guardar('Cootracom', { estado: 'error', mensaje: 'c', inicioTs: 1, finTs: 2 })
  ]);
  const crudoB = JSON.parse(fs.readFileSync(alm2.archivo, 'utf8'));
  chk('D10 · las escrituras del almacen van EN SERIE (las tres empresas quedan)',
    !!crudoB.empresas && Object.keys(crudoB.empresas).length === 3,
    JSON.stringify(Object.keys(crudoB.empresas || {})));

  chk('D11 · el almacen registra sus dos canales IPC',
    almacenSrc.indexOf("ipcMain.handle('furat:ultima-consulta-leer'") >= 0 &&
    almacenSrc.indexOf("ipcMain.handle('furat:ultima-consulta-guardar'") >= 0);

  /* ── E · EL CABLE ───────────────────────────────────────────────────────── */

  chk('E1 · el main registra el almacen de la ultima consulta',
    mainjs.indexOf("require('./main/furat-ultima-consulta')") >= 0 &&
    mainjs.indexOf('registrarUltimaConsultaFurat(app, {') >= 0);

  chk('E2 · el main le pasa al reloj el guardado por empresa y el SIN_EMPRESA',
    mainjs.indexOf('guardarResultadoEmpresa: function (empresa, res)') >= 0 &&
    mainjs.indexOf('ultimaConsultaFurat.guardarResultadoEmpresa(empresa, res)') >= 0 &&
    mainjs.indexOf('sinEmpresasEsError: true') >= 0);

  chk('E3 · el preload expone los tres canales nuevos del 3.2.1',
    preload.indexOf('furatUltimaConsultaLeer:') >= 0 &&
    preload.indexOf('furatUltimaConsultaGuardar:') >= 0 &&
    preload.indexOf('onFuratProgreso:') >= 0);

  chk('E4 · el preload manda la empresa del pedido al correr',
    preload.indexOf("furatProgramacionCorrer: (payload) => ipcRenderer.invoke('furat:programacion-correr', payload || {})") >= 0);

  chk('E5 · la logica tiene los dos casos de la ultima consulta',
    logic.indexOf("case 'furat-ultima-consulta-leer':") >= 0 &&
    logic.indexOf("case 'furat-ultima-consulta-guardar':") >= 0);

  chk('E6 · la logica REENVIA al iframe los eventos del main (con su canal)',
    logic.indexOf("type: 'furat-evento'") >= 0 &&
    logic.indexOf("'onFuratProgramacion'") >= 0 &&
    logic.indexOf("'onFuratProgreso'") >= 0);

  chk('E7 · la logica cierra esos canales al destruirse',
    logic.indexOf('(this._desuscribirEventos || []).forEach') >= 0 &&
    logic.indexOf('this._desuscribirEventos = [];') >= 0);

  chk('E8 · la logica REENVIA la empresa del pedido en "Consultar ahora"',
    logic.indexOf('window.electronAPI.furatProgramacionCorrer(payload || {})') >= 0);

  chk('E9 · la consulta de a mano corre por el flujo persistente y respeta las ventanas',
    bloqueEn(visor, 'consultarSinRadicar').indexOf("callParentAPI('furat-programacion-correr', { empresa: empresa })") >= 0 &&
    bloqueEn(visor, 'consultarSinRadicar').indexOf("callParentAPI('arl-accidentes-sin-legalizar'") < 0 &&
    prog.indexOf('mostrarVentana: !!params.mostrarVentana') >= 0 &&
    prog.indexOf("origen: params.origen === 'manual' ? 'manual' : 'automatico'") >= 0 &&
    progArl.indexOf('mostrarVentana: !!cfg.mostrarVentana') >= 0 &&
    progArl.indexOf("origen: motivo === 'manual' ? 'manual' : 'automatico'") >= 0);

  chk('E10 · el avance del puente usa el origen que dice el pedido',
    bridge.indexOf("p.origen || (p.silencioso ? 'automatico' : 'manual')") >= 0);

  chk('E11 · el visor escucha el avance y lo pinta en el boton "Automatica"',
    visor.indexOf('function iniciarProgresoFuratAutoSinRadicar() {') >= 0 &&
    visor.indexOf("d.type !== 'furat-evento' || d.canal !== 'progreso'") >= 0 &&
    visor.indexOf("wrap.classList.toggle('is-progreso', visiblePropio);") >= 0 &&
    visor.indexOf('iniciarProgresoFuratAutoSinRadicar();') >= 0);

  chk('E12 · el preload expone el canal del avance y la logica lo reenvia',
    preload.indexOf("ipcRenderer.on('furat:progreso', listener);") >= 0 &&
    logic.indexOf("this._suscribirEventoFurat(viewerFrame, 'progreso', 'onFuratProgreso')") >= 0);

  chk('E13 · la logica REENVIA silencioso, mostrarVentana y origen (si no, la ventana se abre igual)',
    logic.indexOf('silencioso: !!(payload && payload.silencioso),') >= 0 &&
    logic.indexOf('mostrarVentana: !!(payload && payload.mostrarVentana),') >= 0 &&
    logic.indexOf("origen: (payload && payload.origen) || 'manual'") >= 0);

  chk('E14 · el puente trata el 404 "No se encontraron accidentes sin legalizar" como resultado vacio',
    bridge.indexOf('res.statusCode === 404 && /No se encontraron accidentes sin legalizar/i.test(cuerpo)') >= 0 &&
    bridge.indexOf('resolve({ ok: true, datos: {}, sinResultados: true });') >= 0 &&
    bridge.indexOf('res.sinResultados ?') >= 0 &&
    bridge.indexOf("String(nitElegido || '')") >= 0);

  chk('E15 · el aviso de ERROR ya no usa la caja verde de "todo en orden"',
    visor.indexOf("'<div class=\"furat-sinradicar__error\">' + escapeHtml(mensaje)") >= 0 &&
    /\.furat-sinradicar__error \{[\s\S]*?var\(--furat-danger/.test(css) &&
    /\.furat-sinradicar__vacio \{[\s\S]*?var\(--furat-success/.test(css));

  chk('E16 · la vista restaura la ultima consulta de la empresa (rica + tabla)',
    bloqueEn(visor, 'cargarUltimaAutoSinRadicar').indexOf("callParentAPI('furat-ultima-consulta-leer'") >= 0 &&
    bloqueEn(visor, 'cargarUltimaAutoSinRadicar').indexOf('exp.aplicar(rica)') >= 0 &&
    bloqueEn(visor, 'cargarUltimaAutoSinRadicar').indexOf("callParentAPI('furat-sin-radicar-ultimo'") >= 0 &&
    bloqueEn(visor, 'cargarUltimaAutoSinRadicar').indexOf('renderSinRadicar(u.datos)') >= 0 &&
    bloqueEn(visor, 'cargarUltimaAutoSinRadicar').indexOf("rica.estado === 'error'") >= 0);

  chk('E17 · al terminar (bien o mal) la vista guarda el resultado RICO validado',
    bloqueEn(visor, 'iniciarProgresoFuratAutoSinRadicar').indexOf('guardarUltimaConsultaFuratAutoSinRadicar();') >= 0 &&
    bloqueEn(visor, 'guardarUltimaConsultaFuratAutoSinRadicar').indexOf("callParentAPI('furat-ultima-consulta-guardar'") >= 0 &&
    bloqueEn(visor, 'guardarUltimaConsultaFuratAutoSinRadicar').indexOf('consulta: snap') >= 0 &&
    bloqueEn(visor, 'iniciarProgresoFuratAutoSinRadicar').indexOf('validado: true') >= 0);

  chk('E18 · el boton manual usa el flujo persistente y refresca estado + tabla',
    bloqueEn(visor, 'consultarSinRadicar').indexOf('errorDeCorridaFurat(res)') >= 0 &&
    bloqueEn(visor, 'consultarSinRadicar').indexOf('await cargarAutoSinRadicar();') >= 0 &&
    bloqueEn(visor, 'consultarSinRadicar').indexOf('await cargarUltimaAutoSinRadicar();') >= 0);

  chk('E19 · el panel usa estado local y "Guardado." no pisa la ultima corrida',
    visor.indexOf('function _autoEstadoSinRadicar()') >= 0 &&
    bloqueEn(visor, 'pintarAutoSinRadicar').indexOf('cfg.ultimaCorrida') >= 0 &&
    bloqueEn(visor, 'setupAutoSinRadicar').indexOf("addEventListener('change'") >= 0 &&
    visor.indexOf("estado.textContent = 'Guardado.'") < 0 &&
    visor.indexOf("document.getElementById('autoSinRadicarAviso')") >= 0);

  /* ── F · MORDIDAS ───────────────────────────────────────────────────────── */

  const FUENTES = {
    bridge: bridge, progArl: progArl, prog: prog, almacen: almacenSrc,
    logic: logic, preload: preload, mainjs: mainjs, visor: visor, css: css
  };

  /* [descripcion, archivo, mutar, testigo, el testigo DEBE estar?, check que lo vigila] */
  const MUT = [
    ['el ingreso inicial vuelve a ocultar la ventana', 'bridge',
      function (s) { return s.split('mostrarVentana: !!params.mostrarVentana').join('mostrarVentana: false'); },
      'mostrarVentana: !!params.mostrarVentana', false,
      function (s) { return s.indexOf('mostrarVentana: !!params.mostrarVentana') < 0; }],

    ['el avance se va por el canal del 3.2.3', 'bridge',
      function (s) { return s.split("send('furat:progreso', payload)").join("send('arl:progreso', payload)"); },
      "send('furat:progreso', payload)", false,
      function (s) {
        return !(s.indexOf("send('furat:progreso', payload)") >= 0 &&
          bloqueEn(s, '_progresoFuratBroadcast').indexOf("'arl:progreso'") < 0);
      }],

    ['la envoltura toca el avance ajeno aunque la ARL este ocupada', 'bridge',
      function (s) { return s.split('if (_consultaEnCurso || _exportEnCurso) {').join('if (false) {'); },
      'if (_consultaEnCurso || _exportEnCurso) {', false,
      function (s) {
        return bloqueEn(s, 'consultarAccidentesSinRadicar')
          .indexOf('if (_consultaEnCurso || _exportEnCurso) {') < 0;
      }],

    ['la envoltura deja de avisar el final', 'bridge',
      function (s) { return s.split('_progresoFuratFin(true,').join('_nada(true,'); },
      '_progresoFuratFin(true,', false,
      function (s) {
        return bloqueEn(s, 'consultarAccidentesSinRadicar').indexOf('_progresoFuratFin(true,') < 0;
      }],

    ['el reloj compartido deja de aceptar la lista de empresas', 'progArl',
      function (s) { return s.split('async function correr(motivo, empresasPedidas) {').join('async function correr(motivo) {'); },
      'async function correr(motivo, empresasPedidas) {', false,
      function (s) { return s.indexOf('async function correr(motivo, empresasPedidas) {') < 0; }],

    ['el reloj compartido apaga el SIN_EMPRESA', 'progArl',
      function (s) { return s.split('const sinEmpresasEsError = !!op.sinEmpresasEsError;').join('const sinEmpresasEsError = false;'); },
      'const sinEmpresasEsError = !!op.sinEmpresasEsError;', false,
      function (s) { return s.indexOf('const sinEmpresasEsError = !!op.sinEmpresasEsError;') < 0; }],

    ['las escrituras del 3.2.1 dejan de ir en serie', 'prog',
      function (s) { return s.split('return await _enSerie(async function () {').join('return await (async function () {'); },
      'return await _enSerie(async function () {', false,
      function (s) { return s.indexOf('return await _enSerie(async function () {') < 0; }],

    ['el main deja de mandar la empresa del pedido', 'prog',
      function (s) { return s.split("const pedida = String(p.empresa || '').trim();").join("const pedida = '';"); },
      "const pedida = String(p.empresa || '').trim();", false,
      function (s) { return s.indexOf("const pedida = String(p.empresa || '').trim();") < 0; }],

    ['el basico del main pisa el rico de la vista', 'almacen',
      function (s) { return s.split('if (actual && actual.validado && !nueva.validado &&').join('if (false &&'); },
      'if (actual && actual.validado && !nueva.validado &&', false,
      function (s) { return s.indexOf('if (actual && actual.validado && !nueva.validado &&') < 0; }],

    ['la logica bota la empresa del pedido', 'logic',
      function (s) { return s.split('window.electronAPI.furatProgramacionCorrer(payload || {})').join('window.electronAPI.furatProgramacionCorrer()'); },
      'window.electronAPI.furatProgramacionCorrer(payload || {})', false,
      function (s) { return s.indexOf('window.electronAPI.furatProgramacionCorrer(payload || {})') < 0; }],

    ['la logica deja de reenviar los eventos al iframe', 'logic',
      function (s) { return s.split("type: 'furat-evento'").join("type: 'otra-cosa'"); },
      "type: 'furat-evento'", false,
      function (s) { return s.indexOf("type: 'furat-evento'") < 0; }],

    ['el preload pierde el canal de la ultima consulta', 'preload',
      function (s) { return s.split('furatUltimaConsultaLeer:').join('furatOtraLeer:'); },
      'furatUltimaConsultaLeer:', false,
      function (s) { return s.indexOf('furatUltimaConsultaLeer:') < 0; }],

    ['el main deja de exigir empresa en la corrida', 'mainjs',
      function (s) { return s.split('sinEmpresasEsError: true').join('sinEmpresasEsError: false'); },
      'sinEmpresasEsError: true', false,
      function (s) { return s.indexOf('sinEmpresasEsError: true') < 0; }],

    ['el visor deja de escuchar el avance de la consulta', 'visor',
      function (s) {
        return s.split("if (!d || d.type !== 'furat-evento' || d.canal !== 'progreso') return;")
          .join('if (!d) return;');
      },
      "d.canal !== 'progreso'", false,
      function (s) { return s.indexOf("d.canal !== 'progreso'") < 0; }],

    ['la logica vuelve a botar el silencioso del pedido', 'logic',
      function (s) { return s.split('silencioso: !!(payload && payload.silencioso),').join('silencioso: false,'); },
      'silencioso: !!(payload && payload.silencioso),', false,
      function (s) { return s.indexOf('silencioso: !!(payload && payload.silencioso),') < 0; }],

    ['el puente vuelve a tratar el 404 como un fallo', 'bridge',
      function (s) { return s.split('resolve({ ok: true, datos: {}, sinResultados: true });').join("resolve({ ok: false, motivo: 'x' });"); },
      'datos: {}, sinResultados: true', false,
      function (s) { return s.indexOf('datos: {}, sinResultados: true') < 0; }],

    ['el aviso de error vuelve a la caja verde', 'visor',
      function (s) { return s.split('furat-sinradicar__error').join('furat-sinradicar__vacio'); },
      'furat-sinradicar__error', false,
      function (s) { return s.indexOf('furat-sinradicar__error') < 0; }],

    ['la vista deja de guardar la ultima consulta al terminar', 'visor',
      function (s) { return s.split('guardarUltimaConsultaFuratAutoSinRadicar();').join('/* no se guarda */'); },
      'guardarUltimaConsultaFuratAutoSinRadicar();', false,
      function (s) {
        return bloqueEn(s, 'iniciarProgresoFuratAutoSinRadicar')
          .indexOf('guardarUltimaConsultaFuratAutoSinRadicar();') < 0;
      }],

    ['la vista deja de restaurar la ultima consulta al abrirse', 'visor',
      function (s) { return s.split("callParentAPI('furat-ultima-consulta-leer'").join("callParentAPI('furat-otra-consulta-leer'"); },
      "callParentAPI('furat-ultima-consulta-leer'", false,
      function (s) {
        return bloqueEn(s, 'cargarUltimaAutoSinRadicar')
          .indexOf("callParentAPI('furat-ultima-consulta-leer'") < 0;
      }],

    ['la vista deja de aplicar el estado restaurado a la UI', 'visor',
      function (s) { return s.split('exp.aplicar(rica)').join('void(rica)'); },
      'exp.aplicar(rica)', false,
      function (s) {
        return bloqueEn(s, 'cargarUltimaAutoSinRadicar').indexOf('exp.aplicar(rica)') < 0;
      }],

    ['el boton manual vuelve a pegarle directo al puente (sin flujo persistente)', 'visor',
      function (s) {
        return s.split("callParentAPI('furat-programacion-correr', { empresa: empresa })")
          .join("callParentAPI('arl-accidentes-sin-legalizar', { empresa: empresa })");
      },
      "callParentAPI('furat-programacion-correr', { empresa: empresa })", false,
      function (s) {
        const b = bloqueEn(s, 'consultarSinRadicar');
        return b.indexOf("callParentAPI('furat-programacion-correr', { empresa: empresa })") < 0 ||
          b.indexOf("callParentAPI('arl-accidentes-sin-legalizar'") >= 0;
      }],

    ['el reloj del 3.2.1 pierde el origen manual', 'progArl',
      function (s) { return s.split("origen: motivo === 'manual' ? 'manual' : 'automatico',").join("origen: 'automatico',"); },
      "origen: motivo === 'manual' ? 'manual' : 'automatico',", false,
      function (s) { return s.indexOf("origen: motivo === 'manual' ? 'manual' : 'automatico',") < 0; }]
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
  chk('F1 · las mutaciones del codigo real rompen los checks (' + mordidas + '/' + MUT.length + ')',
    mordidas === MUT.length, detalle.join(' | '));

  correr();
})();
