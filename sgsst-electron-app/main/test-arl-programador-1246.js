/* 📦1246 — La descarga AUTOMATICA del Excel de la ARL (lunes y viernes).
 *
 * Qué verifica:
 *   A. LA REGLA DEL CALENDARIO: la hora, los días, la marca del día y la
 *      corrida atrasada (la app abierta después de la hora descarga igual).
 *   B. LA CORRIDA: una empresa por vez, las que NO tienen carpeta 3.2.3 se
 *      saltan, una que falla no tumba a las demás, y la marca del día queda
 *      escrita (para no volver a correr el mismo día).
 *   C. EL CABLEADO: el bridge exporta la descarga y la carpeta, el main
 *      registra el reloj, el preload expone los canales y el 3.2.3 tiene el
 *      panel emergente (con los días y la hora por defecto).
 *   D. MORDIDAS: dos mutaciones del código que este test tiene que DETECTAR.
 *
 * Se corre con: node main/test-arl-programador-1246.js
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico');
const F_HTML = path.join(DIR, 'registro-estadistico.html');
const F_JS = path.join(DIR, 'registro-estadistico.js');
const F_CSS = path.join(DIR, 'registro-estadistico.css');
const F_PROG = path.join(ROOT, 'main', 'arl-programador.js');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');
const F_MAIN = path.join(ROOT, 'main.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');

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

const PROG = require(F_PROG);
const html = fs.readFileSync(F_HTML, 'utf8');
const js = fs.readFileSync(F_JS, 'utf8');
const css = fs.readFileSync(F_CSS, 'utf8');
const bridge = fs.readFileSync(F_BRIDGE, 'utf8');
const mainJs = fs.readFileSync(F_MAIN, 'utf8');
const preload = fs.readFileSync(F_PRELOAD, 'utf8');

// ── Fechas de referencia (hora local) ───────────────────────────────────────
// 19-dic-2026 es sábado: el lunes es el 21 y el viernes es el 25.
const LUNES_0900 = new Date(2026, 11, 21, 9, 0, 0);
const LUNES_0859 = new Date(2026, 11, 21, 8, 59, 0);
const LUNES_1400 = new Date(2026, 11, 21, 14, 0, 0);
const MARTES_0900 = new Date(2026, 11, 22, 9, 0, 0);
const VIERNES_0900 = new Date(2026, 11, 25, 9, 0, 0);
const MIERCOLES_1000 = new Date(2026, 11, 23, 10, 0, 0);

// ══════════════════ A. LA REGLA DEL CALENDARIO ═════════════════════════════

chk('A1 · la hora por defecto es la que pidio el owner: lunes y viernes a las 09:00',
  PROG.DEFAULTS.hora === '09:00' && JSON.stringify(PROG.DEFAULTS.dias) === '[1,5]',
  PROG.DEFAULTS.hora + ' / ' + JSON.stringify(PROG.DEFAULTS.dias));

chk('A2 · minutosDeHora traduce la hora a minutos y rechaza la que no es hora',
  PROG.minutosDeHora('09:00') === 540 && PROG.minutosDeHora('00:00') === 0 &&
  PROG.minutosDeHora('23:59') === 1439 && PROG.minutosDeHora('25:00') === null &&
  PROG.minutosDeHora('nonsense') === null);

chk('A3 · la configuracion rota no rompe el reloj: se vuelve al valor por defecto',
  (function () {
    const c = PROG.normalizarConfig({ dias: [1, 5, 9, 'x'], hora: '7:5', activa: 'sí' });
    return JSON.stringify(c.dias) === '[1,5]' && c.hora === '07:05' && c.activa === true;
  })());

chk('A4 · antes de la hora no se corre (lunes 08:59)',
  PROG.debeCorrer({ activa: true, dias: [1, 5], hora: '09:00' }, LUNES_0859) === false);

chk('A5 · a la hora, en un dia programado, se corre (lunes 09:00)',
  PROG.debeCorrer({ activa: true, dias: [1, 5], hora: '09:00' }, LUNES_0900) === true);

chk('A6 · en un dia que NO esta programado no se corre (martes 09:00)',
  PROG.debeCorrer({ activa: true, dias: [1, 5], hora: '09:00' }, MARTES_0900) === false);

chk('A7 · apagada no se corre nunca',
  PROG.debeCorrer({ activa: false, dias: [1, 5], hora: '09:00' }, LUNES_0900) === false);

chk('A8 · sin dias marcados no se corre',
  PROG.debeCorrer({ activa: true, dias: [], hora: '09:00' }, LUNES_0900) === false);

chk('A9 · la CORRIDA ATRASADA: el lunes a las 14:00, si no corrio, se corre',
  PROG.debeCorrer({ activa: true, dias: [1, 5], hora: '09:00' }, LUNES_1400) === true);

chk('A10 · si ya corrio HOY, no se corre otra vez',
  PROG.debeCorrer({
    activa: true, dias: [1, 5], hora: '09:00',
    ultimaCorrida: { fecha: '2026-12-21', hora: '09:00' }
  }, LUNES_1400) === false);

chk('A11 · la marca de AYER no impide la corrida de hoy',
  PROG.debeCorrer({
    activa: true, dias: [1, 5], hora: '09:00',
    ultimaCorrida: { fecha: '2026-12-18', hora: '09:00' }
  }, LUNES_0900) === true);

chk('A12 · corrioHoy compara el DIA local, no la fecha exacta',
  PROG.corrioHoy({ ultimaCorrida: { fecha: '2026-12-21' } }, LUNES_1400) === true &&
  PROG.corrioHoy({ ultimaCorrida: { fecha: '2026-12-18' } }, LUNES_1400) === false &&
  PROG.corrioHoy({ ultimaCorrida: null }, LUNES_1400) === false);

chk('A13 · la proxima corrida es el proximo dia programado (miércoles -> viernes)',
  (function () {
    const p = PROG.proximaCorrida({ activa: true, dias: [1, 5], hora: '09:00' }, MIERCOLES_1000);
    if (!p) return false;
    return p.getDate() === 25 && p.getMonth() === 11 && p.getHours() === 9 && p.getMinutes() === 0;
  })());

chk('A14 · despues del viernes va el lunes (no se repite el mismo dia)',
  (function () {
    const p = PROG.proximaCorrida({ activa: true, dias: [1, 5], hora: '09:00' }, VIERNES_0900);
    if (!p) return false;
    return p.getDay() === 1 && p.getDate() === 28 && p.getHours() === 9;
  })());

chk('A15 · apagada no hay proxima corrida',
  PROG.proximaCorrida({ activa: false, dias: [1, 5], hora: '09:00' }, MIERCOLES_1000) === null);

// ══════════════════ B. LA CORRIDA (con fakes) ══════════════════════════════

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ka-1246-'));

/** Un programador con dependencias falsas: ni Electron, ni portal, ni red. */
function armar(opciones) {
  const op = opciones || {};
  const archivo = path.join(TMP, 'programacion-' + (op.nombre || 'x') + '.json');
  const llamadas = { exportadas: [], preparadas: [], avisadas: [] };
  const prog = PROG.crearProgramador({
    archivo: archivo,
    leerEmpresas: async function () { return op.empresas || ['Aseplus', 'Tempoactiva', 'Cootracom']; },
    resolverCarpetaArl: async function (empresa) {
      // Cootracom NO tiene '3. Gestion de la Salud' (medido en la config real).
      const sinCarpeta = op.sinCarpeta || ['Cootracom'];
      if (sinCarpeta.indexOf(empresa) >= 0) return null;
      return 'C:\\prueba\\' + empresa + '\\3.2.3\\ARL Colmena';
    },
    preparar: function (carpeta, etiqueta) { llamadas.preparadas.push({ carpeta: carpeta, etiqueta: etiqueta }); },
    exportar: async function (params) {
      llamadas.exportadas.push(params);
      if (op.colgar && op.colgar.indexOf(params.empresa) >= 0) {
        // Una empresa que NO responde nunca (medido el 19-dic-2026: la
        // corrida se colgaba y ninguna corrida futura volvia a arrancar).
        return new Promise(function () {});
      }
      if (op.falla && op.falla.indexOf(params.empresa) >= 0) {
        return { success: false, error: { code: 'SIN_CONTRATO', message: 'ningun contrato coincide con la empresa ' + params.empresa } };
      }
      return { success: true, data: { nombre: 'ReporteEventosEmpresaAT.xls', ruta: 'C:\\prueba\\x.xls' } };
    },
    notificar: function (corrida) { llamadas.avisadas.push(corrida); },
    cerrarPortal: function () { llamadas.cerrados = (llamadas.cerrados || 0) + 1; },
    nitDeEmpresa: async function (empresa) { return (op.nits && op.nits[empresa]) || null; },
    timeoutEmpresa: op.timeoutEmpresa,
    ahora: function () { return op.ahora || LUNES_0900; },
    log: function () {}
  });
  return { prog: prog, llamadas: llamadas, archivo: archivo };
}

