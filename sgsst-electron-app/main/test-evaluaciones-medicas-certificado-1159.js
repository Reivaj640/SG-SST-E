/* ============================================================
 * K+AIR · Test propio — Lectura de certificados de aptitud médica (📦1159)
 * ============================================================
 * El extractor `extraerDatosCertificado` (main/evaluaciones-medicas-bridge.js) leía
 * solo el formato viejo de Comfamiliar. El formato nuevo cambió el rótulo de la
 * fecha (sin dos puntos y con el valor varias líneas más abajo), pasó el tipo de
 * evaluación a CASILLAS, dejó el nombre y la cédula en la misma línea y cambió el
 * rótulo del concepto. Este test comprueba, sobre el extractor REAL:
 *
 *   A. Los 8 campos del formato nuevo.
 *   B. Campo por campo: casillas, fecha, concepto, recomendaciones, nombre, IPS.
 *   C. El formato viejo sigue igual (no regresión).
 *   D. `faltantes`: lo que no se pudo leer se reporta, no se calla.
 *   E. El contrato en la app: canal, regla de "formato no reconocido", el aviso de
 *      la vista y los sellos del shell.
 *   F. MORDIDAS: 9 mutaciones sobre el código real del extractor; cada una tiene
 *      que poner el test en rojo.
 *   G. La vista MONTADA en un DOM real (jsdom): el aviso, el concepto marcado y el
 *      botón de guardar, con 2 mordidas propias.
 *
 * Correr con: node main/test-evaluaciones-medicas-certificado-1159.js
 *
 * Las muestras son SINTÉTICAS (nombre y cédula ficticios): el PDF real del owner
 * no entra al repo porque trae datos personales y de salud.
 * ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const F_BRIDGE = path.join(ROOT, 'main', 'evaluaciones-medicas-bridge.js');
const F_V2 = path.join(ROOT, 'modules', 'gestion-salud', 'evaluaciones-medicas', 'evaluaciones-medicas-v2.js');
const F_INDEX = path.join(ROOT, 'index.html');
const F_CSS = path.join(ROOT, 'modules', 'gestion-salud', 'evaluaciones-medicas', 'evaluaciones-medicas-v2.css');
const F_CARDS = path.join(ROOT, 'main', 'test-evaluaciones-medicas-cards-v2.js');

const SELLO = 'EMO-20261204-v12-empresa-trabajador';

const srcReal = fs.readFileSync(F_BRIDGE, 'utf8');
const v2 = fs.readFileSync(F_V2, 'utf8');
const indexHtml = fs.readFileSync(F_INDEX, 'utf8');
const css = fs.readFileSync(F_CSS, 'utf8');
const cardsTest = fs.readFileSync(F_CARDS, 'utf8');

/* ── Las muestras ───────────────────────────────────────────── */

