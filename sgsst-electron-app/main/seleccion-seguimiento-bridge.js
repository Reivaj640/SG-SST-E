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
const SELECCION_ETAPAS = [
  'memo', 'contacto', 'pruebas', 'entrevista', 'apto', 'examenes', 'contratacion'
];

// Etiquetas de UI aprobadas en el mockup. Entrevista y apto comparten la
// columna 4 del tablero (son el mismo momento de decisión) pero en la tabla
// y en la ficha se muestran siempre como dos etapas separadas.
const ETIQUETA_ETAPA = {
  memo: '1 Memo por recibir',
  contacto: '2 Por contactar',
  pruebas: '3 Pruebas',
  entrevista: '4 Apto por definir',
  apto: '4 Apto por definir',
  examenes: '5 Exámenes médicos',
  contratacion: '6 Contratado'
};

// Etiqueta corta de la etapa (la que va en la columna "Avance" de la tabla).
const ETIQUETA_ETAPA_CORTA = {
  memo: 'Memo',
  contacto: 'Contacto',
  pruebas: 'Pruebas',
  entrevista: 'Entrevista',
  apto: 'Definir apto',
  examenes: 'Exámenes',
  contratacion: 'Contratado'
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

// Etapas que la columna "Avance" de la tabla muestra como puntos (cap. 6.3).
const ETAPAS_AVANCE = ['pruebas', 'entrevista', 'apto', 'examenes'];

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
  if (aptoEstado === 'puntaje') return 'en_curso';
  return 'pendiente';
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
    }
  });
  var etapaActual = _etapaActual(base);
  return {
    id: row.id,
    empresaId: row.empresa_id,
    nombre: row.nombre,
    cedula: row.cedula,
    celular: row.celular,
    correo: row.correo,
    cargo: row.cargo,
    fechaInicio: row.fecha_inicio,
    etapas: base,
    aptoEstado: row.apto_estado || 'pendiente',
    aptoPuntaje: row.apto_puntaje == null ? null : row.apto_puntaje,
    proximoContacto: row.proximo_contacto || null,
    observacion: row.observacion || null,
    etiquetas: etiquetas,
    etapaActual: etapaActual,
    etiquetaActual: ETIQUETA_ETAPA_CORTA[etapaActual] || etapaActual,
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
function _rechazarSiBaja(a) {
  if (a && a.baja) {
    return _err('BAJA', 'El aspirante está dado de baja. Restáuralo para modificarlo.');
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
    if (a.fechaInicio && /^\d{4}-\d{2}/.test(a.fechaInicio)) {
      var p = a.fechaInicio.substring(0, 7);
      meses[p] = true;
    }
  });
  var lista = Object.keys(meses).sort();
  return lista.length ? lista[lista.length - 1] : null;
}

function _periodosDisponibles(aspirantes) {
  var set = {};
  (aspirantes || []).forEach(function (a) {
    if (a.fechaInicio && /^\d{4}-\d{2}/.test(a.fechaInicio)) {
      set[a.fechaInicio.substring(0, 7)] = true;
    }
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
      return a.fechaInicio && a.fechaInicio.substring(0, 7) === periodo;
    });
  } else {
    var porDefecto = _periodoPorDefecto(lista);
    if (porDefecto) {
      mes = lista.filter(function (a) {
        return a.fechaInicio && a.fechaInicio.substring(0, 7) === porDefecto;
      });
    }
  }
  var nPruebas = 0, nExamenes = 0, nContratados = 0;
  mes.forEach(function (a) {
    var etapas = a.etapas || {};
    if (!etapas.pruebas || etapas.pruebas.estado !== 'realizado') nPruebas++;
    if (a.aptoEstado === 'contratado' &&
        (!etapas.examenes || etapas.examenes.estado !== 'realizado')) nExamenes++;
    if (a.aptoEstado === 'contratado') nContratados++;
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
      return a.fechaInicio && a.fechaInicio.substring(0, 7) === f.periodo;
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
      return !(ct && ct.estado === 'realizado');
    });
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

