// main/test-gestion-humana-seleccion-periodo-1207.js
// 📦1207 · SELECCIÓN: el mes del proceso lo da la PESTANA del archivo.
//
// -- Por que este test existe --
// El owner, con el archivo real del cliente en la mano, dijo: "en el archivo se
// tienen 25 procesos" (en la hoja DICIEMBRE) y la tabla solo le mostraba 9.
// El diagnostico: el mes de un proceso salia SIEMPRE de la FECHA DE INICIO de
// la fila. En el archivo del cliente hay 7 personas de la hoja DICIEMBRE con
// fecha 23/11/2026 (caian en noviembre) y 8 SIN fecha de inicio (no entraban).
//
// La decision del owner: "El mes lo da la pestaña del archivo".
//
// Lo que este test comprueba:
//   · el conversor escribe una columna PERIODO con el mes de la PESTANA,
//   · el importador usa ese periodo (y no el mes de la fecha de inicio),
//   · una fila SIN fecha de inicio ENTRA igual (con aviso), porque el mes lo
//     da la pestaña y la fecha es un dato de la persona,
//   · el respaldo: si no hay PERIODO, el periodo es el mes de la fecha,
//   · los filtros, los KPIs y la vista usan el mismo periodo,
//   · y la base de datos tiene la columna (con su migración en caliente).
//
// Las MORDIDAS son mutaciones del código que tienen que hacer caer el test:
// si una mordida no muerde, el test no está probando lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-periodo-1207.js

'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const initSqlJs = require('sql.js');
const XLSX = require('xlsx');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');
const MOD = 'modules/gestion-humana/seleccion/';
const RUTA_BRIDGE = path.join(__dirname, 'seleccion-seguimiento-bridge.js');

const ORIGINAL = {
  js: leer(MOD + 'index.js'),
  vista: leer(MOD + 'index.html'),
  shell: leer('index.html'),
  bridge: fs.readFileSync(RUTA_BRIDGE, 'utf8'),
  bridgePath: RUTA_BRIDGE,
  // 📦1207 · el esquema tambien se puede mutar (la migracion vive ahi).
  schema: fs.readFileSync(path.join(__dirname, 'gestion-humana-schema-sql.js'), 'utf8'),
  schemaPath: path.join(__dirname, 'gestion-humana-schema-sql.js')
};

/* ── Mutar sin String.replace con $ (trampa del PROMPT.md) ─────────────── */
function mutar(texto, antes, despues, veces) {
  const esperado = veces === undefined ? 1 : veces;
  const plano = String(texto).split('\r\n').join('\n');
  const partes = plano.split(antes);
  if (partes.length - 1 !== esperado) {
    throw new Error('la mutacion no aplico (se esperaba ' + esperado + ' y hay ' +
      (partes.length - 1) + '): ' + String(antes).slice(0, 70));
  }
  return partes.join(despues);
}