/* Formato nuevo, con la estructura real del PDF de la IPS (valores ficticios). */
const MUESTRA_NUEVA = [
  'IPS DE PRUEBA DEL CARIBE',
  '',
  'ORDEN Nº',
  '',
  '900123',
  '',
  'Nit: 800000000 Código De Habilitación: 080010000000',
  '',
  'FECHA DE ATENCIÓN',
  '',
  'Dirección: Calle 1 N 2-3 Teléfono: 6050000000',
  '',
  '24/11/2026',
  '',
  'Email: pruebas@ips-ejemplo.co',
  'CONCEPTO MÉDICO OCUPACIONAL',
  '',
  'TIPO DE EVALUACIÓN REALIZADA',
  '',
  'X Ingreso Periódica programada Cambio de ocupación Retorno laboral Post incapacidad Egreso Seguimiento',
  '',
  'Departamento de la evaluación: ATLÁNTICO Ciudad de la evaluación: BARRANQUILLA Cargo: MESERO',
  '',
  '1. DATOS DEL PACIENTE',
  'PACIENTE: NOMBRE FICTICIO DE PRUEBA DOCUMENTO: CC 1000000000',
  '',
  'FECHA DE NAC: 22/05/1999 EDAD: 27 Años 6 Meses GENERO: Masculino',
  '',
  'ESTADO CIVIL: SOLTERO ETNIA: Mestizo DISCAPACITADO: No',
  '',
  'DIRECCIÓN: CARRERA 1C 2 76 BARRIO: LA ROSITA',
  '',
  'EPS: SANITAS AFP (pensiones): PORVENIR ARL: COLMENA',
  '',
  '2. DATOS DEL EMPLEADOR',
  'Empleador: EMPRESA DE PRUEBA S.A.S NIT: 900000000',
  '',
  '3. EXÁMENES REALIZADOS',
  '',
  'EXAMEN MEDICO OSTEOMUSCULAR DE INGRESO, VISIOMETRIA',
  '',
  '4. RECOMENDACIONES LABORALES',
  '',
  'PROMOVER HÁBITOS DE VIDA SALUDABLES Y ACTIVIDADES DE PREVENCIÓN DE RIESGOS LABORALES.',
  'SUMINISTRAR Y VERIFICAR EL USO ADECUADO DE LOS ELEMENTOS DE PROTECCIÓN PERSONAL.',
  '',
  'Pausas activas durante la jornada con cambio de posición.',
  '',
  'MANEJO EPS/ARL: SEGUIMIENTO POR OPTOMETRIA',
  '',
  'INCLUIR SVE:',
  'EPS PARA CORRECCIÓN VISUAL PARA LABORAL',
  '6. CONCEPTO MÉDICO OCUPACIONAL',
  'Concepto Médico: Sin restricciones para el cargo',
  '',
  'MEDICO DE PRUEBA Firma Paciente Huella Trabajador',
  '',
  'SALUD OCUPACIONAL NOMBRE FICTICIO DE PRUEBA',
  'CC 00000000 Registro: 19905 CC 1000000000',
  'Licencia SST: 2952 Recibí copia del concepto médico ocupacional',
  '',
  'Página 1 de 1'
].join('\n');

/* Formato viejo: es la muestra que ya vivía en test-evaluaciones-medicas-v2.js.
   Tiene que seguir saliendo igual. */
const MUESTRA_VIEJA = [
  'COMFAMILIAR ATLANTICO',
  'CONCEPTO OCUPACIONAL',
  'DOCUMENTO : CC 1047239028 PACIENTE: CARIDAD CALDERON CARELIS DELCARMEN',
  'Evaluación Ocupacional: Evaluación Médica de Ingreso Fecha de atención: 11/06/2026',
  'Cargo: AUXILIAR DE COCINA Fecha de atención: 11/06/2026',
  'RECOMENDACIONES LABORALES:',
  'USO DE EPP SEGUN RIESGO',
  'MANEJO EPS/ARL:',
  'CONCEPTO MEDICO OCUPACIONAL: APTO PARA EL CARGO'
].join('\n');

const OPCIONES = [
  'Ingreso', 'Periódica programada', 'Cambio de ocupación', 'Retorno laboral',
  'Post incapacidad', 'Egreso', 'Seguimiento'
];
const ESPERADO = [
  'Preingreso', 'Periódico', 'Cambio de Ocupación', 'Retorno al Trabajo',
  'Post-Incapacidad', 'Retiro', 'Seguimiento'
];

/* ── Cargar el extractor (el real o uno mutado) ─────────────── */

function cargar(src) {
  const modulo = { exports: {} };
  const req = function (n) {
    if (n === 'electron') return { ipcMain: { handle: function () {} }, dialog: {} };
    return require(n);
  };
  const fn = new Function('module', 'exports', 'require', '__dirname', '__filename', 'console', 'process', src);
  fn(modulo, modulo.exports, req, path.dirname(F_BRIDGE), F_BRIDGE, console, process);
  return modulo.exports;
}

/* ── Lo que se comprueba del comportamiento ─────────────────── */

