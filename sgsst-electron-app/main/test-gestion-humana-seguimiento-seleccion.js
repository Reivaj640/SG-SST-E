// main/test-gestion-humana-seguimiento-seleccion.js
// 📦1152 · ST-09 · Test propio del Seguimiento de procesos de selección.
//
// Qué prueba:
//   · El modelo de datos y los 9 canales IPC (cap. 4 y 5 de ST-09).
//   · El importador con el CSV literal del Apéndice A (cap. 8).
//   · El expediente de MARRIAGA con el JSON del Apéndice B (cap. 2.4).
//   · Los KPIs del cap. 7.3 con el fixture (7 / 2 / 4 / 4).
//   · El exportador con las 11 cabeceras literales del cap. 7.7.
//   · La vista (tabla, tablero, expediente, filtros) en jsdom.
//
// Las MORDIDAS son mutaciones del código que tienen que hacer caer el test:
// si una mordida no muerde, el test no está probando lo que dice.
//
// Ejecutar: node main/test-gestion-humana-seguimiento-seleccion.js

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const initSqlJs = require('sql.js');
const { JSDOM } = require('jsdom');

// La instancia de sql.js: la usa `correr()` para armar la base de cada pasada.
let SQL = null;

const RUTA_BRIDGE = path.join(__dirname, 'seleccion-seguimiento-bridge.js');
const RUTA_VISTA = path.join(__dirname, '..', 'modules', 'gestion-humana', 'seleccion', 'index.js');
const RUTA_HTML = path.join(__dirname, '..', 'modules', 'gestion-humana', 'seleccion', 'index.html');

// ═══════════════════════════════════════════════════════════════════
// EL FIXTURE CANÓNICO (cap. 2.4 y Apéndice A)
// ═══════════════════════════════════════════════════════════════════

const CSV_APENDICE_A = [
  'FECHA INICIO;NOMBRE ASPIRANTE;CEDULA;CELULAR;CORREO;CARGO;PRUEBAS;ENTREVISTA;APTO;ESTADO;OBSERVACION',
  '23/11/2026;MARRIAGA PALLARES MANUEL DAVID;1001825304;3216480746;manuelmarriaga17@gmail.com;COLABORADOR CRU 48;REALIZADO;REALIZADO;CONTRATADO;30-11;EXA-01-12',
  '23/11/2026;PRIETO PALMA JEMIMAH INES;1047041969;3246645437;prietojemimah@gmail.com;COLABORADOR CRU 48;REALIZADO;REALIZADO;CONTRATADO;30-11;EXA-01-12',
  '23/11/2026;PEDROZA RODRIGUEZ ANYELA ISABEL;1046693257;3150677209;anyelapedroza5@gmail.com;COLABORADOR CRU 48;REALIZADO;REALIZADO;CONTRATADO;30-11;EXA-01-12',
  '23/11/2026;GARCIA MOLINA RICARDO MOISES;1048070289;3245499968;ricardogarciamolina77@gmail.com;COLABORADOR CRU 48;;REALIZADO;100;30-11;',
  '23/11/2026;DIAZ PAYARES ANGIE PAOLA;1047215978;3019775383;payaresdias12@gmail.com;COLABORADOR CRU 48;REALIZADO;REALIZADO;500;30-11;',
  '23/11/2026;VANEGAS MERCADO DAVID SEBASTIAN;1042251887;3002050650;davidvanegasmercado@gmail.com;COLABORADOR CRU 48;REALIZADO;REALIZADO;CONTRATADO;30-11;EXA-01-12',
  '23/11/2026;SANGUINO FLOREZ YARIZA VANESSA;1140888283;3238644178;yanivansanguino176@gmail.com;COLABORADOR CRU 48;;REALIZADO;;;30-11;'
].join('\n');

const APENDICE_B = {
  nombre: 'MARRIAGA PALLARES MANUEL DAVID',
  cedula: '1001825304',
  celular: '3216480746',
  correo: 'manuelmarriaga17@gmail.com',
  cargo: 'COLABORADOR CRU 48',
  fechaInicio: '2026-11-23',
  aptoEstado: 'contratado',
  aptoPuntaje: null,
  proximoContacto: '2026-11-30',
  observacion: 'EXA-01-12',
  etiquetas: ['EXA-01-12'],
  etapas: {
    memo: { estado: 'realizado', fecha: '2026-11-23', resultado: null, nota: 'Alta desde import' },
    contacto: { estado: 'realizado', fecha: '2026-11-23', resultado: null, nota: 'Derivado del import' },
    pruebas: { estado: 'realizado', fecha: '2026-11-23', resultado: 'REALIZADO', nota: 'Fecha provisional del import' },
    entrevista: { estado: 'realizado', fecha: '2026-11-23', resultado: 'REALIZADO', nota: 'Fecha provisional del import' },
    apto: { estado: 'realizado', fecha: '2026-11-23', resultado: 'CONTRATADO', nota: 'Fecha provisional del import' },
    examenes: { estado: 'programado', fecha: '2026-12-01', resultado: 'EXA-01-12', nota: null },
    contratacion: { estado: 'pendiente', fecha: null, resultado: null, nota: null }
  }
};