/* ── la base de pruebas (la misma del test del seguimiento) ───────────── */
function wrapSqlJsAsBetterSqlite(sqlJsDb) {
  return {
    exec: function (sql) { return sqlJsDb.exec(sql); },
    prepare: function (sql) {
      return {
        get: function () {
          const args = Array.prototype.slice.call(arguments);
          const stmt = sqlJsDb.prepare(sql);
          try {
            if (args.length > 0) stmt.bind(args);
            if (stmt.step()) return stmt.getAsObject();
            return undefined;
          } finally { stmt.reset(); stmt.free(); }
        },
        all: function () {
          const args = Array.prototype.slice.call(arguments);
          const stmt = sqlJsDb.prepare(sql);
          try {
            if (args.length > 0) stmt.bind(args);
            const rows = [];
            while (stmt.step()) rows.push(stmt.getAsObject());
            return rows;
          } finally { stmt.reset(); stmt.free(); }
        },
        run: function () {
          const args = Array.prototype.slice.call(arguments);
          const stmt = sqlJsDb.prepare(sql);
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

/* ═══════════════════════════════════════════════════════════════════════
   EL FIXTURE: un Excel con una hoja por mes (la forma del archivo del
   cliente) y un CSV escrito a mano (el camino del texto pegado).
   ═══════════════════════════════════════════════════════════════════════ */

const ENCABEZADO = [
  'FECHA INICIO', 'NOMBRE ASPIRANTE', 'CEDULA', 'CELULAR', 'CORREO',
  'CARGO', 'PRUEBAS', 'ENTREVISTA', 'APTO', 'ESTADO', 'OBSERVACION'
];

function serialExcel(anio, mes, dia) {
  return Math.round((Date.UTC(anio, mes - 1, dia) - Date.UTC(1899, 11, 30)) / 86400000);
}

function hoja(filas) {
  const ws = XLSX.utils.aoa_to_sheet([ENCABEZADO].concat(filas.map(f => f.v)));
  filas.forEach((f, i) => {
    const r = i + 2;
    Object.keys(f.z || {}).forEach(function (columna) {
      const cel = ws[columna + r];
      if (cel) cel.z = f.z[columna];
    });
  });
  return ws;
}

function construirExcel() {
  const wb = XLSX.utils.book_new();

  // La hoja que NO es del seguimiento: no se importa.
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['RESPONSABLE', 'TURNO'], ['ANA', 'MAÑANA']
  ]), 'Portada');

  // OCTUBRE · una fila con fecha y una SIN fecha.
  XLSX.utils.book_append_sheet(wb, hoja([
    {
      v: [serialExcel(2026, 9, 10), 'NIEBLES RAMOS KEILYN DAYANA', '1129509702', '',
        'ramosnieblesdayana123@gmail.com', 'COLABORADOR', 'REALIZADA', 'REALIZADA',
        'CONTRATADO', 'EN TRAMITE', ''],
      z: { A: 'dd/mm/yyyy' }
    },
    {
      v: ['', 'TAFUR FONSECA DANIEL FERMIN', '1001780862', '3019775383',
        'elfur343@gmail.com', 'COLABORADOR', 'ENVIADA', '', '', 'EN TRAMITE', ''],
      z: {}
    }
  ]), 'OCTUBRE');

  // DICIEMBRE · una fila con fecha de NOVIEMBRE (el mes es el de la PESTANA)
  // y una SIN fecha de inicio.
  XLSX.utils.book_append_sheet(wb, hoja([
    {
      v: [serialExcel(2026, 11, 23), 'MARRIAGA PALLARES MANUEL DAVID', '1001825304', '3216480746',
        'manuelmarriaga17@gmail.com', 'COLABORADOR', 'REALIZADO', 'REALIZADO',
        'CONTRATADO', serialExcel(2026, 11, 30), 'EXA-01-12'],
      z: { A: 'd/m/yyyy', J: 'dd-mm' }
    },
    {
      v: ['', 'CORONADO CONSUEGRA ADRIANA M', '1001825399', '3012345678',
        'coronado@gmail.com', 'COLABORADOR', 'ENVIADA', '', '', 'EN TRAMITE', ''],
      z: {}
    }
  ]), 'DICIEMBRE');

  return XLSX.write(wb, { bookType: 'xlsx', type: 'buffer', cellDates: true });
}

// El CSV escrito a mano: el camino del texto pegado en el modal.
const CSV_A_MANO = [
  'FECHA INICIO;NOMBRE ASPIRANTE;CEDULA;CELULAR;CORREO;CARGO;PRUEBAS;ENTREVISTA;APTO;ESTADO;OBSERVACION;PERIODO',
  '23/11/2026;CON PERIODO Y FECHA;1000000001;;a@a.com;X;;;;30-11;;2026-12',
  ';SIN FECHA CON PERIODO;1000000002;;b@b.com;X;;;;30-11;;2026-12',
  '15/01/2027;FECHA DE 2027 CON PERIODO 2026;1000000003;;c@c.com;X;;;;30-11;;2026-12',
  '05/03/2026;SIN PERIODO;1000000004;;d@d.com;X;;;;30-11;;',
  ';SIN FECHA NI PERIODO;1000000005;;e@e.com;X;;;;30-11;;'
].join('\n');

/* ═══════════════════════════════════════════════════════════════════════
   1 · EL ESQUEMA (la columna y su migración)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarEsquema(ok, SQL, esquema) {
  const SCHEMA_SQL = esquema.SCHEMA_SQL;
  const MIGRATIONS_SQL = esquema.MIGRATIONS_SQL;

  ok('esquema: la tabla sel_aspirantes tiene la columna periodo',
    /CREATE TABLE IF NOT EXISTS sel_aspirantes \([\s\S]*?periodo TEXT,/.test(SCHEMA_SQL), '');

  ok('esquema: hay una migración que agrega la columna (la base real ya existe)',
    MIGRATIONS_SQL.some(function (sql) {
      return /ALTER TABLE sel_aspirantes ADD COLUMN periodo TEXT;/.test(sql);
    }), '');

  // La migración sobre una tabla que YA existe (el upgrade en caliente).
  const dbVieja = new SQL.Database();
  dbVieja.exec(
    'CREATE TABLE sel_aspirantes (id TEXT PRIMARY KEY, empresa_id TEXT NOT NULL,' +
    ' nombre TEXT NOT NULL, cedula TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);'
  );
  MIGRATIONS_SQL.forEach(function (sql) {
    try { dbVieja.exec(sql); } catch (e) { /* idempotente */ }
  });
  const cols = dbVieja.exec('PRAGMA table_info(sel_aspirantes)')[0].values
    .map(function (v) { return v[1]; });
  ok('esquema: la migración agrega la columna a una tabla que ya existe',
    cols.indexOf('periodo') >= 0, cols.join(','));
  dbVieja.close();
}

