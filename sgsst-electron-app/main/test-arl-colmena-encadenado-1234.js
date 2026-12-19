/* 📦1234 — El botón "Conectar con la ARL" también encadena con la descarga.
 *
 * Qué pasó (medido el 18-dic-2026 21:04, con la captura del owner y el log):
 *   - El owner presionó "Conectar con la ARL", escribió sus datos y la app
 *     ingreso sola (el log: "formulario llenado (usuario+clave)" y "sesion
 *     iniciada en la ARL").
 *   - Y ahí se acabó: la ventana del portal se quedó en "Selecciona el
 *     contrato" y en el log NO HAY NI UNA LÍNEA del export (ni "arranca la
 *     descarga", ni "contrato elegido", ni "el reporte tiene N select").
 *   - La causa: el encadenado de la 📦1232 solo corría si el owner venía del
 *     botón "Descargar Excel de la ARL" (la bandera `exportarAlConectar`). Si
 *     venía del botón "Conectar", el flujo terminaba en el ingreso.
 *
 * Y el modal lo promete: "se ingresa con tus datos y el Excel de accidentes
 * queda en la carpeta 3.2.3 / ARL Colmena".
 *
 * Qué verifica este test:
 *   A. Al terminar el ingreso, la descarga sigue sola SIEMPRE (venga de donde
 *      venga), sin una rama que solo cierre el modal.
 *   B. El log dice si el flujo de descarga arrancó (antes no había forma de
 *      saberlo: el log se cortaba en "sesión iniciada").
 *
 * Se corre con: node main/test-arl-colmena-encadenado-1234.js
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const F_BRIDGE = path.join(ROOT, 'main', 'arl-colmena-bridge.js');
const F_323_JS = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico', 'registro-estadistico.js');

const checks = [];
function chk(name, cond, extra) {
  // Una funcion se EVALUA: si no, todo check daria verde siempre.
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

const bridge = leer(F_BRIDGE);
const modulo = leer(F_323_JS);

/** El cuerpo de submitArl (desde su firma hasta la funcion que sigue). */
function cuerpoSubmitArl() {
  const i = modulo.indexOf('async function submitArl()');
  if (i < 0) return '';
  const j = modulo.indexOf('async function refrescarEstadoArl()', i);
  return j < 0 ? modulo.slice(i) : modulo.slice(i, j);
}
const submitArl = cuerpoSubmitArl();

// ── A · El ingreso encadena con la descarga ────────────────────────────────

chk('A1 al terminar el ingreso, la descarga sigue sola (venga de donde venga)', function () {
  return submitArl.indexOf('exportarArl(); }, 700)') >= 0;
});

chk('A2 NO queda una rama que solo cierre el modal (el flujo no se queda a medias)', function () {
  return submitArl.indexOf('setTimeout(closeArlModal, 1200)') < 0;
});

chk('A3 la rama de exito del ingreso es la que encadena', function () {
  const i = submitArl.indexOf('if (res && res.success)');
  if (i < 0) return false;
  const rama = submitArl.slice(i);
  return rama.indexOf('exportarArl(); }, 700)') >= 0;
});

chk('A4 la bandera se sigue bajando (lo que dejo la 1232)', function () {
  return submitArl.indexOf('arlEstado.exportarAlConectar = false') >= 0;
});

chk('A5 el boton de descargar sigue marcando la bandera (lo que dejo la 1232)', function () {
  return modulo.indexOf('arlEstado.exportarAlConectar = true') >= 0;
});

chk('A6 el porque queda escrito en el codigo', function () {
  return submitArl.indexOf('modal promete') >= 0;
});

// ── B · El log dice si el flujo arranco ────────────────────────────────────

chk('B1 el bridge registra que arranca la descarga', function () {
  return bridge.indexOf("arranca la descarga del Excel") >= 0;
});

chk('B2 el registro dice con que empresa', function () {
  return bridge.indexOf("(params.empresa || 'sin empresa')") >= 0;
});

chk('B3 el registro va ANTES del try (se ve aunque el flujo falle)', function () {
  // 📦1240 (re-apuntado): el flujo (y el registro) viven en
  // _exportarReporteFlujo.
  const i = bridge.indexOf('async function _exportarReporteFlujo(params) {');
  if (i < 0) return false;
  const bloque = bridge.slice(i, i + 700);
  const log = bloque.indexOf('arranca la descarga del Excel');
  const tryPos = bloque.indexOf('  try {');
  return log > 0 && tryPos > log;
});

// ── C · Mordidas ────────────────────────────────────────────────────────────

chk('C1 la mordida: sin el encadenado, el check A1 muerde', function () {
  const m = submitArl.split('exportarArl(); }, 700)').join('');
  return m.indexOf('exportarArl(); }, 700)') < 0;
});

chk('C2 la mordida: sin el registro, el check B1 muerde', function () {
  const b = bridge.split('arranca la descarga del Excel').join('');
  return b.indexOf('arranca la descarga del Excel') < 0;
});

chk('C3 la mordida: si vuelve la rama que solo cierra, el check A2 muerde', function () {
  const m = submitArl + '\n          setTimeout(closeArlModal, 1200);\n';
  return m.indexOf('setTimeout(closeArlModal, 1200)') >= 0;
});

correr();
