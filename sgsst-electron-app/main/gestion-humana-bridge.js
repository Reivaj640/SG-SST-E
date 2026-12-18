// main/gestion-humana-bridge.js
// Bridge IPC del módulo Gestión Humana (v0.1.191) — FASE 1
//
// Patrón: mismo que main/presupuesto-bridge.js
// Firma: registerGestionHumanaHandlers(app, deps)
//   - app: electron app instance
//   - deps: { getDb, validateSession }
//
// FASE 1: 5 read handlers implementados:
//   - gh:list-contrataciones (filtros: companyName, estado)
//   - gh:get-contratacion (por id)
//   - gh:list-personal (filtros: companyName, estado, search)
//   - gh:get-personal (por id)
//   - gh:list-sedes (filtros: companyName)
//
// STUB (Fases 2-3): write contratacion, write personal, write sedes, marcar-paso, cambiar-estado
// Diag siempre activo.

const MOD = 'GESTION-HUMANA';

let _getDb = null;
let _validateSession = null;
let _app = null;             // electron app instance (set en registerGestionHumanaHandlers)
let _firmaDb = null;         // conexión read-only a firma-service/data/firma.sqlite (singleton lazy)
let _path = null;            // require('path') cacheado

function _err(code, message, extra) {
  var e = { success: false, error: { code: code, message: message } };
  if (extra) e.error.extra = extra;
  return e;
}
function _ok(data) {
  return { success: true, data: data || {} };
}
function _stub(channel, payload) {
  // Stub para handlers pendientes
  console.log('[' + MOD + '][' + channel + '] (stub) payload:', JSON.stringify(payload || {}));
  return _err('NOT_IMPLEMENTED', 'Handler "' + channel + '" pendiente', { phase: 2 });
}

// ========== ID GENERATOR ==========
function _newId(prefix) {
  return prefix + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
}

// ========== AUTH (soft — mismo patrón que presupuesto) ==========
function _checkAuth(token) {
  if (!token) return { ok: true, user: null, softAuth: true };
  if (!_validateSession || typeof _validateSession !== 'function') {
    return { ok: true, user: null, softAuth: true };
  }
  var session = _validateSession(token);
  if (!session || !session.ok) {
    console.warn('[' + MOD + '] Token inválido en handler, continuando con soft auth');
    return { ok: true, user: null, softAuth: true };
  }
  return { ok: true, user: session.user };
}

// ========== COMPANY LOOKUP ==========
function _getCompanyByName(companyName) {
  if (!_getDb) return null;
  var localDb = _getDb();
  if (!localDb) return null;
  var normalized = String(companyName || '').toLowerCase().trim();
  if (!normalized) return null;
  try {
    var row = localDb.prepare(
      "SELECT id, company_key, display_name FROM companies " +
      "WHERE LOWER(display_name) = ? OR LOWER(company_key) = ? " +
      "LIMIT 1"
    ).get(normalized, normalized);
    return row || null;
  } catch (e) {
    console.error('[' + MOD + '][_getCompanyByName]', e.message);
    return null;
  }
}

// 📦1097 · Sanea una fecha que viene de un Excel/import: devuelve 'YYYY-MM-DD' o null.
// Los Excels legacy exportan "0" (y "S/D", celdas vacías, etc.) en campos sin dato;
// eso NUNCA debe guardarse como fecha — era el bug de la columna INGRESO/RETIRO
// mostrando "0" en Base de Personal. Espejo de _normalizeDate del frontend
// (modules/gestion-humana/base-personal/index.js).
function _bpFechaIso(y, m, d) {
  var yi = parseInt(y, 10);
  var mi = parseInt(m, 10);
  var di = parseInt(d, 10);
  if (yi < 1800 || yi > 2200 || mi < 1 || mi > 12 || di < 1 || di > 31) return null;
  return yi + '-' + String(mi).padStart(2, '0') + '-' + String(di).padStart(2, '0');
}

function _sanitizeFecha(val) {
  if (val == null) return null;
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return null;
    return _bpFechaIso(val.getFullYear(), val.getMonth() + 1, val.getDate());
  }
  var s = String(val).trim();
  if (!s) return null;
  var mm;
  // YYYYMMDD (8 dígitos) o YYYYMMDDHHMMSS (14 dígitos)
  if (/^\d{8}$/.test(s) || /^\d{14}$/.test(s)) {
    return _bpFechaIso(s.slice(0, 4), s.slice(4, 6), s.slice(6, 8));
  }
  // YYYY-MM-DD o YYYY-M-DD (con hora opcional: 2026-05-04T17:00:00.000Z)
  mm = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:[ T].*)?$/);
  if (mm) return _bpFechaIso(mm[1], mm[2], mm[3]);
  // DD/MM/YYYY o DD-MM-YYYY (con hora opcional)
  mm = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})(?:[ T].*)?$/);
  if (mm) return _bpFechaIso(mm[3], mm[2], mm[1]);
  // No se reconoce → basura → null (antes se guardaba tal cual)
  return null;
}