/* ═══════════════════════════════════════════════════════════════════════
   2 · EL CONVERSOR (la columna PERIODO con el mes de la PESTANA)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarConversor(A, ok, invoke) {
  const bytes = construirExcel();
  const r = invoke('leerExcelComoCsv', {
    bytes: new Uint8Array(bytes), nombre: 'PROCESO DE SELECCION (7).xlsx'
  });
  ok('conversor: el main responde ok con un Excel de verdad',
    !!(r && r.success), r && r.error ? JSON.stringify(r.error) : 'sin respuesta');
  if (!r || !r.success) return null;

  const csv = String(r.data.csv || '');
  const lineas = csv.split('\r\n');

  ok('conversor: el texto lleva la columna PERIODO al final',
    lineas[0].split(';').slice(-1)[0] === 'PERIODO', lineas[0].slice(-40));

  ok('conversor: las filas de la hoja OCTUBRE quedan en 2026-10 (el mes de la PESTANA)',
    lineas[1].split(';').slice(-1)[0] === '2026-10' &&
    lineas[2].split(';').slice(-1)[0] === '2026-10',
    lineas[1].split(';').slice(-1)[0] + ' / ' + lineas[2].split(';').slice(-1)[0]);

  ok('conversor: las filas de la hoja DICIEMBRE quedan en 2026-12 (aunque su fecha sea de noviembre)',
    lineas[3].split(';').slice(-1)[0] === '2026-12' &&
    lineas[4].split(';').slice(-1)[0] === '2026-12',
    lineas[3].split(';').slice(-1)[0] + ' / ' + lineas[4].split(';').slice(-1)[0]);

  ok('conversor: la fila SIN fecha de inicio tambien trae su periodo',
    lineas[4].split(';')[0] === '' && lineas[4].split(';').slice(-1)[0] === '2026-12',
    lineas[4].slice(0, 60));

  // Un libro cuyas hojas NO son meses: no se inventa un periodo.
  const wb2 = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb2, hoja([
    {
      v: [serialExcel(2026, 9, 10), 'OTRA HOJA', '1129509702', '', 'a@a.com', 'X',
        '', '', '', '', ''],
      z: { A: 'dd/mm/yyyy' }
    }
  ]), 'Resumen');
  const r2 = invoke('leerExcelComoCsv', {
    bytes: new Uint8Array(XLSX.write(wb2, { bookType: 'xlsx', type: 'buffer', cellDates: true })),
    nombre: 'otro.xlsx'
  });
  ok('conversor: una hoja que NO es un mes no inventa un periodo (no sale la columna PERIODO)',
    !!(r2 && r2.success) && r2.data.csv.split('\r\n')[0].indexOf('PERIODO') === -1,
    r2 && r2.success ? r2.data.csv.split('\r\n')[0].slice(-30) : 'no respondio');

  // La abreviatura de tres letras tambión es un mes.
  const wb3 = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb3, hoja([
    {
      v: [serialExcel(2026, 12, 1), 'ABREVIATURA', '1129509702', '', 'a@a.com', 'X',
        '', '', '', '', ''],
      z: { A: 'dd/mm/yyyy' }
    }
  ]), 'DIC');
  const r3 = invoke('leerExcelComoCsv', {
    bytes: new Uint8Array(XLSX.write(wb3, { bookType: 'xlsx', type: 'buffer', cellDates: true })),
    nombre: 'otro.xlsx'
  });
  ok('conversor: la abreviatura de la PESTANA tambien da el mes ("DIC" -> 2026-12)',
    !!(r3 && r3.success) &&
    r3.data.csv.split('\r\n')[1].split(';').slice(-1)[0] === '2026-12',
    r3 && r3.success ? r3.data.csv.split('\r\n')[1].slice(-20) : 'no respondio');

  return csv;
}

/* ═══════════════════════════════════════════════════════════════════════
   3 · EL IMPORTADOR (el periodo manda, la fila sin fecha entra)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarImportador(A, ok, invoke) {
  const pre = invoke('importarSeleccionCSV', {
    empresaId: 'Aseplus', csv: CSV_A_MANO, previsualizar: true
  });
  ok('importador: el importador acepta el texto con la columna PERIODO',
    !!(pre && pre.success), pre && pre.error ? JSON.stringify(pre.error) : 'sin respuesta');
  if (!pre || !pre.success) return;

  const filas = pre.data.filas || [];
  const porNombre = {};
  filas.forEach(function (f) { porNombre[f.nombre] = f; });

  ok('importador: la fila con PERIODO y fecha queda en el mes de la PESTANA (no en el de su fecha)',
    porNombre['CON PERIODO Y FECHA'] &&
    porNombre['CON PERIODO Y FECHA'].periodo === '2026-12' &&
    porNombre['CON PERIODO Y FECHA'].fechaInicio === '2026-11-23',
    JSON.stringify(porNombre['CON PERIODO Y FECHA'] || null));

  ok('importador: la fila SIN fecha de inicio ENTRA igual (con su periodo)',
    !!porNombre['SIN FECHA CON PERIODO'] &&
    !porNombre['SIN FECHA CON PERIODO'].fechaInicio &&
    porNombre['SIN FECHA CON PERIODO'].periodo === '2026-12',
    JSON.stringify(porNombre['SIN FECHA CON PERIODO'] || null));

  ok('importador: la fila sin fecha se AVISA (no se omite en silencio)',
    (pre.data.advertencias || []).filter(function (w) {
      return /no trae fecha de inicio/i.test(String(w.mensaje || ''));
    }).length === 1 &&
    (pre.data.advertencias || []).filter(function (w) {
      return w.omite && /no trae fecha de inicio/i.test(String(w.mensaje || ''));
    }).length === 0,
    JSON.stringify((pre.data.advertencias || []).map(function (w) { return w.mensaje; })));

  ok('importador: el ANIO del estado sale del PERIODO (no del de la fecha de inicio)',
    !!porNombre['FECHA DE 2027 CON PERIODO 2026'] &&
    porNombre['FECHA DE 2027 CON PERIODO 2026'].proximoContacto === '2026-11-30',
    JSON.stringify(porNombre['FECHA DE 2027 CON PERIODO 2026'] || null));

  ok('importador: SIN PERIODO el periodo es el mes de la fecha de inicio (el respaldo)',
    !!porNombre['SIN PERIODO'] && porNombre['SIN PERIODO'].periodo === '2026-03',
    JSON.stringify(porNombre['SIN PERIODO'] || null));

  ok('importador: SIN fecha y SIN periodo la fila se omite (como siempre)',
    !porNombre['SIN FECHA NI PERIODO'] &&
    (pre.data.advertencias || []).filter(function (w) {
      return w.omite && /Fecha de inicio inv/i.test(String(w.mensaje || ''));
    }).length === 1,
    JSON.stringify((pre.data.advertencias || []).map(function (w) { return w.mensaje; })));

  ok('importador: la previsualizacion NO escribe nada',
    pre.data.previsualizacion === true, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   4 · DE PUNTA A PUNTA (la base de datos, los filtros y los KPIs)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarPuntaAPunta(ok, invoke, db) {
  const imp = invoke('importarSeleccionCSV', { empresaId: 'Aseplus', csv: CSV_A_MANO });
  ok('punta a punta: la importacion real no se cae (una fila sin fecha deja el evento sin fecha nula)',
    !!(imp && imp.success), imp && imp.error ? JSON.stringify(imp.error) : 'sin respuesta');
  if (!imp || !imp.success) return;

  const fila = db.prepare('SELECT periodo, fecha_inicio FROM sel_aspirantes WHERE cedula = ? LIMIT 1')
    .get('1000000001');
  ok('punta a punta: la fila quedo guardada con su periodo de la PESTANA',
    !!fila && String(fila.periodo) === '2026-12' && String(fila.fecha_inicio) === '2026-11-23',
    JSON.stringify(fila || null));

  const sinFecha = db.prepare('SELECT periodo, fecha_inicio FROM sel_aspirantes WHERE cedula = ? LIMIT 1')
    .get('1000000002');
  ok('punta a punta: la fila sin fecha quedo guardada con la fecha vacia y su periodo',
    !!sinFecha && !sinFecha.fecha_inicio && String(sinFecha.periodo) === '2026-12',
    JSON.stringify(sinFecha || null));

  const respaldo = db.prepare('SELECT periodo FROM sel_aspirantes WHERE cedula = ? LIMIT 1')
    .get('1000000004');
  ok('punta a punta: la fila sin PERIODO quedo con el mes de su fecha de inicio',
    !!respaldo && String(respaldo.periodo) === '2026-03', JSON.stringify(respaldo || null));

  const total = db.prepare('SELECT COUNT(*) AS n FROM sel_aspirantes').get().n;
  ok('punta a punta: entraron 4 filas (la que no tiene fecha NI periodo se omite)',
    total === 4, total);

  // La segunda importacion: la fila que ya existe pasa al mes de la pestana.
  const imp2 = invoke('importarSeleccionCSV', { empresaId: 'Aseplus', csv: CSV_A_MANO });
  ok('punta a punta: la segunda importacion ACTUALIZA (no duplica)',
    !!(imp2 && imp2.success) && imp2.data.creados === 0 && imp2.data.actualizados === 4,
    imp2 && imp2.success ? imp2.data.creados + '/' + imp2.data.actualizados : 'error');

  // El cambio de mes: primero entra sin periodo (por la fecha), luego con el
  // de la pestana.
  const imp3 = invoke('importarSeleccionCSV', {
    empresaId: 'Otra', csv: CSV_A_MANO.split('\n').map(function (l, i) {
      return i === 0 ? l : l.split(';').slice(0, 11).join(';');
    }).join('\n')
  });
  ok('punta a punta: sin la columna PERIODO el periodo es el mes de la fecha (el respaldo)',
    !!(imp3 && imp3.success) && imp3.data.creados === 3, imp3 && imp3.success ? imp3.data.creados : 'error');

  // Los periodos, el filtro y los KPIs del main.
  const g = invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus' });
  ok('punta a punta: los periodos disponibles salen del PERIODO (no solo de las fechas)',
    !!(g && g.success) && JSON.stringify(g.data.periodos) === JSON.stringify(['2026-12', '2026-03']),
    g && g.success ? JSON.stringify(g.data.periodos) : 'error');

  ok('punta a punta: el KPI cuenta las personas del periodo de la PESTANA',
    !!(g && g.success) && g.data.kpis.aspirantesMes === 3,
    g && g.success ? JSON.stringify(g.data.kpis) : 'error');

  const g2 = invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus', periodo: '2026-12' });
  ok('punta a punta: el filtro por periodo trae las filas de la PESTANA',
    !!(g2 && g2.success) && g2.data.kpis.aspirantesMes === 3,
    g2 && g2.success ? JSON.stringify(g2.data.kpis) : 'error');

  const g3 = invoke('getSeleccionSeguimiento', { empresaId: 'Aseplus', periodo: '2026-03' });
  ok('punta a punta: el filtro por periodo trae las filas del RESPALDO (mes de la fecha)',
    !!(g3 && g3.success) && g3.data.kpis.aspirantesMes === 1,
    g3 && g3.success ? JSON.stringify(g3.data.kpis) : 'error');
}

/* ═══════════════════════════════════════════════════════════════════════
   5 · LA VISTA (el renderer usa el mismo periodo)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarVista(A, ok) {
  const js = A.js;

  ok('vista: la vista tiene el helper del periodo (el mismo que el main)',
    js.indexOf('  _periodoDe(a) {') !== -1, '');

  ok('vista: el periodo es el de la PESTANA y, si no hay, el mes de la fecha',
    js.indexOf("if (/^\\d{4}-\\d{2}$/.test(p)) return p;") !== -1 &&
    js.indexOf("if (/^\\d{4}-\\d{2}/.test(f)) return f.substring(0, 7);") !== -1, '');

  ok('vista: el filtro de la tabla usa el periodo (no el mes de la fecha)',
    js.indexOf('return this._periodoDe(a) === this.periodo;') !== -1 &&
    js.indexOf('return a.fechaInicio && a.fechaInicio.substring(0, 7) === this.periodo;') === -1, '');

  ok('vista: la serie del KPI cuenta por el periodo del proceso',
    js.indexOf('return a.periodo || a.fechaInicio;') !== -1, '');

  ok('vista: la previsualizacion del import muestra el periodo',
    js.indexOf('<th scope="col">Periodo</th>') !== -1 &&
    js.indexOf("f.periodo ? self._mesEnPalabras(f.periodo) : '—'") !== -1, '');

  ok('vista: el boton de la toolbar y el modal siguen llamandose "Importar hoja"',
    A.vista.indexOf('id="selg-importar">Importar hoja</button>') !== -1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   6 · LOS SELLOS
   ═══════════════════════════════════════════════════════════════════════ */
