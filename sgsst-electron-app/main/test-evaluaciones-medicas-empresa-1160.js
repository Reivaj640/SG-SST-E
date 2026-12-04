/* ============================================================
 * K+AIR · Test propio — Certificado de aptitud de otra empresa (📦1160)
 * ============================================================
 * Un certificado de aptitud puede ser de una persona que NO trabaja en la
 * empresa que está activa. Antes el módulo lo guardaba como si fuera de esta
 * empresa: el registro mentía y el reporte no lo decía. Este test comprueba,
 * sobre el puente REAL y la vista REAL:
 *
 *   A. El extractor lee de qué empresa es el trabajador ("Empleador" y
 *      "Empresa usuaria (en misión)" del PDF).
 *   B. `_mismoEmpresa`: qué nombres son la misma empresa y cuáles no.
 *   C. `_resolverEmpresa` contra una base de personal de verdad (SQLite en
 *      memoria): es de los nuestros / es de otra empresa / está en misión /
 *      no está en ninguna base / el PDF dice otra empresa.
 *   D. `_handlerGuardar`: BLOQUEA el certificado de otra empresa y guarda el
 *      de la nuestra con la empresa del trabajador anotada.
 *   E. El contrato en la app: el canal nuevo, el preload, la migración y la
 *      columna nueva.
 *   F. MORDIDAS: 6 mutaciones sobre el código real; cada una tiene que poner
 *      el test en rojo.
 *   G. La vista MONTADA en un DOM real (jsdom): el aviso DENTRO del modal, el
 *      botón de guardar bloqueado y el mensaje que no sale flotando; con 2
 *      mordidas propias.
 *
 * Correr con: node main/test-evaluaciones-medicas-empresa-1160.js
 *
 * Las muestras son SINTÉTICAS (nombre y cédula ficticios): el PDF real del
 * owner no entra al repo porque trae datos personales y de salud.
 * ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const F_BRIDGE = path.join(ROOT, 'main', 'evaluaciones-medicas-bridge.js');
const F_V2 = path.join(ROOT, 'modules', 'gestion-salud', 'evaluaciones-medicas', 'evaluaciones-medicas-v2.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');
const F_MAIN = path.join(ROOT, 'main.js');

const srcReal = fs.readFileSync(F_BRIDGE, 'utf8');
const v2Src = fs.readFileSync(F_V2, 'utf8');
const preloadSrc = fs.readFileSync(F_PRELOAD, 'utf8');
const mainSrc = fs.readFileSync(F_MAIN, 'utf8');

const checks = [];
function ok(name, cond, extra) { checks.push({ name: name, ok: !!cond, extra: extra }); }

/* ── Las muestras (sintéticas) ───────────────────────────────── */

/* PDF con la sección "2. DATOS DEL EMPLEADOR" (estructura real, datos ficticios). */
const MUESTRA = [
  'IPS DE PRUEBA DEL CARIBE',
  '',
  'Nit: 800000000 Código De Habilitación: 080010000000',
  '',
  'FECHA DE ATENCIÓN',
  '',
  '01/02/2026',
  '',
  '1. DATOS DEL PACIENTE',
  'PACIENTE: NOMBRE FICTICIO DE PRUEBA DOCUMENTO: CC 1.000.000.001',
  'FECHA DE NAC: 01/01/1990',
  'Cargo: MESERO',
  '',
  '2. DATOS DEL EMPLEADOR',
  'Empleador: OTRA EMPRESA S.A.S NIT: 900000001',
  'Empresa usuaria (en misión): NIT:',
  '',
  'TIPO DE EVALUACIÓN REALIZADA',
  '[X] Ingreso  [ ] Periódica programada  [ ] Cambio de ocupación',
  ''
].join('\n');

/* PDF sin la sección del empleador (el formato viejo no la traía). */
const MUESTRA_SIN_EMPRESA = [
  'IPS DE PRUEBA DEL CARIBE',
  '',
  'PACIENTE: NOMBRE FICTICIO DE PRUEBA',
  'DOCUMENTO: CC 1.000.000.001',
  'Cargo: MESERO',
  ''
].join('\n');

/* ── El puente, cargado con el mismo truco del test de la 1159 ── */
function cargarBridge(src) {
  const modulo = { exports: {} };
  const req = function (n) {
    if (n === 'electron') return { ipcMain: { handle: function () {} }, dialog: {} };
    return require(n);
  };
  const fn = new Function('module', 'exports', 'require', '__dirname', '__filename', 'console', 'process', src);
  fn(modulo, modulo.exports, req, path.dirname(F_BRIDGE), F_BRIDGE, console, process);
  return modulo.exports;
}

