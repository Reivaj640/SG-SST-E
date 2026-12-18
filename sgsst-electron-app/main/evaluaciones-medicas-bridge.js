/**
 * main/evaluaciones-medicas-bridge.js
 *
 * Bridge IPC para persistir los CERTIFICADOS DE APTITUD del submódulo 3.1.4
 * Evaluaciones Médicas Ocupacionales.
 *
 * Antes este submódulo NO guardaba nada: era un explorador de carpetas
 * (`getDocumentFolders` + `readDirectory`) que solo listaba y previsualizaba
 * archivos del disco. El rediseño (📦762) introduce el registro de certificados
 * con control de vigencia, así que hace falta dónde guardarlos.
 *
 * Esquema:
 *   evaluaciones_medicas_certificados:
 *     id                  TEXT PRIMARY KEY  (UUID v4)
 *     empresa_id          TEXT NOT NULL     (los certificados son por empresa)
 *     trabajador          TEXT NOT NULL
 *     cedula              TEXT NOT NULL
 *     cargo               TEXT
 *     area                TEXT
 *     tipo                TEXT NOT NULL     (Preingreso | Periódico | ...)
 *     ips                 TEXT
 *     fecha_examen        TEXT NOT NULL     (ISO yyyy-mm-dd)
 *     vencimiento         TEXT              (ISO; solo en los periódicos)
 *     concepto            TEXT NOT NULL     (APTO | APTO CON RECOMENDACIONES | APLAZADO | NO APTO)
 *     recomendaciones     TEXT
 *     archivo             TEXT              (ruta del certificado escaneado)
 *     certificado_origen  TEXT              (id del certificado que este renueva)
 *     creado_en           TEXT NOT NULL     (ISO timestamp)
 *     actualizado_en      TEXT NOT NULL     (ISO timestamp)
 *
 * Diseño:
 *   - Columnas explícitas (no un JSON): el control de vigencia se consulta por
 *     `vencimiento` y `empresa_id`, y conviene poder filtrar/ordenar en SQL.
 *   - `certificado_origen` implementa la regla de la Res. 2346 de 2007 art. 12:
 *     una renovación NO modifica ni borra el certificado anterior, agrega uno
 *     nuevo y queda enlazado al que reemplaza. Así el historial del trabajador
 *     se reconstruye sin perder nada.
 *   - UPSERT por id.
 *   - `cedula` se normaliza (sin puntos ni espacios) para poder agrupar el
 *     historial de un trabajador aunque la escriban distinto en cada carga.
 */

'use strict';

const { ipcMain, dialog } = require('electron');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const MOD = 'EMO-CERT';

// ---------- DB handle inyectada por main.js ----------
let _getDb = null;
let _getCompanyRootPath = null;

// ---------- Catálogos válidos (espejo de los del módulo) ----------
const TIPOS_VALIDOS = [
  'Preingreso', 'Periódico', 'Cambio de Ocupación', 'Post-Incapacidad',
  'Retorno al Trabajo', 'Retiro', 'Seguimiento', 'Ingreso'
];
const CONCEPTOS_VALIDOS = [
  'APTO', 'APTO CON RECOMENDACIONES', 'APLAZADO', 'NO APTO'
];