function _crearEvento(aspiranteId, tipo, etapa, fecha, texto, fuente) {
  var db = _getDb();
  if (!db) return null;
  var id = _newId('ev_');
  db.prepare(
    'INSERT INTO sel_eventos (id, aspirante_id, tipo, etapa, fecha, texto, fuente, created_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, aspiranteId, tipo, etapa || null, fecha, texto || null, fuente || 'manual', _ahora());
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
      texto: row.texto,
      fuente: row.fuente,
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
    'fecha_inicio = ?, etapas = ?, apto_estado = ?, apto_puntaje = ?, proximo_contacto = ?, ' +
    'observacion = ?, etiquetas = ?, updated_at = ? WHERE id = ?'
  ).run(
    a.nombre, a.cedula, a.celular, a.correo, a.cargo, a.fechaInicio,
    JSON.stringify(a.etapas), a.aptoEstado,
    a.aptoPuntaje == null ? null : parseInt(a.aptoPuntaje, 10),
    a.proximoContacto, a.observacion, JSON.stringify(a.etiquetas || []),
    _ahora(), a.id
  );
}

// Registra el avance de una etapa (cap. 7.1). Es la UNICA mutacion de etapas.
function _registrarAvance(a, etapa, estado, fecha, resultado, nota) {
  var advertencias = _validarTransicion(a, etapa, estado);
  var etapas = a.etapas || _etapasVacias();
  etapas[etapa] = {
    estado: estado,
    fecha: fecha || null,
    resultado: resultado == null ? null : resultado,
    nota: nota == null ? null : nota
  };
  a.etapas = etapas;
  if (etapa === 'apto') _sincronizarApto(a, resultado);
  a.updatedAt = _ahora();
  _guardarAspirante(a);
  _crearEvento(a.id, 'etapa', etapa, fecha || _hoyIso(),
    (resultado || estado), 'manual');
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
  }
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
  fechaInicio: ['fechainicio'],
  nombre: ['nombreaspirante', 'nombre', 'aspirante'],
  cedula: ['cedula'],
  celular: ['celular', 'telefono', 'movil'],
  correo: ['correo', 'email'],
  cargo: ['cargo'],
  pruebas: ['pruebas'],
  entrevista: ['entrevista'],
  apto: ['apto'],
  estado: ['estado'],
  observacion: ['observacion']
};

