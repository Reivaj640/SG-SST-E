// main/test-gestion-humana-seguimiento-seleccion.js
// 📦1152 · ST-09 · Test propio del Seguimiento de procesos de selección.
//
// Qué prueba:
//   · El modelo de datos y los 10 canales IPC (9 de ST-09 + restaurarAspirante).
//   · El importador con el CSV literal del Apéndice A (cap. 8).
//   · El expediente de MARRIAGA con el JSON del Apéndice B (cap. 2.4).
//   · Los KPIs del cap. 7.3 con el fixture (7 / 2 / 4 / 4).
//   · El exportador con las 11 cabeceras literales del cap. 7.7.
//   · La vista (tabla, tablero, expediente, filtros) en jsdom.
//   · El expediente y los modales por encima del header de la app (📦1155).
//   · Las 4 cards del KPI strip pintadas con el renderer compartido (📦1156).
//   · Los desplegables propios del toolbar y de los modales, con calendario propio (📦1157).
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
const RUTA_CSS = path.join(__dirname, '..', 'modules', 'gestion-humana', 'seleccion', 'index.css');
const RUTA_HELPER = path.join(__dirname, '..', 'modules', 'gestion-humana', 'shared', 'kpi-cards.js');
const RUTA_APP_INDEX = path.join(__dirname, '..', 'index.html');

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
  // 📦1210 · Las 6 etapas del flujo: el paso 2 es la entrevista (la etapa
  // "contacto" ya no existe). El APTO CONTRATADO NO cierra el proceso: este
  // candidato tiene un examen AGENDADO (01-12) y la firma pendiente.
  etapas: {
    memo: { estado: 'realizado', fecha: '2026-11-23', resultado: null, nota: 'Alta desde import' },
    entrevista: { estado: 'realizado', fecha: '2026-11-23', resultado: 'REALIZADO', nota: 'Fecha provisional del import' },
    pruebas: { estado: 'realizado', fecha: '2026-11-23', resultado: 'REALIZADO', nota: 'Fecha provisional del import' },
    apto: { estado: 'realizado', fecha: '2026-11-23', resultado: 'CONTRATADO', nota: 'Fecha provisional del import' },
    examenes: { estado: 'programado', fecha: '2026-12-01', resultado: 'EXA-01-12', nota: null },
    contratacion: { estado: 'pendiente', fecha: null, resultado: null, nota: null }
  }
};