// La etapa actual de cada uno (cap. 4.6 y tabla 8.5).
const ETAPA_ACTUAL_ESPERADA = {
  'MARRIAGA PALLARES MANUEL DAVID': 'examenes',
  'PRIETO PALMA JEMIMAH INES': 'examenes',
  'PEDROZA RODRIGUEZ ANYELA ISABEL': 'examenes',
  'GARCIA MOLINA RICARDO MOISES': 'pruebas',
  'DIAZ PAYARES ANGIE PAOLA': 'apto',
  'VANEGAS MERCADO DAVID SEBASTIAN': 'examenes',
  'SANGUINO FLOREZ YARIZA VANESSA': 'pruebas'
};

// ═══════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════

function _wrapSqlJsAsBetterSqlite(sqlJsDb) {
  return {
    exec: function (sql) { return sqlJsDb.exec(sql); },
    prepare: function (sql) {
      return {
        get: function () {
          var args = Array.prototype.slice.call(arguments);
          var stmt = sqlJsDb.prepare(sql);
          try {
            if (args.length > 0) stmt.bind(args);
            if (stmt.step()) return stmt.getAsObject();
            return undefined;
          } finally { stmt.reset(); stmt.free(); }
        },
        all: function () {
          var args = Array.prototype.slice.call(arguments);
          var stmt = sqlJsDb.prepare(sql);
          try {
            if (args.length > 0) stmt.bind(args);
            var rows = [];
            while (stmt.step()) rows.push(stmt.getAsObject());
            return rows;
          } finally { stmt.reset(); stmt.free(); }
        },
        run: function () {
          var args = Array.prototype.slice.call(arguments);
          var stmt = sqlJsDb.prepare(sql);
          try {
            if (args.length > 0) stmt.bind(args);
            stmt.step();
          } finally { stmt.reset(); stmt.free(); }
        }
      };
    },
    close: function () { sqlJsDb.close(); }
  };
}

function mutar(texto, de, a) {
  if (texto.indexOf(de) < 0) {
    throw new Error('la mordida no encuentra su ancla: ' + de.slice(0, 70));
  }
  return texto.split(de).join(a);
}

// ═══════════════════════════════════════════════════════════════════
// EL CORREDOR DE LOS CHECKS
// ═══════════════════════════════════════════════════════════════════