// Mapea una fila del CSV al objeto de destino (cap. 8.2).
function _mapearFila(csv, indice, advertencias, contexto) {
  var d = {};
  Object.keys(CLAVES_CSV).forEach(function (clave) {
    var idx = indice[clave];
    d[clave] = idx == null ? '' : String(csv[idx] == null ? '' : csv[idx]).trim();
  });

  var fecha = _fechaIso(d.fechaInicio);
  if (!fecha) {
    advertencias.push({
      fila: contexto.numeroFila,
      campo: 'FECHA INICIO',
      mensaje: 'Fecha de inicio inválida o fuera de rango: la fila se omite.',
      omite: true
    });
    return null;
  }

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
  var anio = contexto.anioPestana || String(fecha).substring(0, 4);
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

  // memo = realizado con fecha A; contacto = realizado si G o H están realizados.
  etapas.memo = {
    estado: 'realizado',
    fecha: fecha,
    resultado: null,
    nota: 'Alta desde import'
  };
  var hayHecho = ePruebas.estado === 'realizado' || eEntrevista.estado === 'realizado';
  etapas.contacto = {
    estado: hayHecho ? 'realizado' : 'pendiente',
    fecha: hayHecho ? fecha : null,
    resultado: null,
    nota: 'Derivado del import'
  };

  etapas.pruebas = ePruebas;
  etapas.entrevista = eEntrevista;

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

  etapas.contratacion = { estado: 'pendiente', fecha: null, resultado: null, nota: null };

  return {
    datos: {
      nombre: nombre,
      cedula: cedula,
      celular: celular,
      correo: correo,
      cargo: cargo,
      fechaInicio: fecha,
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
    _fechaIso(p.fechaInicio), JSON.stringify(etapas), aptoEstado,
    p.aptoPuntaje == null ? null : parseInt(p.aptoPuntaje, 10),
    _fechaIso(p.proximoContacto) || null, p.observacion || null, JSON.stringify(etiquetas),
    ahora, ahora
  );
  _crearEvento(id, 'alta', null, _fechaIso(p.fechaInicio) || _hoyIso(), 'Alta desde la app', 'manual');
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
  var baja = _rechazarSiBaja(a);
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
  a.aptoEstado = p.aptoEstado || 'pendiente';
  a.aptoPuntaje = (p.aptoEstado === 'puntaje' && p.aptoPuntaje != null && p.aptoPuntaje !== '')
    ? parseInt(p.aptoPuntaje, 10) : null;
  a.proximoContacto = p.proximoContacto ? (_fechaIso(p.proximoContacto) || null) : null;
  a.observacion = p.observacion || null;
  if (Array.isArray(p.etiquetas)) a.etiquetas = p.etiquetas;
  a.etapas.apto = {
    estado: _estadoEtapaApto(a.aptoEstado),
    fecha: a.etapas.apto ? a.etapas.apto.fecha : null,
    resultado: a.aptoEstado === 'contratado' ? 'CONTRATADO'
      : (a.aptoEstado === 'puntaje' ? String(a.aptoPuntaje) : null),
    nota: a.etapas.apto ? a.etapas.apto.nota : null
  };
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

function _handlerRegistrarAvance(payload) {
  var p = payload || {};
  var a = _buscarAspirante(p.id);
  if (!a) {
    _log('AVANCE', 'ERROR', 'no existe');
    return _err('NOT_FOUND', 'El aspirante no existe.');
  }
  var baja = _rechazarSiBaja(a);
  if (baja) return baja;
  if (SELECCION_ETAPAS.indexOf(p.etapa) < 0) {
    return _err('INVALID_INPUT', 'La etapa indicada no existe.');
  }
  if (ESTADOS_ETAPA.indexOf(p.estado) < 0) {
    return _err('INVALID_INPUT', 'El estado indicado no existe.');
  }
  var fecha = _fechaIso(p.fecha) || _hoyIso();
  var advertencias = _registrarAvance(a, p.etapa, p.estado, fecha, p.resultado, p.nota);
  _log('AVANCE', 'OK', 'aspirante ' + a.id + ' · etapa ' + p.etapa + ' · estado ' + p.estado);
  return _ok({ id: a.id, etapa: p.etapa, advertencias: advertencias });
}

function _handlerSetProximoContacto(payload) {
  var p = payload || {};
  var a = _buscarAspirante(p.id);
  if (!a) {
    _log('CONTACTO', 'ERROR', 'no existe');
    return _err('NOT_FOUND', 'El aspirante no existe.');
  }
  var baja = _rechazarSiBaja(a);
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
  var baja = _rechazarSiBaja(a);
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
        'fecha_inicio, etapas, apto_estado, apto_puntaje, proximo_contacto, observacion, ' +
        'etiquetas, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        id, empresa.id, d.nombre, d.cedula, d.celular, d.correo, d.cargo, d.fechaInicio,
        JSON.stringify(d.etapas), d.aptoEstado, d.aptoPuntaje, d.proximoContacto,
        d.observacion, JSON.stringify(d.etiquetas), ahora, ahora
      );

      // Los 6 eventos del import (cap. 4.5 + Apéndice B).
      _crearEvento(id, 'alta', null, d.fechaInicio, 'Alta desde el import', 'import');
      if (d.etapas.contacto.estado === 'realizado') {
        _crearEvento(id, 'etapa', 'contacto', d.etapas.contacto.fecha,
          'Derivado del import', 'import');
      }
      if (d.etapas.pruebas.estado === 'realizado') {
        _crearEvento(id, 'etapa', 'pruebas', d.etapas.pruebas.fecha,
          d.etapas.pruebas.resultado || 'REALIZADO', 'import');
      }
      if (d.etapas.entrevista.estado === 'realizado') {
        _crearEvento(id, 'etapa', 'entrevista', d.etapas.entrevista.fecha,
          d.etapas.entrevista.resultado || 'REALIZADO', 'import');
      }
      if (d.etapas.apto.estado !== 'pendiente') {
        _crearEvento(id, 'etapa', 'apto', d.etapas.apto.fecha,
          d.etapas.apto.resultado || 'CONTRATADO', 'import');
      }
      if (d.etapas.examenes.estado === 'programado') {
        _crearEvento(id, 'etapa', 'examenes', d.etapas.examenes.fecha,
          d.etapas.examenes.resultado || 'EXA', 'import');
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
// REGISTRO DE LOS CANALES (cap. 5)
// ═══════════════════════════════════════════════════════════════════

var fs = null;
var path = null;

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
    ['exportarSeleccionCSV', _handlerExportarSeleccionCSV]
  ];
}

function registerSeleccionSeguimientoHandlers(app, deps) {
  _getDb = (deps && typeof deps.getDb === 'function') ? deps.getDb : null;
  _validateSession = (deps && typeof deps.validateSession === 'function') ? deps.validateSession : null;
  _app = app || null;
  try { fs = require('fs'); } catch (e) { fs = null; }
  try { path = require('path'); } catch (e) { path = null; }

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
  ETAPAS_AVANCE: ETAPAS_AVANCE,
  MOTIVOS_BAJA: MOTIVOS_BAJA
};