function revisarSellos(A, ok) {
  const sello = 'GH-20261216-sel1210';
  ok('sellos: los tres activos de la vista comparten el sello de la ronda',
    A.shell.indexOf('seleccion/index.css?v=' + sello) !== -1 &&
    A.shell.indexOf('seleccion/index.js?v=' + sello) !== -1 &&
    A.js.indexOf('seleccion/index.html?v=' + sello) !== -1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   7 · EL PUENTE (el texto del main)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarBridge(A, ok) {
  const b = A.bridge;

  ok('main: el importador reconoce la columna PERIODO',
    b.indexOf("periodo: ['periodo']") !== -1, '');

  ok('main: el conversor escribe la columna PERIODO',
    b.indexOf("cabecera = cabecera.concat(['PERIODO']);") !== -1, '');

  ok('main: el mes de la PESTANA se deduce del nombre de la hoja',
    b.indexOf('function _mesDeNombre(nombre)') !== -1, '');

  ok('main: el main tiene el helper del periodo (el mismo regla que la vista)',
    b.indexOf('function _periodoDeAspirante(a)') !== -1, '');

  ok('main: el UPDATE del Aspirante guarda el periodo (no se pierde al editar)',
    b.indexOf('fecha_inicio = ?, periodo = ?, etapas = ?') !== -1, '');

  ok('main: la fila que ya existe pasa al mes de la PESTANA al reimportar',
    b.indexOf('if (d.periodo) a.periodo = d.periodo;') !== -1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   EL CORREDOR
   ═══════════════════════════════════════════════════════════════════════ */
let SQL = null;

async function correr(A) {
  const rojos = [];
  let total = 0;
  const ok = function (msg, cond, detalle) {
    total++;
    if (!cond) rojos.push(msg + (detalle ? '  [' + detalle + ']' : ''));
  };

  const esquema = require(A.schemaPath || ORIGINAL.schemaPath);
  const rawDb = new SQL.Database();
  rawDb.exec(esquema.SCHEMA_SQL);
  esquema.MIGRATIONS_SQL.forEach(function (sql) {
    try { rawDb.exec(sql); } catch (e) { /* idempotente */ }
  });
  const db = wrapSqlJsAsBetterSqlite(rawDb);

  const mod = require(A.bridgePath || RUTA_BRIDGE);
  const handlers = {};
  const ipcMain = { handle: function (canal, fn) { handlers[canal] = fn; } };
  mod.registerSeleccionSeguimientoHandlers.init(ipcMain);
  mod.registerSeleccionSeguimientoHandlers(
    { getPath: function () { return os.tmpdir(); } },
    {
      getDb: function () { return db; },
      validateSession: function () {
        return { ok: true, user: { id: 7, full_name: 'Prueba', email: 'p@kair.local' } };
      }
    }
  );
  const invoke = function (canal, payload) { return handlers[canal]({}, payload || {}); };

  try {
    revisarEsquema(ok, SQL, esquema);
    revisarBridge(A, ok);
    const csv = revisarConversor(A, ok, invoke);
    if (csv) {
      // El texto del Excel tambien entra al importador.
      const pre = invoke('importarSeleccionCSV', {
        empresaId: 'Excel', csv: csv, previsualizar: true
      });
      const filas = pre && pre.success ? (pre.data.filas || []) : [];
      ok('conversor: el texto del Excel entra al importador y la fila SIN fecha entra',
        filas.length === 4 && !!filas[1] && !filas[1].fechaInicio &&
        filas[1].periodo === '2026-10',
        filas.length + ' filas');
      ok('conversor: la fila de la hoja DICIEMBRE queda en 2026-12 aunque su fecha sea de noviembre',
        !!filas[2] && filas[2].periodo === '2026-12' &&
        filas[2].fechaInicio === '2026-11-23',
        JSON.stringify(filas[2] || null));
    }
    revisarImportador(A, ok, invoke);
    revisarPuntaAPunta(ok, invoke, db);
    revisarVista(A, ok);
    revisarSellos(A, ok);
  } catch (e) {
    rojos.push('EXCEPCION: ' + (e && e.message ? e.message : String(e)));
  }

  return { total: total, rojos: rojos };
}

/* ═══════════════════════════════════════════════════════════════════════
   LAS MORDIDAS
   ═══════════════════════════════════════════════════════════════════════ */
function construirMordidas() {
  return [
    {
      nombre: 'el conversor deja de escribir la columna PERIODO',
      muta: A => {
        A.bridge = mutar(A.bridge,
          "  if (hayPeriodo) cabecera = cabecera.concat(['PERIODO']);",
          '  // sin la columna del periodo');
      }
    },
    {
      nombre: 'la pestana deja de dar el mes (no se reconoce ningun mes)',
      muta: A => {
        A.bridge = mutar(A.bridge,
          'function _mesDeNombre(nombre) {\n  var s = _normalizarEncabezado(nombre);',
          'function _mesDeNombre(nombre) {\n  if (nombre) return 0;\n  var s = _normalizarEncabezado(nombre);');
      }
    },
    {
      nombre: 'el importador vuelve a omitir la fila sin fecha de inicio',
      muta: A => {
        A.bridge = mutar(A.bridge,
          '  if (!fecha && !periodo) {',
          '  if (!fecha) {');
      }
    },
    {
      nombre: 'el importador deja de reconocer la columna PERIODO',
      muta: A => {
        A.bridge = mutar(A.bridge,
          "  periodo: ['periodo']",
          "  periodo: ['periodox']");
      }
    },
    {
      nombre: 'el anio del estado sale de la fecha y no del periodo',
      muta: A => {
        A.bridge = mutar(A.bridge,
          '  var anio = contexto.anioPestana || periodo.substring(0, 4);',
          '  var anio = contexto.anioPestana || String(fecha).substring(0, 4);');
      }
    },
    {
      nombre: 'el main ignora el periodo y usa siempre el mes de la fecha',
      muta: A => {
        A.bridge = mutar(A.bridge,
          '  var p = _periodoValido(a.periodo);\n  if (p) return p;',
          '  var p = \'\';\n  if (p) return p;');
      }
    },
    {
      nombre: 'la vista filtra por el mes de la fecha (el filtro no usa el periodo)',
      muta: A => {
        A.js = mutar(A.js,
          '        return this._periodoDe(a) === this.periodo;',
          '        return a.fechaInicio && a.fechaInicio.substring(0, 7) === this.periodo;');
      }
    },
    {
      nombre: 'la serie del KPI vuelve a contar por la fecha de inicio',
      muta: A => {
        A.js = mutar(A.js,
          '      return a.periodo || a.fechaInicio;',
          '      return a.fechaInicio;');
      }
    },
    {
      nombre: 'la base de datos se queda sin la columna periodo',
      muta: A => {
        A.schema = mutar(A.schema,
          '  periodo TEXT,',
          '  periodoX TEXT,');
        A.schema = mutar(A.schema,
          '  "ALTER TABLE sel_aspirantes ADD COLUMN periodo TEXT;"',
          '  "ALTER TABLE sel_aspirantes ADD COLUMN periodoX TEXT;"');
      }
    },
    {
      nombre: 'el sello de la vista se queda viejo',
      muta: A => {
        A.shell = mutar(A.shell, 'seleccion/index.js?v=GH-20261216-sel1210',
          'seleccion/index.js?v=GH-20261216-sel1206');
      }
    }
  ];
}

/* ═══════════════════════════════════════════════════════════════════════
   MAIN
   ═══════════════════════════════════════════════════════════════════════ */
(async function () {
  console.log('=== 📦 1207 · Selección: el mes del proceso lo da la pestaña ===\n');

  console.log('── 1 · los checks con el código real ────────────────────────────');
  SQL = await initSqlJs();
  const res = await correr(Object.assign({}, ORIGINAL));
  if (res.rojos.length) {
    console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el código real:');
    res.rojos.forEach(r => console.log('   [FAIL] ' + r));
    process.exit(1);
  }
  console.log('   ' + res.total + '/' + res.total + ' checks OK');

  console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
  let mudas = 0;
  let vacias = 0;
  const mordidas = construirMordidas();
  for (const m of mordidas) {
    const A = Object.assign({}, ORIGINAL);
    let r;
    try {
      m.muta(A);
      if (A.bridge !== ORIGINAL.bridge) {
        const tmp = path.join(os.tmpdir(), 'ka-1207-bridge-mut-' +
          Math.random().toString(36).slice(2) + '.js');
        fs.writeFileSync(tmp, A.bridge, 'utf8');
        A.bridgePath = tmp;
      }
      if (A.schema !== ORIGINAL.schema) {
        const tmp = path.join(os.tmpdir(), 'ka-1207-schema-mut-' +
          Math.random().toString(36).slice(2) + '.js');
        fs.writeFileSync(tmp, A.schema, 'utf8');
        A.schemaPath = tmp;
      }
    } catch (e) {
      console.log('   [FALLA] ' + m.nombre + ' → la mutacion NO aplico: ' +
        (e && e.message ? e.message : e));
      vacias++;
      continue;
    }
    try {
      r = await correr(A);
    } catch (e) {
      r = { rojos: ['EXCEPCION: ' + (e && e.message ? e.message : e)] };
    }
    if (r.rojos.length) {
      mudas++;
      console.log('   [morde] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
    } else {
      console.log('   [NO MUERDE] ' + m.nombre + ' → el test NO se cayo');
    }
  }

  console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
  console.log('   ' + res.total + '/' + res.total + ' checks | ' + mordidas.length +
    ' mordidas | ' + mudas + ' muerden' + (vacias ? ' | ' + vacias + ' MUDAS' : ''));

  if (vacias || mudas < mordidas.length) {
    console.log('\n❌ hay mordidas que no muerden (o no aplicaron): el test no es de fiar.');
    process.exit(1);
  }
  console.log('\n✅ El mes del proceso lo da la pestaña del archivo:');
  console.log('   · el conversor escribe la columna PERIODO con el mes de cada hoja');
  console.log('   · la fila sin fecha de inicio entra igual (con aviso)');
  console.log('   · el filtro, los KPIs y la vista usan el mismo periodo');
  console.log('   · sin PERIODO se cae al mes de la fecha de inicio (el respaldo)');
})();