async function correr(A) {
  const checks = [];
  const chk = function (cond, nombre, extra) {
    checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
  };
  const eq = function (real, esperado, nombre) {
    checks.push({
      c: JSON.stringify(real) === JSON.stringify(esperado),
      n: nombre,
      e: 'esperado=' + JSON.stringify(esperado) + ' real=' + JSON.stringify(real)
    });
  };

  // ── 1 · la base de datos y el bridge ──────────────────────────────────
  const { SCHEMA_SQL, MIGRATIONS_SQL } = require('./gestion-humana-schema-sql');
  const rawDb = new SQL.Database();
  rawDb.exec(SCHEMA_SQL);
  MIGRATIONS_SQL.forEach(function (sql) {
    try { rawDb.exec(sql); } catch (e) { /* idempotente */ }
  });
  rawDb.exec(
    'CREATE TABLE IF NOT EXISTS companies (id TEXT PRIMARY KEY, company_key TEXT, display_name TEXT);' +
    "INSERT OR IGNORE INTO companies VALUES ('emp_aseplus', 'aseplus', 'Aseplus');" +
    "INSERT OR IGNORE INTO companies VALUES ('emp_tempoactiva', 'tempoactiva', 'Tempoactiva');"
  );
  const db = _wrapSqlJsAsBetterSqlite(rawDb);

  // El bridge bajo prueba (puede estar mutado por una mordida).
  const mod = require(A.bridgePath || RUTA_BRIDGE);
  const handlers = {};
  const ipcMain = {
    handle: function (canal, fn) { handlers[canal] = fn; }
  };
  mod.registerSeleccionSeguimientoHandlers.init(ipcMain);
  mod.registerSeleccionSeguimientoHandlers(
    { getPath: function () { return os.tmpdir(); } },
    { getDb: function () { return db; } }
  );

  const invoke = function (canal, payload) { return handlers[canal]({}, payload || {}); };

  // ── 2 · los 9 canales (cap. 5) ───────────────────────────────────────
  const canales = [
    'getSeleccionSeguimiento', 'createAspirante', 'updateAspirante', 'deleteAspirante',
    'registrarAvance', 'setProximoContacto', 'agregarObservacion',
    'importarSeleccionCSV', 'exportarSeleccionCSV'
  ];
  canales.forEach(function (c) {
    chk(typeof handlers[c] === 'function', 'el canal ' + c + ' está registrado');
  });
  chk(Object.keys(handlers).length === 9, 'el bridge registra exactamente 9 canales',
    Object.keys(handlers).length);

  // ── 3 · QA-01 · la importación del Apéndice A ────────────────────────
  const pre = invoke('importarSeleccionCSV', {
    empresaId: 'Aseplus', csv: CSV_APENDICE_A, previsualizar: true
  });
  chk(pre.success === true, 'la previsualización del CSV responde ok');
  chk((pre.data.filas || []).length === 7, 'la previsualización detecta 7 filas',
    (pre.data.filas || []).length);
  eq(db.prepare('SELECT COUNT(*) AS n FROM sel_aspirantes').get().n, 0,
    'la previsualización NO escribe nada');

  const imp = invoke('importarSeleccionCSV', { empresaId: 'Aseplus', csv: CSV_APENDICE_A });
  chk(imp.success === true, 'la importación responde ok');
  eq(imp.data.creados, 7, 'QA-01 · 7 creados');
  eq(imp.data.actualizados, 0, 'QA-01 · 0 actualizados');
  eq(imp.data.omitidos, 0, 'QA-01 · 0 omitidos');

  // ── 4 · el expediente de MARRIAGA (Apéndice B) ────────────────────────
  let lectura = invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus' });
  chk(lectura.success === true, 'la lectura responde ok');
  const kpis = lectura.data.kpis;
  eq(kpis.aspirantesMes, 7, 'QA-01 · KPI Aspirantes del mes = 7');
  eq(kpis.pruebasPendientes, 2, 'QA-01 · KPI Pruebas pendientes = 2');
  eq(kpis.examenesPorCoordinar, 4, 'QA-01 · KPI Exámenes por coordinar = 4');
  eq(kpis.contratados, 4, 'QA-01 · KPI Contratados = 4');
  eq(lectura.data.periodoActivo, '2026-11', 'el período por defecto es el mes más reciente con datos');
  eq(lectura.data.periodos, ['2026-11'], 'los períodos disponibles son los del dataset');
  chk(lectura.data.aspirantes.length === 7, 'la lectura devuelve los 7 aspirantes',
    lectura.data.aspirantes.length);

  const marriaga = lectura.data.aspirantes.filter(function (a) { return a.cedula === '1001825304'; })[0];
  chk(!!marriaga, 'MARRIAGA está en el dataset');
  if (marriaga) {
    eq(marriaga.nombre, APENDICE_B.nombre, 'Apéndice B · nombre');
    eq(marriaga.cedula, APENDICE_B.cedula, 'Apéndice B · cedula');
    eq(marriaga.celular, APENDICE_B.celular, 'Apéndice B · celular');
    eq(marriaga.correo, APENDICE_B.correo, 'Apéndice B · correo');
    eq(marriaga.cargo, APENDICE_B.cargo, 'Apéndice B · cargo');
    eq(marriaga.fechaInicio, APENDICE_B.fechaInicio, 'Apéndice B · fechaInicio');
    eq(marriaga.aptoEstado, APENDICE_B.aptoEstado, 'Apéndice B · aptoEstado');
    eq(marriaga.aptoPuntaje, APENDICE_B.aptoPuntaje, 'Apéndice B · aptoPuntaje');
    eq(marriaga.proximoContacto, APENDICE_B.proximoContacto, 'Apéndice B · proximoContacto');
    eq(marriaga.observacion, APENDICE_B.observacion, 'Apéndice B · observacion');
    eq(marriaga.etiquetas, APENDICE_B.etiquetas, 'Apéndice B · etiquetas');
    eq(Object.keys(marriaga.etapas).sort(),
      ['apto', 'contacto', 'contratacion', 'entrevista', 'examenes', 'memo', 'pruebas'],
      'Apéndice B · las 7 claves de las etapas');
    Object.keys(APENDICE_B.etapas).forEach(function (k) {
      eq(marriaga.etapas[k], APENDICE_B.etapas[k], 'Apéndice B · etapa ' + k);
    });
    chk(/^sel_[0-9a-f]{10}$/.test(marriaga.id), 'el id tiene el formato sel_ + 10 hex', marriaga.id);
    eq(marriaga.etapaActual, 'examenes', 'cap. 4.6 · MARRIAGA está en examenes');
  }

  // ── 5 · las etapas derivadas de los 7 (tabla 8.5) ─────────────────────
  lectura.data.aspirantes.forEach(function (a) {
    eq(a.etapaActual, ETAPA_ACTUAL_ESPERADA[a.nombre], 'cap. 4.6 · etapa actual de ' + a.nombre);
  });
  const diaz = lectura.data.aspirantes.filter(function (a) { return a.cedula === '1047215978'; })[0];
  if (diaz) {
    eq(diaz.aptoEstado, 'puntaje', 'DIAZ · aptoEstado = puntaje');
    eq(diaz.aptoPuntaje, 500, 'DIAZ · aptoPuntaje = 500');
    eq(diaz.etapas.pruebas.estado, 'realizado', 'DIAZ · pruebas realizada');
    eq(diaz.etapas.entrevista.estado, 'realizado', 'DIAZ · entrevista realizada');
  }
  const garcia = lectura.data.aspirantes.filter(function (a) { return a.cedula === '1048070289'; })[0];
  if (garcia) {
    eq(garcia.etapas.pruebas.estado, 'pendiente', 'GARCIA · pruebas pendiente (checklist libre)');
    eq(garcia.aptoPuntaje, 100, 'GARCIA · aptoPuntaje = 100');
  }
  const sanguino = lectura.data.aspirantes.filter(function (a) { return a.cedula === '1140888283'; })[0];
  if (sanguino) {
    eq(sanguino.aptoEstado, 'pendiente', 'SANGUINO · aptoEstado = pendiente');
    eq(sanguino.etapas.apto.estado, 'pendiente', 'SANGUINO · etapa apto pendiente');
    eq(sanguino.observacion, null, 'SANGUINO · sin observación');
  }

  // ── 6 · QA-06 · los 6 eventos del import ─────────────────────────────
  const conEventos = invoke('getSeleccionSeguimiento', {
    empresaId: 'Aseplus', incluirEventosDe: marriaga.id
  });
  const eventos = conEventos.data.eventos || [];
  eq(eventos.length, 6, 'QA-06 · MARRIAGA tiene 6 eventos del import');
  eq(eventos.map(function (e) { return e.etapa || e.tipo; }).sort(),
    ['alta', 'apto', 'contacto', 'entrevista', 'examenes', 'pruebas'],
    'QA-06 · los 6 eventos son alta, contacto, pruebas, entrevista, apto y examenes');
  chk(eventos.every(function (e) { return e.fuente === 'import'; }),
    'los eventos del import llevan fuente = import');
  chk(eventos.every(function (e) { return /^ev_[0-9a-f]{10}$/.test(e.id); }),
    'los eventos tienen el formato ev_ + 10 hex');

  // ── 7 · QA-02 · la reimportación es idempotente ──────────────────────
  const re = invoke('importarSeleccionCSV', { empresaId: 'Aseplus', csv: CSV_APENDICE_A });
  eq(re.data.creados, 0, 'QA-02 · 0 creados en la reimportación');
  eq(re.data.actualizados, 7, 'QA-02 · 7 actualizados en la reimportación');
  eq(re.data.omitidos, 0, 'QA-02 · 0 omitidos en la reimportación');
  const trasRe = invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus' });
  const marriaga2 = trasRe.data.aspirantes.filter(function (a) { return a.cedula === '1001825304'; })[0];
  eq(marriaga2.etapas, marriaga.etapas, 'QA-02 · ninguna etapa retrocede en la reimportación');
  eq(trasRe.data.kpis.aspirantesMes, 7, 'QA-02 · los KPIs no cambian tras reimportar');

  // ── 8 · QA-08 · las advertencias de transición (cap. 7.2) ─────────────
  const av = invoke('registrarAvance', {
    id: garcia.id, etapa: 'examenes', estado: 'en_curso', fecha: '2026-12-05'
  });
  chk(av.success === true, 'registrarAvance responde ok');
  eq(av.data.advertencias.length, 1, 'QA-08 · una advertencia al coordinar exámenes sin APTO CONTRATADO');
  eq(av.data.advertencias[0],
    'Sin APTO CONTRATADO: los exámenes suelen correr después de la aprobación. ¿Continuar?',
    'QA-08 · el texto exacto de la advertencia');
  const garciaTras = invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus' })
    .data.aspirantes.filter(function (a) { return a.id === garcia.id; })[0];
  eq(garciaTras.etapas.examenes.estado, 'en_curso', 'QA-08 · el avance se aplicó igual (no bloquea)');
  chk(garciaTras.etapas.examenes.fecha === '2026-12-05', 'QA-08 · la fecha del hecho se guardó');

  const av2 = invoke('registrarAvance', {
    id: garcia.id, etapa: 'contratacion', estado: 'realizado', fecha: '2026-12-05'
  });
  eq(av2.data.advertencias.length, 1, 'cap. 7.2 · aviso al cerrar la contratación sin exámenes');

  // ── 9 · QA-09 · el próximo contacto ───────────────────────────────────
  const pc = invoke('setProximoContacto', { id: diaz.id, fecha: '2026-12-05' });
  chk(pc.success === true, 'setProximoContacto responde ok');
  const diazTras = invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus' })
    .data.aspirantes.filter(function (a) { return a.id === diaz.id; })[0];
  eq(diazTras.proximoContacto, '2026-12-05', 'QA-09 · el próximo contacto cambia');
  const evPc = invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus', incluirEventosDe: diaz.id })
    .data.eventos || [];
  chk(evPc.some(function (e) { return e.tipo === 'proximo_contacto'; }),
    'setProximoContacto deja su evento en la línea de tiempo');

  // ── 10 · QA-11 · la cédula duplicada (mensajes del cap. 7.6) ──────────
  const dup = invoke('createAspirante', {
    empresaId: 'Aseplus', nombre: 'OTRO ASPIRANTE', cedula: '1001825304',
    celular: '3001234567', correo: 'otro@correo.com', cargo: 'COLABORADOR CRU 48',
    fechaInicio: '2026-11-23'
  });
  chk(dup.success === false, 'QA-11 · el alta con cédula duplicada se rechaza');
  eq(dup.error.extra.errores.cedula,
    'Ya existe un aspirante con esa cédula en esta empresa.',
    'QA-11 · el mensaje exacto de la cédula duplicada');

  const malCel = invoke('createAspirante', {
    empresaId: 'Aseplus', nombre: 'CELULAR MALO', cedula: '111111111', celular: '1234567890',
    correo: 'x@correo.com', cargo: 'ANALISTA', fechaInicio: '2026-11-23'
  });
  eq(malCel.error.extra.errores.celular,
    'Celular inválido: 10 dígitos que inicien por 3.',
    'cap. 7.6 · el mensaje exacto del celular inválido');
  const mailRaro = invoke('createAspirante', {
    empresaId: 'Aseplus', nombre: 'CORREO RARO', cedula: '222222222', celular: '3001234567',
    correo: 'no-es-correo', cargo: 'ANALISTA', fechaInicio: '2026-11-23'
  });
  eq(mailRaro.error.extra.errores.correo, 'Correo electrónico inválido.',
    'cap. 7.6 · el mensaje exacto del correo inválido');
  const futuro = invoke('createAspirante', {
    empresaId: 'Aseplus', nombre: 'FECHA FUTURA', cedula: '333333333', celular: '3001234567',
    correo: 'f@correo.com', cargo: 'ANALISTA', fechaInicio: '2099-01-01'
  });
  eq(futuro.error.extra.errores.fechaInicio, 'La fecha de inicio no puede ser futura.',
    'cap. 7.6 · el mensaje exacto de la fecha futura');

  // ── 11 · QA-10 · el exportador (cap. 7.7) ─────────────────────────────
  const exp = invoke('exportarSeleccionCSV', {
    empresaId: 'Aseplus', periodo: '2026-11',
    filtros: { busqueda: '', cargo: '', estado: '', columna: 'fechaInicio', direccion: 'desc' }
  });
  chk(exp.success === true, 'exportarSeleccionCSV responde ok');
  eq(exp.data.filas, 7, 'QA-10 · el export trae las 7 filas del período');
  const csvSalida = fs.readFileSync(exp.data.ruta, 'utf8');
  chk(csvSalida.charCodeAt(0) === 0xFEFF, 'QA-10 · el CSV arranca con BOM');
  const lineas = csvSalida.replace(/^\uFEFF/, '').split('\r\n').filter(function (l) { return l.length; });
  eq(lineas[0],
    'FECHA INICIO;NOMBRE ASPIRANTE;CEDULA;CELULAR;CORREO;CARGO;PRUEBAS;ENTREVISTA;APTO;ESTADO;OBSERVACION',
    'QA-10 · el encabezado literal del cap. 7.7');
  eq(lineas.length, 8, 'QA-10 · 7 filas de datos + el encabezado');
  const filaMarriaga = lineas.filter(function (l) { return l.indexOf('MARRIAGA') >= 0; })[0];
  eq(filaMarriaga,
    '23/11/2026;MARRIAGA PALLARES MANUEL DAVID;1001825304;3216480746;manuelmarriaga17@gmail.com;' +
    'COLABORADOR CRU 48;REALIZADO;REALIZADO;CONTRATADO;30-11;EXA-01-12',
    'QA-10 · la fila de MARRIAGA sale con la serialización inversa exacta');
  const filaGARCIA = lineas.filter(function (l) { return l.indexOf('GARCIA') >= 0; })[0];
  chk(filaGARCIA.indexOf(';;REALIZADO;100;30-11;') >= 0,
    'QA-10 · la fila de GARCIA imprime las etapas vacías, el puntaje y el dd-mm', filaGARCIA);

  // ── 12 · QA-13 · el aislamiento por empresa ───────────────────────────
  const otra = invoke('getSeleccionSeguimiento', { empresaId: 'Tempoactiva' });
  eq(otra.data.aspirantes.length, 0, 'QA-13 · Tempoactiva no ve los datos de Aseplus');
  eq(otra.data.kpis.aspirantesMes, 0, 'QA-13 · los KPIs de Tempoactiva están en cero');

  // ── 13 · QA-12 · el borrado en cascada ────────────────────────────────
  const del = invoke('deleteAspirante', { id: sanguino.id });
  chk(del.success === true, 'QA-12 · deleteAspirante responde ok');
  eq(db.prepare('SELECT COUNT(*) AS n FROM sel_aspirantes WHERE id = ?').get(sanguino.id).n, 0,
    'QA-12 · la fila se fue de la tabla');
  eq(db.prepare('SELECT COUNT(*) AS n FROM sel_eventos WHERE aspirante_id = ?').get(sanguino.id).n, 0,
    'QA-12 · los eventos se borraron en cascada');

  // ── 14 · la VISTA (jsdom) ─────────────────────────────────────────────
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="raiz"></div></body></html>',
    { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' }
  );
  const win = dom.window;
  win.electronAPI = {
    selGetSeguimiento: function (p) { return invoke('getSeleccionSeguimiento', p); },
    selCreateAspirante: function (p) { return invoke('createAspirante', p); },
    selUpdateAspirante: function (p) { return invoke('updateAspirante', p); },
    selDeleteAspirante: function (p) { return invoke('deleteAspirante', p); },
    selRegistrarAvance: function (p) { return invoke('registrarAvance', p); },
    selSetProximoContacto: function (p) { return invoke('setProximoContacto', p); },
    selAgregarObservacion: function (p) { return invoke('agregarObservacion', p); },
    selImportarCSV: function (p) { return invoke('importarSeleccionCSV', p); },
    selExportarCSV: function (p) { return invoke('exportarSeleccionCSV', p); }
  };
  win.GestionHumanaToast = {
    success: function () {}, error: function () {}, warning: function () {}, info: function () {}
  };
  win.fetch = function () {
    return Promise.resolve({ ok: true, text: function () { return Promise.resolve(A.html); } });
  };
  win.eval(A.sel);

  const raiz = win.document.getElementById('raiz');
  const comp = new win.SeleccionComponent(raiz, 'Aseplus', 'Selección y Contratación', 'Selección', function () {});
  await comp.render();
  await new Promise(function (r) { setTimeout(r, 30); });

  chk(!!win.document.getElementById('selg-kpis'), 'la vista pinta el KPI strip');
  chk(!!win.document.getElementById('selg-toolbar'), 'la vista pinta la toolbar');
  chk(!!win.document.getElementById('selg-tbody'), 'la vista pinta la tabla');
  chk(!!win.document.getElementById('selg-board'), 'la vista pinta el tablero');
  chk(!!win.document.getElementById('selg-exp'), 'la vista pinta el expediente');

  const filas = win.document.querySelectorAll('#selg-tbody tr[data-id]');
  eq(filas.length, 6, 'la tabla muestra las 6 filas que quedan tras el borrado de QA-12');

  const htmlTabla = win.document.getElementById('selg-tbody').innerHTML;
  chk(htmlTabla.indexOf('wa.me/57') >= 0, 'el WhatsApp de la fila usa wa.me/57');
  chk(htmlTabla.indexOf('COLABORADOR CRU 48') >= 0, 'la columna Cargo trae el chip del texto de la hoja');
  chk(htmlTabla.indexOf('CONTRATADO') >= 0, 'la columna Apto trae el badge CONTRATADO');
  chk(htmlTabla.indexOf('30-11') >= 0, 'la columna Estado trae el chip dd-mm');
  chk(htmlTabla.indexOf('EXA-01-12') >= 0, 'la columna Observación trae el chip de la etiqueta');
  chk(htmlTabla.indexOf('>—<') >= 0, 'los campos sin dato muestran el guion largo em-dash');
  chk(htmlTabla.indexOf('selg-dots__l">Pruebas') >= 0,
    'la columna Avance trae la etiqueta de la etapa actual (Pruebas)');
  chk(htmlTabla.indexOf('selg-dots__l">Exámenes') >= 0,
    'la columna Avance trae la etiqueta de la etapa actual (Exámenes)');
  chk(htmlTabla.indexOf('23/11/2026') >= 0, 'la columna Inicio muestra la fecha en dd/mm/yyyy');
  chk(htmlTabla.indexOf('data-selg-accion="menu"') >= 0, 'la columna Acciones trae el menú de 3 puntos');
  chk(htmlTabla.indexOf('tel:3216480746') >= 0, 'el celular es una acción tel:');
  const thInicio = win.document.querySelector('th[data-selg-sort="fechaInicio"]');
  chk(thInicio && thInicio.getAttribute('aria-sort') === 'descending',
    'el encabezado de Inicio queda marcado como descendente por defecto');

  const kpiTexto = win.document.getElementById('selg-kpis').textContent;
  chk(kpiTexto.indexOf('Aspirantes del mes') >= 0, 'el KPI strip trae Aspirantes del mes');
  chk(kpiTexto.indexOf('Pruebas pendientes') >= 0, 'el KPI strip trae Pruebas pendientes');
  chk(kpiTexto.indexOf('Contratados') >= 0, 'el KPI strip trae Contratados');

  // El buscador (debounce 260 ms).
  const buscar = win.document.getElementById('selg-buscar');
  buscar.value = '1048070289';
  buscar.dispatchEvent(new win.Event('input'));
  await new Promise(function (r) { setTimeout(r, 320); });
  eq(win.document.querySelectorAll('#selg-tbody tr[data-id]').length, 1,
    'QA-03 · el buscador deja una sola fila');
  chk(win.document.getElementById('selg-tbody').innerHTML.indexOf('GARCIA') >= 0,
    'QA-03 · la fila que queda es la de GARCIA');
  chk(!win.document.getElementById('selg-buscar-x').hidden,
    'QA-03 · aparece la X para limpiar la búsqueda');
  win.document.getElementById('selg-buscar-x').click();
  await new Promise(function (r) { setTimeout(r, 30); });
  eq(win.document.querySelectorAll('#selg-tbody tr[data-id]').length, 6,
    'QA-03 · la X limpia el buscador');

  // El filtro de estado.
  const selEstado = win.document.getElementById('selg-estado');
  selEstado.value = 'contratados';
  selEstado.dispatchEvent(new win.Event('change'));
  await new Promise(function (r) { setTimeout(r, 20); });
  eq(win.document.querySelectorAll('#selg-tbody tr[data-id]').length, 4,
    'el filtro de estado deja solo los contratados');
  selEstado.value = '';
  selEstado.dispatchEvent(new win.Event('change'));
  await new Promise(function (r) { setTimeout(r, 20); });

  // El tablero (6 columnas) y la columna de cada uno.
  comp._cambiarLente('tablero');
  await new Promise(function (r) { setTimeout(r, 20); });
  const cols = win.document.querySelectorAll('#selg-board .selg-col');
  eq(cols.length, 6, 'el tablero tiene 6 columnas');
  eq(win.document.querySelectorAll('#selg-board .selg-col[data-selg-col="5"] .selg-tarjeta').length, 4,
    'el tablero pone 4 aspirantes en la columna 5 (Exámenes médicos)');
  chk(win.document.getElementById('selg-panel-tablero').hidden === false,
    'al cambiar al tablero se muestra el panel del tablero');
  chk(win.document.getElementById('selg-panel-tabla').hidden === true,
    'al cambiar al tablero se oculta el panel de la tabla (si no, la tabla tapa al tablero)');

  // El arrastre del tablero (cap. 6.5): arrastrar a la columna siguiente
  // registra el avance de la etapa que la tarjeta DEJA (la etapa actual es
  // la primera NO realizada del cap. 4.6, asi que marcar la etapa destino
  // no moveria la tarjeta). Pregunta antes y las advertencias del cap. 7.2
  // salen en esa confirmacion previa.
  const tarjetaCol3 = win.document.querySelector('#selg-board .selg-col[data-selg-col="3"] .selg-tarjeta');
  const col4 = win.document.querySelector('#selg-board .selg-col[data-selg-col="4"]');
  chk(!!tarjetaCol3 && !!col4, 'el tablero tiene una tarjeta en la columna 3');
  const nombreArrastrado = tarjetaCol3
    ? (tarjetaCol3.querySelector('.selg-tarjeta__n') || {}).textContent : '';
  if (tarjetaCol3 && col4) {
    tarjetaCol3.dispatchEvent(new win.Event('dragstart', { bubbles: true }));
    col4.dispatchEvent(new win.Event('drop', { bubbles: true, cancelable: true }));
  }
  await new Promise(function (r) { setTimeout(r, 20); });
  const dlg = win.document.getElementById('selg-confirm-backdrop');
  chk(!!dlg, 'el arrastre pide confirmacion antes de registrar el avance');
  chk(!!dlg && dlg.textContent.indexOf('Pruebas') >= 0,
    'la confirmacion nombra la etapa que se registra (la que la tarjeta deja)');
  if (dlg) dlg.querySelector('[data-action="yes"]').click();
  await new Promise(function (r) { setTimeout(r, 90); });
  const enCol4 = Array.prototype.map.call(
    win.document.querySelectorAll('#selg-board .selg-col[data-selg-col="4"] .selg-tarjeta__n'),
    function (x) { return x.textContent; });
  chk(enCol4.indexOf(nombreArrastrado) >= 0,
    'la tarjeta arrastrada queda en la columna de destino');

  // El expediente.
  comp._cambiarLente('tabla');
  await new Promise(function (r) { setTimeout(r, 20); });
  const primeraFila = win.document.querySelector('#selg-tbody tr[data-id]');
  primeraFila.dispatchEvent(new win.Event('click', { bubbles: true }));
  await new Promise(function (r) { setTimeout(r, 60); });
  const expPanel = win.document.getElementById('selg-exp');
  chk(!expPanel.hidden, 'el clic en la fila abre el expediente');
  chk(win.document.querySelectorAll('#selg-exp .selg-ml-row').length === 6,
    'el expediente trae la lista maestra de los aspirantes');
  chk(expPanel.textContent.indexOf('C.C. ') >= 0, 'el expediente trae los chips de contacto');
  chk(expPanel.innerHTML.indexOf('wa.me/57') >= 0, 'el WhatsApp del expediente usa wa.me/57');
  chk(expPanel.textContent.indexOf('Contratación y firma electrónica') >= 0,
    'QA-06 · el último ítem de la línea de tiempo es el de contratación pendiente');
  chk(expPanel.textContent.indexOf('Ingreso del aspirante') >= 0,
    'QA-06 · la línea de tiempo trae el evento de alta');

  try {
    const ev = new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    win.document.dispatchEvent(ev);
    await new Promise(function (r) { setTimeout(r, 20); });
    chk(win.document.getElementById('selg-exp').hidden, 'QA-14 · la tecla Esc cierra el expediente');
  } catch (e) {
    chk(false, 'QA-14 · la tecla Esc cierra el expediente', e.message);
  }

  dom.window.close();

  return {
    total: checks.length,
    checks: checks,
    rojos: checks.filter(function (c) { return !c.c; })
      .map(function (c) { return c.n + (c.e ? '  [' + c.e + ']' : ''); })
  };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS (el test tiene que caerse)
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
  {
    nombre: 'el buscador deja de filtrar',
    muta: function (A) {
      A.sel = mutar(A.sel, 'self.filtros.busqueda = buscar.value;', 'self.filtros.busqueda = "";');
    }
  },
  {
    nombre: 'el WhatsApp pierde el prefijo de Colombia',
    muta: function (A) {
      A.sel = mutar(A.sel, "return 'https://wa.me/57' + num;", "return 'https://wa.me/' + num;");
    }
  },
  {
    nombre: 'el badge del apto deja de decir CONTRATADO',
    muta: function (A) {
      A.sel = mutar(A.sel, 'selg-badge selg-badge--green">CONTRATADO</span>',
        'selg-badge selg-badge--green">contratado</span>');
    }
  },
  {
    nombre: 'la etiqueta de la etapa actual se borra',
    muta: function (A) {
      A.sel = mutar(A.sel, "this._escHtml(a.etiquetaActual || '')", "this._escHtml('')");
    }
  },
  {
    nombre: 'el guion largo de los campos sin dato se cambia',
    muta: function (A) {
      A.sel = mutar(A.sel, "'<span class=\"selg-vacio\">—</span>'",
        "'<span class=\"selg-vacio\">N/D</span>'");
    }
  },
  {
    nombre: 'la columna del tablero se corre',
    muta: function (A) {
      A.sel = mutar(A.sel, "      case 'examenes': return 5;", "      case 'examenes': return 3;");
    }
  },
  {
    nombre: 'el estado derivado del apto (puntaje) se declara realizado',
    muta: function (A) {
      A.bridge = mutar(A.bridge,
        "  if (aptoEstado === 'puntaje') return 'en_curso';",
        "  if (aptoEstado === 'puntaje') return 'realizado';");
    }
  },
  {
    nombre: 'el importador deja de deduplicar por cédula',
    muta: function (A) {
      A.bridge = mutar(A.bridge,
        "      var existente = db.prepare(\n        'SELECT * FROM sel_aspirantes WHERE empresa_id = ? AND cedula = ? LIMIT 1'\n      ).get(empresa.id, d.cedula);",
        "      var existente = null;");
    }
  },
  {
    nombre: 'el exportador pierde el BOM',
    muta: function (A) {
      A.bridge = mutar(A.bridge, "var contenido = '\\ufeff' + lineas.join('\\r\\n') + '\\r\\n';",
        "var contenido = lineas.join('\\r\\n') + '\\r\\n';");
    }
  },
  {
    nombre: 'el exportador cambia el separador',
    muta: function (A) {
      A.bridge = mutar(A.bridge, "var lineas = [CSV_ENCABEZADO.join(';')];",
        "var lineas = [CSV_ENCABEZADO.join(',')];");
    }
  },
  {
    nombre: 'la etapa memo deja de quedar realizada en el import',
    muta: function (A) {
      A.bridge = mutar(A.bridge,
        "  etapas.memo = {\n    estado: 'realizado',",
        "  etapas.memo = {\n    estado: 'pendiente',");
    }
  },
  {
    nombre: 'el evento de contacto no se crea',
    muta: function (A) {
      A.bridge = mutar(A.bridge,
        "      if (d.etapas.contacto.estado === 'realizado') {",
        "      if (false) {");
    }
  },
  {
    nombre: 'el aviso de exámenes sin APTO desaparece',
    muta: function (A) {
      A.bridge = mutar(A.bridge,
        "  if (etapa === 'examenes' &&\n      (estado === 'realizado' || estado === 'en_curso') &&\n      a.aptoEstado !== 'contratado') {",
        "  if (false) {");
    }
  },
  {
    nombre: 'el arrastre registra la etapa destino (y la tarjeta no se mueve)',
    muta: function (A) {
      A.sel = mutar(A.sel,
        "        self._avanzar(id, origen, 'realizado', self._hoyIso(), null, null);",
        "        self._avanzar(id, etapaDestino, 'realizado', self._hoyIso(), null, null);");
    }
  },
  {
    nombre: 'la tabla tapa al tablero (la lente no se ve)',
    muta: function (A) {
      A.sel = mutar(A.sel,
        "    if (panel) panel.hidden = total === 0 || this.lente !== 'tabla';",
        "    if (panel) panel.hidden = total === 0;");
    }
  }
];

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