(async function () {
  const t = armar({ nombre: 'a' });
  const res = await t.prog.correr('programada');
  chk('A16 · el reloj DUERME hasta la proxima corrida: NO hay chequeo cada minuto',
    fs.readFileSync(F_PROG, 'utf8').indexOf('setInterval') < 0);
  chk('A17 · la espera se calcula con la regla del calendario (lunes 09:00 -> viernes 09:00)',
    (function () {
      const espera = PROG.esperaHastaLaProxima({ activa: true, dias: [1, 5], hora: '09:00' }, LUNES_0900);
      // Del lunes 09:00 al viernes 09:00: 4 dias y 0 horas.
      return espera === 4 * 24 * 60 * 60 * 1000;
    })(), 'espera=' + PROG.esperaHastaLaProxima({ activa: true, dias: [1, 5], hora: '09:00' }, LUNES_0900));
  chk('A18 · sin dias marcados, el reloj se despierta cada 6 horas (por si el owner los cambia)',
    PROG.esperaHastaLaProxima({ activa: true, dias: [], hora: '09:00' }, LUNES_0900) === 6 * 60 * 60 * 1000);
  chk('C13 · el modulo del 3.2.3 no tiene el CALENDARIO de la descarga (ese reloj es del main)',
    js.indexOf('setInterval') < 0 && js.indexOf('debeCorrer') < 0 &&
    js.indexOf('esperaHastaLaProxima') < 0 && js.indexOf('proximaCorrida') < 0);

  chk('B1 · la corrida termina bien y devuelve el detalle',
    !!(res && res.success && res.data), JSON.stringify(res && res.error));
  chk('B2 · descarga UNA EMPRESA POR VEZ (la ARL tiene una sola sesion)',
    t.llamadas.exportadas.length === 2 && t.llamadas.exportadas.every(function (p) { return p.empresa; }) &&
    t.llamadas.exportadas[0].empresa === 'Aseplus' && t.llamadas.exportadas[1].empresa === 'Tempoactiva',
    t.llamadas.exportadas.map(function (p) { return p.empresa; }).join(','));
  chk('B3 · la empresa SIN carpeta 3.2.3 se salta (no se intenta descargar)',
    t.llamadas.exportadas.every(function (p) { return p.empresa !== 'Cootracom'; }));
  chk('B3b · la empresa saltada NO cuenta ni como falla (la corrida es de las que si tienen carpeta)',
    !!(res && res.success) && res.data.empresas === 2 && res.data.ok === 2,
    'empresas=' + (res && res.data && res.data.empresas) + ' ok=' + (res && res.data && res.data.ok));
  chk('B4 · la descarga va en modo SILENCIOSO (la ventana del portal no salta a la vista)',
    t.llamadas.exportadas.every(function (p) { return p.silencioso === true; }));
  chk('B5 · la carpeta de destino se prepara ANTES de exportar (el archivo no va al Descargas)',
    t.llamadas.preparadas.length === 2 &&
    t.llamadas.preparadas[0].carpeta.indexOf('Aseplus') >= 0 &&
    t.llamadas.preparadas[0].etiqueta === 'excel-accidentes-arl');
  chk('B6 · la corrida queda MARCADA en el archivo de programacion',
    (function () {
      const crudo = JSON.parse(fs.readFileSync(t.archivo, 'utf8'));
      return crudo.ultimaCorrida && crudo.ultimaCorrida.fecha === '2026-12-21' &&
        crudo.ultimaCorrida.ok === 2 && crudo.ultimaCorrida.empresas === 2;
    })());
  chk('B7 · la corrida le AVISA al renderer (para que el panel se entere)',
    t.llamadas.avisadas.length === 1 && t.llamadas.avisadas[0].ok === 2);
  chk('B8 · con la marca de hoy, el reloj NO vuelve a correr',
    (function () {
      const cfg = PROG.normalizarConfig(JSON.parse(fs.readFileSync(t.archivo, 'utf8')));
      return PROG.debeCorrer(cfg, LUNES_1400) === false;
    })());

  // Una empresa que falla no tumba a las demas.
  const t2 = armar({ nombre: 'b', falla: ['Aseplus'] });
  const res2 = await t2.prog.correr('programada');
  chk('B9 · una empresa que falla NO tumba la corrida de las demas',
    !!(res2 && res2.success) && res2.data.ok === 1 && res2.data.empresas === 2 &&
    res2.data.resultados[0].ok === false && res2.data.resultados[0].empresa === 'Aseplus' &&
    res2.data.resultados[1].ok === true,
    JSON.stringify(res2 && res2.data && res2.data.resultados));

  // La corrida atrasada: la app se abre despues de la hora.
  const t3 = armar({ nombre: 'c', ahora: LUNES_1400 });
  await t3.prog.tick();
  chk('B10 · la CORRIDA ATRASADA: al abrir la app un dia de descarga, si no corrio, corre',
    t3.llamadas.exportadas.length === 2, t3.llamadas.exportadas.length + ' exportaciones');
  await t3.prog.tick();
  chk('B11 · el reloj no corre dos veces el mismo dia',
    t3.llamadas.exportadas.length === 2, t3.llamadas.exportadas.length + ' exportaciones');

  // Sin credenciales: el flujo lo dice y no inventa una descarga.
  const t4 = armar({ nombre: 'd' });
  t4.prog.detenido = true;
  const res4 = await t4.prog.correr('manual');
  chk('B12 · la corrida manual (el boton "Descargar ahora") tambien funciona',
    !!(res4 && res4.success) && res4.data.motivo === 'manual');

  // La corrida atrasada con el reloj dormido: el despertar dispara la regla.
  const tB14 = armar({ nombre: 'f', ahora: LUNES_1400 });
  await tB14.prog.tick();
  chk('B14 · al despertar el reloj, la corrida sale sola si hoy toca y no corrio (la atrasada)',
    tB14.llamadas.exportadas.length === 2, tB14.llamadas.exportadas.length + ' exportaciones');

  // La config se guarda y se lee con la forma correcta.
  const t5 = armar({ nombre: 'e' });
  const guardado = await t5.prog.guardarDesde({ activa: false, dias: [3], hora: '14:30' });
  const leido = await t5.prog.leer();
  chk('B13 · guardar y leer la programacion mantiene los valores (con los dias limpios)',
    !!(guardado && guardado.success) && leido.activa === false &&
    JSON.stringify(leido.dias) === '[3]' && leido.hora === '14:30',
    JSON.stringify({ activa: leido.activa, dias: leido.dias, hora: leido.hora }));

  // ══════════════════ C. EL CABLEADO ════════════════════════════════════════

  chk('C1 · el bridge exporta la descarga y la preparacion de la carpeta',
    /module\.exports = \{[\s\S]*exportarReporte,[\s\S]*prepararDescarga,/.test(bridge));
  chk('C2 · el bridge tiene el MODO SILENCIOSO (la ventana oculta) y la opción para mostrarla',
    /show: !silencioso/.test(bridge) &&
    /const visible = !silencioso \|\| !!mostrarVentana;/.test(bridge) &&
    /if \(visible\) _ventana\.show\(\);/.test(bridge) &&
    /_ventana = _crearVentana\(!visible\);/.test(bridge));
  chk('C3 · el bridge avisa si ya hay una descarga en curso',
    /EXPORT_EN_CURSO/.test(bridge) && /if \(_exportEnCurso\)/.test(bridge));
  chk('C4 · el bridge MUESTRA la ventana si la ARL pide captcha o segundo factor',
    /hayCaptcha[\s\S]{0,400}win\.show\(\)/.test(bridge));

  chk('C5 · el main registra el reloj de la descarga automatica',
    /registrarProgramadorArl\(app, \{/.test(mainJs) && /resolverCarpetaArl: async function/.test(mainJs));
  chk('C6 · el preload expone los tres canales de la programacion',
    preload.indexOf('arl:programacion-estado') >= 0 &&
    preload.indexOf('arl:programacion-guardar') >= 0 &&
    preload.indexOf('arl:programacion-correr') >= 0);

  const progFuente = fs.readFileSync(F_PROG, 'utf8');
  const IDS_AUTO = ['kAutoBtn', 'kAutoPanel', 'kAutoActiva', 'kAutoDias', 'kAutoHora', 'kAutoEstado', 'kAutoGuardar', 'kAutoAhora'];
  const faltan = IDS_AUTO.filter(function (id) { return html.indexOf('id="' + id + '"') < 0; });
  chk('C7 · el panel tiene sus ' + IDS_AUTO.length + ' ids en el HTML',
    faltan.length === 0, faltan.join(', '));
  chk('C8 · el panel es EMERGENTE (arranca cerrado y se abre con .is-open)',
    /\.kair-s323-auto \{[^}]*visibility:\s*hidden/.test(css) &&
    /\.kair-s323-auto \{[^}]*opacity:\s*0/.test(css) &&
    /\.kair-s323-auto\.is-open \{[^}]*visibility:\s*visible/.test(css) &&
    /\.kair-s323-auto\.is-open \{[^}]*opacity:\s*1/.test(css));
  chk('C9 · los dias del panel son los de la regla (lun y vie)',
    (function () {
      const d = html.split('data-dia="').length - 1;
      return d === 7 && html.indexOf('data-dia="1"') >= 0 && html.indexOf('data-dia="5"') >= 0;
    })());
  chk('C10 · la hora del panel es la que pidio el owner (09:00)',
    html.indexOf('id="kAutoHora" value="09:00"') >= 0);
  chk('C11 · el modulo pinta el panel y lo engancha al init',
    /function setupAuto\(\)/.test(js) && /setupAuto\(\);/.test(js) &&
    /function pintarAuto\(\)/.test(js) && /arlProgramacionEstado/.test(js) && /arlProgramacionCorrer/.test(js));
  chk('C12 · el modulo NO programa nada: el reloj es del main',
    js.indexOf('setInterval') < 0 && js.indexOf('setTimeout(function () { tick') < 0);

  // 📦1246 · El colgamiento que midio la corrida real del 19-dic-2026.
  // 📦1246 (re-apuntado) · La ventana se cierra YA en automatico: la
  // siguiente empresa abre la suya (si reutilizara la ventana, el portal
  // seguiria en el contrato de la empresa anterior).
  chk('C14 · en una corrida AUTOMATICA la ventana del portal se cierra YA (la siguiente empresa abre la suya)',
    (function () {
      const ya = (bridge.split('if (params.silencioso) _cerrarVentanaPortal(0);').length - 1);
      const manual = (bridge.split('else _cerrarVentanaPortal(600);').length - 1);
      // Cada camino que cierra la ventana tiene su variante automatica (0 ms)
      // y su variante manual (600 ms). El fix 7 agrego un camino mas (el Excel
      // que YA trajo el portal), asi que el numero cambio: lo que no puede
      // cambiar es que sean el mismo numero.
      return ya >= 2 && ya === manual;
    })(),
    'automaticos=' + (bridge.split('if (params.silencioso) _cerrarVentanaPortal(0);').length - 1) +
    ' manuales=' + (bridge.split('else _cerrarVentanaPortal(600);').length - 1));
  chk('C15 · el export tiene un RELOJ: nunca puede quedarse esperando para siempre',
    (function () {
      const i = bridge.indexOf('async function exportarReporte(params)');
      if (i < 0) return false;
      // El reloj tiene que estar DENTRO de exportarReporte (el que tiene la
      // bandera del export): puesto en otro lado, el cerrojo no se libera.
      const j = bridge.indexOf('TIMEOUT_EXPORT_MS', i);
      const k = bridge.indexOf('\nasync function ', i + 10);
      return j > 0 && (k < 0 || j < k) && bridge.indexOf('Promise.race', i) > 0;
    })());
  chk('C16 · el programador racinga cada empresa contra un reloj y cierra la ventana al terminar',
    progFuente.indexOf('TIMEOUT_EMPRESA_MS') >= 0 && progFuente.indexOf('_conTimeout(') >= 0 &&
    progFuente.indexOf('cerrarPortal') >= 0 && mainJs.indexOf('cerrarPortal') >= 0);

  // C17 · COMPORTAMIENTO: una empresa que NO responde no impide a las demas.
  const tColgado = armar({ nombre: 'colgado', colgar: ['Tempoactiva'], timeoutEmpresa: 60 });
  const resColgado = await tColgado.prog.correr('programada');
  chk('C17 · una empresa que NO responde no impide que las demas se descarguen',
    (function () {
      if (!resColgado || !resColgado.success) return false;
      const rs = resColgado.data.resultados || [];
      const tempo = rs.filter(function (r) { return r.empresa === 'Tempoactiva'; })[0];
      const ase = rs.filter(function (r) { return r.empresa === 'Aseplus'; })[0];
      return rs.length === 2 && !!(tempo && !tempo.ok && tempo.codigo === 'TIMEOUT_EMPRESA') &&
        !!(ase && ase.ok);
    })(), JSON.stringify(resColgado && resColgado.data && resColgado.data.resultados));
  chk('C18 · al terminar la corrida se cierra la ventana del portal (una sola vez)',
    tColgado.llamadas.cerrados === 1, 'cerrados=' + tColgado.llamadas.cerrados);
  chk('C19 · el FRENO DURO: sin contrato medido de esa empresa NO se toca el portal',
    (function () {
      const i = bridge.indexOf('if (!(contrato && contrato.ok)) {');
      return i >= 0 && bridge.indexOf('SIN_CONTRATO', i) > i &&
        bridge.indexOf('la corrida se detiene', i) > i;
    })());
  chk('C20 · el programador hace una pausa entre empresas (la ventana que se cierra no se pisa con la siguiente)',
    progFuente.indexOf('await _sleep(1500);') >= 0);
  chk('C21 · una ventana NUEVA abre el portal (en blanco se colgaba la corrida del 19-dic)',
    bridge.indexOf('await win.loadURL(PORTAL_URL)') >= 0 &&
    bridge.indexOf('ventana nueva: se abre el portal de la ARL') >= 0);
  chk('C22 · el contrato NUNCA se toma si no es de la empresa (no hay excepcion de "un solo contrato")',
    bridge.indexOf('items.length === 1') < 0);
  chk('C26 · la sesion del portal se reinicia con una API que EXISTE (cookies.clear no existe)',
    bridge.indexOf('clearStorageData') >= 0 && bridge.indexOf('sesion.cookies.clear()') < 0);
  chk('C23 · el NIT se compara con el del portal: si no coinciden, NO se descarga',
    bridge.indexOf('NIT_DISTINTO') >= 0 && bridge.indexOf('params.nit') >= 0 &&
    bridge.indexOf('String(contrato.nit)') >= 0);

  // C24 · COMPORTAMIENTO: el programador le pasa el NIT de la empresa.
  const tNit = armar({ nombre: 'nits', nits: { Aseplus: '900482839', Tempoactiva: '900511178' } });
  await tNit.prog.correr('programada');
  chk('C24 · el programador le pasa el NIT de la empresa al export (la prueba objetiva)',
    tNit.llamadas.exportadas.length === 2 && tNit.llamadas.exportadas.every(function (p) { return !!p.nit; }) &&
    tNit.llamadas.exportadas[0].nit === '900482839',
    JSON.stringify(tNit.llamadas.exportadas.map(function (p) { return p.empresa + ':' + p.nit; })));
  chk('C25 · en automatico cada empresa entra con SU sesion (el portal recuerda el ultimo contrato)',
    bridge.indexOf('async function _reiniciarSesionPortal()') >= 0 &&
    bridge.indexOf('if (params.silencioso) await _reiniciarSesionPortal();') >= 0);
  // 📦1246 (fix 6) · El portal es una SPA que sigue navigating: se espera a
  // que la pagina se calle, se abre la pantalla de contratos si la lista no
  // esta a la vista y la carga del reporte reintenta si se aborta.
  chk('C27 · la SPA se calma antes de tocar el portal y el reporte reintenta si se aborta',
    bridge.indexOf('async function _esperarPaginaQuieta(win, limiteMs)') >= 0 &&
    bridge.indexOf('const PANTALLA_CONTRATOS =') >= 0 &&
    bridge.indexOf('await _esperarPaginaQuieta(win, 12000);') >= 0 &&
    bridge.indexOf('ERR_ABORTED|-3') >= 0);
  chk('C28 · si la lista de contratos no esta a la vista, se abre la pantalla y se reintenta',
    bridge.indexOf('async function _abrirPantallaDeContratos(win)') >= 0 &&
    bridge.indexOf('await win.loadURL(PANTALLA_CONTRATOS);') >= 0 &&
    bridge.indexOf('if (await _abrirPantallaDeContratos(win)) {') >= 0);

  // 📦1246 (fix 7) · El PORTAL baja el Excel solo al buscar: si el archivo
  // ya esta en disco, NO se pide de nuevo por la API (medido el 19-dic: 2
  // archivos por empresa y por corrida).
  function _bajaDoble(src) {
    const iGuard = src.indexOf('el portal ya habia bajado el Excel');
    const iApi = src.indexOf('se pide el archivo por la API (medida)');
    const iBase = src.indexOf('const descargasAntesDeBuscar = _descargas.length;');
    const iBuscar = src.indexOf("const busqueda = await _clicBoton(win, 'buscar');");
    return iGuard >= 0 && iApi >= 0 && iGuard < iApi &&
      src.indexOf('while (_descargas.length <= descargasAntesDeBuscar && Date.now() < limiteBuscar)') >= 0 &&
      iBase >= 0 && iBuscar >= 0 && iBase < iBuscar;
  }
  chk('C29 · el Excel NO se baja dos veces: si el portal ya lo trajo, no se pide por la API',
    _bajaDoble(bridge));

  // ══════════════════ D. MORDIDAS ════════════════════════════════════════

  // D1 · si la marca del dia no se respeta, el reloj corre DOS VECES.
  const srcProg = fs.readFileSync(F_PROG, 'utf8');
  const mut1 = srcProg.split('if (corrioHoy(c, d)) return false;').join('if (false) return false;');
  chk('D1a · la mutacion existe (la marca del dia se puede anular)', mut1 !== srcProg);
  const fMut1 = path.join(TMP, 'mut1.js');
  fs.writeFileSync(fMut1, mut1, 'utf8');
  const M1 = require(fMut1);
  const tM1 = armar({ nombre: 'm1', ahora: LUNES_1400 });
  (async function () {
    await tM1.prog.tick();
    await tM1.prog.tick();
    const conMarca = PROG.debeCorrer({
      activa: true, dias: [1, 5], hora: '09:00',
      ultimaCorrida: { fecha: '2026-12-21', hora: '09:00' }
    }, LUNES_1400);
    const sinMarca = M1.debeCorrer({
      activa: true, dias: [1, 5], hora: '09:00',
      ultimaCorrida: { fecha: '2026-12-21', hora: '09:00' }
    }, LUNES_1400);
    chk('D1b · MORDIDA: si la marca del dia no se respeta, el test lo ve',
      conMarca === false && sinMarca === true,
      'real=' + conMarca + ' / mutante=' + sinMarca);

    // D2 · si el dia se corre una posicion, el lunes no se corre.
    const mut2 = srcProg.split('if (c.dias.indexOf(d.getDay()) < 0) return false;')
      .join('if (c.dias.indexOf((d.getDay() + 1) % 7) < 0) return false;');
    chk('D2a · la mutacion existe (el dia se puede correr una posicion)', mut2 !== srcProg);
    const fMut2 = path.join(TMP, 'mut2.js');
    fs.writeFileSync(fMut2, mut2, 'utf8');
    const M2 = require(fMut2);
    const realLunes = PROG.debeCorrer({ activa: true, dias: [1, 5], hora: '09:00' }, LUNES_0900);
    const mutLunes = M2.debeCorrer({ activa: true, dias: [1, 5], hora: '09:00' }, LUNES_0900);
    chk('D2b · MORDIDA: si el dia de la semana se corre una posicion, el test lo ve',
      realLunes === true && mutLunes === false,
      'real=' + realLunes + ' / mutante=' + mutLunes);

    // D3 · si el Excel se vuelve a pedir por la API, se baja dos veces.
    const srcBridge = fs.readFileSync(F_BRIDGE, 'utf8');
    const mut3 = srcBridge.split('el portal ya habia bajado el Excel').join('el portal ya lo habia bajado');
    chk('D3a · la mutacion existe (el guard del fix 7 se puede anular)', mut3 !== srcBridge);
    chk('D3b · MORDIDA: si el Excel se pide de nuevo por la API, el test lo ve',
      _bajaDoble(srcBridge) === true && _bajaDoble(mut3) === false,
      'real=' + _bajaDoble(srcBridge) + ' / mutante=' + _bajaDoble(mut3));

    // D3c · la linea de base se toma DESPUES del clic de buscar: el guard
    // nunca ve la descarga y el archivo se baja dos veces (error medido en
    // vivo el 19-dic-2026).
    const mut3c = srcBridge
      .split('const descargasAntesDeBuscar = _descargas.length;').join('__BASE__')
      .split("const busqueda = await _clicBoton(win, 'buscar');").join('__BUSCAR__')
      .split('__BASE__').join("const busqueda = await _clicBoton(win, 'buscar');")
      .split('__BUSCAR__').join('const descargasAntesDeBuscar = _descargas.length;');
    chk('D3c · la mutacion existe (la base se puede tomar despues del clic)', mut3c !== srcBridge);
    chk('D3d · MORDIDA: si la base se toma despues del clic, el test lo ve',
      _bajaDoble(srcBridge) === true && _bajaDoble(mut3c) === false,
      'real=' + _bajaDoble(srcBridge) + ' / mutante=' + _bajaDoble(mut3c));
    correr();
  })();
})().catch(function (e) {
  console.log('ERROR: ' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