/* ── La base de personal de prueba ────────────────────────────── */
const Database = require('better-sqlite3');

function crearDb(mod) {
  const db = new Database(':memory:');
  db.exec(mod.SCHEMA_SQL);
  db.exec('CREATE TABLE IF NOT EXISTS companies (company_key TEXT, display_name TEXT)');
  db.exec('CREATE TABLE IF NOT EXISTS base_personal (' +
    'id TEXT, empresa_id TEXT, nombres TEXT, apellidos TEXT, cedula TEXT, cargo TEXT, empresa_usuaria TEXT)');
  db.prepare('INSERT INTO companies VALUES (?,?)').run('EMPRESA DEMO', 'EMPRESA DEMO S.A.S.');
  db.prepare('INSERT INTO companies VALUES (?,?)').run('OTRA EMPRESA', 'OTRA EMPRESA S.A.S.');
  db.prepare('INSERT INTO companies VALUES (?,?)').run('AGENCIA DE EMPLEO', 'AGENCIA DE EMPLEO S.A.S.');
  /* el trabajador de nuestra empresa */
  db.prepare('INSERT INTO base_personal VALUES (?,?,?,?,?,?,?)')
    .run('bp-1', 'EMPRESA DEMO', 'NOMBRE', 'DE PRUEBA', '1000000001', 'MESERO', '');
  /* el trabajador de OTRA empresa */
  db.prepare('INSERT INTO base_personal VALUES (?,?,?,?,?,?,?)')
    .run('bp-2', 'OTRA EMPRESA', 'OTRO', 'TRABAJADOR', '1000000002', 'CAJERO', '');
  /* el trabajador en MISIÓN con nuestra empresa (lo manda la agencia) */
  db.prepare('INSERT INTO base_personal VALUES (?,?,?,?,?,?,?)')
    .run('bp-3', 'AGENCIA DE EMPLEO', 'EN', 'MISIÓN', '1000000003', 'AUXILIAR', 'EMPRESA DEMO');
  return db;
}

function bridgeConDb(src) {
  const mod = cargarBridge(src);
  const db = crearDb(mod);
  mod.registerEvaluacionesMedicasHandlers({}, { getDb: function () { return db; } });
  return { mod: mod, db: db };
}

const CERT = {
  trabajador: 'NOMBRE FICTICIO DE PRUEBA',
  cedula: '1000000001',
  cargo: 'MESERO',
  tipo: 'Preingreso',
  ips: 'IPS DE PRUEBA DEL CARIBE',
  fechaExamen: '2026-02-01',
  concepto: 'APTO',
  recomendaciones: ''
};