(async function () {
  console.log('═══ 📦1152 · ST-09 · Seguimiento de Selección · test propio ═══\n');

  SQL = await initSqlJs();

  const ORIGINAL = {
    sel: fs.readFileSync(RUTA_VISTA, 'utf8'),
    html: fs.readFileSync(RUTA_HTML, 'utf8'),
    bridge: fs.readFileSync(RUTA_BRIDGE, 'utf8'),
    bridgePath: RUTA_BRIDGE
  };

  console.log('── 1 · los checks con el código real ─────────────────────────────');
  const res = await correr(ORIGINAL);
  if (res.rojos.length) {
    console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el código real:');
    res.rojos.forEach(function (r) { console.log('   [FAIL] ' + r); });
    process.exit(1);
  }
  console.log('   ' + res.total + '/' + res.total + ' checks OK');

  console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
  let mudas = 0;
  for (const m of MORDIDAS) {
    const A = Object.assign({}, ORIGINAL);
    let r;
    try {
      m.muta(A);
      if (A.bridge !== ORIGINAL.bridge) {
        // El bridge mutado se carga desde un archivo propio (require cache).
        const tmp = path.join(os.tmpdir(), 'ka-1152-bridge-mut-' + Math.random().toString(36).slice(2) + '.js');
        fs.writeFileSync(tmp, A.bridge, 'utf8');
        A.bridgePath = tmp;
      }
      r = await correr(A);
    } catch (e) {
      console.log('   [OK  ] ' + m.nombre + ' → el código revienta (' + String(e.message).slice(0, 60) + ')');
      mudas++;
      continue;
    }
    if (r.rojos.length > 0) {
      console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
      mudas++;
    } else {
      console.log('   [FALLA] ' + m.nombre + ' → el test NO se cayó: la mordida no muerde');
    }
  }

  console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
  console.log('   ' + res.total + '/' + res.total + ' checks | ' + MORDIDAS.length +
    ' mordidas | ' + mudas + ' muerden');
  if (mudas < MORDIDAS.length) {
    console.log('\n❌ hay mordidas que no muerden: el test no está probando lo que dice');
    process.exit(1);
  }
  console.log('\n✅ El seguimiento de selección quedó completo (ST-09, Fases 1 a 3):');
  console.log('   · el importador reproduce el Apéndice A y el expediente el Apéndice B');
  console.log('   · los KPIs del cap. 7.3 dan 7 / 2 / 4 / 4 con el fixture');
  console.log('   · el exportador devuelve el CSV con BOM y las 11 cabeceras literales');
  console.log('   · la tabla, el tablero de 6 columnas y el expediente funcionan');
  process.exit(0);
})().catch(function (e) {
  console.error('\n❌ el test reventó:', e && e.stack ? e.stack : e);
  process.exit(1);
});