function evaluar(mod) {
  const c = [];
  const ok = (n, cond, extra) => c.push({ name: n, ok: !!cond, extra: extra });
  const ext = mod && mod.extraerDatosCertificado;
  const faltan = (x) => (x && Array.isArray(x.faltantes) ? x.faltantes : []);

  ok('A0 el extractor expone la función', typeof ext === 'function');
  if (typeof ext !== 'function') return { f: c.filter(x => !x.ok).length, n: c.length, checks: c };

  /* ── A. El formato nuevo completo ── */
  const d = ext(MUESTRA_NUEVA);
  ok('A1 nombre del formato nuevo, sin el DOCUMENTO',
    d.trabajador === 'NOMBRE FICTICIO DE PRUEBA', JSON.stringify(d.trabajador));
  ok('A2 cédula', d.cedula === '1000000000', d.cedula);
  ok('A3 cargo', d.cargo === 'MESERO', d.cargo);
  ok('A4 tipo: la casilla Ingreso → Preingreso', d.tipo === 'Preingreso', d.tipo);
  ok('A5 IPS', d.ips === 'IPS DE PRUEBA DEL CARIBE', d.ips);
  ok('A6 fecha: rótulo sin dos puntos y valor 4 líneas después',
    d.fechaExamen === '2026-11-24', d.fechaExamen);
  ok('A7 concepto: "Sin restricciones para el cargo" → APTO', d.conceptoDb === 'APTO', d.conceptoDb);
  ok('A8 recomendaciones: rótulo sin dos puntos y corte en MANEJO EPS',
    d.recomendaciones.indexOf('PROMOVER HÁBITOS') === 0 &&
    d.recomendaciones.indexOf('MANEJO EPS') === -1 &&
    d.recomendaciones.indexOf('INCLUIR SVE') === -1, JSON.stringify(d.recomendaciones));
  ok('A9 con los 8 campos leídos, faltantes queda vacío',
    Array.isArray(d.faltantes) && d.faltantes.length === 0, JSON.stringify(d.faltantes));

  /* ── B. Campo por campo ── */
  OPCIONES.forEach(function (op, i) {
    const linea = OPCIONES.map(function (o) { return (o === op ? 'X ' : '') + o; }).join(' ');
    const dd = ext('TIPO DE EVALUACIÓN REALIZADA\n' + linea);
    ok('B1 casilla marcada en "' + op + '" → ' + ESPERADO[i], dd.tipo === ESPERADO[i], dd.tipo);
  });
  ok('B2 casillas sin ninguna marca → vacío (no se adivina)',
    ext('TIPO DE EVALUACIÓN REALIZADA\n' + OPCIONES.join(' ')).tipo === '');
  ok('B3 dos casillas marcadas → vacío (no se adivina)',
    ext('TIPO DE EVALUACIÓN REALIZADA\nX Ingreso X Egreso Seguimiento').tipo === '');

  const sinFecha = [
    'IPS DE PRUEBA',
    'FECHA DE ATENCIÓN',
    'Dirección: Calle 1',
    '1. DATOS DEL PACIENTE',
    'PACIENTE: NOMBRE FICTICIO DOCUMENTO: CC 1000000000',
    'FECHA DE NAC: 22/05/1999'
  ].join('\n');
  ok('B4 sin fecha de atención → vacío (no se confunde con la de nacimiento)',
    ext(sinFecha).fechaExamen === '', ext(sinFecha).fechaExamen);

  const conConcepto = (valor) => 'CONCEPTO MEDICO OCUPACIONAL: ' + valor;
  ok('B5 concepto "Sin restricciones para el cargo" → APTO',
    ext(conConcepto('Sin restricciones para el cargo')).conceptoDb === 'APTO');
  ok('B6 concepto "Apto con recomendaciones" → APTO CON RECOMENDACIONES',
    ext(conConcepto('Apto con recomendaciones')).conceptoDb === 'APTO CON RECOMENDACIONES');
  ok('B7 concepto "No apto para el cargo" → NO APTO',
    ext(conConcepto('No apto para el cargo')).conceptoDb === 'NO APTO');
  ok('B8 concepto "Aplazado" → APLAZADO',
    ext(conConcepto('Aplazado')).conceptoDb === 'APLAZADO');
  ok('B9 concepto "Apto para el cargo" → APTO',
    ext(conConcepto('Apto para el cargo')).conceptoDb === 'APTO');
  ok('B10 concepto con texto desconocido → vacío',
    ext(conConcepto('Se conceptúa otra cosa')).conceptoDb === '');
  ok('B11 con solo el rótulo corto ("Concepto Médico:") también se lee',
    ext('Concepto Médico: Sin restricciones para el cargo').conceptoDb === 'APTO');

  ok('B12 nombre sin el rótulo DOCUMENTO → se descarta (red de seguridad)',
    ext('PACIENTE: NOMBRE FICTICIO CC 1000000000').trabajador === '');
  ok('B13 nombre con DOCUMENTO en la misma línea → sale limpio',
    ext('PACIENTE: NOMBRE FICTICIO DOCUMENTO: CC 1000000000').trabajador === 'NOMBRE FICTICIO');

  const sinCorte = [
    '4. RECOMENDACIONES LABORALES',
    'USO DE EPP SEGUN RIESGO',
    'PAUSAS ACTIVAS',
    '',
    'Firma Paciente Huella Trabajador',
    'Licencia SST: 2952'
  ].join('\n');
  ok('B14 recomendaciones sin MANEJO EPS ni concepto → no se traga las firmas',
    ext(sinCorte).recomendaciones.indexOf('USO DE EPP') === 0 &&
    ext(sinCorte).recomendaciones.indexOf('Firma') === -1,
    JSON.stringify(ext(sinCorte).recomendaciones));

  const conOrden = ['ORDEN Nº', '1199475', 'IPS DE PRUEBA DEL CARIBE'].join('\n');
  ok('B15 una primera línea que es rótulo (ORDEN Nº) no se guarda como IPS',
    ext(conOrden).ips === 'IPS DE PRUEBA DEL CARIBE', ext(conOrden).ips);

  const basura = ext('FACTURA DE VENTA\nTOTAL: 100000');
  ok('B16 un texto que no es certificado → sin nombre ni cédula (la vista avisa)',
    basura.trabajador === '' && basura.cedula === '');

  /* ── C. El formato viejo no se rompe ── */
  const v = ext(MUESTRA_VIEJA);
  ok('C1 el formato viejo sigue dando los 8 campos',
    v.trabajador === 'CARIDAD CALDERON CARELIS DELCARMEN' &&
    v.cedula === '1047239028' &&
    v.cargo === 'AUXILIAR DE COCINA' &&
    v.tipo === 'Preingreso' &&
    v.ips === 'COMFAMILIAR ATLANTICO' &&
    v.fechaExamen === '2026-06-11' &&
    v.conceptoDb === 'APTO' &&
    v.recomendaciones.indexOf('USO DE EPP') !== -1,
    JSON.stringify(v));
  ok('C2 el formato viejo también deja faltantes vacío',
    Array.isArray(v.faltantes) && v.faltantes.length === 0, JSON.stringify(v.faltantes));

  /* ── D. Lo que no se pudo leer se reporta ── */
  const f = ext('PACIENTE: NOMBRE FICTICIO DOCUMENTO: CC 1000000000');
  ok('D1 faltantes reporta el tipo, la fecha y el concepto que no se pudieron leer',
    faltan(f).indexOf('tipo') !== -1 &&
    faltan(f).indexOf('fechaExamen') !== -1 &&
    faltan(f).indexOf('conceptoDb') !== -1, JSON.stringify(f.faltantes));
  ok('D2 faltantes no incluye lo que sí se leyó',
    Array.isArray(f.faltantes) &&
    faltan(f).indexOf('trabajador') === -1 && faltan(f).indexOf('cedula') === -1,
    JSON.stringify(f.faltantes));

  return { f: c.filter(x => !x.ok).length, n: c.length, checks: c };
}