// La etapa actual de cada uno (cap. 4.6 y tabla 8.5).
// 📦1210 · Los 4 contratados tienen un examen AGENDADO: el proceso sigue
// (falta coordinar el examen y la firma), asi que su etapa actual es
// "examenes" y NO "contratacion".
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

  // 📦1153 · La migracion sobre una tabla que YA existe (el upgrade en caliente de
  // la base real): CREATE TABLE IF NOT EXISTS no agrega columnas, lo hacen los
  // ALTER de MIGRATIONS_SQL.
  const dbVieja = new SQL.Database();
  dbVieja.exec(
    'CREATE TABLE sel_aspirantes (id TEXT PRIMARY KEY, empresa_id TEXT NOT NULL,' +
    ' nombre TEXT NOT NULL, cedula TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);'
  );
  MIGRATIONS_SQL.forEach(function (sql) {
    try { dbVieja.exec(sql); } catch (e) { /* idempotente */ }
  });
  const colsVieja = dbVieja.exec('PRAGMA table_info(sel_aspirantes)')[0].values
    .map(function (v) { return v[1]; });
  chk(colsVieja.indexOf('eliminado_en') >= 0 && colsVieja.indexOf('eliminado_por') >= 0 &&
    colsVieja.indexOf('motivo_baja') >= 0,
    '📦1153 · la migración agrega las 3 columnas a una tabla que ya existe',
    colsVieja.join(','));
  dbVieja.close();

  // El bridge bajo prueba (puede estar mutado por una mordida).
  const mod = require(A.bridgePath || RUTA_BRIDGE);
  const handlers = {};
  const ipcMain = {
    handle: function (canal, fn) { handlers[canal] = fn; }
  };
  mod.registerSeleccionSeguimientoHandlers.init(ipcMain);
  // 📦1153 · La sesion de mentira: el token 'tok-prueba' devuelve un usuario con
  // nombre; cualquier otro token se rechaza (el registro queda SIN autor).
  mod.registerSeleccionSeguimientoHandlers(
    { getPath: function () { return os.tmpdir(); } },
    {
      getDb: function () { return db; },
      validateSession: function (token) {
        return token === 'tok-prueba'
          ? { ok: true, user: { id: 7, full_name: 'Javier Robles', email: 'jrf@kair.local' } }
          : { ok: false, error: { code: 'INVALID_SESSION' } };
      }
    }
  );

  const invoke = function (canal, payload) { return handlers[canal]({}, payload || {}); };

  // ── 2 · los 9 canales (cap. 5) ───────────────────────────────────────
  const canales = [
    'getSeleccionSeguimiento', 'createAspirante', 'updateAspirante', 'deleteAspirante',
    'restaurarAspirante',
    'registrarAvance', 'setProximoContacto', 'agregarObservacion',
    'importarSeleccionCSV', 'exportarSeleccionCSV',
    // 📦1174 · la prueba psicotécnica y el cierre del proceso
    'guardarPruebaPsico', 'marcarNoContinua', 'reabrirProceso',
    // 📦1174 · el canal que lee el informe en PDF
    'leerPruebaPsicoPdf',
    // 📦1175 · los parámetros de aceptación (globales por empresa, versionados)
    'leerPerfilAceptacion', 'guardarPerfilAceptacion',
    // 📦 1206 · el canal que convierte un Excel al texto CSV
    'leerExcelComoCsv'
  ];
  canales.forEach(function (c) {
    chk(typeof handlers[c] === 'function', 'el canal ' + c + ' está registrado');
  });
  // 📦1220 · El canal de la lectura del examen medico suma uno: 18.
  chk(Object.keys(handlers).length === 18,
    'el bridge registra exactamente 18 canales (10 + los 4 de 📦1174 + los 2 de 📦1175 + el de 📦1206 + el de 📦1220)',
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
      ['apto', 'contratacion', 'entrevista', 'examenes', 'memo', 'pruebas'],
      '📦1210 · las 6 claves de las etapas');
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
  eq(eventos.length, 5, '📦1210 · MARRIAGA tiene 5 eventos del import');
  eq(eventos.map(function (e) { return e.etapa || e.tipo; }).sort(),
    ['alta', 'apto', 'entrevista', 'examenes', 'pruebas'],
    '📦1210 · los 5 eventos son alta, entrevista, pruebas, apto y examenes');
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

  // ── 13 · 📦1153 · la BAJA LOGICA (QA-12 invertido: ya NO se borra) ─────
  const sinMotivo = invoke('deleteAspirante', { id: sanguino.id });
  chk(sinMotivo.success === false, '📦1153 · la baja sin motivo se rechaza');
  eq(sinMotivo.error.extra.errores.motivo, 'El motivo de la baja es obligatorio.',
    '📦1153 · el mensaje exacto del motivo obligatorio');
  const otroSinDetalle = invoke('deleteAspirante', { id: sanguino.id, motivo: 'Otro' });
  chk(otroSinDetalle.success === false, '📦1153 · "Otro" sin detalle se rechaza');
  eq(otroSinDetalle.error.extra.errores.detalle, 'Escribe el motivo de la baja.',
    '📦1153 · el mensaje exacto del detalle obligatorio');
  chk(db.prepare('SELECT eliminado_en FROM sel_aspirantes WHERE id = ?').get(sanguino.id).eliminado_en == null,
    '📦1153 · los rechazos NO dejan la fila marcada');

  const del = invoke('deleteAspirante', {
    id: sanguino.id, motivo: 'No superó las pruebas',
    detalle: 'Se fue a otra ciudad', token: 'tok-prueba'
  });
  chk(del.success === true, '📦1153 · la baja con motivo responde ok');
  eq(del.data.motivoBaja, 'No superó las pruebas: Se fue a otra ciudad',
    '📦1153 · el motivo guardado es motivo + detalle');
  eq(del.data.eliminadoPor, 'Javier Robles', '📦1153 · el autor sale de la sesión');
  // QA-12 invertido: la fila y sus eventos SIGUEN en la base.
  eq(db.prepare('SELECT COUNT(*) AS n FROM sel_aspirantes WHERE id = ?').get(sanguino.id).n, 1,
    'QA-12 invertido · la fila NO se borra');
  chk(db.prepare('SELECT COUNT(*) AS n FROM sel_eventos WHERE aspirante_id = ?').get(sanguino.id).n >= 2,
    'QA-12 invertido · los eventos NO se borran en cascada');
  eq(db.prepare('SELECT COUNT(*) AS n FROM sel_eventos WHERE aspirante_id = ? AND tipo = ?').get(sanguino.id, 'baja').n, 1,
    '📦1153 · la baja deja su evento en la línea de tiempo');
  const filaBaja = db.prepare('SELECT eliminado_en, eliminado_por, motivo_baja FROM sel_aspirantes WHERE id = ?').get(sanguino.id);
  chk(!!filaBaja.eliminado_en, '📦1153 · la fila queda con eliminado_en');
  eq(filaBaja.eliminado_por, 'Javier Robles', '📦1153 · la fila queda con el autor');
  eq(filaBaja.motivo_baja, 'No superó las pruebas: Se fue a otra ciudad',
    '📦1153 · la fila queda con el motivo');

  const trasBaja = invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus' });
  eq(trasBaja.data.aspirantes.length, 6, '📦1153 · el listado activo ya no trae al dado de baja');
  eq(trasBaja.data.bajas.length, 1, '📦1153 · el listado de bajas trae 1');
  eq(trasBaja.data.bajas[0].id, sanguino.id, '📦1153 · la baja es la de SANGUINO');
  chk(trasBaja.data.bajas[0].baja === true, '📦1153 · la baja viene marcada');
  eq(trasBaja.data.kpis.aspirantesMes, 6, '📦1153 · el KPI no cuenta al dado de baja');
  chk(Array.isArray(trasBaja.data.motivosBaja) && trasBaja.data.motivosBaja.indexOf('Otro') >= 0,
    '📦1153 · la vista recibe la lista de motivos');

  const expBaja = invoke('exportarSeleccionCSV', {
    empresaId: 'Aseplus', periodo: '2026-11',
    filtros: { busqueda: '', cargo: '', estado: '', columna: 'fechaInicio', direccion: 'desc' }
  });
  eq(expBaja.data.filas, 6, '📦1153 · el export no incluye al dado de baja');
  chk(fs.readFileSync(expBaja.data.ruta, 'utf8').indexOf('SANGUINO') < 0,
    '📦1153 · el CSV exportado no trae la fila del dado de baja');

  const avBaja = invoke('registrarAvance', {
    id: sanguino.id, etapa: 'pruebas', estado: 'realizado', fecha: '2026-12-05'
  });
  chk(avBaja.success === false, '📦1153 · un dado de baja no admite avance');
  eq(avBaja.error.code, 'BAJA', '📦1153 · el código de error de la baja es BAJA');
  const obsBaja = invoke('agregarObservacion', { id: sanguino.id, texto: 'otra cosa' });
  chk(obsBaja.success === false, '📦1153 · un dado de baja no admite observación');
  const yaBaja = invoke('deleteAspirante', { id: sanguino.id, motivo: 'Otro', detalle: 'otra vez' });
  chk(yaBaja.success === false && yaBaja.error.code === 'YA_BAJA',
    '📦1153 · no se da de baja dos veces');

  const reBaja = invoke('importarSeleccionCSV', { empresaId: 'Aseplus', csv: CSV_APENDICE_A });
  eq(reBaja.data.creados, 0, '📦1153 · la reimportación no crea nada');
  eq(reBaja.data.actualizados, 6, '📦1153 · la reimportación actualiza solo los 6 activos');
  eq(reBaja.data.omitidos, 1, '📦1153 · la reimportación omite la cédula dada de baja');
  const preBaja = invoke('importarSeleccionCSV', {
    empresaId: 'Aseplus', csv: CSV_APENDICE_A, previsualizar: true
  });
  chk(preBaja.data.advertencias.some(function (w) { return w.omite === true; }),
    '📦1153 · la previsualización avisa de la cédula dada de baja');
  chk(invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus' }).data.bajas.length === 1,
    '📦1153 · el import NO resucita al dado de baja');

  const altaBaja = invoke('createAspirante', {
    empresaId: 'Aseplus', nombre: 'REINGRESO SANGUINO', cedula: '1140888283',
    celular: '3001234567', correo: 'x@correo.com', cargo: 'ANALISTA', fechaInicio: '2026-11-23'
  });
  chk(altaBaja.success === false, '📦1153 · no se da de alta la cédula de un baja');
  chk(altaBaja.error.extra.errores.cedula.indexOf('dada de baja') >= 0,
    '📦1153 · el mensaje explica que la cédula está dada de baja',
    altaBaja.error.extra.errores.cedula);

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
    selRestaurarAspirante: function (p) { return invoke('restaurarAspirante', p); },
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
  // 📦1156 · La vista pinta sus KPIs con el renderer compartido del módulo: en
  // la app real lo carga el index.html, aquí se inyecta antes de la vista.
  win.eval(A.helper);
  win.eval(A.sel);

  const raiz = win.document.getElementById('raiz');
  const comp = new win.SeleccionComponent(raiz, 'Aseplus', 'Selección y Contratación', 'Selección', function () {});
  await comp.render();
  await new Promise(function (r) { setTimeout(r, 30); });

  chk(!!win.document.getElementById('selg-kpis'), 'la vista pinta el KPI strip');
  chk(!!win.document.getElementById('selg-toolbar'), 'la vista pinta la toolbar');
  chk(!!win.document.getElementById('selg-tbody'), 'la vista pinta la tabla');
  chk(!!win.document.getElementById('selg-board'), 'la vista pinta el tablero');
  chk(!win.document.getElementById('selg-exp'), '📦1155 · el expediente no se monta hasta que se abre');

  const filas = win.document.querySelectorAll('#selg-tbody tr[data-id]');
  eq(filas.length, 6, 'la tabla muestra las 6 filas que quedan tras el borrado de QA-12');

  const htmlTabla = win.document.getElementById('selg-tbody').innerHTML;
  chk(htmlTabla.indexOf('wa.me/57') >= 0, 'el WhatsApp de la fila usa wa.me/57');
  chk(htmlTabla.indexOf('COLABORADOR CRU 48') >= 0, 'la columna Cargo trae el chip del texto de la hoja');
  chk(htmlTabla.indexOf('CONTRATADO') >= 0, 'la columna Apto trae el badge CONTRATADO');
  chk(htmlTabla.indexOf('30-11') >= 0, 'la columna Estado trae el chip dd-mm');
  chk(htmlTabla.indexOf('EXA-01-12') >= 0, 'la columna Observación trae el chip de la etiqueta');
  chk(htmlTabla.indexOf('>—<') >= 0, 'los campos sin dato muestran el guion largo em-dash');
  chk(htmlTabla.indexOf('selg-dots__l">Paso 3 de 6 · Pruebas') >= 0,
    'la columna Avance trae la etiqueta de la etapa actual (Paso 3 de 6 · Pruebas)');
  chk(htmlTabla.indexOf('selg-dots__l">Paso 5 de 6 · Exámenes') >= 0,
    'la columna Avance trae la etiqueta de la etapa actual (Paso 5 de 6 · Exámenes)');
  chk(htmlTabla.indexOf('23/11/2026') >= 0, 'la columna Inicio muestra la fecha en dd/mm/yyyy');
  chk(htmlTabla.indexOf('data-selg-accion="menu"') >= 0, 'la columna Acciones trae el menú de 3 puntos');

  // 📦1153 · El menú tiene que ABRIRSE. El botón existe en el HTML aunque el
  // clic le pase el id equivocado: solo el DOM montado lo delata.
  const btnMenu = win.document.querySelector('#selg-tbody tr[data-id] [data-selg-accion="menu"]');
  chk(!!btnMenu, 'la fila trae el botón de acciones');
  if (btnMenu) btnMenu.click();
  await new Promise(function (r) { setTimeout(r, 30); });
  const menuAbierto = win.document.querySelector('.selg-menu');
  chk(!!menuAbierto, '📦1153 · el menú de 3 puntos se abre');
  comp._cerrarMenu();
  // 📦1212 · "Resultado de pruebas" solo se ofrece en la etapa Pruebas. Se
  // comprueba en una fila de esa etapa y en una de otra (p. ej. Exámenes).
  const activoPruebas = comp.aspirantes.filter(function (a) {
    return !a.baja && !a.noContinua && a.etapaActual === 'pruebas';
  })[0];
  const activoOtraEtapa = comp.aspirantes.filter(function (a) {
    return !a.baja && !a.noContinua && a.etapaActual !== 'pruebas';
  })[0];
  chk(!!activoPruebas && !!activoOtraEtapa,
    '📦1212 · el fixture trae un activo en Pruebas y otro en otra etapa');
  const btnOtra = activoOtraEtapa
    ? win.document.querySelector('#selg-tbody tr[data-id="' + activoOtraEtapa.id + '"] [data-selg-accion="menu"]')
    : null;
  if (btnOtra) btnOtra.click();
  await new Promise(function (r) { setTimeout(r, 30); });
  const menuOtra = win.document.querySelector('.selg-menu');
  chk(!!menuOtra && menuOtra.querySelectorAll('[data-menu]').length === 5 &&
    !menuOtra.querySelector('[data-menu="prueba"]'),
    '📦1212 · el menú de una fila fuera de Pruebas trae 5 acciones y sin "Resultado de pruebas"',
    menuOtra ? menuOtra.textContent : 'sin menú');
  comp._cerrarMenu();
  const btnPruebas = activoPruebas
    ? win.document.querySelector('#selg-tbody tr[data-id="' + activoPruebas.id + '"] [data-selg-accion="menu"]')
    : null;
  if (btnPruebas) btnPruebas.click();
  await new Promise(function (r) { setTimeout(r, 30); });
  const menuPruebas = win.document.querySelector('.selg-menu');
  chk(!!menuPruebas && menuPruebas.querySelectorAll('[data-menu]').length === 6,
    '📦1153 + 📦1174 + 📦1212 · el menú del activo en Pruebas trae sus 6 acciones',
    menuPruebas ? menuPruebas.querySelectorAll('[data-menu]').length : 0);
  chk(!!menuPruebas && !!menuPruebas.querySelector('[data-menu="prueba"]'),
    '📦1174 + 📦1212 · el menú del activo en Pruebas trae "Resultado de pruebas"');
  chk(!!menuPruebas && !!menuPruebas.querySelector('[data-menu="nocontinua"]'),
    '📦1174 · el menú del activo trae "No continúa"');
  chk(!!menuPruebas && (menuPruebas.querySelector('[data-menu="eliminar"]') || {}).textContent === 'Dar de baja',
    '📦1153 · la acción se llama "Dar de baja", no "Eliminar"');
  comp._cerrarMenu();
  chk(htmlTabla.indexOf('tel:3216480746') >= 0, 'el celular es una acción tel:');
  const thInicio = win.document.querySelector('th[data-selg-sort="fechaInicio"]');
  chk(thInicio && thInicio.getAttribute('aria-sort') === 'descending',
    'el encabezado de Inicio queda marcado como descendente por defecto');

  const kpiTexto = win.document.getElementById('selg-kpis').textContent;
  chk(kpiTexto.indexOf('Aspirantes del mes') >= 0, 'el KPI strip trae Aspirantes del mes');
  chk(kpiTexto.indexOf('Pruebas pendientes') >= 0, 'el KPI strip trae Pruebas pendientes');
  chk(kpiTexto.indexOf('Contratados') >= 0, 'el KPI strip trae Contratados');

  // 📦1156 · Las 4 tarjetas del cap. 6.2 se pintan con el RENDERER COMPARTIDO
  // del módulo: la misma estructura de las cards del Dashboard.
  const tiraKpi = win.document.getElementById('selg-kpis');
  eq(tiraKpi.querySelectorAll('article.gh-metric').length, 4,
    '📦1156 · la tira trae las 4 cards del módulo');
  chk(tiraKpi.classList.contains('gh-cards'),
    '📦1156 · la tira usa el grid compartido del módulo');
  eq(tiraKpi.querySelectorAll('.gh-metric__foot').length, 4,
    '📦1156 · cada card trae su pie (el botón)');
  eq(tiraKpi.querySelectorAll('svg.gh-metric__spark__svg').length, 4,
    '📦1156 · cada card trae su curva');
  eq(win.document.querySelectorAll('.selg-kpi').length, 0,
    '📦1156 · no queda ninguna card vieja');
  chk(A.css.indexOf('.selg-kpi {') < 0 && A.css.indexOf('.selg-kpi__') < 0,
    '📦1156 · el CSS de la vista ya no declara la anatomía vieja');

  // El pie es el que filtra: la tarjeta ya no es botón.
  const filasAntes = win.document.querySelectorAll('#selg-tbody tr[data-id]').length;
  const pieAsp = tiraKpi.querySelector('[data-gh-foot="aspirantes"]');
  chk(!!pieAsp, '📦1156 · la card de aspirantes trae su pie');
  if (pieAsp) pieAsp.click();
  await new Promise(function (r) { setTimeout(r, 20); });
  eq(win.document.querySelectorAll('#selg-tbody tr[data-id]').length, filasAntes,
    '📦1156 · el pie de "Aspirantes" no filtra (solo baja a la tabla)');

  const piePruebas = win.document.querySelector('#selg-kpis [data-gh-foot="pruebas"]');
  chk(!!piePruebas, '📦1156 · la card de pruebas trae su pie');
  if (piePruebas) piePruebas.click();
  await new Promise(function (r) { setTimeout(r, 20); });
  eq(comp.filtros.pruebas, true, '📦1156 · el pie aplica el filtro de pruebas');
  const filasFiltro = win.document.querySelectorAll('#selg-tbody tr[data-id]').length;
  chk(filasFiltro === comp._visibles().length && filasFiltro < filasAntes,
    '📦1156 · la tabla queda filtrada por el pie',
    filasFiltro + ' de ' + filasAntes);
  chk(win.document.querySelector('#selg-kpis [data-gh-foot="pruebas"]').textContent.indexOf('Quitar') >= 0,
    '📦1156 · el pie pasa a "Quitar el filtro"');

  const piePruebas2 = win.document.querySelector('#selg-kpis [data-gh-foot="pruebas"]');
  if (piePruebas2) piePruebas2.click();
  await new Promise(function (r) { setTimeout(r, 20); });
  eq(comp.filtros.pruebas, false, '📦1156 · el segundo clic quita el filtro');
  eq(win.document.querySelectorAll('#selg-tbody tr[data-id]').length, filasAntes,
    '📦1156 · la tabla vuelve a todas las filas');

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
  // (a) Desde una etapa que NO es Pruebas: el arrastre pregunta antes.
  const tarjetaCol4 = win.document.querySelector('#selg-board .selg-col[data-selg-col="4"] .selg-tarjeta');
  const col5 = win.document.querySelector('#selg-board .selg-col[data-selg-col="5"]');
  chk(!!tarjetaCol4 && !!col5, 'el tablero tiene una tarjeta en la columna 4');
  const nombreArrastrado = tarjetaCol4
    ? (tarjetaCol4.querySelector('.selg-tarjeta__n') || {}).textContent : '';
  if (tarjetaCol4 && col5) {
    tarjetaCol4.dispatchEvent(new win.Event('dragstart', { bubbles: true }));
    col5.dispatchEvent(new win.Event('drop', { bubbles: true, cancelable: true }));
  }
  await new Promise(function (r) { setTimeout(r, 20); });
  const dlg = win.document.getElementById('selg-confirm-backdrop');
  chk(!!dlg, 'el arrastre pide confirmacion antes de registrar el avance');
  chk(!!dlg && dlg.textContent.indexOf('Apto') >= 0,
    'la confirmacion nombra la etapa que se registra (la que la tarjeta deja)');
  if (dlg) dlg.querySelector('[data-action="yes"]').click();
  await new Promise(function (r) { setTimeout(r, 90); });
  const enCol5 = Array.prototype.map.call(
    win.document.querySelectorAll('#selg-board .selg-col[data-selg-col="5"] .selg-tarjeta__n'),
    function (x) { return x.textContent; });
  chk(enCol5.indexOf(nombreArrastrado) >= 0,
    'la tarjeta arrastrada queda en la columna de destino');

  // (b) 📦1217 · Arrastrar desde PRUEBAS no avanza a ciegas: abre el modal
  // para registrar el resultado de la prueba, que es lo que permite cerrar
  // la etapa. Sin resultado, el modal no deja guardar.
  const tarjetaCol3 = win.document.querySelector('#selg-board .selg-col[data-selg-col="3"] .selg-tarjeta');
  const col4 = win.document.querySelector('#selg-board .selg-col[data-selg-col="4"]');
  chk(!!tarjetaCol3 && !!col4, 'el tablero tiene una tarjeta en la columna 3');
  const nombrePruebas = tarjetaCol3
    ? (tarjetaCol3.querySelector('.selg-tarjeta__n') || {}).textContent : '';
  if (tarjetaCol3 && col4) {
    tarjetaCol3.dispatchEvent(new win.Event('dragstart', { bubbles: true }));
    col4.dispatchEvent(new win.Event('drop', { bubbles: true, cancelable: true }));
  }
  await new Promise(function (r) { setTimeout(r, 30); });
  const modalAvance = win.document.getElementById('selg-backdrop');
  chk(!!modalAvance, '📦1217 · el arrastre desde Pruebas abre el modal de avance');
  chk(!win.document.getElementById('selg-confirm-backdrop'),
    '📦1217 · desde Pruebas no sale la confirmacion: el modal pide el resultado');
  chk(!!modalAvance && modalAvance.textContent.indexOf('Resultado de la prueba (obligatorio)') >= 0,
    '📦1217 · el modal pide el resultado de la prueba');
  const inputRes = modalAvance ? modalAvance.querySelector('#selg-av-resultado') : null;
  const btnAvance = modalAvance ? modalAvance.querySelector('[data-action="save"]') : null;
  if (btnAvance) btnAvance.click();
  await new Promise(function (r) { setTimeout(r, 30); });
  chk(!!win.document.getElementById('selg-backdrop'),
    '📦1217 · sin resultado el modal no se cierra');
  const avisoRes = win.document.querySelector('#selg-aviso');
  chk(!!avisoRes && avisoRes.textContent.indexOf('resultado de la prueba') >= 0,
    '📦1217 · el modal avisa que falta el resultado de la prueba');
  const tarjetaPruebas = win.document.querySelector('#selg-board .selg-col[data-selg-col="3"] .selg-tarjeta__n');
  chk(!!tarjetaPruebas, '📦1217 · sin resultado la tarjeta sigue en la columna 3');
  if (inputRes) {
    inputRes.value = 'PASA';
    inputRes.dispatchEvent(new win.Event('input', { bubbles: true }));
  }
  const btnAvance2 = win.document.querySelector('[data-action="save"]');
  if (btnAvance2) btnAvance2.click();
  await new Promise(function (r) { setTimeout(r, 120); });
  // 📦1219 · Con el resultado registrado, la etapa "Apto por definir" se
  // EJECUTA sola: la tarjeta no queda esperando en la columna 4, va al
  // paso 5 (el apto quedo definido).
  const enCol4 = Array.prototype.map.call(
    win.document.querySelectorAll('#selg-board .selg-col[data-selg-col="4"] .selg-tarjeta__n'),
    function (x) { return x.textContent; });
  chk(enCol4.indexOf(nombrePruebas) < 0,
    '📦1219 · la tarjeta NO espera en la columna 4 (el apto no se define a mano)');
  const enCol5Auto = Array.prototype.map.call(
    win.document.querySelectorAll('#selg-board .selg-col[data-selg-col="5"] .selg-tarjeta__n'),
    function (x) { return x.textContent; });
  chk(enCol5Auto.indexOf(nombrePruebas) >= 0,
    '📦1219 · con el resultado registrado la tarjeta de Pruebas avanza al paso 5 (el apto se define solo)');

  // El expediente.
  comp._cambiarLente('tabla');
  await new Promise(function (r) { setTimeout(r, 20); });
  const primeraFila = win.document.querySelector('#selg-tbody tr[data-id]');
  primeraFila.dispatchEvent(new win.Event('click', { bubbles: true }));
  await new Promise(function (r) { setTimeout(r, 60); });
  const expPanel = win.document.getElementById('selg-exp');
  chk(!expPanel.hidden, 'el clic en la fila abre el expediente');
  chk(expPanel.parentNode === win.document.body,
    '📦1155 · el expediente vive en document.body (por encima del header de la app)');
  chk(win.document.querySelectorAll('#selg-exp .selg-ml-row').length === 0,
    '📦1177 · el expediente NO lista a los demas aspirantes: es de uno solo');
  chk(win.document.querySelectorAll('#selg-exp .selg-det__n').length === 1,
    '📦1177 · el expediente muestra un solo Aspirante (el que se selecciono)');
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

  // ── 📦1153 · la vista en "Dados de baja" ────────────────────────────────
  const btnBajas = win.document.getElementById('selg-bajas');
  chk(!!btnBajas, 'la toolbar trae el botón de Dados de baja');
  chk(btnBajas.textContent.indexOf('(1)') >= 0, 'el botón cuenta las bajas', btnBajas.textContent);
  btnBajas.click();
  await new Promise(function (r) { setTimeout(r, 30); });
  eq(win.document.querySelectorAll('#selg-tbody tr[data-id]').length, 1,
    '📦1153 · en Dados de baja la tabla muestra la baja');
  const htmlBajas = win.document.getElementById('selg-tbody').innerHTML;
  chk(htmlBajas.indexOf('DADO DE BAJA') >= 0, '📦1153 · la fila de la baja trae su badge');
  chk(htmlBajas.indexOf('No superó las pruebas: Se fue a otra ciudad') >= 0,
    '📦1153 · la fila de la baja muestra el motivo');
  chk(htmlBajas.indexOf('Javier Robles') >= 0, '📦1153 · la fila de la baja muestra el autor');
  chk(win.document.getElementById('selg-exportar').disabled === true,
    '📦1153 · en bajas el export queda deshabilitado');
  chk(win.document.getElementById('selg-panel-tablero').hidden === true,
    '📦1153 · en bajas no hay tablero');
  btnBajas.click();
  await new Promise(function (r) { setTimeout(r, 30); });
  eq(win.document.querySelectorAll('#selg-tbody tr[data-id]').length, 6,
    '📦1153 · al volver a los activos la tabla muestra los 6');

  // El modal de baja: motivo obligatorio (sin guardar: el estado queda quieto).
  comp._modalBaja(comp.aspirantes[0]);
  await new Promise(function (r) { setTimeout(r, 20); });
  const modalBaja = win.document.getElementById('selg-backdrop');
  chk(!!modalBaja, '📦1153 · el modal de baja se abre');
  const selMotivo = win.document.getElementById('selg-baja-motivo');
  const btnGuardar = modalBaja.querySelector('[data-action="save"]');
  chk(btnGuardar.disabled === true, '📦1153 · sin motivo el botón queda deshabilitado');
  selMotivo.value = 'Retiro voluntario del candidato';
  selMotivo.dispatchEvent(new win.Event('change'));
  chk(btnGuardar.disabled === false, '📦1153 · con motivo el botón se habilita');
  eq(selMotivo.options.length, 8, '📦1153 · el select trae la opción vacía + los 7 motivos',
    selMotivo.options.length);
  chk(modalBaja.textContent.indexOf('autor') >= 0, '📦1153 · el modal habla del autor');
  // 📦1154 · Cancelar ya no cierra de una: pregunta antes de descartar.
  modalBaja.querySelector('[data-action="close"]').click();
  await new Promise(function (r) { setTimeout(r, 20); });
  chk(!!win.document.getElementById('selg-backdrop'), '📦1154 · Cancelar no cierra el modal sin permiso');
  const preguntaBaja = win.document.getElementById('selg-confirm-backdrop');
  chk(!!preguntaBaja, '📦1154 · Cancelar abre la pregunta de cierre');
  chk(!!preguntaBaja && (preguntaBaja.querySelector('[data-action="no"]') || {}).textContent === 'Seguir editando',
    '📦1154 · la pregunta ofrece "Seguir editando"');
  chk(!!preguntaBaja && (preguntaBaja.querySelector('[data-action="yes"]') || {}).textContent === 'Cerrar sin guardar',
    '📦1154 · la pregunta ofrece "Cerrar sin guardar"');
  if (preguntaBaja) preguntaBaja.querySelector('[data-action="yes"]').click();
  await new Promise(function (r) { setTimeout(r, 20); });
  chk(!win.document.getElementById('selg-backdrop'), '📦1154 · con permiso el modal se cierra');

  // ── 📦1153 · la restauración ───────────────────────────────────────────
  const sinBaja = invoke('restaurarAspirante', { id: marriaga.id });
  chk(sinBaja.success === false && sinBaja.error.code === 'NO_BAJA',
    '📦1153 · no se restaura a quien no está dado de baja');
  const rest = invoke('restaurarAspirante', { id: sanguino.id, token: 'tok-prueba' });
  chk(rest.success === true, '📦1153 · la restauración responde ok');
  const trasRest = invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus' });
  eq(trasRest.data.aspirantes.length, 7, '📦1153 · el restaurado vuelve al listado activo');
  eq(trasRest.data.bajas.length, 0, '📦1153 · ya no queda ninguna baja');
  const filaRest = db.prepare('SELECT eliminado_en, eliminado_por, motivo_baja FROM sel_aspirantes WHERE id = ?').get(sanguino.id);
  chk(filaRest.eliminado_en == null && filaRest.eliminado_por == null && filaRest.motivo_baja == null,
    '📦1153 · la restauración limpia el motivo, el autor y la fecha');
  eq(db.prepare('SELECT COUNT(*) AS n FROM sel_eventos WHERE aspirante_id = ? AND tipo = ?').get(sanguino.id, 'restauracion').n, 1,
    '📦1153 · la restauración deja su evento');
  chk(db.prepare('SELECT texto FROM sel_eventos WHERE aspirante_id = ? AND tipo = ?').get(sanguino.id, 'baja').texto
    .indexOf('Se fue a otra ciudad') >= 0,
    '📦1153 · el evento de baja conserva el motivo aunque la fila se limpie');
  await comp._cargar();
  chk(win.document.getElementById('selg-bajas').textContent.indexOf('(0)') >= 0,
    '📦1153 · tras restaurar el botón vuelve a (0)');

  // ── 📦1154 · ningún modal se cierra sin permiso ─────────────────────────
  comp._modalNuevo();
  await new Promise(function (r) { setTimeout(r, 20); });
  const modalNuevo = win.document.getElementById('selg-backdrop');
  chk(!!modalNuevo, '📦1154 · el modal de nuevo aspireante se abre');
  const campoNombre = win.document.getElementById('selg-nu-nombre');
  const cerrarPregunta = function (accion) {
    const p = win.document.getElementById('selg-confirm-backdrop');
    if (!p) return;
    const b = p.querySelector('[data-action="' + accion + '"]');
    if (b) b.click();
  };
  campoNombre.value = 'PRUEBA CIERRE';
  campoNombre.dispatchEvent(new win.Event('input', { bubbles: true }));

  // el clic por fuera (y el arrastre que termina afuera) ya no descarta
  modalNuevo.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  await new Promise(function (r) { setTimeout(r, 20); });
  chk(!!win.document.getElementById('selg-backdrop'), '📦1154 · el clic por fuera NO cierra el modal');
  chk(!!win.document.getElementById('selg-confirm-backdrop'), '📦1154 · el clic por fuera abre la pregunta');
  const campoTrasClic = win.document.getElementById('selg-nu-nombre');
  chk(!!campoTrasClic && campoTrasClic.value === 'PRUEBA CIERRE',
    '📦1154 · lo escrito sigue en el formulario');
  cerrarPregunta('no');
  await new Promise(function (r) { setTimeout(r, 20); });
  chk(!win.document.getElementById('selg-confirm-backdrop'), '📦1154 · "Seguir editando" cierra la pregunta');
  chk(!!win.document.getElementById('selg-backdrop'), '📦1154 · "Seguir editando" deja el modal abierto');

  // la X tambien pregunta
  modalNuevo.querySelector('.ct-modal__close').click();
  await new Promise(function (r) { setTimeout(r, 20); });
  chk(!!win.document.getElementById('selg-confirm-backdrop'), '📦1154 · la X abre la pregunta');
  chk(!!win.document.getElementById('selg-backdrop'), '📦1154 · la X no cierra el modal');
  cerrarPregunta('no');
  await new Promise(function (r) { setTimeout(r, 20); });

  // Esc con el modal abierto pregunta; Esc con la pregunta abierta la cierra
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await new Promise(function (r) { setTimeout(r, 20); });
  chk(!!win.document.getElementById('selg-confirm-backdrop'), '📦1154 · Esc con el modal abre la pregunta');
  chk(!!win.document.getElementById('selg-backdrop'), '📦1154 · Esc con el modal no lo cierra');
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await new Promise(function (r) { setTimeout(r, 20); });
  chk(!win.document.getElementById('selg-confirm-backdrop'), '📦1154 · Esc con la pregunta la cierra');
  chk(!!win.document.getElementById('selg-backdrop'), '📦1154 · Esc con la pregunta deja el modal abierto');

  // "Cerrar sin guardar" cierra de verdad
  modalNuevo.querySelector('[data-action="close"]').click();
  await new Promise(function (r) { setTimeout(r, 20); });
  cerrarPregunta('yes');
  await new Promise(function (r) { setTimeout(r, 20); });
  chk(!win.document.getElementById('selg-backdrop'), '📦1154 · "Cerrar sin guardar" cierra el modal');

  // Guardar cierra directo: no hay nada que descartar
  comp._modalNuevo();
  await new Promise(function (r) { setTimeout(r, 20); });
  const modalGuardar = win.document.getElementById('selg-backdrop');
  const poner = function (id, v) {
    const el = win.document.getElementById(id);
    el.value = v;
    el.dispatchEvent(new win.Event('input', { bubbles: true }));
  };
  poner('selg-nu-nombre', 'PRUEBA GUARDAR');
  poner('selg-nu-cedula', '9876543210');
  poner('selg-nu-celular', '3009876543');
  poner('selg-nu-cargo', 'AUXILIAR');
  const btnGuardarNuevo = modalGuardar ? modalGuardar.querySelector('[data-action="save"]') : null;
  chk(!!btnGuardarNuevo, '📦1154 · el modal de guardar trae su botón');
  chk(btnGuardarNuevo.disabled === false, '📦1154 · con los datos completos el Guardar se habilita');
  btnGuardarNuevo.click();
  await new Promise(function (r) { setTimeout(r, 140); });
  chk(!win.document.getElementById('selg-confirm-backdrop'), '📦1154 · Guardar no abre la pregunta');
  chk(!win.document.getElementById('selg-backdrop'), '📦1154 · Guardar cierra el modal');

  // ── 📦1155 · el expediente y los modales por encima del header ───────────
  const css = A.css || '';
  const bloqueCss = function (selector) {
    const i = css.indexOf(selector + ' {');
    if (i < 0) return '';
    const j = css.indexOf('}', i);
    return j < 0 ? '' : css.slice(i, j + 1);
  };
  const zDe = function (selector) {
    const m = bloqueCss(selector).match(/z-index:\s*(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  };
  const zExp = zDe('.selg-exp');
  const zModal = zDe('.selg-modal-backdrop');
  chk(zExp > 200002, '📦1155 · el expediente queda por encima del header de la app (200002)', 'z=' + zExp);
  chk(zModal > zExp, '📦1155 · los modales quedan por encima del expediente',
    'modal=' + zModal + ' exp=' + zExp);
  chk(/display:\s*flex/.test(bloqueCss('.selg-exp')), '📦1155 · el overlay del expediente centra con flex');
  chk(/overflow-y:\s*auto/.test(bloqueCss('.selg-exp')), '📦1155 · el overlay del expediente deja desplazar');
  chk(css.indexOf('.selg-exp[hidden] { display: none; }') >= 0,
    '📦1155 · el expediente oculto no se pinta (el display:none le gana al flex)');
  chk(/width:\s*100%/.test(bloqueCss('.selg-exp__inner')),
    '📦1155 · la tarjeta conserva su ancho de siempre (no se ajusta al contenido)');
  chk(/margin:\s*auto/.test(bloqueCss('.selg-exp__inner')),
    '📦1155 · la tarjeta se centra con margin auto (y si no cabe arranca arriba)');
  chk(/overflow-y:\s*auto/.test(bloqueCss('.selg-modal-backdrop')),
    '📦1155 · el backdrop del modal deja desplazar');
  chk(/margin:\s*auto/.test(bloqueCss('.selg-modal')),
    '📦1155 · el dialogo del modal se centra con margin auto');


  // ── 📦1157 · los desplegables propios y el calendario propio ───────────
  const ddDe = function (id) { return win.document.querySelector('.selg-dd[data-selg-dd="' + id + '"]'); };
  const nativoDe = function (id) { return win.document.getElementById(id); };
  const textoDe = function (id) {
    const d = ddDe(id);
    return d ? d.querySelector('.selg-dd__value').textContent : '';
  };
  const menuDe = function (id) {
    const d = ddDe(id);
    return d ? d.querySelector('.selg-dd__menu') : null;
  };
  const textoEsperado = function (id) {
    const n = nativoDe(id);
    if (!n || !n.options || !n.options.length) return '';
    const op = n.options[n.selectedIndex];
    return op ? op.text : '';
  };
  const esperar = function (ms) { return new Promise(function (r) { setTimeout(r, ms || 20); }); };
  const cerrarModal = function () {
    ['selg-backdrop', 'selg-confirm-backdrop'].forEach(function (id) {
      const b = win.document.getElementById(id);
      if (b && b.parentNode) b.parentNode.removeChild(b);
    });
  };

  // 1 · el marcado de los tres filtros del toolbar
  ['selg-periodo', 'selg-cargo', 'selg-estado'].forEach(function (id) {
    chk(!!ddDe(id), '📦1157 · el filtro ' + id + ' tiene su desplegable propio');
    chk(!!nativoDe(id), '📦1157 · el filtro ' + id + ' conserva su <select> nativo');
    chk(!!nativoDe(id) && nativoDe(id).classList.contains('selg-dd__native'),
      '📦1157 · el nativo de ' + id + ' es la fuente de verdad oculta');
    chk(textoDe(id) === textoEsperado(id),
      '📦1157 · el botón de ' + id + ' muestra el texto de la opción elegida', textoDe(id));
  });

  // 2 · abrir el filtro de cargo: el menú se arma leyendo el nativo
  const ddCargo = ddDe('selg-cargo');
  const nCargo = nativoDe('selg-cargo');
  ddCargo.querySelector('.selg-dd__toggle').click();
  const menuCargo = menuDe('selg-cargo');
  chk(menuCargo.hidden === false, '📦1157 · el clic en el botón abre el menú');
  chk(ddCargo.classList.contains('selg-dd--open'), '📦1157 · el desplegable abierto se marca');
  chk(menuCargo.querySelectorAll('.selg-dd__option').length === nCargo.options.length,
    '📦1157 · el menú trae exactamente las opciones del <select> nativo',
    menuCargo.querySelectorAll('.selg-dd__option').length + ' vs ' + nCargo.options.length);
  chk(!!menuCargo.querySelector('.selg-dd__option--active'), '📦1157 · el menú marca la opción elegida');

  // 3 · un clic DENTRO del menú no lo cierra
  menuCargo.click();
  chk(menuCargo.hidden === false, '📦1157 · un clic dentro del menú no lo cierra');

  // 4 · elegir una opción: escribe en el nativo, dispara change y cierra
  const opcsCargo = Array.prototype.slice.call(menuCargo.querySelectorAll('.selg-dd__option'));
  const opcCargo = opcsCargo.filter(function (o) {
    return o.getAttribute('data-value') && o.getAttribute('data-value') !== nCargo.value;
  })[0] || opcsCargo[opcsCargo.length - 1];
  const valorCargo = opcCargo.getAttribute('data-value');
  const filasDdAntes = win.document.querySelectorAll('#selg-tbody tr[data-id]').length;
  opcCargo.click();
  chk(nCargo.value === valorCargo, '📦1157 · elegir una opción escribe en el <select> nativo', nCargo.value);
  chk(menuCargo.hidden === true, '📦1157 · al elegir, el menú se cierra');
  chk(textoDe('selg-cargo') === textoEsperado('selg-cargo'), '📦1157 · el botón pasa a mostrar la opción elegida');
  chk(comp.filtros.cargo === valorCargo, '📦1157 · el filtro se aplicó (el change del nativo sigue mandando)');
  const filasDdDespues = win.document.querySelectorAll('#selg-tbody tr[data-id]').length;
  chk(filasDdDespues <= filasDdAntes, '📦1157 · la tabla se filtró', filasDdAntes + ' → ' + filasDdDespues);
  chk(!!valorCargo, '📦1157 · el fixture trae al menos un cargo para filtrar', 'valor=' + valorCargo);

  // 5 · un clic FUERA cierra el menú
  ddCargo.querySelector('.selg-dd__toggle').click();
  chk(menuCargo.hidden === false, '📦1157 · el menú se puede volver a abrir');
  win.document.body.click();
  chk(menuCargo.hidden === true, '📦1157 · un clic fuera cierra el menú');

  // 6 · el rótulo del campo también abre el desplegable
  comp._modalNuevo();
  await esperar();
  const ddNu = ddDe('selg-nu-fecha');
  chk(!!ddNu, '📦1157 · el modal de alta trae el calendario propio');
  chk(!!nativoDe('selg-nu-fecha') && nativoDe('selg-nu-fecha').type === 'date',
    '📦1157 · la fecha de alta conserva su <input type="date"> nativo');
  const rotuloNu = win.document.querySelector('label[for="selg-nu-fecha"]');
  chk(!!rotuloNu, '📦1157 · el campo de fecha tiene su rótulo');
  rotuloNu.click();
  const menuNu = menuDe('selg-nu-fecha');
  chk(menuNu.hidden === false, '📦1157 · el rótulo abre el calendario');

  // 7 · el calendario: 42 celdas, navegación de mes, elegir día, Limpiar y Hoy
  chk(menuNu.querySelectorAll('.selg-cal__day').length === 42, '📦1157 · el calendario pinta 42 celdas',
    menuNu.querySelectorAll('.selg-cal__day').length);
  chk(menuNu.querySelectorAll('.selg-cal__week span').length === 7, '📦1157 · el calendario trae la semana L M X J V S D');
  chk(!!menuNu.querySelector('.selg-cal__head') && !!menuNu.querySelector('.selg-cal__foot'),
    '📦1157 · el calendario trae su encabezado y su pie');
  const etiquetaMes = function () { return menuNu.querySelector('.selg-cal__label').textContent; };
  const mesAntes = etiquetaMes();
  menuNu.querySelector('[data-selg-accion="mes"][data-selg-delta="1"]').click();
  const mesDespues = etiquetaMes();
  chk(mesDespues !== mesAntes, '📦1157 · el chevron pasa al mes siguiente', mesAntes + ' → ' + mesDespues);
  menuNu.querySelector('[data-selg-accion="mes"][data-selg-delta="-1"]').click();
  chk(etiquetaMes() === mesAntes, '📦1157 · el chevron vuelve al mes anterior');
  const nNu = nativoDe('selg-nu-fecha');
  const diaBtn = menuNu.querySelector('.selg-cal__day:not(.selg-cal__day--out)');
  const isoDia = diaBtn.getAttribute('data-iso');
  diaBtn.click();
  chk(nNu.value === isoDia, '📦1157 · elegir un día escribe la fecha en el campo nativo', nNu.value);
  chk(menuNu.hidden === true, '📦1157 · al elegir el día el calendario se cierra');
  const partesDia = isoDia.split('-');
  chk(textoDe('selg-nu-fecha') === partesDia[2] + '/' + partesDia[1] + '/' + partesDia[0],
    '📦1157 · el botón muestra la fecha en dd/mm/aaaa', textoDe('selg-nu-fecha'));
  ddNu.querySelector('.selg-dd__toggle').click();
  menuNu.querySelector('[data-selg-accion="limpiar"]').click();
  chk(nNu.value === '', '📦1157 · "Limpiar" vacía el campo nativo');
  chk(textoDe('selg-nu-fecha') === 'Seleccione...', '📦1157 · sin fecha el botón dice "Seleccione..."', textoDe('selg-nu-fecha'));
  ddNu.querySelector('.selg-dd__toggle').click();
  menuNu.querySelector('[data-selg-accion="hoy"]').click();
  const hoyJs = new Date();
  const isoHoy = hoyJs.getFullYear() + '-' + String(hoyJs.getMonth() + 1).padStart(2, '0') + '-' +
    String(hoyJs.getDate()).padStart(2, '0');
  chk(nNu.value === isoHoy, '📦1157 · "Hoy" pone la fecha de hoy', nNu.value);
  chk(menuNu.hidden === true, '📦1157 · "Hoy" cierra el calendario');
  cerrarModal();

  // 8 · la grilla del mes es pura y arranca en lunes
  const grilla = comp._buildMonthGridSelg(2024, 1);
  chk(grilla.length === 42, '📦1157 · la grilla del mes tiene 42 celdas', grilla.length);
  chk(grilla.filter(function (c) { return c.inMonth; }).length === 29,
    '📦1157 · febrero de 2024 trae sus 29 días');
  chk(new Date(grilla[0].iso + 'T00:00:00').getDay() === 1,
    '📦1157 · la primera celda cae en lunes', grilla[0].iso);

  // 9 · los campos de lista de los modales
  const idAsp = comp.aspirantes[0].id;
  comp._modalAvance(idAsp);
  await esperar();
  ['selg-av-etapa', 'selg-av-estado', 'selg-av-fecha'].forEach(function (id) {
    chk(!!ddDe(id), '📦1157 · el modal de avance trae el desplegable de ' + id);
    chk(!!nativoDe(id), '📦1157 · el campo ' + id + ' conserva su nativo');
  });
  chk(textoDe('selg-av-etapa') === textoEsperado('selg-av-etapa'),
    '📦1157 · el botón de la etapa muestra la etapa actual', textoDe('selg-av-etapa'));
  ddDe('selg-av-etapa').querySelector('.selg-dd__toggle').click();
  const menuEtapa = menuDe('selg-av-etapa');
  chk(menuEtapa.querySelectorAll('.selg-dd__option').length === nativoDe('selg-av-etapa').options.length,
    '📦1157 · el menú de la etapa se arma con las opciones del nativo');
  const opcEtapa = menuEtapa.querySelectorAll('.selg-dd__option')[1];
  opcEtapa.click();
  chk(nativoDe('selg-av-etapa').value === opcEtapa.getAttribute('data-value'),
    '📦1157 · elegir la etapa escribe en el nativo', nativoDe('selg-av-etapa').value);
  cerrarModal();

  comp._modalBaja(comp.aspirantes[0]);
  await esperar();
  chk(!!ddDe('selg-baja-motivo'), '📦1157 · el modal de baja trae el desplegable del motivo');
  const botonBaja = win.document.querySelector('#selg-backdrop [data-action="save"]');
  chk(botonBaja.disabled === true, '📦1157 · sin motivo el botón de baja sigue deshabilitado');
  ddDe('selg-baja-motivo').querySelector('.selg-dd__toggle').click();
  const menuMot = menuDe('selg-baja-motivo');
  const opcsMot = Array.prototype.slice.call(menuMot.querySelectorAll('.selg-dd__option'));
  const opcMot = opcsMot.filter(function (o) { return o.getAttribute('data-value'); })[0];
  chk(!!opcMot, '📦1157 · el menú del motivo trae los motivos del nativo');
  if (opcMot) {
    opcMot.click();
    chk(nativoDe('selg-baja-motivo').value === opcMot.getAttribute('data-value'),
      '📦1157 · elegir el motivo escribe en el nativo');
    chk(textoDe('selg-baja-motivo') === textoEsperado('selg-baja-motivo'),
      '📦1157 · el botón del motivo muestra el motivo elegido');
    chk(botonBaja.disabled === false || opcMot.getAttribute('data-value') === 'Otro',
      '📦1157 · con motivo el botón de baja se habilita (salvo que pida detalle)');
  }
  cerrarModal();

  comp._modalEditar(comp.aspirantes[0]);
  await esperar();
  chk(!!ddDe('selg-ed-fecha'), '📦1157 · el modal de editar trae el calendario de la fecha de inicio');
  const fechaEdEsperada = (function () {
    const p = (nativoDe('selg-ed-fecha').value || '').split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : 'Seleccione...';
  })();
  chk(textoDe('selg-ed-fecha') === fechaEdEsperada,
    '📦1157 · el botón muestra la fecha de inicio del aspirante', textoDe('selg-ed-fecha'));
  cerrarModal();

  await comp._cambiarProximoContacto(idAsp);
  await esperar();
  chk(!!ddDe('selg-pc-fecha'), '📦1157 · el modal de próximo contacto trae su calendario');
  cerrarModal();

  // 10 · Esc con un desplegable abierto cierra el menú y NO abre la pregunta
  comp._modalNuevo();
  await esperar();
  ddDe('selg-nu-fecha').querySelector('.selg-dd__toggle').click();
  chk(menuDe('selg-nu-fecha').hidden === false, '📦1157 · el calendario está abierto para la prueba de Esc');
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await esperar();
  chk(menuDe('selg-nu-fecha').hidden === true, '📦1157 · Esc cierra el desplegable abierto');
  chk(!win.document.getElementById('selg-confirm-backdrop'),
    '📦1157 · Esc con un desplegable abierto NO abre la pregunta de cerrar el modal');
  cerrarModal();

  // 11 · las opciones se repueblan por código: el botón se resincroniza
  const nPer = nativoDe('selg-periodo');
  const textoPerAntes = textoDe('selg-periodo');
  const periodoOriginal = comp.periodo;
  comp.periodo = (nPer.value === '') ? (comp.periodos[0] || '2026-11') : '';
  comp._renderOpcionesFiltros();
  const textoPerDespues = textoDe('selg-periodo');
  chk(textoPerDespues === textoEsperado('selg-periodo'),
    '📦1157 · tras repoblar las opciones el botón muestra la opción elegida', textoPerDespues);
  chk(textoPerDespues !== textoPerAntes,
    '📦1157 · el texto del botón cambió con el valor (la comprobación no es vacía)',
    textoPerAntes + ' → ' + textoPerDespues);
  comp.periodo = periodoOriginal;
  comp._renderOpcionesFiltros();

  // 12 · el clic de la card "Contratados" cambia el estado por fuera
  comp._kpiClic('contratados');
  chk(textoDe('selg-estado') === textoEsperado('selg-estado'),
    '📦1157 · el clic de la card resincroniza el botón de estado', textoDe('selg-estado'));
  chk(textoDe('selg-estado') === 'Contratados', '📦1157 · el botón de estado pasa a "Contratados"');
  comp._kpiClic('contratados');
  chk(textoDe('selg-estado') === 'Todos', '📦1157 · al quitar el filtro el botón vuelve a "Todos"');

  // 13 · el CSS: el nativo oculto, el menú oculto y la anatomía vieja borrada
  chk(css.indexOf('.selg-dd__native { display: none !important; }') >= 0,
    '📦1157 · el CSS oculta el nativo (es la fuente de verdad, no lo que se ve)');
  chk(css.indexOf('.selg-dd__menu[hidden] { display: none; }') >= 0,
    '📦1157 · el atributo hidden le gana al display:flex del menú');
  chk(css.indexOf('.selg-select') < 0, '📦1157 · el CSS ya no declara la anatomía del <select> viejo');
  chk(css.indexOf('.selg-dd--filtro .selg-dd__toggle') >= 0,
    '📦1157 · los filtros del toolbar son compactos como el select que reemplazan');
  chk(css.indexOf('.selg-dd--fecha .selg-dd__menu') >= 0, '📦1157 · el calendario tiene su propio ancho');
  chk(css.indexOf('.selg-cal__day--sel') >= 0, '📦1157 · el día elegido se pinta en azul');

  // 14 · los sellos ?v= de la vista
  const appIndex = A.index || '';
  // 📦1174 · El sello se DERIVA del index.html (trampa 28): si mañana se vuelve
  // a subir, este check no se queda verde por accidente ni rojo por viejo.
  const selloCss = (appIndex.match(/seleccion\/index\.css\?v=([^"'\s]+)/) || [])[1] || '';
  const selloJs = (appIndex.match(/seleccion\/index\.js\?v=([^"'\s]+)/) || [])[1] || '';
  const selloHtml = (A.sel.match(/seleccion\/index\.html\?v=([^"'\s]+)/) || [])[1] || '';
  chk(!!selloCss && selloCss === selloJs,
    '📦1157 · el CSS y el JS de la vista se piden con el MISMO sello ?v=');
  chk(!!selloJs,
    '📦1157 · el sello del JS de la vista se subió en el index.html de la app');
  chk(!!selloHtml && selloHtml === selloJs,
    '📦1157 · el HTML de la vista también se pide con su sello');

  // 15 · destroy() suelta los listeners de documento
  comp.destroy();
  chk(comp._selgDocClick === null && comp._selgDocScroll === null,
    '📦1157 · destroy() suelta los listeners de documento de los desplegables');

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
      // 📦1210 · Con el fixture del cap los 4 contratados estan en la
      // columna de EXAMENES (tienen el examen agendado): la mordida mueve
      // esa columna, que es la que los checks del tablero miran.
      A.sel = mutar(A.sel, "      case 'examenes': return 5;", "      case 'examenes': return 4;");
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
  },
  {
    nombre: 'la baja deja de exigir el motivo',
    muta: function (A) {
      A.bridge = mutar(A.bridge, '  if (!motivo) {', '  if (false) {');
    }
  },
  {
    nombre: 'la baja vuelve a borrar la fila',
    muta: function (A) {
      A.bridge = mutar(A.bridge,
        '  ).run(ahora, autor, motivoCompleto, ahora, a.id);',
        "  ).run(ahora, autor, motivoCompleto, ahora, a.id); db.prepare('DELETE FROM sel_aspirantes WHERE id = ?').run(a.id);");
    }
  },
  {
    nombre: 'el listado activo deja de excluir a las bajas',
    muta: function (A) {
      A.bridge = mutar(A.bridge,
        "  if (!op.incluirBajas) sql += ' AND eliminado_en IS NULL';",
        "  if (false) sql += ' AND eliminado_en IS NULL';");
    }
  },
  {
    nombre: 'la restauración no limpia el motivo',
    muta: function (A) {
      A.bridge = mutar(A.bridge,
        "'UPDATE sel_aspirantes SET eliminado_en = NULL, eliminado_por = NULL, motivo_baja = NULL, updated_at = ? WHERE id = ?'",
        "'UPDATE sel_aspirantes SET updated_at = ? WHERE id = ?'");
    }
  },
  {
    nombre: 'la vista deja de entrar en Dados de baja',
    muta: function (A) {
      A.sel = mutar(A.sel, '    if (this.verBajas) return this._visiblesBajas();',
        '    if (false) return this._visiblesBajas();');
    }
  },
  {
    nombre: 'la fila de la baja no muestra el motivo',
    muta: function (A) {
      A.sel = mutar(A.sel,
        "this._escHtml(a.motivoBaja || '—')",
        "this._escHtml('—')");
    }
  },
  {
    nombre: 'el menú de 3 puntos recibe la acción en vez del id (no abre)',
    muta: function (A) {
      A.sel = mutar(A.sel,
        "self._menuFila(btn, btn.getAttribute('data-id'));",
        "self._menuFila(btn, btn.getAttribute('data-selg-accion'));");
    }
  },
  {
    nombre: 'el clic por fuera vuelve a cerrar sin preguntar',
    muta: function (A) {
      A.sel = mutar(A.sel,
        "backdrop.onclick = function (e) { if (e.target === backdrop) pedirCierre(); };",
        "backdrop.onclick = function (e) { if (e.target === backdrop) cerrar(); };");
    }
  },
  {
    nombre: 'Esc vuelve a cerrar el modal sin preguntar',
    muta: function (A) {
      A.sel = mutar(A.sel,
        "        self._cerrarConPregunta(backdrop, function () {",
        "        if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); if (false) self._cerrarConPregunta(backdrop, function () {");
    }
  },
  {
    nombre: 'la pregunta de cierre no ofrece Seguir editando',
    muta: function (A) {
      A.sel = mutar(A.sel, "no: 'Seguir editando'", "no: 'Cancelar'");
    }
  },
  {
    nombre: 'el expediente vuelve a vivir dentro del contenedor (bajo el header)',
    muta: function (A) {
      A.sel = mutar(A.sel,
        "document.body.appendChild(panel);",
        "this.container.appendChild(panel);");
    }
  },
  {
    nombre: 'el expediente vuelve a quedar por debajo del header',
    muta: function (A) {
      A.css = mutar(A.css, "z-index: 200004;", "z-index: 9000;");
    }
  },
  {
    nombre: 'la tarjeta se ajusta al contenido (pierde su ancho)',
    muta: function (A) {
      A.css = mutar(A.css, "  width: 100%;", "  width: auto;");
    }
  },
  {
    nombre: 'la tarjeta deja de centrarse en vertical',
    muta: function (A) {
      A.css = mutar(A.css, "margin: auto;", "margin: 0 auto;");
    }
  },
  {
    nombre: 'el expediente oculto se pinta igual (el flex pisa al hidden)',
    muta: function (A) {
      A.css = mutar(A.css, ".selg-exp[hidden] { display: none; }", ".selg-exp[hidden] { display: flex; }");
    }
  },
  {
    nombre: '📦1156 · la vista vuelve a su KPI strip propio (sin las cards del módulo)',
    muta: function (A) {
      A.sel = mutar(A.sel,
        "    window.GHKpiCards.render(bar, this._cardsKpis(), function (vista) {",
        "    bar.innerHTML = '<span class=\"selg-kpi__l\">viejo</span>';\n" +
        "    if (false) window.GHKpiCards.render(bar, this._cardsKpis(), function (vista) {");
    }
  },
  {
    nombre: '📦1156 · el pie deja de filtrar',
    muta: function (A) {
      A.sel = mutar(A.sel, "      self._kpiClic(vista);", "      void vista;");
    }
  },
  {
    nombre: '📦1156 · la tira deja de usar el grid compartido del módulo',
    muta: function (A) {
      A.html = mutar(A.html,
        'class="selg-kpis gh-cards" id="selg-kpis"',
        'class="selg-kpis" id="selg-kpis"');
    }
  },
  {
    nombre: '📦1156 · el CSS vuelve a declarar la anatomía vieja',
    muta: function (A) {
      A.css = A.css + '\n.selg-kpi { padding: 13px 16px; }\n.selg-kpi__v { font-size: 24px; }\n';
    }
  },
  {
    nombre: '📦1157 · el menú deja de leer las opciones del <select> nativo',
    muta: function (A) {
      A.sel = mutar(A.sel,
        "      html += '<button type=\"button\" class=\"selg-dd__option\"' +",
        "      html += '<button type=\"button\" class=\"selg-dd__option\" data-selg-accion=\"opcion\" data-value=\"__fijo__\">FIJO</button>';\n" +
        "      html += '<button type=\"button\" class=\"selg-dd__option\"' +");
    }
  },
  {
    nombre: '📦1157 · el botón no se resincroniza cuando las opciones se repueblan',
    muta: function (A) {
      A.sel = mutar(A.sel, "    this._syncSelgPickers();\n  }\n", "  }\n");
    }
  },
  {
    nombre: '📦1157 · el clic en el rótulo cierra el menú que acaba de abrir',
    muta: function (A) {
      A.sel = mutar(A.sel,
        "        ev.stopPropagation();\n        var abierto = !menu.hidden;",
        "        var abierto = !menu.hidden;");
    }
  },
  {
    nombre: '📦1157 · Esc con un desplegable abierto sigue de largo',
    muta: function (A) {
      A.sel = mutar(A.sel, "      if (self._cerrarTodosSelg()) return;", "      /* mordida */");
    }
  },
  {
    nombre: '📦1157 · la grilla del mes pierde sus 42 celdas',
    muta: function (A) {
      A.sel = mutar(A.sel, "    while (celdas.length < 42) {", "    while (celdas.length < 35) {");
    }
  },
  {
    nombre: '📦1157 · elegir un día no escribe la fecha en el campo',
    muta: function (A) {
      A.sel = mutar(A.sel, "          native.value = iso;", "          /* mordida */");
    }
  },
  {
    nombre: '📦1157 · el nativo deja de estar oculto',
    muta: function (A) {
      A.css = mutar(A.css, ".selg-dd__native { display: none !important; }", ".selg-dd__native { opacity: .5; }");
    }
  },
  {
    nombre: '📦1157 · el CSS vuelve a declarar la anatomía del <select> viejo',
    muta: function (A) {
      A.css = A.css + '\n.selg-select { height: 38px; }\n';
    }
  },
  {
    nombre: '📦1157 · el sello ?v= de la vista no se sube',
    muta: function (A) {
      const sello = (A.index || '').match(/seleccion\/index\.css\?v=([^"'\s]+)/);
      A.index = mutar(A.index,
        'modules/gestion-humana/seleccion/index.css?v=' + (sello ? sello[1] : 'NO-HAY'),
        'modules/gestion-humana/seleccion/index.css?v=GH-20261203-cards1156');
    }
  },
  {
    nombre: '📦1157 · destroy() no suelta los listeners de documento',
    muta: function (A) {
      A.sel = mutar(A.sel,
        "      this._selgDocClick = null;\n      this._selgDocScroll = null;",
        "      /* mordida */");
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
    css: fs.readFileSync(RUTA_CSS, 'utf8'),
    helper: fs.readFileSync(RUTA_HELPER, 'utf8'),
    index: fs.readFileSync(RUTA_APP_INDEX, 'utf8'),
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
  console.log('   · la baja es logica: motivo obligatorio, autor, fecha y restauración');
  console.log('   · ningún modal se cierra sin permiso: clic por fuera, X, Cancelar y Esc preguntan');
  console.log('   · los 4 KPIs se pintan con las cards del módulo y el pie es el que filtra');
  process.exit(0);
})().catch(function (e) {
  console.error('\n❌ el test reventó:', e && e.stack ? e.stack : e);
  process.exit(1);
});