/* ── Lo que se comprueba ──────────────────────────────────────── */
function evaluar(src) {
  const c = [];
  const add = (n, cond, extra) => c.push({ name: n, ok: !!cond, extra: extra });
  const ctx = bridgeConDb(src);
  const mod = ctx.mod;
  const db = ctx.db;

  /* ── A. El extractor lee la empresa del PDF ── */
  const ext = mod.extraerDatosCertificado;
  add('A0 el extractor expone la función', typeof ext === 'function');
  if (typeof ext !== 'function') return { f: c.filter(x => !x.ok).length, n: c.length, checks: c };

  const d = ext(MUESTRA);
  add('A1 el PDF dice el Empleador (sin el NIT)',
    d.empleador === 'OTRA EMPRESA S.A.S', JSON.stringify(d.empleador));
  add('A2 la "Empresa usuaria (en misión)" vacía queda vacía',
    d.empresaUsuaria === '', JSON.stringify(d.empresaUsuaria));
  const d2 = ext(MUESTRA_SIN_EMPRESA);
  add('A3 un PDF sin la sección del empleador no inventa la empresa',
    d2.empleador === '' && d2.empresaUsuaria === '', JSON.stringify(d2.empleador) + '/' + JSON.stringify(d2.empresaUsuaria));
  add('A4 el NIT no se copia a ningún campo',
    JSON.stringify(d).indexOf('900000001') === -1, JSON.stringify(d.empleador));

  /* ── B. Los nombres de empresa ── */
  const mismo = mod._mismoEmpresa;
  add('B0 el comparador de empresas existe', typeof mismo === 'function');
  if (typeof mismo === 'function') {
    add('B1 "EMPRESA DEMO" y "EMPRESA DEMO S.A.S." son la misma',
      mismo('EMPRESA DEMO', 'EMPRESA DEMO S.A.S.') === true);
    add('B2 "EMPRESA DEMO" y "OTRA EMPRESA" NO son la misma',
      mismo('EMPRESA DEMO', 'OTRA EMPRESA') === false);
    add('B3 "ASEL" y "ASEPLUS" NO son la misma (prefijos parecidos)',
      mismo('ASEL', 'ASEPLUS') === false);
    add('B4 el NIT no cambia el resultado',
      mismo('EMPRESA DEMO', 'OTRA EMPRESA S.A.S NIT: 900000001') === false);
    add('B5 sin nombre no hay coincidencia',
      mismo('', 'EMPRESA DEMO') === false);
  }

  /* ── C. La resolución de empresa (contra la base de personal) ── */
  const resolver = mod._resolverEmpresa;
  add('C0 el resolutor existe', typeof resolver === 'function');
  if (typeof resolver === 'function') {
    const r1 = resolver({ cedula: '1000000001' }, 'EMPRESA DEMO');
    add('C1 el trabajador que está en la base de la empresa activa: OK',
      r1.estado === 'ok', JSON.stringify(r1));
    const r2 = resolver({ cedula: '1000000002' }, 'EMPRESA DEMO');
    add('C2 el trabajador que está en la base de OTRA empresa: se bloquea',
      r2.estado === 'otra_empresa', JSON.stringify(r2));
    add('C3 el mensaje dice en qué empresa está',
      r2.mensaje.indexOf('OTRA EMPRESA') !== -1, r2.mensaje);
    const r3 = resolver({ cedula: '1000000003' }, 'EMPRESA DEMO');
    add('C4 el trabajador en misión con la empresa activa: OK (no se bloquea)',
      r3.estado === 'ok', JSON.stringify(r3));
    const r4 = resolver({ cedula: '9999999999', empleador: 'OTRA EMPRESA S.A.S' }, 'EMPRESA DEMO');
    add('C5 sin base de personal, el PDF manda: si es de otra empresa, se bloquea',
      r4.estado === 'otra_empresa', JSON.stringify(r4));
    const r5 = resolver({ cedula: '9999999999' }, 'EMPRESA DEMO');
    add('C6 sin base de personal y sin dato en el PDF: se avisa pero NO se bloquea',
      r5.estado === 'no_registrado', JSON.stringify(r5));
    const r6 = resolver({ cedula: '9999999999', empleador: 'EMPRESA DEMO S.A.S.' }, 'EMPRESA DEMO');
    add('C7 el PDF que dice nuestra misma empresa: OK',
      r6.estado === 'ok', JSON.stringify(r6));
    const r7 = resolver({ cedula: '1000000002', empleador: 'EMPRESA DEMO S.A.S.' }, 'EMPRESA DEMO');
    add('C8 la base de personal manda sobre el PDF',
      r7.estado === 'otra_empresa', JSON.stringify(r7));
    const r8 = resolver({ cedula: '1000000003' }, 'OTRA EMPRESA');
    add('C9 el trabajador en misión con la empresa activa se bloquea en la otra',
      r8.estado === 'otra_empresa', JSON.stringify(r8));
    const r9 = resolver({ cedula: '1000000001' }, '');
    add('C10 sin empresa activa no se puede concluir nada',
      r9.estado === 'sin_dato', JSON.stringify(r9));
  }

  /* ── D. Guardar: se bloquea y se anota la empresa del trabajador ── */
  const guardar = mod._handlerGuardar;
  add('D0 el guardado existe', typeof guardar === 'function');
  if (typeof guardar === 'function') {
    const guardado1 = guardar('EMPRESA DEMO', Object.assign({}, CERT, { cedula: '1000000002' }));
    add('D1 el certificado de un trabajador de otra empresa NO se guarda',
      guardado1.success === false && guardado1.error && guardado1.error.code === 'EMPRESA_DISTINTA',
      JSON.stringify(guardado1));
    const guardado2 = guardar('EMPRESA DEMO', Object.assign({}, CERT, { cedula: '1000000001' }));
    add('D2 el certificado de nuestra empresa sí se guarda',
      guardado2.success === true, JSON.stringify(guardado2));
    add('D3 el registro guarda de qué empresa es el trabajador',
      guardado2.success === true && guardado2.data.empresaTrabajador === 'EMPRESA DEMO',
      JSON.stringify(guardado2.success ? guardado2.data.empresaTrabajador : guardado2));
    const fila = db.prepare('SELECT empresa_trabajador FROM evaluaciones_medicas_certificados WHERE cedula = ?')
      .get('1000000001');
    add('D4 la columna empresa_trabajador quedó en la base',
      !!fila && fila.empresa_trabajador === 'EMPRESA DEMO', JSON.stringify(fila));
    const guardados = db.prepare('SELECT COUNT(*) AS n FROM evaluaciones_medicas_certificados').get();
    add('D5 el certificado bloqueado no dejó fila en la base',
      guardados.n === 1, JSON.stringify(guardados));
    const guardado3 = guardar('EMPRESA DEMO', Object.assign({}, CERT, {
      id: guardado2.data.id, cedula: '1000000001', cargo: 'COCINERO'
    }));
    add('D6 editar el certificado lo deja guardado y con su empresa',
      guardado3.success === true && guardado3.data.empresaTrabajador === 'EMPRESA DEMO',
      JSON.stringify(guardado3.success ? guardado3.data : guardado3));
  }

  /* ── E. El contrato en la app ── */
  add('E1 la migración de la columna nueva está declarada',
    Array.isArray(mod.MIGRATIONS_SQL) && mod.MIGRATIONS_SQL.length === 1 &&
    /empresa_trabajador/.test(mod.MIGRATIONS_SQL[0]), JSON.stringify(mod.MIGRATIONS_SQL));
  const columnas = db.prepare('PRAGMA table_info(evaluaciones_medicas_certificados)').all().map(c => c.name);
  add('E2 la columna empresa_trabajador existe en la tabla',
    columnas.indexOf('empresa_trabajador') !== -1, columnas.join(','));
  /* La migracion se prueba sobre una base VIEJA (sin la columna): la primera
     vez tiene que aplicar y la segunda tiene que ser el "duplicate column" que
     main.js se come. */
  let migracionOk = false;
  try {
    const dbVieja = new Database(':memory:');
    dbVieja.exec('CREATE TABLE evaluaciones_medicas_certificados (id TEXT PRIMARY KEY, empresa_id TEXT NOT NULL)');
    dbVieja.exec((mod.MIGRATIONS_SQL || [])[0]);
    let duplica = false;
    try { dbVieja.exec((mod.MIGRATIONS_SQL || [])[0]); }
    catch (e) { duplica = /duplicate column/i.test(e.message); }
    const colsViejas = dbVieja.prepare('PRAGMA table_info(evaluaciones_medicas_certificados)').all().map(c => c.name);
    migracionOk = duplica && colsViejas.indexOf('empresa_trabajador') !== -1;
  } catch (e) { migracionOk = false; }
  add('E3 la migración es idempotente (aplicarla dos veces no revienta y la columna queda)', migracionOk);
  add('E4 el canal verificar-empresa queda registrado',
    /evaluaciones-medicas:verificar-empresa/.test(src), '');
  add('E5 el preload expone verificarEmpresa',
    /verificarEmpresa:\s*\(params\)\s*=>\s*ipcRenderer\.invoke\('evaluaciones-medicas:verificar-empresa'/.test(preloadSrc), '');
  add('E6 main.js aplica las migraciones del módulo',
    /EMO_CERT_MIGRATIONS_SQL\.forEach/.test(mainSrc), '');
  add('E7 el detalle del certificado muestra de que empresa es el trabajador',
    /data-emp-trabajador/.test(v2Src) && /c\.empresaTrabajador/.test(v2Src), '');

  return { f: c.filter(x => !x.ok).length, n: c.length, checks: c };
}

/* ── F. Mordidas sobre el puente ──────────────────────────────── */
const MUT = [
  { nombre: 'el resolutor nunca dice "otra_empresa"',
    ancla: "res.estado = 'otra_empresa';\n    res.empresaTrabajador = donde;",
    nuevo: "res.estado = 'ok';\n    res.empresaTrabajador = donde;" },
  { nombre: 'el guardado no bloquea el certificado de otra empresa',
    ancla: "if (veredicto.estado === 'otra_empresa') {",
    nuevo: "if (false) {" },
  { nombre: 'el comparador de empresas dice que todo es la misma',
    ancla: 'function _mismoEmpresa(a, b) {',
    nuevo: 'function _mismoEmpresa(a, b) { return true;' },
  { nombre: 'el extractor deja de leer el Empleador del PDF',
    ancla: 'd.empleador = _empresaDesdeRotulo(t, /^\\s*Empleador\\s*:\\s*(.+)$/im);',
    nuevo: "d.empleador = '';" },
  { nombre: 'la base de personal deja de mandar (solo el PDF decide)',
    ancla: 'if (otras.length) {',
    nuevo: 'if (false) {' },
  { nombre: 'el registro deja de guardar la empresa del trabajador',
    ancla: "d.vencimiento, d.concepto, d.recomendaciones, d.archivo, d.certificadoOrigen, empresaTrabajador, ahora, ahora);",
    nuevo: "d.vencimiento, d.concepto, d.recomendaciones, d.archivo, d.certificadoOrigen, ahora, ahora, ahora);" }
];

/* ── G. La vista montada ──────────────────────────────────────── */
const VEREDICTO_AJENA = {
  estado: 'otra_empresa',
  empresaActiva: 'EMPRESA DEMO',
  empresaTrabajador: 'OTRA EMPRESA S.A.S.',
  empresas: ['OTRA EMPRESA S.A.S.'],
  mensaje: 'Este trabajador no pertenece a EMPRESA DEMO: está registrado en OTRA EMPRESA S.A.S..',
  nota: ''
};

async function montarVista(js, veredicto) {
  const dom = new JSDOM('<!doctype html><html><body><div id="contenedor"></div></body></html>',
    { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window;
  w.console = { log: function () {}, warn: function () {}, error: function () {} };
  w.electronAPI = {
    evaluacionesMedicas: {
      listar: function () { return Promise.resolve({ success: true, data: [] }); },
      adjuntar: function () { return Promise.resolve({ success: true, path: 'C:/x/cert.pdf', fileName: 'cert.pdf', anio: '2026' }); },
      extraer: function () {
        return Promise.resolve({
          success: true,
          data: {
            trabajador: 'NOMBRE FICTICIO DE PRUEBA',
            cedula: '1000000002',
            cargo: 'MESERO',
            tipo: 'Preingreso',
            ips: 'IPS DE PRUEBA DEL CARIBE',
            fechaExamen: '2026-02-01',
            conceptoDb: 'APTO',
            recomendaciones: '',
            faltantes: [],
            empleador: 'OTRA EMPRESA S.A.S',
            empresaUsuaria: ''
          }
        });
      },
      verificarEmpresa: function () { return Promise.resolve({ success: true, data: veredicto }); }
    },
    getDocumentFolders: function () { return Promise.resolve({ success: true, files: [] }); }
  };
  w.currentCompany = 'EMPRESA DEMO';
  w.eval(js);

  const comp = new w.EvaluacionesMedicasView(w.document.getElementById('contenedor'),
    'EMPRESA DEMO', 'Gestión de la Salud', '3.1.4 Evaluaciones médicas', function () {});
  await comp.render();

  const pausa = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  w.document.querySelector('#btn-nuevo').click();
  await pausa(60);
  w.document.querySelector('#rm-agregar').click();
  await pausa(200);

  const banner = w.document.querySelector('.emo-kair-lectura');
  const toasts = w.document.querySelector('#toasts');
  const guarda = w.document.querySelector('#rm-guardar');
  const filaEmpresa = w.document.querySelector('.emo-kair-lectura__row--empresa');
  return {
    aviso: banner ? banner.textContent : '',
    bannerVisible: banner ? !banner.hidden : false,
    tono: banner ? banner.className : '',
    flotante: toasts ? toasts.textContent : '',
    guarda: guarda ? !guarda.disabled : false,
    empresa: filaEmpresa ? filaEmpresa.textContent : ''
  };
}

async function evaluarVista(js, veredicto) {
  const c = [];
  const add = (n, cond, extra) => c.push({ name: n, ok: !!cond, extra: extra });
  const v = await montarVista(js, veredicto);
  add('H1 el aviso de empresa ajena aparece DENTRO del modal',
    v.bannerVisible && v.aviso.indexOf('OTRA EMPRESA') !== -1, v.aviso);
  add('H2 el aviso dice que no se puede guardar ahí',
    v.aviso.indexOf('No se puede guardar aquí') !== -1, v.aviso);
  add('H3 el botón de guardar queda BLOQUEADO',
    v.guarda === false, String(v.guarda));
  add('H4 el mensaje NO sale flotando por fuera de la tarjeta',
    v.flotante.indexOf('No se puede guardar') === -1, v.flotante);
  add('H5 la caja de lectura queda en tono de error',
    v.tono.indexOf('emo-kair-lectura--err') !== -1, v.tono);
  add('H6 la fila de la empresa dice de quién es el certificado',
    v.empresa.indexOf('OTRA EMPRESA') !== -1, v.empresa);
  return { f: c.filter(function (x) { return !x.ok; }).length, n: c.length, checks: c };
}

const MUT_VISTA = [
  { nombre: 'la vista deja de bloquear el botón de guardar',
    ancla: 'if (btn) btn.disabled = faltas.length > 0 || bloqueadoEmpresa;',
    nuevo: 'if (btn) btn.disabled = faltas.length > 0;' },
  { nombre: 'la vista deja de avisar del certificado de otra empresa',
    ancla: "filas.push(['No se puede guardar aquí: ', v.mensaje || 'El trabajador no pertenece a esta empresa.']);",
    nuevo: '' }
];

(async function () {
  try {
    const real = evaluar(srcReal);
    real.checks.forEach(function (c) { ok(c.name, c.ok, c.extra); });

    let vacios = 0;
    let detectados = 0;
    for (const m of MUT) {
      const n = srcReal.split(m.ancla).length - 1;
      if (n !== 1) { vacios++; console.log('FAIL MUTANTE VACIO (el ancla aparece ' + n + ' veces): ' + m.nombre); continue; }
      const mut = srcReal.split(m.ancla).join(m.nuevo);
      if (mut === srcReal) { vacios++; console.log('FAIL MUTANTE VACIO (no cambio nada): ' + m.nombre); continue; }
      let ev;
      try { ev = evaluar(mut); }
      catch (e) { console.log('FAIL MUTANTE NO MUERDE (no compila): ' + m.nombre + ' → ' + e.message); continue; }
      if (ev.f > 0) detectados++;
      else console.log('FAIL MUTANTE NO MUERDE: ' + m.nombre);
    }
    ok('F1 ninguna mordida del puente quedó vacía', vacios === 0, 'vacios: ' + vacios);
    ok('F2 las ' + MUT.length + ' mordidas del puente la ponen en rojo',
      detectados === MUT.length, 'detectados: ' + detectados + '/' + MUT.length);
  } catch (e) {
    ok('F0 el puente se pudo probar', false, e.message);
  }

  try {
    const realVista = await evaluarVista(v2Src, VEREDICTO_AJENA);
    realVista.checks.forEach(function (c) { ok(c.name, c.ok, c.extra); });

    let vaciosVista = 0;
    let detectadosVista = 0;
    for (const m of MUT_VISTA) {
      const n = v2Src.split(m.ancla).length - 1;
      if (n !== 1) { vaciosVista++; console.log('FAIL MUTANTE VACIO (el ancla aparece ' + n + ' veces): ' + m.nombre); continue; }
      const mut = v2Src.split(m.ancla).join(m.nuevo);
      if (mut === v2Src) { vaciosVista++; console.log('FAIL MUTANTE VACIO (no cambio nada): ' + m.nombre); continue; }
      let ev;
      try { ev = await evaluarVista(mut, VEREDICTO_AJENA); }
      catch (e) { console.log('FAIL MUTANTE NO MUERDE (no compila): ' + m.nombre + ' → ' + e.message); continue; }
      if (ev.f > 0) detectadosVista++;
      else console.log('FAIL MUTANTE NO MUERDE: ' + m.nombre);
    }
    ok('H7 ninguna mordida de la vista quedó vacía', vaciosVista === 0, 'vacios: ' + vaciosVista);
    ok('H8 las ' + MUT_VISTA.length + ' mordidas de la vista la ponen en rojo',
      detectadosVista === MUT_VISTA.length, 'detectados: ' + detectadosVista + '/' + MUT_VISTA.length);
  } catch (e) {
    ok('H0 la vista montada se pudo probar', false, e.message);
  }

  /* ── Salida ─────────────────────────────────────────────────── */
  let failed = 0;
  checks.forEach(function (c) {
    if (c.ok) console.log('[OK  ] ' + c.name);
    else { failed++; console.log('[FAIL] ' + c.name + (c.extra ? ' → ' + c.extra : '')); }
  });
  console.log('\n' + (checks.length - failed) + '/' + checks.length + ' checks OK');
  if (failed) { console.log('❌ ' + failed + ' checks FALLARON'); process.exit(1); }
  console.log('✅ El certificado de otra empresa se detecta, se avisa dentro del modal y no se guarda en la empresa equivocada');
})();
