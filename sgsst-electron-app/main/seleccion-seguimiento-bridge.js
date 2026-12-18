// main/seleccion-seguimiento-bridge.js
// 📦1152 · ST-09 · Seguimiento de procesos de selección
// Bridge IPC del módulo "Selección y Contratación" de K+AIR.
//
// Especificación: ST-09 "Seguimiento de Selección" (Equipo Producto & UX,
// 2-dic-2026). Este archivo implementa el cap. 4 (modelo de datos), el cap. 5
// (contratos IPC), el cap. 7 (lógica de negocio) y el cap. 8 (migración desde
// la hoja "PROCESO DE SELECCION").
//
// PATRÓN
//   - Mismo patrón que main/gestion-humana-bridge.js: registerX.init(ipcMain)
//     y registerX(app, deps) para que los tests inyecten un mock.
//   - Respuesta { success, data } / { success: false, error }.
//   - Los canales son camelCase (como getCapacitaciones, getBandeja) y quedan
//     RESERVADOS a este módulo: no se toca ningún canal existente.
//
// PRIVACIDAD (cap. 10.3)
//   - Los logs NUNCA imprimen cédula, celular ni correo: solo ids y conteos.

'use strict';

const MOD = 'K+AIRSEL';

// ═══════════════════════════════════════════════════════════════════
// CONSTANTES DE CONFIGURACIÓN (cap. 7.5)
// Los tres supuestos del cap. 2.3 fueron CONFIRMADOS por el owner el
// 2-dic-2026: APTO = puntaje · ESTADO = próximo contacto · EXA-dd-mm =
// exámenes programados. Si mañana cambian, se toca SOLO este bloque.
// ═══════════════════════════════════════════════════════════════════

// El orden del enum es el orden del proceso y del tablero (cap. 4.2).
// 📦1210 · El flujo son 6 etapas: Memo → Entrevista → Pruebas → Apto →
// Exámenes → Contratado. La etapa "Por contactar" desaparece: el paso 2
// del proceso es PROGRAMAR LA ENTREVISTA (decision del owner, 16-dic-2026).
const SELECCION_ETAPAS = [
  'memo', 'entrevista', 'pruebas', 'apto', 'examenes', 'contratacion'
];

// 📦1210 · Una etiqueta por etapa del tablero: las columnas del tablero y
// las etapas del proceso son la misma lista (6 de 6).
const ETIQUETA_ETAPA = {
  memo: '1 Memo por recibir',
  entrevista: '2 Entrevista',
  pruebas: '3 Pruebas',
  apto: '4 Apto por definir',
  examenes: '5 Exámenes médicos',
  contratacion: '6 Contratado'
};

// Etiqueta corta de la etapa (la que va en la columna "Avance" de la tabla).
const ETIQUETA_ETAPA_CORTA = {
  memo: 'Memo',
  entrevista: 'Entrevista',
  pruebas: 'Pruebas',
  apto: 'Definir apto',
  examenes: 'Exámenes',
  contratacion: 'Contratado'
};

// 📦1214 · La etapa como se nombra dentro de un mensaje ("La etapa \"Exámenes
// médicos\" está programada para el ..."). La de la tabla dice "Contratado",
// que dentro de una frase queda raro.
const ETIQUETA_ETAPA_MENSAJE = {
  memo: 'Memo por recibir',
  entrevista: 'Entrevista',
  pruebas: 'Pruebas',
  apto: 'Apto por definir',
  examenes: 'Exámenes médicos',
  contratacion: 'Contratación'
};

const ESTADOS_ETAPA = ['pendiente', 'en_curso', 'programado', 'realizado'];

// Orden de avance de una etapa. El importador NUNCA retrocede un estado
// ya realizado (cap. 8.4): solo lo sube.
const ORDEN_ESTADO_ETAPA = {
  pendiente: 0,
  en_curso: 1,
  programado: 2,
  realizado: 3
};

const SEMANTICA_APTO = 'PUNTAJE';                 // | 'CLASIFICACION'
const PATRON_ETIQUETA_EXAMEN = /^EXA-(\d{2})-(\d{2})$/;
const FECHA_PROVISIONAL_IMPORT = true;
const FORMATO_FECHA_UI = 'dd/mm/yyyy';
const FORMATO_CHIP_CONTACTO = 'dd-mm';
const PAGINACION = 25;
const DEBOUNCE_BUSQUEDA_MS = 260;
const SKELETON_MINIMO_MS = 550;
const PREFIJO_WHATSAPP = '57';

// 📦1153 · Motivos de baja. La lista es la fuente de verdad: la vista la recibe
// en getSeleccionSeguimiento y no la duplica. "Otro" obliga a escribir el detalle.
const MOTIVOS_BAJA = [
  'Retiro voluntario del candidato',
  'No superó las pruebas',
  'No aprobó la entrevista',
  'No apto en el examen médico',
  'Error de digitación',
  'Registro duplicado',
  'Otro'
];

// Cabeceras literales del CSV de la hoja (cap. 7.7). El export reproduce
// estas 11 columnas para que el archivo se pueda reabrir en Sheets.
const CSV_ENCABEZADO = [
  'FECHA INICIO', 'NOMBRE ASPIRANTE', 'CEDULA', 'CELULAR', 'CORREO', 'CARGO',
  'PRUEBAS', 'ENTREVISTA', 'APTO', 'ESTADO', 'OBSERVACION'
];

// 📦1210 · La columna "Avance" de la tabla dibuja UN punto por etapa del
// flujo (las 6): verde = hecho, azul = la etapa actual, azul claro = hay
// algo agendado y gris = pendiente. La lista vive en la vista
// (modules/gestion-humana/seleccion/index.js · ETAPAS_FLUJO) y aqui el
// orden de las etapas es SELECCION_ETAPAS: una sola fuente por proceso.

let _getDb = null;
let _validateSession = null;
let _app = null;
let _crypto = null;

// ═══════════════════════════════════════════════════════════════════
// UTILIDADES
// ═══════════════════════════════════════════════════════════════════

function _ok(data) {
  return { success: true, data: data || {} };
}

// 📦1174 · El extractor del informe se carga LA PRIMERA VEZ que se usa:
// pdfjs-dist pesa y no hace falta para abrir el modulo de seleccion.
var _extractorPrueba = null;
async function _extraerPruebaPsicoBuffer(buf) {
  if (!_extractorPrueba) {
    try {
      _extractorPrueba = require('../utils/seleccionPruebaPdf.js');
    } catch (e) {
      _extractorPrueba = null;
      return { success: false, error: { code: 'NO_EXTRACTOR', message: 'No se pudo cargar el lector de informes.' } };
    }
  }
  return _extractorPrueba.extraerPruebaPsicoBuffer(buf);
}

// 📦1175 · El motor de los parametros de aceptacion se carga LAZY: el
// modulo de seleccion abre sin el y no necesita el motor hasta que se
// lee un informe o se escriben los parametros.
var _motorPerfil = null;
function _motor() {
  if (!_motorPerfil) {
    try { _motorPerfil = require('../utils/seleccionPerfilAceptacion.js'); }
    catch (e) { _motorPerfil = null; }
  }
  return _motorPerfil;
}

function _err(code, message, extra) {
  var e = { success: false, error: { code: code, message: message } };
  if (extra) e.error.extra = extra;
  return e;
}

// Log del módulo: [K+AIRSEL][SEGUIMIENTO][ACCION] [ESTADO] detalle
// El detalle NUNCA lleva cédula, celular ni correo (cap. 10.3).
function _log(accion, estado, detalle) {
  var linea = '[K+AIRSEL][SEGUIMIENTO][' + accion + '] [' + estado + ']';
  if (detalle) linea += ' ' + detalle;
  console.log(linea);
}

function _newId(prefijo) {
  if (!_crypto) {
    try { _crypto = require('crypto'); } catch (e) { _crypto = null; }
  }
  var hex = '';
  if (_crypto && typeof _crypto.randomBytes === 'function') {
    try { hex = _crypto.randomBytes(5).toString('hex'); } catch (e) { hex = ''; }
  }
  if (!hex) {
    hex = '';
    for (var i = 0; i < 10; i++) {
      hex += Math.floor(Math.random() * 16).toString(16);
    }
  }
  return prefijo + hex;
}

function _ahora() {
  return new Date().toISOString();
}

function _hoyIso(fechaIso) {
  if (fechaIso) return String(fechaIso).substring(0, 10);
  var d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

// Espacios colapsados: la hoja trae nombres con espacios simples, pero un
// CSV exportado desde Sheets puede traer dobles. Se normaliza UNA vez.
function _normEspacios(valor) {
  if (valor == null) return '';
  return String(valor).replace(/\s+/g, ' ').trim();
}

function _soloDigitos(valor) {
  if (valor == null) return '';
  return String(valor).replace(/\D/g, '');
}

function _esEmail(valor) {
  if (!valor) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(valor).trim());
}

// "23/11/2026" -> "2026-11-23". Acepta también dd-mm-aaaa y dd/mm/aaaa.
function _fechaIso(valor) {
  if (!valor) return null;
  var s = String(valor).trim();
  if (!s) return null;
  var m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
  if (m) {
    var d = parseInt(m[1], 10), mm = parseInt(m[2], 10), y = parseInt(m[3], 10);
    if (mm < 1 || mm > 12 || d < 1 || d > 31) return null;
    return y + '-' + String(mm).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  return null;
}

// 📦1214 · "2026-12-18" -> "18/12/2026" (para los mensajes al usuario).
function _fechaLarga(iso) {
  var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(iso || '');
  return m[3] + '/' + m[2] + '/' + m[1];
}

// 📦1216 · La hora opcional en 24 h ("HH:MM"). Vacia o invalida -> null.
function _horaIso(valor) {
  if (valor == null) return null;
  var s = String(valor).trim();
  if (!s) return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) return null;
  return s;
}