// ========== ROW → OBJECT CONVERTERS (snake_case → camelCase) ==========
function _rowToContratacion(row) {
  if (!row) return null;
  return {
    id: row.id,
    empresaId: row.empresa_id,
    nombres: row.nombres,
    apellidos: row.apellidos,
    cedula: row.cedula,
    telefono: row.telefono,
    // 📦1227 · El correo del proceso (lo copia desde la Selección).
    correo: row.correo,
    cargo: row.cargo,
    salario: row.salario,
    fechaIngreso: row.fecha_ingreso,
    sedeId: row.sede_id,
    empresaUsuaria: row.empresa_usuaria,
    pasoActual: row.paso_actual,
    memoRecibido: row.memo_recibido,
    memoFecha: row.memo_fecha,
    memoNotas: row.memo_notas,
    contactoRealizado: row.contacto_realizado,
    contactoFecha: row.contacto_fecha,
    contactoNotas: row.contacto_notas,
    examenesProgramados: row.examenes_programados,
    examenesFecha: row.examenes_fecha,
    examenesIps: row.examenes_ips,
    examenesNotas: row.examenes_notas,
    documentosFirmados: row.documentos_firmados,
    documentosFecha: row.documentos_fecha,
    documentosNotas: row.documentos_notas,
    afiliacionesCompletadas: row.afiliaciones_completadas,
    afiliacionesFecha: row.afiliaciones_fecha,
    afiliacionesNotas: row.afiliaciones_notas,
    s400Activado: row.s400_activado,
    s400Fecha: row.s400_fecha,
    s400Notas: row.s400_notas,
    estado: row.estado,
    trabajadorId: row.trabajador_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function _rowToPersonal(row) {
  if (!row) return null;
  return {
    id: row.id,
    empresaId: row.empresa_id,
    nombres: row.nombres,
    apellidos: row.apellidos,
    cedula: row.cedula,
    tipoDocumento: row.tipo_documento,
    fechaExpCedula: row.fecha_exp_cedula,
    lugarExpCedula: row.lugar_exp_cedula,
    fechaNacimiento: row.fecha_nacimiento,
    lugarNacimiento: row.lugar_nacimiento,
    telefono: row.telefono,
    celular: row.celular,
    email: row.email,
    estadoCivil: row.estado_civil,
    nivelEducativo: row.nivel_educativo,
    direccion: row.direccion,
    barrio: row.barrio,
    ciudad: row.ciudad,
    cargo: row.cargo,
    salario: row.salario,
    tipoContrato: row.tipo_contrato,
    fechaIngreso: row.fecha_ingreso,
    fechaRetiro: row.fecha_retiro,
    estado: row.estado,
    eps: row.eps,
    epsFecha: row.eps_fecha,
    pension: row.pension,
    pensionFecha: row.pension_fecha,
    arl: row.arl,
    arlFecha: row.arl_fecha,
    cajaCompensacion: row.caja_compensacion,
    cajaFecha: row.caja_fecha,
    activoS400: row.activo_s400,
    empresaUsuaria: row.empresa_usuaria,
    banco: row.banco,
    numeroCuenta: row.numero_cuenta,
    sedeId: row.sede_id,
    activo: row.activo,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function _rowToSede(row) {
  if (!row) return null;
  return {
    id: row.id,
    empresaId: row.empresa_id,
    nombre: row.nombre,
    direccion: row.direccion,
    ciudad: row.ciudad,
    activo: row.activo,
    createdAt: row.created_at
  };
}

// ========== ROW → OBJECT CONVERTERS (Fase 5 — 6 tablas nuevas) ==========
function _rowToVacacion(row) {
  if (!row) return null;
  return {
    id: row.id,
    trabajadorId: row.trabajador_id,
    empresaId: row.empresa_id,
    fechaSolicitud: row.fecha_solicitud,
    fechaInicio: row.fecha_inicio,
    fechaFin: row.fecha_fin,
    diasSolicitados: row.dias_solicitados,
    diasPendientes: row.dias_pendientes,
    estado: row.estado,
    aprobadoPor: row.aprobado_por,
    fechaAprobacion: row.fecha_aprobacion,
    notas: row.notas,
    notificarCliente: row.notificar_cliente,
    clienteNotificado: row.cliente_notificado,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function _rowToPermiso(row) {
  if (!row) return null;
  return {
    id: row.id,
    trabajadorId: row.trabajador_id,
    empresaId: row.empresa_id,
    tipo: row.tipo,
    fechaInicio: row.fecha_inicio,
    fechaFin: row.fecha_fin,
    dias: row.dias,
    estado: row.estado,
    motivo: row.motivo,
    soporteUrl: row.soporte_url,
    prorroga: row.prorroga,
    notas: row.notas,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function _rowToDocumento(row) {
  if (!row) return null;
  return {
    id: row.id,
    trabajadorId: row.trabajador_id,
    empresaId: row.empresa_id,
    tipo: row.tipo,
    titulo: row.titulo,
    contenido: row.contenido,
    // firmaId eliminado en LEGACY-SIGN-REMOVE (2026-08-20). El estado 'firmado'
    // ahora se popula desde firma-service (ver I-101 / I-105).
    estado: row.estado,
    fechaFirma: row.fecha_firma,
    version: row.version,
    // 📦102.2.E · id de la solicitud de firma en firma-service. Se setea
    // cuando se llama POST /sign-requests desde la UI (I-102.2.D). El polling
    // consulta este id para actualizar estado y fecha_firma.
    idSolicitudFirma: row.id_solicitud_firma,
    rutaArchivo: row.ruta_archivo,         // 📦764 · ruta del archivo generado
    nombreArchivo: row.nombre_archivo,     // 📦764 · nombre del archivo generado
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function _rowToAnuncio(row) {
  if (!row) return null;
  return {
    id: row.id,
    empresaId: row.empresa_id,
    titulo: row.titulo,
    contenido: row.contenido,
    tipo: row.tipo,
    dirigidoA: row.dirigido_a,
    sedeId: row.sede_id,
    cargoFiltro: row.cargo_filtro,
    fechaPublicacion: row.fecha_publicacion,
    fechaExpiracion: row.fecha_expiracion,
    publicadoPor: row.publicado_por,
    activo: row.activo,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function _rowToMensaje(row) {
  if (!row) return null;
  return {
    id: row.id,
    empresaId: row.empresa_id,
    remitenteId: row.remitente_id,
    destinatarioId: row.destinatario_id,
    asunto: row.asunto,
    contenido: row.contenido,
    leido: row.leido,
    fechaLectura: row.fecha_lectura,
    prioridad: row.prioridad,
    createdAt: row.created_at
  };
}

// ========== READ HANDLERS (Fase 1) ==========

/**
 * gh:list-contrataciones
 * Filtros: companyName (requerido), estado (opcional: en_proceso | completado | cancelado)
 * Devuelve todas las contrataciones de la empresa, ordenadas por fecha_ingreso DESC.
 */
function _handlerListContrataciones(token, companyName, estado) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var sql = "SELECT * FROM contrataciones WHERE empresa_id = ?";
    var params = [company.company_key];
    if (estado && typeof estado === 'string') {
      sql += " AND estado = ?";
      params.push(estado);
    }
    sql += " ORDER BY fecha_ingreso DESC, created_at DESC";

    var stmtC = localDb.prepare(sql);
    var rows = stmtC.all.apply(stmtC, params);
    var contrataciones = rows.map(_rowToContratacion);

    return _ok({
      contrataciones: contrataciones,
      company: { id: company.id, companyKey: company.company_key, displayName: company.display_name },
      count: contrataciones.length
    });
  } catch (e) {
    console.error('[' + MOD + '][list-contrataciones]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:list-trabajadores-con-contratacion-activa
 * FASE 2 (A1.5.4-B) · Devuelve los bp-ids que tienen una contratación
 * en estado 'en_proceso' vinculada. Usado por Firma Electrónica
 * para mostrar los trabajadores recién creados desde Nueva Contratación
 * que aún no tienen documentos.
 * Input: { token, companyName }
 * Devuelve: { success, data: { bpIds: string[], count: number } }
 */
function _handlerListTrabajadoresConContratacionActiva(token, companyName) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var rows = localDb.prepare(
      "SELECT DISTINCT trabajador_id AS bpId FROM contrataciones " +
      "WHERE empresa_id = ? AND estado = 'en_proceso' AND trabajador_id IS NOT NULL"
    ).all(company.company_key);
    var bpIds = rows.map(function (r) { return r.bpId; }).filter(function (x) { return !!x; });
    return _ok({ bpIds: bpIds, count: bpIds.length });
  } catch (e) {
    console.error('[' + MOD + '][list-trabajadores-con-contratacion-activa]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:get-contratacion
 * Devuelve una contratación completa por su ID.
 */
function _handlerGetContratacion(token, contratacionId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!contratacionId || typeof contratacionId !== 'string') {
    return _err('INVALID_INPUT', 'contratacionId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var row = localDb.prepare("SELECT * FROM contrataciones WHERE id = ?").get(contratacionId);
    if (!row) {
      return _err('NOT_FOUND', 'Contratación "' + contratacionId + '" no encontrada');
    }
    return _ok({ contratacion: _rowToContratacion(row) });
  } catch (e) {
    console.error('[' + MOD + '][get-contratacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:list-personal
 * Filtros: companyName (requerido), estado (opcional), search (opcional, busca en nombres/apellidos/cedula)
 * Devuelve todos los trabajadores activos (activo=1) de la empresa.
 */
function _handlerListPersonal(token, companyName, estado, search) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var sql = "SELECT * FROM base_personal WHERE empresa_id = ? AND activo = 1";
    var params = [company.company_key];
    if (estado && typeof estado === 'string') {
      sql += " AND estado = ?";
      params.push(estado);
    }
    if (search && typeof search === 'string' && search.trim()) {
      var like = '%' + search.trim().toLowerCase() + '%';
      sql += " AND (LOWER(nombres) LIKE ? OR LOWER(apellidos) LIKE ? OR cedula LIKE ?)";
      params.push(like, like, like);
    }
    sql += " ORDER BY nombres, apellidos";

    var stmtP = localDb.prepare(sql);
    var rows = stmtP.all.apply(stmtP, params);
    var personales = rows.map(_rowToPersonal);

    return _ok({
      personales: personales,
      company: { id: company.id, companyKey: company.company_key, displayName: company.display_name },
      count: personales.length
    });
  } catch (e) {
    console.error('[' + MOD + '][list-personal]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:get-personal
 * Devuelve un trabajador completo por su ID.
 */
function _handlerGetPersonal(token, personalId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!personalId || typeof personalId !== 'string') {
    return _err('INVALID_INPUT', 'personalId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var row = localDb.prepare("SELECT * FROM base_personal WHERE id = ?").get(personalId);
    if (!row) {
      return _err('NOT_FOUND', 'Trabajador "' + personalId + '" no encontrado');
    }
    return _ok({ personal: _rowToPersonal(row) });
  } catch (e) {
    console.error('[' + MOD + '][get-personal]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:get-personal-by-cedula
 * 📦767 · Buscar un bp-id activo por (empresa_id, cedula) — coincidencia EXACTA.
 * Usado por la UI de Contratación como primera barrera para detectar
 * cédulas duplicadas ANTES de submit. Devuelve { personal: {...} | null }.
 *
 * Diferencias con gh:list-personal (search):
 *   - Búsqueda EXACTA por cédula (no LIKE)
 *   - Solo activo=1
 *   - O(1) gracias al UNIQUE(empresa_id, cedula)
 *   - Retorna 1 fila o null (no array)
 *
 * Input:  { token, companyName, cedula }
 * Output: { success, data: { personal } }
 *   - cedula vacía/null → { success: true, data: { personal: null } } (no warning)
 *   - sin match         → { success: true, data: { personal: null } }
 *   - con match activo=1 → { success: true, data: { personal: { id, nombres, apellidos, cedula, estado, ... } } }
 */
function _handlerGetPersonalByCedula(token, companyName, cedula) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }

  // Cédula vacía/no-enviada: no es error, simplemente no hay nada que buscar.
  // La UI usa esto para limpiar el banner de advertencia.
  if (!cedula || typeof cedula !== 'string' || !cedula.trim()) {
    return _ok({ personal: null });
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var row = localDb.prepare(
      "SELECT * FROM base_personal WHERE empresa_id = ? AND cedula = ? AND activo = 1 LIMIT 1"
    ).get(company.company_key, cedula.trim());
    return _ok({ personal: row ? _rowToPersonal(row) : null });
  } catch (e) {
    console.error('[' + MOD + '][get-personal-by-cedula]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:list-sedes
 * Devuelve las sedes activas de la empresa.
 */
function _handlerListSedes(token, companyName) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var rows = localDb.prepare(
      "SELECT * FROM gh_sedes WHERE empresa_id = ? AND activo = 1 ORDER BY nombre"
    ).all(company.company_key);
    var sedes = rows.map(_rowToSede);
    return _ok({
      sedes: sedes,
      company: { id: company.id, companyKey: company.company_key, displayName: company.display_name },
      count: sedes.length
    });
  } catch (e) {
    console.error('[' + MOD + '][list-sedes]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// ========== WRITE CONTRATACIÓN HANDLERS (Fase 2) ==========

/**
 * gh:create-contratacion
 * Crea una nueva contratación en paso 1 (memo) con estado en_proceso.
 * Input: { token, companyName, data: { nombres, apellidos, cedula?, telefono?, cargo, salario?, fechaIngreso, sedeId?, empresaUsuaria? } }
 * Devuelve: { success, data: { contratacionId } }
 */
function _handlerCreateContratacion(token, companyName, data) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }
  if (!data || typeof data !== 'object') {
    return _err('INVALID_INPUT', 'data es requerido (objeto)');
  }
  if (!data.nombres || typeof data.nombres !== 'string') {
    return _err('INVALID_INPUT', 'nombres es requerido');
  }
  if (!data.apellidos || typeof data.apellidos !== 'string') {
    return _err('INVALID_INPUT', 'apellidos es requerido');
  }
  if (!data.cargo || typeof data.cargo !== 'string') {
    return _err('INVALID_INPUT', 'cargo es requerido');
  }
  if (!data.fechaIngreso || typeof data.fechaIngreso !== 'string') {
    return _err('INVALID_INPUT', 'fechaIngreso es requerido (ISO 8601)');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    // 📦767 · FASE 1.0-B · Pre-validación del BP antes de crear la CT.
    // Si la cédula ya existe en base_personal:
    //   - estado='retirado'  → NO auto-reactivar. Devolver recontratacionRequerida=true.
    //   - estado='activo'    → BLOQUEAR con CEDULA_DUPLICADA.
    //   - no existe          → continuar normal.
    // Si no hay cédula, también continuar normal.
    if (data.cedula) {
      var existingBp = localDb.prepare(
        "SELECT id, estado FROM base_personal WHERE empresa_id = ? AND cedula = ? AND activo = 1"
      ).get(company.company_key, data.cedula);
      if (existingBp) {
        if (existingBp.estado === 'retirado') {
          // Persona retirada: NO auto-reactivar.
          // La UI debe llamar explícitamente a gh:recontratar-personal.
          return _ok({
            contratacionId: null,
            trabajadorId: null,
            recontratacionRequerida: true,
            bpIdRetirado: existingBp.id
          });
        }
        // BP activo: BLOQUEAR. Devolver error claro con metadata.
        return _err('CEDULA_DUPLICADA',
          'Ya existe un trabajador activo con esa cédula (estado: ' + existingBp.estado + ')',
          { existingId: existingBp.id, existingEstado: existingBp.estado });
      }
      // No existe: continuar normal (se creará el bp más abajo)
    }

    var id = _newId('ct-');
    var now = new Date().toISOString();
    localDb.prepare(
      "INSERT INTO contrataciones (id, empresa_id, nombres, apellidos, cedula, telefono, cargo, salario, " +
      "  fecha_ingreso, sede_id, empresa_usuaria, paso_actual, estado, created_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'en_proceso', ?, ?)"
    ).run(
      id, company.company_key,
      data.nombres, data.apellidos,
      data.cedula || null, data.telefono || null,
      data.cargo, data.salario || null,
      data.fechaIngreso,
      data.sedeId || null, data.empresaUsuaria || null,
      now, now
    );

    // FASE 1 (A1.5.4-B) · Crear bp-id en base_personal.
    // Si la contratación trae cédula, lo crea nuevo (ya validamos arriba que no existe).
    // Vincula contrataciones.trabajador_id para que aparezca en Firma Electrónica.
    // NO crea gh_documentos, gh_firmas_electronicas ni gh_consentimientos_firma
    // (esos los crea el admin manualmente desde la pantalla de Firma Electrónica).
    var personalId = null;
    if (data.cedula) {
      try {
        personalId = _newId('bp-');
        localDb.prepare(
          "INSERT INTO base_personal (id, empresa_id, nombres, apellidos, cedula, " +
          "  cargo, salario, fecha_ingreso, sede_id, empresa_usuaria, " +
          "  estado, activo, created_at, updated_at) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'activo', 1, ?, ?)"
        ).run(
          personalId, company.company_key,
          data.nombres, data.apellidos, data.cedula,
          data.cargo, data.salario || null,
          data.fechaIngreso,
          data.sedeId || null, data.empresaUsuaria || null,
          now, now
        );
        localDb.prepare(
          "UPDATE contrataciones SET trabajador_id = ? WHERE id = ?"
        ).run(personalId, id);
      } catch (innerErr) {
        console.warn('[' + MOD + '][create-contratacion] vinculacion base_personal fallo:', innerErr.message);
        personalId = null;
      }
    }
    return _ok({ contratacionId: id, trabajadorId: personalId });
  } catch (e) {
    console.error('[' + MOD + '][create-contratacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:update-contratacion
 * Actualiza campos básicos de una contratación (whitelist).
 * NO actualiza campos de pasos del pipeline — usar gh:marcar-paso para eso.
 * Input: { token, contratacionId, updates: { nombres?, apellidos?, cedula?, telefono?, cargo?, salario?, fechaIngreso?, sedeId?, empresaUsuaria? } }
 * Devuelve: { success, data: { contratacionId } }
 */
function _handlerUpdateContratacion(token, contratacionId, updates) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!contratacionId || typeof contratacionId !== 'string') {
    return _err('INVALID_INPUT', 'contratacionId es requerido');
  }
  if (!updates || typeof updates !== 'object') {
    return _err('INVALID_INPUT', 'updates es requerido (objeto)');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  // Whitelist: solo estos campos se pueden actualizar via update-contratacion
  var fieldMap = {
    nombres: 'nombres',
    apellidos: 'apellidos',
    cedula: 'cedula',
    telefono: 'telefono',
    cargo: 'cargo',
    salario: 'salario',
    fechaIngreso: 'fecha_ingreso',
    sedeId: 'sede_id',
    empresaUsuaria: 'empresa_usuaria'
  };

  try {
    var existing = localDb.prepare('SELECT id FROM contrataciones WHERE id = ?').get(contratacionId);
    if (!existing) return _err('NOT_FOUND', 'Contratación no encontrada');

    var sqlParts = [];
    var values = [];
    Object.keys(updates).forEach(function (key) {
      if (fieldMap[key]) {
        sqlParts.push(fieldMap[key] + ' = ?');
        values.push(updates[key]);
      }
    });

    if (sqlParts.length === 0) {
      return _err('INVALID_INPUT', 'No hay campos válidos para actualizar. Permitidos: ' + Object.keys(fieldMap).join(', '));
    }

    sqlParts.push('updated_at = ?');
    values.push(new Date().toISOString());
    values.push(contratacionId);

    var stmtU = localDb.prepare('UPDATE contrataciones SET ' + sqlParts.join(', ') + ' WHERE id = ?');
    stmtU.run.apply(stmtU, values);
    return _ok({ contratacionId: contratacionId });
  } catch (e) {
    console.error('[' + MOD + '][update-contratacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:delete-contratacion
 * Cancela una contratación (soft via estado='cancelado', no se borra la fila).
 * Input: { token, contratacionId }
 * Devuelve: { success, data: { contratacionId, cancelled: true } }
 */
function _handlerDeleteContratacion(token, contratacionId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!contratacionId || typeof contratacionId !== 'string') {
    return _err('INVALID_INPUT', 'contratacionId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var existing = localDb.prepare('SELECT id, estado FROM contrataciones WHERE id = ?').get(contratacionId);
    if (!existing) return _err('NOT_FOUND', 'Contratación no encontrada');
    if (existing.estado === 'cancelado') {
      return _err('ALREADY_DELETED', 'La contratación ya está cancelada');
    }

    var now = new Date().toISOString();
    localDb.prepare(
      "UPDATE contrataciones SET estado = 'cancelado', updated_at = ? WHERE id = ?"
    ).run(now, contratacionId);
    return _ok({ contratacionId: contratacionId, cancelled: true });
  } catch (e) {
    console.error('[' + MOD + '][delete-contratacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:marcar-paso
 * Avanza el pipeline de una contratación. Marca el paso como completado
 * (bool=1) y guarda la fecha + notas del paso.
 * Si pasoNum=6 (Activación S400), el estado pasa a 'completado'.
 *
 * Input: { token, contratacionId, pasoNum (1-6), fecha? (ISO 8601, default=now), notas? }
 * Devuelve: { success, data: { contratacionId, pasoActual, estado } }
 */
function _handlerMarcarPaso(token, contratacionId, pasoNum, fecha, notas) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!contratacionId || typeof contratacionId !== 'string') {
    return _err('INVALID_INPUT', 'contratacionId es requerido');
  }

  var pasoInt = parseInt(pasoNum, 10);
  if (isNaN(pasoInt) || pasoInt < 1 || pasoInt > 6) {
    return _err('INVALID_INPUT', 'pasoNum debe ser un entero entre 1 y 6');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  // Map pasoNum → columnas del schema
  var pasoFields = {
    1: { bool: 'memo_recibido',          fecha: 'memo_fecha',          notas: 'memo_notas' },
    2: { bool: 'contacto_realizado',     fecha: 'contacto_fecha',      notas: 'contacto_notas' },
    3: { bool: 'examenes_programados',   fecha: 'examenes_fecha',      notas: 'examenes_notas' },
    4: { bool: 'documentos_firmados',    fecha: 'documentos_fecha',    notas: 'documentos_notas' },
    5: { bool: 'afiliaciones_completadas', fecha: 'afiliaciones_fecha', notas: 'afiliaciones_notas' },
    6: { bool: 's400_activado',          fecha: 's400_fecha',          notas: 's400_notas' }
  };

  try {
    var existing = localDb.prepare('SELECT id, paso_actual, estado FROM contrataciones WHERE id = ?').get(contratacionId);
    if (!existing) return _err('NOT_FOUND', 'Contratación no encontrada');
    if (existing.estado === 'cancelado') {
      return _err('ALREADY_DELETED', 'La contratación está cancelada, no se puede marcar pasos');
    }

    // REGLA "sin soporte = sin completar": el paso exige al menos 1 evidencia adjunta.
    // Paso 4 (Firma de Documentos) tiene un atajo: un documento FIRMADO en
    // gh_documentos (vía Firma Electrónica) cuenta como evidencia equivalente.
    var cntSop = localDb.prepare(
      'SELECT COUNT(*) AS n FROM gh_contratacion_soportes WHERE contratacion_id = ? AND paso_num = ?'
    ).get(contratacionId, pasoInt).n;

    if (cntSop === 0) {
      if (pasoInt === 4) {
        // Chequear documentos firmados del trabajador vinculado
        var ctRow = localDb.prepare('SELECT trabajador_id, empresa_id FROM contrataciones WHERE id = ?').get(contratacionId);
        var cntFirmados = 0;
        if (ctRow && ctRow.trabajador_id) {
          cntFirmados = localDb.prepare(
            "SELECT COUNT(*) AS n FROM gh_documentos WHERE trabajador_id = ? AND empresa_id = ? AND estado = 'firmado'"
          ).get(ctRow.trabajador_id, ctRow.empresa_id).n;
        }
        if (cntFirmados === 0) {
          return _err('SOPORTE_REQUERIDO',
            'El paso 4 requiere un documento firmado (Firma Electrónica) o un soporte adjunto antes de completarse.',
            { contratacionId: contratacionId, pasoNum: pasoInt });
        }
      } else {
        return _err('SOPORTE_REQUERIDO',
          'El paso ' + pasoInt + ' requiere al menos un soporte adjunto antes de marcarse como completado.',
          { contratacionId: contratacionId, pasoNum: pasoInt });
      }
    }

    var f = pasoFields[pasoInt];
    var fechaFinal = (fecha && typeof fecha === 'string') ? fecha : new Date().toISOString();
    var now = new Date().toISOString();
    var nuevoEstado = (pasoInt === 6) ? 'completado' : 'en_proceso';

    localDb.prepare(
      "UPDATE contrataciones SET paso_actual = ?, " + f.bool + " = 1, " + f.fecha + " = ?, " + f.notas + " = ?, " +
      "estado = ?, updated_at = ? WHERE id = ?"
    ).run(pasoInt, fechaFinal, notas || null, nuevoEstado, now, contratacionId);

    // 📦FIX-paso-actual · Recalcular paso_actual al primer paso NO completado.
    // Antes: paso_actual quedaba en el último pasoInt marcado, lo que causaba
    // que la card de progreso mostrara "Paso 1/6, 17%" cuando los pasos 1 y 2
    // estaban hechos pero el user marcó primero el 2 y después el 1.
    // Ahora: siempre apunta al primer paso pendiente (o 6 si todos están completos).
    if (pasoInt < 6) {
      var ctRefreshed = localDb.prepare('SELECT * FROM contrataciones WHERE id = ?').get(contratacionId);
      var primerPendiente = 1;
      var encontrado = false;
      for (var p = 1; p <= 6; p++) {
        if (ctRefreshed[pasoFields[p].bool] !== 1) { primerPendiente = p; encontrado = true; break; }
      }
      if (!encontrado) primerPendiente = 6; // todos los pasos completados
      if (primerPendiente !== pasoInt) {
        localDb.prepare("UPDATE contrataciones SET paso_actual = ?, updated_at = ? WHERE id = ?")
          .run(primerPendiente, new Date().toISOString(), contratacionId);
      }
    }

    // 📦775 · Paso 6 (S400 Activado) = crear/vincular en base_personal
    // Cuando el user completa el pipeline de 6 pasos, el trabajador se "activa" en
    // base_personal para que aparezca en Base Personal y se actualicen los KPIs.
    var personalId = null;
    if (pasoInt === 6) {
      // Necesitamos el company_key para hacer la búsqueda/insert
      var companyKey = localDb.prepare('SELECT empresa_id FROM contrataciones WHERE id = ?').get(contratacionId).empresa_id;
      var ct = localDb.prepare('SELECT * FROM contrataciones WHERE id = ?').get(contratacionId);

      if (!ct.cedula) {
        // base_personal requiere cedula NOT NULL — sin cédula no se puede crear.
        // Log warning pero no fallar: el user puede agregar la cédula después
        // y reactivar manualmente con un nuevo paso 6 (marcando cancelado y reabriendo).
        console.warn('[marcar-paso] paso 6 sin cedula — no se crea en base_personal:', contratacionId);
      } else {
        // 1) Buscar si ya existe en base_personal
        var existing2 = localDb.prepare(
          "SELECT id, estado FROM base_personal WHERE empresa_id = ? AND cedula = ? AND activo = 1"
        ).get(companyKey, ct.cedula);

        if (existing2) {
          if (existing2.estado === 'retirado') {
            // BP retirado: NO auto-reactivar.
            // La CT se conserva con trabajador_id=NULL (la CT ya está en paso 6).
            // El user debe usar gh:recontratar-personal para reactivar el bp,
            // y luego re-marcar paso 6 para vincular.
            return _err('RECONTRATACION_REQUERIDA',
              'El bp está retirado. Use gh:recontratar-personal para reactivar antes de continuar.',
              { bpId: existing2.id, ctId: contratacionId });
          }
          // BP activo: vincular normalmente
          personalId = existing2.id;
          console.log('[marcar-paso] vinculado a personal existente:', personalId);
        } else {
          // 2) Crear nuevo registro en base_personal
          personalId = _newId('bp-');
          localDb.prepare(
            "INSERT INTO base_personal (id, empresa_id, nombres, apellidos, cedula, cargo, salario, " +
            "  fecha_ingreso, fecha_ingreso_s400, fecha_afiliaciones, sede_id, empresa_usuaria, " +
            "  activo_s400, estado, activo, created_at, updated_at) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'activo', 1, ?, ?)"
          ).run(
            personalId, companyKey,
            ct.nombres, ct.apellidos, ct.cedula,
            ct.cargo, ct.salario,
            ct.fecha_ingreso, fechaFinal, ct.afiliaciones_fecha || null,
            ct.sede_id, ct.empresa_usuaria,
            now, now
          );
          console.log('[marcar-paso] creado en base_personal:', personalId);
        }

        // 3) Vincular la contratación con el personal_id
        localDb.prepare(
          "UPDATE contrataciones SET trabajador_id = ?, updated_at = ? WHERE id = ?"
        ).run(personalId, now, contratacionId);
      }
    }

    return _ok({
      contratacionId: contratacionId,
      pasoActual: pasoInt,
      estado: nuevoEstado,
      personalId: personalId
    });
  } catch (e) {
    console.error('[' + MOD + '][marcar-paso]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// ========== WRITE PERSONAL HANDLERS (Fase 3) ==========

// Whitelist de estados válidos para base_personal
var _ESTADOS_PERSONAL = ['activo', 'incapacitado', 'vacaciones', 'permiso', 'maternidad', 'paternidad', 'luto', 'retirado'];

/**
 * gh:create-personal
 * Crea un nuevo trabajador en base_personal.
 * Input: { token, companyName, data: { nombres, apellidos, cedula, ...28 más (todos opcionales) } }
 * Devuelve: { success, data: { personalId } }
 *
 * Valida: nombres + apellidos + cedula requeridos, UNIQUE(empresa_id, cedula).
 */
function _handlerCreatePersonal(token, companyName, data) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }
  if (!data || typeof data !== 'object') {
    return _err('INVALID_INPUT', 'data es requerido (objeto)');
  }
  if (!data.nombres || typeof data.nombres !== 'string') {
    return _err('INVALID_INPUT', 'nombres es requerido');
  }
  if (!data.apellidos || typeof data.apellidos !== 'string') {
    return _err('INVALID_INPUT', 'apellidos es requerido');
  }
  if (!data.cedula || typeof data.cedula !== 'string') {
    return _err('INVALID_INPUT', 'cedula es requerido');
  }
  // 📦767 · FASE 1.0-G.2 · Un trabajador nuevo no puede nacer con fecha_retiro.
  // El estado se inicializa a 'activo' (hardcoded más abajo) y la fecha_retiro
  // es consecuencia exclusiva de una transición via gh:cambiar-estado.
  if (data.fechaRetiro) {
    return _err('INVALID_INPUT',
      'fechaRetiro no puede establecerse al crear un trabajador. ' +
      'El estado inicial siempre es "activo"; use gh:cambiar-estado para registrar un retiro.');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    // Verificar UNIQUE(empresa_id, cedula)
    var existing = localDb.prepare(
      "SELECT id FROM base_personal WHERE empresa_id = ? AND cedula = ? AND activo = 1"
    ).get(company.company_key, data.cedula);
    if (existing) {
      return _err('ALREADY_EXISTS', 'Ya existe un trabajador con cédula ' + data.cedula + ' en esta empresa', { existingId: existing.id });
    }

    var id = _newId('bp-');
    var now = new Date().toISOString();
    localDb.prepare(
      "INSERT INTO base_personal (id, empresa_id, nombres, apellidos, cedula, " +
      "  tipo_documento, fecha_exp_cedula, lugar_exp_cedula, fecha_nacimiento, lugar_nacimiento, " +
      "  telefono, celular, email, estado_civil, nivel_educativo, " +
      "  direccion, barrio, ciudad, cargo, salario, tipo_contrato, " +
      "  fecha_ingreso, fecha_retiro, estado, " +
      "  eps, pension, arl, caja_compensacion, activo_s400, " +
      "  empresa_usuaria, banco, numero_cuenta, sede_id, " +
      "  activo, created_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, " +
      "  ?, ?, ?, ?, ?, " +
      "  ?, ?, ?, ?, ?, " +
      "  ?, ?, ?, ?, ?, ?, " +
      "  ?, ?, 'activo', " +
      "  ?, ?, ?, ?, ?, " +
      "  ?, ?, ?, ?, " +
      "  1, ?, ?)"
    ).run(
      id, company.company_key, data.nombres, data.apellidos, data.cedula,
      data.tipoDocumento || 'CC',
      data.fechaExpCedula || null, data.lugarExpCedula || null,
      data.fechaNacimiento || null, data.lugarNacimiento || null,
      data.telefono || null, data.celular || null, data.email || null,
      data.estadoCivil || null, data.nivelEducativo || null,
      data.direccion || null, data.barrio || null, data.ciudad || null,
      data.cargo || null, data.salario || null, data.tipoContrato || null,
      data.fechaIngreso || null, data.fechaRetiro || null,
      data.eps || null, data.pension || null, data.arl || null, data.cajaCompensacion || null,
      data.activoS400 || 0,
      data.empresaUsuaria || null, data.banco || null, data.numeroCuenta || null,
      data.sedeId || null,
      now, now
    );
    return _ok({ personalId: id });
  } catch (e) {
    console.error('[' + MOD + '][create-personal]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:update-personal
 * Actualiza campos editables de un trabajador. Whitelist de campos permitidos.
 * NO permite tocar: id, empresa_id, created_at, activo (usar delete en su lugar).
 * Input: { token, personalId, updates: { nombres?, apellidos?, ... } }
 * Devuelve: { success, data: { personalId } }
 */
function _handlerUpdatePersonal(token, personalId, updates) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!personalId || typeof personalId !== 'string') {
    return _err('INVALID_INPUT', 'personalId es requerido');
  }
  if (!updates || typeof updates !== 'object') {
    return _err('INVALID_INPUT', 'updates es requerido (objeto)');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  // Whitelist camelCase → snake_case
  var fieldMap = {
    nombres: 'nombres',
    apellidos: 'apellidos',
    cedula: 'cedula',
    tipoDocumento: 'tipo_documento',
    fechaExpCedula: 'fecha_exp_cedula',
    lugarExpCedula: 'lugar_exp_cedula',
    fechaNacimiento: 'fecha_nacimiento',
    lugarNacimiento: 'lugar_nacimiento',
    telefono: 'telefono',
    celular: 'celular',
    email: 'email',
    estadoCivil: 'estado_civil',
    nivelEducativo: 'nivel_educativo',
    direccion: 'direccion',
    barrio: 'barrio',
    ciudad: 'ciudad',
    cargo: 'cargo',
    salario: 'salario',
    tipoContrato: 'tipo_contrato',
    fechaIngreso: 'fecha_ingreso',
    fechaRetiro: 'fecha_retiro',
    estado: 'estado',
    eps: 'eps',
    pension: 'pension',
    arl: 'arl',
    cajaCompensacion: 'caja_compensacion',
    activoS400: 'activo_s400',
    empresaUsuaria: 'empresa_usuaria',
    banco: 'banco',
    numeroCuenta: 'numero_cuenta',
    sedeId: 'sede_id'
  };

  try {
    var existing = localDb.prepare('SELECT id FROM base_personal WHERE id = ?').get(personalId);
    if (!existing) return _err('NOT_FOUND', 'Trabajador no encontrado');

    var sqlParts = [];
    var values = [];
    // 📦767 · FASE 1.0-G.2 · Campos de ciclo laboral están PROTEGIDOS en update-personal.
    // Solo gh:cambiar-estado, gh:recontratar-personal y gh:import-personal pueden
    // modificar estado, fecha_retiro y fecha_ingreso (con sus respectivas reglas atómicas
    // y eventos en gh_eventos_personal). update-personal es SOLO para datos
    // administrativos/personales.
    var PROTECTED_UPDATE_FIELDS = ['estado', 'fechaRetiro', 'fechaIngreso'];
    var blocked = [];
    Object.keys(updates).forEach(function (key) {
      if (PROTECTED_UPDATE_FIELDS.indexOf(key) !== -1) {
        blocked.push(key);
      }
    });
    if (blocked.length > 0) {
      return _err('PROTECTED_FIELD',
        'Los campos ' + JSON.stringify(blocked) + ' no pueden modificarse via gh:update-personal. ' +
        'Use gh:cambiar-estado para estado, gh:recontratar-personal para recontratación. ' +
        'Estos campos requieren una transición atómica con evento en gh_eventos_personal.',
        { blockedFields: blocked });
    }
    Object.keys(updates).forEach(function (key) {
      if (fieldMap[key]) {
        sqlParts.push(fieldMap[key] + ' = ?');
        values.push(updates[key]);
      }
    });

    if (sqlParts.length === 0) {
      return _err('INVALID_INPUT', 'No hay campos válidos para actualizar. Use gh:cambiar-estado para estado o gh:delete-personal para retirar.');
    }

    sqlParts.push('updated_at = ?');
    values.push(new Date().toISOString());
    values.push(personalId);

    var stmtU2 = localDb.prepare('UPDATE base_personal SET ' + sqlParts.join(', ') + ' WHERE id = ?');
    stmtU2.run.apply(stmtU2, values);
    return _ok({ personalId: personalId });
  } catch (e) {
    console.error('[' + MOD + '][update-personal]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:delete-personal (📦767 · I-103.A1.0-F-1)
 * Soft delete puro de un trabajador. SOLO pone activo=0.
 * NO modifica estado (debe seguir su ciclo laboral: activo/vacaciones/retirado/etc.).
 * NO modifica fecha_retiro (la fecha del ciclo se preserva).
 * NO inserta evento en gh_eventos_personal (el ocultamiento no es un evento laboral).
 * NO borra FKs CASCADE (vacaciones, permisos, documentos, mensajes, afiliaciones se preservan).
 *
 * El ciclo laboral va por:
 *   - Retiro laboral → gh:cambiar-estado → estado='retirado' + fecha_retiro + evento RETIRO
 *   - Reingreso → gh:cambiar-estado → estado='activo' + evento REINGRESO
 *   - Recontratación → gh:recontratar-personal (atómico con CT)
 *
 * Regla arquitectónica: Activo → Retirado → [Ocultar].
 * Por eso: solo se puede ocultar un bp YA RETIRADO. Un bp activo debe pasar primero
 * por gh:cambiar-estado. Si se intenta ocultar un bp activo, se rechaza con BP_NOT_RETIRED.
 *
 * Input: { token, personalId, usuarioId? }
 * Devuelve: { success, data: { personalId, activo, estado (intacto), fechaRetiro (intacto) } }
 */
function _handlerDeletePersonal(token, personalId, usuarioId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!personalId || typeof personalId !== 'string') {
    return _err('INVALID_INPUT', 'personalId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var existing = localDb.prepare('SELECT id, empresa_id, estado, activo, fecha_retiro FROM base_personal WHERE id = ?').get(personalId);
    if (!existing) return _err('NOT_FOUND', 'Trabajador no encontrado');
    if (existing.activo === 0) {
      return _err('BP_DELETED', 'El bp ya está oculto');
    }
    // 📦767 · F-1 · Solo se puede ocultar un bp retirado
    if (existing.estado !== 'retirado') {
      return _err('BP_NOT_RETIRED', 'Solo se puede ocultar un bp retirado. Use gh:cambiar-estado primero.');
    }

    // Soft delete PURO: solo activo=0, sin tocar estado ni fecha_retiro
    var now = new Date().toISOString();
    localDb.prepare(
      "UPDATE base_personal SET activo = 0, updated_at = ? WHERE id = ?"
    ).run(now, personalId);

    return _ok({
      personalId:  personalId,
      activo:      0,
      estado:      existing.estado,       // sin cambios, se preserva
      fechaRetiro: existing.fecha_retiro  // sin cambios, se preserva
    });
  } catch (e) {
    console.error('[' + MOD + '][delete-personal]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:clear-personal (📦1098 · Borrar la base de personal desde la UI)
 * Destrucción DURA (DELETE) de TODOS los trabajadores de UNA empresa — la que se está
 * viendo en pantalla. Antes esto solo se podía hacer con un script; ahora la vista
 * "Base de Personal" lo ofrece con confirmación explícita.
 *
 * Qué se borra:
 *   - base_personal de la empresa (empresa_id = company_key).
 *   - Por CASCADE (foreign_keys=ON en main.js desde 📦824): gh_vacaciones, gh_permisos,
 *     gh_documentos, gh_mensajes (remitente/destinatario), gh_documentos_afiliaciones,
 *     gh_carpetas_expedientes y gh_carpetas_documentos.
 *   - gh_eventos_personal: EXPLÍCITO, porque esa tabla NO tiene FK declarada.
 * Qué NO se borra:
 *   - contrataciones: solo se desvincula (trabajador_id → NULL). El pipeline se conserva.
 *   - gh_sedes, gh_templates y el resto de datos de la empresa.
 *
 * Doble candado: la UI ya pregunta al usuario, pero el canal exige `confirmar: true`
 * para que un llamado accidental (sin confirmación del usuario) no borre nada.
 *
 * Input: { token, companyName, confirmar: true }
 * Devuelve: { success, data: { deleted, empresa } }
 */
function _handlerClearPersonal(token, companyName, confirmar) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName) return _err('INVALID_INPUT', 'companyName es requerido');
  if (confirmar !== true) {
    return _err('CONFIRM_REQUIRED', 'Se requiere confirmación explícita (confirmar: true)');
  }

  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada');

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var ids = localDb.prepare('SELECT id FROM base_personal WHERE empresa_id = ?')
      .all(company.company_key)
      .map(function (r) { return r.id; });

    if (ids.length === 0) {
      return _ok({ deleted: 0, empresa: company.display_name });
    }

    // Transacción: o se borra todo, o no se borra nada (evita una base a medias).
    localDb.exec('BEGIN');
    try {
      // 1) Historial laboral — sin FK declarada, se limpia a mano.
      localDb.prepare('DELETE FROM gh_eventos_personal WHERE empresa_id = ?').run(company.company_key);

      // 2) Contrataciones: se conserva el pipeline, solo se suelta el vínculo con el
      //    trabajador que se está borrando (si no, queda apuntando a un id inexistente).
      var ph = ids.map(function () { return '?'; }).join(',');
      var stmtUnlink = localDb.prepare(
        'UPDATE contrataciones SET trabajador_id = NULL WHERE trabajador_id IN (' + ph + ')'
      );
      stmtUnlink.run.apply(stmtUnlink, ids);

      // 3) Personal — la CASCADE se encarga de los registros que lo apuntan.
      localDb.prepare('DELETE FROM base_personal WHERE empresa_id = ?').run(company.company_key);

      localDb.exec('COMMIT');
    } catch (e2) {
      try { localDb.exec('ROLLBACK'); } catch (e3) { /* la transacción ya podía estar cerrada */ }
      throw e2;
    }

    console.log('[' + MOD + '][clear-personal] ' + ids.length + ' trabajadores borrados de ' + company.company_key);
    return _ok({ deleted: ids.length, empresa: company.display_name });
  } catch (e) {
    console.error('[' + MOD + '][clear-personal]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:recontratar-personal (📦767 · I-103.A1.0-E-refactor)
 * Operación atómica de alto nivel: crea la nueva CT + reactiva el BP + vincula + registra RECONTRATACION.
 * RECONTRATACION siempre = BP retirado + nueva CT (sin CT es REINGRESO via gh:cambiar-estado).
 * Una sola transacción: o se aplica TODO (CT + BP + evento) o NADA.
 *
 * Input: {
 *   token, companyName, bpId,
 *   contratacionData: {  // OBLIGATORIO — reemplaza contratacionId
 *     nombres, apellidos, cedula, telefono?, cargo, salario?, fechaIngreso,
 *     sedeId?, empresaUsuaria?
 *   },
 *   fechaRecontratacion? (default=now), motivo?, usuarioId? (default='system')
 * }
 * Devuelve: { success, data: { bpId, estado, fechaRetiro, fechaRecontratacion, eventoId, contratacionId, contratacion: {...} } }
 */
function _handlerRecontratarPersonal(token, companyName, bpId, contratacionData, fechaRecontratacion, motivo, usuarioId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') return _err('INVALID_INPUT', 'companyName es requerido');
  if (!bpId || typeof bpId !== 'string') return _err('INVALID_INPUT', 'bpId es requerido');
  // 📦767 · E-refactor · RECONTRATACION ahora exige contratacionData (objeto con datos de la nueva CT)
  if (!contratacionData || typeof contratacionData !== 'object') {
    return _err('CONTRATACION_DATA_REQUIRED', 'gh:recontratar-personal requiere contratacionData (objeto con datos de la nueva CT). Para reingresos sin CT use gh:cambiar-estado.');
  }
  var cd = contratacionData;
  if (!cd.nombres || typeof cd.nombres !== 'string') return _err('CONTRATACION_DATA_REQUIRED', 'contratacionData.nombres es requerido');
  if (!cd.apellidos || typeof cd.apellidos !== 'string') return _err('CONTRATACION_DATA_REQUIRED', 'contratacionData.apellidos es requerido');
  if (!cd.cedula || typeof cd.cedula !== 'string') return _err('CONTRATACION_DATA_REQUIRED', 'contratacionData.cedula es requerido');
  if (!cd.cargo || typeof cd.cargo !== 'string') return _err('CONTRATACION_DATA_REQUIRED', 'contratacionData.cargo es requerido');
  if (!cd.fechaIngreso || typeof cd.fechaIngreso !== 'string') return _err('CONTRATACION_DATA_REQUIRED', 'contratacionData.fechaIngreso es requerido (ISO 8601)');

  var fecha = (fechaRecontratacion && typeof fechaRecontratacion === 'string') ? fechaRecontratacion : new Date().toISOString();

  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada');

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  // ====== BEGIN TRANSACTION ======
  localDb.exec('BEGIN TRANSACTION');
  try {
    // 1. SELECT bp (con lock implícito por SQLite — serializa)
    var bp = localDb.prepare(
      'SELECT id, empresa_id, estado, activo, fecha_retiro, cedula, cargo, salario, fecha_ingreso, sede_id, empresa_usuaria, telefono FROM base_personal WHERE id = ?'
    ).get(bpId);
    if (!bp) { localDb.exec('ROLLBACK'); return _err('NOT_FOUND', 'BP no encontrado'); }
    if (bp.empresa_id !== company.company_key) { localDb.exec('ROLLBACK'); return _err('BP_WRONG_COMPANY', 'El BP no pertenece a esta empresa'); }
    if (bp.activo === 0) { localDb.exec('ROLLBACK'); return _err('BP_DELETED', 'El BP está eliminado lógicamente'); }
    if (bp.estado !== 'retirado') { localDb.exec('ROLLBACK'); return _err('BP_NOT_RETIRED', 'El BP no está retirado (estado=' + bp.estado + ')'); }
    // 📦767 · E-refactor · Defensiva: la cédula del form debe coincidir con la del bp
    if (cd.cedula !== bp.cedula) {
      localDb.exec('ROLLBACK');
      return _err('CEDULA_MISMATCH', 'La cédula del form (' + cd.cedula + ') no coincide con la del bp (' + bp.cedula + ')');
    }

    // 2. Preservar históricos del ciclo anterior (clave para auditoría)
    var fechaRetiroAnterior = bp.fecha_retiro;
    var cargoAnterior = bp.cargo;
    var salarioAnterior = bp.salario;
    var fechaIngresoAnterior = bp.fecha_ingreso;
    var telefonoAnterior = bp.telefono;
    var sedeAnterior = bp.sede_id;
    var empresaUsuariaAnterior = bp.empresa_usuaria;

    // 3. INSERT INTO contrataciones (sin trabajador_id — se vincula después)
    var ctId = _newId('ct-');
    var now = new Date().toISOString();
    localDb.prepare(
      "INSERT INTO contrataciones (id, empresa_id, nombres, apellidos, cedula, telefono, cargo, salario, " +
      "  fecha_ingreso, sede_id, empresa_usuaria, paso_actual, estado, created_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'en_proceso', ?, ?)"
    ).run(
      ctId, company.company_key,
      cd.nombres, cd.apellidos,
      cd.cedula, cd.telefono || null,
      cd.cargo, cd.salario || null,
      cd.fechaIngreso,
      cd.sedeId || null, cd.empresaUsuaria || null,
      now, now
    );

    // 4. UPDATE base_personal: reactivar + aplicar nuevos datos del form
    //    - fecha_retiro = NULL (limpieza)
    //    - estado = 'activo'
    //    - cargo/salario/fecha_ingreso/sede_id/empresa_usuaria/telefono = del form (pueden cambiar)
    var newCargo = cd.cargo;
    var newSalario = (cd.salario !== undefined && cd.salario !== null) ? cd.salario : salarioAnterior;
    var newFechaIngreso = cd.fechaIngreso;
    var newSede = cd.sedeId || sedeAnterior;
    var newEmpresaUsuaria = cd.empresaUsuaria || empresaUsuariaAnterior;
    var newTelefono = cd.telefono || telefonoAnterior;
    localDb.prepare(
      "UPDATE base_personal SET estado = 'activo', fecha_retiro = NULL, cargo = ?, salario = ?, " +
      "  fecha_ingreso = ?, sede_id = ?, empresa_usuaria = ?, telefono = ?, updated_at = ? WHERE id = ?"
    ).run(newCargo, newSalario, newFechaIngreso, newSede, newEmpresaUsuaria, newTelefono, now, bpId);

    // 5. UPDATE contrataciones SET trabajador_id = bpId (vincular)
    localDb.prepare("UPDATE contrataciones SET trabajador_id = ?, updated_at = ? WHERE id = ?").run(bpId, now, ctId);

    // 6. INSERT evento RECONTRATACION (en la misma transacción)
    var eventoId = _newId('ev-');
    var metadata = JSON.stringify({
      cargoAnterior:           cargoAnterior,
      salarioAnterior:         salarioAnterior,
      fechaIngresoAnterior:    fechaIngresoAnterior,
      fechaRetiroAnterior:     fechaRetiroAnterior,
      telefonoAnterior:        telefonoAnterior,
      sedeAnterior:            sedeAnterior,
      empresaUsuariaAnterior:  empresaUsuariaAnterior,
      cargoNuevo:              newCargo,
      salarioNuevo:            newSalario,
      fechaIngresoNueva:       newFechaIngreso,
      sedeNueva:               newSede,
      empresaUsuariaNueva:     newEmpresaUsuaria,
      telefonoNuevo:           newTelefono,
      fuente:                  'recontratacion-personal',
      motivo:                  motivo || null
    });
    localDb.prepare(
      "INSERT INTO gh_eventos_personal (id, empresa_id, trabajador_id, tipo_evento, fecha_evento, " +
      "  estado_anterior, estado_nuevo, fecha_referencia, contratacion_id, metadata, usuario_id, created_at) " +
      "VALUES (?, ?, ?, 'RECONTRATACION', ?, 'retirado', 'activo', ?, ?, ?, ?, ?)"
    ).run(eventoId, company.company_key, bpId, fecha, fechaRetiroAnterior, ctId, metadata, usuarioId || 'system', now);

    // ====== COMMIT ======
    localDb.exec('COMMIT');

    return _ok({
      bpId:                bpId,
      estado:              'activo',
      fechaRetiro:         null,
      fechaRecontratacion: fecha,
      eventoId:            eventoId,
      contratacionId:      ctId,
      contratacion: {
        id:            ctId,
        nombres:      cd.nombres,
        apellidos:    cd.apellidos,
        cedula:       cd.cedula,
        cargo:        newCargo,
        fechaIngreso: newFechaIngreso
      }
    });
  } catch (e) {
    localDb.exec('ROLLBACK');
    console.error('[' + MOD + '][recontratar-personal]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:cambiar-estado
 * Cambia el estado de un trabajador (activo, vacaciones, permiso, etc).
 * Si estado='retirado' y no se pasa fechaRetiro, se setea automáticamente a now.
 * Input: { token, personalId, estado, fechaRetiro? (ISO 8601, default=null), notas? }
 * Devuelve: { success, data: { personalId, estado } }
 */
function _handlerCambiarEstado(token, personalId, estado, fechaRetiro, notas) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!personalId || typeof personalId !== 'string') {
    return _err('INVALID_INPUT', 'personalId es requerido');
  }
  if (!estado || typeof estado !== 'string') {
    return _err('INVALID_INPUT', 'estado es requerido');
  }
  if (_ESTADOS_PERSONAL.indexOf(estado) === -1) {
    return _err('INVALID_INPUT', 'estado debe ser uno de: ' + _ESTADOS_PERSONAL.join(', '));
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    // 📦767 · FASE 1.0-C · SELECT incluye estado y fecha_retiro para
    // distinguir "retiro" de "reactivación" sin necesidad de un SELECT extra.
    // 📦767 · FASE 1.0-D-1 · SELECT también incluye empresa_id, cargo, salario,
    // fecha_ingreso para registrar el evento RETIRO/REINGRESO en gh_eventos_personal
    // sin necesidad de un segundo SELECT.
    var existing = localDb.prepare(
      'SELECT id, empresa_id, estado, activo, fecha_retiro, cargo, salario, fecha_ingreso FROM base_personal WHERE id = ?'
    ).get(personalId);
    if (!existing) return _err('NOT_FOUND', 'Trabajador no encontrado');
    if (existing.activo === 0) {
      return _err('ALREADY_DELETED', 'El trabajador está retirado, no se puede cambiar estado');
    }

    var now = new Date().toISOString();
    // Semántica de fecha_retiro:
    //   - estado="retirado"            → fecha_retiro = fechaRetiro || now (auto-set)
    //   - estado="activo" desde retirado → fecha_retiro = NULL (reactivación)
    //   - cualquier otro estado (vacaciones/permiso/etc) → fecha_retiro = NULL
    // En transiciones RETIRO/REINGRESO la fecha_retiro anterior se preserva
    // en gh_eventos_personal.fecha_referencia antes de cualquier limpieza.
    var fechaFinal;
    if (estado === 'retirado') {
      fechaFinal = fechaRetiro || now;
    } else if (estado === 'activo' && existing.estado === 'retirado') {
      fechaFinal = null;
    } else {
      fechaFinal = fechaRetiro || null;
    }

    // 📦767 · FASE 1.0-D-1 · Detección de transiciones de ciclo laboral.
    // RETIRO:    estado != 'retirado'  &&  estado_input == 'retirado'
    // REINGRESO: estado == 'retirado'  &&  estado_input == 'activo'
    // Solo estas dos transiciones generan evento en gh_eventos_personal.
    // Cambios a vacaciones/permiso/etc NO son transiciones de ciclo → no se registran.
    var esRetiro    = estado === 'retirado' && existing.estado !== 'retirado';
    var esReingreso = estado === 'activo'   && existing.estado === 'retirado';
    var hayTransicion = esRetiro || esReingreso;

    if (hayTransicion) {
      // Transacción atómica: o se aplican UPDATE bp + INSERT evento, o ninguno.
      localDb.exec('BEGIN TRANSACTION');
      try {
        localDb.prepare(
          "UPDATE base_personal SET estado = ?, fecha_retiro = ?, updated_at = ? WHERE id = ?"
        ).run(estado, fechaFinal, now, personalId);

        var tipoEvento = esRetiro ? 'RETIRO' : 'REINGRESO';
        // fecha_referencia: para REINGRESO se preserva la fecha_retiro previa
        //                  (que estamos a punto de limpiar). Para RETIRO queda NULL
        //                  (no se limpia fecha_retiro en retiros).
        var fechaRef = esReingreso ? existing.fecha_retiro : null;
        var metadata = JSON.stringify({
          cargoAnterior:        existing.cargo,
          salarioAnterior:      existing.salario,
          fechaIngresoAnterior: existing.fecha_ingreso,
          fechaRetiroAnterior:  esReingreso ? existing.fecha_retiro : null,
          fuente:               'cambiar-estado',
          notas:                notas || null
        });
        var eventoId = _newId('ev-');
        localDb.prepare(
          "INSERT INTO gh_eventos_personal (id, empresa_id, trabajador_id, tipo_evento, fecha_evento, " +
          "  estado_anterior, estado_nuevo, fecha_referencia, contratacion_id, metadata, usuario_id, created_at) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)"
        ).run(eventoId, existing.empresa_id, personalId, tipoEvento, now, existing.estado, estado, fechaRef, metadata, 'system', now);

        localDb.exec('COMMIT');
      } catch (innerErr) {
        localDb.exec('ROLLBACK');
        throw innerErr;
      }
    } else {
      // Cambio administrativo (ej. activo → vacaciones): sin evento.
      localDb.prepare(
        "UPDATE base_personal SET estado = ?, fecha_retiro = ?, updated_at = ? WHERE id = ?"
      ).run(estado, fechaFinal, now, personalId);
    }
    return _ok({ personalId: personalId, estado: estado, fechaRetiro: fechaFinal });
  } catch (e) {
    console.error('[' + MOD + '][cambiar-estado]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// ========== WRITE SEDES HANDLERS (Fase 3) ==========

/**
 * gh:create-sede
 * Crea una nueva sede. UNIQUE(empresa_id, nombre) — no permite duplicados.
 * Input: { token, companyName, data: { nombre, direccion?, ciudad? } }
 * Devuelve: { success, data: { sedeId } }
 */
function _handlerCreateSede(token, companyName, data) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }
  if (!data || typeof data !== 'object') {
    return _err('INVALID_INPUT', 'data es requerido (objeto)');
  }
  if (!data.nombre || typeof data.nombre !== 'string') {
    return _err('INVALID_INPUT', 'nombre es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    // UNIQUE(empresa_id, nombre)
    var existing = localDb.prepare(
      "SELECT id FROM gh_sedes WHERE empresa_id = ? AND nombre = ? AND activo = 1"
    ).get(company.company_key, data.nombre);
    if (existing) {
      return _err('ALREADY_EXISTS', 'Ya existe una sede con nombre "' + data.nombre + '" en esta empresa', { existingId: existing.id });
    }

    var id = _newId('se-');
    var now = new Date().toISOString();
    localDb.prepare(
      "INSERT INTO gh_sedes (id, empresa_id, nombre, direccion, ciudad, activo, created_at) " +
      "VALUES (?, ?, ?, ?, ?, 1, ?)"
    ).run(id, company.company_key, data.nombre, data.direccion || null, data.ciudad || null, now);
    return _ok({ sedeId: id });
  } catch (e) {
    console.error('[' + MOD + '][create-sede]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:update-sede
 * Actualiza una sede. Whitelist: nombre, direccion, ciudad, activo.
 * Si se cambia el nombre, valida UNIQUE(empresa_id, nombre).
 * Input: { token, sedeId, updates: { nombre?, direccion?, ciudad?, activo? } }
 * Devuelve: { success, data: { sedeId } }
 */
function _handlerUpdateSede(token, sedeId, updates) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!sedeId || typeof sedeId !== 'string') {
    return _err('INVALID_INPUT', 'sedeId es requerido');
  }
  if (!updates || typeof updates !== 'object') {
    return _err('INVALID_INPUT', 'updates es requerido (objeto)');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  var fieldMap = {
    nombre: 'nombre',
    direccion: 'direccion',
    ciudad: 'ciudad',
    activo: 'activo'
  };

  try {
    var existing = localDb.prepare('SELECT id, empresa_id, nombre FROM gh_sedes WHERE id = ?').get(sedeId);
    if (!existing) return _err('NOT_FOUND', 'Sede no encontrada');

    // Si cambia nombre, validar UNIQUE
    if (updates.nombre && updates.nombre !== existing.nombre) {
      var dupe = localDb.prepare(
        "SELECT id FROM gh_sedes WHERE empresa_id = ? AND nombre = ? AND id != ? AND activo = 1"
      ).get(existing.empresa_id, updates.nombre, sedeId);
      if (dupe) {
        return _err('ALREADY_EXISTS', 'Ya existe otra sede con nombre "' + updates.nombre + '" en esta empresa');
      }
    }

    var sqlParts = [];
    var values = [];
    Object.keys(updates).forEach(function (key) {
      if (fieldMap[key]) {
        sqlParts.push(fieldMap[key] + ' = ?');
        values.push(updates[key]);
      }
    });

    if (sqlParts.length === 0) {
      return _err('INVALID_INPUT', 'No hay campos válidos para actualizar');
    }

    values.push(sedeId);
    var stmtU3 = localDb.prepare('UPDATE gh_sedes SET ' + sqlParts.join(', ') + ' WHERE id = ?');
    stmtU3.run.apply(stmtU3, values);
    return _ok({ sedeId: sedeId });
  } catch (e) {
    console.error('[' + MOD + '][update-sede]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// ========== VACACIONES HANDLERS (Fase 5) ==========

/**
 * gh:list-vacaciones
 * Filtros: companyName (requerido), estado (opcional), trabajadorId (opcional).
 * Multi-tenant: filtra por empresa_id.
 */
function _handlerListVacaciones(token, companyName, estado, trabajadorId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var sql = "SELECT * FROM gh_vacaciones WHERE empresa_id = ?";
    var params = [company.company_key];
    if (estado && typeof estado === 'string') {
      sql += " AND estado = ?";
      params.push(estado);
    }
    if (trabajadorId && typeof trabajadorId === 'string') {
      sql += " AND trabajador_id = ?";
      params.push(trabajadorId);
    }
    sql += " ORDER BY fecha_inicio DESC, created_at DESC";

    var stmt = localDb.prepare(sql);
    var rows = stmt.all.apply(stmt, params);
    var vacaciones = rows.map(_rowToVacacion);
    return _ok({
      vacaciones: vacaciones,
      company: { id: company.id, companyKey: company.company_key, displayName: company.display_name },
      count: vacaciones.length
    });
  } catch (e) {
    console.error('[' + MOD + '][list-vacaciones]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:get-vacacion
 */
function _handlerGetVacacion(token, vacacionId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!vacacionId || typeof vacacionId !== 'string') {
    return _err('INVALID_INPUT', 'vacacionId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var row = localDb.prepare("SELECT * FROM gh_vacaciones WHERE id = ?").get(vacacionId);
    if (!row) {
      return _err('NOT_FOUND', 'Vacación "' + vacacionId + '" no encontrada');
    }
    return _ok({ vacacion: _rowToVacacion(row) });
  } catch (e) {
    console.error('[' + MOD + '][get-vacacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:create-vacacion
 * Crea una solicitud de vacaciones. Multi-tenant valida que el trabajador pertenezca a la empresa.
 */
function _handlerCreateVacacion(token, companyName, data) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }
  if (!data || typeof data !== 'object') {
    return _err('INVALID_INPUT', 'data es requerido (objeto)');
  }
  if (!data.trabajadorId || typeof data.trabajadorId !== 'string') {
    return _err('INVALID_INPUT', 'trabajadorId es requerido');
  }
  if (!data.fechaSolicitud || typeof data.fechaSolicitud !== 'string') {
    return _err('INVALID_INPUT', 'fechaSolicitud es requerido (ISO 8601)');
  }
  if (!data.fechaInicio || typeof data.fechaInicio !== 'string') {
    return _err('INVALID_INPUT', 'fechaInicio es requerido (ISO 8601)');
  }
  if (!data.fechaFin || typeof data.fechaFin !== 'string') {
    return _err('INVALID_INPUT', 'fechaFin es requerido (ISO 8601)');
  }
  if (!data.diasSolicitados || typeof data.diasSolicitados !== 'number') {
    return _err('INVALID_INPUT', 'diasSolicitados es requerido (número)');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    // Validar que el trabajador pertenezca a la empresa (multi-tenant via JOIN)
    var trab = localDb.prepare(
      "SELECT id FROM base_personal WHERE id = ? AND empresa_id = ?"
    ).get(data.trabajadorId, company.company_key);
    if (!trab) {
      return _err('TRABAJADOR_NOT_FOUND', 'Trabajador no encontrado en esta empresa', { trabajadorId: data.trabajadorId });
    }

    // La fecha de fin no puede ser anterior a la de inicio (comparación ISO yyyy-mm-dd)
    if (String(data.fechaFin).slice(0, 10) < String(data.fechaInicio).slice(0, 10)) {
      return _err('FECHAS_INVALIDAS', 'La fecha de fin debe ser posterior a la fecha de inicio.');
    }

    var id = _newId('va-');
    var now = new Date().toISOString();
    localDb.prepare(
      "INSERT INTO gh_vacaciones (id, trabajador_id, empresa_id, fecha_solicitud, fecha_inicio, fecha_fin, " +
      "  dias_solicitados, dias_pendientes, estado, aprobado_por, fecha_aprobacion, notas, " +
      "  notificar_cliente, cliente_notificado, created_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(
      id, data.trabajadorId, company.company_key,
      data.fechaSolicitud, data.fechaInicio, data.fechaFin,
      data.diasSolicitados, data.diasPendientes || null,
      'solicitada', // toda solicitud nace en solicitada; el estado avanza por gh:cambiar-estado-vacacion
      data.aprobadoPor || null, data.fechaAprobacion || null, data.notas || null,
      data.notificarCliente ? 1 : 0,
      data.clienteNotificado ? 1 : 0,
      now, now
    );
    return _ok({ vacacionId: id });
  } catch (e) {
    console.error('[' + MOD + '][create-vacacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:update-vacacion
 * Whitelist: diasPendientes, estado, aprobadoPor, fechaAprobacion, notas, notificarCliente, clienteNotificado.
 * NO permite cambiar trabajador_id, empresa_id, fechas, dias_solicitados.
 */
function _handlerUpdateVacacion(token, vacacionId, updates) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!vacacionId || typeof vacacionId !== 'string') {
    return _err('INVALID_INPUT', 'vacacionId es requerido');
  }
  if (!updates || typeof updates !== 'object') {
    return _err('INVALID_INPUT', 'updates es requerido (objeto)');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  var fieldMap = {
    diasPendientes: 'dias_pendientes',
    estado: 'estado',
    aprobadoPor: 'aprobado_por',
    fechaAprobacion: 'fecha_aprobacion',
    notas: 'notas',
    notificarCliente: 'notificar_cliente',
    clienteNotificado: 'cliente_notificado'
  };

  try {
    var existing = localDb.prepare('SELECT id, estado FROM gh_vacaciones WHERE id = ?').get(vacacionId);
    if (!existing) return _err('NOT_FOUND', 'Vacación no encontrada');
    if (existing.estado === 'cancelado') {
      return _err('ALREADY_DELETED', 'La vacación está cancelada');
    }

    var sqlParts = [];
    var values = [];
    Object.keys(updates).forEach(function (key) {
      if (fieldMap[key]) {
        var v = updates[key];
        // Normalizar booleans a int (0/1)
        if (key === 'notificarCliente' || key === 'clienteNotificado') {
          v = v ? 1 : 0;
        }
        sqlParts.push(fieldMap[key] + ' = ?');
        values.push(v);
      }
    });

    if (sqlParts.length === 0) {
      return _err('INVALID_INPUT', 'No hay campos válidos para actualizar. Use gh:cambiar-estado-vacacion para estado.');
    }

    sqlParts.push('updated_at = ?');
    values.push(new Date().toISOString());
    values.push(vacacionId);

    var stmtU = localDb.prepare('UPDATE gh_vacaciones SET ' + sqlParts.join(', ') + ' WHERE id = ?');
    stmtU.run.apply(stmtU, values);
    return _ok({ vacacionId: vacacionId });
  } catch (e) {
    console.error('[' + MOD + '][update-vacacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:delete-vacacion
 * Soft delete via estado='cancelado'.
 */
function _handlerDeleteVacacion(token, vacacionId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!vacacionId || typeof vacacionId !== 'string') {
    return _err('INVALID_INPUT', 'vacacionId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var existing = localDb.prepare('SELECT id, estado FROM gh_vacaciones WHERE id = ?').get(vacacionId);
    if (!existing) return _err('NOT_FOUND', 'Vacación no encontrada');
    if (existing.estado === 'cancelado') {
      return _err('ALREADY_DELETED', 'La vacación ya está cancelada');
    }

    var now = new Date().toISOString();
    localDb.prepare(
      "UPDATE gh_vacaciones SET estado = 'cancelado', updated_at = ? WHERE id = ?"
    ).run(now, vacacionId);
    return _ok({ vacacionId: vacacionId, cancelled: true });
  } catch (e) {
    console.error('[' + MOD + '][delete-vacacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:cambiar-estado-vacacion
 * Cambia el estado de una vacación con registro de aprobador.
 * Estados: solicitada | aprobada | rechazada | programada | disfrutada | cancelado.
 */
function _handlerCambiarEstadoVacacion(token, vacacionId, nuevoEstado, aprobadoPor, fechaAprobacion) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!vacacionId || typeof vacacionId !== 'string') {
    return _err('INVALID_INPUT', 'vacacionId es requerido');
  }
  if (!nuevoEstado || typeof nuevoEstado !== 'string') {
    return _err('INVALID_INPUT', 'nuevoEstado es requerido');
  }

  var estadosValidos = ['solicitada', 'aprobada', 'rechazada', 'programada', 'disfrutada', 'cancelado'];
  if (estadosValidos.indexOf(nuevoEstado) === -1) {
    return _err('INVALID_INPUT', 'estado debe ser uno de: ' + estadosValidos.join(', '));
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var existing = localDb.prepare('SELECT id, estado FROM gh_vacaciones WHERE id = ?').get(vacacionId);
    if (!existing) return _err('NOT_FOUND', 'Vacación no encontrada');

    var now = new Date().toISOString();
    var fechaApr = (nuevoEstado === 'aprobada' && !fechaAprobacion) ? now : (fechaAprobacion || null);
    var aprobador = aprobadoPor || null;

    localDb.prepare(
      "UPDATE gh_vacaciones SET estado = ?, aprobado_por = ?, fecha_aprobacion = ?, updated_at = ? WHERE id = ?"
    ).run(nuevoEstado, aprobador, fechaApr, now, vacacionId);
    return _ok({ vacacionId: vacacionId, estado: nuevoEstado });
  } catch (e) {
    console.error('[' + MOD + '][cambiar-estado-vacacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// ========== PERMISOS HANDLERS (Fase 5) ==========

var _TIPOS_PERMISO = ['incapacidad', 'maternidad', 'paternidad', 'luto', 'permiso_personal', 'cita_medica', 'calamidad', 'licencia_no_remunerada'];
var _ESTADOS_PERMISO = ['activo', 'finalizado', 'prorrogado'];

/**
 * gh:list-permisos
 * Filtros: companyName (requerido), tipo (opcional), estado (opcional), trabajadorId (opcional).
 */
function _handlerListPermisos(token, companyName, tipo, estado, trabajadorId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var sql = "SELECT * FROM gh_permisos WHERE empresa_id = ?";
    var params = [company.company_key];
    if (tipo && typeof tipo === 'string') {
      sql += " AND tipo = ?";
      params.push(tipo);
    }
    if (estado && typeof estado === 'string') {
      sql += " AND estado = ?";
      params.push(estado);
    }
    if (trabajadorId && typeof trabajadorId === 'string') {
      sql += " AND trabajador_id = ?";
      params.push(trabajadorId);
    }
    sql += " ORDER BY fecha_inicio DESC, created_at DESC";

    var stmt = localDb.prepare(sql);
    var rows = stmt.all.apply(stmt, params);
    var permisos = rows.map(_rowToPermiso);
    return _ok({
      permisos: permisos,
      company: { id: company.id, companyKey: company.company_key, displayName: company.display_name },
      count: permisos.length
    });
  } catch (e) {
    console.error('[' + MOD + '][list-permisos]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:get-permiso
 */
function _handlerGetPermiso(token, permisoId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!permisoId || typeof permisoId !== 'string') {
    return _err('INVALID_INPUT', 'permisoId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var row = localDb.prepare("SELECT * FROM gh_permisos WHERE id = ?").get(permisoId);
    if (!row) {
      return _err('NOT_FOUND', 'Permiso "' + permisoId + '" no encontrado');
    }
    return _ok({ permiso: _rowToPermiso(row) });
  } catch (e) {
    console.error('[' + MOD + '][get-permiso]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:create-permiso
 * Crea un permiso/incapacidad/etc. Multi-tenant valida trabajador.
 */
function _handlerCreatePermiso(token, companyName, data) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }
  if (!data || typeof data !== 'object') {
    return _err('INVALID_INPUT', 'data es requerido (objeto)');
  }
  if (!data.trabajadorId || typeof data.trabajadorId !== 'string') {
    return _err('INVALID_INPUT', 'trabajadorId es requerido');
  }
  if (!data.tipo || typeof data.tipo !== 'string') {
    return _err('INVALID_INPUT', 'tipo es requerido');
  }
  if (_TIPOS_PERMISO.indexOf(data.tipo) === -1) {
    return _err('INVALID_INPUT', 'tipo debe ser uno de: ' + _TIPOS_PERMISO.join(', '));
  }
  if (!data.fechaInicio || typeof data.fechaInicio !== 'string') {
    return _err('INVALID_INPUT', 'fechaInicio es requerido (ISO 8601)');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var trab = localDb.prepare(
      "SELECT id FROM base_personal WHERE id = ? AND empresa_id = ?"
    ).get(data.trabajadorId, company.company_key);
    if (!trab) {
      return _err('TRABAJADOR_NOT_FOUND', 'Trabajador no encontrado en esta empresa', { trabajadorId: data.trabajadorId });
    }

    var id = _newId('pe-');
    var now = new Date().toISOString();
    localDb.prepare(
      "INSERT INTO gh_permisos (id, trabajador_id, empresa_id, tipo, fecha_inicio, fecha_fin, " +
      "  dias, estado, motivo, soporte_url, prorroga, notas, created_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(
      id, data.trabajadorId, company.company_key,
      data.tipo, data.fechaInicio, data.fechaFin || null,
      data.dias || null, data.estado || 'activo',
      data.motivo || null, data.soporteUrl || null,
      data.prorroga ? 1 : 0, data.notas || null,
      now, now
    );
    return _ok({ permisoId: id });
  } catch (e) {
    console.error('[' + MOD + '][create-permiso]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:update-permiso
 * Whitelist: fechaFin, dias, estado, motivo, soporteUrl, prorroga, notas.
 */
function _handlerUpdatePermiso(token, permisoId, updates) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!permisoId || typeof permisoId !== 'string') {
    return _err('INVALID_INPUT', 'permisoId es requerido');
  }
  if (!updates || typeof updates !== 'object') {
    return _err('INVALID_INPUT', 'updates es requerido (objeto)');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  var fieldMap = {
    fechaFin: 'fecha_fin',
    dias: 'dias',
    estado: 'estado',
    motivo: 'motivo',
    soporteUrl: 'soporte_url',
    prorroga: 'prorroga',
    notas: 'notas'
  };

  try {
    var existing = localDb.prepare('SELECT id FROM gh_permisos WHERE id = ?').get(permisoId);
    if (!existing) return _err('NOT_FOUND', 'Permiso no encontrado');

    if (updates.estado && _ESTADOS_PERMISO.indexOf(updates.estado) === -1) {
      return _err('INVALID_INPUT', 'estado debe ser uno de: ' + _ESTADOS_PERMISO.join(', '));
    }

    var sqlParts = [];
    var values = [];
    Object.keys(updates).forEach(function (key) {
      if (fieldMap[key]) {
        var v = updates[key];
        if (key === 'prorroga') v = v ? 1 : 0;
        sqlParts.push(fieldMap[key] + ' = ?');
        values.push(v);
      }
    });

    if (sqlParts.length === 0) {
      return _err('INVALID_INPUT', 'No hay campos válidos para actualizar. Use gh:finalizar-permiso para terminar.');
    }

    sqlParts.push('updated_at = ?');
    values.push(new Date().toISOString());
    values.push(permisoId);

    var stmtU = localDb.prepare('UPDATE gh_permisos SET ' + sqlParts.join(', ') + ' WHERE id = ?');
    stmtU.run.apply(stmtU, values);
    return _ok({ permisoId: permisoId });
  } catch (e) {
    console.error('[' + MOD + '][update-permiso]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:finalizar-permiso
 * Marca el permiso como finalizado y setea fecha_fin.
 */
function _handlerFinalizarPermiso(token, permisoId, fechaFin) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!permisoId || typeof permisoId !== 'string') {
    return _err('INVALID_INPUT', 'permisoId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var existing = localDb.prepare('SELECT id, estado FROM gh_permisos WHERE id = ?').get(permisoId);
    if (!existing) return _err('NOT_FOUND', 'Permiso no encontrado');
    if (existing.estado === 'finalizado') {
      return _err('ALREADY_FINALIZED', 'El permiso ya está finalizado');
    }

    var now = new Date().toISOString();
    var fechaFinal = (fechaFin && typeof fechaFin === 'string') ? fechaFin : now;

    localDb.prepare(
      "UPDATE gh_permisos SET estado = 'finalizado', fecha_fin = ?, updated_at = ? WHERE id = ?"
    ).run(fechaFinal, now, permisoId);
    return _ok({ permisoId: permisoId, estado: 'finalizado', fechaFin: fechaFinal });
  } catch (e) {
    console.error('[' + MOD + '][finalizar-permiso]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// ========== DOCUMENTOS HANDLERS (Fase 5) ==========

var _TIPOS_DOCUMENTO = ['autorizacion_datos', 'autorizacion_hojas_vida', 'actualizacion_datos', 'induccion', 'contrato', 'carta_examenes', 'carta_cuenta_bancaria'];
var _ESTADOS_DOCUMENTO = ['pendiente', 'esperando_firma', 'firmado', 'rechazado', 'expirado', 'anulado'];

/**
 * gh:list-documentos
 * Filtros: companyName, tipo, estado, trabajadorId.
 */
function _handlerListDocumentos(token, companyName, tipo, estado, trabajadorId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    // 📦102.2.E · Lazy migration: columna id_solicitud_firma para relacionar
    // gh_documentos.id con firma-service (id devuelto por POST /sign-requests).
    // Idempotente: falla silenciosamente si la columna ya existe.
    try { localDb.exec("ALTER TABLE gh_documentos ADD COLUMN id_solicitud_firma TEXT;"); } catch (e) { /* ya existe */ }
    try { localDb.exec("CREATE INDEX IF NOT EXISTS idx_gh_documentos_id_solicitud_firma ON gh_documentos(id_solicitud_firma);"); } catch (e) { /* ya existe */ }

    var sql = "SELECT * FROM gh_documentos WHERE empresa_id = ?";
    var params = [company.company_key];
    if (tipo && typeof tipo === 'string') {
      sql += " AND tipo = ?";
      params.push(tipo);
    }
    if (estado && typeof estado === 'string') {
      sql += " AND estado = ?";
      params.push(estado);
    }
    if (trabajadorId && typeof trabajadorId === 'string') {
      sql += " AND trabajador_id = ?";
      params.push(trabajadorId);
    }
    sql += " ORDER BY created_at DESC";

    var stmt = localDb.prepare(sql);
    var rows = stmt.all.apply(stmt, params);
    var documentos = rows.map(_rowToDocumento);
    return _ok({
      documentos: documentos,
      company: { id: company.id, companyKey: company.company_key, displayName: company.display_name },
      count: documentos.length
    });
  } catch (e) {
    console.error('[' + MOD + '][list-documentos]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:get-documento
 */
function _handlerGetDocumento(token, documentoId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!documentoId || typeof documentoId !== 'string') {
    return _err('INVALID_INPUT', 'documentoId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var row = localDb.prepare("SELECT * FROM gh_documentos WHERE id = ?").get(documentoId);
    if (!row) {
      return _err('NOT_FOUND', 'Documento "' + documentoId + '" no encontrado');
    }
    return _ok({ documento: _rowToDocumento(row) });
  } catch (e) {
    console.error('[' + MOD + '][get-documento]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * I-103.A1.6 · Acceso read-only a firma-service/data/firma.sqlite.
 * Devuelve una conexión singleton en modo readonly. Si la BD no existe
 * (firma-service no corriendo o instalado en otra ruta), retorna
 * { ok: false, code: 'FIRMA_DB_UNAVAILABLE', message: ... }.
 *
 * Ruta: <app.getAppPath()>/firma-service/data/firma.sqlite
 *
 * NO modifica firma-service. Solo abre la BD en modo read-only para
 * resolver el correo_verificacion del consentimiento. Patrón singleton
 * lazy: la primera llamada abre la BD, las siguientes reusan.
 */
function _getFirmaDb() {
  if (_firmaDb) {
    try {
      // sanity check: si la BD se cerró externamente, mejor reabrir
      _firmaDb.prepare('SELECT 1').get();
      return { ok: true, db: _firmaDb };
    } catch (e) {
      _firmaDb = null;
    }
  }
  if (!_app || !_path) {
    return { ok: false, code: 'NOT_INITIALIZED', message: 'app/path no disponibles' };
  }
  var dbPath = _path.join(_app.getAppPath(), 'firma-service', 'data', 'firma.sqlite');
  var fs = require('fs');
  if (!fs.existsSync(dbPath)) {
    return { ok: false, code: 'FIRMA_DB_UNAVAILABLE', message: 'BD de firma-service no encontrada en ' + dbPath };
  }
  try {
    var Database = require('better-sqlite3');
    _firmaDb = new Database(dbPath, { readonly: true, fileMustExist: true });
    return { ok: true, db: _firmaDb };
  } catch (e) {
    return { ok: false, code: 'FIRMA_DB_OPEN_FAILED', message: 'No se pudo abrir la BD de firma-service: ' + e.message };
  }
}

/**
 * I-103.A1.6 · Resuelve idEmpresa de secrets.enc para una empresa K+AIR.
 * NO toca firma-bridge.js. Lee directamente userData/secrets.enc con safeStorage
 * (misma fuente que firma-bridge) y retorna solo el idEmpresa (dato no secreto).
 * Si no encuentra la empresa en secrets.enc, retorna { ok: false, code: 'NO_ID_EMPRESA' }.
 *
 * Esto es necesario porque la BD de firma-service guarda id_empresa (NIT), pero
 * el bridge de GH solo conoce companyName/companyKey. La traducción requiere
 * leer el registro per-empresa de secrets.enc.
 */
function _resolveIdEmpresaFromSecrets(companyName) {
  if (!_app || !_path) {
    return { ok: false, code: 'NOT_INITIALIZED', message: 'app/path no disponibles' };
  }
  var safeStorage = _app.safeStorage || (_app.getSafeStorage && _app.getSafeStorage());
  // Si _app es electron.app, safeStorage viene de require('electron')
  if (!safeStorage) {
    try {
      safeStorage = require('electron').safeStorage;
    } catch (e) {
      return { ok: false, code: 'NO_SAFE_STORAGE', message: 'safeStorage no disponible: ' + e.message };
    }
  }
  if (!safeStorage || !safeStorage.isEncryptionAvailable || !safeStorage.isEncryptionAvailable()) {
    return { ok: false, code: 'NO_SAFE_STORAGE', message: 'safeStorage no disponible en este OS' };
  }
  var fs = require('fs');
  var secretsPath = _path.join(_app.getPath('userData'), 'secrets.enc');
  if (!fs.existsSync(secretsPath)) {
    return { ok: false, code: 'SECRETS_NOT_FOUND', message: 'secrets.enc no existe en ' + secretsPath };
  }
  var raw;
  try {
    var buf = fs.readFileSync(secretsPath);
    var json = safeStorage.decryptString(buf);
    raw = JSON.parse(json);
  } catch (e) {
    return { ok: false, code: 'SECRETS_DECRYPT_FAILED', message: 'Error descifrando secrets.enc: ' + e.message };
  }
  if (!raw || !raw.empresas || typeof raw.empresas !== 'object') {
    return { ok: false, code: 'SECRETS_EMPTY', message: 'secrets.enc sin bloque empresas' };
  }
  // Match exacto primero, luego case-insensitive
  if (raw.empresas[companyName] && raw.empresas[companyName].idEmpresa) {
    return { ok: true, idEmpresa: String(raw.empresas[companyName].idEmpresa) };
  }
  var target = String(companyName || '').toLowerCase().trim();
  var keys = Object.keys(raw.empresas);
  for (var i = 0; i < keys.length; i++) {
    if (String(keys[i]).toLowerCase().trim() === target) {
      var entry = raw.empresas[keys[i]];
      if (entry && entry.idEmpresa) {
        return { ok: true, idEmpresa: String(entry.idEmpresa) };
      }
    }
  }
  return { ok: false, code: 'NO_ID_EMPRESA', message: 'Empresa "' + companyName + '" no tiene idEmpresa configurado en secrets.enc' };
}

/**
 * gh:get-consentimiento
 * I-103.A1.6 · Consulta MÍNIMA de un consentimiento de firma por ID.
 *
 * Retorna solo los campos necesarios para el flujo "Enviar correo" del
 * módulo Firma electrónica: id, correo_verificacion, estado.
 *
 * Valida que el consentimiento pertenezca a la empresa solicitada
 * comparando gh_consentimientos_firma.id_empresa (NIT) contra el
 * idEmpresa resuelto de secrets.enc.
 * No expone correo_hash, otp_hash ni otp_sal.
 *
 * NOTA: gh_consentimientos_firma vive en firma-service/data/firma.sqlite
 * (BD separada de kair.db). Se abre read-only via _getFirmaDb().
 *
 * @param {string} token         - token de sesión
 * @param {number} consentId    - ID del consentimiento (INTEGER PK en gh_consentimientos_firma)
 * @param {string} companyName  - nombre (display_name o company_key) de la empresa
 */
function _handlerGetConsentimiento(token, consentId, companyName) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!consentId || (typeof consentId !== 'number' && typeof consentId !== 'string')) {
    return _err('INVALID_INPUT', 'consentId es requerido');
  }
  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var idEmpRes = _resolveIdEmpresaFromSecrets(companyName);
  if (!idEmpRes.ok) {
    return _err(idEmpRes.code, idEmpRes.message);
  }
  var idEmpresa = idEmpRes.idEmpresa;

  var firmaDbRes = _getFirmaDb();
  if (!firmaDbRes.ok) {
    return _err(firmaDbRes.code, firmaDbRes.message);
  }
  var firmaDb = firmaDbRes.db;

  try {
    // Solo exponemos campos mínimos: no se retornan hashes, salts ni OTPs.
    // Scope multi-empresa: comparamos id_empresa de la BD (NIT) contra
    // el idEmpresa resuelto de secrets.enc (mismo NIT, NO contra company_key
    // porque company_key en kair.companies es "Tempoactiva" mientras que
    // firma-service guarda el NIT como id_empresa).
    var row = firmaDb.prepare(
      "SELECT id, id_empresa, estado, correo_verificacion " +
      "FROM gh_consentimientos_firma WHERE id = ? LIMIT 1"
    ).get(Number(consentId));

    if (!row) {
      return _err('NOT_FOUND', 'Consentimiento #' + consentId + ' no encontrado');
    }
    if (String(row.id_empresa) !== idEmpresa) {
      return _err('NOT_FOUND', 'Consentimiento #' + consentId + ' no pertenece a la empresa "' + companyName + '"');
    }
    return _ok({
      consentimiento: {
        id: row.id,
        correo_verificacion: row.correo_verificacion,
        estado: row.estado
      }
    });
  } catch (e) {
    console.error('[' + MOD + '][get-consentimiento]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:get-sign-request
 * I-103.A1.6 · Consulta de un sign request de firma por id_solicitud.
 *
 * Retorna los datos que el modal de expediente necesita. El SELECT trae
 * TODOS los campos útiles desde la BD local (READ-ONLY); firma-service
 * NO expone metadata ni link en GET /sign-requests/:id (omisión deliberada).
 *
 * Campos retornados (todos desde gh_firmas_electronicas local):
 *   - Identidad: id_solicitud, id_empresa, id_trabajador, id_documento
 *   - Estado: estado, tipo_firma, consent_id, agreement_version
 *   - Fechas del flujo: fecha_creacion, fecha_expiracion, fecha_apertura,
 *     fecha_otp_enviado, fecha_otp_verificado, fecha_documento_visto,
 *     fecha_manifestacion, fecha_firma
 *   - Correo: correo_verificacion (columna autoritativa, fallback a metadata.correo)
 *   - Artefactos: id_constancia, pdf_firmado_path, constancia_path,
 *     document_hash_firmado
 *   - fecha_envio: del último evento INVITE_SENT en gh_firma_eventos
 *
 * NO retorna url_publica / qr_payload. Para construir el link se requiere
 * descifrar metadata._server_metadata.token_encrypted, lo cual solo puede
 * hacer firma-service (posee la clave). El endpoint /sign-requests/:id/link
 * hace ese trabajo — el frontend puede llamarlo en paralelo si necesita el
 * link. Para estados terminales (SIGNED, DUAL_FIRMADO, etc.) el link NO
 * está disponible de todos modos (410 GONE), así que el "—" es correcto.
 *
 * Valida scope multi-empresa: gh_firmas_electronicas.id_empresa debe coincidir
 * con el idEmpresa resuelto de secrets.enc.
 *
 * @param {string} token         - token de sesión
 * @param {string} idSolicitud   - id_solicitud (formato SIGN-YYYY-NNNNNN)
 * @param {string} companyName   - nombre (display_name o company_key) de la empresa
 */
function _handlerGetSignRequest(token, idSolicitud, companyName) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!idSolicitud || typeof idSolicitud !== 'string') {
    return _err('INVALID_INPUT', 'idSolicitud es requerido (formato SIGN-YYYY-NNNNNN)');
  }
  // Validación de formato ligera (no exhaustiva; firma-service valida la real)
  if (!/^SIGN-\d{4}-\d{6}$/.test(idSolicitud)) {
    return _err('INVALID_INPUT', 'idSolicitud debe tener formato SIGN-YYYY-NNNNNN');
  }
  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var idEmpRes = _resolveIdEmpresaFromSecrets(companyName);
  if (!idEmpRes.ok) {
    return _err(idEmpRes.code, idEmpRes.message);
  }
  var idEmpresa = idEmpRes.idEmpresa;

  var firmaDbRes = _getFirmaDb();
  if (!firmaDbRes.ok) {
    return _err(firmaDbRes.code, firmaDbRes.message);
  }
  var firmaDb = firmaDbRes.db;

  try {
    // 1) Datos del sign request desde gh_firmas_electronicas.
    //    El SELECT trae 23 columnas para que el modal de detalle tenga
    //    TODO lo necesario (tipo_firma, consent_id, agreement_version,
    //    fecha_firma, id_constancia, fechas del flujo, hashes, etc.).
    var sr = firmaDb.prepare(
      "SELECT id, id_solicitud, id_empresa, id_trabajador, id_documento, " +
      "tipo_firma, estado, metadata, " +
      "consent_id, agreement_version, " +
      "fecha_creacion, fecha_expiracion, fecha_apertura, " +
      "fecha_otp_enviado, fecha_otp_verificado, fecha_documento_visto, " +
      "fecha_manifestacion, fecha_firma, " +
      "correo_verificacion, " +
      "id_constancia, pdf_firmado_path, constancia_path, " +
      "document_hash_firmado " +
      "FROM gh_firmas_electronicas WHERE id_solicitud = ? LIMIT 1"
    ).get(idSolicitud);

    if (!sr) {
      return _err('NOT_FOUND', 'Sign request "' + idSolicitud + '" no encontrado');
    }
    if (String(sr.id_empresa) !== idEmpresa) {
      return _err('NOT_FOUND', 'Sign request "' + idSolicitud + '" no pertenece a la empresa "' + companyName + '"');
    }

    // 2) correo_verificacion: columna autoritativa, fallback a metadata.correo.
    //    La columna existe desde schema 001; el parseo de metadata se mantiene
    //    por compatibilidad con filas legacy donde la columna está NULL.
    var correoVerificacion = sr.correo_verificacion || null;
    if (!correoVerificacion && sr.metadata) {
      try {
        var md = JSON.parse(sr.metadata);
        if (md && typeof md.correo === 'string') {
          correoVerificacion = md.correo;
        }
      } catch (_) {
        // metadata corrupto; continuamos sin correo (no es fatal)
      }
    }

    // 3) Último evento INVITE_SENT desde gh_firma_eventos (para fecha_envio)
    var lastInvite = firmaDb.prepare(
      "SELECT fecha_hora, metadata FROM gh_firma_eventos " +
      "WHERE firma_id = ? AND evento = 'INVITE_SENT' " +
      "ORDER BY fecha_hora DESC LIMIT 1"
    ).get(sr.id);

    var fechaEnvio = null;
    if (lastInvite) {
      fechaEnvio = lastInvite.fecha_hora;
    }

    return _ok({
      signRequest: {
        // Identidad
        id_solicitud: sr.id_solicitud,
        id_empresa: sr.id_empresa,
        id_trabajador: sr.id_trabajador,
        id_documento: sr.id_documento,
        // Estado y tipo
        estado: sr.estado,
        tipo_firma: sr.tipo_firma,
        // Trazabilidad legal
        consent_id: sr.consent_id,
        agreement_version: sr.agreement_version,
        // Fechas del flujo
        fecha_creacion: sr.fecha_creacion,
        fecha_expiracion: sr.fecha_expiracion,
        fecha_apertura: sr.fecha_apertura,
        fecha_otp_enviado: sr.fecha_otp_enviado,
        fecha_otp_verificado: sr.fecha_otp_verificado,
        fecha_documento_visto: sr.fecha_documento_visto,
        fecha_manifestacion: sr.fecha_manifestacion,
        fecha_firma: sr.fecha_firma,
        fecha_envio: fechaEnvio,
        // Contacto
        correo_verificacion: correoVerificacion,
        // Artefactos persistidos
        id_constancia: sr.id_constancia,
        pdf_firmado_path: sr.pdf_firmado_path,
        constancia_path: sr.constancia_path,
        document_hash_firmado: sr.document_hash_firmado,
        // Link público: null por diseño (ver docstring del handler).
        // Para construirlo se necesita descifrar el token con la clave del
        // servidor — eso vive solo en firma-service. El frontend puede llamar
        // en paralelo al endpoint /sign-requests/:id/link si lo requiere.
        url_publica: null,
        qr_payload: null
      }
    });
  } catch (e) {
    console.error('[' + MOD + '][get-sign-request]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:create-documento
 * Crea un documento. estado default 'pendiente'. version default 1.
 */
function _handlerCreateDocumento(token, companyName, data) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }
  if (!data || typeof data !== 'object') {
    return _err('INVALID_INPUT', 'data es requerido (objeto)');
  }
  if (!data.trabajadorId || typeof data.trabajadorId !== 'string') {
    return _err('INVALID_INPUT', 'trabajadorId es requerido');
  }
  if (!data.tipo || typeof data.tipo !== 'string') {
    return _err('INVALID_INPUT', 'tipo es requerido');
  }
  if (_TIPOS_DOCUMENTO.indexOf(data.tipo) === -1) {
    return _err('INVALID_INPUT', 'tipo debe ser uno de: ' + _TIPOS_DOCUMENTO.join(', '));
  }
  if (!data.titulo || typeof data.titulo !== 'string') {
    return _err('INVALID_INPUT', 'titulo es requerido');
  }
  if (!data.contenido || typeof data.contenido !== 'string') {
    return _err('INVALID_INPUT', 'contenido es requerido (JSON string)');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var trab = localDb.prepare(
      "SELECT id FROM base_personal WHERE id = ? AND empresa_id = ?"
    ).get(data.trabajadorId, company.company_key);
    if (!trab) {
      return _err('TRABAJADOR_NOT_FOUND', 'Trabajador no encontrado en esta empresa', { trabajadorId: data.trabajadorId });
    }

    var id = _newId('do-');
    var now = new Date().toISOString();
    // 📦764 · Si viene templateId, copiamos el archivo del template a una
    // nueva ubicación para el documento generado. Así el template queda
    // intacto y el user puede tener múltiples documentos del mismo template.
    var rutaArchivo = data.rutaArchivo || null;
    var nombreArchivo = data.nombreArchivo || null;
    if (data.templateId && !rutaArchivo) {
      var fs2 = registerGestionHumanaHandlers._fs;
      var path2 = registerGestionHumanaHandlers._path;
      if (fs2 && path2) {
        try {
          var tplRow = localDb.prepare('SELECT * FROM gh_templates WHERE id = ?').get(data.templateId);
          if (tplRow && tplRow.ruta_archivo && fs2.existsSync(tplRow.ruta_archivo)) {
            var srcPath = tplRow.ruta_archivo;
            var ext = path2.extname(srcPath) || '.docx';
            var app = registerGestionHumanaHandlers._app;
            var baseDir = app ? app.getPath('userData') : require('os').tmpdir();
            var docDir = path2.join(baseDir, 'gh-docs', company.company_key);
            if (!fs2.existsSync(docDir)) fs2.mkdirSync(docDir, { recursive: true });
            var destPath = path2.join(docDir, id + ext);
            fs2.copyFileSync(srcPath, destPath);
            rutaArchivo = destPath;
            nombreArchivo = tplRow.nombre_archivo;
            // 📦GPE · Copia PRISTINA de la plantilla. El motor que aplica
            // los datos editados parte SIEMPRE de ella: si partiera del archivo
            // ya renderizado, cada guardado volveria a poner los valores encima.
            try {
              var rutaPlantillaGPE = path2.join(docDir, id + '-plantilla' + ext);
              fs2.copyFileSync(srcPath, rutaPlantillaGPE);
            } catch (eGPE0) {
              console.warn('[' + MOD + '][create-documento][plantilla-pristina]', eGPE0.message);
            }
            console.log('[' + MOD + '] Template ' + data.templateId + ' copiado a ' + destPath);
          } else {
            console.warn('[' + MOD + '] Template ' + data.templateId + ' no encontrado o sin archivo');
          }
        } catch (e) {
          console.error('[' + MOD + '][copy-template]', e.message);
          // No fatal: el documento se crea igual sin archivo adjunto
        }
      }
    }
    localDb.prepare(
      "INSERT INTO gh_documentos (id, trabajador_id, empresa_id, tipo, titulo, contenido, " +
      "  estado, fecha_firma, version, ruta_archivo, nombre_archivo, " +
      "  created_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(
      id, data.trabajadorId, company.company_key,
      data.tipo, data.titulo, data.contenido,
      data.estado || 'pendiente',
      data.fechaFirma || null, data.version || 1,
      rutaArchivo, nombreArchivo,
      now, now
    );
    return _ok({ documentoId: id, rutaArchivo: rutaArchivo, nombreArchivo: nombreArchivo });
  } catch (e) {
    console.error('[' + MOD + '][create-documento]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * 📦GPE · Aplica los datos editados al archivo del documento.
 *
 * El motor (gh-render-plantilla) ubica la etiqueta en la capa de texto del PDF
 * y escribe el valor al lado, y DESPUES vuelve a leer el PDF resultante para
 * comprobar que el valor quedo dentro. Lo que no se pudo aplicar se reporta:
 * un dato que no llego al documento es un dato que hay que saber.
 *
 * Si algo falla, la EDICION ya quedo guardada igual: el error se devuelve en
 * `render` y el guardado no se pierde.
 */
async function _aplicarDatosAlDocumento(localDb, documentoId, contenido) {
  var render = require('./gh-render-plantilla');
  var fs3 = registerGestionHumanaHandlers._fs;
  var path3 = registerGestionHumanaHandlers._path;
  var vacio = { ok: false, aplicados: [], faltantes: [], sinVerificar: [], mensaje: '' };
  if (!fs3 || !path3) { vacio.mensaje = 'fs/path no disponibles'; return vacio; }

  var row = localDb.prepare(
    'SELECT id, empresa_id, tipo, ruta_archivo, nombre_archivo FROM gh_documentos WHERE id = ?'
  ).get(documentoId);
  if (!row) { vacio.mensaje = 'Documento no encontrado'; return vacio; }
  if (!row.ruta_archivo || !fs3.existsSync(row.ruta_archivo)) {
    vacio.mensaje = 'El documento no tiene archivo generado';
    return vacio;
  }

  var datos;
  try { datos = JSON.parse(contenido); } catch (e) {
    vacio.mensaje = 'El contenido del documento no es JSON valido';
    return vacio;
  }
  var de = datos.datosEditados;
  if (!de || (!de.valores && !de.reemplazos)) {
    return { ok: true, aplicados: [], faltantes: [], sinVerificar: [], mensaje: 'No hay datos editados que aplicar.' };
  }

  // La base es la plantilla ORIGINAL: la copia pristine del documento, o, si
  // el documento es anterior a esta version, la plantilla de la que salio.
  var dir3 = path3.dirname(row.ruta_archivo);
  var ext3 = path3.extname(row.ruta_archivo) || '.pdf';
  var base3 = path3.join(dir3, row.id + '-plantilla' + ext3);
  if (!fs3.existsSync(base3)) {
    var tpls = localDb.prepare(
      'SELECT ruta_archivo, nombre_archivo FROM gh_templates WHERE empresa_id = ? AND tipo_documento = ? AND activo = 1'
    ).all(row.empresa_id, row.tipo);
    var baseNombre = path3.basename(row.ruta_archivo);
    for (var ti = 0; ti < tpls.length; ti++) {
      var nombreTpl = tpls[ti].nombre_archivo || path3.basename(tpls[ti].ruta_archivo || '');
      if (nombreTpl && (nombreTpl === baseNombre || tpls[ti].ruta_archivo === base3)) {
        if (tpls[ti].ruta_archivo && fs3.existsSync(tpls[ti].ruta_archivo)) {
          base3 = tpls[ti].ruta_archivo;
          break;
        }
      }
    }
  }
  if (!fs3.existsSync(base3)) {
    vacio.mensaje = 'No se encontro la plantilla original del documento';
    return vacio;
  }

  var res = await render.aplicarDatos({
    bytesPlantilla: fs3.readFileSync(base3),
    tipoDocumento: row.tipo,
    datosEditados: de
  });
  if (!res.ok) return res;
  fs3.writeFileSync(row.ruta_archivo, res.bytes);
  return res;
}

/**
 * gh:update-documento
 * Whitelist: titulo, contenido, estado, fechaFirma, version.
 * NO permite cambiar tipo ni trabajador_id.
 * (firmaId eliminado en LEGACY-SIGN-REMOVE — el estado 'firmado' lo setea
 *  firma-service vía I-105 al recibir SIGN_COMMITTED.)
 */
async function _handlerUpdateDocumento(token, documentoId, updates) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!documentoId || typeof documentoId !== 'string') {
    return _err('INVALID_INPUT', 'documentoId es requerido');
  }
  if (!updates || typeof updates !== 'object') {
    return _err('INVALID_INPUT', 'updates es requerido (objeto)');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  var fieldMap = {
    titulo: 'titulo',
    contenido: 'contenido',
    estado: 'estado',
    fechaFirma: 'fecha_firma',
    version: 'version',
    // 📦102.2.E · id de la solicitud de firma (firm-service POST /sign-requests).
    // Se setea en I-102.2.D al crear la sign request. No se permite cambiar
    // una vez que el documento está firmado.
    idSolicitudFirma: 'id_solicitud_firma'
  };

  try {
    var existing = localDb.prepare('SELECT id, estado FROM gh_documentos WHERE id = ?').get(documentoId);
    if (!existing) return _err('NOT_FOUND', 'Documento no encontrado');
    if (existing.estado === 'anulado') {
      return _err('ALREADY_DELETED', 'El documento está anulado');
    }

    if (updates.estado && _ESTADOS_DOCUMENTO.indexOf(updates.estado) === -1) {
      return _err('INVALID_INPUT', 'estado debe ser uno de: ' + _ESTADOS_DOCUMENTO.join(', '));
    }

    var sqlParts = [];
    var values = [];
    Object.keys(updates).forEach(function (key) {
      if (fieldMap[key]) {
        sqlParts.push(fieldMap[key] + ' = ?');
        values.push(updates[key]);
      }
    });

    if (sqlParts.length === 0) {
      return _err('INVALID_INPUT', 'No hay campos válidos para actualizar');
    }

    sqlParts.push('updated_at = ?');
    values.push(new Date().toISOString());
    values.push(documentoId);

    var stmtU = localDb.prepare('UPDATE gh_documentos SET ' + sqlParts.join(', ') + ' WHERE id = ?');
    stmtU.run.apply(stmtU, values);

    // 📦GPE · Aplicar los datos editados al archivo del documento. La
    // edicion YA quedo guardada: si el render falla, se reporta y no se pierde.
    var renderGPE = null;
    if (updates.contenido && typeof updates.contenido === 'string') {
      try {
        renderGPE = await _aplicarDatosAlDocumento(localDb, documentoId, updates.contenido);
      } catch (eGPE) {
        console.error('[' + MOD + '][update-documento][render]', eGPE.message);
        renderGPE = { ok: false, aplicados: [], faltantes: [], sinVerificar: [], mensaje: 'No se pudieron aplicar los datos al archivo: ' + eGPE.message };
      }
    }
    return _ok({ documentoId: documentoId, render: renderGPE });
  } catch (e) {
    console.error('[' + MOD + '][update-documento]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:delete-documento
 * Soft delete via estado='anulado'.
 */
function _handlerDeleteDocumento(token, documentoId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!documentoId || typeof documentoId !== 'string') {
    return _err('INVALID_INPUT', 'documentoId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var existing = localDb.prepare('SELECT id, estado FROM gh_documentos WHERE id = ?').get(documentoId);
    if (!existing) return _err('NOT_FOUND', 'Documento no encontrado');
    if (existing.estado === 'anulado') {
      return _err('ALREADY_DELETED', 'El documento ya está anulado');
    }

    var now = new Date().toISOString();
    localDb.prepare(
      "UPDATE gh_documentos SET estado = 'anulado', updated_at = ? WHERE id = ?"
    ).run(now, documentoId);
    return _ok({ documentoId: documentoId, cancelled: true });
  } catch (e) {
    console.error('[' + MOD + '][delete-documento]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * SECCIÓN ELIMINADA EN LEGACY-SIGN-REMOVE (2026-08-20):
 *   - _handlerFirmarDocumento  (gh:firmar-documento)
 *   - _handlerListFirmas       (gh:list-firmas)
 *   - _handlerCreateFirma      (gh:create-firma)
 *   - _rowToFirma
 * La firma canvas operativa interna (base64 PNG) ya no se usa. La firma
 * jurídica es únicamente electrónica, vía firma-service (I-101+).
 * Las funciones de UPDATE del estado 'firmado' las dispara firma-service
 * al recibir el evento SIGN_COMMITTED (ver I-105).
 */

// ========== ANUNCIOS HANDLERS (Fase 5) ==========

var _TIPOS_ANUNCIO = ['info', 'urgente', 'mantenimiento', 'evento'];
var _DIRIGIDO_A = ['todos', 'sede', 'cargo', 'trabajador'];

/**
 * gh:list-anuncios
 * Filtros: companyName, tipo, activo.
 */
function _handlerListAnuncios(token, companyName, tipo, activo) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var sql = "SELECT * FROM gh_anuncios WHERE empresa_id = ?";
    var params = [company.company_key];
    if (tipo && typeof tipo === 'string') {
      sql += " AND tipo = ?";
      params.push(tipo);
    }
    if (typeof activo === 'boolean' || activo === 0 || activo === 1) {
      sql += " AND activo = ?";
      params.push(activo ? 1 : 0);
    }
    sql += " ORDER BY fecha_publicacion DESC, created_at DESC";

    var stmt = localDb.prepare(sql);
    var rows = stmt.all.apply(stmt, params);
    var anuncios = rows.map(_rowToAnuncio);
    return _ok({
      anuncios: anuncios,
      company: { id: company.id, companyKey: company.company_key, displayName: company.display_name },
      count: anuncios.length
    });
  } catch (e) {
    console.error('[' + MOD + '][list-anuncios]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:get-anuncio
 */
function _handlerGetAnuncio(token, anuncioId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!anuncioId || typeof anuncioId !== 'string') {
    return _err('INVALID_INPUT', 'anuncioId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var row = localDb.prepare("SELECT * FROM gh_anuncios WHERE id = ?").get(anuncioId);
    if (!row) {
      return _err('NOT_FOUND', 'Anuncio "' + anuncioId + '" no encontrado');
    }
    return _ok({ anuncio: _rowToAnuncio(row) });
  } catch (e) {
    console.error('[' + MOD + '][get-anuncio]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:create-anuncio
 * Crea un anuncio. activo default 1, tipo default 'info', dirigido_a default 'todos'.
 */
function _handlerCreateAnuncio(token, companyName, data) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }
  if (!data || typeof data !== 'object') {
    return _err('INVALID_INPUT', 'data es requerido (objeto)');
  }
  if (!data.titulo || typeof data.titulo !== 'string') {
    return _err('INVALID_INPUT', 'titulo es requerido');
  }
  if (!data.contenido || typeof data.contenido !== 'string') {
    return _err('INVALID_INPUT', 'contenido es requerido');
  }
  if (!data.fechaPublicacion || typeof data.fechaPublicacion !== 'string') {
    return _err('INVALID_INPUT', 'fechaPublicacion es requerido (ISO 8601)');
  }
  if (!data.publicadoPor || typeof data.publicadoPor !== 'string') {
    return _err('INVALID_INPUT', 'publicadoPor es requerido');
  }

  if (data.tipo && _TIPOS_ANUNCIO.indexOf(data.tipo) === -1) {
    return _err('INVALID_INPUT', 'tipo debe ser uno de: ' + _TIPOS_ANUNCIO.join(', '));
  }
  if (data.dirigidoA && _DIRIGIDO_A.indexOf(data.dirigidoA) === -1) {
    return _err('INVALID_INPUT', 'dirigidoA debe ser uno de: ' + _DIRIGIDO_A.join(', '));
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var id = _newId('an-');
    var now = new Date().toISOString();
    localDb.prepare(
      "INSERT INTO gh_anuncios (id, empresa_id, titulo, contenido, tipo, dirigido_a, " +
      "  sede_id, cargo_filtro, fecha_publicacion, fecha_expiracion, publicado_por, activo, " +
      "  created_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(
      id, company.company_key,
      data.titulo, data.contenido,
      data.tipo || 'info', data.dirigidoA || 'todos',
      data.sedeId || null, data.cargoFiltro || null,
      data.fechaPublicacion, data.fechaExpiracion || null,
      data.publicadoPor, 1, now, now
    );
    return _ok({ anuncioId: id });
  } catch (e) {
    console.error('[' + MOD + '][create-anuncio]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:update-anuncio
 * Whitelist: titulo, contenido, tipo, dirigidoA, sedeId, cargoFiltro, fechaExpiracion, activo.
 */
function _handlerUpdateAnuncio(token, anuncioId, updates) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!anuncioId || typeof anuncioId !== 'string') {
    return _err('INVALID_INPUT', 'anuncioId es requerido');
  }
  if (!updates || typeof updates !== 'object') {
    return _err('INVALID_INPUT', 'updates es requerido (objeto)');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  var fieldMap = {
    titulo: 'titulo',
    contenido: 'contenido',
    tipo: 'tipo',
    dirigidoA: 'dirigido_a',
    sedeId: 'sede_id',
    cargoFiltro: 'cargo_filtro',
    fechaExpiracion: 'fecha_expiracion',
    activo: 'activo'
  };

  try {
    var existing = localDb.prepare('SELECT id FROM gh_anuncios WHERE id = ?').get(anuncioId);
    if (!existing) return _err('NOT_FOUND', 'Anuncio no encontrado');

    if (updates.tipo && _TIPOS_ANUNCIO.indexOf(updates.tipo) === -1) {
      return _err('INVALID_INPUT', 'tipo debe ser uno de: ' + _TIPOS_ANUNCIO.join(', '));
    }
    if (updates.dirigidoA && _DIRIGIDO_A.indexOf(updates.dirigidoA) === -1) {
      return _err('INVALID_INPUT', 'dirigidoA debe ser uno de: ' + _DIRIGIDO_A.join(', '));
    }

    var sqlParts = [];
    var values = [];
    Object.keys(updates).forEach(function (key) {
      if (fieldMap[key]) {
        var v = updates[key];
        if (key === 'activo') v = v ? 1 : 0;
        sqlParts.push(fieldMap[key] + ' = ?');
        values.push(v);
      }
    });

    if (sqlParts.length === 0) {
      return _err('INVALID_INPUT', 'No hay campos válidos para actualizar');
    }

    sqlParts.push('updated_at = ?');
    values.push(new Date().toISOString());
    values.push(anuncioId);

    var stmtU = localDb.prepare('UPDATE gh_anuncios SET ' + sqlParts.join(', ') + ' WHERE id = ?');
    stmtU.run.apply(stmtU, values);
    return _ok({ anuncioId: anuncioId });
  } catch (e) {
    console.error('[' + MOD + '][update-anuncio]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:delete-anuncio
 * Soft delete via activo=0.
 */
function _handlerDeleteAnuncio(token, anuncioId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!anuncioId || typeof anuncioId !== 'string') {
    return _err('INVALID_INPUT', 'anuncioId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var existing = localDb.prepare('SELECT id, activo FROM gh_anuncios WHERE id = ?').get(anuncioId);
    if (!existing) return _err('NOT_FOUND', 'Anuncio no encontrado');
    if (existing.activo === 0) {
      return _err('ALREADY_DELETED', 'El anuncio ya está desactivado');
    }

    var now = new Date().toISOString();
    localDb.prepare(
      "UPDATE gh_anuncios SET activo = 0, updated_at = ? WHERE id = ?"
    ).run(now, anuncioId);
    return _ok({ anuncioId: anuncioId, cancelled: true });
  } catch (e) {
    console.error('[' + MOD + '][delete-anuncio]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// ========== MENSAJES HANDLERS (Fase 5) ==========

var _PRIORIDADES_MENSAJE = ['baja', 'normal', 'alta'];

/**
 * gh:list-mensajes
 * Filtros: companyName, destinatarioId, leido.
 */
function _handlerListMensajes(token, companyName, destinatarioId, leido) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var sql = "SELECT * FROM gh_mensajes WHERE empresa_id = ?";
    var params = [company.company_key];
    if (destinatarioId && typeof destinatarioId === 'string') {
      sql += " AND destinatario_id = ?";
      params.push(destinatarioId);
    }
    if (typeof leido === 'boolean' || leido === 0 || leido === 1) {
      sql += " AND leido = ?";
      params.push(leido ? 1 : 0);
    }
    sql += " ORDER BY created_at DESC";

    var stmt = localDb.prepare(sql);
    var rows = stmt.all.apply(stmt, params);
    var mensajes = rows.map(_rowToMensaje);
    return _ok({
      mensajes: mensajes,
      company: { id: company.id, companyKey: company.company_key, displayName: company.display_name },
      count: mensajes.length
    });
  } catch (e) {
    console.error('[' + MOD + '][list-mensajes]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:get-mensaje
 */
function _handlerGetMensaje(token, mensajeId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!mensajeId || typeof mensajeId !== 'string') {
    return _err('INVALID_INPUT', 'mensajeId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var row = localDb.prepare("SELECT * FROM gh_mensajes WHERE id = ?").get(mensajeId);
    if (!row) {
      return _err('NOT_FOUND', 'Mensaje "' + mensajeId + '" no encontrado');
    }
    return _ok({ mensaje: _rowToMensaje(row) });
  } catch (e) {
    console.error('[' + MOD + '][get-mensaje]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:create-mensaje
 * Crea un mensaje directo. Multi-tenant valida remitente y destinatario.
 */
function _handlerCreateMensaje(token, companyName, data) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }
  if (!data || typeof data !== 'object') {
    return _err('INVALID_INPUT', 'data es requerido (objeto)');
  }
  if (!data.remitenteId || typeof data.remitenteId !== 'string') {
    return _err('INVALID_INPUT', 'remitenteId es requerido');
  }
  if (!data.destinatarioId || typeof data.destinatarioId !== 'string') {
    return _err('INVALID_INPUT', 'destinatarioId es requerido');
  }
  if (!data.asunto || typeof data.asunto !== 'string') {
    return _err('INVALID_INPUT', 'asunto es requerido');
  }
  if (!data.contenido || typeof data.contenido !== 'string') {
    return _err('INVALID_INPUT', 'contenido es requerido');
  }

  if (data.remitenteId === data.destinatarioId) {
    return _err('INVALID_INPUT', 'remitente y destinatario deben ser distintos');
  }

  if (data.prioridad && _PRIORIDADES_MENSAJE.indexOf(data.prioridad) === -1) {
    return _err('INVALID_INPUT', 'prioridad debe ser una de: ' + _PRIORIDADES_MENSAJE.join(', '));
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    // Remitente institucional RRHH (id reservado, no es fila de base_personal).
    // Se valida explícito para no depender del estado de las claves foráneas.
    var esRRHH = data.remitenteId === 'RRHH';
    // Validar que ambos trabajadores pertenezcan a la empresa
    if (!esRRHH) {
      var remitente = localDb.prepare(
        "SELECT id FROM base_personal WHERE id = ? AND empresa_id = ?"
      ).get(data.remitenteId, company.company_key);
      if (!remitente) {
        return _err('REMITENTE_NOT_FOUND', 'Remitente no encontrado en esta empresa', { remitenteId: data.remitenteId });
      }
    }
    var destinatario = localDb.prepare(
      "SELECT id FROM base_personal WHERE id = ? AND empresa_id = ?"
    ).get(data.destinatarioId, company.company_key);
    if (!destinatario) {
      return _err('DESTINATARIO_NOT_FOUND', 'Destinatario no encontrado en esta empresa', { destinatarioId: data.destinatarioId });
    }

    var id = _newId('me-');
    var now = new Date().toISOString();
    localDb.prepare(
      "INSERT INTO gh_mensajes (id, empresa_id, remitente_id, destinatario_id, asunto, contenido, " +
      "  leido, fecha_lectura, prioridad, created_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)"
    ).run(
      id, company.company_key,
      data.remitenteId, data.destinatarioId,
      data.asunto, data.contenido,
      null, data.prioridad || 'normal', now
    );
    return _ok({ mensajeId: id });
  } catch (e) {
    console.error('[' + MOD + '][create-mensaje]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:marcar-leido
 * Marca un mensaje como leído. Si ya estaba leído, retorna ALREADY_READ.
 */
function _handlerMarcarLeido(token, mensajeId, fechaLectura) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!mensajeId || typeof mensajeId !== 'string') {
    return _err('INVALID_INPUT', 'mensajeId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var existing = localDb.prepare('SELECT id, leido FROM gh_mensajes WHERE id = ?').get(mensajeId);
    if (!existing) return _err('NOT_FOUND', 'Mensaje no encontrado');
    if (existing.leido === 1) {
      return _err('ALREADY_READ', 'El mensaje ya está marcado como leído');
    }

    var now = new Date().toISOString();
    var fecha = (fechaLectura && typeof fechaLectura === 'string') ? fechaLectura : now;

    localDb.prepare(
      "UPDATE gh_mensajes SET leido = 1, fecha_lectura = ? WHERE id = ?"
    ).run(fecha, mensajeId);
    return _ok({ mensajeId: mensajeId, leido: true, fechaLectura: fecha });
  } catch (e) {
    console.error('[' + MOD + '][marcar-leido]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:registrar-envios
 * Guarda la bitácora de envíos externos (correo/WhatsApp) en lote.
 * Input: { token, companyName, envios: [{ tipo, referenciaId, canal, destinatarioId?, destino, estado, detalle? }] }
 */
function _handlerRegistrarEnvios(token, companyName, envios) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!companyName || typeof companyName !== 'string') return _err('INVALID_INPUT', 'companyName es requerido');
  if (!Array.isArray(envios) || envios.length === 0) return _err('INVALID_INPUT', 'envios debe ser un arreglo no vacío');
  if (envios.length > 1000) return _err('INVALID_INPUT', 'máximo 1000 envíos por lote');

  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var now = new Date().toISOString();
    var stmt = localDb.prepare(
      "INSERT INTO gh_envios (id, empresa_id, tipo, referencia_id, canal, destinatario_id, destino, estado, detalle, created_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    var n = 0;
    for (var i = 0; i < envios.length; i++) {
      var e = envios[i] || {};
      if (!e.referenciaId || !e.destino) continue;
      if (e.canal !== 'email' && e.canal !== 'whatsapp') continue;
      stmt.run(_newId('ev-'), company.company_key,
        e.tipo === 'mensaje' ? 'mensaje' : 'anuncio',
        e.referenciaId, e.canal,
        e.destinatarioId || null, e.destino,
        e.estado === 'fallido' ? 'fallido' : 'enviado',
        e.detalle || null, now);
      n++;
    }
    return _ok({ registrados: n });
  } catch (e) {
    console.error('[' + MOD + '][registrar-envios]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:list-envios
 * Bitácora de envíos, opcionalmente filtrada por referencia.
 */
function _handlerListEnvios(token, companyName, referenciaId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!companyName || typeof companyName !== 'string') return _err('INVALID_INPUT', 'companyName es requerido');

  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var rows;
    if (referenciaId) {
      rows = localDb.prepare(
        "SELECT * FROM gh_envios WHERE empresa_id = ? AND referencia_id = ? ORDER BY created_at DESC"
      ).all(company.company_key, referenciaId);
    } else {
      rows = localDb.prepare(
        "SELECT * FROM gh_envios WHERE empresa_id = ? ORDER BY created_at DESC LIMIT 500"
      ).all(company.company_key);
    }
    return _ok({ envios: rows, count: rows.length });
  } catch (e) {
    console.error('[' + MOD + '][list-envios]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// ========== 📦727 · ADJUNTOS DE COMUNICACIÓN — archivos de anuncios y mensajes ==========
// El archivo vive en filesystem (AppData); la tabla guarda metadata + ruta.
// Path: <userData>/gh-comunicacion-adjuntos/<empresaId>/<referenciaId>/<id>-<nombre>

function _comAdjPath(empresaId, referenciaId, adjId, nombre) {
  var app = registerGestionHumanaHandlers._app;
  var path = registerGestionHumanaHandlers._path;
  if (!app || !path) return null;
  var safe = String(nombre || 'archivo').replace(/[\\/:*?"<>|]/g, '_').slice(0, 120) || 'archivo';
  return path.join(app.getPath('userData'), 'gh-comunicacion-adjuntos', String(empresaId), String(referenciaId), adjId + '-' + safe);
}

function _rowToComAdj(row) {
  if (!row) return null;
  return {
    id: row.id, empresaId: row.empresa_id,
    tipo: row.tipo, referenciaId: row.referencia_id,
    nombreArchivo: row.nombre_archivo, rutaArchivo: row.ruta_archivo,
    tamanoBytes: row.tamano_bytes, mimeType: row.mime_type,
    createdAt: row.created_at
  };
}

/**
 * gh:subir-adjunto-comunicacion
 * Guarda un archivo (base64) para un anuncio/mensaje. Límite 25 MB (Gmail).
 * Input: { token, companyName, tipo, referenciaId, nombre, mimeType, base64 }
 */
function _handlerSubirAdjuntoCom(token, companyName, tipo, referenciaId, nombre, mimeType, base64) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!companyName || typeof companyName !== 'string') return _err('INVALID_INPUT', 'companyName es requerido');
  if (tipo !== 'anuncio' && tipo !== 'mensaje') return _err('INVALID_INPUT', 'tipo debe ser anuncio o mensaje');
  if (!referenciaId || typeof referenciaId !== 'string') return _err('INVALID_INPUT', 'referenciaId es requerido');
  if (!nombre || typeof nombre !== 'string') return _err('INVALID_INPUT', 'nombre es requerido');
  if (!base64 || typeof base64 !== 'string') return _err('INVALID_INPUT', 'base64 es requerido');

  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');

  var fs = registerGestionHumanaHandlers._fs;
  var path = registerGestionHumanaHandlers._path;
  if (!fs || !path) return _err('NO_FS', 'fs/path no disponibles');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var buf;
    try { buf = Buffer.from(base64, 'base64'); } catch (e) { return _err('INVALID_INPUT', 'base64 inválido'); }
    if (buf.length > 25 * 1024 * 1024) return _err('FILE_TOO_LARGE', 'El archivo supera 25 MB.');
    var id = _newId('ca-');
    var dest = _comAdjPath(company.company_key, referenciaId, id, nombre);
    if (!dest) return _err('NO_PATH', 'No se pudo construir la ruta de destino');
    _ensureDirSync(path.dirname(dest));
    fs.writeFileSync(dest, buf);
    var now = new Date().toISOString();
    localDb.prepare(
      "INSERT INTO gh_comunicacion_adjuntos (id, empresa_id, tipo, referencia_id, nombre_archivo, ruta_archivo, tamano_bytes, mime_type, created_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(id, company.company_key, tipo, referenciaId, String(nombre).slice(0, 120), dest, buf.length, mimeType || null, now);
    return _ok({ adjunto: _rowToComAdj({ id: id, empresa_id: company.company_key, tipo: tipo, referencia_id: referenciaId, nombre_archivo: nombre, ruta_archivo: dest, tamano_bytes: buf.length, mime_type: mimeType || null, created_at: now }) });
  } catch (e) {
    console.error('[' + MOD + '][subir-adjunto-comunicacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:listar-adjuntos-comunicacion — metadata (sin bytes).
 */
function _handlerListarAdjuntosCom(token, companyName, tipo, referenciaId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!companyName || typeof companyName !== 'string') return _err('INVALID_INPUT', 'companyName es requerido');
  if (!referenciaId || typeof referenciaId !== 'string') return _err('INVALID_INPUT', 'referenciaId es requerido');

  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var rows = localDb.prepare(
      "SELECT id, empresa_id, tipo, referencia_id, nombre_archivo, ruta_archivo, tamano_bytes, mime_type, created_at " +
      "FROM gh_comunicacion_adjuntos WHERE empresa_id = ? AND referencia_id = ? ORDER BY created_at ASC"
    ).all(company.company_key, referenciaId);
    return _ok({ adjuntos: rows.map(_rowToComAdj) });
  } catch (e) {
    console.error('[' + MOD + '][listar-adjuntos-comunicacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:leer-adjunto-comunicacion — devuelve el archivo en base64 para adjuntarlo al correo.
 */
function _handlerLeerAdjuntoCom(token, adjuntoId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!adjuntoId || typeof adjuntoId !== 'string') return _err('INVALID_INPUT', 'adjuntoId es requerido');

  var fs = registerGestionHumanaHandlers._fs;
  if (!fs) return _err('NO_FS', 'fs no disponible');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var row = localDb.prepare('SELECT * FROM gh_comunicacion_adjuntos WHERE id = ?').get(adjuntoId);
    if (!row) return _err('NOT_FOUND', 'Adjunto no encontrado');
    if (!fs.existsSync(row.ruta_archivo)) return _err('FILE_MISSING', 'El archivo ya no está en disco');
    var buf = fs.readFileSync(row.ruta_archivo);
    return _ok({ nombre: row.nombre_archivo, mimeType: row.mime_type, base64: buf.toString('base64'), tamanoBytes: buf.length });
  } catch (e) {
    console.error('[' + MOD + '][leer-adjunto-comunicacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:eliminar-adjunto-comunicacion — borra fila + archivo.
 */
function _handlerEliminarAdjuntoCom(token, adjuntoId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!adjuntoId || typeof adjuntoId !== 'string') return _err('INVALID_INPUT', 'adjuntoId es requerido');

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var row = localDb.prepare('SELECT * FROM gh_comunicacion_adjuntos WHERE id = ?').get(adjuntoId);
    if (!row) return _err('NOT_FOUND', 'Adjunto no encontrado');
    _safeUnlinkSync(row.ruta_archivo);
    localDb.prepare('DELETE FROM gh_comunicacion_adjuntos WHERE id = ?').run(adjuntoId);
    return _ok({ eliminado: true });
  } catch (e) {
    console.error('[' + MOD + '][eliminar-adjunto-comunicacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// ========== 📦760 · DOCUMENTOS DE AFILIACIONES — certificados EPS / Pensión / ARL / Caja ==========
// 1 documento por slot (trabajador + tipo_afiliacion). El archivo se guarda en el
// filesystem (AppData) y esta tabla solo guarda la metadata + ruta absoluta.

var _TIPOS_AFIL = ['eps', 'pension', 'arl', 'caja'];

function _rowToDocAfil(row) {
  if (!row) return null;
  return {
    id: row.id,
    empresaId: row.empresa_id,
    trabajadorId: row.trabajador_id,
    tipoAfiliacion: row.tipo_afiliacion,
    nombreArchivo: row.nombre_archivo,
    rutaArchivo: row.ruta_archivo,
    tamanoBytes: row.tamano_bytes,
    mimeType: row.mime_type,
    subidoPor: row.subido_por,
    fechaSubida: row.fecha_subida,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

// Construye la ruta de storage para el documento.
// Path: <userData>/gh-docs-afil/<empresaId>/<trabajadorId>/<tipoAfiliacion>.pdf
function _docsAfilPath(empresaId, trabajadorId, tipoAfiliacion) {
  var app = registerGestionHumanaHandlers._app;
  var path = registerGestionHumanaHandlers._path;
  if (!app || !path) return null;
  var base = app.getPath('userData');
  return path.join(base, 'gh-docs-afil', String(empresaId), String(trabajadorId), String(tipoAfiliacion) + '.pdf');
}

// Asegura que el directorio exista (mkdir -p recursivo).
function _ensureDirSync(dirPath) {
  var fs = registerGestionHumanaHandlers._fs;
  if (!fs) return;
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  } catch (e) {
    console.error('[' + MOD + '][_ensureDirSync]', e.message);
  }
}

// Borra un archivo si existe, sin throw.
function _safeUnlinkSync(filePath) {
  var fs = registerGestionHumanaHandlers._fs;
  if (!fs || !filePath) return false;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return true;
    }
  } catch (e) {
    console.warn('[' + MOD + '][_safeUnlinkSync] No se pudo borrar', filePath, ':', e.message);
  }
  return false;
}

/**
 * gh:list-documentos-afiliaciones
 * Lista los 4 documentos del trabajador (uno por tipo_afiliacion).
 * Devuelve un array de 4 elementos (uno por slot, con doc=null si no hay).
 * Input: { token, companyName, trabajadorId }
 * Devuelve: { success, data: { documentos: [{ tipoAfiliacion, doc|null }] } }
 */
function _handlerListDocsAfil(token, companyName, trabajadorId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }
  if (!trabajadorId || typeof trabajadorId !== 'string') {
    return _err('INVALID_INPUT', 'trabajadorId es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var stmtL = localDb.prepare(
      "SELECT * FROM gh_documentos_afiliaciones WHERE empresa_id = ? AND trabajador_id = ? ORDER BY tipo_afiliacion"
    );
    var rows = stmtL.all(company.company_key, trabajadorId);
    var docsByTipo = {};
    rows.forEach(function (r) {
      docsByTipo[r.tipo_afiliacion] = _rowToDocAfil(r);
    });

    // Devolver SIEMPRE 4 slots (uno por tipo), con doc=null si no hay
    var documentos = _TIPOS_AFIL.map(function (tipo) {
      return { tipoAfiliacion: tipo, doc: docsByTipo[tipo] || null };
    });

    return _ok({ documentos: documentos, count: rows.length });
  } catch (e) {
    console.error('[' + MOD + '][list-documentos-afiliaciones]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:subir-documento-afiliacion
 * Sube (o reemplaza) el documento PDF de un slot (trabajador + tipo_afiliacion).
 * Usa dialog.showOpenDialog para que el usuario seleccione el PDF.
 * El archivo se copia a <userData>/gh-docs-afil/<empresaId>/<trabajadorId>/<tipoAfiliacion>.pdf
 * Input: { token, companyName, trabajadorId, tipoAfiliacion }
 * Devuelve: { success, data: { doc: { id, nombreArchivo, tamanoBytes, ... } } }
 */
function _handlerSubirDocAfil(token, companyName, trabajadorId, tipoAfiliacion) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }
  if (!trabajadorId || typeof trabajadorId !== 'string') {
    return _err('INVALID_INPUT', 'trabajadorId es requerido');
  }
  if (!tipoAfiliacion || _TIPOS_AFIL.indexOf(tipoAfiliacion) < 0) {
    return _err('INVALID_INPUT', 'tipoAfiliacion inválido. Permitidos: ' + _TIPOS_AFIL.join(', '));
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  var dialog = registerGestionHumanaHandlers._dialog;
  var fs = registerGestionHumanaHandlers._fs;
  if (!dialog || !fs) return _err('NO_DIALOG', 'dialog/fs no disponibles');

  // Verificar que el trabajador existe
  try {
    var trabRow = localDb.prepare('SELECT id FROM base_personal WHERE id = ? AND empresa_id = ?').get(trabajadorId, company.company_key);
    if (!trabRow) return _err('NOT_FOUND', 'Trabajador "' + trabajadorId + '" no encontrado');
  } catch (e) {
    return _err('INTERNAL', e.message);
  }

  // Abrir dialog
  return dialog.showOpenDialog({
    title: 'Seleccionar PDF de ' + tipoAfiliacion.toUpperCase(),
    filters: [
      { name: 'Documentos PDF', extensions: ['pdf'] },
      { name: 'Todos los archivos', extensions: ['*'] }
    ],
    properties: ['openFile']
  }).then(function (result) {
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return _ok({ canceled: true });
    }
    var sourcePath = result.filePaths[0];

    // Verificar tamaño (max 10MB)
    var stats;
    try { stats = fs.statSync(sourcePath); } catch (e) { return _err('FILE_ERROR', 'No se pudo leer el archivo: ' + e.message); }
    var tamanoBytes = stats.size;
    if (tamanoBytes > 10 * 1024 * 1024) {
      return _err('FILE_TOO_LARGE', 'El PDF es demasiado grande (max 10MB). Tamaño actual: ' + Math.round(tamanoBytes / 1024 / 1024) + 'MB');
    }

    // Construir ruta destino y copiar
    var destPath = _docsAfilPath(company.company_key, trabajadorId, tipoAfiliacion);
    if (!destPath) return _err('NO_PATH', 'No se pudo construir la ruta de destino');
    _ensureDirSync(require('path').dirname(destPath));

    // Si ya existe un doc en este slot, eliminarlo antes
    _safeUnlinkSync(destPath);

    try {
      fs.copyFileSync(sourcePath, destPath);
    } catch (e) {
      return _err('COPY_ERROR', 'No se pudo copiar el archivo: ' + e.message);
    }

    // Extraer nombre original
    var path = require('path');
    var nombreArchivo = path.basename(sourcePath);
    var now = new Date().toISOString();

    // UPSERT: si ya existe un doc para este slot, actualizar; si no, insertar
    var existing = localDb.prepare(
      'SELECT id FROM gh_documentos_afiliaciones WHERE empresa_id = ? AND trabajador_id = ? AND tipo_afiliacion = ?'
    ).get(company.company_key, trabajadorId, tipoAfiliacion);

    var stmtU;
    if (existing) {
      stmtU = localDb.prepare(
        'UPDATE gh_documentos_afiliaciones SET nombre_archivo = ?, ruta_archivo = ?, tamano_bytes = ?, fecha_subida = ?, updated_at = ? WHERE id = ?'
      );
      var stmtUx = stmtU;  // Capturar para apply con this correcto
      stmtUx.run.apply(stmtUx, [nombreArchivo, destPath, tamanoBytes, now, now, existing.id]);
    } else {
      var id = _newId('daf-');
      stmtU = localDb.prepare(
        'INSERT INTO gh_documentos_afiliaciones (id, empresa_id, trabajador_id, tipo_afiliacion, nombre_archivo, ruta_archivo, tamano_bytes, mime_type, fecha_subida, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      var stmtIx = stmtU;
      stmtIx.run.apply(stmtIx, [id, company.company_key, trabajadorId, tipoAfiliacion, nombreArchivo, destPath, tamanoBytes, 'application/pdf', now, now, now]);
    }

    // Leer el doc final
    var finalRow = localDb.prepare(
      'SELECT * FROM gh_documentos_afiliaciones WHERE empresa_id = ? AND trabajador_id = ? AND tipo_afiliacion = ?'
    ).get(company.company_key, trabajadorId, tipoAfiliacion);

    return _ok({ doc: _rowToDocAfil(finalRow), replaced: !!existing });
  }).catch(function (e) {
    console.error('[' + MOD + '][subir-documento-afiliacion]', e.message);
    return _err('INTERNAL', e.message);
  });
}

/**
 * gh:eliminar-documento-afiliacion
 * Borra el archivo del FS + el registro de la BD.
 * Input: { token, documentoId }
 * Devuelve: { success, data: { documentoId } }
 */
function _handlerEliminarDocAfil(token, documentoId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!documentoId || typeof documentoId !== 'string') {
    return _err('INVALID_INPUT', 'documentoId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var row = localDb.prepare('SELECT * FROM gh_documentos_afiliaciones WHERE id = ?').get(documentoId);
    if (!row) return _err('NOT_FOUND', 'Documento no encontrado');

    // Borrar archivo del FS (no fatal si falla)
    if (row.ruta_archivo) _safeUnlinkSync(row.ruta_archivo);

    // Borrar registro
    var stmtD = localDb.prepare('DELETE FROM gh_documentos_afiliaciones WHERE id = ?');
    stmtD.run(documentoId);
    return _ok({ documentoId: documentoId });
  } catch (e) {
    console.error('[' + MOD + '][eliminar-documento-afiliacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:obtener-documento-afiliacion
 * Devuelve el doc con la ruta + tamano (para que el frontend pueda abrirlo o hacer preview).
 * Input: { token, documentoId }
 * Devuelve: { success, data: { doc: { ... rutaArchivo, tamanoBytes, ... } } }
 */
function _handlerObtenerDocAfil(token, documentoId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!documentoId || typeof documentoId !== 'string') {
    return _err('INVALID_INPUT', 'documentoId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var row = localDb.prepare('SELECT * FROM gh_documentos_afiliaciones WHERE id = ?').get(documentoId);
    if (!row) return _err('NOT_FOUND', 'Documento no encontrado');
    return _ok({ doc: _rowToDocAfil(row) });
  } catch (e) {
    console.error('[' + MOD + '][obtener-documento-afiliacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:abrir-documento-afiliacion
 * Abre el PDF con la aplicación por defecto del sistema (Windows: Edge, Acrobat, etc.).
 * Input: { token, documentoId }
 * Devuelve: { success, data: { rutaArchivo } }
 */
function _handlerAbrirDocAfil(token, documentoId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!documentoId || typeof documentoId !== 'string') {
    return _err('INVALID_INPUT', 'documentoId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  var shell = registerGestionHumanaHandlers._shell;
  if (!shell) return _err('NO_SHELL', 'shell no disponible');

  try {
    var row = localDb.prepare('SELECT ruta_archivo FROM gh_documentos_afiliaciones WHERE id = ?').get(documentoId);
    if (!row) return _err('NOT_FOUND', 'Documento no encontrado');
    if (!row.ruta_archivo) return _err('NO_PATH', 'Documento sin ruta');
    return shell.openPath(row.ruta_archivo).then(function (errMsg) {
      if (errMsg) return _err('OPEN_FAILED', errMsg);
      return _ok({ rutaArchivo: row.ruta_archivo });
    });
  } catch (e) {
    console.error('[' + MOD + '][abrir-documento-afiliacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// 📦764 · Abre el archivo generado de un documento (gh_documentos.ruta_archivo)
// con la app por defecto del sistema (Word, Acrobat, etc.)
function _handlerAbrirDocumento(token, documentoId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!documentoId || typeof documentoId !== 'string') {
    return _err('INVALID_INPUT', 'documentoId es requerido');
  }
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  var shell = registerGestionHumanaHandlers._shell;
  if (!shell) return _err('NO_SHELL', 'shell no disponible');
  try {
    var row = localDb.prepare('SELECT ruta_archivo FROM gh_documentos WHERE id = ?').get(documentoId);
    if (!row) return _err('NOT_FOUND', 'Documento no encontrado');
    if (!row.ruta_archivo) return _err('NO_PATH', 'Documento sin archivo adjunto');
    return shell.openPath(row.ruta_archivo).then(function (errMsg) {
      if (errMsg) return _err('OPEN_FAILED', errMsg);
      return _ok({ rutaArchivo: row.ruta_archivo });
    });
  } catch (e) {
    console.error('[' + MOD + '][abrir-documento]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// ========== SOPORTES DE CONTRATACIÓN (evidencias por paso del pipeline) ==========
// Patrón replicado de gh_documentos_afiliaciones (📦760): el binario vive en el
// filesystem (<userData>/gh-soportes-contratacion/<empresa>/<contratacion>/paso-N/<archivo>)
// y la BD guarda solo metadata. A diferencia de afiliaciones, un paso admite
// VARIOS archivos (no hay UNIQUE por slot).

var _SOPORTE_MAX_BYTES = 10 * 1024 * 1024; // 10 MB (igual que afiliaciones)
var _SOPORTE_FILTERS = [
  { name: 'Documentos e imágenes', extensions: ['pdf', 'png', 'jpg', 'jpeg', 'doc', 'docx', 'xls', 'xlsx', 'eml'] },
  { name: 'Todos los archivos', extensions: ['*'] }
];

function _rowToSoporte(row) {
  if (!row) return null;
  return {
    id: row.id,
    empresaId: row.empresa_id,
    contratacionId: row.contratacion_id,
    pasoNum: row.paso_num,
    nombreArchivo: row.nombre_archivo,
    rutaArchivo: row.ruta_archivo,
    tamanoBytes: row.tamano_bytes,
    mimeType: row.mime_type,
    subidoPor: row.subido_por,
    fechaSubida: row.fecha_subida,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

// Path: <userData>/gh-soportes-contratacion/<empresaId>/<contratacionId>/paso-<N>/<timestamp>-<nombre>
// El timestamp evita colisiones de nombre cuando el user sube el mismo archivo 2 veces.
function _soportePasoPath(empresaId, contratacionId, pasoNum, nombreArchivo) {
  var app = registerGestionHumanaHandlers._app;
  var path = registerGestionHumanaHandlers._path;
  if (!app || !path) return null;
  var base = app.getPath('userData');
  var safeName = String(nombreArchivo).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  return path.join(base, 'gh-soportes-contratacion', String(empresaId), String(contratacionId), 'paso-' + pasoNum, Date.now() + '-' + safeName);
}

/**
 * gh:listar-soportes-contratacion
 * Lista los soportes de una contratación (todos los pasos) o de un paso puntual.
 * Input: { token, companyName, contratacionId, pasoNum? }
 * Devuelve: { success, data: { soportes: [...] } } — ordenado por paso, luego fecha_subida
 */
function _handlerListarSoportes(token, companyName, contratacionId, pasoNum) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!companyName || typeof companyName !== 'string') return _err('INVALID_INPUT', 'companyName es requerido');
  if (!contratacionId || typeof contratacionId !== 'string') return _err('INVALID_INPUT', 'contratacionId es requerido');

  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var rows;
    if (pasoNum) {
      var p = parseInt(pasoNum, 10);
      if (isNaN(p) || p < 1 || p > 6) return _err('INVALID_INPUT', 'pasoNum debe ser un entero entre 1 y 6');
      rows = localDb.prepare(
        'SELECT * FROM gh_contratacion_soportes WHERE empresa_id = ? AND contratacion_id = ? AND paso_num = ? ORDER BY fecha_subida ASC'
      ).all(company.company_key, contratacionId, p);
    } else {
      rows = localDb.prepare(
        'SELECT * FROM gh_contratacion_soportes WHERE empresa_id = ? AND contratacion_id = ? ORDER BY paso_num ASC, fecha_subida ASC'
      ).all(company.company_key, contratacionId);
    }
    return _ok({ soportes: rows.map(_rowToSoporte) });
  } catch (e) {
    console.error('[' + MOD + '][listar-soportes-contratacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:subir-soporte-paso
 * Abre dialog nativo, valida tipo/tamaño, copia a AppData e INSERTA en BD.
 * Input: { token, companyName, contratacionId, pasoNum }
 * Devuelve: { success, data: { soporte } } o { success: true, data: { canceled: true } }
 */
function _handlerSubirSoporte(token, companyName, contratacionId, pasoNum) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!companyName || typeof companyName !== 'string') return _err('INVALID_INPUT', 'companyName es requerido');
  if (!contratacionId || typeof contratacionId !== 'string') return _err('INVALID_INPUT', 'contratacionId es requerido');

  var p = parseInt(pasoNum, 10);
  if (isNaN(p) || p < 1 || p > 6) return _err('INVALID_INPUT', 'pasoNum debe ser un entero entre 1 y 6');

  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  var dialog = registerGestionHumanaHandlers._dialog;
  var fs = registerGestionHumanaHandlers._fs;
  var path = registerGestionHumanaHandlers._path;
  if (!dialog || !fs || !path) return _err('NO_DIALOG', 'dialog/fs/path no disponibles');

  // Verificar que la contratación existe y pertenece a la empresa
  try {
    var ct = localDb.prepare('SELECT id FROM contrataciones WHERE id = ? AND empresa_id = ?').get(contratacionId, company.company_key);
    if (!ct) return _err('NOT_FOUND', 'Contratación no encontrada');
  } catch (e) {
    return _err('INTERNAL', e.message);
  }

  return dialog.showOpenDialog({
    title: 'Adjuntar soporte — Paso ' + p,
    filters: _SOPORTE_FILTERS,
    properties: ['openFile']
  }).then(function (result) {
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return _ok({ canceled: true });
    }
    var sourcePath = result.filePaths[0];

    var stats;
    try { stats = fs.statSync(sourcePath); } catch (e) { return _err('FILE_ERROR', 'No se pudo leer el archivo: ' + e.message); }
    if (stats.size > _SOPORTE_MAX_BYTES) {
      return _err('FILE_TOO_LARGE', 'El archivo supera el máximo de 10 MB. Tamaño: ' + Math.round(stats.size / 1024 / 1024) + ' MB');
    }

    var nombreArchivo = path.basename(sourcePath);
    var destPath = _soportePasoPath(company.company_key, contratacionId, p, nombreArchivo);
    if (!destPath) return _err('NO_PATH', 'No se pudo construir la ruta de destino');
    _ensureDirSync(path.dirname(destPath));

    try {
      fs.copyFileSync(sourcePath, destPath);
    } catch (e) {
      return _err('COPY_ERROR', 'No se pudo copiar el archivo: ' + e.message);
    }

    var id = _newId('sop-');
    var now = new Date().toISOString();
    localDb.prepare(
      'INSERT INTO gh_contratacion_soportes (id, empresa_id, contratacion_id, paso_num, nombre_archivo, ruta_archivo, tamano_bytes, mime_type, subido_por, fecha_subida, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, company.company_key, contratacionId, p, nombreArchivo, destPath, stats.size, null, null, now, now, now);

    var row = localDb.prepare('SELECT * FROM gh_contratacion_soportes WHERE id = ?').get(id);
    return _ok({ soporte: _rowToSoporte(row) });
  }).catch(function (e) {
    console.error('[' + MOD + '][subir-soporte-paso]', e.message);
    return _err('INTERNAL', e.message);
  });
}

/**
 * gh:abrir-soporte-paso
 * Abre el soporte con la app por defecto del sistema.
 * Input: { token, soporteId }
 * Devuelve: { success, data: { rutaArchivo } }
 */
function _handlerAbrirSoporte(token, soporteId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!soporteId || typeof soporteId !== 'string') return _err('INVALID_INPUT', 'soporteId es requerido');

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  var shell = registerGestionHumanaHandlers._shell;
  if (!shell) return _err('NO_SHELL', 'shell no disponible');

  try {
    var row = localDb.prepare('SELECT ruta_archivo FROM gh_contratacion_soportes WHERE id = ?').get(soporteId);
    if (!row) return _err('NOT_FOUND', 'Soporte no encontrado');
    if (!row.ruta_archivo) return _err('NO_PATH', 'Soporte sin ruta');
    return shell.openPath(row.ruta_archivo).then(function (errMsg) {
      if (errMsg) return _err('OPEN_FAILED', errMsg);
      return _ok({ rutaArchivo: row.ruta_archivo });
    });
  } catch (e) {
    console.error('[' + MOD + '][abrir-soporte-paso]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:eliminar-soporte-paso
 * Borra el archivo del FS + el registro de la BD.
 * Input: { token, soporteId }
 * Devuelve: { success, data: { soporteId } }
 */
function _handlerEliminarSoporte(token, soporteId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!soporteId || typeof soporteId !== 'string') return _err('INVALID_INPUT', 'soporteId es requerido');

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  var pasoFields = {
    1: { bool: 'memo_recibido',            fecha: 'memo_fecha',          notas: 'memo_notas' },
    2: { bool: 'contacto_realizado',      fecha: 'contacto_fecha',      notas: 'contacto_notas' },
    3: { bool: 'examenes_programados',    fecha: 'examenes_fecha',      notas: 'examenes_notas' },
    4: { bool: 'documentos_firmados',     fecha: 'documentos_fecha',    notas: 'documentos_notas' },
    5: { bool: 'afiliaciones_completadas', fecha: 'afiliaciones_fecha', notas: 'afiliaciones_notas' },
    6: { bool: 's400_activado',           fecha: 's400_fecha',          notas: 's400_notas' }
  };

  try {
    var row = localDb.prepare('SELECT * FROM gh_contratacion_soportes WHERE id = ?').get(soporteId);
    if (!row) return _err('NOT_FOUND', 'Soporte no encontrado');

    // Contar soportes restantes del paso (excluyendo este)
    var restantes = localDb.prepare(
      'SELECT COUNT(*) AS n FROM gh_contratacion_soportes WHERE contratacion_id = ? AND paso_num = ? AND id != ?'
    ).get(row.contratacion_id, row.paso_num, soporteId).n;

    // Si quedan 0, verificar si el paso está completado → regla reactiva
    if (restantes === 0) {
      var ct = localDb.prepare('SELECT * FROM contrataciones WHERE id = ?').get(row.contratacion_id);
      var f = pasoFields[row.paso_num];
      var pasoCompletado = ct && f && ct[f.bool] === 1;

      if (pasoCompletado) {
        // Excepción: paso 6 completado NO se revierte (el trabajador ya nació en base_personal)
        if (row.paso_num === 6) {
          return _err('PASO6_NO_REVERTIBLE',
            'El paso 6 (Activación S400) ya creó al trabajador en Base Personal y no se puede revertir. No se puede eliminar su último soporte.');
        }

        // Paso 4: si hay ≥1 documento firmado en Firma Electrónica, la evidencia
        // digital persiste aunque se borre el soporte manual → NO se revierte.
        if (row.paso_num === 4 && ct.trabajador_id) {
          var firmadosP4 = localDb.prepare(
            "SELECT COUNT(*) AS n FROM gh_documentos WHERE trabajador_id = ? AND empresa_id = ? AND estado = 'firmado'"
          ).get(ct.trabajador_id, ct.empresa_id).n;
          if (firmadosP4 > 0) {
            // Solo borrar el soporte, el paso queda completado
            if (row.ruta_archivo) _safeUnlinkSync(row.ruta_archivo);
            localDb.prepare('DELETE FROM gh_contratacion_soportes WHERE id = ?').run(soporteId);
            return _ok({ soporteId: soporteId, pasoRevertido: false, evidenciaFirma: true });
          }
        }

        // Reversión atómica: borrar soporte + destildar paso + recalcular paso_actual
        var now = new Date().toISOString();
        localDb.exec('BEGIN');
        try {
          if (row.ruta_archivo) _safeUnlinkSync(row.ruta_archivo);
          localDb.prepare('DELETE FROM gh_contratacion_soportes WHERE id = ?').run(soporteId);

          // Recalcular paso_actual = mayor paso completado restante, o 1 si ninguno
          var nuevoPasoActual = 1;
          for (var i = 5; i >= 1; i--) {
            if (ct[pasoFields[i].bool] === 1 && i !== row.paso_num) { nuevoPasoActual = i + 1; break; }
          }
          // El paso revertido queda como el actual si es menor que lo calculado
          if (row.paso_num < nuevoPasoActual) nuevoPasoActual = row.paso_num;

          localDb.prepare(
            "UPDATE contrataciones SET " + f.bool + " = 0, " + f.fecha + " = NULL, " + f.notas + " = NULL, paso_actual = ?, estado = 'en_proceso', updated_at = ? WHERE id = ?"
          ).run(nuevoPasoActual, now, row.contratacion_id);
          localDb.exec('COMMIT');
        } catch (e) {
          try { localDb.exec('ROLLBACK'); } catch (e2) {}
          throw e;
        }

        return _ok({ soporteId: soporteId, pasoRevertido: true, pasoNum: row.paso_num, pasoActual: nuevoPasoActual });
      }
    }

    // Caso normal: solo borrar
    if (row.ruta_archivo) _safeUnlinkSync(row.ruta_archivo);
    localDb.prepare('DELETE FROM gh_contratacion_soportes WHERE id = ?').run(soporteId);
    return _ok({ soporteId: soporteId, pasoRevertido: false });
  } catch (e) {
    console.error('[' + MOD + '][eliminar-soporte-paso]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// ========== 📦764 · TEMPLATES DE DOCUMENTOS — .docx/.pdf subidos por el user ==========
// Cada template está asociado a un tipo de documento (autorizacion_datos, contrato, etc.)
// y se guarda el archivo en el filesystem (AppData) y metadata en gh_templates.
// Al generar un documento, se copia el template seleccionado como archivo del documento.

var _TIPOS_DOC = ['autorizacion_datos', 'autorizacion_hojas_vida', 'actualizacion_datos', 'induccion', 'contrato', 'carta_examenes', 'carta_cuenta_bancaria'];

function _rowToTemplate(row) {
  if (!row) return null;
  return {
    id: row.id,
    empresaId: row.empresa_id,
    tipoDocumento: row.tipo_documento,
    nombre: row.nombre,
    nombreArchivo: row.nombre_archivo,
    rutaArchivo: row.ruta_archivo,
    tamanoBytes: row.tamano_bytes,
    mimeType: row.mime_type,
    subidoPor: row.subido_por,
    fechaSubida: row.fecha_subida,
    activo: row.activo,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

// Construye la ruta de storage para el template.
// Path: <userData>/gh-templates/<empresaId>/<templateId>.<ext>
function _templatePath(empresaId, templateId, ext) {
  var app = registerGestionHumanaHandlers._app;
  var path = registerGestionHumanaHandlers._path;
  if (!app || !path) return null;
  var base = app.getPath('userData');
  return path.join(base, 'gh-templates', String(empresaId), templateId + '.' + ext);
}

/**
 * gh:list-templates
 * Lista los templates activos de la empresa, opcionalmente filtrados por tipo.
 * Input: { token, companyName, tipoDocumento? }
 * Devuelve: { success, data: { templates: [...] } }
 */
function _handlerListTemplates(token, companyName, tipoDocumento) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var sql = "SELECT * FROM gh_templates WHERE empresa_id = ? AND activo = 1";
    var params = [company.company_key];
    if (tipoDocumento && typeof tipoDocumento === 'string') {
      sql += " AND tipo_documento = ?";
      params.push(tipoDocumento);
    }
    sql += " ORDER BY fecha_subida DESC";

    var stmt = localDb.prepare(sql);
    var rows = stmt.all.apply(stmt, params);
    var templates = rows.map(_rowToTemplate);

    return _ok({ templates: templates, count: templates.length });
  } catch (e) {
    console.error('[' + MOD + '][list-templates]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:subir-template
 * Sube un nuevo template (PDF o DOCX). Usa dialog.showOpenDialog para que el
 * user seleccione el archivo. El archivo se copia a AppData y se crea un
 * registro en gh_templates.
 * Input: { token, companyName, tipoDocumento, nombre, subidoPor? }
 * Devuelve: { success, data: { template: {...} } }
 */
function _handlerSubirTemplate(token, companyName, tipoDocumento, nombre, subidoPor) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }
  if (!tipoDocumento || _TIPOS_DOC.indexOf(tipoDocumento) < 0) {
    return _err('INVALID_INPUT', 'tipoDocumento inválido. Permitidos: ' + _TIPOS_DOC.join(', '));
  }
  if (!nombre || typeof nombre !== 'string' || nombre.trim().length === 0) {
    return _err('INVALID_INPUT', 'nombre es requerido');
  }

  var company = _getCompanyByName(companyName);
  if (!company) {
    return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada en la BD');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  var dialog = registerGestionHumanaHandlers._dialog;
  var fs = registerGestionHumanaHandlers._fs;
  var path = registerGestionHumanaHandlers._path;
  if (!dialog || !fs || !path) return _err('NO_DIALOG', 'dialog/fs/path no disponibles');

  // I-103.A1.5.4-B · Restringido a PDF. El flujo de firma electrónica
  // (firma-service) solo acepta PDFs (valida header %PDF-). Aceptar DOCX/DOC
  // aquí generaba documentos no firmables. Conversión DOCX→PDF queda fuera
  // de scope (fase propia posterior).
  return dialog.showOpenDialog({
    title: 'Seleccionar template de documento',
    filters: [
      { name: 'Documentos PDF', extensions: ['pdf'] },
      { name: 'Todos los archivos', extensions: ['*'] }
    ],
    properties: ['openFile']
  }).then(function (result) {
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return _ok({ canceled: true });
    }
    var sourcePath = result.filePaths[0];
    var ext = path.extname(sourcePath).toLowerCase().replace(/^\./, '') || 'docx';
    if (['pdf', 'docx', 'doc'].indexOf(ext) < 0) {
      return _err('INVALID_FORMAT', 'Solo se permiten archivos .pdf, .docx o .doc');
    }

    // Verificar tamaño (max 10MB)
    var stats;
    try { stats = fs.statSync(sourcePath); } catch (e) { return _err('FILE_ERROR', 'No se pudo leer el archivo: ' + e.message); }
    var tamanoBytes = stats.size;
    if (tamanoBytes > 10 * 1024 * 1024) {
      return _err('FILE_TOO_LARGE', 'El template es demasiado grande (max 10MB). Tamaño actual: ' + Math.round(tamanoBytes / 1024 / 1024) + 'MB');
    }

    // Crear ID y ruta destino
    var templateId = _newId('tp-');
    var destPath = _templatePath(company.company_key, templateId, ext);
    if (!destPath) return _err('NO_PATH', 'No se pudo construir la ruta de destino');

    // Crear directorio si no existe
    var destDir = path.dirname(destPath);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }

    // Copiar archivo
    try {
      fs.copyFileSync(sourcePath, destPath);
    } catch (e) {
      return _err('COPY_ERROR', 'No se pudo copiar el archivo: ' + e.message);
    }

    var nombreArchivo = path.basename(sourcePath);
    var mimeType = ext === 'pdf' ? 'application/pdf'
      : (ext === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : 'application/msword');
    var now = new Date().toISOString();

    // Insertar en BD
    localDb.prepare(
      'INSERT INTO gh_templates (id, empresa_id, tipo_documento, nombre, nombre_archivo, ruta_archivo, tamano_bytes, mime_type, subido_por, fecha_subida, activo, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)'
    ).run(
      templateId, company.company_key, tipoDocumento, nombre.trim(), nombreArchivo, destPath, tamanoBytes, mimeType,
      subidoPor || null, now, now, now
    );

    // Leer el template recién creado
    var row = localDb.prepare('SELECT * FROM gh_templates WHERE id = ?').get(templateId);
    return _ok({ template: _rowToTemplate(row) });
  }).catch(function (e) {
    console.error('[' + MOD + '][subir-template]', e.message);
    return _err('INTERNAL', e.message);
  });
}

/**
 * gh:eliminar-template
 * Borra el archivo del FS y el registro de la BD (soft delete).
 * Input: { token, templateId }
 * Devuelve: { success, data: { templateId } }
 */
function _handlerEliminarTemplate(token, templateId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!templateId || typeof templateId !== 'string') {
    return _err('INVALID_INPUT', 'templateId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  var fs = registerGestionHumanaHandlers._fs;
  if (!fs) return _err('NO_FS', 'fs no disponible');

  try {
    var row = localDb.prepare('SELECT * FROM gh_templates WHERE id = ?').get(templateId);
    if (!row) return _err('NOT_FOUND', 'Template no encontrado');

    // Borrar archivo del FS (no fatal si falla)
    if (row.ruta_archivo) _safeUnlinkSync(row.ruta_archivo);

    // Soft delete (activo = 0) para mantener historial
    var stmt = localDb.prepare('UPDATE gh_templates SET activo = 0, updated_at = ? WHERE id = ?');
    var stmtExec = stmt;  // capturar para apply con this correcto
    stmtExec.run.apply(stmtExec, [new Date().toISOString(), templateId]);
    return _ok({ templateId: templateId });
  } catch (e) {
    console.error('[' + MOD + '][eliminar-template]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:obtener-template
 * Retorna metadata del template (incluida la ruta del archivo) para que el
 * frontend pueda descargarlo o hacer preview.
 * Input: { token, templateId }
 * Devuelve: { success, data: { template: {...} } }
 */
function _handlerObtenerTemplate(token, templateId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!templateId || typeof templateId !== 'string') {
    return _err('INVALID_INPUT', 'templateId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var row = localDb.prepare('SELECT * FROM gh_templates WHERE id = ?').get(templateId);
    if (!row) return _err('NOT_FOUND', 'Template no encontrado');
    return _ok({ template: _rowToTemplate(row) });
  } catch (e) {
    console.error('[' + MOD + '][obtener-template]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:abrir-template
 * Abre el archivo del template con la aplicación por defecto del sistema.
 * Input: { token, templateId }
 * Devuelve: { success, data: { rutaArchivo } }
 */
function _handlerAbrirTemplate(token, templateId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);

  if (!templateId || typeof templateId !== 'string') {
    return _err('INVALID_INPUT', 'templateId es requerido');
  }

  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  var shell = registerGestionHumanaHandlers._shell;
  if (!shell) return _err('NO_SHELL', 'shell no disponible');

  try {
    var row = localDb.prepare('SELECT ruta_archivo FROM gh_templates WHERE id = ?').get(templateId);
    if (!row) return _err('NOT_FOUND', 'Template no encontrado');
    if (!row.ruta_archivo) return _err('NO_PATH', 'Template sin ruta');
    return shell.openPath(row.ruta_archivo).then(function (errMsg) {
      if (errMsg) return _err('OPEN_FAILED', errMsg);
      return _ok({ rutaArchivo: row.ruta_archivo });
    });
  } catch (e) {
    console.error('[' + MOD + '][abrir-template]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// ========== STUBS (legacy — kept for compat, but all are now real) ==========
function _stubHandler(channel) {
  return function (event, payload) {
    var p = payload || {};
    return _stub(channel, p);
  };
}

// ========== REGISTRATION ==========
function registerGestionHumanaHandlers(app, deps) {
  _getDb = (deps && typeof deps.getDb === 'function') ? deps.getDb : null;
  _validateSession = (deps && typeof deps.validateSession === 'function') ? deps.validateSession : null;
  _app = app || null;
  _path = require('path');

  if (!registerGestionHumanaHandlers._ipcMain) {
    throw new Error('ipcMain no configurado. Usar registerGestionHumanaHandlers.init(ipcMain) primero.');
  }
  var ipcMainHandle = registerGestionHumanaHandlers._ipcMain.handle.bind(registerGestionHumanaHandlers._ipcMain);

  // ========== READ (5) — Fase 1 ==========
  ipcMainHandle('gh:list-contrataciones', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListContrataciones(p.token || '', p.companyName, p.estado);
    } catch (e) {
      console.error('[' + MOD + '][list-contrataciones]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:get-contratacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerGetContratacion(p.token || '', p.contratacionId);
    } catch (e) {
      console.error('[' + MOD + '][get-contratacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:list-trabajadores-con-contratacion-activa', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListTrabajadoresConContratacionActiva(p.token || '', p.companyName);
    } catch (e) {
      console.error('[' + MOD + '][list-trabajadores-con-contratacion-activa]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:list-personal', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListPersonal(p.token || '', p.companyName, p.estado, p.search);
    } catch (e) {
      console.error('[' + MOD + '][list-personal]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:get-personal', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerGetPersonal(p.token || '', p.personalId);
    } catch (e) {
      console.error('[' + MOD + '][get-personal]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  // 📦767 · Validación de cédula en UI de Contratación (búsqueda exacta)
  ipcMainHandle('gh:get-personal-by-cedula', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerGetPersonalByCedula(p.token || '', p.companyName, p.cedula);
    } catch (e) {
      console.error('[' + MOD + '][get-personal-by-cedula]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:list-sedes', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListSedes(p.token || '', p.companyName);
    } catch (e) {
      console.error('[' + MOD + '][list-sedes]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // ========== WRITE CONTRATACIÓN (4) — Fase 2 ==========
  ipcMainHandle('gh:create-contratacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerCreateContratacion(p.token || '', p.companyName, p.data);
    } catch (e) {
      console.error('[' + MOD + '][create-contratacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  // 📦767 · I-103.A1.0-E-refactor · IPC para recontratación atómica (crea CT + reactiva BP + inserta evento)
  ipcMainHandle('gh:recontratar-personal', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerRecontratarPersonal(
        p.token || '',
        p.companyName,
        p.bpId,
        p.contratacionData,
        p.fechaRecontratacion,
        p.motivo,
        p.usuarioId
      );
    } catch (e) {
      console.error('[' + MOD + '][recontratar-personal]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:update-contratacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerUpdateContratacion(p.token || '', p.contratacionId, p.updates);
    } catch (e) {
      console.error('[' + MOD + '][update-contratacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:delete-contratacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerDeleteContratacion(p.token || '', p.contratacionId);
    } catch (e) {
      console.error('[' + MOD + '][delete-contratacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:marcar-paso', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerMarcarPaso(p.token || '', p.contratacionId, p.pasoNum, p.fecha, p.notas);
    } catch (e) {
      console.error('[' + MOD + '][marcar-paso]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // ========== WRITE PERSONAL (4) — Fase 3 ==========
  ipcMainHandle('gh:create-personal', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerCreatePersonal(p.token || '', p.companyName, p.data);
    } catch (e) {
      console.error('[' + MOD + '][create-personal]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:update-personal', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerUpdatePersonal(p.token || '', p.personalId, p.updates);
    } catch (e) {
      console.error('[' + MOD + '][update-personal]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:delete-personal', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerDeletePersonal(p.token || '', p.personalId);
    } catch (e) {
      console.error('[' + MOD + '][delete-personal]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  // 📦1098 · Borrado duro del personal de la empresa (limpieza desde la UI).
  ipcMainHandle('gh:clear-personal', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerClearPersonal(p.token || '', p.companyName, p.confirmar);
    } catch (e) {
      console.error('[' + MOD + '][clear-personal]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:cambiar-estado', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerCambiarEstado(p.token || '', p.personalId, p.estado, p.fechaRetiro, p.notas);
    } catch (e) {
      console.error('[' + MOD + '][cambiar-estado]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // ========== WRITE SEDES (2) — Fase 3 ==========
  ipcMainHandle('gh:create-sede', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerCreateSede(p.token || '', p.companyName, p.data);
    } catch (e) {
      console.error('[' + MOD + '][create-sede]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:update-sede', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerUpdateSede(p.token || '', p.sedeId, p.updates);
    } catch (e) {
      console.error('[' + MOD + '][update-sede]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // ========== VACACIONES (6) — Fase 5 ==========
  ipcMainHandle('gh:list-vacaciones', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListVacaciones(p.token || '', p.companyName, p.estado, p.trabajadorId);
    } catch (e) {
      console.error('[' + MOD + '][list-vacaciones]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:get-vacacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerGetVacacion(p.token || '', p.vacacionId);
    } catch (e) {
      console.error('[' + MOD + '][get-vacacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:create-vacacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerCreateVacacion(p.token || '', p.companyName, p.data);
    } catch (e) {
      console.error('[' + MOD + '][create-vacacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:update-vacacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerUpdateVacacion(p.token || '', p.vacacionId, p.updates);
    } catch (e) {
      console.error('[' + MOD + '][update-vacacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:delete-vacacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerDeleteVacacion(p.token || '', p.vacacionId);
    } catch (e) {
      console.error('[' + MOD + '][delete-vacacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:cambiar-estado-vacacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerCambiarEstadoVacacion(p.token || '', p.vacacionId, p.nuevoEstado, p.aprobadoPor, p.fechaAprobacion);
    } catch (e) {
      console.error('[' + MOD + '][cambiar-estado-vacacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // ========== PERMISOS (5) — Fase 5 ==========
  ipcMainHandle('gh:list-permisos', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListPermisos(p.token || '', p.companyName, p.tipo, p.estado, p.trabajadorId);
    } catch (e) {
      console.error('[' + MOD + '][list-permisos]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:get-permiso', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerGetPermiso(p.token || '', p.permisoId);
    } catch (e) {
      console.error('[' + MOD + '][get-permiso]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:create-permiso', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerCreatePermiso(p.token || '', p.companyName, p.data);
    } catch (e) {
      console.error('[' + MOD + '][create-permiso]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:update-permiso', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerUpdatePermiso(p.token || '', p.permisoId, p.updates);
    } catch (e) {
      console.error('[' + MOD + '][update-permiso]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:finalizar-permiso', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerFinalizarPermiso(p.token || '', p.permisoId, p.fechaFin);
    } catch (e) {
      console.error('[' + MOD + '][finalizar-permiso]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // ========== DOCUMENTOS (6) — Fase 5 ==========
  ipcMainHandle('gh:list-documentos', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListDocumentos(p.token || '', p.companyName, p.tipo, p.estado, p.trabajadorId);
    } catch (e) {
      console.error('[' + MOD + '][list-documentos]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:get-documento', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerGetDocumento(p.token || '', p.documentoId);
    } catch (e) {
      console.error('[' + MOD + '][get-documento]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  // I-103.A1.6 · IPC mínimo para consulta de consentimiento de firma
  // (Fase 3). Usado por el módulo Firma electrónica para obtener
  // correo_verificacion sin pedirlo de nuevo al user.
  ipcMainHandle('gh:get-consentimiento', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerGetConsentimiento(p.token || '', p.consentId, p.companyName);
    } catch (e) {
      console.error('[' + MOD + '][get-consentimiento]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  // I-103.A1.6 · IPC mínimo para consulta de sign request desde la BD local.
  // Complementa firma:sign-request:get (datos generales) y firma:sign-request:link
  // (url_publica + qr_payload). Este handler retorna: correo_verificacion (parseado
  // de metadata) y fecha_envio (último INVITE_SENT). Lectura READ-ONLY, no
  // modifica firma.sqlite. Validación de scope por id_empresa vs secrets.enc.
  ipcMainHandle('gh:get-sign-request', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerGetSignRequest(p.token || '', p.id, p.companyName);
    } catch (e) {
      console.error('[' + MOD + '][get-sign-request]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:create-documento', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerCreateDocumento(p.token || '', p.companyName, p.data);
    } catch (e) {
      console.error('[' + MOD + '][create-documento]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:update-documento', async function (event, payload) {
    try {
      var p = payload || {};
      return await _handlerUpdateDocumento(p.token || '', p.documentoId, p.updates);
    } catch (e) {
      console.error('[' + MOD + '][update-documento]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:delete-documento', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerDeleteDocumento(p.token || '', p.documentoId);
    } catch (e) {
      console.error('[' + MOD + '][delete-documento]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  // ========== FIRMAS DIGITALES (3) — ELIMINADO en LEGACY-SIGN-REMOVE (2026-08-20) ==========
  // gh:firmar-documento, gh:list-firmas, gh:create-firma → ya no existen.
  // La firma canvas operativa interna se reemplazó por firma electrónica
  // vía firma-service (I-101). Ver comentario en sección de handlers.

  // ========== ANUNCIOS (5) — Fase 5 ==========
  ipcMainHandle('gh:list-anuncios', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListAnuncios(p.token || '', p.companyName, p.tipo, p.activo);
    } catch (e) {
      console.error('[' + MOD + '][list-anuncios]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:get-anuncio', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerGetAnuncio(p.token || '', p.anuncioId);
    } catch (e) {
      console.error('[' + MOD + '][get-anuncio]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:create-anuncio', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerCreateAnuncio(p.token || '', p.companyName, p.data);
    } catch (e) {
      console.error('[' + MOD + '][create-anuncio]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:update-anuncio', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerUpdateAnuncio(p.token || '', p.anuncioId, p.updates);
    } catch (e) {
      console.error('[' + MOD + '][update-anuncio]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:delete-anuncio', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerDeleteAnuncio(p.token || '', p.anuncioId);
    } catch (e) {
      console.error('[' + MOD + '][delete-anuncio]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // ========== MENSAJES (4) — Fase 5 ==========
  ipcMainHandle('gh:list-mensajes', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListMensajes(p.token || '', p.companyName, p.destinatarioId, p.leido);
    } catch (e) {
      console.error('[' + MOD + '][list-mensajes]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:get-mensaje', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerGetMensaje(p.token || '', p.mensajeId);
    } catch (e) {
      console.error('[' + MOD + '][get-mensaje]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:create-mensaje', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerCreateMensaje(p.token || '', p.companyName, p.data);
    } catch (e) {
      console.error('[' + MOD + '][create-mensaje]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:marcar-leido', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerMarcarLeido(p.token || '', p.mensajeId, p.fechaLectura);
    } catch (e) {
      console.error('[' + MOD + '][marcar-leido]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:registrar-envios', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerRegistrarEnvios(p.token || '', p.companyName, p.envios);
    } catch (e) {
      console.error('[' + MOD + '][registrar-envios]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:list-envios', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListEnvios(p.token || '', p.companyName, p.referenciaId);
    } catch (e) {
      console.error('[' + MOD + '][list-envios]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:subir-adjunto-comunicacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerSubirAdjuntoCom(p.token || '', p.companyName, p.tipo, p.referenciaId, p.nombre, p.mimeType, p.base64);
    } catch (e) {
      console.error('[' + MOD + '][subir-adjunto-comunicacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:listar-adjuntos-comunicacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListarAdjuntosCom(p.token || '', p.companyName, p.tipo, p.referenciaId);
    } catch (e) {
      console.error('[' + MOD + '][listar-adjuntos-comunicacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:leer-adjunto-comunicacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerLeerAdjuntoCom(p.token || '', p.adjuntoId);
    } catch (e) {
      console.error('[' + MOD + '][leer-adjunto-comunicacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:eliminar-adjunto-comunicacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerEliminarAdjuntoCom(p.token || '', p.adjuntoId);
    } catch (e) {
      console.error('[' + MOD + '][eliminar-adjunto-comunicacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // ========== DIAG (1) — siempre activo ==========
  ipcMainHandle('gh:diag', function (event, payload) {
    var localDb = _getDb ? _getDb() : null;
    var tables = [];
    if (localDb) {
      try {
        var tablesResult = localDb.prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name IN (" +
          "  'contrataciones', 'base_personal', 'gh_sedes'," +
          "  'gh_vacaciones', 'gh_permisos', 'gh_documentos'," +
          "  'gh_anuncios', 'gh_mensajes'," +
          "  'gh_documentos_afiliaciones', 'gh_templates'," +
          "  'gh_contratacion_soportes'" +
          ") ORDER BY name"
        ).all();
        tables = tablesResult.map(function(r) { return r.name; });
      } catch (e) {}
    }
    return _ok({
      bridge: 'gestion-humana',
      phase: 7,  // 📦764 · FASE G: 5 handlers nuevos para templates de documentos
      has_getDb: !!_getDb,
      has_validateSession: !!_validateSession,
      tables: tables,
      // 🔴 El mensaje decía "10 tablas" con 11 en la lista: un string que miente sobre su propio
      // conteo se desactualiza solo en cada migración. Se deriva del array, no se escribe a mano.
      message: 'Gestión Humana bridge en Fase 7 (54 handlers reales + 1 diag · ' + tables.length + ' tablas) · LEGACY-SIGN-REMOVE 2026-08-20'
    });
  });

  // ========== SOPORTES DE CONTRATACIÓN (4) ==========
  ipcMainHandle('gh:listar-soportes-contratacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListarSoportes(p.token || '', p.companyName, p.contratacionId, p.pasoNum);
    } catch (e) {
      console.error('[' + MOD + '][listar-soportes-contratacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:subir-soporte-paso', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerSubirSoporte(p.token || '', p.companyName, p.contratacionId, p.pasoNum);
    } catch (e) {
      console.error('[' + MOD + '][subir-soporte-paso]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:abrir-soporte-paso', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerAbrirSoporte(p.token || '', p.soporteId);
    } catch (e) {
      console.error('[' + MOD + '][abrir-soporte-paso]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:eliminar-soporte-paso', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerEliminarSoporte(p.token || '', p.soporteId);
    } catch (e) {
      console.error('[' + MOD + '][eliminar-soporte-paso]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // ========== 📦760 · DOCUMENTOS DE AFILIACIONES (5) — Fase 6 ==========
  ipcMainHandle('gh:list-documentos-afiliaciones', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListDocsAfil(p.token || '', p.companyName, p.trabajadorId);
    } catch (e) {
      console.error('[' + MOD + '][list-documentos-afiliaciones]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:subir-documento-afiliacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerSubirDocAfil(p.token || '', p.companyName, p.trabajadorId, p.tipoAfiliacion);
    } catch (e) {
      console.error('[' + MOD + '][subir-documento-afiliacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:eliminar-documento-afiliacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerEliminarDocAfil(p.token || '', p.documentoId);
    } catch (e) {
      console.error('[' + MOD + '][eliminar-documento-afiliacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:obtener-documento-afiliacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerObtenerDocAfil(p.token || '', p.documentoId);
    } catch (e) {
      console.error('[' + MOD + '][obtener-documento-afiliacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:abrir-documento-afiliacion', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerAbrirDocAfil(p.token || '', p.documentoId);
    } catch (e) {
      console.error('[' + MOD + '][abrir-documento-afiliacion]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  // 📦764 · Abrir documento generado (gh_documentos.ruta_archivo)
  ipcMainHandle('gh:abrir-documento', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerAbrirDocumento(p.token || '', p.documentoId);
    } catch (e) {
      console.error('[' + MOD + '][abrir-documento]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // ========== 📦764 · TEMPLATES (5) — Fase 7 ==========
  ipcMainHandle('gh:list-templates', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerListTemplates(p.token || '', p.companyName, p.tipoDocumento);
    } catch (e) {
      console.error('[' + MOD + '][list-templates]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:subir-template', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerSubirTemplate(p.token || '', p.companyName, p.tipoDocumento, p.nombre, p.subidoPor);
    } catch (e) {
      console.error('[' + MOD + '][subir-template]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:eliminar-template', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerEliminarTemplate(p.token || '', p.templateId);
    } catch (e) {
      console.error('[' + MOD + '][eliminar-template]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:obtener-template', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerObtenerTemplate(p.token || '', p.templateId);
    } catch (e) {
      console.error('[' + MOD + '][obtener-template]', e.message);
      return _err('INTERNAL', e.message);
    }
  });
  ipcMainHandle('gh:abrir-template', function (event, payload) {
    try {
      var p = payload || {};
      return _handlerAbrirTemplate(p.token || '', p.templateId);
    } catch (e) {
      console.error('[' + MOD + '][abrir-template]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // ========== 📦732 · IMPORT EXCEL (3 handlers nuevos) ==========

  // gh:select-excel — abre el dialogo del sistema para seleccionar .xlsx/.xls/.csv
  ipcMainHandle('gh:select-excel', function (event, payload) {
    try {
      var dialog = registerGestionHumanaHandlers._dialog;
      if (!dialog) return _err('NO_DIALOG', 'Dialog no disponible');
      var opts = {
        title: 'Seleccionar archivo Excel de trabajadores',
        filters: [
          { name: 'Archivos Excel', extensions: ['xlsx', 'xls', 'csv'] },
          { name: 'Todos los archivos', extensions: ['*'] }
        ],
        properties: ['openFile']
      };
      return dialog.showOpenDialog(opts).then(function (result) {
        if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
          return _ok({ canceled: true, filePath: null });
        }
        return _ok({ canceled: false, filePath: result.filePaths[0] });
      });
    } catch (e) {
      console.error('[' + MOD + '][select-excel]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // gh:parse-excel — lee el archivo y devuelve headers + rows como JSON.
  // El renderer usa estos datos para mostrar un preview y mapear columnas.
  ipcMainHandle('gh:parse-excel', function (event, payload) {
    try {
      var xlsx = registerGestionHumanaHandlers._xlsx;
      if (!xlsx) return _err('XLSX_NOT_AVAILABLE', 'xlsx no disponible');
      var p = payload || {};
      var filePath = p.filePath;
      if (!filePath) return _err('INVALID_INPUT', 'filePath requerido');

      var workbook = xlsx.readFile(filePath, { cellDates: true });
      var sheetName = workbook.SheetNames[0];
      var sheet = workbook.Sheets[sheetName];
      var json = xlsx.utils.sheet_to_json(sheet, { defval: '', raw: false });

      if (json.length === 0) {
        return _err('EMPTY_FILE', 'El archivo no tiene filas con datos');
      }

      var headers = Object.keys(json[0]);
      return _ok({
        sheetName: sheetName,
        headers: headers,
        rows: json,
        totalRows: json.length
      });
    } catch (e) {
      console.error('[' + MOD + '][parse-excel]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // gh:import-personal — recibe rows ya mapeadas, valida y crea/actualiza bulk.
  // 📦736 · duplicateMode = 'skip' (default) | 'update' | 'error'
  //   - 'skip': si la cédula existe, la fila se omite (no se crea ni se actualiza)
  //   - 'update': si existe, se actualizan los campos (whitelist, preservando retirado)
  //   - 'error': si existe, se reporta como error (rollback implícito por no-insert)
  ipcMainHandle('gh:import-personal', function (event, payload) {
    try {
      var p = payload || {};
      var companyName = p.companyName;
      var rows = p.rows || [];
      var duplicateMode = p.duplicateMode || 'skip';
      if (['skip', 'update', 'error'].indexOf(duplicateMode) < 0) duplicateMode = 'skip';
      // Back-compat: si el cliente viejo envía skipDuplicates boolean
      if (typeof p.skipDuplicates === 'boolean') {
        duplicateMode = p.skipDuplicates ? 'skip' : 'error';
      }

      if (!companyName) return _err('INVALID_INPUT', 'companyName requerido');
      if (!Array.isArray(rows) || rows.length === 0) return _err('INVALID_INPUT', 'rows requerido (array no vacío)');

      var localDb = _getDb();
      if (!localDb) return _err('NO_DB', 'BD no disponible');

      // 📦743 · Lazy migration: si la BD no tiene la columna sede_id
      // (porque el usuario tenía la BD antes de la migración 📦731),
      // la creamos ahora antes de cualquier INSERT/UPDATE. Antes este bloque
      // corría antes de definir localDb, lo que hacía fallar la migración en
      // silencio y provocaba el error "table base_personal has no column
      // named sede_id" al intentar el INSERT.
      try { localDb.exec("ALTER TABLE base_personal ADD COLUMN sede_id TEXT;"); } catch (e) { /* ya existe */ }
      try { localDb.exec("CREATE INDEX IF NOT EXISTS idx_base_personal_sede ON base_personal(empresa_id, sede_id);"); } catch (e) { /* ya existe */ }
      // 📦759 · Lazy migration: agregar columnas de fecha de afiliaciones
      try { localDb.exec("ALTER TABLE base_personal ADD COLUMN eps_fecha TEXT;"); } catch (e) { /* ya existe */ }
      try { localDb.exec("ALTER TABLE base_personal ADD COLUMN pension_fecha TEXT;"); } catch (e) { /* ya existe */ }
      try { localDb.exec("ALTER TABLE base_personal ADD COLUMN arl_fecha TEXT;"); } catch (e) { /* ya existe */ }
      try { localDb.exec("ALTER TABLE base_personal ADD COLUMN caja_fecha TEXT;"); } catch (e) { /* ya existe */ }

      var company = _getCompanyByName(companyName);
      if (!company) return _err('NOT_FOUND', 'Empresa no encontrada');

      var created = 0;
      var updated = 0;
      var skipped = [];
      var errors = [];
      var sedesCreated = [];

      // 📦742 · Auto-resolver nombres de sede a IDs (y crear las que no existan).
      // Si una row trae `sede` (string, nombre), se auto-crea una sede en gh_sedes
      // si no existe y se mapea a su id. Esto permite reimportar Excels legacy
      // que tienen una columna "Unidad" o "Sucursal" como TUBDES.
      var stmtFindSede = localDb.prepare(
        "SELECT id FROM gh_sedes WHERE empresa_id = ? AND nombre = ? AND activo = 1"
      );
      var stmtInsertSede = localDb.prepare(
        "INSERT INTO gh_sedes (id, empresa_id, nombre, activo, created_at) VALUES (?, ?, ?, 1, ?)"
      );
      var sedeNombreToId = {};
      // Cargar las sedes existentes (cache)
      var stmtAllSedes = localDb.prepare(
        "SELECT id, nombre FROM gh_sedes WHERE empresa_id = ? AND activo = 1"
      );
      var sedesExistentes = stmtAllSedes.all(company.company_key);
      sedesExistentes.forEach(function (s) { sedeNombreToId[s.nombre] = s.id; });

      // Usar transacción para que el import sea atómico
      var stmtFind = localDb.prepare(
        "SELECT id, estado FROM base_personal WHERE empresa_id = ? AND cedula = ? AND activo = 1"
      );
      // 📦747 · INSERT ampliado con TODOS los campos del schema para que el modal
      // muestre información completa desde el import. Los campos no enviados
      // desde el frontend quedan como null (que es el default).
      var stmtInsert = localDb.prepare(
        "INSERT INTO base_personal (id, empresa_id, nombres, apellidos, cedula, " +
        "  tipo_documento, fecha_exp_cedula, lugar_exp_cedula, " +
        "  fecha_nacimiento, lugar_nacimiento, " +
        "  telefono, celular, email, " +
        "  estado_civil, nivel_educativo, " +
        "  direccion, barrio, ciudad, " +
        "  cargo, salario, tipo_contrato, " +
        "  fecha_ingreso, fecha_retiro, estado, " +
        "  eps, pension, arl, caja_compensacion, " +
        "  empresa_usuaria, banco, numero_cuenta, sede_id, " +
        "  activo, created_at, updated_at) " +
        "VALUES (?, ?, ?, ?, ?, " +
        "  ?, ?, ?, " +
        "  ?, ?, " +
        "  ?, ?, ?, " +
        "  ?, ?, " +
        "  ?, ?, ?, " +
        "  ?, ?, ?, " +
        "  ?, ?, ?, " +
        "  ?, ?, ?, ?, " +
        "  ?, ?, ?, ?, " +
        "  1, ?, ?)"
      );
      // 📦747 · UPDATE whitelist ampliado con los mismos campos que el INSERT.
      // No se tocan id/empresa_id/cedula/created_at/activo.
      // 📦767 · FASE 1.0-G.2 · Política estricta de campos de ciclo en import-update:
      //   - estado: CASE WHEN estado='retirado' THEN estado ELSE ? END  (preserva retirado)
      //   - fecha_ingreso: conserva el valor de la BD si ES fecha; si es basura
      //     ("0" del Excel legacy, vacío, texto sin año) o NULL, se completa/corrige
      //     con el valor del Excel (📦1097: antes "0" era NOT NULL y jamás se corregía)
      //   - fecha_retiro: NUNCA se completa desde el Excel. Conserva el valor de la BD
      //     si ES fecha; si es basura ("0") se limpia a NULL (📦1097).
      //     Import NO puede crear/modificar ciclo laboral de bp existente.
      var stmtUpdate = localDb.prepare(
        "UPDATE base_personal SET " +
        "  nombres = ?, apellidos = ?, " +
        "  tipo_documento = ?, fecha_exp_cedula = ?, lugar_exp_cedula = ?, " +
        "  fecha_nacimiento = ?, lugar_nacimiento = ?, " +
        "  telefono = ?, celular = ?, email = ?, " +
        "  estado_civil = ?, nivel_educativo = ?, " +
        "  direccion = ?, barrio = ?, ciudad = ?, " +
        "  cargo = ?, salario = ?, tipo_contrato = ?, " +
        "  fecha_ingreso = CASE WHEN fecha_ingreso IS NOT NULL AND fecha_ingreso GLOB '*[0-9][0-9][0-9][0-9]*' THEN fecha_ingreso ELSE ? END, " +
        "  fecha_retiro = CASE WHEN fecha_retiro IS NOT NULL AND fecha_retiro GLOB '*[0-9][0-9][0-9][0-9]*' THEN fecha_retiro ELSE NULL END, " +
        "  eps = ?, pension = ?, arl = ?, caja_compensacion = ?, " +
        "  empresa_usuaria = ?, banco = ?, numero_cuenta = ?, " +
        "  sede_id = ?, " +
        "  estado = CASE WHEN estado = 'retirado' THEN estado ELSE ? END, " +
        "  updated_at = ? " +
        "WHERE id = ?"
      );

      localDb.transaction(function () {
        // 📦742 · Resolver nombres de sede a IDs antes del loop (crear si no existen)
        rows.forEach(function (row) {
          if (row.sede && !row.sedeId) {
            var nombre = String(row.sede).trim();
            if (nombre && !sedeNombreToId[nombre]) {
              var existingSede = stmtFindSede.get(company.company_key, nombre);
              if (existingSede) {
                sedeNombreToId[nombre] = existingSede.id;
              } else {
                var newSedeId = _newId('se-');
                var sedeNow = new Date().toISOString();
                stmtInsertSede.run(newSedeId, company.company_key, nombre, sedeNow);
                sedeNombreToId[nombre] = newSedeId;
                sedesCreated.push({ id: newSedeId, nombre: nombre });
              }
            }
            row.sedeId = sedeNombreToId[nombre] || null;
            delete row.sede;
          }
        });

        rows.forEach(function (row, index) {
          try {
            if (!row.cedula || !row.nombres || !row.apellidos) {
              errors.push({ row: index + 1, error: 'Faltan campos requeridos (cedula, nombres, apellidos)', data: row });
              return;
            }

            // 📦1097 · Sanear fechas ANTES de escribir: los Excels legacy mandan "0"
            // en las celdas sin dato y eso no puede guardarse como fecha.
            var fIngreso = _sanitizeFecha(row.fechaIngreso);
            var fRetiro = _sanitizeFecha(row.fechaRetiro);
            var fNacimiento = _sanitizeFecha(row.fechaNacimiento);
            var fExpCedula = _sanitizeFecha(row.fechaExpCedula);

            var existing = stmtFind.get(company.company_key, row.cedula);
            if (existing) {
              if (duplicateMode === 'skip') {
                skipped.push({ row: index + 1, cedula: row.cedula, id: existing.id });
                return;
              } else if (duplicateMode === 'error') {
                errors.push({ row: index + 1, error: 'Cédula ya existe (id=' + existing.id + ')', data: row });
                return;
              } else if (duplicateMode === 'update') {
                // Whitelist: no toca id, empresa_id, cedula, created_at, activo
                // Si el existente ya está retirado, no cambia el estado (preservar histórico)
                // 📦767 · FASE 1.0-G.2 · Detección de inconsistencia: bp activo + fecha_retiro en Excel.
                // El import NO aborta toda la importación por una fila mala — solo reporta la fila y
                // continúa con las demás. La fila inconsistente se procesa con fecha_retiro=NULL
                // (un bp activo no debe tener fecha_retiro).
                // 📦1097 · Se mira la fecha YA saneada: un "0" del Excel no es fecha de retiro
                // y no debe generar el warning (se habría ignorado igual, pero ensucia el reporte).
                if (existing.estado === 'activo' && fRetiro) {
                  errors.push({
                    row: index + 1,
                    error: 'BP activo con fecha_retiro en Excel (inconsistencia): se omitirá fecha_retiro para este BP',
                    data: { cedula: row.cedula, excelFechaRetiro: fRetiro },
                    warning: true
                  });
                }
                var now = new Date().toISOString();
                stmtUpdate.run(
                  row.nombres, row.apellidos,
                  row.tipoDocumento || 'CC', fExpCedula, row.lugarExpCedula || null,
                  fNacimiento, row.lugarNacimiento || null,
                  row.telefono || null, row.celular || null, row.email || null,
                  row.estadoCivil || null, row.nivelEducativo || null,
                  row.direccion || null, row.barrio || null, row.ciudad || null,
                  row.cargo || null, row.salario || null, row.tipoContrato || null,
                  fIngreso,              // CASE WHEN: conserva si es fecha, corrige si es basura
                  // 📦767 · I-103.A1.0-G.2 · fecha_retiro: NO se pasa valor.
                  // El CASE WHEN usa solo columnas de la BD (regla estricta).
                  row.eps || null, row.pension || null, row.arl || null, row.cajaCompensacion || null,
                  row.empresaUsuaria || null, row.banco || null, row.numeroCuenta || null,
                  row.sedeId || null,
                  row.estado || 'activo',
                  now,
                  existing.id
                );
                updated++;
                return;
              }
            }

            var id = _newId('bp-');
            var now = new Date().toISOString();
            stmtInsert.run(
              id, company.company_key,
              row.nombres, row.apellidos, row.cedula,
              row.tipoDocumento || 'CC', fExpCedula, row.lugarExpCedula || null,
              fNacimiento, row.lugarNacimiento || null,
              row.telefono || null, row.celular || null, row.email || null,
              row.estadoCivil || null, row.nivelEducativo || null,
              row.direccion || null, row.barrio || null, row.ciudad || null,
              row.cargo || null, row.salario || null, row.tipoContrato || null,
              fIngreso, fRetiro, row.estado || 'activo',
              row.eps || null, row.pension || null, row.arl || null, row.cajaCompensacion || null,
              row.empresaUsuaria || null, row.banco || null, row.numeroCuenta || null, row.sedeId || null,
              now, now
            );
            created++;
          } catch (e) {
            errors.push({ row: index + 1, error: e.message, data: row });
          }
        });
      })();

      return _ok({ created: created, updated: updated, skipped: skipped, errors: errors, total: rows.length, sedesCreated: sedesCreated.length });
    } catch (e) {
      console.error('[' + MOD + '][import-personal]', e.message);
      return _err('INTERNAL', e.message);
    }
  });

  // I-AUDIT-2026-09-11 (Carpetas v0.2.0) · 9 handlers para Documentos de Contratación
  // 📁 Categorías dinámicas (gestionables por el user) + Expedientes (1 por empleado)
  // + Documentos (N por categoría por empleado) con storage filesystem.
  // Patrón idéntico a gh_documentos_afiliaciones (📦760): binario en FS, metadata en BD.
  // Storage: <userData>/gh-carpetas/<empresaId>/<trabajadorId>/<categoriaCodigo>/<ts>-<archivo>
  ipcMainHandle('gh:list-categorias-carpetas', function (event, payload) {
    try { return _handlerListCategoriasCarpetas(payload && payload.token, payload && payload.companyName); }
    catch (e) { return _err('INTERNAL', e.message); }
  });
  ipcMainHandle('gh:create-categoria-carpeta', function (event, payload) {
    try { return _handlerCreateCategoriaCarpeta(payload && payload.token, payload && payload.companyName, payload && payload.nombre, payload && payload.descripcion); }
    catch (e) { return _err('INTERNAL', e.message); }
  });
  ipcMainHandle('gh:update-categoria-carpeta', function (event, payload) {
    try { return _handlerUpdateCategoriaCarpeta(payload && payload.token, payload && payload.categoriaId, payload && payload.nombre, payload && payload.descripcion, payload && payload.activo, payload && payload.orden); }
    catch (e) { return _err('INTERNAL', e.message); }
  });
  ipcMainHandle('gh:list-expedientes', function (event, payload) {
    try { return _handlerListExpedientes(payload && payload.token, payload && payload.companyName, payload && payload.search, payload && payload.estado, payload && payload.page, payload && payload.pageSize); }
    catch (e) { return _err('INTERNAL', e.message); }
  });
  ipcMainHandle('gh:get-expediente', function (event, payload) {
    try { return _handlerGetExpediente(payload && payload.token, payload && payload.companyName, payload && payload.trabajadorId); }
    catch (e) { return _err('INTERNAL', e.message); }
  });
  ipcMainHandle('gh:list-trabajadores-disponibles', function (event, payload) {
    try { return _handlerListTrabajadoresDisponibles(payload && payload.token, payload && payload.companyName, payload && payload.search); }
    catch (e) { return _err('INTERNAL', e.message); }
  });
  ipcMainHandle('gh:subir-documento-carpeta', function (event, payload) {
    try { return _handlerSubirDocumentoCarpeta(payload && payload.token, payload && payload.companyName, payload && payload.trabajadorId, payload && payload.categoriaId); }
    catch (e) { return _err('INTERNAL', e.message); }
  });
  ipcMainHandle('gh:abrir-documento-carpeta', function (event, payload) {
    try { return _handlerAbrirDocumentoCarpeta(payload && payload.token, payload && payload.documentoId); }
    catch (e) { return _err('INTERNAL', e.message); }
  });
  ipcMainHandle('gh:eliminar-documento-carpeta', function (event, payload) {
    try { return _handlerEliminarDocumentoCarpeta(payload && payload.token, payload && payload.documentoId); }
    catch (e) { return _err('INTERNAL', e.message); }
  });
  ipcMainHandle('gh:list-documentos-contratacion-by-bp', function (event, payload) {
    try { return _handlerListDocumentosContratacionByBp(payload && payload.token, payload && payload.companyName, payload && payload.trabajadorId); }
    catch (e) { return _err('INTERNAL', e.message); }
  });
  ipcMainHandle('gh:abrir-soporte-contratacion', function (event, payload) {
    try { return _handlerAbrirSoporteContratacion(payload && payload.token, payload && payload.soporteId); }
    catch (e) { return _err('INTERNAL', e.message); }
  });

  console.log('[' + MOD + '][INIT][SUCCESS] Bridge registrado · 5 read + 4 write-contratacion + 5 write-personal + 2 write-sedes + 6 vacaciones + 5 permisos + 5 documentos + 5 anuncios + 4 mensajes + 5 docs-afiliaciones + 5 templates + 3 import-excel + 4 soportes-contratacion + 1 diag + 9 carpetas + 2 carpetas-contratacion · 82 handlers totales · LEGACY-SIGN-REMOVE (sin firma canvas)');
}

registerGestionHumanaHandlers.init = function(ipcMain) {
  registerGestionHumanaHandlers._ipcMain = ipcMain;
  // 📦732 — Patrón mismo que profesiograma: inyectar dialog y xlsx via init
  // para que los tests puedan mockearlos fácilmente.
  var electron = require('electron');
  registerGestionHumanaHandlers._dialog = electron.dialog;
  registerGestionHumanaHandlers._shell = electron.shell;  // 📦760 · Para abrir PDFs
  registerGestionHumanaHandlers._app = electron.app;      // 📦760 · Para getPath('userData')
  registerGestionHumanaHandlers._fs = require('fs');        // 📦760 · Para mover/borrar archivos
  registerGestionHumanaHandlers._path = require('path');    // 📦760 · Para construir rutas
  try {
    registerGestionHumanaHandlers._xlsx = require('xlsx');
  } catch (e) {
    console.warn('[' + MOD + '] xlsx no disponible:', e.message);
    registerGestionHumanaHandlers._xlsx = null;
  }
};

// ========== I-AUDIT-2026-09-11 · CARPETAS v0.2.0 — Documentos de Contratación ==========
// Módulo "Carpetas" — archivo digital por trabajador con categorías DINÁMICAS
// (gestionables por el user, NO hardcoded). 3 tablas: gh_carpetas_categorias,
// gh_carpetas_expedientes, gh_carpetas_documentos. El estado del expediente
// (completo/incompleto/crítico) se DERIVA en SQL con LEFT JOIN, no se almacena.
// Regla del PDF sección 11.1: crítico SOLO si falta la categoría con codigo='contrato'.

// Constantes de validación (PDF sección 8.5)
var _CARPETAS_EXT_OK = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png'];
var _CARPETAS_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

// Categorías semilla que se crean automáticamente al primer acceso por empresa.
// Coinciden con las 4 categorías del PDF (sección 11.4) pero se almacenan en BD
// (no hardcoded en código), así el user puede editarlas/agregar más.
var _CARPETAS_SEED = [
  { codigo: 'contrato',         nombre: 'Contrato de trabajo',     descripcion: 'Contrato laboral firmado', orden: 1 },
  { codigo: 'identificacion',   nombre: 'Identificación',          descripcion: 'Cédula, pasaporte u otro documento de identidad', orden: 2 },
  { codigo: 'hojavida',         nombre: 'Hoja de vida',            descripcion: 'CV del trabajador', orden: 3 },
  { codigo: 'certificados',     nombre: 'Certificados de estudio', descripcion: 'Diplomas, certificaciones académicas', orden: 4 },
  // 📦743 · Categorías derivadas del flujo de Contratación (📦736)
  // Las docs de estos pasos del proceso de contratación se muestran automáticamente
  // en Carpeta como "importadas" (read-only, fuente de verdad sigue en Contratación).
  { codigo: 'afiliaciones',     nombre: 'Afiliaciones',           descripcion: 'EPS, Pensión, ARL, Caja de Compensación (del paso 5)', orden: 5 },
  { codigo: 'examenes',         nombre: 'Exámenes médicos',        descripcion: 'Orden y resultados de exámenes (del paso 3)', orden: 6 }
];

// Slugify para auto-generar `codigo` a partir del nombre cuando el user crea
// una categoría nueva. Solo letras/números/guión-bajo en minúsculas.
function _carpetasSlugify(nombre) {
  return String(nombre || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // quitar diacríticos
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'cat_' + Date.now().toString(36);
}

// Construye la ruta de storage para un documento de Carpeta.
// Path: <userData>/gh-carpetas/<empresaId>/<trabajadorId>/<categoriaCodigo>/<ts>-<nombreArchivo>
function _carpetaDocPath(empresaId, trabajadorId, categoriaCodigo, nombreArchivo) {
  var app = registerGestionHumanaHandlers._app;
  var path = registerGestionHumanaHandlers._path;
  if (!app || !path) return null;
  var base = app.getPath('userData');
  var ts = Date.now();
  // Sanitizar nombreArchivo para FS (quitar /, \, :, etc.)
  var safe = String(nombreArchivo || 'archivo').replace(/[\/\\:*?"<>|]/g, '_').slice(0, 120);
  return path.join(base, 'gh-carpetas', String(empresaId), String(trabajadorId), String(categoriaCodigo), ts + '-' + safe);
}

// Seed de categorías por empresa — idempotente. Si la categoría ya existe
// (UNIQUE(empresa_id, codigo)), INSERT OR IGNORE la skipea sin error.
// Antes solo insertaba si count==0, lo que impedía que las categorías
// nuevas del seed (agregadas en evoluciones del código) aparecieran en
// empresas que ya tenían categorías del seed anterior.
function _seedCategoriasCarpetaIfNeeded(localDb, companyKey) {
  try {
    var now = new Date().toISOString();
    var stmt = localDb.prepare(
      "INSERT OR IGNORE INTO gh_carpetas_categorias " +
      "(id, empresa_id, codigo, nombre, descripcion, icono, orden, activo, created_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)"
    );
    _CARPETAS_SEED.forEach(function (c) {
      var id = _newId('cc-');
      stmt.run(id, companyKey, c.codigo, c.nombre, c.descripcion, 'folder', c.orden, now, now);
    });
  } catch (e) {
    console.warn('[' + MOD + '][seed-categorias-carpeta]', e.message);
  }
}

// Row → objeto camelCase (categoría)
function _rowToCategoriaCarpeta(row) {
  if (!row) return null;
  return {
    id: row.id,
    empresaId: row.empresa_id,
    codigo: row.codigo,
    nombre: row.nombre,
    descripcion: row.descripcion,
    icono: row.icono,
    orden: row.orden,
    activo: row.activo,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

// Row → objeto camelCase (documento de carpeta)
function _rowToDocumentoCarpeta(row) {
  if (!row) return null;
  return {
    id: row.id,
    expedienteId: row.expediente_id,
    empresaId: row.empresa_id,
    trabajadorId: row.trabajador_id,
    categoriaId: row.categoria_id,
    categoriaCodigo: row.categoria_codigo,    // JOIN
    categoriaNombre: row.categoria_nombre,    // JOIN
    nombreArchivo: row.nombre_archivo,
    rutaArchivo: row.ruta_archivo,
    tamanoBytes: row.tamano_bytes,
    mimeType: row.mime_type,
    subidoPor: row.subido_por,
    fechaSubida: row.fecha_subida,
    activo: row.activo
  };
}

// 📦748 · Helper: cuenta docs por categoría incluyendo importados de Contratación.
// Devuelve { [categoriaId]: count } sumando:
//   1. Docs propios subidos al expediente (gh_carpetas_documentos)
//   2. Docs importados del flujo de Contratación (gh_contratacion_soportes)
//      mapeados por paso_num → codigo de categoría (mismo _CARPETAS_PASO_TO_CODIGO).
// La fuente de verdad de los importados sigue siendo Contratación (read-only en Carpeta),
// pero el conteo de completitud debe reflejar lo que el user VE en la UI.
// Usado por _handlerGetExpediente y _handlerListExpedientes para mantener consistencia.
function _docsPorCategoriaIncluyendoImportados(localDb, empresaId, bpId, catRows) {
  var out = {};
  // 1. Docs propios del expediente
  var stmtPropios = localDb.prepare(
    "SELECT categoria_id, COUNT(*) AS n FROM gh_carpetas_documentos " +
    "WHERE empresa_id = ? AND trabajador_id = ? AND activo = 1 GROUP BY categoria_id"
  );
  stmtPropios.all(empresaId, bpId).forEach(function (r) {
    out[r.categoria_id] = (out[r.categoria_id] || 0) + r.n;
  });
  // 2. Docs importados del flujo de Contratación (paso 1-5)
  var stmtImp = localDb.prepare(
    "SELECT s.paso_num, COUNT(*) AS n FROM gh_contratacion_soportes s " +
    "INNER JOIN contrataciones c ON c.id = s.contratacion_id " +
    "WHERE c.trabajador_id = ? AND c.empresa_id = ? " +
    "  AND c.estado IN ('en_proceso', 'completado') " +
    "  AND s.paso_num IN (1, 2, 3, 4, 5) " +
    "GROUP BY s.paso_num"
  );
  stmtImp.all(bpId, empresaId).forEach(function (r) {
    var codigo = _CARPETAS_PASO_TO_CODIGO[r.paso_num];
    if (!codigo) return;
    var catMatch = catRows.find(function (c) { return c.codigo === codigo; });
    if (!catMatch) return;
    out[catMatch.id] = (out[catMatch.id] || 0) + r.n;
  });
  return out;
}

// Calcula el estado DERIVADO del expediente (PDF sección 11.1).
// Input: { categoriasActivas: [{id, codigo}], docsPorCategoria: {catId: count} }
// Output: { estado, pct, categoriasPresentes, totalCategorias, esCritico }
function _calcEstadoExpediente(categoriasActivas, docsPorCategoria) {
  var presentes = categoriasActivas.filter(function (c) {
    return (docsPorCategoria[c.id] || 0) > 0;
  });
  var total = categoriasActivas.length;
  var n = presentes.length;
  var pct = total > 0 ? Math.round((n / total) * 100) : 0;
  // Regla del PDF: crítico SOLO si falta la categoría con codigo='contrato'
  var tieneContrato = categoriasActivas.some(function (c) {
    return c.codigo === 'contrato' && (docsPorCategoria[c.id] || 0) > 0;
  });
  var estado = n === 0 ? 'critico' : (!tieneContrato ? 'critico' : (n >= total ? 'completo' : 'incompleto'));
  return { estado: estado, pct: pct, categoriasPresentes: n, totalCategorias: total, esCritico: estado === 'critico' };
}

/**
 * gh:list-categorias-carpetas
 * Lista las categorías activas de la empresa. Si no hay ninguna, siembra las 4 por defecto.
 * Input: { token, companyName }
 * Devuelve: { success, data: { categorias: [...] } }
 */
function _handlerListCategoriasCarpetas(token, companyName) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!companyName || typeof companyName !== 'string') {
    return _err('INVALID_INPUT', 'companyName es requerido');
  }
  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    _seedCategoriasCarpetaIfNeeded(localDb, company.company_key);
    var rows = localDb.prepare(
      "SELECT * FROM gh_carpetas_categorias WHERE empresa_id = ? AND activo = 1 ORDER BY orden, nombre"
    ).all(company.company_key);
    return _ok({ categorias: rows.map(_rowToCategoriaCarpeta), count: rows.length });
  } catch (e) {
    console.error('[' + MOD + '][list-categorias-carpetas]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:create-categoria-carpeta
 * Crea una nueva categoría para la empresa. Auto-slugifica el nombre en codigo.
 * Input: { token, companyName, nombre, descripcion? }
 * Devuelve: { success, data: { categoria } }
 */
function _handlerCreateCategoriaCarpeta(token, companyName, nombre, descripcion) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!companyName) return _err('INVALID_INPUT', 'companyName es requerido');
  if (!nombre || typeof nombre !== 'string' || nombre.trim().length < 2) {
    return _err('INVALID_INPUT', 'nombre es requerido (mínimo 2 chars)');
  }
  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  try {
    var codigo = _carpetasSlugify(nombre);
    // Si ya existe un codigo igual, agregar sufijo
    var exists = localDb.prepare(
      "SELECT id FROM gh_carpetas_categorias WHERE empresa_id = ? AND codigo = ?"
    ).get(company.company_key, codigo);
    if (exists) codigo = codigo + '_' + Date.now().toString(36).slice(-4);

    var now = new Date().toISOString();
    var id = _newId('cc-');
    localDb.prepare(
      "INSERT INTO gh_carpetas_categorias (id, empresa_id, codigo, nombre, descripcion, icono, orden, activo, created_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)"
    ).run(id, company.company_key, codigo, nombre.trim(), descripcion || null, 'folder', 99, now, now);
    var row = localDb.prepare("SELECT * FROM gh_carpetas_categorias WHERE id = ?").get(id);
    return _ok({ categoria: _rowToCategoriaCarpeta(row) });
  } catch (e) {
    console.error('[' + MOD + '][create-categoria-carpeta]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:update-categoria-carpeta
 * Actualiza nombre/descripcion/activo/orden. El codigo NO se puede cambiar
 * (es la identidad estable de la categoría, usada en storage path).
 * Input: { token, categoriaId, nombre?, descripcion?, activo?, orden? }
 */
function _handlerUpdateCategoriaCarpeta(token, categoriaId, nombre, descripcion, activo, orden) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!categoriaId) return _err('INVALID_INPUT', 'categoriaId es requerido');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  try {
    var row = localDb.prepare("SELECT * FROM gh_carpetas_categorias WHERE id = ?").get(categoriaId);
    if (!row) return _err('NOT_FOUND', 'Categoría no encontrada');
    var now = new Date().toISOString();
    var updates = [];
    var args = [];
    if (typeof nombre === 'string' && nombre.trim()) { updates.push('nombre = ?'); args.push(nombre.trim()); }
    if (typeof descripcion === 'string') { updates.push('descripcion = ?'); args.push(descripcion); }
    if (typeof activo === 'number') { updates.push('activo = ?'); args.push(activo); }
    if (typeof orden === 'number') { updates.push('orden = ?'); args.push(orden); }
    if (updates.length === 0) return _err('INVALID_INPUT', 'Nada que actualizar');
    updates.push('updated_at = ?'); args.push(now);
    args.push(categoriaId);
    var stmtUpd = localDb.prepare("UPDATE gh_carpetas_categorias SET " + updates.join(', ') + " WHERE id = ?");
    stmtUpd.run.apply(stmtUpd, args);
    var fresh = localDb.prepare("SELECT * FROM gh_carpetas_categorias WHERE id = ?").get(categoriaId);
    return _ok({ categoria: _rowToCategoriaCarpeta(fresh) });
  } catch (e) {
    console.error('[' + MOD + '][update-categoria-carpeta]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:list-expedientes
 * Lista los expedientes de la empresa con búsqueda + filtro + paginación.
 * Devuelve también los 4 KPIs agregados (Documentos totales, Expedientes completos,
 * Documentos faltantes, Subidas este mes) — siguen la fórmula del PDF sección 5.1.
 * Input: { token, companyName, search?, estado?, page?, pageSize? }
 * Devuelve: { success, data: { expedientes, count, kpis, page, total, totalPages } }
 */
function _handlerListExpedientes(token, companyName, search, estado, page, pageSize) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!companyName) return _err('INVALID_INPUT', 'companyName es requerido');
  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');

  page = Math.max(1, parseInt(page) || 1);
  pageSize = Math.min(100, Math.max(1, parseInt(pageSize) || 50));

  try {
    _seedCategoriasCarpetaIfNeeded(localDb, company.company_key);

    // 1. Categorías activas (para calcular completitud por expediente)
    var catRows = localDb.prepare(
      "SELECT id, codigo FROM gh_carpetas_categorias WHERE empresa_id = ? AND activo = 1 ORDER BY orden"
    ).all(company.company_key);
    var categoriasActivas = catRows;

    // 2. bp vinculados a contrataciones ACTIVAS de la empresa (patrón de Firma Electrónica)
    var params = [company.company_key];
    var where = "c.empresa_id = ?";
    if (search && typeof search === 'string' && search.trim()) {
      var s = '%' + search.trim().toLowerCase() + '%';
      where += " AND (LOWER(bp.nombres || ' ' || bp.apellidos) LIKE ? OR LOWER(bp.cedula) LIKE ? OR LOWER(IFNULL(bp.cargo, '')) LIKE ?)";
      params.push(s, s, s);
    }

    // I-AUDIT-2026-09-11 (Carpetas v0.2.0) · Solo aparecen en Carpetas los bp que
    // tienen un proceso de contratación ACTIVO (en_proceso o completado, nunca cancelado).
    // Esto replica el patrón de Firma Electrónica: sin contratación → sin carpeta.
    var stmtBp = localDb.prepare(
      "SELECT bp.id as id, bp.nombres, bp.apellidos, bp.cedula, bp.tipo_documento, bp.cargo, bp.tipo_contrato, bp.fecha_ingreso, " +
      "       c.id as contratacion_id, c.estado as contratacion_estado, c.paso_actual as contratacion_paso " +
      "FROM contrataciones c " +
      "INNER JOIN base_personal bp ON bp.id = c.trabajador_id " +
      "WHERE " + where.replace(/bp\./g, 'c.') + " AND c.estado IN ('en_proceso', 'completado') " +
      "ORDER BY c.created_at DESC, bp.apellidos, bp.nombres"
    );
    var bpRows = stmtBp.all.apply(stmtBp, params);

    // 3. Para cada bp: docs agrupados por categoria_id y conteo
    var docsPorTrabajador = {}; // { bpId: { catId: count, lastTs: YYYYMMDD, totalCount, thisMonthCount } }
    var now = new Date();
    var yyyymm = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100;
    var bpIds = bpRows.map(function (r) { return r.id; });
    if (bpIds.length > 0) {
      var placeholders = bpIds.map(function () { return '?'; }).join(',');
      var stmtDoc = localDb.prepare(
        "SELECT trabajador_id, categoria_id, fecha_subida FROM gh_carpetas_documentos " +
        "WHERE empresa_id = ? AND activo = 1 AND trabajador_id IN (" + placeholders + ")"
      );
      var docRows = stmtDoc.all.apply(stmtDoc, [company.company_key].concat(bpIds));
      docRows.forEach(function (d) {
        var dpt = docsPorTrabajador[d.trabajador_id] || { cats: {}, lastTs: 0, total: 0, thisMonth: 0 };
        dpt.cats[d.categoria_id] = (dpt.cats[d.categoria_id] || 0) + 1;
        dpt.total += 1;
        // fecha_subida es ISO, parsear simple para YYYYMM
        var m = /^(\d{4})-(\d{2})/.exec(d.fecha_subida || '');
        if (m) {
          var ym = parseInt(m[1]) * 10000 + parseInt(m[2]) * 100;
          if (ym >= yyyymm) dpt.thisMonth += 1;
          if (ym > dpt.lastTs) dpt.lastTs = ym;
        }
        docsPorTrabajador[d.trabajador_id] = dpt;
      });
      // 📦748 · Agregar importados de Contratación (mapeados por paso → codigo de categoria).
      // Query batched (1 sola) para evitar N+1 cuando hay muchos bp en el listado.
      var stmtImp = localDb.prepare(
        "SELECT c.trabajador_id, s.paso_num FROM gh_contratacion_soportes s " +
        "INNER JOIN contrataciones c ON c.id = s.contratacion_id " +
        "WHERE c.empresa_id = ? AND c.trabajador_id IN (" + placeholders + ") " +
        "  AND c.estado IN ('en_proceso', 'completado') " +
        "  AND s.paso_num IN (1, 2, 3, 4, 5)"
      );
      var impRows = stmtImp.all.apply(stmtImp, [company.company_key].concat(bpIds));
      impRows.forEach(function (r) {
        var codigo = _CARPETAS_PASO_TO_CODIGO[r.paso_num];
        if (!codigo) return;
        var catMatch = catRows.find(function (c) { return c.codigo === codigo; });
        if (!catMatch) return;
        var dpt = docsPorTrabajador[r.trabajador_id] || { cats: {}, lastTs: 0, total: 0, thisMonth: 0 };
        // Solo agregar si no hay propio en esa categoría (los importados son read-only)
        if (!dpt.cats[catMatch.id]) dpt.cats[catMatch.id] = 1;
        docsPorTrabajador[r.trabajador_id] = dpt;
      });
    }

    // 4. Calcular estado por bp + agregar a lista
    var expedientes = bpRows.map(function (bp) {
      var dpt = docsPorTrabajador[bp.id] || { cats: {}, lastTs: 0, total: 0, thisMonth: 0 };
      var calc = _calcEstadoExpediente(categoriasActivas, dpt.cats);
      return {
        trabajadorId: bp.id,
        nombres: bp.nombres,
        apellidos: bp.apellidos,
        nombreCompleto: (bp.nombres || '') + ' ' + (bp.apellidos || ''),
        cedula: bp.tipo_documento + ' ' + bp.cedula,
        cargo: bp.cargo || '',
        tipoContrato: bp.tipo_contrato || '',
        fechaIngreso: bp.fecha_ingreso || null,
        totalDocs: dpt.total,
        categoriasPresentes: calc.categoriasPresentes,
        totalCategorias: calc.totalCategorias,
        pct: calc.pct,
        estado: calc.estado,
        lastUpdateTs: dpt.lastTs
      };
    });

    // 5. Filtrar por estado
    if (estado && estado !== 'todos') {
      expedientes = expedientes.filter(function (e) { return e.estado === estado; });
    }

    // 6. KPIs agregados (PDF sección 5.1)
    var kpis = {
      documentosTotales: 0,
      expedientesCompletos: 0,
      documentosFaltantes: 0,
      subidasEsteMes: 0
    };
    // Para calcular faltantes, necesitamos todos los bp (sin filtro de estado)
    var allBpForKpis = bpRows; // ya filtrados por search pero NO por estado
    allBpForKpis.forEach(function (bp) {
      var dpt = docsPorTrabajador[bp.id] || { cats: {}, lastTs: 0, total: 0, thisMonth: 0 };
      kpis.documentosTotales += dpt.total;
      kpis.subidasEsteMes += dpt.thisMonth;
      var calc = _calcEstadoExpediente(categoriasActivas, dpt.cats);
      if (calc.estado === 'completo') kpis.expedientesCompletos += 1;
      // Faltantes: categorías activas SIN docs para este bp
      var sinDocs = categoriasActivas.filter(function (c) { return (dpt.cats[c.id] || 0) === 0; }).length;
      kpis.documentosFaltantes += sinDocs;
    });

    // 7. Paginación
    var total = expedientes.length;
    var totalPages = Math.max(1, Math.ceil(total / pageSize));
    var start = (page - 1) * pageSize;
    var paginated = expedientes.slice(start, start + pageSize);

    return _ok({
      expedientes: paginated,
      count: total,
      kpis: kpis,
      page: page,
      pageSize: pageSize,
      totalPages: totalPages,
      categoriasActivas: categoriasActivas.length
    });
  } catch (e) {
    console.error('[' + MOD + '][list-expedientes]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:get-expediente
 * Devuelve el expediente completo de un trabajador con sus docs agrupados por categoría.
 * Input: { token, companyName, trabajadorId }
 * Devuelve: { success, data: { expediente, categorias: [{...cat, docs}], estado, pct, ... } }
 */
function _handlerGetExpediente(token, companyName, trabajadorId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!companyName) return _err('INVALID_INPUT', 'companyName es requerido');
  if (!trabajadorId) return _err('INVALID_INPUT', 'trabajadorId es requerido');
  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  try {
    _seedCategoriasCarpetaIfNeeded(localDb, company.company_key);

    var bp = localDb.prepare(
      "SELECT bp.id, bp.nombres, bp.apellidos, bp.cedula, bp.tipo_documento, bp.cargo, bp.tipo_contrato, bp.fecha_ingreso, " +
      "       c.id as contratacion_id, c.estado as contratacion_estado, c.paso_actual as contratacion_paso " +
      "FROM contrataciones c " +
      "INNER JOIN base_personal bp ON bp.id = c.trabajador_id " +
      "WHERE bp.id = ? AND c.empresa_id = ? AND c.estado IN ('en_proceso', 'completado')"
    ).get(trabajadorId, company.company_key);
    if (!bp) return _err('NOT_FOUND', 'Trabajador no encontrado o sin contratación activa');

    var catRows = localDb.prepare(
      "SELECT * FROM gh_carpetas_categorias WHERE empresa_id = ? AND activo = 1 ORDER BY orden, nombre"
    ).all(company.company_key);
    var docRows = localDb.prepare(
      "SELECT * FROM gh_carpetas_documentos WHERE empresa_id = ? AND trabajador_id = ? AND activo = 1 ORDER BY fecha_subida DESC"
    ).all(company.company_key, trabajadorId);

    // Agrupar docs de Carpeta por categoria_id
    var docsPorCat = {};
    docRows.forEach(function (d) {
      docsPorCat[d.categoria_id] = docsPorCat[d.categoria_id] || [];
      docsPorCat[d.categoria_id].push(_rowToDocumentoCarpeta(d));
    });

    // 📦743 · Mezclar con docs importados del flujo de Contratación
    // Los docs de paso 3/4/5 se muestran como read-only en la categoría correspondiente
    var docsContratacionPorCat = {};
    try {
      var stmtCt = localDb.prepare(
        "SELECT s.id, s.paso_num, s.nombre_archivo, s.ruta_archivo, s.tamano_bytes, s.mime_type, s.fecha_subida " +
        "FROM gh_contratacion_soportes s " +
        "INNER JOIN contrataciones c ON c.id = s.contratacion_id " +
        "WHERE c.trabajador_id = ? AND c.empresa_id = ? " +
        "  AND c.estado IN ('en_proceso', 'completado') " +
        "  AND s.paso_num IN (1, 2, 3, 4, 5) " +
        "ORDER BY s.fecha_subida DESC"
      );
      var rowsCt = stmtCt.all(trabajadorId, company.company_key);
      rowsCt.forEach(function (r) {
        var codigo = _CARPETAS_PASO_TO_CODIGO[r.paso_num];
        if (!codigo) return;
        // Encontrar el categoria_id correspondiente
        var catMatch = catRows.find(function (c) { return c.codigo === codigo; });
        if (!catMatch) return;
        if (!docsContratacionPorCat[catMatch.id]) docsContratacionPorCat[catMatch.id] = [];
        docsContratacionPorCat[catMatch.id].push({
          id: r.id,
          pasoNum: r.paso_num,
          nombreArchivo: r.nombre_archivo,
          rutaArchivo: r.ruta_archivo,
          tamanoBytes: r.tamano_bytes,
          mimeType: r.mime_type,
          fechaSubida: r.fecha_subida,
          origen: 'contratacion',
          readOnly: true
        });
      });
    } catch (e) {
      console.warn('[' + MOD + '][get-expediente] No se pudieron cargar docs de contratación:', e.message);
    }

    var catsConDocs = catRows.map(function (c) {
      var docsPropios = docsPorCat[c.id] || [];
      var docsImportados = docsContratacionPorCat[c.id] || [];
      var todosDocs = docsPropios.concat(docsImportados);
      return Object.assign(_rowToCategoriaCarpeta(c), {
        docs: todosDocs,
        docsPropios: docsPropios,
        docsImportados: docsImportados,
        count: docsPropios.length,
        countTotal: todosDocs.length
      });
    });

    // Estado derivado: cuenta docs propios + importados (consistente con lo que el user VE)
    // 📦748 · Helper centralizado para que lista y detalle calculen igual.
    var catsCountMap = _docsPorCategoriaIncluyendoImportados(localDb, company.company_key, bp.id, catRows);
    var calc = _calcEstadoExpediente(catRows, catsCountMap);

    return _ok({
      expediente: {
        trabajadorId: bp.id,
        nombres: bp.nombres,
        apellidos: bp.apellidos,
        nombreCompleto: (bp.nombres || '') + ' ' + (bp.apellidos || ''),
        cedula: (bp.tipo_documento || 'CC') + ' ' + bp.cedula,
        cargo: bp.cargo || '',
        tipoContrato: bp.tipo_contrato || '',
        fechaIngreso: bp.fecha_ingreso || null
      },
      categorias: catsConDocs,
      estado: calc.estado,
      pct: calc.pct,
      categoriasPresentes: calc.categoriasPresentes,
      totalCategorias: calc.totalCategorias,
      totalDocs: docRows.length,
      totalImportados: Object.keys(docsContratacionPorCat).reduce(function (acc, k) { return acc + docsContratacionPorCat[k].length; }, 0)
    });
  } catch (e) {
    console.error('[' + MOD + '][get-expediente]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:list-trabajadores-disponibles
 * Lista bp activos de la empresa para el <select> del modal de subida.
 * Input: { token, companyName, search? }
 * Devuelve: { success, data: { trabajadores: [{id, nombre, cedula, cargo}] } }
 */
function _handlerListTrabajadoresDisponibles(token, companyName, search) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!companyName) return _err('INVALID_INPUT', 'companyName es requerido');
  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  try {
    var params = [company.company_key];
    var where = "c.empresa_id = ? AND c.estado IN ('en_proceso', 'completado')";
    if (search && typeof search === 'string' && search.trim()) {
      var s = '%' + search.trim().toLowerCase() + '%';
      where += " AND (LOWER(bp.nombres || ' ' || bp.apellidos) LIKE ? OR LOWER(bp.cedula) LIKE ?)";
      params.push(s, s);
    }
    var stmtTrab = localDb.prepare(
      "SELECT bp.id, bp.nombres, bp.apellidos, bp.cedula, bp.cargo " +
      "FROM contrataciones c " +
      "INNER JOIN base_personal bp ON bp.id = c.trabajador_id " +
      "WHERE " + where +
      " ORDER BY c.created_at DESC, bp.apellidos, bp.nombres LIMIT 500"
    );
    var rows = stmtTrab.all.apply(stmtTrab, params);
    var trabajadores = rows.map(function (r) {
      return {
        id: r.id,
        nombreCompleto: (r.nombres || '') + ' ' + (r.apellidos || ''),
        cedula: r.cedula,
        cargo: r.cargo || ''
      };
    });
    return _ok({ trabajadores: trabajadores, count: trabajadores.length });
  } catch (e) {
    console.error('[' + MOD + '][list-trabajadores-disponibles]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:subir-documento-carpeta
 * Abre dialog.showOpenDialog para que el user seleccione UN archivo (PDF/Word/Excel/imagen)
 * y lo guarda en el storage de Carpetas. Crea el expediente si no existía.
 * Input: { token, companyName, trabajadorId, categoriaId }
 * Devuelve: { success, data: { documento, expedienteCreado } }
 */
function _handlerSubirDocumentoCarpeta(token, companyName, trabajadorId, categoriaId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!companyName) return _err('INVALID_INPUT', 'companyName es requerido');
  if (!trabajadorId) return _err('INVALID_INPUT', 'trabajadorId es requerido');
  if (!categoriaId) return _err('INVALID_INPUT', 'categoriaId es requerido');
  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  var dialog = registerGestionHumanaHandlers._dialog;
  var fs = registerGestionHumanaHandlers._fs;
  if (!dialog || !fs) return _err('NO_DIALOG', 'dialog/fs no disponibles');

  // Validar trabajador y categoría
  var bp = localDb.prepare(
    "SELECT id FROM base_personal WHERE id = ? AND empresa_id = ? AND activo = 1"
  ).get(trabajadorId, company.company_key);
  if (!bp) return _err('NOT_FOUND', 'Trabajador no encontrado');
  var cat = localDb.prepare(
    "SELECT * FROM gh_carpetas_categorias WHERE id = ? AND empresa_id = ? AND activo = 1"
  ).get(categoriaId, company.company_key);
  if (!cat) return _err('NOT_FOUND', 'Categoría no encontrada o inactiva');

  return dialog.showOpenDialog({
    title: 'Subir documento de ' + cat.nombre,
    filters: [
      { name: 'Documentos', extensions: _CARPETAS_EXT_OK },
      { name: 'Todos los archivos', extensions: ['*'] }
    ],
    properties: ['openFile']
  }).then(function (result) {
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return _ok({ canceled: true });
    }
    var sourcePath = result.filePaths[0];
    var path = registerGestionHumanaHandlers._path;

    // Validar extensión
    var ext = (path.extname(sourcePath) || '').slice(1).toLowerCase();
    if (_CARPETAS_EXT_OK.indexOf(ext) < 0) {
      return _err('INVALID_EXT', 'Formato no permitido (' + ext + '). Usa: ' + _CARPETAS_EXT_OK.join(', '));
    }
    // Validar tamaño
    var stats;
    try { stats = fs.statSync(sourcePath); } catch (e) {
      return _err('FILE_ERROR', 'No se pudo leer el archivo: ' + e.message);
    }
    if (stats.size > _CARPETAS_MAX_BYTES) {
      return _err('FILE_TOO_LARGE', 'Supera el límite de 10 MB. Tamaño actual: ' + Math.round(stats.size / 1024 / 1024) + ' MB');
    }

    // Asegurar que existe el expediente (1 por bp)
    var existingExp = localDb.prepare(
      "SELECT id FROM gh_carpetas_expedientes WHERE empresa_id = ? AND trabajador_id = ?"
    ).get(company.company_key, trabajadorId);
    var expedienteId = existingExp ? existingExp.id : null;
    var expedienteCreado = false;
    var now = new Date().toISOString();
    if (!expedienteId) {
      expedienteId = _newId('ce-');
      localDb.prepare(
        "INSERT INTO gh_carpetas_expedientes (id, empresa_id, trabajador_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
      ).run(expedienteId, company.company_key, trabajadorId, now, now);
      expedienteCreado = true;
    }

    // Construir ruta destino y copiar
    var destPath = _carpetaDocPath(company.company_key, trabajadorId, cat.codigo, path.basename(sourcePath));
    if (!destPath) return _err('NO_PATH', 'No se pudo construir la ruta de destino');
    _ensureDirSync(path.dirname(destPath));
    try { fs.copyFileSync(sourcePath, destPath); }
    catch (e) { return _err('COPY_ERROR', 'No se pudo copiar el archivo: ' + e.message); }

    // INSERT del documento
    var id = _newId('cd-');
    var nombreArchivo = path.basename(sourcePath);
    var mimeType = _guessMime(ext);
    localDb.prepare(
      "INSERT INTO gh_carpetas_documentos (id, expediente_id, empresa_id, trabajador_id, categoria_id, nombre_archivo, ruta_archivo, tamano_bytes, mime_type, subido_por, fecha_subida, activo) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)"
    ).run(id, expedienteId, company.company_key, trabajadorId, categoriaId, nombreArchivo, destPath, stats.size, mimeType, auth.user ? auth.user.id : null, now);

    // Update timestamp del expediente
    localDb.prepare("UPDATE gh_carpetas_expedientes SET updated_at = ? WHERE id = ?").run(now, expedienteId);

    var row = localDb.prepare(
      "SELECT d.*, c.codigo as categoria_codigo, c.nombre as categoria_nombre FROM gh_carpetas_documentos d " +
      "JOIN gh_carpetas_categorias c ON d.categoria_id = c.id WHERE d.id = ?"
    ).get(id);
    return _ok({ documento: _rowToDocumentoCarpeta(row), expedienteCreado: expedienteCreado });
  }).catch(function (e) {
    console.error('[' + MOD + '][subir-documento-carpeta]', e.message);
    return _err('INTERNAL', e.message);
  });
}

// Helper: mime-type por extensión
function _guessMime(ext) {
  var m = {
    'pdf': 'application/pdf',
    'doc': 'application/msword',
    'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'xls': 'application/vnd.ms-excel',
    'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png'
  };
  return m[ext] || 'application/octet-stream';
}

/**
 * gh:abrir-documento-carpeta
 * Abre el archivo con la app por defecto del sistema.
 * Input: { token, documentoId }
 */
function _handlerAbrirDocumentoCarpeta(token, documentoId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!documentoId) return _err('INVALID_INPUT', 'documentoId es requerido');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  var shell = registerGestionHumanaHandlers._shell;
  if (!shell) return _err('NO_SHELL', 'shell no disponible');
  try {
    var row = localDb.prepare(
      "SELECT ruta_archivo, nombre_archivo FROM gh_carpetas_documentos WHERE id = ? AND activo = 1"
    ).get(documentoId);
    if (!row) return _err('NOT_FOUND', 'Documento no encontrado');
    if (!row.ruta_archivo) return _err('NO_PATH', 'Documento sin ruta');
    return shell.openPath(row.ruta_archivo).then(function (errMsg) {
      if (errMsg) return _err('OPEN_FAILED', errMsg);
      return _ok({ rutaArchivo: row.ruta_archivo, nombreArchivo: row.nombre_archivo });
    });
  } catch (e) {
    console.error('[' + MOD + '][abrir-documento-carpeta]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:eliminar-documento-carpeta
 * Soft delete (activo=0) + borra archivo FS.
 * Input: { token, documentoId }
 */
function _handlerEliminarDocumentoCarpeta(token, documentoId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!documentoId) return _err('INVALID_INPUT', 'documentoId es requerido');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  try {
    var row = localDb.prepare("SELECT * FROM gh_carpetas_documentos WHERE id = ?").get(documentoId);
    if (!row) return _err('NOT_FOUND', 'Documento no encontrado');
    if (row.ruta_archivo) _safeUnlinkSync(row.ruta_archivo);
    localDb.prepare("UPDATE gh_carpetas_documentos SET activo = 0 WHERE id = ?").run(documentoId);
    return _ok({ documentoId: documentoId });
  } catch (e) {
    console.error('[' + MOD + '][eliminar-documento-carpeta]', e.message);
    return _err('INTERNAL', e.message);
  }
}

// ========== 📦743 · INTEGRACIÓN CARPETAS ↔ CONTRATACIÓN ==========
// Mapeo: paso_num del flujo de contratación → código de categoría en Carpetas
// Documentos subidos en estos pasos se muestran automáticamente en Carpeta como
// "importados" (read-only — la fuente de verdad sigue siendo Contratación).
var _CARPETAS_PASO_TO_CODIGO = {
  1: 'hojavida',         // Memo / Correo → categoría "Hoja de vida" (datos del bp en el memo inicial)
  2: 'identificacion',   // Contacto Aspirante → categoría "Identificación" (datos de contacto del bp)
  3: 'examenes',         // Exámenes Médicos → categoría "Exámenes médicos"
  4: 'contrato',         // Firma de Documentos → categoría "Contrato de trabajo"
  5: 'afiliaciones'      // Afiliaciones → categoría "Afiliaciones"
};
// Paso 6 (S400) NO tiene categoría en Carpeta porque es solo metadatos de activación,
// no un documento físico que el bp entregue o firme.

/**
 * gh:list-documentos-contratacion-by-bp
 * Devuelve los soportes de contratación vinculados al bp, mapeados por categoría de Carpeta.
 * Output: { success, data: { categoriasConDocs: { 'categoria_codigo': [soporte, ...] } } }
 */
function _handlerListDocumentosContratacionByBp(token, companyName, trabajadorId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!companyName) return _err('INVALID_INPUT', 'companyName es requerido');
  if (!trabajadorId) return _err('INVALID_INPUT', 'trabajadorId es requerido');
  var company = _getCompanyByName(companyName);
  if (!company) return _err('COMPANY_NOT_FOUND', 'Empresa "' + companyName + '" no encontrada');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  try {
    var stmt = localDb.prepare(
      "SELECT s.id, s.contratacion_id, s.paso_num, s.nombre_archivo, s.ruta_archivo, s.tamano_bytes, s.mime_type, s.fecha_subida, " +
      "       c.estado as contratacion_estado " +
      "FROM gh_contratacion_soportes s " +
      "INNER JOIN contrataciones c ON c.id = s.contratacion_id " +
      "WHERE c.trabajador_id = ? AND c.empresa_id = ? " +
      "  AND c.estado IN ('en_proceso', 'completado') " +
      "  AND s.paso_num IN (1, 2, 3, 4, 5) " +
      "ORDER BY s.fecha_subida DESC"
    );
    var rows = stmt.all(trabajadorId, company.company_key);
    // Agrupar por código de categoría
    var porCategoria = {};
    rows.forEach(function (r) {
      var codigo = _CARPETAS_PASO_TO_CODIGO[r.paso_num];
      if (!codigo) return;
      if (!porCategoria[codigo]) porCategoria[codigo] = [];
      porCategoria[codigo].push({
        id: r.id,
        pasoNum: r.paso_num,
        contratacionId: r.contratacion_id,
        nombreArchivo: r.nombre_archivo,
        rutaArchivo: r.ruta_archivo,
        tamanoBytes: r.tamano_bytes,
        mimeType: r.mime_type,
        fechaSubida: r.fecha_subida,
        origen: 'contratacion',
        readOnly: true
      });
    });
    return _ok({ categoriasConDocs: porCategoria, count: rows.length });
  } catch (e) {
    console.error('[' + MOD + '][list-documentos-contratacion-by-bp]', e.message);
    return _err('INTERNAL', e.message);
  }
}

/**
 * gh:abrir-soporte-contratacion
 * Abre un soporte del flujo de contratación con la app por defecto del SO.
 * Input: { token, soporteId }
 */
function _handlerAbrirSoporteContratacion(token, soporteId) {
  var auth = _checkAuth(token);
  if (!auth.ok) return _err(auth.error.code, auth.error.message);
  if (!soporteId) return _err('INVALID_INPUT', 'soporteId es requerido');
  var localDb = _getDb();
  if (!localDb) return _err('NO_DB', 'BD no disponible');
  var shell = registerGestionHumanaHandlers._shell;
  if (!shell) return _err('NO_SHELL', 'shell no disponible');
  try {
    var row = localDb.prepare(
      "SELECT ruta_archivo, nombre_archivo FROM gh_contratacion_soportes WHERE id = ?"
    ).get(soporteId);
    if (!row) return _err('NOT_FOUND', 'Soporte no encontrado');
    if (!row.ruta_archivo) return _err('NO_PATH', 'Soporte sin ruta');
    return shell.openPath(row.ruta_archivo).then(function (errMsg) {
      if (errMsg) return _err('OPEN_FAILED', errMsg);
      return _ok({ rutaArchivo: row.ruta_archivo, nombreArchivo: row.nombre_archivo });
    });
  } catch (e) {
    console.error('[' + MOD + '][abrir-soporte-contratacion]', e.message);
    return _err('INTERNAL', e.message);
  }
}

module.exports = {
  registerGestionHumanaHandlers: registerGestionHumanaHandlers
};