/* ── El reporte ─────────────────────────────────────────────── */

const checks = [];
function check(n, ok, extra) { checks.push({ name: n, ok: !!ok, extra: extra }); }

const real = evaluar(cargar(srcReal));
real.checks.forEach(function (c) { check(c.name, c.ok, c.extra); });

/* ── E. El contrato en la app ───────────────────────────────── */
check('E1 el puente sigue registrando el canal extraer-certificado',
  /evaluaciones-medicas:extraer-certificado/.test(srcReal));
check('E2 la regla de "formato no reconocido" sigue siendo sin nombre ni cédula',
  /if \(!data\.trabajador && !data\.cedula\)/.test(srcReal));
check('E3 el extractor expone faltantes',
  /d\.faltantes = _CAMPOS_CERTIFICADO/.test(srcReal));
check('E4 la vista usa d.faltantes y avisa qué falta revisar',
  /d\.faltantes/.test(v2) && /Falta revisar/.test(v2));
check('E5 la vista nombra los campos con ETIQUETA_CAMPO',
  /ETIQUETA_CAMPO/.test(v2));
check('E6 el shell sube el sello nuevo en la hoja y en el componente',
  indexHtml.indexOf('evaluaciones-medicas-v2.css?v=' + SELLO) !== -1 &&
  indexHtml.indexOf('evaluaciones-medicas-v2.js?v=' + SELLO) !== -1);