// ---------- SQL Schema ----------
const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS evaluaciones_medicas_certificados (
    id                  TEXT PRIMARY KEY,
    empresa_id          TEXT NOT NULL,
    trabajador          TEXT NOT NULL,
    cedula              TEXT NOT NULL,
    cargo               TEXT,
    area                TEXT,
    tipo                TEXT NOT NULL,
    ips                 TEXT,
    fecha_examen        TEXT NOT NULL,
    vencimiento         TEXT,
    concepto            TEXT NOT NULL,
    recomendaciones     TEXT,
    archivo             TEXT,
    certificado_origen  TEXT,
    creado_en           TEXT NOT NULL,
    actualizado_en      TEXT NOT NULL,
    empresa_trabajador  TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_emo_cert_empresa
    ON evaluaciones_medicas_certificados(empresa_id);
  CREATE INDEX IF NOT EXISTS idx_emo_cert_empresa_cedula
    ON evaluaciones_medicas_certificados(empresa_id, cedula);
  CREATE INDEX IF NOT EXISTS idx_emo_cert_vencimiento
    ON evaluaciones_medicas_certificados(empresa_id, vencimiento);
`;

/* 📦1160 — La columna `empresa_trabajador` se agregó DESPUÉS de que existieran
   bases ya creadas: `CREATE TABLE IF NOT EXISTS` no le agrega columnas a una tabla
   que ya existe, así que la migración va aparte. Es idempotente: si la columna
   ya existe, SQLite lanza "duplicate column name" y se ignora. */
const MIGRATIONS_SQL = [
  'ALTER TABLE evaluaciones_medicas_certificados ADD COLUMN empresa_trabajador TEXT'
];

// ---------- Helpers internos ----------

function _error(code, message) {
  return { success: false, error: { code: code, message: message } };
}

function _texto(v) {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

/** Normaliza la cédula: sin puntos, espacios ni guiones. */
function _normalizarCedula(v) {
  return _texto(v).replace(/[.\s-]/g, '');
}

/** Valida una fecha ISO (yyyy-mm-dd) y devuelve '' si no sirve. */
function _fechaIso(v) {
  var t = _texto(v);
  if (!t) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return '';
  var d = new Date(t + 'T00:00:00');
  if (isNaN(d.getTime())) return '';
  return t;
}

function _uuid() {
  try {
    if (require('crypto').randomUUID) return require('crypto').randomUUID();
  } catch (e) { /* sin crypto */ }
  return 'emo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
}

/** Traduce una fila de la base al objeto que usa la vista. */
function _aVista(row) {
  return {
    id: row.id,
    empresaId: row.empresa_id,
    trabajador: row.trabajador,
    cedula: row.cedula,
    cargo: row.cargo || '',
    area: row.area || '',
    tipo: row.tipo,
    ips: row.ips || '',
    fechaExamen: row.fecha_examen,
    vencimiento: row.vencimiento || '',
    concepto: row.concepto,
    recomendaciones: row.recomendaciones || '',
    archivo: row.archivo || '',
    certificadoOrigen: row.certificado_origen || '',
    creadoEn: row.creado_en,
    actualizadoEn: row.actualizado_en,
    empresaTrabajador: row.empresa_trabajador || ''
  };
}

/** Valida y normaliza el certificado que llega desde la vista. */
function _validar(datos) {
  if (!datos || typeof datos !== 'object') {
    return { ok: false, error: _error('VALIDATION', 'Certificado inválido') };
  }
  var trabajador = _texto(datos.trabajador);
  var cedula = _normalizarCedula(datos.cedula);
  var tipo = _texto(datos.tipo);
  var concepto = _texto(datos.concepto).toUpperCase();
  var fechaExamen = _fechaIso(datos.fechaExamen);
  var vencimiento = _fechaIso(datos.vencimiento);

  if (!trabajador) return { ok: false, error: _error('VALIDATION', 'El nombre del trabajador es obligatorio') };
  if (!cedula) return { ok: false, error: _error('VALIDATION', 'La cédula es obligatoria') };
  if (!tipo) return { ok: false, error: _error('VALIDATION', 'El tipo de evaluación es obligatorio') };
  if (TIPOS_VALIDOS.indexOf(tipo) < 0) {
    return { ok: false, error: _error('VALIDATION', 'Tipo de evaluación no reconocido: ' + tipo) };
  }
  if (!fechaExamen) return { ok: false, error: _error('VALIDATION', 'La fecha del examen es obligatoria (yyyy-mm-dd)') };
  if (!concepto) return { ok: false, error: _error('VALIDATION', 'El concepto de aptitud es obligatorio') };
  if (CONCEPTOS_VALIDOS.indexOf(concepto) < 0) {
    return { ok: false, error: _error('VALIDATION', 'Concepto de aptitud no reconocido: ' + concepto) };
  }
  var recomendaciones = _texto(datos.recomendaciones);
  if (concepto === 'APTO CON RECOMENDACIONES' && !recomendaciones) {
    return { ok: false, error: _error('VALIDATION', 'El concepto "Apto con recomendaciones" exige registrar las recomendaciones') };
  }
  // El vencimiento solo tiene sentido en los periódicos, pero si viene se valida el orden
  if (vencimiento && vencimiento < fechaExamen) {
    return { ok: false, error: _error('VALIDATION', 'El vencimiento no puede ser anterior a la fecha del examen') };
  }

  return {
    ok: true,
    datos: {
      trabajador: trabajador,
      cedula: cedula,
      cargo: _texto(datos.cargo),
      area: _texto(datos.area),
      tipo: tipo,
      ips: _texto(datos.ips),
      fechaExamen: fechaExamen,
      vencimiento: vencimiento,
      concepto: concepto,
      recomendaciones: recomendaciones,
      archivo: _texto(datos.archivo),
      certificadoOrigen: _texto(datos.certificadoOrigen),
      /* 📦1160 — lo que decía el PDF sobre la empresa. NO se guarda tal cual:
         la empresa del trabajador la decide el resolutor (base de personal). */
      empleador: _texto(datos.empleador),
      empresaUsuaria: _texto(datos.empresaUsuaria)
    }
  };
}

// ---------- Handlers internos (reusables, testeables) ----------

/** Lista los certificados de una empresa. */
function _handlerListar(empresaId) {
  if (!_getDb) return _error('NO_DB', 'Base de datos no disponible');
  if (!empresaId) return _error('VALIDATION', 'empresaId requerido');
  try {
    var db = _getDb();
    if (!db) return _error('NO_DB', 'Base de datos no disponible');
    var rows = db.prepare(
      'SELECT * FROM evaluaciones_medicas_certificados WHERE empresa_id = ? ORDER BY fecha_examen DESC, creado_en DESC'
    ).all(empresaId);
    return { success: true, data: rows.map(_aVista) };
  } catch (e) {
    console.error('[' + MOD + '] Error listando:', e.message);
    return _error('DB_ERROR', e.message);
  }
}

/** Crea o actualiza un certificado (UPSERT por id). */
function _handlerGuardar(empresaId, datos) {
  if (!_getDb) return _error('NO_DB', 'Base de datos no disponible');
  if (!empresaId) return _error('VALIDATION', 'empresaId requerido');

  var v = _validar(datos);
  if (!v.ok) return v.error;
  var d = v.datos;

  /* 📦1160 — el certificado tiene que ser de la empresa activa. Si el
     trabajador es de otra empresa, el registro se archivaría mintiendo: por
     eso el guardado se bloquea y se dice en cuál empresa está. */
  var veredicto = _resolverEmpresa({ cedula: d.cedula, empleador: d.empleador, empresaUsuaria: d.empresaUsuaria }, empresaId);
  if (veredicto.estado === 'otra_empresa') {
    return _error('EMPRESA_DISTINTA', veredicto.mensaje);
  }
  var empresaTrabajador = veredicto.empresaTrabajador || '';

  try {
    var db = _getDb();
    if (!db) return _error('NO_DB', 'Base de datos no disponible');

    /* La columna se agrega acá si la base es de antes de la 📦1160 (migración idempotente). */
    try { db.exec('ALTER TABLE evaluaciones_medicas_certificados ADD COLUMN empresa_trabajador TEXT'); } catch (e) { /* ya existe */ }

    var id = _texto(datos.id) || _uuid();
    var ahora = new Date().toISOString();
    var existente = db.prepare(
      'SELECT id, creado_en FROM evaluaciones_medicas_certificados WHERE id = ? AND empresa_id = ?'
    ).get(id, empresaId);

    if (existente) {
      db.prepare(
        'UPDATE evaluaciones_medicas_certificados SET trabajador=?, cedula=?, cargo=?, area=?, tipo=?, ips=?, ' +
        'fecha_examen=?, vencimiento=?, concepto=?, recomendaciones=?, archivo=?, certificado_origen=?, ' +
        'empresa_trabajador=?, actualizado_en=? ' +
        'WHERE id=? AND empresa_id=?'
      ).run(d.trabajador, d.cedula, d.cargo, d.area, d.tipo, d.ips, d.fechaExamen, d.vencimiento,
        d.concepto, d.recomendaciones, d.archivo, d.certificadoOrigen, empresaTrabajador, ahora, id, empresaId);
    } else {
      db.prepare(
        'INSERT INTO evaluaciones_medicas_certificados ' +
        '(id, empresa_id, trabajador, cedula, cargo, area, tipo, ips, fecha_examen, vencimiento, concepto, ' +
        ' recomendaciones, archivo, certificado_origen, empresa_trabajador, creado_en, actualizado_en) ' +
        'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
      ).run(id, empresaId, d.trabajador, d.cedula, d.cargo, d.area, d.tipo, d.ips, d.fechaExamen,
        d.vencimiento, d.concepto, d.recomendaciones, d.archivo, d.certificadoOrigen, empresaTrabajador, ahora, ahora);
    }

    var fila = db.prepare('SELECT * FROM evaluaciones_medicas_certificados WHERE id = ?').get(id);
    console.log('[' + MOD + '] Guardado id=' + id + ' trabajador=' + d.trabajador + ' concepto=' + d.concepto);
    return { success: true, data: _aVista(fila) };
  } catch (e) {
    console.error('[' + MOD + '] Error guardando:', e.message);
    return _error('DB_ERROR', e.message);
  }
}

/** Elimina un certificado. */
function _handlerEliminar(empresaId, id) {
  if (!_getDb) return _error('NO_DB', 'Base de datos no disponible');
  if (!empresaId) return _error('VALIDATION', 'empresaId requerido');
  if (!id) return _error('VALIDATION', 'id requerido');
  try {
    var db = _getDb();
    if (!db) return _error('NO_DB', 'Base de datos no disponible');
    var info = db.prepare(
      'DELETE FROM evaluaciones_medicas_certificados WHERE id = ? AND empresa_id = ?'
    ).run(id, empresaId);
    if (!info || info.changes === 0) {
      return _error('NOT_FOUND', 'No se encontró el certificado a eliminar');
    }
    console.log('[' + MOD + '] Eliminado id=' + id);
    return { success: true, data: { id: id } };
  } catch (e) {
    console.error('[' + MOD + '] Error eliminando:', e.message);
    return _error('DB_ERROR', e.message);
  }
}

// ---------- Adjuntar certificado PDF de la IPS (📦766) ----------

/**
 * Busca en `baseDir` una subcarpeta cuyo nombre empiece por `prefijo` y contenga
 * `clave` (insensible a mayúsculas); si no existe, la crea con `nombreCanonico`.
 * Así la app tolera que en el Drive la carpeta se llame "3. Gestión de la Salud",
 * "3. Gestión de la Salud " o con variaciones, sin romper la ruta.
 */
async function _resolverSubcarpeta(baseDir, prefijo, clave, nombreCanonico) {
  var entries = await fsp.readdir(baseDir, { withFileTypes: true });
  for (var i = 0; i < entries.length; i++) {
    if (!entries[i].isDirectory()) continue;
    var n = entries[i].name;
    if (n.indexOf(prefijo) === 0 && n.toLowerCase().indexOf(clave) !== -1) {
      return path.join(baseDir, n);
    }
  }
  var creada = path.join(baseDir, nombreCanonico);
  await fsp.mkdir(creada, { recursive: true });
  return creada;
}

/**
 * Abre el diálogo nativo para elegir el PDF que entrega la IPS y lo copia a la
 * ruta del backend por año:
 *   <empresa>/3. Gestión de la Salud/3.1.4 Evaluaciones médicas/
 *             3.1.4.1. Certificados de Aptitud Medica/<AÑO del examen>/
 * El año viene del formulario (fecha del examen); si no hay fecha, el año actual.
 * Nunca pisa un archivo existente: agrega " (1)", " (2)"… antes de la extensión.
 */
async function _handlerAdjuntar(p) {
  try {
    var empresa = _texto(p.empresaId);
    if (!empresa) return _error('EMPRESA_REQUERIDA', 'Falta la empresa activa.');
    if (typeof _getCompanyRootPath !== 'function') return _error('NO_CONFIG', 'Ruta de empresa no disponible.');

    var root = await _getCompanyRootPath(empresa);
    if (!root) return _error('NO_COMPANY', 'Empresa no configurada.');

    var dirSalud = await _resolverSubcarpeta(root, '3.', 'salud', '3. Gestión de la Salud');
    var dir314   = await _resolverSubcarpeta(dirSalud, '3.1.4', 'evaluaciones', '3.1.4 Evaluaciones médicas');
    var dir3141  = await _resolverSubcarpeta(dir314, '3.1.4.1', 'aptitud', '3.1.4.1. Certificados de Aptitud Medica');

    var anio = parseInt(p.anio, 10);
    if (!anio || anio < 1900 || anio > 2100) anio = new Date().getFullYear();
    var dirAnio = path.join(dir3141, String(anio));
    await fsp.mkdir(dirAnio, { recursive: true });

    var elegido = await dialog.showOpenDialog({
      title: 'Selecciona el certificado de aptitud (PDF de la IPS)',
      properties: ['openFile'],
      filters: [
        { name: 'Certificado de aptitud', extensions: ['pdf'] },
        { name: 'Imagen escaneada', extensions: ['png', 'jpg', 'jpeg'] },
        { name: 'Todos los archivos', extensions: ['*'] }
      ]
    });
    if (elegido.canceled || !elegido.filePaths || !elegido.filePaths.length) {
      return _error('CANCELADO', 'Selección cancelada.');
    }

    var src = elegido.filePaths[0];
    var nombre = path.basename(src);
    var dest = path.join(dirAnio, nombre);
    if (fs.existsSync(dest)) {
      var ext = path.extname(nombre);
      var base = nombre.slice(0, nombre.length - ext.length);
      var n = 1;
      do {
        dest = path.join(dirAnio, base + ' (' + n + ')' + ext);
        n++;
      } while (fs.existsSync(dest) && n < 1000);
    }
    await fsp.copyFile(src, dest);
    console.log('[' + MOD + '] Certificado adjuntado: ' + dest);
    return { success: true, path: dest, fileName: path.basename(dest), anio: String(anio) };
  } catch (e) {
    console.error('[' + MOD + '] Error adjuntando certificado:', e.message);
    return _error('ADJUNTAR_ERROR', e.message);
  }
}

// ---------- Lectura de datos del certificado PDF de la IPS (📦768) ----------

/** dd/mm/yyyy (o dd-mm-yyyy) → ISO yyyy-mm-dd. '' si no calza. */
function _fechaAISO(fecha) {
  var m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(_texto(fecha));
  if (!m) return '';
  var d = m[1], me = m[2], a = m[3];
  if (parseInt(me, 10) > 12) { var tmp = d; d = me; me = tmp; } /* tolera mm/dd */
  return a + '-' + ('0' + me).slice(-2) + '-' + ('0' + d).slice(-2);
}

/** "Evaluación Médica de Ingreso" → 'Preingreso' (el catálogo del formulario usa
 *  Preingreso como tipo canónico; la IPS lo llama "de Ingreso"). */
function _normalizarTipo(t) {
  var t2 = _texto(t).toUpperCase();
  if (t2.indexOf('PREINGRESO') !== -1) return 'Preingreso';
  if (t2.indexOf('INGRESO') !== -1 && t2.indexOf('REINGRESO') === -1) return 'Preingreso';
  for (var i = 0; i < TIPOS_VALIDOS.length; i++) {
    if (t2.indexOf(TIPOS_VALIDOS[i].toUpperCase()) !== -1) return TIPOS_VALIDOS[i];
  }
  if (t2.indexOf('PERIÓDIC') !== -1 || t2.indexOf('PERIODIC') !== -1) return 'Periódico';
  if (t2.indexOf('RETIRO') !== -1 || t2.indexOf('EGRESO') !== -1) return 'Retiro';
  return '';
}

/* ══════════════ Lectura del certificado (📦1159) ══════════════
   El formato que emiten las IPS cambió: el rótulo de la fecha ya no lleva dos
   puntos ni el valor en la misma línea, el tipo de evaluación pasó a casillas,
   el nombre y la cédula quedaron en la misma línea y el concepto cambió de
   rótulo. Estas funciones leen los DOS formatos y, cuando algo no se puede
   leer, lo dejan VACÍO y lo reportan en `faltantes`: un dato inventado se
   guardaría sin que nada lo frene. */

/** Sin acentos, para comparar rótulos que las IPS escriben con o sin tilde. */
function _sinAcentos(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/* Las 7 casillas de "TIPO DE EVALUACIÓN REALIZADA", en el orden del PDF, con el
   valor del catálogo de la base. */
var _CASILLAS_TIPO = [
  { frase: 'Ingreso', db: 'Preingreso' },
  { frase: 'Periódica programada', db: 'Periódico' },
  { frase: 'Cambio de ocupación', db: 'Cambio de Ocupación' },
  { frase: 'Retorno laboral', db: 'Retorno al Trabajo' },
  { frase: 'Post incapacidad', db: 'Post-Incapacidad' },
  { frase: 'Egreso', db: 'Retiro' },
  { frase: 'Seguimiento', db: 'Seguimiento' }
];

/**
 * Lee la casilla marcada de una línea de casillas.
 * Devuelve null si la línea no trae ninguna opción conocida, '' si trae
 * opciones pero la marca es ambigua (ninguna o más de una) y el valor del
 * catálogo cuando hay exactamente una marcada. NUNCA adivina.
 */
function _casillaMarcada(linea) {
  var plano = _sinAcentos(linea).toUpperCase();
  var halladas = [];
  for (var i = 0; i < _CASILLAS_TIPO.length; i++) {
    var frase = _sinAcentos(_CASILLAS_TIPO[i].frase).toUpperCase();
    var idx = plano.indexOf(frase);
    if (idx >= 0) halladas.push({ db: _CASILLAS_TIPO[i].db, ini: idx, fin: idx + frase.length });
  }
  if (!halladas.length) return null;
  halladas.sort(function (a, b) { return a.ini - b.ini; });
  var marcadas = [];
  var desde = 0;
  for (var j = 0; j < halladas.length; j++) {
    if (/[X✓✔☑☒✗✘]/.test(plano.slice(desde, halladas[j].ini))) marcadas.push(halladas[j].db);
    desde = halladas[j].fin;
  }
  return marcadas.length === 1 ? marcadas[0] : '';
}

/** Tipo de evaluación leído de las casillas que siguen al rótulo. */
function _tipoDesdeCasillas(t) {
  var m = /TIPO\s+DE\s+EVALUACI[OÓ]N\s+REALIZADA/i.exec(t);
  if (!m) return '';
  var lineas = t.slice(m.index + m[0].length).split('\n');
  for (var i = 0; i < lineas.length && i < 6; i++) {
    var r = _casillaMarcada(lineas[i]);
    if (r !== null) return r; /* la primera línea con opciones decide, aunque sea ambigua */
  }
  return '';
}

/**
 * Fecha de atención: el rótulo puede venir con o sin dos puntos y el valor puede
 * estar en la misma línea o algunas líneas más abajo. La ventana se corta en
 * "1. DATOS DEL PACIENTE" y en "FECHA DE NAC" para no confundirla con la fecha
 * de nacimiento, y nunca se mira el documento entero.
 */
function _fechaDesdeRotulo(t) {
  var m = /FECHA\s+DE\s+ATENCI[OÓ]N\s*:?/i.exec(t);
  if (!m) return '';
  var resto = t.slice(m.index + m[0].length);
  var corte = resto.search(/\d+\.\s*DATOS\s+DEL\s+PACIENTE|FECHA\s+DE\s+NAC/i);
  if (corte >= 0) resto = resto.slice(0, corte);
  if (resto.length > 400) resto = resto.slice(0, 400);
  var f = /(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4})/.exec(resto);
  return f ? _fechaAISO(f[1]) : '';
}

/**
 * Recomendaciones laborales: el rótulo puede venir con o sin dos puntos. El
 * bloque termina en "MANEJO EPS" o en el concepto; si el PDF no trae ninguno de
 * esos cortes, el tope de las firmas y el de 20 líneas evitan que se trague el
 * resto del documento.
 */
function _recomendacionesDesdeRotulo(t) {
  var m = /RECOMENDACIONES\s+LABORALES\s*:?[ \t]*/i.exec(t);
  if (!m) return '';
  var bloque = t.slice(m.index + m[0].length);
  /* 📦1222 — también se corta en el rótulo de RESTRICCIONES: si no, el
     bloque de recomendaciones se traga las restricciones y la app las
     muestra como si fueran recomendaciones. */
  var corte = bloque.search(/\n\s*MANEJO\s+EPS|\n\s*\d+\.\s*CONCEPTO|\n\s*CONCEPTO\s+M[EÉ]DICO|\n\s*(?:\d+\.\s*)?RESTRICCIONES/i);
  if (corte >= 0) bloque = bloque.slice(0, corte);
  var firma = bloque.search(/\n\s*(FIRMA|P[ÁA]GINA\s+\d|LICENCIA|RECIB[IÍ]\s+COPIA)/i);
  if (firma >= 0) bloque = bloque.slice(0, firma);
  var lineas = bloque.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
  if (lineas.length > 20) lineas = lineas.slice(0, 20);
  return lineas.join('\n');
}

/**
 * Texto del concepto: el rótulo largo ("CONCEPTO MÉDICO OCUPACIONAL", con o sin
 * numeral y con o sin dos puntos) o el corto ("Concepto Médico:"). El valor
 * puede venir en la misma línea o en la siguiente.
 */
function _textoConcepto(t) {
  var m = /\d+\.\s*CONCEPTO\s+M[EÉ]DICO\s+OCUPACIONAL\s*:?[ \t]*([^\n]*)/i.exec(t);
  if (m) {
    var v = (m[1] || '').trim();
    if (v) return v;
    var sig = t.slice(m.index + m[0].length).split('\n');
    for (var i = 0; i < sig.length && i < 4; i++) {
      var l = sig[i].trim();
      if (!l) continue;
      var m2 = /^Concepto\s+M[eé]dico\s*:\s*(.+)$/i.exec(l);
      return m2 ? m2[1].trim() : '';
    }
  }
  var m3 = /Concepto\s+M[eé]dico\s*:\s*([^\n]+)/i.exec(t);
  if (m3) return m3[1].trim();
  var m4 = /CONCEPTO\s+M[EÉ]DICO\s+OCUPACIONAL\s*:\s*([^\n]+)/i.exec(t);
  if (m4) return m4[1].trim();
  return '';
}

/**
 * Texto del concepto → valor del catálogo. El orden importa: "SIN RESTRICCIONES"
 * es APTO (así lo describe el propio catálogo de la vista) y se revisa ANTES
 * que "RESTRICCIONES"; "NO APTO" se revisa antes que "APTO".
 */
function _conceptoDb(texto) {
  var c = _sinAcentos(texto).toUpperCase();
  if (!c) return '';
  if (c.indexOf('NO APTO') !== -1) return 'NO APTO';
  if (c.indexOf('APLAZADO') !== -1) return 'APLAZADO';
  if (c.indexOf('SIN RESTRICCION') !== -1) return 'APTO';
  if (c.indexOf('RECOMENDACION') !== -1 || c.indexOf('RESTRICCION') !== -1) return 'APTO CON RECOMENDACIONES';
  if (c.indexOf('APTO') !== -1) return 'APTO';
  return '';
}

/* Los 8 campos que devuelve el extractor, en el orden del formulario. */
var _CAMPOS_CERTIFICADO = [
  'trabajador', 'cedula', 'cargo', 'tipo', 'ips', 'fechaExamen', 'conceptoDb', 'recomendaciones'
];

/**
 * Extrae los campos del formato "CONCEPTO OCUPACIONAL" que emiten las IPS.
 * Lee el formato viejo (probado con Comfamiliar Atlántico) y el formato nuevo
 * (📦1159). Tolerante: devuelve solo lo que encuentre y agrega `faltantes` con
 * lo que no pudo leer, para que la vista lo diga en vez de callarlo.
 * El texto llega de RemisionUtils.extractTextFromPDF (misma utilidad que usa el
 * submódulo de restricciones médicas).
 */
function extraerDatosCertificado(text) {
  var t = String(text || '').replace(/\r/g, '');
  var d = { trabajador: '', cedula: '', cargo: '', tipo: '', ips: '', fechaExamen: '', conceptoDb: '', recomendaciones: '', empleador: '', empresaUsuaria: '' };
  var m;

  if ((m = /DOCUMENTO\s*:\s*([A-Za-z]{1,3})[\s.]*([\d.,]+)/i.exec(t))) d.cedula = m[2].replace(/[.,]/g, '');
  /* 📦1159 — el nombre: no codicioso, corta en "DOCUMENTO:" o en el fin de línea
     (el formato nuevo trae nombre y cédula en la misma línea). Red de
     seguridad: si lo capturado trae "DOCUMENTO" o una corrida de dígitos, es un
     nombre contaminado y se descarta: se guardaría sin que nada lo frene. */
  if ((m = /PACIENTE\s*:\s*([^\n]+?)\s*(?:DOCUMENTO\s*:|\n|$)/i.exec(t))) {
    var nom = m[1].trim();
    if (!/DOCUMENTO/i.test(nom) && !/\d{3,}/.test(nom)) d.trabajador = nom;
  }
  if ((m = /Cargo\s*:\s*([^\n]+?)(?:\s+Fecha de atenci[oó]n|\n|$)/i.exec(t))) d.cargo = m[1].trim();
  if ((m = /Evaluaci[oó]n Ocupacional\s*:\s*([^\n]+?)(?:\s+Fecha de atenci[oó]n|\n|$)/i.exec(t))) d.tipo = _normalizarTipo(m[1]);
  if (!d.tipo) d.tipo = _tipoDesdeCasillas(t);
  d.fechaExamen = _fechaDesdeRotulo(t);
  d.recomendaciones = _recomendacionesDesdeRotulo(t);
  d.conceptoDb = _conceptoDb(_textoConcepto(t));
  /* 📦1160 — a qué empresa pertenece el trabajador. El PDF lo dice en
     "2. DATOS DEL EMPLEADOR": "Empleador: <razón social> NIT: <número>". No
     todas las IPS lo ponen, y el NIT no se copia (la app no guarda NIT de las
     empresas): solo el nombre. */
  d.empleador = _empresaDesdeRotulo(t, /^\s*Empleador\s*:\s*(.+)$/im);
  d.empresaUsuaria = _empresaDesdeRotulo(t, /^\s*Empresa\s+usuaria\s*(?:\(\s*en\s*mis[ií]on\s*\)\s*)?:\s*(.+)$/im);
  /* IPS: la primera línea con texto que no sea un rótulo del formato. El guard
     viejo solo descartaba la que dijera "concepto"; con el formato nuevo la
     primera línea puede ser "ORDEN Nº" y se guardaría como IPS. */
  var lineas = t.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
  for (var i = 0; i < lineas.length && i < 8; i++) {
    var l = lineas[i];
    if (/concepto/i.test(l)) continue;
    if (/^(ORDEN|NIT|FECHA\s+DE|DIRECCI[OÓ]N|EMAIL|TEL[EÉ]FONO|P[ÁA]GINA|C[OÓ]DIGO)/i.test(l)) continue;
    if (!/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(l)) continue; /* sin letras: un número de orden, no una IPS */
    d.ips = l;
    break;
  }

  /* 📦1159 — lo que no se pudo leer, para que la vista lo diga en vez de callarlo. */
  d.faltantes = _CAMPOS_CERTIFICADO.filter(function (k) { return !d[k]; });

  return d;
}

/* ══════════════ Empresa del trabajador (📦1160) ══════════════
   Un certificado de aptitud puede ser de una persona que NO trabaja en la
   empresa que está activa. Antes el módulo guardaba ese certificado como si
   fuera de esta empresa: el registro mentía y el reporte no lo decía. Ahora
   el certificado se contrasta con DOS fuentes — la base de personal (la fuente
   de verdad) y el propio PDF — y si el trabajador es de otra empresa, el
   guardado se bloquea y se dice en cuál empresa está. */

var _SUFIJOS_EMPRESA = ['SAS', 'SA', 'SRL', 'SRLA', 'LTDA', 'CIA', 'LIMITADA', 'EIRL', 'SL', 'SC'];
/* Las palabras que NO distinguen a una empresa de otra: "EMPRESA DEMO" y
   "OTRA EMPRESA" son distintas, y si "EMPRESA" contara, la comparacion las
   tomaria por la misma. */
var _PALABRAS_VACIAS = ['DE', 'DEL', 'LA', 'EL', 'LOS', 'LAS', 'Y', 'E', 'EN', 'PARA',
  'COMPANIA', 'GRUPO', 'EMPRESA', 'SERVICIO', 'SERVICIOS', 'SOCIEDAD',
  'COOPERATIVA', 'INDIVIDUAL'];

/**
 * Nombre de empresa normalizado: sin tildes, sin NIT, sin puntos y sin las
 * palabras que no distinguen a una empresa de otra (S.A.S., "de", "y"...).
 */
function _nombreEmpresa(nombre) {
  var s = _sinAcentos(String(nombre || '')).toUpperCase();
  s = s.replace(/\bNIT\b\.?\s*:?\s*[0-9][0-9\-]*/g, ' ');
  s = s.replace(/[^A-Z0-9 ]+/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

/** Los tokens que de verdad distinguen a una empresa (los de 3+ letras). */
function _tokensEmpresa(nombre) {
  var s = _nombreEmpresa(nombre);
  if (!s) return [];
  var out = [];
  s.split(' ').forEach(function (t) {
    if (!t) return;
    if (_SUFIJOS_EMPRESA.indexOf(t) >= 0) return;
    if (_PALABRAS_VACIAS.indexOf(t) >= 0) return;
    if (t.length < 3) return;
    out.push(t);
  });
  return out;
}

/**
 * ¿Son la misma empresa? "ASEPLUS" y "ASEPLUS CARIBE S.A.S." sí; "ASEL" y
 * "ASEPLUS" no. Se comparan tokens de 4+ letras: un token corto coincidente
 * no prueba nada (p. ej. "EST" en "TEMPOACTIVA EST SAS").
 */
function _mismoEmpresa(a, b) {
  var ta = _tokensEmpresa(a);
  var tb = _tokensEmpresa(b);
  if (!ta.length || !tb.length) return false;
  for (var i = 0; i < ta.length; i++) {
    if (ta[i].length < 4) continue;
    for (var j = 0; j < tb.length; j++) {
      if (tb[j].length < 4) continue;
      if (ta[i] === tb[j]) return true;
    }
  }
  return false;
}

/**
 * Busca al trabajador en la base de personal de TODAS las empresas por su
 * cédula. Devuelve null si la tabla no existe (instalaciones viejas): en ese
 * caso el único dato disponible es el del PDF.
 */
function _buscarEnBasePersonal(cedula) {
  var ced = _normalizarCedula(cedula);
  if (!ced || !_getDb) return null;
  var db = null;
  try { db = _getDb(); } catch (e) { return null; }
  if (!db) return null;
  var filas = [];
  try {
    /* `p.*` y no una lista de columnas: si a la base le falta una columna
       (empresa_usuaria, por ejemplo), la consulta igual funciona. */
    filas = db.prepare(
      "SELECT p.* FROM base_personal p " +
      "WHERE REPLACE(REPLACE(REPLACE(IFNULL(p.cedula,''),'.',''),' ',''),'-','') = ?"
    ).all(ced);
  } catch (e) {
    console.warn('[' + MOD + '] No se pudo consultar base_personal:', e.message);
    return null;
  }
  var nombres = {};
  try {
    var cs = db.prepare('SELECT company_key, display_name FROM companies').all();
    cs.forEach(function (c) { nombres[String(c.company_key || '')] = String(c.display_name || c.company_key || ''); });
  } catch (e) { /* sin tabla companies: se usa la propia key */ }
  return filas.map(function (f) {
    var nombre = ((f.nombres || '') + ' ' + (f.apellidos || '')).trim() || String(f.nombre || '');
    return {
      empresaId: String(f.empresa_id || ''),
      empresa: nombres[String(f.empresa_id || '')] || String(f.empresa_id || ''),
      empresaUsuaria: String(f.empresa_usuaria || ''),
      nombre: nombre,
      cargo: String(f.cargo || '')
    };
  });
}

/**
 * Sin el punto final: los nombres de empresa lo traen ("OTRA EMPRESA S.A.S.")
 * y al armar el mensaje se pondrian dos puntos seguidos.
 */
function _sinPuntoFinal(s) {
  return String(s || '').trim().replace(/\.+$/, '');
}

/**
 * Resuelve de qué empresa es el trabajador y dice si el certificado se puede
 * guardar en la empresa activa.
 *
 * Reglas (en este orden):
 *  1. Si el PDF dice "Empresa usuaria (en misión)" y esa es la empresa activa,
 *     el trabajador está de misión con nosotros: NO se bloquea.
 *  2. Si la cédula está en la base de personal de la empresa activa —o el
 *     trabajador está en misión con esa empresa como usuaria— es de los
 *     nuestros: NO se bloquea.
 *  3. Si la cédula está en la base de OTRAS empresas: es de otra empresa y el
 *     guardado se BLOQUEA.
 *  4. Si no hay dato en la base (cédula nueva o base vieja), manda el PDF: si
 *     el "Empleador" no es la empresa activa, también se bloquea.
 *  5. Si no hay ningún dato: no se puede concluir nada y NO se bloquea.
 */
function _resolverEmpresa(datos, empresaActiva) {
  var activa = _texto(empresaActiva);
  var res = {
    estado: 'sin_dato',
    empresaActiva: activa,
    empresaTrabajador: '',
    empresas: [],
    mensaje: '',
    nota: ''
  };
  if (!activa) return res;

  var cedula = _texto(datos && datos.cedula);
  var empleador = _texto(datos && datos.empleador);
  var usuaria = _texto(datos && datos.empresaUsuaria);

  /* 1 · misión en la empresa activa */
  if (usuaria && _mismoEmpresa(usuaria, activa)) {
    res.estado = 'ok';
    res.empresaTrabajador = activa;
    res.nota = 'El certificado dice que el trabajador está en misión en ' + usuaria + '.';
    return res;
  }

  var base = _buscarEnBasePersonal(cedula);
  var nuestras = [];
  var otras = [];
  if (base && base.length) {
    res.empresas = base.map(function (b) { return b.empresa; });
    base.forEach(function (b) {
      var propia = _mismoEmpresa(b.empresaId, activa) || _mismoEmpresa(b.empresa, activa);
      var enMision = b.empresaUsuaria && _mismoEmpresa(b.empresaUsuaria, activa);
      if (propia || enMision) nuestras.push(b); else otras.push(b);
    });
  }

  if (nuestras.length) {
    res.estado = 'ok';
    res.empresaTrabajador = activa;
    var enMision = nuestras[0].empresaUsuaria && _mismoEmpresa(nuestras[0].empresaUsuaria, activa);
    if (enMision) res.nota = 'Está registrado como trabajador en misión de ' + activa + '.';
    return res;
  }

  if (otras.length) {
    var donde = otras.map(function (b) { return b.empresa || b.empresaId; }).join(', ');
    res.estado = 'otra_empresa';
    res.empresaTrabajador = donde;
    res.mensaje = 'Este trabajador no pertenece a ' + _sinPuntoFinal(activa) + ': está registrado en ' + _sinPuntoFinal(donde) + '.';
    return res;
  }

  /* 4 · sin dato en la base: manda el PDF */
  if (empleador) {
    if (_mismoEmpresa(empleador, activa)) {
      res.estado = 'ok';
      res.empresaTrabajador = activa;
      return res;
    }
    res.estado = 'otra_empresa';
    res.empresaTrabajador = empleador;
    res.mensaje = 'El certificado es de ' + _sinPuntoFinal(empleador) + ', no de ' + _sinPuntoFinal(activa) + '.';
    return res;
  }

  /* 5 · no hay con qué comparar */
  if (cedula && base) {
    res.estado = 'no_registrado';
    res.mensaje = 'Esta cédula no aparece en la base de personal de ninguna empresa (puede ser un contratista nuevo).';
  }
  return res;
}

/**
 * 📦1160 — ¿este certificado es de la empresa activa? Responde sin guardar
 * nada: la vista lo pregunta al leer el PDF y al escribir la cédula.
 */
function _handlerVerificarEmpresa(payload) {
  var p = payload || {};
  var empresaActiva = _texto(p.empresaId);
  if (!empresaActiva) return _error('VALIDATION', 'empresaId requerido');
  var res = _resolverEmpresa({
    cedula: p.cedula,
    empleador: p.empleador,
    empresaUsuaria: p.empresaUsuaria
  }, empresaActiva);
  return { success: true, data: res };
}

/**
 * Nombre de empresa que sigue a un rótulo del PDF. Se quita el NIT (la app no
 * guarda NIT de las empresas) y lo que queda de los dos puntos.
 */
function _empresaDesdeRotulo(t, re) {
  var m = re.exec(t);
  if (!m) return '';
  var v = String(m[1] || '')
    .replace(/\bNIT\b\.?\s*:?\s*[0-9][0-9\-]*/gi, ' ')
    .replace(/\bNIT\b/gi, ' ')
    .replace(/[:|;,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return v;
}

async function _handlerExtraer(pdfPath) {
  try {
    var ruta = _texto(pdfPath);
    if (!ruta) return _error('PDF_REQUERIDO', 'Falta la ruta del PDF.');
    if (!fs.existsSync(ruta)) return _error('NO_EXISTE', 'No se encontró el archivo.');
    if (!/\.pdf$/i.test(ruta)) return _error('NO_PDF', 'El archivo no es un PDF.');

    var RemisionUtils = require('../utils/remisionUtils.js');
    var texto = await new RemisionUtils().extractTextFromPDF(ruta);
    var data = extraerDatosCertificado(texto);
    if (!data.trabajador && !data.cedula) {
      return _error('FORMATO_NO_RECONOCIDO', 'No se reconoció el formato del certificado. Llena los datos a mano.');
    }
    return { success: true, data: data };
  } catch (e) {
    console.error('[' + MOD + '] Error extrayendo certificado:', e.message);
    return _error('EXTRAER_ERROR', e.message);
  }
}

// ---------- Registro de los canales ----------
function registerEvaluacionesMedicasHandlers(app, deps) {
  _getDb = (deps && deps.getDb) ? deps.getDb : null;
  _getCompanyRootPath = (deps && deps.getCompanyRootPath) ? deps.getCompanyRootPath : null;

  ipcMain.handle('evaluaciones-medicas:listar', async function (event, payload) {
    var p = payload || {};
    return _handlerListar(p.empresaId);
  });

  ipcMain.handle('evaluaciones-medicas:guardar', async function (event, payload) {
    var p = payload || {};
    return _handlerGuardar(p.empresaId, p.certificado || p);
  });

  ipcMain.handle('evaluaciones-medicas:eliminar', async function (event, payload) {
    var p = payload || {};
    return _handlerEliminar(p.empresaId, p.id);
  });

  ipcMain.handle('evaluaciones-medicas:adjuntar-certificado', async function (event, payload) {
    var p = payload || {};
    return _handlerAdjuntar(p);
  });

  ipcMain.handle('evaluaciones-medicas:extraer-certificado', async function (event, payload) {
    var p = payload || {};
    return _handlerExtraer(p.pdfPath);
  });

  /* 📦1160 — dice de qué empresa es el certificado, sin guardar nada. */
  ipcMain.handle('evaluaciones-medicas:verificar-empresa', async function (event, payload) {
    var p = payload || {};
    return _handlerVerificarEmpresa(p);
  });

  console.log('[' + MOD + '] Handlers registrados: evaluaciones-medicas:listar/guardar/eliminar/adjuntar-certificado/extraer-certificado/verificar-empresa');
}

module.exports = {
  registerEvaluacionesMedicasHandlers: registerEvaluacionesMedicasHandlers,
  SCHEMA_SQL: SCHEMA_SQL,
  MIGRATIONS_SQL: MIGRATIONS_SQL,
  _handlerListar: _handlerListar,
  _handlerGuardar: _handlerGuardar,
  _handlerEliminar: _handlerEliminar,
  _handlerAdjuntar: _handlerAdjuntar,
  _handlerExtraer: _handlerExtraer,
  _handlerVerificarEmpresa: _handlerVerificarEmpresa,
  _resolverSubcarpeta: _resolverSubcarpeta,
  extraerDatosCertificado: extraerDatosCertificado,
  _validar: _validar,
  _resolverEmpresa: _resolverEmpresa,
  _mismoEmpresa: _mismoEmpresa,
  _buscarEnBasePersonal: _buscarEnBasePersonal,
  TIPOS_VALIDOS: TIPOS_VALIDOS,
  CONCEPTOS_VALIDOS: CONCEPTOS_VALIDOS
};