// "30-11" + anio -> "2026-11-30" (cap. 8.2, columna J).
function _fechaCortaIso(valor, anio) {
  if (!valor) return null;
  var s = String(valor).trim();
  var m = s.match(/^(\d{1,2})[-\/](\d{1,2})$/);
  if (!m) return null;
  var d = parseInt(m[1], 10), mm = parseInt(m[2], 10);
  if (mm < 1 || mm > 12 || d < 1 || d > 31) return null;
  var y = parseInt(anio, 10);
  if (!y || y < 1900 || y > 2200) return null;
  return y + '-' + String(mm).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

// 📦1207 · El PERIODO de una fila o de un Aspirante: "YYYY-MM".
//
// El periodo es el mes del PROCESO: lo da la PESTANA del archivo de Excel
// (la columna PERIODO que arma el conversor). Si no hay periodo, se usa el
// mes de la fecha de inicio (trampa 441: son dos cosas distintas).
function _periodoValido(valor) {
  var s = String(valor == null ? '' : valor).trim();
  var m = s.match(/^(\d{4})-(\d{2})$/);
  if (!m) return '';
  var mm = parseInt(m[2], 10);
  if (mm < 1 || mm > 12) return '';
  return m[1] + '-' + m[2];
}

// El periodo de un Aspirante: el de la pestana del archivo y, si no hay, el
// mes de su fecha de inicio.
function _periodoDeAspirante(a) {
  if (!a) return '';
  var p = _periodoValido(a.periodo);
  if (p) return p;
  var f = String(a.fechaInicio || '');
  if (/^\d{4}-\d{2}/.test(f)) return f.substring(0, 7);
  return '';
}

function _diasEntre(desdeIso, hastaIso) {
  var a = Date.parse(desdeIso + 'T00:00:00Z');
  var b = Date.parse(hastaIso + 'T00:00:00Z');
  if (isNaN(a) || isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

// ═══════════════════════════════════════════════════════════════════
// MODELO (cap. 4)
// ═══════════════════════════════════════════════════════════════════

function _etapasVacias() {
  var o = {};
  SELECCION_ETAPAS.forEach(function (e) {
    o[e] = { estado: 'pendiente', fecha: null, resultado: null, nota: null };
  });
  return o;
}

function _etapaVacia() {
  return { estado: 'pendiente', fecha: null, resultado: null, nota: null };
}

// La etapa actual es la PRIMERA incompleta en el orden del enum (cap. 4.6).
function _etapaActual(etapas) {
  for (var i = 0; i < SELECCION_ETAPAS.length; i++) {
    var e = SELECCION_ETAPAS[i];
    var et = etapas && etapas[e];
    if (!et || et.estado !== 'realizado') return e;
  }
  return 'contratacion';
}

// La etapa apto toma el estado derivado del aptoEstado (cap. 8.2):
//   contratado -> realizado · puntaje -> en_curso · pendiente -> pendiente.
// Así DIAZ (puntaje 500) sigue en la columna 4 "Apto por definir" (cap. 4.6).
function _estadoEtapaApto(aptoEstado) {
  if (aptoEstado === 'contratado') return 'realizado';
  // 📦1219 · "apto" y "no_apto" son decisiones YA tomadas (las resolvio el
  // resultado de las pruebas): la etapa esta hecha. En el caso de "no_apto"
  // el proceso TERMINA en esta etapa, pero la etapa no queda pendiente.
  if (aptoEstado === 'apto' || aptoEstado === 'no_apto') return 'realizado';
  if (aptoEstado === 'puntaje') return 'en_curso';
  return 'pendiente';
}

// 📦1174 · El resultado de la prueba psicotécnica vive como JSON en la fila.
// Se devuelve SIEMPRE la misma forma (o null): la vista no adivina.
function _parsePruebaPsico(texto) {
  if (!texto) return null;
  var o = null;
  try { o = JSON.parse(texto); } catch (e) { o = null; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  return o;
}
// 📦1177 · Guardar el informe de la prueba psicotecnica ES hacer la etapa
// "pruebas". Si el informe ya esta guardado pero la etapa quedo "pendiente"
// (registros anteriores a este fix), la etapa se DERIVA del informe: asi la
// tabla, el tablero y el expediente cuentan la misma historia.
function _derivarEtapaPruebas(etapas, pruebaPsico) {
  if (!etapas || !pruebaPsico || !pruebaPsico.veredicto) return false;
  var et = etapas.pruebas;
  if (et && et.estado === 'realizado') return false;
  etapas.pruebas = {
    estado: 'realizado',
    fecha: pruebaPsico.fecha || null,
    resultado: pruebaPsico.veredicto === 'pasa' ? 'PASA' : 'NO PASA',
    nota: 'Derivada del informe de la prueba psicotecnica'
  };
  return true;
}

// 📦1219 · LA ETAPA "APTO POR DEFINIR" SE EJECUTA CON EL RESULTADO DE LAS
// PRUEBAS. Es una DERIVACION (como la etapa Pruebas con el informe): no
// reescribe la fila, la lee con el apto ya resuelto. Asi las filas que YA
// tenian el resultado registrado quedan con su apto definido sin que nadie
// toque nada. Devuelve null cuando el resultado NO decide (el apto lo define
// una persona) o cuando el apto ya esta decidido.
function _derivarEtapaApto(etapas, aptoEstado) {
  if (!etapas) return null;
  var et = etapas.pruebas;
  if (!et || et.estado !== 'realizado' || !et.resultado) return null;
  var decision = _clasificarApto(et.resultado);
  if (!decision) return null;
  // Un apto YA decidido no se pisa: ni el del cliente (el puntaje del
  // archivo) ni el que una persona registro.
  if (aptoEstado && aptoEstado !== 'pendiente') return null;
  var etApto = etapas.apto || {};
  // Una etapa "realizado" es una decision (aunque no tenga resultado).
  if (etApto.estado === 'realizado') return null;
  var texto = String(et.resultado).trim();
  var puntaje = /^\d+$/.test(texto) ? parseInt(texto, 10) : null;
  var resultado = decision === 'apto' ? (texto || 'APTO') : 'NO APTO';
  etapas.apto = {
    estado: 'realizado',
    fecha: et.fecha || null,
    resultado: resultado,
    nota: et.nota == null ? null : et.nota
  };
  return { decision: decision, resultado: resultado, puntaje: puntaje };
}

// 📦1210 · ¿El proceso de seleccion esta CERRADO? Un candidato con APTO
// CONTRATADO que NO tiene nada en marcha ya termino: va a la columna 6
// (Contratado) y su columna AVANCE va toda en verde. Pero si tiene un
// examen AGENDADO (con fecha), el proceso SIGUE: falta coordinar ese
// examen y la firma (cap. 4.6: el KPI "Examenes por coordinar" son
// justamente esos). La regla se mira en el dato real: NO se inventa
// ninguna etapa ni se reescribe lo que registro el cliente.
function _procesoCerrado(aptoEstado, etapas) {
  if (aptoEstado !== 'contratado') return false;
  var e = etapas || {};
  for (var i = 0; i < SELECCION_ETAPAS.length; i++) {
    var et = e[SELECCION_ETAPAS[i]];
    // "programado" = hay fecha en el calendario; "en_curso" = ya empezo.
    if (et && (et.estado === 'programado' || et.estado === 'en_curso')) return false;
  }
  return true;
}

function _rowToAspirante(row) {
  if (!row) return null;
  var etapas = null;
  var etiquetas = [];
  try { etapas = JSON.parse(row.etapas || '{}'); } catch (e) { etapas = {}; }
  try { etiquetas = JSON.parse(row.etiquetas || '[]'); } catch (e) { etiquetas = []; }
  if (!Array.isArray(etiquetas)) etiquetas = [];
  var base = _etapasVacias();
  SELECCION_ETAPAS.forEach(function (e) {
    if (etapas && etapas[e]) {
      base[e] = {
        estado: etapas[e].estado || 'pendiente',
        fecha: etapas[e].fecha || null,
        resultado: etapas[e].resultado == null ? null : etapas[e].resultado,
        nota: etapas[e].nota == null ? null : etapas[e].nota
      };
      // 📦1216 · La hora es OPCIONAL y solo aparece si existe: las etapas
      // viejas conservan exactamente la misma forma de siempre.
      if (etapas[e].hora) base[e].hora = etapas[e].hora;
      // 📦1220 · La evidencia del examen leído tambien viaja con la
      // etapa (si no hay, la etapa queda igual como estaba).
      if (etapas[e].examenMedico) base[e].examenMedico = etapas[e].examenMedico;
    }
  });
  // 📦1177 · El informe de la prueba ES la etapa "pruebas": si ya esta
  // guardado, la etapa se da por realizada (tambien en las filas viejas).
  var pruebaPsico = _parsePruebaPsico(row.prueba_psico);
  _derivarEtapaPruebas(base, pruebaPsico);
  // 📦1219 · Y el resultado de las pruebas EJECUTA la etapa "Apto por
  // definir": si dice APTO (o es un puntaje), el apto queda DEFINIDO y el
  // proceso sigue al paso 5. La decision se deriva al leer (la fila no se
  // reescribe): las filas que ya tenian el resultado registrado tambien
  // quedan con su apto definido.
  var aptoEstado = row.apto_estado || 'pendiente';
  var aptoPuntaje = row.apto_puntaje == null ? null : row.apto_puntaje;
  var aptoDerivado = _derivarEtapaApto(base, aptoEstado);
  if (aptoDerivado) {
    aptoEstado = aptoDerivado.decision === 'apto' ? 'apto' : 'no_apto';
    aptoPuntaje = aptoDerivado.puntaje == null ? null : aptoDerivado.puntaje;
  }
  // 📦1210 · El APTO CONTRATADO sin nada en marcha cierra el proceso de
  // seleccion: el candidato va a la columna 6 (Contratado) y su columna
  // AVANCE va toda en verde. Sin esta regla se quedaba en la columna 3 o
  // 5 del tablero con el badge CONTRATADO (dos verdades en la misma
  // pantalla). Los datos NO se reescriben: el cierre es DERIVADO.
  var procesoCerrado = _procesoCerrado(aptoEstado, base);
  var etapaActual = procesoCerrado ? 'contratacion' : _etapaActual(base);
  // 📦1219 · El NO APTO termina el proceso EN la etapa apto: el candidato no
  // esta en Examenes, esta en el paso 4 con la decision ya tomada.
  if (aptoEstado === 'no_apto') etapaActual = 'apto';
  return {
    id: row.id,
    empresaId: row.empresa_id,
    nombre: row.nombre,
    cedula: row.cedula,
    celular: row.celular,
    correo: row.correo,
    cargo: row.cargo,
    fechaInicio: row.fecha_inicio,
    // 📦1207 · El mes del proceso (la pestana del archivo). Si no hay, el
    // filtro usa el mes de la fecha de inicio.
    periodo: row.periodo || null,
    etapas: base,
    aptoEstado: aptoEstado,
    aptoPuntaje: aptoPuntaje,
    proximoContacto: row.proximo_contacto || null,
    observacion: row.observacion || null,
    etiquetas: etiquetas,
    etapaActual: etapaActual,
    etiquetaActual: ETIQUETA_ETAPA_CORTA[etapaActual] || etapaActual,
    // 📦1210 · El proceso cerrado (APTO CONTRATADO sin nada en marcha) se
    // avisa aparte: la vista lo usa para pintar la columna del tablero, la
    // columna AVANCE y los filtros.
    procesoCerrado: procesoCerrado,
    pruebaPsico: pruebaPsico,
    noContinuaEn: row.no_continua_en || null,
    noContinuaMotivo: row.no_continua_motivo || null,
    noContinuaPor: row.no_continua_por || null,
    noContinua: !!row.no_continua_en,
    eliminadoEn: row.eliminado_en || null,
    eliminadoPor: row.eliminado_por || null,
    motivoBaja: row.motivo_baja || null,
    baja: !!row.eliminado_en,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

// ═══════════════════════════════════════════════════════════════════
// EMPRESA (aislamiento por empresa: cap. 6.6 y QA-13)
// ═══════════════════════════════════════════════════════════════════

function _resolverEmpresa(empresaRef) {
  if (!empresaRef) return null;
  if (!_getDb) return null;
  var db = _getDb();
  if (!db) return null;
  var ref = String(empresaRef).trim();
  if (!ref) return null;
  try {
    var porId = db.prepare('SELECT id, company_key, display_name FROM companies WHERE id = ? LIMIT 1').get(ref);
    if (porId) return porId;
    var bajo = ref.toLowerCase();
    var porNombre = db.prepare(
      'SELECT id, company_key, display_name FROM companies ' +
      'WHERE LOWER(display_name) = ? OR LOWER(company_key) = ? LIMIT 1'
    ).get(bajo, bajo);
    if (porNombre) return porNombre;
  } catch (e) {
    // La tabla companies puede no existir en una BD de pruebas minima:
    // en ese caso se usa el texto recibido tal cual (el aislamiento lo
    // garantiza que sea siempre el mismo valor para una empresa).
    return { id: ref, company_key: ref, display_name: ref };
  }
  return { id: ref, company_key: ref, display_name: ref };
}

// 📦1153 · Por defecto SOLO los activos: un dado de baja no entra en la tabla,
// el tablero, los KPIs ni el export. incluirBajas lo pide el listado de bajas.
function _listarAspirantes(empresaId, opciones) {
  var op = opciones || {};
  var db = _getDb();
  if (!db) return [];
  var sql = 'SELECT * FROM sel_aspirantes WHERE empresa_id = ?';
  if (!op.incluirBajas) sql += ' AND eliminado_en IS NULL';
  sql += ' ORDER BY fecha_inicio DESC, nombre ASC';
  return db.prepare(sql).all(empresaId).map(_rowToAspirante);
}

// Trae el Aspirante exista o no dado de baja: los handlers de mutacion usan
// esto para poder decir "ya está dado de baja" en vez de "no existe".
function _buscarAspirante(id) {
  var db = _getDb();
  if (!db) return null;
  var fila = db.prepare('SELECT * FROM sel_aspirantes WHERE id = ? LIMIT 1').get(id);
  return _rowToAspirante(fila);
}

// 📦1153 · El autor de la baja/restauracion sale de la sesion. Sin token valido
// el registro queda SIN autor y se avisa en el log: es preferible a inventar un
// nombre. El log nunca imprime el motivo (puede traer datos personales).
function _autorDeSesion(token) {
  if (!token || typeof _validateSession !== 'function') {
    _log('AUTOR', 'WARN', 'sin token de sesion: el registro queda sin autor');
    return null;
  }
  try {
    var s = _validateSession(token);
    if (!s || !s.ok || !s.user) {
      _log('AUTOR', 'WARN', 'sesion invalida: el registro queda sin autor');
      return null;
    }
    var u = s.user;
    var nombre = String(u.full_name || u.email || ('usuario ' + u.id) || '').trim();
    return nombre || null;
  } catch (e) {
    _log('AUTOR', 'WARN', 'no se pudo leer la sesion: ' + e.message);
    return null;
  }
}

// 📦1153 · Un dado de baja no se edita ni avanza: primero se restaura.
// 📦1174 · Un proceso cerrado como "No continúa" tampoco: se reabre primero.
function _rechazarSiCerrado(a) {
  if (a && a.baja) {
    return _err('BAJA', 'El aspirante está dado de baja. Restáuralo para modificarlo.');
  }
  if (a && a.noContinua) {
    return _err('NO_CONTINUA',
      'El proceso de este aspirante se cerró como "No continúa". Reabrilo para modificarlo.');
  }
  return null;
}

// 📦1153 · La cedula de un dado de baja sigue ocupando el UNIQUE: el alta se
// rechaza con el motivo real, no con "ya existe".
function _mensajeCedulaBaja(fila) {
  var motivo = fila.motivo_baja ? ' Motivo: ' + fila.motivo_baja + '.' : '';
  return 'Esa cédula está dada de baja en esta empresa.' + motivo +
    ' Restáurala desde "Dados de baja".';
}

// ═══════════════════════════════════════════════════════════════════
// VALIDACIONES (cap. 7.6 · los mismos mensajes en Renderer y en main)
// ═══════════════════════════════════════════════════════════════════

function _validarAspirante(datos, opciones) {
  var op = opciones || {};
  var errores = {};
  var nombre = _normEspacios(datos.nombre);
  if (!nombre) {
    errores.nombre = 'Ingresa el nombre completo del aspirante.';
  } else if (nombre.length < 3 || nombre.length > 80) {
    errores.nombre = 'Ingresa el nombre completo del aspirante.';
  }

  var cedula = _soloDigitos(datos.cedula);
  if (!cedula) {
    errores.cedula = 'Cédula inválida: 6 a 10 dígitos.';
  } else if (cedula.length < 6 || cedula.length > 10) {
    errores.cedula = 'Cédula inválida: 6 a 10 dígitos.';
  } else if (op.buscarDuplicado) {
    var existente = op.buscarDuplicado(cedula);
    if (existente) {
      // 📦1153 · El callback puede devolver un mensaje propio: la cedula de un
      // dado de baja no es "ya existe", es "está dado de baja".
      errores.cedula = (typeof existente === 'string')
        ? existente
        : 'Ya existe un aspirante con esa cédula en esta empresa.';
    }
  }

  var celular = _soloDigitos(datos.celular);
  if (!celular) {
    errores.celular = 'Celular inválido: 10 dígitos que inicien por 3.';
  } else if (celular.length !== 10 || celular.charAt(0) !== '3') {
    errores.celular = 'Celular inválido: 10 dígitos que inicien por 3.';
  }

  var correo = datos.correo ? String(datos.correo).trim().toLowerCase() : '';
  if (correo && !_esEmail(correo)) {
    errores.correo = 'Correo electrónico inválido.';
  }

  if (!_normEspacios(datos.cargo)) {
    errores.cargo = 'Selecciona o escribe el cargo de la vacante.';
  }

  var fecha = _fechaIso(datos.fechaInicio);
  if (!fecha) {
    errores.fechaInicio = 'La fecha de inicio no puede ser futura.';
  } else if (fecha > _hoyIso()) {
    errores.fechaInicio = 'La fecha de inicio no puede ser futura.';
  }

  if (datos.aptoEstado === 'puntaje') {
    var puntaje = datos.aptoPuntaje;
    if (puntaje === '' || puntaje == null) {
      errores.aptoPuntaje = 'El puntaje debe ser un número mayor o igual a 0.';
    } else if (!/^\d+$/.test(String(puntaje).trim())) {
      errores.aptoPuntaje = 'El puntaje debe ser un número mayor o igual a 0.';
    } else if (parseInt(puntaje, 10) < 0) {
      errores.aptoPuntaje = 'El puntaje debe ser un número mayor o igual a 0.';
    }
  }

  return { ok: Object.keys(errores).length === 0, errores: errores };
}

// ═══════════════════════════════════════════════════════════════════
// KPIs (cap. 7.3) Y RESUMEN DE EVENTOS (cap. 7.4)
// ═══════════════════════════════════════════════════════════════════

// El mes más reciente con datos (defecto del filtro de período, cap. 6.3).
function _periodoPorDefecto(aspirantes) {
  var meses = {};
  (aspirantes || []).forEach(function (a) {
    var p = _periodoDeAspirante(a);
    if (p) meses[p] = true;
  });
  var lista = Object.keys(meses).sort();
  return lista.length ? lista[lista.length - 1] : null;
}

function _periodosDisponibles(aspirantes) {
  var set = {};
  (aspirantes || []).forEach(function (a) {
    var p = _periodoDeAspirante(a);
    if (p) set[p] = true;
  });
  return Object.keys(set).sort().reverse();
}

function _kpis(aspirantes, periodo) {
  var lista = aspirantes || [];
  var mes = lista;
  if (periodo === 'todos' || periodo === 'TODOS') {
    mes = lista;
  } else if (periodo) {
    mes = lista.filter(function (a) {
      return _periodoDeAspirante(a) === periodo;
    });
  } else {
    var porDefecto = _periodoPorDefecto(lista);
    if (porDefecto) {
      mes = lista.filter(function (a) {
        return _periodoDeAspirante(a) === porDefecto;
      });
    }
  }
  var nPruebas = 0, nExamenes = 0, nContratados = 0;
  mes.forEach(function (a) {
    var etapas = a.etapas || {};
    // 📦1174 · Un proceso cerrado no tiene pruebas ni exámenes pendientes.
    if (a.noContinua) return;
    if (a.aptoEstado === 'contratado') nContratados++;
    // 📦1210 · Un proceso cerrado (APTO CONTRATADO sin nada en marcha) ya
    // termino: no queda ninguna prueba ni examen por coordinar. El que
    // tiene un examen AGENDADO sigue en el flujo y si cuenta.
    if (a.procesoCerrado) return;
    if (!etapas.pruebas || etapas.pruebas.estado !== 'realizado') nPruebas++;
    if (a.aptoEstado === 'contratado' &&
        (!etapas.examenes || etapas.examenes.estado !== 'realizado')) nExamenes++;
  });
  return {
    aspirantesMes: mes.length,
    pruebasPendientes: nPruebas,
    examenesPorCoordinar: nExamenes,
    contratados: nContratados
  };
}

// Recordatorios de la Fase 3 (cap. 7.4). Cuenta los EXAMENES programados:
// los que caen en la ventana de 7 dias alrededor de hoy son "proximos" y los
// que se quedaron atras (mas de 7 dias) son "vencidos".
function _eventosResumen(aspirantes, hoyIso) {
  var hoy = hoyIso || _hoyIso();
  var proximos = 0, vencidos = 0;
  (aspirantes || []).forEach(function (a) {
    var ex = a.etapas && a.etapas.examenes;
    if (!ex || ex.estado !== 'programado' || !ex.fecha) return;
    var dif = _diasEntre(hoy, ex.fecha);
    if (dif == null) return;
    if (Math.abs(dif) <= 7) proximos++;
    else if (dif < 0) vencidos++;
  });
  return { proximos7dias: proximos, vencidos: vencidos };
}

// ═══════════════════════════════════════════════════════════════════
// FILTROS (los mismos criterios que aplica la vista)
// ═══════════════════════════════════════════════════════════════════

function _filtrar(aspirantes, filtros) {
  var f = filtros || {};
  var lista = (aspirantes || []).slice();

  if (f.periodo && f.periodo !== 'todos' && f.periodo !== 'TODOS') {
    lista = lista.filter(function (a) {
      return _periodoDeAspirante(a) === f.periodo;
    });
  }
  if (f.cargo) {
    var cargo = String(f.cargo).toLowerCase();
    lista = lista.filter(function (a) {
      return (a.cargo || '').toLowerCase() === cargo;
    });
  }
  if (f.estado === 'contratados') {
    lista = lista.filter(function (a) { return a.aptoEstado === 'contratado'; });
  } else if (f.estado === 'en_proceso') {
    lista = lista.filter(function (a) {
      var ct = a.etapas && a.etapas.contratacion;
      // 📦1210 · Un proceso cerrado (APTO CONTRATADO sin nada en marcha)
      // ya no esta en proceso.
      return !(a.procesoCerrado || (ct && ct.estado === 'realizado'));
    });
  } else if (f.estado === 'no_continua') {
    // 📦1174 · Los procesos cerrados: siguen en la base, se filtran aparte.
    lista = lista.filter(function (a) { return !!a.noContinua; });
  }
  if (f.busqueda) {
    var q = String(f.busqueda).trim().toLowerCase();
    if (q) {
      lista = lista.filter(function (a) {
        return (a.nombre || '').toLowerCase().indexOf(q) >= 0 ||
          (a.cedula || '').indexOf(q) >= 0 ||
          (a.correo || '').toLowerCase().indexOf(q) >= 0 ||
          (a.celular || '').indexOf(q) >= 0;
      });
    }
  }
  return lista;
}

// ═══════════════════════════════════════════════════════════════════
// EVENTOS (cap. 4.5 · append-only)
// ═══════════════════════════════════════════════════════════════════

// 📦1213 · El evento GUARDA el estado que marco la persona. Sin el, la linea
// de tiempo no puede distinguir un "programado" de un "realizado" y le
// ponia REALIZADO a todo (el campo etapas_estado de la vista nunca existio).
// 📦1216 · Tambien guarda la hora opcional del hecho (p. ej. la de la
// entrevista), en su propia columna para que la linea de tiempo la muestre.
function _crearEvento(aspiranteId, tipo, etapa, fecha, texto, fuente, estado, hora) {
  var db = _getDb();
  if (!db) return null;
  var id = _newId('ev_');
  db.prepare(
    'INSERT INTO sel_eventos (id, aspirante_id, tipo, etapa, fecha, texto, fuente, created_at, etapas_estado, hora) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, aspiranteId, tipo, etapa || null, fecha, texto || null, fuente || 'manual', _ahora(), estado || null, _horaIso(hora));
  return id;
}

function _listarEventos(aspiranteId) {
  var db = _getDb();
  if (!db) return [];
  return db.prepare(
    'SELECT * FROM sel_eventos WHERE aspirante_id = ? ORDER BY fecha DESC, created_at DESC'
  ).all(aspiranteId).map(function (row) {
    return {
      id: row.id,
      aspiranteId: row.aspirante_id,
      tipo: row.tipo,
      etapa: row.etapa,
      fecha: row.fecha,
      hora: row.hora || null,
      texto: row.texto,
      fuente: row.fuente,
      // 📦1213 · El estado que marco la persona, para que la linea de
      // tiempo no llame REALIZADO a lo que solo esta PROGRAMADO.
      etapasEstado: row.etapas_estado || null,
      createdAt: row.created_at
    };
  });
}

// ═══════════════════════════════════════════════════════════════════
// MUTACIONES
// ═══════════════════════════════════════════════════════════════════

function _guardarAspirante(a) {
  var db = _getDb();
  if (!db) return;
  db.prepare(
    'UPDATE sel_aspirantes SET nombre = ?, cedula = ?, celular = ?, correo = ?, cargo = ?, ' +
    'fecha_inicio = ?, periodo = ?, etapas = ?, apto_estado = ?, apto_puntaje = ?, proximo_contacto = ?, ' +
    'observacion = ?, etiquetas = ?, updated_at = ? WHERE id = ?'
  ).run(
    a.nombre, a.cedula, a.celular, a.correo, a.cargo, a.fechaInicio,
    a.periodo == null ? null : String(a.periodo),
    JSON.stringify(a.etapas), a.aptoEstado,
    a.aptoPuntaje == null ? null : parseInt(a.aptoPuntaje, 10),
    a.proximoContacto, a.observacion, JSON.stringify(a.etiquetas || []),
    _ahora(), a.id
  );
}

// 📦1214 · La fecha PROGRAMADA de una etapa: la del ULTIMO evento "programado"
// de esa etapa. La bitacora es append-only y el evento guarda el estado que
// marco la persona (📦1213), asi que la fecha programada sobrevive a que la
// etapa pase a "realizado" (en la fila, la fecha se sobrescribe con la del
// hecho). Si la etapa SIGUE en "programado", su propia fecha manda.
function _fechaProgramadaDe(aspiranteId, etapa) {
  var db = _getDb();
  if (db) {
    var row = db.prepare(
      'SELECT fecha FROM sel_eventos WHERE aspirante_id = ? AND tipo = ? AND etapa = ? ' +
      'AND (etapas_estado = ? OR (etapas_estado IS NULL AND lower(trim(COALESCE(texto, \'\'))) = ?)) ' +
      'ORDER BY created_at DESC, rowid DESC LIMIT 1'
    ).get(aspiranteId, 'etapa', etapa, 'programado', 'programado');
    if (row && row.fecha) return row.fecha;
  }
  return null;
}

// 📦1214 · Un hecho no puede ser ANTERIOR a la fecha en que se programo. El
// owner (17-dic-2026) programo una entrevista para el 18 y pudo registrar el
// avance de la entrevista con fecha 17: la linea de tiempo decia que ya se
// habia hecho algo que apenas estaba agendado. Esto BLOQUEA (no es una de las
// advertencias del cap. 7.2, que solo avisan): la etapa se reprograma primero
// con la fecha nueva.
function _bloqueoFechaProgramada(a, etapa, estado, fecha) {
  // "programado" es la reprogramacion (cambia la fecha) y "pendiente" no
  // afirma ningun hecho: los dos pueden llevar cualquier fecha.
  if (estado !== 'realizado' && estado !== 'en_curso') return null;
  var et = a.etapas && a.etapas[etapa];
  var prog = (et && et.estado === 'programado' && et.fecha) ? et.fecha : null;
  if (!prog) prog = _fechaProgramadaDe(a.id, etapa);
  var f = _fechaIso(fecha);
  var p = _fechaIso(prog);
  if (!f || !p || f >= p) return null;
  return {
    etapa: etapa,
    fecha: f,
    fechaProgramada: p,
    mensaje: 'La etapa "' + (ETIQUETA_ETAPA_MENSAJE[etapa] || etapa) +
      '" está programada para el ' + _fechaLarga(p) +
      ': no se puede registrar un avance con fecha ' + _fechaLarga(f) +
      ', que es anterior a la fecha programada. Si la etapa se adelantó, ' +
      'reprográmala antes con la nueva fecha.'
  };
}

// Registra el avance de una etapa (cap. 7.1). Es la UNICA mutacion de etapas.
// 📦1216 · `hora` es opcional (la de la entrevista): se guarda en la etapa y
// viaja con el evento a la linea de tiempo.
function _registrarAvance(a, etapa, estado, fecha, resultado, nota, hora, examenMedico) {
  var advertencias = _validarTransicion(a, etapa, estado);
  var etapas = a.etapas || _etapasVacias();
  var h = _horaIso(hora);
  // 📦1220 · Lo que YA estaba en la etapa no se borra: si el examen se habia
  // leido antes, esa evidencia sigue aunque el avance nuevo no la traiga.
  var evidenciaPrevia = etapas[etapa] && etapas[etapa].examenMedico;
  etapas[etapa] = {
    estado: estado,
    fecha: fecha || null,
    resultado: resultado == null ? null : resultado,
    nota: nota == null ? null : nota
  };
  // 📦1216 · La hora se guarda SOLO si vino: sin hora, la etapa queda con
  // la misma forma de siempre.
  if (h) etapas[etapa].hora = h;
  // 📦1220 · La evidencia del examen leído queda en la etapa.
  var evidencia = _validarExamenMedico(examenMedico);
  if (evidencia) etapas[etapa].examenMedico = evidencia;
  else if (evidenciaPrevia) etapas[etapa].examenMedico = evidenciaPrevia;
  a.etapas = etapas;
  if (etapa === 'apto') _sincronizarApto(a, resultado);
  a.updatedAt = _ahora();
  _guardarAspirante(a);
  _crearEvento(a.id, 'etapa', etapa, fecha || _hoyIso(),
    (resultado || estado), 'manual', estado, h);
  return advertencias;
}

// Reglas de transición (cap. 7.2): NUNCA bloquean, avisan.
function _validarTransicion(a, etapa, estado) {
  var avisos = [];
  var etapas = a.etapas || {};
  if (etapa === 'examenes' &&
      (estado === 'realizado' || estado === 'en_curso') &&
      a.aptoEstado !== 'contratado') {
    avisos.push('Sin APTO CONTRATADO: los exámenes suelen correr después de la aprobación. ¿Continuar?');
  }
  if (etapa === 'contratacion' && estado === 'realizado' &&
      (!etapas.examenes || etapas.examenes.estado !== 'realizado')) {
    avisos.push('Exámenes médicos pendientes antes de cerrar la contratación. ¿Continuar?');
  }
  return avisos;
}

// Sincroniza el apto con el resultado de la etapa (cap. 7.1).
function _sincronizarApto(a, resultado) {
  if (resultado == null) return;
  var txt = String(resultado).trim();
  if (txt.toUpperCase() === 'CONTRATADO') {
    a.aptoEstado = 'contratado';
    a.aptoPuntaje = null;
    return;
  }
  if (/^\d+$/.test(txt)) {
    a.aptoEstado = 'puntaje';
    a.aptoPuntaje = parseInt(txt, 10);
    return;
  }
  if (txt.toUpperCase() === 'PENDIENTE') {
    a.aptoEstado = 'pendiente';
    a.aptoPuntaje = null;
    return;
  }
  // 📦1219 · "APTO" y "NO APTO" tambien son decisiones de la etapa apto (las
  // puede escribir una persona a mano, no solo la automatica).
  if (txt.toUpperCase() === 'APTO') {
    a.aptoEstado = 'apto';
    a.aptoPuntaje = null;
    return;
  }
  if (txt.toUpperCase() === 'NO APTO') {
    a.aptoEstado = 'no_apto';
    a.aptoPuntaje = null;
  }
}

// 📦1219 · El resultado que se ve en la columna APTO. Para los estados
// nuevos (apto / no_apto) sale de la etapa guardada: el texto que escribio
// la persona (PASA, APTO o el puntaje) no se pierde al editar el perfil.
function _resultadoApto(aptoEstado, aptoPuntaje, etapa) {
  if (aptoEstado === 'contratado') return 'CONTRATADO';
  if (aptoEstado === 'puntaje') return aptoPuntaje == null ? null : String(aptoPuntaje);
  if (aptoEstado === 'apto') return (etapa && etapa.resultado) || 'APTO';
  if (aptoEstado === 'no_apto') return (etapa && etapa.resultado) || 'NO APTO';
  return null;
}

// 📦1219 · LA ETAPA "APTO POR DEFINIR" SE EJECUTA SOLA.
// Decision del owner (18-dic-2026): el paso 4 del proceso no se define a
// mano, se ejecuta con el resultado de las pruebas:
//   APTO    -> el apto queda definido y el proceso sigue al paso 5
//              (Examenes medicos).
//   NO APTO -> el apto queda marcado como NO APTO y el proceso TERMINA ahi:
//              se cierra como "No continua" con la nota que se escribio.
// El texto decide SOLO cuando dice algo: "APTO"/"PASA" (o el puntaje, que
// en este proceso ES el apto) es apto y "NO APTO"/"NO PASA" es no apto. Un
// resultado que no decide (o que no se entiende) NO inventa nada: el apto
// lo sigue definiendo una persona.
function _clasificarApto(resultado) {
  var txt = String(resultado == null ? '' : resultado).trim().toUpperCase();
  if (!txt) return null;
  // "NO ..." va PRIMERO: "NO APTO" y "NO PASA" tambien contienen "APTO"/"PASA".
  if (/(^|\s)NO\s*(APTO|PASA|PROBADO|APROBADO)(\s|:|$)/.test(txt)) return 'no_apto';
  if (/(^|\s)(APTO|PASA|PROBADO|APROBADO)(\s|:|$)/.test(txt)) return 'apto';
  // 📦1219 · El puntaje ES el apto (cap. 2.3): un numero en el resultado de
  // las pruebas deja el apto definido con ese valor.
  if (/^\d+$/.test(txt)) return 'apto';
  return null;
}

// 📦1219 · Ejecuta la etapa "Apto por definir" con el resultado de las
// pruebas. Devuelve null cuando el resultado NO decide (el apto lo define
// una persona) o cuando el apto ya estaba decidido (no se pisa lo que ya
// esta en la fila).
function _ejecutarAptoAutomatico(a, op) {
  var o = op || {};
  var decision = _clasificarApto(o.resultado);
  if (!decision) return null;
  // Un apto YA decidido no se toca: ni el CONTRATADO ni el puntaje que
  // trajo el archivo del cliente. La automatica resuelve el apto PENDIENTE.
  if (a.aptoEstado === 'contratado') return null;
  var etapas = a.etapas || _etapasVacias();
  var etApto = etapas.apto || {};
  // Una etapa "realizado" es una decision (aunque no tenga resultado).
  if (etApto.estado === 'realizado') return null;
  var fecha = o.fecha || _hoyIso();
  var nota = o.nota == null ? null : String(o.nota).trim();
  var texto = String(o.resultado == null ? '' : o.resultado).trim();
  var puntaje = /^\d+$/.test(texto) ? parseInt(texto, 10) : null;
  if (decision === 'apto') {
    etapas.apto = {
      estado: 'realizado',
      fecha: fecha,
      resultado: texto || 'APTO',
      nota: nota
    };
    a.etapas = etapas;
    a.aptoEstado = 'apto';
    a.aptoPuntaje = puntaje;
    a.updatedAt = _ahora();
    _guardarAspirante(a);
    _crearEvento(a.id, 'etapa', 'apto', fecha,
      'APTO definido automaticamente: ' + (texto || 'APTO') + (nota ? ' · ' + nota : ''),
      'automatico', 'realizado');
    return { decision: 'apto', resultado: etapas.apto.resultado, nota: nota };
  }
  // NO APTO: el proceso TERMINA en esta etapa.
  etapas.apto = {
    estado: 'realizado',
    fecha: fecha,
    resultado: 'NO APTO',
    nota: nota
  };
  a.etapas = etapas;
  a.aptoEstado = 'no_apto';
  a.aptoPuntaje = null;
  a.updatedAt = _ahora();
  _guardarAspirante(a);
  _crearEvento(a.id, 'etapa', 'apto', fecha,
    'NO APTO: el proceso termina en Apto por definir' + (nota ? ' · ' + nota : ''),
    'automatico', 'realizado');
  _cerrarProceso(a, nota || 'No apto en las pruebas', o.autor);
  return { decision: 'no_apto', resultado: 'NO APTO', nota: nota, cerrado: true };
}

// 📦1219 · Cierra el proceso (como "No continua") con el motivo dado. El
// cierre es el MISMO que el del boton "No continua": se puede reabrir.
function _cerrarProceso(a, motivo, autor) {
  var db = _getDb();
  if (!db) return null;
  var ahora = _ahora();
  db.prepare(
    'UPDATE sel_aspirantes SET no_continua_en = ?, no_continua_motivo = ?, ' +
    'no_continua_por = ?, updated_at = ? WHERE id = ?'
  ).run(ahora, motivo, autor || null, ahora, a.id);
  a.noContinuaEn = ahora;
  a.noContinuaMotivo = motivo;
  a.noContinuaPor = autor || null;
  a.noContinua = true;
  _crearEvento(a.id, 'no_continua', null, _hoyIso(), 'No continúa: ' + motivo, 'automatico');
  return ahora;
}

// ═══════════════════════════════════════════════════════════════════
// 📦1220 · EL EXAMEN MÉDICO SE LEE (etapa "examenes")
// ═══════════════════════════════════════════════════════════════════
// La lectura del documento YA EXISTE en dos submódulos: la remisión médica
// (Remisiones médicas, 3.1.6) y el certificado de aptitud (Evaluaciones
// médicas, 3.1.4). Acá NO se reescribe esa lectura: se REUSA. El texto del
// PDF es lo que decide cuál de los dos es el documento.
//
// Lo que se guarda NO es el PDF: es la EVIDENCIA de la lectura (qué
// documento es, de quién es, de qué fecha y qué concepto dice). Eso es lo
// que la etapa necesita y lo que después se ve en el expediente.

// 📦1220 · Normaliza la evidencia del examen (la que llega del renderer o la
// que ya está en la etapa). Devuelve null si no es una evidencia válida.
function _validarExamenMedico(obj) {
  if (!obj || typeof obj !== 'object') return null;
  var tipo = String(obj.tipo || '').trim().toLowerCase();
  if (tipo !== 'remision' && tipo !== 'certificado') return null;
  var archivo = String(obj.archivo || '').trim();
  if (!archivo) return null;
  return {
    tipo: tipo,
    archivo: archivo,
    cedula: String(obj.cedula || '').trim(),
    nombre: String(obj.nombre || '').trim(),
    cargo: String(obj.cargo || '').trim(),
    fecha: String(obj.fecha || '').trim(),
    concepto: String(obj.concepto || '').trim(),
    // 📦1222 · La INFORMACIÓN RELEVANTE del examen: lo que dice el
    // documento (recomendaciones, restricciones, los exámenes que se
    // hicieron, la IPS y quién es el evaluador). La traen los extractores
    // que YA existen: acá solo se guarda, para que el expediente la
    // pueda mostrar.
    tipoEvaluacion: String(obj.tipoEvaluacion || '').trim(),
    ips: String(obj.ips || '').trim(),
    empleador: String(obj.empleador || '').trim(),
    empresaUsuaria: String(obj.empresaUsuaria || '').trim(),
    recomendaciones: String(obj.recomendaciones || '').trim(),
    restricciones: String(obj.restricciones || '').trim(),
    examenes: String(obj.examenes || '').trim(),
    sve: String(obj.sve || '').trim(),
    conceptoAltura: String(obj.conceptoAltura || '').trim(),
    espaciosConfinados: String(obj.espaciosConfinados || '').trim(),
    manipulacionAlimento: String(obj.manipulacionAlimento || '').trim(),
    motivoRestriccion: String(obj.motivoRestriccion || '').trim(),
    leidoEn: _ahora()
  };
}

// 📦1220 · ¿Qué documento médico es el que se leyó? Se REUSAN los dos
// extractores que ya existen: el CERTIFICADO de aptitud primero (es el más
// específico: trae "DOCUMENTO:" y la fecha de examen) y, si no lo reconoce,
// la REMISIÓN (que tiene su propia validación de datos críticos: cédula y
// fecha de atención). Si ninguno lo reconoce se devuelve null: la app no
// inventa un examen que no leyó.
function _clasificarDocumentoMedico(texto, nombreArchivo) {
  var archivo = String(nombreArchivo || '').trim();
  var cert = null;
  try {
    // El extractor del submódulo de Evaluaciones médicas (3.1.4).
    var Emo = require('./evaluaciones-medicas-bridge.js');
    if (Emo && typeof Emo.extraerDatosCertificado === 'function') {
      cert = Emo.extraerDatosCertificado(texto);
    }
  } catch (e) {
    cert = null;
  }
  var datos = null;
  var faltan = [];
  try {
    // El extractor de Remisiones médicas (3.1.6): multi-formato.
    var RemisionUtils = require('../utils/remisionUtils.js');
    var ru = new RemisionUtils();
    datos = ru.extractDataFromText(texto);
    faltan = ru.camposCriticosFaltantes(datos) || [];
  } catch (e) {
    datos = null;
  }
  // 📦1222 · Los DOS extractores leen el mismo documento y cada uno aporta
  // lo que sabe: el certificado trae las recomendaciones, la IPS y el
  // evaluador; la remisión trae los EXÁMENES que se hicieron, las
  // RESTRICCIONES y los conceptos. Medido con el PDF real del owner (un
  // "concepto médico ocupacional"): tiene las dos estructuras, así que la
  // información se JUNTA y no se descarta.
  var remisionOk = !!(datos && !faltan.length);
  var rem = function (k) { return remisionOk ? String(datos[k] || '').trim() : ''; };
  if (cert && (cert.cedula || cert.trabajador)) {
    var recs = String(cert.recomendaciones || '').trim();
    if (!recs && remisionOk) recs = String(datos['Recomendaciones Laborales'] || '').trim();
    return {
      tipo: 'certificado',
      archivo: archivo,
      cedula: cert.cedula || '',
      nombre: cert.trabajador || '',
      cargo: cert.cargo || '',
      fecha: cert.fechaExamen || '',
      concepto: cert.conceptoDb || '',
      tipoEvaluacion: cert.tipo || '',
      faltantes: cert.faltantes || [],
      // 📦1222 · El certificado de aptitud ya traía estos datos: el
      // extractor los leía y la app los BOTABA. Ahora se guardan.
      ips: cert.ips || '',
      recomendaciones: recs,
      empleador: cert.empleador || '',
      empresaUsuaria: cert.empresaUsuaria || '',
      // Y los que solo los lee el extractor de remisiones.
      examenes: rem('Exámenes realizados'),
      restricciones: rem('Restricciones Laborales'),
      sve: rem('Incluir SVE'),
      conceptoAltura: rem('Concepto Altura'),
      espaciosConfinados: rem('Concepto de trabajo en espacios confinados'),
      manipulacionAlimento: rem('Concepto Manipulación Alimento'),
      motivoRestriccion: rem('Motivo de Restricción')
    };
  }
  if (remisionOk) {
    return {
      tipo: 'remision',
      archivo: archivo,
      cedula: datos['No. Identificación'] || '',
      nombre: datos['Nombre Completo'] || '',
      cargo: datos['Cargo'] || '',
      fecha: datos['Fecha de Atención'] || '',
      concepto: datos['Concepto Medico'] || '',
      tipoEvaluacion: datos['Evaluación Ocupacional'] || '',
      faltantes: [],
      // 📦1222 · La remisión médica ya traía estos datos: el extractor los
      // leía y la app los BOTABA. Ahora se guardan.
      examenes: String(datos['Exámenes realizados'] || '').trim(),
      recomendaciones: String(datos['Recomendaciones Laborales'] || '').trim(),
      restricciones: String(datos['Restricciones Laborales'] || '').trim(),
      sve: String(datos['Incluir SVE'] || '').trim(),
      conceptoAltura: String(datos['Concepto Altura'] || '').trim(),
      espaciosConfinados: String(datos['Concepto de trabajo en espacios confinados'] || '').trim(),
      manipulacionAlimento: String(datos['Concepto Manipulación Alimento'] || '').trim(),
      motivoRestriccion: String(datos['Motivo de Restricción'] || '').trim()
    };
  }
  return null;
}

// 📦1220 · Lee el examen médico del PDF que eligió la persona. NO guarda
// nada: devuelve la evidencia para que la persona la revise y la adjunte al
// avance (el puente la guarda con la etapa).
async function _handlerLeerExamenMedico(payload) {
  var p = payload || {};
  var rutaPdf = String(p.pdfPath || p.ruta || '').trim();
  if (!rutaPdf) return _err('INVALID_INPUT', 'Elegí el PDF del examen médico.');
  if (!/\.pdf$/i.test(rutaPdf)) return _err('INVALID_INPUT', 'El examen médico tiene que ser un PDF.');
  var fsLocal = null;
  try { fsLocal = require('fs'); } catch (e) { fsLocal = null; }
  if (!fsLocal || !fsLocal.existsSync(rutaPdf)) {
    return _err('NOT_FOUND', 'No se encontró el archivo del examen médico.');
  }
  var texto = '';
  try {
    var RemisionUtils = require('../utils/remisionUtils.js');
    texto = await new RemisionUtils().extractTextFromPDF(rutaPdf);
  } catch (e) {
    return _err('PDF_ILEGIBLE', 'No se pudo leer el PDF: ' + e.message);
  }
  var nombre = rutaPdf.split(/[\\/]/).pop();
  var doc = _clasificarDocumentoMedico(texto, nombre);
  if (!doc) {
    return _err('FORMATO_NO_RECONOCIDO',
      'No se reconoció el documento: tiene que ser una remisión médica o un certificado de aptitud.');
  }
  var avisos = [];
  if (doc.faltantes && doc.faltantes.length) {
    avisos.push('El documento no trae: ' + doc.faltantes.join(', ') + '.');
  }
  _log('EXAMEN', 'OK', 'leído ' + doc.tipo + ' · ' + (doc.cedula || doc.nombre || nombre));
  return _ok({ examenMedico: doc, avisos: avisos });
}

// ═══════════════════════════════════════════════════════════════════
// IMPORTADOR (cap. 8)
// ═══════════════════════════════════════════════════════════════════

// Detecta el separador con la primera linea (cap. 8.2).
function _detectarSeparador(texto) {
  var primera = String(texto || '').split(/\r?\n/)[0] || '';
  var punto = (primera.match(/;/g) || []).length;
  var coma = (primera.match(/,/g) || []).length;
  var tab = (primera.match(/\t/g) || []).length;
  if (tab > punto && tab > coma) return '\t';
  if (coma > punto) return ',';
  return ';';
}

// Parser de CSV que respeta comillas dobles y el separador elegido.
function _parsearCsv(texto, separador) {
  var filas = [];
  var campo = '';
  var fila = [];
  var enComillas = false;
  var s = String(texto || '');
  for (var i = 0; i < s.length; i++) {
    var ch = s.charAt(i);
    if (enComillas) {
      if (ch === '"') {
        if (s.charAt(i + 1) === '"') { campo += '"'; i++; }
        else enComillas = false;
      } else {
        campo += ch;
      }
      continue;
    }
    if (ch === '"') { enComillas = true; continue; }
    if (ch === separador) { fila.push(campo); campo = ''; continue; }
    if (ch === '\n') { fila.push(campo); filas.push(fila); fila = []; campo = ''; continue; }
    if (ch === '\r') continue;
    campo += ch;
  }
  if (campo.length > 0 || fila.length > 0) { fila.push(campo); filas.push(fila); }
  return filas;
}

function _normalizarEncabezado(h) {
  return String(h || '').toLowerCase()
    .replace(/[áàä]/g, 'a')
    .replace(/[éèë]/g, 'e')
    .replace(/[íìï]/g, 'i')
    .replace(/[óòö]/g, 'o')
    .replace(/[úùü]/g, 'u')
    .replace(/[^a-z0-9]/g, '');
}

var CLAVES_CSV = {
  // 📦 1206 · La hoja del cliente se llama "FECHA INICIO TRAMITE":
  // sin estas alias la columna de la fecha NO se reconoce y el importador
  // omite todas las filas ("Fecha de inicio inválida").
  fechaInicio: ['fechainicio', 'fechainiciotramite', 'fechainicioproceso'],
  nombre: ['nombreaspirante', 'nombre', 'aspirante'],
  cedula: ['cedula'],
  celular: ['celular', 'telefono', 'movil'],
  correo: ['correo', 'email'],
  cargo: ['cargo'],
  pruebas: ['pruebas'],
  entrevista: ['entrevista'],
  apto: ['apto'],
  estado: ['estado'],
  observacion: ['observacion'],
  // 📦1207 · El PERIODO lo arma el conversor de Excel con el mes de la
  // PESTANA: es el mes del proceso, no el de la fecha de inicio.
  periodo: ['periodo']
};

// Mapea una fila del CSV al objeto de destino (cap. 8.2).
function _mapearFila(csv, indice, advertencias, contexto) {
  var d = {};
  Object.keys(CLAVES_CSV).forEach(function (clave) {
    var idx = indice[clave];
    d[clave] = idx == null ? '' : String(csv[idx] == null ? '' : csv[idx]).trim();
  });

  // 📦1207 · El PERIODO (la pestana del archivo) manda sobre el mes de la
  // fecha de inicio: es el mes del PROCESO.
  var periodo = _periodoValido(d.periodo);

  var fecha = _fechaIso(d.fechaInicio);
  if (!fecha && !periodo) {
    advertencias.push({
      fila: contexto.numeroFila,
      campo: 'FECHA INICIO',
      mensaje: 'Fecha de inicio inválida o fuera de rango: la fila se omite.',
      omite: true
    });
    return null;
  }
  if (!fecha) {
    // 📦1207 · Sin fecha de inicio pero con periodo (la pestana): la fila
    // ENTRA igual. La fecha de inicio es un dato de la persona, no del mes.
    advertencias.push({
      fila: contexto.numeroFila,
      campo: 'FECHA INICIO',
      mensaje: 'La fila no trae fecha de inicio válida: se importa con la fecha vacía (el mes lo da la pestaña del archivo).',
      omite: false
    });
  }
  if (!periodo && fecha) periodo = fecha.substring(0, 7);

  var cedula = _soloDigitos(d.cedula);
  if (!cedula) {
    advertencias.push({
      fila: contexto.numeroFila,
      campo: 'CEDULA',
      mensaje: 'Cédula vacía o ilegible: la fila se omite.',
      omite: true
    });
    return null;
  }

  var nombre = _normEspacios(d.nombre);
  var celular = _soloDigitos(d.celular);
  var avisoCelular = false;
  if (celular && (celular.length !== 10 || celular.charAt(0) !== '3')) {
    avisoCelular = true;
    advertencias.push({
      fila: contexto.numeroFila,
      campo: 'CELULAR',
      mensaje: 'Celular con formato inesperado: se importa tal cual.',
      omite: false
    });
  }

  var correo = d.correo ? String(d.correo).trim().toLowerCase() : '';
  if (correo && !_esEmail(correo)) {
    advertencias.push({
      fila: contexto.numeroFila,
      campo: 'CORREO',
      mensaje: 'El correo no parece un email válido: se importa tal cual.',
      omite: false
    });
  }

  var cargo = _normEspacios(d.cargo);

  // ── APTO: contratado | puntaje | pendiente ─────────────────────────────
  var aptoEstado = 'pendiente';
  var aptoPuntaje = null;
  var aptoTexto = d.apto;
  if (aptoTexto) {
    if (aptoTexto.toUpperCase() === 'CONTRATADO') {
      aptoEstado = 'contratado';
    } else if (/^\d+(\.\d+)?$/.test(aptoTexto)) {
      aptoEstado = 'puntaje';
      aptoPuntaje = parseInt(aptoTexto, 10);
    } else {
      advertencias.push({
        fila: contexto.numeroFila,
        campo: 'APTO',
        mensaje: 'Valor de APTO no reconocido: se importa como pendiente.',
        omite: false
      });
    }
  }

  // ── ESTADO: dd-mm al año de la pestaña (o al año de la fila) ───────────
  var anio = contexto.anioPestana || periodo.substring(0, 4);
  var proximoContacto = _fechaCortaIso(d.estado, anio);
  if (d.estado && !proximoContacto) {
    advertencias.push({
      fila: contexto.numeroFila,
      campo: 'ESTADO',
      mensaje: 'Fecha de estado no reconocida (se espera dd-mm): se importa vacía.',
      omite: false
    });
  }

  // ── OBSERVACION: etiqueta de exámenes o texto libre ───────────────────
  // Hoja con formatos sucios (cap. 13): si la OBSERVACION trae una fecha
  // dd-mm y la columna ESTADO quedo vacia, la fecha vuelve a ESTADO. Asi
  // una fila con un separador de mas se importa igual que la de la hoja.
  if (!d.estado && d.observacion && /^[0-9]{1,2}[-\/][0-9]{1,2}$/.test(d.observacion.trim())) {
    d.estado = d.observacion.trim();
    d.observacion = '';
    advertencias.push({
      fila: contexto.numeroFila,
      campo: 'ESTADO',
      mensaje: 'La fecha de estado venia en la columna OBSERVACION: se devolvio a su columna.',
      omite: false
    });
  }
  var observacion = '';
  var etiquetas = [];
  var fechaExamenes = null;
  var textoObs = d.observacion;
  if (textoObs) {
    var m = textoObs.match(PATRON_ETIQUETA_EXAMEN);
    if (m) {
      var etiqueta = textoObs.trim().toUpperCase();
      etiquetas.push(etiqueta);
      observacion = textoObs.trim();
      var dd = parseInt(m[1], 10), mmm = parseInt(m[2], 10);
      if (mmm >= 1 && mmm <= 12 && dd >= 1 && dd <= 31) {
        fechaExamenes = anio + '-' + String(mmm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
      }
    } else {
      observacion = textoObs;
    }
  }

  // ── ETAPAS ────────────────────────────────────────────────────────────
  var etapas = _etapasVacias();
  var pruebas = d.pruebas;
  var entrevista = d.entrevista;

  function _etapaDesdeTexto(texto) {
    if (!texto) return { estado: 'pendiente', fecha: null, resultado: null, nota: null };
    var t = texto.trim();
    if (t.toUpperCase() === 'REALIZADO') {
      return { estado: 'realizado', fecha: null, resultado: 'REALIZADO', nota: null };
    }
    return { estado: 'en_curso', fecha: null, resultado: t, nota: null };
  }

  var ePruebas = _etapaDesdeTexto(pruebas);
  var eEntrevista = _etapaDesdeTexto(entrevista);

  // Fecha provisional: todo paso declarado realizado sin fecha propia usa
  // la fecha de inicio (cap. 8.3, FECHA_PROVISIONAL_IMPORT).
  if (FECHA_PROVISIONAL_IMPORT) {
    if (ePruebas.estado === 'realizado') {
      ePruebas.fecha = fecha;
      ePruebas.nota = 'Fecha provisional del import';
    }
    if (eEntrevista.estado === 'realizado') {
      eEntrevista.fecha = fecha;
      eEntrevista.nota = 'Fecha provisional del import';
    }
  }

  // 📦1210 · memo = realizado con la fecha del archivo. El paso 2 del flujo
  // es la ENTREVISTA: la columna ENTREVISTA del archivo del cliente dice
  // si esa entrevista ya se hizo.
  etapas.memo = {
    estado: 'realizado',
    fecha: fecha,
    resultado: null,
    nota: 'Alta desde import'
  };

  etapas.entrevista = eEntrevista;
  etapas.pruebas = ePruebas;

  // La etapa apto toma el estado derivado (cap. 8.2).
  etapas.apto = {
    estado: _estadoEtapaApto(aptoEstado),
    fecha: (aptoEstado === 'pendiente') ? null : fecha,
    resultado: aptoEstado === 'contratado' ? 'CONTRATADO'
      : (aptoEstado === 'puntaje' ? String(aptoPuntaje) : null),
    nota: (aptoEstado === 'pendiente') ? null : 'Fecha provisional del import'
  };

  etapas.examenes = {
    estado: fechaExamenes ? 'programado' : 'pendiente',
    fecha: fechaExamenes,
    resultado: fechaExamenes ? textoObs.trim().toUpperCase() : null,
    nota: null
  };

  // 📦1210 · La etapa final (contratacion) la pone el CLIENTE cuando firma:
  // el archivo del cliente dice si el APTO es CONTRATADO, no si el contrato
  // ya quedo firmado. El importador NO inventa esa firma. El proceso
  // cerrado se DERIVA al leer (ver _procesoCerrado).
  etapas.contratacion = { estado: 'pendiente', fecha: null, resultado: null, nota: null };

  return {
    datos: {
      nombre: nombre,
      cedula: cedula,
      celular: celular,
      correo: correo,
      cargo: cargo,
      fechaInicio: fecha,
      periodo: periodo,
      etapas: etapas,
      aptoEstado: aptoEstado,
      aptoPuntaje: aptoPuntaje,
      proximoContacto: proximoContacto,
      observacion: observacion || null,
      etiquetas: etiquetas
    },
    avisos: avisoCelular
  };
}

// ═══════════════════════════════════════════════════════════════════
// EXPORTADOR (cap. 7.7)
// ═══════════════════════════════════════════════════════════════════

function _csvCampo(valor) {
  if (valor == null) return '';
  var s = String(valor);
  if (s.indexOf(';') >= 0 || s.indexOf('"') >= 0 || /[\r\n]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function _csvFecha(iso) {
  if (!iso) return '';
  var p = String(iso).split('-');
  if (p.length !== 3) return String(iso);
  return p[2] + '/' + p[1] + '/' + p[0];
}

function _csvFechaCorta(iso) {
  if (!iso) return '';
  var p = String(iso).split('-');
  if (p.length !== 3) return String(iso);
  return p[2] + '-' + p[1];
}

function _csvDeAspirante(a) {
  var etapas = a.etapas || {};
  var pruebas = etapas.pruebas && etapas.pruebas.estado === 'realizado' ? 'REALIZADO' : '';
  var entrevista = etapas.entrevista && etapas.entrevista.estado === 'realizado' ? 'REALIZADO' : '';
  var apto = '';
  if (a.aptoEstado === 'contratado') apto = 'CONTRATADO';
  else if (a.aptoEstado === 'puntaje' && a.aptoPuntaje != null) apto = String(a.aptoPuntaje);
  var observacion = a.observacion ||
    (a.etiquetas && a.etiquetas.length ? a.etiquetas[0] : '');
  return [
    _csvFecha(a.fechaInicio),
    a.nombre,
    a.cedula,
    a.celular,
    a.correo,
    a.cargo,
    pruebas,
    entrevista,
    apto,
    _csvFechaCorta(a.proximoContacto),
    observacion
  ].map(_csvCampo);
}

// ═══════════════════════════════════════════════════════════════════
// HANDLERS
// ═══════════════════════════════════════════════════════════════════

function _handlerGetSeleccionSeguimiento(payload) {
  var p = payload || {};
  var empresa = _resolverEmpresa(p.empresaId || p.companyName || p.empresa);
  if (!empresa) return _err('INVALID_INPUT', 'Falta la empresa activa.');

  var lista = _listarAspirantes(empresa.id);
  // 📦1227 · Los procesos que YA estaban cerrados en "Contratado" y se
  // quedaron sin proceso de Contratación se conectan ahora (idempotente).
  _conectarContrataciones(lista);
  // 📦1226 · El proceso de Contratación que nació de cada Aspirante (si
  // hay): una sola consulta para toda la lista.
  _anexarContrataciones(lista);
  var bajas = _listarAspirantes(empresa.id, { incluirBajas: true })
    .filter(function (a) { return a.baja; });
  var periodos = _periodosDisponibles(lista);
  var periodo = p.periodo === 'todos' || p.periodo === 'TODOS' ? 'todos'
    : (p.periodo || _periodoPorDefecto(lista));
  var kpis = _kpis(lista, periodo);
  var resumen = _eventosResumen(lista, p.hoy || _hoyIso());
  // Los eventos de UN Aspirante (los pide el Expediente, cap. 6.4).
  var eventos = p.incluirEventosDe ? _listarEventos(p.incluirEventosDe) : null;

  _log('INIT', 'OK', lista.length + ' aspirantes · ' + empresa.display_name);
  return _ok({
    aspirantes: lista,
    eventos: eventos,
    eventosResumen: resumen,
    kpis: kpis,
    ahora: _ahora(),
    periodoActivo: periodo,
    periodos: periodos,
    bajas: bajas,
    motivosBaja: MOTIVOS_BAJA,
    perfilesDisc: PERFILES_DISC,
    nivelesAncla: NIVELES_ANCLA,
    veredictosPrueba: VEREDICTOS_PRUEBA,
    empresaId: empresa.id,
    empresaNombre: empresa.display_name
  });
}

function _handlerCreateAspirante(payload) {
  var p = payload || {};
  var empresa = _resolverEmpresa(p.empresaId || p.companyName || p.empresa);
  if (!empresa) return _err('INVALID_INPUT', 'Falta la empresa activa.');

  var db = _getDb();
  if (!db) return _err('NO_DB', 'BD no disponible');

  var val = _validarAspirante(p, {
    buscarDuplicado: function (cedula) {
      var fila = db.prepare(
        'SELECT id, eliminado_en, motivo_baja FROM sel_aspirantes WHERE empresa_id = ? AND cedula = ? LIMIT 1'
      ).get(empresa.id, cedula);
      if (!fila) return false;
      return fila.eliminado_en ? _mensajeCedulaBaja(fila) : true;
    }
  });
  if (!val.ok) {
    _log('CREATE', 'ERROR', 'validacion: ' + Object.keys(val.errores).join(','));
    return _err('VALIDATION', 'Revise los datos del candidato.', { errores: val.errores });
  }

  var etapas = _etapasVacias();
  var fechaInicio = _fechaIso(p.fechaInicio);
  // 📦1212 · Registrar al aspirante ES tener el memo: el paso 1 nace
  // cumplido y el proceso arranca en Entrevista (paso 2), igual que el
  // import (📦1210). Antes el alta manual dejaba el memo pendiente y el
  // proceso volvía a pedir un memo que ya había llegado.
  etapas.memo = {
    estado: 'realizado',
    fecha: fechaInicio || _hoyIso(),
    resultado: null,
    nota: 'Alta desde la app'
  };
  var aptoEstado = p.aptoEstado || 'pendiente';
  var id = _newId('sel_');
  var ahora = _ahora();
  var etiquetas = Array.isArray(p.etiquetas) ? p.etiquetas : [];

  db.prepare(
    'INSERT INTO sel_aspirantes (id, empresa_id, nombre, cedula, celular, correo, cargo, ' +
    'fecha_inicio, etapas, apto_estado, apto_puntaje, proximo_contacto, observacion, ' +
    'etiquetas, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id, empresa.id, _normEspacios(p.nombre), _soloDigitos(p.cedula), _soloDigitos(p.celular),
    p.correo ? String(p.correo).trim().toLowerCase() : null, _normEspacios(p.cargo),
    fechaInicio, JSON.stringify(etapas), aptoEstado,
    p.aptoPuntaje == null ? null : parseInt(p.aptoPuntaje, 10),
    _fechaIso(p.proximoContacto) || null, p.observacion || null, JSON.stringify(etiquetas),
    ahora, ahora
  );
  _crearEvento(id, 'alta', null, fechaInicio || _hoyIso(), 'Alta desde la app', 'manual');
  _log('CREATE', 'OK', 'aspirante ' + id);
  return _ok({ id: id });
}

function _handlerUpdateAspirante(payload) {
  var p = payload || {};
  var a = _buscarAspirante(p.id);
  if (!a) {
    _log('UPDATE', 'ERROR', 'no existe');
    return _err('NOT_FOUND', 'El aspirante no existe.');
  }
  var baja = _rechazarSiCerrado(a);
  if (baja) return baja;
  var db = _getDb();
  var val = _validarAspirante(p, {
    buscarDuplicado: function (cedula) {
      var fila = db.prepare(
        'SELECT id, eliminado_en, motivo_baja FROM sel_aspirantes WHERE empresa_id = ? AND cedula = ? AND id <> ? LIMIT 1'
      ).get(a.empresaId, cedula, a.id);
      if (!fila) return false;
      return fila.eliminado_en ? _mensajeCedulaBaja(fila) : true;
    }
  });
  if (!val.ok) {
    _log('UPDATE', 'ERROR', 'validacion: ' + Object.keys(val.errores).join(','));
    return _err('VALIDATION', 'Revise los datos del candidato.', { errores: val.errores });
  }

  a.nombre = _normEspacios(p.nombre);
  a.cedula = _soloDigitos(p.cedula);
  a.celular = _soloDigitos(p.celular);
  a.correo = p.correo ? String(p.correo).trim().toLowerCase() : null;
  a.cargo = _normEspacios(p.cargo);
  a.fechaInicio = _fechaIso(p.fechaInicio);
  // 📦1219 · El apto SOLO se cambia si viene en el payload. Editar el perfil
  // (nombre, correo, cargo) NO borra la decision del apto: ni la que se
  // escribio a mano ni la que resolveron las pruebas.
  if (p.aptoEstado) {
    a.aptoEstado = p.aptoEstado;
    a.aptoPuntaje = (p.aptoEstado === 'puntaje' && p.aptoPuntaje != null && p.aptoPuntaje !== '')
      ? parseInt(p.aptoPuntaje, 10) : null;
    a.etapas.apto = {
      estado: _estadoEtapaApto(a.aptoEstado),
      fecha: a.etapas.apto ? a.etapas.apto.fecha : null,
      resultado: _resultadoApto(a.aptoEstado, a.aptoPuntaje, a.etapas.apto),
      nota: a.etapas.apto ? a.etapas.apto.nota : null
    };
  }
  a.proximoContacto = p.proximoContacto ? (_fechaIso(p.proximoContacto) || null) : null;
  a.observacion = p.observacion || null;
  if (Array.isArray(p.etiquetas)) a.etiquetas = p.etiquetas;
  a.updatedAt = _ahora();
  _guardarAspirante(a);
  _log('UPDATE', 'OK', 'aspirante ' + a.id);
  return _ok({ id: a.id });
}

// 📦1153 · La BAJA LOGICA: no se borra ninguna fila. Quedan el motivo, la fecha
// y el autor, y el historial de eventos se conserva entero. El motivo es
// OBLIGATORIO: sin motivo la baja se rechaza.
function _handlerDeleteAspirante(payload) {
  var p = payload || {};
  var a = _buscarAspirante(p.id);
  if (!a) {
    _log('BAJA', 'ERROR', 'no existe');
    return _err('NOT_FOUND', 'El aspirante no existe.');
  }
  if (a.baja) {
    _log('BAJA', 'ERROR', 'ya estaba dado de baja');
    return _err('YA_BAJA', 'El aspirante ya está dado de baja.');
  }
  var motivo = _normEspacios(p.motivo);
  if (!motivo) {
    _log('BAJA', 'ERROR', 'sin motivo');
    return _err('VALIDATION', 'El motivo de la baja es obligatorio.', {
      errores: { motivo: 'El motivo de la baja es obligatorio.' }
    });
  }
  if (motivo.length > 120) {
    _log('BAJA', 'ERROR', 'motivo largo');
    return _err('VALIDATION', 'El motivo admite máximo 120 caracteres.', {
      errores: { motivo: 'El motivo admite máximo 120 caracteres.' }
    });
  }
  var detalle = String(p.detalle || '').trim();
  if (detalle.length > 280) {
    _log('BAJA', 'ERROR', 'detalle largo');
    return _err('VALIDATION', 'El detalle admite máximo 280 caracteres.', {
      errores: { detalle: 'El detalle admite máximo 280 caracteres.' }
    });
  }
  if (motivo === 'Otro' && !detalle) {
    _log('BAJA', 'ERROR', 'otro sin detalle');
    return _err('VALIDATION', 'Escribe el motivo de la baja.', {
      errores: { detalle: 'Escribe el motivo de la baja.' }
    });
  }
  var motivoCompleto = detalle ? motivo + ': ' + detalle : motivo;
  var autor = _autorDeSesion(p.token);
  var ahora = _ahora();
  var db = _getDb();
  db.prepare(
    'UPDATE sel_aspirantes SET eliminado_en = ?, eliminado_por = ?, motivo_baja = ?, updated_at = ? WHERE id = ?'
  ).run(ahora, autor, motivoCompleto, ahora, a.id);
  _crearEvento(a.id, 'baja', null, _hoyIso(), 'Baja: ' + motivoCompleto, 'manual');
  _log('BAJA', 'OK', 'aspirante ' + a.id + (autor ? ' · con autor' : ' · SIN autor'));
  return _ok({ id: a.id, eliminadoEn: ahora, eliminadoPor: autor, motivoBaja: motivoCompleto });
}

// 📦1153 · La RESTAURACION devuelve el Aspirante al listado activo. El motivo y
// el autor salen de la fila, pero el evento de baja los conserva en la linea de
// tiempo (append-only).
function _handlerRestaurarAspirante(payload) {
  var p = payload || {};
  var a = _buscarAspirante(p.id);
  if (!a) {
    _log('RESTAURAR', 'ERROR', 'no existe');
    return _err('NOT_FOUND', 'El aspirante no existe.');
  }
  if (!a.baja) {
    _log('RESTAURAR', 'ERROR', 'no estaba dado de baja');
    return _err('NO_BAJA', 'El aspirante no está dado de baja.');
  }
  var autor = _autorDeSesion(p.token);
  var db = _getDb();
  db.prepare(
    'UPDATE sel_aspirantes SET eliminado_en = NULL, eliminado_por = NULL, motivo_baja = NULL, updated_at = ? WHERE id = ?'
  ).run(_ahora(), a.id);
  _crearEvento(a.id, 'restauracion', null, _hoyIso(),
    'Restaurado' + (autor ? ' por ' + autor : '') + '. Estuvo dado de baja por: ' + (a.motivoBaja || 'sin motivo'),
    'manual');
  _log('RESTAURAR', 'OK', 'aspirante ' + a.id);
  return _ok({ id: a.id });
}

// ═══════════════════════════════════════════════════════════════════
// 📦1226 · SELECCIÓN → CONTRATACIÓN (la costura de los dos módulos)
// ═══════════════════════════════════════════════════════════════════
// Cuando el proceso de selección se cierra en la etapa "Contratado", NACE
// el proceso de Contratación (decisión del owner, 18-dic-2026): el pipeline
// de 6 pasos de Contratación arranca en el PASO 1 (Memo / Correo), que es
// donde llega la información del trabajador. La automatización vive en el
// PUENTE: es el que sabe que la etapa se cerró.
//
// LO QUE NO SE INVENTA: la Selección tiene nombre, cédula, celular, cargo y
// las fechas del proceso. NO tiene salario, sede, empresa usuaria ni la fecha
// real de ingreso: esos quedan VACÍOS (se completan en la sección de
// Contratación, con el memo). La fecha de ingreso se deja con la fecha en
// que se cerró el proceso en "Contratado": es un dato REAL (el día en que se
// decidió la contratación), no una fecha inventada.
//
// EL NOMBRE NO SE PARTE: el archivo del cliente trae el nombre en una sola
// columna ("NOMBRE ASPIRANTE") y en el archivo real viene "APELLIDO
// APELLIDO NOMBRE NOMBRE": partirlo sería adivinar. El nombre COMPLETO va en
// `nombres` y `apellidos` queda vacío (la vista de Contratación muestra
// `nombres + ' ' + apellidos`, así que el nombre se ve tal cual). Si la
// persona YA está en la base de personal, se usan sus nombres y apellidos de
// verdad.
// 📦1226 · LAS DOS TABLAS NO USAN LA MISMA LLAVE DE EMPRESA: la selección
// guarda el ID de la empresa ("22.0") y la contratación (y la base de
// personal) guardan la CLAVE ("Aseplus"). Sin traducirla, el proceso nuevo
// no aparecería en NINGUNA pantalla de Contratación.
function _companyKeyDe(empresaId) {
  var db = _getDb();
  if (!db || empresaId == null) return null;
  var ref = String(empresaId).trim();
  if (!ref) return null;
  try {
    var n = Number(ref);
    if (isFinite(n) && n >= 0) {
      var porId = db.prepare('SELECT company_key FROM companies WHERE id = ? LIMIT 1').get(n);
      if (porId && porId.company_key) return porId.company_key;
    }
    var porNombre = db.prepare(
      'SELECT company_key FROM companies ' +
      'WHERE LOWER(display_name) = ? OR LOWER(company_key) = ? LIMIT 1'
    ).get(ref.toLowerCase(), ref.toLowerCase());
    if (porNombre && porNombre.company_key) return porNombre.company_key;
  } catch (e) {
    // La tabla companies puede no existir (BD de pruebas minima): se sigue
    // con la llave que venia.
    return null;
  }
  return null;
}

// 📦1226 · La fecha de ingreso se guarda en el MISMO formato que usa el módulo
// de Contratación (ISO a mediodía local): si se guarda la fecha suelta
// ("2026-12-18"), la vista la lee como UTC y la muestra un día antes
// (la trampa 268 del PROMPT.md).
function _fechaIngresoIso(fecha) {
  var f = _fechaIso(fecha);
  if (!f) return null;
  try {
    return new Date(f + 'T12:00:00').toISOString();
  } catch (e) {
    return f;
  }
}

function _iniciarContratacion(a, fechaIso) {
  var db = _getDb();
  if (!db) return { creada: false, motivo: 'NO_DB', mensaje: 'BD no disponible' };

  // 1 · IDEMPOTENCIA: un aspirante no puede tener dos procesos de
  // contratación. Si ya existe, se devuelve el MISMO (no se duplica).
  var previa = db.prepare(
    'SELECT id, paso_actual, estado FROM contrataciones WHERE sel_aspirante_id = ?'
  ).get(a.id);
  if (previa) {
    return {
      creada: false,
      yaExistia: true,
      contratacionId: previa.id,
      pasoActual: previa.paso_actual,
      estado: previa.estado,
      mensaje: 'El proceso de contratación ya existía.'
    };
  }

  // 📦1226 · La empresa del proceso de Contratación es la MISMA que la del
  // proceso de Selección, pero con su llave: 'Aseplus', no '22.0'.
  var empresaKey = _companyKeyDe(a.empresaId) || a.empresaId;
  var cedula = a.cedula ? String(a.cedula).trim() : '';
  var nombres = String(a.nombre || '').trim();
  var apellidos = '';
  // Si la persona ya está en la base de personal, sus nombres y apellidos ya
  // están partidos: se usan los de verdad (una recontratación).
  if (cedula) {
    var bp = db.prepare(
      'SELECT id, nombres, apellidos, estado FROM base_personal WHERE empresa_id = ? AND cedula = ? AND activo = 1'
    ).get(empresaKey, cedula);
    if (bp) {
      if (bp.estado !== 'retirado') {
        // Ya es un trabajador ACTIVO: no se duplica el proceso de
        // contratación (misma regla que gh:create-contratacion).
        return {
          creada: false,
          motivo: 'CEDULA_DUPLICADA',
          trabajadorId: bp.id,
          mensaje: 'La cédula ya tiene un trabajador activo: no se creó un proceso de contratación nuevo.'
        };
      }
      if (bp.nombres) nombres = bp.nombres;
      if (bp.apellidos) apellidos = bp.apellidos;
    }
  }

  var now = _ahora();
  // 📦1227 · LA FECHA DE INGRESO ES LA DEL PROCESO DE SELECCIÓN (la que la
  // pantalla de Selección muestra como "Ingreso"), NO la del día en que se cerró
  // la etapa: el proceso de Contratación tiene que mostrar LO MISMO que el de
  // Selección. Si el proceso no tiene fecha de inicio, se usa la fecha del hecho
  // y, si tampoco, la de hoy.
  var fecha = _fechaIngresoIso(a.fechaInicio) || _fechaIngresoIso(fechaIso) || _fechaIngresoIso(_hoyIso());
  // 📦1227 · LA EVIDENCIA DEL EXAMEN MÉDICO (si se leyó) ya sabe quién es
  // la empresa usuaria y cuál es la EPS: se copian a sus columnas (la EPS es la
  // del paso 3, "Coordinar con IPS"). Lo que el examen NO dice, no se inventa.
  var examen = a.etapas && a.etapas.examenes && a.etapas.examenes.examenMedico;
  var empresaUsuaria = examen && examen.empresaUsuaria ? String(examen.empresaUsuaria).trim() : '';
  var ips = examen && examen.ips ? String(examen.ips).trim() : '';
  var id = _newId('ct-');
  db.prepare(
    "INSERT INTO contrataciones (id, empresa_id, nombres, apellidos, cedula, telefono, correo, cargo, " +
    "  fecha_ingreso, sede_id, empresa_usuaria, examenes_ips, paso_actual, estado, sel_aspirante_id, created_at, updated_at) " +
    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, 'en_proceso', ?, ?, ?)"
  ).run(
    id,
    empresaKey,
    nombres || 'SIN NOMBRE',
    apellidos,
    cedula || null,
    a.celular || null,
    a.correo || null,
    a.cargo || 'SIN CARGO',
    fecha,
    empresaUsuaria || null,
    ips || null,
    a.id,
    now,
    now
  );
  return {
    creada: true,
    contratacionId: id,
    pasoActual: 1,
    estado: 'en_proceso',
    mensaje: 'Proceso de contratación iniciado en el paso 1 (Memo / Correo).'
  };
}

// 📦1226 · El proceso de Contratación que nació de cada aspirante (si hay):
// UNA consulta para toda la lista (no una por fila). Si la columna todavia
// no existe (BD vieja sin la migración), la vista simplemente no muestra la
// conexión.
function _anexarContrataciones(lista) {
  var db = _getDb();
  if (!db || !lista || !lista.length) return;
  var mapa = {};
  try {
    db.prepare(
      'SELECT id, sel_aspirante_id, paso_actual, estado FROM contrataciones WHERE sel_aspirante_id IS NOT NULL'
    ).all().forEach(function (r) {
      mapa[r.sel_aspirante_id] = {
        id: r.id,
        pasoActual: r.paso_actual,
        estado: r.estado
      };
    });
  } catch (e) {
    return;
  }
  lista.forEach(function (a) {
    var c = mapa[a.id] || null;
    a.contratacionId = c ? c.id : null;
    a.contratacionPaso = c ? c.pasoActual : null;
    a.contratacionEstado = c ? c.estado : null;
  });
}

// 📦1227 · LO QUE YA ESTABA CERRADO TAMBIÉN SE CONECTA: un proceso de
// Selección que se cerró en "Contratado" ANTES de que existiera esta conexión
// (o que se cerró con la app sin el código nuevo) queda sin proceso de
// Contratación y se pierde en las DOS pantallas. Aquí se reparan: los que están
// cerrados y no tienen proceso, lo reciben.
//
// Es idempotente (la costura `sel_aspirante_id` lo dice) y NO inventa: solo
// conecta los procesos que de verdad están cerrados en "Contratado".
function _conectarContrataciones(lista) {
  var db = _getDb();
  if (!db || !lista || !lista.length) return;
  var creados = 0;
  for (var i = 0; i < lista.length; i++) {
    var a = lista[i];
    var etapa = a.etapas && a.etapas.contratacion;
    if (!etapa || etapa.estado !== 'realizado') continue;
    var r = _iniciarContratacion(a, etapa.fecha || null);
    if (r && r.creada) {
      creados++;
      _log('CONTRATACION', 'OK', 'aspirante ' + a.id + ' · proceso ' + r.contratacionId + ' (reparado)');
    }
  }
  if (creados) _log('CONTRATACION', 'OK', creados + ' proceso(s) de contratacion reparados');
}

function _handlerRegistrarAvance(payload) {
  var p = payload || {};
  var a = _buscarAspirante(p.id);
  if (!a) {
    _log('AVANCE', 'ERROR', 'no existe');
    return _err('NOT_FOUND', 'El aspirante no existe.');
  }
  var baja = _rechazarSiCerrado(a);
  if (baja) return baja;
  if (SELECCION_ETAPAS.indexOf(p.etapa) < 0) {
    return _err('INVALID_INPUT', 'La etapa indicada no existe.');
  }
  if (ESTADOS_ETAPA.indexOf(p.estado) < 0) {
    return _err('INVALID_INPUT', 'El estado indicado no existe.');
  }
  var fecha = _fechaIso(p.fecha) || _hoyIso();
  // 📦1216 · La hora es opcional, pero si viene tiene que ser HH:MM valida.
  var hora = null;
  if (p.hora != null && String(p.hora).trim() !== '') {
    hora = _horaIso(p.hora);
    if (!hora) {
      return _err('INVALID_INPUT', 'La hora indicada no es válida (use HH:MM).');
    }
  }
  // 📦1214 · El avance no puede ser anterior a la fecha programada de la etapa.
  // Esto BLOQUEA: no se escribe ni el evento ni la fila.
  var bloqueo = _bloqueoFechaProgramada(a, p.etapa, p.estado, fecha);
  if (bloqueo) {
    _log('AVANCE', 'ERROR', 'aspirante ' + a.id + ' · etapa ' + p.etapa +
      ' · fecha ' + bloqueo.fecha + ' anterior a la programada ' + bloqueo.fechaProgramada);
    return _err('FECHA_ANTERIOR', bloqueo.mensaje, bloqueo);
  }
  // 📦1217 · Cerrar la etapa Pruebas (y con eso avanzar) exige el
  // RESULTADO de la prueba. Sin resultado, la linea de tiempo decia
  // "Pruebas REALIZADO" al lado de un informe que decia "Sin resultado
  // registrado": dos verdades en la misma pantalla. El resultado puede ser
  // el que escribe el modal de avance o el que YA tiene la etapa (el
  // veredicto de la prueba psicotecnica): en ese caso no se borra.
  if (p.etapa === 'pruebas' && p.estado === 'realizado') {
    var resultadoNuevo = String(p.resultado == null ? '' : p.resultado).trim();
    var etapaPruebas = a.etapas && a.etapas.pruebas;
    var resultadoViejo = etapaPruebas && etapaPruebas.resultado
      ? String(etapaPruebas.resultado).trim() : '';
    if (!resultadoNuevo && !resultadoViejo) {
      _log('AVANCE', 'ERROR', 'aspirante ' + a.id + ' · etapa pruebas sin resultado');
      return _err('VALIDATION',
        'Para cerrar Pruebas y avanzar, registra el resultado de la prueba.',
        { errores: { resultado: 'El resultado de la prueba es obligatorio para cerrar la etapa Pruebas.' } });
    }
    // Sin resultado nuevo, la etapa conserva el que ya tenia.
    if (!resultadoNuevo) p.resultado = resultadoViejo;
  }
  // 📦1220 · Cerrar la etapa Exámenes médicos (y con eso avanzar a
  // Contratación) exige LEER el examen: la remisión médica o el certificado
  // de aptitud. Sin lectura, la linea de tiempo decia "Exámenes médicos
  // REALIZADO" sin que nadie hubiera visto el examen: dos verdades en la
  // misma pantalla. La evidencia puede ser la que llega con el avance o la
  // que YA tiene la etapa (lo que ya esta escrito no se borra). Y una etapa
  // que ya estaba REALIZADA (las filas viejas) no se vuelve a pedir: solo
  // se exige para las que se cierran desde ahora.
  if (p.etapa === 'examenes' && p.estado === 'realizado') {
    var etapaExamenes = a.etapas && a.etapas.examenes;
    var evidenciaNueva = _validarExamenMedico(p.examenMedico);
    var evidenciaVieja = etapaExamenes && etapaExamenes.examenMedico;
    var yaRealizada = !!(etapaExamenes && etapaExamenes.estado === 'realizado');
    if (!evidenciaNueva && !evidenciaVieja && !yaRealizada) {
      _log('AVANCE', 'ERROR', 'aspirante ' + a.id + ' · etapa examenes sin la lectura del examen');
      return _err('VALIDATION',
        'Para cerrar Exámenes médicos y avanzar, lee el examen (remisión o certificado de aptitud).',
        { errores: { examenMedico: 'La lectura del examen médico es obligatoria para cerrar la etapa Exámenes médicos.' } });
    }
    if (evidenciaNueva) p.examenMedico = evidenciaNueva;
  }
  var advertencias = _registrarAvance(a, p.etapa, p.estado, fecha, p.resultado, p.nota, hora, p.examenMedico);
  // 📦1219 · Cerrar Pruebas EJECUTA la etapa "Apto por definir": el resultado
  // de las pruebas la decide (apto -> el proceso sigue al paso 5; no apto ->
  // el proceso termina ahi, con la nota que se escribio).
  var aptoAutomatico = null;
  if (p.etapa === 'pruebas' && p.estado === 'realizado') {
    aptoAutomatico = _ejecutarAptoAutomatico(a, {
      resultado: p.resultado,
      nota: p.nota,
      fecha: fecha,
      autor: _autorDeSesion(p.token)
    });
  }
  // 📦1226 · Cerrar la etapa "Contratado" CONECTA con el módulo de
  // Contratación: nace el proceso (paso 1 · Memo / Correo) para que la
  // contratación continúe allá. Si el proceso ya existía, se devuelve el
  // mismo (un aspirante no puede tener dos procesos de contratación).
  var contratacion = null;
  if (p.etapa === 'contratacion' && p.estado === 'realizado') {
    contratacion = _iniciarContratacion(a, fecha);
    _log('CONTRATACION', contratacion.creada ? 'OK' : 'AVISO',
      'aspirante ' + a.id + ' · ' + (contratacion.mensaje || ''));
  }
  _log('AVANCE', 'OK', 'aspirante ' + a.id + ' · etapa ' + p.etapa + ' · estado ' + p.estado +
    (hora ? ' · hora ' + hora : '') +
    (aptoAutomatico ? ' · apto ' + aptoAutomatico.decision : ''));
  return _ok({ id: a.id, etapa: p.etapa, advertencias: advertencias,
    aptoAutomatico: aptoAutomatico, contratacion: contratacion });
}

function _handlerSetProximoContacto(payload) {
  var p = payload || {};
  var a = _buscarAspirante(p.id);
  if (!a) {
    _log('CONTACTO', 'ERROR', 'no existe');
    return _err('NOT_FOUND', 'El aspirante no existe.');
  }
  var baja = _rechazarSiCerrado(a);
  if (baja) return baja;
  a.proximoContacto = p.fecha ? (_fechaIso(p.fecha) || null) : null;
  a.updatedAt = _ahora();
  _guardarAspirante(a);
  _crearEvento(a.id, 'proximo_contacto', null, a.proximoContacto || _hoyIso(),
    a.proximoContacto ? 'Próximo contacto ' + _csvFechaCorta(a.proximoContacto) : 'Próximo contacto quitado',
    'manual');
  _log('CONTACTO', 'OK', 'aspirante ' + a.id);
  return _ok({ id: a.id });
}

function _handlerAgregarObservacion(payload) {
  var p = payload || {};
  var a = _buscarAspirante(p.id);
  if (!a) {
    _log('CONTACTO', 'ERROR', 'no existe');
    return _err('NOT_FOUND', 'El aspirante no existe.');
  }
  var baja = _rechazarSiCerrado(a);
  if (baja) return baja;
  var texto = String(p.texto || '').trim();
  if (!texto) {
    return _err('INVALID_INPUT', 'La observación no puede estar vacía.');
  }
  if (texto.length > 280) {
    return _err('INVALID_INPUT', 'La observación admite máximo 280 caracteres.');
  }
  a.observacion = texto;
  if (Array.isArray(p.etiquetas)) a.etiquetas = p.etiquetas;
  a.updatedAt = _ahora();
  _guardarAspirante(a);
  _crearEvento(a.id, 'observacion', null, _hoyIso(), texto, 'manual');
  _log('CONTACTO', 'OK', 'observacion · aspirante ' + a.id);
  return _ok({ id: a.id, etiquetas: a.etiquetas });
}

function _handlerImportarSeleccionCSV(payload) {
  var p = payload || {};
  var empresa = _resolverEmpresa(p.empresaId || p.companyName || p.empresa);
  if (!empresa) return _err('INVALID_INPUT', 'Falta la empresa destino.');
  var db = _getDb();
  if (!db) return _err('NO_DB', 'BD no disponible');
  var csv = String(p.csv || '');
  if (!csv.trim()) {
    _log('IMPORT', 'ERROR', 'csv vacio');
    return _err('INVALID_INPUT', 'El archivo CSV está vacío.');
  }

  var separador = _detectarSeparador(csv);
  var filas = _parsearCsv(csv, separador);
  if (!filas.length) {
    _log('IMPORT', 'ERROR', 'sin filas');
    return _err('INVALID_INPUT', 'El archivo CSV no tiene filas.');
  }

  // Índice de columnas por nombre del encabezado (tolerante a espacios y acentos).
  var indice = {};
  var encabezado = filas[0];
  CLAVES_CSV_LOOKUP(indice, encabezado);

  var advertencias = [];
  var preparacion = [];
  var cedulasVistas = {};
  var anioPestana = p.anioPestana ? parseInt(p.anioPestana, 10) : null;

  for (var i = 1; i < filas.length; i++) {
    var fila = filas[i];
    var vacia = fila.every(function (c) { return !String(c || '').trim(); });
    if (vacia) continue;
    var numeroFila = i + 1;
    var mapeado = _mapearFila(fila, indice, advertencias, {
      numeroFila: numeroFila,
      anioPestana: anioPestana
    });
    if (!mapeado) continue;
    if (cedulasVistas[mapeado.datos.cedula]) {
      advertencias.push({
        fila: numeroFila,
        campo: 'CEDULA',
        mensaje: 'Cédula duplicada dentro del archivo: la fila se omite.',
        omite: true
      });
      continue;
    }
    cedulasVistas[mapeado.datos.cedula] = true;
    preparacion.push({ fila: numeroFila, datos: mapeado.datos });
  }

  // ── Previsualización: no se escribe nada ────────────────────────────────
  if (p.previsualizar) {
    // 📦1153 · La previsualización también avisa de las cédulas dadas de baja
    // (la importación real las omite): si no, el preview promete 7 filas y la
    // importación real omite una.
    preparacion.forEach(function (item) {
      var yaBaja = db.prepare(
        'SELECT eliminado_en FROM sel_aspirantes WHERE empresa_id = ? AND cedula = ? LIMIT 1'
      ).get(empresa.id, item.datos.cedula);
      if (yaBaja && yaBaja.eliminado_en) {
        advertencias.push({
          fila: item.fila,
          campo: 'CEDULA',
          mensaje: 'La cédula está dada de baja en esta empresa: la fila se omite. Restáurala desde "Dados de baja".',
          omite: true
        });
      }
    });
    return _ok({
      previsualizacion: true,
      filas: preparacion.map(function (item) {
        return {
          fila: item.fila,
          nombre: item.datos.nombre,
          cedula: item.datos.cedula,
          cargo: item.datos.cargo,
          fechaInicio: item.datos.fechaInicio,
          periodo: item.datos.periodo,
          aptoEstado: item.datos.aptoEstado,
          aptoPuntaje: item.datos.aptoPuntaje,
          proximoContacto: item.datos.proximoContacto,
          etapaActual: _etapaActual(item.datos.etapas),
          etiquetas: item.datos.etiquetas
        };
      }),
      advertencias: advertencias
    });
  }

  // ── Importación real ────────────────────────────────────────────────────
  var creados = 0, actualizados = 0, omitidos = 0;
  var ahora = _ahora();

  try {
    db.exec('BEGIN TRANSACTION');
    preparacion.forEach(function (item) {
      var d = item.datos;
      var existente = db.prepare(
        'SELECT * FROM sel_aspirantes WHERE empresa_id = ? AND cedula = ? LIMIT 1'
      ).get(empresa.id, d.cedula);

      if (existente) {
        // 📦1153 · Un dado de baja NO se resucita con el import: la fila se omite
        // y se avisa. Para volver a tenerlo hay que restaurarlo.
        if (existente.eliminado_en) {
          advertencias.push({
            fila: item.fila,
            campo: 'CEDULA',
            mensaje: 'La cédula está dada de baja en esta empresa: la fila se omite. Restáurala desde "Dados de baja".',
            omite: true
          });
          return;
        }
        var a = _rowToAspirante(existente);
        a.nombre = d.nombre;
        a.celular = d.celular;
        a.correo = d.correo;
        a.cargo = d.cargo;
        a.aptoEstado = d.aptoEstado;
        a.aptoPuntaje = d.aptoPuntaje;
        a.proximoContacto = d.proximoContacto;
        a.observacion = d.observacion;
        a.etiquetas = d.etiquetas;
        // 📦1207 · El mes del proceso lo da la pestana del archivo: si la
        // fila trae PERIODO, el Aspirante pasa a ese mes.
        if (d.periodo) a.periodo = d.periodo;
        // Solo mueve una etapa HACIA adelante (cap. 8.4).
        SELECCION_ETAPAS.forEach(function (e) {
          var nueva = d.etapas[e];
          var vieja = a.etapas[e];
          if (!nueva) return;
          var ordenNuevo = ORDEN_ESTADO_ETAPA[nueva.estado] || 0;
          var ordenViejo = ORDEN_ESTADO_ETAPA[vieja.estado] || 0;
          if (ordenNuevo > ordenViejo) {
            a.etapas[e] = {
              estado: nueva.estado,
              fecha: nueva.fecha,
              resultado: nueva.resultado,
              nota: nueva.nota
            };
          }
        });
        a.updatedAt = ahora;
        _guardarAspirante(a);
        actualizados++;
        return;
      }

      var id = _newId('sel_');
      db.prepare(
        'INSERT INTO sel_aspirantes (id, empresa_id, nombre, cedula, celular, correo, cargo, ' +
        'fecha_inicio, periodo, etapas, apto_estado, apto_puntaje, proximo_contacto, observacion, ' +
        'etiquetas, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        id, empresa.id, d.nombre, d.cedula, d.celular, d.correo, d.cargo, d.fechaInicio,
        d.periodo || null,
        JSON.stringify(d.etapas), d.aptoEstado, d.aptoPuntaje, d.proximoContacto,
        d.observacion, JSON.stringify(d.etiquetas), ahora, ahora
      );

      // Los eventos del import (cap. 4.5 + Apéndice B): el alta y una por
      // etapa que el archivo deja hecha. 📦1210 · La etapa final la firma el
      // cliente: si todavia no esta, no hay evento de contratacion.
      // 📦1207 · Una fila sin fecha de inicio (la pestana si la da) no tiene
      // fecha para el evento: se registra con la fecha de hoy.
      var fechaEvento = d.fechaInicio || _hoyIso();
      _crearEvento(id, 'alta', null, fechaEvento, 'Alta desde el import', 'import');
      if (d.etapas.pruebas.estado === 'realizado') {
        _crearEvento(id, 'etapa', 'pruebas', d.etapas.pruebas.fecha || fechaEvento,
          d.etapas.pruebas.resultado || 'REALIZADO', 'import', 'realizado');
      }
      if (d.etapas.entrevista.estado === 'realizado') {
        _crearEvento(id, 'etapa', 'entrevista', d.etapas.entrevista.fecha || fechaEvento,
          d.etapas.entrevista.resultado || 'REALIZADO', 'import', 'realizado');
      }
      if (d.etapas.apto.estado !== 'pendiente') {
        _crearEvento(id, 'etapa', 'apto', d.etapas.apto.fecha || fechaEvento,
          d.etapas.apto.resultado || 'CONTRATADO', 'import', d.etapas.apto.estado);
      }
      if (d.etapas.examenes.estado === 'programado') {
        _crearEvento(id, 'etapa', 'examenes', d.etapas.examenes.fecha || fechaEvento,
          d.etapas.examenes.resultado || 'EXA', 'import', 'programado');
      }
      creados++;
    });
    db.exec('COMMIT');
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch (e2) { /* la transaccion ya pudo quedar cerrada */ }
    _log('IMPORT', 'ERROR', e.message);
    return _err('INTERNAL', e.message);
  }

  omitidos = advertencias.filter(function (w) { return w.omite; }).length;
  _log('IMPORT', 'OK', 'creados ' + creados + ' · actualizados ' + actualizados +
    ' · omitidos ' + omitidos + ' · ' + empresa.display_name);
  return _ok({
    creados: creados,
    actualizados: actualizados,
    omitidos: omitidos,
    advertencias: advertencias
  });
}

function _handlerExportarSeleccionCSV(payload) {
  var p = payload || {};
  var empresa = _resolverEmpresa(p.empresaId || p.companyName || p.empresa);
  if (!empresa) return _err('INVALID_INPUT', 'Falta la empresa activa.');
  var db = _getDb();
  if (!db) return _err('NO_DB', 'BD no disponible');

  var lista = _listarAspirantes(empresa.id);
  var filtros = p.filtros || {};
  var periodo = p.periodo || filtros.periodo || null;
  if (periodo === 'todos' || periodo === 'TODOS') periodo = null;

  var seleccion = lista;
  if (Array.isArray(p.ids) && p.ids.length) {
    var orden = {};
    p.ids.forEach(function (id, i) { orden[id] = i; });
    seleccion = lista.filter(function (a) { return orden[a.id] !== undefined; })
      .sort(function (x, y) { return orden[x.id] - orden[y.id]; });
  } else {
    seleccion = _filtrar(lista, {
      busqueda: filtros.busqueda,
      cargo: filtros.cargo,
      estado: filtros.estado,
      periodo: periodo
    });
  }

  var columnas = filtros.columna;
  var direccion = filtros.direccion === 'asc' ? 'asc' : 'desc';
  if (columnas) {
    seleccion = seleccion.slice().sort(function (x, y) {
      var va = _valorOrden(x, columnas);
      var vb = _valorOrden(y, columnas);
      var cmp = 0;
      if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
      else cmp = String(va).localeCompare(String(vb), 'es');
      if (cmp === 0) cmp = String(x.nombre).localeCompare(String(y.nombre), 'es');
      return direccion === 'asc' ? cmp : -cmp;
    });
  }

  var lineas = [CSV_ENCABEZADO.join(';')];
  seleccion.forEach(function (a) {
    lineas.push(_csvDeAspirante(a).join(';'));
  });
  var contenido = '\ufeff' + lineas.join('\r\n') + '\r\n';

  var nombreArchivo = 'kair-seleccion-' +
    String(empresa.display_name || 'empresa').toLowerCase().replace(/[^a-z0-9]+/g, '-') +
    '-' + _hoyIso() + '.csv';
  var carpeta = _carpetaDeExport();
  var ruta = path.join(carpeta, nombreArchivo);
  try {
    fs.writeFileSync(ruta, contenido, 'utf8');
  } catch (e) {
    _log('EXPORT', 'ERROR', e.message);
    return _err('WRITE_FAILED', 'No se pudo escribir el archivo: ' + e.message);
  }
  _log('EXPORT', 'OK', seleccion.length + ' filas · ' + nombreArchivo);
  return _ok({
    url: 'file:///' + ruta.replace(/\\/g, '/'),
    ruta: ruta,
    nombre: nombreArchivo,
    filas: seleccion.length,
    contenido: contenido
  });
}

function _valorOrden(a, columna) {
  switch (columna) {
    case 'cedula': return a.cedula;
    case 'cargo': return a.cargo || '';
    case 'fechaInicio': case 'inicio': return a.fechaInicio || '';
    case 'apto': return a.aptoEstado === 'contratado' ? 'zzz-contratado' : (a.aptoPuntaje == null ? '' : String(a.aptoPuntaje).padStart(9, '0'));
    case 'estado': return a.proximoContacto || '';
    case 'nombre': return a.nombre || '';
    default: return a.nombre || '';
  }
}

// ═══════════════════════════════════════════════════════════════════
// 📦1174 · PRUEBA PSICOTÉCNICA Y "NO CONTINÚA"
// El informe del proveedor NO trae veredicto: la decisión y su motivo son
// siempre de una persona. La app guarda los datos y la decisión, no la
// calcula.
// ═══════════════════════════════════════════════════════════════════

var PERFILES_DISC = ['personal', 'laboral', 'combinado'];
var NIVELES_ANCLA = ['Muy alto', 'Alto', 'Moderado', 'Bajo'];
var VEREDICTOS_PRUEBA = ['pasa', 'no_pasa'];

function _validarPruebaPsico(p) {
  var errores = {};
  var datos = {};

  var fecha = _fechaIso(p.fecha);
  if (!fecha) {
    errores.fecha = 'La fecha del informe es obligatoria.';
  } else if (fecha > _hoyIso()) {
    errores.fecha = 'La fecha del informe no puede ser futura.';
  } else {
    datos.fecha = fecha;
  }

  var proveedor = _normEspacios(p.proveedor);
  if (proveedor.length > 80) {
    errores.proveedor = 'El nombre de la prueba admite máximo 80 caracteres.';
  }
  datos.proveedor = proveedor || null;

  var perfil = String(p.perfil || 'laboral');
  if (PERFILES_DISC.indexOf(perfil) < 0) {
    errores.perfil = 'El perfil DISC no es válido.';
  } else {
    datos.perfil = perfil;
  }

  // Los cuatro puntajes van juntos o no va ninguno: un DISC a medias no se
  // puede leer en la tarjeta.
  var claves = ['d', 'i', 's', 'c'];
  var crudos = claves.map(function (k) { return p.disc ? p.disc[k] : null; });
  var llenos = crudos.filter(function (v) {
    return v !== null && v !== undefined && String(v).trim() !== '';
  });
  if (llenos.length && llenos.length !== 4) {
    errores.disc = 'Los cuatro puntajes DISC van juntos: D, I, S y C.';
  } else if (llenos.length === 4) {
    var disc = {};
    for (var i = 0; i < claves.length; i++) {
      var n = parseInt(crudos[i], 10);
      if (isNaN(n) || n < 0 || n > 99) {
        errores.disc = 'Cada puntaje DISC es un número entre 0 y 99.';
        break;
      }
      disc[claves[i]] = n;
    }
    if (!errores.disc) datos.disc = disc;
  }

  var dominantes = _normEspacios(p.dominantes);
  if (dominantes.length > 60) {
    errores.dominantes = 'Las dimensiones dominantes admiten máximo 60 caracteres.';
  }
  datos.dominantes = dominantes || null;

  var patron = _normEspacios(p.patron);
  if (patron.length > 60) {
    errores.patron = 'El patrón admite máximo 60 caracteres.';
  }
  datos.patron = patron || null;

  var anclas = [];
  if (Array.isArray(p.anclas)) {
    for (var j = 0; j < p.anclas.length && j < 8; j++) {
      var an = p.anclas[j] || {};
      var nombre = _normEspacios(an.nombre);
      if (!nombre) continue;
      if (nombre.length > 60) {
        errores.anclas = 'El nombre de un ancla admite máximo 60 caracteres.';
        break;
      }
      var item = { nombre: nombre, puntaje: null, nivel: null };
      if (an.puntaje !== null && an.puntaje !== undefined && String(an.puntaje).trim() !== '') {
        var pf = parseFloat(String(an.puntaje).replace(',', '.'));
        if (isNaN(pf) || pf < 0 || pf > 100) {
          errores.anclas = 'El puntaje de un ancla es un número entre 0 y 100.';
          break;
        }
        item.puntaje = pf;
      }
      var nivel = _normEspacios(an.nivel);
      if (nivel.length > 20) {
        errores.anclas = 'El nivel de un ancla admite máximo 20 caracteres.';
        break;
      }
      item.nivel = nivel || null;
      anclas.push(item);
    }
  }
  datos.anclas = anclas;

  // Lo que el informe trae y la persona NO edita: quedan como evidencia.
  var experiencia = _normEspacios(p.experiencia);
  if (experiencia.length > 60) {
    errores.experiencia = 'La experiencia admite máximo 60 caracteres.';
  }
  datos.experiencia = experiencia || null;

  var fase = _normEspacios(p.fase);
  if (fase.length > 60) {
    errores.fase = 'La fase admite máximo 60 caracteres.';
  }
  datos.fase = fase || null;

  var nombreInforme = _normEspacios(p.nombreInforme);
  if (nombreInforme.length > 120) {
    errores.nombreInforme = 'El nombre del informe admite máximo 120 caracteres.';
  }
  datos.nombreInforme = nombreInforme || null;

  // El ranking COMPLETO del informe (las 8 anclas). El modal edita 3.
  var anclasInforme = [];
  if (Array.isArray(p.anclasInforme)) {
    for (var q = 0; q < p.anclasInforme.length && q < 12; q++) {
      var ai = p.anclasInforme[q] || {};
      var nom = _normEspacios(ai.nombre);
      if (!nom || nom.length > 60) continue;
      var item = { nombre: nom, puntaje: null, nivel: null };
      if (ai.puntaje !== null && ai.puntaje !== undefined && String(ai.puntaje).trim() !== '') {
        var pi = parseFloat(String(ai.puntaje).replace(',', '.'));
        if (!isNaN(pi) && pi >= 0 && pi <= 100) item.puntaje = pi;
      }
      var niv = _normEspacios(ai.nivel);
      if (niv && niv.length <= 20) item.nivel = niv;
      anclasInforme.push(item);
    }
  }
  datos.anclasInforme = anclasInforme;

  var veredicto = String(p.veredicto || '');
  if (VEREDICTOS_PRUEBA.indexOf(veredicto) < 0) {
    errores.veredicto = 'Elegí si el aspirante pasa o no pasa.';
  } else {
    datos.veredicto = veredicto;
  }

  var motivo = _normEspacios(p.motivo);
  if (!motivo) {
    errores.motivo = 'El motivo de la decisión es obligatorio.';
  } else if (motivo.length > 280) {
    errores.motivo = 'El motivo admite máximo 280 caracteres.';
  } else {
    datos.motivo = motivo;
  }

  return { ok: Object.keys(errores).length === 0, errores: errores, datos: datos };
}

// 📦1175 · Valida los parametros de aceptacion. Los criterios se escriben
// con los NIVELES del informe: un nivel desconocido se rechaza (para que
// nadie escriba un criterio que la app no puede comparar).
function _validarPerfilAceptacion(p) {
  var errores = {};
  var datos = {};
  var motor = _motor();
  if (!motor) return { ok: false, errores: { motor: 'No se pudo cargar el motor.' }, datos: {} };

  var perfilDisc = String(p.perfilDisc || 'laboral');
  if (['personal', 'laboral', 'combinado'].indexOf(perfilDisc) < 0) {
    errores.perfilDisc = 'El perfil DISC no es valido.';
  } else {
    datos.perfilDisc = perfilDisc;
  }

  var leerNiveles = function (txt) {
    var salida = {};
    var src = txt && typeof txt === 'object' ? txt : {};
    Object.keys(src).forEach(function (k) {
      var clave = String(k).toLowerCase();
      if (['d', 'i', 's', 'c'].indexOf(clave) < 0) return;
      var nivel = motor.normalizarNivel(src[k], 'disc');
      if (!nivel) {
        errores['disc.' + clave] = 'Ese nivel no existe (Bajo, Medio, Alto o Muy alto).';
        return;
      }
      salida[clave] = nivel;
    });
    return salida;
  };

  datos.discMin = leerNiveles(p.discMin);
  datos.discMax = leerNiveles(p.discMax);

  var anclas = [];
  if (Array.isArray(p.anclasMin)) {
    for (var j = 0; j < p.anclasMin.length && j < 12; j++) {
      var an = p.anclasMin[j] || {};
      var nombre = _normEspacios(an.nombre);
      if (!nombre) continue;
      if (nombre.length > 60) {
        errores.anclas = 'El nombre de un ancla admite maximo 60 caracteres.';
        break;
      }
      var nivel = motor.normalizarNivel(an.nivel, 'ancla');
      if (!nivel) {
        errores.anclas = 'El nivel de un ancla no existe (Bajo, Moderado, Alto o Muy alto).';
        break;
      }
      anclas.push({ nombre: nombre, nivel: nivel });
    }
  }
  datos.anclasMin = anclas;

  var letras = function (lista) {
    var out = [];
    (Array.isArray(lista) ? lista : []).forEach(function (l) {
      var L2 = String(l || '').trim().toUpperCase();
      if (['D', 'I', 'S', 'C'].indexOf(L2) >= 0 && out.indexOf(L2) < 0) out.push(L2);
    });
    return out;
  };
  datos.dominantesReq = letras(p.dominantesReq);
  datos.dominantesExcl = letras(p.dominantesExcl);

  var patrones = [];
  (Array.isArray(p.patronReq) ? p.patronReq : []).forEach(function (x) {
    var s = _normEspacios(x);
    if (s && s.length <= 60 && patrones.indexOf(s) < 0) patrones.push(s);
  });
  datos.patronReq = patrones;

  var nota = _normEspacios(p.nota);
  if (nota.length > 280) {
    errores.nota = 'La nota admite maximo 280 caracteres.';
  }
  datos.nota = nota || null;

  // Un perfil sin ningun criterio NO decide nada: se avisa para que la
  // persona sepa que la app no va a proponer nada.
  var vacio = !Object.keys(datos.discMin).length && !Object.keys(datos.discMax).length &&
    !datos.anclasMin.length && !datos.dominantesReq.length && !datos.dominantesExcl.length &&
    !datos.patronReq.length;
  if (vacio) {
    errores.criterios = 'Escribe al menos un criterio de aceptacion.';
  }

  return { ok: Object.keys(errores).length === 0, errores: errores, datos: datos };
}

// 📦1175 · Guarda el resultado de la prueba. GUARDAR YA NO CIERRA el proceso:
// el veredicto y el cierre son dos decisiones distintas (el cierre es un acto
// aparte, con su motivo, en "No continua").
function _handlerGuardarPruebaPsico(payload) {
  var p = payload || {};
  var a = _buscarAspirante(p.id);
  if (!a) {
    _log('PRUEBA', 'ERROR', 'no existe');
    return _err('NOT_FOUND', 'El aspirante no existe.');
  }
  var cerrado = _rechazarSiCerrado(a);
  if (cerrado) return cerrado;
  var v = _validarPruebaPsico(p);
  if (!v.ok) {
    _log('PRUEBA', 'ERROR', 'validacion');
    return _err('VALIDATION', 'Revisa los datos de la prueba.', { errores: v.errores });
  }
  var autor = _autorDeSesion(p.token);
  var ahora = _ahora();
  var datos = v.datos;
  datos.decididoPor = autor;
  datos.decididoEn = ahora;
  // 📦1175 · De donde sale el veredicto: si coincide con lo que dijo el perfil
  // es "del perfil"; si la persona lo cambio, es manual. El puente lo decide:
  // el renderer no puede declararse automatico.
  var evaluacion = (p.evaluacion && typeof p.evaluacion === 'object') ? p.evaluacion : null;
  var esperado = (evaluacion && evaluacion.cumple) ? 'pasa' : 'no_pasa';
  datos.veredictoOrigen = (evaluacion && esperado === datos.veredicto) ? 'perfil' : 'manual';
  if (evaluacion) {
    datos.evaluacion = {
      cumple: !!evaluacion.cumple,
      perfilVersion: evaluacion.perfilVersion == null ? null : evaluacion.perfilVersion,
      criterios: Array.isArray(evaluacion.criterios) ? evaluacion.criterios : []
    };
  }
  var db = _getDb();
  if (!db) return _err('NO_DB', 'BD no disponible');
  // 📦1177 · Guardar el informe ES hacer la etapa "pruebas": la etapa queda
  // realizada con la fecha del informe y el veredicto como resultado. Sin
  // esto la tabla mostraba una cosa y el expediente otra.
  a.pruebaPsico = datos;
  _derivarEtapaPruebas(a.etapas, datos);
  db.prepare('UPDATE sel_aspirantes SET prueba_psico = ?, etapas = ?, updated_at = ? WHERE id = ?')
    .run(JSON.stringify(datos), JSON.stringify(a.etapas), ahora, a.id);
  _crearEvento(a.id, 'prueba_psico', 'pruebas', datos.fecha,
    'Prueba ' + (datos.proveedor ? datos.proveedor + ' · ' : '') +
    (datos.veredicto === 'pasa' ? 'PASA' : 'NO PASA') + ' · ' + datos.motivo,
    'manual', 'realizado');
  // 📦1219 · Esto cambio: el veredicto de la prueba psicotecnica ahora
  // EJECUTA la etapa "Apto por definir". APTO deja el apto definido (y el
  // proceso sigue al paso 5) y NO APTO lo marca y termina el proceso ahi, con
  // el motivo del informe como nota. El cierre sigue siendo reversible (se
  // reabre desde el expediente).
  var aptoAutomatico = _ejecutarAptoAutomatico(a, {
    resultado: datos.veredicto === 'pasa' ? 'PASA' : 'NO PASA',
    nota: datos.motivo,
    fecha: datos.fecha,
    autor: autor
  });
  var noContinua = !!a.noContinua;

  _log('PRUEBA', 'OK', 'aspirante ' + a.id + ' · veredicto ' + datos.veredicto +
    (autor ? ' · con autor' : ' · SIN autor') +
    (aptoAutomatico ? ' · apto ' + aptoAutomatico.decision : ''));
  return _ok({ id: a.id, pruebaPsico: datos, noContinua: noContinua, aptoAutomatico: aptoAutomatico });
}

// 📦1175 · El perfil VIGENTE de una empresa. Es UNO (los parametros son
// globales); las versiones anteriores quedan como historico.
function _perfilVigente(empresaId) {
  var db = _getDb();
  if (!db || !empresaId) return null;
  var fila;
  try {
    fila = db.prepare(
      'SELECT * FROM sel_perfil_aceptacion WHERE empresa_id = ? AND vigente = 1 LIMIT 1'
    ).get(empresaId);
  } catch (e) {
    // Una BD sin la tabla todavia (arranque en curso): no hay perfil.
    return null;
  }
  return fila ? _perfilDeFila(fila) : null;
}

// La fila del perfil (JSON en texto) al objeto que entiende el motor.
function _perfilDeFila(fila) {
  var leerJson = function (txt, porDefecto) {
    if (!txt) return porDefecto;
    try { return JSON.parse(txt); } catch (e) { return porDefecto; }
  };
  return {
    id: fila.id,
    empresaId: fila.empresa_id,
    version: fila.version,
    vigente: !!fila.vigente,
    perfilDisc: fila.perfil_disc || 'laboral',
    discMin: leerJson(fila.disc_min, {}),
    discMax: leerJson(fila.disc_max, {}),
    anclasMin: leerJson(fila.anclas_min, []),
    dominantesReq: leerJson(fila.dominantes_req, []),
    dominantesExcl: leerJson(fila.dominantes_excl, []),
    patronReq: leerJson(fila.patron_req, []),
    nota: fila.nota || null,
    creadoPor: fila.creado_por || null,
    creadoEn: fila.creado_en || null
  };
}

// 📦1175 · Evalua un informe contra el perfil vigente de la empresa. Si
// no hay perfil (o el perfil no define ningun criterio) NO evalua: el
// veredicto es de la persona.
function _evaluarContraPerfil(empresaId, datos) {
  var perfil = _perfilVigente(empresaId);
  if (!perfil) return null;
  var motor = _motor();
  if (!motor) return null;
  return motor.evaluarPerfil(datos, perfil);
}

// 📦1175 · Los parametros de aceptacion: uno global por empresa.
function _handlerLeerPerfilAceptacion(payload) {
  var p = payload || {};
  var empresa = _resolverEmpresa(p.empresaId || p.companyName || p.empresa);
  if (!empresa) return _err('INVALID_INPUT', 'Falta la empresa activa.');
  var db = _getDb();
  if (!db) return _err('NO_DB', 'BD no disponible');
  var perfil = _perfilVigente(empresa.id);
  var versiones = [];
  try {
    var filas = db.prepare(
      'SELECT * FROM sel_perfil_aceptacion WHERE empresa_id = ? ORDER BY version DESC'
    ).all(empresa.id);
    versiones = filas.map(function (f) { return _perfilDeFila(f); });
  } catch (e) {
    versiones = [];
  }
  _log('PERFIL', 'OK', (perfil ? 'v' + perfil.version : 'sin perfil') + ' · '
    + empresa.display_name);
  return _ok({ perfil: perfil, versiones: versiones });
}

// 📦1175 · Guardar los parametros: cada guardado es una VERSION NUEVA.
// La anterior queda como historico (vigente = 0): la decision de un
// proceso conserva el perfil con el que se tomo.
function _handlerGuardarPerfilAceptacion(payload) {
  var p = payload || {};
  var empresa = _resolverEmpresa(p.empresaId || p.companyName || p.empresa);
  if (!empresa) return _err('INVALID_INPUT', 'Falta la empresa activa.');
  var v = _validarPerfilAceptacion(p);
  if (!v.ok) {
    _log('PERFIL', 'ERROR', 'validacion');
    return _err('VALIDATION', 'Revisa los parametros de aceptacion.', { errores: v.errores });
  }
  var db = _getDb();
  if (!db) return _err('NO_DB', 'BD no disponible');
  var motor = _motor();
  if (!motor) return _err('NO_MOTOR', 'No se pudo cargar el motor de aceptacion.');
  var ahora = _ahora();
  var autor = _autorDeSesion(p.token);
  var version = 1;
  try {
    var max = db.prepare('SELECT MAX(version) AS v FROM sel_perfil_aceptacion WHERE empresa_id = ?')
      .get(empresa.id);
    version = (max && max.v ? Number(max.v) : 0) + 1;
    // La version anterior deja de ser vigente (una sola vigente por empresa).
    db.prepare('UPDATE sel_perfil_aceptacion SET vigente = 0, updated_at = ? WHERE empresa_id = ? AND vigente = 1')
      .run(ahora, empresa.id);
  } catch (e) {
    return _err('NO_DB', 'No se pudo guardar la version del perfil.');
  }
  var id = _newId('sel_pf_');
  db.prepare(
    'INSERT INTO sel_perfil_aceptacion (id, empresa_id, version, vigente, perfil_disc, ' +
    'disc_min, disc_max, anclas_min, dominantes_req, dominantes_excl, patron_req, ' +
    'nota, creado_por, creado_en, created_at, updated_at) ' +
    'VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id, empresa.id, version, v.datos.perfilDisc,
    JSON.stringify(v.datos.discMin), JSON.stringify(v.datos.discMax),
    JSON.stringify(v.datos.anclasMin), JSON.stringify(v.datos.dominantesReq),
    JSON.stringify(v.datos.dominantesExcl), JSON.stringify(v.datos.patronReq),
    v.datos.nota, autor, ahora, ahora, ahora
  );
  _log('PERFIL', 'OK', 'v' + version + ' · ' + empresa.display_name +
    (autor ? ' · con autor' : ' · SIN autor'));
  return _ok({ perfil: _perfilVigente(empresa.id), version: version });
}

// Cierra el proceso por un motivo propio (no tiene que ser la prueba).
function _handlerMarcarNoContinua(payload) {
  var p = payload || {};
  var a = _buscarAspirante(p.id);
  if (!a) {
    _log('NO_CONTINUA', 'ERROR', 'no existe');
    return _err('NOT_FOUND', 'El aspirante no existe.');
  }
  if (a.baja) {
    return _err('BAJA', 'El aspirante está dado de baja. Restáuralo para modificarlo.');
  }
  if (a.noContinua) {
    return _err('YA_NO_CONTINUA', 'El proceso ya está cerrado como "No continúa".');
  }
  var motivo = _normEspacios(p.motivo);
  if (!motivo) {
    _log('NO_CONTINUA', 'ERROR', 'sin motivo');
    return _err('VALIDATION', 'Escribe por qué no continúa.', {
      errores: { motivo: 'Escribe por qué no continúa.' }
    });
  }
  if (motivo.length > 280) {
    return _err('VALIDATION', 'El motivo admite máximo 280 caracteres.', {
      errores: { motivo: 'El motivo admite máximo 280 caracteres.' }
    });
  }
  var autor = _autorDeSesion(p.token);
  var ahora = _ahora();
  var db = _getDb();
  if (!db) return _err('NO_DB', 'BD no disponible');
  db.prepare(
    'UPDATE sel_aspirantes SET no_continua_en = ?, no_continua_motivo = ?, ' +
    'no_continua_por = ?, updated_at = ? WHERE id = ?'
  ).run(ahora, motivo, autor, ahora, a.id);
  _crearEvento(a.id, 'no_continua', null, _hoyIso(), 'No continúa: ' + motivo, 'manual');
  _log('NO_CONTINUA', 'OK', 'aspirante ' + a.id + (autor ? ' · con autor' : ' · SIN autor'));
  return _ok({ id: a.id, noContinuaEn: ahora, noContinuaPor: autor, noContinuaMotivo: motivo });
}

// Reabre el proceso. El historial del cierre queda en la línea de tiempo.
function _handlerReabrirProceso(payload) {
  var p = payload || {};
  var a = _buscarAspirante(p.id);
  if (!a) {
    _log('REABRIR', 'ERROR', 'no existe');
    return _err('NOT_FOUND', 'El aspirante no existe.');
  }
  if (!a.noContinua) {
    return _err('NO_CERRADO', 'El proceso no está cerrado como "No continúa".');
  }
  var autor = _autorDeSesion(p.token);
  var db = _getDb();
  if (!db) return _err('NO_DB', 'BD no disponible');
  // 📦1219 · Si el proceso se cerro por NO APTO, reabrirlo devuelve la etapa
  // "Apto por definir" a pendiente: la decision se vuelve a tomar (el
  // historial queda entero en la linea de tiempo).
  if (a.aptoEstado === 'no_apto') {
    a.aptoEstado = 'pendiente';
    a.aptoPuntaje = null;
    if (a.etapas && a.etapas.apto) {
      a.etapas.apto = { estado: 'pendiente', fecha: null, resultado: null, nota: null };
    }
    a.updatedAt = _ahora();
    _guardarAspirante(a);
  }
  db.prepare(
    'UPDATE sel_aspirantes SET no_continua_en = NULL, no_continua_motivo = NULL, ' +
    'no_continua_por = NULL, updated_at = ? WHERE id = ?'
  ).run(_ahora(), a.id);
  _crearEvento(a.id, 'reapertura', null, _hoyIso(),
    'Proceso reabierto' + (autor ? ' por ' + autor : '') +
    '. Estuvo cerrado por: ' + (a.noContinuaMotivo || 'sin motivo'), 'manual');
  _log('REABRIR', 'OK', 'aspirante ' + a.id);
  return _ok({ id: a.id });
}

// 📦1174 · Lee el informe en PDF que el usuario solto en el modal. NO
// registra nada: solo devuelve los datos para que la persona los revise.
async function _handlerLeerPruebaPsicoPdf(payload) {
  var p = payload || {};
  var bytes = p.bytes;
  if (!bytes || !bytes.length) {
    _log('PRUEBA', 'ERROR', 'sin archivo');
    return _err('INVALID_INPUT', 'No llegó el archivo del informe.');
  }
  var buf = Buffer.from(bytes);
  if (buf.length > 40 * 1024 * 1024) {
    _log('PRUEBA', 'ERROR', 'archivo muy grande');
    return _err('INVALID_INPUT', 'El archivo es demasiado grande (máximo 40 MB).');
  }
  var r = await _extraerPruebaPsicoBuffer(buf);
  if (!r || !r.success) {
    _log('PRUEBA', 'ERROR', 'pdf');
    return _err((r && r.error && r.error.code) || 'PDF_FAILED',
      (r && r.error && r.error.message) || 'No se pudo leer el informe.');
  }
  _log('PRUEBA', 'OK', 'informe leido · ' + (r.datos.anclas || []).length + ' anclas');
  // 📦1175 · Si la empresa tiene parametros de aceptacion, el veredicto
  // SUGERIDO (y su motivo) vienen con el informe: la vista los pre-selecciona
  // y la persona confirma. Sin parametros, no hay evaluacion.
  var evaluacion = null;
  // 📦1175h · Los parametros de aceptacion son POR EMPRESA: si el
  // informe llega sin empresa no hay nada que evaluar. Se avisa con
  // empresaResuelta para que la app NO diga "no hay parametros"
  // cuando SI los hay: ese mensaje fue el que confundio al owner.
  var empresaResuelta = false;
  try {
    var emp = _resolverEmpresa(p.empresaId || p.companyName || p.empresa);
    empresaResuelta = !!emp;
    if (!emp) {
      _log('PRUEBA', 'WARN', 'informe sin empresa: no se puede evaluar el perfil');
    }
    evaluacion = emp ? _evaluarContraPerfil(emp.id, r.datos) : null;
  } catch (e) {
    // La excepcion NO se traga en silencio: queda en el log.
    _log('PRUEBA', 'ERROR', 'no se pudo evaluar el perfil: ' + e.message);
    evaluacion = null;
  }
  return _ok({
    datos: r.datos,
    avisos: r.avisos || [],
    nombre: _normEspacios(p.nombre) || null,
    evaluacion: evaluacion,
    empresaResuelta: empresaResuelta
  });
}

// ═══════════════════════════════════════════════════════════════════
// 📦 1206 · EXCEL -> CSV: el importador tambien lee .xlsx/.xls
// ═══════════════════════════════════════════════════════════════════
//
// El Excel se convierte al MISMO texto CSV que el importador ya sabe leer,
// para que el importador NO cambie: la persona ve el contenido en el area
// de texto y lo revisa antes de importar (igual que con el CSV).
//
// Electron 37 ya no da la ruta del archivo en el renderer (File.path se fue),
// asi que el renderer manda los BYTES y el main los convierte aqui.

// El formato de celda de Excel (numFmt) dice si la celda es una fecha y si
// trae anio. Se decide por el FORMATO y no por el texto: asi el resultado no
// depende de como este regionalizado el Excel de quien lo abrio.
function _analizarFormatoFecha(z) {
  if (!z) return null;
  var s = String(z).replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '');
  if (/^general$/i.test(s.trim())) return null;
  var tokes = (s.match(/[dmy]/gi) || []).map(function (t) { return t.toLowerCase(); });
  if (!tokes.length) return null;
  var tieneDia = tokes.indexOf('d') !== -1;
  var tieneAnio = tokes.indexOf('y') !== -1;
  var tieneMes = tokes.indexOf('m') !== -1;
  if (!tieneDia || (!tieneMes && !tieneAnio)) return null;
  return { tieneAnio: tieneAnio };
}

// El serial de Excel -> { y, m, d }. El serial es un dia, no una marca de
// tiempo: se lee con SSF, que NO depende del huso horario de la maquina.
function _fechaDesdeSerial(serial) {
  try {
    var d = xlsx.SSF.parse_date_code(serial);
    if (d && d.y) return { y: d.y, m: d.m, d: d.d };
  } catch (e) { /* sin SSF: se devuelve null */ }
  return null;
}

// La celda -> el texto que el importador ya sabe leer:
//   · una fecha -> dd/mm/aaaa (o dd-mm si el formato no trae anio, como la
//     columna ESTADO, que el importador espera en dd-mm).
//   · cualquier otra cosa -> el texto que se VE en la celda (es lo mismo que
//     Excel escribe en su "Guardar como CSV").
function _textoCeldaExcel(celda, esEstado) {
  if (!celda) return '';
  var formato = _analizarFormatoFecha(celda.z);
  if (formato && celda.t === 'n' && typeof celda.v === 'number') {
    var f = _fechaDesdeSerial(celda.v);
    if (f) {
      var dd = String(f.d).padStart(2, '0');
      var mm = String(f.m).padStart(2, '0');
      if (esEstado) return dd + '-' + mm;
      if (!formato.tieneAnio) return dd + '-' + mm;
      return dd + '/' + mm + '/' + f.y;
    }
  }
  if (celda.w != null) return String(celda.w);
  if (celda.v == null) return '';
  if (celda.t === 'b') return celda.v ? 'SI' : 'NO';
  return String(celda.v);
}

// El rango usado de la hoja (filas y columnas con contenido).
function _rangoDeHoja(hoja) {
  if (!hoja || !hoja['!ref']) return null;
  try { return xlsx.utils.decode_range(hoja['!ref']); } catch (e) { return null; }
}

// Una fila de la hoja como arreglo de textos.
function _filaDeHoja(hoja, filaNum, rango, colEstado) {
  var out = [];
  for (var c = rango.s.c; c <= rango.e.c; c++) {
    var direccion = xlsx.utils.encode_cell({ r: filaNum, c: c });
    var esEstado = colEstado != null && (c - rango.s.c) === colEstado;
    out.push(_textoCeldaExcel(hoja[direccion], esEstado));
  }
  return out;
}

// Cuantas columnas del seguimiento reconoce una fila de encabezado.
function _columnasReconocidas(fila) {
  var indice = {};
  CLAVES_CSV_LOOKUP(indice, fila);
  return Object.keys(indice).length;
}

// Las hojas del archivo que SI son la hoja del seguimiento, con la fila de su
// encabezado. Un archivo puede traer una hoja por mes (OCTUBRE, NOVIEMBRE...):
// se toman TODAS, en el orden del archivo.
//
// Para que una hoja cuente tiene que reconocer la CEDULA y al menos otra
// columna del seguimiento: asi una hoja suelta (una portada, un resumen) no
// se cuela en la importacion.
function _hojasDelSeguimiento(wb) {
  var salida = [];
  var nombres = wb.SheetNames || [];
  for (var i = 0; i < nombres.length; i++) {
    var hoja = wb.Sheets[nombres[i]];
    var rango = _rangoDeHoja(hoja);
    if (!rango) continue;
    var ultimo = Math.min(rango.e.r, rango.s.r + 24);
    var mejorFila = -1;
    var mejorN = 0;
    for (var r = rango.s.r; r <= ultimo; r++) {
      var n = _columnasReconocidas(_filaDeHoja(hoja, r, rango, null));
      if (n > mejorN) { mejorN = n; mejorFila = r; }
    }
    if (mejorFila < 0) continue;
    var indice = {};
    CLAVES_CSV_LOOKUP(indice, _filaDeHoja(hoja, mejorFila, rango, null));
    if (indice.cedula == null || mejorN < 2) continue;
    salida.push({
      hoja: nombres[i],
      filaEncabezado: mejorFila,
      rango: rango,
      colEstado: indice.estado != null ? indice.estado : null
    });
  }
  return salida;
}

// De donde sale cada columna de la salida en esta hoja: por el NOMBRE de la
// columna y no por la posicion (las hojas del cliente pueden tener las
// columnas en otro orden).
function _mapaDeColumnas(encabezadoSalida, encabezadoHoja) {
  var mapa = [];
  for (var i = 0; i < encabezadoSalida.length; i++) {
    var destino = _normalizarEncabezado(encabezadoSalida[i]);
    var origen = -1;
    for (var j = 0; j < encabezadoHoja.length; j++) {
      if (_normalizarEncabezado(encabezadoHoja[j]) === destino) { origen = j; break; }
    }
    mapa.push(origen);
  }
  return mapa;
}

// Un campo de CSV: entre comillas si trae separador, coma, comilla o salto
// de linea (el parser del importador respeta las comillas dobles).
//
// OJO: el puente ya tenia un _csvCampo (el del EXPORTADOR): este es otro
// (_csvCampoExcel) para no cambiarle el comportamiento al exportador.
function _csvCampoExcel(valor) {
  var s = String(valor == null ? '' : valor);
  s = s.split('\r\n').join('\n').split('\r').join('\n');
  if (/[;",\n]/.test(s) || s !== s.trim()) {
    return '"' + s.split('"').join('""') + '"';
  }
  return s;
}

// 📦1207 · El mes de una PESTANA: "OCTUBRE" -> 10, "DICIEMBRE" -> 12.
// Tambien acepta la abreviatura de tres letras ("OCT", "DIC"). Si el nombre
// de la hoja NO es un mes, la hoja no tiene periodo: sus filas usan el mes
// de su fecha de inicio.
function _mesDeNombre(nombre) {
  var s = _normalizarEncabezado(nombre);
  if (!s) return 0;
  var meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  for (var i = 0; i < 12; i++) {
    if (s === meses[i]) return i + 1;
  }
  for (var j = 0; j < 12; j++) {
    if (s.length >= 3 && s.substring(0, 3) === meses[j].substring(0, 3)) return j + 1;
  }
  return 0;
}

// El anio que mas se repite en un grupo de fechas.
function _anioMasComun(conteo) {
  var claves = Object.keys(conteo || {}).sort();
  if (!claves.length) return '';
  var mejor = claves[0];
  for (var i = 0; i < claves.length; i++) {
    if (conteo[claves[i]] > conteo[mejor]) mejor = claves[i];
  }
  return mejor;
}

// 📦1207 · El PERIODO de cada hoja: el mes de la PESTANA con el anio de las
// fechas de esa hoja.
//
// El mes lo da el nombre de la hoja (OCTUBRE -> 10) y el anio, el de las
// fechas que trae esa hoja (el que mas se repite). Si la hoja no trae
// ninguna fecha, se usa el anio del archivo. Si el nombre no es un mes, la
// hoja NO tiene periodo y sus filas usan el mes de su fecha de inicio.
function _periodosDeHojas(wb, hojas) {
  var conteoArchivo = {};
  var conteoHoja = [];
  for (var i = 0; i < hojas.length; i++) {
    var h = hojas[i];
    var hoja = wb.Sheets[h.hoja];
    var c = {};
    for (var r = h.filaEncabezado + 1; r <= h.rango.e.r; r++) {
      var fila = _filaDeHoja(hoja, r, h.rango, h.colEstado);
      for (var k = 0; k < fila.length; k++) {
        var t = String(fila[k] || '');
        if (!/\d{1,2}[-/]\d{1,2}[-/]\d{4}/.test(t)) continue;
        var iso = _fechaIso(t);
        if (!iso) continue;
        var y = iso.substring(0, 4);
        c[y] = (c[y] || 0) + 1;
        conteoArchivo[y] = (conteoArchivo[y] || 0) + 1;
      }
    }
    conteoHoja.push(c);
  }
  var anioArchivo = _anioMasComun(conteoArchivo);
  var salida = [];
  for (var j = 0; j < hojas.length; j++) {
    var mes = _mesDeNombre(hojas[j].hoja);
    if (!mes) { salida.push(''); continue; }
    var anio = _anioMasComun(conteoHoja[j]) || anioArchivo;
    salida.push(anio ? anio + '-' + String(mes).padStart(2, '0') : '');
  }
  return salida;
}

// El Excel -> el texto CSV que el importador ya lee.
//
// 📦1206 · El archivo del cliente trae una hoja por mes (OCTUBRE,
// NOVIEMBRE, DICIEMBRE): se toman todas y se pegan en un solo texto, con el
// encabezado de la primera. Las columnas se emparejan por NOMBRE, no por
// posicion, para que una hoja con las columnas en otro orden no se
// descoloque.
function _excelACsv(wb) {
  var hojas = _hojasDelSeguimiento(wb);
  if (!hojas.length) {
    return {
      error: 'No se encontró en el archivo la hoja del seguimiento (CEDULA, ' +
        'NOMBRE ASPIRANTE, FECHA INICIO...).'
    };
  }
  var primera = hojas[0];
  var encabezado = _filaDeHoja(wb.Sheets[primera.hoja], primera.filaEncabezado, primera.rango, null);

  // 📦1207 · El PERIODO de cada hoja (el mes de la PESTANA). El conversor lo
  // escribe como una columna mas: asi el importador sabe en que mes esta
  // cada proceso, aunque la fila NO traiga fecha de inicio.
  var periodos = _periodosDeHojas(wb, hojas);
  var hayPeriodo = periodos.some(function (p) { return !!p; });

  // El ancho lo define el ENCABEZADO: las columnas sin nombre (y lo que
  // haya escrito a la derecha de la tabla) no son parte de la hoja del
  // seguimiento y no se pasan al importador.
  var ancho = 0;
  for (var a = encabezado.length - 1; a >= 0; a--) {
    if (String(encabezado[a] || '').trim()) { ancho = a + 1; break; }
  }

  var filas = [];
  var cabecera = encabezado.slice(0, ancho);
  if (hayPeriodo) cabecera = cabecera.concat(['PERIODO']);
  filas.push(cabecera);

  for (var i = 0; i < hojas.length; i++) {
    var h = hojas[i];
    var hoja = wb.Sheets[h.hoja];
    if ((h.rango.e.r - h.rango.s.r) > 5000 || (h.rango.e.c - h.rango.s.c) > 200) {
      return { error: 'La hoja "' + h.hoja + '" es demasiado grande para importarla.' };
    }
    var encabezadoHoja = _filaDeHoja(hoja, h.filaEncabezado, h.rango, null);
    var mapa = _mapaDeColumnas(encabezado, encabezadoHoja);
    for (var r = h.filaEncabezado + 1; r <= h.rango.e.r; r++) {
      var fila = _filaDeHoja(hoja, r, h.rango, h.colEstado);
      var linea = [];
      var vacia = true;
      for (var c = 0; c < ancho; c++) {
        var valor = mapa[c] >= 0 ? fila[mapa[c]] : '';
        linea.push(valor);
        if (String(valor || '').trim()) vacia = false;
      }
      if (hayPeriodo) linea.push(periodos[i] || '');
      if (!vacia) filas.push(linea);
    }
  }
  var lineas = filas.map(function (f) {
    return f.map(_csvCampoExcel).join(';');
  });
  return {
    csv: lineas.join('\r\n'),
    hoja: hojas[0].hoja,
    hojas: hojas.map(function (h2) { return h2.hoja; }),
    filas: lineas.length - 1
  };
}

// 📦 1206 · Convierte un Excel (.xlsx/.xls) al texto CSV del importador.
// NO registra nada: devuelve el texto para que la persona lo revise antes de
// importar (el renderer lo pone en el area de texto del modal).
function _handlerLeerExcelComoCsv(payload) {
  var p = payload || {};
  var bytes = p.bytes;
  if (!bytes || !bytes.length) {
    _log('IMPORT', 'ERROR', 'sin archivo de excel');
    return _err('INVALID_INPUT', 'No llegó el archivo de Excel.');
  }
  var buf = Buffer.from(bytes);
  if (buf.length > 40 * 1024 * 1024) {
    _log('IMPORT', 'ERROR', 'excel muy grande');
    return _err('INVALID_INPUT', 'El archivo es demasiado grande (máximo 40 MB).');
  }
  var lib = xlsx;
  if (!lib) {
    // Respaldo: si el puente se registro sin la libreria (instalacion rareta),
    // se busca aqui. El conversor usa la variable del modulo.
    try { lib = require('xlsx'); xlsx = lib; } catch (e) { lib = null; }
  }
  if (!lib) {
    _log('IMPORT', 'ERROR', 'xlsx no disponible');
    return _err('XLSX_NOT_AVAILABLE',
      'La lectura de Excel no está disponible en esta instalación.');
  }
  var wb;
  try {
    wb = lib.read(buf, { type: 'buffer', cellDates: false, cellStyles: true });
  } catch (e) {
    _log('IMPORT', 'ERROR', 'excel ilegible: ' + e.message);
    return _err('XLSX_INVALID', 'No se pudo leer el archivo de Excel: ' + e.message);
  }
  var r = _excelACsv(wb);
  if (r.error) {
    _log('IMPORT', 'ERROR', r.error);
    return _err('XLSX_SIN_HOJA', r.error);
  }
  var leidas = (r.hojas && r.hojas.length) ? r.hojas.join(', ') : r.hoja;
  _log('IMPORT', 'OK', 'excel convertido · ' + leidas + ' · ' + r.filas + ' filas');
  return _ok({ csv: r.csv, hoja: r.hoja, hojas: r.hojas || [r.hoja], filas: r.filas });
}

// ═══════════════════════════════════════════════════════════════════
// REGISTRO DE LOS CANALES (cap. 5)
// ═══════════════════════════════════════════════════════════════════

var fs = null;
var path = null;
var xlsx = null;

function _canales() {
  return [
    ['getSeleccionSeguimiento', _handlerGetSeleccionSeguimiento],
    ['createAspirante', _handlerCreateAspirante],
    ['updateAspirante', _handlerUpdateAspirante],
    ['deleteAspirante', _handlerDeleteAspirante],
    ['restaurarAspirante', _handlerRestaurarAspirante],
    ['registrarAvance', _handlerRegistrarAvance],
    ['setProximoContacto', _handlerSetProximoContacto],
    ['agregarObservacion', _handlerAgregarObservacion],
    ['importarSeleccionCSV', _handlerImportarSeleccionCSV],
    // 📦 1206 · Convierte un Excel (.xlsx/.xls) al texto CSV del
    // importador. NO registra nada: solo devuelve el texto para revisarlo.
    ['leerExcelComoCsv', _handlerLeerExcelComoCsv],
    ['exportarSeleccionCSV', _handlerExportarSeleccionCSV],
    // 📦1174 · La prueba psicotécnica y el cierre del proceso.
    ['guardarPruebaPsico', _handlerGuardarPruebaPsico],
    ['marcarNoContinua', _handlerMarcarNoContinua],
    ['reabrirProceso', _handlerReabrirProceso],
    ['leerPruebaPsicoPdf', _handlerLeerPruebaPsicoPdf],
    // 📦1220 · Lee el examen medico (remision o certificado de aptitud).
    ['leerExamenMedico', _handlerLeerExamenMedico],
    // 📦1175 · Los parametros de aceptacion (globales por empresa, versionados).
    ['leerPerfilAceptacion', _handlerLeerPerfilAceptacion],
    ['guardarPerfilAceptacion', _handlerGuardarPerfilAceptacion]
  ];
}

function registerSeleccionSeguimientoHandlers(app, deps) {
  _getDb = (deps && typeof deps.getDb === 'function') ? deps.getDb : null;
  _validateSession = (deps && typeof deps.validateSession === 'function') ? deps.validateSession : null;
  _app = app || null;
  try { fs = require('fs'); } catch (e) { fs = null; }
  try { path = require('path'); } catch (e) { path = null; }
  try { xlsx = require('xlsx'); } catch (e) { xlsx = null; }

  if (!registerSeleccionSeguimientoHandlers._ipcMain) {
    throw new Error('ipcMain no configurado. Usar registerSeleccionSeguimientoHandlers.init(ipcMain) primero.');
  }
  var ipcMainHandle = registerSeleccionSeguimientoHandlers._ipcMain.handle.bind(
    registerSeleccionSeguimientoHandlers._ipcMain);

  _canales().forEach(function (par) {
    var canal = par[0];
    var fn = par[1];
    ipcMainHandle(canal, function (event, payload) {
      try {
        // 📦1153 · El evento IPC queda a mano del handler (hoy ninguno lo usa: el
        // autor de la baja viaja en el payload y se valida con validateSession).
        return fn(payload || {}, event);
      } catch (e) {
        console.error('[K+AIRSEL][SEGUIMIENTO][' + canal + ']', e.message);
        return _err('INTERNAL', e.message);
      }
    });
  });
}

// La carpeta donde se deja el CSV exportado: la de Descargas del usuario.
// En los tests se inyecta un app con getPath() falso.
function _carpetaDeExport() {
  try {
    if (_app && typeof _app.getPath === 'function') {
      var dir = _app.getPath('downloads');
      if (dir) return dir;
    }
  } catch (e) { /* el sandbox no tiene descargas */ }
  return require('os').tmpdir();
}

// Indice de columnas del CSV (tolerante a espacios, acentos y mayusculas).
function CLAVES_CSV_LOOKUP(indice, encabezado) {
  Object.keys(CLAVES_CSV).forEach(function (clave) {
    if (indice[clave] != null) return;
    for (var i = 0; i < CLAVES_CSV[clave].length; i++) {
      var alias = CLAVES_CSV[clave][i];
      var encontrado = -1;
      for (var j = 0; j < encabezado.length; j++) {
        if (_normalizarEncabezado(encabezado[j]) === alias) { encontrado = j; break; }
      }
      if (encontrado >= 0) { indice[clave] = encontrado; return; }
    }
  });
}

registerSeleccionSeguimientoHandlers.init = function (ipcMain) {
  registerSeleccionSeguimientoHandlers._ipcMain = ipcMain;
};

module.exports = {
  registerSeleccionSeguimientoHandlers: registerSeleccionSeguimientoHandlers,
  SELECCION_ETAPAS: SELECCION_ETAPAS,
  ETIQUETA_ETAPA: ETIQUETA_ETAPA,
  ETIQUETA_ETAPA_CORTA: ETIQUETA_ETAPA_CORTA,
  ESTADOS_ETAPA: ESTADOS_ETAPA,
  ORDEN_ESTADO_ETAPA: ORDEN_ESTADO_ETAPA,
  SEMANTICA_APTO: SEMANTICA_APTO,
  PATRON_ETIQUETA_EXAMEN: PATRON_ETIQUETA_EXAMEN,
  FECHA_PROVISIONAL_IMPORT: FECHA_PROVISIONAL_IMPORT,
  FORMATO_FECHA_UI: FORMATO_FECHA_UI,
  FORMATO_CHIP_CONTACTO: FORMATO_CHIP_CONTACTO,
  PAGINACION: PAGINACION,
  DEBOUNCE_BUSQUEDA_MS: DEBOUNCE_BUSQUEDA_MS,
  SKELETON_MINIMO_MS: SKELETON_MINIMO_MS,
  PREFIJO_WHATSAPP: PREFIJO_WHATSAPP,
  CSV_ENCABEZADO: CSV_ENCABEZADO,
  MOTIVOS_BAJA: MOTIVOS_BAJA,
  PERFILES_DISC: PERFILES_DISC,
  NIVELES_ANCLA: NIVELES_ANCLA,
  VEREDICTOS_PRUEBA: VEREDICTOS_PRUEBA,
  // 📦1220 · La lectura del examen medico (la evidencia y el clasificador).
  _validarExamenMedico: _validarExamenMedico,
  _clasificarDocumentoMedico: _clasificarDocumentoMedico,
  _handlerLeerExamenMedico: _handlerLeerExamenMedico,
  // 📦1226 · La costura con el módulo de Contratación.
  _iniciarContratacion: _iniciarContratacion,
  _companyKeyDe: _companyKeyDe,
  _fechaIngresoIso: _fechaIngresoIso,
  _anexarContrataciones: _anexarContrataciones,
  // 📦1227 · La reparación de lo que ya estaba cerrado.
  _conectarContrataciones: _conectarContrataciones
};