check('E7 el test de las cards espera el mismo sello (si no, la batería se cae)',
  cardsTest.indexOf("const SELLO = '" + SELLO + "';") !== -1);
/* El toast usaba `emo-toast` y la hoja define `emo-kair-toast`: nunca
   coincidieron y por eso el mensaje salía como texto suelto. */
check('E8 el toast usa las clases que la hoja define',
  /emo-kair-toast emo-kair-toast--/.test(v2) &&
  !/emo-toast emo-toast--/.test(v2) &&
  /\.emo-scope \.emo-kair-toast\{/.test(css));
check('E9 el aviso de lectura vive dentro del modal y tiene su estilo',
  /class="emo-kair-lectura"/.test(v2) && /\.emo-scope \.emo-kair-lectura\{/.test(css));
check('E10 las recomendaciones ocupan más alto (el espacio que sobra)',
  (function () {
    var m = /\.emo-scope #rm-recomendaciones\{min-height:(\d+)px\}/.exec(css);
    return !!m && Number(m[1]) >= 200;
  })());

/* ── F. Mordidas sobre el código real ───────────────────────── */
const MUT = [
  { nombre: 'el nombre vuelve a ser codicioso (se traga el DOCUMENTO)',
    ancla: '([^\\n]+?)\\s*(?:DOCUMENTO\\s*:|\\n|$)',
    nuevo: '([^\\n]+)' },
  { nombre: 'se quita la red de seguridad del nombre contaminado',
    ancla: 'if (!/DOCUMENTO/i.test(nom) && !/\\d{3,}/.test(nom)) d.trabajador = nom;',
    nuevo: 'd.trabajador = nom;' },
  { nombre: 'se quita la rama SIN RESTRICCIONES',
    ancla: "if (c.indexOf('SIN RESTRICCION') !== -1) return 'APTO';",
    nuevo: '' },
  { nombre: 'se quita la rama NO APTO (gana APTO)',
    ancla: "if (c.indexOf('NO APTO') !== -1) return 'NO APTO';",
    nuevo: '' },
  { nombre: 'se abre la ventana de la fecha (se come el corte)',
    ancla: 'if (corte >= 0) resto = resto.slice(0, corte);',
    nuevo: '' },
  { nombre: 'se quita el tope de las firmas en las recomendaciones',
    ancla: 'if (firma >= 0) bloque = bloque.slice(0, firma);',
    nuevo: '' },
  { nombre: 'se quita el lector de casillas del tipo',
    ancla: 'if (!d.tipo) d.tipo = _tipoDesdeCasillas(t);',
    nuevo: '' },
  { nombre: 'se quita el rótulo corto del concepto',
    ancla: 'var m3 = /Concepto\\s+M[eé]dico\\s*:\\s*([^\\n]+)/i.exec(t);',
    nuevo: 'var m3 = null;' },
  { nombre: 'se acepta cualquier primera línea como IPS',
    ancla: 'if (/^(ORDEN|NIT|FECHA\\s+DE|DIRECCI[OÓ]N|EMAIL|TEL[EÉ]FONO|P[ÁA]GINA|C[OÓ]DIGO)/i.test(l)) continue;',
    nuevo: '' }
];

let vacios = 0;
let detectados = 0;
MUT.forEach(function (m) {
  const n = srcReal.split(m.ancla).length - 1;
  if (n !== 1) {
    vacios++;
    console.log('FAIL MUTANTE VACIO (el ancla aparece ' + n + ' veces): ' + m.nombre);
    return;
  }
  const mut = srcReal.split(m.ancla).join(m.nuevo);
  if (mut === srcReal) {
    vacios++;
    console.log('FAIL MUTANTE VACIO (no cambió nada): ' + m.nombre);
    return;
  }
  let ev;
  try { ev = evaluar(cargar(mut)); }
  catch (e) {
    console.log('FAIL MUTANTE NO MUERDE (el mutante no compila): ' + m.nombre + ' → ' + e.message);
    return;
  }
  if (ev.f > 0) detectados++;
  else console.log('FAIL MUTANTE NO MUERDE: ' + m.nombre);
});

check('F1 ninguna mordida quedó vacía', vacios === 0, 'vacios: ' + vacios);
check('F2 las ' + MUT.length + ' mordidas ponen el test en rojo',
  detectados === MUT.length, 'detectados: ' + detectados + '/' + MUT.length);

/* ── G. La vista MONTADA (jsdom) ──────────────────────────────
   El componente real se monta, se abre el formulario, se adjunta el PDF (con el
   canal simulado) y se mira LO QUE QUEDÓ EN PANTALLA: el aviso, la tarjeta de
   concepto marcada y el botón de guardar. Un check de texto no vería que el
   concepto quedó sin marcar. */
const v2Src = fs.readFileSync(F_V2, 'utf8');

function datosVista(faltantes) {
  return {
    success: true,
    data: {
      trabajador: 'NOMBRE FICTICIO', cedula: '1000000000', cargo: 'MESERO',
      tipo: faltantes.indexOf('tipo') !== -1 ? '' : 'Preingreso',
      ips: 'IPS DE PRUEBA', fechaExamen: '2026-11-24',
      conceptoDb: faltantes.indexOf('conceptoDb') !== -1 ? '' : 'APTO',
      recomendaciones: 'PROMOVER HABITOS DE VIDA SALUDABLES',
      faltantes: faltantes
    }
  };
}

async function montarVista(js, faltantes) {
  const dom = new JSDOM('<!doctype html><html><body><div id="contenedor"></div></body></html>',
    { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window;
  w.console = { log: function () {}, warn: function () {}, error: function () {} };
  w.electronAPI = {
    evaluacionesMedicas: {
      listar: function () { return Promise.resolve({ success: true, data: [] }); },
      adjuntar: function () { return Promise.resolve({ success: true, path: 'C:/x/cert.pdf', fileName: 'cert.pdf', anio: '2026' }); },
      extraer: function () { return Promise.resolve(datosVista(faltantes)); }
    },
    getDocumentFolders: function () { return Promise.resolve({ success: true, files: [] }); }
  };
  w.currentCompany = 'EMPRESA DEMO';
  w.eval(js);

  const comp = new w.EvaluacionesMedicasView(w.document.getElementById('contenedor'),
    'EMPRESA DEMO', 'Gestión de la Salud', '3.1.4 Evaluaciones médicas', function () {});
  await comp.render();

  const pausa = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  w.document.querySelector('#btn-nuevo').click(); /* las tarjetas de concepto se pintan al abrir */
  await pausa(60);
  w.document.querySelector('#rm-agregar').click();
  await pausa(80);

  const banner = w.document.querySelector('.emo-kair-lectura');
  const toasts = w.document.querySelector('#toasts');
  const sel = w.document.querySelector('#rm-conceptos .emo-kair-concepto.emo-is-sel');
  const guarda = w.document.querySelector('#rm-guardar');
  const campo = function (s) { const n = w.document.querySelector(s); return n ? n.value : ''; };
  return {
    aviso: banner ? banner.textContent : '',
    bannerVisible: banner ? !banner.hidden : false,
    flotante: toasts ? toasts.textContent : '',
    concepto: sel ? sel.getAttribute('data-concepto-card') : '',
    guarda: guarda ? !guarda.disabled : false,
    nombre: campo('#rm-nombre'),
    cedula: campo('#rm-cedula'),
    tipo: campo('#rm-tipo')
  };
}

async function evaluarVista(js) {
  const c = [];
  const ok = function (n, cond, extra) { c.push({ name: n, ok: !!cond, extra: extra }); };

  const completo = await montarVista(js, []);
  ok('G1 con el PDF completo el aviso DENTRO del modal dice qué se leyó y no pide revisar nada',
    completo.bannerVisible && completo.aviso.indexOf('Leí del PDF:') !== -1 && completo.aviso.indexOf('Falta revisar') === -1,
    completo.aviso);
  ok('G2 con el PDF completo la tarjeta de concepto queda marcada (apto)',
    completo.concepto === 'apto', completo.concepto);
  ok('G3 con el PDF completo el botón de guardar queda habilitado', completo.guarda === true);
  ok('G4 el nombre y la cédula (con puntos) quedan en el formulario',
    completo.nombre === 'NOMBRE FICTICIO' && completo.cedula === '1.000.000.000',
    completo.nombre + ' / ' + completo.cedula);

  const parcial = await montarVista(js, ['tipo', 'conceptoDb']);
  ok('G5 si faltan datos, el aviso los nombra',
    parcial.bannerVisible && parcial.aviso.indexOf('Falta revisar: tipo de evaluación, concepto') !== -1, parcial.aviso);
  ok('G6 si faltan datos, no se marca ningún concepto (no se inventa)',
    parcial.concepto === '', parcial.concepto);
  ok('G7 si faltan datos, el botón de guardar queda bloqueado', parcial.guarda === false);
  ok('G8 si falta el tipo, el campo queda vacío', parcial.tipo === '', parcial.tipo);
  ok('G11 el mensaje ya NO sale flotando por fuera de la tarjeta (va dentro del modal)',
    completo.flotante.indexOf('Leí del PDF') === -1 && parcial.flotante.indexOf('Leí del PDF') === -1,
    completo.flotante + ' | ' + parcial.flotante);

  return { f: c.filter(function (x) { return !x.ok; }).length, n: c.length, checks: c };
}

const MUT_VISTA = [
  { nombre: 'la vista deja de decir qué leyó del PDF',
    ancla: "var filas = [['Leí del PDF: ', llenados.join(', ')]];",
    nuevo: 'var filas = [];' },
  { nombre: 'la vista deja de avisar qué falta revisar',
    ancla: "if (faltan.length) filas.push(['Falta revisar: ', faltan.join(', ')]);",
    nuevo: '' },
  { nombre: 'la vista ya no marca el concepto leído del PDF',
    ancla: "if (c) { marcarConcepto(c.clave); llenados.push('concepto'); }",
    nuevo: "if (c) { llenados.push('concepto'); }" },
  { nombre: 'la vista vuelve a mandar el mensaje como toast flotante',
    ancla: "pintarLectura('.emo-kair-lectura__row--datos', filas,",
    nuevo: "toast('Leí del PDF: ' + llenados.join(', '), 'ok'), pintarLectura('.emo-kair-lectura__row--datos', filas," }
];

(async function () {
  try {
    const realVista = await evaluarVista(v2Src);
    realVista.checks.forEach(function (c) { check(c.name, c.ok, c.extra); });

    let vaciosVista = 0;
    let detectadosVista = 0;
    for (const m of MUT_VISTA) {
      const n = v2Src.split(m.ancla).length - 1;
      if (n !== 1) {
        vaciosVista++;
        console.log('FAIL MUTANTE VACIO (el ancla aparece ' + n + ' veces): ' + m.nombre);
        continue;
      }
      const mut = v2Src.split(m.ancla).join(m.nuevo);
      if (mut === v2Src) {
        vaciosVista++;
        console.log('FAIL MUTANTE VACIO (no cambió nada): ' + m.nombre);
        continue;
      }
      let ev;
      try { ev = await evaluarVista(mut); }
      catch (e) {
        console.log('FAIL MUTANTE NO MUERDE (el mutante no compila): ' + m.nombre + ' → ' + e.message);
        continue;
      }
      if (ev.f > 0) detectadosVista++;
      else console.log('FAIL MUTANTE NO MUERDE: ' + m.nombre);
    }
    check('G9 ninguna mordida de la vista quedó vacía', vaciosVista === 0, 'vacios: ' + vaciosVista);
    check('G10 las ' + MUT_VISTA.length + ' mordidas de la vista la ponen en rojo',
      detectadosVista === MUT_VISTA.length, 'detectados: ' + detectadosVista + '/' + MUT_VISTA.length);
  } catch (e) {
    check('G0 la vista montada se pudo probar', false, e.message);
  }

  /* ── Salida ─────────────────────────────────────────────────── */
  let failed = 0;
  checks.forEach(function (c) {
    if (c.ok) console.log('[OK  ] ' + c.name);
    else { failed++; console.log('[FAIL] ' + c.name + (c.extra ? ' → ' + c.extra : '')); }
  });
  console.log('\n' + (checks.length - failed) + '/' + checks.length + ' checks OK');
  if (failed) { console.log('❌ ' + failed + ' checks FALLARON'); process.exit(1); }
  console.log('✅ El extractor lee el formato nuevo y el viejo, reporta lo que no pudo leer y la vista lo avisa');
})();
